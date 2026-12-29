import { Directory, File, Paths } from 'expo-file-system';

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

export function calculateSavedPercent(originalBytes: number, outputBytes: number): number {
  if (originalBytes <= 0) return 0;
  const pct = ((originalBytes - outputBytes) / originalBytes) * 100;
  return Math.round(pct);
}

export function getOutputsDirectory(): Directory {
  const dir = new Directory(Paths.document, 'quicksize_outputs');
  if (!dir.exists) {
    dir.create({ idempotent: true, intermediates: true });
  }
  return dir;
}

export function getFileSize(uri: string): number {
  try {
    const file = new File(uri);
    if (!file.exists) return 0;
    if (file.size > 0) return file.size;
    const info = file.info();
    return info.size ?? 0;
  } catch {
    return 0;
  }
}

let outputFileCounter = 0;

export function buildOutputFileName(prefix: string, extension: 'jpg' | 'pdf'): string {
  const now = new Date();
  const pad = (n: number, len = 2) => String(n).padStart(len, '0');
  outputFileCounter = (outputFileCounter + 1) % 1000;
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}_${pad(now.getMilliseconds(), 3)}_${pad(outputFileCounter, 3)}`;
  return `${prefix}_${stamp}.${extension}`;
}

export function ensureFileExtension(name: string, extension: 'jpg' | 'pdf'): string {
  const sanitized = name
    .trim()
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\.+$/, '');
  const base = sanitized || `output_${Date.now()}`;
  const lowerExt = `.${extension.toLowerCase()}`;
  if (base.toLowerCase().endsWith(lowerExt)) {
    return base;
  }
  return `${base}${lowerExt}`;
}

export function buildNumberedFileName(directory: Directory, fileName: string): string {
  const dotIdx = fileName.lastIndexOf('.');
  const base = dotIdx > 0 ? fileName.slice(0, dotIdx) : fileName;
  const ext = dotIdx > 0 ? fileName.slice(dotIdx) : '';

  let index = 1;
  while (index < 10000) {
    const candidate = `${base} (${index})${ext}`;
    if (!new File(directory, candidate).exists) {
      return candidate;
    }
    index += 1;
  }
  return `${base}_${Date.now()}${ext}`;
}

export function safeDeleteFile(uri: string): void {
  try {
    const file = new File(uri);
    if (file.exists) {
      file.delete();
    }
  } catch {
    // Ignore cleanup errors on temp files
  }
}
