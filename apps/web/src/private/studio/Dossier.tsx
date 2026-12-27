import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { HomeSurvey, ProjectSnapshot } from '@t3-designer/scene-schema'
import { getActiveArchitecture, getActiveLayout, type EditorSnapshot } from '../../editor/model'
import { useLocale } from '../../i18n/useLocale'
import { useUnits } from '../../lib/useUnits'
import { fieldName, fields, roomName, surveyCopy, type Group } from '../survey/copy'
import { readings } from '../survey/measurements'
import { remaining } from '../survey/projections'
import { SurveyPanel } from '../survey/SurveyPanel'
import { Button, Hint, Icon, Modal, Row, Tabs } from './controls'
import { designCopy, studioCopy } from './copy'
import { infoCopy } from './info-copy'
import { Plan } from './Plan'
import { Register } from './Register'
import { SolarOverview } from './SolarOverview'
import { roomIcon } from './spatial'
import { useRooms } from './useRooms'
import type { Section, StudioControls } from './navigation'

type Props = {
  workspace: StudioControls; scene: EditorSnapshot; readOnly: boolean; building: ReactNode; energy: ReactNode
  surveyDraft: boolean; onSurveyDraft: (draft: boolean) => void; viewRoom: (id: string) => void; viewSun: () => void
  onSurvey: (next: ProjectSnapshot) => boolean; apply: (change: (current: ProjectSnapshot) => ProjectSnapshot) => boolean
}
type Tool = 'survey' | 'building' | 'energy'
const order = ['living', 'kitchen', 'bedroom-1', 'bedroom-2', 'bathroom', 'entrance', 'wc', 'closet', 'balcony']
const rank = (id: string) => order.includes(id) ? order.indexOf(id) : order.length

export function Dossier({ workspace, scene, readOnly, building, energy, apply, onSurvey, onSurveyDraft, viewRoom, viewSun, surveyDraft }: Props) {
  const { locale } = useLocale(), c = infoCopy[locale], s = studioCopy[locale], d = designCopy[locale]
  const [room, select] = useState('')
  const [tool, setTool] = useState<Tool>()
  const { survey } = getActiveArchitecture(scene)
  const pending = survey ? remaining(survey).length : 0
  const layout = getActiveLayout(scene)
  const scroll = useRef<HTMLDivElement>(null)
  const tab = workspace.section
  useEffect(() => { scroll.current?.scrollTo(0, 0) }, [tab])
  const navigate = (next: Section, id = '') => { select(id); workspace.go(next) }
  const measures = <SurveyPanel expanded initialGroup={Object.hasOwn(fields, room) ? room as Group : undefined} onDraftChange={onSurveyDraft}
    scene={scene} readOnly={readOnly} onApply={onSurvey} />
  const labels = { survey: c.review, building: s.building, energy: s.sun }
  const tabs: Partial<Record<Section, ReactNode>> = {
    info: s.plan, 'info/energy': s.sun,
    ...(survey && {
      'info/records': <>{s.records}<span>{survey.records.length}</span></>,
      'info/pending': <>{s.checks}<span className="pendingCount">{pending}</span></>,
    }),
  }
  return <div ref={scroll} className="paper dossier"><div className="dossierWidth">
    <div className="infoTitle bar">
      <h1>{d.info}</h1>
      <Button className="outline" icon="layers" onClick={() => workspace.showLayouts(true)}>
        <span>{layout.name}</span><Icon name="down" size={14} />
      </Button>
    </div>
    <Tabs className="infoTabs" values={tabs} value={tabs[tab] ? tab : 'info'} change={next => navigate(next)} />
    <div className="infoContent">
      {tab === 'info/energy'
        ? <SolarOverview scene={scene} readOnly={readOnly} apply={apply} viewSun={viewSun}
            configure={() => setTool('energy')} building={() => setTool('building')} />
        : (tab === 'info/records' || tab === 'info/pending') && survey
          ? <Register key={tab} pendingOnly={tab === 'info/pending'} survey={survey} scene={scene} readOnly={readOnly} onSurvey={onSurvey}
              onDraftChange={onSurveyDraft} room={room} select={select} locate={id => navigate('info', id)} />
          : <Blueprint scene={scene} survey={survey} room={room} select={select} pending={pending} viewRoom={viewRoom}
              navigate={navigate} edit={() => setTool('survey')} readOnly={readOnly} />}
      {tab !== 'info/energy' && <div className="dossier-actions">
        {survey && <Button icon="ruler" className="outline" onClick={() => setTool('survey')}>{c.review}</Button>}
        <Button icon="build" className="outline" onClick={() => setTool('building')}>{s.building}</Button>
      </div>}
      {!survey && <div className="native-ui">{measures}</div>}
    </div>
    {tool && <Modal title={labels[tool]} className="light studio-wide" close={() => {
      if (!surveyDraft || window.confirm(c.unsaved)) setTool(undefined)
    }}><div className="native-ui">{tool === 'survey' ? measures : tool === 'building' ? building : energy}</div></Modal>}
  </div></div>
}

