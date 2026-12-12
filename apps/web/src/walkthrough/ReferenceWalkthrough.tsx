import { useMemo } from 'react'
import type { Fixture } from '@t3-designer/scene-schema'
import type { SolarStudy } from '../lib/useSolarStudy'
import { Walkthrough, type WalkMemory } from './Walkthrough'
import { publicScene } from '../lib/public-scene'

// Only the public demo persists its viewpoint for this tab's lifetime.
const visit: { current: WalkMemory | null } = { current: null }

export function ReferenceWalkthrough({ solar, fixtures, onClose }: { solar: SolarStudy; fixtures: Fixture[]; onClose: () => void }) {
  const snapshot = useMemo(() => publicScene(fixtures), [fixtures])
  return <Walkthrough memory={visit} snapshot={snapshot} initialMoment={solar.moment} reference onClose={onClose} />
}
