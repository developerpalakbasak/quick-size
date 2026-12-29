import { File, Paths } from 'expo-file-system';

export type RecentFileType = 'image';
export type RecentToolKind = 'compress' | 'resize';

export interface RecentFileEntry {
  id: string;
  name: string;
  type: RecentFileType;
  tool: RecentToolKind;
  originalSize: number;
  outputSize: number;
  uri: string;
  timestamp: number;
}

const MAX_RECENT_FILES = 10;

function getRecentStoreFile(): File {
  return new File(Paths.document, 'quicksize_recent_files.json');
}

export async function getRecentFiles(): Promise<RecentFileEntry[]> {
  try {
    const file = getRecentStoreFile();
    if (!file.exists) return [];
    const raw = await file.text();
    if (!raw.trim()) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RecentFileEntry =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as RecentFileEntry).id === 'string' &&
        typeof (item as RecentFileEntry).uri === 'string' &&
        typeof (item as RecentFileEntry).name === 'string'
    );
  } catch {
    return [];
  }
}

async function saveRecentFiles(entries: RecentFileEntry[]): Promise<void> {
  const file = getRecentStoreFile();
  await file.write(JSON.stringify(entries.slice(0, MAX_RECENT_FILES)));
}

export async function addRecentFile(
  entry: Omit<RecentFileEntry, 'id' | 'timestamp'>
): Promise<RecentFileEntry> {
  const existing = await getRecentFiles();
  const created: RecentFileEntry = {
    ...entry,
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    timestamp: Date.now(),
  };
  const deduped = existing.filter((item) => item.uri !== entry.uri);
  await saveRecentFiles([created, ...deduped]);
  return created;
}

export async function removeRecentFile(id: string): Promise<RecentFileEntry[]> {
  const existing = await getRecentFiles();
  const next = existing.filter((item) => item.id !== id);
  await saveRecentFiles(next);
  return next;
}

export async function clearRecentFiles(): Promise<void> {
  await saveRecentFiles([]);
}
