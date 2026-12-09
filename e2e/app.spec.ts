import AxeBuilder from '@axe-core/playwright'
import { connectAnthropic, expect, signIn, test } from './fixtures'

test('new user: onboarding → diagnostic → roadmap → practice → dashboard (offline)', async ({ app: page }) => {
  await page.goto('./')
  await expect(page.getByText('Start with onboarding.')).toBeVisible()
  await page.goto('./#/onboarding')
  await page.getByLabel('Name').fill('Asha Rao')
  await page.getByLabel('Years of experience').fill('3')
  await page.getByLabel('Interview date (optional)').fill(new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10))
  await page.getByRole('button', { name: 'Start the diagnostic' }).click()

  for (let i = 0; i < 14; i++) {
    await expect(page.getByText(new RegExp(`Question\\s+${i + 1}\\s+of 14`))).toBeVisible()
    const input = page.locator('input[type=radio], input[type=checkbox], #output-answer').first()
    await input.waitFor()
    const kind = await input.evaluate((el) => (el as HTMLInputElement).type || el.tagName)
    if (kind === 'radio' || kind === 'checkbox') await input.check()
    else await input.fill('true')
    await page.getByRole('button', { name: /Submit & next/ }).click()
  }
  await expect(page.getByText('Your starting level')).toBeVisible()
  await page.getByRole('button', { name: 'View my roadmap' }).click()
  await expect(page.getByText(/steps done · target/)).toBeVisible()
  await expect(page.getByRole('link', { name: 'Start' }).first()).toBeVisible()

  await page.goto('./#/practice?topic=CORE_JAVA.HASHMAP&type=MCQ')
  await page.getByRole('radio').first().check()
  await page.getByRole('button', { name: 'Submit answer' }).click()
  await expect(page.getByRole('region', { name: 'Feedback' })).toBeVisible()

  await page.goto('./')
  await expect(page.getByText('Start with onboarding.')).toHaveCount(0)
  await expect(page.getByText(/15\/124 topics practised|\d+\/124 topics practised/)).toBeVisible()
})

test('AI login with OpenRouter, then AI-graded free-text answer', async ({ app: page }) => {
  await signIn(page)
  await page.goto('./#/practice?topic=ADVANCED_JAVA.JMM&type=CONCEPTUAL')
  await page.getByRole('textbox', { name: 'Your answer' }).fill('Volatile gives visibility and ordering via happens-before, but not atomicity for compound actions.')
  await page.getByRole('button', { name: 'Submit answer' }).click()
  const fb = page.getByRole('region', { name: 'Feedback' })
  await expect(fb.getByText('AI-graded', { exact: true })).toBeVisible()
  await expect(fb.getByText('Did not discuss failure modes')).toBeVisible()
  await page.getByRole('button', { name: /Deeper follow-up/ }).click()
  await expect(page.getByRole('heading', { name: /Fake conceptual/ })).toBeVisible()
})

test('BYOK: wrong key is rejected, Anthropic key connects, tests and grades an answer', async ({ app: page }) => {
  await connectAnthropic(page, 'sk-ant-wrong-key')
  await expect(page.getByRole('alert')).toContainText('rejected this key')
  await page.getByLabel('API key').fill('sk-ant-e2e-key')
  await page.getByRole('button', { name: 'Connect Anthropic (Claude)' }).click()
  await expect(page.getByText(/Connected to/)).toContainText('Anthropic (Claude)')
  await expect(page.getByRole('combobox', { name: 'Model' })).toHaveValue('auto')
  await page.getByRole('button', { name: 'Test connection' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Working' })).toContainText('claude-sonnet-9')
  await expect(page.getByText(/Auto is using/)).toContainText('claude-sonnet-9')
  await page.goto('./#/practice?topic=ADVANCED_JAVA.JMM&type=CONCEPTUAL')
  await page.getByRole('textbox', { name: 'Your answer' }).fill('Volatile gives visibility and ordering via happens-before, but not atomicity.')
  await page.getByRole('button', { name: 'Submit answer' }).click()
  await expect(page.getByRole('region', { name: 'Feedback' }).getByText('AI-graded', { exact: true })).toBeVisible()
  await page.goto('./#/settings')
  await page.getByRole('button', { name: /Disconnect/ }).click()
  await expect(page.getByRole('button', { name: 'Connect OpenRouter' })).toBeVisible()
})

test('coding: runtime unavailable → AI review clearly labelled as not executed', async ({ app: page }) => {
  await signIn(page)
  await page.goto('./#/coding?q=seed-l01')
  await expect(page.getByText(/Java runtime unavailable/)).toBeVisible()
  await page.getByRole('button', { name: 'Submit' }).click()
  await expect(page.getByText('AI-graded — not executed', { exact: true })).toBeVisible()
})

test('mock interview: single round with follow-ups produces a report with PDF + share link', async ({ app: page }) => {
  await signIn(page)
  await page.goto('./#/mock-interviews')
  await page.getByRole('tab', { name: 'Single round' }).click()
  await page.getByRole('button', { name: 'Start mock interview' }).click()
  for (let i = 0; i < 2; i++) {
    await expect(page.getByText(/^Interviewer/)).toHaveCount(i + 1)
    await page.getByLabel('Your answer').fill(`Answer ${i + 1}: buckets, hashing, equals/hashCode, resize and treeification.`)
    await page.getByRole('button', { name: 'Send answer' }).click()
  }
  await expect(page.getByText(/Overall 7\/10/)).toBeVisible({ timeout: 20_000 })
  await expect(page.getByRole('button', { name: 'PDF' })).toBeVisible()
  await expect(page.getByRole('button', { name: /share link/ })).toBeVisible()
})

test('accessibility: no serious or critical axe violations on key pages', async ({ app: page }) => {
  for (const path of ['', 'practice?topic=CORE_JAVA.HASHMAP&type=MCQ', 'settings', 'roadmap', 'coding', 'mock-interviews']) {
    await page.goto(`./#/${path}`)
    await page.locator('h1').first().waitFor()
    await page.waitForTimeout(400)
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
    const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
    expect(bad.map((v) => `${path}: ${v.id} (${v.nodes.length}) ${v.nodes[0]?.target}`)).toEqual([])
  }
})

test('responsive: no horizontal scroll on any page', async ({ app: page }) => {
  for (const path of ['', 'onboarding', 'roadmap', 'practice', 'coding', 'machine-coding', 'spring-lab', 'debugging-lab', 'system-design', 'mock-interviews', 'career', 'analytics', 'history', 'settings', 'more']) {
    await page.goto(`./#/${path}`)
    await page.locator('h1').first().waitFor()
    const [sw, vw] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth])
    expect(sw, `/${path}`).toBeLessThanOrEqual(vw)
  }
})
