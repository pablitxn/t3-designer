import { lazy, Suspense, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { libraryName } from '@t3-designer/asset-schema'
import { assetRevisions, libraryDimensions, libraryStill, modelOrientation, type LibraryEntry } from '../lib/asset-versions'
import { useUnits } from '../lib/useUnits'
import { WorkspaceIcon } from '../private/WorkspaceIcon'
import { SettingsIcon } from './SettingsDialog'

const tabs = ['library', 'activity'] as const
export type WorkshopTab = typeof tabs[number]

interface BrowserProps {
  tab: WorkshopTab
  onTab: (tab: WorkshopTab) => void
  activeCount: number
  families: LibraryEntry[]
  loading: boolean
  onSelect: (id: string | null) => void
  activity: ReactNode
  detail: ReactNode
}

function searchable(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('ø', 'o').trim()
}

const OrientedThumbnail = lazy(() => import('./OrientedThumbnail'))

export function CardImage({ entry }: { entry: LibraryEntry }) {
  const asset = entry.primary
  const still = libraryStill(entry)
  const root = useRef<HTMLSpanElement>(null)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    if (still || visible || !root.current) return
    const observer = new IntersectionObserver(([result]) => {
      if (result.isIntersecting) setVisible(true)
    })
    observer.observe(root.current)
    return () => observer.disconnect()
  }, [still, visible])
  const fallback = <img src={still ?? asset.files.preview} alt="" loading="lazy" decoding="async" />
  return <span ref={root} className="workshop-card-image" data-kind={still ? asset.kind : undefined}>
    {still || !visible ? fallback : <Suspense fallback={fallback}>
      <OrientedThumbnail key={asset.id} url={asset.files.model} orientation={modelOrientation(asset)} fallback={fallback} />
    </Suspense>}
  </span>
}

