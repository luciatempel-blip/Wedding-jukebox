import { JukeboxConfig, SongItem, SettingsState } from '../types';
import { SHARED_CONFIG_DB_URL } from '../config';

const LS_QUEUE_KEY = 'wedding_jukebox_local_queue';
const LS_SETTINGS_KEY = 'wedding_jukebox_local_settings';
type SharedJukeboxConfig = Pick<
  JukeboxConfig,
  | 'youtubeApiKey'
  | 'basePlaylistId'
  | 'regionCode'
  | 'bannedWords'
  | 'firebaseDbUrl'
  | 'replayAfterMinutes'
  | 'maxSongsPerGuest'
>;

function getSharedConfigDbUrl(config: JukeboxConfig): string {
  return isConfiguredFirebaseUrl(SHARED_CONFIG_DB_URL)
    ? SHARED_CONFIG_DB_URL
    : config.firebaseDbUrl;
}

function isConfiguredFirebaseUrl(url: string): boolean {
  return Boolean(url && !url.includes('example'));
}

export function isSharedDatabaseConfigured(config: JukeboxConfig): boolean {
  return isConfiguredFirebaseUrl(config.firebaseDbUrl);
}

function getDatabaseUrl(config: JukeboxConfig): string | null {
  if (isSharedDatabaseConfigured(config)) return config.firebaseDbUrl;
  if (import.meta.env.DEV) return null;
  throw new Error('This jukebox is not connected to its shared database. Please tell the host.');
}

function databaseUnavailableError(): Error {
  return new Error('Could not reach the shared jukebox database. Please tell the host.');
}

