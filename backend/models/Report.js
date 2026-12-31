import mongoose from 'mongoose';
import { REPORT_REASONS, REPORT_STATUSES } from '../utils/constants.js';

const { Schema, model } = mongoose;

/**
 * A community report against a post. Reports are triaged in order; hiding the
 * post is automatic (see reportController) while deletions and suspensions are
 * admin decisions from the moderation queue.
 */
const reportSchema = new Schema(
  {
    reporter: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },

    /** Only posts are reportable today - comments can be added later. */
    targetType: { type: String, enum: ['Post'], default: 'Post' },
    post: { type: Schema.Types.ObjectId, ref: 'Post', required: true, index: true },

    reason: { type: String, enum: REPORT_REASONS, required: true },
    /** Free-text detail (optional, capped). */
    details: { type: String, trim: true, maxlength: 500, default: '' },

    status: { type: String, enum: REPORT_STATUSES, default: 'pending', index: true },
    /** Owner/moderator who resolved it. */
    resolvedBy: { type: Schema.Types.ObjectId, ref: 'Owner', default: null },
    resolvedAt: { type: Date, default: null },
    /** admin note recorded at resolution. */
    resolutionNote: { type: String, trim: true, maxlength: 500, default: '' },

    /** Snapshot so the queue shows the offending content even after edits. */
    postAuthor: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    contentPreview: { type: String, maxlength: 300, default: '' },
  },
  { timestamps: true }
);

// One report per user per post - spam-clicking report adds nothing.
reportSchema.index({ reporter: 1, post: 1 }, { unique: true });
reportSchema.index({ status: 1, createdAt: -1 });

const Report = model('Report', reportSchema);
export default Report;
