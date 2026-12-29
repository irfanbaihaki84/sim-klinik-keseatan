import fs from 'node:fs';
import path from 'node:path';
import { Client as MinioClient } from 'minio';
import { config } from '../config.js';

const LOCAL_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');
let minioClient = null;
let minioReady = false;

export async function initStorage() {
  fs.mkdirSync(LOCAL_UPLOAD_DIR, { recursive: true });

  if (!config.minio.enabled) {
    console.log('[STORAGE] MinIO dinonaktifkan; menggunakan penyimpanan lokal.');
    return;
  }

  try {
    minioClient = new MinioClient({
      endPoint: config.minio.endPoint,
      port: config.minio.port,
      useSSL: config.minio.useSSL,
      accessKey: config.minio.accessKey,
      secretKey: config.minio.secretKey,
    });
    const exists = await minioClient.bucketExists(config.minio.bucket);
    if (!exists) {
      await minioClient.makeBucket(config.minio.bucket, 'us-east-1');
    }
    minioReady = true;
    console.log(`[STORAGE] MinIO siap (bucket: ${config.minio.bucket})`);
  } catch (err) {
    minioReady = false;
    console.warn(`[STORAGE] MinIO belum tersedia (${err.message}); fallback ke folder lokal.`);
  }
}

function parseDataUrl(dataUrl) {
  const match = String(dataUrl || '').match(/^data:([^;]+);(base64|charset=utf-8),(.*)$/s);
  if (!match) return null;
  const [, mimeType, encoding, payload] = match;
  if (encoding === 'base64') {
    return { mimeType, buffer: Buffer.from(payload, 'base64') };
  }
  return { mimeType, buffer: Buffer.from(decodeURIComponent(payload), 'utf8') };
}

export async function uploadRadiologyDataUrl(objectKey, dataUrl, fallbackMime = 'image/png') {
  const parsed = parseDataUrl(dataUrl);
  if (!parsed) {
    throw new Error('Format file citra tidak valid.');
  }
  const contentType = parsed.mimeType || fallbackMime;

  if (minioReady && minioClient) {
    await minioClient.putObject(config.minio.bucket, objectKey, parsed.buffer, parsed.buffer.length, {
      'Content-Type': contentType,
    });
    return { storageKey: `minio://${config.minio.bucket}/${objectKey}`, contentType };
  }

  const safeName = objectKey.replace(/[^a-zA-Z0-9._-]/g, '_');
  const fullPath = path.join(LOCAL_UPLOAD_DIR, safeName);
  fs.writeFileSync(fullPath, parsed.buffer);
  return { storageKey: `local://${safeName}`, contentType };
}

export async function getRadiologyObjectStream(storageKey) {
  if (!storageKey) return null;

  if (storageKey.startsWith('minio://') && minioReady && minioClient) {
    const withoutPrefix = storageKey.replace(/^minio:\/\//, '');
    const slashIdx = withoutPrefix.indexOf('/');
    const bucket = withoutPrefix.slice(0, slashIdx);
    const objectName = withoutPrefix.slice(slashIdx + 1);
    return minioClient.getObject(bucket, objectName);
  }

  if (storageKey.startsWith('local://')) {
    const fileName = storageKey.replace(/^local:\/\//, '');
    const fullPath = path.join(LOCAL_UPLOAD_DIR, fileName);
    if (fs.existsSync(fullPath)) {
      return fs.createReadStream(fullPath);
    }
  }

  return null;
}
