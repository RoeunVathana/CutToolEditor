import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Router, type Request, type Response } from 'express';

const router = Router();

const MAX_MEDIA_BYTES = 500 * 1024 * 1024; // 500 MB max local studio video/audio/image

const ALLOWED_EXT_BY_MIME: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'video/x-matroska': 'mkv',
  'video/ogg': 'ogv',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/mp4': 'm4a',
  'audio/ogg': 'ogg',
  'audio/webm': 'webm',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

const ALLOWED_EXTENSIONS = new Set([
  'mp4',
  'webm',
  'mov',
  'mkv',
  'm4v',
  'mp3',
  'wav',
  'm4a',
  'ogg',
  'png',
  'jpg',
  'jpeg',
  'webp',
  'gif',
]);

export function getMediaUploadDir(): string {
  const dir = path.resolve(process.cwd(), 'uploads', 'media');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function resolveSafeExtension(rawMime: string, rawFileName: string): string | null {
  const cleanMime = rawMime.split(';')[0]?.trim().toLowerCase() || '';
  if (ALLOWED_EXT_BY_MIME[cleanMime]) {
    return ALLOWED_EXT_BY_MIME[cleanMime];
  }
  const match = rawFileName.toLowerCase().match(/\.([a-z0-9]{2,5})$/);
  const ext = match?.[1] || '';
  if (ALLOWED_EXTENSIONS.has(ext)) {
    return ext === 'jpeg' ? 'jpg' : ext;
  }
  return null;
}

/**
 * POST /api/media/upload
 * Streams raw binary video/audio/image directly to backend/uploads/media/
 * so imported videos survive browser refresh (F5) with instant HTTP 206 Range seeking.
 */
router.post('/upload', (req: Request, res: Response) => {
  const rawNameHeader = req.headers['x-file-name'];
  const rawFileName =
    typeof rawNameHeader === 'string'
      ? decodeURIComponent(rawNameHeader).replace(/[/\\]/g, '_')
      : 'studio-media';
  const rawMime = String(req.headers['content-type'] || 'application/octet-stream');

  const safeExt = resolveSafeExtension(rawMime, rawFileName);
  if (!safeExt) {
    res.status(400).json({
      error: {
        code: 'UNSUPPORTED_MEDIA_TYPE',
        message: 'Unsupported file format. Please upload MP4, MOV, WebM, MP3, WAV, PNG, JPG, or WEBP.',
      },
    });
    return;
  }

  const mediaId = `med-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
  const storedFileName = `${mediaId}.${safeExt}`;
  const fullPath = path.join(getMediaUploadDir(), storedFileName);

  const writeStream = fs.createWriteStream(fullPath);
  let totalBytes = 0;
  let aborted = false;

  const cleanup = () => {
    try {
      if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
    } catch {
      // ignore cleanup error
    }
  };

  req.on('data', (chunk: Buffer) => {
    if (aborted) return;
    totalBytes += chunk.length;
    if (totalBytes > MAX_MEDIA_BYTES) {
      aborted = true;
      writeStream.destroy();
      cleanup();
      res.status(413).json({
        error: {
          code: 'FILE_TOO_LARGE',
          message: 'File exceeds the 500 MB local studio media limit.',
        },
      });
      req.resume();
    }
  });

  req.on('error', () => {
    if (aborted) return;
    aborted = true;
    writeStream.destroy();
    cleanup();
    if (!res.headersSent) {
      res.status(500).json({
        error: {
          code: 'UPLOAD_STREAM_ERROR',
          message: 'Media upload stream was interrupted. Please try again.',
        },
      });
    }
  });

  writeStream.on('error', () => {
    if (aborted) return;
    aborted = true;
    cleanup();
    if (!res.headersSent) {
      res.status(500).json({
        error: {
          code: 'STORAGE_WRITE_ERROR',
          message: 'Could not write media file to local studio storage.',
        },
      });
    }
  });

  writeStream.on('finish', () => {
    if (aborted) return;
    if (totalBytes === 0) {
      cleanup();
      res.status(400).json({
        error: {
          code: 'EMPTY_FILE',
          message: 'Uploaded media file is empty.',
        },
      });
      return;
    }
    res.status(201).json({
      data: {
        mediaId,
        fileName: rawFileName,
        storedFileName,
        mimeType: rawMime.split(';')[0]?.trim() || 'application/octet-stream',
        sizeBytes: totalBytes,
        url: `/uploads/media/${storedFileName}`,
      },
      message: 'Media uploaded and saved permanently.',
    });
  });

  req.pipe(writeStream);
});

export default router;
