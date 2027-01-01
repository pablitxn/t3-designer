import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { assetConfiguration, type Asset } from '@t3-designer/asset-schema'
import { orientedDimensions, type ProjectSnapshot } from '@t3-designer/scene-schema'
import type { Group } from 'three'
import { EditorViewport } from '../../editor/EditorViewport'
import { getActiveArchitecture, selectLayout } from '../../editor/model'
import { modelOrientation } from '../../lib/asset-versions'
import { WebGLGuard } from '../WebGLGuard'
import { matchesSize } from './metric'
import { goTo, request, type Project, type ProjectSummary } from '../../private/api'
import { useCatalogLabels } from '../../private/planning/useCatalogLabels'
import { matchingLayout, movableTargets, visitLocation, type LibraryMatch } from './visit-location'

export type TrialSelection = { projectId: string; layout?: string; target?: string }
type Props = { trial: TrialSelection; setTrial: (value: TrialSelection) => void; asset: Asset; model: Group }
type Source = { scene: ProjectSnapshot; attachmentId?: string }
const ignore = () => undefined

export default function Comparison(props: Props) {
  const { trial, setTrial } = props
  const { t } = useTranslation('assets')
  const [projects, setProjects] = useState<ProjectSummary[]>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const abort = new AbortController()
    void request<{ projects: ProjectSummary[] }>('/api/projects', { signal: abort.signal }).then(({ projects }) => {
      if (!abort.signal.aborted) setProjects(projects.filter(item => item.stage !== 'setup'))
    }).catch(() => { if (!abort.signal.aborted) setFailed(true) })
    return () => abort.abort()
  }, [])
  if (failed) return <p className="visit-empty" role="alert">{t('visit.loadFailed')}</p>
  if (!projects) return <p className="visit-empty" role="status">{t('library.loading')}</p>
  if (!projects.length) return <p className="visit-empty">{t('visit.empty')}</p>
  const id = projects.find(item => item.id === trial.projectId)?.id ?? (projects.length === 1 ? projects[0].id : '')
  return <div className="visit-comparison">
    <label>{t('visit.project')}
      <select value={id} onChange={event => setTrial({ projectId: event.target.value })}>
        {!id && <option value="">{t('visit.choose')}</option>}
        {projects.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}
      </select>
    </label>
    {id ? <ProjectDesign key={id} id={id} {...props} /> : <p className="visit-empty">{t('visit.choose')}</p>}
  </div>
}

function ProjectDesign(props: Props & { id: string }) {
  const { id, asset } = props
  const { t } = useTranslation('assets')
  const [source, setSource] = useState<Source | null>()
  useEffect(() => {
    const abort = new AbortController()
    const options = { signal: abort.signal }
    void Promise.all([
      request<{ project: Project }>(`/api/projects/${id}`, options),
      request<{ matches: LibraryMatch[] }>(`/api/projects/${id}/assets?library=matches`, options),
    ]).then(([{ project }, { matches }]) => {
      if (abort.signal.aborted) return
      const attachmentId = matches.find(item => item.libraryId === asset.id)?.id
      setSource(project.id === id && project.scene ? { scene: project.scene, attachmentId } : null)
    }).catch(() => { if (!abort.signal.aborted) setSource(null) })
    return () => abort.abort()
  }, [asset.id, id])
  if (source === undefined) return <p role="status" className="visit-empty">{t('library.loading')}</p>
  if (!source) return <p role="alert" className="visit-empty">{t('visit.loadFailed')}</p>
  return <WebGLGuard fallback={<p className="visit-empty">{t('library.noWebGL')}</p>}>
    <DesignTrial {...source} {...props} />
  </WebGLGuard>
}

