import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createUiHandler } from '../lib/ui/server';
import { emitArtifact, recordActivity } from '../lib/agents';

describe('Local Workspace Dashboard UI server', () => {
  let tmpDir: string;
  let server: http.Server;
  let baseUrl: string;

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'seoflow-ui-test-'));
    const dataDir = path.join(tmpDir, '.seoflow', 'data');
    const reportsDir = path.join(tmpDir, '.seoflow', 'reports');
    fs.mkdirSync(dataDir, { recursive: true });
    fs.mkdirSync(reportsDir, { recursive: true });

    fs.writeFileSync(
      path.join(dataDir, 'pipeline-state.json'),
      JSON.stringify({
        version: 1,
        status: 'running',
        currentPhase: 'audit',
        lastUpdated: '2026-11-27T10:00:00.000Z',
        assignments: [{ id: 'a1', step: 'audit' }],
      }),
      'utf-8',
    );

    fs.writeFileSync(
      path.join(dataDir, 'schedules.json'),
      JSON.stringify([
        {
          id: 'sched-1',
          name: 'Weekly Audit',
          cron: '0 6 * * 1',
          command: 'seoflow audit',
          enabled: true,
        },
      ]),
      'utf-8',
    );

    fs.writeFileSync(
      path.join(dataDir, 'approvals.json'),
      JSON.stringify([
        {
          id: 'apr-1',
          title: 'Publish updated guide',
          agentId: 'publisher',
          action: 'publish',
          slug: 'best-coffee-berlin',
          status: 'pending',
          createdAt: '2026-11-27T10:05:00.000Z',
        },
        {
          id: 'apr-2',
          title: 'Rewrite meta description',
          agentId: 'writer',
          action: 'mutate',
          slug: 'espresso-tips',
          status: 'pending',
          createdAt: '2026-11-27T10:06:00.000Z',
        },
      ]),
      'utf-8',
    );

    fs.writeFileSync(path.join(reportsDir, 'audit-2026-11-27.pdf'), 'pdf-stub', 'utf-8');

    recordActivity(
      {
        agentId: 'technical',
        action: 'audit_url',
        capability: 'read',
        allowed: true,
        slug: 'best-coffee-berlin',
      },
      tmpDir,
    );

    emitArtifact(
      {
        runId: 'run-123',
        fromAgent: 'technical',
        kind: 'audit-report',
        slug: 'best-coffee-berlin',
        summary: 'Found 2 missing meta descriptions',
        data: { issues: 2 },
      },
      tmpDir,
    );

    server = http.createServer(createUiHandler(tmpDir));
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('GET / returns 200 text/html dashboard', async () => {
    const res = await fetch(`${baseUrl}/`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') ?? '', /^text\/html/);
    const html = await res.text();
    assert.match(html, /SeoFlow Workspace Dashboard/);
    assert.match(html, /\/api\/approvals\//);
    assert.match(html, /\/api\/overview/);
  });

  it('GET /api/overview returns pipeline, counts, schedules, and reports', async () => {
    const res = await fetch(`${baseUrl}/api/overview`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') ?? '', /^application\/json/);
    const body = (await res.json()) as {
      pipeline: { status: string; currentPhase: string; assignmentCount: number };
      counts: {
        activity: number;
        artifacts: number;
        approvals: number;
        pendingApprovals: number;
        schedules: number;
        reports: number;
      };
      schedules: Array<{ id: string }>;
      reports: string[];
    };

    assert.equal(body.pipeline.status, 'running');
    assert.equal(body.pipeline.currentPhase, 'audit');
    assert.equal(body.pipeline.assignmentCount, 1);
    assert.equal(body.counts.activity, 1);
    assert.equal(body.counts.artifacts, 1);
    assert.equal(body.counts.approvals, 2);
    assert.equal(body.counts.pendingApprovals, 2);
    assert.equal(body.counts.schedules, 1);
    assert.equal(body.counts.reports, 1);
    assert.deepEqual(body.reports, ['audit-2026-11-27.pdf']);
    assert.equal(body.schedules[0].id, 'sched-1');
  });

  it('GET /api/activity returns activity entries', async () => {
    const res = await fetch(`${baseUrl}/api/activity`);
    assert.equal(res.status, 200);
    const items = (await res.json()) as Array<{ agentId: string; action: string }>;
    assert.equal(items.length, 1);
    assert.equal(items[0].agentId, 'technical');
    assert.equal(items[0].action, 'audit_url');
  });

  it('GET /api/artifacts returns emitted artifacts', async () => {
    const res = await fetch(`${baseUrl}/api/artifacts`);
    assert.equal(res.status, 200);
    const items = (await res.json()) as Array<{ runId: string; kind: string }>;
    assert.equal(items.length, 1);
    assert.equal(items[0].runId, 'run-123');
    assert.equal(items[0].kind, 'audit-report');
  });

  it('GET /api/approvals returns approvals list', async () => {
    const res = await fetch(`${baseUrl}/api/approvals`);
    assert.equal(res.status, 200);
    const items = (await res.json()) as Array<{ id: string; status: string }>;
    assert.equal(items.length, 2);
    assert.equal(items[0].id, 'apr-1');
    assert.equal(items[0].status, 'pending');
  });

  it('POST /api/approvals/:id/approve updates status and persists to disk', async () => {
    const res = await fetch(`${baseUrl}/api/approvals/apr-1/approve`, { method: 'POST' });
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      ok: boolean;
      approval: { id: string; status: string; resolvedAt?: string };
    };
    assert.equal(body.ok, true);
    assert.equal(body.approval.id, 'apr-1');
    assert.equal(body.approval.status, 'approved');
    assert.ok(body.approval.resolvedAt);
    assert.ok(!Number.isNaN(Date.parse(body.approval.resolvedAt)));

    const persisted = JSON.parse(
      fs.readFileSync(path.join(tmpDir, '.seoflow', 'data', 'approvals.json'), 'utf-8'),
    ) as Array<{ id: string; status: string }>;
    assert.equal(persisted.find((a) => a.id === 'apr-1')?.status, 'approved');
  });

  it('POST /api/approvals/:id/reject updates status to rejected', async () => {
    const res = await fetch(`${baseUrl}/api/approvals/apr-2/reject`, { method: 'POST' });
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      ok: boolean;
      approval: { id: string; status: string; resolvedAt?: string };
    };
    assert.equal(body.ok, true);
    assert.equal(body.approval.status, 'rejected');
    assert.ok(body.approval.resolvedAt);
  });

  it('POST /api/approvals/:id/approve returns 404 for unknown id', async () => {
    const res = await fetch(`${baseUrl}/api/approvals/does-not-exist/approve`, { method: 'POST' });
    assert.equal(res.status, 404);
    const body = (await res.json()) as { error: string };
    assert.equal(body.error, 'Approval not found');
  });

  it('unknown route returns 404 JSON', async () => {
    const res = await fetch(`${baseUrl}/api/unknown`);
    assert.equal(res.status, 404);
    assert.match(res.headers.get('content-type') ?? '', /^application\/json/);
    const body = (await res.json()) as { error: string };
    assert.equal(body.error, 'Not found');
  });
});
