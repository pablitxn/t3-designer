import { FamilyIcon } from './FamilyIcon'
import './demo-lamp-button.css'

export function DemoLampButton({ label, on, onChange, walkthrough = false }: {
  label: string; on: boolean; onChange: (enabled: boolean) => void; walkthrough?: boolean
}) {
  return <button type="button" className={walkthrough ? 'demo-lamp' : 'viewer-action demo-lamp'}
    aria-label={label} aria-pressed={on} aria-keyshortcuts={walkthrough ? 'L' : undefined}
    title={walkthrough ? label + ' · L' : label} onClick={() => onChange(!on)}>
    <FamilyIcon name="lamp"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 17c0-3-3-3.5-3-7a6 6 0 1 1 12 0c0 3.5-3 4-3 7Z" fill={on ? 'currentColor' : 'none'} />
      <path d="M9.5 20h5M11 22.5h2" />
      {on && <path d="M2 10h1M4 3l1 1M20 3l-1 1M21 10h1" />}
    </svg></FamilyIcon>
    {!walkthrough && <span>{label}</span>}
  </button>
}
