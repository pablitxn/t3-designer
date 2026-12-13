import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { publicAssetCategories, type PublicAssetCategory } from '../data/public-assets'
import './public-category-filter.css'

export type CategoryFilter = 'all' | PublicAssetCategory

export function PublicCategoryFilter({ value, onChange }: {
  value: CategoryFilter
  onChange: (category: CategoryFilter) => void
}) {
  const { t } = useTranslation('assets')
  const name = useId()
  return <div className="public-category-filter" role="radiogroup" aria-label={t('publicDemo.categories.label')}>
    {(['all', ...publicAssetCategories] as const).map(category => <label key={category}>
      <input type="radio" name={name} value={category} checked={category === value} onChange={() => onChange(category)} />
      <span>{t(`publicDemo.categories.${category}`)}</span>
    </label>)}
  </div>
}
