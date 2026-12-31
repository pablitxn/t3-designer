import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import type { DossierSource, DossierStatus } from '../data/dossier'
import { BUILDING_SITE, SITE_BUILDINGS, SITE_PARCEL } from '../data/building-site'
import { DEMO_LOCATION } from '../data/demo-location'
import { localSite } from '../data/local-site'
import { t3Apartment } from '../data/t3'
import { useLocale } from '../i18n/useLocale'
import { useUnits } from '../lib/useUnits'
import { roomLabel } from '../i18n/workspace-labels'
import { localizeDossier, matchesDossierQuery as matches, type LocalizedFact } from '../i18n/dossier-content'
import { resources } from '../i18n/resources'
import { i18n } from '../i18n/instance'
import { supportedLocales } from '../i18n/locale'
import { BuildingMap } from './BuildingMap'
import { localDossierCopy } from './local-site-copy'
import { DossierApartmentPlan, DossierIcon, DossierSitePlan } from './DossierVisuals'
import { StudioIcon } from './StudioIcon'
import '../dossier.css'

// This module is loaded on route intent. Install all languages before the first render.
for (const language of supportedLocales) i18n.addResourceBundle(language, 'dossier', resources[language].dossier)

type Section = 'overview' | 'apartment' | 'building' | 'energy' | 'sources'
type OpenSource = (id: string) => void
type Translator = TFunction<'dossier'>

function Status({ status, t }: { status: DossierStatus; t: Translator }) {
  return <span className={`dossier-status status-${status}`}><span />{t(`ui.status.${status}`)}</span>
}

function SourceLinks({ ids, onOpen, t, sources }: { ids: readonly string[]; onOpen: OpenSource; t: Translator; sources: readonly DossierSource[] }) {
  return <div className="dossier-source-links">{ids.map(id => {
    const source = sources.find(item => item.id === id)
    return source ? <button key={id} onClick={() => onOpen(id)} title={`${t('ui.openOriginalEvidence')}: ${source.title}`}><DossierIcon name="source" size={12} />{source.publisher}<span aria-hidden="true">↗</span></button> : null
  })}</div>
}

function Facts({ facts, onOpenSource, t, sources }: { facts: readonly LocalizedFact[]; onOpenSource: OpenSource; t: Translator; sources: readonly DossierSource[] }) {
  return <div className="dossier-facts">{facts.map(fact => <article className="dossier-fact" key={fact.id}>
    <div className="dossier-fact-top"><span className="dossier-field-label">{fact.label}</span><Status status={fact.status} t={t} /></div>
    <p className={`dossier-fact-value${fact.value.length > 34 ? ' value-long' : ''}`}>{fact.value}{fact.unit && <span> {fact.unit}</span>}</p>
    <span className="dossier-scope">{fact.scope}</span>
    <p className="dossier-fact-note">{fact.note}</p>
    <SourceLinks ids={fact.sourceIds} onOpen={onOpenSource} t={t} sources={sources} />
  </article>)}</div>
}

function IdentityViews({ children, onOpenSources, localHeading }: { children: ReactNode; onOpenSources: () => void; localHeading?: string }) {
  const { t } = useTranslation('dossier')
  const [showMap, setShowMap] = useState(false)
  return <section className="dossier-identity">
    <div className="dossier-section-line">
      <h4 id="dossier-identity-heading">{localHeading ?? t('ui.documentedIdentity')}</h4>
      <div className="dossier-view-switch" role="group" aria-labelledby="dossier-identity-heading">
        <button type="button" aria-pressed={!showMap} onClick={() => setShowMap(false)}>
          <StudioIcon name="documentation" />{t('ui.identityDetails')}
        </button>
        <button type="button" aria-pressed={showMap} onClick={() => setShowMap(true)} title={localHeading ? undefined : 'OpenStreetMap'}>
          <StudioIcon name="map" />{t('ui.identityMap')}
        </button>
      </div>
      <button className="dossier-text-button" onClick={onOpenSources}>{t('ui.allSources')} <span aria-hidden="true">↗</span></button>
    </div>
    {showMap && <BuildingMap />}
    {children}
  </section>
}

