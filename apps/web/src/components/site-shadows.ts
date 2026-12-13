import { createContext } from 'react'

// Interior views tightly crop the shadow map to the rooms. Sampling that
// map on the landscape would draw the rectangular crop across the terrain.
// This switch only controls receivers. The physical casters stay in place.
export const SiteShadowCoverage = createContext(false)
