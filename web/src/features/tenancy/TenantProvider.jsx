import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import { TenantContext } from './TenantContext'
import { loadTenantSnapshot } from './tenantService'

function storageKey(userId, organizationId) {
  return `shiftbridge.activeWorkspace.${userId}.${organizationId}`
}

export default function TenantProvider({ children }) {
  const { user } = useAuth()
  const [tenantState, setTenantState] = useState({ status: 'loading' })
  const [activeWorkspaceId, setActiveWorkspaceId] = useState(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const preferredWorkspaceIdRef = useRef(null)

  const refreshTenant = useCallback((preferredWorkspaceId = null) => {
    preferredWorkspaceIdRef.current = preferredWorkspaceId
    setTenantState({ status: 'loading' })
    setRefreshKey((value) => value + 1)
  }, [])

  useEffect(() => {
    let active = true

    const run = async () => {
      try {
        const snapshot = await loadTenantSnapshot(user?.id)
        if (!active) return

        setTenantState(snapshot)

        if (snapshot.status !== 'ready') {
          setActiveWorkspaceId(null)
          return
        }

        const key = storageKey(user.id, snapshot.organization.id)
        const storedId = window.localStorage.getItem(key)
        const preferredId = preferredWorkspaceIdRef.current

        const preferredWorkspace = snapshot.workspaces.find(
          (workspace) => workspace.id === preferredId,
        )

        const storedWorkspace = snapshot.workspaces.find(
          (workspace) => workspace.id === storedId,
        )

        const fallbackWorkspace = snapshot.workspaces[0] ?? null

        const selected =
          preferredWorkspace ??
          storedWorkspace ??
          fallbackWorkspace

        preferredWorkspaceIdRef.current = null

        setActiveWorkspaceId(selected?.id ?? null)

        if (selected) {
          window.localStorage.setItem(key, selected.id)
        } else {
          window.localStorage.removeItem(key)
        }
      } catch (error) {
        console.error('Unable to load tenant context:', error)
        if (active) {
          setTenantState({
            status: 'error',
            message: error?.message || 'Tenant context could not be loaded.',
          })
          setActiveWorkspaceId(null)
        }
      }
    }

    run()

    return () => {
      active = false
    }
  }, [refreshKey, user?.id])

  const setActiveWorkspace = useCallback(
    (workspaceId) => {
      if (tenantState.status !== 'ready' || !user?.id) return false

      const workspace = tenantState.workspaces.find(
        (candidate) => candidate.id === workspaceId,
      )

      if (!workspace) return false

      const key = storageKey(user.id, tenantState.organization.id)
      window.localStorage.setItem(key, workspace.id)
      setActiveWorkspaceId(workspace.id)
      return true
    },
    [tenantState, user?.id],
  )

  const activeWorkspace = useMemo(() => {
    if (tenantState.status !== 'ready') return null

    return (
      tenantState.workspaces.find(
        (workspace) => workspace.id === activeWorkspaceId,
      ) ?? null
    )
  }, [activeWorkspaceId, tenantState])

  const value = useMemo(
    () => ({
      ...tenantState,
      activeWorkspace,
      activeWorkspaceId,
      refreshTenant,
      setActiveWorkspace,
    }),
    [
      tenantState,
      activeWorkspace,
      activeWorkspaceId,
      refreshTenant,
      setActiveWorkspace,
    ],
  )

  return <TenantContext.Provider value={value}>{children}</TenantContext.Provider>
}
