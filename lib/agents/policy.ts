/**
 * Zero-access capability policy enforcement and activity audit logging.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { AgentActivityEntry, AgentPolicyConfig, CapabilityLevel } from './types';

const CAPABILITY_RANK: Record<CapabilityLevel, number> = {
  read: 0,
  propose: 1,
  mutate: 2,
  publish: 3,
};

export const DEFAULT_POLICY: AgentPolicyConfig = {
  defaultLevel: 'read',
  allowedComms: false,
};

let _activityCounter = 0;
function nextActivityId(): string {
  _activityCounter++;
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 6);
  return `act-${ts}-${rand}-${_activityCounter}`;
}

function isCapabilityLevel(value: unknown): value is CapabilityLevel {
  return value === 'read' || value === 'propose' || value === 'mutate' || value === 'publish';
}

/**
 * Check whether `agentId` is granted at least `required` capability.
 * Defaults to `read` (zero-access by default).
 */
export function checkCapability(
  agentId: string,
  required: CapabilityLevel,
  policy?: AgentPolicyConfig,
): { allowed: boolean; granted: CapabilityLevel; reason?: string } {
  const effectivePolicy = policy ?? DEFAULT_POLICY;
  const agentRule = effectivePolicy.agents?.[agentId];
  const granted: CapabilityLevel = isCapabilityLevel(agentRule?.level)
    ? agentRule.level
    : isCapabilityLevel(effectivePolicy.defaultLevel)
      ? effectivePolicy.defaultLevel
      : 'read';

  const allowed = CAPABILITY_RANK[granted] >= CAPABILITY_RANK[required];
  if (allowed) {
    return { allowed: true, granted };
  }

  return {
    allowed: false,
    granted,
    reason: `Policy denied "${agentId}": requires "${required}" capability, but only "${granted}" is granted.`,
  };
}

/**
 * Load agent capability policy from `seoflow.config.json` `permissions` field if present.
 * Otherwise returns the zero-access default `{ defaultLevel: 'read', allowedComms: false }`.
 */
export function loadPolicyFromConfig(cwd?: string): AgentPolicyConfig {
  const baseDir = cwd ?? process.cwd();
  const configPath = path.join(baseDir, 'seoflow.config.json');
  if (!fs.existsSync(configPath)) {
    return { ...DEFAULT_POLICY };
  }

  try {
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as {
      permissions?: Partial<AgentPolicyConfig>;
    };
    const perms = raw?.permissions;
    if (!perms || typeof perms !== 'object') {
      return { ...DEFAULT_POLICY };
    }

    return {
      defaultLevel: isCapabilityLevel(perms.defaultLevel) ? perms.defaultLevel : 'read',
      allowedComms: typeof perms.allowedComms === 'boolean' ? perms.allowedComms : false,
      agents: perms.agents && typeof perms.agents === 'object' ? perms.agents : undefined,
    };
  } catch {
    return { ...DEFAULT_POLICY };
  }
}

function getActivityLogPath(cwd?: string): string {
  const baseDir = cwd ?? process.cwd();
  return path.join(baseDir, '.seoflow', 'data', 'agent-activity.jsonl');
}

/**
 * Append a single agent activity entry as JSONL to `.seoflow/data/agent-activity.jsonl`.
 */
export function recordActivity(
  entry: Omit<AgentActivityEntry, 'id' | 'timestamp'>,
  cwd?: string,
): AgentActivityEntry {
  const fullEntry: AgentActivityEntry = {
    id: nextActivityId(),
    timestamp: new Date().toISOString(),
    ...entry,
  };

  const logPath = getActivityLogPath(cwd);
  fs.mkdirSync(path.dirname(logPath), { recursive: true });
  fs.appendFileSync(logPath, `${JSON.stringify(fullEntry)}\n`, 'utf-8');
  return fullEntry;
}

/**
 * Read entries from `.seoflow/data/agent-activity.jsonl`.
 * When `limit` is provided, returns the most recent `limit` entries.
 */
export function readActivityLog(limit?: number, cwd?: string): AgentActivityEntry[] {
  const logPath = getActivityLogPath(cwd);
  if (!fs.existsSync(logPath)) {
    return [];
  }

  const raw = fs.readFileSync(logPath, 'utf-8');
  const entries: AgentActivityEntry[] = [];
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      entries.push(JSON.parse(trimmed) as AgentActivityEntry);
    } catch {
      // Skip malformed JSONL lines
    }
  }

  if (limit !== undefined && limit >= 0) {
    return limit === 0 ? [] : entries.slice(-limit);
  }
  return entries;
}
