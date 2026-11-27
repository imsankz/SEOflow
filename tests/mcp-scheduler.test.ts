/**
 * mcp-scheduler.test.ts — unit tests for lib/mcp/server.ts and lib/scheduler/index.ts.
 *
 * Run: npx tsx --test tests/mcp-scheduler.test.ts
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { handleMcpRequest } from '../lib/mcp/server';
import {
  addSchedule,
  generateGithubCronWorkflow,
  initSchedules,
  loadSchedules,
  removeSchedule,
} from '../lib/scheduler';

function withTempDir(fn: (dir: string) => Promise<void> | void): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'seoflow-mcp-sched-'));
  return Promise.resolve(fn(dir)).finally(() => {
    rmSync(dir, { recursive: true, force: true });
  });
}

describe('MCP Server (handleMcpRequest)', () => {
  it('handles initialize with protocolVersion, capabilities, and serverInfo', async () => {
    const res = await handleMcpRequest({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {},
    });

    assert.ok(res);
    assert.equal(res.id, 1);
    assert.equal(res.error, undefined);
    const result = res.result as {
      protocolVersion: string;
      capabilities: Record<string, unknown>;
      serverInfo: { name: string; version: string };
    };
    const pkg = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8'));
    assert.equal(result.protocolVersion, '2024-11-05');
    assert.deepEqual(result.capabilities, { tools: {} });
    assert.equal(result.serverInfo.name, 'seoflow');
    assert.equal(result.serverInfo.version, pkg.version);
  });

  it('handles notifications/initialized by returning null and ping by returning {}', async () => {
    const notif = await handleMcpRequest({
      jsonrpc: '2.0',
      method: 'notifications/initialized',
    });
    assert.equal(notif, null);

    const pong = await handleMcpRequest({
      jsonrpc: '2.0',
      id: 2,
      method: 'ping',
    });
    assert.ok(pong);
    assert.deepEqual(pong.result, {});
  });

  it('lists all 8 expected tools via tools/list', async () => {
    const res = await handleMcpRequest({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/list',
    });

    assert.ok(res);
    const result = res.result as { tools: Array<{ name: string }> };
    const names = result.tools.map((t) => t.name);
    assert.deepEqual(names, [
      'seoflow_status',
      'seoflow_list_agents',
      'seoflow_brain_read',
      'seoflow_schedules_list',
      'seoflow_schedule_add',
      'seoflow_activity_log',
      'seoflow_check_update',
      'seoflow_apply_update',
    ]);
  });

  it('calls seoflow_apply_update in dry-run mode when confirm is omitted', async () => {
    const res = await handleMcpRequest({
      jsonrpc: '2.0',
      id: 30,
      method: 'tools/call',
      params: {
        name: 'seoflow_apply_update',
        arguments: {},
      },
    });
    assert.ok(res);
    assert.equal(res.error, undefined);
    const text = (res.result as { content: Array<{ text: string }> }).content[0].text;
    const payload = JSON.parse(text);
    assert.equal(payload.applied, false);
    assert.equal(payload.dryRun, true);
    assert.ok(typeof payload.command === 'string' && payload.command.length > 0);
  });

  it('calls seoflow_list_agents against agents/*.md', () =>
    withTempDir(async (dir) => {
      const agentsDir = join(dir, 'agents');
      mkdirSync(agentsDir, { recursive: true });
      writeFileSync(
        join(agentsDir, 'seo-technical.md'),
        '---\nname: seo-technical\ndescription: Technical SEO specialist.\n---\nBody\n',
        'utf-8',
      );
      writeFileSync(
        join(agentsDir, 'seo-content.md'),
        '---\nname: seo-content\ndescription: Content quality specialist.\n---\nBody\n',
        'utf-8',
      );

      const res = await handleMcpRequest(
        {
          jsonrpc: '2.0',
          id: 4,
          method: 'tools/call',
          params: { name: 'seoflow_list_agents', arguments: {} },
        },
        { cwd: dir, agentsDir },
      );

      assert.ok(res);
      assert.equal(res.error, undefined);
      const content = (res.result as { content: Array<{ text: string }> }).content[0].text;
      const parsed = JSON.parse(content) as {
        count: number;
        agents: Array<{ name: string; description: string }>;
      };
      assert.equal(parsed.count, 2);
      assert.equal(parsed.agents[0].name, 'seo-content');
      assert.equal(parsed.agents[1].name, 'seo-technical');
    }),
  );

  it('calls seoflow_schedule_add and seoflow_schedules_list', () =>
    withTempDir(async (dir) => {
      const addRes = await handleMcpRequest(
        {
          jsonrpc: '2.0',
          id: 5,
          method: 'tools/call',
          params: {
            name: 'seoflow_schedule_add',
            arguments: {
              id: 'daily-drift',
              cron: '0 7 * * *',
              command: 'npx seoflow audit --dry-run',
              capability: 'seo-drift',
            },
          },
        },
        { cwd: dir },
      );

      assert.ok(addRes);
      assert.equal(addRes.error, undefined);

      const listRes = await handleMcpRequest(
        {
          jsonrpc: '2.0',
          id: 6,
          method: 'tools/call',
          params: { name: 'seoflow_schedules_list', arguments: {} },
        },
        { cwd: dir },
      );

      assert.ok(listRes);
      assert.equal(listRes.error, undefined);
      const content = (listRes.result as { content: Array<{ text: string }> }).content[0].text;
      const parsed = JSON.parse(content) as {
        count: number;
        schedules: Array<{ id: string; cron: string; command: string }>;
      };
      assert.equal(parsed.count, 1);
      assert.equal(parsed.schedules[0].id, 'daily-drift');
      assert.equal(parsed.schedules[0].cron, '0 7 * * *');
    }),
  );

  it('calls seoflow_brain_read to read hot.md and recent log.md lines', () =>
    withTempDir(async (dir) => {
      const brainDir = join(dir, '.seoflow', 'brain');
      mkdirSync(brainDir, { recursive: true });
      writeFileSync(join(brainDir, 'hot.md'), '# Hot Brain\nStatus: ok\n', 'utf-8');
      writeFileSync(
        join(brainDir, 'log.md'),
        '- line 1\n- line 2\n- line 3\n',
        'utf-8',
      );

      const res = await handleMcpRequest(
        {
          jsonrpc: '2.0',
          id: 7,
          method: 'tools/call',
          params: { name: 'seoflow_brain_read', arguments: { logLines: 2 } },
        },
        { cwd: dir },
      );

      assert.ok(res);
      assert.equal(res.error, undefined);
      const content = (res.result as { content: Array<{ text: string }> }).content[0].text;
      const parsed = JSON.parse(content) as { hot: string; logLines: string[] };
      assert.match(parsed.hot, /Status: ok/);
      assert.deepEqual(parsed.logLines, ['- line 2', '- line 3']);
    }),
  );

  it('returns JSON-RPC error for unknown tool', async () => {
    const res = await handleMcpRequest({
      jsonrpc: '2.0',
      id: 8,
      method: 'tools/call',
      params: { name: 'nonexistent_tool', arguments: {} },
    });

    assert.ok(res);
    assert.ok(res.error);
    assert.equal(res.error.code, -32602);
    assert.match(res.error.message, /Unknown tool: nonexistent_tool/);
  });
});

describe('Scheduler', () => {
  it('addSchedule, loadSchedules, and removeSchedule manage schedules.json in cwd', () =>
    withTempDir((dir) => {
      assert.deepEqual(loadSchedules(dir), []);

      const job = addSchedule(
        {
          id: 'weekly-audit',
          name: 'Weekly Audit',
          cron: '0 6 * * 1',
          command: 'npx seoflow audit --dry-run',
          enabled: true,
        },
        dir,
      );

      assert.equal(job.id, 'weekly-audit');
      assert.ok(job.createdAt);

      const loaded = loadSchedules(dir);
      assert.equal(loaded.length, 1);
      assert.equal(loaded[0].name, 'Weekly Audit');

      const removed = removeSchedule('weekly-audit', dir);
      assert.equal(removed, true);
      assert.deepEqual(loadSchedules(dir), []);

      const removedAgain = removeSchedule('weekly-audit', dir);
      assert.equal(removedAgain, false);
    }),
  );

  it('generateGithubCronWorkflow outputs valid scheduled workflow YAML', () => {
    const yaml = generateGithubCronWorkflow({
      cron: '0 5 * * 2',
      nodeVersion: '22',
      command: 'npx seoflow audit --dry-run --limit 5',
    });

    assert.match(yaml, /cron: '0 5 \* \* 2'/);
    assert.match(yaml, /node-version: '22'/);
    assert.match(yaml, /npx seoflow audit --dry-run --limit 5/);
    assert.match(yaml, /\.seoflow\/reports\//);
    assert.match(yaml, /actions\/upload-artifact@v4/);
  });

  it('initSchedules creates default schedules.json and workflow without overwriting existing files', () =>
    withTempDir((dir) => {
      const { schedulesPath, workflowPath } = initSchedules(dir);
      assert.equal(existsSync(schedulesPath), true);
      assert.equal(existsSync(workflowPath), true);

      const schedules = loadSchedules(dir);
      assert.equal(schedules.length, 1);
      assert.equal(schedules[0].id, 'weekly-audit');

      // Customize both files and ensure initSchedules does not overwrite them
      writeFileSync(workflowPath, '# custom workflow\n', 'utf-8');
      addSchedule(
        {
          id: 'custom-job',
          name: 'Custom',
          cron: '0 1 * * *',
          command: 'npx seoflow status',
          enabled: true,
        },
        dir,
      );

      initSchedules(dir);
      assert.equal(readFileSync(workflowPath, 'utf-8'), '# custom workflow\n');
      assert.equal(loadSchedules(dir).length, 2);
    }),
  );
});
