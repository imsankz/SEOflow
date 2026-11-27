/**
 * Event-driven trigger rules — evaluate metric conditions and dispatch agents.
 */
import fs from 'node:fs';
import path from 'node:path';
import { runAgent } from '../agents/runner';
import type { AgentRunResult, CapabilityLevel } from '../agents/types';

export interface TriggerCondition {
  metric: string;
  op: 'gt' | 'lt' | 'eq';
  value: number;
}

export interface TriggerRule {
  id: string;
  name: string;
  event: string;
  condition: TriggerCondition;
  action: {
    agentId: string;
    goal: string;
    requiredCapability?: CapabilityLevel;
  };
  enabled: boolean;
  createdAt: string;
}

function getTriggersPath(cwd?: string): string {
  const baseDir = cwd ?? process.cwd();
  return path.join(baseDir, '.seoflow', 'data', 'triggers.json');
}

/**
 * Load trigger rules from `.seoflow/data/triggers.json`.
 */
export function loadTriggers(cwd?: string): TriggerRule[] {
  const filePath = getTriggersPath(cwd);
  if (!fs.existsSync(filePath)) {
    return [];
  }

  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    return Array.isArray(parsed) ? (parsed as TriggerRule[]) : [];
  } catch {
    return [];
  }
}

/**
 * Persist trigger rules to `.seoflow/data/triggers.json`.
 */
export function saveTriggers(rules: TriggerRule[], cwd?: string): void {
  const filePath = getTriggersPath(cwd);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(rules, null, 2), 'utf-8');
}

/**
 * Add and persist a new trigger rule.
 */
export function addTrigger(
  input: Omit<TriggerRule, 'createdAt'>,
  cwd?: string,
): TriggerRule {
  const rules = loadTriggers(cwd);
  const rule: TriggerRule = {
    ...input,
    createdAt: new Date().toISOString(),
  };
  rules.push(rule);
  saveTriggers(rules, cwd);
  return rule;
}

function matchesCondition(
  actual: number | undefined,
  condition: TriggerCondition,
): boolean {
  if (typeof actual !== 'number' || Number.isNaN(actual)) {
    return false;
  }

  switch (condition.op) {
    case 'gt':
      return actual > condition.value;
    case 'lt':
      return actual < condition.value;
    case 'eq':
      return actual === condition.value;
  }
}

/**
 * Evaluate enabled trigger rules matching `event` against `metrics`.
 * Invokes `runAgent` for each matched rule.
 */
export async function evaluateTriggers(
  event: string,
  metrics: Record<string, number>,
  cwd?: string,
): Promise<Array<{ ruleId: string; matched: boolean; agentResult?: AgentRunResult }>> {
  const rules = loadTriggers(cwd).filter(
    (rule) => rule.enabled && rule.event === event,
  );

  const results: Array<{
    ruleId: string;
    matched: boolean;
    agentResult?: AgentRunResult;
  }> = [];

  for (const rule of rules) {
    const matched = matchesCondition(metrics[rule.condition.metric], rule.condition);
    if (!matched) {
      results.push({ ruleId: rule.id, matched: false });
      continue;
    }

    const agentResult = await runAgent(
      {
        agentId: rule.action.agentId,
        goal: rule.action.goal,
        requiredCapability: rule.action.requiredCapability ?? 'read',
      },
      cwd,
    );

    results.push({ ruleId: rule.id, matched: true, agentResult });
  }

  return results;
}
