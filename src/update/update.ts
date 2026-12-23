/**
 * Update check. Timberwright is one file on the user's own computer, so it cannot replace itself. What it can do:
 * when the computer is online, ask GitHub which release is the latest, and if that is newer than this copy, say so
 * and offer the new file as an ordinary download.
 *
 * Exactly one request is made, to the public releases address below. Nothing about the user or their drawings is
 * sent. If the computer is offline, or the request fails for any reason, nothing happens and nothing is shown.
 * The check can be switched off in Settings.
 */
import { create } from 'zustand';

declare const __APP_VERSION__: string;
export const APP_VERSION: string = __APP_VERSION__;
export const RELEASES_API = 'https://api.github.com/repos/Ralkero/Timberwright/releases/latest';
export const RELEASES_PAGE = 'https://github.com/Ralkero/Timberwright/releases/latest';
/** Downloads are only ever offered from the project's own release pages. */
const TRUSTED = 'https://github.com/Ralkero/Timberwright/releases/';
const KEY = 'timberwright.update.v1';
const HOUR = 3_600_000;

export interface UpdateInfo { version: string; url: string; fileName: string; page: string; notes: string }
type Status = 'idle' | 'checking' | 'current' | 'available' | 'failed' | 'offline';

/** "v1.2.3" / "1.2" → [1, 2, 3]; anything else → null. Pre-release suffixes are ignored. */
export function parseVersion(text: string): [number, number, number] | null {
  const m = /^\s*v?(\d+)(?:\.(\d+))?(?:\.(\d+))?/i.exec(text);
  return m ? [Number(m[1]), Number(m[2] ?? 0), Number(m[3] ?? 0)] : null;
}
export function isNewer(candidate: string, current: string): boolean {
  const a = parseVersion(candidate), b = parseVersion(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a[i]! !== b[i]!) return a[i]! > b[i]!;
  return false;
}

/** Reads GitHub's "latest release" answer. Returns the update to offer, or null if there is none worth offering. */
export function readRelease(json: unknown, current: string): UpdateInfo | null {
  if (!json || typeof json !== 'object') return null;
  const r = json as { tag_name?: unknown; draft?: unknown; prerelease?: unknown; html_url?: unknown; body?: unknown; assets?: unknown };
  if (typeof r.tag_name !== 'string' || r.draft === true || r.prerelease === true) return null;
  if (!isNewer(r.tag_name, current)) return null;
  const assets = Array.isArray(r.assets) ? r.assets as { name?: unknown; browser_download_url?: unknown }[] : [];
  const file = assets.find((a) => typeof a.name === 'string' && /\.html?$/i.test(a.name) && typeof a.browser_download_url === 'string' && a.browser_download_url.startsWith(TRUSTED));
  if (!file) return null; // a release with no program file attached is not something to send anyone to
  const v = parseVersion(r.tag_name)!;
  const page = typeof r.html_url === 'string' && r.html_url.startsWith(TRUSTED) ? r.html_url : RELEASES_PAGE;
  return { version: v.join('.'), url: file.browser_download_url as string, fileName: file.name as string, page, notes: typeof r.body === 'string' ? r.body.slice(0, 600) : '' };
}

interface Saved { enabled: boolean; lastCheck: number; dismissed: string }
function load(): Saved {
  try { const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Saved>; return { enabled: s.enabled !== false, lastCheck: Number(s.lastCheck) || 0, dismissed: typeof s.dismissed === 'string' ? s.dismissed : '' }; }
  catch { return { enabled: true, lastCheck: 0, dismissed: '' }; }
}
function save(s: Saved) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode: the choice lasts for this session only */ } }

interface UpdateState extends Saved {
  status: Status;
  available: UpdateInfo | null;
  /** The download was started from the notice: show what to do with the file. */
  started: boolean;
  setEnabled: (on: boolean) => void;
  /** Hide the notice for this version. It comes back for the next one. */
  dismiss: () => void;
  markStarted: () => void;
  /** manual = the user pressed "Check now": ignore the once-an-hour limit and a dismissed notice. */
  check: (manual?: boolean) => Promise<Status>;
}

export const useUpdate = create<UpdateState>((set, get) => ({
  ...load(), status: 'idle', available: null, started: false,
  setEnabled: (enabled) => { set({ enabled }); const { lastCheck, dismissed } = get(); save({ enabled, lastCheck, dismissed }); },
  dismiss: () => { const v = get().available?.version ?? ''; set({ dismissed: v }); const { enabled, lastCheck } = get(); save({ enabled, lastCheck, dismissed: v }); },
  markStarted: () => set({ started: true }),
  check: async (manual = false) => {
    const s = get();
    if (s.status === 'checking') return 'checking';
    if (!manual && (!s.enabled || Date.now() - s.lastCheck < HOUR)) return s.status;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) { set({ status: 'offline' }); return 'offline'; }
    set({ status: 'checking' });
    try {
      const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 8000);
      const res = await fetch(RELEASES_API, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: ctl.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error(String(res.status));
      const info = readRelease(await res.json(), APP_VERSION);
      const lastCheck = Date.now();
      const dismissed = manual ? '' : get().dismissed;
      set({ status: info ? 'available' : 'current', available: info, lastCheck, dismissed, started: false });
      save({ enabled: get().enabled, lastCheck, dismissed });
      return info ? 'available' : 'current';
    } catch { set({ status: 'failed' }); return 'failed'; } // offline, blocked, rate-limited: stay quiet
  },
}));

/** Called once at start-up. Waits until the screen is up so it never delays opening. */
export function startUpdateCheck(delayMs = 4000) { setTimeout(() => { void useUpdate.getState().check(); }, delayMs); }
