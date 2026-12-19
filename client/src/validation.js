import { nowLocalDateTime, todayDate } from './utils.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export function validateEmail(value) {
  const email = (value || '').trim();
  if (!email) {
    return 'Введите email';
  }
  if (!EMAIL_PATTERN.test(email)) {
    return 'Укажите корректный email, например name@example.com';
  }
  return '';
}

export function validatePassword(value, { required = true } = {}) {
  if (!value) {
    return required ? 'Введите пароль' : '';
  }
  if (value.length < 8) {
    return 'Пароль должен содержать не менее 8 символов';
  }
  if (value.length > 72) {
    return 'Пароль не должен превышать 72 символа';
  }
  return '';
}

export function validateName(value) {
  const name = (value || '').trim();
  if (name.length < 2) {
    return 'Имя должно содержать минимум 2 символа';
  }
  if (name.length > 50) {
    return 'Имя не должно превышать 50 символов';
  }
  return '';
}

function toMinutes(time) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

export function validateBooking(values) {
  const errors = {};
  const title = (values.title || '').trim();
  if (title.length < 2) {
    errors.title = 'Укажите тему встречи (минимум 2 символа)';
  } else if (title.length > 100) {
    errors.title = 'Тема встречи не должна превышать 100 символов';
  }
  if ((values.comment || '').trim().length > 500) {
    errors.comment = 'Комментарий не должен превышать 500 символов';
  }
  if (!values.date) {
    errors.date = 'Выберите дату';
  } else if (values.date < todayDate()) {
    errors.date = 'Нельзя бронировать время в прошлом';
  }
  if (!values.start) {
    errors.start = 'Укажите время начала';
  } else if (!TIME_PATTERN.test(values.start)) {
    errors.start = 'Укажите время в формате ЧЧ:ММ';
  }
  if (!values.end) {
    errors.end = 'Укажите время окончания';
  } else if (!TIME_PATTERN.test(values.end)) {
    errors.end = 'Укажите время в формате ЧЧ:ММ';
  }
  if (!errors.start && values.start < '08:00') {
    errors.start = 'Бронирование доступно с 08:00';
  }
  if (!errors.end && values.end > '22:00') {
    errors.end = 'Бронирование доступно до 22:00';
  }
  if (!errors.start && !errors.end) {
    const duration = toMinutes(values.end) - toMinutes(values.start);
    if (duration <= 0) {
      errors.end = 'Время окончания должно быть позже времени начала';
    } else if (duration < 15) {
      errors.end = 'Минимальная длительность брони — 15 минут';
    } else if (duration > 720) {
      errors.end = 'Максимальная длительность брони — 12 часов';
    }
  }
  if (!errors.date && !errors.start && `${values.date}T${values.start}` < nowLocalDateTime()) {
    errors.start = 'Нельзя бронировать время в прошлом';
  }
  return errors;
}

export function mapBookingServerErrors(fields) {
  const mapped = {};
  Object.entries(fields || {}).forEach(([key, message]) => {
    if (key === 'startsAt') {
      mapped.start = message;
    } else if (key === 'endsAt') {
      mapped.end = message;
    } else if (['title', 'comment', 'roomId'].includes(key)) {
      mapped[key] = message;
    }
  });
  return mapped;
}

export function validateRoom(values) {
  const errors = {};
  const name = (values.name || '').trim();
  if (name.length < 2) {
    errors.name = 'Название должно содержать минимум 2 символа';
  } else if (name.length > 80) {
    errors.name = 'Название не должно превышать 80 символов';
  }
  if ((values.description || '').trim().length > 600) {
    errors.description = 'Описание не должно превышать 600 символов';
  }
  if (!Number.isInteger(values.capacity) || values.capacity < 1 || values.capacity > 200) {
    errors.capacity = 'Вместимость — целое число от 1 до 200';
  }
  if (!Number.isInteger(values.floor) || values.floor < -3 || values.floor > 100) {
    errors.floor = 'Этаж — целое число от -3 до 100';
  }
  if (
    !Number.isInteger(values.pricePerHour) ||
    values.pricePerHour < 0 ||
    values.pricePerHour > 1000000
  ) {
    errors.pricePerHour = 'Стоимость — целое число от 0 до 1 000 000';
  }
  return errors;
}
