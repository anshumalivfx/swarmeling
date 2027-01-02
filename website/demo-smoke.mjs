import assert from 'node:assert/strict'

export async function checkDemo(browser, base) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } })
  const errors = []
  const external = []
  const origin = new URL(base).origin
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== origin)
      external.push(request.url())
  })
  try {
    const response = await page.goto(base + 'demo/')
    assert(response.ok(), 'Browser demo route returned ' + response.status())
    await page.locator('#browser-demo-notice').waitFor({ state: 'visible' })
    await page.getByRole('button', { name: 'Run demo', exact: true }).click()
    await page.locator('nav').getByRole('button', { name: 'Task Graph', exact: true }).click()
    await page.getByText('Define the telemetry contract', { exact: true }).first().waitFor({ timeout: 20000 })
    await page.getByText('Draw the latency chart', { exact: true }).first().waitFor({ timeout: 20000 })
    await page.locator('nav').getByRole('button', { name: 'Changes', exact: true }).click()
    await page.getByText('+export const windowSeconds = 60', { exact: true }).first().waitFor({ timeout: 30000 })
    assert.equal(external.length, 0, 'Simulation made outbound network requests')
    assert.equal(errors.length, 0, errors.join('\n'))
    await page.screenshot({ path: 'reports/demo-desktop.png' })
    console.log('Interactive demo: Run demo, Task Graph and simulated diff passed')
    await page.setViewportSize({ width: 390, height: 844 })
    await page.reload()
    await page.getByRole('button', { name: 'Run demo', exact: true }).waitFor({ state: 'visible' })
    assert(await page.locator('#browser-demo-notice').isVisible())
    assert(await page.locator('nav').getByRole('button', { name: 'Task Graph', exact: true }).isVisible())
    assert(await page.locator('nav').getByRole('button', { name: 'Changes', exact: true }).isVisible())
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await page.screenshot({ path: 'reports/demo-mobile.png' })
    console.log('Browser demo mobile layout passed')
  } finally {
    await page.close()
  }
}
