import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { libraryName, type Asset } from '@t3-designer/asset-schema'
import { getAssetMobility, orientedDimensions } from '@t3-designer/scene-schema'
import { editorCopy } from '../../editor/copy'
import { getActiveLayout, type EditorSnapshot } from '../../editor/model'
import { CardImage } from '../../components/WorkshopBrowser'
import { useLocale } from '../../i18n/useLocale'
import { assetRevisions, libraryDimensions, libraryEntries, type LibraryEntry } from '../../lib/asset-versions'
import { useUnits } from '../../lib/useUnits'
import { request } from '../api'
import { attachLibraryModel } from '../attach-library-model'
import { getPrivateCopy } from '../copy'
import { useCatalogLabels } from '../planning/useCatalogLabels'
import { matchText, type CatalogAsset } from '../planning/model'
import { RouteLink } from '../WorkspaceNavigation'
import { Button, Field, Hint, Icon, Modal, Search, Tabs } from './controls'
import { designCopy, studioCopy } from './copy'
import { Thumbnail, type CatalogProps } from './DesignPanels'
import type { StudioControls } from './navigation'
import { modelTypes, pagesCopy } from './pages-copy'
import { PreviewContext } from './preview-context'
import { useRooms } from './useRooms'
import './pages.css'

const Workshop = lazy(() => import('../../components/AssetsExplorer').then(module => ({ default: module.AssetsExplorer })))

type Props = CatalogProps & {
  workspace: StudioControls; scene: EditorSnapshot; roomId: string | null; readOnly: boolean
  onPlace: (assetId: string, room: string) => boolean
  onPlan?: (assetId: string, label: string, room: string) => boolean
}
type Tab = 'mine' | 'placed' | 'work'
type Card = { id: string; label: string; kind: string; size: string } & (
  { source: 'library'; entry: LibraryEntry } | { source: 'project'; asset: CatalogAsset }
)

function Image({ card, large }: { card: Card; large?: boolean }) {
  if (card.source === 'project') return <Thumbnail asset={card.asset} large={large} />
  return <span className={large ? 'product' : 'thumb'}>
    {card.entry.primary.files?.preview ? <CardImage entry={card.entry} /> : <Icon name="cube" size={large ? 52 : 25} />}
  </span>
}

