/**
 * Approval gates and notification adapters (Webhook, Slack, Telegram).
 */
import fs from 'node:fs';
import path from 'node:path';
import { loadPolicyFromConfig, recordActivity } from '../agents/policy';
import type { CapabilityLevel } from '../agents/types';

export type NotificationChannel = 'webhook' | 'slack' | 'telegram';

export interface NotificationConfig {
  channel: NotificationChannel;
  webhookUrl?: string;
  botToken?: string;
  chatId?: string;
}

export interface PendingApproval {
  id: string;
  agentId: string;
  slug?: string;
  capability: CapabilityLevel;
  summary: string;
  proposedChanges: string[];
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  resolvedAt?: string;
}

let _approvalCounter = 0;

function nextApprovalId(): string {
  _approvalCounter++;
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 6);
  return `apr-${ts}-${rand}-${_approvalCounter}`;
}

function getApprovalsPath(cwd?: string): string {
  const baseDir = cwd ?? process.cwd();
  return path.join(baseDir, '.seoflow', 'data', 'approvals.json');
}

/**
 * Load pending/resolved approval requests from `.seoflow/data/approvals.json`.
 */
export function loadApprovals(cwd?: string): PendingApproval[] {
  const filePath = getApprovalsPath(cwd);
  if (!fs.existsSync(filePath)) {
    return [];
  }

  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    return Array.isArray(parsed) ? (parsed as PendingApproval[]) : [];
  } catch {
    return [];
  }
}

/**
 * Persist approval requests to `.seoflow/data/approvals.json`.
 */
export function saveApprovals(items: PendingApproval[], cwd?: string): void {
  const filePath = getApprovalsPath(cwd);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(items, null, 2), 'utf-8');
}

/**
 * Create and persist a new pending approval request.
 */
export function createApprovalRequest(
  input: Omit<PendingApproval, 'id' | 'status' | 'createdAt'>,
  cwd?: string,
): PendingApproval {
  const approvals = loadApprovals(cwd);
  const entry: PendingApproval = {
    id: nextApprovalId(),
    ...input,
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
  approvals.push(entry);
  saveApprovals(approvals, cwd);
  return entry;
}

/**
 * Approve or reject an existing approval request by ID.
 * Returns `null` if no matching approval request is found.
 */
export function resolveApproval(
  id: string,
  decision: 'approved' | 'rejected',
  cwd?: string,
): PendingApproval | null {
  const approvals = loadApprovals(cwd);
  const target = approvals.find((item) => item.id === id);
  if (!target) {
    return null;
  }

  target.status = decision;
  target.resolvedAt = new Date().toISOString();
  saveApprovals(approvals, cwd);
  return target;
}

function buildChannelRequest(
  payload: { title: string; message: string; agentId?: string },
  config: NotificationConfig,
): { url: string; body: unknown } | { error: string } {
  if (config.channel === 'slack') {
    if (!config.webhookUrl) {
      return { error: 'Missing webhookUrl for Slack notification channel.' };
    }
    return {
      url: config.webhookUrl,
      body: { text: `*${payload.title}*\n${payload.message}` },
    };
  }

  if (config.channel === 'telegram') {
    if (!config.chatId) {
      return { error: 'Missing chatId for Telegram notification channel.' };
    }
    const url =
      config.webhookUrl ??
      (config.botToken
        ? `https://api.telegram.org/bot${config.botToken}/sendMessage`
        : undefined);
    if (!url) {
      return { error: 'Missing botToken or webhookUrl for Telegram notification channel.' };
    }
    return {
      url,
      body: {
        chat_id: config.chatId,
        text: `${payload.title}\n${payload.message}`,
      },
    };
  }

  if (!config.webhookUrl) {
    return { error: 'Missing webhookUrl for webhook notification channel.' };
  }
  return {
    url: config.webhookUrl,
    body: payload,
  };
}

/**
 * Send a notification via Webhook, Slack, or Telegram if `allowedComms` policy permits it.
 */
export async function sendNotification(
  payload: { title: string; message: string; agentId?: string },
  config: NotificationConfig,
  options?: { cwd?: string; fetchFn?: typeof fetch },
): Promise<{ sent: boolean; blockedByPolicy?: string; status?: number; error?: string }> {
  const cwd = options?.cwd;
  const policy = loadPolicyFromConfig(cwd);
  const agentId = payload.agentId ?? 'notifications';

  if (!policy.allowedComms) {
    const reason = 'allowedComms is false';
    recordActivity(
      {
        agentId,
        action: `notify:${config.channel}`,
        capability: 'publish',
        allowed: false,
        detail: reason,
      },
      cwd,
    );
    return { sent: false, blockedByPolicy: reason };
  }

  const req = buildChannelRequest(payload, config);
  if ('error' in req) {
    return { sent: false, error: req.error };
  }

  const doFetch = options?.fetchFn ?? fetch;
  try {
    const res = await doFetch(req.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req.body),
    });

    if (!res.ok) {
      const err = `HTTP ${res.status}`;
      recordActivity(
        {
          agentId,
          action: `notify:${config.channel}:failed`,
          capability: 'publish',
          allowed: true,
          detail: err,
        },
        cwd,
      );
      return { sent: false, status: res.status, error: err };
    }

    recordActivity(
      {
        agentId,
        action: `notify:${config.channel}`,
        capability: 'publish',
        allowed: true,
        detail: payload.title,
      },
      cwd,
    );
    return { sent: true, status: res.status };
  } catch (e) {
    const err = e instanceof Error ? e.message : String(e);
    recordActivity(
      {
        agentId,
        action: `notify:${config.channel}:error`,
        capability: 'publish',
        allowed: true,
        detail: err,
      },
      cwd,
    );
    return { sent: false, error: err };
  }
}
