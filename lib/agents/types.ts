/**
 * Multi-agent runtime types — capability policies, shared artifact bus, and activity log.
 */

/** Ordered privilege levels: read < propose < mutate < publish */
export type CapabilityLevel = 'read' | 'propose' | 'mutate' | 'publish';

export interface AgentPolicyRule {
  level?: CapabilityLevel;
  allowedComms?: boolean;
}

export interface AgentPolicyConfig {
  defaultLevel: CapabilityLevel;
  allowedComms: boolean;
  agents?: Record<string, AgentPolicyRule>;
}

export interface AgentArtifact {
  id: string;
  runId: string;
  fromAgent: string;
  kind: string;
  slug?: string;
  createdAt: string;
  summary: string;
  data: Record<string, unknown>;
}

export interface AgentActivityEntry {
  id: string;
  timestamp: string;
  agentId: string;
  action: string;
  capability: CapabilityLevel;
  allowed: boolean;
  slug?: string;
  detail?: string;
}

export interface AgentRunOptions {
  agentId: string;
  goal: string;
  slug?: string;
  runId?: string;
  requiredCapability?: CapabilityLevel;
  dryRun?: boolean;
  policy?: AgentPolicyConfig;
}

export interface AgentRunResult {
  agentId: string;
  success: boolean;
  summary: string;
  proposals: string[];
  artifacts: AgentArtifact[];
  blockedByPolicy?: string;
  provider?: string;
  error?: string;
}
