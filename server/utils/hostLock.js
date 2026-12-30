import mongoose from "mongoose";
import { randomUUID } from "crypto";

const locks = new Map();

export const withHostLock = async (hostId, fn) => {
  const key = String(hostId);
  const owner = randomUUID();
  const expiresAt = new Date(Date.now() + 30_000);
  const collection = mongoose.connection.collection("host_locks");

  while (locks.get(key)) {
    await new Promise((resolve) => setTimeout(resolve, 15));
  }

  for (;;) {
    const existing = await collection.findOneAndUpdate(
      { _id: key, expiresAt: { $lte: new Date() } },
      { $set: { owner, expiresAt } },
      { returnDocument: "after" },
    );
    if (existing?.owner === owner) break;

    try {
      await collection.insertOne({ _id: key, owner, expiresAt });
      break;
    } catch (err) {
      if (err?.code !== 11000) throw err;
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }

  locks.set(key, true);
  try {
    return await fn();
  } finally {
    locks.delete(key);
    await collection.deleteOne({ _id: key, owner });
  }
};