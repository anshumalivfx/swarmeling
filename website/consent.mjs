import assert from 'node:assert/strict'

// Intercept both services so CI never records a visit or a session.
export async function checkConsent(browser, base) {
  const page = await browser.newPage()
  const requests = []
  await page.route(/^https:\/\/www\.(googletagmanager\.com|clarity\.ms)\//, route => {
    requests.push(route.request().url())
    return route.fulfill({ contentType: 'application/javascript', body: '' })
  })
  await page.goto(base)
  const {ga, clarity} = await page.locator('html').evaluate(el => ({...el.dataset}))
  assert.equal(requests.length, 0)
  if (!ga && !clarity) return
  await page.locator('#no').click()
  await page.waitForLoadState('load')
  await page.goto(base+'privacy/')
  assert.equal(requests.length, 0)
  await page.locator('#allow').click()
  await page.waitForLoadState('load')
  if (ga) assert(requests.includes('https://www.googletagmanager.com/gtag/js?id='+ga))
  if (clarity) assert(requests.includes('https://www.clarity.ms/tag/'+clarity))
  await page.locator('#deny').click()
  await page.waitForLoadState('load')
  const before = requests.length
  await page.goto(base)
  assert.equal(requests.length, before)
  console.log('Consent and opt-out passed with intercepted analytics requests')
}
