import { expect, test, type Page } from '@playwright/test'
import { creditFixture } from './credit-fixture'
import { closeSettings, openAccountSection, openSettings } from './settings-helpers'

test.use({ locale: 'es-AR' })

const user = { id: 'me', name: 'Paula', email: 'owner@example.test', role: 'admin' }
const home = { id: '0bcaa733-8479-43c0-91e6-c5b2c3fd4a69', name: 'Depto · Casa y Airbnb', ownerId: user.id, role: 'owner', revision: 5,
  notes: '', updatedAt: '2026-12-26T14:00:00Z', stage: 'ready' }
const projectPath = '/api/projects/' + home.id
const options = (page: Page) => page.getByRole('button', { name: 'Más opciones para ' + home.name, exact: true })
const confirmation = (page: Page) => page.getByRole('dialog', { name: 'Eliminar proyecto' })
const remove = (page: Page) => confirmation(page).getByRole('button', { name: 'Eliminar definitivamente' })

async function workspace(page: Page, initial = [home]) {
  const state = { active: initial, archived: [] as (typeof home & { archivedAt: string })[] }
  const writes: [string, string, unknown][] = []
  await page.route('**/api/**', route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    const method = request.method()
    if (method === 'GET') {
      if (path === '/api/me') return route.fulfill({ json: { user } })
      if (path === '/api/credits') return route.fulfill({ json: creditFixture })
      if (path === '/api/projects') return route.fulfill({ json: { projects: state.active, hasArchived: state.archived.length > 0 } })
      if (path === '/api/projects/archived') return route.fulfill({ json: { projects: state.archived } })
      if (path === projectPath) return route.fulfill({ json: { project: { ...home, scene: null } } })
      if (path === projectPath + '/members') return route.fulfill({ json: { members: [] } })
      return route.fulfill({ status: 404, json: {} })
    }
    const payload = request.postDataJSON()
    writes.push([method, path, payload])
    const current = [...state.active, ...state.archived].find(project => project.id === home.id)
    if (!current || current.revision !== payload.revision) return route.fulfill({ status: 409, json: {} })
    if (path === projectPath + '/archive') {
      state.archived = [{ ...current, revision: current.revision + 1, archivedAt: home.updatedAt }]
      state.active = state.active.filter(project => project.id !== home.id)
    } else if (path === projectPath + '/restore') {
      state.active.push({ ...home, revision: current.revision + 1 })
      state.archived = []
    } else if (path === projectPath && method === 'DELETE' && payload.confirmName === current.name) {
      state.active = state.active.filter(project => project.id !== home.id)
      state.archived = []
    } else return route.fulfill({ status: 400, json: {} })
    return route.fulfill({ json: { ok: true } })
  })
  return { state, writes }
}

