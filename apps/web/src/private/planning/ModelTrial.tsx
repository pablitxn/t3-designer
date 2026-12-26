import { lazy, Suspense, useMemo, useState, type FormEvent } from 'react'
import { getAssetMobility, isFixtureMovable, type PlanItem, type ProjectSnapshot } from '@t3-designer/scene-schema'
import { ensureEditor, getActiveArchitecture, getActiveLayout, renameLayout, tryModelInCopy, type TrialSelection } from '../../editor/model'
import { useUnits } from '../../lib/useUnits'
import { button, Feedback, Field, input, primary } from '../ui'
import { PlanDialog, Thumbnail } from './PlanControls'
import type { PlanningCopy } from './copy'
import { matchText, type CatalogAsset } from './model'
import { useCatalogLabels } from './useCatalogLabels'

const EditorScene = lazy(() => import('../../editor/EditorScene').then(module => ({ default: module.EditorScene })))
const inspect = () => undefined

type Props = {
  c: PlanningCopy; scene: ProjectSnapshot; item: PlanItem; asset: CatalogAsset; targetId?: string
  onKeep: (scene: ProjectSnapshot, selection: TrialSelection) => void; onClose: () => void
}

export function ModelTrial({ c, scene, item, asset, targetId, onKeep, onClose }: Props) {
  const units = useUnits()
  const labels = useCatalogLabels(scene)
  const source = useMemo(() => ensureEditor(scene), [scene])
  const [ids] = useState(() => ({ layout: crypto.randomUUID(), instance: crypto.randomUUID() }))
  const options = scene.fixtures.filter(entry => entry.assetId !== asset.id)
  const canAdd = getAssetMobility(asset) === 'movable' && scene.apartment.rooms.length > 0
  const [choice, setChoice] = useState(() => options.some(entry => entry.id === targetId) ? 'replace:' + targetId : '')
  const [roomId, setRoomId] = useState(() =>
    labels.rooms.find(room => [room.id, room.name, room.source].some(name => matchText(name) === matchText(item.room)))?.id
    ?? (labels.rooms.length === 1 ? labels.rooms[0].id : ''))
  const [before, setBefore] = useState(false)
  const [overview, setOverview] = useState(false)
  const [error, setError] = useState('')
  const target = options.find(entry => choice === 'replace:' + entry.id)
  const original = scene.assets.find(entry => entry.id === target?.assetId)
  const fixed = !!target && !isFixtureMovable(target, original)
  const installed = target?.dimensions ?? original?.dimensions
  const name = `${c.after} · ${item.name}`.slice(0, 80).trim()
  const full = getActiveArchitecture(source).layouts.length >= 64
  const awaitingRoom = choice === 'add' && !roomId
  const trial = useMemo(() => {
    if (!choice || full || awaitingRoom) return null
    try {
      return tryModelInCopy(source, ids.layout, name, asset.id, target ? { replaceId: target.id } : { addId: ids.instance, roomId })
    } catch { return null }
  }, [asset.id, awaitingRoom, choice, full, ids, name, roomId, source, target])
  const trialId = target?.id ?? ids.instance
  const focus = useMemo(() => {
    const placed = trial?.fixtures.find(entry => entry.id === trialId)
    if (!placed) return undefined
    const dimensions = placed.dimensions ?? asset.dimensions
    return {
      id: placed.id, position: placed.position, rotation: placed.rotation,
      dimensions: installed ? dimensions.map((length, i) => Math.max(length, installed[i])) as typeof dimensions : dimensions,
    }
  }, [asset.dimensions, installed, trial, trialId])
  function choose(value: string) {
    setChoice(value); setBefore(false); setOverview(false); setError('')
  }
  function pick(id: string | null) {
    if (id && (!trial || overview) && options.some(entry => entry.id === id)) choose('replace:' + id)
  }
  function keep(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!trial) return
    const layoutName = String(new FormData(event.currentTarget).get('layout') ?? '').trim()
    if (!layoutName) { setError(c.cannotTry); return }
    onKeep(layoutName === name ? trial : renameLayout(trial, ids.layout, layoutName), { layoutId: ids.layout, fixtureId: trialId })
  }
  return <PlanDialog title={c.trial} close={c.close} onClose={onClose} wide>
    <form onSubmit={keep}>
      <div className="planning-comparison">
        <div className="planning-preview">
          <div className="planning-preview-controls">
            <button type="button" className={button} aria-pressed={before || !trial} onClick={() => setBefore(true)}>{c.before}</button>
            <button type="button" className={button} aria-pressed={!!trial && !before} disabled={!trial} onClick={() => setBefore(false)}>{c.after}</button>
            {trial && <button className={button} type="button" onClick={() => setOverview(!overview)}>{overview ? c.focus : c.overview}</button>}
          </div>
          <div className="planning-canvas">
            <Suspense fallback={<p role="status">{c.model}…</p>}>
              <EditorScene scene={before || !trial ? scene : trial} mode="3d" editable={false} snap={0} projectId={scene.project.id}
                lighting="studio" selectedId={overview ? trialId : null} focus={overview ? undefined : focus}
                onMove={inspect} onSelect={pick} />
            </Suspense>
          </div>
          <p className="planning-simplified">{c.simplified}</p>
        </div>
        <div className="planning-fields">
          <div className="planning-model">
            <Thumbnail category={item.category} asset={asset} />
            <div><strong>{labels.model(asset)}</strong><p>{c.originalSize} · {units.formatDimensions(asset.dimensions, 1)}</p></div>
          </div>
          <Field label={c.replacement} help={options.length && (!choice || overview) ? c.pick : undefined}>
            <select className={input} value={choice} data-initial-focus onChange={event => choose(event.target.value)}>
              <option value="">{c.select}</option>
              {canAdd && <option value="add">{c.newObject}</option>}
              {labels.rooms.map(room => {
                const fixtures = options.filter(entry => entry.roomId === room.id)
                const names = fixtures.map(labels.object)
                const occurrences = new Map<string, number>()
                return fixtures.length > 0 && <optgroup key={room.id} label={room.name}>
                  {fixtures.map((entry, index) => {
                    const label = names[index], number = (occurrences.get(label) ?? 0) + 1
                    occurrences.set(label, number)
                    return <option key={entry.id} value={'replace:' + entry.id}>
                      {label}{number > 1 || names.lastIndexOf(label) > index ? ' ' + number : ''}
                      {!isFixtureMovable(entry, scene.assets.find(a => a.id === entry.assetId)) ? ' · ' + c.fixed : ''}
                    </option>
                  })}
                </optgroup>
              })}
            </select>
          </Field>
          {choice === 'add' && <Field label={c.room}>
            <select className={input} value={roomId} required onChange={event => { setRoomId(event.target.value); setBefore(false) }}>
              <option value="">{c.selectRoom}</option>
              {labels.rooms.map(room => <option key={room.id} value={room.id}>{room.name}</option>)}
            </select>
          </Field>}
          {installed && <div className="planning-installed">
            <strong>{c.installed} · {units.formatDimensions(installed, 1)}</strong>
            {fixed && <p>{c.fitted}</p>}
          </div>}
          <Field label={c.newLayout} help={c.current + ' · ' + getActiveLayout(source).name}>
            <input className={input} name="layout" maxLength={80} required defaultValue={name} />
          </Field>
          <p className="planning-note">{c.trialHelp}</p>
          <Feedback error message={full || (choice && !awaitingRoom && !trial) ? c.cannotTry : !canAdd && !options.length ? c.noTarget : error} />
        </div>
      </div>
      <footer><button type="button" className={button} onClick={onClose}>{c.cancel}</button>
        <button className={primary} type="submit" disabled={!trial}>{c.keep}</button></footer>
    </form>
  </PlanDialog>
}
