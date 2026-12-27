import { expect, test, type Page } from '@playwright/test'
import { creditFixture } from './credit-fixture'
import { closeSettings, openSettings } from './settings-helpers'

test.use({ locale: 'es-AR' })

const user = { id: 'owner', name: 'Paula', email: 'owner@example.test', role: 'admin', tier: 'premium', canInvite: true }
const project = { id: 'home', name: 'Mi casa', ownerId: user.id, role: 'owner', stage: 'ready', notes: '', updatedAt: '2026-10-04T10:00:00Z' }

async function workspace(page: Page) {
  const requests: string[] = []
  let balance = creditFixture.balance
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    requests.push(path)
    if (path === '/api/me') return route.fulfill({ json: { user } })
    if (path === '/api/projects') return route.fulfill({ json: { projects: [project] } })
    if (path === '/api/credits') return route.fulfill({ json: { ...creditFixture, balance } })
    if (path === '/api/billing/refresh') {
      balance = 80
      return route.fulfill({ json: { ok: true } })
    }
    if (path === '/api/billing') return route.fulfill({ json: { mode: 'disabled', currency: 'ARS', products: [], subscription: null, orders: [], payments: [] } })
    return route.fulfill({ status: 404, json: {} })
  })
  await page.goto('/app')
  await expect(page.getByRole('heading', { name: project.name })).toBeVisible()
  return requests
}

test('settings use one balance for the profile and wallet and stop polling when closed', async ({ page }) => {
  await page.clock.install()
  const requests = await workspace(page)
  const balanceRequests = () => requests.filter(path => path === '/api/credits')
  const dialog = await openSettings(page)
  await dialog.getByRole('button', { name: '100 créditos', exact: true }).click()
  await expect(dialog.getByTestId('credit-balance')).toHaveText('100')
  expect(balanceRequests()).toHaveLength(1)
  await dialog.getByRole('button', { name: 'Actualizar saldo', exact: true }).click()
  await expect(dialog.getByTestId('credit-balance')).toHaveText('80')
  await expect(dialog.getByRole('button', { name: '80 créditos', exact: true })).toBeVisible()
  await closeSettings(page)
  await page.clock.fastForward(31_000)
  await expect(page.getByRole('heading', { name: project.name })).toBeVisible()
  expect(balanceRequests()).toHaveLength(2)
})

for (const width of [320, 908]) {
  test(`the ${width}px workspace keeps account information in settings and shows icon-only project actions`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 930 })
    const requests = await workspace(page)
    const nav = page.getByRole('navigation', { name: 'Tu espacio' })
    await expect(nav.getByRole('link')).toHaveText(['Mis proyectos', 'Mis assets'])
    await expect(page.locator('.account-identity, .project-stage')).toHaveCount(0)
    await expect(page.locator('main')).not.toContainText(/Paula|owner@example.test|créditos|consumo|invitaciones|modelo disponible/i)
    expect(requests.filter(path => ['/api/credits', '/api/billing', '/api/usage', '/api/account/users'].includes(path))).toEqual([])
    const row = page.getByRole('article')
    for (const [label, href] of [['Planificación', '/app/projects/home#planning'], ['Abrir proyecto', '/app/projects/home']]) {
      const link = row.getByRole('link', { name: label, exact: true })
      await expect(link).toHaveAttribute('href', href)
      await expect(link).toHaveAttribute('title', label)
      await expect(link).toHaveText('')
      await expect(link.locator('svg')).toBeVisible()
      await expect(link).toBeInViewport()
    }
    await page.getByRole('searchbox').fill('casa')
    const trigger = page.getByRole('button', { name: 'Ajustes', exact: true })
    await expect(trigger).toHaveText('P')
    const dialog = await openSettings(page)
    await expect(dialog.getByText(user.name, { exact: true })).toBeVisible()
    await expect(dialog.getByText(user.email, { exact: true })).toBeVisible()
    for (const name of ['Créditos y plan', 'Consumo', 'Personas e invitaciones']) {
      await expect(dialog.getByRole('navigation').getByRole('button', { name })).toBeInViewport()
    }
    await dialog.getByRole('button', { name: '100 créditos', exact: true }).click()
    await expect(dialog.getByTestId('credit-balance')).toHaveText('100')
    await expect(page).toHaveURL(/\/app$/)
    expect(await dialog.locator('.settings-content').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    await closeSettings(page)
    await expect(page.getByRole('searchbox')).toHaveValue('casa')
    await expect(page.getByText(user.email)).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  })
}

test('the account avatar can be edited, saved, cancelled and reset without dismissing settings', async ({ page }) => {
  await workspace(page)
  const trigger = page.getByRole('button', { name: 'Ajustes', exact: true })
  await trigger.focus()
  await trigger.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Ajustes', exact: true })
  const edit = dialog.getByRole('button', { name: 'Editar avatar' })
  const picker = page.getByRole('dialog', { name: 'Editar avatar' })
  await edit.press('Enter')
  await picker.getByRole('radio', { name: 'Animal 2', exact: true }).check()
  await picker.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(edit.locator('.profile-avatar')).toHaveAttribute('data-avatar', '7')
  await edit.click()
  await picker.getByRole('button', { name: 'Restablecer' }).click()
  await page.keyboard.press('Escape')
  await expect(picker).toBeHidden()
  await expect(edit).toBeVisible()
  await expect(edit.locator('.profile-avatar')).toHaveAttribute('data-avatar', '7')
  await closeSettings(page)
  await expect(trigger).toBeFocused()
  await page.reload()
  await expect(trigger.locator('.profile-avatar')).toHaveAttribute('data-avatar', '7')
  await openSettings(page)
  await edit.click()
  await picker.getByRole('button', { name: 'Restablecer' }).click()
  await picker.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(edit).toHaveText('P')
  await closeSettings(page)
  await expect(trigger).toHaveText('P')
})