for (const width of [320, 893]) {
  test(`project sections sit below the compact save row at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 930 })
    const { writes } = await workspace(page)
    await page.goto('/app/projects/' + home.id + '#planning')
    const header = page.locator('.account-header').getByRole('navigation')
    const nav = page.locator('.account-content > .project-sections')
    await expect(header.getByRole('link')).toHaveText(['Mis proyectos', 'Mis assets'])
    await expect(header.getByRole('link', { name: 'Mis proyectos' })).toHaveAttribute('aria-current', 'page')
    await expect(nav.getByRole('button')).toHaveText(['Diseño', 'Planificación'])
    await expect(header.getByRole('button')).toHaveCount(0)
    await expect(nav.getByRole('button', { name: 'Planificación' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('heading', { name: 'Plan de compras y obra' })).toBeVisible()
    await expect(page.getByRole('button', { name: /Duplicar|Cerrar sesión/ })).toHaveCount(0)
    await expect(page.locator('.project-savebar')).not.toContainText(/Propietario|Versión/)
    const savebar = page.locator('.project-savebar')
    expect(await nav.evaluate(element => element.getBoundingClientRect().top))
      .toBeGreaterThanOrEqual(await savebar.evaluate(element => element.getBoundingClientRect().bottom))
    const rows = [[header.getByRole('link'), 2], [nav.getByRole('button'), 2], [savebar.locator('a,h1,button'), 3]] as const
    for (const [controls, count] of rows) {
      const positions = await controls.evaluateAll(items => items.map(item => {
        const { y, height, left, right } = item.getBoundingClientRect()
        return { center: Math.round(y + height / 2), left, right }
      }))
      expect(positions).toHaveLength(count)
      for (const { center, left, right } of positions) {
        expect(Math.abs(center - positions[0].center)).toBeLessThanOrEqual(1)
        expect(left).toBeGreaterThanOrEqual(0)
        expect(right).toBeLessThanOrEqual(width)
      }
    }
    await nav.getByRole('button', { name: 'Diseño' }).click()
    await expect(page).toHaveURL(/#editor$/)
    await page.getByLabel(/^Notas del proyecto/).fill('Unsaved draft')
    const settings = await openSettings(page)
    await expect(settings.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible()
    await openAccountSection(page, 'Proyectos archivados')
    await expect(settings.getByText('No tenés proyectos archivados.')).toBeVisible()
    await closeSettings(page)
    await nav.getByRole('button', { name: 'Planificación' }).click()
    await expect(page).toHaveURL(/#planning$/)
    await nav.getByRole('button', { name: 'Diseño' }).click()
    await expect(page.getByLabel(/^Notas del proyecto/)).toHaveValue('Unsaved draft')
    expect(writes).toEqual([])
  })
}

test('only the previous account can resume a planning link after its session expires', async ({ page }) => {
  await workspace(page, [])
  let signedIn = true
  let account = user
  let projectReads = 0
  await page.route('**/api/me', route => route.fulfill(signedIn ? { json: { user: account } } : { status: 401, json: {} }))
  await page.route('**/api/account/sign-in', route => {
    signedIn = true
    return route.fulfill({ json: { user: account } })
  })
  await page.route('**' + projectPath, route => { projectReads++; return route.fallback() })
  await page.goto('/app/projects/' + home.id + '#planning')
  for (const next of [user, { ...user, id: 'other', email: 'other@example.test' }]) {
    await expect(page.getByRole('heading', { name: 'Plan de compras y obra' })).toBeVisible()
    signedIn = false
    await page.evaluate(() => window.dispatchEvent(new Event('t3:session-expired')))
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByText(home.name, { exact: true })).toHaveCount(0)
    const readsBeforeSignIn = projectReads
    account = next
    await page.getByLabel('Correo electrónico', { exact: true }).fill(next.email)
    await page.getByLabel('Contraseña', { exact: true }).fill('long-test-password')
    await page.getByRole('button', { name: /^Iniciar sesión/ }).click()
    if (next === user) await expect(page).toHaveURL(/#planning$/)
    else {
      await expect(page).toHaveURL(/\/app$/)
      await expect(page.getByRole('heading', { name: 'Tu primer proyecto empieza acá.' })).toBeVisible()
      expect(projectReads).toBe(readsBeforeSignIn)
    }
  }
})

test('the directory has an icon-only create button, no archive shortcut and no result counter', async ({ page }) => {
  await page.setViewportSize({ width: 893, height: 930 })
  const { writes } = await workspace(page, [home, { ...home, id: 'copy', name: 'Otro proyecto' }])
  await page.goto('/app')
  const create = page.getByRole('button', { name: 'Nuevo proyecto', exact: true })
  await expect(create).toHaveText('')
  await expect(create.locator('svg')).toBeVisible()
  await expect(create).toHaveAttribute('title', 'Nuevo proyecto')
  await expect(page.getByRole('article')).toHaveCount(2)
  await expect(page.locator('.account-projects')).not.toContainText('Archivados')
  await expect(page.locator('.project-list-tools')).toHaveText('')
  await page.getByRole('searchbox').fill('airbnb')
  await expect(page.getByRole('article')).toHaveCount(1)
  await expect(page.locator('.project-list-tools')).toHaveText('')
  await create.click()
  await expect(page.locator('input[name=projectName]')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(create).toBeFocused()
  expect(writes).toEqual([])
})

test('vertical options appear for the hovered row, keyboard focus or an open menu without shifting the name', async ({ page }) => {
  await workspace(page, [home, { ...home, id: 'copy', name: 'Otra casa' }])
  await page.goto('/app')
  const first = options(page)
  const second = page.getByRole('button', { name: 'Más opciones para Otra casa' })
  const title = page.getByRole('link', { name: home.name, exact: true })
  await expect(first).toHaveCSS('opacity', '0')
  await expect(second).toHaveCSS('opacity', '0')
  const left = await title.evaluate(element => element.getBoundingClientRect().left)
  await title.hover()
  await expect(first).toHaveCSS('opacity', '1')
  await expect(second).toHaveCSS('opacity', '0')
  expect(await title.evaluate(element => element.getBoundingClientRect().left)).toBe(left)
  expect(await first.locator('svg path').evaluate(path => {
    const box = path.getBoundingClientRect()
    return box.height > box.width
  })).toBe(true)
  await first.click()
  const search = page.getByRole('searchbox')
  await search.hover()
  await expect(first).toHaveCSS('opacity', '1')
  await search.click()
  await expect(first).toHaveCSS('opacity', '0')
  await page.keyboard.press('Tab')
  await expect(first).toBeFocused()
  await expect(first).toHaveCSS('opacity', '1')
})

test.describe('touch directory', () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 568 } })
  test('project actions work without hover', async ({ page }) => {
    await workspace(page)
    await page.goto('/app')
    await expect(options(page)).toHaveCSS('opacity', '1')
    await options(page).tap()
    await expect(page.getByRole('menuitem', { name: 'Archivar proyecto' })).toBeVisible()
    await expect(page.getByRole('menuitem', { name: 'Eliminar proyecto' })).toBeVisible()
  })
})

test('a saved archive link opens the account dialog and returns to the directory on close', async ({ page }) => {
  await workspace(page)
  await page.goto('/app/archive')
  await expect(page.locator('.settings-dialog').getByText('No tenés proyectos archivados.')).toBeVisible()
  await closeSettings(page)
  await expect(page).toHaveURL(/\/app$/)
  await expect(page.getByRole('article')).toHaveCount(1)
})

test('shared roles alone never enable independent copies or planning', async ({ page }) => {
  await workspace(page, ['viewer', 'editor'].map(role => ({ ...home, id: role, name: role, role, ownerId: 'other' })))
  await page.goto('/app')
  await expect(page.getByRole('article')).toHaveCount(2)
  await expect(page.getByRole('button', { name: 'Duplicar' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Planificación' })).toHaveCount(0)
})

test('only project owners get a menu, with keyboard selection, dismissal and exact-name confirmation', async ({ page }) => {
  const { writes } = await workspace(page, [home, ...['viewer', 'editor'].map(role => ({ ...home, id: role, name: role, role, canDuplicate: true, ownerId: 'other' }))])
  await page.goto('/app')
  const trigger = options(page)
  await expect(page.getByRole('button', { name: /Más opciones/ })).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Duplicar' })).toHaveCount(3)
  await trigger.click()
  await page.getByRole('searchbox').click()
  await expect(page.getByRole('menu')).toHaveCount(0)
  await trigger.press('ArrowDown')
  await expect(page.getByRole('menuitem', { name: 'Archivar proyecto' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  await trigger.press('ArrowUp')
  await expect(page.getByRole('menuitem', { name: 'Eliminar proyecto' })).toBeFocused()
  await page.keyboard.press('Enter')
  const field = confirmation(page).getByRole('textbox')
  await expect(field).toBeFocused()
  await expect(remove(page)).toBeDisabled()
  for (const invalid of [home.name + ' ', home.name.toLowerCase(), home.name + ' (copia)']) {
    await field.fill(invalid)
    await expect(remove(page)).toBeDisabled()
  }
  await field.fill(home.name)
  await expect(remove(page)).toBeEnabled()
  await field.press('Enter')
  await expect(confirmation(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  await trigger.click()
  await page.getByRole('menuitem', { name: 'Eliminar proyecto' }).click()
  await expect(field).toHaveValue('')
  await confirmation(page).getByRole('button', { name: 'Cancelar' }).click()
  expect(writes).toEqual([])
})

test('the settings archive restores into a filtered list and supports nested cancellation', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  const { writes } = await workspace(page, [home, { ...home, id: 'copy', name: home.name + ' (copia)' }])
  await page.goto('/app')
  await page.getByRole('searchbox').fill('Depto')
  await options(page).click()
  await page.getByRole('menuitem', { name: 'Archivar proyecto' }).click()
  await expect(options(page)).toHaveCount(0)
  await expect(page.getByText(/Ajustes → Proyectos archivados/)).toBeVisible()
  await expect(page.getByRole('link', { name: 'Proyectos archivados' })).toHaveCount(0)
  const settings = await openAccountSection(page, 'Proyectos archivados')
  await settings.getByRole('button', { name: 'Eliminar proyecto' }).click()
  await confirmation(page).getByRole('textbox').fill(home.name)
  await page.keyboard.press('Escape')
  await expect(confirmation(page)).toHaveCount(0)
  await expect(settings).toBeVisible()
  await settings.getByRole('button', { name: 'Restaurar' }).click()
  await expect(settings.getByText('No tenés proyectos archivados.')).toBeVisible()
  await closeSettings(page)
  await expect(page).toHaveURL(/\/app$/)
  await expect(page.getByRole('searchbox')).toHaveValue('Depto')
  await options(page).click()
  await page.getByRole('menuitem', { name: 'Archivar proyecto' }).click()
  await expect(options(page)).toHaveCount(0)
  await openAccountSection(page, 'Proyectos archivados')
  await settings.getByRole('button', { name: 'Eliminar proyecto' }).click()
  await confirmation(page).getByRole('textbox').fill(home.name)
  await remove(page).click()
  await expect(settings.getByText('No tenés proyectos archivados.')).toBeVisible()
  await closeSettings(page)
  await expect(page.getByRole('article')).toHaveCount(1)
  expect(writes).toEqual([
    ['POST', projectPath + '/archive', { revision: 5 }],
    ['POST', projectPath + '/restore', { revision: 6 }],
    ['POST', projectPath + '/archive', { revision: 7 }],
    ['DELETE', projectPath, { revision: 8, confirmName: home.name }],
  ])
})

test('a concurrent update invalidates the delete confirmation and requires a fresh decision', async ({ page }) => {
  const { state, writes } = await workspace(page)
  await page.goto('/app')
  await options(page).click()
  await page.getByRole('menuitem', { name: 'Eliminar proyecto' }).click()
  state.active = [{ ...home, revision: 6, name: 'Renamed' }]
  await confirmation(page).getByRole('textbox').fill(home.name)
  await remove(page).click()
  await expect(confirmation(page)).toHaveCount(0)
  await expect(page.getByRole('alert')).toContainText('El proyecto cambió')
  await expect(page.getByRole('heading', { name: 'Renamed' })).toBeVisible()
  await page.getByRole('button', { name: 'Más opciones para Renamed' }).click()
  await page.getByRole('menuitem', { name: 'Eliminar proyecto' }).click()
  await expect(confirmation(page).getByRole('textbox')).toHaveValue('')
  await expect(remove(page)).toBeDisabled()
  expect(writes).toEqual([['DELETE', projectPath, { revision: 5, confirmName: home.name }]])
})

test('a pending deletion cannot be repeated and a lost reply refreshes the list without replay', async ({ page }) => {
  const { state } = await workspace(page)
  let requests = 0
  let release!: () => void
  const response = new Promise<void>(resolve => { release = resolve })
  await page.route('**' + projectPath, async route => {
    if (route.request().method() !== 'DELETE') return route.fallback()
    requests++
    state.active = []
    await response
    await route.abort()
  })
  await page.goto('/app')
  await options(page).click()
  await page.getByRole('menuitem', { name: 'Eliminar proyecto' }).click()
  await confirmation(page).getByRole('textbox').fill(home.name)
  await remove(page).dblclick()
  await expect(confirmation(page)).toHaveAttribute('aria-busy', 'true')
  await page.keyboard.press('Escape')
  await expect(confirmation(page)).toBeVisible()
  release()
  await expect(page.getByRole('alert')).toContainText('No pudimos confirmar el resultado')
  await expect(page.getByText('Tu primer proyecto empieza acá.')).toBeVisible()
  await expect(options(page)).toHaveCount(0)
  expect(requests).toBe(1)
})

test('the last archived project stays reachable after reload and deleting it refreshes the empty directory', async ({ page }) => {
  const { state } = await workspace(page)
  await page.goto('/app')
  await options(page).click()
  await page.getByRole('menuitem', { name: 'Archivar proyecto' }).click()
  await expect(page.getByText('No tenés proyectos activos.')).toBeVisible()
  await page.reload()
  await expect(page.getByText('No tenés proyectos activos.')).toBeVisible()
  const settings = await openAccountSection(page, 'Proyectos archivados')
  await settings.getByRole('button', { name: 'Eliminar proyecto' }).click()
  await confirmation(page).getByRole('textbox').fill(home.name)
  await remove(page).click()
  await expect(settings.getByText('No tenés proyectos archivados.')).toBeVisible()
  await closeSettings(page)
  await expect(page.getByText('Tu primer proyecto empieza acá.')).toBeVisible()
  expect(state.archived).toEqual([])
})
