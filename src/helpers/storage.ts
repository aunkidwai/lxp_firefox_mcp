import { promises as fs } from 'fs';
import path from 'path';

const DEFAULT_OUTPUT_DIR = process.env.OUTPUT_DIR || path.join(process.cwd(), 'output');

function getOutputDir(): string {
  return DEFAULT_OUTPUT_DIR;
}

export async function ensureDir(dirPath: string): Promise<void> {
  await fs.mkdir(dirPath, { recursive: true });
}

export async function saveTranscript(
  content: string,
  filename: string,
  format: 'md' | 'txt' | 'json' = 'md'
): Promise<string> {
  const dir = path.join(getOutputDir(), 'transcripts');
  await ensureDir(dir);

  const sanitized = filename.replace(/[^a-zA-Z0-9_\-. ]/g, '_');
  const ext = format === 'json' ? '.json' : format === 'txt' ? '.txt' : '.md';
  const filePath = path.join(dir, `${sanitized}${ext}`);

  if (format === 'json') {
    await fs.writeFile(filePath, JSON.stringify({ transcript: content, savedAt: new Date().toISOString() }, null, 2));
  } else if (format === 'md') {
    await fs.writeFile(filePath, `# Transcript: ${filename}\n\n${content}\n`);
  } else {
    await fs.writeFile(filePath, content);
  }

  return filePath;
}

export async function saveResource(
  buffer: Buffer,
  filename: string,
  className?: string
): Promise<string> {
  const subDir = className ? className.replace(/[^a-zA-Z0-9_\-. ]/g, '_') : '';
  const dir = path.join(getOutputDir(), 'resources', subDir);
  await ensureDir(dir);

  const sanitized = filename.replace(/[^a-zA-Z0-9_\-. ]/g, '_');
  const filePath = path.join(dir, sanitized);
  await fs.writeFile(filePath, buffer);
  return filePath;
}

export async function saveScreenshot(buffer: Buffer, filename?: string): Promise<string> {
  const dir = path.join(getOutputDir(), 'screenshots');
  await ensureDir(dir);
  const name = filename || `screenshot-${Date.now()}.png`;
  const filePath = path.join(dir, name);
  await fs.writeFile(filePath, buffer);
  return filePath;
}

export async function saveErrorScreenshot(buffer: Buffer): Promise<string> {
  const dir = path.join(getOutputDir(), 'errors');
  await ensureDir(dir);
  const filePath = path.join(dir, `error-${Date.now()}.png`);
  await fs.writeFile(filePath, buffer);
  return filePath;
}

export async function saveManifest(data: object, filename: string = 'index.json'): Promise<string> {
  const dir = getOutputDir();
  await ensureDir(dir);
  const filePath = path.join(dir, filename);
  await fs.writeFile(filePath, JSON.stringify(data, null, 2));
  return filePath;
}
