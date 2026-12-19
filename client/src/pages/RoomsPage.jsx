import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { apiRequest, buildQuery } from '../api.js';
import { CAPACITY_OPTIONS, EQUIPMENT_OPTIONS, ROOM_SORT_OPTIONS } from '../constants.js';
import { useAuth } from '../context/AuthContext.jsx';
import Pagination from '../components/Pagination.jsx';
import RoomCard from '../components/RoomCard.jsx';
import { CardSkeletons, EmptyState, ErrorAlert } from '../components/States.jsx';
import { formatCount } from '../utils.js';

const DEFAULT_SORT = 'name';
const PAGE_SIZE = 6;

export default function RoomsPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get('search') || '';
  const capacity = searchParams.get('capacity') || '';
  const equipment = searchParams.get('equipment') || '';
  const sort = searchParams.get('sort') || DEFAULT_SORT;
  const page = Math.max(1, Number.parseInt(searchParams.get('page') || '1', 10) || 1);

  const [searchInput, setSearchInput] = useState(search);
  const [rooms, setRooms] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const skipDebounce = useRef(true);

  useEffect(() => {
    setSearchInput(search);
  }, [search]);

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
              (key === 'sort' && value === DEFAULT_SORT)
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
    if (skipDebounce.current) {
      skipDebounce.current = false;
      return undefined;
    }
    const handle = setTimeout(() => {
      const trimmed = searchInput.trim();
      if (trimmed !== search) {
        updateParams({ search: trimmed });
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
      minCapacity: capacity,
      equipment,
      sort: sort === DEFAULT_SORT ? '' : sort,
      page: page > 1 ? page : '',
      limit: PAGE_SIZE,
    });
    apiRequest(`/rooms${query}`, { signal: controller.signal, token: null })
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
  }, [search, capacity, equipment, sort, page, reloadKey]);

  const hasFilters = Boolean(search || capacity || equipment || sort !== DEFAULT_SORT);

  function handleReset() {
    skipDebounce.current = true;
    setSearchInput('');
    setSearchParams({}, { replace: true });
  }

  return (
    <div className="container page">
      <section className="hero">
        <p className="hero__eyebrow">Бронирование переговорных</p>
        <h1 className="hero__title">Свободная переговорная — за пару кликов</h1>
        <p className="hero__text">
          Выбирайте комнату по вместимости и оборудованию, проверяйте занятость на нужную дату и
          бронируйте время онлайн.
        </p>
        <ul className="hero__facts">
          <li>Рабочие часы 08:00–22:00</li>
          <li>Брони от 15 минут</li>
          <li>Свои брони — в личном кабинете</li>
        </ul>
        {user && user.role === 'admin' ? (
          <a href="/admin?tab=rooms" className="btn btn--light hero__admin-link">
            Управлять переговорными
          </a>
        ) : null}
      </section>

      <section className="panel filters" aria-label="Поиск и фильтры">
        <div className="filters__grid">
          <div className="field filters__search">
            <label className="field__label" htmlFor="rooms-search">
              Поиск
            </label>
            <input
              id="rooms-search"
              type="search"
              className="input"
              placeholder="Название или описание комнаты"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
            />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="rooms-capacity">
              Вместимость
            </label>
            <select
              id="rooms-capacity"
              className="input"
              value={capacity}
              onChange={(event) => updateParams({ capacity: event.target.value })}
            >
              <option value="">Любая</option>
              {CAPACITY_OPTIONS.map((value) => (
                <option key={value} value={value}>
                  от {value} человек
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="field__label" htmlFor="rooms-equipment">
              Оборудование
            </label>
            <select
              id="rooms-equipment"
              className="input"
              value={equipment}
              onChange={(event) => updateParams({ equipment: event.target.value })}
            >
              <option value="">Любое</option>
              {EQUIPMENT_OPTIONS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="field__label" htmlFor="rooms-sort">
              Сортировка
            </label>
            <select
              id="rooms-sort"
              className="input"
              value={sort}
              onChange={(event) => updateParams({ sort: event.target.value })}
            >
              {ROOM_SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div className="filters__actions">
            <button
              type="button"
              className="btn btn--ghost"
              onClick={handleReset}
              disabled={!hasFilters}
            >
              Сбросить
            </button>
          </div>
        </div>
      </section>

      {error ? <ErrorAlert message={error} onRetry={() => setReloadKey((key) => key + 1)} /> : null}

      {loading ? <CardSkeletons count={PAGE_SIZE} /> : null}

      {!loading && !error && rooms.length === 0 ? (
        <EmptyState
          title="Ничего не найдено"
          description="Попробуйте изменить условия поиска или сбросить фильтры."
          action={
            <button type="button" className="btn btn--primary" onClick={handleReset}>
              Сбросить фильтры
            </button>
          }
        />
      ) : null}

      {!loading && !error && rooms.length > 0 ? (
        <>
          <div className="results-head">
            <p className="results-head__count">
              Найдено:{' '}
              {formatCount(
                meta?.total ?? rooms.length,
                'переговорная',
                'переговорные',
                'переговорных',
              )}
            </p>
            {hasFilters ? (
              <p className="results-head__note">Условия поиска сохранены в адресной строке</p>
            ) : null}
          </div>
          <div className="rooms-grid">
            {rooms.map((room) => (
              <RoomCard key={room.id} room={room} />
            ))}
          </div>
          <Pagination
            page={meta?.page ?? page}
            totalPages={meta?.totalPages ?? 1}
            total={meta?.total ?? rooms.length}
            onChange={(nextPage) =>
              updateParams({ page: nextPage > 1 ? nextPage : '' }, { resetPage: false })
            }
          />
        </>
      ) : null}
    </div>
  );
}
