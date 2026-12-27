import { expect, test, type Page } from '@playwright/test'
import { openSettings } from './settings-helpers'

test.use({ locale: 'es-AR' })
const user = { id: 'guest-turns-owner', name: 'Owner', email: 'owner@example.test', role: 'user' }

async function expectProjects(page: Page) {
  await expect(page).toHaveURL(/\/app$/)
  await expect(page.getByRole('heading', { name: 'Mis proyectos', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Mis proyectos', exact: true })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('heading', { name: 'Tu primer proyecto empieza acá.' })).toBeVisible()
  await expect(page.locator('.account-brand')).toHaveAttribute('href', '/app')
  await expect(page.locator('.designer, .account-login, a[href^="/#"], .account-form')).toHaveCount(0)
}

test('the signed-in home, sign-in page and all demo bookmarks open projects without loading public scenes', async ({ page }) => {
  const demo: string[] = []
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (/PublicApp|BuildingExplorer|ApartmentExplorer|DossierExplorer|PublicAssetsExplorer|ReferenceWalkthrough|\/demo-assets\//.test(path)) demo.push(path)
  })
  let checks = 0
  await page.route('**/api/**', route => {
    if (route.request().url().endsWith('/api/me')) {
      checks++
      return route.fulfill({ json: { user } })
    }
    return route.fulfill({ json: { projects: [] } })
  })
  const paths = ['/', '/#building', '/#apartment', '/#walkthrough', '/#documentation', '/#assets', '/#unknown', '/login', '/login/']
  for (const path of paths) {
    await page.goto(path)
    await expectProjects(page)
  }
  expect(checks).toBe(paths.length)
  await page.goto('/privacy#controller')
  await expect(page.getByTestId('privacy-page')).toBeVisible()
  await expect(page.locator('.workspace-switcher, a[href^="/#"], .account-login')).toHaveCount(0)
  await expect(page.getByTestId('privacy-back')).toHaveAttribute('href', '/app')
  await page.locator('.account-brand').click()
  await expectProjects(page)
  expect(demo).toEqual([])
})

test('an unresolved or unavailable session never falls through to the demo and supports retry', async ({ page }) => {
  let release!: () => void
  const wait = new Promise<void>(resolve => { release = resolve })
  await page.route('**/api/me', async route => {
    await wait
    await route.fulfill({ status: 503, json: {} })
  }, { times: 1 })
  await page.goto('/#building')
  await expect(page.getByRole('status')).toBeVisible()
  await expect(page.locator('.designer, .account-login, a[href^="/#"]')).toHaveCount(0)
  release()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.locator('.designer, .account-login, a[href^="/#"]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Reintentar' }).click()
  await expect(page.locator('.building-studio')).toBeVisible()
  await expect(page.locator('.demo-label')).toHaveText('Demo')
  await expect(page.getByRole('link', { name: 'Iniciar sesión' })).toHaveText('Iniciar sesión')
})

test('sign-in retires existing guest tabs and sign-out makes the public home available again', async ({ page, context }) => {
  let signedIn = false
  await context.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/account/sign-in') { signedIn = true; return route.fulfill({ json: { user } }) }
    if (path === '/api/account/sign-out') { signedIn = false; return route.fulfill({ json: { ok: true } }) }
    if (path === '/api/me') return route.fulfill(signedIn ? { json: { user } } : { status: 401, json: {} })
    return route.fulfill({ json: { projects: [] } })
  })
  const other = await context.newPage()
  await other.goto('/privacy')
  await other.getByTestId('privacy-back').click()
  await other.getByRole('button', { name: 'Departamento', exact: true }).click()
  await expect(other.locator('.apartment-viewer')).toBeVisible()
  await page.goto('/')
  await page.getByRole('link', { name: 'Iniciar sesión' }).click()
  await expect(page).toHaveURL(/\/login$/)
  await page.getByLabel('Correo electrónico', { exact: true }).fill(user.email)
  await page.getByLabel('Contraseña', { exact: true }).fill('test-only-password')
  await page.getByRole('button', { name: 'Iniciar sesión' }).click()
  await expectProjects(page)
  await expectProjects(other)
  await page.goBack()
  await expectProjects(page)
  const settings = await openSettings(page)
  await settings.getByRole('button', { name: 'Cerrar sesión' }).click()
  await expect(page).toHaveURL(/\/login$/)
  await expect(other).toHaveURL(/\/login$/)
  await page.goto('/')
  await expect(page.locator('.building-studio')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Iniciar sesión' })).toBeVisible()
})
