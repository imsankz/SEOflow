#!/usr/bin/env node
/**
 * SeoFlow CLI — entry point for the npm package.
 *
 * Routes every verb through the single dispatcher in run.ts so the
 * published CLI stays in sync with the dev CLI (`npx tsx run.ts <verb>`).
 *
 * Usage:
 *   seoflow init                       Interactive config setup
 *   seoflow status                     Pipeline state + learning summary
 *   seoflow audit [slug | URL]         Run pipeline (or one post / live URL)
 *   seoflow learn                      Show learning insights
 *   seoflow learning export [file]     Export learning bundle
 *   seoflow learning import <file>     Import learning bundle
 *   seoflow generate [flags]           Generate content from keywords/gaps
 *   seoflow publish [--go]             Publish unpublished posts
 *   seoflow cluster <seed>             Semantic topic cluster plan
 *   seoflow brief <keyword>            SEO content brief
 *   seoflow bluf <slug>                Generate BLUF summary (bottom-line-up-front)
 *   seoflow orchestrate <slug>         Orchestrator-based pipeline
 *   seoflow run <slug>                 Alias for orchestrate
 *   seoflow brain                      Brain summary + vault stats
 *   seoflow vault                      Vault summary
 *   seoflow validate                   Check config + environment
 *   seoflow extensions [install|status]  Manage optional extensions
 *   seoflow mcp                          Start stdio MCP server
 *   seoflow schedule [init|list|add|rm]  Manage 24/7 scheduled workflows
 *   seoflow agent [list|run <id>]        List or run specialist agents
 *   seoflow ui [--port 4310]             Start local Workspace Dashboard UI
 *   seoflow approvals [list|approve|reject]  Manage pending agent approvals
 *   seoflow triggers [list|add|eval]     Manage event-driven trigger rules
 *   seoflow update [--check]             Check for or apply SeoFlow updates
 *   seoflow --version                    Show current SeoFlow version
 *   seoflow --help                       Show help
 */

const [node, script, command, ...rest] = process.argv;

const HELP = `
  SeoFlow — AI-powered SEO pipeline

  USAGE
    seoflow <command> [flags]

  COMMANDS
    init                 Interactive config setup
    status               Pipeline state + GSC coverage + learning summary
    audit [slug | URL]   Run pipeline on top posts, one post, or a live URL
    learn                Show learning insights (step effectiveness)
    learning export [f]  Export learning.json + gsc-baselines.json
    learning import <f>  Import a learning bundle
    generate             Generate content from keywords/gaps
    publish [--go]       Publish unpublished posts
    cluster <seed>       Semantic topic cluster plan
    brief <keyword>      SEO content brief
    citations [--topic]  AI citation probe run (ChatGPT/Gemini/Perplexity)
    sov                  Share-of-voice dashboard from citation history
    bluf <slug>          Generate BLUF summary (bottom-line-up-front)
    orchestrate <slug>   Orchestrator-based pipeline (dependency resolution)
    run <slug>           Alias for orchestrate
    brain                Brain summary + vault stats + next actions
    vault                Vault summary
    research             Log research/findings to the vault (never re-research)
    validate             Check config + environment
    extensions           List supported optional extensions
    extensions install <id>  Install an optional extension
    extensions status    Show installed extension state
    mcp                  Start zero-dependency stdio MCP server
    schedule [init|list] Manage 24/7 scheduled workflows & GitHub cron
    agent [list|run]     List or run specialist SEO agents
    ui [--port <n>]      Start local Workspace Dashboard UI (default 4310)
    approvals [list]     List, approve, or reject pending agent proposals
    triggers [list|add]  Manage event-driven agent trigger rules
    update [--check]     Check for or apply SeoFlow updates
    --version, -v        Show current SeoFlow version

  FLAGS (audit, generate, publish)
    --slug <slug>        Process only this post
    --dry-run            Preview without writing
    --limit <n>          Max posts to process (default 10)
    --mode <name>        Pipeline mode (audit only): meta|links|images|
                         keywords|neuron|content|review|factcheck|schema|
                         technical|quality|report|all
    --country <name>     Filter by country (generate only)
    --destination <name> Filter by destination/city (generate only)
    --no-audit           Skip auto post-processing after generate
    --go                 Actually publish (publish only)

  EXAMPLES
    seoflow init
    seoflow audit
    seoflow audit my-post-slug
    seoflow audit https://example.com
    seoflow audit --mode keywords --slug my-post
    seoflow audit --dry-run --limit 5
    seoflow generate                         (auto-picks from data/content-gaps.json)
    seoflow generate --country germany --limit 3
    seoflow generate --destination prague --no-audit
    seoflow publish --go
    seoflow cluster "best coffee in berlin"
    seoflow brief "how to pack for europe"
    seoflow brain
    seoflow validate

  Quick test (zero config, zero API keys):
    seoflow audit https://example.com
`;

