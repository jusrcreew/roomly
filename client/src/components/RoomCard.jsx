import { Link } from 'react-router-dom';
import { formatCount, formatPrice } from '../utils.js';

export default function RoomCard({ room }) {
  return (
    <article className="card room-card">
      <div className="room-card__head">
        <h3 className="room-card__title">{room.name}</h3>
        <span className="room-card__price">{formatPrice(room.pricePerHour)}</span>
      </div>
      <p className="room-card__desc">{room.description || 'Описание не указано'}</p>
      <ul className="room-card__meta">
        <li>до {formatCount(room.capacity, 'человека', 'человек', 'человек')}</li>
        <li>{room.floor} этаж</li>
      </ul>
      {room.equipment.length > 0 ? (
        <ul className="chips" aria-label="Оборудование">
          {room.equipment.map((item) => (
            <li key={item} className="chip">
              {item}
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted room-card__no-equipment">Без дополнительного оборудования</p>
      )}
      <Link to={`/rooms/${room.id}`} className="btn btn--primary btn--block room-card__cta">
        Выбрать время
      </Link>
    </article>
  );
}
