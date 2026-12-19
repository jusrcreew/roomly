export function ErrorAlert({ message, onRetry }) {
  if (!message) {
    return null;
  }
  return (
    <div className="alert alert--error" role="alert">
      <span>{message}</span>
      {onRetry ? (
        <button type="button" className="btn btn--small btn--ghost" onClick={onRetry}>
          Повторить
        </button>
      ) : null}
    </div>
  );
}

export function EmptyState({ title, description, action }) {
  return (
    <div className="empty">
      <div className="empty__icon" aria-hidden="true">
        ○
      </div>
      <h3 className="empty__title">{title}</h3>
      {description ? <p className="empty__text">{description}</p> : null}
      {action}
    </div>
  );
}

export function PageLoader({ label = 'Загрузка…' }) {
  return (
    <div className="page-loader" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export function CardSkeletons({ count = 6 }) {
  return (
    <div className="rooms-grid" aria-hidden="true">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="card skeleton-card">
          <div className="skeleton skeleton--title" />
          <div className="skeleton skeleton--line" />
          <div className="skeleton skeleton--line skeleton--short" />
          <div className="skeleton-chips">
            <div className="skeleton skeleton--chip" />
            <div className="skeleton skeleton--chip" />
            <div className="skeleton skeleton--chip" />
          </div>
          <div className="skeleton skeleton--button" />
        </div>
      ))}
    </div>
  );
}
