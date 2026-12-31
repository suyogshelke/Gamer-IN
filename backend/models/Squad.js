import mongoose from 'mongoose';

const { Schema, model } = mongoose;

const squadSchema = new Schema(
  {
    creator: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    game: { type: Schema.Types.ObjectId, ref: 'Game', required: true },
    platform: { type: String, required: true },
    description: { type: String, trim: true, maxlength: 500, required: true },
    micRequired: { type: Boolean, default: false },
    maxPlayers: { type: Number, required: true, min: 2, max: 16 },
    currentPlayers: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    status: { type: String, enum: ['open', 'full', 'closed'], default: 'open' },
  },
  { timestamps: true }
);

const Squad = model('Squad', squadSchema);
export default Squad;
