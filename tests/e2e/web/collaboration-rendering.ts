import type { Page, TestInfo } from '@playwright/test'

export const gitlabPreview = process.env.GITLAB_CI === 'true'
  && process.env.CI === 'true' && process.env.T3_CI_PREBUILT === 'true'

// Keep real rendering as the default. Only explicitly marked UI checks on the
// prebuilt GitLab runner use the editor's existing WebGL fallback.
export async function configureCollaborationRendering({ page }: { page: Page }, info: TestInfo) {
  if (gitlabPreview && info.tags.includes('@non3d')) await disableWebGL(page)
}

export async function disableWebGL(page: Page) {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', { value: function (kind: string, ...args: unknown[]) { return /webgl/i.test(kind) ? null : Reflect.apply(original, this, [kind, ...args]) } })
  })
}
