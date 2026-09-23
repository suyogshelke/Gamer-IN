import mongoose from 'mongoose';
import { COMMUNITY_ROLES } from '../utils/constants.js';

const { Schema, model } = mongoose;

const communityMemberSchema = new Schema(
  {
    community: { type: Schema.Types.ObjectId, ref: 'Community', required: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: COMMUNITY_ROLES, default: 'member' },
  },
  { timestamps: { createdAt: 'joinedAt', updatedAt: true } }
);

// A user can only be in a community once.
communityMemberSchema.index({ community: 1, user: 1 }, { unique: true });
communityMemberSchema.index({ user: 1, joinedAt: -1 });
communityMemberSchema.index({ community: 1, joinedAt: -1 });

const CommunityMember = model('CommunityMember', communityMemberSchema);
export default CommunityMember;
