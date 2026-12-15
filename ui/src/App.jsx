import { useMemo } from 'react'
import { Routes, Route, Outlet, Navigate, useNavigate } from 'react-router-dom'
import { authRoutes, authPath, authFetch, NavPage, ProtectedRoute, useAccess } from '@xeplr/ui-account'
import { AppSettingsPage } from '@xeplr/ui-setup'
import Home from './pages/Home.jsx'
import Tasks from './pages/Tasks.jsx'
import Interviews from './pages/Interviews.jsx'
import EditInterview from './pages/EditInterview.jsx'
import Candidates from './pages/Candidates.jsx'
import EditCandidate from './pages/EditCandidate.jsx'
import InterviewRollouts from './pages/InterviewRollouts.jsx'
import EditInterviewRollout from './pages/EditInterviewRollout.jsx'
import ViewInterviewRollout from './pages/ViewInterviewRollout.jsx'
import InterviewSession from './pages/InterviewSession.jsx'
import MyInterviews from './pages/MyInterviews.jsx'
import Team from './pages/Team.jsx'
import EmailTemplates from './pages/EmailTemplates.jsx'
import EmailTemplate from './pages/EmailTemplate.jsx'
import EditTask from './pages/EditTask.jsx'
import FlowDesigner from './pages/FlowDesigner.jsx'
import Journey from './pages/Journey.jsx'
import FlowsHome from './pages/FlowsHome.jsx'
import ConfigureUI from './pages/ConfigureUI.jsx'
import Connections from './pages/Connections.jsx'
import { FORM_MENU_PREFIX } from './menu.js'
import FormDesigner from './pages/FormDesigner.jsx'
import FormRecords from './pages/FormRecords.jsx'
import SelectScope, { ScopeGate } from './pages/SelectScope.jsx'

// The rail is ICON-ONLY when collapsed, so a drawer item without one is
// invisible until somebody widens the rail. Same 24x24 stroke language the
// account library's own icons use.
const TasksIcon = (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
       strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 11l3 3L22 4" />
    <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
  </svg>
)

const InterviewsIcon = (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
       strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M23 7l-7 5 7 5V7z" />
    <rect x="1" y="5" width="15" height="14" rx="2" />
  </svg>
)

// A paper plane: an interview sent to many candidates (Interview rollouts).
const RolloutsIcon = (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
       strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 2 11 13" />
    <path d="M22 2 15 22l-4-9-9-4 20-7z" />
  </svg>
)

const CandidatesIcon = (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
       strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </svg>
)

const TeamIcon = (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
       strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M19 8v6" />
    <path d="M22 11h-6" />
  </svg>
)

// An envelope: the emails this app sends (Email templates).
const EmailIcon = (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
       strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="4" width="20" height="16" rx="2" />
    <path d="M22 6l-10 7L2 6" />
  </svg>
)

const FlowsIcon = (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
       strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="6" height="6" rx="1" />
    <rect x="15" y="15" width="6" height="6" rx="1" />
    <path d="M9 6h4a2 2 0 0 1 2 2v7" />
  </svg>
)

const FormsIcon = (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
       strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <path d="M3 9h18M9 21V9" />
  </svg>
)

const SwitchIcon = (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
       strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17 1l4 4-4 4" /><path d="M3 11V9a4 4 0 0 1 4-4h14" />
    <path d="M7 23l-4-4 4-4" /><path d="M21 13v2a4 4 0 0 1-4 4H3" />
  </svg>
)

const HomeIcon = (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
       strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    <path d="M9 22V12h6v10" />
  </svg>
)

// Module-level (stable reference) so NavPage's memoization actually holds.
const notifications = { count: 0, onClick: () => {} }

// Rendered above the framework's built-in Profile / Change Password section.
// `key` is the menu row it matches (shown only to roles given that row); what
// people read is its label, changed in Configure UI → Menu.
const settingsOverrides = [
  { key: 'Admin', path: authPath('userRoles') },
  // Super Admin only (migrations-auth/0003): every form, and the side rail.
  { key: 'Configure UI', path: '/configure' },
  // Admins (@xeplr/connections' migrations-auth): Google Sheets, Shopify,
  // databases, APIs, S3 — what flows and jobs read from and write to.
  { key: 'Connections', path: '/settings/connections' },
  // Super Admin only (migrations-auth/0006): the install's own settings — the
  // env file — changed in place; the app restarts into them (@xeplr/ui-setup).
  { key: 'App settings', path: '/settings/app' }
]


