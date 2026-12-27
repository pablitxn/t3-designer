import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import { mutate, PrivateApiError, request, type ProjectSummary } from './api'
import type { PrivateCopy } from './copy'

export type ProjectIdentity = Pick<ProjectSummary, 'id' | 'name' | 'revision'>
type ProjectLists = { active: ProjectSummary; archived: ProjectIdentity & { archivedAt: string } }

export function useProjectList<Scope extends keyof ProjectLists>(c: PrivateCopy, scope: Scope) {
  const archived = scope === 'archived'
  const [projects, setProjects] = useState<ProjectLists[Scope][] | null>(null)
  const [hasArchive, setHasArchive] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [deleting, setDeleting] = useState<ProjectIdentity | null>(null)
  const pending = useRef<AbortController | null>(null)
  const load = useCallback(async () => {
    pending.current?.abort()
    const controller = new AbortController()
    pending.current = controller
    try {
      const { projects, hasArchived } = await request<{ projects: ProjectLists[Scope][]; hasArchived?: boolean }>(
        archived ? '/api/projects/archived' : '/api/projects', { signal: controller.signal })
      if (controller.signal.aborted) return
      setProjects(projects)
      setHasArchive(!!hasArchived)
    } catch {
      if (!controller.signal.aborted) { setProjects(null); setError(c.unavailable) }
    }
  }, [archived, c.unavailable])

  const checkOnFocus = useEffectEvent(() => {
    if (!document.hidden && !busy && !deleting && projects) void load()
  })

  useEffect(() => {
    function refresh() { setError(''); setNotice(''); void load() }
    function check() { checkOnFocus() }
    refresh()
    window.addEventListener('focus', check)
    // The settings dialog can restore or delete a project over a filtered directory.
    if (!archived) window.addEventListener('t3:archive-changed', refresh)
    return () => {
      pending.current?.abort()
      window.removeEventListener('focus', check)
      window.removeEventListener('t3:archive-changed', refresh)
    }
  }, [archived, load])

  const changeProject = useCallback(async (project: ProjectIdentity, confirmName?: string) => {
    if (busy) return
    const { id, revision, name } = project
    const path = `/api/projects/${id}`
    setBusy(true); setError(''); setNotice('')
    try {
      if (confirmName !== undefined) {
        await mutate(path, { revision, confirmName }, 'DELETE')
        setNotice(c.projectDeleted.replace('{name}', () => name))
      } else {
        await mutate(path + (archived ? '/restore' : '/archive'), { revision })
        setNotice((archived ? c.projectRestored : c.projectArchived).replace('{name}', () => name))
        if (!archived) setHasArchive(true)
      }
      pending.current?.abort()
      setProjects(current => current?.filter(item => item.id !== id) ?? null)
    } catch (reason) {
      const stale = reason instanceof PrivateApiError && [403, 404, 409].includes(reason.status)
      setError(stale ? c.listChanged : c.actionUnconfirmed)
      // A lost reply can also mean the server already committed the action.
      // Re-read the list and require a fresh confirmation before any retry.
      void load()
    } finally {
      if (archived) window.dispatchEvent(new Event('t3:archive-changed'))
      setDeleting(null)
      setBusy(false)
    }
  }, [archived, busy, c, load])

  return { projects, hasArchive, busy, setBusy, error, setError, notice, setNotice, deleting, setDeleting,
    changeProject, retry: () => { setError(''); void load() } }
}
