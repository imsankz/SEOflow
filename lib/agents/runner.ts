/**
 * Multi-agent runner — discovers agent definitions, enforces capability policies,
 * shares upstream artifacts, and invokes the configured LLM provider.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { selectProvider } from '../providers';
import { emitArtifact, readArtifactsForRun } from './artifacts';
import { checkCapability, loadPolicyFromConfig, recordActivity } from './policy';
import type { AgentArtifact, AgentRunOptions, AgentRunResult } from './types';

export interface AgentDescriptor {
  id: string;
  name: string;
  description: string;
  path: string;
}

function getPackageAgentsDir(): string {
  const thisFile = fileURLToPath(import.meta.url);
  return path.resolve(path.dirname(thisFile), '..', '..', 'agents');
}

function getAgentSearchDirs(cwd?: string): string[] {
  const baseDir = cwd ?? process.cwd();
  const candidates = [
    path.join(baseDir, '.seoflow', 'agents'),
    path.join(baseDir, 'agents'),
    getPackageAgentsDir(),
  ];
  return Array.from(new Set(candidates));
}

function parseAgentMarkdown(filePath: string, fallbackId: string): {
  name: string;
  description: string;
  body: string;
} {
  const raw = fs.readFileSync(filePath, 'utf-8');
  let name = fallbackId;
  let description = '';
  let body = raw;

  const fmMatch = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (fmMatch) {
    const frontmatter = fmMatch[1];
    body = fmMatch[2].trim();
    for (const line of frontmatter.split(/\r?\n/)) {
      const nameMatch = line.match(/^name:\s*(.+)$/);
      if (nameMatch) {
        name = nameMatch[1].trim().replace(/^['"]|['"]$/g, '');
      }
      const descMatch = line.match(/^description:\s*(.+)$/);
      if (descMatch) {
        description = descMatch[1].trim().replace(/^['"]|['"]$/g, '');
      }
    }
  } else {
    const titleMatch = raw.match(/^#\s+(.+)$/m);
    if (titleMatch) {
      name = titleMatch[1].trim();
    }
  }

  return { name, description, body };
}

/**
 * Scan `agents/*.md` (and `.seoflow/agents/*.md` if present) and return agent descriptors.
 */
export function listAvailableAgents(cwd?: string): AgentDescriptor[] {
  const byId = new Map<string, AgentDescriptor>();

  for (const dir of getAgentSearchDirs(cwd)) {
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir)) {
      if (!file.endsWith('.md')) continue;
      const id = file.slice(0, -3);
      if (byId.has(id)) continue;
      const fullPath = path.join(dir, file);
      const parsed = parseAgentMarkdown(fullPath, id);
      byId.set(id, {
        id,
        name: parsed.name,
        description: parsed.description,
        path: fullPath,
      });
    }
  }

  return Array.from(byId.values()).sort((a, b) => a.id.localeCompare(b.id));
}