function Blueprint({ scene, room, survey, select, pending, viewRoom, navigate, edit, readOnly }: {
  scene: EditorSnapshot; room: string; survey?: HomeSurvey; select: (id: string) => void; pending: number; viewRoom: (id: string) => void
  navigate: (next: Section, id?: string) => void; edit: () => void; readOnly: boolean
}) {
  const { locale, formatNumber } = useLocale(), s = studioCopy[locale], c = infoCopy[locale], d = designCopy[locale]
  const units = useUnits(), apartment = scene.apartment
  const { rooms, name } = useRooms(apartment)
  const sorted = rooms.slice().sort((a, b) => rank(a.id) - rank(b.id))
  const selected = rooms.find(r => r.id === room)
  const interior = apartment.rooms.reduce((sum, r) => sum + r.reportedArea, 0)
  const bedrooms = apartment.rooms.filter(r => r.id.startsWith('bedroom') || /dormitorio|bedroom|chambre|habitación/i.test(r.name)).length
  const [furnished, furniture] = useState(true), [dimensions, toggle] = useState(true), [full, zoom] = useState(false)
  const reading = useRef<HTMLElement>(null)
  function pick(id: string) {
    select(id === room ? '' : id)
    if (full) zoom(false)
    if (id !== room && matchMedia('(max-width:730px)').matches) {
      requestAnimationFrame(() => reading.current?.scrollIntoView({ block: 'start' }))
    }
  }
  const drawing = <div className="drawing">
    <div className="bar">
      <span className="smallover">{c.plan} · {survey?.title ?? getActiveArchitecture(scene).name}</span>
      <div className="blueprintTools flex">
        <Button active={dimensions} icon="ruler" label={c.dims} onClick={() => toggle(!dimensions)} />
        <Button active={furnished} icon="sofa" label={c.furniture} onClick={() => furniture(!furnished)} />
        <Button icon="expand" label={full ? s.close : c.expand} onClick={() => zoom(!full)} />
      </div>
    </div>
    <div className="drawingArea"><Plan scene={scene} survey={survey} selected={room} fixtures={furnished ? scene.fixtures : []}
      change={pick} dimensions={dimensions} /></div>
    <div className="bar planLegend"><small>{c.areas}</small>
      {dimensions && <small>≈ {d.approx} &nbsp; ∼ {d.derived}</small>}</div>
  </div>
  return <>
    <div className="infoStats">
      <span><strong>{units.formatArea(interior)}</strong> {c.interior}</span>
      {apartment.balcony && <span><strong>{units.formatArea(apartment.balcony.reportedArea)}</strong> {c.balcony}</span>}
      {bedrooms > 0 && <span><strong>{bedrooms}</strong> {c.beds}</span>}
      {survey && <span><strong>{Object.keys(survey.inputs).length}</strong> {c.dimensions}</span>}
    </div>
    <div className="planBody">{drawing}
      <section ref={reading} className="reading">
        {!selected ? <>
          <div className="bar roomTitle"><h2>{s.rooms}</h2><small>{units.areaUnit}</small></div>
          <div className="areaRows">{sorted.map(r =>
            <button type="button" key={r.id} onClick={() => pick(r.id)} className="areaRow"><Icon name={roomIcon(r.id)} />
              <span className="stretch">{name(r.id)}</span><b>{formatNumber(units.toDisplayArea(r.reportedArea), 2)}</b><Icon name="right" size={14} />
            </button>)}</div>
          {survey && <Row icon="list" title={pending + ' ' + s.checks.toLocaleLowerCase(locale)} sub={c.notes} onClick={() => navigate('info/pending')} />}
        </> : <>
          <div className="flex roomReturn">
            <Button icon="back" className="bare" onClick={() => select('')}>{s.rooms}</Button>
            <select aria-label={c.room} value={room} onChange={event => select(event.target.value)}>
              {sorted.map(r => <option key={r.id} value={r.id}>{name(r.id)}</option>)}
            </select>
          </div>
          <div className="bar roomTitle"><h2>{name(room)}</h2><strong>{units.formatArea(selected.reportedArea)}</strong></div>
          <div className="flex reach">
            {survey && <Button icon="list" className="outline" onClick={() => navigate('info/records', room)}>{s.records}</Button>}
            {room !== apartment.balcony?.id && <Button icon="cube" className="primary" onClick={() => viewRoom(room)}>{c.view3D}</Button>}
          </div>
          {survey && <><RoomReadings room={room} survey={survey} />
            <Button icon="ruler" className="outline wideBtn" onClick={edit}>{readOnly ? c.all : c.edit}</Button></>}
          {!survey && <div className="measureList"><h3>{d.furniture}</h3>
            {scene.fixtures.filter(item => item.roomId === room).map(item => <p key={item.id}>{item.label}</p>)}</div>}
        </>}
      </section>
    </div>
    {full && <Modal title={selected ? name(room) : s.all} close={() => zoom(false)} className="light fullPlan">{drawing}</Modal>}
  </>
}

