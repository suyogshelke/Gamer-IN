import mongoose from 'mongoose';
import env from './env.js';

/**
 * Connect to MongoDB. Works with a local mongod or with Atlas - the only
 * difference is the MONGO_URI in backend/.env.
 */
export async function connectDB() {
  mongoose.set('strictQuery', true);

  try {
    const conn = await mongoose.connect(env.mongoUri, {
      serverSelectionTimeoutMS: 10000,
    });
    const { host, name } = conn.connection;
    console.log(`[GameRIN] MongoDB connected -> ${host}/${name}`);
    return conn;
  } catch (err) {
    console.error('[GameRIN] MongoDB connection failed:', err.message);
    console.error(
      '           Is MongoDB running? For a local install the default URI is\n' +
      '           mongodb://127.0.0.1:27017/gamerin'
    );
    process.exit(1);
  }
}

mongoose.connection.on('disconnected', () => {
  console.warn('[GameRIN] MongoDB disconnected');
});

export default connectDB;
