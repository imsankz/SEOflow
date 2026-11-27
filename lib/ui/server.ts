/**
 * Zero-dependency Local Workspace Dashboard UI server.
 *
 * Serves an interactive HTML dashboard on `/` and JSON API endpoints under `/api/*`
 * backed by `.seoflow/data/` and `.seoflow/reports/`.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { listArtifacts, readActivityLog } from '../agents';
import { getCachedUpdateStatus, getCurrentVersion } from '../update-checker';

export interface ApprovalItem {
  id: string;
  title?: string;
  description?: string;
  agentId?: string;
  action?: string;
  slug?: string;
  status: 'pending' | 'approved' | 'rejected' | string;
  createdAt?: string;
  resolvedAt?: string;
  [key: string]: unknown;
}

export interface PipelineStateSummary {
  version?: number;
  lastUpdated?: string;
  currentPhase?: string;
  status: string;
  assignments?: unknown[];
  [key: string]: unknown;
}

export interface ScheduleSummary {
  id: string;
  name: string;
  cron: string;
  command: string;
  enabled: boolean;
  lastRunAt?: string;
  createdAt?: string;
}

export interface UiServerOptions {
  port?: number;
  cwd?: string;
}

const DEFAULT_PORT = 4310;
const APPROVAL_ACTION_RE = /^\/api\/approvals\/([^/]+)\/(approve|reject)$/;

function readJsonFile<T>(filePath: string, fallback: T): T {
  if (!fs.existsSync(filePath)) {
    return fallback;
  }
  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function getDataPath(cwd: string, filename: string): string {
  return path.join(cwd, '.seoflow', 'data', filename);
}

function readPipelineState(cwd: string): PipelineStateSummary {
  const fallback: PipelineStateSummary = {
    status: 'idle',
    currentPhase: 'intake',
    assignments: [],
  };
  const parsed = readJsonFile<PipelineStateSummary | null>(
    getDataPath(cwd, 'pipeline-state.json'),
    null,
  );
  if (!parsed || typeof parsed !== 'object') {
    return fallback;
  }
  return {
    ...parsed,
    status: typeof parsed.status === 'string' ? parsed.status : 'idle',
    assignments: Array.isArray(parsed.assignments) ? parsed.assignments : [],
  };
}

function readSchedules(cwd: string): ScheduleSummary[] {
  const parsed = readJsonFile<unknown>(getDataPath(cwd, 'schedules.json'), []);
  return Array.isArray(parsed) ? (parsed as ScheduleSummary[]) : [];
}

function readApprovals(cwd: string): ApprovalItem[] {
  const parsed = readJsonFile<unknown>(getDataPath(cwd, 'approvals.json'), []);
  return Array.isArray(parsed) ? (parsed as ApprovalItem[]) : [];
}

function writeApprovals(cwd: string, approvals: ApprovalItem[]): void {
  const filePath = getDataPath(cwd, 'approvals.json');
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(approvals, null, 2) + '\n', 'utf-8');
}

function listReports(cwd: string): string[] {
  const reportsDir = path.join(cwd, '.seoflow', 'reports');
  if (!fs.existsSync(reportsDir)) {
    return [];
  }
  try {
    return fs
      .readdirSync(reportsDir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
      .map((entry) => entry.name)
      .sort();
  } catch {
    return [];
  }
}

function sendJson(res: http.ServerResponse, statusCode: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function sendHtml(res: http.ServerResponse, statusCode: number, html: string): void {
  res.writeHead(statusCode, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(html);
}

function buildOverview(cwd: string) {
  const pipeline = readPipelineState(cwd);
  const activity = readActivityLog(undefined, cwd);
  const artifacts = listArtifacts(undefined, cwd);
  const approvals = readApprovals(cwd);
  const schedules = readSchedules(cwd);
  const reports = listReports(cwd);
  const pendingApprovals = approvals.filter((item) => item.status === 'pending').length;
  const currentVersion = getCurrentVersion(cwd);
  const cachedUpdate = getCachedUpdateStatus(cwd, currentVersion);

  return {
    version: currentVersion,
    update: cachedUpdate
      ? {
          updateAvailable: cachedUpdate.updateAvailable,
          latestVersion: cachedUpdate.latestVersion,
          checkedAt: cachedUpdate.checkedAt,
        }
      : null,
    pipeline: {
      status: pipeline.status,
      currentPhase: pipeline.currentPhase ?? 'intake',
      lastUpdated: pipeline.lastUpdated ?? null,
      assignmentCount: Array.isArray(pipeline.assignments) ? pipeline.assignments.length : 0,
    },
    counts: {
      activity: activity.length,
      artifacts: artifacts.length,
      approvals: approvals.length,
      pendingApprovals,
      schedules: schedules.length,
      reports: reports.length,
    },
    schedules,
    reports,
  };
}

function handleApprovalDecision(
  cwd: string,
  id: string,
  action: 'approve' | 'reject',
  res: http.ServerResponse,
): void {
  const approvals = readApprovals(cwd);
  const index = approvals.findIndex((item) => item && item.id === id);
  if (index === -1) {
    sendJson(res, 404, { error: 'Approval not found', id });
    return;
  }

  const updated: ApprovalItem = {
    ...approvals[index],
    status: action === 'approve' ? 'approved' : 'rejected',
    resolvedAt: new Date().toISOString(),
  };
  approvals[index] = updated;
  writeApprovals(cwd, approvals);
  sendJson(res, 200, { ok: true, approval: updated });
}

function renderDashboardHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>SeoFlow Workspace Dashboard</title>
  <style>
    :root {
      --bg: #f6f8fa;
      --surface: #ffffff;
      --surface-alt: #f0f3f6;
      --text: #1f2328;
      --muted: #656d76;
      --border: #d0d7de;
      --accent: #0969da;
      --success: #1a7f37;
      --danger: #cf222e;
      --warn: #9a6700;
    }
    [data-theme="dark"] {
      --bg: #0d1117;
      --surface: #161b22;
      --surface-alt: #21262d;
      --text: #e6edf3;
      --muted: #8b949e;
      --border: #30363d;
      --accent: #58a6ff;
      --success: #3fb950;
      --danger: #f85149;
      --warn: #d29922;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
    }
    header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 16px 24px;
      border-bottom: 1px solid var(--border);
      background: var(--surface);
    }
    header h1 { margin: 0; font-size: 18px; font-weight: 600; }
    .header-actions { display: flex; gap: 8px; }
    button {
      cursor: pointer;
      border: 1px solid var(--border);
      background: var(--surface-alt);
      color: var(--text);
      border-radius: 6px;
      padding: 6px 12px;
      font-size: 13px;
      font-weight: 500;
    }
    button.primary { background: var(--accent); color: #fff; border-color: var(--accent); }
    button.approve { background: var(--success); color: #fff; border-color: var(--success); }
    button.reject { background: var(--danger); color: #fff; border-color: var(--danger); }
    main { max-width: 1200px; margin: 0 auto; padding: 24px; display: grid; gap: 20px; }
    .stats {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
      gap: 12px;
    }
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 16px;
    }
    .stat-label { font-size: 12px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; }
    .stat-value { font-size: 24px; font-weight: 600; margin-top: 4px; }
    .grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(360px, 1fr)); gap: 20px; }
    h2 { margin: 0 0 12px 0; font-size: 15px; font-weight: 600; }
    .list { display: flex; flex-direction: column; gap: 10px; max-height: 380px; overflow-y: auto; }
    .item {
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 10px 12px;
      background: var(--surface-alt);
      font-size: 13px;
    }
    .item-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-weight: 600; }
    .item-meta { font-size: 12px; color: var(--muted); margin-top: 4px; }
    .badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 600;
      border: 1px solid var(--border);
    }
    .badge.ok { color: var(--success); border-color: var(--success); }
    .badge.denied { color: var(--danger); border-color: var(--danger); }
    .badge.pending { color: var(--warn); border-color: var(--warn); }
    .actions { display: flex; gap: 8px; margin-top: 8px; }
    .empty { color: var(--muted); font-size: 13px; }
  </style>
</head>
<body>
  <header>
    <div style="display:flex;align-items:center;gap:10px;">
      <h1>SeoFlow Workspace Dashboard</h1>
      <span id="version-badge" class="badge">v...</span>
    </div>
    <div class="header-actions">
      <button id="refreshBtn" type="button">Refresh</button>
      <button id="themeBtn" type="button">Toggle Theme</button>
    </div>
  </header>
  <main>
    <section class="stats" id="stats">
      <div class="card"><div class="stat-label">Pipeline</div><div class="stat-value" id="stat-pipeline">-</div></div>
      <div class="card"><div class="stat-label">Activity</div><div class="stat-value" id="stat-activity">0</div></div>
      <div class="card"><div class="stat-label">Artifacts</div><div class="stat-value" id="stat-artifacts">0</div></div>
      <div class="card"><div class="stat-label">Pending Approvals</div><div class="stat-value" id="stat-approvals">0</div></div>
      <div class="card"><div class="stat-label">Schedules</div><div class="stat-value" id="stat-schedules">0</div></div>
      <div class="card"><div class="stat-label">Reports</div><div class="stat-value" id="stat-reports">0</div></div>
    </section>

    <section class="grid-2">
      <div class="card">
        <h2>Pending Approvals</h2>
        <div class="list" id="approvals-list"><div class="empty">Loading...</div></div>
      </div>
      <div class="card">
        <h2>Live Activity Feed</h2>
        <div class="list" id="activity-list"><div class="empty">Loading...</div></div>
      </div>
    </section>

    <section class="grid-2">
      <div class="card">
        <h2>Artifacts</h2>
        <div class="list" id="artifacts-list"><div class="empty">Loading...</div></div>
      </div>
      <div class="card">
        <h2>Reports &amp; Schedules</h2>
        <div class="list" id="reports-list"><div class="empty">Loading...</div></div>
      </div>
    </section>
  </main>

  <script>
    const root = document.documentElement;
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    root.setAttribute('data-theme', prefersDark ? 'dark' : 'light');

    document.getElementById('themeBtn').addEventListener('click', () => {
      const current = root.getAttribute('data-theme');
      root.setAttribute('data-theme', current === 'dark' ? 'light' : 'dark');
    });

    function esc(value) {
      return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    async function decideApproval(id, action) {
      await fetch('/api/approvals/' + encodeURIComponent(id) + '/' + action, { method: 'POST' });
      await loadAll();
    }

    async function loadAll() {
      const [overview, activity, artifacts, approvals] = await Promise.all([
        fetch('/api/overview').then((r) => r.json()),
        fetch('/api/activity').then((r) => r.json()),
        fetch('/api/artifacts').then((r) => r.json()),
        fetch('/api/approvals').then((r) => r.json()),
      ]);

      const versionBadge = document.getElementById('version-badge');
      if (versionBadge && overview.version) {
        if (overview.update && overview.update.updateAvailable && overview.update.latestVersion) {
          versionBadge.className = 'badge pending';
          versionBadge.textContent = 'v' + overview.version + ' → v' + overview.update.latestVersion + ' available';
        } else {
          versionBadge.className = 'badge ok';
          versionBadge.textContent = 'v' + overview.version;
        }
      }

      document.getElementById('stat-pipeline').textContent =
        overview.pipeline.status + ' (' + overview.pipeline.currentPhase + ')';
      document.getElementById('stat-activity').textContent = String(overview.counts.activity);
      document.getElementById('stat-artifacts').textContent = String(overview.counts.artifacts);
      document.getElementById('stat-approvals').textContent = String(overview.counts.pendingApprovals);
      document.getElementById('stat-schedules').textContent = String(overview.counts.schedules);
      document.getElementById('stat-reports').textContent = String(overview.counts.reports);

      const approvalsEl = document.getElementById('approvals-list');
      if (!approvals.length) {
        approvalsEl.innerHTML = '<div class="empty">No approvals recorded.</div>';
      } else {
        approvalsEl.innerHTML = approvals.map((item) => {
          const badgeClass = item.status === 'approved' ? 'ok' : item.status === 'rejected' ? 'denied' : 'pending';
          const buttons = item.status === 'pending'
            ? '<div class="actions">' +
              '<button class="approve" data-id="' + esc(item.id) + '" data-action="approve">Approve</button>' +
              '<button class="reject" data-id="' + esc(item.id) + '" data-action="reject">Reject</button>' +
              '</div>'
            : '';
          return '<div class="item">' +
            '<div class="item-head"><span>' + esc(item.title || item.action || item.id) + '</span>' +
            '<span class="badge ' + badgeClass + '">' + esc(item.status) + '</span></div>' +
            '<div class="item-meta">' + esc(item.description || item.slug || '') + '</div>' +
            buttons +
          '</div>';
        }).join('');
        approvalsEl.querySelectorAll('button[data-action]').forEach((btn) => {
          btn.addEventListener('click', () => decideApproval(btn.dataset.id, btn.dataset.action));
        });
      }

      const activityEl = document.getElementById('activity-list');
      if (!activity.length) {
        activityEl.innerHTML = '<div class="empty">No agent activity yet.</div>';
      } else {
        activityEl.innerHTML = activity.slice().reverse().map((entry) => {
          const badgeClass = entry.allowed ? 'ok' : 'denied';
          const badgeText = entry.allowed ? entry.capability : 'denied';
          return '<div class="item">' +
            '<div class="item-head"><span>' + esc(entry.agentId) + ' — ' + esc(entry.action) + '</span>' +
            '<span class="badge ' + badgeClass + '">' + esc(badgeText) + '</span></div>' +
            '<div class="item-meta">' + esc(entry.timestamp) + (entry.slug ? ' · ' + esc(entry.slug) : '') + '</div>' +
          '</div>';
        }).join('');
      }

      const artifactsEl = document.getElementById('artifacts-list');
      if (!artifacts.length) {
        artifactsEl.innerHTML = '<div class="empty">No artifacts emitted yet.</div>';
      } else {
        artifactsEl.innerHTML = artifacts.slice().reverse().map((art) => (
          '<div class="item">' +
            '<div class="item-head"><span>' + esc(art.kind) + ' (' + esc(art.fromAgent) + ')</span>' +
            '<span class="badge">' + esc(art.runId) + '</span></div>' +
            '<div class="item-meta">' + esc(art.summary) + '</div>' +
          '</div>'
        )).join('');
      }

      const reportsEl = document.getElementById('reports-list');
      const reportItems = (overview.reports || []).map((name) => (
        '<div class="item"><div class="item-head"><span>Report: ' + esc(name) + '</span></div></div>'
      ));
      const scheduleItems = (overview.schedules || []).map((job) => (
        '<div class="item"><div class="item-head"><span>Schedule: ' + esc(job.name) + '</span>' +
        '<span class="badge ' + (job.enabled ? 'ok' : 'denied') + '">' + esc(job.cron) + '</span></div>' +
        '<div class="item-meta">' + esc(job.command) + '</div></div>'
      ));
      const combined = reportItems.concat(scheduleItems);
      reportsEl.innerHTML = combined.length ? combined.join('') : '<div class="empty">No reports or schedules found.</div>';
    }

    document.getElementById('refreshBtn').addEventListener('click', loadAll);
    loadAll();
  </script>
</body>
</html>`;
}

/**
 * Create a Node `http.RequestListener` serving the SeoFlow workspace dashboard and JSON APIs.
 */
