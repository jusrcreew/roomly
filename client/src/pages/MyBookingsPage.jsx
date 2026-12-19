import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiError, apiRequest, buildQuery } from '../api.js';
import BookingForm from '../components/BookingForm.jsx';
import Modal from '../components/Modal.jsx';
import Pagination from '../components/Pagination.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { EmptyState, ErrorAlert, PageLoader } from '../components/States.jsx';
import { BOOKING_STATUS_OPTIONS } from '../constants.js';
import { useToast } from '../context/ToastContext.jsx';
import { formatDate, formatDateTimeShort, formatTimeRange, splitDateTime } from '../utils.js';

const PAGE_SIZE = 6;

export default function MyBookingsPage() {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const status = searchParams.get('status') || 'all';
  const date = searchParams.get('date') || '';
  const page = Math.max(1, Number.parseInt(searchParams.get('page') || '1', 10) || 1);

  const [bookings, setBookings] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [editing, setEditing] = useState(null);
  const [cancelling, setCancelling] = useState(null);
  const [busy, setBusy] = useState(false);

  const updateParams = useCallback(
    (patch, { resetPage = true } = {}) => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          Object.entries(patch).forEach(([key, value]) => {
            if (
              value === '' ||
              value === null ||
              value === undefined ||
              (key === 'status' && value === 'all')
            ) {
              next.delete(key);
            } else {
              next.set(key, String(value));
            }
          });
          if (resetPage) {
            next.delete('page');
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    const query = buildQuery({
      status: status === 'all' ? '' : status,
      date,
      page: page > 1 ? page : '',
      limit: PAGE_SIZE,
    });
    apiRequest(`/bookings${query}`, { signal: controller.signal })
      .then((res) => {
        setBookings(res.data);
        setMeta(res.meta);
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setError(err.message || 'Не удалось загрузить брони');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [status, date, page, reloadKey]);

  const hasFilters = status !== 'all' || Boolean(date);

  async function handleEditSubmit(values) {
    await apiRequest(`/bookings/${editing.id}`, {
      method: 'PUT',
      body: {
        title: values.title,
        comment: values.comment,
        startsAt: `${values.date}T${values.start}`,
        endsAt: `${values.date}T${values.end}`,
      },
    });
    toast.success('Бронь обновлена');
    setEditing(null);
    setReloadKey((key) => key + 1);
  }

  async function handleCancelConfirm() {
    setBusy(true);
    try {
      await apiRequest(`/bookings/${cancelling.id}`, { method: 'DELETE' });
      toast.success('Бронь отменена');
      setCancelling(null);
      if (bookings.length === 1 && page > 1) {
        updateParams({ page: page - 1 > 1 ? page - 1 : '' }, { resetPage: false });
      }
      setReloadKey((key) => key + 1);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Не удалось отменить бронь';
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  const editStart = editing ? splitDateTime(editing.startsAt) : null;
  const editEnd = editing ? splitDateTime(editing.endsAt) : null;

  return (
    <div className="container page">
      <header className="page-head">
        <div>
          <h1 className="page-title">Мои брони</h1>
          <p className="page-subtitle">
            Здесь собраны все ваши встречи: редактируйте время или отменяйте бронь.
          </p>
        </div>
        <Link to="/" className="btn btn--primary">
          Забронировать ещё
        </Link>
      </header>

      <section className="panel filters" aria-label="Фильтры броней">
        <div className="filters__grid filters__grid--bookings">
          <div className="field">
            <label className="field__label" htmlFor="bookings-status">
              Статус
            </label>
            <select
              id="bookings-status"
              className="input"
              value={status}
              onChange={(event) => updateParams({ status: event.target.value })}
            >
              {BOOKING_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="field__label" htmlFor="bookings-date">
              Дата встречи
            </label>
            <input
              id="bookings-date"
              type="date"
              className="input"
              value={date}
              onChange={(event) => updateParams({ date: event.target.value })}
            />
          </div>
          <div className="filters__actions">
            <button
              type="button"
              className="btn btn--ghost"
              disabled={!hasFilters}
              onClick={() => setSearchParams({}, { replace: true })}
            >
              Сбросить
            </button>
          </div>
        </div>
      </section>

      {error ? <ErrorAlert message={error} onRetry={() => setReloadKey((key) => key + 1)} /> : null}
      {loading ? <PageLoader label="Загружаем брони…" /> : null}

      {!loading && !error && bookings.length === 0 ? (
        <EmptyState
          title={hasFilters ? 'По выбранным фильтрам броней нет' : 'У вас пока нет броней'}
          description={
            hasFilters
              ? 'Попробуйте изменить статус или дату встречи.'
              : 'Выберите переговорную в каталоге и забронируйте удобное время.'
          }
          action={
            hasFilters ? (
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => setSearchParams({}, { replace: true })}
              >
                Сбросить фильтры
              </button>
            ) : (
              <Link to="/" className="btn btn--primary">
                Выбрать переговорную
              </Link>
            )
          }
        />
      ) : null}

      {!loading && !error && bookings.length > 0 ? (
        <>
          <div className="booking-list">
            {bookings.map((booking) => (
              <article
                key={booking.id}
                className={`card booking-card ${booking.status === 'cancelled' ? 'booking-card--cancelled' : ''}`}
              >
                <div className="booking-card__main">
                  <div className="booking-card__head">
                    <h3 className="booking-card__title">{booking.title}</h3>
                    <StatusBadge status={booking.status} />
                  </div>
                  <p className="booking-card__when">
                    {formatDate(booking.startsAt.slice(0, 10))} ·{' '}
                    {formatTimeRange(booking.startsAt, booking.endsAt)}
                  </p>
                  <p className="booking-card__room">
                    <Link to={`/rooms/${booking.room.id}`}>{booking.room.name}</Link> ·{' '}
                    {booking.room.floor} этаж · до {booking.room.capacity} чел.
                  </p>
                  {booking.comment ? (
                    <p className="booking-card__comment">{booking.comment}</p>
                  ) : null}
                  <p className="booking-card__created">
                    Создана {formatDateTimeShort(booking.createdAt)}
                  </p>
                </div>
                {booking.status === 'active' ? (
                  <div className="booking-card__actions">
                    <button
                      type="button"
                      className="btn btn--ghost btn--small"
                      onClick={() => setEditing(booking)}
                    >
                      Изменить
                    </button>
                    <button
                      type="button"
                      className="btn btn--danger btn--small"
                      onClick={() => setCancelling(booking)}
                    >
                      Отменить
                    </button>
                  </div>
                ) : null}
              </article>
            ))}
          </div>
          <Pagination
            page={meta?.page ?? page}
            totalPages={meta?.totalPages ?? 1}
            total={meta?.total ?? bookings.length}
            onChange={(nextPage) =>
              updateParams({ page: nextPage > 1 ? nextPage : '' }, { resetPage: false })
            }
          />
        </>
      ) : null}

      {editing ? (
        <Modal title="Редактирование брони" onClose={() => setEditing(null)}>
          <p className="muted modal__hint">
            Переговорная: <strong>{editing.room.name}</strong>
          </p>
          <BookingForm
            initialValues={{
              date: editStart.date,
              start: editStart.time,
              end: editEnd.time,
              title: editing.title,
              comment: editing.comment,
            }}
            submitLabel="Сохранить изменения"
            onSubmit={handleEditSubmit}
            onCancel={() => setEditing(null)}
          />
        </Modal>
      ) : null}

      {cancelling ? (
        <Modal title="Отменить бронь?" onClose={() => !busy && setCancelling(null)}>
          <p>
            Бронь «{cancelling.title}» на {formatDate(cancelling.startsAt.slice(0, 10))},{' '}
            {formatTimeRange(cancelling.startsAt, cancelling.endsAt)} будет отменена. Время
            освободится для других сотрудников.
          </p>
          <div className="form-actions">
            <button
              type="button"
              className="btn btn--danger"
              onClick={handleCancelConfirm}
              disabled={busy}
            >
              {busy ? 'Отменяем…' : 'Да, отменить бронь'}
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setCancelling(null)}
              disabled={busy}
            >
              Оставить
            </button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
