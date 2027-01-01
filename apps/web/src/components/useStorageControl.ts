import { useCallback, useMemo, useState } from 'react'

type Mechanism = 'lift' | 'drawers' | 'drawer'
const labels = {
  lift: ['library.openStorage', 'library.closeStorage'],
  drawers: ['library.openDrawers', 'library.closeDrawers'],
  drawer: ['library.openDrawer', 'library.closeDrawer'],
} as const
export type BedLayer = 'dressed' | 'mattress' | 'slats'
export type StorageControl = { open: boolean; onState: (kind: Mechanism | null) => void; bedLayer?: BedLayer }

/** Preview choices stay local to the selected model and never enter a saved layout. */
export function useStorageControl() {
  const [kind, setKind] = useState<Mechanism | null>(null)
  const [open, setOpen] = useState(false)
  const [bedLayer, setBedLayer] = useState<BedLayer>('dressed')
  const onState = useCallback((value: Mechanism | null) => {
    setKind(value)
    setOpen(false)
    setBedLayer('dressed')
  }, [])
  const label = labels[kind ?? 'lift'][open ? 1 : 0]
  const control = useMemo(() => ({ open, onState }), [open, onState])
  return { kind, label, bedLayer, setBedLayer, toggle: () => setOpen(value => !value), control }
}
