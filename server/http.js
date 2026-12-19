export function sendData(res, data, meta) {
  if (meta) {
    res.json({ data, meta });
    return;
  }
  res.json({ data });
}

export function sendCreated(res, data) {
  res.status(201).json({ data });
}

export function sendNoContent(res) {
  res.status(204).end();
}
