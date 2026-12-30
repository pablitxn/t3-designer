import type { Group } from 'three'

export type VisitPlatform = 'apple' | 'webxr' | 'insecure' | 'viewer'

export async function visitPlatform(): Promise<VisitPlatform> {
  const link = document.createElement('a')
  if (link.relList.supports?.('ar')) return 'apple'
  if (!window.isSecureContext) return 'insecure'
  try {
    if (await navigator.xr?.isSessionSupported('immersive-ar')) return 'webxr'
  } catch {
    // A browser permission policy can also reject the availability query.
  }
  return 'viewer'
}

/** Convert the authenticated model locally. No public asset link or camera data is needed. */
export async function quickLookFile(model: Group) {
  const { USDZExporter } = await import('three/addons/exporters/USDZExporter.js')
  const bytes = await new USDZExporter().parseAsync(model, {
    quickLookCompatible: true, onlyVisible: true, maxTextureSize: 1024,
  })
  return new Blob([bytes], { type: 'model/vnd.usdz+zip' })
}
