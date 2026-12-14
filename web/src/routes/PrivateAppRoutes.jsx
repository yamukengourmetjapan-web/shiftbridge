import {
  Navigate,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom'
import '../App.css'
import ActionsPage from '../features/actions/ActionsPage'
import { AuthProvider } from '../features/auth/AuthContext'
import ProtectedRoute from '../features/auth/ProtectedRoute'
import EquipmentPage from '../features/equipment/EquipmentPage'
import HandoversPage from '../features/handovers/HandoversPage'
import ReportsPage from '../features/reports/ReportsPage'
import SafetySitePage from '../features/safety/SafetySitePage'
import SettingsPage from '../features/settings/SettingsPage'
import OperationalShell from '../features/shell/OperationalShell'
import TenantProvider from '../features/tenancy/TenantProvider'
import AppHomePage from '../pages/AppHomePage'
import LoginPage from '../pages/LoginPage'
import { INTERNAL_PRODUCT } from '../config/brand'

function ProtectedApp() {
  return (
    <TenantProvider>
      <OperationalShell />
    </TenantProvider>
  )
}

function PrivateMetadata({ title }) {
  return (
    <>
      <title>{title}</title>
      <meta name="robots" content="noindex,nofollow" />
    </>
  )
}

function LoginEntry() {
  return (
    <>
      <PrivateMetadata title={`Sign in | ${INTERNAL_PRODUCT.name}`} />
      <LoginPage />
    </>
  )
}

function ProtectedAppEntry() {
  return (
    <>
      <PrivateMetadata title={INTERNAL_PRODUCT.name} />
      <ProtectedApp />
    </>
  )
}

function PrivateApplicationRoutes() {
  return (
    <Routes>
      <Route element={<ProtectedRoute />}>
        <Route element={<ProtectedAppEntry />}>
          <Route index element={<Navigate to="overview" replace />} />
          <Route path="overview" element={<AppHomePage />} />
          <Route path="handovers" element={<HandoversPage />} />
          <Route path="actions" element={<ActionsPage />} />
          <Route path="safety" element={<SafetySitePage />} />
          <Route path="equipment" element={<EquipmentPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/app" replace />} />
    </Routes>
  )
}

function PrivateAppRoutes() {
  const location = useLocation()

  const normalizedPath =
    location.pathname.replace(/\/+$/, '') || '/'

  const isLogin = normalizedPath === '/login'

  return (
    <AuthProvider>
      {isLogin ? <LoginEntry /> : <PrivateApplicationRoutes />}
    </AuthProvider>
  )
}

export default PrivateAppRoutes