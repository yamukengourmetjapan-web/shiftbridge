import { useTenant } from './useTenant'

export default function WorkspaceSelector() {
  const { activeWorkspaceId, setActiveWorkspace, workspaces = [] } = useTenant()

  if (workspaces.length === 0) {
    return (
      <div className="workspace-context-empty">
        No active workspace is available for this organization.
      </div>
    )
  }

  return (
    <label className="workspace-selector">
      <span>Active workspace</span>
      <select
        value={activeWorkspaceId ?? ''}
        onChange={(event) => setActiveWorkspace(event.target.value)}
      >
        {workspaces.map((workspace) => (
          <option key={workspace.id} value={workspace.id}>
            {workspace.name}
          </option>
        ))}
      </select>
    </label>
  )
}
