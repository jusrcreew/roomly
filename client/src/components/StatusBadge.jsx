export default function StatusBadge({ status }) {
  const isActive = status === 'active';
  return (
    <span className={`badge ${isActive ? 'badge--success' : 'badge--muted'}`}>
      {isActive ? 'Активна' : 'Отменена'}
    </span>
  );
}