// Layout route: NavPage and the routed page are independent siblings, and this
// holds no state of its own — lifting page state up here would re-render the
// nav on every unrelated change.
function Shell() {
  const navigate = useNavigate()

  const { access } = useAccess()
  const menus = (access && access.menus) || []

  // The drawer's catalog, by KEY. A key must match a `menus` row's name —
  // @xeplr/ui-account drops unknown keys SILENTLY, so a typo removes the item
  // with no error anywhere. The text shown is the row's label (Configure UI →
  // Menu), in the order set there — never written here. `path` is how the rail
  // marks the page you are on (and /tasks/12 still counts as Tasks).
  //
  // GROUPS: items with the same `group` sit together, set apart by a gap in the
  // rail and under a small heading in the open menu; items with none (Home)
  // come first. The order inside comes from the menu rows (0007_menu_order).
  const drawerItems = useMemo(() => [
    { key: 'Home', icon: HomeIcon, path: '/home', clickHandler: () => navigate('/home') },
    { key: 'Tasks', group: 'Records', icon: TasksIcon, path: '/tasks', clickHandler: () => navigate('/tasks') },
    { key: 'My interviews', icon: InterviewsIcon, path: '/my-interviews', clickHandler: () => navigate('/my-interviews') },
    { key: 'Interviews', group: 'Hiring', icon: InterviewsIcon, path: '/interviews', clickHandler: () => navigate('/interviews') },
    { key: 'Candidates', group: 'Hiring', icon: CandidatesIcon, path: '/candidates', clickHandler: () => navigate('/candidates') },
    { key: 'Interview rollouts', group: 'Hiring', icon: RolloutsIcon, path: '/interview-rollouts', clickHandler: () => navigate('/interview-rollouts') },
    // @xeplr/email's menu row: the key must be exactly 'Email templates'.
    { key: 'Email templates', group: 'Hiring', icon: EmailIcon, path: '/email-templates', clickHandler: () => navigate('/email-templates') },
    { key: 'Team', group: 'Hiring', icon: TeamIcon, path: '/team', clickHandler: () => navigate('/team') },
    // Always in the rail — the page says when Xeplr Workflow is not connected.
    { key: 'Flows', group: 'Automation', icon: FlowsIcon, path: '/flows', clickHandler: () => navigate('/flows') },
    { key: 'Switch company', icon: SwitchIcon, clickHandler: () => navigate('/select') },
    // Every form added to the menu, with no code: "form:crop" opens /forms/crop.
    ...menus.filter((key) => key.startsWith(FORM_MENU_PREFIX)).map((key) => ({
      key, group: 'Records', icon: FormsIcon,
      path: '/forms/' + key.slice(FORM_MENU_PREFIX.length),
      clickHandler: () => navigate('/forms/' + key.slice(FORM_MENU_PREFIX.length))
    }))
  ], [navigate, menus])

  return (
    <div className="app">
      {/* THE XEPLR X until you replace public/logo.png and public/logo-wide.png
          (and the tab's public/favicon.png) with your own. `logo` is the mark
          in the phone's top bar and the open menu; `expandedLogo` is the wider
          wordmark the open menu shows. The rail's top button is ☰. */}
      <NavPage
        logo="/logo.png"
        expandedLogo="/logo-wide.png"
        notifications={notifications}
        settingsOverrides={settingsOverrides}
        drawerItems={drawerItems}
      />
      <main className="main"><Outlet /></main>
    </div>
  )
}

export default function App() {
  return (
    <Routes>
      {/* @xeplr/ui-account supplies every auth screen — login, register,
          forgot/reset password, activate, profile, change password, and the
          RBAC admin pages. We hand it our Shell so signed-in pages render in
          our own chrome. */}
      {authRoutes({}, { layout: <Shell /> })}

      {/* Picking the company — signed in, but outside the gate below. */}
      <Route element={<ProtectedRoute><Shell /></ProtectedRoute>}>
        <Route path="/select" element={<SelectScope />} />
        {/* A candidate's own invitations — they belong to no company, so no picker. */}
        <Route path="/my-interviews" element={<MyInterviews />} />
      </Route>

      <Route element={<ProtectedRoute><ScopeGate><Shell /></ScopeGate></ProtectedRoute>}>
        <Route path="/" element={<Navigate to="/home" replace />} />
        <Route path="/home" element={<Home />} />
        <Route path="/tasks" element={<Tasks />} />
        {/* The task list opens its form on a page — see Tasks.jsx's onOpenRecord. */}
        <Route path="/tasks/new" element={<EditTask />} />
        <Route path="/tasks/:id" element={<EditTask />} />
        <Route path="/interviews" element={<Interviews />} />
        <Route path="/interviews/new" element={<EditInterview />} />
        <Route path="/interviews/:id" element={<EditInterview />} />
        <Route path="/candidates" element={<Candidates />} />
        <Route path="/candidates/new" element={<EditCandidate />} />
        <Route path="/candidates/:id" element={<EditCandidate />} />
        <Route path="/interview-rollouts" element={<InterviewRollouts />} />
        <Route path="/interview-rollouts/new" element={<EditInterviewRollout />} />
        {/* <Route path="/interview-rollouts/:id" element={<EditInterviewRollout />} /> */}
        <Route path="/interview-rollouts/:id" element={<ViewInterviewRollout />} />
        <Route path="/team" element={<Team />} />
        <Route path="/email-templates" element={<EmailTemplates />} />
        {/* The email designer on one template, by its name (web only). */}
        <Route path="/email-templates/:name" element={<EmailTemplate />} />
        <Route path="/forms/:form" element={<FormRecords />} />
        <Route path="/configure" element={<ConfigureUI />} />
        <Route path="/settings/connections" element={<Connections />} />
        <Route path="/settings/app" element={<AppSettingsPage base="/api/app-settings" fetch={authFetch} statusUrl="/setup/status" />} />
        <Route path="/configure/forms/:form/design/:part" element={<FormDesigner />} />
        {/* Flows — run by @xeplr/workflow inside this app's own API. */}
        <Route path="/flows" element={<FlowsHome />} />
        <Route path="/configure/flows/:flow" element={<FlowDesigner />} />
        {/* A journey: its run id joins the address once it starts, so it can be resumed. */}
        <Route path="/journey/:flow" element={<Journey />} />
        <Route path="/journey/:flow/:run" element={<Journey />} />
      </Route>

      {/* A candidate's interview: no sign-in — the token in the link is the permission (InterviewSession.jsx). */}
      <Route path="/interview/:token" element={<InterviewSession />} />
      <Route path="*" element={<Navigate to="/auth/login" replace />} />
    </Routes>
  )
}
