import { test as base, expect, type Page } from '@playwright/test'
import { fakeCompletion, FAKE_MODELS, type FakeBody } from '../src/test/fakeOpenRouter'

/** Fakes OpenRouter (OAuth redirect, key exchange, models, chat) and makes the Java runtime unavailable. */
export async function fakeNetwork(page: Page) {
  await page.route('https://openrouter.ai/auth**', async (route) => {
    const u = new URL(route.request().url())
    const back = `${u.searchParams.get('callback_url')}?code=e2e-code&state=${u.searchParams.get('state')}`
    await route.fulfill({ status: 302, headers: { location: back } })
  })
  await page.route('https://openrouter.ai/api/v1/**', async (route) => {
    const url = route.request().url()
    const json = (v: unknown) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(v), headers: { 'access-control-allow-origin': '*' } })
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST' } })
    if (url.endsWith('/models')) return json(FAKE_MODELS)
    if (url.endsWith('/auth/keys')) return json({ key: 'sk-or-v1-e2e' })
    if (url.endsWith('/chat/completions')) return json(fakeCompletion(route.request().postDataJSON() as FakeBody))
    return route.fulfill({ status: 404 })
  })
  // Anthropic Messages API (BYOK): models list + forced tool call answered from the same fixtures
  await page.route('https://api.anthropic.com/**', async (route) => {
    const req = route.request()
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST' }
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    const json = (v: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(v), headers: cors })
    if (req.headers()['x-api-key'] !== 'sk-ant-e2e-key') return json({ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }, 401)
    if (req.url().includes('/v1/models')) return json({ data: [{ id: 'claude-haiku-9', display_name: 'Claude Haiku 9' }, { id: 'claude-sonnet-9', display_name: 'Claude Sonnet 9' }] })
    if (req.url().endsWith('/v1/messages')) {
      const body = req.postDataJSON() as { model: string; system?: string; messages: { role: string; content: string }[]; tool_choice: { name: string } }
      const name = body.tool_choice.name
      const fake = fakeCompletion({ model: body.model, messages: body.messages, response_format: { type: 'json_schema', json_schema: { name } } }) as { choices: { message: { content: string } }[] }
      const input = name === 'ConnectionTest' ? { ok: true, language: 'Java' } : JSON.parse(fake.choices[0]!.message.content) as unknown
      return json({ id: 'msg_e2e', type: 'message', role: 'assistant', model: body.model, content: [{ type: 'tool_use', id: 'tu_1', name, input }], usage: { input_tokens: 50, output_tokens: 20 } })
    }
    return route.fulfill({ status: 404, headers: cors })
  })
  await page.route('**/runner.html', (route) => route.fulfill({
    contentType: 'text/html',
    body: '<script>parent.postMessage({ type: "unavailable", reason: "E2E: runtime disabled" }, location.origin)</script>',
  }))
}

export const test = base.extend<{ app: Page }>({
  app: async ({ page }, provide) => {
    await fakeNetwork(page)
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(String(e)))
    await provide(page)
    expect(errors, 'uncaught page errors').toEqual([])
  },
})
export { expect }

export async function signIn(page: Page) {
  await page.goto('./#/settings')
  await page.getByRole('button', { name: 'Sign in with OpenRouter' }).click()
  await expect(page.getByText(/Signed in with OpenRouter/)).toBeVisible()
  await expect(page.getByText(/Connected to/)).toContainText('OpenRouter')
  await expect(page.getByRole('combobox', { name: 'Model' })).toHaveValue('google/gemini-4-hydrogen')
}

/** Bring-your-own-key: connect Anthropic with a pasted key. */
export async function connectAnthropic(page: Page, key = 'sk-ant-e2e-key') {
  await page.goto('./#/settings')
  await page.getByLabel('Provider').selectOption('anthropic')
  await page.getByLabel('API key').fill(key)
  await page.getByRole('button', { name: 'Connect Anthropic (Claude)' }).click()
}
