import { useMemo, useState } from 'react'
import type { Fixture } from '@t3-designer/scene-schema'
import { BuildingScene } from './BuildingScene'
import { BuildingMap } from './BuildingMap'
import { buildingStudioCopy } from './building-studio-copy'
import { useExpandedWorkspace } from '../lib/useExpandedWorkspace'
import { ViewerIcon, ViewerPanel } from './ViewerPanel'
import { StudioIcon } from './StudioIcon'
import { BuildingSunDock } from './BuildingSunDock'
import { SolarControls } from './SolarControls'
import { BUILDING_SITE, SITE_BUILDINGS, SITE_PARCEL } from '../data/building-site'
import { localSite } from '../data/local-site'
import { APARTMENT_PLACEMENT } from '../data/apartment-placement'
import type { SolarStudy } from '../lib/useSolarStudy'
import { useTranslation } from 'react-i18next'
import { useLocale } from '../i18n/useLocale'
import { useUnits } from '../lib/useUnits'
import { buildingPreferences, type BuildingCamera } from '../lib/view-preferences'
import '../building.css'
import { EnergyWorkbench } from '../energy/EnergyWorkbench'
import { createRoofSolarLayout, TARGET_SOLAR_ROOF } from '../energy/roof-layout'
import { energyIntegrationCopy } from '../energy/integration-copy'
import type { DemoEnergy } from '../energy/useDemoEnergy'
import '../energy/integration.css'
import './building-studio.css'

const targetBuilding = SITE_BUILDINGS.find(building => building.isTarget)