// Commands that run.ts owns. Everything not in the special-case set
// below is forwarded to run.ts by rewriting process.argv.
const RUN_TS_VERBS = new Set([
  'status', 'audit', 'learn', 'learning', 'generate', 'publish',
  'cluster', 'brief', 'citations', 'sov', 'bluf', 'orchestrate', 'run',
  'brain', 'vault', 'research', 'validate',
  // Legacy flag-based invocation: seoflow --dry-run, seoflow --mode meta
  '--dry-run', '--mode', '--slug', '--limit', '--reset-slug',
]);

async function main() {
  if (!command || command === '--help' || command === '-h') {
    console.log(HELP);
    return;
  }

  if (command === '--version' || command === '-v') {
    const { getCurrentVersion } = await import('../lib/update-checker');
    console.log(getCurrentVersion(process.cwd()));
    return;
  }

  if (command === 'update' || command === 'check-update') {
    await runUpdateCli(command === 'check-update' ? ['--check', ...rest] : rest);
    return;
  }

  // Start background update check for interactive commands (never for stdio MCP)
  const shouldNotifyUpdate = command !== 'mcp';
  const updateCheckPromise = shouldNotifyUpdate
    ? import('../lib/update-checker')
        .then(({ checkForUpdates }) => checkForUpdates({ cwd: process.cwd() }))
        .catch(() => null)
    : Promise.resolve(null);

  const maybePrintUpdateNotice = async () => {
    if (!shouldNotifyUpdate || command === 'ui') return;
    const info = await Promise.race([
      updateCheckPromise,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 500)),
    ]);
    if (info?.updateAvailable) {
      const { formatUpdateNotice } = await import('../lib/update-checker');
      const notice = formatUpdateNotice(info, process.cwd());
      if (notice) console.error(notice);
    }
  };

  try {
    // init: no config needed, handled locally
    if (command === 'init') {
      const { interactiveInit } = await import('../lib/init');
      await interactiveInit();
      return;
    }

    // extensions: no config needed, handled locally
    if (command === 'extensions') {
      await runExtensions(rest);
      return;
    }

    // mcp: start stdio MCP server
    if (command === 'mcp') {
      const { startMcpServer } = await import('../lib/mcp/server');
      startMcpServer();
      return;
    }

    // schedule: manage 24/7 scheduled workflows
    if (command === 'schedule') {
      await runSchedule(rest);
      return;
    }

    // agent: list or execute specialist agents
    if (command === 'agent') {
      await runAgentCli(rest);
      return;
    }

    // ui: start local workspace dashboard UI
    if (command === 'ui') {
      const portIdx = rest.indexOf('--port');
      const port = portIdx !== -1 && rest[portIdx + 1] ? Number(rest[portIdx + 1]) : 4310;
      const { startUiServer } = await import('../lib/ui/server');
      startUiServer({ port, cwd: process.cwd() });
      return;
    }

    // approvals: list / approve / reject pending proposals
    if (command === 'approvals') {
      await runApprovalsCli(rest);
      return;
    }

    // triggers: list / add / evaluate event-driven triggers
    if (command === 'triggers') {
      await runTriggersCli(rest);
      return;
    }

    // Everything else → forward to run.ts.
    // run.ts reads process.argv and expects the verb as argv[2].
    if (RUN_TS_VERBS.has(command) || command.startsWith('--')) {
      process.argv = [node, script, ...[command, ...rest].filter(Boolean)];
      const { runPipeline } = await import('../run');
      await runPipeline();
      return;
    }

    console.error(`Unknown command: ${command}`);
    console.log(HELP);
    process.exit(1);
  } finally {
    await maybePrintUpdateNotice();
  }
}

