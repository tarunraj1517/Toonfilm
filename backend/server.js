require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const studioRoutes = require('./routes/studio');
const projectRoutes = require('./routes/projects');
const { startCleanupWorker } = require('./services/cleanupWorker');

const app = express();
app.use(cors({ origin: process.env.FRONTEND_URL || '*' }));
app.use(express.json({ limit: '5mb' }));

app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'toonfilm-backend' }));
app.use('/api', studioRoutes);
app.use('/api/projects', projectRoutes);

const PORT = process.env.PORT || 4000;
mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/toonfilm')
  .then(() => {
    console.log('MongoDB connected');
    startCleanupWorker();
    app.listen(PORT, () => console.log(`ToonFilm Backend running on port ${PORT}`));
  })
  .catch((err) => {
    console.error('MongoDB connection failed:', err.message);
    process.exit(1);
  });
