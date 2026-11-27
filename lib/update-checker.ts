/**
 * SeoFlow Update Checker
 *
 * Detects newer versions of @imsankz/seoflow from the npm registry
 * (with GitHub fallback), caches results for 24h, and formats
 * non-intrusive update notices for CLI & Dashboard users.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

declare const __SEOFLOW_VERSION__: string | undefined;

export const CURRENT_VERSION = '0.5.2';
export const NPM_LATEST_URL = 'https://registry.npmjs.org/@imsankz/seoflow/latest';
export const GITHUB_PKG_URL = 'https://raw.githubusercontent.com/imsankz/seoflow/main/package.json';
export const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
export const DEFAULT_TIMEOUT_MS = 2500;

export interface UpdateCheckResult {
  currentVersion: string;
  latestVersion: string | null;
  updateAvailable: boolean;
  checkedAt: string;
  source: 'npm' | 'github' | 'cache' | 'skipped' | 'error';
  cached?: boolean;
  error?: string;
}

export interface UpdateCheckOptions {
  cwd?: string;
  force?: boolean;
  ttlMs?: number;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
  currentVersion?: string;
  cachePath?: string;
}

interface CachedUpdateFile {
  checkedAt: string;
  latestVersion: string;
  source: 'npm' | 'github';
}

/**
 * Parse a semver string into [major, minor, patch, prerelease].
 */
function parseSemver(version: string): { major: number; minor: number; patch: number; pre: string } | null {
  const cleaned = version.trim().replace(/^v/i, '');
  const match = cleaned.match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+.*)?$/);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    pre: match[4] || '',
  };
}

/**
 * Compare two semver strings. Returns 1 if a > b, -1 if a < b, 0 if equal.
 */
export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return 0;

  if (pa.major !== pb.major) return pa.major > pb.major ? 1 : -1;
  if (pa.minor !== pb.minor) return pa.minor > pb.minor ? 1 : -1;
  if (pa.patch !== pb.patch) return pa.patch > pb.patch ? 1 : -1;

  // Pre-release has lower precedence than normal release
  if (pa.pre && !pb.pre) return -1;
  if (!pa.pre && pb.pre) return 1;
  if (pa.pre === pb.pre) return 0;
  return pa.pre > pb.pre ? 1 : -1;
}

export function isNewerVersion(latest: string, current: string): boolean {
  return compareSemver(latest, current) > 0;
}

/**
 * Resolve the currently running SeoFlow version from package.json,
 * falling back to CURRENT_VERSION.
 */
export function getCurrentVersion(cwd = process.cwd()): string {
  const candidates = [
    path.join(cwd, 'package.json'),
    path.join(cwd, '.seoflow', 'package.json'),
  ];

  for (const pkgPath of candidates) {
    try {
      if (!fs.existsSync(pkgPath)) continue;
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      if (pkg?.name === '@imsankz/seoflow' && typeof pkg?.version === 'string') {
        return pkg.version;
      }
    } catch {
      // ignore malformed package.json
    }
  }

  if (typeof __SEOFLOW_VERSION__ !== 'undefined' && __SEOFLOW_VERSION__) {
    return __SEOFLOW_VERSION__;
  }

  return CURRENT_VERSION;
}

export function resolveCachePath(cwd = process.cwd(), explicitPath?: string): string {
  if (explicitPath) return explicitPath;
  const seoflowDir = path.join(cwd, '.seoflow');
  if (fs.existsSync(seoflowDir)) {
    return path.join(seoflowDir, 'data', 'update-check.json');
  }
  return path.join(os.tmpdir(), 'seoflow-update-check.json');
}

function readCache(cachePath: string): CachedUpdateFile | null {
  try {
    if (!fs.existsSync(cachePath)) return null;
    const raw = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
    if (
      raw &&
      typeof raw.checkedAt === 'string' &&
      typeof raw.latestVersion === 'string' &&
      (raw.source === 'npm' || raw.source === 'github')
    ) {
      return raw as CachedUpdateFile;
    }
  } catch {
    // ignore corrupt cache
  }
  return null;
}

function writeCache(cachePath: string, entry: CachedUpdateFile): void {
  try {
    fs.mkdirSync(path.dirname(cachePath), { recursive: true });
    fs.writeFileSync(cachePath, JSON.stringify(entry, null, 2) + '\n', 'utf8');
  } catch {
    // non-fatal if cache cannot be written
  }
}