async function runUpdateCli(args: string[]) {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { execFileSync } = await import('node:child_process');
  const { checkForUpdates, formatUpdateNotice } = await import('../lib/update-checker');

  const checkOnly = args.includes('--check');
  const cwd = process.cwd();
  const result = await checkForUpdates({ cwd, force: true });

  if (result.source === 'error') {
    console.error(`⚠️  ${result.error}`);
    console.log(`   Current version: ${result.currentVersion}`);
    process.exitCode = 1;
    return;
  }

  if (result.updateAvailable && result.latestVersion) {
    console.log(formatUpdateNotice(result, cwd));
  } else {
    console.log(`✅ SeoFlow is up to date (v${result.currentVersion}).`);
  }

  if (checkOnly) return;

  const localUpdater = path.join(cwd, '.seoflow', 'update.sh');
  if (fs.existsSync(localUpdater)) {
    console.log('\n🔄 Running .seoflow/update.sh...');
    execFileSync('bash', [localUpdater], { cwd, stdio: 'inherit' });
  } else if (result.updateAvailable) {
    console.log('\nTo update your global/npm CLI, run:');
    console.log('  npm install -g @imsankz/seoflow@latest\n');
  }
}

async function runExtensions(args: string[]) {
  const { formatExtensionStatus, getSupportedExtensions, installExtension, getExtensionState } = await import('../lib/extensions');
  const subcommand = args[0];
  const extensionId = args[1];

  if (subcommand === 'install') {
    const result = installExtension(extensionId || '', { rootDir: process.cwd() });
    if (result.status === 'unavailable') {
      console.error(`Unknown extension: ${extensionId}`);
      process.exit(1);
    }
    console.log(`Installed extension: ${result.extensionId}`);
    return;
  }

  if (subcommand === 'status') {
    const state = getExtensionState(process.cwd());
    const entries = Object.entries(state as Record<string, any>);
    if (entries.length === 0) {
      console.log('No extensions installed yet.');
      return;
    }
    for (const [id, extState] of entries) {
      console.log(`${id}: ${(extState as any).status}`);
    }
    return;
  }

  const supported = getSupportedExtensions();
  console.log('Supported optional extensions:');
  for (const ext of supported) {
    console.log(`- ${ext.id}: ${ext.name} — ${ext.description}`);
  }
  console.log('\nInstalled state:');
  for (const line of formatExtensionStatus(process.cwd())) {
    console.log(line);
  }
}

async function runSchedule(args: string[]) {
  const { initSchedules, loadSchedules, addSchedule, removeSchedule } = await import('../lib/scheduler');
  const sub = args[0] || 'list';

  if (sub === 'init') {
    const res = initSchedules(process.cwd());
    console.log(`Initialized schedules: ${res.schedulesPath}`);
    console.log(`GitHub cron workflow: ${res.workflowPath}`);
    return;
  }

  if (sub === 'add') {
    const id = args[1];
    const cron = args[2] || '0 6 * * 1';
    const cmd = args.slice(3).join(' ') || 'npx seoflow audit --dry-run';
    if (!id) {
      console.error('Usage: seoflow schedule add <id> "<cron>" "<command>"');
      process.exit(1);
    }
    const job = addSchedule({ id, name: id, cron, command: cmd, enabled: true }, process.cwd());
    console.log(`Added schedule ${job.id} (${job.cron}): ${job.command}`);
    return;
  }

  if (sub === 'remove' || sub === 'rm') {
    const id = args[1];
    if (!id) {
      console.error('Usage: seoflow schedule remove <id>');
      process.exit(1);
    }
    const removed = removeSchedule(id, process.cwd());
    console.log(removed ? `Removed schedule ${id}` : `Schedule not found: ${id}`);
    return;
  }

  const jobs = loadSchedules(process.cwd());
  if (jobs.length === 0) {
    console.log('No scheduled jobs configured. Run `seoflow schedule init` to scaffold defaults.');
    return;
  }
  for (const j of jobs) {
    console.log(`- ${j.id} [${j.enabled ? 'enabled' : 'disabled'}] (${j.cron}): ${j.command}`);
  }
}

