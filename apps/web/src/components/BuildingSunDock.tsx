import { useId, useRef, useState, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocale } from '../i18n/useLocale'
import type { SolarStudy } from '../lib/useSolarStudy'
import { buildingStudioCopy } from './building-studio-copy'
import { SolarTimeline } from './SolarTimeline'
import { StudioIcon } from './StudioIcon'
import './building-sun-dock.css'

export function BuildingSunDock({ solar, note, hidden }: { solar: SolarStudy; note: string; hidden: boolean }) {
  const { t } = useTranslation('workspace')
  const { locale } = useLocale()
  const copy = buildingStudioCopy[locale]
  const panelId = useId()
  const helpId = useId()
  const [folded, setFolded] = useState(false)
  const [position, setPosition] = useState(50)
  const drag = useRef<{ startX: number; width: number; position: number; moved: boolean } | null>(null)
  if (hidden) return null
  const label = folded ? `${copy.unfoldSun} · ${solar.time}` : copy.foldSun

  function move(percent: number) {
    setPosition(Math.max(0, Math.min(100, percent)))
  }

  function startDrag(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0) return
    drag.current = null
    const rail = event.currentTarget.parentElement
    if (!folded || !rail?.clientWidth) return
    drag.current = { startX: event.clientX, width: rail.clientWidth, position, moved: false }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function dragClock(event: PointerEvent<HTMLButtonElement>) {
    const gesture = drag.current
    if (!gesture || !event.currentTarget.hasPointerCapture(event.pointerId)) return
    const dx = event.clientX - gesture.startX
    if (!gesture.moved && Math.abs(dx) < 5) return
    gesture.moved = true
    move(gesture.position + 100 * dx / gesture.width)
  }

  return <div className="building-sun-dock" data-folded={folded}>
    <div className="sun-dock-rail">
      <button className="sun-dock-toggle" type="button" aria-expanded={!folded} aria-controls={panelId}
        aria-label={label} title={folded ? copy.moveSun : label} aria-description={folded ? copy.moveSun : undefined}
        style={{ left: folded ? `${position}%` : undefined }}
        onPointerDown={startDrag} onPointerMove={dragClock}
        onClick={event => {
          if (event.detail && drag.current?.moved) return
          setFolded(previous => !previous)
        }}
        onKeyDown={event => {
          if (!folded || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return
          event.preventDefault()
          move(position + (event.key === 'ArrowRight' ? 10 : -10))
        }}>
        <span><StudioIcon name={solar.sun.isDaylight ? 'sun' : 'dark'} />{solar.time}</span>
        <StudioIcon name="down" size={18} />
      </button>
    </div>
    <div id={panelId} className="sun-dock-panel" inert={folded}>
      <SolarTimeline solar={solar} />
    </div>
    <button className="building-help" type="button" popoverTarget={helpId} aria-label={copy.help} title={copy.help}>
      <StudioIcon name="help" size={19} />
    </button>
    <div className="building-help-card" popover="auto" id={helpId} role="group" aria-label={copy.help}>
      <strong><StudioIcon name="mouse" />{t('building.navigationHelp')}</strong>
      <p>{copy.touch}</p>
      <small>{note}</small>
    </div>
  </div>
}
