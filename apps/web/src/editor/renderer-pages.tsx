import type { ComponentType } from 'react'
import { useTranslation } from 'react-i18next'
import { pageWithFallback } from '../lib/route-page'
import { supportsWebGL2 } from '../lib/webgl-capabilities'

function rendererPage<Props extends object>(load: () => Promise<ComponentType<Props>>) {
  return pageWithFallback(load, function Loading() {
    const { t } = useTranslation('assets')
    return <p className="workspace-pending tw:grid tw:h-full tw:place-items-center tw:m-0 tw:text-sm" role="status">{t('library.loading')}</p>
  })
}

export const EditorScene = rendererPage(() => import('./EditorScene').then(module => module.EditorScene))
export const FloorPlanFallback = rendererPage(() => import('../components/ApartmentFallback').then(module => module.FloorPlanFallback))

// The viewport checks support again on mount in case capabilities change during loading.
export function preloadRenderer() {
  const renderer = supportsWebGL2() ? EditorScene : FloorPlanFallback
  renderer.preload()
}