export function BuildingExplorer({ solar, energy, fixtures, onOpenApartment }: {
  solar: SolarStudy; energy: DemoEnergy; fixtures: Fixture[]; onOpenApartment: () => void
}) {
  const { t } = useTranslation('workspace')
  const { locale, formatNumber, formatDate } = useLocale()
  const { formatLength, formatArea } = useUnits()
  const copy = energyIntegrationCopy[locale]
  const studio = buildingStudioCopy[locale]
  const { expanded, setExpanded, container, trigger } = useExpandedWorkspace()
  const [layersOpen, setLayersOpen] = useState(true)
  const [controlsOpen, setControlsOpen] = useState(false)
  const { camera, mode, cutaway, focusApartment, showNeighbors, showSunPath, showLabels, showPanels } = buildingPreferences.useValue()
  const installation = energy.value.installation
  const layout = useMemo(() => createRoofSolarLayout(TARGET_SOLAR_ROOF, installation), [installation.panelCount, installation.tiltDeg, installation.azimuthDeg])
  const { sun, day } = solar
  const [revision, setRevision] = useState(0)
  const sceneView = useMemo(() => ({ mode: camera === 'map' ? '3d' : camera, revision } as const), [camera, revision])
  function resetView(next: BuildingCamera, apartment?: { cutaway?: typeof cutaway; focusApartment: boolean }) {
    if (next === 'map') solar.setPlaying(false)
    buildingPreferences.update({
      camera: next,
      ...(next === 'district' || next === 'river' ? { focusApartment: false, cutaway: 'none' } : apartment),
    })
    setRevision(previous => previous + 1)
  }

  return (
    <section ref={container} className={`building-studio${expanded ? ' is-expanded' : ''}`} role={expanded ? 'dialog' : undefined} aria-modal={expanded || undefined} aria-label={studio.scene}>
    <div className="workspace building-workspace">
      <section className={`viewport building-viewport ${sun.isDaylight ? 'is-day' : 'is-night'}`} aria-label={t('building.sceneAria')}>
        {camera === 'map' ? <BuildingMap resetRevision={revision} /> : <BuildingScene day={day} sun={sun} fixtures={fixtures} showNeighbors={showNeighbors} showSunPath={showSunPath} showLabels={showLabels} view={sceneView} cutaway={cutaway} focusApartment={focusApartment} solarLayout={showPanels ? layout : undefined} />}
        <div className="viewer-toolbar building-studio-toolbar">
          <div className="view-buttons" role="group" aria-label={t('building.camera')}>
            <button aria-pressed={camera === '3d'} onClick={() => resetView('3d')}><StudioIcon name="perspective" /><span>{t('apartment.perspective')}</span></button>
            <button aria-pressed={camera === 'district'} onClick={() => resetView('district')}><StudioIcon name="neighborhood" /><span>{studio.district}</span></button>
            <button aria-pressed={camera === 'river'} onClick={() => resetView('river')} title={localSite?.riverName ?? studio.river}><StudioIcon name="river" /><span>{localSite?.riverName ?? 'Odet'}</span></button>
            <button aria-pressed={camera === 'map'} onClick={() => resetView('map')}><StudioIcon name="map" /><span>{studio.map}</span></button>
          </div>
          <button className="viewer-action camera-reset" aria-label={t('apartment.resetView')} title={t('apartment.resetView')} onClick={() => resetView(camera)}><ViewerIcon kind="reset" /></button>
          <button className="viewer-action" aria-label={controlsOpen ? studio.hideControls : studio.showControls} title={controlsOpen ? studio.hideControls : studio.showControls} aria-expanded={controlsOpen} aria-controls="building-inspector" onClick={() => setControlsOpen(previous => !previous)}><ViewerIcon kind="settings" /></button>
          <button ref={trigger} className="viewer-action" aria-label={expanded ? studio.collapse : studio.expand} title={expanded ? studio.collapse : studio.expand} aria-pressed={expanded} onClick={() => { setControlsOpen(false); setExpanded(previous => !previous) }}><ViewerIcon kind={expanded ? 'collapse' : 'expand'} /></button>
        </div>
        <BuildingSunDock solar={solar} hidden={controlsOpen || camera === 'map'}
          note={localSite ? studio.original : camera === 'district' || camera === 'river' ? studio.note : t('building.footerDescription')} />
        {camera !== 'map' && <>
        <div className="building-legend">
          <span><i className="target-key" />{t('building.buildingPart')}</span>
          <span><i className={cutaway === 'none' ? 'apartment-key' : 'apartment-key cutaway'} />{t('building.apartmentKey')}</span>
          {showNeighbors && <span><i className="neighbor-key" />{t('building.contextKey')}</span>}
        </div>
        <div className="layer-palette">
          <button type="button" className="layer-toggle" aria-expanded={layersOpen} aria-controls="building-layers"
            onClick={() => setLayersOpen(previous => !previous)}>
            <StudioIcon name="layers" />{studio.layers}<StudioIcon name="down" size={18} />
          </button>
          <fieldset id="building-layers" className="building-layers">
            <legend className="sr-only">{studio.layers}</legend>
            {([
              ['neighborhood', t('building.neighbors'), showNeighbors, 'showNeighbors'],
              ['sun', t('building.solarOrbit'), showSunPath, 'showSunPath'],
              ['labels', t('apartment.labels'), showLabels, 'showLabels'],
              ['panels', copy.panels, showPanels, 'showPanels'],
            ] as const).map(([icon, text, checked, layer]) => <label key={icon} title={text}>
              <StudioIcon name={icon} size={19} /><span>{text}</span>
              <input type="checkbox" checked={checked} aria-label={text} onChange={event => buildingPreferences.update({ [layer]: event.target.checked })} />
            </label>)}
          </fieldset>
        </div>
        </>}

      {controlsOpen && <ViewerPanel id="building-inspector" title={studio.controls} onClose={() => setControlsOpen(false)} className={`building-viewer-panel${mode === 'energy' ? ' wide' : ''}`}>
        <div className="building-study-switcher" role="group" aria-label={copy.modeLabel}>
          <button aria-pressed={mode === 'light'} onClick={() => buildingPreferences.update({ mode: 'light' })}>{copy.light}</button>
          <button aria-pressed={mode === 'energy'} onClick={() => buildingPreferences.update({ mode: 'energy' })}>{copy.energy}</button>
        </div>
        {mode === 'energy' ? <section className="building-energy-intro">
          <span className="eyebrow">{copy.scope}</span><h2>{copy.title}</h2><p>{copy.intro}</p>
          <dl><div><dt>{copy.planned}</dt><dd>{formatNumber(layout.installedCount)} / {formatNumber(installation.panelCount)}</dd></div><div><dt>{copy.capacity}</dt><dd>{formatNumber(layout.installedCount * installation.panelWattPeak / 1000, 2)} <small>kWp</small></dd></div></dl>
          <p className="building-energy-roof-note">{copy.roofHint}</p>
        </section> : <>
        <section className="apartment-location-card" aria-label={t('building.department')}>
          <span className="eyebrow">{t('building.department')}</span><h2>{t('building.apartmentLocationTitle')}</h2>
          <p>{t('building.apartmentLabel')} · {t('building.apartmentFloor', { floor: formatNumber(APARTMENT_PLACEMENT.floorIndex) })}<br /><small>{t('building.courtyardAssumption')}</small></p>
          <div className="building-section-options" role="group" aria-label={t('building.buildingCuts')}>
            {([{ mode: 'none', label: t('building.wholeBuilding') }, { mode: 'floor', label: t('building.floorCut') }, { mode: 'apartment', label: t('building.interior') }] as const).map(option => <button key={option.mode} aria-pressed={cutaway === option.mode} onClick={() => resetView('3d', { cutaway: option.mode, focusApartment: option.mode !== 'none' })}>{option.label}</button>)}
          </div>
          <button className="apartment-locate" aria-pressed={focusApartment} onClick={() => resetView('3d', { focusApartment: !focusApartment })}>{focusApartment ? t('building.wholeBuildingLink') : t('building.locateApartment')}</button>
          <button className="apartment-enter" onClick={onOpenApartment}>{t('building.exploreApartment')} <span>→</span></button>
        </section>
        <div className="solar-heading"><span className="eyebrow">{t('building.solarStudy')}</span><h2>{t('building.annualLightLine1')} {t('building.annualLightLine2')}</h2><p>{t('building.sharedMoment')}</p></div>
        </>}

        <details className="studio-solar-controls" open={mode === 'light'} key={mode}>
          <summary>{studio.solar}</summary>
          <SolarControls solar={solar} />
        </details>

        {mode === 'energy' && <div className="building-energy-study">
          <div className="building-energy-savebar">
            <p role="status">{energy.status === 'unavailable' ? copy.unavailable : energy.dirty ? copy.dirty : copy[energy.status]}</p>
            <div><button onClick={energy.reset}>{copy.reset}</button>{energy.dirty && <button onClick={energy.revert}>{copy.revert}</button>}<button className="is-primary" onClick={energy.save} disabled={!energy.dirty && energy.status === 'saved'}>{copy.save}</button></div>
          </div>
          <EnergyWorkbench value={energy.value} onChange={energy.change} site={BUILDING_SITE} date={solar.moment.date} minutes={solar.moment.minutes}
            onTimeChange={solar.changeTime} onDateChange={solar.changeDate} panelCapacity={layout.maxPanelCount} installedPanelCount={layout.installedCount} />
        </div>}

        <details className="evidence-notes building-evidence"><summary>{t('building.evidencePrecision')}</summary>
          <p><a href={BUILDING_SITE.mapUrl} target="_blank" rel="noreferrer">{t('building.mapLink')}</a></p>
          <p>{localSite ? studio.original : <><a href="https://www.quimper.bzh/1998-reamenagement-des-quais-de-l-odet.htm" target="_blank" rel="noreferrer">{studio.quays} ↗</a><br />
            {studio.scope}</>} <a href="https://www.data.gouv.fr/datasets/bd-topo-r" target="_blank" rel="noreferrer">© IGN BD TOPO® · Licence Ouverte 2.0 · {localSite ? '2026-12-13' : '2026-12-12 / 2026-12-13'} ↗</a></p>
          {!localSite && <p><a href={BUILDING_SITE.rnbUrl} target="_blank" rel="noreferrer">{t('building.nationalBuildingRegister')}</a><br />{t('building.registerDescription', { address: BUILDING_SITE.officialAddress })}</p>}
          <p><a href="https://cartes.gouv.fr/aide/fr/guides-utilisateur/utiliser-les-services-de-la-geoplateforme/diffusion/wfs/" target="_blank" rel="noreferrer">{t('building.ignTopo')}</a><br />{t('building.ignDescription', { height: formatLength(targetBuilding?.height ?? 0, 1), floors: formatNumber(targetBuilding?.floors ?? 0), planar: formatLength(targetBuilding?.planarAccuracy ?? 0, 1), vertical: formatLength(targetBuilding?.verticalAccuracy ?? 0, 1) })}</p>
          <p><a href="https://cadastre.data.gouv.fr/" target="_blank" rel="noreferrer">{t('building.cadastre', { label: SITE_PARCEL.label })}</a><br />{t('building.parcelDescription', { area: formatArea(SITE_PARCEL.area, 0) })}</p>
          <p>{t('building.modelScope', { radius: formatLength(BUILDING_SITE.radiusMeters, 0), assumption: t('apartment.placementAssumption') })}</p>
          <p><a href="https://gml.noaa.gov/grad/solcalc/calcdetails.html" target="_blank" rel="noreferrer">{t('building.solarSource')}</a><br />{t('building.solarDescription')}</p>
          <p>{t('building.dataConsulted', { date: formatDate(new Date(`${BUILDING_SITE.retrievedAt}T12:00:00Z`), { dateStyle: 'long' }), attribution: BUILDING_SITE.attribution })}</p>
        </details>
      </ViewerPanel>}
      </section>
    </div>
    </section>
  )
}
