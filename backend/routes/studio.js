const express = require('express');
const router = express.Router();
const Project = require('../models/Project');
const { generateTenStoryIdeas, generateSceneJsonScript, applySceneEditCommand } = require('../services/geminiService');
const { checkAndReserveDailyJob, refundDailyJob } = require('../middleware/jobLimit');
const { synthesizeSpeechBase64 } = require('../services/ttsService');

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
    const { text, voice } = req.body;
    const audio = await synthesizeSpeechBase64(text, voice);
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
  const { projectId, userId = 'tarun@toonfilm.in' } = req.body;
  const reservation = await checkAndReserveDailyJob(userId);
  if (!reservation.ok) return res.status(403).json({ error: reservation.reason });

  try {
    const project = await Project.findById(projectId);
    if (!project) {
      await refundDailyJob(userId);
      return res.status(404).json({ error: 'Project not found' });
    }

    const workerUrl = process.env.RENDER_WORKER_URL;
    if (workerUrl) {
      project.status = 'rendering';
      await project.save();
      const workerRes = await fetch(`${workerUrl}/render`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-worker-secret': process.env.WORKER_SECRET || '' },
        body: JSON.stringify({ projectId: project._id.toString(), format: project.format, scenes: project.scenes })
      });
      if (!workerRes.ok) throw new Error('Render worker failed with status ' + workerRes.status);
      const workerData = await workerRes.json();
      project.status = 'rendered';
      project.mp4Url = workerData.mp4Url;
      project.r2ObjectKey = workerData.objectKey || null;
      project.expiresAt = new Date(Date.now() + 48 * 3600 * 1000);
      await project.save();
      return res.json({ mode: 'cloud_worker', mp4Url: project.mp4Url, expiresAt: project.expiresAt, jobsRemaining: reservation.remaining });
    }

    // Zero-cost Hybrid Mode: Synthesize real Hindi voices on Render, record Three.js 3D video in browser
    const sceneAudios = await Promise.all(
      (project.scenes || []).map(async (sc) => {
        const ch = (sc.characters && sc.characters[0]) || {};
        const voice = ch.voice || (ch.id === 'riya' ? 'hi-IN-SwaraNeural' : 'hi-IN-MadhurNeural');
        const audio = await synthesizeSpeechBase64(ch.dialogue || 'Scene ready', voice);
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
    res.status(500).json({ error: 'Render failed. Daily job refunded automatically.', detail: err.message });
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
