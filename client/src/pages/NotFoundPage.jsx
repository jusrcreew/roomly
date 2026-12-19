import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <div className="container page">
      <div className="empty not-found">
        <p className="not-found__code">404</p>
        <h1 className="empty__title">Страница не найдена</h1>
        <p className="empty__text">Возможно, ссылка устарела или в адресе опечатка.</p>
        <Link to="/" className="btn btn--primary">
          На главную
        </Link>
      </div>
    </div>
  );
}
