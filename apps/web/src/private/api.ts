import type { FoundationModels, HomePlan, ProjectFoundations, ProjectSnapshot } from '@t3-designer/scene-schema'

export type AccountUser = { id: string; name: string; email: string; role: 'user' | 'admin'; tier?: 'standard' | 'premium'; canInvite?: boolean; suspended?: boolean }
export type ProjectSummary = { id: string; name: string; notes: string; ownerId: string; role: 'owner' | 'editor' | 'viewer'; revision: number; createdAt: string; updatedAt: string; stage?: 'setup' | 'ready'; canDuplicate?: boolean; canViewBudget?: boolean }
export const mayDuplicate = (project: ProjectSummary) => project.role === 'owner' || project.canDuplicate === true
export const mayViewBudget = (project: ProjectSummary) => project.role === 'owner' || project.canViewBudget === true
export type Project = ProjectSummary & { scene: ProjectSnapshot | null; foundations?: ProjectFoundations | null; foundationModels?: FoundationModels | null; planning?: HomePlan }
export type ProjectMember = { userId: string; name: string; email: string; emailVerified: boolean; role: 'viewer' | 'editor'; canDuplicate: boolean; canViewBudget: boolean }
export class PrivateApiError extends Error {
  constructor(readonly status: number) { super(`Request failed (${status})`); this.name = 'PrivateApiError' }
}
function fetchPrivate(path: string, options: RequestInit) {
  const timeout = AbortSignal.timeout(15_000)
  return fetch(path, { credentials: 'same-origin', cache: 'no-store', ...options, signal: options.signal ? AbortSignal.any([options.signal, timeout]) : timeout, headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers } })
}
async function privateJson<T>(response: Response, notifyUnauthorized: boolean): Promise<T> {
  if (!response.ok) {
    // Let the browser finish the request without buffering error pages or
    // delaying the status notification until the body or timeout arrives.
    void response.body?.pipeTo(new WritableStream()).catch(() => undefined)
    if (response.status === 401 && notifyUnauthorized) window.dispatchEvent(new Event('t3:session-expired'))
    throw new PrivateApiError(response.status)
  }
  return response.status === 204 ? undefined as T : response.json() as Promise<T>
}
export async function request<T>(path: string, options: RequestInit = {}, notifyUnauthorized = true): Promise<T> {
  return privateJson<T>(await fetchPrivate(path, options), notifyUnauthorized)
}

export async function readProject(id: string, signal?: AbortSignal, recheck?: { etag: string | null }) {
  const headers = recheck?.etag ? { 'If-None-Match': recheck.etag } : undefined
  const response = await fetchPrivate('/api/projects/' + id, { signal, headers })
  if (headers && response.status === 304) return null
  const { project } = await privateJson<{ project: Project }>(response, !recheck)
  return { project, etag: response.headers.get('ETag') }
}

type SaveResult = { project: Project } | { summary: ProjectSummary & Pick<Project, 'planning'>; etag: string }
export async function saveProject(id: string, body: unknown, unchanged?: Project) {
  const result = await request<SaveResult>('/api/projects/' + id, {
    method: 'PUT', body: JSON.stringify(body),
    headers: unchanged ? { Prefer: 'omit-unchanged-design' } : undefined,
  })
  // Older servers and renames return the complete authoritative document.
  if ('project' in result) return { project: result.project, etag: null }
  const { summary, etag } = result
  if (!unchanged || summary.id !== id || unchanged.id !== id || summary.revision !== unchanged.revision + 1) {
    throw new Error('Unexpected project revision in save response')
  }
  // Never reuse planning from the draft. The grant could have changed on save.
  const { scene, foundations, foundationModels } = unchanged
  return { project: { ...summary, scene, foundations, foundationModels }, etag }
}

export function mutate<T>(path: string, body: unknown, method = 'POST', notifyUnauthorized = true): Promise<T> {
  return request<T>(path, { method, body: JSON.stringify(body) }, notifyUnauthorized)
}
export function goTo(path: string, replace = false, force = false) {
  if (!force && !window.dispatchEvent(new CustomEvent('t3:before-navigate', { cancelable: true }))) return
  if (replace) window.history.replaceState(null, '', path)
  else window.history.pushState(null, '', path)
  window.dispatchEvent(new PopStateEvent('popstate'))
}
