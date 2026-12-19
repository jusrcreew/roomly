const pad = (value) => String(value).padStart(2, '0');

export function toLocalDateTime(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function nowLocalDateTime() {
  return toLocalDateTime(new Date());
}

export function nowIso() {
  return new Date().toISOString();
}

export function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return (
    date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
  );
}

export function isValidDateTime(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) {
    return false;
  }
  const [datePart, timePart] = value.split('T');
  if (!isValidDate(datePart)) {
    return false;
  }
  const [hours, minutes] = timePart.split(':').map(Number);
  return hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59;
}

export function localDateTimeToTimestamp(value) {
  const [datePart, timePart] = value.split('T');
  const [year, month, day] = datePart.split('-').map(Number);
  const [hours, minutes] = timePart.split(':').map(Number);
  return new Date(year, month - 1, day, hours, minutes, 0, 0).getTime();
}

export function minutesBetween(start, end) {
  return Math.round((localDateTimeToTimestamp(end) - localDateTimeToTimestamp(start)) / 60000);
}

export function addDaysToDate(dateString, days) {
  const [year, month, day] = dateString.split('-').map(Number);
  const date = new Date(year, month - 1, day + days);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function todayLocalDate() {
  return nowLocalDateTime().slice(0, 10);
}

export function formatTimeRange(start, end) {
  return `${start.slice(11)}–${end.slice(11)}`;
}
