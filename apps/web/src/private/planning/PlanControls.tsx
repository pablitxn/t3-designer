import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { type PlanItem } from '@t3-designer/scene-schema'
import { previewImage, type CatalogAsset } from './model'

const paths = {
  wish: 'M12 20.5 3.7 12a5.5 5.5 0 0 1 7.8-7.7l.5.6.5-.6a5.5 5.5 0 0 1 7.8 7.7Z',
  limit: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 11v5m0-9v.5',
  edit: 'M4 16 16.5 3.5a1 1 0 0 1 1.5 0l2.5 2.5a1 1 0 0 1 0 1.5L8 20l-5 1ZM14 6l4 4',
  renovation: 'm3 20 8-8m3-3 3-3-3-3H9L7 5l3 2-1 1 6 6 2-2 2 2 2-2-4-4M2 19l3 3',
  doors: 'M3 21h18M5 21V3h14v18M9 12h1',
  windows: 'M3 4h18v16H3zM12 4v16M3 11h18',
  furniture: 'M5 11V7q0-3 3-3h8q3 0 3 3v4M3 18V12a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v6H3ZM6 18v2m12-2v2',
  paint: 'M4 3h13a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM18 6h2a1 1 0 0 1 1 1v4l-10 2v3M9 16h4v5H9Z',
  appliances: 'M6 3h12q1 0 1 1v16q0 1-1 1H6q-1 0-1-1V4q0-1 1-1ZM5 11h14M8 7v1m0 6v2',
  services: 'm3 3 3 1 4 5-1 1-5-4-1-3Zm6 6 12 12M14 8a5 5 0 0 1 6-6l-3 3 2 2 3-3a5 5 0 0 1-6 6l-3 3m-3-1-8 8 2 2 8-8',
  materials: 'm2 8 10-5 10 5-10 5L2 8Zm0 4 10 5 10-5M2 16l10 5 10-5',
  lighting: 'M10 21h4m-5-4h6v-2a7 7 0 1 0-6 0v2Z',
  decor: 'M4 3h16v18H4zM4 17l6-6 4 4 2-2 4 4M16 8a1 1 0 1 0-2 0 1 1 0 0 0 2 0Z',
  other: 'M4 7l8-4 8 4v10l-8 4-8-4ZM4 7l8 4 8-4m-8 4v10',
  chevron: 'm9 5 7 7-7 7', close: 'M5 5l14 14M19 5 5 19',
} as const

export function PlanIcon({ name, size = 17 }: { name: keyof typeof paths; size?: number }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true" width={size} height={size} fill="none" stroke="currentColor"
    strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7"><path d={paths[name]} /></svg>
}

export function Thumbnail({ category, asset }: { category: PlanItem['category']; asset?: CatalogAsset }) {
  const [failed, setFailed] = useState('')
  const image = asset && previewImage(asset)
  return <span className="planning-thumbnail">{image && image !== failed
    ? <img alt="" src={image} loading="lazy" onError={() => setFailed(image)} />
    : <PlanIcon name={category} size={26} />}</span>
}

export function PlanDialog({ title, close, onClose, wide, busy, children }: {
  title: string; close: string; onClose: () => void; wide?: boolean; busy?: boolean; children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useLayoutEffect(() => {
    const element = dialog.current!
    element.showModal()
    element.querySelector<HTMLElement>('[data-initial-focus]')?.focus({ preventScroll: true })
    return () => element.close()
  }, [])
  return <dialog className={`planning-dialog${wide ? ' planning-wide' : ''}`} ref={dialog} aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); if (!busy) onClose() }}>
    <header><h2 id={titleId}>{title}</h2><button aria-label={close} type="button" disabled={busy} onClick={onClose}><PlanIcon name="close" size={20} /></button></header>
    {children}
  </dialog>
}
