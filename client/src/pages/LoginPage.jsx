import { useId, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ApiError } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { validateEmail } from '../validation.js';

export default function LoginPage() {
  const { user, login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from || '/';
  const uid = useId();
  const fieldId = (name) => `${uid}-${name}`;

  const [values, setValues] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to={from} replace />;
  }

  function update(field, value) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: '' }));
    setFormError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const nextErrors = {};
    const emailError = validateEmail(values.email);
    if (emailError) {
      nextErrors.email = emailError;
    }
    if (!values.password) {
      nextErrors.password = 'Введите пароль';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }
    setSubmitting(true);
    setFormError('');
    try {
      const loggedIn = await login(values.email.trim(), values.password);
      toast.success(`С возвращением, ${loggedIn.name}!`);
      navigate(from, { replace: true });
    } catch (error) {
      if (error instanceof ApiError) {
        const mapped = {};
        if (error.fields.email) {
          mapped.email = error.fields.email;
        }
        if (error.fields.password) {
          mapped.password = error.fields.password;
        }
        setErrors(mapped);
        if (Object.keys(mapped).length === 0) {
          setFormError(error.message);
        }
      } else {
        setFormError('Не удалось войти. Попробуйте ещё раз.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="container page auth-page">
      <div className="auth-card card">
        <p className="auth-card__eyebrow">Вход в аккаунт</p>
        <h1 className="auth-card__title">Рады видеть вас снова</h1>
        <p className="auth-card__text">
          Войдите, чтобы бронировать переговорные и управлять встречами.
        </p>

        {formError ? (
          <div className="alert alert--error" role="alert">
            {formError}
          </div>
        ) : null}

        <form className="form" onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label className="field__label" htmlFor={fieldId('email')}>
              Email
            </label>
            <input
              id={fieldId('email')}
              type="email"
              autoComplete="email"
              className={`input ${errors.email ? 'input--invalid' : ''}`}
              placeholder="name@example.com"
              value={values.email}
              onChange={(event) => update('email', event.target.value)}
              aria-invalid={Boolean(errors.email)}
            />
            {errors.email ? <p className="field__error">{errors.email}</p> : null}
          </div>

          <div className="field">
            <label className="field__label" htmlFor={fieldId('password')}>
              Пароль
            </label>
            <input
              id={fieldId('password')}
              type="password"
              autoComplete="current-password"
              className={`input ${errors.password ? 'input--invalid' : ''}`}
              placeholder="Не менее 8 символов"
              value={values.password}
              onChange={(event) => update('password', event.target.value)}
              aria-invalid={Boolean(errors.password)}
            />
            {errors.password ? <p className="field__error">{errors.password}</p> : null}
          </div>

          <button type="submit" className="btn btn--primary btn--block" disabled={submitting}>
            {submitting ? 'Входим…' : 'Войти'}
          </button>
        </form>

        <p className="auth-card__switch">
          Нет аккаунта?{' '}
          <Link to="/register" state={location.state}>
            Зарегистрироваться
          </Link>
        </p>
      </div>
    </div>
  );
}