function SourceCards({ sources, onOpen, t }: { sources: readonly DossierSource[]; onOpen: OpenSource; t: Translator }) {
  return <div className="dossier-source-grid">{sources.map((source, index) => <button key={source.id} className="dossier-source-card" onClick={() => onOpen(source.id)}>
    <div className="dossier-source-card-top"><span className="dossier-source-symbol"><DossierIcon name="source" size={21} /></span><span className="dossier-source-number">{String(index + 1).padStart(2, '0')} <span aria-hidden="true">↗</span></span></div>
    <span className="dossier-source-publisher">{source.publisher}</span><strong>{source.title}</strong><p>{source.description}</p>
    <span className="dossier-source-card-footer">{t('ui.sourceCard')} <DossierIcon name="arrow" size={15} /></span>
  </button>)}</div>
}

function SourceDialog({ source, onClose, facts }: { source: DossierSource; onClose: () => void; facts: readonly LocalizedFact[] }) {
  const { t } = useTranslation('dossier')
  const { formatDate, formatNumber } = useLocale()
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current
    const opener = document.activeElement
    element?.showModal()
    return () => {
      element?.close()
      // React removes the dialog before effect cleanup, so native close alone
      // cannot reliably restore focus to the source button.
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
    }
  }, [])
  const linkedFacts = facts.filter(fact => fact.sourceIds.includes(source.id))
  return <dialog ref={dialog} className="dossier-dialog" onCancel={onClose} onClick={event => { if (event.target === event.currentTarget) onClose() }} aria-labelledby="dossier-source-title">
    <div className="dossier-dialog-content">
      <div className="dossier-dialog-heading"><span className="dossier-kicker">{t('ui.sourceEvidence')}</span><button className="dossier-icon-button" onClick={onClose} aria-label={t('ui.closeSource')} autoFocus><DossierIcon name="close" /></button></div>
      <span className="dossier-dialog-symbol"><DossierIcon name="source" size={27} /></span>
      <p className="dossier-source-publisher">{source.publisher}</p><h2 id="dossier-source-title">{source.title}</h2><p className="dossier-dialog-description">{source.description}</p>
      <dl className="dossier-source-meta"><div><dt>{t('ui.sourceType')}</dt><dd>{t(`ui.sourceKind.${source.kind}`)}</dd></div><div><dt>{t('ui.consultationReview')}</dt><dd><time dateTime={source.date}>{formatDate(new Date(`${source.date}T12:00:00Z`), { day: '2-digit', month: 'short', year: 'numeric' })}</time></dd></div></dl>
      {source.label && <p className="dossier-caption">{source.label}</p>}
      <div className="dossier-dialog-actions">{source.url && <a href={source.url} target="_blank" rel="noreferrer" className="dossier-button primary">{t('ui.originalSource')} <span aria-hidden="true">↗</span></a>}{source.localUrl && <a href={source.localUrl} target="_blank" rel="noreferrer" className="dossier-button">{t('ui.availableCopy')} <span aria-hidden="true">↗</span></a>}</div>
      {linkedFacts.length > 0 && <div className="dossier-linked-facts"><h3>{t('ui.linkedFacts')} <span>{formatNumber(linkedFacts.length)}</span></h3>{linkedFacts.map(fact => <div key={fact.id}><span>{fact.label}<small>{fact.scope} · {t(`ui.status.${fact.status}`)}</small>{fact.review !== 'checked' && <small className="dossier-review-note">{t(`ui.review.${fact.review}`)}</small>}{fact.evidence.filter(item => item.sourceId === source.id).map(item => <small className="dossier-evidence-locator" key={item.locator}>{item.locator}</small>)}</span><strong>{fact.value}{fact.unit && ` ${fact.unit}`}</strong></div>)}</div>}
      <p className="dossier-dialog-footnote">{t('ui.dateCaveat')}</p>
    </div>
  </dialog>
}

