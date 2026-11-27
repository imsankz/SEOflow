/**
 * triggers-notifications.test.ts — unit tests for approval gates,
 * notification adapters, and event-driven trigger rules.
 *
 * Run: npx tsx --test tests/triggers-notifications.test.ts
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import { readActivityLog } from '../lib/agents/policy';
import {
  createApprovalRequest,
  loadApprovals,
  resolveApproval,
  sendNotification,
} from '../lib/notifications/index';
import { addTrigger, evaluateTriggers, loadTriggers } from '../lib/triggers/index';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seoflow-trig-notif-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('notifications & approval gates', () => {
  it('creates, persists, and resolves approval requests in a temp dir', () => {
    const dir = makeTempDir();
    assert.deepEqual(loadApprovals(dir), []);

    const req1 = createApprovalRequest(
      {
        agentId: 'seo-content',
        slug: 'best-coffee-berlin',
        capability: 'mutate',
        summary: 'Update meta description and H2 headings',
        proposedChanges: ['meta.description', 'section:h2'],
      },
      dir,
    );

    assert.ok(req1.id.startsWith('apr-'));
    assert.equal(req1.status, 'pending');
    assert.ok(req1.createdAt);
    assert.equal(req1.resolvedAt, undefined);

    const req2 = createApprovalRequest(
      {
        agentId: 'seo-schema',
        capability: 'publish',
        summary: 'Publish FAQ JSON-LD schema',
        proposedChanges: ['schema.faq'],
      },
      dir,
    );

    assert.equal(loadApprovals(dir).length, 2);

    const approved = resolveApproval(req1.id, 'approved', dir);
    assert.ok(approved);
    assert.equal(approved.status, 'approved');
    assert.ok(approved.resolvedAt);

    const rejected = resolveApproval(req2.id, 'rejected', dir);
    assert.ok(rejected);
    assert.equal(rejected.status, 'rejected');

    const missing = resolveApproval('apr-nonexistent', 'approved', dir);
    assert.equal(missing, null);

    const persisted = loadApprovals(dir);
    assert.equal(persisted[0].status, 'approved');
    assert.equal(persisted[1].status, 'rejected');
  });

  it('blocks sendNotification when allowedComms is false (default) and records activity', async () => {
    const dir = makeTempDir();
    let fetchCalled = false;
    const mockFetch: typeof fetch = async () => {
      fetchCalled = true;
      return new Response('ok', { status: 200 });
    };

    const res = await sendNotification(
      { title: 'SEO Alert', message: 'Traffic dropped 20%', agentId: 'seo-drift' },
      { channel: 'webhook', webhookUrl: 'https://example.com/hook' },
      { cwd: dir, fetchFn: mockFetch },
    );

    assert.equal(res.sent, false);
    assert.equal(res.blockedByPolicy, 'allowedComms is false');
    assert.equal(fetchCalled, false);

    const log = readActivityLog(10, dir);
    assert.equal(log.length, 1);
    assert.equal(log[0].agentId, 'seo-drift');
    assert.equal(log[0].allowed, false);
  });

  it('sends webhook, slack, and telegram notifications via fetchFn when allowedComms is true', async () => {
    const dir = makeTempDir();
    fs.writeFileSync(
      path.join(dir, 'seoflow.config.json'),
      JSON.stringify({
        permissions: {
          defaultLevel: 'read',
          allowedComms: true,
        },
      }),
      'utf-8',
    );

    const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      calls.push({ url, body });
      return new Response('ok', { status: 200 });
    };

    const webhookRes = await sendNotification(
      { title: 'Audit Done', message: '10 pages audited', agentId: 'seo-technical' },
      { channel: 'webhook', webhookUrl: 'https://hooks.example.com/seoflow' },
      { cwd: dir, fetchFn: mockFetch },
    );
    assert.equal(webhookRes.sent, true);
    assert.equal(webhookRes.status, 200);

    const slackRes = await sendNotification(
      { title: 'Slack Alert', message: 'LCP > 4.0s' },
      { channel: 'slack', webhookUrl: 'https://hooks.slack.com/services/T/B/X' },
      { cwd: dir, fetchFn: mockFetch },
    );
    assert.equal(slackRes.sent, true);

    const tgRes = await sendNotification(
      { title: 'TG Alert', message: 'Drift detected' },
      { channel: 'telegram', botToken: '123:ABC', chatId: '-100999' },
      { cwd: dir, fetchFn: mockFetch },
    );
    assert.equal(tgRes.sent, true);

    assert.equal(calls.length, 3);
    assert.equal(calls[0].url, 'https://hooks.example.com/seoflow');
    assert.deepEqual(calls[0].body, {
      title: 'Audit Done',
      message: '10 pages audited',
      agentId: 'seo-technical',
    });

    assert.equal(calls[1].url, 'https://hooks.slack.com/services/T/B/X');
    assert.equal(calls[1].body.text, '*Slack Alert*\nLCP > 4.0s');

    assert.equal(calls[2].url, 'https://api.telegram.org/bot123:ABC/sendMessage');
    assert.equal(calls[2].body.chat_id, '-100999');
    assert.equal(calls[2].body.text, 'TG Alert\nDrift detected');
  });
});

describe('event-driven triggers', () => {
  it('adds rules and evaluates conditions, skipping disabled rules and enforcing policy', async () => {
    const dir = makeTempDir();
    // Configure policy so 'read' is allowed and 'mutate' is blocked (zero-access default)
    fs.writeFileSync(
      path.join(dir, 'seoflow.config.json'),
      JSON.stringify({
        permissions: {
          defaultLevel: 'read',
          allowedComms: false,
        },
      }),
      'utf-8',
    );

    const r1 = addTrigger(
      {
        id: 'trig-lcp-high',
        name: 'LCP Regression',
        event: 'psi:complete',
        condition: { metric: 'lcp_ms', op: 'gt', value: 2500 },
        action: {
          agentId: 'seo-technical',
          goal: 'Diagnose LCP regression',
          requiredCapability: 'mutate',
        },
        enabled: true,
      },
      dir,
    );

    const r2 = addTrigger(
      {
        id: 'trig-ctr-low',
        name: 'Low CTR',
        event: 'psi:complete',
        condition: { metric: 'ctr', op: 'lt', value: 0.02 },
        action: {
          agentId: 'seo-content',
          goal: 'Improve title tag',
          requiredCapability: 'read',
        },
        enabled: true,
      },
      dir,
    );

    const r3 = addTrigger(
      {
        id: 'trig-disabled',
        name: 'Disabled Rule',
        event: 'psi:complete',
        condition: { metric: 'lcp_ms', op: 'gt', value: 100 },
        action: {
          agentId: 'seo-technical',
          goal: 'Should not run',
        },
        enabled: false,
      },
      dir,
    );

    assert.ok(r1.createdAt);
    assert.equal(loadTriggers(dir).length, 3);
    assert.equal(r3.enabled, false);

    // lcp_ms = 3200 (> 2500 -> matches r1), ctr = 0.05 (not < 0.02 -> does not match r2), r3 disabled (skipped)
    const results = await evaluateTriggers(
      'psi:complete',
      { lcp_ms: 3200, ctr: 0.05 },
      dir,
    );

    assert.equal(results.length, 2);
    assert.equal(results[0].ruleId, r1.id);
    assert.equal(results[0].matched, true);
    assert.ok(results[0].agentResult);
    // r1 requires 'mutate', so zero-access default policy blocks it
    assert.equal(results[0].agentResult.success, false);
    assert.ok(results[0].agentResult.blockedByPolicy);

    assert.equal(results[1].ruleId, r2.id);
    assert.equal(results[1].matched, false);
    assert.equal(results[1].agentResult, undefined);

    // Unrelated event returns empty
    const otherResults = await evaluateTriggers('gsc:sync', { lcp_ms: 5000 }, dir);
    assert.deepEqual(otherResults, []);
  });
});
