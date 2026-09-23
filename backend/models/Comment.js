import mongoose from 'mongoose';

const { Schema, model } = mongoose;

const commentSchema = new Schema(
  {
    post: { type: Schema.Types.ObjectId, ref: 'Post', required: true, index: true },
    author: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    content: {
      type: String,
      required: [true, 'Comment cannot be empty'],
      trim: true,
      maxlength: 1000,
    },
    /** One level of threading: null = top-level, otherwise the parent comment. */
    parent: { type: Schema.Types.ObjectId, ref: 'Comment', default: null },
    counts: {
      likes: { type: Number, default: 0, min: 0 },
      replies: { type: Number, default: 0, min: 0 },
    },
    isEdited: { type: Boolean, default: false },
    editedAt: { type: Date, default: null },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

commentSchema.index({ post: 1, parent: 1, createdAt: 1 });
commentSchema.index({ author: 1, createdAt: -1 });

const Comment = model('Comment', commentSchema);
export default Comment;