function RoomReadings({ survey, room }: { survey: HomeSurvey; room: string }) {
  const { locale } = useLocale(), c = infoCopy[locale], labels = surveyCopy(locale)
  const units = useUnits(), values = readings(survey)
  const groups = (Object.keys(fields) as Group[]).filter(key => key === room || room === 'kitchen' && (key === 'counter' || key === 'boiler'))
  const projections = survey.projections?.filter(item => item.roomId === room) ?? []
  return <>
    {!groups.some(group => fields[group].some(key => survey.inputs[key])) && <Hint>{c.missing}</Hint>}
    {groups.filter(group => fields[group].some(key => survey.inputs[key])).map(group => <div key={group} className="measureList">
      <h3>{group === room ? c.measures : roomName(group, locale)}</h3>
      {fields[group].map(key => {
        const input = survey.inputs[key]
        if (!input) return null
        const status = survey.corrections.some(entry => entry.key === key)
          ? values[key] === input.cm ? 'confirmed' : 'corrected' : input.status
        return <div key={key} className="measureLine" title={input.source}>
          <span>{fieldName(key, locale)}</span><span className={'chip ' + status}>{labels[status]}</span>
          <strong>{units.formatDimensions([values[key] / 100], 'compact')}</strong>
        </div>
      })}
    </div>)}
    {projections.length > 0 && <div className="measureList"><h3>{c.projection}</h3>
      {projections.map(p => <div key={p.id} className="projection"><strong>{p.label}</strong>
        <small>{units.formatDimensions([p.length, p.depth, p.height].flatMap(v => v == null ? [] : [v / 100]), 'compact')}</small>
        <small>{p.side == null ? c.unverified : c.estimated}</small>
      </div>)}</div>}
  </>
}
