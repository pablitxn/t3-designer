import { expect, type Page } from '@playwright/test'

export async function duplicateControl(page: Page, id: string) {
  await expect(page.getByRole('button', { name: 'Duplicar', exact: true })).toHaveCount(0)
  await page.getByRole('link', { name: 'Todos los proyectos', exact: true }).click()
  const row = page.getByRole('article').filter({ has: page.locator(`a[href="/app/projects/${id}"]`) })
  await expect(row).toBeVisible()
  return row.getByRole('button', { name: 'Duplicar', exact: true })
}
