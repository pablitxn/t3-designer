// A probe creates a real GPU context. Reuse a successful capability check
// across workspace switches, but retry failures and actual context losses.
let supported = false
if (typeof document !== 'undefined') {
  const reset = () => { supported = false }
  document.addEventListener('webglcontextlost', reset, true)
  import.meta.hot?.dispose(() => document.removeEventListener('webglcontextlost', reset, true))
}

export function supportsWebGL2() {
  if (supported) return true
  try {
    const context = document.createElement('canvas').getContext('webgl2')
    if (!context) return false
    context.getExtension('WEBGL_lose_context')?.loseContext()
    supported = true
    return true
  } catch {
    return false
  }
}
