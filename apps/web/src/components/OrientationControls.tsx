import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Orientation } from '@t3-designer/scene-schema'
import { WorkspaceIcon } from '../private/WorkspaceIcon'
import './orientation.css'

const presets = [
  { name: 'upright', pitch: 0, roll: 0 },
  { name: 'flat', pitch: -Math.PI / 2, roll: 0 },
  { name: 'side', pitch: 0, roll: -Math.PI / 2 },
  { name: 'inverted', pitch: 0, roll: Math.PI },
] as const

type Props = {
  value: Orientation
  onChange: (orientation: Orientation) => void
  disabled?: boolean
  placement?: boolean
}

function PoseIcon({ pitch, roll }: { pitch: number; roll: number }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
    {pitch ? <path d="M3 16 8 8h13l-5 8H3v2h13l5-8V8M9 10h8" /> :
      <g transform={`rotate(${-roll * 180 / Math.PI} 12 12)`}>
        <rect x="6" y="3" width="12" height="18" rx="2.5" /><path d="M9.5 6.5h5" />
      </g>}
  </svg>
}

export function OrientationControls({ value, onChange, disabled, placement = false }: Props) {
  const { t } = useTranslation('assets')
  const [reset, setReset] = useState(0)
  const [pitch, yaw, roll] = value
  const title = t(placement ? 'edit.orientation' : 'edit.defaultOrientation')

  function preset(orientation: Orientation) {
    setReset(count => count + 1)
    onChange(orientation)
  }

  return <div className="orientation-controls" role="group" aria-label={title}>
    {!placement && <div className="orientation-heading">
      <span>{title}</span>
      <button type="button" disabled={disabled} title={t('edit.resetOrientation')} aria-label={t('edit.resetOrientation')}
        onClick={() => preset([0, 0, 0])}><WorkspaceIcon name="restore" size={17} /></button>
    </div>}
    <div className="orientation-presets">
      {presets.map(option => <button key={option.name} type="button" disabled={disabled}
        aria-pressed={Math.cos(pitch - option.pitch) > 1 - 1e-10 && Math.cos(roll - option.roll) > 1 - 1e-10}
        onClick={() => preset([option.pitch, yaw, option.roll])}>
        <PoseIcon {...option} />{t(`edit.${option.name}`)}
      </button>)}
    </div>
    <div className="orientation-angles">
      {['X', 'Y', 'Z'].map((axis, index) => {
        // The placement inspector already has a yaw control and a 90° shortcut.
        if (placement && axis === 'Y') return null
        const degrees = Number((value[index] * 180 / Math.PI).toFixed(3))
        const label = t('edit.angle', { axis })
        function change(input: HTMLInputElement) {
          if (!input.validity.valid || input.valueAsNumber === degrees) return
          const next: Orientation = [...value]
          next[index] = input.valueAsNumber * Math.PI / 180
          onChange(next)
        }
        return <label key={axis} title={label}>{axis}
          <input type="number" key={placement ? degrees : reset} defaultValue={degrees} required min={-360} max={360} step="any"
            aria-label={label} disabled={disabled} onChange={event => { if (!placement) change(event.currentTarget) }}
            onKeyDown={event => { if (placement && event.key === 'Enter') event.currentTarget.blur() }}
            onBlur={event => {
              if (!placement) return
              change(event.currentTarget)
              event.currentTarget.value = String(degrees)
            }} />
          <span aria-hidden="true">°</span>
        </label>
      })}
    </div>
  </div>
}