function normalizeIdentity(value: string): string {
  return (value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function songIdentity(song: Pick<SongItem, 'key' | 'title' | 'artist' | 'videoId'>): string {
  if (song.key) return `key:${normalizeIdentity(song.key)}`;
  if (song.videoId) return `video:${song.videoId}`;
  return `title:${normalizeIdentity(song.title)}:${normalizeIdentity(song.artist)}`;
}

export class DuplicateQueueSongError extends Error {
  constructor(public title: string) {
    super(`Duplicate queue song: ${title}`);
    this.name = 'DuplicateQueueSongError';
  }
}

function dedupeActiveQueue(queue: SongItem[]): SongItem[] {
  const activeIdentities = new Set<string>();

  return queue.filter(song => {
    if (song.played || song.failed) return true;
    const identity = songIdentity(song);
    if (activeIdentities.has(identity)) return false;
    activeIdentities.add(identity);
    return true;
  });
}

function getLocalQueue(): Record<string, SongItem> {
  try {
    return JSON.parse(localStorage.getItem(LS_QUEUE_KEY) || '{}');
  } catch {
    return {};
  }
}

function setLocalQueue(q: Record<string, SongItem>): void {
  try {
    localStorage.setItem(LS_QUEUE_KEY, JSON.stringify(q));
  } catch (e) {
    console.error('Failed to save local queue', e);
  }
}

function getLocalSettings(): SettingsState {
  try {
    return JSON.parse(localStorage.getItem(LS_SETTINGS_KEY) || '{}');
  } catch {
    return {};
  }
}

function setLocalSettings(s: SettingsState): void {
  try {
    localStorage.setItem(LS_SETTINGS_KEY, JSON.stringify(s));
  } catch (e) {
    console.error('Failed to save local settings', e);
  }
}

async function firebaseRest(dbUrl: string, path: string, method = 'GET', body?: any) {
  const cleanUrl = dbUrl.replace(/\/+$/, '') + path + '.json';
  const res = await fetch(cleanUrl, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: 'no-store'
  });
  if (!res.ok) {
    throw new Error(`Firebase error: ${res.status} ${res.statusText}`);
  }
  return res.json();
}

export async function fetchQueue(config: JukeboxConfig): Promise<SongItem[]> {
  const dbUrl = getDatabaseUrl(config);
  if (dbUrl) {
    try {
      const data = await firebaseRest(dbUrl, '/queue');
      if (!data) return [];
      const list: SongItem[] = Object.keys(data).map(id => ({
        ...data[id],
        id
      })).filter(s => s && s.title);
      return dedupeActiveQueue(list.sort((a, b) => (a.order || 0) - (b.order || 0)));
    } catch (err) {
      console.warn('Firebase queue fetch error', err);
      throw databaseUnavailableError();
    }
  }

  const local = getLocalQueue();
  const list = Object.keys(local).map(id => ({ ...local[id], id }));
  return dedupeActiveQueue(list.sort((a, b) => (a.order || 0) - (b.order || 0)));
}

export async function addQueueSong(
  config: JukeboxConfig,
  song: Omit<SongItem, 'id' | 'order'>
): Promise<string> {
  const existingQueue = await fetchQueue(config);
  const identity = songIdentity(song);
  const duplicate = existingQueue.find(existing =>
    !existing.played && !existing.failed && songIdentity(existing) === identity
  );
  if (duplicate) throw new DuplicateQueueSongError(duplicate.title);

  const item: SongItem = {
    ...song,
    id: '',
    order: Date.now(),
    played: false
  };

  const dbUrl = getDatabaseUrl(config);
  if (dbUrl) {
    try {
      const res = await firebaseRest(dbUrl, '/queue', 'POST', item);
      return res.name;
    } catch (err) {
      console.warn('Firebase add song error', err);
      throw databaseUnavailableError();
    }
  }

  const id = 'local_' + Date.now() + Math.random().toString(36).substring(2, 6);
  item.id = id;
  const local = getLocalQueue();
  local[id] = item;
  setLocalQueue(local);
  return id;
}

export async function updateQueueSong(
  config: JukeboxConfig,
  id: string,
  patch: Partial<SongItem>
): Promise<void> {
  const dbUrl = getDatabaseUrl(config);
  if (dbUrl) {
    try {
      await firebaseRest(dbUrl, `/queue/${id}`, 'PATCH', patch);
      return;
    } catch (err) {
      console.warn('Firebase update song error', err);
      throw databaseUnavailableError();
    }
  }

  const local = getLocalQueue();
  if (local[id]) {
    local[id] = { ...local[id], ...patch };
    setLocalQueue(local);
  }
}

export async function removeQueueSong(config: JukeboxConfig, id: string): Promise<void> {
  const dbUrl = getDatabaseUrl(config);
  if (dbUrl) {
    try {
      await firebaseRest(dbUrl, `/queue/${id}`, 'DELETE');
      return;
    } catch (err) {
      console.warn('Firebase delete song error', err);
      throw databaseUnavailableError();
    }
  }

  const local = getLocalQueue();
  delete local[id];
  setLocalQueue(local);
}

export async function clearEntireQueue(config: JukeboxConfig): Promise<void> {
  const dbUrl = getDatabaseUrl(config);
  if (dbUrl) {
    try {
      await firebaseRest(dbUrl, '/queue', 'DELETE');
      return;
    } catch (err) {
      console.warn('Firebase clear queue error', err);
      throw databaseUnavailableError();
    }
  }

  setLocalQueue({});
}

export async function fetchSettings(config: JukeboxConfig): Promise<SettingsState> {
  const dbUrl = getDatabaseUrl(config);
  if (dbUrl) {
    try {
      const data = await firebaseRest(dbUrl, '/settings');
      return data || {};
    } catch (err) {
      console.warn('Firebase settings fetch error', err);
      throw databaseUnavailableError();
    }
  }
  return getLocalSettings();
}

export async function saveSettingsPatch(
  config: JukeboxConfig,
  patch: Partial<SettingsState>
): Promise<void> {
  const dbUrl = getDatabaseUrl(config);
  if (dbUrl) {
    try {
      await firebaseRest(dbUrl, '/settings', 'PATCH', patch);
      return;
    } catch (err) {
      console.warn('Firebase settings patch error', err);
      throw databaseUnavailableError();
    }
  }

  const local = getLocalSettings();
  setLocalSettings({ ...local, ...patch });
}

export async function fetchSharedConfig(
  config: JukeboxConfig
): Promise<Partial<SharedJukeboxConfig> | null> {
  const dbUrl = getSharedConfigDbUrl(config);
  if (!isConfiguredFirebaseUrl(dbUrl)) return null;
  const data = await firebaseRest(dbUrl, '/config');
  if (!data || typeof data !== 'object') return null;

  const shared: Partial<SharedJukeboxConfig> = {};
  if (typeof data.youtubeApiKey === 'string') shared.youtubeApiKey = data.youtubeApiKey;
  if (typeof data.basePlaylistId === 'string') shared.basePlaylistId = data.basePlaylistId;
  if (typeof data.regionCode === 'string') shared.regionCode = data.regionCode;
  if (Array.isArray(data.bannedWords) && data.bannedWords.every((word: unknown) => typeof word === 'string')) {
    shared.bannedWords = data.bannedWords;
  }
  if (typeof data.firebaseDbUrl === 'string') shared.firebaseDbUrl = data.firebaseDbUrl;
  if (typeof data.replayAfterMinutes === 'number') shared.replayAfterMinutes = data.replayAfterMinutes;
  if (typeof data.maxSongsPerGuest === 'number') shared.maxSongsPerGuest = data.maxSongsPerGuest;
  return shared;
}

export async function saveSharedConfig(config: JukeboxConfig): Promise<void> {
  const dbUrl = getSharedConfigDbUrl(config);
  if (!isConfiguredFirebaseUrl(dbUrl)) {
    throw new Error('Configure a shared Firebase Realtime Database URL before sharing settings.');
  }
  const sharedConfig: SharedJukeboxConfig = {
    youtubeApiKey: config.youtubeApiKey,
    basePlaylistId: config.basePlaylistId,
    regionCode: config.regionCode,
    bannedWords: config.bannedWords,
    firebaseDbUrl: config.firebaseDbUrl,
    replayAfterMinutes: config.replayAfterMinutes,
    maxSongsPerGuest: config.maxSongsPerGuest
  };
  await firebaseRest(dbUrl, '/config', 'PATCH', sharedConfig);
}

export async function shuffleActiveQueue(config: JukeboxConfig): Promise<number> {
  const queue = await fetchQueue(config);
  const active = queue.filter(s => !s.played && !s.failed);
  if (active.length < 2) return active.length;

  const minOrder = Math.min(...active.map(s => s.order || 0));
  // Fisher-Yates shuffle
  const shuffledIds = active.map(s => s.id);
  for (let i = shuffledIds.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffledIds[i], shuffledIds[j]] = [shuffledIds[j], shuffledIds[i]];
  }

  await Promise.all(
    shuffledIds.map((id, index) => updateQueueSong(config, id, { order: minOrder + index }))
  );
  return active.length;
}
