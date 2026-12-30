const mongoose = require('mongoose');

const projectSchema = new mongoose.Schema({
  userId: { type: String, required: true, index: true },
  title: { type: String, required: true },
  genre: { type: String, default: 'Horror' },
  duration: { type: String, default: '1 min' },
  language: { type: String, default: 'Hindi' },
  format: { type: String, default: '16:9' },
  style: { type: String, default: '3D Cartoon' },
  scenes: { type: Array, default: [] },
  status: { type: String, enum: ['draft', 'rendering', 'rendered', 'failed'], default: 'draft' },
  mp4Url: { type: String, default: null },
  r2ObjectKey: { type: String, default: null },
  firstDownloadedAt: { type: Date, default: null },
  expiresAt: { type: Date, default: null }
}, { timestamps: true });

module.exports = mongoose.model('Project', projectSchema);
