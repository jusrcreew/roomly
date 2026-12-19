export const EQUIPMENT_OPTIONS = [
  'Проектор',
  'Интерактивная доска',
  'Видеоконференция',
  'Флипчарт',
  'Телевизор',
  'Микрофон',
  'Wi-Fi',
];

export const CAPACITY_OPTIONS = [2, 4, 6, 8, 10, 12, 16, 20];

export const ROOM_SORT_OPTIONS = [
  { value: 'name', label: 'По названию (А–Я)' },
  { value: 'name_desc', label: 'По названию (Я–А)' },
  { value: 'capacity', label: 'По вместимости (меньше)' },
  { value: 'capacity_desc', label: 'По вместимости (больше)' },
  { value: 'price', label: 'По цене (дешевле)' },
  { value: 'price_desc', label: 'По цене (дороже)' },
];

export const BOOKING_STATUS_OPTIONS = [
  { value: 'all', label: 'Все статусы' },
  { value: 'active', label: 'Активные' },
  { value: 'cancelled', label: 'Отменённые' },
];