async function runAgentCli(args: string[]) {
  const { listAvailableAgents, runAgent } = await import('../lib/agents');
  const sub = args[0] || 'list';

  if (sub === 'run') {
    const agentId = args[1];
    if (!agentId) {
      console.error('Usage: seoflow agent run <agentId> [goal]');
      process.exit(1);
    }
    const goal = args.slice(2).join(' ') || `Run ${agentId} audit`;
    const result = await runAgent({ agentId, goal }, process.cwd());
    console.log(JSON.stringify(result, null, 2));
    if (!result.success) process.exit(1);
    return;
  }

  const agents = listAvailableAgents(process.cwd());
  console.log(`Available specialist agents (${agents.length}):`);
  for (const a of agents) {
    console.log(`- ${a.id}: ${a.description || a.name}`);
  }
}

async function runApprovalsCli(args: string[]) {
  const { loadApprovals, resolveApproval } = await import('../lib/notifications');
  const sub = args[0] || 'list';

  if (sub === 'approve' || sub === 'reject') {
    const id = args[1];
    if (!id) {
      console.error(`Usage: seoflow approvals ${sub} <id>`);
      process.exit(1);
    }
    const decision = sub === 'approve' ? 'approved' : 'rejected';
    const updated = resolveApproval(id, decision, process.cwd());
    if (!updated) {
      console.error(`Approval not found: ${id}`);
      process.exit(1);
    }
    console.log(`${updated.status.toUpperCase()}: ${updated.id} (${updated.agentId})`);
    return;
  }

  const items = loadApprovals(process.cwd());
  if (items.length === 0) {
    console.log('No approvals in queue.');
    return;
  }
  for (const item of items) {
    console.log(`- ${item.id} [${item.status}] ${item.agentId} (${item.capability}): ${item.summary}`);
  }
}

async function runTriggersCli(args: string[]) {
  const { loadTriggers, addTrigger, evaluateTriggers } = await import('../lib/triggers');
  const sub = args[0] || 'list';

  if (sub === 'add') {
    const [id, event, metric, op, valStr, agentId, ...goalParts] = args.slice(1);
    if (!id || !event || !metric || !op || !valStr || !agentId) {
      console.error('Usage: seoflow triggers add <id> <event> <metric> <gt|lt|eq> <value> <agentId> [goal]');
      process.exit(1);
    }
    const rule = addTrigger(
      {
        id,
        name: id,
        event,
        condition: { metric, op: op as 'gt' | 'lt' | 'eq', value: Number(valStr) },
        action: { agentId, goal: goalParts.join(' ') || `Triggered by ${event}` },
        enabled: true,
      },
      process.cwd(),
    );
    console.log(`Added trigger ${rule.id}: on ${rule.event} when ${metric} ${op} ${valStr} -> ${agentId}`);
    return;
  }

  if (sub === 'eval') {
    const event = args[1];
    const metricsJson = args[2] || '{}';
    if (!event) {
      console.error('Usage: seoflow triggers eval <event> \'{"metric": value}\'');
      process.exit(1);
    }
    const results = await evaluateTriggers(event, JSON.parse(metricsJson), process.cwd());
    console.log(JSON.stringify(results, null, 2));
    return;
  }

  const rules = loadTriggers(process.cwd());
  if (rules.length === 0) {
    console.log('No triggers configured.');
    return;
  }
  for (const r of rules) {
    console.log(`- ${r.id} [${r.enabled ? 'enabled' : 'disabled'}] on ${r.event} (${r.condition.metric} ${r.condition.op} ${r.condition.value}) -> ${r.action.agentId}`);
  }
}

main().catch(e => {
  console.error('Fatal:', e?.message || e);
  process.exit(1);
});