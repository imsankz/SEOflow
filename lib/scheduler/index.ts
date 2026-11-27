/**
 * SeoFlow Scheduler — local schedule registry and GitHub Actions cron generator.
 *
 * Stores configured jobs in `.seoflow/data/schedules.json` and can scaffold
 * `.github/workflows/seoflow-cron.yml` for automated CI runs.
 */

import fs from 'node:fs';
import path from 'node:path';

export interface ScheduledJob {
  id: string;
  name: string;
  cron: string;
  command: string;
  enabled: boolean;
  lastRunAt?: string;
  createdAt: string;
}

export interface GithubCronOptions {
  cron?: string;
  nodeVersion?: string;
  command?: string;
}

const SCHEDULES_REL_PATH = path.join('.seoflow', 'data', 'schedules.json');
const WORKFLOW_REL_PATH = path.join('.github', 'workflows', 'seoflow-cron.yml');

function getSchedulesPath(cwd = process.cwd()): string {
  return path.join(cwd, SCHEDULES_REL_PATH);
}

/** Load scheduled jobs from `.seoflow/data/schedules.json`. */
export function loadSchedules(cwd = process.cwd()): ScheduledJob[] {
  const filePath = getSchedulesPath(cwd);
  if (!fs.existsSync(filePath)) {
    return [];
  }
  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ScheduledJob[]) : [];
  } catch {
    return [];
  }
}

/** Persist scheduled jobs to `.seoflow/data/schedules.json`. */
export function saveSchedules(jobs: ScheduledJob[], cwd = process.cwd()): void {
  const filePath = getSchedulesPath(cwd);
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(filePath, JSON.stringify(jobs, null, 2) + '\n', 'utf-8');
}

/** Add (or update by id) a scheduled job and persist it. */
export function addSchedule(
  input: Omit<ScheduledJob, 'createdAt'>,
  cwd = process.cwd(),
): ScheduledJob {
  const job: ScheduledJob = {
    ...input,
    createdAt: new Date().toISOString(),
  };
  const existing = loadSchedules(cwd).filter((item) => item.id !== input.id);
  existing.push(job);
  saveSchedules(existing, cwd);
  return job;
}

/** Remove a scheduled job by id. Returns true if a job was removed. */
export function removeSchedule(id: string, cwd = process.cwd()): boolean {
  const existing = loadSchedules(cwd);
  const filtered = existing.filter((item) => item.id !== id);
  if (filtered.length === existing.length) {
    return false;
  }
  saveSchedules(filtered, cwd);
  return true;
}

/** Generate a `.github/workflows/seoflow-cron.yml` YAML workflow string. */
export function generateGithubCronWorkflow(options: GithubCronOptions = {}): string {
  const cron = options.cron ?? '0 6 * * 1';
  const nodeVersion = options.nodeVersion ?? '20';
  const command = options.command ?? 'npx seoflow audit --dry-run';

  return `name: SeoFlow Scheduled Audit

on:
  schedule:
    - cron: '${cron}'
  workflow_dispatch: {}

permissions:
  contents: read

jobs:
  seoflow-cron:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '${nodeVersion}'
          cache: 'npm'

      - name: Install dependencies
        run: npm ci

      - name: Run SeoFlow scheduled pipeline
        run: ${command}

      - name: Run SEO drift check
        if: always()
        run: npx seoflow audit --mode technical --dry-run

      - name: Upload SeoFlow reports
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: seoflow-reports
          path: .seoflow/reports/
          if-no-files-found: ignore
`;
}

/**
 * Initialize default schedule config and GitHub Actions cron workflow if missing.
 * Never overwrites existing user files.
 */
export function initSchedules(cwd = process.cwd()): {
  schedulesPath: string;
  workflowPath: string;
} {
  const schedulesPath = getSchedulesPath(cwd);
  const workflowPath = path.join(cwd, WORKFLOW_REL_PATH);

  if (!fs.existsSync(schedulesPath)) {
    const defaultJob: ScheduledJob = {
      id: 'weekly-audit',
      name: 'Weekly SEO Audit & Drift Check',
      cron: '0 6 * * 1',
      command: 'npx seoflow audit --dry-run',
      enabled: true,
      createdAt: new Date().toISOString(),
    };
    saveSchedules([defaultJob], cwd);
  }

  if (!fs.existsSync(workflowPath)) {
    const workflowDir = path.dirname(workflowPath);
    if (!fs.existsSync(workflowDir)) {
      fs.mkdirSync(workflowDir, { recursive: true });
    }
    fs.writeFileSync(workflowPath, generateGithubCronWorkflow(), 'utf-8');
  }

  return { schedulesPath, workflowPath };
}
