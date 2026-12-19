import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { apiRequest, buildQuery } from '../api.js';
import BookingForm from '../components/BookingForm.jsx';
import { ErrorAlert, PageLoader } from '../components/States.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import {
  formatCount,
  formatDate,
  formatPrice,
  formatTimeRange,
  todayDate,
} from '../utils.js';

export default function RoomPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const date = searchParams.get('date') || todayDate();

  const [room, setRoom] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [schedule, setSchedule] = useState([]);
  const [scheduleLoading, setScheduleLoading] = useState(true);
  const [scheduleError, setScheduleError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    apiRequest(`/rooms/${id}`)
      .then((res) => {
        if (!cancelled) {
          setRoom(res.data);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setRoom(null);
          setError(err.message || 'Не удалось загрузить переговорную');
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
  }, [id, reloadKey]);

  useEffect(() => {
    let cancelled = false;
    setScheduleLoading(true);
    setScheduleError('');
    apiRequest(`/rooms/${id}/schedule${buildQuery({ date })}`)
      .then((res) => {
        if (!cancelled) {
          setSchedule(res.data);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setScheduleError(err.message || 'Не удалось загрузить расписание');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setScheduleLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [id, date, reloadKey]);

  function handleDateChange(nextDate) {
    const next = new URLSearchParams(searchParams);
    if (!nextDate || nextDate === todayDate()) {
      next.delete('date');
    } else {
      next.set('date', nextDate);
    }
    setSearchParams(next, { replace: true });
  }

  async function handleBook(values) {
    await apiRequest('/bookings', {
      method: 'POST',
      body: {
        roomId: room.id,
        title: values.title,
        comment: values.comment,
        startsAt: `${values.date}T${values.start}`,
        endsAt: `${values.date}T${values.end}`,
      },
    });
    toast.success('Переговорная забронирована');
    if (values.date !== date) {
      handleDateChange(values.date);
    }
    setReloadKey((key) => key + 1);
  }

  if (loading) {
    return (
      <div className="container page">
        <PageLoader label="Загружаем переговорную…" />
      </div>
    );
  }

  if (error || !room) {
    return (
      <div className="container page">
        <ErrorAlert
          message={error || 'Переговорная не найдена'}
          onRetry={() => setReloadKey((key) => key + 1)}
        />
        <Link to="/" className="btn btn--ghost">
          ← Ко всем переговорным
        </Link>
      </div>
    );
  }

  const loginState = { from: `/rooms/${room.id}${date !== todayDate() ? `?date=${date}` : ''}` };

  return (
    <div className="container page">
      <Link to="/" className="back-link">
        ← Все переговорные
      </Link>

      <div className="room-layout">
        <section className="room-details">
          <div className="room-details__head">
            <div>
              <h1 className="page-title">{room.name}</h1>
              <p className="room-details__desc">{room.description || 'Описание не указано'}</p>
            </div>
            <div className="room-details__price">
              <span>{formatPrice(room.pricePerHour)}</span>
              {!room.isActive ? <span className="badge badge--muted">В архиве</span> : null}
            </div>
          </div>

          <dl className="facts">
            <div className="facts__item">
              <dt>Вместимость</dt>
              <dd>до {formatCount(room.capacity, 'человека', 'человек', 'человек')}</dd>
            </div>
            <div className="facts__item">
              <dt>Этаж</dt>
              <dd>{room.floor}</dd>
            </div>
            <div className="facts__item">
              <dt>Рабочие часы</dt>
              <dd>08:00–22:00</dd>
            </div>
          </dl>

          <h2 className="section-title">Оборудование</h2>
          {room.equipment.length > 0 ? (
            <ul className="chips">
              {room.equipment.map((item) => (
                <li key={item} className="chip">
                  {item}
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Оборудование не указано</p>
          )}

          <section className="schedule">
            <div className="schedule__head">
              <h2 className="section-title">Занятость на дату</h2>
              <div className="field schedule__date">
                <label className="field__label" htmlFor="schedule-date">
                  Дата
                </label>
                <input
                  id="schedule-date"
                  type="date"
                  className="input"
                  value={date}
                  onChange={(event) => handleDateChange(event.target.value)}
                />
              </div>
            </div>

            {scheduleError ? (
              <ErrorAlert
                message={scheduleError}
                onRetry={() => setReloadKey((key) => key + 1)}
              />
            ) : null}
            {scheduleLoading ? <p className="muted">Загружаем расписание…</p> : null}
            {!scheduleLoading && !scheduleError && schedule.length === 0 ? (
              <p className="schedule__empty">
                На {formatDate(date)} переговорная свободна — доступно всё окно 08:00–22:00.
              </p>
            ) : null}
            {!scheduleLoading && schedule.length > 0 ? (
              <ul className="slots">
                {schedule.map((slot) => (
                  <li key={slot.id} className={`slot ${slot.mine ? 'slot--mine' : ''}`}>
                    <span className="slot__time">{formatTimeRange(slot.startsAt, slot.endsAt)}</span>
                    <span className="slot__title">{slot.title}</span>
                    {slot.mine ? <span className="badge badge--primary">Моя</span> : null}
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        </section>

        <aside className="booking-panel">
          <h2 className="section-title">Забронировать время</h2>
          {user ? (
            <>
              <p className="muted booking-panel__hint">
                Выберите дату и время в пределах рабочего окна 08:00–22:00.
              </p>
              <BookingForm
                key={date}
                initialValues={{ date }}
                submitLabel="Забронировать"
                onSubmit={handleBook}
                resetOnSuccess
              />
              <p className="booking-panel__footer">
                Бронь появится в разделе <Link to="/my">«Мои брони»</Link>.
              </p>
            </>
          ) : (
            <div className="login-prompt">
              <p>Чтобы забронировать переговорную, войдите в аккаунт или зарегистрируйтесь.</p>
              <div className="login-prompt__actions">
                <Link to="/login" state={loginState} className="btn btn--primary">
                  Войти
                </Link>
                <Link to="/register" state={loginState} className="btn btn--ghost">
                  Регистрация
                </Link>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
