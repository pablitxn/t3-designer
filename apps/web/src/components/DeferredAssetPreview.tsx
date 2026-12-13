import { useTranslation } from 'react-i18next'
import { pageWithFallback } from '../lib/route-page'

// Both galleries can warm the viewer without requesting a model or creating a renderer.
export const AssetModelPreview = pageWithFallback(
  () => import('./AssetModelPreview').then(module => module.AssetModelPreview),
  function Loading() {
    const { t } = useTranslation('assets')
    return <p className="workshop-canvas-message" role="status">{t('library.loading')}</p>
  },
)
