const pad = (value) => String(value).padStart(2, '0');

export function toDateInputValue(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function todayDate() {
  return toDateInputValue(new Date());
}

export function nowLocalDateTime() {
  const now = new Date();
  return `${toDateInputValue(now)}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

export function formatDate(dateString, { withWeekday = true } = {}) {
  if (!dateString) {
    return '';
  }
  const [year, month, day] = dateString.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  const options = { day: 'numeric', month: 'long', year: 'numeric' };
  if (withWeekday) {
    options.weekday = 'short';
  }
  return date.toLocaleDateString('ru-RU', options);
}

export function formatDateTimeShort(isoString) {
  if (!isoString) {
    return '';
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return date.toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatPrice(value) {
  return `${Number(value || 0).toLocaleString('ru-RU')} ₽/ч`;
}

export function formatTimeRange(startsAt, endsAt) {
  return `${startsAt.slice(11, 16)}–${endsAt.slice(11, 16)}`;
}

export function plural(count, one, few, many) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) {
    return one;
  }
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return few;
  }
  return many;
}

export function formatCount(count, one, few, many) {
  return `${count} ${plural(count, one, few, many)}`;
}

export function splitDateTime(value) {
  return {
    date: value ? value.slice(0, 10) : '',
    time: value ? value.slice(11, 16) : '',
  };
}

export function combineDateTime(date, time) {
  return `${date}T${time}`;
}
