import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createHashRouter, RouterProvider } from 'react-router'
import './index.css'
import { routes } from './app/routes'
import { ThemeProvider } from './app/theme'
import { boot } from './app/boot'
import { setKv } from './db/db'

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root element')

boot()
  .then(async (r) => {
    if (r.signInError) await setKv('ui.signInError', r.signInError)
  })
  .catch((e) => console.error('Boot failed', e))
  .finally(() => {
    createRoot(root).render(
      <StrictMode>
        <ThemeProvider>
          <RouterProvider router={createHashRouter(routes)} />
        </ThemeProvider>
      </StrictMode>,
    )
  })
