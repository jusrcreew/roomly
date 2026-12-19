export class ApiError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export function assertNoErrors(fields, message = 'Проверьте правильность заполнения полей') {
  if (fields && Object.keys(fields).length > 0) {
    throw new ApiError(400, 'VALIDATION_ERROR', message, fields);
  }
}

export function errorBody(code, message, fields) {
  const error = { code, message };
  if (fields) {
    error.fields = fields;
  }
  return { error };
}

export function notFoundHandler(req, res) {
  res.status(404).json(errorBody('NOT_FOUND', 'Ресурс не найден'));
}

export function errorHandler(logger) {
  return (err, req, res, next) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (err instanceof ApiError) {
      res.status(err.status).json(errorBody(err.code, err.message, err.fields));
      return;
    }
    if (err && err.type === 'entity.parse.failed') {
      res.status(400).json(errorBody('INVALID_JSON', 'Некорректный JSON в теле запроса'));
      return;
    }
    if (err && err.type === 'entity.too.large') {
      res.status(413).json(errorBody('PAYLOAD_TOO_LARGE', 'Слишком большой размер запроса'));
      return;
    }
    logger.error(err);
    res.status(500).json(errorBody('INTERNAL_ERROR', 'Внутренняя ошибка сервера'));
  };
}
