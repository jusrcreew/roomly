import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiError, apiRequest, buildQuery } from '../api.js';
import Modal from '../components/Modal.jsx';
import Pagination from '../components/Pagination.jsx';
import RoomForm from '../components/RoomForm.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { EmptyState, ErrorAlert, PageLoader } from '../components/States.jsx';
import { BOOKING_STATUS_OPTIONS } from '../constants.js';
import { useToast } from '../context/ToastContext.jsx';
import { formatDate, formatPrice, formatTimeRange } from '../utils.js';

const TABS = [
  { id: 'rooms', label: 'Переговорные' },
  { id: 'bookings', label: 'Брони' },
  { id: 'stats', label: 'Статистика' },
];

function AdminRooms() {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get('rSearch') || '';
  const showArchived = searchParams.get('rArchived') === '1';
  const page = Math.max(1, Number.parseInt(searchParams.get('rPage') || '1', 10) || 1);

  const [searchInput, setSearchInput] = useState(search);
  const [rooms, setRooms] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [formOpen, setFormOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);
  const skipDebounce = useRef(true);

  const updateParams = useCallback(
    (patch, { resetPage = true } = {}) => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          Object.entries(patch).forEach(([key, value]) => {
            if (value === '' || value === null || value === undefined) {
              next.delete(key);
            } else {
              next.set(key, String(value));
            }
          });
          if (resetPage) {
            next.delete('rPage');
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  useEffect(() => {
    if (skipDebounce.current) {
      skipDebounce.current = false;
      return undefined;
    }
    const handle = setTimeout(() => {
      const trimmed = searchInput.trim();
      if (trimmed !== search) {
        updateParams({ rSearch: trimmed });
      }
    }, 400);
    return () => clearTimeout(handle);
  }, [searchInput, search, updateParams]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    const query = buildQuery({
      search,
      includeInactive: showArchived ? 'true' : '',
      page: page > 1 ? page : '',
      limit: 10,
    });
    apiRequest(`/rooms${query}`, { signal: controller.signal })
      .then((res) => {
        setRooms(res.data);
        setMeta(res.meta);
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setError(err.message || 'Не удалось загрузить переговорные');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [search, showArchived, page, reloadKey]);

  async function handleSave(payload) {
    if (editingRoom) {
      await apiRequest(`/rooms/${editingRoom.id}`, { method: 'PUT', body: payload });
    } else {
      await apiRequest('/rooms', { method: 'POST', body: payload });
    }
    toast.success(editingRoom ? 'Переговорная обновлена' : 'Переговорная добавлена');
    setFormOpen(false);
    setEditingRoom(null);
    setReloadKey((key) => key + 1);
  }

  async function handleDelete() {
    setBusy(true);
    try {
      await apiRequest(`/rooms/${deleting.id}`, { method: 'DELETE' });
      toast.success('Переговорная удалена');
      setDeleting(null);
      if (rooms.length === 1 && page > 1) {
        updateParams({ rPage: page - 1 > 1 ? page - 1 : '' }, { resetPage: false });
      }
      setReloadKey((key) => key + 1);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Не удалось удалить переговорную';
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  function resetFilters() {
    skipDebounce.current = true;
    setSearchInput('');
    const next = new URLSearchParams(searchParams);
    next.delete('rSearch');
    next.delete('rArchived');
    next.delete('rPage');
    setSearchParams(next, { replace: true });
  }

  const hasFilters = Boolean(search) || showArchived;

  return (
    <section aria-label="Управление переговорными">
      <div className="admin-toolbar">
        <div className="filters__grid filters__grid--admin">
          <div className="field">
            <label className="field__label" htmlFor="admin-rooms-search">
              Поиск
            </label>
            <input
              id="admin-rooms-search"
              type="search"
              className="input"
              placeholder="Название или описание"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
            />
          </div>
          <label className="checkbox admin-toolbar__check">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(event) => updateParams({ rArchived: event.target.checked ? '1' : '' })}
            />
            <span>Показать архивные</span>
          </label>
        </div>
        <div className="admin-toolbar__actions">
          {hasFilters ? (
            <button type="button" className="btn btn--ghost" onClick={resetFilters}>
              Сбросить
            </button>
          ) : null}
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => {
              setEditingRoom(null);
              setFormOpen(true);
            }}
          >
            + Добавить переговорную
          </button>
        </div>
      </div>

      {error ? <ErrorAlert message={error} onRetry={() => setReloadKey((key) => key + 1)} /> : null}
      {loading ? <PageLoader label="Загружаем переговорные…" /> : null}

      {!loading && !error && rooms.length === 0 ? (
        <EmptyState
          title={hasFilters ? 'По запросу ничего не найдено' : 'Переговорных пока нет'}
          description={
            hasFilters
              ? 'Измените поисковый запрос или сбросьте фильтры.'
              : 'Добавьте первую переговорную, чтобы сотрудники могли её бронировать.'
          }
        />
      ) : null}

      {!loading && !error && rooms.length > 0 ? (
        <>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Комната</th>
                  <th>Вместимость</th>
                  <th className="hide-sm">Этаж</th>
                  <th className="hide-sm">Цена</th>
                  <th>Статус</th>
                  <th className="table__actions-col">Действия</th>
                </tr>
              </thead>
              <tbody>
                {rooms.map((room) => (
                  <tr key={room.id}>
                    <td>
                      <Link to={`/rooms/${room.id}`} className="table__link">
                        {room.name}
                      </Link>
                      <div className="table__sub">{room.description || 'Без описания'}</div>
                    </td>
                    <td>{room.capacity} чел.</td>
                    <td className="hide-sm">{room.floor}</td>
                    <td className="hide-sm">{formatPrice(room.pricePerHour)}</td>
                    <td>
                      {room.isActive ? (
                        <span className="badge badge--success">Активна</span>
                      ) : (
                        <span className="badge badge--muted">В архиве</span>
                      )}
                    </td>
                    <td>
                      <div className="table__actions">
                        <button
                          type="button"
                          className="btn btn--ghost btn--small"
                          onClick={() => {
                            setEditingRoom(room);
                            setFormOpen(true);
                          }}
                        >
                          Изменить
                        </button>
                        <button
                          type="button"
                          className="btn btn--danger btn--small"
                          onClick={() => setDeleting(room)}
                        >
                          Удалить
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={meta?.page ?? page}
            totalPages={meta?.totalPages ?? 1}
            total={meta?.total ?? rooms.length}
            onChange={(nextPage) =>
              updateParams({ rPage: nextPage > 1 ? nextPage : '' }, { resetPage: false })
            }
          />
        </>
      ) : null}

      {formOpen ? (
        <Modal
          title={editingRoom ? 'Редактирование переговорной' : 'Новая переговорная'}
          onClose={() => {
            setFormOpen(false);
            setEditingRoom(null);
          }}
          size="lg"
        >
          <RoomForm
            key={editingRoom ? editingRoom.id : 'new'}
            initialValues={editingRoom}
            onSubmit={handleSave}
            onCancel={() => {
              setFormOpen(false);
              setEditingRoom(null);
            }}
          />
        </Modal>
      ) : null}

      {deleting ? (
        <Modal title="Удалить переговорную?" onClose={() => !busy && setDeleting(null)}>
          <p>
            Переговорная «{deleting.name}» будет удалена вместе с историей броней. Это действие
            нельзя отменить. Если на комнату есть активные брони, удаление будет отклонено.
          </p>
          <div className="form-actions">
            <button
              type="button"
              className="btn btn--danger"
              onClick={handleDelete}
              disabled={busy}
            >
              {busy ? 'Удаляем…' : 'Да, удалить'}
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setDeleting(null)}
              disabled={busy}
            >
              Отмена
            </button>
          </div>
        </Modal>
      ) : null}
    </section>
  );
}

function AdminBookings() {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const status = searchParams.get('bStatus') || 'all';
  const date = searchParams.get('bDate') || '';
  const roomId = searchParams.get('bRoom') || '';
  const page = Math.max(1, Number.parseInt(searchParams.get('bPage') || '1', 10) || 1);

  const [bookings, setBookings] = useState([]);
  const [meta, setMeta] = useState(null);
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [cancelling, setCancelling] = useState(null);
  const [busyId, setBusyId] = useState(null);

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
              (key === 'bStatus' && value === 'all')
            ) {
              next.delete(key);
            } else {
              next.set(key, String(value));
            }
          });
          if (resetPage) {
            next.delete('bPage');
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  useEffect(() => {
    let cancelled = false;
    apiRequest('/rooms?limit=50&includeInactive=true')
      .then((res) => {
        if (!cancelled) {
          setRooms(res.data);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    const query = buildQuery({
      status: status === 'all' ? '' : status,
      date,
      roomId,
      page: page > 1 ? page : '',
      limit: 8,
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
  }, [status, date, roomId, page, reloadKey]);

  async function handleCancel() {
    setBusyId(cancelling.id);
    try {
      await apiRequest(`/bookings/${cancelling.id}`, { method: 'DELETE' });
      toast.success('Бронь отменена');
      setCancelling(null);
      setReloadKey((key) => key + 1);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Не удалось отменить бронь');
    } finally {
      setBusyId(null);
    }
  }

  async function handleRestore(booking) {
    setBusyId(booking.id);
    try {
      await apiRequest(`/bookings/${booking.id}`, {
        method: 'PUT',
        body: {
          title: booking.title,
          comment: booking.comment,
          startsAt: booking.startsAt,
          endsAt: booking.endsAt,
          status: 'active',
        },
      });
      toast.success('Бронь восстановлена');
      setReloadKey((key) => key + 1);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Не удалось восстановить бронь');
    } finally {
      setBusyId(null);
    }
  }

  const hasFilters = status !== 'all' || Boolean(date) || Boolean(roomId);

  function resetFilters() {
    const next = new URLSearchParams(searchParams);
    next.delete('bStatus');
    next.delete('bDate');
    next.delete('bRoom');
    next.delete('bPage');
    setSearchParams(next, { replace: true });
  }

  return (
    <section aria-label="Управление бронями">
      <div className="admin-toolbar">
        <div className="filters__grid filters__grid--admin-bookings">
          <div className="field">
            <label className="field__label" htmlFor="admin-bookings-status">
              Статус
            </label>
            <select
              id="admin-bookings-status"
              className="input"
              value={status}
              onChange={(event) => updateParams({ bStatus: event.target.value })}
            >
              {BOOKING_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="field__label" htmlFor="admin-bookings-date">
              Дата
            </label>
            <input
              id="admin-bookings-date"
              type="date"
              className="input"
              value={date}
              onChange={(event) => updateParams({ bDate: event.target.value })}
            />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="admin-bookings-room">
              Переговорная
            </label>
            <select
              id="admin-bookings-room"
              className="input"
              value={roomId}
              onChange={(event) => updateParams({ bRoom: event.target.value })}
            >
              <option value="">Все комнаты</option>
              {rooms.map((room) => (
                <option key={room.id} value={room.id}>
                  {room.name}
                </option>
              ))}
            </select>
          </div>
          <div className="filters__actions">
            <button
              type="button"
              className="btn btn--ghost"
              onClick={resetFilters}
              disabled={!hasFilters}
            >
              Сбросить
            </button>
          </div>
        </div>
      </div>

      {error ? <ErrorAlert message={error} onRetry={() => setReloadKey((key) => key + 1)} /> : null}
      {loading ? <PageLoader label="Загружаем брони…" /> : null}

      {!loading && !error && bookings.length === 0 ? (
        <EmptyState
          title={hasFilters ? 'По выбранным фильтрам броней нет' : 'Броней пока нет'}
          description="Как только пользователи начнут бронировать переговорные, они появятся здесь."
        />
      ) : null}

      {!loading && !error && bookings.length > 0 ? (
        <>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Встреча</th>
                  <th>Комната</th>
                  <th className="hide-sm">Пользователь</th>
                  <th>Дата и время</th>
                  <th>Статус</th>
                  <th className="table__actions-col">Действия</th>
                </tr>
              </thead>
              <tbody>
                {bookings.map((booking) => (
                  <tr key={booking.id}>
                    <td>
                      <span className="table__title">{booking.title}</span>
                      {booking.comment ? <div className="table__sub">{booking.comment}</div> : null}
                    </td>
                    <td>{booking.room.name}</td>
                    <td className="hide-sm">
                      <span className="table__title">{booking.user.name}</span>
                      <div className="table__sub">{booking.user.email}</div>
                    </td>
                    <td>
                      <span className="table__title">
                        {formatDate(booking.startsAt.slice(0, 10), { withWeekday: false })}
                      </span>
                      <div className="table__sub">
                        {formatTimeRange(booking.startsAt, booking.endsAt)}
                      </div>
                    </td>
                    <td>
                      <StatusBadge status={booking.status} />
                    </td>
                    <td>
                      <div className="table__actions">
                        {booking.status === 'active' ? (
                          <button
                            type="button"
                            className="btn btn--danger btn--small"
                            onClick={() => setCancelling(booking)}
                          >
                            Отменить
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn btn--ghost btn--small"
                            onClick={() => handleRestore(booking)}
                            disabled={busyId === booking.id}
                          >
                            {busyId === booking.id ? 'Восстанавливаем…' : 'Восстановить'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={meta?.page ?? page}
            totalPages={meta?.totalPages ?? 1}
            total={meta?.total ?? bookings.length}
            onChange={(nextPage) =>
              updateParams({ bPage: nextPage > 1 ? nextPage : '' }, { resetPage: false })
            }
          />
        </>
      ) : null}

      {cancelling ? (
        <Modal title="Отменить бронь пользователя?" onClose={() => !busyId && setCancelling(null)}>
          <p>
            Бронь «{cancelling.title}» пользователя {cancelling.user.name} ({cancelling.user.email})
            на {formatDate(cancelling.startsAt.slice(0, 10))},{' '}
            {formatTimeRange(cancelling.startsAt, cancelling.endsAt)} будет отменена.
          </p>
          <div className="form-actions">
            <button
              type="button"
              className="btn btn--danger"
              onClick={handleCancel}
              disabled={Boolean(busyId)}
            >
              {busyId ? 'Отменяем…' : 'Да, отменить'}
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setCancelling(null)}
              disabled={Boolean(busyId)}
            >
              Оставить
            </button>
          </div>
        </Modal>
      ) : null}
    </section>
  );
}

function AdminStats() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    apiRequest('/admin/stats')
      .then((res) => {
        if (!cancelled) {
          setStats(res.data);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message || 'Не удалось загрузить статистику');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  if (loading) {
    return <PageLoader label="Считаем статистику…" />;
  }

  if (error || !stats) {
    return (
      <ErrorAlert
        message={error || 'Не удалось загрузить статистику'}
        onRetry={() => setReloadKey((key) => key + 1)}
      />
    );
  }

  const maxRoomBookings = Math.max(1, ...stats.popularRooms.map((room) => room.bookingsCount));

  return (
    <section aria-label="Статистика">
      <div className="stats-grid">
        <div className="card stat-card">
          <p className="stat-card__label">Пользователи</p>
          <p className="stat-card__value">{stats.users.total}</p>
          <p className="stat-card__hint">администраторов: {stats.users.admins}</p>
        </div>
        <div className="card stat-card">
          <p className="stat-card__label">Переговорные</p>
          <p className="stat-card__value">{stats.rooms.total}</p>
          <p className="stat-card__hint">активных: {stats.rooms.active}</p>
        </div>
        <div className="card stat-card">
          <p className="stat-card__label">Активные брони</p>
          <p className="stat-card__value">{stats.bookings.active}</p>
          <p className="stat-card__hint">предстоящих: {stats.bookings.upcoming}</p>
        </div>
        <div className="card stat-card">
          <p className="stat-card__label">Встречи сегодня</p>
          <p className="stat-card__value">{stats.bookings.today}</p>
          <p className="stat-card__hint">всего броней: {stats.bookings.total}</p>
        </div>
        <div className="card stat-card">
          <p className="stat-card__label">Отменённые брони</p>
          <p className="stat-card__value">{stats.bookings.cancelled}</p>
          <p className="stat-card__hint">за всё время</p>
        </div>
      </div>

      <div className="card stats-popular">
        <h2 className="section-title">Популярные переговорные</h2>
        {stats.popularRooms.length === 0 ? (
          <p className="muted">Пока нет данных о бронированиях.</p>
        ) : (
          <ul className="bars">
            {stats.popularRooms.map((room) => (
              <li key={room.id} className="bars__item">
                <span className="bars__name">{room.name}</span>
                <span className="bars__track" aria-hidden="true">
                  <span
                    className="bars__fill"
                    style={{
                      width: `${Math.round((room.bookingsCount / maxRoomBookings) * 100)}%`,
                    }}
                  />
                </span>
                <span className="bars__value">{room.bookingsCount}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

export default function AdminPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const tab = TABS.some((item) => item.id === requestedTab) ? requestedTab : 'rooms';

  function selectTab(nextTab) {
    setSearchParams(nextTab === 'rooms' ? {} : { tab: nextTab }, { replace: true });
  }

  return (
    <div className="container page">
      <header className="page-head">
        <div>
          <h1 className="page-title">Админ-панель</h1>
          <p className="page-subtitle">
            Управление переговорными, всеми бронями и сводная статистика сервиса.
          </p>
        </div>
      </header>

      <div className="tabs" role="tablist" aria-label="Разделы админ-панели">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={`tab ${tab === item.id ? 'tab--active' : ''}`}
            onClick={() => selectTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'rooms' ? <AdminRooms /> : null}
      {tab === 'bookings' ? <AdminBookings /> : null}
      {tab === 'stats' ? <AdminStats /> : null}
    </div>
  );
}
