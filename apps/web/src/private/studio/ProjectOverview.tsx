import type { ReactNode } from 'react'
import { getActiveArchitecture, getActiveLayout, type EditorSnapshot } from '../../editor/model'
import { useLocale } from '../../i18n/useLocale'
import { getPrivateCopy } from '../copy'
import { remaining } from '../survey/projections'
import { RouteLink } from '../WorkspaceNavigation'
import { Button, Icon, Row } from './controls'
import { studioCopy } from './copy'
import type { StudioControls } from './navigation'
import { pagesCopy } from './pages-copy'
import './pages.css'

export function ProjectOverview({ workspace, scene, children }: {
  workspace: StudioControls; scene: EditorSnapshot; children: ReactNode
}) {
  const { locale } = useLocale(), c = getPrivateCopy(locale), s = studioCopy[locale], p = pagesCopy[locale]
  const { go, showPermissions, role, projectName } = workspace
  const { layouts, survey } = getActiveArchitecture(scene)
  const pending = survey && remaining(survey).length
  return <section className="paper projectsPage">
    <div className="pageWidth">
      <span className="smallover">{p.workspace}</span>
      <h1>{c.projects}</h1>
      <div className="projectCard">
        <div className="cover" inert>{children}</div>
        <section>
          <small>{p.current} · {c[role]}</small>
          <h2>{projectName}</h2>
          <p>{getActiveLayout(scene).name} · {layouts.length} {(layouts.length === 1 ? s.layout : s.layouts).toLocaleLowerCase(locale)}</p>
          <Button className="primary" icon="arrow" onClick={() => go('editor')}>{p.resume}</Button>
          {workspace.canViewBudget && <Row icon="table" title={c.planning} onClick={() => go('planning')} />}
          {pending ? <Row icon="ruler" title={p.visit} sub={p.checks + ' · ' + pending} onClick={() => go('info/pending')} />
            : <Row icon="plan" title={s.plan} onClick={() => go('info')} />}
          {showPermissions && <Row icon="share" title={s.permissions} onClick={showPermissions} />}
        </section>
      </div>
      <div className="bar footLine">
        <Button className="outline" icon="sofa" onClick={() => go('library')}>{c.assets}</Button>
        <RouteLink href="/app" className="btn manage"><Icon name="folders" />{p.all}</RouteLink>
      </div>
    </div>
  </section>
}
