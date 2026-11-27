/**
 * agent-runtime.test.ts — unit tests for the multi-agent runtime,
 * zero-access capability policies, activity log, and shared artifact bus.
 *
 * Run: npx tsx --test tests/agent-runtime.test.ts
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import {
  checkCapability,
  emitArtifact,
  listArtifacts,
  listAvailableAgents,
  loadPolicyFromConfig,
  readActivityLog,
  readArtifactsForRun,
  recordActivity,
  runAgent,
  type AgentPolicyConfig,
} from '../lib/agents';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seoflow-agent-test-'));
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

describe('agent-runtime', () => {
  it('enforces zero-access default policy (read allowed, mutate/publish blocked)', () => {
    const readCheck = checkCapability('seo-technical', 'read');
    assert.equal(readCheck.allowed, true);
    assert.equal(readCheck.granted, 'read');

    const proposeCheck = checkCapability('seo-technical', 'propose');
    assert.equal(proposeCheck.allowed, false);
    assert.equal(proposeCheck.granted, 'read');
    assert.ok(proposeCheck.reason);

    const mutateCheck = checkCapability('seo-technical', 'mutate');
    assert.equal(mutateCheck.allowed, false);
    assert.equal(mutateCheck.granted, 'read');

    const publishCheck = checkCapability('seo-technical', 'publish');
    assert.equal(publishCheck.allowed, false);
    assert.equal(publishCheck.granted, 'read');

    const perAgentPolicy: AgentPolicyConfig = {
      defaultLevel: 'read',
      allowedComms: false,
      agents: {
        'seo-content': { level: 'mutate' },
      },
    };
    assert.equal(checkCapability('seo-content', 'mutate', perAgentPolicy).allowed, true);
    assert.equal(checkCapability('seo-content', 'publish', perAgentPolicy).allowed, false);
    assert.equal(checkCapability('seo-technical', 'mutate', perAgentPolicy).allowed, false);

    const elevatedDefault: AgentPolicyConfig = {
      defaultLevel: 'publish',
      allowedComms: true,
    };
    assert.equal(checkCapability('seo-technical', 'publish', elevatedDefault).allowed, true);
  });

  it('loadPolicyFromConfig falls back to zero-access default and reads seoflow.config.json permissions', () => {
    const tmp = makeTempDir();
    const defaultPolicy = loadPolicyFromConfig(tmp);
    assert.equal(defaultPolicy.defaultLevel, 'read');
    assert.equal(defaultPolicy.allowedComms, false);

    fs.writeFileSync(
      path.join(tmp, 'seoflow.config.json'),
      JSON.stringify({
        permissions: {
          defaultLevel: 'propose',
          allowedComms: true,
          agents: {
            'seo-technical': { level: 'mutate' },
          },
        },
      }),
    );

    const loaded = loadPolicyFromConfig(tmp);
    assert.equal(loaded.defaultLevel, 'propose');
    assert.equal(loaded.allowedComms, true);
    assert.equal(loaded.agents?.['seo-technical']?.level, 'mutate');
  });

  it('recordActivity and readActivityLog persist JSONL entries in temp dir', () => {
    const tmp = makeTempDir();
    assert.deepEqual(readActivityLog(undefined, tmp), []);

    const first = recordActivity(
      {
        agentId: 'seo-technical',
        action: 'audit',
        capability: 'read',
        allowed: true,
        slug: 'my-post',
        detail: 'Checked meta tags',
      },
      tmp,
    );
    const second = recordActivity(
      {
        agentId: 'seo-content',
        action: 'edit',
        capability: 'mutate',
        allowed: false,
        slug: 'my-post',
        detail: 'Denied by policy',
      },
      tmp,
    );

    assert.ok(first.id);
    assert.ok(first.timestamp);
    assert.ok(second.id);

    const all = readActivityLog(undefined, tmp);
    assert.equal(all.length, 2);
    assert.equal(all[0].agentId, 'seo-technical');
    assert.equal(all[1].allowed, false);

    const limited = readActivityLog(1, tmp);
    assert.equal(limited.length, 1);
    assert.equal(limited[0].agentId, 'seo-content');
  });

  it('emitArtifact, readArtifactsForRun, and listArtifacts roundtrip in temp dir', () => {
    const tmp = makeTempDir();
    const art1 = emitArtifact(
      {
        runId: 'run-100',
        fromAgent: 'seo-technical',
        kind: 'technical-audit',
        slug: 'sample-post',
        summary: 'Technical score 92/100',
        data: { score: 92, issues: [] },
      },
      tmp,
    );
    const art2 = emitArtifact(
      {
        runId: 'run-200',
        fromAgent: 'seo-schema',
        kind: 'schema-check',
        summary: 'Valid JSON-LD',
        data: { valid: true },
      },
      tmp,
    );

    assert.ok(art1.id);
    assert.ok(art1.createdAt);

    const run100 = readArtifactsForRun('run-100', tmp);
    assert.equal(run100.length, 1);
    assert.equal(run100[0].id, art1.id);
    assert.deepEqual(run100[0].data, { score: 92, issues: [] });

    const all = listArtifacts(undefined, tmp);
    assert.equal(all.length, 2);
    assert.ok(all.some((a) => a.id === art2.id));
  });

  it('listAvailableAgents finds agents in agents/', () => {
    const agents = listAvailableAgents();
    assert.ok(agents.length > 0);
    const tech = agents.find((a) => a.id === 'seo-technical');
    assert.ok(tech);
    assert.equal(tech.name, 'seo-technical');
    assert.ok(tech.description.length > 0);
    assert.ok(tech.path.endsWith('seo-technical.md'));
  });

  it('runAgent blocks mutate under default read policy without needing an API key', async () => {
    const tmp = makeTempDir();
    const result = await runAgent(
      {
        agentId: 'seo-technical',
        goal: 'Modify post frontmatter',
        slug: 'test-post',
        requiredCapability: 'mutate',
      },
      tmp,
    );

    assert.equal(result.success, false);
    assert.ok(result.blockedByPolicy);
    assert.match(result.blockedByPolicy, /requires "mutate"/);

    const log = readActivityLog(undefined, tmp);
    assert.equal(log.length, 1);
    assert.equal(log[0].allowed, false);
    assert.equal(log[0].capability, 'mutate');
  });
});
