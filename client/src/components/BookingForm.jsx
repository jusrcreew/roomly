import { useId, useState } from 'react';
import { ApiError } from '../api.js';
import { useToast } from '../context/ToastContext.jsx';
import { mapBookingServerErrors, validateBooking } from '../validation.js';
import { todayDate } from '../utils.js';

export default function BookingForm({
  initialValues,
  submitLabel = 'Забронировать',
  onSubmit,
  onCancel,
  resetOnSuccess = false,
}) {
  const toast = useToast();
  const uid = useId();
  const fieldId = (name) => `${uid}-${name}`;
  const [values, setValues] = useState({
    date: todayDate(),
    start: '10:00',
    end: '11:00',
    title: '',
    comment: '',
    ...initialValues,
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  function update(field, value) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: '' }));
    setFormError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const nextErrors = validateBooking(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }
    setSubmitting(true);
    setFormError('');
    try {
      await onSubmit({
        ...values,
        title: values.title.trim(),
        comment: values.comment.trim(),
      });
      if (resetOnSuccess) {
        setValues((current) => ({ ...current, title: '', comment: '' }));
        setErrors({});
      }
    } catch (error) {
      if (error instanceof ApiError) {
        const mapped = mapBookingServerErrors(error.fields);
        if (Object.keys(mapped).length > 0) {
          setErrors(mapped);
        } else {
          setFormError(error.message);
          toast.error(error.message);
        }
        if (error.code === 'BOOKING_OVERLAP' && Object.keys(mapped).length > 0) {
          toast.error(error.message);
        }
      } else {
        setFormError('Не удалось сохранить бронь. Попробуйте ещё раз.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="form" onSubmit={handleSubmit} noValidate>
      {formError ? (
        <div className="alert alert--error" role="alert">
          {formError}
        </div>
      ) : null}

      <div className="form-grid">
        <div className="field field--full">
          <label className="field__label" htmlFor={fieldId('date')}>
            Дата
          </label>
          <input
            id={fieldId('date')}
            type="date"
            className={`input ${errors.date ? 'input--invalid' : ''}`}
            value={values.date}
            min={todayDate()}
            onChange={(event) => update('date', event.target.value)}
            aria-invalid={Boolean(errors.date)}
            aria-describedby={errors.date ? fieldId('date-error') : undefined}
          />
          {errors.date ? (
            <p className="field__error" id={fieldId('date-error')}>
              {errors.date}
            </p>
          ) : null}
        </div>

        <div className="field">
          <label className="field__label" htmlFor={fieldId('start')}>
            Начало
          </label>
          <input
            id={fieldId('start')}
            type="time"
            step="300"
            className={`input ${errors.start ? 'input--invalid' : ''}`}
            value={values.start}
            min="08:00"
            max="22:00"
            onChange={(event) => update('start', event.target.value)}
            aria-invalid={Boolean(errors.start)}
            aria-describedby={errors.start ? fieldId('start-error') : undefined}
          />
          {errors.start ? (
            <p className="field__error" id={fieldId('start-error')}>
              {errors.start}
            </p>
          ) : null}
        </div>

        <div className="field">
          <label className="field__label" htmlFor={fieldId('end')}>
            Окончание
          </label>
          <input
            id={fieldId('end')}
            type="time"
            step="300"
            className={`input ${errors.end ? 'input--invalid' : ''}`}
            value={values.end}
            min="08:00"
            max="22:00"
            onChange={(event) => update('end', event.target.value)}
            aria-invalid={Boolean(errors.end)}
            aria-describedby={errors.end ? fieldId('end-error') : undefined}
          />
          {errors.end ? (
            <p className="field__error" id={fieldId('end-error')}>
              {errors.end}
            </p>
          ) : null}
        </div>

        <div className="field field--full">
          <label className="field__label" htmlFor={fieldId('title')}>
            Тема встречи
          </label>
          <input
            id={fieldId('title')}
            type="text"
            className={`input ${errors.title ? 'input--invalid' : ''}`}
            placeholder="Например, планёрка команды"
            maxLength={100}
            value={values.title}
            onChange={(event) => update('title', event.target.value)}
            aria-invalid={Boolean(errors.title)}
            aria-describedby={errors.title ? fieldId('title-error') : undefined}
          />
          {errors.title ? (
            <p className="field__error" id={fieldId('title-error')}>
              {errors.title}
            </p>
          ) : null}
        </div>

        <div className="field field--full">
          <label className="field__label" htmlFor={fieldId('comment')}>
            Комментарий <span className="field__hint">необязательно</span>
          </label>
          <textarea
            id={fieldId('comment')}
            className={`input textarea ${errors.comment ? 'input--invalid' : ''}`}
            rows={3}
            maxLength={500}
            placeholder="Что нужно подготовить к встрече"
            value={values.comment}
            onChange={(event) => update('comment', event.target.value)}
            aria-invalid={Boolean(errors.comment)}
            aria-describedby={errors.comment ? fieldId('comment-error') : undefined}
          />
          {errors.comment ? (
            <p className="field__error" id={fieldId('comment-error')}>
              {errors.comment}
            </p>
          ) : null}
        </div>
      </div>

      <div className="form-actions">
        <button type="submit" className="btn btn--primary" disabled={submitting}>
          {submitting ? 'Сохранение…' : submitLabel}
        </button>
        {onCancel ? (
          <button type="button" className="btn btn--ghost" onClick={onCancel} disabled={submitting}>
            Отмена
          </button>
        ) : null}
      </div>
    </form>
  );
}
