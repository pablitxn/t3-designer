import { memo, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { polygonCentroid } from '@t3-designer/geometry'
import type { SitePoint } from '../data/building-site'
import { readLocalAddress, readLocalPhoto, type LocalSite } from '../data/local-site'
import { useLocale } from '../i18n/useLocale'
import { buildingMapCopy } from './building-map-copy'
import './local-site-map.css'

const labels = {
  es: {
    plan: 'Plano', photo: 'Foto aérea', unavailable: 'No se pudo cargar la foto aérea.',
    title: 'Quimper · Entorno del edificio', marker: 'Edificio del T3', show: 'Mostrar dirección', hide: 'Ocultar dirección',
    failure: 'No se pudo consultar la dirección local.', north: 'Norte',
  },
  en: {
    plan: 'Map', photo: 'Aerial photo', unavailable: 'Could not load the aerial photo.',
    title: 'Quimper · Building surroundings', marker: 'T3 building', show: 'Show address', hide: 'Hide address',
    failure: 'Could not load the local address.', north: 'North',
  },
  fr: {
    plan: 'Plan', photo: 'Photo aérienne', unavailable: 'Impossible de charger la photo aérienne.',
    title: 'Quimper · Environs du bâtiment', marker: 'Bâtiment du T3', show: 'Afficher l’adresse', hide: 'Masquer l’adresse',
    failure: 'Impossible de consulter l’adresse locale.', north: 'Nord',
  },
}

const line = (points: SitePoint[]) => 'M' + points.join(' ')
const ring = (points: SitePoint[]) => line(points) + 'Z'

// Two arcs per crown, batched into one path. Use nonzero winding so
// overlapping canopies stay filled when the map is zoomed out.
function crown([x, z, r]: number[]) {
  const diameter = r * 2
  return `M${x} ${z}m-${r} 0a${r} ${r} 0 1 0 ${diameter} 0a${r} ${r} 0 1 0 -${diameter} 0Z`
}

// The map and the 3D view share the same local metres, including courtyard holes.
// No geographic transform, external tiles or geocoding are needed.
const Plan = memo(function Plan({ site }: { site: LocalSite }) {
  const structures = site.buildings.map(b => ({
    d: ring(b.footprint) + (b.holes ?? []).map(ring).join(''),
    layer: b.isTarget ? 'target' : b.height < 4.5 ? 'annex' : 'building',
  }))
  return <g strokeLinejoin="round" strokeLinecap="round" fillRule="evenodd" aria-hidden="true">
    <path d={site.groves.map(ring).join('')} fill="#619458" opacity=".38" />
    {site.grounds?.paving.map((lot, i) => <path key={i} d={ring(lot)} fill="var(--plan-road)" opacity=".68" />)}
    {site.grounds?.paths.map(([width, points], i) => <path key={i} d={line(points)} fill="none" stroke="var(--plan-road)" strokeWidth={width} />)}
    {site.landscape && <g fillRule="nonzero">
      <path d={site.landscape.gravel.map(ring).join('')} fill="var(--plan-road)" opacity=".8" />
      <path d={site.landscape.beds.map(ring).join('')} fill="#789d64" />
    </g>}
    <path d={site.water.map(ring).join('')} className="local-water" />
    {site.landscape && <g fillRule="nonzero">
      <path d={site.landscape.shrubs.map(crown).join('')} fill="#74a55a" opacity=".58" />
      <path d={site.landscape.trees.map(crown).join('')} fill="#68a05d" stroke="#48734b" strokeWidth=".2" opacity=".62" />
    </g>}
    {[true, false].map(edge => <g key={String(edge)} className={edge ? 'local-road-edge' : 'local-road'} fill="none">
      {site.roads.map(road => <path key={road.id} d={line(road.points)} strokeWidth={road.width + (edge ? .85 : 0)}
        strokeDasharray={road.isPath && !edge ? '1.8 1.6' : undefined} />)}
      {site.bridges.map(({ a, b, width }, i) => <path key={'bridge-' + i} d={line([a, b])} strokeWidth={width + (edge ? 1 : 0)} />)}
    </g>)}
    {['annex', 'building', 'target'].map(layer => <path key={layer} className={'local-' + layer}
      d={structures.filter(s => s.layer === layer).map(s => s.d).join('')} />)}
  </g>
})

const home = { x: 0, z: 0, zoom: 1 }
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))
const limitZoom = (value: number) => clamp(value, .55, 5)

