import type { Health } from '@t3-designer/asset-schema'

export function generationAvailable(health?: Health | null) {
  return health?.generationEnabled !== false && !!health?.codex?.available && health.codex.authenticated && !health.codex.issue && !!health.blender?.available
}
