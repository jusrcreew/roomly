import { useId, useState } from 'react';
import { ApiError } from '../api.js';
import { EQUIPMENT_OPTIONS } from '../constants.js';
import { validateRoom } from '../validation.js';

function toInteger(value) {
  const trimmed = String(value).trim();
  return /^-?\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN;
}

export default function RoomForm({ initialValues, onSubmit, onCancel }) {
  const uid = useId();
  const fieldId = (name) => `${uid}-${name}`;
  const [values, setValues] = useState({
    name: '',
    description: '',
    capacity: '6',
    floor: '1',
    pricePerHour: '0',
    equipment: [],
    isActive: true,
    ...(initialValues
      ? {
          name: initialValues.name,
          description: initialValues.description,
          capacity: String(initialValues.capacity),
          floor: String(initialValues.floor),
          pricePerHour: String(initialValues.pricePerHour),
          equipment: initialValues.equipment,
          isActive: initialValues.isActive,
        }
      : {}),
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  function update(field, value) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: '' }));
    setFormError('');
  }

  function toggleEquipment(item) {
    setErrors((current) => ({ ...current, equipment: '' }));
    setValues((current) => ({
      ...current,
      equipment: current.equipment.includes(item)
        ? current.equipment.filter((entry) => entry !== item)
        : [...current.equipment, item],
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const payload = {
      name: values.name.trim(),
      description: values.description.trim(),
      capacity: toInteger(values.capacity),
      floor: toInteger(values.floor),
      pricePerHour: toInteger(values.pricePerHour),
      equipment: values.equipment,
      isActive: values.isActive,
    };
    const nextErrors = validateRoom(payload);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }
    setSubmitting(true);
    setFormError('');
    try {
      await onSubmit(payload);
    } catch (error) {
      if (error instanceof ApiError) {
        const mapped = {};
        [
          'name',
          'description',
          'capacity',
          'floor',
          'pricePerHour',
          'equipment',
          'isActive',
        ].forEach((key) => {
          if (error.fields && error.fields[key]) {
            mapped[key] = error.fields[key];
          }
        });
        if (Object.keys(mapped).length > 0) {
          setErrors(mapped);
        } else {
          setFormError(error.message);
        }
      } else {
        setFormError('Не удалось сохранить переговорную. Попробуйте ещё раз.');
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
          <label className="field__label" htmlFor={fieldId('name')}>
            Название
          </label>
          <input
            id={fieldId('name')}
            type="text"
            className={`input ${errors.name ? 'input--invalid' : ''}`}
            maxLength={80}
            placeholder="Например, Север"
            value={values.name}
            onChange={(event) => update('name', event.target.value)}
            aria-invalid={Boolean(errors.name)}
          />
          {errors.name ? <p className="field__error">{errors.name}</p> : null}
        </div>

        <div className="field field--full">
          <label className="field__label" htmlFor={fieldId('description')}>
            Описание
          </label>
          <textarea
            id={fieldId('description')}
            className={`input textarea ${errors.description ? 'input--invalid' : ''}`}
            rows={3}
            maxLength={600}
            value={values.description}
            onChange={(event) => update('description', event.target.value)}
            aria-invalid={Boolean(errors.description)}
          />
          {errors.description ? <p className="field__error">{errors.description}</p> : null}
        </div>

        <div className="field">
          <label className="field__label" htmlFor={fieldId('capacity')}>
            Вместимость, чел.
          </label>
          <input
            id={fieldId('capacity')}
            type="number"
            inputMode="numeric"
            min="1"
            max="200"
            step="1"
            className={`input ${errors.capacity ? 'input--invalid' : ''}`}
            value={values.capacity}
            onChange={(event) => update('capacity', event.target.value)}
            aria-invalid={Boolean(errors.capacity)}
          />
          {errors.capacity ? <p className="field__error">{errors.capacity}</p> : null}
        </div>

        <div className="field">
          <label className="field__label" htmlFor={fieldId('floor')}>
            Этаж
          </label>
          <input
            id={fieldId('floor')}
            type="number"
            inputMode="numeric"
            min="-3"
            max="100"
            step="1"
            className={`input ${errors.floor ? 'input--invalid' : ''}`}
            value={values.floor}
            onChange={(event) => update('floor', event.target.value)}
            aria-invalid={Boolean(errors.floor)}
          />
          {errors.floor ? <p className="field__error">{errors.floor}</p> : null}
        </div>

        <div className="field">
          <label className="field__label" htmlFor={fieldId('price')}>
            Стоимость, ₽/час
          </label>
          <input
            id={fieldId('price')}
            type="number"
            inputMode="numeric"
            min="0"
            max="1000000"
            step="50"
            className={`input ${errors.pricePerHour ? 'input--invalid' : ''}`}
            value={values.pricePerHour}
            onChange={(event) => update('pricePerHour', event.target.value)}
            aria-invalid={Boolean(errors.pricePerHour)}
          />
          {errors.pricePerHour ? <p className="field__error">{errors.pricePerHour}</p> : null}
        </div>

        <div className="field field--full">
          <span className="field__label" id={fieldId('equipment-label')}>
            Оборудование
          </span>
          <div className="checkbox-grid" role="group" aria-labelledby={fieldId('equipment-label')}>
            {EQUIPMENT_OPTIONS.map((item) => (
              <label key={item} className="checkbox">
                <input
                  type="checkbox"
                  checked={values.equipment.includes(item)}
                  onChange={() => toggleEquipment(item)}
                />
                <span>{item}</span>
              </label>
            ))}
          </div>
          {errors.equipment ? <p className="field__error">{errors.equipment}</p> : null}
        </div>

        <div className="field field--full">
          <label className="checkbox checkbox--single">
            <input
              type="checkbox"
              checked={values.isActive}
              onChange={(event) => update('isActive', event.target.checked)}
            />
            <span>Доступна для бронирования (снимите галочку, чтобы архивировать)</span>
          </label>
          {errors.isActive ? <p className="field__error">{errors.isActive}</p> : null}
        </div>
      </div>

      <div className="form-actions">
        <button type="submit" className="btn btn--primary" disabled={submitting}>
          {submitting
            ? 'Сохранение…'
            : initialValues
              ? 'Сохранить изменения'
              : 'Добавить переговорную'}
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
