import mongoose from 'mongoose';

const { Schema, model } = mongoose;

const followSchema = new Schema(
  {
    /** The user doing the following. */
    follower: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    /** The user being followed. */
    following: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

// Can't follow the same person twice.
followSchema.index({ follower: 1, following: 1 }, { unique: true });
// "Who follows X, newest first" and "who does X follow, newest first".
followSchema.index({ following: 1, createdAt: -1 });
followSchema.index({ follower: 1, createdAt: -1 });

followSchema.pre('validate', function (next) {
  if (String(this.follower) === String(this.following)) {
    return next(new Error('You cannot follow yourself'));
  }
  next();
});

const Follow = model('Follow', followSchema);
export default Follow;
