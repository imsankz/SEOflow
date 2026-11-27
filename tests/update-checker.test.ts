import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  checkForUpdates,
  compareSemver,
  formatUpdateNotice,
  getCachedUpdateStatus,
  isNewerVersion,
} from '../lib/update-checker';

function makeTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'seoflow-update-test-'));
}

describe('update-checker', () => {
  it('compares semver versions accurately', () => {
    assert.equal(compareSemver('0.5.0', '0.5.0'), 0);
    assert.equal(compareSemver('v0.5.1', '0.5.0'), 1);
    assert.equal(compareSemver('0.6.0', '0.5.9'), 1);
    assert.equal(compareSemver('1.0.0', '0.9.9'), 1);
    assert.equal(compareSemver('0.5.0', '0.5.1'), -1);
    assert.equal(compareSemver('0.5.0-beta.1', '0.5.0'), -1);
    assert.equal(isNewerVersion('0.6.0', '0.5.0'), true);
    assert.equal(isNewerVersion('0.5.0', '0.5.0'), false);
  });

  it('detects newer version from npm registry and caches result', async () => {
    const tmp = makeTempDir();
    fs.mkdirSync(path.join(tmp, '.seoflow'), { recursive: true });

    let calls = 0;
    const mockFetch = (async () => {
      calls += 1;
      return new Response(JSON.stringify({ version: '0.6.0' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }) as typeof fetch;

    const first = await checkForUpdates({
      cwd: tmp,
      currentVersion: '0.5.0',
      fetchFn: mockFetch,
    });

    assert.equal(first.updateAvailable, true);
    assert.equal(first.latestVersion, '0.6.0');
    assert.equal(first.source, 'npm');
    assert.equal(calls, 1);

    // Second call should hit 24h cache without calling fetchFn
    const second = await checkForUpdates({
      cwd: tmp,
      currentVersion: '0.5.0',
      fetchFn: mockFetch,
    });

    assert.equal(second.updateAvailable, true);
    assert.equal(second.latestVersion, '0.6.0');
    assert.equal(second.source, 'cache');
    assert.equal(second.cached, true);
    assert.equal(calls, 1);

    // Synchronous cache helper should also read it
    const syncCached = getCachedUpdateStatus(tmp, '0.5.0');
    assert.ok(syncCached);
    assert.equal(syncCached.updateAvailable, true);
    assert.equal(syncCached.latestVersion, '0.6.0');

    // force: true should bypass cache
    const forced = await checkForUpdates({
      cwd: tmp,
      currentVersion: '0.5.0',
      force: true,
      fetchFn: mockFetch,
    });
    assert.equal(forced.source, 'npm');
    assert.equal(calls, 2);
  });

  it('falls back to GitHub package.json when npm registry fails', async () => {
    const tmp = makeTempDir();
    const cachePath = path.join(tmp, 'cache.json');

    const mockFetch = (async (url: string | URL | Request) => {
      const target = String(url);
      if (target.includes('registry.npmjs.org')) {
        return new Response('unavailable', { status: 503 });
      }
      return new Response(JSON.stringify({ name: '@imsankz/seoflow', version: '0.7.0' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }) as typeof fetch;

    const result = await checkForUpdates({
      cwd: tmp,
      cachePath,
      currentVersion: '0.5.0',
      fetchFn: mockFetch,
    });

    assert.equal(result.updateAvailable, true);
    assert.equal(result.latestVersion, '0.7.0');
    assert.equal(result.source, 'github');
  });

  it('handles offline / network errors gracefully without throwing', async () => {
    const tmp = makeTempDir();
    const cachePath = path.join(tmp, 'cache.json');

    const mockFetch = (async () => {
      throw new Error('ENOTFOUND');
    }) as typeof fetch;

    const result = await checkForUpdates({
      cwd: tmp,
      cachePath,
      currentVersion: '0.5.0',
      fetchFn: mockFetch,
    });

    assert.equal(result.updateAvailable, false);
    assert.equal(result.latestVersion, null);
    assert.equal(result.source, 'error');
    assert.ok(result.error);
  });

  it('formats update notice with npm and local .seoflow/update.sh instructions', () => {
    const tmp = makeTempDir();
    fs.mkdirSync(path.join(tmp, '.seoflow'), { recursive: true });
    fs.writeFileSync(path.join(tmp, '.seoflow', 'update.sh'), '#!/usr/bin/env bash\n');

    const notice = formatUpdateNotice(
      {
        currentVersion: '0.5.0',
        latestVersion: '0.6.0',
        updateAvailable: true,
        checkedAt: new Date().toISOString(),
        source: 'npm',
      },
      tmp,
    );

    assert.ok(notice.includes('0.5.0 → 0.6.0'));
    assert.ok(notice.includes('npm install -g @imsankz/seoflow@latest'));
    assert.ok(notice.includes('bash .seoflow/update.sh'));
  });
});