export function WorkshopBrowser({ tab, onTab, activeCount, families, loading, onSelect, activity, detail }: BrowserProps) {
  const { t } = useTranslation('assets')
  const { formatDimensions } = useUnits()
  const [query, setQuery] = useState<string | null>(null)
  const search = useRef<HTMLInputElement>(null)
  const searchToggle = useRef<HTMLButtonElement>(null)
  const previousCard = useRef<HTMLButtonElement>(null)
  const libraryTab = useRef<HTMLButtonElement>(null)
  const searching = query !== null
  const filter = searchable(query ?? '')
  const matches = filter ? families.filter(group => group.versions.some(asset =>
    searchable(libraryName(asset)).includes(filter) || searchable(asset.label).includes(filter))
    || group.modes.some(({ mode }) => searchable(t(`edit.modes.${mode}`)).includes(filter))) : families
  const showSearch = tab === 'library' && !detail && (families.length > 0 || searching)

  function switchTab(event: KeyboardEvent<HTMLButtonElement>) {
    const { key } = event
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) return
    event.preventDefault()
    const next = key === 'Home' ? 'library' : key === 'End' ? 'activity' : tab === 'library' ? 'activity' : 'library'
    onTab(next)
    document.getElementById(`workshop-tab-${next}`)?.focus()
  }

  function clearSearch() {
    setQuery('')
    requestAnimationFrame(() => search.current?.focus())
  }

  function closeSearch() {
    setQuery(null)
    searchToggle.current?.focus()
  }

  function backToGrid() {
    onSelect(null)
    requestAnimationFrame(() => {
      const target = previousCard.current?.isConnected ? previousCard.current : libraryTab.current
      target?.focus({ preventScroll: true })
      target?.scrollIntoView({ block: 'nearest' })
    })
  }

  return <>
    <div className="workshop-toolbar">
      <div role="tablist" aria-label={t('library.title')} className="workshop-tabs">
        {tabs.map(name => <button key={name} type="button" ref={name === 'library' ? libraryTab : undefined}
          role="tab" id={`workshop-tab-${name}`} aria-controls={`workshop-panel-${name}`} aria-selected={tab === name}
          tabIndex={tab === name ? 0 : -1} onKeyDown={switchTab} onClick={() => onTab(name)}>
          {name === 'activity' && <WorkspaceIcon name="history" size={21} />}
          {t(`workshop.${name}`)}
          {name === 'library' && !loading && <span className="workshop-count" aria-live="polite">
            <span aria-hidden="true">{matches.length}</span><span className="sr-only">{t('library.count', { count: matches.length })}</span>
          </span>}
          {name === 'activity' && activeCount > 0 && <span className="workshop-count">{activeCount}</span>}
        </button>)}
      </div>
      {showSearch && <div className="workshop-search" data-open={searching || undefined} onKeyDown={event => {
        if (searching && event.key === 'Escape' && !event.nativeEvent.isComposing) {
          event.preventDefault()
          closeSearch()
        }
      }}>
        <button ref={searchToggle} type="button" className="workshop-search-toggle" aria-expanded={searching} aria-controls="workshop-query"
          aria-label={t('workshop.search')} title={t(searching ? 'workshop.closeSearch' : 'workshop.search')} onClick={searching ? closeSearch : clearSearch}>
          <WorkspaceIcon name="search" size={21} />
        </button>
        <input id="workshop-query" ref={search} hidden={!searching} type="search" value={query ?? ''} onChange={event => setQuery(event.target.value)}
          aria-label={t('workshop.search')} />
        {query && <button className="workshop-search-clear" type="button" aria-label={t('workshop.clear')} onClick={clearSearch}><SettingsIcon close /></button>}
      </div>}
    </div>
    <div id="workshop-panel-library" role="tabpanel" aria-labelledby="workshop-tab-library" hidden={tab !== 'library'}>
      {detail && <>
        <button type="button" className="workshop-back" onClick={backToGrid}><WorkspaceIcon name="back" size={18} />{t('workshop.back')}</button>
        {detail}
      </>}
      <section hidden={!!detail} className="workshop-library" aria-label={t('library.title')}>
        {loading ? <p role="status">{t('connection.checking')}</p>
        : !families.length ? <div className="workshop-empty">
          <WorkspaceIcon name="assets" size={44} /><h3>{t('library.emptyTitle')}</h3><p>{t('library.emptyDescription')}</p>
        </div>
        : !matches.length ? <div className="workshop-empty">
          <p role="status">{t('workshop.noResults')}</p>
          <button type="button" className="workshop-text-button" onClick={clearSearch}>{t('workshop.showAll')}</button>
        </div>
        : <div className="workshop-grid">{matches.map(family => {
          const asset = family.primary
          const revisions = assetRevisions(family)
          const name = libraryName(asset)
          const [width, , depth] = asset.dimensions
          // Keep the full label for search and accessibility. Omit an exact size repeated just below it.
          const size = ` · ${formatDimensions([width, depth], 'compact')}`
          const title = !asset.library?.name && name.endsWith(size) ? name.slice(0, -size.length) : name
          return <button type="button" className="workshop-card" key={family.key} title={name}
            aria-label={t('library.select', { label: name })} onClick={event => {
              previousCard.current = event.currentTarget
              onSelect(asset.id)
            }}>
            <CardImage entry={family} />
            <span className="workshop-card-caption">
              <span className="workshop-card-title">{title.replaceAll(' · ', '\u00a0· ')}</span>
              <span className="workshop-card-dimensions">{formatDimensions(libraryDimensions(asset), 'compact')}</span>
              {family.modes.length > 1 ? <span className="workshop-card-versions">
                {t('edit.configurations', { count: family.modes.length })}
              </span> : revisions.length > 1 && <span className="workshop-card-versions">{t('revision.versions', { count: revisions.length })}</span>}
            </span>
          </button>
        })}</div>}
      </section>
    </div>
    <div id="workshop-panel-activity" role="tabpanel" aria-labelledby="workshop-tab-activity" hidden={tab !== 'activity'}>
      {activity}
    </div>
  </>
}
