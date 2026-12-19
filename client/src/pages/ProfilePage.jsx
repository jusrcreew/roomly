import { useId, useState } from 'react';
import { ApiError, apiRequest } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { validateName, validatePassword } from '../validation.js';

export default function ProfilePage() {
  const { user, updateUser } = useAuth();
  const toast = useToast();
  const uid = useId();
  const fieldId = (name) => `${uid}-${name}`;

  const [profileName, setProfileName] = useState(user.name);
  const [nameError, setNameError] = useState('');
  const [savingName, setSavingName] = useState(false);

  const [passwords, setPasswords] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [passwordErrors, setPasswordErrors] = useState({});
  const [savingPassword, setSavingPassword] = useState(false);

  async function handleNameSubmit(event) {
    event.preventDefault();
    const error = validateName(profileName);
    setNameError(error);
    if (error) {
      return;
    }
    setSavingName(true);
    try {
      const res = await apiRequest('/auth/me', {
        method: 'PATCH',
        body: { name: profileName.trim() },
      });
      updateUser(res.data.user);
      setProfileName(res.data.user.name);
      toast.success('Имя обновлено');
    } catch (err) {
      if (err instanceof ApiError && err.fields.name) {
        setNameError(err.fields.name);
      } else {
        toast.error(err.message || 'Не удалось обновить имя');
      }
    } finally {
      setSavingName(false);
    }
  }

  function updatePassword(field, value) {
    setPasswords((current) => ({ ...current, [field]: value }));
    setPasswordErrors((current) => ({ ...current, [field]: '' }));
  }

  async function handlePasswordSubmit(event) {
    event.preventDefault();
    const errors = {};
    if (!passwords.currentPassword) {
      errors.currentPassword = 'Введите текущий пароль';
    }
    const newPasswordError = validatePassword(passwords.newPassword);
    if (newPasswordError) {
      errors.newPassword = newPasswordError;
    } else if (passwords.newPassword === passwords.currentPassword) {
      errors.newPassword = 'Новый пароль должен отличаться от текущего';
    }
    if (!passwords.confirmPassword) {
      errors.confirmPassword = 'Повторите новый пароль';
    } else if (passwords.confirmPassword !== passwords.newPassword) {
      errors.confirmPassword = 'Пароли не совпадают';
    }
    setPasswordErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }
    setSavingPassword(true);
    try {
      await apiRequest('/auth/password', {
        method: 'PATCH',
        body: {
          currentPassword: passwords.currentPassword,
          newPassword: passwords.newPassword,
        },
      });
      setPasswords({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPasswordErrors({});
      toast.success('Пароль изменён');
    } catch (err) {
      if (err instanceof ApiError) {
        const mapped = {};
        if (err.fields.currentPassword) {
          mapped.currentPassword = err.fields.currentPassword;
        }
        if (err.fields.newPassword) {
          mapped.newPassword = err.fields.newPassword;
        }
        if (Object.keys(mapped).length > 0) {
          setPasswordErrors(mapped);
        } else {
          toast.error(err.message);
        }
      } else {
        toast.error('Не удалось изменить пароль');
      }
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <div className="container page profile-page">
      <header className="page-head">
        <div>
          <h1 className="page-title">Профиль</h1>
          <p className="page-subtitle">Данные аккаунта и безопасность.</p>
        </div>
      </header>

      <div className="profile-grid">
        <section className="card profile-card">
          <h2 className="section-title">Аккаунт</h2>
          <dl className="profile-facts">
            <div>
              <dt>Email</dt>
              <dd>{user.email}</dd>
            </div>
            <div>
              <dt>Роль</dt>
              <dd>{user.role === 'admin' ? 'Администратор' : 'Пользователь'}</dd>
            </div>
          </dl>

          <form className="form" onSubmit={handleNameSubmit} noValidate>
            <div className="field">
              <label className="field__label" htmlFor={fieldId('name')}>
                Отображаемое имя
              </label>
              <input
                id={fieldId('name')}
                type="text"
                className={`input ${nameError ? 'input--invalid' : ''}`}
                maxLength={50}
                value={profileName}
                onChange={(event) => {
                  setProfileName(event.target.value);
                  setNameError('');
                }}
                aria-invalid={Boolean(nameError)}
              />
              {nameError ? <p className="field__error">{nameError}</p> : null}
            </div>
            <div className="form-actions">
              <button type="submit" className="btn btn--primary" disabled={savingName}>
                {savingName ? 'Сохраняем…' : 'Сохранить имя'}
              </button>
            </div>
          </form>
        </section>

        <section className="card profile-card">
          <h2 className="section-title">Смена пароля</h2>
          <form className="form" onSubmit={handlePasswordSubmit} noValidate>
            <div className="field">
              <label className="field__label" htmlFor={fieldId('current')}>
                Текущий пароль
              </label>
              <input
                id={fieldId('current')}
                type="password"
                autoComplete="current-password"
                className={`input ${passwordErrors.currentPassword ? 'input--invalid' : ''}`}
                value={passwords.currentPassword}
                onChange={(event) => updatePassword('currentPassword', event.target.value)}
                aria-invalid={Boolean(passwordErrors.currentPassword)}
              />
              {passwordErrors.currentPassword ? (
                <p className="field__error">{passwordErrors.currentPassword}</p>
              ) : null}
            </div>
            <div className="field">
              <label className="field__label" htmlFor={fieldId('new')}>
                Новый пароль
              </label>
              <input
                id={fieldId('new')}
                type="password"
                autoComplete="new-password"
                className={`input ${passwordErrors.newPassword ? 'input--invalid' : ''}`}
                placeholder="Не менее 8 символов"
                value={passwords.newPassword}
                onChange={(event) => updatePassword('newPassword', event.target.value)}
                aria-invalid={Boolean(passwordErrors.newPassword)}
              />
              {passwordErrors.newPassword ? (
                <p className="field__error">{passwordErrors.newPassword}</p>
              ) : null}
            </div>
            <div className="field">
              <label className="field__label" htmlFor={fieldId('confirm')}>
                Повторите новый пароль
              </label>
              <input
                id={fieldId('confirm')}
                type="password"
                autoComplete="new-password"
                className={`input ${passwordErrors.confirmPassword ? 'input--invalid' : ''}`}
                value={passwords.confirmPassword}
                onChange={(event) => updatePassword('confirmPassword', event.target.value)}
                aria-invalid={Boolean(passwordErrors.confirmPassword)}
              />
              {passwordErrors.confirmPassword ? (
                <p className="field__error">{passwordErrors.confirmPassword}</p>
              ) : null}
            </div>
            <div className="form-actions">
              <button type="submit" className="btn btn--primary" disabled={savingPassword}>
                {savingPassword ? 'Сохраняем…' : 'Изменить пароль'}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
