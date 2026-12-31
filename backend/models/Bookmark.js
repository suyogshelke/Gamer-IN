import mongoose from 'mongoose';

const { Schema, model } = mongoose;

/**
 * A saved post. Same shape philosophy as Like: a join collection with a unique
 * compound index so saving twice is impossible at the database level, rather
 * than trusting an array on the user document.
 */
const bookmarkSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    post: { type: Schema.Types.ObjectId, ref: 'Post', required: true },
  },
  { timestamps: true }
);

bookmarkSchema.index({ user: 1, post: 1 }, { unique: true });
// "My saved list, newest first".
bookmarkSchema.index({ user: 1, createdAt: -1 });

const Bookmark = model('Bookmark', bookmarkSchema);
export default Bookmark;
