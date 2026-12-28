const clean = (obj) => {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) obj[i] = clean(obj[i]);
    return obj;
  }
  for (const key of Object.keys(obj)) {
    if (key.startsWith('$') || key.includes('.')) delete obj[key];
    else obj[key] = clean(obj[key]);
  }
  return obj;
};

export default function sanitize(req, _res, next) {
  try { if (req.body) clean(req.body); } catch {}
  try { if (req.params) clean(req.params); } catch {}
  try { if (req.headers) clean(req.headers); } catch {}

  // Express 5 — req.query is getter-only; build a sanitized copy then redefine
  let sanitized = {};
  try { sanitized = clean({ ...req.query }); } catch {}

  try {
    Object.defineProperty(req, 'query', {
      value: sanitized,
      writable: true,
      configurable: true,
      enumerable: true,
    });
  } catch {
    try { req.query = sanitized; } catch { /* Express 5 non-configurable fallback */ }
  }
  next();
}