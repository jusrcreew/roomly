import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function ProtectedRoute({ admin = false, children }) {
  const { user, initializing } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (initializing) {
    return (
      <div className="page-loader" role="status" aria-live="polite">
        <span className="spinner" aria-hidden="true" />
        <span>Загрузка…</span>
      </div>
    );
  }

  if (!user) {
    return <RedirectToLogin navigate={navigate} location={location} />;
  }

  if (admin && user.role !== 'admin') {
    return <RedirectHome navigate={navigate} />;
  }

  return children;
}

function RedirectToLogin({ navigate, location }) {
  const target = `${location.pathname}${location.search}`;
  setTimeout(() => navigate('/login', { replace: true, state: { from: target } }), 0);
  return null;
}

function RedirectHome({ navigate }) {
  setTimeout(() => navigate('/', { replace: true }), 0);
  return null;
}
