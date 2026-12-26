import { memo, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { StudioIcon } from '../components/StudioIcon'
import { goTo, mutate, request, type Project, type ProjectSummary } from './api'
import type { PrivateCopy } from './copy'
import { getProjectStageCopy } from './project-stage'
import { pages } from './workspace-pages'
import { PlanMark } from './PlanMark'
import { RouteLink } from './WorkspaceNavigation'
import { WorkspaceIcon } from './WorkspaceIcon'
import { button, Field, Feedback, input, muted, panel, primary } from './ui'

export function Projects({ c, language }: { c: PrivateCopy; language: string }) {
  const stages = getProjectStageCopy(language)
  const dateFormat = useMemo(() => new Intl.DateTimeFormat(language), [language])
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null)
  const [error, setError] = useState('')
  const [name, setName] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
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
  const load = useCallback(async (signal?: AbortSignal) => {
    setError('')
    try { const data = await request<{ projects: ProjectSummary[] }>('/api/projects', { signal }); setProjects(data.projects) }
    catch { if (!signal?.aborted) setError(c.unavailable) }
  }, [c.unavailable])
  useEffect(() => { const abort = new AbortController(); void load(abort.signal); return () => abort.abort() }, [load])
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return
    if (!name?.trim()) return
    const example = new FormData(event.currentTarget).has('example')
    setBusy(true); setError('')
    pages.ProjectEditor.preload()
    try { const { project } = await mutate<{ project: Project }>('/api/projects', { name: name.trim(), ...(example ? { template: 't3' } : {}) }); goTo(`/app/projects/${project.id}`) }
    catch { setError(c.genericError) } finally { setBusy(false) }
  }
  const duplicate = useCallback(async (project: ProjectSummary) => {
    if (busy) return; setBusy(true); setError('')
    pages.ProjectEditor.preload()
    try { const { project: copy } = await mutate<{ project: Project }>(`/api/projects/${project.id}/clone`, {}); goTo(`/app/projects/${copy.id}`) }
    catch { setError(c.genericError) } finally { setBusy(false) }
  }, [busy, c.genericError])
  return <section className="account-projects">
    <header className="projects-header">
      <h1>{c.projectsTitle}</h1>
      <button ref={newProject} className={primary} onClick={() => creating ? cancel() : setName(c.defaultProject)}
        aria-expanded={creating} aria-label={`+ ${c.newProject}`} disabled={busy}>
        <WorkspaceIcon name="plus" />{c.newProject}
      </button>
    </header>
    <Feedback message={error} error />
    {creating && <form onSubmit={event => { void create(event) }}
      onKeyDown={event => { if (!busy && event.key === 'Escape') cancel() }}
      className={`${panel} project-create`}>
      <Field label={c.projectName}><input name="projectName" className={input} value={name}
        onChange={event => setName(event.target.value)} onFocus={event => event.currentTarget.select()}
        maxLength={120} required autoFocus disabled={busy} /></Field>
      <label className="tw:flex tw:min-h-11 tw:cursor-pointer tw:items-center tw:gap-2 tw:text-sm">
        <input type="checkbox" name="example" disabled={busy} />
        {language.startsWith('es') ? 'Usar una copia privada de la demo' : language.startsWith('fr') ? 'Partir d’une copie privée de la démo' : 'Start with a private copy of the demo'}
      </label>
      <button className={primary} disabled={busy || !name.trim()}>{busy ? c.pending : c.create}</button>
      <button type="button" className={button} disabled={busy} onClick={cancel}>{c.cancel}</button>
    </form>}
    {projects === null
      ? error ? <button className={button} onClick={() => { void load() }}>{c.retry}</button> : <p role="status" className={muted}>{c.loading}</p>
      : projects.length === 0 ? <div className={`${panel} projects-empty`}>
        <PlanMark />
        <h2>{c.emptyTitle}</h2>
        <p>{c.emptyIntro}</p>
        {!creating && <button className={primary} aria-label={`+ ${c.newProject}`} onClick={() => setName(c.defaultProject)}><WorkspaceIcon name="plus" />{c.newProject}</button>}
      </div>
      : <div className={`${panel} project-list`}>
        <div className="project-list-tools">
          <label className="project-search">
            <WorkspaceIcon name="search" />
            <input ref={search} type="search" className={input} aria-label={c.searchProjects} placeholder={c.searchProjects}
              value={query} onChange={event => setQuery(event.target.value)} />
          </label>
          <span aria-live="polite">{matches.length} / {projects.length}</span>
        </div>
        {!matches.length && <div className="projects-empty">
          <p>{c.noMatches}</p>
          <button type="button" className={button} onClick={() => { setQuery(''); search.current?.focus() }}>{c.clearSearch}</button>
        </div>}
        {matches.map(project => <ProjectRow key={project.id} project={project} c={c}
          dateFormat={dateFormat} stage={project.stage === 'setup' ? stages.setup : stages.ready}
          duplicate={duplicate} busy={busy} />)}
      </div>}
  </section>
}

const ProjectRow = memo(function ProjectRow({ project, c, dateFormat, stage, duplicate, busy }: {
  project: ProjectSummary; c: PrivateCopy; dateFormat: Intl.DateTimeFormat; stage: string
  duplicate: (project: ProjectSummary) => void; busy: boolean
}) {
  const updated = new Date(project.updatedAt)
  return <article className="project-row">
    <div className="project-summary">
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
    <span className="project-stage" data-stage={project.stage}>{stage}</span>
    <div className="project-actions">
      <button type="button" className={button} aria-label={c.duplicate} title={c.duplicate} disabled={busy}
        onClick={() => { void duplicate(project) }}><WorkspaceIcon name="copy" /><span>{c.duplicate}</span></button>
      <RouteLink href={`/app/projects/${project.id}#planning`} className="project-open project-plan"><StudioIcon name="calendar" size={16} />{c.planning}</RouteLink>
      <RouteLink href={`/app/projects/${project.id}`} className="project-open">{c.open} <WorkspaceIcon name="arrow" /></RouteLink>
    </div>
  </article>
})
