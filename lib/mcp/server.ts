/**
 * SeoFlow MCP Server — zero-dependency JSON-RPC 2.0 server over stdio.
 *
 * Exposes SeoFlow pipeline status, specialist agents, brain memory,
 * scheduled workflows, and agent activity logs to MCP clients.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { readBrainSummary } from '../brain';
import { addSchedule, loadSchedules } from '../scheduler';
import { checkForUpdates, getCurrentVersion } from '../update-checker';

export interface JsonRpcRequest {
  jsonrpc: '2.0';
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcError {
  code: number;
  message: string;
  data?: unknown;
}

export interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: unknown;
  error?: JsonRpcError;
}

export interface McpDeps {
  cwd?: string;
  agentsDir?: string;
}

interface McpToolDef {
  name: string;
  description: string;
  inputSchema: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
  };
}

const PROTOCOL_VERSION = '2024-11-05';
const SERVER_INFO = {
  name: 'seoflow',
  version: getCurrentVersion(),
};

const TOOLS: McpToolDef[] = [
  {
    name: 'seoflow_status',
    description: 'Get SeoFlow pipeline state and brain summary.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'seoflow_list_agents',
    description: 'List available SeoFlow specialist agents from agents/*.md.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'seoflow_brain_read',
    description: 'Read .seoflow/brain/hot.md and recent .seoflow/brain/log.md lines.',
    inputSchema: {
      type: 'object',
      properties: {
        logLines: {
          type: 'number',
          description: 'Maximum number of recent log.md lines to return (default 50).',
        },
      },
    },
  },
  {
    name: 'seoflow_schedules_list',
    description: 'List configured scheduled workflows from .seoflow/data/schedules.json.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'seoflow_schedule_add',
    description: 'Add or update a scheduled SeoFlow workflow.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Unique schedule identifier.' },
        name: { type: 'string', description: 'Human-readable schedule name.' },
        cron: { type: 'string', description: '5-field cron expression.' },
        command: { type: 'string', description: 'CLI command to execute.' },
        capability: { type: 'string', description: 'Optional SeoFlow capability or agent name.' },
        enabled: { type: 'boolean', description: 'Whether the schedule is enabled (default true).' },
      },
      required: ['id', 'cron', 'command'],
    },
  },
  {
    name: 'seoflow_activity_log',
    description: 'Read recent entries from .seoflow/data/agent-activity.jsonl.',
    inputSchema: {
      type: 'object',
      properties: {
        limit: {
          type: 'number',
          description: 'Maximum number of recent activity entries to return (default 20).',
        },
      },
    },
  },
  {
    name: 'seoflow_check_update',
    description: 'Check if a newer version of SeoFlow is available on npm or GitHub.',
    inputSchema: {
      type: 'object',
      properties: {
        force: {
          type: 'boolean',
          description: 'Bypass the 24-hour cache and check remotely right now.',
        },
      },
    },
  },
  {
    name: 'seoflow_apply_update',
    description: 'Update SeoFlow via .seoflow/update.sh (for repo installs) or npm install -g @imsankz/seoflow@latest.',
    inputSchema: {
      type: 'object',
      properties: {
        confirm: {
          type: 'boolean',
          description: 'Set true to execute the update; omit or false to preview the update command.',
        },
      },
    },
  },
];

function okResponse(id: string | number | null, result: unknown): JsonRpcResponse {
  return { jsonrpc: '2.0', id, result };
}

function errResponse(
  id: string | number | null,
  code: number,
  message: string,
  data?: unknown,
): JsonRpcResponse {
  return {
    jsonrpc: '2.0',
    id,
    error: data !== undefined ? { code, message, data } : { code, message },
  };
}

function textResult(payload: unknown): { content: Array<{ type: 'text'; text: string }> } {
  const text = typeof payload === 'string' ? payload : JSON.stringify(payload, null, 2);
  return {
    content: [{ type: 'text', text }],
  };
}

function readJsonIfExists(filePath: string): unknown | null {
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  } catch {
    return null;
  }
}

function parseAgentFrontmatter(raw: string, fallbackName: string): {
  name: string;
  description: string;
} {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) {
    return { name: fallbackName, description: '' };
  }
  const block = match[1];
  const nameMatch = block.match(/^name:\s*(.+)$/m);
  const descMatch = block.match(/^description:\s*(.+)$/m);
  return {
    name: nameMatch ? nameMatch[1].trim().replace(/^["']|["']$/g, '') : fallbackName,
    description: descMatch ? descMatch[1].trim().replace(/^["']|["']$/g, '') : '',
  };
}

function listAgents(agentsDir: string): Array<{ name: string; description: string; file: string }> {
  if (!fs.existsSync(agentsDir)) return [];
  const files = fs.readdirSync(agentsDir).filter((f) => f.endsWith('.md')).sort();
  return files.map((file) => {
    const raw = fs.readFileSync(path.join(agentsDir, file), 'utf-8');
    const fallbackName = file.replace(/\.md$/, '');
    const meta = parseAgentFrontmatter(raw, fallbackName);
    return {
      name: meta.name,
      description: meta.description,
      file,
    };
  });
}

async function handleToolCall(
  name: string,
  args: Record<string, unknown>,
  deps: McpDeps,
): Promise<{ ok: true; value: unknown } | { ok: false; code: number; message: string }> {
  const cwd = deps.cwd ?? process.cwd();
  const agentsDir = deps.agentsDir ?? path.join(cwd, 'agents');

  switch (name) {
    case 'seoflow_status': {
      const statePath = path.join(cwd, '.seoflow', 'data', 'pipeline-state.json');
      const pipelineState = readJsonIfExists(statePath);
      let brainSummary: string;
      if (path.resolve(cwd) === path.resolve(process.cwd())) {
        brainSummary = readBrainSummary();
      } else {
        const hotPath = path.join(cwd, '.seoflow', 'brain', 'hot.md');
        brainSummary = fs.existsSync(hotPath)
          ? fs.readFileSync(hotPath, 'utf-8')
          : 'No brain state initialized.';
      }
      return {
        ok: true,
        value: textResult({ pipelineState, brainSummary }),
      };
    }

    case 'seoflow_list_agents': {
      const agents = listAgents(agentsDir);
      return {
        ok: true,
        value: textResult({ count: agents.length, agents }),
      };
    }

    case 'seoflow_brain_read': {
      const logLinesLimit =
        typeof args.logLines === 'number' && args.logLines > 0 ? Math.floor(args.logLines) : 50;
      const hotPath = path.join(cwd, '.seoflow', 'brain', 'hot.md');
      const logPath = path.join(cwd, '.seoflow', 'brain', 'log.md');
      const hot = fs.existsSync(hotPath) ? fs.readFileSync(hotPath, 'utf-8') : null;
      const logLines = fs.existsSync(logPath)
        ? fs
            .readFileSync(logPath, 'utf-8')
            .split(/\r?\n/)
            .filter((line) => line.length > 0)
            .slice(-logLinesLimit)
        : [];
      return {
        ok: true,
        value: textResult({ hot, logLines }),
      };
    }

    case 'seoflow_schedules_list': {
      const schedules = loadSchedules(cwd);
      return {
        ok: true,
        value: textResult({ count: schedules.length, schedules }),
      };
    }

    case 'seoflow_schedule_add': {
      const id = typeof args.id === 'string' ? args.id.trim() : '';
      const cron = typeof args.cron === 'string' ? args.cron.trim() : '';
      const command = typeof args.command === 'string' ? args.command.trim() : '';
      if (!id || !cron || !command) {
        return {
          ok: false,
          code: -32602,
          message: 'Invalid params: id, cron, and command are required strings.',
        };
      }
      const capability = typeof args.capability === 'string' ? args.capability.trim() : '';
      const nameVal =
        typeof args.name === 'string' && args.name.trim()
          ? args.name.trim()
          : capability || id;
      const enabled = typeof args.enabled === 'boolean' ? args.enabled : true;

      const job = addSchedule(
        {
          id,
          name: nameVal,
          cron,
          command,
          enabled,
        },
        cwd,
      );
      return {
        ok: true,
        value: textResult({ added: job }),
      };
    }

    case 'seoflow_activity_log': {
      const limit = typeof args.limit === 'number' && args.limit > 0 ? Math.floor(args.limit) : 20;
      const logPath = path.join(cwd, '.seoflow', 'data', 'agent-activity.jsonl');
      if (!fs.existsSync(logPath)) {
        return {
          ok: true,
          value: textResult({ count: 0, entries: [] }),
        };
      }
      const lines = fs
        .readFileSync(logPath, 'utf-8')
        .split(/\r?\n/)
        .filter((line) => line.trim().length > 0)
        .slice(-limit);
      const entries = lines.map((line) => {
        try {
          return JSON.parse(line);
        } catch {
          return { raw: line };
        }
      });
      return {
        ok: true,
        value: textResult({ count: entries.length, entries }),
      };
    }

    case 'seoflow_check_update': {
      const force = typeof args.force === 'boolean' ? args.force : false;
      const result = await checkForUpdates({ cwd, force });
      const hasLocalUpdater = fs.existsSync(path.join(cwd, '.seoflow', 'update.sh'));
      return {
        ok: true,
        value: textResult({
          ...result,
          updateCommands: hasLocalUpdater
            ? ['bash .seoflow/update.sh', 'npm install -g @imsankz/seoflow@latest']
            : ['npm install -g @imsankz/seoflow@latest'],
        }),
      };
    }

    case 'seoflow_apply_update': {
      const confirm = typeof args.confirm === 'boolean' ? args.confirm : false;
      const localUpdater = path.join(cwd, '.seoflow', 'update.sh');
      const hasLocalUpdater = fs.existsSync(localUpdater);
      const command = hasLocalUpdater
        ? 'bash .seoflow/update.sh'
        : 'npm install -g @imsankz/seoflow@latest';

      if (!confirm) {
        return {
          ok: true,
          value: textResult({
            applied: false,
            dryRun: true,
            command,
            message: 'Pass confirm: true to run the update command.',
          }),
        };
      }

      try {
        const output = hasLocalUpdater
          ? execFileSync('bash', [localUpdater], { cwd, encoding: 'utf8', timeout: 120_000 })
          : execFileSync('npm', ['install', '-g', '@imsankz/seoflow@latest'], {
              cwd,
              encoding: 'utf8',
              timeout: 120_000,
            });
        return {
          ok: true,
          value: textResult({
            applied: true,
            command,
            output: output.slice(-2000),
          }),
        };
      } catch (err) {
        return {
          ok: false,
          code: -32603,
          message: `Update failed (${command}): ${err instanceof Error ? err.message : String(err)}`,
        };
      }
    }

    default:
      return {
        ok: false,
        code: -32602,
        message: `Unknown tool: ${name}`,
      };
  }
}

/**
 * Pure, testable JSON-RPC 2.0 request handler for the SeoFlow MCP server.
 * Returns `null` for notifications (requests with no response expected).
 */
