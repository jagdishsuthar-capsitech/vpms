const locks = new Map();

export const withHostLock = async (hostId, fn) => {
  const key = String(hostId);
  while (locks.get(key)) {
    await new Promise((r) => setTimeout(r, 15));
  }
  locks.set(key, true);
  try {
    return await fn();
  } finally {
    locks.delete(key);
  }
};