function DesignTrial({ scene, id, attachmentId, asset, model, trial, setTrial }: Source & Props & { id: string }) {
  const { t } = useTranslation('assets')
  const { layouts } = getActiveArchitecture(scene)
  const layout = layouts.find(item => item.id === trial.layout)?.id ?? matchingLayout(scene, attachmentId)
  const [overview, setOverview] = useState(false)
  const [original, setOriginal] = useState(false)
  const current = useMemo(() => selectLayout(scene, layout), [scene, layout])
  const labels = useCatalogLabels(current)
  const targets = useMemo(() => movableTargets(current), [current])
  const saved = targets.find(item => item.assetId === attachmentId)
  const choice = trial.target || (saved ? 'fixture:' + saved.id : 'room:' + labels.rooms[0]?.id)
  const fixture = targets.find(item => 'fixture:' + item.id === choice)
  const savedPosition = !!fixture && fixture.assetId === attachmentId
  const [pitch, yaw, roll] = modelOrientation(asset)
  const same = savedPosition && (!fixture.dimensions || matchesSize(fixture.dimensions, asset.dimensions))
    && (fixture.pitch ?? 0) === pitch && (fixture.roll ?? 0) === roll
  const keepBack = assetConfiguration(asset)?.product === 'couchie-wine'
  // Borrowing a position replaces the library yaw with the room's heading.
  const dimensions = useMemo(() => orientedDimensions(asset.dimensions, [pitch, 0, roll]), [asset, pitch, roll])
  const [, height, depth] = dimensions
  const position = useMemo(() => visitLocation(current, choice, depth, height, keepBack), [current, choice, depth, height, keepBack])
  const focus = useMemo(() => position && ({
    id: position.replaceId ?? 'visit-preview', rotation: position.replaceId ? position.rotation : yaw, position: position.position,
    dimensions, detail: asset.kind === 'rug' ? 'rug' as const : 'visit' as const,
  }), [position, asset.kind, dimensions, yaw])
  function choose(layout: string, target?: string) {
    setTrial({ projectId: id, layout, target })
    setOverview(false)
    setOriginal(false)
  }
  const turn = position?.replaceId ? position.rotation - yaw : 0
  const before = original && !same
  const preview = {
    replaceId: before ? undefined : position?.replaceId,
    content: !original && position && <group position={position.position} rotation={[0, turn, 0]}>
      <primitive object={model} dispose={null} />
    </group>,
  }
  return <>
    <label>{t('visit.layout')}
      <select value={layout} onChange={event => choose(event.target.value)}>
        {layouts.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
    </label>
    <div className="visit-canvas">
      <EditorViewport scene={current} mode="3d" projectId={id} editable={false} selectedId={null} snap={0} lighting="studio"
        onMove={ignore} onSelect={ignore} focus={overview ? undefined : focus ?? undefined} visitPreview={preview} />
      {position && <div className="visit-canvas-tools">
        <button type="button" onClick={() => setOriginal(!original)} aria-pressed={original}>
          {t(original ? 'visit.with' : same ? 'visit.hide' : 'visit.before')}
        </button>
        <button type="button" onClick={() => setOverview(!overview)}>{t(overview ? 'library.closeUp' : 'library.overview')}</button>
      </div>}
    </div>
    <label className="visit-target">{t('visit.position')}
      <select value={choice} onChange={event => choose(layout, event.target.value)}>
        <optgroup label={t('visit.add')}>
          {labels.rooms.map(room => <option key={room.id} value={'room:' + room.id}>{room.name}</option>)}
        </optgroup>
        <optgroup label={t('visit.replace')}>
          {targets.map(item => <option key={item.id} value={'fixture:' + item.id}>
            {labels.object(item)} · {labels.rooms.find(room => room.id === item.roomId)?.name}
          </option>)}
        </optgroup>
      </select>
    </label>
    <div className="visit-legend">
      <p>{t(!position ? 'visit.unavailable' : original ? (same ? 'visit.hide' : 'visit.original') : savedPosition ? 'visit.saved' : 'visit.temporary')}</p>
      {position && savedPosition && <button type="button" onClick={() => {
        const hash = new URLSearchParams({ layout, asset: fixture.assetId, fixture: fixture.id })
        goTo(`/app/projects/${id}#inspect?${hash}`)
      }}>{t('visit.openDesign')} ↗</button>}
    </div>
  </>
}
