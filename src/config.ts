import { JukeboxConfig } from './types';

export const SHARED_CONFIG_DB_URL = (import.meta.env.VITE_FIREBASE_DB_URL || '').trim();
const BUILD_YOUTUBE_API_KEY = (import.meta.env.VITE_YOUTUBE_API_KEY || '').trim();

export const DEFAULT_CONFIG: JukeboxConfig = {
  coupleNames: "Rudi and Lucia",
  siteTitle: "Scheepers JukeBox",
  replayAfterMinutes: 30,
  firebaseDbUrl: import.meta.env.VITE_FIREBASE_DB_URL || "https://example.firebaseio.com/",
  youtubeApiKey: import.meta.env.VITE_YOUTUBE_API_KEY || "MY_YOUTUBE_API_KEY",
  basePlaylistId: "PLC9pq_EfiiU0",
  adminPin: "20260106",
  maxSongsPerGuest: 0, // 0 = unlimited
  bannedWords: ["celine dion"],
  regionCode: "ZA",
  suggestionArtists: ["Kurt Darren", "DJ Kent", "Mi Casa", "Francois van Coke", "Bernice West", "Black Coffee", "Master KG"],
  crossfadeSeconds: 8,
  skipFadeSeconds: 3,
};

const CONFIG_STORAGE_KEY = 'wedding_jukebox_config_v2';

export function loadConfig(): JukeboxConfig {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_CONFIG,
        ...parsed,
        ...(SHARED_CONFIG_DB_URL && !SHARED_CONFIG_DB_URL.includes('example')
          ? { firebaseDbUrl: SHARED_CONFIG_DB_URL }
          : {}),
        ...(BUILD_YOUTUBE_API_KEY && !BUILD_YOUTUBE_API_KEY.startsWith('MY_')
          ? { youtubeApiKey: BUILD_YOUTUBE_API_KEY }
          : {}),
      };
    }
  } catch (e) {
    console.warn('Failed to read config from localStorage', e);
  }
  return { ...DEFAULT_CONFIG };
}

export function saveConfig(config: JukeboxConfig): void {
  try {
    localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch (e) {
    console.warn('Failed to write config to localStorage', e);
  }
}