function findAgentFile(agentId: string, cwd?: string): string | null {
  const filename = agentId.endsWith('.md') ? agentId : `${agentId}.md`;
  for (const dir of getAgentSearchDirs(cwd)) {
    const candidate = path.join(dir, filename);
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function extractStructuredResponse(text: string): {
  summary: string;
  proposals: string[];
  data: Record<string, unknown> | null;
} {
  const jsonFence = text.match(/```json\s*([\s\S]*?)```/i);
  if (jsonFence) {
    try {
      const parsed = JSON.parse(jsonFence[1].trim()) as Record<string, unknown>;
      const summary = typeof parsed.summary === 'string' ? parsed.summary : text.slice(0, 240);
      const proposals = Array.isArray(parsed.proposals)
        ? parsed.proposals.filter((p): p is string => typeof p === 'string')
        : [];
      return { summary, proposals, data: parsed };
    } catch {
      // Fall through to plain text parsing
    }
  }

  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const proposals = lines
    .filter((l) => /^[-*]\s+/.test(l))
    .map((l) => l.replace(/^[-*]\s+/, ''))
    .slice(0, 10);

  return {
    summary: lines[0] ?? text.slice(0, 240),
    proposals,
    data: null,
  };
}

/**
 * Execute an agent with zero-access policy enforcement, upstream artifact context,
 * and graceful degradation when no AI provider is configured.
 */
export async function runAgent(
  options: AgentRunOptions,
  cwd?: string,
): Promise<AgentRunResult> {
  const baseDir = cwd ?? process.cwd();
  const requiredCapability = options.requiredCapability ?? 'read';
  const policy = options.policy ?? loadPolicyFromConfig(baseDir);

  const check = checkCapability(options.agentId, requiredCapability, policy);
  if (!check.allowed) {
    recordActivity(
      {
        agentId: options.agentId,
        action: 'run',
        capability: requiredCapability,
        allowed: false,
        slug: options.slug,
        detail: check.reason,
      },
      baseDir,
    );

    return {
      agentId: options.agentId,
      success: false,
      summary: check.reason ?? 'Blocked by capability policy',
      proposals: [],
      artifacts: [],
      blockedByPolicy: check.reason,
    };
  }

  if (options.dryRun) {
    recordActivity(
      {
        agentId: options.agentId,
        action: 'dry-run',
        capability: requiredCapability,
        allowed: true,
        slug: options.slug,
        detail: options.goal,
      },
      baseDir,
    );

    return {
      agentId: options.agentId,
      success: true,
      summary: `[dry-run] Would run agent "${options.agentId}" with "${requiredCapability}" capability.`,
      proposals: [],
      artifacts: [],
    };
  }

  const agentFile = findAgentFile(options.agentId, baseDir);
  if (!agentFile) {
    const err = `Agent definition not found for "${options.agentId}".`;
    recordActivity(
      {
        agentId: options.agentId,
        action: 'run',
        capability: requiredCapability,
        allowed: true,
        slug: options.slug,
        detail: err,
      },
      baseDir,
    );

    return {
      agentId: options.agentId,
      success: false,
      summary: err,
      proposals: [],
      artifacts: [],
      error: err,
    };
  }

  const parsedAgent = parseAgentMarkdown(agentFile, options.agentId);
  const upstreamArtifacts = options.runId
    ? readArtifactsForRun(options.runId, baseDir)
    : [];

  let provider;
  try {
    provider = await selectProvider();
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    recordActivity(
      {
        agentId: options.agentId,
        action: 'run:skipped',
        capability: requiredCapability,
        allowed: true,
        slug: options.slug,
        detail: `No AI provider available: ${msg}`,
      },
      baseDir,
    );

    return {
      agentId: options.agentId,
      success: false,
      summary: `Skipped "${options.agentId}": no AI provider configured.`,
      proposals: [],
      artifacts: [],
      error: msg,
    };
  }

  const contextLines: string[] = [`Goal: ${options.goal}`];
  if (options.slug) contextLines.push(`Target slug: ${options.slug}`);
  contextLines.push(`Granted capability: ${check.granted}`);

  if (upstreamArtifacts.length > 0) {
    contextLines.push('', 'Upstream artifacts:');
    for (const art of upstreamArtifacts) {
      contextLines.push(`- [${art.fromAgent}] (${art.kind}): ${art.summary}`);
    }
  }

  try {
    const chatResult = await provider.chat({
      tier: 'synthesis',
      systemPrompt: parsedAgent.body,
      messages: [{ role: 'user', content: contextLines.join('\n') }],
    });

    if (!chatResult || !chatResult.text) {
      const err = `Provider "${provider.name}" returned an empty response.`;
      recordActivity(
        {
          agentId: options.agentId,
          action: 'run:failed',
          capability: requiredCapability,
          allowed: true,
          slug: options.slug,
          detail: err,
        },
        baseDir,
      );

      return {
        agentId: options.agentId,
        success: false,
        summary: err,
        proposals: [],
        artifacts: [],
        provider: provider.id,
        error: err,
      };
    }

    const extracted = extractStructuredResponse(chatResult.text);
    const artifacts: AgentArtifact[] = [];

    if (options.runId || extracted.data) {
      const artifact = emitArtifact(
        {
          runId: options.runId ?? 'ad-hoc',
          fromAgent: options.agentId,
          kind: 'agent-output',
          slug: options.slug,
          summary: extracted.summary,
          data: extracted.data ?? {
            proposals: extracted.proposals,
            text: chatResult.text,
          },
        },
        baseDir,
      );
      artifacts.push(artifact);
    }

    recordActivity(
      {
        agentId: options.agentId,
        action: 'run:succeeded',
        capability: requiredCapability,
        allowed: true,
        slug: options.slug,
        detail: extracted.summary,
      },
      baseDir,
    );

    return {
      agentId: options.agentId,
      success: true,
      summary: extracted.summary,
      proposals: extracted.proposals,
      artifacts,
      provider: provider.id,
    };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    recordActivity(
      {
        agentId: options.agentId,
        action: 'run:error',
        capability: requiredCapability,
        allowed: true,
        slug: options.slug,
        detail: msg,
      },
      baseDir,
    );

    return {
      agentId: options.agentId,
      success: false,
      summary: `Agent "${options.agentId}" failed: ${msg}`,
      proposals: [],
      artifacts: [],
      provider: provider.id,
      error: msg,
    };
  }
}
