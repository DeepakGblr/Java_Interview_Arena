import { completeSignIn } from '../ai/auth'
import { selectedModel } from '../ai/client'
import { fetchModels, pickDefaultModel } from '../ai/models'
import { providerDef, saveConnection } from '../ai/providers'
import { setKv } from '../db/db'
import { ensureSeedLoaded } from '../services/bank'

export interface BootResult { signInError: string | null; signedIn: boolean }

/** Runs before first render: finishes an OpenRouter sign-in redirect (?code=…) and loads the seed bank. */
export async function boot(): Promise<BootResult> {
  const params = new URLSearchParams(location.search)
  const code = params.get('code')
  let signInError: string | null = null
  let signedIn = false
  if (code) {
    try {
      const auth = await completeSignIn(code, params.get('state'))
      await saveConnection({ provider: 'openrouter', apiKey: auth.key, baseUrl: providerDef('openrouter').baseUrl, via: 'oauth' })
      signedIn = true
      if (!(await selectedModel())) {
        try {
          const id = pickDefaultModel(await fetchModels(), 'openrouter')
          if (id) await setKv('ai.model', id)
        } catch { /* user can pick a model in Settings */ }
      }
    } catch (e) {
      signInError = e instanceof Error ? e.message : String(e)
    }
    // remove ?code=&state= from the address bar and land on Settings
    history.replaceState(null, '', `${location.pathname}#/settings${signedIn ? '?connected=1' : ''}`)
  }
  await ensureSeedLoaded()
  return { signInError, signedIn }
}
