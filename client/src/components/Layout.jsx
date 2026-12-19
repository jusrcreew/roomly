import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

const navClass = ({ isActive }) => (isActive ? 'nav__link nav__link--active' : 'nav__link');

export default function Layout() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  function closeMenu() {
    setMenuOpen(false);
  }

  function handleLogout() {
    closeMenu();
    logout();
    toast.info('Вы вышли из аккаунта');
    navigate('/');
  }

  return (
    <div className="app">
      <header className="header">
        <div className="container header__inner">
          <Link to="/" className="brand" aria-label="Roomly — на главную" onClick={closeMenu}>
            <span className="brand__mark" aria-hidden="true">
              R
            </span>
            <span className="brand__name">Roomly</span>
          </Link>

          <button
            type="button"
            className={`burger ${menuOpen ? 'burger--open' : ''}`}
            aria-label={menuOpen ? 'Закрыть меню' : 'Открыть меню'}
            aria-expanded={menuOpen}
            aria-controls="main-nav"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span />
            <span />
            <span />
          </button>

          <nav
            id="main-nav"
            className={`nav ${menuOpen ? 'nav--open' : ''}`}
            aria-label="Основная навигация"
          >
            <div className="nav__links">
              <NavLink to="/" end className={navClass} onClick={closeMenu}>
                Переговорные
              </NavLink>
              {user ? (
                <NavLink to="/my" className={navClass} onClick={closeMenu}>
                  Мои брони
                </NavLink>
              ) : null}
              {user && user.role === 'admin' ? (
                <NavLink to="/admin" className={navClass} onClick={closeMenu}>
                  Админ-панель
                </NavLink>
              ) : null}
            </div>

            <div className="nav__user">
              {user ? (
                <>
                  <NavLink to="/profile" className="user-chip" title="Профиль" onClick={closeMenu}>
                    <span className="user-chip__avatar" aria-hidden="true">
                      {user.name.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="user-chip__info">
                      <span className="user-chip__name">{user.name}</span>
                      <span className="user-chip__role">
                        {user.role === 'admin' ? 'Администратор' : 'Пользователь'}
                      </span>
                    </span>
                  </NavLink>
                  <button
                    type="button"
                    className="btn btn--ghost btn--small"
                    onClick={handleLogout}
                  >
                    Выйти
                  </button>
                </>
              ) : (
                <>
                  <Link to="/login" className="btn btn--ghost btn--small" onClick={closeMenu}>
                    Войти
                  </Link>
                  <Link to="/register" className="btn btn--primary btn--small" onClick={closeMenu}>
                    Регистрация
                  </Link>
                </>
              )}
            </div>
          </nav>
        </div>
      </header>

      <main className="main">
        <Outlet />
      </main>

      <footer className="footer">
        <div className="container footer__inner">
          <span>Roomly — сервис бронирования переговорных комнат</span>
          <span>Рабочие часы: 08:00–22:00</span>
        </div>
      </footer>
    </div>
  );
}