export function createUiHandler(cwd?: string): http.RequestListener {
  const baseDir = cwd ?? process.cwd();

  return (req, res) => {
    const method = (req.method ?? 'GET').toUpperCase();
    const url = new URL(req.url ?? '/', 'http://localhost');
    const pathname = url.pathname;

    if (method === 'GET' && pathname === '/') {
      sendHtml(res, 200, renderDashboardHtml());
      return;
    }

    if (method === 'GET' && pathname === '/api/overview') {
      sendJson(res, 200, buildOverview(baseDir));
      return;
    }

    if (method === 'GET' && pathname === '/api/activity') {
      sendJson(res, 200, readActivityLog(50, baseDir));
      return;
    }

    if (method === 'GET' && pathname === '/api/artifacts') {
      sendJson(res, 200, listArtifacts(undefined, baseDir));
      return;
    }

    if (method === 'GET' && pathname === '/api/approvals') {
      sendJson(res, 200, readApprovals(baseDir));
      return;
    }

    if (method === 'POST') {
      const match = APPROVAL_ACTION_RE.exec(pathname);
      if (match) {
        const id = decodeURIComponent(match[1]);
        const action = match[2] as 'approve' | 'reject';
        handleApprovalDecision(baseDir, id, action, res);
        return;
      }
    }

    sendJson(res, 404, { error: 'Not found', method, path: pathname });
  };
}

/**
 * Start the SeoFlow Local Workspace Dashboard HTTP server (default port 4310).
 */
export function startUiServer(options?: UiServerOptions): http.Server {
  const port = options?.port ?? DEFAULT_PORT;
  const server = http.createServer(createUiHandler(options?.cwd));
  server.listen(port);
  return server;
}
