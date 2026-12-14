export default function ModulePlaceholderPage({
  eyebrow,
  title,
  description,
  status = 'Foundation ready',
  next,
}) {
  return (
    <section className="module-page">
      <div className="module-heading">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h1>{title}</h1>
          <p className="intro">{description}</p>
        </div>

        <span className="module-status-badge">{status}</span>
      </div>

      <div className="module-placeholder-panel">
        <div className="module-placeholder-mark" aria-hidden="true">
          {title.slice(0, 2).toUpperCase()}
        </div>

        <div>
          <strong>{title} is attached to the operational shell.</strong>
          <p>
            Tenant and active workspace context are already available here.
            Business data and workflow logic will be connected in the next
            implementation phases.
          </p>
        </div>
      </div>

      {next && (
        <div className="security-note">
          <strong>Next implementation target</strong>
          <span>{next}</span>
        </div>
      )}
    </section>
  )
}
