import { cloneElement, createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactElement, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { CanvasProps } from '@react-three/fiber'

type Viewer = 'building' | 'apartment'
type Surface = ReactElement<CanvasProps>
const retentionMs = 30_000

function useSurface() {
  const [canvas, setCanvas] = useState<Surface | null>(null)
  const [slot] = useState(() => {
    const container = document.createElement('div')
    container.style.display = 'contents'
    let timer: number | undefined
    let editing = false
    return {
      container,
      show(node: Surface, hasEditor: boolean) {
        window.clearTimeout(timer)
        editing = hasEditor
        setCanvas(node)
      },
      hide() {
        container.remove()
        if (editing) { setCanvas(null); return }
        // A detached renderer must not keep drawing through damping or
        // updates to the shared lamp. Drop the whole root after a short visit.
        setCanvas(node => node && cloneElement(node, { frameloop: 'never' }))
        timer = window.setTimeout(() => setCanvas(null), retentionMs)
      },
      dispose() { window.clearTimeout(timer) },
    }
  })
  // Clear the timer after the host's layout cleanup has detached the canvas.
  useEffect(() => slot.dispose, [slot])
  return { slot, portal: canvas && createPortal(canvas, slot.container) }
}

type Slot = ReturnType<typeof useSurface>['slot']
const Surfaces = createContext<Record<Viewer, Slot> | null>(null)

/** Reuse at most two demand-rendered public canvases on desktop. Menus,
 * editors, labels, walkthroughs and account data stay outside this cache. */
export function PublicCanvases({ children }: { children: ReactNode }) {
  const building = useSurface(), apartment = useSurface()
  const [slots] = useState(() => {
    const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
    if (!matchMedia('(pointer: fine)').matches || (memory && memory <= 4)) return null
    return { building: building.slot, apartment: apartment.slot }
  })
  return <Surfaces.Provider value={slots}>
    {children}
    {building.portal}
    {apartment.portal}
  </Surfaces.Provider>
}

export function PublicCanvas({ viewer, children, editing = false }: { viewer: Viewer; children: Surface; editing?: boolean }) {
  const slot = useContext(Surfaces)?.[viewer]
  const host = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!slot) return
    host.current!.append(slot.container)
    return slot.hide
  }, [slot])
  useLayoutEffect(() => { slot?.show(children, editing) }, [slot, children, editing])
  return slot ? <div ref={host} style={{ display: 'contents' }} /> : children
}
