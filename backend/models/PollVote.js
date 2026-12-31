import mongoose from 'mongoose';

const { Schema, model } = mongoose;

/** Ensures one user can cast at most one vote per poll via unique compound index. */
const pollVoteSchema = new Schema(
  {
    post: { type: Schema.Types.ObjectId, ref: 'Post', required: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    optionIndex: { type: Number, required: true, min: 0, max: 3 },
  },
  { timestamps: true }
);

pollVoteSchema.index({ post: 1, user: 1 }, { unique: true });

const PollVote = model('PollVote', pollVoteSchema);
export default PollVote;