export async function handleMcpRequest(
  req: JsonRpcRequest,
  deps: McpDeps = {},
): Promise<JsonRpcResponse | null> {
  const id = req.id ?? null;

  switch (req.method) {
    case 'initialize':
      return okResponse(id, {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: SERVER_INFO,
      });

    case 'notifications/initialized':
      return null;

    case 'ping':
      return okResponse(id, {});

    case 'tools/list':
      return okResponse(id, { tools: TOOLS });

    case 'tools/call': {
      const params = req.params ?? {};
      const toolName = typeof params.name === 'string' ? params.name : '';
      if (!toolName) {
        return errResponse(id, -32602, 'Invalid params: tool name is required.');
      }
      const args =
        params.arguments && typeof params.arguments === 'object' && !Array.isArray(params.arguments)
          ? (params.arguments as Record<string, unknown>)
          : {};
      const outcome = await handleToolCall(toolName, args, deps);
      if (!outcome.ok) {
        return errResponse(id, outcome.code, outcome.message);
      }
      return okResponse(id, outcome.value);
    }

    default:
      if (req.id === undefined) {
        return null;
      }
      return errResponse(id, -32601, `Method not found: ${req.method}`);
  }
}

/** Start the MCP server reading newline-delimited JSON-RPC from stdin and writing to stdout. */
export function startMcpServer(deps: McpDeps = {}): void {
  const rl = readline.createInterface({
    input: process.stdin,
    crlfDelay: Infinity,
  });

  rl.on('line', async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;

    let req: JsonRpcRequest;
    try {
      req = JSON.parse(trimmed) as JsonRpcRequest;
    } catch {
      const parseErr = errResponse(null, -32700, 'Parse error');
      process.stdout.write(JSON.stringify(parseErr) + '\n');
      return;
    }

    try {
      const res = await handleMcpRequest(req, deps);
      if (res !== null) {
        process.stdout.write(JSON.stringify(res) + '\n');
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const internalErr = errResponse(req.id ?? null, -32603, 'Internal error', message);
      process.stdout.write(JSON.stringify(internalErr) + '\n');
    }
  });
}
