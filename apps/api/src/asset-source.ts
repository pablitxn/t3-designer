/** Only the submitted product URL can identify a product. A photo-only job
 * has no web sources, even when a planner returns plausible-looking links. */
export function submittedSource(source: unknown, url?: string) {
  const result: Record<string, unknown> = { ...(source as Record<string, unknown>) }
  if (url) result.url = url
  else {
    delete result.url
    delete result.references
  }
  return result
}
