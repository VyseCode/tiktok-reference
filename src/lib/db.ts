import mongoose from "mongoose";
import { mongodbUri } from "@/lib/env";

type ConnectionCache = {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
};

declare global {
  var pulseMongooseCache: ConnectionCache | undefined;
}

const cache: ConnectionCache = globalThis.pulseMongooseCache ?? { conn: null, promise: null };
globalThis.pulseMongooseCache = cache;

export async function connectDB(): Promise<typeof mongoose> {
  if (cache.conn) return cache.conn;
  if (!cache.promise) {
    cache.promise = mongoose.connect(mongodbUri(), {
      bufferCommands: false,
      maxPoolSize: 10,
      minPoolSize: 2,
      serverSelectionTimeoutMS: 5000,
    });
  }
  try {
    cache.conn = await cache.promise;
  } catch (error) {
    cache.promise = null;
    throw error;
  }
  return cache.conn;
}
