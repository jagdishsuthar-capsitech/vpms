// Returns valid Date or null
export const parseDate = (input) => {
  if (!input) return null;
  const d = new Date(input);
  return isNaN(d.getTime()) ? null : d;
};

// Returns Date at 00:00:00.000 of that day
export const startOfDay = (input) => {
  const d = parseDate(input);
  if (!d) return null;
  d.setHours(0, 0, 0, 0);
  return d;
};

// Returns Date at 23:59:59.999 of that day
export const endOfDay = (input) => {
  const d = parseDate(input);
  if (!d) return null;
  d.setHours(23, 59, 59, 999);
  return d;
};