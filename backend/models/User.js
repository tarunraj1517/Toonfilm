const mongoose = require('mongoose');

const PLAN_LIMITS = {
  free: { jobsLimit: 0, maxDurationSec: 0 },
  starter: { jobsLimit: 2, maxDurationSec: 105 },
  creator: { jobsLimit: 3, maxDurationSec: 540 },
  studio: { jobsLimit: 5, maxDurationSec: 900 }
};

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  plan: { type: String, enum: ['free', 'starter', 'creator', 'studio'], default: 'creator' },
  jobsUsedToday: { type: Number, default: 0 },
  lastResetDateIST: { type: String, default: '' }
}, { timestamps: true });

userSchema.statics.PLAN_LIMITS = PLAN_LIMITS;

module.exports = mongoose.model('User', userSchema);
