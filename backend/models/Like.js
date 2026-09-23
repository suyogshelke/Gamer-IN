import mongoose from 'mongoose';

const { Schema, model } = mongoose;

/**
 * Likes live in their own collection rather than as an array on the post.
 * An array would cap out on document size for a viral post and makes
 * "did *I* like this?" an expensive scan. A separate collection with a unique
 * compound index makes double-liking impossible at the database level.
 */
const likeSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    targetType: { type: String, enum: ['Post', 'Comment'], required: true },
    target: { type: Schema.Types.ObjectId, required: true, refPath: 'targetType' },
  },
  { timestamps: true }
);

likeSchema.index({ user: 1, targetType: 1, target: 1 }, { unique: true });
likeSchema.index({ targetType: 1, target: 1, createdAt: -1 });

const Like = model('Like', likeSchema);
export default Like;
