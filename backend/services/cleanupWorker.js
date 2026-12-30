const cron = require('node-cron');
const Project = require('../models/Project');

function startCleanupWorker() {
  // Runs every 30 minutes to clear expired MP4 links (24h post-download or 48h post-render)
  cron.schedule('*/30 * * * *', async () => {
    try {
      const now = new Date();
      const expired = await Project.find({ mp4Url: { $ne: null }, expiresAt: { $lte: now } });
      for (const proj of expired) {
        // Note: Call Cloudflare R2 DeleteObject here in production using proj.r2ObjectKey
        proj.mp4Url = null;
        proj.r2ObjectKey = null;
        proj.status = 'draft';
        await proj.save();
        console.log('[Cleanup] Expired video cleared, project kept safe:', proj._id.toString());
      }
    } catch (err) {
      console.error('[Cleanup] Worker error:', err.message);
    }
  });
}

module.exports = { startCleanupWorker };
