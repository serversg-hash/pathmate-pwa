import mongoose from 'mongoose';

// Lazy connection: build time par MongoDB se connect nahi hota,
// sirf pehli API request par hota hai.
let cached = global.__pathmateMongoose;
if (!cached) cached = global.__pathmateMongoose = { conn: null, promise: null };

export async function connectDb() {
  if (cached.conn) return cached.conn;
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI env set nahi hai — .env.local check karein');
  if (!cached.promise) {
    cached.promise = mongoose.connect(uri, { bufferCommands: false }).then((m) => m);
  }
  cached.conn = await cached.promise;
  return cached.conn;
}
