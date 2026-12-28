export default function errorHandler(err, _req, res, _next) {
  console.error(err.stack || err);
  if (res.headersSent) return;
  res.status(err.status || 500).json({ message: err.message || 'Server error' });
}