import { memo, useCallback, useMemo, useRef, useState, type FormEvent } from 'react'
import { StudioIcon } from '../components/StudioIcon'
import { goTo, mayDuplicate, mayViewBudget, mutate, type Project, type ProjectSummary } from './api'
import { DeleteProjectDialog, ProjectMenu } from './ProjectManagement'
import { useProjectList, type ProjectIdentity } from './useProjectList'
import type { PrivateCopy } from './copy'
import { pages } from './workspace-pages'
import { PlanMark } from './PlanMark'
import { RouteLink } from './WorkspaceNavigation'
import { WorkspaceIcon } from './WorkspaceIcon'
import { button, Field, Feedback, input, muted, panel, primary } from './ui'

export function Projects({ c, language }: { c: PrivateCopy; language: string }) {
  const dateFormat = useMemo(() => new Intl.DateTimeFormat(language), [language])
  const { projects, hasArchive, busy, setBusy, error, setError, notice, setNotice, retry, deleting, setDeleting, changeProject } = useProjectList(c, 'active')
  const [name, setName] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const newProject = useRef<HTMLButtonElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const creating = name !== null
  const filter = query.trim().toLocaleLowerCase(language)
  const matches = useMemo(() => !filter ? projects ?? [] : projects?.filter(project =>
    project.name.toLocaleLowerCase(language).includes(filter) || project.notes?.toLocaleLowerCase(language).includes(filter)
  ) ?? [], [projects, language, filter])
  function cancel() {
    setName(null)
    if (projects) setError('')
    newProject.current?.focus()
  }
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return
    if (!name?.trim()) return
    setBusy(true); setError(''); setNotice('')
    pages.ProjectEditor.preload()
    try { const { project } = await mutate<{ project: Project }>('/api/projects', { name: name.trim() }); goTo(`/app/projects/${project.id}`) }
    catch { setError(c.genericError) } finally { setBusy(false) }
  }
  const duplicate = useCallback(async (project: ProjectSummary) => {
    if (busy) return; setBusy(true); setError(''); setNotice('')
    pages.ProjectEditor.preload()
    try { const { project: copy } = await mutate<{ project: Project }>(`/api/projects/${project.id}/clone`, {}); goTo(`/app/projects/${copy.id}`) }
    catch { setError(c.genericError) } finally { setBusy(false) }
  }, [busy, c.genericError, setBusy, setError, setNotice])
  return <section className="account-projects">
    <header className="projects-header">
      <h1>{c.projects}</h1>
      <button ref={newProject} type="button" className={primary} onClick={() => creating ? cancel() : setName(c.defaultProject)}
        aria-expanded={creating} aria-label={c.newProject} title={c.newProject} disabled={busy}>
        <WorkspaceIcon name="plus" size={21} />
      </button>
    </header>
    <Feedback message={error} error />
    <Feedback message={notice} />
    {creating && <form onSubmit={event => { void create(event) }}
      onKeyDown={event => { if (!busy && event.key === 'Escape') cancel() }}
      className={`${panel} project-create`}>
      <Field label={c.projectName}><input name="projectName" className={input} value={name}
        onChange={event => setName(event.target.value)} onFocus={event => event.currentTarget.select()}
        maxLength={120} required autoFocus disabled={busy} /></Field>
      <button className={primary} disabled={busy || !name.trim()}>{busy ? c.pending : c.create}</button>
      <button type="button" className={button} disabled={busy} onClick={cancel}>{c.cancel}</button>
    </form>}
    {projects === null
      ? error ? <button className={button} onClick={retry}>{c.retry}</button> : <p role="status" className={muted}>{c.loading}</p>
      : projects.length === 0 ? <div className={`${panel} projects-empty`}>
        <PlanMark />
        <h2>{hasArchive ? c.noActiveProjects : c.emptyTitle}</h2>
        <p>{c.emptyIntro}</p>
        {!creating && <button className={primary} aria-label={`+ ${c.newProject}`} onClick={() => setName(c.defaultProject)}><WorkspaceIcon name="plus" />{c.newProject}</button>}
      </div>
      : <div className={`${panel} project-list`}>
        <div className="project-list-tools">
          <label className="project-search">
            <WorkspaceIcon name="search" />
            <input ref={search} type="search" className={input} aria-label={c.searchProjects} placeholder={c.searchHint}
              value={query} onChange={event => setQuery(event.target.value)} />
          </label>
        </div>
        {!matches.length && <div className="projects-empty">
          <p role="status">{c.noMatches}</p>
          <button type="button" className={button} onClick={() => { setQuery(''); search.current?.focus() }}>{c.clearSearch}</button>
        </div>}
        {matches.map(project => <ProjectRow key={project.id} project={project} c={c}
          dateFormat={dateFormat} duplicate={duplicate} busy={busy} onArchive={changeProject} onDelete={setDeleting} />)}
      </div>}
    {deleting && <DeleteProjectDialog project={deleting} c={c} busy={busy} onCancel={() => setDeleting(null)} onDelete={changeProject} />}
  </section>
}

const ProjectRow = memo(function ProjectRow({ project, c, dateFormat, duplicate, busy, onArchive, onDelete }: {
  project: ProjectSummary; c: PrivateCopy; dateFormat: Intl.DateTimeFormat
  duplicate: (project: ProjectSummary) => void; busy: boolean
  onArchive: (project: ProjectIdentity) => void; onDelete: (project: ProjectIdentity) => void
}) {
  const updated = new Date(project.updatedAt)
  return <article className="project-row">
    <div className="project-summary">
      {project.role === 'owner' && <ProjectMenu project={project} c={c} busy={busy} onArchive={onArchive} onDelete={onDelete} />}
      <div className="project-symbol"><StudioIcon name={project.stage === 'setup' ? 'plan' : 'apartment'} size={23} /></div>
      <div className="tw:min-w-0">
        <h2><RouteLink href={`/app/projects/${project.id}`} className="project-name">{project.name}</RouteLink></h2>
        <p>{project.notes || c.noNotes}</p>
      </div>
    </div>
    <div className="project-info">
      <span>{c[project.role]}</span>
      <time dateTime={project.updatedAt}>{c.updated} {Number.isNaN(updated.getTime()) ? updated.toString() : dateFormat.format(updated)}</time>
    </div>
    <div className="project-actions">
      {mayDuplicate(project) && <button type="button" className={button} aria-label={c.duplicate} title={c.duplicate} disabled={busy}
        onClick={() => { void duplicate(project) }}><WorkspaceIcon name="copy" size={18} /></button>}
      {mayViewBudget(project) && <RouteLink href={`/app/projects/${project.id}#planning`} className="project-open project-plan" aria-label={c.planning} title={c.planning}>
        <StudioIcon name="calendar" size={18} />
      </RouteLink>}
      <RouteLink href={`/app/projects/${project.id}`} className="project-open" aria-label={c.open} title={c.open}>
        <WorkspaceIcon name="arrow" size={20} />
      </RouteLink>
    </div>
  </article>
})
