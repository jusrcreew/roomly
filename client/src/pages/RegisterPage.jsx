import { useId, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ApiError } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { validateEmail, validateName, validatePassword } from '../validation.js';

export default function RegisterPage() {
  const { user, register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from || '/';
  const uid = useId();
  const fieldId = (name) => `${uid}-${name}`;

  const [values, setValues] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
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
    const nameError = validateName(values.name);
    if (nameError) {
      nextErrors.name = nameError;
    }
    const emailError = validateEmail(values.email);
    if (emailError) {
      nextErrors.email = emailError;
    }
    const passwordError = validatePassword(values.password);
    if (passwordError) {
      nextErrors.password = passwordError;
    }
    if (!values.confirmPassword) {
      nextErrors.confirmPassword = 'Повторите пароль';
    } else if (values.confirmPassword !== values.password) {
      nextErrors.confirmPassword = 'Пароли не совпадают';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }
    setSubmitting(true);
    setFormError('');
    try {
      const created = await register(values.name.trim(), values.email.trim(), values.password);
      toast.success(`Аккаунт создан. Добро пожаловать, ${created.name}!`);
      navigate(from, { replace: true });
    } catch (error) {
      if (error instanceof ApiError) {
        const mapped = {};
        if (error.fields.name) {
          mapped.name = error.fields.name;
        }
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
        setFormError('Не удалось создать аккаунт. Попробуйте ещё раз.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="container page auth-page">
      <div className="auth-card card">
        <p className="auth-card__eyebrow">Регистрация</p>
        <h1 className="auth-card__title">Создайте аккаунт Roomly</h1>
        <p className="auth-card__text">
          Это займёт меньше минуты. После регистрации вы сможете бронировать переговорные.
        </p>

        {formError ? (
          <div className="alert alert--error" role="alert">
            {formError}
          </div>
        ) : null}

        <form className="form" onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label className="field__label" htmlFor={fieldId('name')}>
              Имя и фамилия
            </label>
            <input
              id={fieldId('name')}
              type="text"
              autoComplete="name"
              className={`input ${errors.name ? 'input--invalid' : ''}`}
              placeholder="Анна Смирнова"
              maxLength={50}
              value={values.name}
              onChange={(event) => update('name', event.target.value)}
              aria-invalid={Boolean(errors.name)}
            />
            {errors.name ? <p className="field__error">{errors.name}</p> : null}
          </div>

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
              autoComplete="new-password"
              className={`input ${errors.password ? 'input--invalid' : ''}`}
              placeholder="Не менее 8 символов"
              value={values.password}
              onChange={(event) => update('password', event.target.value)}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={fieldId('password-hint')}
            />
            <p className="field__hint" id={fieldId('password-hint')}>
              Минимум 8 символов
            </p>
            {errors.password ? <p className="field__error">{errors.password}</p> : null}
          </div>

          <div className="field">
            <label className="field__label" htmlFor={fieldId('confirm')}>
              Повторите пароль
            </label>
            <input
              id={fieldId('confirm')}
              type="password"
              autoComplete="new-password"
              className={`input ${errors.confirmPassword ? 'input--invalid' : ''}`}
              value={values.confirmPassword}
              onChange={(event) => update('confirmPassword', event.target.value)}
              aria-invalid={Boolean(errors.confirmPassword)}
            />
            {errors.confirmPassword ? (
              <p className="field__error">{errors.confirmPassword}</p>
            ) : null}
          </div>

          <button type="submit" className="btn btn--primary btn--block" disabled={submitting}>
            {submitting ? 'Создаём аккаунт…' : 'Зарегистрироваться'}
          </button>
        </form>

        <p className="auth-card__switch">
          Уже есть аккаунт?{' '}
          <Link to="/login" state={location.state}>
            Войти
          </Link>
        </p>
      </div>
    </div>
  );
}