function Drawing({ site, photo }: { site: LocalSite; photo?: string }) {
  const { locale } = useLocale()
  const copy = buildingMapCopy[locale]
  const text = labels[locale]
  const canvas = useRef<SVGSVGElement>(null)
  const pointers = useRef(new Map<number, SitePoint>())
  const [{ width, height }, resize] = useState({ width: 640, height: 360 })
  const [view, update] = useState(home)
  const [x, z] = polygonCentroid(site.buildings.find(b => b.isTarget)!.footprint)
  // Fit the loaded district at minimum zoom even in a tall phone viewport.
  const scale = Math.max(Math.max(width, height) / 335, Math.min(width / 190, height / 115)) * view.zoom
  const meters = [1, 2, 5, 10, 20, 50, 100].find(m => m * scale >= 35) ?? 100
  const zoom = (factor: number) => update(v => ({ ...v, zoom: limitZoom(v.zoom * factor) }))
  function move(dx: number, dy: number, factor = 1, cx = 0, cy = 0) {
    update(v => {
      const zoom = limitZoom(v.zoom * factor)
      // Keep the ground under the midpoint of a pinch in place.
      const offset = (1 - v.zoom / zoom) / scale
      const x = v.x - dx / scale + cx * offset, z = v.z - dy / scale + cy * offset
      const limit = Math.max(1, Math.hypot(x, z) / 280)
      return { x: x / limit, z: z / limit, zoom }
    })
  }
  useLayoutEffect(() => {
    const svg = canvas.current!
    const observer = new ResizeObserver(([{ contentRect }]) => {
      if (contentRect.width && contentRect.height) resize(contentRect)
    })
    observer.observe(svg)
    function wheel(event: WheelEvent) {
      // Preserve document scrolling until the user focuses the embedded plan.
      if (event.ctrlKey || event.metaKey || (svg.closest('.dossier') && !svg.matches(':focus'))) return
      event.preventDefault()
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : 1)
      update(v => ({ ...v, zoom: limitZoom(v.zoom * Math.exp(-delta * .002)) }))
    }
    svg.addEventListener('wheel', wheel, { passive: false })
    return () => { observer.disconnect(); svg.removeEventListener('wheel', wheel) }
  }, [])

  function drag({ pointerId, clientX, clientY, currentTarget }: PointerEvent<SVGSVGElement>) {
    const previous = pointers.current.get(pointerId)
    if (!previous) return
    const [px, py] = previous
    pointers.current.set(pointerId, [clientX, clientY])
    const other = [...pointers.current].find(([id]) => id !== pointerId)?.[1]
    if (!other) return move(clientX - px, clientY - py)
    const [a, b] = other
    const box = currentTarget.getBoundingClientRect()
    const factor = Math.hypot(clientX - a, clientY - b) / Math.max(1, Math.hypot(px - a, py - b))
    move((clientX - px) / 2, (clientY - py) / 2, factor,
      (clientX + a - width) / 2 - box.left, (clientY + b - height) / 2 - box.top)
  }
  function navigate(event: KeyboardEvent<SVGSVGElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    switch (event.key) {
      case '0': update(home); break
      case '+': case '=': zoom(1.4); break
      case '-': zoom(1 / 1.4); break
      case 'ArrowUp': move(0, 40); break
      case 'ArrowDown': move(0, -40); break
      case 'ArrowLeft': move(40, 0); break
      case 'ArrowRight': move(-40, 0); break
      default: return
    }
    event.preventDefault()
  }
  return <div className="building-map-canvas">
    <svg ref={canvas} className="local-plan" role="group" tabIndex={0} aria-label={text.title}
      aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Plus - 0" onKeyDown={navigate}
      onPointerDown={e => {
        if (e.button !== 0 || pointers.current.size >= 2) return
        e.currentTarget.setPointerCapture(e.pointerId)
        pointers.current.set(e.pointerId, [e.clientX, e.clientY])
      }}
      onPointerMove={drag} onLostPointerCapture={e => pointers.current.delete(e.pointerId)}>
      <g transform={`translate(${width / 2 - view.x * scale} ${height / 2 - view.z * scale})`}>
        <g transform={`scale(${scale}) translate(${-x} ${-z})`}>
          {photo && site.aerial
            ? <image href={photo} aria-label={text.photo} preserveAspectRatio="none" x={site.aerial.x} y={site.aerial.z}
                width={site.aerial.width} height={site.aerial.depth} />
            : <Plan site={site} />}
        </g>
        <g className="local-pin" role="img" aria-label={text.marker}>
          <path d="M0 0C-2-3-13-15-13-22a13 13 0 1 1 26 0C13-15 2-3 0 0Z" fill="#ff7434" stroke="#fff" strokeWidth="2" />
          <circle cy="-22" r="5" fill="#fff" />
        </g>
      </g>
    </svg>
    <div className="local-compass" aria-label={text.north} role="img">N
      <svg width="16" height="18" viewBox="0 0 16 18" aria-hidden="true">
        <path d="M8 0 1 18 8 14Z" fill="currentColor" /><path d="M8 0 15 18 8 14Z" fill="var(--settings-accent)" />
      </svg>
    </div>
    <div className="local-scale"><span style={{ width: meters * scale }}>{meters} m</span></div>
    <span className="local-source">© IGN {photo ? 'BD ORTHO® · ' + site.aerial?.year
      : site.landscape ? 'BD TOPO® + BD ORTHO®' : 'BD TOPO®'} · Licence Ouverte 2.0</span>
    <div className="local-zoom">
      <button type="button" aria-label={copy.zoomIn} disabled={view.zoom >= 5} onClick={() => zoom(1.4)}>+</button>
      <button type="button" aria-label={copy.zoomOut} disabled={view.zoom <= .55} onClick={() => zoom(1 / 1.4)}>−</button>
    </div>
  </div>
}

