import 'dotenv/config';

import { randomUUID } from 'node:crypto';
import { ConfigService } from '@nestjs/config';

import { CosService } from '../src/media/cos.service';

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);
const requiredKeys = ['TENCENT_CLOUD_SECRET_ID', 'TENCENT_CLOUD_SECRET_KEY', 'COS_REGION'] as const;

async function main(): Promise<void> {
  const missing: string[] = requiredKeys.filter((key) => !process.env[key]);
  if (!process.env.COS_PRIVATE_BUCKET && !process.env.COS_BUCKET) {
    missing.push('COS_PRIVATE_BUCKET or COS_BUCKET');
  }
  if (missing.length > 0) {
    throw new Error(
      `COS integration test requires local environment variables: ${missing.join(', ')}`,
    );
  }

  const configService = {
    get: <T>(key: string): T | undefined => process.env[key] as T | undefined,
  } as ConfigService;
  const cosService = new CosService(configService);
  const key = `temp/integration/${randomUUID()}.png`;
  const uploadUrl = cosService.createSignedUploadUrl(key, 300);

  try {
    const upload = await fetch(uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'image/png' },
      body: png,
    });
    if (!upload.ok) {
      throw new Error(`COS signed PUT failed with HTTP ${upload.status}`);
    }

    const head = await cosService.headObject(key);
    if (head.contentLength !== png.length || head.contentType !== 'image/png') {
      throw new Error('COS object metadata verification failed');
    }
    const downloaded = await cosService.downloadObject(key);
    if (!downloaded.equals(png)) {
      throw new Error('COS downloaded object does not match the uploaded image');
    }
    const readUrl = cosService.createSignedReadUrl(key, 300);
    const read = await fetch(readUrl);
    if (!read.ok) {
      throw new Error(`COS signed GET failed with HTTP ${read.status}`);
    }
    process.stdout.write('COS integration PASS: signed PUT, HEAD, GET, and cleanup verified.\n');
  } finally {
    await cosService.deleteObject(key).catch(() => undefined);
  }
}

void main();
