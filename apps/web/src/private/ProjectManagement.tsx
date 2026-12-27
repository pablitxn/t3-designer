import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { PrivateCopy } from './copy'
import { button, Feedback, input, muted } from './ui'
import { useProjectList, type ProjectIdentity } from './useProjectList'
import { WorkspaceIcon } from './WorkspaceIcon'
import './project-management.css'

export function ProjectMenu({ project, c, busy, onArchive, onDelete }: {
  project: ProjectIdentity; c: PrivateCopy; busy: boolean
  onArchive: (project: ProjectIdentity) => void; onDelete: (project: ProjectIdentity) => void
}) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const firstItem = useRef(0)
  const id = useId()
  const label = c.projectActions.replace('{name}', () => project.name)

  useLayoutEffect(() => {
    const element = menu.current
    if (!element || !open) return
    const rect = element.getBoundingClientRect()
    if (rect.bottom > window.innerHeight - 8 && rect.top > rect.height + 60) element.classList.add('above')
    element.querySelectorAll('button')[firstItem.current]?.focus({ preventScroll: true })
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !element?.contains(event.target) && !trigger.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [open])

  function close() {
    setOpen(false)
    trigger.current?.focus({ preventScroll: true })
  }
  return <div className="project-options" onBlur={event => {
    // WebKit can blur a focused menu item before firing a pointer click.
    // Pointer dismissal is handled above, independently of focus.
    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false)
  }}>
    <button ref={trigger} className="project-more" type="button" aria-label={label} title={label} disabled={busy}
      aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined}
      onClick={() => { firstItem.current = 0; setOpen(!open) }}
      onKeyDown={event => {
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
        event.preventDefault()
        firstItem.current = event.key === 'ArrowUp' ? 1 : 0
        setOpen(true)
      }}>
      <WorkspaceIcon name="moreVertical" size={22} />
    </button>
    {open && <div ref={menu} className="project-menu" id={id} role="menu" aria-label={label} onKeyDown={event => {
      if (event.key === 'Escape') { event.preventDefault(); close(); return }
      if (event.key === 'Tab') { close(); return }
      const items = [...event.currentTarget.querySelectorAll('button')]
      const index = items.indexOf(document.activeElement as HTMLButtonElement)
      const destinations: Record<string, number> = {
        Home: 0, End: items.length - 1, ArrowDown: (index + 1) % items.length, ArrowUp: (index - 1 + items.length) % items.length,
      }
      if (Object.hasOwn(destinations, event.key)) {
        event.preventDefault()
        items[destinations[event.key]].focus()
      }
    }}>
      <button type="button" role="menuitem" tabIndex={-1} onClick={() => { close(); onArchive(project) }}>
        <WorkspaceIcon name="archive" size={18} />{c.archiveProject}
      </button>
      <button type="button" role="menuitem" tabIndex={-1} className="project-destructive" onClick={() => { close(); onDelete(project) }}>
        <WorkspaceIcon name="trash" size={18} />{c.deleteProject}
      </button>
    </div>}
  </div>
}

export function DeleteProjectDialog({ project, c, busy, onCancel, onDelete }: {
  project: ProjectIdentity; c: PrivateCopy; busy: boolean; onCancel: () => void
  onDelete: (project: ProjectIdentity, confirmName: string) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState('')
  const id = useId()
  const matches = name === project.name && name.length > 0
  const mismatch = !project.name.startsWith(name)
  useLayoutEffect(() => {
    const element = dialog.current!
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    element.showModal()
    return () => { element.close(); document.body.style.overflow = overflow }
  }, [])
  return createPortal(<dialog ref={dialog} className="project-delete" aria-labelledby={id} aria-describedby={id + '-warning'}
    aria-busy={busy} onCancel={event => {
      event.preventDefault()
      event.stopPropagation()
      if (!busy) onCancel()
    }}>
    <header>
      <span className="project-destructive"><WorkspaceIcon name="trash" size={22} /></span>
      <h2 id={id}>{c.deleteProject}</h2>
    </header>
    <p id={id + '-warning'}>{c.deleteWarning}</p>
    <strong id={id + '-name'} dir="auto">{project.name}</strong>
    <label htmlFor={id + '-confirm'}>{c.deleteHint}</label>
    <input id={id + '-confirm'} className={input} value={name} onChange={event => setName(event.target.value)}
      aria-describedby={id + '-name ' + id + '-error'} aria-invalid={mismatch} autoFocus
      required autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} disabled={busy} />
    <div id={id + '-error'} role="status" className="project-destructive">{mismatch ? c.nameMismatch : ''}</div>
    <footer>
      <button type="button" className={button} disabled={busy} onClick={onCancel}>{c.cancel}</button>
      <button type="button" className={button + ' confirm-delete'} disabled={busy || !matches}
        onClick={() => { if (!busy && matches) onDelete(project, name) }}>
        {busy ? c.pending : c.deletePermanently}
      </button>
    </footer>
  </dialog>, document.body)
}

export function ArchivedProjects({ c, language }: { c: PrivateCopy; language: string }) {
  const { projects, busy, error, notice, retry, deleting, setDeleting, changeProject } = useProjectList(c, 'archived')
  const date = useMemo(() => new Intl.DateTimeFormat(language, { dateStyle: 'medium' }), [language])
  return <div className="project-archive">
    <Feedback message={error} error />
    <Feedback message={notice} />
    {projects === null
      ? error ? <button className={button} onClick={retry}>{c.retry}</button> : <p role="status" className={muted}>{c.loading}</p>
      : projects.length === 0 ? <p className="archive-empty"><WorkspaceIcon name="archive" size={26} />{c.archiveEmpty}</p>
      : projects.map(project => <article key={project.id} aria-labelledby={'archive-' + project.id}>
        <div>
          <h4 id={'archive-' + project.id}>{project.name}</h4>
          <time dateTime={project.archivedAt}>{c.archivedOn} {date.format(new Date(project.archivedAt))}</time>
        </div>
        <div className="archive-actions">
          <button type="button" className={button} disabled={busy} aria-describedby={'archive-' + project.id} onClick={() => void changeProject(project)}>
            <WorkspaceIcon name="restore" size={17} />{c.restoreProject}
          </button>
          <button type="button" className={button + ' project-destructive'} aria-label={c.deleteProject} title={c.deleteProject}
            disabled={busy} aria-describedby={'archive-' + project.id} onClick={() => setDeleting(project)}><WorkspaceIcon name="trash" size={17} /></button>
        </div>
      </article>)}
    {deleting && <DeleteProjectDialog project={deleting} c={c} busy={busy} onCancel={() => setDeleting(null)} onDelete={changeProject} />}
  </div>
}
