export default function Pagination({ page, totalPages, total, onChange }) {
  if (!total) {
    return null;
  }
  if (totalPages <= 1) {
    return (
      <p className="pagination__summary">
        Найдено: {total}
      </p>
    );
  }
  return (
    <nav className="pagination" aria-label="Пагинация">
      <button
        type="button"
        className="btn btn--ghost"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
      >
        ← Назад
      </button>
      <span className="pagination__info">
        Страница {page} из {totalPages} · всего {total}
      </span>
      <button
        type="button"
        className="btn btn--ghost"
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
      >
        Вперёд →
      </button>
    </nav>
  );
}
