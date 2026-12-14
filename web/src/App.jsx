import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { createPublicRouteTree } from './routes/publicRouteTree'

const PrivateAppRoutes = lazy(() => import('./routes/PrivateAppRoutes'))

function PrivateEntry() {
  return (
    <Suspense
      fallback={
        <main className="public-loading" aria-live="polite">
          Loading secure application...
        </main>
      }
    >
      <PrivateAppRoutes />
    </Suspense>
  )
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        {createPublicRouteTree()}

        <Route path="/login" element={<PrivateEntry />} />
        <Route path="/app/*" element={<PrivateEntry />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App