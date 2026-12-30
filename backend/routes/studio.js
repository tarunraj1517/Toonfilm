const express = require('express');
const router = express.Router();
const Project = require('../models/Project');
const { generateTenStoryIdeas, generateSceneJsonScript, applySceneEditCommand } = require('../services/geminiService');
const { checkAndReserveDailyJob, refundDailyJob } = require('../middleware/jobLimit');
const { synthesizeSpeechBase64 } = require('../services/ttsService');
const {
  startOmniVideoGeneration,
  pollOmniInteraction,
  getCachedOrFetchVideo
} = require('../services/omniVideoService');

router.post('/ideas', async (req, res) => {
  try {
    const data = await generateTenStoryIdeas(req.body.genre || 'Horror');
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/script', async (req, res) => {
  try {
    const { title, genre, duration, language, format, style, userId = 'tarun@toonfilm.in' } = req.body;
    const data = await generateSceneJsonScript({ title, genre, duration, language, format });
    const project = await Project.create({ userId, title, genre, duration, language, format, style, scenes: data.scenes, status: 'draft' });
    res.json({ project });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/tts', async (req, res) => {
  try {
    const { text, voice, charId, charName } = req.body;
    const audio = await synthesizeSpeechBase64(text, voice, charId, charName);
    res.json(audio);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/edit-scene', async (req, res) => {
  try {
    const { projectId, command } = req.body;
    const project = await Project.findById(projectId);
    if (!project) return res.status(404).json({ error: 'Project not found' });
    const result = await applySceneEditCommand(project.scenes, command);
    project.scenes = result.scenes;
    await project.save();
    res.json({ affectedScenes: result.affectedScenes, summary: result.summary, scenes: project.scenes });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/render', async (req, res) => {
  const {
    projectId,
    userId = 'tarun@toonfilm.in',
    renderMode = 'fast_3d',
    durationSec = 10,
    resolution = '720p'
  } = req.body;

  const reservation = await checkAndReserveDailyJob(userId);
  if (!reservation.ok) return res.status(403).json({ error: reservation.reason });

  try {
    const project = await Project.findById(projectId);
    if (!project) {
      await refundDailyJob(userId);
      return res.status(404).json({ error: 'Project not found' });
    }

    // Mode 1: Cinema AI (Gemini Omni 1.2 Flash via Interactions API)
    if (renderMode === 'cinema_ai') {
      const started = await startOmniVideoGeneration({
        project,
        durationSec,
        resolution,
        aspectRatio: project.format
      });

      project.status = started.status === 'completed' ? 'rendered' : 'rendering';
      if (started.videoUrl) {
        project.mp4Url = started.videoUrl;
      }
      project.expiresAt = new Date(Date.now() + 48 * 3600 * 1000);
      await project.save();

      return res.json({
        mode: 'cinema_ai',
        model: started.model,
        interactionId: started.interactionId,
        status: started.status,
        videoUrl: started.videoUrl,
        expiresAt: project.expiresAt,
        jobsRemaining: reservation.remaining
      });
    }

    // Mode 2: Instant 3D (₹0 Browser Three.js + Gemini Hindi Voices)
    const sceneAudios = await Promise.all(
      (project.scenes || []).map(async (sc) => {
        const ch = (sc.characters && sc.characters[0]) || {};
        const audio = await synthesizeSpeechBase64(ch.dialogue || 'Scene ready', ch.voice || '', ch.id || '', ch.name || '');
        return { scene: sc.scene, ...audio };
      })
    );

    project.status = 'rendered';
    project.expiresAt = new Date(Date.now() + 48 * 3600 * 1000);
    await project.save();

    res.json({
      mode: 'browser_render',
      sceneAudios,
      expiresAt: project.expiresAt,
      jobsRemaining: reservation.remaining
    });
  } catch (err) {
    await refundDailyJob(userId);
    res.status(err.httpStatus && err.httpStatus >= 400 && err.httpStatus < 500 ? err.httpStatus : 500).json({
      error: err.message || 'Render failed. Daily job refunded automatically.',
      code: err.code || 'RENDER_FAILED',
      detail: err.detail || err.message
    });
  }
});

// Poll async Gemini Omni 1.2 Flash generation job
router.get('/omni-status/:interactionId', async (req, res) => {
  try {
    const result = await pollOmniInteraction(req.params.interactionId);
    res.json(result);
  } catch (err) {
    res.status(500).json({ status: 'failed', error: err.message });
  }
});

// Multi-turn Cinema AI Video Edit / Extension via previous_interaction_id
router.post('/omni-edit', async (req, res) => {
  try {
    const { previousInteractionId, command, format = '9:16', resolution = '720p', durationSec = 10 } = req.body;
    if (!previousInteractionId || !command) {
      return res.status(400).json({ error: 'previousInteractionId aur command dono zaroori hain.' });
    }
    const started = await startOmniVideoGeneration({
      project: { format },
      durationSec,
      resolution,
      aspectRatio: format,
      previousInteractionId,
      editInstruction: command
    });
    res.json({
      mode: 'cinema_ai',
      model: started.model,
      interactionId: started.interactionId,
      status: started.status,
      videoUrl: started.videoUrl
    });
  } catch (err) {
    res.status(err.httpStatus && err.httpStatus >= 400 && err.httpStatus < 500 ? err.httpStatus : 500).json({
      error: err.message,
      code: err.code || 'OMNI_EDIT_FAILED',
      detail: err.detail || err.message
    });
  }
});

// Stream generated MP4 with HTTP Range support (keeps GEMINI_API_KEY private on server)
router.get('/omni-video/:interactionId', async (req, res) => {
  try {
    const entry = await getCachedOrFetchVideo(req.params.interactionId);
    if (!entry || !entry.buffer) {
      return res.status(404).json({ error: 'Video cache mein nahi mila ya expire ho gaya.' });
    }

    const buf = entry.buffer;
    const total = buf.length;
    const range = req.headers.range;

    res.setHeader('Content-Type', entry.mimeType || 'video/mp4');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.setHeader('Content-Disposition', 'inline; filename="toonfilm-cinema.mp4"');

    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : total - 1;
      if (isNaN(start) || start >= total || end >= total || start > end) {
        res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
        return;
      }
      const chunk = buf.subarray(start, end + 1);
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
      res.setHeader('Content-Length', chunk.length);
      return res.end(chunk);
    }

    res.setHeader('Content-Length', total);
    res.end(buf);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/download/:projectId', async (req, res) => {
  try {
    const project = await Project.findById(req.params.projectId);
    if (!project) return res.status(404).json({ error: 'Project not found' });
    if (!project.firstDownloadedAt) {
      project.firstDownloadedAt = new Date();
      project.expiresAt = new Date(Date.now() + 24 * 3600 * 1000);
      await project.save();
    }
    res.json({ mp4Url: project.mp4Url, expiresAt: project.expiresAt });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
