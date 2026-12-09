import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from 'react'
import type { RouteObject } from 'react-router'
import { AppShell } from './AppShell'
import { LoadingBlock } from '../components/ui'

/** Route-level code splitting: each page is its own chunk, loaded on first visit. */
const page = <K extends string>(loader: () => Promise<Record<K, ComponentType>>, name: K): LazyExoticComponent<ComponentType> =>
  lazy(() => loader().then((m) => ({ default: m[name] })))

const S = (C: LazyExoticComponent<ComponentType>) => <Suspense fallback={<LoadingBlock label="Loading page" lines={6} />}><C /></Suspense>

const DashboardPage = page(() => import('../features/dashboard/DashboardPage'), 'DashboardPage')
const OnboardingPage = page(() => import('../features/onboarding/OnboardingPage'), 'OnboardingPage')
const RoadmapPage = page(() => import('../features/roadmap/RoadmapPage'), 'RoadmapPage')
const PracticePage = page(() => import('../features/practice/PracticePage'), 'PracticePage')
const CodingPage = page(() => import('../features/coding/CodingPage'), 'CodingPage')
const MachineCodingPage = page(() => import('../features/labs/MachineCodingPage'), 'MachineCodingPage')
const SpringLabPage = page(() => import('../features/labs/SpringLabPage'), 'SpringLabPage')
const DebuggingLabPage = page(() => import('../features/labs/DebuggingLabPage'), 'DebuggingLabPage')
const SystemDesignPage = page(() => import('../features/design/SystemDesignPage'), 'SystemDesignPage')
const MockPage = page(() => import('../features/mock/MockPage'), 'MockPage')
const SharedReportPage = page(() => import('../features/mock/SharedReportPage'), 'SharedReportPage')
const CareerPage = page(() => import('../features/career/CareerPage'), 'CareerPage')
const AnalyticsPage = page(() => import('../features/analytics/AnalyticsPage'), 'AnalyticsPage')
const HistoryPage = page(() => import('../features/history/HistoryPage'), 'HistoryPage')
const SettingsPage = page(() => import('../features/settings/SettingsPage'), 'SettingsPage')
const MorePage = page(() => import('../features/more/MorePage'), 'MorePage')
const NotFoundPage = page(() => import('../features/more/MorePage'), 'NotFoundPage')

export const routes: RouteObject[] = [
  { path: '/report', element: S(SharedReportPage) },
  {
    element: <AppShell />,
    children: [
      { path: '/', element: S(DashboardPage) },
      { path: '/onboarding', element: S(OnboardingPage) },
      { path: '/roadmap', element: S(RoadmapPage) },
      { path: '/practice', element: S(PracticePage) },
      { path: '/coding', element: S(CodingPage) },
      { path: '/machine-coding', element: S(MachineCodingPage) },
      { path: '/spring-lab', element: S(SpringLabPage) },
      { path: '/debugging-lab', element: S(DebuggingLabPage) },
      { path: '/system-design', element: S(SystemDesignPage) },
      { path: '/mock-interviews', element: S(MockPage) },
      { path: '/career', element: S(CareerPage) },
      { path: '/analytics', element: S(AnalyticsPage) },
      { path: '/history', element: S(HistoryPage) },
      { path: '/settings', element: S(SettingsPage) },
      { path: '/more', element: S(MorePage) },
      { path: '*', element: S(NotFoundPage) },
    ],
  },
]