function SurfaceBreakdown() {
  const { t } = useTranslation('dossier')
  const { t: workspaceT } = useTranslation('workspace')
  const { formatArea } = useUnits()
  return <div className="dossier-surfaces">
    <div className="dossier-area-strip" aria-hidden="true">{t3Apartment.rooms.map(room => <span key={room.id} style={{ flex: room.reportedArea, backgroundColor: room.color }} />)}</div>
    <table><caption>{t('ui.tableCaption')}</caption><thead><tr><th scope="col">{t('ui.room')}</th><th scope="col">{t('ui.area')}</th></tr></thead><tbody>{t3Apartment.rooms.map(room => <tr key={room.id}><th scope="row"><i style={{ backgroundColor: room.color }} />{roomLabel(workspaceT, room.id)}</th><td>{formatArea(room.reportedArea)}</td></tr>)}</tbody><tfoot><tr><th scope="row">{t('ui.reportedTotal')}</th><td>{formatArea(t3Apartment.metadata.reportedCarrezArea)}</td></tr></tfoot></table>
    <p className="dossier-caption">{t('ui.areaSumCaption')}</p>
  </div>
}

export function DossierExplorer({ onOpenApartment, onOpenBuilding }: { onOpenApartment: () => void; onOpenBuilding: () => void }) {
  const { t } = useTranslation('dossier')
  const { t: workspaceT } = useTranslation('workspace')
  const { locale, formatNumber, compass } = useLocale()
  const local = import.meta.env.DEV && localSite ? localDossierCopy[locale] : null
  const mapLabel = local?.mapLabel ?? t('ui.mapLabel')
  const units = useUnits()
  const { facts: dossierFacts, sources: dossierSources, observations: dossierObservations } = useMemo(() => {
    const localized = localizeDossier(locale, t, workspaceT)
    if (local) {
      // Remove the public map reference from the reader and search only.
      localized.sources = localized.sources.filter(source => source.id !== 'ban')
      localized.facts = localized.facts.filter(fact => fact.id !== 'address-point').map(fact => {
        if (fact.id === 'official-address') return { ...fact, note: local.name }
        if (fact.id === 'risks') return { ...fact, note: local.risks }
        return fact
      })
    }
    if (units.system === 'metric') return localized
    // Convert the displayed facts together with search results; original downloads stay in their source units.
    return { ...localized, facts: localized.facts.map(fact => {
      if (fact.numericValue !== undefined && (fact.unit === 'm' || fact.unit === 'm²')) return {
        ...fact,
        value: formatNumber(fact.unit === 'm²' ? units.toDisplayArea(fact.numericValue) : units.toDisplayLength(fact.numericValue), 2),
        unit: fact.unit === 'm²' ? units.areaUnit : units.lengthUnit,
      }
      if (fact.id === 'ground-altitudes' || fact.id === 'roof-altitudes') return {
        ...fact,
        value: fact.value.replace(/[−-]?\d+(?:[.,]\d+)?/g, value => formatNumber(units.toDisplayLength(Number(value.replace('−', '-').replace(',', '.'))), 1)),
        unit: units.lengthUnit,
      }
      if (fact.id === 'source-accuracy') return {
        ...fact,
        value: fact.value.replace(/\d+(?:[.,]\d+)? m/g, value => units.formatLength(Number(value.slice(0, -2).replace(',', '.')), 1)),
      }
      return fact
    }) }
  }, [locale, local, t, workspaceT, formatNumber, units])
  const catalog = resources[locale].dossier
  const [section, setSection] = useState<Section>('overview')
  const [query, setQuery] = useState('')
  const [sourceId, setSourceId] = useState<string | null>(null)
  const reader = useRef<HTMLDivElement>(null)
  const searchField = useRef<HTMLInputElement>(null)
  const resultsHeading = useRef<HTMLHeadingElement>(null)
  const source = dossierSources.find(item => item.id === sourceId)
  const search = query.trim()
  const foundFacts = search ? dossierFacts.filter(fact => matches(search, [fact.label, fact.value, fact.unit, fact.scope, fact.note, fact.section === 'energy' ? t('ui.sections.energy') : '', t(`ui.status.${fact.status}`), ...fact.evidence.map(item => item.locator), ...fact.sourceIds.map(id => {
    const source = dossierSources.find(item => item.id === id)
    return source ? `${source.publisher} ${source.title} ${source.description}` : ''
  })].join(' '))) : []
  const foundSources = search ? dossierSources.filter(source => matches(search, `${source.title} ${source.publisher} ${source.description} ${source.label}`)) : []
  const foundObservations = search ? dossierObservations.filter(item => matches(search, `${item.room} ${item.title} ${item.description} ${item.evidence}`)) : []
  const count = foundFacts.length + foundSources.length + foundObservations.length
  const targetBuilding = SITE_BUILDINGS.find(building => building.isTarget)
  const observationsView = (items = dossierObservations) => <div className="dossier-observations">{items.map(item => <article key={item.id}><span className="dossier-observation-room">{item.room}</span><h4>{item.title}</h4><p>{item.description}</p><small>{item.evidence}</small><SourceLinks ids={item.sourceIds} onOpen={setSourceId} t={t} sources={dossierSources} /></article>)}</div>
  function navigate(next: Section) {
    setSection(next)
    setQuery('')
    // The global hash belongs to the workspace. Keep navigation inside this reader.
    requestAnimationFrame(() => {
      reader.current?.scrollIntoView({ block: 'start' })
      resultsHeading.current?.focus({ preventScroll: true })
    })
  }
  function clearSearch() {
    setQuery('')
    searchField.current?.focus()
  }
  const overviewIdentity = dossierFacts.filter(fact => fact.section === 'identity').slice(0, 4)
  const residenceName = dossierFacts.find(fact => fact.id === 'official-address')?.value ?? ''
  const sectionIds = ['overview', 'apartment', 'building', 'energy', 'sources'] as const
  const sectionIcons = { overview: 'book', apartment: 'home', building: 'building', energy: 'sun', sources: 'source' } as const
  const pageTitle = catalog.ui.titles[section]
  const factsView = (items: readonly LocalizedFact[]) => <Facts facts={items} onOpenSource={setSourceId} t={t} sources={dossierSources} />
  const sourceCardsView = (items: readonly DossierSource[]) => <SourceCards sources={items} onOpen={setSourceId} t={t} />
  return <div className="dossier">
    <header className="dossier-hero">
      <div className="dossier-intro"><h2><Trans t={t} i18nKey="ui.heroTitle" components={{ accent: <span /> }} /></h2><p>{local?.hero ?? t('ui.heroDescription')}</p><div className="dossier-hero-meta"><span>{t('ui.heroKicker')}</span><span>{t('ui.reviewDate')}</span></div></div>
      <div className="dossier-map">
        <DossierSitePlan />
        <div className="dossier-map-label"><strong>{residenceName}</strong><span>{t('ui.mapPlot', { label: SITE_PARCEL.label })}</span></div>
        {!local && <span className="dossier-map-coordinates">{formatNumber(DEMO_LOCATION.latitude, 4)}° N · {formatNumber(Math.abs(DEMO_LOCATION.longitude), 4)}° {compass(270)}</span>}
        <button type="button" className="dossier-map-open" onClick={onOpenBuilding}>{t('ui.view3d')} <DossierIcon name="arrow" size={16} /></button>
      </div>
    </header>

    <div className="dossier-stats" aria-label={t('ui.statsLabel')}>
      <button onClick={() => navigate('apartment')}><span>{t('ui.apartmentArea')}</span><strong>{formatNumber(units.toDisplayArea(t3Apartment.metadata.reportedCarrezArea), 2)}<small>{units.areaUnit}</small></strong><div>{t('ui.carrezReported')} <span aria-hidden="true">↗</span></div></button>
      <button onClick={() => navigate('building')}><span>{t('ui.plot')}</span><strong>{formatNumber(units.toDisplayArea(SITE_PARCEL.area))}<small>{units.areaUnit}</small></strong><div>{t('ui.cadastralArea')} <span aria-hidden="true">↗</span></div></button>
      <button onClick={() => navigate('building')}><span>{t('ui.buildingHeight')}</span><strong>{targetBuilding ? formatNumber(units.toDisplayLength(targetBuilding.height), 1) : t('ui.noData')}<small>{units.lengthUnit}</small></strong><div>{t('ui.ignRecord')}{targetBuilding?.verticalAccuracy != null && ` · ${t('ui.accuracy')} ${units.formatLength(targetBuilding.verticalAccuracy, 1)}`} <span aria-hidden="true">↗</span></div></button>
      <button onClick={() => navigate('sources')}><span>{t('ui.evidenceGathered')}</span><strong>{formatNumber(dossierSources.length).padStart(2, '0')}<small>{t('ui.sources')}</small></strong><div>{t('ui.recordsReferences')} <span aria-hidden="true">↗</span></div></button>
    </div>

    <div className="dossier-body" ref={reader}>
      <aside className="dossier-sidebar">
        <span className="dossier-kicker">{t('ui.explore')}</span>
        <nav aria-label={t('ui.documentationSections')}>{sectionIds.map(id => <button key={id} aria-current={section === id && !search ? 'page' : undefined} onClick={() => navigate(id)}><DossierIcon name={sectionIcons[id]} size={18} /><span>{catalog.ui.sections[id]}</span></button>)}</nav>
        <details className="dossier-legend"><summary>{t('ui.readData')}</summary>
          <div><Status status="demo" t={t} /><Status status="derived" t={t} /><Status status="observed" t={t} /><Status status="estimated" t={t} /></div><p>{t('ui.legend')}</p>
        </details>
        <button className="dossier-print" onClick={() => window.print()}><DossierIcon name="print" size={17} />{t('ui.print')}</button>
      </aside>

      <section className="dossier-content" aria-label={t('ui.contentLabel')}>
        <div className="dossier-content-heading">
          <div><span className="dossier-kicker">{search ? t('ui.searchInFile') : pageTitle.eyebrow}</span><h3 tabIndex={-1} ref={resultsHeading}>{search ? t('ui.findInSources') : pageTitle.title}</h3></div>
          <search className="dossier-search">
            <DossierIcon name="search" size={19} />
            <input id="dossier-search" ref={searchField} aria-label={t('ui.searchLabel')} type="search" placeholder={t('ui.searchPlaceholder')} value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => {
              if (event.key === 'Enter' && search && !event.nativeEvent.isComposing) {
                resultsHeading.current?.focus()
                resultsHeading.current?.scrollIntoView({ block: 'start' })
              }
            }} />
            {query && <button aria-label={t('ui.clearSearch')} onClick={clearSearch}><DossierIcon name="close" size={17} /></button>}
          </search>
        </div>
        <p className="dossier-section-description" aria-live="polite">{search ? t('ui.results', { count, query: search }) : pageTitle.description}</p>

        {search ? <div className="dossier-search-results">{count === 0 && <div className="dossier-empty"><DossierIcon name="search" size={28} /><h4>{t('ui.emptyTitle')}</h4><p>{t('ui.emptyDescription')}</p><button className="dossier-button" onClick={clearSearch}>{t('ui.backToFile')}</button></div>}{foundFacts.length > 0 && <><h4 className="dossier-subheading">{t('ui.factsHeading')}</h4>{factsView(foundFacts)}</>}{foundSources.length > 0 && <><h4 className="dossier-subheading">{t('ui.sourcesHeading')}</h4>{sourceCardsView(foundSources)}</>}{foundObservations.length > 0 && <><h4 className="dossier-subheading">{t('ui.observedHeading')}</h4>{observationsView(foundObservations)}</>}</div>
        : section === 'overview' ? <>
          <div className="dossier-overview-grid"><article className="dossier-summary-card"><div className="dossier-card-eyebrow"><DossierIcon name="home" size={18} /><span>{t('ui.aptLabel')}</span><Status status="reported" t={t} /></div><div className="dossier-apartment-summary"><div><h4><Trans t={t} i18nKey="ui.eightRooms" /></h4><p>{t('ui.apartmentIntro')}</p><button className="dossier-text-button" onClick={() => navigate('apartment')}>{t('ui.exploreAreas')} <DossierIcon name="arrow" size={16} /></button></div><DossierApartmentPlan /></div><div className="dossier-card-foot">{t('ui.reconstructedPlan')}</div></article>
          <article className="dossier-summary-card dossier-address-card">
            <span className="dossier-kicker">{local?.heading ?? t('ui.placeIdentity')}</span><h4>{residenceName}</h4><p>{mapLabel}</p>
            <div className="dossier-address-detail">
              {local && localSite
                ? <><span>© IGN BD TOPO®</span><strong>{formatNumber(localSite.buildings.length)} {local.buildings}</strong></>
                : <><span>{t('ui.oneBuilding')}</span><strong>{BUILDING_SITE.targetId}</strong></>}
              <small>{local?.address ?? t('ui.rnbRelation')}</small>
            </div>
            <button className="dossier-text-button" onClick={() => navigate('building')}>{t('ui.consultBuilding')} <DossierIcon name="arrow" size={16} /></button>
          </article></div>
          <div className="dossier-note"><span className="dossier-note-icon"><DossierIcon name="home" size={21} /></span><div><h4>{t('ui.floorConfirmation')}</h4><p>{t('ui.floorDescription')}</p></div></div>
          <IdentityViews localHeading={local?.heading} onOpenSources={() => navigate('sources')}>{factsView(overviewIdentity)}</IdentityViews>
          <div className="dossier-model-links"><button onClick={onOpenApartment}><DossierIcon name="home" size={22} /><span><strong>{t('ui.tourApartment')}</strong><small>{t('ui.returnInterior')}</small></span><DossierIcon name="arrow" /></button><button onClick={onOpenBuilding}><DossierIcon name="sun" size={22} /><span><strong>{t('ui.viewBuildingSun')}</strong><small>{t('ui.placeInContext')}</small></span><DossierIcon name="arrow" /></button></div>
        </> : section === 'apartment' ? <>
          <div className="dossier-apartment-layout"><SurfaceBreakdown /><figure className="dossier-plan-card"><a href="/dossier/apartment-plan.png" target="_blank" rel="noreferrer" aria-label={t('ui.openPlan')}><img src="/dossier/apartment-plan.png" alt={t('ui.planAlt')} /></a><figcaption>{t('ui.currentReference')}<span>{t('ui.estimatedShapes')}</span></figcaption><a href="/dossier/apartment-plan.png" target="_blank" rel="noreferrer" className="dossier-text-button">{t('ui.openFullPlan')} ↗</a></figure></div>
          <h4 className="dossier-subheading">{t('ui.areasAttachments')}</h4>{factsView(dossierFacts.filter(fact => fact.section === 'apartment' && !fact.roomId))}
          <div className="dossier-section-line"><h4>{t('ui.referencesShow')}</h4><Status status="observed" t={t} /></div>{observationsView()}<p className="dossier-caption">{t('ui.observationCaveat')}</p>
        </> : section === 'building' ? <><div className="dossier-building-lead"><div><span className="dossier-kicker">{t('ui.fromCadastre')}</span><h4><Trans t={t} i18nKey="ui.plotFootprintVolume" /></h4><p>{t('ui.scalesDescription')}</p><button className="dossier-text-button" onClick={onOpenBuilding}>{t('ui.view3d')} <span aria-hidden="true">↗</span></button></div><div className="dossier-building-map"><DossierSitePlan /><span>{mapLabel}</span></div></div>{factsView(dossierFacts.filter(fact => fact.section === 'identity' || fact.section === 'building'))}</>
        : section === 'energy' ? <><div className="dossier-energy-intro"><span className="dossier-energy-icon"><DossierIcon name="sun" size={31} /></span><div><span className="dossier-kicker">{t('ui.nextLayer')}</span><h4><Trans t={t} i18nKey="ui.learnPerformance" /></h4><p>{t('ui.dpeMissing')}</p></div></div><div className="dossier-energy-types"><div><span>01</span><h4>{t('ui.energyDiagnosis')}</h4><p>{t('ui.conventionalPerformance')}</p></div><div><span>02</span><h4>{t('ui.estimatedCost')}</h4><p>{t('ui.diagnosisRange')}</p></div><div><span>03</span><h4>{t('ui.actualUse')}</h4><p>{t('ui.billsEnergyPeriod')}</p></div></div>{factsView(dossierFacts.filter(fact => fact.section === 'energy' || fact.section === 'context'))}</>
        : <><div className="dossier-library-note"><DossierIcon name="check" size={18} /><p>{t('ui.libraryNote')}</p><a href="/dossier/demo-evidence.json" download><DossierIcon name="download" size={16} />{t('ui.downloadExtract')}</a></div>{sourceCardsView(dossierSources)}</>}
      </section>
    </div>
    {source && <SourceDialog key={source.id} source={source} onClose={() => setSourceId(null)} facts={dossierFacts} />}
  </div>
}