/**
 * Synchronously read cached update status without making network requests.
 */
export function getCachedUpdateStatus(
  cwd = process.cwd(),
  currentVersion = getCurrentVersion(cwd),
  cachePath?: string,
): UpdateCheckResult | null {
  const resolved = resolveCachePath(cwd, cachePath);
  const cached = readCache(resolved);
  if (!cached) return null;

  return {
    currentVersion,
    latestVersion: cached.latestVersion,
    updateAvailable: isNewerVersion(cached.latestVersion, currentVersion),
    checkedAt: cached.checkedAt,
    source: 'cache',
    cached: true,
  };
}

async function fetchVersionFromUrl(
  url: string,
  fetchFn: typeof fetch,
  timeoutMs: number,
): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchFn(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { version?: unknown };
    return typeof data?.version === 'string' && data.version.trim()
      ? data.version.trim()
      : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Check whether a newer version of SeoFlow is available.
 * Never throws; returns a structured result even when offline.
 */
export async function checkForUpdates(options: UpdateCheckOptions = {}): Promise<UpdateCheckResult> {
  const cwd = options.cwd ?? process.cwd();
  const currentVersion = options.currentVersion ?? getCurrentVersion(cwd);
  const force = Boolean(options.force);
  const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const fetchFn = options.fetchFn ?? fetch;
  const cachePath = resolveCachePath(cwd, options.cachePath);
  const nowIso = new Date().toISOString();

  if (
    !force &&
    (process.env.SEOFLOW_NO_UPDATE_CHECK === '1' ||
      process.env.NO_UPDATE_NOTIFIER === '1' ||
      process.env.CI === 'true')
  ) {
    return {
      currentVersion,
      latestVersion: null,
      updateAvailable: false,
      checkedAt: nowIso,
      source: 'skipped',
    };
  }

  if (!force) {
    const cached = readCache(cachePath);
    if (cached) {
      const ageMs = Date.now() - Date.parse(cached.checkedAt);
      if (Number.isFinite(ageMs) && ageMs >= 0 && ageMs < ttlMs) {
        return {
          currentVersion,
          latestVersion: cached.latestVersion,
          updateAvailable: isNewerVersion(cached.latestVersion, currentVersion),
          checkedAt: cached.checkedAt,
          source: 'cache',
          cached: true,
        };
      }
    }
  }

  let latestVersion = await fetchVersionFromUrl(NPM_LATEST_URL, fetchFn, timeoutMs);
  let source: 'npm' | 'github' = 'npm';

  if (!latestVersion) {
    latestVersion = await fetchVersionFromUrl(GITHUB_PKG_URL, fetchFn, timeoutMs);
    source = 'github';
  }

  if (!latestVersion) {
    return {
      currentVersion,
      latestVersion: null,
      updateAvailable: false,
      checkedAt: nowIso,
      source: 'error',
      error: 'Unable to reach npm registry or GitHub to check for updates.',
    };
  }

  writeCache(cachePath, {
    checkedAt: nowIso,
    latestVersion,
    source,
  });

  return {
    currentVersion,
    latestVersion,
    updateAvailable: isNewerVersion(latestVersion, currentVersion),
    checkedAt: nowIso,
    source,
    cached: false,
  };
}

/**
 * Format a human-readable update banner for CLI output.
 */
export function formatUpdateNotice(result: UpdateCheckResult, cwd = process.cwd()): string {
  if (!result.updateAvailable || !result.latestVersion) return '';

  const hasLocalUpdater = fs.existsSync(path.join(cwd, '.seoflow', 'update.sh'));
  const lines = [
    '',
    `  ╭──────────────────────────────────────────────────────╮`,
    `  │  Update available for SeoFlow: ${result.currentVersion} → ${result.latestVersion}`.padEnd(56) + '│',
    `  │  Run: npm install -g @imsankz/seoflow@latest`.padEnd(56) + '│',
  ];

  if (hasLocalUpdater) {
    lines.push(`  │  Or:  bash .seoflow/update.sh`.padEnd(56) + '│');
  }

  lines.push(`  ╰──────────────────────────────────────────────────────╯`);
  return lines.join('\n');
}
