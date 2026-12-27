import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { useLocale } from '../../i18n/useLocale'
import { paths, type IconName } from './icons'

export function Icon({ name, size = 19 }: { name: IconName; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { icon?: IconName; size?: number; active?: boolean; label?: string }

export function Button({ icon, size, className = '', label, active, children, ...props }: ButtonProps) {
  return <button type="button" className={`btn ${className}${active ? ' active' : ''}${children == null ? ' icon' : ''}`}
    title={label} aria-label={label} aria-pressed={active} {...props}>
    {icon && <Icon name={icon} size={size} />}{children}
  </button>
}

export function Row({ icon, art, title, sub, onClick, end, active, disabled }: {
  icon?: IconName; art?: ReactNode; title: string; sub?: ReactNode; onClick: () => void; end?: ReactNode; active?: boolean; disabled?: boolean
}) {
  return <button type="button" disabled={disabled} onClick={onClick} aria-pressed={active} className={active ? 'row active' : 'row'}>
    {art ?? (icon && <Icon name={icon} size={21} />)}
    <span className="stretch"><strong>{title}</strong>{sub && <small>{sub}</small>}</span>
    {end ?? <Icon name={active ? 'check' : 'right'} size={16} />}
  </button>
}

export function Toggle({ title, sub, on, change, disabled }: {
  title: string; sub?: ReactNode; on: boolean; change: (checked: boolean) => void; disabled?: boolean
}) {
  return <button type="button" disabled={disabled} onClick={() => change(!on)} aria-label={title} aria-checked={on}
    role="switch" className="row toggle">
    <span className="stretch"><strong>{title}</strong>{sub && <small>{sub}</small>}</span><b className="switch" />
  </button>
}

export function Tabs<Key extends string>({ values, value, change, className = '' }: {
  values: Partial<Record<Key, ReactNode>>; value: Key; change: (key: Key) => void; className?: string
}) {
  return <div className={'tabs ' + className}>{(Object.keys(values) as Key[]).map(key =>
    <Button key={key} active={key === value} onClick={event => {
      const el = event.currentTarget, bar = el.parentElement
      if (bar) bar.scrollLeft += el.getBoundingClientRect().left - bar.getBoundingClientRect().left - (bar.clientWidth - el.clientWidth) / 2
      change(key)
    }}>{values[key]}</Button>)}</div>
}

export function Search({ value, change, label }: { value: string; change: (query: string) => void; label: string }) {
  return <label className="search"><Icon name="search" size={17} />
    <input aria-label={label} type="search" placeholder={label} value={value} onChange={event => change(event.target.value)} />
  </label>
}

export function Modal({ title, children, close, className = '', back, open = true }: {
  title: string; children: ReactNode; close: () => void; className?: string; back?: () => void; open?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const { locale } = useLocale()
  useEffect(() => {
    const dialog = ref.current
    if (!dialog || !open) return
    dialog.showModal()
    return () => dialog.close()
  }, [open])
  return <dialog ref={ref} className={'modal ' + className} aria-label={title}
    onCancel={event => { event.preventDefault(); close() }}
    onClick={event => {
      if (event.target !== ref.current) return
      const r = event.currentTarget.getBoundingClientRect()
      if (event.clientX < r.x || event.clientX > r.right || event.clientY < r.y || event.clientY > r.bottom) close()
    }}>
    <div className="bar dialoghead">
      {back && <Button icon="back" label={{ es: 'Atrás', fr: 'Retour', en: 'Back' }[locale]} onClick={back} />}
      <h2 className="stretch">{title}</h2>
      <Button label={{ es: 'Cerrar', fr: 'Fermer', en: 'Close' }[locale]} icon="close" onClick={close} />
    </div>
    {children}
  </dialog>
}

export function Field({ name, children }: { name: ReactNode; children: ReactNode }) {
  return <label className="field">{name}{children}</label>
}

export function Hint({ children, icon = 'info' }: { children: ReactNode; icon?: IconName }) {
  return <div className="hint"><Icon name={icon} size={17} /><span>{children}</span></div>
}