export function LocalSiteMap({ site, resetRevision }: { site: LocalSite; resetRevision?: number }) {
  const { locale } = useLocale()
  const text = labels[locale]
  const [revision, reset] = useState(0)
  const [address, setAddress] = useState<string>()
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const [aerial, setAerial] = useState(false)
  const [photo, setPhoto] = useState<string>()
  const [photoFailed, setPhotoFailed] = useState(false)
  useEffect(() => {
    if (!aerial || photo) return
    let active = true
    readLocalPhoto().then(blob => {
      if (active) setPhoto(URL.createObjectURL(blob))
    }).catch(() => {
      if (active) { setPhotoFailed(true); setAerial(false) }
    })
    return () => { active = false }
  }, [aerial, photo])
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo) }, [photo])

  async function toggleAddress() {
    if (address) return setAddress(undefined)
    setLoading(true)
    setFailed(false)
    try { setAddress(await readLocalAddress()) }
    catch { setFailed(true) }
    finally { setLoading(false) }
  }

  return <div className="building-map local-map" data-map-state="ready">
    <Drawing key={`${resetRevision}-${revision}`} site={site} photo={aerial ? photo : undefined} />
    {site.aerial && <div className="local-photo-switch" role="group" aria-label={text.title}>
      <button type="button" aria-pressed={!aerial} onClick={() => setAerial(false)}>{text.plan}</button>
      <button type="button" aria-pressed={aerial} aria-busy={aerial && !photo}
        onClick={() => { setPhotoFailed(false); setAerial(true) }}>{text.photo}</button>
    </div>}
    <div className="building-map-context">
      <strong><i aria-hidden="true" />{text.title}</strong>
      <div role="status">{address && <p>{address}</p>}{failed && <p>{text.failure}</p>}
        {aerial && !photo && <p>{buildingMapCopy[locale].loading}</p>}{photoFailed && <p>{text.unavailable}</p>}</div>
      <div className="building-map-actions">
        <button type="button" onClick={() => reset(v => v + 1)}><span aria-hidden="true">⌖ </span>{buildingMapCopy[locale].recenter}</button>
        <button type="button" aria-expanded={!!address} disabled={loading} onClick={toggleAddress}>{address ? text.hide : text.show}</button>
      </div>
    </div>
  </div>
}
