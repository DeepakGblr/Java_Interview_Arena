import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { db, setKv } from '../db/db'
import { ensureSeedLoaded } from '../services/bank'
import { NAV_ITEMS } from '../app/navigation'
import { resetBreaker, transport } from '../ai/client'
import { fakeFetch } from './fakeOpenRouter'
import { renderAt } from './utils'

const realFetch = transport.fetch
beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  resetBreaker()
  await ensureSeedLoaded()
})
afterEach(() => { transport.fetch = realFetch })

describe('app shell', () => {
  it('lists all 14 pages, marks the current one and has a skip link', async () => {
    renderAt('/')
    const nav = await screen.findByRole('navigation', { name: 'Main' })
    const links = within(nav).getAllByRole('link')
    expect(links.map((l) => l.textContent)).toEqual(NAV_ITEMS.map((i) => i.label))
    expect(within(nav).getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Skip to content' })).toBeInTheDocument()
    expect(within(screen.getByRole('navigation', { name: 'Primary' })).getAllByRole('link')).toHaveLength(5)
  })
})

describe('dashboard', () => {
  it('shows honest empty states for a new user', async () => {
    renderAt('/')
    expect(await screen.findByText(/Start with onboarding/)).toBeInTheDocument()
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(2)
    expect(screen.queryByText('0%')).not.toBeInTheDocument()
    expect(screen.getAllByText('Not enough data yet').length).toBe(4)
    expect(screen.getByText('No level assigned yet')).toBeInTheDocument()
  })
})

describe('practice flow (offline, curated bank)', () => {
  it('answers an MCQ, shows deterministic feedback and records the attempt', async () => {
    const user = userEvent.setup()
    renderAt('/practice?topic=CORE_JAVA.HASHMAP&type=MCQ')
    const radios = await screen.findAllByRole('radio', {}, { timeout: 4000 })
    await user.click(radios[1]!)
    await user.click(screen.getByRole('button', { name: 'Submit answer' }))
    const fb = await screen.findByRole('region', { name: 'Feedback' })
    expect(within(fb).getByText('Auto-checked')).toBeInTheDocument()
    await waitFor(async () => expect(await db.attempts.count()).toBe(1))
    expect((await db.mastery.get('CORE_JAVA.HASHMAP'))?.attempts).toBe(1)
    expect(screen.getByRole('button', { name: /Next question/ })).toBeEnabled()
    expect(screen.getByRole('button', { name: /New variation/ })).toBeDisabled()
  })

  it('opens Teaching Mode after "I don\'t know" with an offline lesson', async () => {
    const user = userEvent.setup()
    renderAt('/practice?topic=CORE_JAVA.HASHMAP&type=CONCEPTUAL')
    await user.click(await screen.findByRole('button', { name: "I don't know" }, { timeout: 4000 }))
    const teaching = await screen.findByRole('region', { name: 'Teaching mode' })
    expect(await within(teaching).findByText(/Offline explanation/)).toBeInTheDocument()
  })

  it('grades free text with the AI when signed in', async () => {
    transport.fetch = fakeFetch as typeof fetch
    await setKv('ai.auth', { key: 'sk-or-v1-test', obtainedAt: Date.now(), limitUsd: 5, expiration: '30-days' })
    await setKv('ai.model', 'google/gemini-4-hydrogen')
    const user = userEvent.setup()
    renderAt('/practice?topic=CORE_JAVA.HASHMAP&type=CONCEPTUAL')
    await user.type(await screen.findByRole('textbox', { name: 'Your answer' }, { timeout: 4000 }), 'Buckets indexed by hash; resize at load factor 0.75; treeify bins above 8.')
    await user.click(screen.getByRole('button', { name: 'Submit answer' }))
    const fb = await screen.findByRole('region', { name: 'Feedback' })
    expect(within(fb).getByText('AI-graded')).toBeInTheDocument()
    expect(within(fb).getByText('Did not discuss failure modes')).toBeInTheDocument()
  })
})

describe('onboarding', () => {
  it('validates the profile form', async () => {
    const user = userEvent.setup()
    renderAt('/onboarding')
    await user.click(await screen.findByRole('button', { name: 'Start the diagnostic' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Please enter your name')
  })
})

describe('settings', () => {
  it('offers OpenRouter sign-in with a spending limit, and accent colours', async () => {
    renderAt('/settings')
    expect(await screen.findByRole('button', { name: 'Sign in with OpenRouter' })).toBeInTheDocument()
    expect(screen.getByLabelText('Spending limit for this key')).toHaveValue('5')
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Blue' }))
    expect(document.documentElement.dataset.accent).toBe('blue')
  })

  it('lets you bring your own key for any provider', async () => {
    const user = userEvent.setup()
    renderAt('/settings')
    await user.selectOptions(await screen.findByLabelText('Provider'), 'anthropic')
    expect(screen.queryByRole('button', { name: 'Sign in with OpenRouter' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Get an API key from Anthropic/ })).toHaveAttribute('href', 'https://console.anthropic.com/settings/keys')
    const key = screen.getByLabelText('API key')
    expect(key).toHaveAttribute('type', 'password')
    await user.click(screen.getByRole('button', { name: 'Show key' }))
    expect(key).toHaveAttribute('type', 'text')
    await user.click(screen.getByRole('button', { name: 'Connect Anthropic (Claude)' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter your Anthropic (Claude) API key.')
    await user.selectOptions(screen.getByLabelText('Provider'), 'custom')
    expect(screen.getByLabelText('Base URL')).toHaveValue('')
  })
})
