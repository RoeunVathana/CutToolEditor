import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import aiRoutes from './routes/aiRoutes';
import projectRoutes from './routes/projectRoutes';
import adminRoutes from './routes/adminRoutes';
import assetRoutes from './routes/assetRoutes';
import songRoutes from './routes/songRoutes';
import templateRoutes from './routes/templateRoutes';
import mcpRoutes from './routes/mcpRoutes';
import khmerDramaRoutes from './routes/khmerDramaRoutes';
import mediaRoutes, { getMediaUploadDir } from './routes/mediaRoutes';
import { getDramaExportsDir, getDramaScenesDir, getDramaTtsDir, pruneStaleDramaArtifacts } from './services/khmerDramaService';
import { getDramaProjectsDir } from './services/khmerDramaPipelineService';
import { getAudioUploadDir } from './data/starterSongs';
import { isGeminiConfigured } from './services/geminiService';
import { getDbStatus, initDatabase } from './db/postgres';
import { errorHandler } from './middleware/errorHandler';

const app = express();
const PORT = process.env.PORT || 5000;
const FRONTEND_ORIGIN =
  process.env.FRONTEND_URL || process.env.FRONTEND_ORIGIN || 'http://localhost:5173';

app.use(
  cors({
    origin: FRONTEND_ORIGIN,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-File-Name'],
  })
);
app.use(express.json({ limit: '32mb' }));
app.use('/uploads/audio', express.static(getAudioUploadDir()));
app.use('/uploads/drama-tts', express.static(getDramaTtsDir()));
app.use(
  '/uploads/drama-exports',
  (req, res, next) => {
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    if (req.query.download === '1') {
      const fileName = decodeURIComponent(req.path.split('/').pop() || 'khmer-drama-export.mp4').replace(
        /[^a-zA-Z0-9._-]+/g,
        '_'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    }
    next();
  },
  express.static(getDramaExportsDir())
);
app.use('/uploads/drama-scenes', express.static(getDramaScenesDir()));
app.use(
  '/uploads/drama-projects',
  (req, res, next) => {
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    if (req.query.download === '1') {
      const fileName = decodeURIComponent(req.path.split('/').pop() || 'final.mp4').replace(
        /[^a-zA-Z0-9._-]+/g,
        '_'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    }
    next();
  },
  express.static(getDramaProjectsDir())
);
app.use(
  '/uploads/media',
  express.static(getMediaUploadDir(), {
    setHeaders: (res) => {
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    },
  })
);

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    geminiConfigured: isGeminiConfigured,
    database: getDbStatus(),
    message: 'Creative Studio Gemini API is running',
  });
});

app.use('/api/ai', aiRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/assets', assetRoutes);
app.use('/api/songs', songRoutes);
app.use('/api/templates', templateRoutes);
app.use('/api/mcp', mcpRoutes);
app.use('/api/drama', khmerDramaRoutes);
app.use('/api/media', mediaRoutes);
app.use(errorHandler);

void initDatabase().finally(() => {
  const pruned = pruneStaleDramaArtifacts();
  if (pruned.removedCount > 0) {
    console.log(`[Studio Janitor] Cleaned ${pruned.removedCount} stale artifact(s) (${pruned.freedMb} MB freed)`);
  }
  const janitorTimer = setInterval(() => {
    pruneStaleDramaArtifacts();
  }, 30 * 60 * 1000);
  janitorTimer.unref();
  const server = app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
  server.requestTimeout = 1800000;
  server.headersTimeout = 1810000;
});
