/**
 * Shared artifact bus — persists structured outputs per runId under `.seoflow/data/artifacts/`.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { AgentArtifact } from './types';

let _artifactCounter = 0;
function nextArtifactId(): string {
  _artifactCounter++;
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 6);
  return `art-${ts}-${rand}-${_artifactCounter}`;
}

function sanitizeSegment(segment: string): string {
  return segment.replace(/[^a-zA-Z0-9._-]/g, '_');
}

function getArtifactsRoot(cwd?: string): string {
  const baseDir = cwd ?? process.cwd();
  return path.join(baseDir, '.seoflow', 'data', 'artifacts');
}

/**
 * Emit an artifact to `.seoflow/data/artifacts/<runId>/<id>.json`.
 */
export function emitArtifact(
  input: Omit<AgentArtifact, 'id' | 'createdAt'>,
  cwd?: string,
): AgentArtifact {
  const artifact: AgentArtifact = {
    id: nextArtifactId(),
    createdAt: new Date().toISOString(),
    ...input,
  };

  const runDir = path.join(getArtifactsRoot(cwd), sanitizeSegment(input.runId));
  fs.mkdirSync(runDir, { recursive: true });
  const filePath = path.join(runDir, `${sanitizeSegment(artifact.id)}.json`);
  fs.writeFileSync(filePath, JSON.stringify(artifact, null, 2), 'utf-8');
  return artifact;
}

function readArtifactsFromDir(dirPath: string): AgentArtifact[] {
  if (!fs.existsSync(dirPath)) return [];
  const artifacts: AgentArtifact[] = [];
  for (const file of fs.readdirSync(dirPath)) {
    if (!file.endsWith('.json')) continue;
    try {
      const parsed = JSON.parse(fs.readFileSync(path.join(dirPath, file), 'utf-8')) as AgentArtifact;
      artifacts.push(parsed);
    } catch {
      // Skip malformed artifact files
    }
  }
  return artifacts;
}

/**
 * Read all artifacts for a specific `runId`, sorted by `createdAt` ascending.
 */
export function readArtifactsForRun(runId: string, cwd?: string): AgentArtifact[] {
  const runDir = path.join(getArtifactsRoot(cwd), sanitizeSegment(runId));
  return readArtifactsFromDir(runDir).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/**
 * List artifacts for a given `runId`, or across all runs if `runId` is omitted.
 */
export function listArtifacts(runId?: string, cwd?: string): AgentArtifact[] {
  if (runId) {
    return readArtifactsForRun(runId, cwd);
  }

  const root = getArtifactsRoot(cwd);
  if (!fs.existsSync(root)) return [];

  const all: AgentArtifact[] = [];
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    all.push(...readArtifactsFromDir(path.join(root, entry.name)));
  }

  return all.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
