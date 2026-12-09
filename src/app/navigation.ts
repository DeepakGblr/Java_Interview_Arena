import {
  BarChart3, BookOpenCheck, Bug, Briefcase, Code2, Compass, History, LayoutDashboard, Leaf,
  MessagesSquare, Network, PenTool, Settings, UserRoundCheck, type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  path: string
  label: string
  icon: LucideIcon
  summary: string
  group: 'Prepare' | 'Practice' | 'Interview' | 'Account'
  /** Shown in the mobile bottom bar (max 4; a 5th "More" entry links to the full list). */
  mobile?: boolean
}

export const NAV_ITEMS: NavItem[] = [
  { path: '/', label: 'Dashboard', icon: LayoutDashboard, group: 'Prepare', mobile: true,
    summary: 'Your attempts, scores, level, promotion checklist and readiness per company track.' },
  { path: '/onboarding', label: 'Onboarding', icon: UserRoundCheck, group: 'Prepare',
    summary: 'Pick target role, YOE, track and interview date, then take a 20–25 minute adaptive diagnostic.' },
  { path: '/roadmap', label: 'Roadmap', icon: Compass, group: 'Prepare', mobile: true,
    summary: 'Your personalised, day-by-day plan plus the full syllabus.' },
  { path: '/practice', label: 'Practice', icon: BookOpenCheck, group: 'Practice', mobile: true,
    summary: 'MCQ, output prediction and conceptual questions with strict, level-relative AI feedback.' },
  { path: '/coding', label: 'Coding Playground', icon: Code2, group: 'Practice',
    summary: 'DSA problems in a Monaco editor with run vs submit and hidden tests, executed in an isolated sandbox.' },
  { path: '/machine-coding', label: 'Machine Coding', icon: PenTool, group: 'Practice',
    summary: '60–120 minute multi-file LLD problems graded on design, extensibility, SOLID and tests.' },
  { path: '/spring-lab', label: 'Spring Boot Lab', icon: Leaf, group: 'Practice',
    summary: 'Fix or finish a real Spring Boot project; graded by running its test suite in the sandbox.' },
  { path: '/debugging-lab', label: 'Debugging Lab', icon: Bug, group: 'Practice',
    summary: 'Production incidents with logs, metrics and thread dumps: diagnose and propose a fix.' },
  { path: '/system-design', label: 'System Design', icon: Network, group: 'Interview',
    summary: 'Write an HLD, answer interviewer follow-ups, get scored on trade-offs.' },
  { path: '/mock-interviews', label: 'Mock Interviews', icon: MessagesSquare, group: 'Interview', mobile: true,
    summary: 'Full interview loops per company track with a downloadable report.' },
  { path: '/career', label: 'Career Tools', icon: Briefcase, group: 'Interview',
    summary: 'Resume analyzer, JD matcher and STAR story bank.' },
  { path: '/analytics', label: 'Progress Analytics', icon: BarChart3, group: 'Account',
    summary: 'Topic heatmaps, trends and readiness scores computed from your real attempts.' },
  { path: '/history', label: 'Question History', icon: History, group: 'Account',
    summary: 'Every attempt, filterable and paginated, with one-tap re-attempt.' },
  { path: '/settings', label: 'Settings', icon: Settings, group: 'Account',
    summary: 'Profile, target track, AI quota usage, theme, data export and account deletion.' },
]

export const NAV_GROUPS = ['Prepare', 'Practice', 'Interview', 'Account'] as const
