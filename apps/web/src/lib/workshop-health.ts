import type { Health } from '@t3-designer/asset-schema'

export function generationAvailable(health?: Health | null) {
  return health?.generationEnabled !== false && !!health?.codex?.authenticated && !!health.blender?.available
}
