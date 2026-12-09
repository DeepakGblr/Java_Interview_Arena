import { render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { routes } from '../app/routes'
import { ThemeProvider } from '../app/theme'

export function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  return { router, ...render(<ThemeProvider><RouterProvider router={router} /></ThemeProvider>) }
}