export function StudioLibrary({ workspace, scene, roomId, readOnly, projectId, onPlace, onPlan, onCatalogChange, onBusyChange }: Props) {
  const { locale } = useLocale(), c = getPrivateCopy(locale), d = designCopy[locale], s = studioCopy[locale], p = pagesCopy[locale]
  const { t } = useTranslation('assets')
  const { formatDimensions } = useUnits()
  const { name } = useRooms(scene.apartment)
  const labels = useCatalogLabels(scene)
  const [tab, setTab] = useState<Tab>('mine')
  const [query, search] = useState('')
  const [library, setLibrary] = useState<Asset[]>()
  const [failed, setFailed] = useState(false)
  const [choice, pick] = useState<{ source: Card['source']; id: string }>()
  const [revision, setRevision] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const rooms = scene.apartment.rooms
  const [room, setRoom] = useState(() => rooms.find(r => r.id === roomId)?.id ?? rooms.find(r => r.id === 'living')?.id ?? rooms[0]?.id)
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (tab !== 'mine') return
    const abort = new AbortController()
    setFailed(false)
    void request<{ assets: Asset[] }>('/api/assets', { signal: abort.signal }).then(({ assets }) => {
      if (!abort.signal.aborted) setLibrary(assets)
    }).catch(() => { if (!abort.signal.aborted) setFailed(true) })
    return () => abort.abort()
  }, [tab])

  const personal = libraryEntries(library ?? []).flatMap(entry => {
    const card = (asset: Asset, kind: string): Card => ({
      id: asset.id, label: libraryName(asset), kind, size: formatDimensions(libraryDimensions(asset), 'compact'),
      source: 'library', entry: { ...entry, primary: asset },
    })
    return entry.modes.length > 1
      ? entry.modes.map(({ asset, mode }) => card(asset, t(`edit.modes.${mode}`)))
      : [card(entry.primary, modelTypes[entry.primary.kind]?.[locale] ?? p.piece)]
  })
  const attached = scene.assets.map((asset): Card => ({
    id: asset.id, label: labels.model(asset), kind: getAssetMobility(asset) === 'movable' ? editorCopy[locale].movable : p.fixed,
    size: formatDimensions(orientedDimensions(asset.dimensions, asset.defaultOrientation ?? [0, 0, 0]), 'compact'),
    source: 'project', asset,
  })).sort((a, b) => Number(a.kind === p.fixed) - Number(b.kind === p.fixed))
  const cards = tab === 'mine' ? personal : attached
  const filtered = cards.filter(item => matchText([item.label, item.kind, item.size].join(' ')).includes(matchText(query)))
  const selected = choice && (choice.source === 'project' ? attached : personal).find(item => item.id === choice.id)
  const versions = selected?.source === 'library' ? assetRevisions(selected.entry) : []
  const source = versions.find(item => item.id === revision) ?? versions[0]
  const preview = source && selected?.source === 'library' ? { ...selected, entry: { ...selected.entry, primary: source } } : selected

  async function attach() {
    if (!source || busy || readOnly) return
    setBusy(true)
    onBusyChange(true)
    setError('')
    try {
      const result = await attachLibraryModel(projectId, scene, source)
      if (!root.current) return
      if (result.scene !== scene) onCatalogChange(result.scene)
      pick({ source: 'project', id: result.assetId })
    } catch { setError(c.genericError) }
    finally { setBusy(false); onBusyChange(false) }
  }
  function toggle(next: Tab) {
    if (tab === 'work') setLibrary(undefined)
    setTab(next)
    search('')
  }
  return <div ref={root} className="paper libPage">
    <div className="pageWidth">
      <div className="bar">
        <Button icon="back" onClick={() => workspace.go('editor')}>{s.design}</Button>
        <Button icon="plus" className="primary" onClick={() => toggle('work')}>{d.create}</Button>
      </div>
      <h1>{c.assets}</h1>
      <Tabs values={{ mine: d.library + (library ? ' · ' + personal.length : ''), placed: d.placed, work: p.workshop }}
        value={tab} change={toggle} />
      {tab === 'work' ? <section className="native-ui studio-workshop">
        <Suspense fallback={<p role="status">{c.loading}</p>}><Workshop /></Suspense>
      </section> : <PreviewContext.Provider value={{ gl: null, projectId }}>
        <div className="bar catalog-tools">
          <Search label={p.search} value={query} change={search} />
          <RouteLink className="btn manage" href="/app/assets">{p.manage}<Icon name="arrow" size={16} /></RouteLink>
        </div>
        <div className={'librarygrid' + (tab === 'placed' ? ' studio-catalog' : '')}>
          {filtered.map(item => <button key={item.source + item.id} className="piece" type="button" data-asset-id={item.id}
            onClick={() => { pick({ source: item.source, id: item.id }); setRevision(item.id); setError('') }}>
            <Image card={item} /><strong>{item.label}</strong><span>{item.kind}</span><small>{item.size}</small>
          </button>)}
        </div>
        {tab === 'mine' && failed ? <p role="alert">{c.unavailable}</p>
          : tab === 'mine' && !library ? <p role="status">{c.loading}</p>
            : !filtered.length && <p>{tab === 'mine' && !cards.length ? p.empty : d.noResults}</p>}
        {selected && preview && <Modal title={selected.label} className="side light" close={() => { if (!busy) pick(undefined) }}>
          <div className="stack">
            <Image card={preview} large />
            <h3>{selected.kind}</h3>
            <div><strong>{source ? formatDimensions(libraryDimensions(source), 'compact') : selected.size}</strong>
              <small>{d.dimensions}</small></div>
            {versions.length > 1 && <Field name={t('revision.history')}>
              <select value={source.id} disabled={busy} onChange={event => setRevision(event.target.value)}>
                {versions.map(item => <option key={item.id} value={item.id}>{t('revision.version', { count: item.revision ?? 1 })}</option>)}
              </select>
            </Field>}
            {!readOnly && <Field name={d.room}><select aria-label={editorCopy[locale].room} value={room} disabled={busy} onChange={event => setRoom(event.target.value)}>
              {rooms.map(r => <option key={r.id} value={r.id}>{name(r.id)}</option>)}
            </select></Field>}
            {selected.source === 'library' ? <>
              <Hint>{p.private}</Hint>
              {(busy || !readOnly) && <Button icon="plus" className="primary" disabled={busy || !source}
                onClick={() => void attach()}>{busy ? c.pending : p.add}</Button>}
            </> : <>
              {!readOnly && getAssetMobility(selected.asset) === 'movable' &&
                <Button icon="plus" className="primary" disabled={!room}
                  onClick={() => { if (!onPlace(selected.id, room)) setError(c.genericError) }}>
                  {d.addTo} {getActiveLayout(scene).name}
                </Button>}
              {!readOnly && onPlan && <Button icon="table" className="outline" disabled={!room}
                onClick={() => { if (!onPlan(selected.id, selected.label, room)) setError(c.genericError) }}>{d.planning}</Button>}
              <Hint>{p.shared}</Hint>
              <details><summary>{p.details}</summary><p>{selected.label} · {selected.size}</p>
                {selected.asset.dimensionalStatus === 'estimated' && <p>{p.dimensions}</p>}
              </details>
            </>}
            {error && <p role="alert">{error}</p>}
          </div>
        </Modal>}
      </PreviewContext.Provider>}
    </div>
  </div>
}
