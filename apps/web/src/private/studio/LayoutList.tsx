import { useState } from 'react'
import type { ProjectSnapshot } from '@t3-designer/scene-schema'
import { useLocale } from '../../i18n/useLocale'
import { editorCopy } from '../../editor/copy'
import {
  duplicateArchitecture, duplicateLayout, getActiveArchitecture, getActiveLayout,
  renameArchitecture, renameLayout, type EditorSnapshot,
} from '../../editor/model'
import { matchText } from '../planning/model'
import { studioCopy } from './copy'
import { Button, Field, Hint, Icon, Modal, Search } from './controls'
import { Plan } from './Plan'

type Props = {
  scene: EditorSnapshot; readOnly: boolean; close: () => void; save?: () => void
  apply: (change: (current: ProjectSnapshot) => ProjectSnapshot) => boolean
  switchVariant: (id: string) => void; switchLayout: (id: string) => void
}
type Naming = { architecture: boolean; id?: string; name: string }

export function LayoutList({ scene, readOnly, apply, switchVariant, switchLayout, close, save }: Props) {
  const { locale } = useLocale(), c = editorCopy[locale], s = studioCopy[locale]
  const [query, setQuery] = useState('')
  const [naming, setNaming] = useState<Naming>()
  const [error, setError] = useState('')
  const variant = getActiveArchitecture(scene), layout = getActiveLayout(scene)
  const list = variant.layouts.filter(item => matchText(item.name).includes(matchText(query)))
  function nameDialog(architecture: boolean, source: { id: string; name: string }, duplicate = false) {
    setError('')
    let name = source.name
    if (duplicate) {
      const prefix = source.name.slice(0, 61) + ' · ' + s.copy
      const names = new Set((architecture ? scene.editor.architectures : variant.layouts).map(item => matchText(item.name)))
      name = prefix
      let index = 2
      while (names.has(matchText(name))) name = prefix + ' ' + index++
    }
    setNaming({ architecture, name, id: duplicate ? undefined : source.id })
  }
  function submit(name: string) {
    if (!naming || readOnly) return
    const { id, architecture } = naming
    const source = architecture ? scene.editor.architectures : variant.layouts
    if (!name) { setError(c.nameError); return }
    if (source.some(item => item.id !== id && matchText(item.name) === matchText(name))) { setError(s.duplicate); return }
    const change = id ? (architecture ? renameArchitecture : renameLayout) : (architecture ? duplicateArchitecture : duplicateLayout)
    if (!apply(current => change(current, id ?? crypto.randomUUID(), name))) { setError(c.error); return }
    if (!id) { close(); return }
    setQuery('')
    setNaming(undefined)
  }
  if (naming) return <Modal key="name" title={naming.id ? s.rename : naming.architecture ? c.duplicateArchitecture : s.saveAs}
    close={() => setNaming(undefined)} back={() => setNaming(undefined)}>
    <form className="stack" onSubmit={event => {
      event.preventDefault()
      submit(String(new FormData(event.currentTarget).get('name')).trim())
    }}>
      <p>{naming.architecture ? c.variantHint : s.allRooms}</p>
      <Field name={naming.id ? s.name : c.copyName}><input autoFocus name="name" required maxLength={80}
        defaultValue={naming.name} onFocus={event => event.currentTarget.select()} /></Field>
      {!naming.id && !naming.architecture && <Hint>{s.saveHint}</Hint>}
      {error && <p role="alert">{error}</p>}
      <Button type="submit" className="primary" disabled={readOnly}>{naming.id ? s.rename : naming.architecture ? c.duplicateArchitecture : s.saveAs}</Button>
    </form>
  </Modal>
  return <Modal key="list" title={s.layouts} className="side layoutList" close={close}>
    <p>{s.allRooms}</p>
    <div className="bar variantPicker">
      <Field name={c.architecture}><select value={variant.id} onChange={event => { switchVariant(event.target.value); setQuery('') }}>
        {scene.editor.architectures.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
      </select></Field>
      {!readOnly && <><Button icon="edit" label={s.rename + ' · ' + variant.name} onClick={() => nameDialog(true, variant)} />
        <Button icon="copy" label={c.duplicateArchitecture} onClick={() => nameDialog(true, variant, true)} /></>}
    </div>
    {variant.layouts.length > 6 && <Search label={s.search} value={query} change={setQuery} />}
    <div className="layoutCards">
      {list.map(item => <div key={item.id} className={'layoutCard' + (item.id === layout.id ? ' selected' : '')}>
        <button type="button" className="layoutPick" data-layout-id={item.id} aria-pressed={item.id === layout.id}
          onClick={() => { if (item.id !== layout.id) switchLayout(item.id); close() }}>
          <div className="layoutPlan"><Plan scene={scene} fixtures={item.fixtures} mini /></div>
          <span><strong>{item.name}</strong><small>{s.all}</small>
            {item.id === layout.id && <small className="ok"><Icon name="check" size={14} />{s.inUse}</small>}
          </span>
        </button>
        {!readOnly && <Button label={s.rename + ' ' + item.name} icon="edit" size={16} onClick={() => nameDialog(false, item)} />}
      </div>)}
      {!list.length && <small>{{ es: 'Sin resultados', en: 'No results', fr: 'Aucun résultat' }[locale]}</small>}
    </div>
    {!readOnly && <div className="modalfooter">
      <Button icon="copy" className="primary wideBtn" onClick={() => nameDialog(false, layout, true)}>{s.saveNew}</Button>
      <Button icon="save" className="wideBtn" disabled={!save} onClick={() => { close(); save?.() }}>{s.saveIn} {layout.name}</Button>
    </div>}
  </Modal>
}
