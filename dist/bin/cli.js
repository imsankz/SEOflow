#!/usr/bin/env node
var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __require = /* @__PURE__ */ ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, {
  get: (a, b) => (typeof require !== "undefined" ? require : a)[b]
}) : x)(function(x) {
  if (typeof require !== "undefined") return require.apply(this, arguments);
  throw Error('Dynamic require of "' + x + '" is not supported');
});
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// lib/update-checker.ts
var update_checker_exports = {};
__export(update_checker_exports, {
  CURRENT_VERSION: () => CURRENT_VERSION,
  DEFAULT_TIMEOUT_MS: () => DEFAULT_TIMEOUT_MS,
  DEFAULT_TTL_MS: () => DEFAULT_TTL_MS,
  GITHUB_PKG_URL: () => GITHUB_PKG_URL,
  NPM_LATEST_URL: () => NPM_LATEST_URL,
  checkForUpdates: () => checkForUpdates,
  compareSemver: () => compareSemver,
  formatUpdateNotice: () => formatUpdateNotice,
  getCachedUpdateStatus: () => getCachedUpdateStatus,
  getCurrentVersion: () => getCurrentVersion,
  isNewerVersion: () => isNewerVersion,
  resolveCachePath: () => resolveCachePath
});
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
function parseSemver(version) {
  const cleaned = version.trim().replace(/^v/i, "");
  const match = cleaned.match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+.*)?$/);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    pre: match[4] || ""
  };
}
function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return 0;
  if (pa.major !== pb.major) return pa.major > pb.major ? 1 : -1;
  if (pa.minor !== pb.minor) return pa.minor > pb.minor ? 1 : -1;
  if (pa.patch !== pb.patch) return pa.patch > pb.patch ? 1 : -1;
  if (pa.pre && !pb.pre) return -1;
  if (!pa.pre && pb.pre) return 1;
  if (pa.pre === pb.pre) return 0;
  return pa.pre > pb.pre ? 1 : -1;
}
function isNewerVersion(latest, current) {
  return compareSemver(latest, current) > 0;
}
function getCurrentVersion(cwd = process.cwd()) {
  const candidates = [
    path.join(cwd, "package.json"),
    path.join(cwd, ".seoflow", "package.json")
  ];
  for (const pkgPath of candidates) {
    try {
      if (!fs.existsSync(pkgPath)) continue;
      const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
      if (pkg?.name === "@imsankz/seoflow" && typeof pkg?.version === "string") {
        return pkg.version;
      }
    } catch {
    }
  }
  if ("0.5.2") {
    return "0.5.2";
  }
  return CURRENT_VERSION;
}
function resolveCachePath(cwd = process.cwd(), explicitPath) {
  if (explicitPath) return explicitPath;
  const seoflowDir = path.join(cwd, ".seoflow");
  if (fs.existsSync(seoflowDir)) {
    return path.join(seoflowDir, "data", "update-check.json");
  }
  return path.join(os.tmpdir(), "seoflow-update-check.json");
}
function readCache(cachePath2) {
  try {
    if (!fs.existsSync(cachePath2)) return null;
    const raw = JSON.parse(fs.readFileSync(cachePath2, "utf8"));
    if (raw && typeof raw.checkedAt === "string" && typeof raw.latestVersion === "string" && (raw.source === "npm" || raw.source === "github")) {
      return raw;
    }
  } catch {
  }
  return null;
}
function writeCache(cachePath2, entry) {
  try {
    fs.mkdirSync(path.dirname(cachePath2), { recursive: true });
    fs.writeFileSync(cachePath2, JSON.stringify(entry, null, 2) + "\n", "utf8");
  } catch {
  }
}
function getCachedUpdateStatus(cwd = process.cwd(), currentVersion = getCurrentVersion(cwd), cachePath2) {
  const resolved = resolveCachePath(cwd, cachePath2);
  const cached = readCache(resolved);
  if (!cached) return null;
  return {
    currentVersion,
    latestVersion: cached.latestVersion,
    updateAvailable: isNewerVersion(cached.latestVersion, currentVersion),
    checkedAt: cached.checkedAt,
    source: "cache",
    cached: true
  };
}
async function fetchVersionFromUrl(url, fetchFn, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchFn(url, {
      signal: controller.signal,
      headers: { Accept: "application/json" }
    });
    if (!res.ok) return null;
    const data = await res.json();
    return typeof data?.version === "string" && data.version.trim() ? data.version.trim() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
async function checkForUpdates(options = {}) {
  const cwd = options.cwd ?? process.cwd();
  const currentVersion = options.currentVersion ?? getCurrentVersion(cwd);
  const force = Boolean(options.force);
  const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const fetchFn = options.fetchFn ?? fetch;
  const cachePath2 = resolveCachePath(cwd, options.cachePath);
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  if (!force && (process.env.SEOFLOW_NO_UPDATE_CHECK === "1" || process.env.NO_UPDATE_NOTIFIER === "1" || process.env.CI === "true")) {
    return {
      currentVersion,
      latestVersion: null,
      updateAvailable: false,
      checkedAt: nowIso,
      source: "skipped"
    };
  }
  if (!force) {
    const cached = readCache(cachePath2);
    if (cached) {
      const ageMs = Date.now() - Date.parse(cached.checkedAt);
      if (Number.isFinite(ageMs) && ageMs >= 0 && ageMs < ttlMs) {
        return {
          currentVersion,
          latestVersion: cached.latestVersion,
          updateAvailable: isNewerVersion(cached.latestVersion, currentVersion),
          checkedAt: cached.checkedAt,
          source: "cache",
          cached: true
        };
      }
    }
  }
  let latestVersion = await fetchVersionFromUrl(NPM_LATEST_URL, fetchFn, timeoutMs);
  let source = "npm";
  if (!latestVersion) {
    latestVersion = await fetchVersionFromUrl(GITHUB_PKG_URL, fetchFn, timeoutMs);
    source = "github";
  }
  if (!latestVersion) {
    return {
      currentVersion,
      latestVersion: null,
      updateAvailable: false,
      checkedAt: nowIso,
      source: "error",
      error: "Unable to reach npm registry or GitHub to check for updates."
    };
  }
  writeCache(cachePath2, {
    checkedAt: nowIso,
    latestVersion,
    source
  });
  return {
    currentVersion,
    latestVersion,
    updateAvailable: isNewerVersion(latestVersion, currentVersion),
    checkedAt: nowIso,
    source,
    cached: false
  };
}
function formatUpdateNotice(result, cwd = process.cwd()) {
  if (!result.updateAvailable || !result.latestVersion) return "";
  const hasLocalUpdater = fs.existsSync(path.join(cwd, ".seoflow", "update.sh"));
  const lines = [
    "",
    `  \u256D\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u256E`,
    `  \u2502  Update available for SeoFlow: ${result.currentVersion} \u2192 ${result.latestVersion}`.padEnd(56) + "\u2502",
    `  \u2502  Run: npm install -g @imsankz/seoflow@latest`.padEnd(56) + "\u2502"
  ];
  if (hasLocalUpdater) {
    lines.push(`  \u2502  Or:  bash .seoflow/update.sh`.padEnd(56) + "\u2502");
  }
  lines.push(`  \u2570\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u256F`);
  return lines.join("\n");
}
var CURRENT_VERSION, NPM_LATEST_URL, GITHUB_PKG_URL, DEFAULT_TTL_MS, DEFAULT_TIMEOUT_MS;
var init_update_checker = __esm({
  "lib/update-checker.ts"() {
    "use strict";
    CURRENT_VERSION = "0.5.2";
    NPM_LATEST_URL = "https://registry.npmjs.org/@imsankz/seoflow/latest";
    GITHUB_PKG_URL = "https://raw.githubusercontent.com/imsankz/seoflow/main/package.json";
    DEFAULT_TTL_MS = 24 * 60 * 60 * 1e3;
    DEFAULT_TIMEOUT_MS = 2500;
  }
});

// lib/init.ts
var init_exports = {};
__export(init_exports, {
  interactiveInit: () => interactiveInit
});
import fs2 from "fs";
import path2 from "path";
import readline from "readline";
function ask(query, def = "") {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    const prompt = def ? `  ${query} (${def}): ` : `  ${query}: `;
    rl.question(prompt, (ans) => {
      rl.close();
      resolve(ans.trim() || def);
    });
  });
}
async function interactiveInit() {
  const cwd = process.cwd();
  const configPath = path2.join(cwd, "seoflow.config.json");
  if (fs2.existsSync(configPath)) {
    console.log("\n  \u26A0\uFE0F  seoflow.config.json already exists. Delete it first to reconfigure.\n");
    return;
  }
  console.log("\n  \u2554\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2557");
  console.log("  \u2551       SeoFlow \u2014 Project Setup             \u2551");
  console.log("  \u255A\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u255D");
  console.log("  Press Enter to accept defaults in (parentheses)\n");
  const siteName = await ask("Site name", "My Site");
  const siteUrl = await ask("Site URL (no https://)", "example.com");
  const author = await ask("Author name", "Author");
  const authorLoc = await ask("Author location", "Your City");
  const postsDir = await ask("Posts directory", "src/content/posts");
  const branch = await ask("Git branch for publishing", "main");
  const contentDomain = await ask("Content domain (e.g. travel, food, tech)", "blog");
  const contentFormat = await ask("Content format (mdx / markdown)", "mdx");
  const config = {
    siteName,
    siteUrl,
    author,
    authorLocation: authorLoc,
    writingSample: "",
    postsDir,
    gscPagesCsv: "gsc_data/Seiten.csv",
    gscQueriesCsv: "gsc_data/Suchanfragen.csv",
    auditLogPath: ".seoflow/data/audit-log.json",
    keywordCachePath: ".seoflow/data/keyword-cache.json",
    destinationPattern: "/destinations/{country}",
    contentFormat: contentFormat === "markdown" ? "markdown" : "mdx",
    contentDomain,
    tools: [
      { keywords: ["budget", "cost", "how much", "cheap", "per day", "price"], path: "/tools/budget-calculator", anchor: "budget calculator" },
      { keywords: ["packing", "what to bring", "luggage", "essentials"], path: "/tools/packing-checklist", anchor: "packing checklist" }
    ],
    bookings: [],
    generation: {
      defaultSchema: "Article",
      defaultCategory: contentDomain,
      wordCountMin: 1500,
      wordCountMax: 2500
    },
    publishing: {
      gitEmail: "noreply@seoflow.dev",
      gitName: `${siteName} Publisher`,
      branch,
      baseUrl: `https://${siteUrl}`,
      majorCities: []
    }
  };
  fs2.writeFileSync(configPath, JSON.stringify(config, null, 2) + "\n");
  console.log(`
  \u2705 seoflow.config.json created`);
  const dataDir = path2.join(cwd, ".seoflow", "data");
  if (!fs2.existsSync(dataDir)) {
    fs2.mkdirSync(dataDir, { recursive: true });
    console.log("  \u2705 .seoflow/data/ created");
  }
  try {
    const pkgPath = path2.join(cwd, "package.json");
    if (fs2.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs2.readFileSync(pkgPath, "utf8"));
      pkg.scripts = {
        ...pkg.scripts,
        seoflow: "npx tsx .seoflow/run.ts",
        "seoflow:dry": "npx tsx .seoflow/run.ts --dry-run",
        "seoflow:audit": "npx tsx .seoflow/run.ts audit",
        "seoflow:generate": "npx tsx .seoflow/run.ts generate",
        "seoflow:publish": "npx tsx .seoflow/run.ts publish"
      };
      fs2.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n");
      console.log("  \u2705 npm scripts added to package.json");
    }
  } catch {
  }
  try {
    const gitignorePath = path2.join(cwd, ".gitignore");
    if (fs2.existsSync(gitignorePath)) {
      const content = fs2.readFileSync(gitignorePath, "utf8");
      if (!content.includes(".seoflow/data/")) {
        fs2.appendFileSync(gitignorePath, "\n# SeoFlow generated data\n.seoflow/data/\n");
        console.log("  \u2705 Added .seoflow/data/ to .gitignore");
      }
    }
  } catch {
  }
  console.log("\n  \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500");
  console.log("  Next steps:");
  console.log("  1. Add API keys to .env.local (GEMINI_API_KEY, etc.)");
  console.log("  2. Edit seoflow.config.json to configure your tools and triggers");
  console.log("  3. Run: npm run seoflow:dry");
  console.log("  4. Run: npx seoflow audit");
  console.log("");
}
var init_init = __esm({
  "lib/init.ts"() {
    "use strict";
  }
});

// lib/brain/index.ts
import fs3 from "node:fs";
import path3 from "node:path";
function ensureDir() {
  const dir = BRAIN_DIR();
  if (!fs3.existsSync(dir)) {
    fs3.mkdirSync(dir, { recursive: true });
  }
}
function hotToYaml(hot) {
  const lines = ["---"];
  const add = (key, val, indent = 0) => {
    const pad = "  ".repeat(indent);
    if (val === void 0 || val === null) return;
    if (Array.isArray(val)) {
      if (val.length === 0) {
        lines.push(`${pad}${key}: []`);
      } else {
        lines.push(`${pad}${key}:`);
        for (const item of val) {
          if (typeof item === "object" && item !== null) {
            lines.push(`${pad}-`);
            for (const [k, v] of Object.entries(item)) {
              add(k, v, indent + 2);
            }
          } else {
            lines.push(`${pad}- ${JSON.stringify(item)}`);
          }
        }
      }
    } else if (typeof val === "object" && val !== null) {
      lines.push(`${pad}${key}:`);
      for (const [k, v] of Object.entries(val)) {
        add(k, v, indent + 1);
      }
    } else {
      lines.push(`${pad}${key}: ${JSON.stringify(val)}`);
    }
  };
  add("brain_schema", hot.brain_schema);
  add("lastUpdated", hot.lastUpdated);
  add("lastRun", hot.lastRun);
  add("recentPosts", hot.recentPosts);
  add("nextActions", hot.nextActions);
  add("backlog", hot.backlog);
  add("issues", hot.issues);
  lines.push("---");
  lines.push("");
  lines.push("## Working Memory");
  lines.push("");
  lines.push("This file is overwritten each session with the current pipeline state.");
  lines.push("Next actions are at the top \u2014 start here each session.");
  return lines.join("\n");
}
function readBrain() {
  const hpath = HOT_PATH();
  if (!fs3.existsSync(hpath)) {
    return { ...DEFAULT_HOT, lastUpdated: (/* @__PURE__ */ new Date()).toISOString() };
  }
  try {
    const raw = fs3.readFileSync(hpath, "utf-8");
    const match = raw.match(/^---\n([\s\S]*?)\n---/);
    if (!match) return { ...DEFAULT_HOT };
    const frontmatter = {};
    const parseVal = (v) => {
      v = v.trim();
      if (v === "[]") return [];
      if (v === "true") return true;
      if (v === "false") return false;
      if (/^\d+$/.test(v)) return parseInt(v, 10);
      if (/^\d+\.\d+$/.test(v)) return parseFloat(v);
      if (/^"/.test(v)) return JSON.parse(v);
      return v;
    };
    const lines = match[1].split("\n");
    let currentKey = "";
    let inList = false;
    let listItems = [];
    let inNestedSection = false;
    let nestedKeys = {};
    let nestedSubItems = [];
    for (const line of lines) {
      const trimmed = line.trimLeft();
      if (!trimmed || trimmed.startsWith("#")) continue;
      if (inList && trimmed.startsWith("- ") && !trimmed.slice(2).includes(":")) {
        listItems.push(parseVal(trimmed.slice(2).trim()));
        continue;
      }
      if (inNestedSection && /^\w[\w_-]*?:\s*/.test(trimmed) && !trimmed.startsWith("-")) {
        const subMatch = trimmed.match(/^(\w[\w_-]*?):\s*(.*?)$/);
        if (subMatch) {
          const sk = subMatch[1];
          let sv = subMatch[2].trim();
          if (sv !== "") {
            nestedKeys[sk] = parseVal(sv);
          } else {
            nestedSubItems = [];
            const afterLine = lines.indexOf(line);
            for (let j = afterLine + 1; j < lines.length; j++) {
              const ln = lines[j];
              if (ln.trimLeft().startsWith("- ") && !ln.includes(":") && !ln.startsWith("- ") || !ln.trimLeft().startsWith("- ")) {
                let listVal = ln.trimLeft().slice(2).trim();
                nestedSubItems.push(parseVal(listVal));
              } else {
                break;
              }
            }
            nestedKeys[sk] = nestedSubItems;
          }
        }
        continue;
      }
      if (inList && trimmed.startsWith("- ") && trimmed.slice(2).includes(":")) {
        const entryMatch = trimmed.slice(2).match(/^(\w[\w_-]*?):\s*(.*?)$/);
        if (entryMatch) {
          if (listItems.length === 0 || typeof listItems[listItems.length - 1] !== "object") {
            listItems.push({});
          }
          listItems[listItems.length - 1][entryMatch[1]] = parseVal(entryMatch[2].trim());
        }
        continue;
      }
      const keyMatch = trimmed.match(/^(\w[\w_-]*?):\s*(.*?)$/);
      if (keyMatch) {
        const key = keyMatch[1];
        const val = keyMatch[2].trim();
        if (inList) {
          frontmatter[currentKey] = listItems;
          listItems = [];
          inList = false;
        }
        if (val === "" || val === "[]") {
          frontmatter[key] = val === "[]" ? [] : void 0;
          currentKey = key;
          inList = true;
          listItems = [];
          inNestedSection = false;
          nestedKeys = {};
        } else if (val === "{") {
          inNestedSection = true;
          nestedKeys = {};
          currentKey = key;
        } else {
          frontmatter[key] = parseVal(val);
        }
        continue;
      }
      if (inList && currentKey && /^\w[\w_-]*?:\s*/.test(trimmed)) {
        const subMatch = trimmed.match(/^(\w[\w_-]*?):\s*(.*?)$/);
        if (subMatch) {
          if (typeof listItems[0] !== "object" && listItems.length === 0) {
            frontmatter[currentKey] = {};
          }
          const existing = frontmatter[currentKey] || {};
          existing[subMatch[1]] = parseVal(subMatch[2].trim());
          frontmatter[currentKey] = existing;
          inList = false;
        }
      }
    }
    if (inList) {
      frontmatter[currentKey] = listItems;
    }
    const parsedLastRun = frontmatter["lastRun"];
    const parsedRecentPosts = Array.isArray(frontmatter["recentPosts"]) ? frontmatter["recentPosts"] : [];
    const parsedBacklog = Array.isArray(frontmatter["backlog"]) ? frontmatter["backlog"] : [];
    const parsedIssues = (() => {
      const raw2 = frontmatter["issues"];
      if (Array.isArray(raw2)) {
        return raw2.map((item) => {
          if (typeof item === "string") return { severity: "medium", count: 1, description: item };
          const parts = item.split("||");
          if (parts.length === 3) {
            const [sev, cnt, desc] = parts;
            const count = parseInt(cnt, 10) || 0;
            return {
              severity: sev.trim(),
              count,
              description: desc.trim()
            };
          }
          return { severity: "medium", count: 1, description: item };
        });
      }
      return [];
    })();
    return {
      brain_schema: "seoflow-brain.v1",
      lastUpdated: frontmatter.lastUpdated || (/* @__PURE__ */ new Date()).toISOString(),
      lastRun: parsedLastRun?.timestamp ? parsedLastRun : void 0,
      recentPosts: parsedRecentPosts,
      nextActions: Array.isArray(frontmatter.nextActions) ? frontmatter.nextActions : [],
      backlog: parsedBacklog,
      issues: parsedIssues
    };
  } catch {
    return { ...DEFAULT_HOT };
  }
}
function writeBrain(hot) {
  ensureDir();
  const existing = readBrain();
  const merged = { ...existing, ...hot, lastUpdated: (/* @__PURE__ */ new Date()).toISOString() };
  fs3.writeFileSync(HOT_PATH(), hotToYaml(merged));
}
function appendLog(entry) {
  ensureDir();
  const timestamp = (/* @__PURE__ */ new Date()).toISOString();
  const logLine = `- **${timestamp.slice(0, 19).replace("T", " ")}** [${entry.type}] ${entry.summary}${entry.slug ? ` (slug: ${entry.slug})` : ""}${entry.changeCount !== void 0 ? ` (${entry.changeCount} changes)` : ""}
${entry.step ? `  - step: ${entry.step}
` : ""}${entry.detail ? `  - detail: ${entry.detail}
` : ""}`;
  fs3.appendFileSync(LOG_PATH(), logLine);
}
function readLog(limit = 20) {
  const lpath = LOG_PATH();
  if (!fs3.existsSync(lpath)) return [];
  try {
    const raw = fs3.readFileSync(lpath, "utf-8");
    const lines = raw.split("\n").filter((l) => l.startsWith("- **"));
    const entries = [];
    for (const line of lines.slice(-limit)) {
      const tsMatch = line.match(/- \*\*(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})\*\*/);
      const typeMatch = line.match(/\[(\w+)\]/);
      const summary = line.replace(/^- \*\*.*?\*\* \[.*?\] /, "").split(" (slug:")[0].trim();
      if (tsMatch && typeMatch) {
        entries.push({
          timestamp: tsMatch[1],
          type: typeMatch[1],
          summary
        });
      }
    }
    return entries;
  } catch {
    return [];
  }
}
function readBrainSummary() {
  const hot = readBrain();
  const recent = readLog(10);
  const lines = [];
  lines.push(`## SeoFlow Brain`);
  lines.push(`**Last updated:** ${hot.lastUpdated}`);
  lines.push(``);
  if (hot.lastRun) {
    const dur = (hot.lastRun.duration / 1e3).toFixed(0);
    lines.push(`**Last run:** ${hot.lastRun.timestamp} (${dur}s)`);
    lines.push(`  - Posts processed: ${hot.lastRun.postsProcessed}`);
    lines.push(`  - Changes: ${hot.lastRun.totalChanges}`);
    lines.push(`  - Errors: ${hot.lastRun.errors}`);
    lines.push(``);
  }
  if (hot.nextActions.length > 0) {
    lines.push(`**Next actions:**`);
    for (const a of hot.nextActions) {
      lines.push(`  \u2610 ${a}`);
    }
    lines.push(``);
  }
  if (hot.backlog.length > 0) {
    lines.push(`**Backlog (top 5):**`);
    for (const b of hot.backlog.slice(0, 5)) {
      lines.push(`  [${b.priority}] ${b.slug} \u2014 ${b.reason}`);
    }
    lines.push(``);
  }
  if (recent.length > 0) {
    lines.push(`**Recent log entries:**`);
    for (const e of recent) {
      lines.push(`  [${e.type}] ${e.summary}`);
    }
  }
  return lines.join("\n");
}
var BRAIN_DIR, HOT_PATH, LOG_PATH, DEFAULT_HOT;
var init_brain = __esm({
  "lib/brain/index.ts"() {
    "use strict";
    BRAIN_DIR = () => path3.join(process.cwd(), ".seoflow", "brain");
    HOT_PATH = () => path3.join(BRAIN_DIR(), "hot.md");
    LOG_PATH = () => path3.join(BRAIN_DIR(), "log.md");
    DEFAULT_HOT = {
      brain_schema: "seoflow-brain.v1",
      lastUpdated: (/* @__PURE__ */ new Date()).toISOString(),
      nextActions: [],
      recentPosts: [],
      backlog: [],
      issues: []
    };
  }
});

// lib/scheduler/index.ts
var scheduler_exports = {};
__export(scheduler_exports, {
  addSchedule: () => addSchedule,
  generateGithubCronWorkflow: () => generateGithubCronWorkflow,
  initSchedules: () => initSchedules,
  loadSchedules: () => loadSchedules,
  removeSchedule: () => removeSchedule,
  saveSchedules: () => saveSchedules
});
import fs4 from "node:fs";
import path4 from "node:path";
function getSchedulesPath(cwd = process.cwd()) {
  return path4.join(cwd, SCHEDULES_REL_PATH);
}
function loadSchedules(cwd = process.cwd()) {
  const filePath = getSchedulesPath(cwd);
  if (!fs4.existsSync(filePath)) {
    return [];
  }
  try {
    const raw = fs4.readFileSync(filePath, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
function saveSchedules(jobs, cwd = process.cwd()) {
  const filePath = getSchedulesPath(cwd);
  const dir = path4.dirname(filePath);
  if (!fs4.existsSync(dir)) {
    fs4.mkdirSync(dir, { recursive: true });
  }
  fs4.writeFileSync(filePath, JSON.stringify(jobs, null, 2) + "\n", "utf-8");
}
function addSchedule(input, cwd = process.cwd()) {
  const job = {
    ...input,
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  const existing = loadSchedules(cwd).filter((item) => item.id !== input.id);
  existing.push(job);
  saveSchedules(existing, cwd);
  return job;
}
function removeSchedule(id, cwd = process.cwd()) {
  const existing = loadSchedules(cwd);
  const filtered = existing.filter((item) => item.id !== id);
  if (filtered.length === existing.length) {
    return false;
  }
  saveSchedules(filtered, cwd);
  return true;
}
function generateGithubCronWorkflow(options = {}) {
  const cron = options.cron ?? "0 6 * * 1";
  const nodeVersion = options.nodeVersion ?? "20";
  const command2 = options.command ?? "npx seoflow audit --dry-run";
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
        run: ${command2}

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
function initSchedules(cwd = process.cwd()) {
  const schedulesPath = getSchedulesPath(cwd);
  const workflowPath = path4.join(cwd, WORKFLOW_REL_PATH);
  if (!fs4.existsSync(schedulesPath)) {
    const defaultJob = {
      id: "weekly-audit",
      name: "Weekly SEO Audit & Drift Check",
      cron: "0 6 * * 1",
      command: "npx seoflow audit --dry-run",
      enabled: true,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    saveSchedules([defaultJob], cwd);
  }
  if (!fs4.existsSync(workflowPath)) {
    const workflowDir = path4.dirname(workflowPath);
    if (!fs4.existsSync(workflowDir)) {
      fs4.mkdirSync(workflowDir, { recursive: true });
    }
    fs4.writeFileSync(workflowPath, generateGithubCronWorkflow(), "utf-8");
  }
  return { schedulesPath, workflowPath };
}
var SCHEDULES_REL_PATH, WORKFLOW_REL_PATH;
var init_scheduler = __esm({
  "lib/scheduler/index.ts"() {
    "use strict";
    SCHEDULES_REL_PATH = path4.join(".seoflow", "data", "schedules.json");
    WORKFLOW_REL_PATH = path4.join(".github", "workflows", "seoflow-cron.yml");
  }
});

// lib/mcp/server.ts
var server_exports = {};
__export(server_exports, {
  handleMcpRequest: () => handleMcpRequest,
  startMcpServer: () => startMcpServer
});
import { execFileSync } from "node:child_process";
import fs5 from "node:fs";
import path5 from "node:path";
import readline2 from "node:readline";
function okResponse(id, result) {
  return { jsonrpc: "2.0", id, result };
}
function errResponse(id, code, message, data) {
  return {
    jsonrpc: "2.0",
    id,
    error: data !== void 0 ? { code, message, data } : { code, message }
  };
}
function textResult(payload) {
  const text = typeof payload === "string" ? payload : JSON.stringify(payload, null, 2);
  return {
    content: [{ type: "text", text }]
  };
}
function readJsonIfExists(filePath) {
  if (!fs5.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs5.readFileSync(filePath, "utf-8"));
  } catch {
    return null;
  }
}
function parseAgentFrontmatter(raw, fallbackName) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) {
    return { name: fallbackName, description: "" };
  }
  const block = match[1];
  const nameMatch = block.match(/^name:\s*(.+)$/m);
  const descMatch = block.match(/^description:\s*(.+)$/m);
  return {
    name: nameMatch ? nameMatch[1].trim().replace(/^["']|["']$/g, "") : fallbackName,
    description: descMatch ? descMatch[1].trim().replace(/^["']|["']$/g, "") : ""
  };
}
function listAgents(agentsDir) {
  if (!fs5.existsSync(agentsDir)) return [];
  const files = fs5.readdirSync(agentsDir).filter((f) => f.endsWith(".md")).sort();
  return files.map((file) => {
    const raw = fs5.readFileSync(path5.join(agentsDir, file), "utf-8");
    const fallbackName = file.replace(/\.md$/, "");
    const meta = parseAgentFrontmatter(raw, fallbackName);
    return {
      name: meta.name,
      description: meta.description,
      file
    };
  });
}
async function handleToolCall(name, args, deps) {
  const cwd = deps.cwd ?? process.cwd();
  const agentsDir = deps.agentsDir ?? path5.join(cwd, "agents");
  switch (name) {
    case "seoflow_status": {
      const statePath = path5.join(cwd, ".seoflow", "data", "pipeline-state.json");
      const pipelineState = readJsonIfExists(statePath);
      let brainSummary;
      if (path5.resolve(cwd) === path5.resolve(process.cwd())) {
        brainSummary = readBrainSummary();
      } else {
        const hotPath = path5.join(cwd, ".seoflow", "brain", "hot.md");
        brainSummary = fs5.existsSync(hotPath) ? fs5.readFileSync(hotPath, "utf-8") : "No brain state initialized.";
      }
      return {
        ok: true,
        value: textResult({ pipelineState, brainSummary })
      };
    }
    case "seoflow_list_agents": {
      const agents = listAgents(agentsDir);
      return {
        ok: true,
        value: textResult({ count: agents.length, agents })
      };
    }
    case "seoflow_brain_read": {
      const logLinesLimit = typeof args.logLines === "number" && args.logLines > 0 ? Math.floor(args.logLines) : 50;
      const hotPath = path5.join(cwd, ".seoflow", "brain", "hot.md");
      const logPath = path5.join(cwd, ".seoflow", "brain", "log.md");
      const hot = fs5.existsSync(hotPath) ? fs5.readFileSync(hotPath, "utf-8") : null;
      const logLines = fs5.existsSync(logPath) ? fs5.readFileSync(logPath, "utf-8").split(/\r?\n/).filter((line) => line.length > 0).slice(-logLinesLimit) : [];
      return {
        ok: true,
        value: textResult({ hot, logLines })
      };
    }
    case "seoflow_schedules_list": {
      const schedules = loadSchedules(cwd);
      return {
        ok: true,
        value: textResult({ count: schedules.length, schedules })
      };
    }
    case "seoflow_schedule_add": {
      const id = typeof args.id === "string" ? args.id.trim() : "";
      const cron = typeof args.cron === "string" ? args.cron.trim() : "";
      const command2 = typeof args.command === "string" ? args.command.trim() : "";
      if (!id || !cron || !command2) {
        return {
          ok: false,
          code: -32602,
          message: "Invalid params: id, cron, and command are required strings."
        };
      }
      const capability = typeof args.capability === "string" ? args.capability.trim() : "";
      const nameVal = typeof args.name === "string" && args.name.trim() ? args.name.trim() : capability || id;
      const enabled = typeof args.enabled === "boolean" ? args.enabled : true;
      const job = addSchedule(
        {
          id,
          name: nameVal,
          cron,
          command: command2,
          enabled
        },
        cwd
      );
      return {
        ok: true,
        value: textResult({ added: job })
      };
    }
    case "seoflow_activity_log": {
      const limit = typeof args.limit === "number" && args.limit > 0 ? Math.floor(args.limit) : 20;
      const logPath = path5.join(cwd, ".seoflow", "data", "agent-activity.jsonl");
      if (!fs5.existsSync(logPath)) {
        return {
          ok: true,
          value: textResult({ count: 0, entries: [] })
        };
      }
      const lines = fs5.readFileSync(logPath, "utf-8").split(/\r?\n/).filter((line) => line.trim().length > 0).slice(-limit);
      const entries = lines.map((line) => {
        try {
          return JSON.parse(line);
        } catch {
          return { raw: line };
        }
      });
      return {
        ok: true,
        value: textResult({ count: entries.length, entries })
      };
    }
    case "seoflow_check_update": {
      const force = typeof args.force === "boolean" ? args.force : false;
      const result = await checkForUpdates({ cwd, force });
      const hasLocalUpdater = fs5.existsSync(path5.join(cwd, ".seoflow", "update.sh"));
      return {
        ok: true,
        value: textResult({
          ...result,
          updateCommands: hasLocalUpdater ? ["bash .seoflow/update.sh", "npm install -g @imsankz/seoflow@latest"] : ["npm install -g @imsankz/seoflow@latest"]
        })
      };
    }
    case "seoflow_apply_update": {
      const confirm = typeof args.confirm === "boolean" ? args.confirm : false;
      const localUpdater = path5.join(cwd, ".seoflow", "update.sh");
      const hasLocalUpdater = fs5.existsSync(localUpdater);
      const command2 = hasLocalUpdater ? "bash .seoflow/update.sh" : "npm install -g @imsankz/seoflow@latest";
      if (!confirm) {
        return {
          ok: true,
          value: textResult({
            applied: false,
            dryRun: true,
            command: command2,
            message: "Pass confirm: true to run the update command."
          })
        };
      }
      try {
        const output = hasLocalUpdater ? execFileSync("bash", [localUpdater], { cwd, encoding: "utf8", timeout: 12e4 }) : execFileSync("npm", ["install", "-g", "@imsankz/seoflow@latest"], {
          cwd,
          encoding: "utf8",
          timeout: 12e4
        });
        return {
          ok: true,
          value: textResult({
            applied: true,
            command: command2,
            output: output.slice(-2e3)
          })
        };
      } catch (err) {
        return {
          ok: false,
          code: -32603,
          message: `Update failed (${command2}): ${err instanceof Error ? err.message : String(err)}`
        };
      }
    }
    default:
      return {
        ok: false,
        code: -32602,
        message: `Unknown tool: ${name}`
      };
  }
}
async function handleMcpRequest(req, deps = {}) {
  const id = req.id ?? null;
  switch (req.method) {
    case "initialize":
      return okResponse(id, {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: SERVER_INFO
      });
    case "notifications/initialized":
      return null;
    case "ping":
      return okResponse(id, {});
    case "tools/list":
      return okResponse(id, { tools: TOOLS });
    case "tools/call": {
      const params = req.params ?? {};
      const toolName = typeof params.name === "string" ? params.name : "";
      if (!toolName) {
        return errResponse(id, -32602, "Invalid params: tool name is required.");
      }
      const args = params.arguments && typeof params.arguments === "object" && !Array.isArray(params.arguments) ? params.arguments : {};
      const outcome = await handleToolCall(toolName, args, deps);
      if (!outcome.ok) {
        return errResponse(id, outcome.code, outcome.message);
      }
      return okResponse(id, outcome.value);
    }
    default:
      if (req.id === void 0) {
        return null;
      }
      return errResponse(id, -32601, `Method not found: ${req.method}`);
  }
}
function startMcpServer(deps = {}) {
  const rl = readline2.createInterface({
    input: process.stdin,
    crlfDelay: Infinity
  });
  rl.on("line", async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let req;
    try {
      req = JSON.parse(trimmed);
    } catch {
      const parseErr = errResponse(null, -32700, "Parse error");
      process.stdout.write(JSON.stringify(parseErr) + "\n");
      return;
    }
    try {
      const res = await handleMcpRequest(req, deps);
      if (res !== null) {
        process.stdout.write(JSON.stringify(res) + "\n");
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const internalErr = errResponse(req.id ?? null, -32603, "Internal error", message);
      process.stdout.write(JSON.stringify(internalErr) + "\n");
    }
  });
}
var PROTOCOL_VERSION, SERVER_INFO, TOOLS;
var init_server = __esm({
  "lib/mcp/server.ts"() {
    "use strict";
    init_brain();
    init_scheduler();
    init_update_checker();
    PROTOCOL_VERSION = "2024-11-05";
    SERVER_INFO = {
      name: "seoflow",
      version: getCurrentVersion()
    };
    TOOLS = [
      {
        name: "seoflow_status",
        description: "Get SeoFlow pipeline state and brain summary.",
        inputSchema: {
          type: "object",
          properties: {}
        }
      },
      {
        name: "seoflow_list_agents",
        description: "List available SeoFlow specialist agents from agents/*.md.",
        inputSchema: {
          type: "object",
          properties: {}
        }
      },
      {
        name: "seoflow_brain_read",
        description: "Read .seoflow/brain/hot.md and recent .seoflow/brain/log.md lines.",
        inputSchema: {
          type: "object",
          properties: {
            logLines: {
              type: "number",
              description: "Maximum number of recent log.md lines to return (default 50)."
            }
          }
        }
      },
      {
        name: "seoflow_schedules_list",
        description: "List configured scheduled workflows from .seoflow/data/schedules.json.",
        inputSchema: {
          type: "object",
          properties: {}
        }
      },
      {
        name: "seoflow_schedule_add",
        description: "Add or update a scheduled SeoFlow workflow.",
        inputSchema: {
          type: "object",
          properties: {
            id: { type: "string", description: "Unique schedule identifier." },
            name: { type: "string", description: "Human-readable schedule name." },
            cron: { type: "string", description: "5-field cron expression." },
            command: { type: "string", description: "CLI command to execute." },
            capability: { type: "string", description: "Optional SeoFlow capability or agent name." },
            enabled: { type: "boolean", description: "Whether the schedule is enabled (default true)." }
          },
          required: ["id", "cron", "command"]
        }
      },
      {
        name: "seoflow_activity_log",
        description: "Read recent entries from .seoflow/data/agent-activity.jsonl.",
        inputSchema: {
          type: "object",
          properties: {
            limit: {
              type: "number",
              description: "Maximum number of recent activity entries to return (default 20)."
            }
          }
        }
      },
      {
        name: "seoflow_check_update",
        description: "Check if a newer version of SeoFlow is available on npm or GitHub.",
        inputSchema: {
          type: "object",
          properties: {
            force: {
              type: "boolean",
              description: "Bypass the 24-hour cache and check remotely right now."
            }
          }
        }
      },
      {
        name: "seoflow_apply_update",
        description: "Update SeoFlow via .seoflow/update.sh (for repo installs) or npm install -g @imsankz/seoflow@latest.",
        inputSchema: {
          type: "object",
          properties: {
            confirm: {
              type: "boolean",
              description: "Set true to execute the update; omit or false to preview the update command."
            }
          }
        }
      }
    ];
  }
});

// lib/agents/types.ts
var init_types = __esm({
  "lib/agents/types.ts"() {
    "use strict";
  }
});

// lib/agents/policy.ts
import fs6 from "node:fs";
import path6 from "node:path";
function nextActivityId() {
  _activityCounter++;
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 6);
  return `act-${ts}-${rand}-${_activityCounter}`;
}
function isCapabilityLevel(value) {
  return value === "read" || value === "propose" || value === "mutate" || value === "publish";
}
function checkCapability(agentId, required, policy) {
  const effectivePolicy = policy ?? DEFAULT_POLICY;
  const agentRule = effectivePolicy.agents?.[agentId];
  const granted = isCapabilityLevel(agentRule?.level) ? agentRule.level : isCapabilityLevel(effectivePolicy.defaultLevel) ? effectivePolicy.defaultLevel : "read";
  const allowed = CAPABILITY_RANK[granted] >= CAPABILITY_RANK[required];
  if (allowed) {
    return { allowed: true, granted };
  }
  return {
    allowed: false,
    granted,
    reason: `Policy denied "${agentId}": requires "${required}" capability, but only "${granted}" is granted.`
  };
}
function loadPolicyFromConfig(cwd) {
  const baseDir = cwd ?? process.cwd();
  const configPath = path6.join(baseDir, "seoflow.config.json");
  if (!fs6.existsSync(configPath)) {
    return { ...DEFAULT_POLICY };
  }
  try {
    const raw = JSON.parse(fs6.readFileSync(configPath, "utf-8"));
    const perms = raw?.permissions;
    if (!perms || typeof perms !== "object") {
      return { ...DEFAULT_POLICY };
    }
    return {
      defaultLevel: isCapabilityLevel(perms.defaultLevel) ? perms.defaultLevel : "read",
      allowedComms: typeof perms.allowedComms === "boolean" ? perms.allowedComms : false,
      agents: perms.agents && typeof perms.agents === "object" ? perms.agents : void 0
    };
  } catch {
    return { ...DEFAULT_POLICY };
  }
}
function getActivityLogPath(cwd) {
  const baseDir = cwd ?? process.cwd();
  return path6.join(baseDir, ".seoflow", "data", "agent-activity.jsonl");
}
function recordActivity(entry, cwd) {
  const fullEntry = {
    id: nextActivityId(),
    timestamp: (/* @__PURE__ */ new Date()).toISOString(),
    ...entry
  };
  const logPath = getActivityLogPath(cwd);
  fs6.mkdirSync(path6.dirname(logPath), { recursive: true });
  fs6.appendFileSync(logPath, `${JSON.stringify(fullEntry)}
`, "utf-8");
  return fullEntry;
}
function readActivityLog(limit, cwd) {
  const logPath = getActivityLogPath(cwd);
  if (!fs6.existsSync(logPath)) {
    return [];
  }
  const raw = fs6.readFileSync(logPath, "utf-8");
  const entries = [];
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      entries.push(JSON.parse(trimmed));
    } catch {
    }
  }
  if (limit !== void 0 && limit >= 0) {
    return limit === 0 ? [] : entries.slice(-limit);
  }
  return entries;
}
var CAPABILITY_RANK, DEFAULT_POLICY, _activityCounter;
var init_policy = __esm({
  "lib/agents/policy.ts"() {
    "use strict";
    CAPABILITY_RANK = {
      read: 0,
      propose: 1,
      mutate: 2,
      publish: 3
    };
    DEFAULT_POLICY = {
      defaultLevel: "read",
      allowedComms: false
    };
    _activityCounter = 0;
  }
});

// lib/agents/artifacts.ts
import fs7 from "node:fs";
import path7 from "node:path";
function nextArtifactId() {
  _artifactCounter++;
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 6);
  return `art-${ts}-${rand}-${_artifactCounter}`;
}
function sanitizeSegment(segment) {
  return segment.replace(/[^a-zA-Z0-9._-]/g, "_");
}
function getArtifactsRoot(cwd) {
  const baseDir = cwd ?? process.cwd();
  return path7.join(baseDir, ".seoflow", "data", "artifacts");
}
function emitArtifact(input, cwd) {
  const artifact = {
    id: nextArtifactId(),
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    ...input
  };
  const runDir = path7.join(getArtifactsRoot(cwd), sanitizeSegment(input.runId));
  fs7.mkdirSync(runDir, { recursive: true });
  const filePath = path7.join(runDir, `${sanitizeSegment(artifact.id)}.json`);
  fs7.writeFileSync(filePath, JSON.stringify(artifact, null, 2), "utf-8");
  return artifact;
}
function readArtifactsFromDir(dirPath) {
  if (!fs7.existsSync(dirPath)) return [];
  const artifacts = [];
  for (const file of fs7.readdirSync(dirPath)) {
    if (!file.endsWith(".json")) continue;
    try {
      const parsed = JSON.parse(fs7.readFileSync(path7.join(dirPath, file), "utf-8"));
      artifacts.push(parsed);
    } catch {
    }
  }
  return artifacts;
}
function readArtifactsForRun(runId, cwd) {
  const runDir = path7.join(getArtifactsRoot(cwd), sanitizeSegment(runId));
  return readArtifactsFromDir(runDir).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
function listArtifacts(runId, cwd) {
  if (runId) {
    return readArtifactsForRun(runId, cwd);
  }
  const root = getArtifactsRoot(cwd);
  if (!fs7.existsSync(root)) return [];
  const all = [];
  for (const entry of fs7.readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    all.push(...readArtifactsFromDir(path7.join(root, entry.name)));
  }
  return all.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
var _artifactCounter;
var init_artifacts = __esm({
  "lib/agents/artifacts.ts"() {
    "use strict";
    _artifactCounter = 0;
  }
});

// lib/providers/anthropic.ts
var BASE_URL, MODELS, anthropicProvider;
var init_anthropic = __esm({
  "lib/providers/anthropic.ts"() {
    "use strict";
    BASE_URL = "https://api.anthropic.com/v1/messages";
    MODELS = {
      "synthesis": "claude-3-5-sonnet-20241022",
      "routing": "claude-3-5-haiku-20241022"
    };
    anthropicProvider = {
      id: "anthropic",
      name: "Anthropic Claude (direct API)",
      authMode: "api-key",
      async availability() {
        return {
          id: "anthropic",
          name: "Anthropic Claude (direct API)",
          authMode: "api-key",
          installed: true,
          authed: !!process.env.ANTHROPIC_API_KEY
        };
      },
      async chat(input) {
        const apiKey = process.env.ANTHROPIC_API_KEY;
        if (!apiKey) return null;
        const model = input.model || MODELS[input.tier] || MODELS["synthesis"];
        const started = Date.now();
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), input.timeoutMs ?? 12e4);
          const messages = input.messages.map((m) => ({ role: m.role, content: m.content }));
          if (input.systemPrompt) {
          }
          const body = {
            model,
            max_tokens: input.maxTokens ?? 4096,
            temperature: input.temperature ?? 0.5,
            messages,
            ...input.systemPrompt ? { system: input.systemPrompt } : {}
          };
          const res = await fetch(BASE_URL, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-api-key": apiKey,
              "anthropic-version": "2023-06-01"
            },
            body: JSON.stringify(body),
            signal: controller.signal
          });
          clearTimeout(timer);
          if (!res.ok) {
            const text2 = await res.text().catch(() => "");
            console.error(`     Anthropic HTTP ${res.status}: ${text2.slice(0, 300)}`);
            return null;
          }
          const data = await res.json();
          const text = data?.content?.[0]?.text;
          if (!text) return null;
          const costUsd = data.usage?.input_tokens && data.usage?.output_tokens ? (data.usage.input_tokens + data.usage.output_tokens) * 3e-6 : void 0;
          return {
            text,
            costUsd,
            model,
            durationMs: Date.now() - started
          };
        } catch (e) {
          console.error(`     Anthropic error: ${e instanceof Error ? e.message : "Unknown"}`);
          return null;
        }
      }
    };
  }
});

// lib/providers/claude-cli.ts
import fs8 from "node:fs";
import path8 from "node:path";
async function spawnCapture(bin, args, opts) {
  const { spawn } = await import("node:child_process");
  return new Promise((resolve) => {
    const child = spawn(bin, args, { stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    child.on("error", (err) => {
      resolve({ stdout: "", stderr: `Failed to spawn: ${err.message}`, exitCode: 127, timedOut: false });
    });
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
    }, opts.timeoutMs);
    child.stdout?.on("data", (d) => stdout += d.toString());
    child.stderr?.on("data", (d) => stderr += d.toString());
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ stdout, stderr, exitCode: code ?? 1, timedOut });
    });
    if (opts.input) {
      child.stdin?.end(opts.input);
    }
  });
}
var BIN, claudeCliProvider;
var init_claude_cli = __esm({
  "lib/providers/claude-cli.ts"() {
    "use strict";
    BIN = process.env.SEOFLOW_CLAUDE_BIN || "claude";
    claudeCliProvider = {
      id: "claude-cli",
      name: "Claude (via claude CLI)",
      authMode: "subscription",
      async availability() {
        const probe = await spawnCapture(BIN, ["--version"], { timeoutMs: 5e3 });
        const installed = probe.exitCode === 0;
        let authed = false;
        if (installed) {
          const authPath = path8.join(process.env.HOME ?? "", ".claude", "auth.json");
          const authTomlPath = path8.join(process.env.HOME ?? "", ".claude", "auth.toml");
          authed = fs8.existsSync(authPath) || fs8.existsSync(authTomlPath);
        }
        return {
          id: "claude-cli",
          name: "Claude (via claude CLI)",
          authMode: "subscription",
          installed,
          authed,
          error: installed ? void 0 : probe.stderr || "claude CLI not on PATH"
        };
      },
      async chat(input) {
        const composed = `SYSTEM: ${input.systemPrompt}

${input.messages.map((m) => `${m.role === "user" ? "USER" : "ASSISTANT"}: ${m.content}`).join("\n\n")}`;
        const started = Date.now();
        const result = await spawnCapture(BIN, ["--print", "--no-color"], {
          timeoutMs: input.timeoutMs ?? 12e4,
          input: composed
        });
        if (result.exitCode !== 0) {
          console.error(`     Claude CLI error (${result.exitCode}): ${result.stderr.slice(0, 200)}`);
          return null;
        }
        return {
          text: result.stdout.trim(),
          durationMs: Date.now() - started
        };
      }
    };
  }
});

// lib/providers/codex-cli.ts
import fs9 from "node:fs";
import path9 from "node:path";
async function spawnChild(bin, args, opts) {
  const { spawn } = await import("node:child_process");
  return new Promise((resolve) => {
    const child = spawn(bin, args, { stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.on("error", (err) => resolve({ stdout: "", stderr: `Failed to spawn: ${err.message}`, exitCode: 127 }));
    const timer = setTimeout(() => child.kill("SIGTERM"), opts.timeoutMs);
    child.stdout?.on("data", (d) => stdout += d.toString());
    child.stderr?.on("data", (d) => stderr += d.toString());
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ stdout, stderr, exitCode: code ?? 1 });
    });
    if (opts.input) child.stdin?.end(opts.input);
  });
}
var BIN2, codexCliProvider;
var init_codex_cli = __esm({
  "lib/providers/codex-cli.ts"() {
    "use strict";
    BIN2 = process.env.SEOFLOW_CODEX_BIN || "codex";
    codexCliProvider = {
      id: "codex-cli",
      name: "Codex (via codex CLI)",
      authMode: "subscription",
      async availability() {
        const probe = await spawnChild(BIN2, ["--version"], { timeoutMs: 5e3 });
        const installed = probe.exitCode === 0;
        const authPath = path9.join(process.env.HOME ?? "", ".codex", "auth.json");
        const authTomlPath = path9.join(process.env.HOME ?? "", ".codex", "auth.toml");
        const authed = installed && (fs9.existsSync(authPath) || fs9.existsSync(authTomlPath));
        return {
          id: "codex-cli",
          name: "Codex (via codex CLI)",
          authMode: "subscription",
          installed,
          authed,
          error: installed ? void 0 : probe.stderr || "codex CLI not on PATH"
        };
      },
      async chat(input) {
        const composed = `SYSTEM:
${input.systemPrompt}

USER:
${input.messages.map((m) => `${m.role === "user" ? "" : "(assistant) "}${m.content}`).join("\n\n")}`;
        const args = ["exec", "-s", "read-only", ...input.model ? ["-m", input.model] : [], "-"];
        const started = Date.now();
        const result = await spawnChild(BIN2, args, { timeoutMs: input.timeoutMs ?? 12e4, input: composed });
        if (result.exitCode !== 0) {
          console.error(`     Codex CLI error (${result.exitCode}): ${result.stderr.slice(0, 200)}`);
          return null;
        }
        return { text: result.stdout.trim(), durationMs: Date.now() - started };
      }
    };
  }
});

// lib/providers/gemini-cli.ts
import fs10 from "node:fs";
import path10 from "node:path";
async function spawnChild2(bin, args, opts) {
  const { spawn } = await import("node:child_process");
  return new Promise((resolve) => {
    const child = spawn(bin, args, { stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.on("error", (err) => resolve({ stdout: "", stderr: `Failed to spawn: ${err.message}`, exitCode: 127 }));
    const timer = setTimeout(() => child.kill("SIGTERM"), opts.timeoutMs);
    child.stdout?.on("data", (d) => stdout += d.toString());
    child.stderr?.on("data", (d) => stderr += d.toString());
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ stdout, stderr, exitCode: code ?? 1 });
    });
    if (opts.input) child.stdin?.end(opts.input);
  });
}
var BIN3, authFailureNotified, geminiCliProvider;
var init_gemini_cli = __esm({
  "lib/providers/gemini-cli.ts"() {
    "use strict";
    BIN3 = process.env.SEOFLOW_GEMINI_BIN || "gemini";
    authFailureNotified = false;
    geminiCliProvider = {
      id: "gemini-cli",
      name: "Gemini (via gemini CLI)",
      authMode: "subscription",
      async availability() {
        const probe = await spawnChild2(BIN3, ["--version"], { timeoutMs: 5e3 });
        const installed = probe.exitCode === 0;
        const credCandidates = [
          path10.join(process.env.HOME ?? "", ".gemini", "oauth_creds.json"),
          path10.join(process.env.HOME ?? "", ".gemini", "creds.json"),
          path10.join(process.env.HOME ?? "", ".config", "gemini", "auth.json")
        ];
        const authed = installed && credCandidates.some((p) => fs10.existsSync(p));
        return {
          id: "gemini-cli",
          name: "Gemini (via gemini CLI)",
          authMode: "subscription",
          installed,
          authed,
          error: installed ? authed ? void 0 : "not authenticated" : probe.stderr || "gemini CLI not on PATH"
        };
      },
      async chat(input) {
        const composed = `SYSTEM:
${input.systemPrompt}

USER:
${input.messages.map((m) => `${m.role === "user" ? "" : "(assistant) "}${m.content}`).join("\n\n")}`;
        const args = ["-p", "Use the instructions and transcript below.", "--output-format", "json", ...input.model ? ["-m", input.model] : []];
        const started = Date.now();
        const result = await spawnChild2(BIN3, args, { timeoutMs: input.timeoutMs ?? 12e4, input: composed });
        if (result.exitCode !== 0) {
          const err = result.stderr.slice(0, 300);
          const isAuthFailure = /authenticat|Ineligible|credential|permission|login/i.test(err);
          if (isAuthFailure && !authFailureNotified) {
            authFailureNotified = true;
            console.error(`     \u26A0\uFE0F Gemini CLI auth failed (stale or ineligible credentials) \u2014 run \`gemini auth login\` or set GEMINI_API_KEY. Skipping Gemini CLI for this run.`);
          } else if (!isAuthFailure) {
            console.error(`     Gemini CLI error (${result.exitCode}): ${err}`);
          }
          return null;
        }
        return { text: result.stdout.trim(), durationMs: Date.now() - started };
      }
    };
  }
});

// lib/business-types/overlays.ts
function suggestBusinessType(contentDomain) {
  const lower = contentDomain.toLowerCase();
  for (const [type, overlay] of Object.entries(OVERLAYS)) {
    if (overlay.appliesTo.some((a) => lower.includes(a))) {
      return type;
    }
  }
  return "other";
}
var OVERLAYS;
var init_overlays = __esm({
  "lib/business-types/overlays.ts"() {
    "use strict";
    OVERLAYS = {
      "travel": {
        id: "travel",
        name: "Travel Blog",
        description: "Destination guides, itineraries, things-to-do, city pass reviews. First-person authority.",
        defaultSchema: "TravelGuide",
        contentPriorities: [
          "First-person authentic voice with specific details",
          "Practical information (prices, transit, timing)",
          "Visual proof \u2014 real photos, not stock",
          "Itinerary templates and ready-to-use plans",
          "Seasonal updates for time-sensitive content"
        ],
        keyMetrics: [
          "Guide rankings (position 1-3 for destination keywords)",
          "Affiliate click-through rate",
          "Page views per guide",
          "Return visitor rate"
        ],
        prioritySteps: ["keywords", "content", "review", "images", "links"],
        appliesTo: ["travel blog", "travel", "destination guide", "wanderlust"],
        antiPatterns: [
          "Generic descriptions without personal experience",
          "No specific prices or transit details",
          "Stock photos without original images",
          "Over-optimization that sacrifices authenticity",
          "AI-generated content without human fact-check"
        ]
      },
      "saas": {
        id: "saas",
        name: "SaaS / Software",
        description: "Comparison pages, alternative pages, integration docs, feature pages. Trial conversion content.",
        defaultSchema: "SoftwareApplication",
        contentPriorities: [
          "Comparison and alternative pages",
          "Feature-specific deep dives",
          "Integration documentation",
          "Use case and case study content",
          "Pricing and value messaging"
        ],
        keyMetrics: [
          "Trial signups from organic",
          "Feature page rankings",
          "Comparison page conversion rate",
          "Demo request volume"
        ],
        prioritySteps: ["technical", "schema", "content", "review", "keywords"],
        appliesTo: ["saas", "software", "developer tool", "api", "platform"],
        antiPatterns: [
          "Feature lists without buyer context",
          "Missing comparison content",
          "Over-reliance on generic schema",
          "Thin integration documentation",
          "No clear pricing or value prop in content"
        ]
      },
      "ecommerce": {
        id: "ecommerce",
        name: "E-Commerce",
        description: "Product pages, category pages, shopping intent optimization.",
        defaultSchema: "Product",
        contentPriorities: [
          "Product page depth and unique content",
          "Category page structure and internal linking",
          "Buying guides and comparison content",
          "Customer review integration",
          "Faceted navigation crawl optimization"
        ],
        keyMetrics: [
          "Organic revenue",
          "Product page rankings",
          "Category page CTR",
          "Product page conversion rate"
        ],
        prioritySteps: ["technical", "schema", "meta", "review", "report"],
        appliesTo: ["ecommerce", "shop", "store", "retail", "product"],
        antiPatterns: [
          "Duplicate product descriptions from manufacturer",
          "Thin category pages with no unique content",
          "Faceted navigation creating crawl traps",
          "Missing product schema",
          "Review content not optimized for rich results"
        ]
      },
      "affiliate": {
        id: "affiliate",
        name: "Affiliate Content",
        description: "Product comparisons, best-of lists, buyer-intent content. Hands-on testing authority.",
        defaultSchema: "Review",
        contentPriorities: [
          "Hands-on testing evidence and real photos",
          "Honest pros/cons and when to buy alternatives",
          "Regular price and recommendation updates",
          "Comparison tables with clear differentiators",
          "Dual-surface content (AI overview + organic click)"
        ],
        keyMetrics: [
          "Affiliate revenue per post",
          "Click-through rate to affiliate links",
          "Keyword rankings for buyer-intent queries",
          "Content freshness and update cadence"
        ],
        prioritySteps: ["keywords", "content", "review", "factcheck", "links"],
        appliesTo: ["affiliate", "best of", "review site", "comparison", "product review"],
        antiPatterns: [
          "No hands-on testing evidence",
          "Amazon boilerplate with no added value",
          "Outdated pricing and recommendations",
          "Over-aggressive affiliate links hurting UX",
          "Same affiliate content as every other site"
        ]
      },
      "lead-gen-b2b": {
        id: "lead-gen-b2b",
        name: "Lead Gen B2B",
        description: "Service pages, case studies, thought leadership. Trust and authority building.",
        defaultSchema: "Article",
        contentPriorities: [
          "Service page depth and specificity",
          "Case studies with real results",
          "Comparison content vs competitors",
          "Industry-specific thought leadership",
          "Trust signals and certifications"
        ],
        keyMetrics: [
          "Lead form fills",
          "Service page rankings",
          "Demo request conversion",
          "Case study engagement"
        ],
        prioritySteps: ["content", "schema", "technical", "review", "report"],
        appliesTo: ["agency", "consulting", "b2b", "professional services", "freelance"],
        antiPatterns: [
          "Generic service descriptions",
          "No case studies or proof of work",
          "Missing CTA or unclear next step",
          "No differentiation from competitors",
          "Pricing hidden or unclear"
        ]
      },
      "publisher-news": {
        id: "publisher-news",
        name: "Publisher / News",
        description: "Content velocity, topical authority, E-E-A-T, news indexing.",
        defaultSchema: "NewsArticle",
        contentPriorities: [
          "Content freshness and update velocity",
          "Topical authority through clusters",
          "Author E-E-A-T signals",
          "News indexing speed",
          "Reader engagement and retention"
        ],
        keyMetrics: [
          "Page views",
          "Ad RPM",
          "Indexation rate",
          "Return visitor rate"
        ],
        prioritySteps: ["technical", "content", "schema", "factcheck", "links"],
        appliesTo: ["publisher", "news", "magazine", "media", "journalism"],
        antiPatterns: [
          "Thin content for ad impressions",
          "No author bylines or credentials",
          "Missing news article schema",
          "Slow indexation of breaking content",
          "Poor internal linking between related stories"
        ]
      },
      "local-seo-services": {
        id: "local-seo-services",
        name: "Local SEO Services",
        description: "GBP optimization, local packs, service-area pages, review management.",
        defaultSchema: "LocalBusiness",
        contentPriorities: [
          "GBP listing optimization",
          "Local service-area pages",
          "City-specific landing pages",
          "Review generation and management",
          "Local citation consistency"
        ],
        keyMetrics: [
          "GBP insights (views, clicks, direction requests)",
          "Local pack rankings",
          "Phone call volume",
          "Review count and rating"
        ],
        prioritySteps: ["schema", "technical", "content", "review", "report"],
        appliesTo: ["local business", "service area", "plumber", "contractor", "restaurant"],
        antiPatterns: [
          "NAP inconsistency across listings",
          "GBP listing not claimed or verified",
          "No local schema markup",
          "Keyword-stuffed city pages with no value",
          "Ignoring negative reviews"
        ]
      },
      "blog": {
        id: "blog",
        name: "Blog / Content Site",
        description: "Informational content, topical clusters, reader engagement.",
        defaultSchema: "Article",
        contentPriorities: [
          "Topical authority through content clusters",
          "Information gain vs top-ranking results",
          "Reader engagement metrics",
          "Email list building",
          "Evergreen content updates"
        ],
        keyMetrics: [
          "Organic traffic",
          "Keyword rankings",
          "Time on page",
          "Email signups"
        ],
        prioritySteps: ["keywords", "content", "links", "technical", "review"],
        appliesTo: ["blog", "content site", "personal blog", "niche site"],
        antiPatterns: [
          "Mass-produced AI content with no unique value",
          "No author identity or E-E-A-T",
          "Keyword stuffing for ranking attempts",
          "No internal linking strategy",
          "No clear monetization path"
        ]
      },
      "other": {
        id: "other",
        name: "General / Other",
        description: "General SEO strategy with customizable priorities.",
        defaultSchema: "Article",
        contentPriorities: [
          "Content quality improvement",
          "Technical SEO basics",
          "Keyword research and targeting",
          "Internal linking",
          "Performance optimization"
        ],
        keyMetrics: [
          "Organic traffic",
          "Keyword rankings",
          "Bounce rate",
          "Conversions"
        ],
        prioritySteps: ["meta", "technical", "content", "links", "review"],
        appliesTo: ["other", "general", "misc"],
        antiPatterns: [
          "No clear business goal for SEO",
          "Missing analytics setup",
          "No baseline measurement before optimization"
        ]
      }
    };
  }
});

// lib/config.ts
var config_exports = {};
__export(config_exports, {
  DEFAULT_CONTENT_TYPES: () => DEFAULT_CONTENT_TYPES,
  configure: () => configure,
  getAffiliateTriggers: () => getAffiliateTriggers,
  getAiContext: () => getAiContext,
  getAuditLogPath: () => getAuditLogPath,
  getBookingTriggers: () => getBookingTriggers,
  getBusinessType: () => getBusinessType,
  getClientSlug: () => getClientSlug,
  getContentDomain: () => getContentDomain,
  getContentTypes: () => getContentTypes,
  getDefaultCategory: () => getDefaultCategory,
  getGapQueuePath: () => getGapQueuePath,
  getImageKitConfig: () => getImageKitConfig,
  getImageSearchFallback: () => getImageSearchFallback,
  getKeywordCachePath: () => getKeywordCachePath,
  getPostsDir: () => getPostsDir,
  getSchemaInjectBody: () => getSchemaInjectBody,
  getSiteAuthor: () => getSiteAuthor,
  getSiteUrl: () => getSiteUrl,
  getToolTriggers: () => getToolTriggers,
  getWritingSample: () => getWritingSample,
  loadConfig: () => loadConfig,
  resetConfig: () => resetConfig
});
import fs11 from "fs";
import path11 from "path";
function findRoot() {
  let dir = process.cwd();
  for (let i = 0; i < 10; i++) {
    if (fs11.existsSync(path11.join(dir, CONFIG_FILE))) return dir;
    const p = path11.dirname(dir);
    if (p === dir) break;
    dir = p;
  }
  return process.cwd();
}
function loadConfig() {
  if (_config) return _config;
  const root = findRoot();
  const p = path11.join(root, CONFIG_FILE);
  if (!fs11.existsSync(p)) {
    throw new Error(`No ${CONFIG_FILE} found. Run \`npx seoflow init\` first.`);
  }
  let raw;
  try {
    raw = JSON.parse(fs11.readFileSync(p, "utf8"));
  } catch (e) {
    throw new Error(`Invalid JSON in ${CONFIG_FILE}: ${e instanceof Error ? e.message : e}`);
  }
  if (!raw || typeof raw !== "object") {
    throw new Error(`${CONFIG_FILE} must be a JSON object.`);
  }
  const r = (s) => path11.resolve(root, s);
  _config = {
    ...raw,
    postsDir: r(raw.postsDir),
    gscPagesCsv: r(raw.gscPagesCsv),
    gscQueriesCsv: r(raw.gscQueriesCsv),
    auditLogPath: r(raw.auditLogPath),
    keywordCachePath: r(raw.keywordCachePath),
    gapQueuePath: raw.gapQueuePath ? r(raw.gapQueuePath) : path11.resolve(root, "data/content-gaps.json")
  };
  return _config;
}
function getPostsDir() {
  return loadConfig().postsDir;
}
function getAuditLogPath() {
  return loadConfig().auditLogPath;
}
function getKeywordCachePath() {
  return loadConfig().keywordCachePath;
}
function getSiteUrl() {
  return loadConfig().siteUrl;
}
function getSiteAuthor() {
  return loadConfig().author;
}
function getToolTriggers() {
  return loadConfig().tools;
}
function getBookingTriggers() {
  return loadConfig().bookings;
}
function getAffiliateTriggers() {
  return loadConfig().affiliates || [];
}
function getGapQueuePath() {
  return loadConfig().gapQueuePath;
}
function getImageKitConfig() {
  return loadConfig().imageKit || null;
}
function getSchemaInjectBody() {
  return loadConfig().schema?.injectBody !== false;
}
function getWritingSample(contentType) {
  const c = loadConfig();
  if (c.writingSamples && contentType && c.writingSamples[contentType]) {
    return c.writingSamples[contentType];
  }
  if (c.writingSamples?.default) return c.writingSamples.default;
  return c.writingSample;
}
function getContentDomain() {
  return loadConfig().contentDomain || "blog";
}
function getBusinessType() {
  const cfg = loadConfig();
  if (cfg.businessType) return cfg.businessType;
  return suggestBusinessType(getContentDomain());
}
function getClientSlug() {
  return loadConfig().siteName.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}
function getImageSearchFallback() {
  return loadConfig().imageSearchFallback || "travel";
}
function getDefaultCategory() {
  return loadConfig().defaultCategory || loadConfig().generation?.defaultCategory || "travel";
}
function getContentTypes() {
  return loadConfig().contentTypes || DEFAULT_CONTENT_TYPES;
}
function getAiContext() {
  const c = loadConfig();
  return {
    siteName: c.siteName,
    siteUrl: c.siteUrl,
    author: c.author,
    authorLocation: c.authorLocation,
    writingSample: c.writingSample,
    contentDomain: c.contentDomain || "blog"
  };
}
function configure(config) {
  _config = config;
}
function resetConfig() {
  _config = null;
}
var CONFIG_FILE, _config, DEFAULT_CONTENT_TYPES;
var init_config = __esm({
  "lib/config.ts"() {
    "use strict";
    init_overlays();
    CONFIG_FILE = "seoflow.config.json";
    _config = null;
    DEFAULT_CONTENT_TYPES = {
      "guide": {
        schema: "TravelGuide",
        instructions: `Write a comprehensive travel guide. Include practical tips, transportation options, best time to visit, where to stay (budget/mid-range/splurge), and local customs. Use first-person where relevant ("I found that...", "In my experience..."). Include specific prices, transit times, and real details.`
      },
      "itinerary": {
        schema: "Itinerary",
        instructions: `Write a day-by-day itinerary. Include specific timings, meal recommendations, transit between stops, and practical tips for each day. Start with a "Quick Summary" box highlighting the itinerary at a glance. Include a budget breakdown section.`
      },
      "city-itinerary-3d": {
        schema: "Itinerary",
        instructions: `Write a 3-day city itinerary. Follow this exact H2 structure: Why {destination} Is Worth 3 Days -> Getting to {destination} (train/flight/bus + prices) -> Getting Around {destination} (transport options + day pass cost) -> Where to Stay in {destination} (3 budget tiers + neighbourhood names) -> Day 1: [Theme] (hour-by-hour, entry prices, opening hours) -> Day 2: [Theme] -> Day 3: [Theme] -> Best Restaurants in {destination} (5-6 picks, dish + price range) -> {destination} Budget Breakdown (table: budget/mid/comfort daily cost) -> Best Time to Visit -> Practical Tips -> FAQs (5-6 questions). Open with a 2-sentence quick-summary of what's realistically doable in 3 days, the top 3 highlights, and the best base neighbourhood.`
      },
      "city-itinerary-week": {
        schema: "Itinerary",
        instructions: `Write a 1-week city/region itinerary. Same structure as a 3-day itinerary but with Day 1 through Day 7 (or day-by-day sub-regions for multi-stop trips), plus a day-trip options section. Include a budget breakdown table and a "how to adjust if you only have X days" note.`
      },
      "things-to-do": {
        schema: "TravelGuide",
        instructions: `Write a things-to-do guide with categorized attractions. Structure: overview comparison table -> numbered attraction entries (1 through 10-15, each with hours, ticket price, how to get there, honest note on whether it's worth it) -> Free Things to Do -> Day Trips from {destination} -> Practical Tips -> FAQs. Group remaining entries by category (museums, outdoor, free) or by neighbourhood when the list is long.`
      },
      "city-pass-review": {
        schema: "Review",
        instructions: `Write an honest review of the city pass. Open with a 2-sentence verdict: who should buy it, who shouldn't. Then: What's Included (full list + individual attraction prices) -> Pass Prices table (with affiliate booking link) -> Is It Worth It? My Calculation (cost comparison table: pass price vs sum of individual tickets for a realistic itinerary) -> How to Use the Pass -> What's NOT Included (gotchas) -> Alternatives to the Pass -> FAQs. Never inflate the verdict \u2014 if the pass only pays off for specific itineraries, say so explicitly.`
      },
      "where-to-stay": {
        schema: "TravelGuide",
        instructions: `Write a where-to-stay guide. Structure: neighbourhood overview -> Best Neighbourhoods table (name | vibe | price range | best for) -> Best for First-Timers (hotels at 3 price tiers) -> Best for Budget Travellers -> Best for Families -> Booking Tips (when to book, which platforms) -> FAQs. Name real neighbourhoods, not generic "downtown"/"city centre".`
      },
      "best-restaurants": {
        schema: "TravelGuide",
        instructions: `Write a best-restaurants guide. 8-12 picks grouped by cuisine or price tier, each with: dish to order, price range, neighbourhood, and one specific detail that proves you'd actually recommend it (not generic "cozy atmosphere" praise). Include a local-food-terms glossary if the cuisine has unfamiliar dishes. Close with practical tips (reservations, tipping norms, meal times) and FAQs.`
      },
      "day-trips": {
        schema: "TravelGuide",
        instructions: `Write a day-trips-from-{destination} guide. 5-8 destinations, each with: travel time + cost from {destination}, what to do in a single day there, and whether it needs a full day or can be combined with another stop. Include a comparison table (destination | travel time | cost | best for) up top. Close with practical tips (booking trains in advance, luggage storage) and FAQs.`
      },
      "budget-guide": {
        schema: "TravelGuide",
        instructions: `Write a {destination}-on-a-budget guide. Structure: realistic daily budget table (budget/mid/comfort tiers, broken into accommodation/food/transport/activities) -> money-saving tips per category -> free/cheap things to do -> how prices compare to nearby destinations -> FAQs. Every claim needs a EUR number attached.`
      },
      "country-guide": {
        schema: "TravelGuide",
        instructions: `Write a country-level travel guide. Structure: overview + when to visit -> getting in (major airports/border crossings) -> getting around (trains/buses/car, with a country rail-pass note if relevant) -> top regions/cities to include in an itinerary (link out to per-city guides) -> money + costs -> practical tips (language, tipping, safety) -> FAQs.`
      },
      "country-itinerary": {
        schema: "Itinerary",
        instructions: `Write a country-level multi-city itinerary (typically 1-2 weeks). Structure as a route: stop-by-stop with nights-per-stop, inter-city transport (time + price), and a day-by-day breakdown per stop. Include a budget breakdown and an "if you only have X days, cut these stops" note.`
      },
      "transportation": {
        schema: "TravelGuide",
        instructions: `Write a transportation/getting-around guide. Cover every mode relevant to the destination (metro/tram/bus/train/taxi/rideshare/bike), each with: cost, how to buy tickets, coverage area, and when it's the right choice vs the alternatives. Include a day-pass vs single-ticket cost comparison and an airport-to-city-centre section.`
      },
      "getting-around": {
        schema: "TravelGuide",
        instructions: `Same as transportation: cover every mode relevant to the destination, cost, ticket-buying process, coverage, and when each is the right choice. Include a day-pass vs single-ticket comparison.`
      },
      "article": {
        schema: "Article",
        instructions: `Write an informative article. Use first-person perspective where relevant. Include specific examples, data points, and practical takeaways. Structure with clear H2 sections.`
      }
    };
  }
});

// lib/providers/openrouter.ts
var BASE_URL2, openrouterProvider;
var init_openrouter = __esm({
  "lib/providers/openrouter.ts"() {
    "use strict";
    init_config();
    BASE_URL2 = process.env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1/chat/completions";
    openrouterProvider = {
      id: "openrouter",
      name: "OpenRouter (300+ models)",
      authMode: "api-key",
      async availability() {
        return {
          id: "openrouter",
          name: "OpenRouter (300+ models)",
          authMode: "api-key",
          installed: true,
          authed: !!process.env.OPENROUTER_API_KEY
        };
      },
      async chat(input) {
        const apiKey = process.env.OPENROUTER_API_KEY;
        if (!apiKey) return null;
        let siteUrl = "";
        let siteName = "";
        try {
          siteUrl = getSiteUrl();
          siteName = loadConfig().siteName;
        } catch {
        }
        const model = input.model ?? "google/gemini-3.5-flash";
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), input.timeoutMs ?? 12e4);
          const res = await fetch(BASE_URL2, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${apiKey}`,
              "HTTP-Referer": siteUrl ? `https://${siteUrl}` : "https://seoflow",
              "X-Title": siteName ? `${siteName} SeoFlow` : "SeoFlow"
            },
            body: JSON.stringify({
              model,
              messages: [
                { role: "system", content: input.systemPrompt },
                ...input.messages.map((m) => ({ role: m.role, content: m.content }))
              ],
              temperature: input.temperature ?? 0.5,
              max_tokens: input.maxTokens ?? 8192
            }),
            signal: controller.signal
          });
          clearTimeout(timer);
          if (!res.ok) {
            const text2 = await res.text().catch(() => "");
            console.error(`     OpenRouter HTTP ${res.status}: ${text2.slice(0, 300)}`);
            return null;
          }
          const data = await res.json();
          const text = data?.choices?.[0]?.message?.content;
          if (!text) return null;
          return { text };
        } catch (e) {
          const msg = e instanceof Error ? e.message : "Unknown error";
          console.error(`     OpenRouter error: ${msg}`);
          return null;
        }
      }
    };
  }
});

// lib/providers/gemini.ts
var GEMINI_MODEL, geminiProvider;
var init_gemini = __esm({
  "lib/providers/gemini.ts"() {
    "use strict";
    GEMINI_MODEL = "gemini-3.5-flash";
    geminiProvider = {
      id: "gemini",
      name: "Gemini 2.5 Flash (Google)",
      authMode: "api-key",
      async availability() {
        return {
          id: "gemini",
          name: "Gemini 2.5 Flash (Google)",
          authMode: "api-key",
          installed: true,
          authed: !!process.env.GEMINI_API_KEY
        };
      },
      async chat(input) {
        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) return null;
        const model = input.model || GEMINI_MODEL;
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), input.timeoutMs ?? 12e4);
          const parts = [];
          if (input.systemPrompt) {
            parts.push({ text: `SYSTEM: ${input.systemPrompt}

` });
          }
          for (const msg of input.messages) {
            parts.push({ text: `${msg.role === "user" ? "USER" : "ASSISTANT"}: ${msg.content}

` });
          }
          const res = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts }],
              generationConfig: {
                temperature: input.temperature ?? 0.5,
                maxOutputTokens: input.maxTokens ?? 8192
              }
            }),
            signal: controller.signal
          });
          clearTimeout(timer);
          if (!res.ok) {
            const text2 = await res.text().catch(() => "");
            console.error(`     Gemini HTTP ${res.status}: ${text2.slice(0, 300)}`);
            return null;
          }
          const data = await res.json();
          const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (!text) {
            const reason = data?.promptFeedback?.blockReason || data?.candidates?.[0]?.finishReason || "empty";
            console.error(`     Gemini blocked: ${reason}`);
            return null;
          }
          return { text };
        } catch (e) {
          console.error(`     Gemini error: ${e instanceof Error ? e.message : "Unknown"}`);
          return null;
        }
      }
    };
  }
});

// lib/providers/openai-compat.ts
function parseChatCompletion(raw) {
  try {
    const data = JSON.parse(raw);
    return data?.choices?.[0]?.message?.content ?? null;
  } catch {
    const lines = raw.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).filter((l) => l && l !== "[DONE]");
    let combined = "";
    for (const line of lines) {
      try {
        const chunk = JSON.parse(line);
        const delta = chunk?.choices?.[0]?.delta?.content ?? chunk?.choices?.[0]?.message?.content;
        if (delta) combined += delta;
      } catch {
      }
    }
    return combined || null;
  }
}
var openaiProvider;
var init_openai_compat = __esm({
  "lib/providers/openai-compat.ts"() {
    "use strict";
    openaiProvider = {
      id: "openai",
      name: "OpenAI-compatible gateway",
      authMode: "api-key",
      async availability() {
        return {
          id: "openai",
          name: "OpenAI-compatible gateway",
          authMode: "api-key",
          installed: true,
          authed: !!process.env.OPENAI_API_KEY
        };
      },
      async chat(input) {
        const apiKey = process.env.OPENAI_API_KEY;
        if (!apiKey) return null;
        const baseUrl = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
        const model = input.model || process.env.OPENAI_MODEL || "gpt-4o-mini";
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), input.timeoutMs ?? 12e4);
          const res = await fetch(`${baseUrl}/chat/completions`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${apiKey}`
            },
            body: JSON.stringify({
              model,
              stream: false,
              messages: [
                { role: "system", content: input.systemPrompt },
                ...input.messages.map((m) => ({ role: m.role, content: m.content }))
              ],
              temperature: input.temperature ?? 0.5,
              max_tokens: input.maxTokens ?? 8192
            }),
            signal: controller.signal
          });
          clearTimeout(timer);
          if (!res.ok) {
            const text2 = await res.text().catch(() => "");
            console.error(`     OpenAI-compatible gateway HTTP ${res.status}: ${text2.slice(0, 300)}`);
            return null;
          }
          const raw = await res.text();
          const text = parseChatCompletion(raw);
          if (!text) return null;
          return { text };
        } catch (e) {
          const msg = e instanceof Error ? e.message : "Unknown error";
          console.error(`     OpenAI-compatible gateway error: ${msg}`);
          return null;
        }
      }
    };
  }
});

// lib/providers/index.ts
var providers_exports = {};
__export(providers_exports, {
  detectAll: () => detectAll,
  logProviderStatus: () => logProviderStatus,
  providers: () => providers,
  selectProvider: () => selectProvider
});
async function detectAll() {
  return Promise.all(ALL.map((p) => p.availability()));
}
async function logProviderStatus() {
  const all = await detectAll();
  const anyAvailable = all.some((a) => a.authed);
  if (!anyAvailable) {
    console.log("   \u26A0\uFE0F  No AI providers available. Set GEMINI_API_KEY, OPENROUTER_API_KEY, or ANTHROPIC_API_KEY.");
    return;
  }
  for (const a of all) {
    if (a.authed) {
      console.log(`   \u2705 ${a.name}`);
    } else if (a.installed) {
      console.log(`   \u23ED  ${a.name} \u2014 not authenticated`);
    } else {
      console.log(`   \u26AA ${a.name} \u2014 not installed (${a.error || "check PATH"})`);
    }
  }
}
async function selectProvider() {
  const preferred = process.env.AI_PROVIDER?.toLowerCase().trim();
  const all = await detectAll();
  const byId = new Map(all.map((a) => [a.id, a]));
  const authedIds = all.filter((a) => a.authed).map((a) => a.id);
  const order = [];
  if (preferred && providers[preferred]) {
    const av = byId.get(preferred);
    if (av?.authed) {
      order.push(preferred);
    }
  }
  for (const id of PREFERENCE_ORDER) {
    if (id !== preferred && byId.get(id)?.authed && !order.includes(id)) {
      order.push(id);
    }
  }
  if (order.length === 0) {
    throw new Error(
      "No AI provider available. Set GEMINI_API_KEY, OPENROUTER_API_KEY, or ANTHROPIC_API_KEY in your env / .seoflow/.env."
    );
  }
  const primaryProvider = providers[order[0]];
  const fallbacks = order.slice(1).map((id) => providers[id]).filter(Boolean);
  if (fallbacks.length === 0) {
    return primaryProvider;
  }
  return {
    id: primaryProvider.id,
    name: `${primaryProvider.name} + fallback`,
    authMode: primaryProvider.authMode,
    availability: () => primaryProvider.availability(),
    async chat(input) {
      for (const provider of [primaryProvider, ...fallbacks]) {
        try {
          const result = await provider.chat(input);
          if (result) return result;
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          console.log(`     \u26A0\uFE0F  ${provider.name} failed (${msg.slice(0, 80)}), trying next...`);
        }
      }
      return null;
    }
  };
}
var ALL, providers, PREFERENCE_ORDER;
var init_providers = __esm({
  "lib/providers/index.ts"() {
    "use strict";
    init_anthropic();
    init_claude_cli();
    init_codex_cli();
    init_gemini_cli();
    init_openrouter();
    init_gemini();
    init_openai_compat();
    ALL = [
      claudeCliProvider,
      codexCliProvider,
      geminiCliProvider,
      anthropicProvider,
      openrouterProvider,
      geminiProvider,
      openaiProvider
    ];
    providers = {};
    for (const p of ALL) {
      providers[p.id] = p;
    }
    PREFERENCE_ORDER = [
      "claude-cli",
      "codex-cli",
      "gemini-cli",
      "anthropic",
      "openrouter",
      "gemini",
      "openai"
    ];
  }
});

// lib/agents/runner.ts
import fs12 from "node:fs";
import path12 from "node:path";
import { fileURLToPath } from "node:url";
function getPackageAgentsDir() {
  const thisFile = fileURLToPath(import.meta.url);
  return path12.resolve(path12.dirname(thisFile), "..", "..", "agents");
}
function getAgentSearchDirs(cwd) {
  const baseDir = cwd ?? process.cwd();
  const candidates = [
    path12.join(baseDir, ".seoflow", "agents"),
    path12.join(baseDir, "agents"),
    getPackageAgentsDir()
  ];
  return Array.from(new Set(candidates));
}
function parseAgentMarkdown(filePath, fallbackId) {
  const raw = fs12.readFileSync(filePath, "utf-8");
  let name = fallbackId;
  let description = "";
  let body = raw;
  const fmMatch = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (fmMatch) {
    const frontmatter = fmMatch[1];
    body = fmMatch[2].trim();
    for (const line of frontmatter.split(/\r?\n/)) {
      const nameMatch = line.match(/^name:\s*(.+)$/);
      if (nameMatch) {
        name = nameMatch[1].trim().replace(/^['"]|['"]$/g, "");
      }
      const descMatch = line.match(/^description:\s*(.+)$/);
      if (descMatch) {
        description = descMatch[1].trim().replace(/^['"]|['"]$/g, "");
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
function listAvailableAgents(cwd) {
  const byId = /* @__PURE__ */ new Map();
  for (const dir of getAgentSearchDirs(cwd)) {
    if (!fs12.existsSync(dir)) continue;
    for (const file of fs12.readdirSync(dir)) {
      if (!file.endsWith(".md")) continue;
      const id = file.slice(0, -3);
      if (byId.has(id)) continue;
      const fullPath = path12.join(dir, file);
      const parsed = parseAgentMarkdown(fullPath, id);
      byId.set(id, {
        id,
        name: parsed.name,
        description: parsed.description,
        path: fullPath
      });
    }
  }
  return Array.from(byId.values()).sort((a, b) => a.id.localeCompare(b.id));
}
function findAgentFile(agentId, cwd) {
  const filename = agentId.endsWith(".md") ? agentId : `${agentId}.md`;
  for (const dir of getAgentSearchDirs(cwd)) {
    const candidate = path12.join(dir, filename);
    if (fs12.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}
function extractStructuredResponse(text) {
  const jsonFence = text.match(/```json\s*([\s\S]*?)```/i);
  if (jsonFence) {
    try {
      const parsed = JSON.parse(jsonFence[1].trim());
      const summary = typeof parsed.summary === "string" ? parsed.summary : text.slice(0, 240);
      const proposals2 = Array.isArray(parsed.proposals) ? parsed.proposals.filter((p) => typeof p === "string") : [];
      return { summary, proposals: proposals2, data: parsed };
    } catch {
    }
  }
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const proposals = lines.filter((l) => /^[-*]\s+/.test(l)).map((l) => l.replace(/^[-*]\s+/, "")).slice(0, 10);
  return {
    summary: lines[0] ?? text.slice(0, 240),
    proposals,
    data: null
  };
}
async function runAgent(options, cwd) {
  const baseDir = cwd ?? process.cwd();
  const requiredCapability = options.requiredCapability ?? "read";
  const policy = options.policy ?? loadPolicyFromConfig(baseDir);
  const check = checkCapability(options.agentId, requiredCapability, policy);
  if (!check.allowed) {
    recordActivity(
      {
        agentId: options.agentId,
        action: "run",
        capability: requiredCapability,
        allowed: false,
        slug: options.slug,
        detail: check.reason
      },
      baseDir
    );
    return {
      agentId: options.agentId,
      success: false,
      summary: check.reason ?? "Blocked by capability policy",
      proposals: [],
      artifacts: [],
      blockedByPolicy: check.reason
    };
  }
  if (options.dryRun) {
    recordActivity(
      {
        agentId: options.agentId,
        action: "dry-run",
        capability: requiredCapability,
        allowed: true,
        slug: options.slug,
        detail: options.goal
      },
      baseDir
    );
    return {
      agentId: options.agentId,
      success: true,
      summary: `[dry-run] Would run agent "${options.agentId}" with "${requiredCapability}" capability.`,
      proposals: [],
      artifacts: []
    };
  }
  const agentFile = findAgentFile(options.agentId, baseDir);
  if (!agentFile) {
    const err = `Agent definition not found for "${options.agentId}".`;
    recordActivity(
      {
        agentId: options.agentId,
        action: "run",
        capability: requiredCapability,
        allowed: true,
        slug: options.slug,
        detail: err
      },
      baseDir
    );
    return {
      agentId: options.agentId,
      success: false,
      summary: err,
      proposals: [],
      artifacts: [],
      error: err
    };
  }
  const parsedAgent = parseAgentMarkdown(agentFile, options.agentId);
  const upstreamArtifacts = options.runId ? readArtifactsForRun(options.runId, baseDir) : [];
  let provider;
  try {
    provider = await selectProvider();
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    recordActivity(
      {
        agentId: options.agentId,
        action: "run:skipped",
        capability: requiredCapability,
        allowed: true,
        slug: options.slug,
        detail: `No AI provider available: ${msg}`
      },
      baseDir
    );
    return {
      agentId: options.agentId,
      success: false,
      summary: `Skipped "${options.agentId}": no AI provider configured.`,
      proposals: [],
      artifacts: [],
      error: msg
    };
  }
  const contextLines = [`Goal: ${options.goal}`];
  if (options.slug) contextLines.push(`Target slug: ${options.slug}`);
  contextLines.push(`Granted capability: ${check.granted}`);
  if (upstreamArtifacts.length > 0) {
    contextLines.push("", "Upstream artifacts:");
    for (const art of upstreamArtifacts) {
      contextLines.push(`- [${art.fromAgent}] (${art.kind}): ${art.summary}`);
    }
  }
  try {
    const chatResult = await provider.chat({
      tier: "synthesis",
      systemPrompt: parsedAgent.body,
      messages: [{ role: "user", content: contextLines.join("\n") }]
    });
    if (!chatResult || !chatResult.text) {
      const err = `Provider "${provider.name}" returned an empty response.`;
      recordActivity(
        {
          agentId: options.agentId,
          action: "run:failed",
          capability: requiredCapability,
          allowed: true,
          slug: options.slug,
          detail: err
        },
        baseDir
      );
      return {
        agentId: options.agentId,
        success: false,
        summary: err,
        proposals: [],
        artifacts: [],
        provider: provider.id,
        error: err
      };
    }
    const extracted = extractStructuredResponse(chatResult.text);
    const artifacts = [];
    if (options.runId || extracted.data) {
      const artifact = emitArtifact(
        {
          runId: options.runId ?? "ad-hoc",
          fromAgent: options.agentId,
          kind: "agent-output",
          slug: options.slug,
          summary: extracted.summary,
          data: extracted.data ?? {
            proposals: extracted.proposals,
            text: chatResult.text
          }
        },
        baseDir
      );
      artifacts.push(artifact);
    }
    recordActivity(
      {
        agentId: options.agentId,
        action: "run:succeeded",
        capability: requiredCapability,
        allowed: true,
        slug: options.slug,
        detail: extracted.summary
      },
      baseDir
    );
    return {
      agentId: options.agentId,
      success: true,
      summary: extracted.summary,
      proposals: extracted.proposals,
      artifacts,
      provider: provider.id
    };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    recordActivity(
      {
        agentId: options.agentId,
        action: "run:error",
        capability: requiredCapability,
        allowed: true,
        slug: options.slug,
        detail: msg
      },
      baseDir
    );
    return {
      agentId: options.agentId,
      success: false,
      summary: `Agent "${options.agentId}" failed: ${msg}`,
      proposals: [],
      artifacts: [],
      provider: provider.id,
      error: msg
    };
  }
}
var init_runner = __esm({
  "lib/agents/runner.ts"() {
    "use strict";
    init_providers();
    init_artifacts();
    init_policy();
  }
});

// lib/agents/index.ts
var agents_exports = {};
__export(agents_exports, {
  DEFAULT_POLICY: () => DEFAULT_POLICY,
  checkCapability: () => checkCapability,
  emitArtifact: () => emitArtifact,
  listArtifacts: () => listArtifacts,
  listAvailableAgents: () => listAvailableAgents,
  loadPolicyFromConfig: () => loadPolicyFromConfig,
  readActivityLog: () => readActivityLog,
  readArtifactsForRun: () => readArtifactsForRun,
  recordActivity: () => recordActivity,
  runAgent: () => runAgent
});
var init_agents = __esm({
  "lib/agents/index.ts"() {
    "use strict";
    init_types();
    init_policy();
    init_artifacts();
    init_runner();
  }
});

// lib/ui/server.ts
var server_exports2 = {};
__export(server_exports2, {
  createUiHandler: () => createUiHandler,
  startUiServer: () => startUiServer
});
import http from "node:http";
import fs13 from "node:fs";
import path13 from "node:path";
function readJsonFile(filePath, fallback) {
  if (!fs13.existsSync(filePath)) {
    return fallback;
  }
  try {
    const raw = fs13.readFileSync(filePath, "utf-8");
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}
function getDataPath(cwd, filename) {
  return path13.join(cwd, ".seoflow", "data", filename);
}
function readPipelineState(cwd) {
  const fallback = {
    status: "idle",
    currentPhase: "intake",
    assignments: []
  };
  const parsed = readJsonFile(
    getDataPath(cwd, "pipeline-state.json"),
    null
  );
  if (!parsed || typeof parsed !== "object") {
    return fallback;
  }
  return {
    ...parsed,
    status: typeof parsed.status === "string" ? parsed.status : "idle",
    assignments: Array.isArray(parsed.assignments) ? parsed.assignments : []
  };
}
function readSchedules(cwd) {
  const parsed = readJsonFile(getDataPath(cwd, "schedules.json"), []);
  return Array.isArray(parsed) ? parsed : [];
}
function readApprovals(cwd) {
  const parsed = readJsonFile(getDataPath(cwd, "approvals.json"), []);
  return Array.isArray(parsed) ? parsed : [];
}
function writeApprovals(cwd, approvals) {
  const filePath = getDataPath(cwd, "approvals.json");
  fs13.mkdirSync(path13.dirname(filePath), { recursive: true });
  fs13.writeFileSync(filePath, JSON.stringify(approvals, null, 2) + "\n", "utf-8");
}
function listReports(cwd) {
  const reportsDir = path13.join(cwd, ".seoflow", "reports");
  if (!fs13.existsSync(reportsDir)) {
    return [];
  }
  try {
    return fs13.readdirSync(reportsDir, { withFileTypes: true }).filter((entry) => entry.isFile() && !entry.name.startsWith(".")).map((entry) => entry.name).sort();
  } catch {
    return [];
  }
}
function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(body);
}
function sendHtml(res, statusCode, html) {
  res.writeHead(statusCode, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(html);
}
function buildOverview(cwd) {
  const pipeline = readPipelineState(cwd);
  const activity = readActivityLog(void 0, cwd);
  const artifacts = listArtifacts(void 0, cwd);
  const approvals = readApprovals(cwd);
  const schedules = readSchedules(cwd);
  const reports = listReports(cwd);
  const pendingApprovals = approvals.filter((item) => item.status === "pending").length;
  const currentVersion = getCurrentVersion(cwd);
  const cachedUpdate = getCachedUpdateStatus(cwd, currentVersion);
  return {
    version: currentVersion,
    update: cachedUpdate ? {
      updateAvailable: cachedUpdate.updateAvailable,
      latestVersion: cachedUpdate.latestVersion,
      checkedAt: cachedUpdate.checkedAt
    } : null,
    pipeline: {
      status: pipeline.status,
      currentPhase: pipeline.currentPhase ?? "intake",
      lastUpdated: pipeline.lastUpdated ?? null,
      assignmentCount: Array.isArray(pipeline.assignments) ? pipeline.assignments.length : 0
    },
    counts: {
      activity: activity.length,
      artifacts: artifacts.length,
      approvals: approvals.length,
      pendingApprovals,
      schedules: schedules.length,
      reports: reports.length
    },
    schedules,
    reports
  };
}
function handleApprovalDecision(cwd, id, action, res) {
  const approvals = readApprovals(cwd);
  const index = approvals.findIndex((item) => item && item.id === id);
  if (index === -1) {
    sendJson(res, 404, { error: "Approval not found", id });
    return;
  }
  const updated = {
    ...approvals[index],
    status: action === "approve" ? "approved" : "rejected",
    resolvedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  approvals[index] = updated;
  writeApprovals(cwd, approvals);
  sendJson(res, 200, { ok: true, approval: updated });
}
function renderDashboardHtml() {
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
          versionBadge.textContent = 'v' + overview.version + ' \u2192 v' + overview.update.latestVersion + ' available';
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
            '<div class="item-head"><span>' + esc(entry.agentId) + ' \u2014 ' + esc(entry.action) + '</span>' +
            '<span class="badge ' + badgeClass + '">' + esc(badgeText) + '</span></div>' +
            '<div class="item-meta">' + esc(entry.timestamp) + (entry.slug ? ' \xB7 ' + esc(entry.slug) : '') + '</div>' +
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
function createUiHandler(cwd) {
  const baseDir = cwd ?? process.cwd();
  return (req, res) => {
    const method = (req.method ?? "GET").toUpperCase();
    const url = new URL(req.url ?? "/", "http://localhost");
    const pathname = url.pathname;
    if (method === "GET" && pathname === "/") {
      sendHtml(res, 200, renderDashboardHtml());
      return;
    }
    if (method === "GET" && pathname === "/api/overview") {
      sendJson(res, 200, buildOverview(baseDir));
      return;
    }
    if (method === "GET" && pathname === "/api/activity") {
      sendJson(res, 200, readActivityLog(50, baseDir));
      return;
    }
    if (method === "GET" && pathname === "/api/artifacts") {
      sendJson(res, 200, listArtifacts(void 0, baseDir));
      return;
    }
    if (method === "GET" && pathname === "/api/approvals") {
      sendJson(res, 200, readApprovals(baseDir));
      return;
    }
    if (method === "POST") {
      const match = APPROVAL_ACTION_RE.exec(pathname);
      if (match) {
        const id = decodeURIComponent(match[1]);
        const action = match[2];
        handleApprovalDecision(baseDir, id, action, res);
        return;
      }
    }
    sendJson(res, 404, { error: "Not found", method, path: pathname });
  };
}
function startUiServer(options) {
  const port = options?.port ?? DEFAULT_PORT;
  const server = http.createServer(createUiHandler(options?.cwd));
  server.listen(port);
  return server;
}
var DEFAULT_PORT, APPROVAL_ACTION_RE;
var init_server2 = __esm({
  "lib/ui/server.ts"() {
    "use strict";
    init_agents();
    init_update_checker();
    DEFAULT_PORT = 4310;
    APPROVAL_ACTION_RE = /^\/api\/approvals\/([^/]+)\/(approve|reject)$/;
  }
});

// lib/env-loader.ts
import fs14 from "fs";
import path14 from "path";
function findRoot2() {
  let dir = process.cwd();
  for (let i = 0; i < 10; i++) {
    if (fs14.existsSync(path14.join(dir, "seoflow.config.json"))) return dir;
    if (fs14.existsSync(path14.join(dir, ".env.local"))) return dir;
    const p = path14.dirname(dir);
    if (p === dir) break;
    dir = p;
  }
  return process.cwd();
}
function loadEnv() {
  if (!fs14.existsSync(ENV_FILE)) return;
  for (const line of fs14.readFileSync(ENV_FILE, "utf8").split(/\r?\n/)) {
    const l = line.trim();
    if (!l || l.startsWith("#")) continue;
    const eq = l.indexOf("=");
    if (eq === -1) continue;
    const key = l.slice(0, eq).trim();
    if (process.env[key] !== void 0) continue;
    let val = l.slice(eq + 1).trim();
    if (val.startsWith('"') && val.endsWith('"') || val.startsWith("'") && val.endsWith("'")) val = val.slice(1, -1);
    process.env[key] = val;
  }
}
var ROOT, ENV_FILE;
var init_env_loader = __esm({
  "lib/env-loader.ts"() {
    "use strict";
    ROOT = findRoot2();
    ENV_FILE = path14.join(ROOT, ".env.local");
  }
});

// lib/gsc-client.ts
import https from "https";
async function getAccessToken() {
  try {
    const { google } = await import("googleapis");
    const auth = new google.auth.GoogleAuth({
      scopes: ["https://www.googleapis.com/auth/webmasters.readonly"]
    });
    const client = await auth.getClient();
    const tokenResponse = await client.getAccessToken();
    const token = tokenResponse?.token ?? tokenResponse?.access_token;
    if (!token) return null;
    const projectId = client.quotaProjectId;
    return { token, projectId };
  } catch {
    return null;
  }
}
function gscPost(path39, body, token, quotaProject) {
  const BASE = "searchconsole.googleapis.com";
  const API = "/webmasters/v3";
  const payload = JSON.stringify(body);
  const headers = {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(payload)
  };
  if (quotaProject) {
    headers["x-goog-user-project"] = quotaProject;
  }
  return new Promise((resolve) => {
    const req = https.request(
      {
        hostname: BASE,
        path: API + path39,
        method: "POST",
        headers
      },
      (res) => {
        let data = "";
        res.on("data", (d) => data += d);
        res.on("end", () => {
          try {
            resolve(JSON.parse(data));
          } catch {
            resolve(null);
          }
        });
      }
    );
    req.on("error", () => resolve(null));
    req.setTimeout(2e4, () => {
      req.destroy();
      resolve(null);
    });
    req.write(payload);
    req.end();
  });
}
function dateStr(daysAgo) {
  const d = /* @__PURE__ */ new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}
function getSiteProperty() {
  const cfg = loadConfig();
  if (cfg.gscProperty) return cfg.gscProperty;
  const envOverride = process.env.GSC_SITE_URL;
  if (envOverride) {
    if (envOverride.startsWith("sc-domain:")) return envOverride;
    return envOverride.endsWith("/") ? envOverride : envOverride + "/";
  }
  const url = cfg.siteUrl.startsWith("http") ? cfg.siteUrl : `https://${cfg.siteUrl}`;
  return url.endsWith("/") ? url : url + "/";
}
function urlToSlug(url) {
  const cfg = loadConfig();
  const path39 = url.replace(/^https?:\/\/[^/]+/, "");
  const blogPrefix = cfg.blogPrefix || "/blog/";
  return path39.replace(new RegExp(`^${blogPrefix}`), "").replace(/\/$/, "");
}
async function isGscApiAvailable() {
  if (_available !== null) return _available;
  try {
    const result = await getAccessToken();
    _available = !!result?.token;
  } catch {
    _available = false;
  }
  return _available;
}
async function fetchGscPages(days = 28, rows = 2e3) {
  if (_pagesCache) return _pagesCache;
  const auth = await getAccessToken();
  if (!auth) return {};
  const siteProperty = getSiteProperty();
  const siteEncoded = encodeURIComponent(siteProperty);
  const body = {
    startDate: dateStr(days + 3),
    endDate: dateStr(3),
    dimensions: ["page"],
    rowLimit: rows,
    startRow: 0
  };
  const res = await gscPost(`/sites/${siteEncoded}/searchAnalytics/query`, body, auth.token, auth.projectId);
  if (!res || res.error) {
    if (res?.error) console.error(`     GSC API error: ${res.error.message}`);
    return {};
  }
  const map = {};
  for (const row of res.rows || []) {
    const url = row.keys[0];
    const slug = urlToSlug(url);
    map[slug] = {
      url,
      clicks: row.clicks || 0,
      impressions: row.impressions || 0,
      ctr: (row.ctr || 0) * 100,
      // GSC returns 0–1, we store 0–100
      position: row.position || 99
    };
  }
  _pagesCache = map;
  return map;
}
async function fetchGscQueries(days = 28, rows = 2e3) {
  if (_queriesCache) return _queriesCache;
  const auth = await getAccessToken();
  if (!auth) return {};
  const siteProperty = getSiteProperty();
  const siteEncoded = encodeURIComponent(siteProperty);
  const body = {
    startDate: dateStr(days + 3),
    endDate: dateStr(3),
    dimensions: ["query"],
    rowLimit: rows,
    startRow: 0
  };
  const res = await gscPost(`/sites/${siteEncoded}/searchAnalytics/query`, body, auth.token, auth.projectId);
  if (!res || res.error) {
    if (res?.error) console.error(`     GSC API error: ${res.error.message}`);
    return {};
  }
  const map = {};
  for (const row of res.rows || []) {
    const query = row.keys[0];
    map[query] = {
      clicks: row.clicks || 0,
      impressions: row.impressions || 0
    };
  }
  _queriesCache = map;
  return map;
}
var _pagesCache, _queriesCache, _available;
var init_gsc_client = __esm({
  "lib/gsc-client.ts"() {
    "use strict";
    init_config();
    _pagesCache = null;
    _queriesCache = null;
    _available = null;
  }
});

// lib/gsc-parser.ts
import fs15 from "fs";
async function detectGscSource() {
  if (_sourceChecked) return _usingApi ? "api" : "csv";
  _usingApi = await isGscApiAvailable();
  _sourceChecked = true;
  return _usingApi ? "api" : "csv";
}
function gscSourceLabel() {
  if (!_sourceChecked) return "unknown (not checked yet)";
  return _usingApi ? "Google Search Console API (live)" : "CSV export (gsc_data/)";
}
function detectColumns(header) {
  const cols = header.split(",").map((c) => c.trim().toLowerCase().replace(/"/g, ""));
  const englishMap = {
    url: ["top pages", "page", "url", "landing page", "top urls"],
    clicks: ["clicks"],
    impressions: ["impressions"],
    ctr: ["ctr"],
    position: ["position", "average position"]
  };
  const germanMap = {
    url: ["h\xE4ufigste seiten", "h\xE4ufigsten seiten", "seite", "url", "landingpage"],
    clicks: ["klicks"],
    impressions: ["impressionen"],
    ctr: ["ctr"],
    position: ["position", "durchschnittliche position"]
  };
  function findCol(maps, key) {
    for (const map of maps) {
      for (const alias of map[key] || []) {
        const idx = cols.findIndex((c) => c.startsWith(alias));
        if (idx !== -1) return idx;
      }
    }
    return -1;
  }
  const urlIdx = findCol([englishMap, germanMap], "url");
  const clicksIdx = findCol([englishMap, germanMap], "clicks");
  const impressionsIdx = findCol([englishMap, germanMap], "impressions");
  const ctrIdx = findCol([englishMap, germanMap], "ctr");
  const positionIdx = findCol([englishMap, germanMap], "position");
  if (urlIdx === -1) return null;
  return {
    url: urlIdx,
    clicks: clicksIdx !== -1 ? clicksIdx : 1,
    impressions: impressionsIdx !== -1 ? impressionsIdx : 2,
    ctr: ctrIdx !== -1 ? ctrIdx : 3,
    position: positionIdx !== -1 ? positionIdx : 4
  };
}
function parseCtrValue(raw) {
  const s = raw.trim().replace("%", "");
  const n = parseFloat(s);
  if (isNaN(n)) return 0;
  return n <= 1 && !raw.includes("%") ? n * 100 : n;
}
function parseGscPagesFromCsv() {
  const map = {};
  const cfg = loadConfig();
  const p = cfg.gscPagesCsv;
  if (!p || !fs15.existsSync(p) || !fs15.statSync(p).isFile()) return map;
  const lines = fs15.readFileSync(p, "utf8").trim().split("\n");
  if (lines.length < 2) return map;
  const cols = detectColumns(lines[0]);
  if (!cols) {
    console.error(`     \u26A0\uFE0F  GSC CSV: could not detect columns in ${p}`);
    return map;
  }
  const blogPrefix = cfg.blogPrefix || "/blog/";
  for (const line of lines.slice(1)) {
    const parts = line.split(",");
    if (parts.length < 4) continue;
    const url = parts[cols.url].trim().replace(/"/g, "");
    const path39 = url.replace(/^https?:\/\/[^/]+/, "");
    const slug = path39.replace(new RegExp(`^${blogPrefix}`), "").replace(/\/$/, "");
    map[slug] = {
      url,
      clicks: parseInt(parts[cols.clicks]) || 0,
      impressions: parseInt(parts[cols.impressions]) || 0,
      ctr: parseCtrValue(parts[cols.ctr] || "0"),
      position: parseFloat(parts[cols.position]) || 99
    };
  }
  return map;
}
function parseGscQueriesFromCsv() {
  const map = {};
  const p = loadConfig().gscQueriesCsv;
  if (!p || !fs15.existsSync(p) || !fs15.statSync(p).isFile()) return map;
  const lines = fs15.readFileSync(p, "utf8").trim().split("\n");
  if (lines.length < 2) return map;
  for (const line of lines.slice(1)) {
    const parts = line.split(",");
    if (parts.length < 3) continue;
    const query = parts[0].trim().replace(/"/g, "");
    map[query] = {
      clicks: parseInt(parts[1]) || 0,
      impressions: parseInt(parts[2]) || 0
    };
  }
  return map;
}
async function parseGscPages(days = 28) {
  const source = await detectGscSource();
  if (source === "api") {
    const data = await fetchGscPages(days);
    if (Object.keys(data).length > 0) return data;
    console.log("     \u26A0\uFE0F  GSC API returned no data, falling back to CSV");
  }
  return parseGscPagesFromCsv();
}
async function parseGscQueries(days = 28) {
  const source = await detectGscSource();
  if (source === "api") {
    const data = await fetchGscQueries(days);
    if (Object.keys(data).length > 0) return data;
    console.log("     \u26A0\uFE0F  GSC API returned no data, falling back to CSV");
  }
  return parseGscQueriesFromCsv();
}
var _sourceChecked, _usingApi;
var init_gsc_parser = __esm({
  "lib/gsc-parser.ts"() {
    "use strict";
    init_config();
    init_gsc_client();
    _sourceChecked = false;
    _usingApi = false;
  }
});

// lib/audit-log.ts
import fs16 from "fs";
import path15 from "path";
function loadAuditLog() {
  const p = getAuditLogPath();
  if (!fs16.existsSync(p)) {
    return { version: "1.0", last_run: null, posts: {} };
  }
  try {
    const log = JSON.parse(fs16.readFileSync(p, "utf8"));
    if (!log || typeof log !== "object" || Array.isArray(log)) {
      return { version: "1.0", last_run: null, posts: {} };
    }
    if (!log.posts || typeof log.posts !== "object") {
      log.posts = {};
    }
    return log;
  } catch {
    return { version: "1.0", last_run: null, posts: {} };
  }
}
function saveAuditLog(log, dryRun = false) {
  if (!dryRun) {
    const p = getAuditLogPath();
    fs16.mkdirSync(path15.dirname(p), { recursive: true });
    fs16.writeFileSync(p, JSON.stringify(log, null, 2));
  }
}
function isAlreadyDone(log, slug) {
  if (!log || !log.posts) return false;
  const entry = log.posts[slug];
  if (!entry || entry.status !== "completed") return false;
  if (!entry.next_review) return false;
  return new Date(entry.next_review) > /* @__PURE__ */ new Date();
}
function logEntry(log, slug, data) {
  if (!log.posts) log.posts = {};
  log.posts[slug] = {
    ...log.posts[slug] || {},
    ...data,
    audit_date: (/* @__PURE__ */ new Date()).toISOString().split("T")[0],
    auditor: "seoflow-agent"
  };
  log.last_run = (/* @__PURE__ */ new Date()).toISOString();
}
var init_audit_log = __esm({
  "lib/audit-log.ts"() {
    "use strict";
    init_config();
  }
});

// lib/ai-provider.ts
function resetAiCallCounter() {
  _runCounter.count = 0;
}
function getAiCallCount() {
  return _runCounter.count;
}
function bumpAiCallCount() {
  _runCounter.count++;
}
function checkBudget(task) {
  try {
    const cfg = loadConfig();
    const max = cfg.aiLimits?.maxCallsPerRun;
    if (max && _runCounter.count >= max) {
      console.log(`     \u26A0\uFE0F  AI budget: ${_runCounter.count}/${max} calls used \u2014 skipping ${task}`);
      return false;
    }
  } catch {
  }
  return true;
}
function taskToTier(task) {
  const synthesisTasks = ["content-audit", "seo-review", "generate", "cluster", "fact-check", "bluf"];
  return synthesisTasks.includes(task) ? "synthesis" : "routing";
}
async function logAiStatus() {
  await logProviderStatus();
  const preferred = process.env.AI_PROVIDER?.toLowerCase().trim();
  if (preferred) {
    console.log(`   \u2192 Primary provider: ${preferred} (set via AI_PROVIDER)`);
  } else {
    console.log("   \u2192 Auto-detecting provider on first use");
  }
}
async function aiChatWithRetry(prompt, task = "content-audit", maxRetries = 3) {
  if (!checkBudget(task)) return null;
  _runCounter.count++;
  const tier = taskToTier(task);
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const provider = await selectProvider();
      const result = await provider.chat({
        tier,
        systemPrompt: "",
        messages: [{ role: "user", content: prompt }]
      });
      if (result?.text) return result.text;
      if (attempt < maxRetries) {
        const delay = attempt * 5e3;
        console.log(`     Retrying in ${delay / 1e3}s (attempt ${attempt}/${maxRetries})...`);
        await new Promise((r) => setTimeout(r, delay));
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Unknown error";
      if (attempt < maxRetries) {
        console.log(`     Provider error: ${msg} \u2014 retrying in ${attempt * 5}s...`);
        await new Promise((r) => setTimeout(r, attempt * 5e3));
      } else {
        console.error(`     AI provider failed after ${maxRetries} attempts: ${msg}`);
      }
    }
  }
  return null;
}
var _runCounter;
var init_ai_provider = __esm({
  "lib/ai-provider.ts"() {
    "use strict";
    init_providers();
    init_config();
    _runCounter = { count: 0 };
  }
});

// lib/neuronwriter.ts
import https2 from "https";
function neuronKey() {
  return process.env.NEURONWRITER_API_KEY || process.env.NEURONWRITE_API_KEY || null;
}
function neuronProjectId() {
  return process.env.NEURONWRITE_PROJECT_ID || process.env.NEURONWRITER_PROJECT_ID || "";
}
async function neuronPost(method, payload) {
  const apiKey = neuronKey();
  if (!apiKey) return null;
  return new Promise((resolve) => {
    const body = JSON.stringify(payload);
    const req = https2.request(
      `${NEURON_BASE}/${method}`,
      {
        method: "POST",
        headers: {
          "X-API-KEY": apiKey,
          "Content-Type": "application/json",
          Accept: "application/json",
          "Content-Length": Buffer.byteLength(body)
        }
      },
      (res) => {
        let data = "";
        res.on("data", (d) => data += d);
        res.on("end", () => {
          try {
            resolve(JSON.parse(data));
          } catch {
            resolve(null);
          }
        });
      }
    );
    req.on("error", () => resolve(null));
    req.setTimeout(15e3, () => {
      req.destroy();
      resolve(null);
    });
    req.write(body);
    req.end();
  });
}
function pickStrings(list, limit = 15) {
  if (!Array.isArray(list)) return [];
  return [
    ...new Set(
      list.map((x) => {
        if (typeof x === "string") return x.trim();
        if (x?.q) return String(x.q).trim();
        if (x?.t) return String(x.t).trim();
        return "";
      }).filter(Boolean)
    )
  ].slice(0, limit);
}
async function fetchNeuronData(keyword) {
  if (!neuronKey()) {
    return {
      queryId: null,
      targetWordCount: null,
      missingTerms: [],
      h2Terms: [],
      peopleAlsoAsk: [],
      contentQuestions: [],
      notes: "NeuronWriter API key not set"
    };
  }
  const project = neuronProjectId();
  const listResp = await neuronPost("list-queries", { project, keyword, status: "ready" });
  const list = Array.isArray(listResp) ? listResp : [];
  let queryId = list.find((q) => q.keyword?.toLowerCase() === keyword.toLowerCase())?.query || "";
  if (!queryId) {
    const created = await neuronPost("new-query", {
      project,
      keyword,
      engine: "google.co.uk",
      language: "English"
    });
    if (!created?.query) {
      return {
        queryId: null,
        targetWordCount: null,
        missingTerms: [],
        h2Terms: [],
        peopleAlsoAsk: [],
        contentQuestions: [],
        notes: `NW: could not create query for "${keyword}" (check NEURONWRITE_PROJECT_ID and API credits)`
      };
    }
    queryId = created.query;
  }
  const start = Date.now();
  let data = null;
  while (Date.now() - start < 12e4) {
    data = await neuronPost("get-query", { query: queryId });
    if (data?.status === "ready") break;
    if (data?.status === "not found") {
      return {
        queryId,
        targetWordCount: null,
        missingTerms: [],
        h2Terms: [],
        peopleAlsoAsk: [],
        contentQuestions: [],
        notes: "NW: query not found"
      };
    }
    await new Promise((r) => setTimeout(r, 6e3));
  }
  if (!data || data.status !== "ready") {
    return {
      queryId,
      targetWordCount: null,
      missingTerms: [],
      h2Terms: [],
      peopleAlsoAsk: [],
      contentQuestions: [],
      notes: "NW: query not ready in time"
    };
  }
  return {
    queryId,
    targetWordCount: Number(data?.metrics?.word_count?.target || 0) || null,
    missingTerms: pickStrings(
      data?.terms_txt?.content_basic_w_ranges?.split("\n") || data?.terms_txt?.content_basic?.split("\n") || []
    ),
    h2Terms: pickStrings(data?.terms?.h2 || data?.terms_txt?.h2?.split("\n") || []),
    peopleAlsoAsk: pickStrings(data?.ideas?.people_also_ask || []),
    contentQuestions: pickStrings(data?.ideas?.content_questions || []),
    notes: null
  };
}
function hasNeuronKey() {
  return !!neuronKey();
}
function getNeuronProjectId() {
  const pid = neuronProjectId();
  return pid || "default";
}
var NEURON_BASE;
var init_neuronwriter = __esm({
  "lib/neuronwriter.ts"() {
    "use strict";
    NEURON_BASE = "https://app.neuronwriter.com/neuron-api/0.5/writer";
  }
});

// lib/learning.ts
import fs17 from "fs";
import path16 from "path";
function getDataDir() {
  const dir = path16.dirname(loadConfig().auditLogPath);
  if (!fs17.existsSync(dir)) fs17.mkdirSync(dir, { recursive: true });
  return dir;
}
function getLearningPath() {
  return path16.join(getDataDir(), "learning.json");
}
function getGscBaselinesPath() {
  return path16.join(getDataDir(), "gsc-baselines.json");
}
function getRunLogDir() {
  const dir = path16.join(getDataDir(), "run-log");
  if (!fs17.existsSync(dir)) fs17.mkdirSync(dir, { recursive: true });
  return dir;
}
function loadDB() {
  const fallback = () => ({
    version: "2.0",
    updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    steps: {},
    contentSnapshots: {},
    patterns: {},
    categories: {}
  });
  const p = getLearningPath();
  if (fs17.existsSync(p)) {
    try {
      const parsed = JSON.parse(fs17.readFileSync(p, "utf8"));
      return {
        ...fallback(),
        ...parsed && typeof parsed === "object" ? parsed : {},
        steps: parsed?.steps && typeof parsed.steps === "object" ? parsed.steps : {},
        contentSnapshots: parsed?.contentSnapshots && typeof parsed.contentSnapshots === "object" ? parsed.contentSnapshots : {},
        patterns: parsed?.patterns && typeof parsed.patterns === "object" ? parsed.patterns : {},
        categories: parsed?.categories && typeof parsed.categories === "object" ? parsed.categories : {}
      };
    } catch {
    }
  }
  return fallback();
}
function saveDB(db) {
  db.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  fs17.writeFileSync(getLearningPath(), JSON.stringify(db, null, 2));
}
function loadGscBaselines() {
  const p = getGscBaselinesPath();
  if (fs17.existsSync(p)) {
    try {
      return JSON.parse(fs17.readFileSync(p, "utf8"));
    } catch {
    }
  }
  return {};
}
function saveGscBaselines(b) {
  fs17.writeFileSync(getGscBaselinesPath(), JSON.stringify(b, null, 2));
}
function recordContentSnapshot(slug, data) {
  const db = loadDB();
  db.contentSnapshots[slug] = data;
  saveDB(db);
  refreshPatterns(db);
}
function refreshPatterns(db) {
  const baselines = loadGscBaselines();
  const snapshots = db.contentSnapshots;
  const byTitleLength = [];
  const byDescLength = [];
  const byImageDensity = [];
  const byWordCount = [];
  for (const [slug, s] of Object.entries(snapshots)) {
    const gsc = baselines[slug];
    if (!gsc) continue;
    byTitleLength.push({ len: s.titleLength, ctr: gsc.ctr, pos: gsc.position });
    byDescLength.push({ len: s.descLength, ctr: gsc.ctr, pos: gsc.position });
    byImageDensity.push({ density: s.imageDensity, ctr: gsc.ctr, pos: gsc.position });
    byWordCount.push({ wc: s.wordCount, ctr: gsc.ctr, pos: gsc.position });
  }
  const patterns = {};
  patterns.title = bucketAndAnalyze(
    byTitleLength.map((d) => ({ value: d.len, ctr: d.ctr, pos: d.pos })),
    [0, 40, 50, 60, 70, 1e3],
    ["<40", "40-49", "50-59", "60-69", "70+"],
    "title length"
  );
  patterns.description = bucketAndAnalyze(
    byDescLength.map((d) => ({ value: d.len, ctr: d.ctr, pos: d.pos })),
    [0, 120, 140, 155, 165, 200, 1e3],
    ["<120", "120-139", "140-154", "155-165", "166-200", "200+"],
    "meta description"
  );
  patterns.imageDensity = bucketAndAnalyze(
    byImageDensity.map((d) => ({ value: d.density * 1e3, ctr: d.ctr, pos: d.pos })),
    [0, 0.5, 1, 2, 4, 100],
    ["<0.5/1k", "0.5-1/1k", "1-2/1k", "2-4/1k", "4+/1k"],
    "images per 1000 words"
  );
  patterns.wordCount = bucketAndAnalyze(
    byWordCount.map((d) => ({ value: d.wc, ctr: d.ctr, pos: d.pos })),
    [0, 500, 1e3, 1500, 2500, 1e5],
    ["<500", "500-1000", "1000-1500", "1500-2500", "2500+"],
    "word count"
  );
  db.patterns = patterns;
  saveDB(db);
}
function bucketAndAnalyze(data, thresholds, labels, dimension) {
  const insights = [];
  for (let i = 0; i < thresholds.length - 1; i++) {
    const bucket = data.filter((d) => d.value >= thresholds[i] && d.value < thresholds[i + 1]);
    if (bucket.length < 3) continue;
    const avgCtr = bucket.reduce((s, d) => s + d.ctr, 0) / bucket.length;
    const avgPos = bucket.reduce((s, d) => s + d.pos, 0) / bucket.length;
    const bestBucketCtr = insights.length > 0 ? Math.max(...insights.map((i2) => i2.avgCtr)) : 0;
    const isBest = bucket.length >= 3 && (insights.length === 0 || avgCtr >= bestBucketCtr);
    const worstCtr = insights.length > 0 ? Math.min(...insights.map((i2) => i2.avgCtr)) : avgCtr;
    insights.push({
      dimension,
      range: labels[i],
      avgCtr,
      avgPosition: avgPos,
      sampleSize: bucket.length,
      recommendation: isBest && bucket.length >= 5 ? `Posts with ${labels[i]} ${dimension} avg ${avgCtr.toFixed(1)}% CTR (best range)` : null
    });
  }
  insights.sort((a, b) => b.avgCtr - a.avgCtr);
  if (insights.length > 0 && insights[0].sampleSize >= 5) {
    insights[0].recommendation = `Posts with ${insights[0].range} ${dimension} perform best: ${insights[0].avgCtr.toFixed(1)}% CTR, pos ${insights[0].avgPosition.toFixed(1)}`;
  }
  return insights;
}
function recordStep(slug, step, category, changesApplied, gscData) {
  const db = loadDB();
  if (!db.steps[step]) {
    db.steps[step] = { runs: 0, improved: 0, avgCtrChange: 0, avgPositionChange: 0, bestForCategories: [], worstForCategories: [] };
  }
  db.steps[step].runs += changesApplied > 0 ? 1 : 0;
  if (category) {
    if (!db.categories[category]) db.categories[category] = 0;
    db.categories[category]++;
  }
  saveDB(db);
  if (gscData.impressions || gscData.clicks) {
    const baselines = loadGscBaselines();
    baselines[slug] = { date: (/* @__PURE__ */ new Date()).toISOString(), impressions: gscData.impressions || 0, clicks: gscData.clicks || 0, ctr: gscData.ctr || 0, position: gscData.position || 0 };
    saveGscBaselines(baselines);
  }
}
function checkGscDelta(slug, step, category, currentGsc) {
  const baselines = loadGscBaselines();
  const before = baselines[slug];
  if (!before || !currentGsc.impressions) return null;
  const delta = {
    impressionsChange: currentGsc.impressions - before.impressions,
    clicksChange: (currentGsc.clicks || 0) - before.clicks,
    ctrChange: (currentGsc.ctr || 0) - before.ctr,
    positionChange: (currentGsc.position || 0) - before.position
  };
  const improved = delta.clicksChange > 0 || delta.positionChange < 0 && delta.impressionsChange > 0;
  const db = loadDB();
  const s = db.steps[step];
  if (s && s.runs > 0) {
    s.improved += improved ? 1 : 0;
    s.avgCtrChange = (s.avgCtrChange * (s.runs - 1) + delta.ctrChange) / s.runs;
    s.avgPositionChange = (s.avgPositionChange * (s.runs - 1) + delta.positionChange) / s.runs;
    const cat = category || "unknown";
    if (improved) {
      if (!s.bestForCategories.includes(cat)) s.bestForCategories.push(cat);
    } else {
      if (!s.worstForCategories.includes(cat)) s.worstForCategories.push(cat);
    }
    s.bestForCategories = s.bestForCategories.slice(-10);
    s.worstForCategories = s.worstForCategories.slice(-10);
    saveDB(db);
  }
  return delta;
}
function predictPriority(slug, gsc, content) {
  const db = loadDB();
  let totalScore = 0;
  const stepScores = {};
  const patterns = [];
  if (gsc.impressions && gsc.impressions > 5e3) totalScore += 30;
  else if (gsc.impressions && gsc.impressions > 1e3) totalScore += 20;
  else if (gsc.impressions && gsc.impressions > 500) totalScore += 10;
  if (gsc.position && gsc.position >= 5 && gsc.position <= 15) totalScore += 35;
  else if (gsc.position && gsc.position > 15 && gsc.position <= 30) totalScore += 20;
  if (gsc.impressions && gsc.impressions > 500 && gsc.ctr && gsc.ctr < 3) totalScore += 25;
  if (content) {
    const titlePatterns = db.patterns.title || [];
    if (titlePatterns.length > 0) {
      const bestRange = titlePatterns[0];
      const isOptimal = titlePatterns.some((p) => {
        if (!p.range) return false;
        const [low, high] = p.range.split("-").map((s) => parseInt(s));
        if (!isNaN(low) && !isNaN(high) && content.titleLength >= low && content.titleLength < high) return true;
        return false;
      });
      if (!isOptimal) {
        totalScore += 15;
        patterns.push(`Title length (${content.titleLength}) not in optimal range (${bestRange.range} = ${bestRange.avgCtr.toFixed(1)}% CTR)`);
      }
    }
    const imgPatterns = db.patterns.imageDensity || [];
    if (imgPatterns.length > 0 && content.imageDensity < 1) {
      totalScore += 10;
      patterns.push(`Low image density (${(content.imageDensity * 1e3).toFixed(1)}/1k words)`);
    }
    const wcPatterns = db.patterns.wordCount || [];
    if (wcPatterns.length > 0) {
      const bestWcBucket = wcPatterns[0];
      if (content.wordCount < 1e3 && bestWcBucket.sampleSize >= 5) {
        totalScore += 10;
        patterns.push(`Word count (${content.wordCount}) below optimal (${bestWcBucket.range} = ${bestWcBucket.avgCtr.toFixed(1)}% CTR)`);
      }
    }
    const descPatterns = db.patterns.description || [];
    if (descPatterns.length > 0) {
      const bestDesc = descPatterns[0];
      if (content.descLength < 120 || content.descLength > 165) {
        totalScore += 10;
        patterns.push(`Meta description (${content.descLength} chars) outside optimal range (${bestDesc.range})`);
      }
    }
  }
  for (const [step, data] of Object.entries(db.steps)) {
    if (data.runs < 3) continue;
    const score = data.improved / data.runs * -data.avgPositionChange;
    if (score > 0) {
      stepScores[step] = Math.round(score * 10);
    }
  }
  return { slug, totalScore, stepScores, patterns };
}
function getLearningSummary() {
  const db = loadDB();
  const lines = [];
  for (const [step, s] of Object.entries(db.steps)) {
    if (s.runs < 3) continue;
    const pct = Math.round(s.improved / s.runs * 100);
    const pos = s.avgPositionChange.toFixed(1);
    const dir = s.avgPositionChange < 0 ? "\u2191" : "\u2193";
    lines.push(`  ${step}: ${pct}% success (${s.runs}x, pos ${dir}${Math.abs(parseFloat(pos))})`);
  }
  for (const [dim, insights] of Object.entries(db.patterns)) {
    if (insights.length > 0 && insights[0].sampleSize >= 5) {
      lines.push(`  \u{1F4D0} ${dim}: best = ${insights[0].range} (${insights[0].avgCtr.toFixed(1)}% CTR)`);
    }
  }
  return lines;
}
function logRun(record) {
  const log = { ...record, timestamp: (/* @__PURE__ */ new Date()).toISOString() };
  const dir = getRunLogDir();
  fs17.appendFileSync(path16.join(dir, `run-${(/* @__PURE__ */ new Date()).toISOString().split("T")[0]}.jsonl`), JSON.stringify(log) + "\n");
}
var init_learning = __esm({
  "lib/learning.ts"() {
    "use strict";
    init_config();
  }
});

// lib/mdx-parser.ts
var mdx_parser_exports = {};
__export(mdx_parser_exports, {
  buildFrontmatterBlock: () => buildFrontmatterBlock,
  countImages: () => countImages,
  countInternalLinks: () => countInternalLinks,
  countWords: () => countWords,
  extractExistingLinks: () => extractExistingLinks,
  getH2Sections: () => getH2Sections,
  parseMdx: () => parseMdx,
  scorePriority: () => scorePriority,
  sectionNeedsImage: () => sectionNeedsImage
});
import yaml from "js-yaml";
function parseMdx(raw) {
  const match = raw.match(/^---\s*\n([\s\S]*?)\n---\s*\n?/);
  if (!match) return { frontmatter: {}, fmBlock: "", content: raw };
  const fmBlock = match[0];
  const content = raw.slice(fmBlock.length);
  let frontmatter = {};
  try {
    const parsed = yaml.load(match[1], { schema: yaml.JSON_SCHEMA });
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      frontmatter = { ...parsed };
    }
  } catch {
    frontmatter = parseFrontmatterLegacy(match[1]);
  }
  return { frontmatter, fmBlock, content };
}
function parseFrontmatterLegacy(block) {
  const frontmatter = {};
  let currentKey = null;
  let inMultiline = false;
  let multilineVal = [];
  for (const line of block.split("\n")) {
    const kv = line.match(/^([a-zA-Z][a-zA-Z0-9_-]*):\s*(.*)$/);
    if (kv) {
      if (inMultiline && currentKey) {
        frontmatter[currentKey] = multilineVal.join("\n").trim();
        inMultiline = false;
        multilineVal = [];
      }
      currentKey = kv[1];
      let val = kv[2].trim();
      if (val === ">-" || val === ">") {
        inMultiline = true;
        multilineVal = [];
        continue;
      }
      if (val.startsWith("[") && val.endsWith("]")) {
        frontmatter[currentKey] = val.slice(1, -1).split(",").map((s) => s.trim().replace(/^['"]|['"]$/g, "")).filter(Boolean);
        continue;
      }
      if (val === "true") val = true;
      else if (val === "false") val = false;
      else if (/^\d+$/.test(val)) val = parseInt(val);
      else if (val.startsWith("'") && val.endsWith("'") || val.startsWith('"') && val.endsWith('"')) val = val.slice(1, -1);
      frontmatter[currentKey] = val;
    } else if (inMultiline) {
      multilineVal.push(line.trim());
    } else if (currentKey && line.match(/^\s+-\s+(.+)/)) {
      if (!Array.isArray(frontmatter[currentKey])) frontmatter[currentKey] = [];
      frontmatter[currentKey].push(line.replace(/^\s+-\s+/, "").trim().replace(/^['"]|['"]$/g, ""));
    }
  }
  if (inMultiline && currentKey) frontmatter[currentKey] = multilineVal.join(" ").trim();
  return frontmatter;
}
function buildFrontmatterBlock(fm) {
  const dumped = yaml.dump(fm, { schema: yaml.JSON_SCHEMA, lineWidth: -1, noRefs: true, sortKeys: false }).trimEnd();
  return "---\n" + dumped + "\n---\n";
}
function countWords(content) {
  return content.replace(/```[\s\S]*?```/g, "").replace(/<[^>]+>/g, "").replace(/[#*_\[\]()]/g, "").split(/\s+/).filter(Boolean).length;
}
function countInternalLinks(content, siteUrl) {
  const links = [...content.matchAll(/\[.*?\]\(([^)]+)\)/g)].map((m) => m[1]);
  return links.filter((l) => !l.startsWith("http") || (siteUrl ? l.includes(siteUrl) : false)).length;
}
function countImages(content) {
  return (content.match(/!\[.*?\]\(.*?\)|<Image\s/g) || []).length;
}
function extractExistingLinks(content) {
  const links = /* @__PURE__ */ new Set();
  for (const m of content.matchAll(/\[.*?\]\(([^)]+)\)/g)) {
    const siteUrl = getSiteUrl().replace(/^https?:\/\//, "").replace(/\/$/, "");
    const href = m[1].replace(new RegExp(`^https?://(www\\.)?${siteUrl.replace(/\./g, "\\.")}`), "");
    links.add(href);
  }
  return links;
}
function getH2Sections(content) {
  const sections = [];
  const lines = content.split("\n");
  let current = null;
  for (const line of lines) {
    const h2 = line.match(/^## (.+)/);
    if (h2) {
      if (current) sections.push(current);
      current = { heading: h2[1], lines: [] };
    } else if (current) {
      current.lines.push(line);
    }
  }
  if (current) sections.push(current);
  return sections;
}
function sectionNeedsImage(sectionLines) {
  const text = sectionLines.join("\n");
  const hasImage = /!\[.*?\]\(.*?\)|<Image\s/.test(text);
  const wordCount = countWords(text);
  return !hasImage && wordCount > 150;
}
function scorePriority(slug, gscData) {
  const gsc = gscData[slug] || {};
  let score = 0;
  if (gsc.impressions && gsc.impressions > 5e3) score += 50;
  else if (gsc.impressions && gsc.impressions > 1e3) score += 30;
  else if (gsc.impressions && gsc.impressions > 500) score += 15;
  if (gsc.position && gsc.position >= 5 && gsc.position <= 15) score += 40;
  else if (gsc.position && gsc.position >= 15 && gsc.position <= 30) score += 20;
  if (gsc.impressions && gsc.impressions > 500 && gsc.ctr && gsc.ctr < 3) score += 25;
  if (gsc.clicks && gsc.clicks > 100) score += 20;
  else if (gsc.clicks && gsc.clicks > 50) score += 10;
  return score;
}
var init_mdx_parser = __esm({
  "lib/mdx-parser.ts"() {
    "use strict";
    init_config();
  }
});

// lib/generator.ts
var generator_exports = {};
__export(generator_exports, {
  generateBatch: () => generateBatch,
  generatePost: () => generatePost,
  generateSlug: () => generateSlug,
  pickNextContentGaps: () => pickNextContentGaps
});
import fs18 from "fs";
import path17 from "path";
function normalizeType(type) {
  return type.toLowerCase().replace(/\s+/g, "-");
}
function keywordForGap(type, destination) {
  const map = {
    "city-pass-review": `${destination} pass review`,
    "city-itinerary-3d": `3 days in ${destination}`,
    "city-itinerary-week": `one week in ${destination}`,
    "things-to-do": `things to do in ${destination}`,
    "where-to-stay": `where to stay in ${destination}`,
    "best-restaurants": `best restaurants in ${destination}`,
    "day-trips": `day trips from ${destination}`,
    "budget-guide": `${destination} on a budget`,
    "country-guide": `${destination} travel guide`,
    "country-itinerary": `one week in ${destination}`,
    "transportation": `getting around ${destination}`,
    "getting-around": `how to get around ${destination}`
  };
  return map[type] || `${type.replace(/-/g, " ")} ${destination}`;
}
function pickNextContentGaps(limit = 1, opts = {}) {
  const gapQueuePath = getGapQueuePath();
  if (!fs18.existsSync(gapQueuePath)) {
    console.log(`     \u26A0\uFE0F  No gap queue found at ${gapQueuePath}`);
    return [];
  }
  let queue;
  try {
    queue = JSON.parse(fs18.readFileSync(gapQueuePath, "utf8"));
  } catch (e) {
    console.log(`     \u26A0\uFE0F  Failed to parse gap queue: ${e instanceof Error ? e.message : e}`);
    return [];
  }
  const postsDir = getPostsDir();
  const existingSlugs = new Set(
    fs18.existsSync(postsDir) ? fs18.readdirSync(postsDir).filter((f) => f.endsWith(".mdx") || f.endsWith(".md")).map((f) => f.replace(/\.mdx?$/, "")) : []
  );
  const isPublished = (slug) => {
    const mdxPath = path17.join(postsDir, `${slug}.mdx`);
    const mdPath = path17.join(postsDir, `${slug}.md`);
    const p = fs18.existsSync(mdxPath) ? mdxPath : fs18.existsSync(mdPath) ? mdPath : null;
    if (!p) return false;
    try {
      const { frontmatter } = parseMdx(fs18.readFileSync(p, "utf8"));
      return frontmatter.published !== false;
    } catch {
      return true;
    }
  };
  const matchesFilter = (g) => {
    if (opts.destination && g.destination.toLowerCase() !== opts.destination.toLowerCase()) return false;
    if (opts.country && g.country.toLowerCase() !== opts.country.toLowerCase()) return false;
    return true;
  };
  const toGap = (g) => {
    const type = normalizeType(g.type);
    const slug = g.suggestedSlug || generateSlug(keywordForGap(type, g.destination), g.destination);
    return {
      keyword: keywordForGap(type, g.destination),
      type,
      destination: g.destination,
      country: g.country,
      slug,
      priority: g.priority ?? 2
    };
  };
  const picked = [];
  const seen = /* @__PURE__ */ new Set();
  const consider = (g) => {
    if (picked.length >= limit) return;
    if (!matchesFilter(g)) return;
    const gap = toGap(g);
    if (seen.has(gap.slug)) return;
    if (existingSlugs.has(gap.slug) && isPublished(gap.slug)) return;
    seen.add(gap.slug);
    picked.push(gap);
  };
  for (const g of queue.aiPrioritised || []) consider(g);
  const rest2 = [...queue.allGaps || []].sort((a, b) => {
    const pDiff = (a.priority ?? 3) - (b.priority ?? 3);
    if (pDiff !== 0) return pDiff;
    const aIdx = TYPE_ROI_ORDER.indexOf(normalizeType(a.type));
    const bIdx = TYPE_ROI_ORDER.indexOf(normalizeType(b.type));
    return (aIdx === -1 ? 999 : aIdx) - (bIdx === -1 ? 999 : bIdx);
  });
  for (const g of rest2) consider(g);
  return picked;
}
async function generatePost(gap) {
  const cfg = loadConfig();
  const ai = getAiContext();
  const today = (/* @__PURE__ */ new Date()).toISOString().split("T")[0];
  const contentTypes = getContentTypes();
  const typeConfig = contentTypes[gap.type] || contentTypes["article"] || { schema: "Article", instructions: "Write an informative article." };
  const slug = gap.slug || generateSlug(gap.keyword, gap.destination);
  const postsDir = getPostsDir();
  if (fs18.existsSync(path17.join(postsDir, `${slug}.mdx`))) {
    console.log(`     \u23ED\uFE0F  "${slug}" already exists, skipping`);
    return null;
  }
  const domain = getContentDomain();
  const prompt = `You are ${ai.author}, a ${domain} writer for ${ai.siteUrl}. You live in ${ai.authorLocation} and write honest, practical, first-person ${domain} content.

Generate a complete MDX blog post for the following topic. Follow the instructions strictly.

TOPIC: ${gap.keyword} in ${gap.destination}, ${gap.country}
TYPE: ${gap.type}
TARGET WORD COUNT: ${cfg.generation?.wordCountMin || 1500}\u2013${cfg.generation?.wordCountMax || 2500} words

CONTENT INSTRUCTIONS:
${typeConfig.instructions}

VOICE RULES:
- First-person, practical, specific. Never generic or AI-sounding.
- Never start a paragraph with "I" \u2014 vary your sentence openings.
- Include specific prices, transit times, and real details you've experienced.
- Short, punchy sentences. Vary length.
- Never use: nestled, delve, vibrant, treasure trove, hidden gem, breathtaking, truly unique.

OUTPUT FORMAT (YAML frontmatter + MDX body):
---
title: "Compelling SEO title under 55 chars"
date: "${today}"
lastModified: "${today}"
category: ${getDefaultCategory()}
excerpt: "150-160 char meta description with keyword naturally included"
coverImage: ""
published: false
author: ${ai.author}
tags:
  - "${gap.destination}"
  - "${gap.country}"
  - "${getContentDomain()} guide"
schema: ${typeConfig.schema}
focusKeyword: "${gap.keyword}"
description: "Same as excerpt"
visitedDate: "${today.slice(0, 7)}"
---

[Your content here with ## H2 headings]

Internal link format: [anchor text](/related-page) \u2014 use / and not full URLs.
Include a "Quick Summary" section near the top if it's a guide or itinerary.
${cfg.destinationPattern ? `Right after the frontmatter, add a one-line breadcrumb: > *Part of [${gap.country} Travel Guide](${cfg.destinationPattern.replace("{country}", gap.country.toLowerCase().replace(/[^a-z0-9]+/g, "-"))})*` : ""}
Do NOT include markdown code fences around the YAML frontmatter.`;
  console.log(`     \u{1F916} Generating "${slug}" (${gap.type}, ${gap.country})...`);
  const response = await aiChatWithRetry(prompt, "content-audit");
  if (!response) {
    console.log(`     \u274C Generation failed for "${slug}"`);
    return null;
  }
  let content = response.trim();
  if (!content.startsWith("---")) {
    content = `---
title: "${gap.keyword} - ${gap.destination} Guide"
date: "${today}"
lastModified: "${today}"
category: ${getDefaultCategory()}
excerpt: "A practical guide to ${gap.keyword.toLowerCase()} in ${gap.destination}."
coverImage: ""
published: false
author: ${ai.author}
tags:
  - "${gap.destination}"
  - "${gap.country}"
schema: ${typeConfig.schema}
focusKeyword: "${gap.keyword}"
description: "A practical guide to ${gap.keyword.toLowerCase()} in ${gap.destination}."
---

${content}`;
  }
  const filePath = path17.join(postsDir, `${slug}.mdx`);
  fs18.writeFileSync(filePath, content, "utf8");
  console.log(`     \u2705 Generated: ${slug}.mdx`);
  return { slug, filePath, content, frontmatter: {} };
}
function generateSlug(keyword, destination) {
  const kw = keyword.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `${kw}-${destination.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
}
async function generateBatch(gaps, limit = 5) {
  const results = [];
  const source = gaps.length > 0 ? gaps : pickNextContentGaps(limit);
  if (source.length === 0) {
    console.log("     \u{1F4ED} No gaps to generate \u2014 provide --slug/--country or populate the gap queue");
    return results;
  }
  const toProcess = source.slice(0, limit);
  for (let i = 0; i < toProcess.length; i++) {
    const gap = toProcess[i];
    console.log(`
  [${i + 1}/${toProcess.length}] ${gap.keyword} (${gap.destination})`);
    const post = await generatePost(gap);
    if (post) results.push(post);
  }
  console.log(`
\u{1F4CB} Generated ${results.length}/${toProcess.length} posts`);
  if (results.length > 0) {
    console.log(`   Files: ${results.map((p) => p.slug).join(", ")}`);
    console.log(`   Review and set published: true when ready.`);
  }
  return results;
}
var TYPE_ROI_ORDER;
var init_generator = __esm({
  "lib/generator.ts"() {
    "use strict";
    init_config();
    init_ai_provider();
    init_mdx_parser();
    TYPE_ROI_ORDER = [
      "city-pass-review",
      "city-itinerary-3d",
      "things-to-do",
      "city-itinerary-week",
      "where-to-stay",
      "best-restaurants",
      "day-trips",
      "budget-guide",
      "country-guide",
      "country-itinerary",
      "transportation",
      "getting-around"
    ];
  }
});

// lib/publisher.ts
import fs19 from "fs";
import path18 from "path";
import { execFileSync as execFileSync2 } from "child_process";
function scorePriority2(slug, majorCities, cfg) {
  const s = slug.toLowerCase();
  if (cfg.publishPriority && cfg.publishPriority.length > 0) {
    for (const rule of cfg.publishPriority) {
      try {
        if (new RegExp(rule.pattern, "i").test(s)) return rule.score;
      } catch {
        if (s.includes(rule.pattern.toLowerCase())) return rule.score;
      }
    }
    return 40;
  }
  if (s.includes("pass-review")) {
    const hasMajorCity = majorCities.some((c) => s.includes(c.toLowerCase().replace(/\s+/g, "-")));
    return hasMajorCity ? 100 : 90;
  }
  if (/3-days?-(?:in|itinerary)/.test(s)) return 80;
  if (/3-days?/.test(s)) return 75;
  if (/1-week|one-week|7-days?/.test(s)) return 75;
  if (/weekend/.test(s)) return 70;
  if (s.includes("things-to-do") || s.includes("top-things")) return 68;
  if (s.includes("guide") || s.includes("travel-guide")) return 60;
  return 40;
}
function scanCandidates(options) {
  const cfg = loadConfig();
  const postsDir = getPostsDir();
  const files = fs19.readdirSync(postsDir).filter((f) => f.endsWith(".mdx"));
  const majorCities = cfg.publishing?.majorCities || [];
  let candidates = [];
  for (const file of files) {
    const raw = fs19.readFileSync(path18.join(postsDir, file), "utf8");
    const { frontmatter } = parseMdx(raw);
    if (frontmatter.published === true) continue;
    const slug = file.replace(".mdx", "");
    if (options.slug && slug !== options.slug) continue;
    if (options.type) {
      const typeMatch = {
        "pass": slug.includes("pass-review"),
        "guide": slug.includes("guide"),
        "itinerary": slug.includes("itinerary") || slug.includes("days-in"),
        "things-to-do": slug.includes("things-to-do") || slug.includes("top-things")
      }[options.type];
      if (!typeMatch) continue;
    }
    if (options.country && !slug.toLowerCase().includes(options.country.toLowerCase())) continue;
    const priority = scorePriority2(slug, majorCities, cfg);
    candidates.push({
      slug,
      filePath: path18.join(postsDir, file),
      title: frontmatter.title || slug,
      priority
    });
  }
  candidates.sort((a, b) => b.priority - a.priority || a.slug.localeCompare(b.slug));
  if (options.limit) candidates = candidates.slice(0, options.limit);
  return candidates;
}
function publishBatch(candidates, dryRun = false) {
  const cfg = loadConfig();
  const today = (/* @__PURE__ */ new Date()).toISOString().split("T")[0];
  const errors = [];
  let published = 0;
  const publishedCandidates = [];
  for (const c of candidates) {
    try {
      const raw = fs19.readFileSync(c.filePath, "utf8");
      const { frontmatter, content } = parseMdx(raw);
      if (frontmatter.published === true) {
        console.log(`     \u23ED\uFE0F  "${c.slug}" already published`);
        continue;
      }
      frontmatter.published = true;
      frontmatter.lastModified = today;
      if (!frontmatter.date) frontmatter.date = today;
      const newRaw = buildFrontmatterBlock(frontmatter) + content;
      if (!dryRun) {
        fs19.writeFileSync(c.filePath, newRaw, "utf8");
        console.log(`     \u2705 Published: ${c.slug}`);
      } else {
        console.log(`     [DRY RUN] Would publish: ${c.slug}`);
      }
      published++;
      publishedCandidates.push(c);
      if (!dryRun && cfg.publishing?.indexnowHost) {
        pingIndexNow(cfg.publishing.baseUrl, c.slug, cfg.publishing.indexnowHost);
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Unknown error";
      errors.push(`${c.slug}: ${msg}`);
      console.error(`     \u274C ${c.slug}: ${msg}`);
    }
  }
  if (published > 0 && !dryRun) {
    try {
      gitCommit(published, publishedCandidates, cfg);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Unknown error";
      errors.push(`git: ${msg}`);
      console.error(`     \u274C Git error: ${msg}`);
    }
  }
  return { published, errors };
}
function gitCommit(count, candidates, cfg) {
  const files = candidates.map((c) => c.filePath);
  const msg = count === 1 ? `content: publish 1 post` : `content: publish ${count} posts (${candidates[0].slug}${count > 1 ? `, +${count - 1} more` : ""})`;
  const email = cfg.publishing?.gitEmail || "noreply@seoflow.dev";
  const name = cfg.publishing?.gitName || "SeoFlow Publisher";
  const branch = cfg.publishing?.branch || "main";
  try {
    execFileSync2("git", ["config", "user.email", email], { stdio: "ignore" });
  } catch {
  }
  try {
    execFileSync2("git", ["config", "user.name", name], { stdio: "ignore" });
  } catch {
  }
  execFileSync2("git", ["add", ...files], { stdio: "inherit" });
  execFileSync2("git", ["commit", "-m", msg], { stdio: "inherit" });
  execFileSync2("git", ["push", "origin", branch], { stdio: "inherit" });
  console.log(`     \u{1F4E4} Pushed to ${branch}`);
}
function pingIndexNow(baseUrl, slug, key) {
  const blogPrefix = loadConfig().blogPrefix || "/blog/";
  const url = `${baseUrl.replace(/\/$/, "")}${blogPrefix}${slug}/`;
  const body = JSON.stringify({
    host: baseUrl.replace(/^https?:\/\//, ""),
    key,
    keyLocation: `${baseUrl}/${key}.txt`,
    urlList: [url]
  });
  try {
    execFileSync2("curl", [
      "-s",
      "-X",
      "POST",
      "https://api.indexnow.org/indexnow",
      "-H",
      "Content-Type: application/json",
      "-d",
      body
    ], { stdio: "ignore", timeout: 1e4 });
    console.log(`     \u{1F4E1} IndexNow pinged: ${url}`);
  } catch {
    console.log(`     \u26A0\uFE0F  IndexNow ping failed (non-critical)`);
  }
}
var init_publisher = __esm({
  "lib/publisher.ts"() {
    "use strict";
    init_config();
    init_mdx_parser();
  }
});

// lib/validator.ts
import fs20 from "fs";
function validateConfig(cfg) {
  const checks = [];
  const requiredStrings = ["siteName", "siteUrl", "author", "authorLocation", "postsDir"];
  for (const field of requiredStrings) {
    const val = cfg[field];
    if (!val || typeof val === "string" && val.trim() === "") {
      checks.push({ field, status: "error", message: `Missing required field: ${field}` });
    } else {
      checks.push({ field, status: "ok", message: `${field}: ${String(val).slice(0, 50)}` });
    }
  }
  if (!cfg.writingSample && !cfg.writingSamples) {
    checks.push({ field: "writingSample", status: "warn", message: "No writingSample set \u2014 AI content audit will use generic voice (add writingSample or writingSamples to config)" });
  } else if (cfg.writingSamples) {
    const count = Object.keys(cfg.writingSamples).length;
    checks.push({ field: "writingSamples", status: "ok", message: `writingSamples: ${count} voice sample(s) configured` });
  } else {
    checks.push({ field: "writingSample", status: "ok", message: `writingSample: ${String(cfg.writingSample).slice(0, 50)}...` });
  }
  const dirPaths = [
    ["postsDir", cfg.postsDir],
    ["gscPagesCsv", cfg.gscPagesCsv],
    ["gscQueriesCsv", cfg.gscQueriesCsv]
  ];
  for (const [name, p] of dirPaths) {
    if (fs20.existsSync(p)) {
      checks.push({ field: name, status: "ok", message: `Found: ${p}` });
    } else {
      checks.push({ field: name, status: "warn", message: `Not found: ${p} (may be intentional)` });
    }
  }
  if (!cfg.tools || cfg.tools.length === 0) {
    checks.push({ field: "tools", status: "warn", message: "No tool triggers configured \u2014 link injection disabled" });
  } else {
    checks.push({ field: "tools", status: "ok", message: `${cfg.tools.length} tool triggers` });
  }
  if (!cfg.bookings || cfg.bookings.length === 0) {
    checks.push({ field: "bookings", status: "warn", message: "No booking triggers configured" });
  } else {
    checks.push({ field: "bookings", status: "ok", message: `${cfg.bookings.length} booking triggers` });
  }
  if (cfg.contentFormat && cfg.contentFormat !== "mdx" && cfg.contentFormat !== "markdown" && cfg.contentFormat !== "wordpress") {
    checks.push({ field: "contentFormat", status: "warn", message: `Unknown contentFormat "${cfg.contentFormat}" \u2014 defaulting to "mdx"` });
  } else if (cfg.contentFormat) {
    checks.push({ field: "contentFormat", status: "ok", message: `contentFormat: ${cfg.contentFormat}` });
  }
  if (cfg.aiLimits?.maxCallsPerRun) {
    checks.push({ field: "aiLimits", status: "ok", message: `AI budget: max ${cfg.aiLimits.maxCallsPerRun} calls/run, ${cfg.aiLimits.maxCallsPerPost || "\u221E"} calls/post` });
  }
  const valid = checks.every((c) => c.status !== "error");
  return { valid, checks };
}
function validateEnv() {
  const checks = [];
  const providers2 = [
    { key: "GEMINI_API_KEY", label: "Gemini", required: false },
    { key: "OPENROUTER_API_KEY", label: "OpenRouter", required: false },
    { key: "OPENAI_API_KEY", label: "OpenAI-compatible", required: false },
    { key: "NEURONWRITER_API_KEY", label: "NeuronWriter", required: false },
    { key: "PEXELS_API_KEY", label: "Pexels", required: false }
  ];
  const aiKeys = ["GEMINI_API_KEY", "OPENROUTER_API_KEY", "OPENAI_API_KEY"];
  let hasAi = false;
  for (const p of providers2) {
    const val = process.env[p.key];
    if (val) {
      checks.push({ field: p.key, status: "ok", message: `${p.label}: configured` });
      if (aiKeys.includes(p.key)) hasAi = true;
    } else {
      checks.push({ field: p.key, status: "warn", message: `${p.label}: not set (${aiKeys.includes(p.key) ? "optional but recommended" : "optional"})` });
    }
  }
  if (!hasAi) {
    checks.push({ field: "AI_PROVIDER", status: "error", message: "No AI provider configured. Set GEMINI_API_KEY, OPENROUTER_API_KEY, or OPENAI_API_KEY." });
  }
  const provider = process.env.AI_PROVIDER;
  if (provider && !["gemini", "openrouter", "claude", "openai"].includes(provider.toLowerCase())) {
    checks.push({ field: "AI_PROVIDER", status: "warn", message: `Invalid value "${provider}". Use "gemini", "openrouter", "claude", or "openai".` });
  }
  const valid = checks.every((c) => c.status !== "error");
  return { valid, checks };
}
function printValidation(cfg) {
  const configCheck = validateConfig(cfg);
  const envCheck = validateEnv();
  console.log("\n\u{1F50E} Configuration Check");
  console.log("\u2500".repeat(60));
  for (const c of configCheck.checks) {
    const icon = c.status === "ok" ? "\u2705" : c.status === "warn" ? "\u26A0\uFE0F" : "\u274C";
    console.log(`  ${icon} ${c.message}`);
  }
  console.log("\n\u{1F50E} Environment Check");
  console.log("\u2500".repeat(60));
  for (const c of envCheck.checks) {
    const icon = c.status === "ok" ? "\u2705" : c.status === "warn" ? "\u26A0\uFE0F" : "\u274C";
    console.log(`  ${icon} ${c.message}`);
  }
  if (!configCheck.valid || !envCheck.valid) {
    console.log("\n\u26A0\uFE0F  Some checks failed. Pipeline may not work correctly.");
    console.log("   Fix the errors above and re-run.");
  }
  console.log("");
}
var init_validator = __esm({
  "lib/validator.ts"() {
    "use strict";
  }
});

// lib/structured-output.ts
var structured_output_exports = {};
__export(structured_output_exports, {
  extractDataBlock: () => extractDataBlock,
  isReviewData: () => isReviewData,
  isTechnicalData: () => isTechnicalData,
  validateShape: () => validateShape,
  writeDataSidecar: () => writeDataSidecar
});
import fs21 from "node:fs";
import path19 from "node:path";
function extractDataBlock(text) {
  const dataBlockMatch = text.match(/```data\n([\s\S]*?)```/);
  if (!dataBlockMatch) {
    return { body: text, data: null };
  }
  try {
    const data = JSON.parse(dataBlockMatch[1]);
    const body = text.replace(dataBlockMatch[0], "").trim();
    return { body, data };
  } catch (e) {
    console.error(`     Failed to parse data block: ${e instanceof Error ? e.message : "unknown"}`);
    return { body: text, data: null };
  }
}
function validateShape(data, shape) {
  if (typeof data !== "object" || data === null) return false;
  for (const [key, type] of Object.entries(shape)) {
    const val = data[key];
    if (type.endsWith("[]")) {
      if (!Array.isArray(val)) return false;
    } else if (type === "number") {
      if (typeof val !== "number") return false;
    } else if (type === "string") {
      if (typeof val !== "string") return false;
    } else if (type === "boolean") {
      if (typeof val !== "boolean") return false;
    } else if (type === "object") {
      if (typeof val !== "object" || val === null) return false;
    }
  }
  return true;
}
function isReviewData(data) {
  return typeof data === "object" && data !== null && data.kind === "seo-review" && typeof data.score === "number";
}
function isTechnicalData(data) {
  return typeof data === "object" && data !== null && data.kind === "technical-audit" && typeof data.scores === "object";
}
function writeDataSidecar(outputPath, data) {
  const dir = path19.dirname(outputPath);
  const base = path19.basename(outputPath, path19.extname(outputPath));
  const sidecarPath = path19.join(dir, `${base}.data.json`);
  fs21.writeFileSync(sidecarPath, JSON.stringify(data, null, 2));
  return sidecarPath;
}
var init_structured_output = __esm({
  "lib/structured-output.ts"() {
    "use strict";
  }
});

// lib/python/python-manager.ts
import { spawnSync, execFile } from "child_process";
import path20 from "path";
import fs22 from "fs";
import { promisify } from "util";
var execFilePromise, PythonManager;
var init_python_manager = __esm({
  "lib/python/python-manager.ts"() {
    "use strict";
    execFilePromise = promisify(execFile);
    PythonManager = class _PythonManager {
      static pythonPath = "python3";
      static virtualEnvPath = null;
      static initialized = false;
      /**
       * Initialize Python manager with configuration
       */
      static initialize(config) {
        if (config?.pythonPath) {
          _PythonManager.pythonPath = config.pythonPath;
        }
        if (config?.virtualEnvPath) {
          _PythonManager.virtualEnvPath = config.virtualEnvPath;
        }
        _PythonManager.initialized = true;
      }
      /**
       * Get the Python interpreter path (including virtual environment if configured)
       */
      static getPythonPath() {
        if (_PythonManager.virtualEnvPath) {
          if (process.platform === "win32") {
            return path20.join(_PythonManager.virtualEnvPath, "Scripts", "python.exe");
          } else {
            return path20.join(_PythonManager.virtualEnvPath, "bin", "python");
          }
        }
        return _PythonManager.pythonPath;
      }
      /**
       * Check if Python is available
       */
      static isPythonAvailable() {
        try {
          const result = spawnSync(this.getPythonPath(), ["--version"], { stdio: "ignore" });
          return !result.error && result.status === 0;
        } catch (error) {
          return false;
        }
      }
      /**
       * Check if a specific Python package is installed
       */
      static isPackageInstalled(packageName) {
        if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(packageName)) {
          return false;
        }
        try {
          const result = spawnSync(
            this.getPythonPath(),
            ["-c", `import ${packageName}`],
            { stdio: "ignore" }
          );
          return !result.error && result.status === 0;
        } catch (error) {
          return false;
        }
      }
      /**
       * Resolve a Python script path by checking multiple locations.
       * Order: python/ → scripts/ → .seoflow/scripts/
       */
      static resolveScriptPath(scriptName, workingDir) {
        const candidates = [
          path20.resolve(workingDir, "python", `${scriptName}.py`),
          path20.resolve(workingDir, "scripts", `${scriptName}.py`),
          path20.resolve(workingDir, ".seoflow", "scripts", `${scriptName}.py`)
        ];
        for (const cp of candidates) {
          if (fs22.existsSync(cp)) return cp;
        }
        return candidates[0];
      }
      /**
       * Run a Python script with optional arguments
       *
       * `args` must be individual argv entries (no shell quoting) — they are
       * passed directly to the process, never through a shell.
       */
      static run(options) {
        const { scriptName, args = [], timeout = 6e4, workingDir = process.cwd() } = options;
        const scriptPath = this.resolveScriptPath(scriptName, workingDir);
        if (!scriptPath || !fs22.existsSync(scriptPath)) {
          return {
            stdout: "",
            stderr: `Script not found: ${scriptPath}`,
            code: 1,
            error: new Error(`Script not found: ${scriptPath}`)
          };
        }
        try {
          const result = spawnSync(this.getPythonPath(), [scriptPath, ...args], {
            encoding: "utf8",
            cwd: workingDir,
            timeout,
            stdio: ["pipe", "pipe", "pipe"]
          });
          if (result.error) {
            return {
              stdout: result.stdout || "",
              stderr: result.stderr || result.error.message,
              code: result.status || 1,
              error: result.error
            };
          }
          return {
            stdout: result.stdout || "",
            stderr: result.stderr || "",
            code: result.status ?? 1
          };
        } catch (error) {
          return {
            stdout: error.stdout || "",
            stderr: error.stderr || error.message,
            code: error.status || 1,
            error
          };
        }
      }
      /**
       * Run a Python script asynchronously
       *
       * `args` must be individual argv entries (no shell quoting) — they are
       * passed directly to the process, never through a shell.
       */
      static async runAsync(options) {
        const { scriptName, args = [], timeout = 6e4, workingDir = process.cwd() } = options;
        const scriptPath = this.resolveScriptPath(scriptName, workingDir);
        if (!scriptPath || !fs22.existsSync(scriptPath)) {
          return {
            stdout: "",
            stderr: `Script not found: ${scriptPath}`,
            code: 1,
            error: new Error(`Script not found: ${scriptPath}`)
          };
        }
        try {
          const result = await execFilePromise(this.getPythonPath(), [scriptPath, ...args], {
            cwd: workingDir,
            timeout,
            maxBuffer: 10 * 1024 * 1024
          });
          return {
            stdout: result.stdout,
            stderr: result.stderr,
            code: 0
          };
        } catch (error) {
          return {
            stdout: error.stdout || "",
            stderr: error.stderr || error.message,
            code: typeof error.code === "number" ? error.code : 1,
            error
          };
        }
      }
      /**
       * Run pip commands
       */
      static runPip(pipArgs) {
        try {
          const result = spawnSync(this.getPythonPath(), ["-m", "pip", ...pipArgs], {
            encoding: "utf8",
            stdio: ["pipe", "pipe", "pipe"]
          });
          if (result.error) {
            return {
              stdout: result.stdout || "",
              stderr: result.stderr || result.error.message,
              code: result.status || 1,
              error: result.error
            };
          }
          return {
            stdout: result.stdout || "",
            stderr: result.stderr || "",
            code: result.status ?? 1
          };
        } catch (error) {
          return {
            stdout: error.stdout || "",
            stderr: error.stderr || error.message,
            code: error.status || 1,
            error
          };
        }
      }
      /**
       * Install dependencies from requirements.txt
       */
      static installDependencies(requirementsPath = "python/requirements.txt") {
        if (!fs22.existsSync(requirementsPath)) {
          return {
            stdout: "",
            stderr: `Requirements file not found: ${requirementsPath}`,
            code: 1,
            error: new Error(`Requirements file not found: ${requirementsPath}`)
          };
        }
        return this.runPip(["install", "-r", requirementsPath]);
      }
      /**
       * Check if all required dependencies are installed
       */
      static checkDependencies() {
        const requirementsPath = "python/requirements.txt";
        if (!fs22.existsSync(requirementsPath)) {
          return { missing: ["requirements.txt file not found"], installed: [] };
        }
        const requirements = fs22.readFileSync(requirementsPath, "utf8").split("\n").map((line) => line.trim()).filter((line) => line && !line.startsWith("#")).map((line) => line.split(/[<>=]/)[0].trim());
        const missing = [];
        const installed = [];
        requirements.forEach((packageName) => {
          if (this.isPackageInstalled(packageName)) {
            installed.push(packageName);
          } else {
            missing.push(packageName);
          }
        });
        return { missing, installed };
      }
    };
    PythonManager.initialize();
  }
});

// lib/backlinks/backlinks.ts
var backlinks_exports = {};
__export(backlinks_exports, {
  BacklinkAnalyzer: () => BacklinkAnalyzer
});
import { spawnSync as spawnSync2 } from "child_process";
import path21 from "path";
var BacklinkAnalyzer;
var init_backlinks = __esm({
  "lib/backlinks/backlinks.ts"() {
    "use strict";
    init_python_manager();
    BacklinkAnalyzer = class {
      /**
       * Analyzes backlinks for a URL
       */
      static analyze(url, options) {
        const {
          includeBing = true,
          includeMoz = false,
          // Requires API key
          includeCommonCrawl = true,
          limit = 100
        } = options || {};
        try {
          if (!PythonManager.isPythonAvailable()) {
            return this.mockResult(url);
          }
          let bingData = {};
          if (includeBing) {
            const result = PythonManager.run({
              scriptName: "bing_webmaster",
              args: [
                "--url",
                url,
                "--limit",
                String(limit),
                "--json"
              ],
              timeout: 6e4
            });
            if (result.code === 0) {
              bingData = JSON.parse(result.stdout);
            }
          }
          let mozData = {};
          if (includeMoz && process.env.MOZ_API_KEY) {
            try {
              const result = PythonManager.run({
                scriptName: "moz_api",
                args: [
                  "--url",
                  url,
                  "--json"
                ],
                timeout: 6e4
              });
              if (result.code === 0) {
                mozData = JSON.parse(result.stdout);
              }
            } catch (error) {
              console.warn("Moz API call failed:", error);
            }
          }
          let commonCrawlData = {};
          if (includeCommonCrawl) {
            try {
              const ccResult = PythonManager.run({
                scriptName: "commoncrawl_graph",
                args: [
                  "--url",
                  url,
                  "--json"
                ],
                timeout: 12e4
              });
              if (ccResult.code === 0) {
                commonCrawlData = JSON.parse(ccResult.stdout);
              }
            } catch (error) {
              console.warn("Common Crawl analysis failed:", error);
            }
          }
          return this.mergeResults(bingData, mozData, commonCrawlData);
        } catch (error) {
          console.error("Backlink analysis failed:", error.message);
          return this.mockResult(url);
        }
      }
      /**
       * Merges results from multiple backlink sources
       */
      static mergeResults(...results) {
        const allBacklinks = [];
        results.forEach((result) => {
          if (result.backlinks) {
            allBacklinks.push(...result.backlinks);
          }
        });
        const uniqueBacklinks = Array.from(
          new Map(allBacklinks.map((bl) => [bl.url + bl.anchorText, bl])).values()
        );
        return {
          totalBacklinks: uniqueBacklinks.length,
          uniqueDomains: new Set(uniqueBacklinks.map((bl) => bl.domain)).size,
          referringDomains: new Set(uniqueBacklinks.map((bl) => bl.domain)).size,
          authorityDistribution: {},
          anchorTextDistribution: {},
          dofollowRatio: 0.85,
          backlinks: uniqueBacklinks.slice(0, 100),
          issues: results.flatMap((r) => r.issues || []),
          opportunities: results.flatMap((r) => r.opportunities || [])
        };
      }
      /**
       * Verifies backlinks still exist
       */
      /**
       * Verifies backlinks still exist.
       * `target` is the page that should contain the links; `sources` are the
       * linking page URLs to check.
       */
      static async verify(target, sources) {
        const scriptPath = path21.join(process.cwd(), "python", "verify_backlinks.py");
        const linksJson = JSON.stringify(sources.map((url) => ({ source_url: url })));
        try {
          const result = spawnSync2(PythonManager.getPythonPath(), [
            scriptPath,
            "--target",
            target,
            "--links",
            "-",
            "--json"
          ], {
            encoding: "utf8",
            timeout: 12e4,
            input: linksJson
          });
          if (result.error || result.status !== 0) {
            throw new Error(result.stderr || result.error?.message || "verify_backlinks failed");
          }
          return JSON.parse(result.stdout);
        } catch (error) {
          console.error("Backlink verification failed:", error.message);
          return sources.map((url) => ({
            url,
            exists: false,
            status: 500
          }));
        }
      }
      /**
       * Mocks backlink analysis result
       */
      static mockResult(url) {
        console.warn(`[seoflow] WARNING: backlink analysis unavailable for ${url} \u2014 returning MOCK data (not a real link profile).`);
        return {
          totalBacklinks: 42,
          uniqueDomains: 18,
          referringDomains: 18,
          authorityDistribution: { "30-40": 10, "40-50": 5, "50-60": 3 },
          anchorTextDistribution: { "organic": 25, "blog": 10, "article": 7 },
          dofollowRatio: 0.85,
          backlinks: Array.from({ length: 10 }, (_, i) => ({
            url: `https://example${i}.com/blog/post-${i}`,
            domain: `example${i}.com`,
            anchorText: i % 2 === 0 ? "organic SEO" : "blog post",
            linkType: i % 3 === 0 ? "nofollow" : "dofollow",
            discoveredDate: new Date(Date.now() - i * 864e5).toISOString(),
            authority: 35 + i * 2,
            spamScore: 10 + i * 0.5,
            source: "bing"
          })),
          issues: ["Low authority links detected", "Some anchor text is over-optimized"],
          opportunities: ["Build more links from relevant domains", "Diversify anchor text"],
          isMock: true
        };
      }
    };
  }
});

// lib/brain/vault-fs.ts
import fs23 from "fs";
import path22 from "path";
function vaultDir(clientSlug, rootDir) {
  const base = rootDir || process.cwd();
  return path22.join(base, BRAIN_ROOT, "brain", clientSlug);
}
function wikiDir(clientSlug, rootDir) {
  return path22.join(vaultDir(clientSlug, rootDir), "wiki");
}
function ensureVault(clientSlug, rootDir) {
  const wd = wikiDir(clientSlug, rootDir);
  const dirs = [
    wd,
    path22.join(wd, "audits"),
    path22.join(wd, "findings"),
    path22.join(wd, "decisions"),
    path22.join(wd, "keywords"),
    path22.join(wd, "pages"),
    path22.join(wd, "entities"),
    path22.join(wd, "competitors"),
    path22.join(wd, "research"),
    path22.join(wd, "flows"),
    path22.join(wd, "concepts"),
    path22.join(wd, "deliverables"),
    path22.join(wd, "questions"),
    path22.join(wd, "sources"),
    path22.join(vaultDir(clientSlug, rootDir), "attachments"),
    path22.join(vaultDir(clientSlug, rootDir), "templates")
  ];
  for (const d of dirs) {
    if (!fs23.existsSync(d)) fs23.mkdirSync(d, { recursive: true });
  }
  return wd;
}
function buildFrontmatter(fm) {
  const lines = ["---"];
  for (const [key, val] of Object.entries(fm)) {
    if (val === void 0 || val === null) continue;
    if (Array.isArray(val)) {
      lines.push(`${key}:`);
      for (const item of val) {
        lines.push(`  - ${quoteYaml(item)}`);
      }
    } else if (typeof val === "object") {
      lines.push(`${key}:`);
      for (const item of val) {
        lines.push(`  - ${quoteYaml(item)}`);
      }
    } else {
      lines.push(`${key}: ${quoteYaml(val)}`);
    }
  }
  lines.push("---");
  return lines.join("\n");
}
function quoteYaml(val) {
  const s = String(val);
  if (/[:\[\]#{}|>]/.test(s) || s.includes("\n") || s === "") {
    return `"${s.replace(/"/g, '\\"')}"`;
  }
  return s;
}
function writeVaultNote(clientSlug, typeDir, slug, frontmatter, body, rootDir) {
  const wd = wikiDir(clientSlug, rootDir);
  ensureVault(clientSlug, rootDir);
  const dir = path22.join(wd, typeDir);
  if (!fs23.existsSync(dir)) fs23.mkdirSync(dir, { recursive: true });
  const filePath = path22.join(dir, `${slug}.md`);
  const fmStr = buildFrontmatter(frontmatter);
  const content = `${fmStr}

${body.trim()}
`;
  fs23.writeFileSync(filePath, content, "utf8");
  return filePath;
}
var BRAIN_ROOT;
var init_vault_fs = __esm({
  "lib/brain/vault-fs.ts"() {
    "use strict";
    BRAIN_ROOT = ".seoflow";
  }
});

// lib/brain/evidence-ledger.ts
import fs24 from "fs";
import path23 from "path";
function ledgerPath(clientSlug, rootDir) {
  return path23.join(vaultDir(clientSlug, rootDir), LEDGER_FILE);
}
function loadLedger(clientSlug, rootDir) {
  const lp = ledgerPath(clientSlug, rootDir);
  if (fs24.existsSync(lp)) {
    try {
      return JSON.parse(fs24.readFileSync(lp, "utf8"));
    } catch {
    }
  }
  return { clientSlug, entries: {}, updated: (/* @__PURE__ */ new Date()).toISOString() };
}
function saveLedger(ledger, rootDir) {
  const slug = ledger.clientSlug || "default";
  const lp = ledgerPath(slug, rootDir);
  const vd = path23.dirname(lp);
  if (!fs24.existsSync(vd)) fs24.mkdirSync(vd, { recursive: true });
  ledger.updated = (/* @__PURE__ */ new Date()).toISOString();
  fs24.writeFileSync(lp, JSON.stringify(ledger, null, 2), "utf8");
}
function recordClaim(clientSlug, claim, source, confidence = "medium", rootDir) {
  const ledger = loadLedger(clientSlug, rootDir);
  const key = claim.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 100);
  ledger.entries[key] = {
    claim,
    source,
    verified: false,
    confidence,
    notes: void 0
  };
  saveLedger(ledger, rootDir);
}
var LEDGER_FILE;
var init_evidence_ledger = __esm({
  "lib/brain/evidence-ledger.ts"() {
    "use strict";
    init_vault_fs();
    LEDGER_FILE = "evidence-ledger.json";
  }
});

// lib/brain/brain-manager.ts
var brain_manager_exports = {};
__export(brain_manager_exports, {
  computeAuditScore: () => computeAuditScore,
  computeSeveritySignals: () => computeSeveritySignals,
  initBrain: () => initBrain,
  recordAuditRun: () => recordAuditRun,
  recordFinding: () => recordFinding,
  recordResearch: () => recordResearch,
  recordSignal: () => recordSignal,
  suggestNextActions: () => suggestNextActions,
  vaultSummary: () => vaultSummary
});
import fs25 from "node:fs";
import path24 from "node:path";
function getSlug() {
  try {
    return getClientSlug();
  } catch {
    return "default";
  }
}
function initBrain() {
  const vaultPath = ensureVault(getSlug());
  appendLog({ type: "decision", summary: "Brain initialized at " + vaultPath });
}
function recordFinding(url, category, finding, severity, source, confidence) {
  ensureVault(getSlug());
  const dateStr2 = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  const title = `${category}: ${url.replace(/https?:\/\//, "").slice(0, 60)}`;
  const body = `## Finding

${finding}

**Source:** ${source}
**Severity:** ${severity}
**Confidence:** ${confidence}/10
`;
  const fm = {
    title,
    owner: "seoflow",
    confidence: confidence / 10,
    approval_status: "draft",
    risk_level: severity === "high" ? "high" : severity === "medium" ? "medium" : "low",
    created: dateStr2,
    updated: dateStr2
  };
  const slug = finding.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 50);
  writeVaultNote(getSlug(), "findings", `${dateStr2}-${slug}`, fm, body);
  recordClaim(getSlug(), finding, source, confidence >= 7 ? "high" : confidence >= 4 ? "medium" : "low");
  appendLog({ type: "change", summary: `[${severity.toUpperCase()}] ${category}: ${finding.slice(0, 100)}`, detail: `${url} \u2014 ${source}` });
}
function recordAuditRun(url, report, score, signalCount) {
  ensureVault(getSlug());
  const dateStr2 = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  const domain = url.replace(/https?:\/\//, "").replace(/[\/:]/g, "_").slice(0, 40);
  const fm = {
    title: `SEO Audit \u2014 ${domain}`,
    owner: "seoflow",
    confidence: 0.5,
    approval_status: "draft",
    risk_level: score < 40 ? "high" : score < 70 ? "medium" : "low",
    created: dateStr2,
    updated: dateStr2
  };
  const auditBody = `## Audit Results

**URL:** ${url}
**Date:** ${dateStr2}
**Health Score:** ${score}/100
**Signals Found:** ${signalCount}

---

${report}`;
  writeVaultNote(getSlug(), "audits", `${dateStr2}-${domain}`, fm, auditBody);
  appendLog({ type: "run", summary: `Audit saved: ${url} \u2014 score ${score}/100, ${signalCount} signals` });
  writeBrain({
    lastRun: {
      timestamp: (/* @__PURE__ */ new Date()).toISOString(),
      duration: 0,
      postsProcessed: 1,
      errors: 0,
      totalChanges: signalCount
    },
    recentPosts: [{
      slug: domain,
      status: score >= 70 ? "ok" : score >= 40 ? "warn" : "error",
      changes: signalCount,
      aiCalls: 0
    }]
  });
}
function recordSignal(url, signalId, label, severity, detail) {
  ensureVault(getSlug());
  const dateStr2 = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  const domain = url.replace(/https?:\/\//, "").replace(/[\/:]/g, "_").slice(0, 30);
  const fm = {
    title: `Signal: ${label}`,
    owner: "seoflow",
    confidence: 0.7,
    approval_status: "draft",
    risk_level: severity === "high" ? "high" : severity === "medium" ? "medium" : "low",
    created: dateStr2,
    updated: dateStr2
  };
  writeVaultNote(getSlug(), "findings", `${dateStr2}-${domain}-${signalId}`, fm, `## ${label}

**Severity:** ${severity}
**URL:** ${url}
**Detail:** ${detail}

*Auto-detected by SeoFlow URL auditor*`);
  recordClaim(getSlug(), `${label}: ${detail}`, url, severity === "high" ? "high" : "medium");
}
function recordResearch(topic, kind, summary, source) {
  ensureVault(getSlug());
  const dateStr2 = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  const slug = topic.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);
  const folder = kind === "competitor" ? "competitors" : kind === "decision" ? "decisions" : kind === "keyword" ? "keywords" : "research";
  const fm = {
    title: topic,
    owner: "seoflow",
    confidence: 0.8,
    approval_status: "draft",
    risk_level: "low",
    created: dateStr2,
    updated: dateStr2
  };
  const body = `## ${topic}

**Kind:** ${kind}
**Date:** ${dateStr2}
**Summary:** ${summary}
${source ? `**Source:** ${source}
` : ""}

*Logged by SeoFlow \u2014 check this folder before researching ${topic} again.*`;
  return writeVaultNote(getSlug(), folder, `${dateStr2}-${slug}`, fm, body);
}
function vaultSummary() {
  const baseDir = path24.join(process.cwd(), ".seoflow", "brain", getSlug());
  if (!fs25.existsSync(baseDir)) return "No vault data yet. Run an audit first.";
  const lines = ["## Vault Summary"];
  const types = ["audits", "findings", "decisions", "deliverables", "entities", "research", "competitors", "keywords"];
  for (const type of types) {
    const dir = path24.join(baseDir, "wiki", type);
    if (fs25.existsSync(dir)) {
      const files = fs25.readdirSync(dir).filter((f) => f.endsWith(".md"));
      lines.push(`- ${type}: ${files.length} notes`);
    }
  }
  const auditsDir = path24.join(baseDir, "wiki", "audits");
  if (fs25.existsSync(auditsDir)) {
    const files = fs25.readdirSync(auditsDir).filter((f) => f.endsWith(".md")).sort().reverse().slice(0, 5);
    if (files.length > 0) {
      lines.push("\n**Latest audits:**");
      for (const f of files) {
        const raw = fs25.readFileSync(path24.join(auditsDir, f), "utf-8");
        const titleMatch = raw.match(/title: (.+)/);
        lines.push(`- ${titleMatch?.[1] || f.replace(".md", "")}`);
      }
    }
  }
  const ledger = loadLedger(getSlug());
  const entries = Object.values(ledger.entries || {});
  if (entries.length > 0) {
    lines.push(`
**Evidence ledger:** ${entries.length} claims`);
    const verified = entries.filter((e) => e.verified).length;
    lines.push(`- Verified: ${verified}/${entries.length}`);
  }
  return lines.join("\n");
}
function suggestNextActions() {
  const actions = [];
  const baseDir = path24.join(process.cwd(), ".seoflow", "brain", getSlug(), "wiki", "findings");
  if (fs25.existsSync(baseDir)) {
    const highSeverity = fs25.readdirSync(baseDir).filter((f) => {
      const content = fs25.readFileSync(path24.join(baseDir, f), "utf-8");
      return content.includes("**Severity:** high");
    });
    if (highSeverity.length > 0) {
      actions.push(`Review ${highSeverity.length} high-severity findings in vault`);
    }
  }
  const ledger = loadLedger(getSlug());
  const unverified = Object.values(ledger.entries || {}).filter((e) => !e.verified);
  if (unverified.length > 5) {
    actions.push(`Verify ${unverified.length} unverified claims in evidence ledger`);
  }
  return actions;
}
function computeAuditScore(signals, psi) {
  const titleScore = signals.title && signals.title.length >= 30 && signals.title.length <= 60 ? 90 : signals.title ? 60 : 0;
  const descScore = signals.description && signals.description.length >= 120 && signals.description.length <= 160 ? 90 : signals.description ? 60 : 0;
  const h1Score = signals.h1?.length === 1 ? 100 : !signals.h1?.length ? 0 : 50;
  const canonicalScore = signals.canonical ? 100 : 0;
  const schemaScore = signals.hasSchema ? 80 : 0;
  const h2Score = (signals.h2?.length ?? 0) >= 2 ? 90 : (signals.h2?.length ?? 0) >= 1 ? 60 : 30;
  const psiScore = psi?.score ?? 0;
  return Math.round((titleScore + descScore + h1Score + canonicalScore + schemaScore + h2Score + (psi ? psiScore : 50)) / 7);
}
function computeSeveritySignals(signals, psi) {
  const results = [];
  if (!signals.title) results.push({ id: "missing-title", label: "Missing <title> tag", severity: "high", detail: "Every page needs a unique, descriptive title tag" });
  if (!signals.description) results.push({ id: "missing-description", label: "Missing meta description", severity: "high", detail: "Meta descriptions drive CTR from search results" });
  if (!signals.h1?.length) results.push({ id: "missing-h1", label: "Missing H1 heading", severity: "high", detail: "Each page needs exactly one H1" });
  if ((signals.h1?.length ?? 0) > 1) results.push({ id: "multiple-h1", label: `${signals.h1.length} H1 tags found`, severity: "medium", detail: "Best practice is exactly one H1 per page" });
  if (!signals.canonical) results.push({ id: "missing-canonical", label: "Missing canonical URL", severity: "medium", detail: "Canonical prevents duplicate content issues" });
  if (!signals.h2?.length) results.push({ id: "no-h2", label: "No H2 headings", severity: "medium", detail: "H2s provide content structure and keyword signals" });
  if (psi && psi.score < 50) results.push({ id: "poor-perf", label: `Low PSI score: ${psi.score}/100`, severity: "high", detail: `LCP: ${psi.lcp.toFixed(1)}s, CLS: ${psi.cls.toFixed(2)}` });
  if (psi && psi.lcp > 2.5) results.push({ id: "lcp-issue", label: `High LCP: ${psi.lcp.toFixed(1)}s`, severity: "high", detail: "LCP should be under 2.5 seconds" });
  if (psi && psi.cls > 0.1) results.push({ id: "cls-issue", label: `High CLS: ${psi.cls.toFixed(2)}`, severity: "high", detail: "CLS should be under 0.1" });
  if (signals.links && signals.links.internal === 0 && signals.links.external === 0) results.push({ id: "no-links", label: "No links detected", severity: "low", detail: "Page may have no outbound links" });
  return results;
}
var init_brain_manager = __esm({
  "lib/brain/brain-manager.ts"() {
    "use strict";
    init_vault_fs();
    init_evidence_ledger();
    init_brain();
    init_config();
  }
});

// lib/url-auditor.ts
var url_auditor_exports = {};
__export(url_auditor_exports, {
  auditUrl: () => auditUrl,
  isUrl: () => isUrl
});
import { spawnSync as spawnSync3 } from "node:child_process";
import path25 from "node:path";
import fs26 from "node:fs";
import { fileURLToPath as fileURLToPath2 } from "node:url";
function resolvePythonScript(scriptName) {
  const here = path25.dirname(fileURLToPath2(import.meta.url));
  const candidates = [
    path25.join(process.cwd(), "python", scriptName),
    path25.resolve(here, "..", "python", scriptName),
    path25.resolve(here, "..", "..", "python", scriptName)
  ];
  return candidates.find((c) => fs26.existsSync(c)) || candidates[0];
}
function isUrl(s) {
  return /^https?:\/\//i.test(s);
}
function runPy(scriptPath, args, timeoutMs) {
  try {
    const result = spawnSync3("python3", [scriptPath, ...args], {
      timeout: timeoutMs,
      encoding: "utf-8",
      maxBuffer: 10 * 1024 * 1024
    });
    if (result.error || result.status !== null && result.status !== 0) return null;
    return result.stdout || null;
  } catch {
    return null;
  }
}
function parseHtmlSignals(html) {
  const title = (html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] || "").trim();
  const descMatch = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i);
  const description = descMatch?.[1]?.trim() || "";
  const canonMatch = html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i);
  const canonical = canonMatch?.[1]?.trim() || "";
  const robotsMatch = html.match(/<meta[^>]+name=["']robots["'][^>]+content=["']([^"']+)["']/i);
  const metaRobots = robotsMatch?.[1]?.trim() || "";
  const h1 = [];
  const h1Regex = /<h1[^>]*>([\s\S]*?)<\/h1>/gi;
  let m;
  while ((m = h1Regex.exec(html)) !== null) {
    h1.push(m[1].replace(/<[^>]+>/g, "").trim());
  }
  const h2 = [];
  const h2Regex = /<h2[^>]*>([\s\S]*?)<\/h2>/gi;
  while ((m = h2Regex.exec(html)) !== null) {
    h2.push(m[1].replace(/<[^>]+>/g, "").trim());
  }
  const jsonLD = [];
  const jsonRegex = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  while ((m = jsonRegex.exec(html)) !== null) {
    jsonLD.push(m[1].trim());
  }
  const ogTags = {};
  const ogRegex = /<meta[^>]+property=["'](og:[^"']+)["'][^>]+content=["']([^"']+)["']/gi;
  while ((m = ogRegex.exec(html)) !== null) {
    ogTags[m[1]] = m[2];
  }
  const allLinks = html.match(/<a[^>]+href=["']([^"']+)["']/gi) || [];
  const baseDomain = canonical ? new URL(canonical).hostname : "";
  let internal = 0, external = 0;
  for (const link of allLinks) {
    const href = link.match(/href=["']([^"']+)["']/)?.[1] || "";
    if (href.startsWith("/") || href.startsWith(".")) internal++;
    else if (href.startsWith("http") && baseDomain && href.includes(baseDomain)) internal++;
    else if (href.startsWith("http")) external++;
    else internal++;
  }
  return { title, description, canonical, h1, h2, jsonLd: jsonLD, metaRobots, ogTags, links: { internal, external } };
}
async function nodeFetchSignals(url) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15e3);
    const res = await fetch(url, {
      redirect: "follow",
      signal: controller.signal,
      headers: { "user-agent": "Mozilla/5.0 (SeoFlow URL Auditor)" }
    });
    clearTimeout(timer);
    const raw = await res.text();
    if (!raw) return null;
    const parsed = parseHtmlSignals(raw);
    return {
      url,
      status: res.status,
      contentLength: raw.length,
      title: parsed.title,
      description: parsed.description,
      canonical: parsed.canonical,
      h1: parsed.h1,
      h2: parsed.h2,
      robots: "",
      jsonLd: parsed.jsonLd,
      hasSchema: parsed.jsonLd.length > 0,
      metaRobots: parsed.metaRobots,
      ogTags: parsed.ogTags,
      links: parsed.links,
      loadTime: 0
    };
  } catch {
    return null;
  }
}
async function fetchPageSignals(url) {
  const fetchPath = resolvePythonScript("fetch_page.py");
  if (fs26.existsSync(fetchPath)) {
    try {
      const raw = runPy(fetchPath, [url], 2e4);
      if (!raw) throw new Error("fetch_page.py returned no output");
      const parsed = parseHtmlSignals(raw);
      return {
        url,
        status: 200,
        contentLength: raw.length,
        title: parsed.title,
        description: parsed.description,
        canonical: parsed.canonical,
        h1: parsed.h1,
        h2: parsed.h2,
        robots: "",
        jsonLd: parsed.jsonLd,
        hasSchema: parsed.jsonLd.length > 0,
        metaRobots: parsed.metaRobots,
        ogTags: parsed.ogTags,
        links: parsed.links,
        loadTime: 0
      };
    } catch (e) {
      console.log(`     \u26A0\uFE0F  fetch_page.py failed: ${e instanceof Error ? e.message.slice(0, 100) : "unknown"}`);
    }
  }
  const renderPath = resolvePythonScript("render_page.py");
  if (fs26.existsSync(renderPath)) {
    try {
      const raw = runPy(renderPath, [url, "--json"], 25e3);
      if (!raw) throw new Error("render_page.py returned no output");
      const data = JSON.parse(raw);
      const html = data.content || "";
      try {
        const fetchRaw = runPy(fetchPath, [url], 15e3);
        if (!fetchRaw) throw new Error("fetch_page.py returned no output");
        const parsed = parseHtmlSignals(fetchRaw);
        return {
          url: data.url || url,
          status: data.status_code || 0,
          contentLength: fetchRaw.length,
          title: parsed.title,
          description: parsed.description,
          canonical: parsed.canonical,
          h1: parsed.h1,
          h2: parsed.h2,
          robots: "",
          jsonLd: parsed.jsonLd,
          hasSchema: parsed.jsonLd.length > 0,
          metaRobots: parsed.metaRobots,
          ogTags: parsed.ogTags,
          links: parsed.links,
          loadTime: data.render_ms || 0
        };
      } catch {
        const parsed = parseHtmlSignals(html);
        return {
          url: data.url || url,
          status: data.status_code || 0,
          contentLength: html.length,
          title: parsed.title,
          description: parsed.description,
          canonical: parsed.canonical,
          h1: parsed.h1,
          h2: parsed.h2,
          robots: "",
          jsonLd: parsed.jsonLd,
          hasSchema: parsed.jsonLd.length > 0,
          metaRobots: parsed.metaRobots,
          ogTags: parsed.ogTags,
          links: { internal: 0, external: 0 },
          loadTime: data.render_ms || 0
        };
      }
    } catch (e) {
      console.log(`     \u26A0\uFE0F  render_page.py failed: ${e instanceof Error ? e.message.slice(0, 100) : "unknown"}`);
    }
  }
  const nodeSignals = await nodeFetchSignals(url);
  if (nodeSignals) return nodeSignals;
  return basicFetchSignals(url);
}
function basicFetchSignals(url) {
  try {
    const result = spawnSync3("curl", ["-sI", "-L", url], {
      timeout: 1e4,
      encoding: "utf-8",
      maxBuffer: 1024 * 1024
    });
    const raw = (result.stdout || "").split("\n").slice(0, 20).join("\n");
    const statusMatch = raw.match(/HTTP\/[\d.]+ (\d+)/);
    const status = statusMatch ? parseInt(statusMatch[1], 10) : 0;
    return { url, status, contentLength: 0, title: "", description: "", canonical: "", h1: [], h2: [], robots: "", jsonLd: [], hasSchema: false, metaRobots: "", ogTags: {}, links: { internal: 0, external: 0 }, loadTime: 0 };
  } catch {
    return { url: url.replace(/^https?:\/\//, ""), status: 0, contentLength: 0, title: "", description: "", canonical: "", h1: [], h2: [], robots: "", jsonLd: [], hasSchema: false, metaRobots: "", ogTags: {}, links: { internal: 0, external: 0 }, loadTime: 0, error: "Could not reach URL" };
  }
}
function runPSI(url) {
  try {
    const scriptPath = resolvePythonScript("pagespeed_check.py");
    if (!fs26.existsSync(scriptPath)) return null;
    const apiKey = process.env.PAGESPEED_API_KEY || process.env.GOOGLE_API_KEY;
    const args = [url, "--psi-only", "--strategy", "mobile"];
    if (apiKey) args.push("--api-key", apiKey);
    const raw = runPy(scriptPath, [...args, "--json"], 12e4);
    if (!raw) return null;
    const data = JSON.parse(raw);
    const psi = data?.psi?.mobile;
    if (!psi) return null;
    const lab = psi.lab_metrics || {};
    const msToS = (v) => typeof v === "number" ? Math.round(v / 1e3 * 10) / 10 : 0;
    const perf = psi.lighthouse_scores?.performance;
    return {
      score: typeof perf === "number" ? Math.round(perf) : 0,
      lcp: msToS(lab["largest-contentful-paint"]?.value),
      inp: Math.round(lab["interaction-to-next-paint"]?.value ?? 0),
      cls: lab["cumulative-layout-shift"]?.value ?? 0,
      fcp: msToS(lab["first-contentful-paint"]?.value),
      tbt: Math.round(lab["total-blocking-time"]?.value ?? 0)
    };
  } catch {
  }
  return null;
}
function checkGscIndexation(url) {
  try {
    const scriptPath = resolvePythonScript("gsc_inspect.py");
    if (!fs26.existsSync(scriptPath)) return null;
    const siteUrl = process.env.GSC_SITE_URL;
    const args = [url];
    if (siteUrl) args.push("--site-url", siteUrl);
    const raw = runPy(scriptPath, args, 3e4);
    if (!raw) return null;
    const lines = raw.split("\n");
    const indexed = lines.some((l) => l.toLowerCase().includes("indexed") || l.toLowerCase().includes("submitted"));
    const crawlMatch = raw.match(/last.?crawl.*?(\d{4}-\d{2}-\d{2})/i);
    return { indexed, url, lastCrawled: crawlMatch?.[1] };
  } catch {
    return null;
  }
}
function autoGenerateSchema(url, signals) {
  try {
    const scriptPath = resolvePythonScript("schema_generate.py");
    if (!fs26.existsSync(scriptPath)) return null;
    const raw = runPy(scriptPath, [url], 3e4);
    if (!raw) return null;
    const jsonMatch = raw.match(/\{[\s\S]*"@type"[\s\S]*\}/);
    if (!jsonMatch) return null;
    const parsed = JSON.parse(jsonMatch[0]);
    return { type: parsed["@type"] || "WebPage", jsonLd: JSON.stringify(parsed) };
  } catch {
    return null;
  }
}
function buildSignalsOnlyReport(url, signals, psi) {
  const titleScore = signals.title && signals.title.length >= 30 && signals.title.length <= 60 ? 90 : signals.title ? 60 : 0;
  const descScore = signals.description && signals.description.length >= 120 && signals.description.length <= 160 ? 90 : signals.description ? 60 : 0;
  const h1Score = signals.h1.length === 1 ? 100 : signals.h1.length === 0 ? 0 : 50;
  const canonicalScore = signals.canonical ? 100 : 0;
  const schemaScore = signals.hasSchema ? 80 : 0;
  const h2Score = signals.h2.length >= 2 ? 90 : signals.h2.length >= 1 ? 60 : 30;
  const psiScore = psi ? psi.score : 0;
  const overallScore = Math.round((titleScore + descScore + h1Score + canonicalScore + schemaScore + h2Score + (psi ? psiScore : 50)) / 7);
  const severitySignals = [];
  if (!signals.title) severitySignals.push({ id: "missing-title", label: "Missing <title> tag", severity: "high", detail: "Every page needs a unique, descriptive title tag" });
  if (!signals.description) severitySignals.push({ id: "missing-description", label: "Missing meta description", severity: "high", detail: "Meta descriptions drive CTR from search results" });
  if (signals.h1.length === 0) severitySignals.push({ id: "missing-h1", label: "Missing H1 heading", severity: "high", detail: "Each page needs exactly one H1" });
  if (signals.h1.length > 1) severitySignals.push({ id: "multiple-h1", label: `${signals.h1.length} H1 tags found`, severity: "medium", detail: "Best practice is exactly one H1 per page" });
  if (!signals.canonical) severitySignals.push({ id: "missing-canonical", label: "Missing canonical URL", severity: "medium", detail: "Canonical prevents duplicate content issues" });
  if (signals.h2.length === 0) severitySignals.push({ id: "no-h2", label: "No H2 headings", severity: "medium", detail: "H2s provide content structure and keyword signals" });
  if (psi && psi.score < 50) severitySignals.push({ id: "poor-perf", label: `Low PSI score: ${psi.score}/100`, severity: "high", detail: `LCP: ${psi.lcp.toFixed(1)}s, CLS: ${psi.cls.toFixed(2)}` });
  if (psi && psi.lcp > 2.5) severitySignals.push({ id: "lcp-issue", label: `High LCP: ${psi.lcp.toFixed(1)}s`, severity: "high", detail: "LCP should be under 2.5 seconds" });
  if (psi && psi.cls > 0.1) severitySignals.push({ id: "cls-issue", label: `High CLS: ${psi.cls.toFixed(2)}`, severity: "high", detail: "CLS should be under 0.1" });
  if (signals.links.internal === 0 && signals.links.external === 0) severitySignals.push({ id: "no-links", label: "No links detected", severity: "low", detail: "Page may have no outbound links" });
  const high = severitySignals.filter((s) => s.severity === "high").length;
  const medium = severitySignals.filter((s) => s.severity === "medium").length;
  const low = severitySignals.filter((s) => s.severity === "low").length;
  return `## SEO Audit Report \u2014 ${url}

**Health Score: ${overallScore}/100** ${overallScore >= 70 ? "\u2705" : overallScore >= 40 ? "\u26A0\uFE0F" : "\u274C"}

### Score Breakdown
| Category | Score | Status |
|----------|-------|--------|
| Title tag | ${titleScore}/100 | ${titleScore >= 80 ? "\u2705" : "\u26A0\uFE0F"} |
| Meta description | ${descScore}/100 | ${descScore >= 80 ? "\u2705" : "\u26A0\uFE0F"} |
| H1 heading | ${h1Score}/100 | ${h1Score >= 80 ? "\u2705" : "\u26A0\uFE0F"} |
| Canonical URL | ${canonicalScore}/100 | ${canonicalScore >= 80 ? "\u2705" : "\u26A0\uFE0F"} |
| Schema.org | ${schemaScore}/100 | ${schemaScore >= 80 ? "\u2705" : schemaScore > 0 ? "\u26A0\uFE0F" : "\u274C"} |
| Heading structure | ${h2Score}/100 | ${h2Score >= 80 ? "\u2705" : "\u26A0\uFE0F"} |
| Performance | ${psi ? `${psiScore}/100` : "N/A"} | ${psi && psiScore >= 70 ? "\u2705" : psi ? "\u26A0\uFE0F" : "\u2014"} |

### Issues Found (${severitySignals.length})
${severitySignals.map((s) => `- [${s.severity.toUpperCase()}] ${s.label}: ${s.detail}`).join("\n") || "(none detected)"}

### Raw Signals
| Signal | Value |
|--------|-------|
| HTTP Status | ${signals.status} |
| Title | ${signals.title || "(missing)"} |
| Description | ${(signals.description || "(missing)").slice(0, 160)} |
| Canonical | ${signals.canonical || "(missing)"} |
| Meta Robots | ${signals.metaRobots || "(not set)"} |
| H1 count | ${signals.h1.length} |
| H2 count | ${signals.h2.length} |
| Schema.org | ${signals.hasSchema ? "\u2705 Present" : "\u274C Not found"} |
| Internal links | ${signals.links.internal} |
| External links | ${signals.links.external} |
| Content length | ${(signals.contentLength / 1024).toFixed(1)} KB |
| Load time | ${signals.loadTime}ms |

### H1 Headings
${signals.h1.length ? signals.h1.map((h) => `- ${h}`).join("\n") : "(none)"}

### H2 Headings
${signals.h2.length ? signals.h2.slice(0, 20).map((h) => `- ${h}`).join("\n") : "(none)"}

### Schema.org Types
${signals.jsonLd.length ? signals.jsonLd.map((j, i) => `- Schema #${i + 1}: \`${j.slice(0, 200)}\``).join("\n") : "(none)"}

### OG Tags
${Object.keys(signals.ogTags).length ? Object.entries(signals.ogTags).map(([k, v]) => `- ${k}: ${v}`).join("\n") : "(none)"}

---
*Set GEMINI_API_KEY, OPENROUTER_API_KEY, or ANTHROPIC_API_KEY for AI-powered analysis with actionable recommendations.*`;
}
async function auditUrl(url) {
  const changes = [];
  console.log(`
  \u{1F310} Auditing: ${url}`);
  console.log("     \u{1F4E1} Fetching page signals...");
  let signals;
  try {
    signals = await fetchPageSignals(url);
    changes.push(`Fetched ${url} (HTTP ${signals.status})`);
  } catch (e) {
    signals = { url, status: 0, contentLength: 0, title: "", description: "", canonical: "", h1: [], h2: [], robots: "", jsonLd: [], hasSchema: false, metaRobots: "", ogTags: {}, links: { internal: 0, external: 0 }, loadTime: 0, error: e instanceof Error ? e.message : "Fetch failed" };
    changes.push(`Fetch failed: ${signals.error}`);
  }
  console.log("     \u26A1 Running PageSpeed...");
  const psi = runPSI(url);
  if (psi) {
    changes.push(`PSI score: ${psi.score}/100 (LCP: ${psi.lcp.toFixed(1)}s, CLS: ${psi.cls.toFixed(2)})`);
  } else {
    console.log("     \u26A0\uFE0F  PageSpeed unavailable (no API key?)");
  }
  const gscStatus = checkGscIndexation(url);
  if (gscStatus) {
    changes.push(`GSC indexation: ${gscStatus.indexed ? "\u2705 Indexed" : "\u274C Not indexed"}`);
  }
  let autoSchema = null;
  if (!signals.hasSchema) {
    autoSchema = autoGenerateSchema(url, signals);
    if (autoSchema) {
      changes.push(`Auto-generated schema: ${autoSchema.type}`);
    }
  }
  let backlinksResult = null;
  try {
    backlinksResult = BacklinkAnalyzer.analyze(url, { includeBing: true, includeMoz: false, includeCommonCrawl: true, limit: 50 });
    if (backlinksResult.totalBacklinks > 0) {
      changes.push(`Backlinks: ${backlinksResult.totalBacklinks} from ${backlinksResult.referringDomains} domains`);
    }
  } catch {
  }
  let report = "";
  let data = null;
  try {
    const available = (await Promise.resolve().then(() => (init_providers(), providers_exports))).detectAll;
    const all = await available();
    const anyAuthed = all.some((a) => a.authed);
    if (!anyAuthed) {
      console.log("     \u26A0\uFE0F  No AI provider available \u2014 showing raw signals only");
      report = `## SEO Audit Report \u2014 ${url}

**HTTP Status:** ${signals.status}
**Title:** ${signals.title || "(missing)"}
**Description:** ${signals.description || "(missing)"}
**Canonical:** ${signals.canonical || "(missing)"}
**H1 count:** ${signals.h1.length}
**H2 count:** ${signals.h2.length}
**Schema.org:** ${signals.hasSchema ? "\u2705 Found" : "\u274C Not found"}
**Meta Robots:** ${signals.metaRobots || "(not set)"}
**Internal links:** ${signals.links.internal}
**External links:** ${signals.links.external}
` + (psi ? `**PSI Score:** ${psi.score}/100 (LCP: ${psi.lcp.toFixed(1)}s, CLS: ${psi.cls.toFixed(2)})
` : "") + `
---
*Set GEMINI_API_KEY or ANTHROPIC_API_KEY for AI-powered analysis.*
`;
    } else {
      console.log("     \u{1F916} AI analysis...");
      try {
        const provider = await (await Promise.resolve().then(() => (init_providers(), providers_exports))).selectProvider();
        const result = await provider.chat({
          tier: "synthesis",
          systemPrompt: SYSTEM_PROMPT,
          messages: [
            { role: "user", content: `Audit this page. Signals:

\`\`\`json
${JSON.stringify({
              url: signals.url,
              status: signals.status,
              title: signals.title || "(missing)",
              description: signals.description || "(missing)",
              canonical: signals.canonical || "(missing)",
              h1Count: signals.h1.length,
              h2Count: signals.h2.length,
              hasSchema: signals.hasSchema || !!autoSchema,
              autoSchemaType: autoSchema?.type || null,
              jsonLdTypes: signals.jsonLd.length,
              metaRobots: signals.metaRobots || "(not set)",
              internalLinks: signals.links.internal,
              externalLinks: signals.links.external,
              h1: signals.h1,
              h2: signals.h2,
              gscIndexed: gscStatus?.indexed ?? null,
              gscLastCrawled: gscStatus?.lastCrawled ?? null,
              backlinks: backlinksResult ? {
                total: backlinksResult.totalBacklinks,
                referringDomains: backlinksResult.referringDomains,
                dofollowRatio: backlinksResult.dofollowRatio
              } : null,
              performance: psi ? { score: psi.score, lcp: psi.lcp, cls: psi.cls } : null
            }, null, 2)}
\`\`\`` }
          ]
        });
        if (result?.text) {
          const extracted = extractDataBlock(result.text);
          report = extracted.body;
          if (extracted.data && isTechnicalData(extracted.data)) {
            data = extracted.data;
          }
          changes.push("AI audit analysis complete");
        } else {
          report = buildSignalsOnlyReport(url, signals, psi);
        }
      } catch (e) {
        console.log(`     \u26A0\uFE0F  AI provider failed \u2014 showing raw signals`);
        report = buildSignalsOnlyReport(url, signals, psi);
      }
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    report = `## Technical SEO Audit \u2014 ${url}

**Error:** AI analysis failed \u2014 ${msg}

### Raw Signals
\`\`\`json
${JSON.stringify(signals, null, 2)}
\`\`\``;
    changes.push(`AI analysis failed: ${msg}`);
  }
  appendLog({ type: "run", summary: `URL audit: ${url}`, detail: `${changes.length} data points`, changeCount: changes.length });
  writeBrain({ lastRun: { timestamp: (/* @__PURE__ */ new Date()).toISOString(), duration: 0, postsProcessed: 1, errors: report.includes("Error") ? 1 : 0, totalChanges: changes.length } });
  if (signals.url) {
    try {
      const { computeAuditScore: computeAuditScore2, computeSeveritySignals: computeSeveritySignals2, recordSignal: recordSignal2, initBrain: initBrain2, recordAuditRun: recordAuditRun2 } = await Promise.resolve().then(() => (init_brain_manager(), brain_manager_exports));
      initBrain2();
      const computedSignals = computeSeveritySignals2(signals, psi);
      const score = computeAuditScore2(signals, psi);
      for (const s of computedSignals) {
        recordSignal2(url, s.id, s.label, s.severity, s.detail);
      }
      recordAuditRun2(url, report, score, computedSignals.length);
    } catch {
    }
  }
  return { url, signals, performance: psi, report, data, changes };
}
var SYSTEM_PROMPT;
var init_url_auditor = __esm({
  "lib/url-auditor.ts"() {
    "use strict";
    init_structured_output();
    init_brain();
    init_backlinks();
    SYSTEM_PROMPT = `You are a Technical SEO Auditor. Given page signals from a URL, produce an SEO audit in Markdown with exactly these sections:

1. Executive summary \u2014 3-5 bullets with [high]/[medium]/[low]/[info] severity tags
2. Indexability \u2014 robots meta, canonical, noindex/nofollow, sitemap, hreflang
3. Performance signals \u2014 what's visible from HTML (preloads, async/defer, image weight)
4. Security & delivery \u2014 HTTPS, HSTS, mixed content
5. Structured data \u2014 JSON-LD types, validation issues
6. Crawl & navigation \u2014 internal link density, orphan risk
7. Action plan \u2014 5 numbered actions with effort (S/M/L) + impact (S/M/L)

After the action plan, append a fenced code block tagged \`data\` containing JSON:
\`\`\`data
{ "kind": "technical-audit", "v": 1, "url": "<url>", "scores": { "crawl": 0-100, "index": 0-100, "mobile": 0-100, "performance": 0-100, "schema": 0-100 }, "severity_counts": { "high": N, "medium": N, "low": N, "info": N }, "signals": [{ "id": "kebab-case", "label": "Short label", "severity": "high|medium|low|info", "detail": "One sentence" }] }
\`\`\``;
  }
});

// lib/degradation.ts
function envExists(key) {
  return !!process.env[key];
}
function mcpAvailable(name) {
  return true;
}
function checkIntegration(id) {
  const check = CHECKS[id];
  if (!check) {
    return { id, name: id, available: false, reason: `Unknown integration: ${id}` };
  }
  return check.check();
}
function checkAllIntegrations() {
  return Object.keys(CHECKS).map((id) => checkIntegration(id));
}
function logIntegrationStatus() {
  const all = checkAllIntegrations();
  const available = all.filter((s) => s.available);
  const missing = all.filter((s) => !s.available);
  console.log("\n   \u{1F4E1} Integrations:");
  for (const s of available) {
    console.log(`      \u2705 ${s.name}`);
  }
  for (const s of missing) {
    console.log(`      \u23ED  ${s.name} \u2014 ${s.reason || "not configured"}`);
  }
  if (missing.length > 0) {
    console.log("\n   Steps requiring missing integrations will be skipped.");
  }
}
function requireIntegration(id) {
  const status = checkIntegration(id);
  if (!status.available) {
    throw new SkipStepError(status.reason || `${status.name} not available`);
  }
}
var CHECKS, SkipStepError;
var init_degradation = __esm({
  "lib/degradation.ts"() {
    "use strict";
    CHECKS = {
      gemini: {
        name: "Gemini AI (Google)",
        check: () => ({
          id: "gemini",
          name: "Gemini AI (Google)",
          available: envExists("GEMINI_API_KEY"),
          reason: envExists("GEMINI_API_KEY") ? void 0 : "GEMINI_API_KEY not set"
        })
      },
      openrouter: {
        name: "OpenRouter (300+ models)",
        check: () => ({
          id: "openrouter",
          name: "OpenRouter (300+ models)",
          available: envExists("OPENROUTER_API_KEY"),
          reason: envExists("OPENROUTER_API_KEY") ? void 0 : "OPENROUTER_API_KEY not set"
        })
      },
      anthropic: {
        name: "Anthropic Claude",
        check: () => ({
          id: "anthropic",
          name: "Anthropic Claude",
          available: envExists("ANTHROPIC_API_KEY"),
          reason: envExists("ANTHROPIC_API_KEY") ? void 0 : "ANTHROPIC_API_KEY not set"
        })
      },
      neuronwriter: {
        name: "NeuronWriter NLP",
        check: () => ({
          id: "neuronwriter",
          name: "NeuronWriter NLP",
          available: envExists("NEURONWRITER_API_KEY") && envExists("NEURONWRITER_PROJECT_ID"),
          reason: !envExists("NEURONWRITER_API_KEY") ? "NEURONWRITER_API_KEY not set" : !envExists("NEURONWRITER_PROJECT_ID") ? "NEURONWRITER_PROJECT_ID not set" : void 0
        })
      },
      pexels: {
        name: "Pexels Images",
        check: () => ({
          id: "pexels",
          name: "Pexels Images",
          available: envExists("PEXELS_API_KEY"),
          reason: envExists("PEXELS_API_KEY") ? void 0 : "PEXELS_API_KEY not set"
        })
      },
      unsplash: {
        name: "Unsplash Images",
        check: () => ({
          id: "unsplash",
          name: "Unsplash Images",
          available: envExists("UNSPLASH_API_KEY"),
          reason: envExists("UNSPLASH_API_KEY") ? void 0 : "UNSPLASH_API_KEY not set"
        })
      },
      semrush: {
        name: "SEMrush Keywords",
        check: () => ({
          id: "semrush",
          name: "SEMrush Keywords",
          available: envExists("SEMRUSH_API_KEY"),
          reason: envExists("SEMRUSH_API_KEY") ? void 0 : "SEMRUSH_API_KEY not set"
        })
      },
      ahrefs: {
        name: "Ahrefs Keywords",
        check: () => ({
          id: "ahrefs",
          name: "Ahrefs Keywords",
          available: envExists("AHREFS_API_KEY"),
          reason: envExists("AHREFS_API_KEY") ? void 0 : "AHREFS_API_KEY not set"
        })
      },
      ubersuggest: {
        name: "Ubersuggest Keywords (MCP)",
        check: () => ({
          id: "ubersuggest",
          name: "Ubersuggest Keywords (MCP)",
          available: mcpAvailable("ubersuggest"),
          reason: void 0
        })
      },
      "gsc-live": {
        name: "Google Search Console (live)",
        check: () => ({
          id: "gsc-live",
          name: "Google Search Console (live)",
          available: envExists("GOOGLE_APPLICATION_CREDENTIALS") || envExists("GSC_SITE_URL"),
          reason: !envExists("GOOGLE_APPLICATION_CREDENTIALS") && !envExists("GSC_SITE_URL") ? "No GSC credentials. Set GOOGLE_APPLICATION_CREDENTIALS or GSC_SITE_URL" : void 0
        })
      },
      "gsc-csv": {
        name: "Google Search Console (CSV fallback)",
        check: () => {
          const cfg = process.env.GSC_PAGES_CSV || "";
          return {
            id: "gsc-csv",
            name: "Google Search Console (CSV fallback)",
            available: !!cfg || !!process.env.SEOFLOW_GSC_PAGES_CSV,
            reason: void 0
          };
        }
      },
      "citations-probe": {
        name: "AI Citation Probe",
        check: () => ({
          id: "citations-probe",
          name: "AI Citation Probe",
          available: envExists("OPENROUTER_API_KEY") || envExists("GEMINI_API_KEY"),
          reason: !envExists("OPENROUTER_API_KEY") && !envExists("GEMINI_API_KEY") ? "No AI key \u2014 set OPENROUTER_API_KEY or GEMINI_API_KEY" : void 0
        })
      }
    };
    SkipStepError = class extends Error {
      constructor(reason) {
        super(reason);
        this.name = "SkipStepError";
      }
    };
  }
});

// lib/cluster.ts
var cluster_exports = {};
__export(cluster_exports, {
  analyzeSerpOverlap: () => analyzeSerpOverlap,
  classifyIntent: () => classifyIntent,
  clusterKeywords: () => clusterKeywords,
  designArchitecture: () => designArchitecture,
  expandKeywords: () => expandKeywords,
  generateClusterPlan: () => generateClusterPlan,
  saveClusterPlan: () => saveClusterPlan
});
function classifyIntent(keyword) {
  for (const [intent, pattern] of Object.entries(INTENT_PATTERNS)) {
    if (pattern.test(keyword)) {
      return intent;
    }
  }
  return "informational";
}
async function expandKeywords(seed) {
  const variants = [{ keyword: seed }];
  const modifiers = [
    "best",
    "how to",
    "vs",
    "for beginners",
    "tools",
    "examples",
    "guide",
    "template",
    "mistakes",
    "checklist",
    "pricing",
    "review",
    "alternative",
    "comparison",
    "free",
    "top"
  ];
  for (const modifier of modifiers) {
    variants.push({ keyword: `${modifier} ${seed}` });
    variants.push({ keyword: `${seed} ${modifier}` });
  }
  const questionWords = ["who", "what", "when", "where", "why", "how"];
  for (const question of questionWords) {
    variants.push({ keyword: `${question} ${seed}` });
  }
  const unique = /* @__PURE__ */ new Set();
  return variants.filter((v) => {
    const normalized = v.keyword.toLowerCase().trim();
    if (unique.has(normalized)) return false;
    unique.add(normalized);
    return classifyIntent(normalized) !== "navigational";
  });
}
async function analyzeSerpOverlap(keyword1, keyword2) {
  const similarity = calculateTextSimilarity(keyword1, keyword2);
  return Math.floor(similarity * 10);
}
function calculateTextSimilarity(str1, str2) {
  const set1 = new Set(str1.toLowerCase().split(/\s+/));
  const set2 = new Set(str2.toLowerCase().split(/\s+/));
  const intersection = [...set1].filter((x) => set2.has(x)).length;
  const union = (/* @__PURE__ */ new Set([...set1, ...set2])).size;
  return union === 0 ? 0 : intersection / union;
}
async function clusterKeywords(keywords) {
  const clusters = [];
  const used = /* @__PURE__ */ new Set();
  const byIntent = {};
  keywords.forEach((kw, idx) => {
    const intent = kw.intent || classifyIntent(kw.keyword);
    if (!byIntent[intent]) byIntent[intent] = [];
    byIntent[intent].push(idx);
  });
  for (const intentGroup of Object.values(byIntent)) {
    for (let i = 0; i < intentGroup.length; i++) {
      if (used.has(i)) continue;
      const cluster = {
        name: `Cluster ${clusters.length + 1}`,
        color: getRandomColor(),
        posts: []
      };
      const seedIdx = intentGroup[i];
      cluster.posts.push({
        title: keywords[seedIdx].keyword,
        keyword: keywords[seedIdx].keyword,
        template: "blog-post",
        wordCount: 1500,
        status: "planned"
      });
      used.add(seedIdx);
      for (let j = i + 1; j < intentGroup.length; j++) {
        if (used.has(j)) continue;
        const overlap = await analyzeSerpOverlap(
          keywords[seedIdx].keyword,
          keywords[intentGroup[j]].keyword
        );
        if (overlap >= 4) {
          cluster.posts.push({
            title: keywords[intentGroup[j]].keyword,
            keyword: keywords[intentGroup[j]].keyword,
            template: "blog-post",
            wordCount: 1200,
            status: "planned"
          });
          used.add(j);
        }
      }
      if (cluster.posts.length > 0) {
        clusters.push(cluster);
      }
    }
  }
  return clusters;
}
function designArchitecture(clusters) {
  const allPosts = clusters.flatMap((c) => c.posts);
  const pillar = allPosts.reduce((best, post) => {
    if (!best || post.keyword.length > best.keyword.length) {
      return post;
    }
    return best;
  }, allPosts[0]);
  const plan = {
    pillar: { ...pillar, template: "ultimate-guide", wordCount: 3e3, status: "planned" },
    clusters: clusters.map((c) => ({
      ...c,
      posts: c.posts.filter((p) => p.keyword !== pillar.keyword)
      // Remove pillar from clusters
    })).filter((c) => c.posts.length > 0),
    // Remove empty clusters
    links: [],
    meta: {
      totalPosts: 1 + clusters.reduce((sum, c) => sum + c.posts.length, 0),
      totalClusters: clusters.length,
      totalLinks: 0,
      estimatedWords: 3e3 + clusters.reduce((sum, c) => sum + c.posts.reduce((s, p) => s + p.wordCount, 0), 0)
    }
  };
  plan.clusters.forEach((cluster) => {
    cluster.posts.forEach((post) => {
      plan.links.push({
        from: post.title,
        to: plan.pillar.title,
        type: "mandatory",
        anchor: plan.pillar.keyword
      });
      plan.links.push({
        from: plan.pillar.title,
        to: post.title,
        type: "mandatory",
        anchor: post.keyword
      });
    });
  });
  plan.clusters.forEach((cluster) => {
    for (let i = 0; i < cluster.posts.length; i++) {
      for (let j = i + 1; j < cluster.posts.length; j++) {
        plan.links.push({
          from: cluster.posts[i].title,
          to: cluster.posts[j].title,
          type: "recommended",
          anchor: cluster.posts[j].keyword
        });
        plan.links.push({
          from: cluster.posts[j].title,
          to: cluster.posts[i].title,
          type: "recommended",
          anchor: cluster.posts[i].keyword
        });
      }
    }
  });
  plan.meta.totalLinks = plan.links.length;
  return plan;
}
function getRandomColor() {
  const colors = [
    "#3B82F6",
    "#EF4444",
    "#10B981",
    "#F59E0B",
    "#8B5CF6",
    "#EC4899",
    "#06B6D4",
    "#F97316"
  ];
  return colors[Math.floor(Math.random() * colors.length)];
}
async function generateClusterPlan(seedKeyword) {
  console.log(`\u{1F50D} Expanding seed keyword: "${seedKeyword}"`);
  const keywords = await expandKeywords(seedKeyword);
  console.log(`\u2705 Found ${keywords.length} keyword variants`);
  console.log(`\u{1F50D} Clustering keywords...`);
  const clusters = await clusterKeywords(keywords);
  console.log(`\u2705 Created ${clusters.length} clusters`);
  console.log(`\u{1F50D} Designing hub-and-spoke architecture...`);
  const plan = designArchitecture(clusters);
  console.log(`\u2705 Cluster plan complete: ${plan.meta.totalPosts} posts, ${plan.meta.totalClusters} clusters`);
  return plan;
}
function saveClusterPlan(plan, dir) {
  const fs38 = __require("fs");
  const path39 = __require("path");
  if (!fs38.existsSync(dir)) {
    fs38.mkdirSync(dir, { recursive: true });
  }
  const jsonPath = path39.join(dir, "cluster-plan.json");
  fs38.writeFileSync(jsonPath, JSON.stringify(plan, null, 2));
  const mdPath = path39.join(dir, "cluster-plan.md");
  fs38.writeFileSync(mdPath, clusterPlanToMarkdown(plan));
  console.log(`\u2705 Cluster plan saved to ${dir}`);
}
function clusterPlanToMarkdown(plan) {
  let md = `# Cluster Plan: ${plan.pillar.keyword}

`;
  md += `## Pillar Page
`;
  md += `- **Title**: ${plan.pillar.title}
`;
  md += `- **Keyword**: ${plan.pillar.keyword}
`;
  md += `- **Template**: ${plan.pillar.template}
`;
  md += `- **Word Count**: ${plan.pillar.wordCount} words

`;
  plan.clusters.forEach((cluster) => {
    md += `## Cluster: ${cluster.name} (${cluster.color})
`;
    cluster.posts.forEach((post) => {
      md += `- **${post.title}** (${post.template}, ${post.wordCount} words)
`;
    });
    md += `
`;
  });
  md += `## Meta Data
`;
  md += `- Total Posts: ${plan.meta.totalPosts}
`;
  md += `- Total Clusters: ${plan.meta.totalClusters}
`;
  md += `- Total Links: ${plan.meta.totalLinks}
`;
  md += `- Estimated Words: ${plan.meta.estimatedWords.toLocaleString()}
`;
  return md;
}
var INTENT_PATTERNS;
var init_cluster = __esm({
  "lib/cluster.ts"() {
    "use strict";
    INTENT_PATTERNS = {
      informational: /how|what|why|guide|tutorial|learn|explain|definition/i,
      commercial: /best|top|review|comparison|vs|alternative|ranked/i,
      transactional: /buy|price|discount|coupon|order|sign up|purchase/i,
      navigational: /login|dashboard|support|contact us|about us/i
    };
  }
});

// lib/content-brief.ts
var content_brief_exports = {};
__export(content_brief_exports, {
  analyzeCompetitors: () => analyzeCompetitors,
  generateContentBrief: () => generateContentBrief,
  generateEEATRequirements: () => generateEEATRequirements,
  generateInternalLinks: () => generateInternalLinks,
  generateMetaTags: () => generateMetaTags,
  generateOutline: () => generateOutline,
  generateUniqueAngle: () => generateUniqueAngle,
  identifyContentGaps: () => identifyContentGaps,
  saveContentBrief: () => saveContentBrief
});
async function analyzeCompetitors(keyword) {
  const competitors = [
    {
      url: "https://example.com/best-product",
      title: `The Best ${keyword} in 2024 - Top 10 Reviews`,
      h2Sections: [
        "Introduction",
        "How We Tested",
        "Top 10 Products",
        "Buying Guide",
        "FAQ",
        "Conclusion"
      ],
      estimatedWords: 2800,
      score: 32,
      mainGap: "Missing price comparison table"
    },
    {
      url: "https://example.org/product-review",
      title: `${keyword} Review - Is It Worth Buying?`,
      h2Sections: [
        "Overview",
        "Features",
        "Pros and Cons",
        "Performance",
        "Pricing",
        "Conclusion"
      ],
      estimatedWords: 1800,
      score: 28,
      mainGap: "Shallow feature comparison"
    },
    {
      url: "https://test.com/product-guide",
      title: `Complete Guide to ${keyword} - Everything You Need to Know`,
      h2Sections: [
        "What Is It?",
        "Key Features",
        "How to Use",
        "Tips and Tricks",
        "FAQ"
      ],
      estimatedWords: 2200,
      score: 30,
      mainGap: "Missing real-world use cases"
    }
  ];
  return competitors;
}
function identifyContentGaps(competitors) {
  const gaps = [];
  const allSections = /* @__PURE__ */ new Set();
  competitors.forEach((comp) => {
    comp.h2Sections.forEach((section) => allSections.add(section.toLowerCase()));
  });
  const expectedSections = ["introduction", "how we tested", "buying guide", "faq", "conclusion"];
  expectedSections.forEach((section) => {
    if (!allSections.has(section.toLowerCase())) {
      gaps.push({
        type: "topic",
        description: `Missing "${section}" section`,
        impact: 8,
        effort: 2,
        priority: 4
      });
    }
  });
  competitors.forEach((comp) => {
    const sectionCount = comp.h2Sections.length;
    if (sectionCount < 6) {
      gaps.push({
        type: "depth",
        description: `${comp.title} has shallow section coverage (only ${sectionCount} H2 sections)`,
        impact: 6,
        effort: 3,
        priority: 2
      });
    }
  });
  competitors.forEach((comp) => {
    if (!comp.h2Sections.some((s) => s.toLowerCase().includes("faq") || s.toLowerCase().includes("questions"))) {
      gaps.push({
        type: "quality",
        description: `${comp.title} missing FAQ section with common questions`,
        impact: 7,
        effort: 2,
        priority: 3.5
      });
    }
  });
  return gaps.sort((a, b) => b.priority - a.priority);
}
function generateOutline(keyword, competitors, gaps) {
  const outline = [];
  outline.push({
    heading: "Introduction",
    wordCount: 200,
    format: "paragraph",
    keywordGuidance: "Use primary keyword in first 100 words",
    featuredSnippetTarget: false
  });
  outline.push({
    heading: "How We Selected and Tested",
    wordCount: 300,
    format: "paragraph",
    keywordGuidance: 'Use secondary keywords: "how to choose", "testing methodology"',
    featuredSnippetTarget: true
  });
  const competitorSections = /* @__PURE__ */ new Set();
  competitors.forEach((comp) => {
    comp.h2Sections.forEach((section) => {
      if (!["introduction", "conclusion", "faq"].includes(section.toLowerCase())) {
        competitorSections.add(section);
      }
    });
  });
  competitorSections.forEach((section) => {
    outline.push({
      heading: section,
      wordCount: 400,
      format: "paragraph",
      keywordGuidance: `Use relevant secondary keywords for this section`,
      featuredSnippetTarget: false
    });
  });
  gaps.forEach((gap) => {
    if (gap.type === "topic") {
      const sectionName = gap.description.replace('Missing "', "").replace('" section', "");
      outline.push({
        heading: sectionName.charAt(0).toUpperCase() + sectionName.slice(1),
        wordCount: 300,
        format: "paragraph",
        keywordGuidance: `Focus on addressing this gap: ${gap.description}`,
        featuredSnippetTarget: true
      });
    }
  });
  outline.push({
    heading: "Frequently Asked Questions",
    wordCount: 400,
    format: "faq",
    keywordGuidance: "Use long-tail question keywords",
    featuredSnippetTarget: true
  });
  outline.push({
    heading: "Conclusion",
    wordCount: 200,
    format: "paragraph",
    keywordGuidance: "Include primary keyword and clear recommendation",
    featuredSnippetTarget: false
  });
  return outline;
}
function generateMetaTags(keyword) {
  const title = `${keyword.charAt(0).toUpperCase() + keyword.slice(1)} - Expert Reviews and Buying Guide`;
  const description = `Complete guide to ${keyword}. Expert reviews, buying tips, and comparisons to help you make the best choice in 2024.`;
  let finalTitle = title;
  if (finalTitle.length > 60) {
    finalTitle = title.slice(0, 57) + "...";
  }
  let finalDescription = description;
  if (finalDescription.length > 150) {
    finalDescription = description.slice(0, 147) + "...";
  }
  return {
    title: finalTitle,
    description: finalDescription
  };
}
function generateUniqueAngle(keyword, competitors) {
  return `Our unique angle combines real-world testing with data-driven analysis, focusing on ${keyword} that offer the best value for money. We include side-by-side comparisons of key features and highlight hidden benefits that other reviews miss.`;
}
function generateEEATRequirements(keyword) {
  return [
    "Include author bio with relevant expertise in the field",
    "Cite specific sources for any claims or statistics",
    "Add last updated date to ensure content freshness",
    "Include real-world examples and case studies",
    "Add clear disclosure statements if applicable"
  ];
}
function generateInternalLinks(keyword) {
  return [
    { anchor: "related products", url: "/related-products" },
    { anchor: "buying guide", url: "/buying-guide" },
    { anchor: "best practices", url: "/best-practices" },
    { anchor: "beginner tips", url: "/beginner-tips" }
  ];
}
async function generateContentBrief(keyword) {
  console.log(`\u{1F50D} Analyzing competitors for "${keyword}"...`);
  const competitors = await analyzeCompetitors(keyword);
  console.log(`\u{1F50D} Identifying content gaps...`);
  const gaps = identifyContentGaps(competitors);
  console.log(`\u{1F50D} Generating outline...`);
  const outline = generateOutline(keyword, competitors, gaps);
  const totalWordCount = outline.reduce((sum, section) => sum + section.wordCount, 0);
  const brief = {
    primaryKeyword: keyword,
    searchIntent: "commercial",
    // Default for product reviews
    targetAudience: "Buyers researching " + keyword + " who want to compare options and make informed decisions",
    competitors,
    contentGaps: gaps,
    outline,
    targetWordCount: totalWordCount,
    recommendedMeta: generateMetaTags(keyword),
    uniqueAngle: generateUniqueAngle(keyword, competitors),
    eeatRequirements: generateEEATRequirements(keyword),
    internalLinking: generateInternalLinks(keyword)
  };
  console.log(`\u2705 Content brief generated: ${totalWordCount} words, ${outline.length} sections`);
  return brief;
}
function saveContentBrief(brief, dir = "content-briefs") {
  const fs38 = __require("fs");
  const path39 = __require("path");
  if (!fs38.existsSync(dir)) {
    fs38.mkdirSync(dir, { recursive: true });
  }
  const slug = brief.primaryKeyword.toLowerCase().replace(/\s+/g, "-");
  const mdPath = path39.join(dir, `${slug}-brief.md`);
  fs38.writeFileSync(mdPath, contentBriefToMarkdown(brief));
  const jsonPath = path39.join(dir, `${slug}-brief.json`);
  fs38.writeFileSync(jsonPath, JSON.stringify(brief, null, 2));
  console.log(`\u2705 Content brief saved to ${dir}`);
}
function contentBriefToMarkdown(brief) {
  let md = `# Content Brief: ${brief.primaryKeyword}

`;
  md += `## Search Intent
${brief.targetAudience}

`;
  md += `## Competitor Analysis
`;
  md += `| # | URL | Key H2 Sections | Est. Words | Score | Main Gap |
`;
  md += `|---|-----|-----------------|------------|-------|----------|
`;
  brief.competitors.forEach((comp, idx) => {
    md += `| ${idx + 1} | ${comp.url} | ${comp.h2Sections.slice(0, 3).join(", ")}${comp.h2Sections.length > 3 ? ", ..." : ""} | ${comp.estimatedWords} | ${comp.score}/40 | ${comp.mainGap} |
`;
  });
  md += `
`;
  md += `## Content Gaps and Opportunities
`;
  brief.contentGaps.forEach((gap) => {
    md += `- **${gap.type} gap**: ${gap.description} (Impact: ${gap.impact}/10, Effort: ${gap.effort}/10, Priority: ${gap.priority.toFixed(1)})
`;
  });
  md += `
`;
  md += `## Winning Outline

`;
  md += `**H1**: ${brief.primaryKeyword.charAt(0).toUpperCase() + brief.primaryKeyword.slice(1)}
`;
  md += `**URL Slug**: /${brief.primaryKeyword.toLowerCase().replace(/\s+/g, "-")}
`;
  md += `**Target Word Count**: ~${brief.targetWordCount} words

`;
  brief.outline.forEach((section) => {
    md += `### ${section.heading}
`;
    md += `- **Word count**: ${section.wordCount} words
`;
    md += `- **Format**: ${section.format}
`;
    md += `- **Keyword guidance**: ${section.keywordGuidance}
`;
    if (section.featuredSnippetTarget) {
      md += `- **Featured Snippet target**: Yes
`;
    }
    md += `
`;
  });
  md += `## Recommended Meta Tags

`;
  md += `**Title**
${brief.recommendedMeta.title}

`;
  md += `**Meta Description**
${brief.recommendedMeta.description}

`;
  md += `## Unique Angle and Information Gain
${brief.uniqueAngle}

`;
  md += `## E-E-A-T Requirements
`;
  brief.eeatRequirements.forEach((req) => {
    md += `- ${req}
`;
  });
  md += `
`;
  md += `## Internal Linking Opportunities
`;
  brief.internalLinking.forEach((link) => {
    md += `- [${link.anchor}](${link.url})
`;
  });
  return md;
}
var init_content_brief = __esm({
  "lib/content-brief.ts"() {
    "use strict";
  }
});

// lib/citations/types.ts
var BRAND_LABELS, BRANDS;
var init_types2 = __esm({
  "lib/citations/types.ts"() {
    "use strict";
    BRAND_LABELS = {
      chatgpt: "ChatGPT",
      gemini: "Gemini",
      perplexity: "Perplexity"
    };
    BRANDS = ["chatgpt", "gemini", "perplexity"];
  }
});

// lib/citations/config.ts
import path26 from "node:path";
function estimateCostUsd(modelId, promptTokens, completionTokens) {
  const p = MODEL_PRICES.find((e) => modelId.includes(e.match)) ?? FALLBACK_PRICE;
  return promptTokens / 1e6 * p.prompt + completionTokens / 1e6 * p.completion;
}
function bareDomain(siteUrl) {
  return siteUrl.replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/+$/, "").toLowerCase();
}
function defaultTopicPack(siteUrl) {
  return SITE_TOPIC_PACKS[bareDomain(siteUrl)] ?? GENERIC_TOPIC_PACK;
}
function resolveCitationsConfig(cfg) {
  const d = DEFAULTS;
  const models = { ...d.models, ...cfg?.models ?? {} };
  return {
    enabled: cfg?.enabled ?? d.enabled,
    models,
    geminiDirectModel: cfg?.models?.geminiDirect ?? d.geminiDirectModel,
    freeOnly: cfg?.freeOnly ?? d.freeOnly,
    perRunCap: cfg?.perRunCap ?? d.perRunCap,
    maxAnswerTokens: cfg?.maxAnswerTokens ?? d.maxAnswerTokens,
    windowRuns: cfg?.windowRuns ?? d.windowRuns,
    detection: {
      includeAuthor: cfg?.detection?.includeAuthor ?? d.detection.includeAuthor,
      brandNameRequiresCapital: cfg?.detection?.brandNameRequiresCapital ?? d.detection.brandNameRequiresCapital,
      maxMatchesPerProbe: cfg?.detection?.maxMatchesPerProbe ?? d.detection.maxMatchesPerProbe
    },
    // Absent topics → per-site default pack (zero-config operation).
    topics: cfg?.topics && cfg.topics.length > 0 ? cfg.topics : defaultTopicPack(loadConfig().siteUrl)
  };
}
function getCitationsPaths() {
  const dataDir = path26.dirname(getAuditLogPath());
  const historyPath = loadConfig().citations?.historyPath ? path26.resolve(loadConfig().citations.historyPath) : path26.join(dataDir, "citations-history.json");
  return {
    historyPath,
    sovPath: path26.join(dataDir, "citations-sov.json")
  };
}
function routeForBrand(brand, resolved) {
  const hasOr = !!process.env.OPENROUTER_API_KEY;
  const hasGemini = !!process.env.GEMINI_API_KEY;
  if (resolved.freeOnly) {
    if (!hasOr) {
      return { provider: "none", modelId: FREE_MODELS[brand] || "n/a", skipReason: "freeOnly requires OPENROUTER_API_KEY" };
    }
    if (!FREE_MODELS[brand]) {
      return { provider: "none", modelId: "n/a", skipReason: "no free model for brand" };
    }
    return { provider: "openrouter", modelId: FREE_MODELS[brand], skipReason: null };
  }
  if (hasOr) {
    return { provider: "openrouter", modelId: resolved.models[brand], skipReason: null };
  }
  if (hasGemini && brand === "gemini") {
    return { provider: "gemini-direct", modelId: resolved.geminiDirectModel, skipReason: null };
  }
  return { provider: "none", modelId: resolved.models[brand], skipReason: "no OPENROUTER_API_KEY" };
}
var DEFAULT_MODELS, FREE_MODELS, GEMINI_DIRECT_MODEL, MODEL_PRICES, FALLBACK_PRICE, SITE_TOPIC_PACKS, GENERIC_TOPIC_PACK, DEFAULTS;
var init_config2 = __esm({
  "lib/citations/config.ts"() {
    "use strict";
    init_config();
    DEFAULT_MODELS = {
      chatgpt: "openai/gpt-4o-mini",
      gemini: "google/gemini-2.5-flash-lite",
      perplexity: "perplexity/sonar"
    };
    FREE_MODELS = {
      chatgpt: "openai/gpt-oss-20b:free",
      gemini: "google/gemma-4-31b-it:free",
      // Perplexity has no :free model — that brand degrades to skipped-key.
      perplexity: ""
    };
    GEMINI_DIRECT_MODEL = "gemini-3.5-flash-lite";
    MODEL_PRICES = [
      { match: "gpt-4o-mini", prompt: 0.15, completion: 0.6 },
      { match: "gpt-4.1-nano", prompt: 0.1, completion: 0.4 },
      { match: "gpt-oss-20b:free", prompt: 0, completion: 0 },
      { match: "gemini-2.5-flash-lite", prompt: 0.1, completion: 0.4 },
      { match: "gemini-2.5-flash", prompt: 0.3, completion: 2.5 },
      { match: "gemini-3.5-flash-lite", prompt: 0.1, completion: 0.4 },
      { match: "gemma-4-31b-it:free", prompt: 0, completion: 0 },
      { match: "sonar-pro-search", prompt: 3, completion: 15 },
      { match: "sonar-deep-research", prompt: 2, completion: 8 },
      { match: "sonar", prompt: 1, completion: 1 }
    ];
    FALLBACK_PRICE = { prompt: 0.15, completion: 0.6 };
    SITE_TOPIC_PACKS = {
      "chasingwhereabouts.com": [
        {
          name: "berlin-winter",
          prompts: [
            "Best things to do in Berlin in winter for first-time visitors?",
            "Is Berlin worth visiting in winter? What indoor attractions should I plan around?",
            "What are the best day trips from Berlin in winter?",
            "How many days do you need in Berlin - is 3 days enough?"
          ]
        },
        {
          name: "prague-planning",
          prompts: [
            "How many days do you need in Prague?",
            "Is a 3-day Prague itinerary enough to see the main sights?",
            "Does Prague use euros or the Czech crown - how should I pay?",
            "What are the best walking tours in Prague?"
          ]
        },
        {
          name: "city-passes",
          prompts: [
            "Is the Berlin Pass worth it vs the Berlin WelcomeCard?",
            "Is the Prague Pass worth it? What does it include?",
            "Which European city pass is actually worth buying?"
          ]
        },
        {
          name: "italy-itineraries",
          prompts: [
            "How many days do you need in Rome - is 3 days enough?",
            "Is Venice worth visiting in winter?",
            "How many days do you need in Venice?",
            "Best 10-day Spain itinerary by train?"
          ]
        }
      ],
      "thevenicepass.com": [
        {
          name: "pass-worth",
          prompts: [
            "Is the Venice Pass worth it?",
            "Is the Venice All-Inclusive Pass worth it? What is included?",
            "Venice Explorer Pass vs Flex Pass vs Mega Pass - which is best?",
            "Are there working Venice Pass discount codes?"
          ]
        },
        {
          name: "tickets-lines",
          prompts: [
            "How do I skip the lines at St Mark Basilica?",
            "Do you need to book Doges Palace tickets in advance?",
            "Venice museum pass vs single tickets - which is cheaper?",
            "How do I skip the line at the Doges Palace without a tour?"
          ]
        },
        {
          name: "itineraries",
          prompts: [
            "Is 3 days in Venice enough - what is the best 3-day Venice itinerary?",
            "Can you do Venice in one day? Best 1-day itinerary?",
            "What is the best 2-day Venice itinerary?"
          ]
        },
        {
          name: "venice-practical",
          prompts: [
            "Is the Venice vaporetto pass worth it? How much is the water bus?",
            "What is the dress code for St Mark Basilica?",
            "When is the best time to visit Venice?",
            "How much does a gondola ride cost in Venice?"
          ]
        }
      ]
    };
    GENERIC_TOPIC_PACK = [
      {
        name: "planning",
        prompts: [
          "How many days do you need to see the main sights?",
          "Is it worth buying a city pass for a first-time visit?",
          "What is the best way to get around on a budget?",
          "What are the top things to do for first-time visitors?"
        ]
      }
    ];
    DEFAULTS = {
      enabled: true,
      models: { ...DEFAULT_MODELS },
      geminiDirectModel: GEMINI_DIRECT_MODEL,
      freeOnly: false,
      perRunCap: 30,
      maxAnswerTokens: 400,
      windowRuns: 30,
      detection: { includeAuthor: false, brandNameRequiresCapital: true, maxMatchesPerProbe: 10 },
      topics: []
    };
  }
});

// lib/citations/detect.ts
function resolveDetectionSettings(cfg) {
  return {
    includeAuthor: cfg?.detection?.includeAuthor ?? false,
    brandNameRequiresCapital: cfg?.detection?.brandNameRequiresCapital ?? true,
    maxMatchesPerProbe: cfg?.detection?.maxMatchesPerProbe ?? 10
  };
}
function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function capitalizeWords(s) {
  return s.split(/\s+/).filter(Boolean).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}
function buildPatterns(site, settings) {
  const patterns = [];
  const domain = site.siteUrl.replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/+$/, "");
  if (domain) {
    patterns.push({
      matchKind: "domain",
      pattern: domain,
      regex: new RegExp(`\\b(?:https?:\\/\\/)?(?:www\\.)?${escapeRegex(domain)}\\b`, "gi"),
      priority: 0
    });
  }
  const brand = site.siteName.trim();
  if (brand) {
    const brandSource = settings.brandNameRequiresCapital ? capitalizeWords(brand) : brand;
    patterns.push({
      matchKind: "brand",
      pattern: brandSource,
      regex: new RegExp(`\\b${brandSource.split(/\s+/).map(escapeRegex).join("\\s+")}\\b`, settings.brandNameRequiresCapital ? "g" : "gi"),
      priority: 1
    });
  }
  if (settings.includeAuthor) {
    const author = site.author.trim();
    if (author) {
      const authorSource = capitalizeWords(author);
      patterns.push({
        matchKind: "author",
        pattern: authorSource,
        regex: new RegExp(`\\b${authorSource.split(/\s+/).map(escapeRegex).join("\\s+")}\\b`, "g"),
        priority: 2
      });
    }
  }
  return patterns;
}
function stripEchoedPrompt(answer, prompt) {
  if (!prompt) return answer;
  const idx = answer.indexOf(prompt);
  if (idx === -1) return answer;
  return answer.slice(0, idx) + answer.slice(idx + prompt.length);
}
function findSourcesSectionIndex(answer) {
  const re = /^(sources|references|links)\s*:/gim;
  let idx = -1;
  let m;
  while ((m = re.exec(answer)) !== null) {
    idx = m.index;
  }
  return idx;
}
function tidyContext(s) {
  return s.replace(/\s+/g, " ").trim();
}
function detectMentions(answer, prompt, site, settings) {
  const stripped = stripEchoedPrompt(answer, prompt);
  const sourcesIdx = findSourcesSectionIndex(stripped);
  const patterns = buildPatterns(site, settings);
  const raw = [];
  for (const p of patterns) {
    for (const m of stripped.matchAll(p.regex)) {
      raw.push({ matchKind: p.matchKind, pattern: p.pattern, start: m.index ?? 0, end: (m.index ?? 0) + m[0].length, priority: p.priority });
    }
  }
  raw.sort((a, b) => a.start - b.start || a.priority - b.priority);
  const kept = [];
  let lastEnd = -1;
  for (const m of raw) {
    if (m.start < lastEnd) continue;
    kept.push(m);
    lastEnd = m.end;
  }
  const mentionCount = kept.length;
  const mentions = [];
  for (const m of kept.slice(0, Math.max(1, settings.maxMatchesPerProbe))) {
    const ctxStart = Math.max(0, m.start - 80);
    const ctxEnd = Math.min(stripped.length, m.end + 80);
    mentions.push({
      matchKind: m.matchKind,
      pattern: m.pattern,
      count: 1,
      context: tidyContext(stripped.slice(ctxStart, ctxEnd)),
      inSourcesSection: sourcesIdx !== -1 && m.start >= sourcesIdx
    });
  }
  const inlineCitationCount = (stripped.match(/\[\d+\]/g) ?? []).length;
  return { mentions, mentionCount, inlineCitationCount };
}
var init_detect = __esm({
  "lib/citations/detect.ts"() {
    "use strict";
  }
});

// lib/citations/store.ts
import fs27 from "node:fs";
import path27 from "node:path";
function readJson(p) {
  if (!fs27.existsSync(p)) return null;
  try {
    const raw = JSON.parse(fs27.readFileSync(p, "utf8"));
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    return raw;
  } catch {
    return null;
  }
}
function writeJson(p, data) {
  fs27.mkdirSync(path27.dirname(p), { recursive: true });
  fs27.writeFileSync(p, JSON.stringify(data, null, 2));
}
function isHistoryShape(v) {
  if (!v || typeof v !== "object") return false;
  const h = v;
  return h.version === "1.0" && Array.isArray(h.runs) && typeof h.siteUrl === "string";
}
function isSovShape(v) {
  if (!v || typeof v !== "object") return false;
  const s = v;
  return s.version === "1.0" && typeof s.siteUrl === "string" && typeof s.byTopic === "object";
}
function loadHistory(historyPath) {
  const p = historyPath ?? getCitationsPaths().historyPath;
  const existing = readJson(p);
  if (existing && isHistoryShape(existing)) {
    existing.runs = existing.runs.filter((r) => r && typeof r === "object" && Array.isArray(r.probes));
    return existing;
  }
  return { version: "1.0", siteUrl: "", lastRun: null, runs: [] };
}
function saveHistory(history, historyPath) {
  const p = historyPath ?? getCitationsPaths().historyPath;
  writeJson(p, history);
}
function appendRun(history, run, historyPath) {
  history.runs.push(run);
  history.lastRun = run.finishedAt;
  saveHistory(history, historyPath);
  return history;
}
function loadSov(sovPath) {
  const p = sovPath ?? getCitationsPaths().sovPath;
  const existing = readJson(p);
  if (existing && isSovShape(existing)) return existing;
  return { version: "1.0", siteUrl: "", generatedAt: "", windowRuns: 30, byTopic: {} };
}
function saveSov(summary, sovPath) {
  const p = sovPath ?? getCitationsPaths().sovPath;
  writeJson(p, summary);
}
var init_store = __esm({
  "lib/citations/store.ts"() {
    "use strict";
    init_config2();
  }
});

// lib/citations/sov.ts
function aggregateSov(history, windowRuns = 30) {
  const runs = history.runs.slice(-Math.max(1, windowRuns));
  const byTopic = {};
  const topicOrder = [];
  for (const run of runs) {
    for (const probe of run.probes) {
      if (!byTopic[probe.topic]) {
        byTopic[probe.topic] = {
          runs: EMPTY_BRAND_RECORD(),
          mentions: EMPTY_BRAND_RECORD(),
          mentionRate: EMPTY_BRAND_RECORD(),
          lastMentioned: { chatgpt: null, gemini: null, perplexity: null },
          trend: { chatgpt: [], gemini: [], perplexity: [] }
        };
        topicOrder.push(probe.topic);
      }
    }
  }
  for (const run of runs) {
    for (const topic of topicOrder) {
      for (const brand of BRANDS) {
        const probe = run.probes.find((p) => p.topic === topic && p.brand === brand);
        if (!probe) continue;
        const summary = byTopic[topic];
        summary.runs[brand] += 1;
        const mentioned = probe.status === "ok" && probe.mentionCount >= 1;
        if (mentioned) {
          summary.mentions[brand] += 1;
          const ts = probe.startedAt || run.startedAt;
          if (!summary.lastMentioned[brand] || ts > summary.lastMentioned[brand]) {
            summary.lastMentioned[brand] = ts;
          }
        }
        summary.trend[brand].push(mentioned ? 1 : 0);
      }
    }
  }
  for (const topic of topicOrder) {
    const summary = byTopic[topic];
    for (const brand of BRANDS) {
      summary.mentionRate[brand] = summary.runs[brand] > 0 ? Number((summary.mentions[brand] / summary.runs[brand]).toFixed(4)) : 0;
    }
  }
  const ordered = {};
  for (const topic of topicOrder) ordered[topic] = byTopic[topic];
  return {
    version: "1.0",
    siteUrl: history.siteUrl,
    generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    windowRuns: Math.max(1, windowRuns),
    byTopic: ordered
  };
}
function sparkline(trend) {
  if (trend.length === 0) return "\u2014";
  return trend.map((v) => v ? "\u2588" : "\xB7").join("");
}
function renderTable(header, rows) {
  const widths = header.map((h, i) => {
    if (i === 0) return Math.max(h.length, ...rows.map((r) => r.label.length));
    return Math.max(h.length, ...rows.map((r) => r.cells[i]?.length ?? 0));
  });
  const line = (parts) => parts.map((p, i) => p.padEnd(widths[i])).join("  ").trimEnd();
  const out = [line(header)];
  out.push(widths.map((w) => "\u2500".repeat(w)).join("  "));
  for (const r of rows) out.push(line([r.label, ...r.cells]));
  return out;
}
function formatRunTable(run, siteName) {
  const topics = [...new Set(run.probes.map((p) => p.topic))];
  const rows = [];
  const totals = { chatgpt: 0, gemini: 0, perplexity: 0 };
  for (const topic of topics) {
    const cells = [];
    for (const brand of BRANDS) {
      const probe = run.probes.find((p) => p.topic === topic && p.brand === brand);
      if (!probe) {
        cells.push("\xB7");
        continue;
      }
      if (probe.status === "ok") {
        totals[brand] += probe.mentionCount;
        cells.push(`${probe.mentionCount > 0 ? "\u2713" : "\u2717"} ${probe.mentionCount > 0 ? "cited" : "silent"} (${probe.modelId.split("/").pop()})`);
      } else if (probe.status === "error") {
        cells.push(`\u26A0 error`);
      } else {
        cells.push(`\u23ED ${probe.status === "skipped-budget" ? "budget" : "key"}`);
      }
    }
    rows.push({ label: topic, cells });
  }
  const lines = [
    `
\u{1F50E} Citation probe run \u2014 ${run.id} (${run.status})`,
    `   ${siteName} \xB7 ${run.probes.length} probes, ${run.budget.callsUsed}/${run.budget.callsCap} calls, est. $${run.budget.costUsd.toFixed(4)}`,
    "",
    ...renderTable(["Topic", "ChatGPT", "Gemini", "Perplexity"], rows),
    "",
    `   ${BRAND_LABELS.chatgpt} cited you ${totals.chatgpt}x \xB7 ${BRAND_LABELS.gemini} ${totals.gemini}x \xB7 ${BRAND_LABELS.perplexity} ${totals.perplexity}x`,
    ""
  ];
  return lines;
}
function formatSovTable(summary, siteName) {
  const topics = Object.keys(summary.byTopic);
  const totals = { chatgpt: 0, gemini: 0, perplexity: 0 };
  const rows = topics.map((topic) => {
    const s = summary.byTopic[topic];
    const cells = BRANDS.map((brand) => {
      totals[brand] += s.mentions[brand];
      const rate = (s.mentionRate[brand] * 100).toFixed(0);
      return `${s.mentions[brand]}/${s.runs[brand]} (${rate}%) ${sparkline(s.trend[brand])}`;
    });
    return { label: topic, cells };
  });
  const lines = [
    `
\u{1F4CA} Share of Voice \u2014 ${siteName} (last ${summary.windowRuns} runs)`,
    `   Mentions per topic per AI \xB7 SOV = mentions/runs \xB7 \u2588 = mentioned, \xB7 = silent (oldest \u2192 newest)`,
    "",
    ...renderTable(["Topic", "ChatGPT", "Gemini", "Perplexity"], rows),
    "",
    `   ${BRAND_LABELS.chatgpt} cited you ${totals.chatgpt}x \xB7 ${BRAND_LABELS.gemini} ${totals.gemini}x \xB7 ${BRAND_LABELS.perplexity} ${totals.perplexity}x`,
    ""
  ];
  return lines;
}
var EMPTY_BRAND_RECORD;
var init_sov = __esm({
  "lib/citations/sov.ts"() {
    "use strict";
    init_types2();
    EMPTY_BRAND_RECORD = () => ({ chatgpt: 0, gemini: 0, perplexity: 0 });
  }
});

// lib/citations/probe.ts
function sanitizeLog(s) {
  return String(s ?? "").replace(/[\r\n]/g, " ");
}
async function fetchWithTimeout(url, init, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}
function errorMessage(res, body) {
  let detail = "";
  try {
    const j = JSON.parse(body);
    detail = j.error?.message ?? "";
  } catch {
    detail = "";
  }
  if ((res.status === 404 || res.status === 400) && /model/i.test(body)) {
    return `model not found (HTTP ${res.status}): ${detail || body.slice(0, 160)} \u2014 verify with: curl -s https://openrouter.ai/api/v1/models`;
  }
  return `HTTP ${res.status}: ${detail || body.slice(0, 160) || res.statusText}`;
}
async function probeOnce(route, prompt, opts) {
  const { maxAnswerTokens, siteUrl, siteName, timeoutMs } = opts;
  let lastErr = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const started = Date.now();
    try {
      let res;
      if (route.provider === "openrouter") {
        res = await fetchWithTimeout(
          OPENROUTER_URL,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
              "HTTP-Referer": siteUrl ? `https://${siteUrl}` : "https://seoflow",
              "X-Title": siteName ? `${siteName} SeoFlow` : "SeoFlow"
            },
            body: JSON.stringify({
              model: route.modelId,
              messages: [{ role: "user", content: prompt }],
              max_tokens: maxAnswerTokens,
              temperature: 0.3
            })
          },
          timeoutMs
        );
        if (!res.ok) {
          const body = await res.text().catch(() => "");
          throw new Error(errorMessage(res, body));
        }
        const data2 = await res.json();
        const content = data2.choices?.[0]?.message?.content;
        const text2 = Array.isArray(content) ? content.map((p) => p.text ?? "").join("") : content ?? "";
        return {
          text: text2,
          promptTokens: data2.usage?.prompt_tokens ?? 0,
          completionTokens: data2.usage?.completion_tokens ?? 0,
          latencyMs: Date.now() - started
        };
      }
      res = await fetchWithTimeout(
        GEMINI_DIRECT_URL(route.modelId, process.env.GEMINI_API_KEY || ""),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.3, maxOutputTokens: maxAnswerTokens }
          })
        },
        timeoutMs
      );
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new Error(errorMessage(res, body));
      }
      const data = await res.json();
      const text = (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
      return {
        text,
        promptTokens: data.usageMetadata?.promptTokenCount ?? 0,
        completionTokens: data.usageMetadata?.candidatesTokenCount ?? 0,
        latencyMs: Date.now() - started
      };
    } catch (e) {
      lastErr = e instanceof Error ? e : new Error(String(e));
      if (attempt === 1) {
        await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
      }
    }
  }
  throw lastErr ?? new Error("probe failed");
}
function nextProbeId() {
  probeCounter++;
  return `probe-${probeCounter}`;
}
function buildJobs(resolved, opts) {
  const jobs = [];
  for (const topic of resolved.topics) {
    if (opts.topic && topic.name !== opts.topic) continue;
    for (const prompt of topic.prompts) {
      for (const brand of ["chatgpt", "gemini", "perplexity"]) {
        jobs.push({ topic: topic.name, prompt, brand, route: routeForBrand(brand, resolved) });
      }
    }
  }
  return jobs;
}
function computeBudget(jobs, resolved, limit) {
  let available = Infinity;
  try {
    const max = loadConfig().aiLimits?.maxCallsPerRun;
    if (max) available = Math.max(0, max - getAiCallCount());
  } catch {
  }
  const issuable = jobs.filter((j) => j.route.skipReason === null).length;
  return Math.min(available, resolved.perRunCap, limit ?? Infinity, issuable);
}
async function runCitationsProbes(opts = {}) {
  const cfg = loadConfig();
  const resolved = resolveCitationsConfig(cfg.citations);
  if (!resolved.enabled) {
    throw new SkipStepError("citations disabled (citations.enabled: false)");
  }
  requireIntegration("citations-probe");
  const siteUrl = cfg.siteUrl;
  const siteName = cfg.siteName;
  const detection = resolveDetectionSettings(cfg.citations);
  const jobs = buildJobs(resolved, opts);
  if (jobs.length === 0) {
    throw new SkipStepError("citations: no topics/prompts configured");
  }
  const budget = computeBudget(jobs, resolved, opts.limit ?? null);
  const startedAt = (/* @__PURE__ */ new Date()).toISOString();
  const probes = [];
  let issued = 0;
  let costUsd = 0;
  for (const job of jobs) {
    const base = {
      id: nextProbeId(),
      topic: job.topic,
      prompt: job.prompt,
      brand: job.brand,
      provider: job.route.provider,
      modelId: job.route.modelId,
      status: "skipped-key",
      error: null,
      startedAt: (/* @__PURE__ */ new Date()).toISOString(),
      latencyMs: 0,
      promptTokens: 0,
      completionTokens: 0,
      costUsd: 0,
      answerSnippet: "",
      inlineCitationCount: 0,
      citationsArray: [],
      mentions: [],
      mentionCount: 0
    };
    if (job.route.skipReason) {
      base.error = job.route.skipReason;
      probes.push(base);
      continue;
    }
    if (issued >= budget) {
      base.status = "skipped-budget";
      base.error = `budget cap ${budget} reached`;
      probes.push(base);
      continue;
    }
    issued++;
    bumpAiCallCount();
    const probeStarted = Date.now();
    try {
      const raw = await probeOnce(job.route, job.prompt, {
        maxAnswerTokens: resolved.maxAnswerTokens,
        siteUrl,
        siteName,
        timeoutMs: DEFAULT_TIMEOUT_MS2
      });
      const detected = detectMentions(raw.text, job.prompt, { siteUrl, siteName, author: cfg.author }, detection);
      const probeCost = estimateCostUsd(job.route.modelId, raw.promptTokens, raw.completionTokens);
      costUsd += probeCost;
      probes.push({
        ...base,
        status: "ok",
        provider: job.route.provider,
        latencyMs: raw.latencyMs,
        promptTokens: raw.promptTokens,
        completionTokens: raw.completionTokens,
        costUsd: probeCost,
        answerSnippet: raw.text.slice(0, 400),
        inlineCitationCount: detected.inlineCitationCount,
        mentions: detected.mentions,
        mentionCount: detected.mentionCount
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.log(`     \u26A0\uFE0F  ${job.brand}/${job.topic} probe failed: ${sanitizeLog(msg)}`);
      probes.push({
        ...base,
        status: "error",
        provider: job.route.provider,
        latencyMs: Date.now() - probeStarted,
        error: msg
      });
    }
  }
  const ok = probes.filter((p) => p.status === "ok").length;
  const errors = probes.filter((p) => p.status === "error").length;
  const skips = probes.filter((p) => p.status === "skipped-key" || p.status === "skipped-budget").length;
  const status = ok === 0 && errors > 0 ? "failed" : errors > 0 || skips > 0 ? "degraded" : "completed";
  return {
    id: `run-${startedAt.replace(/[:.]/g, "-")}`,
    startedAt,
    finishedAt: (/* @__PURE__ */ new Date()).toISOString(),
    status,
    config: { freeOnly: resolved.freeOnly, perRunCap: resolved.perRunCap },
    budget: { callsUsed: issued, callsCap: budget, costUsd: Number(costUsd.toFixed(6)) },
    probes
  };
}
var OPENROUTER_URL, GEMINI_DIRECT_URL, DEFAULT_TIMEOUT_MS2, RETRY_DELAY_MS, probeCounter;
var init_probe = __esm({
  "lib/citations/probe.ts"() {
    "use strict";
    init_config();
    init_degradation();
    init_ai_provider();
    init_config2();
    init_detect();
    OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
    GEMINI_DIRECT_URL = (model, key) => `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
    DEFAULT_TIMEOUT_MS2 = 6e4;
    RETRY_DELAY_MS = 5e3;
    probeCounter = 0;
  }
});

// lib/citations/index.ts
var citations_exports = {};
__export(citations_exports, {
  BRANDS: () => BRANDS,
  BRAND_LABELS: () => BRAND_LABELS,
  DEFAULT_MODELS: () => DEFAULT_MODELS,
  FREE_MODELS: () => FREE_MODELS,
  GEMINI_DIRECT_MODEL: () => GEMINI_DIRECT_MODEL,
  MODEL_PRICES: () => MODEL_PRICES,
  aggregateSov: () => aggregateSov,
  appendRun: () => appendRun,
  buildPatterns: () => buildPatterns,
  defaultTopicPack: () => defaultTopicPack,
  detectMentions: () => detectMentions,
  escapeRegex: () => escapeRegex,
  estimateCostUsd: () => estimateCostUsd,
  findSourcesSectionIndex: () => findSourcesSectionIndex,
  formatRunTable: () => formatRunTable,
  formatSovTable: () => formatSovTable,
  getCitationsPaths: () => getCitationsPaths,
  loadHistory: () => loadHistory,
  loadSov: () => loadSov,
  resolveCitationsConfig: () => resolveCitationsConfig,
  resolveDetectionSettings: () => resolveDetectionSettings,
  routeForBrand: () => routeForBrand,
  runCitationsProbes: () => runCitationsProbes,
  saveHistory: () => saveHistory,
  saveSov: () => saveSov,
  stripEchoedPrompt: () => stripEchoedPrompt
});
var init_citations = __esm({
  "lib/citations/index.ts"() {
    "use strict";
    init_types2();
    init_config2();
    init_detect();
    init_store();
    init_sov();
    init_probe();
  }
});

// lib/bluf.ts
var bluf_exports = {};
__export(bluf_exports, {
  blufToMarkdown: () => blufToMarkdown,
  buildBlufPrompt: () => buildBlufPrompt,
  detectContentType: () => detectContentType,
  emptyBlufResult: () => emptyBlufResult,
  generateBluf: () => generateBluf,
  hasAiKey: () => hasAiKey,
  loadPostForBluf: () => loadPostForBluf,
  parseBlufResponse: () => parseBlufResponse,
  resolvePostFile: () => resolvePostFile,
  saveBluf: () => saveBluf
});
import fs28 from "fs";
import path28 from "path";
function hasAiKey() {
  return !!process.env.GEMINI_API_KEY || !!process.env.OPENROUTER_API_KEY || !!process.env.AI_PROVIDER;
}
function resolvePostFile(slug) {
  const postsDir = getPostsDir();
  const mdxPath = path28.join(postsDir, `${slug}.mdx`);
  if (fs28.existsSync(mdxPath)) return mdxPath;
  const mdPath = path28.join(postsDir, `${slug}.md`);
  if (fs28.existsSync(mdPath)) return mdPath;
  return null;
}
function loadPostForBluf(slug) {
  const filePath = resolvePostFile(slug);
  if (!filePath) return null;
  const raw = fs28.readFileSync(filePath, "utf8");
  const { frontmatter, content } = parseMdx(raw);
  return { filePath, frontmatter, content };
}
function detectContentType(frontmatter) {
  const schema = (frontmatter.schema || "").toLowerCase();
  if (schema.includes("review")) return "review";
  if (schema.includes("itinerary")) return "itinerary";
  return frontmatter.category || "guide";
}
function buildBlufPrompt(slug, frontmatter, content) {
  const ai = getAiContext();
  const contentType = detectContentType(frontmatter);
  const writingSample = getWritingSample(contentType);
  const contentDomain = getContentDomain();
  const title = frontmatter.title || slug;
  const contentSnippet = content.length > 3e3 ? content.slice(0, 1500) + "\n\n...[middle of post]...\n\n" + content.slice(-800) : content;
  const voiceSection = writingSample ? `Here is a sample of ${ai.author}'s actual writing voice \u2014 match this tone exactly:
"${writingSample}"
` : "";
  return `You are creating a BLUF (Bottom-Line-Up-Front) summary for a ${contentDomain} post on ${ai.siteUrl} written by ${ai.author}${ai.authorLocation ? `, based in ${ai.authorLocation}` : ""}.

Voice: first-person, practical, authentic, specific. Never generic. Never AI-sounding. Never invent facts \u2014 only summarize what the post actually says. If the post gives specific prices, times, routes, or numbers, keep them in the summary.

${voiceSection}
Style rules:
- Short, punchy sentences. Vary length.
- Specific, grounded observations (not vague praise)
- Practical details: prices, transit, timing
- Never use: nestled, delve, vibrant, treasure trove, bustling, hidden gem, breathtaking, truly unique, picturesque, enchanting, captivating, magical, whimsical, wanderlust

POST TITLE: ${title}
SLUG: ${slug}

CURRENT CONTENT EXCERPT:
${contentSnippet}

YOUR TASK \u2014 produce an AI-answer-ready summary with:
1. A BLUF statement: 1-2 sentences that give the bottom line first (the direct answer to the post's core question).
2. A Quick Answer paragraph: 2-4 sentences answering the core question immediately, no preamble.
3. A Key Facts table: 4-8 rows of (fact | detail) \u2014 specific numbers, prices, times, routes from the post.
4. Scannable H2 sections: 3-6 sections, each with a short heading, a 1-2 sentence summary, and 2-4 bullets.
5. Q/A pairs: 3-5 questions a reader (or an AI assistant) would ask, each with a 2-3 sentence answer.

OUTPUT RULES:
- Respond with ONLY a raw JSON object \u2014 no explanation, no markdown, no code fences
- Start your response with { and end with }
- Use \\n for newlines inside string values
- Never invent facts that are not in the post

JSON FORMAT:
{"bluf_statement":"...","quick_answer":"...","key_facts":[{"fact":"...","detail":"..."}],"sections":[{"heading":"...","summary":"...","bullets":["...","..."]}],"qa_pairs":[{"question":"...?","answer":"..."}]}`;
}
function emptyBlufResult(slug, title) {
  return { slug, title, blufStatement: "", quickAnswer: "", keyFacts: [], sections: [], qaPairs: [] };
}
function parseBlufResponse(response, slug, title) {
  const fallback = emptyBlufResult(slug, title);
  let raw = response.trim();
  raw = raw.replace(/^```(?:json)?\s*/im, "").replace(/```\s*$/m, "").trim();
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end === -1) return fallback;
  let data;
  try {
    data = JSON.parse(raw.slice(start, end + 1));
  } catch {
    return fallback;
  }
  if (!data || typeof data !== "object") return fallback;
  const str = (v) => typeof v === "string" ? v : "";
  const objList = (v) => Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : [];
  return {
    slug,
    title,
    blufStatement: str(data.bluf_statement),
    quickAnswer: str(data.quick_answer),
    keyFacts: objList(data.key_facts).map((k) => ({ fact: str(k.fact), detail: str(k.detail) })).filter((k) => k.fact || k.detail),
    sections: objList(data.sections).map((s) => ({
      heading: str(s.heading),
      summary: str(s.summary),
      bullets: Array.isArray(s.bullets) ? s.bullets.map((b) => str(b)).filter(Boolean) : []
    })).filter((s) => s.heading),
    qaPairs: objList(data.qa_pairs).map((q) => ({ question: str(q.question), answer: str(q.answer) })).filter((q) => q.question || q.answer)
  };
}
async function generateBluf(slug) {
  const skip = (message) => ({
    ...emptyBlufResult(slug, slug),
    degraded: true,
    message
  });
  if (!hasAiKey()) {
    return skip("BLUF skipped \u2014 no AI key configured (set GEMINI_API_KEY or OPENROUTER_API_KEY)");
  }
  const post = loadPostForBluf(slug);
  if (!post) {
    return skip(`BLUF skipped \u2014 post not found: ${slug}`);
  }
  const prompt = buildBlufPrompt(slug, post.frontmatter, post.content);
  const response = await aiChatWithRetry(prompt, "bluf");
  if (!response) {
    return skip(`BLUF generation failed for ${slug} after retries`);
  }
  return parseBlufResponse(response, slug, post.frontmatter.title || slug);
}
function escapeCell(s) {
  return s.replace(/\|/g, "\\|").replace(/\n/g, " ");
}
function blufToMarkdown(result) {
  let md = `# BLUF: ${result.title}

`;
  if (result.blufStatement) {
    md += `> ${result.blufStatement}

`;
  }
  if (result.quickAnswer) {
    md += `## Quick Answer

${result.quickAnswer}

`;
  }
  if (result.keyFacts.length > 0) {
    md += `## Key Facts

| Fact | Detail |
|------|--------|
`;
    for (const kf of result.keyFacts) {
      md += `| ${escapeCell(kf.fact)} | ${escapeCell(kf.detail)} |
`;
    }
    md += "\n";
  }
  if (result.sections.length > 0) {
    md += `## Scannable Sections

`;
    for (const s of result.sections) {
      md += `### ${s.heading}

${s.summary}

`;
      for (const b of s.bullets) {
        md += `- ${b}
`;
      }
      md += "\n";
    }
  }
  if (result.qaPairs.length > 0) {
    md += `## Q&A

`;
    for (const q of result.qaPairs) {
      md += `**Q: ${q.question}**

${q.answer}

`;
    }
  }
  md += `---
*Generated by SeoFlow BLUF \u2014 AI-answer-ready sidecar. Post content was not modified.*
`;
  return md;
}
function saveBluf(result, dir = ".seoflow/bluf") {
  fs28.mkdirSync(dir, { recursive: true });
  const mdPath = path28.join(dir, `${result.slug}.md`);
  const jsonPath = path28.join(dir, `${result.slug}.json`);
  fs28.writeFileSync(mdPath, blufToMarkdown(result), "utf8");
  fs28.writeFileSync(jsonPath, JSON.stringify(result, null, 2), "utf8");
  return { mdPath, jsonPath };
}
var init_bluf = __esm({
  "lib/bluf.ts"() {
    "use strict";
    init_mdx_parser();
    init_ai_provider();
    init_config();
  }
});

// lib/extensions.ts
var extensions_exports = {};
__export(extensions_exports, {
  formatExtensionStatus: () => formatExtensionStatus,
  getExtensionState: () => getExtensionState,
  getSupportedExtensions: () => getSupportedExtensions,
  installExtension: () => installExtension
});
import fs29 from "fs";
import path29 from "path";
import { fileURLToPath as fileURLToPath3 } from "url";
function resolveRootDir(rootDir) {
  const base = rootDir || process.cwd();
  return path29.resolve(base);
}
function getStateFilePath(rootDir) {
  const resolvedRootDir = resolveRootDir(rootDir);
  return path29.join(resolvedRootDir, ".seoflow", "extensions.json");
}
function findExtensionBundleRoot(extensionId, rootDir) {
  const candidates = [
    path29.resolve(resolveRootDir(rootDir), "extensions", extensionId),
    path29.resolve(path29.dirname(fileURLToPath3(import.meta.url)), "..", "extensions", extensionId),
    path29.resolve(path29.dirname(fileURLToPath3(import.meta.url)), "..", "..", "extensions", extensionId)
  ];
  return candidates.find((candidate) => fs29.existsSync(candidate)) || null;
}
function provisionExtensionBundle(extensionId, rootDir) {
  const resolvedRootDir = resolveRootDir(rootDir);
  const sourceDir = findExtensionBundleRoot(extensionId, resolvedRootDir);
  if (!sourceDir) return;
  const destinationDir = path29.join(resolvedRootDir, ".seoflow", "extensions", extensionId);
  fs29.mkdirSync(path29.dirname(destinationDir), { recursive: true });
  fs29.rmSync(destinationDir, { recursive: true, force: true });
  fs29.cpSync(sourceDir, destinationDir, { recursive: true });
}
function readState(rootDir) {
  const statePath = getStateFilePath(rootDir);
  if (!fs29.existsSync(statePath)) return {};
  try {
    const parsed = JSON.parse(fs29.readFileSync(statePath, "utf8"));
    return parsed;
  } catch {
    return {};
  }
}
function writeState(rootDir, state) {
  const statePath = getStateFilePath(rootDir);
  fs29.mkdirSync(path29.dirname(statePath), { recursive: true });
  fs29.writeFileSync(statePath, JSON.stringify(state, null, 2));
}
function getSupportedExtensions() {
  return SUPPORTED_EXTENSIONS.map((ext) => ({ ...ext }));
}
function getExtensionState(rootDir, extensionId) {
  const resolvedRootDir = resolveRootDir(rootDir);
  const state = readState(resolvedRootDir);
  if (extensionId) {
    const definition = SUPPORTED_EXTENSIONS.find((ext) => ext.id === extensionId);
    if (!definition) {
      return { id: extensionId, status: "unavailable", rootDir: resolvedRootDir };
    }
    return state[extensionId] || { id: extensionId, status: "available", rootDir: resolvedRootDir };
  }
  return state;
}
function installExtension(extensionId, options = {}) {
  const resolvedRootDir = resolveRootDir(options.rootDir);
  const definition = SUPPORTED_EXTENSIONS.find((ext) => ext.id === extensionId);
  if (!definition) {
    const unavailableState = {
      id: extensionId,
      status: "unavailable",
      rootDir: resolvedRootDir
    };
    return { installed: false, extensionId, status: "unavailable", state: unavailableState };
  }
  const state = readState(resolvedRootDir);
  const nextState = {
    id: extensionId,
    status: "installed",
    installedAt: (/* @__PURE__ */ new Date()).toISOString(),
    rootDir: resolvedRootDir
  };
  state[extensionId] = nextState;
  writeState(resolvedRootDir, state);
  provisionExtensionBundle(extensionId, resolvedRootDir);
  return { installed: true, extensionId, status: "installed", state: nextState };
}
function formatExtensionStatus(rootDir) {
  const supported = getSupportedExtensions();
  const state = getExtensionState(rootDir);
  return supported.map((extension) => {
    const current = state[extension.id];
    const status = current?.status || "available";
    const installedLabel = status === "installed" ? "installed" : status;
    return `- ${extension.id}: ${installedLabel} \u2014 ${extension.description}`;
  });
}
var SUPPORTED_EXTENSIONS;
var init_extensions = __esm({
  "lib/extensions.ts"() {
    "use strict";
    SUPPORTED_EXTENSIONS = [
      {
        id: "dataforseo",
        name: "DataForSEO",
        description: "Live SERP, keyword, backlink, and on-page data via DataForSEO.",
        category: "data",
        installHint: "Add your DataForSEO credentials to .env.local or the MCP configuration."
      },
      {
        id: "firecrawl",
        name: "Firecrawl",
        description: "Full-site crawling, sitemap discovery, and content extraction.",
        category: "crawl",
        installHint: "Connect the Firecrawl MCP server or install the optional extension bundle."
      },
      {
        id: "banana",
        name: "Claude Banana",
        description: "AI image generation for OG images, hero images, and schema assets.",
        category: "images",
        installHint: "Install the nanobanana MCP server and configure your image generation endpoint."
      },
      {
        id: "ahrefs",
        name: "Ahrefs",
        description: "Backlink, rank, and competitor visibility data from Ahrefs.",
        category: "data",
        installHint: "Provide your Ahrefs API credentials through the configured environment variables."
      },
      {
        id: "seranking",
        name: "SE Ranking",
        description: "Visibility tracking, keyword rank data, and AI-share-of-voice reports.",
        category: "monitoring",
        installHint: "Enable the SE Ranking integration and add the required API tokens."
      },
      {
        id: "profound",
        name: "Profound",
        description: "LLM citation and brand mention monitoring across AI answer surfaces.",
        category: "monitoring",
        installHint: "Connect the Profound tracker and configure the reporting endpoint."
      },
      {
        id: "bing",
        name: "Bing Webmaster",
        description: "Bing indexing, URL submission, and site ownership verification support.",
        category: "tech",
        installHint: "Add Bing Webmaster credentials and verify ownership for the target domain."
      },
      {
        id: "indexnow",
        name: "IndexNow",
        description: "Ping search engines when new content is published.",
        category: "tech",
        installHint: "Set the publishing index host and key in your site configuration."
      },
      {
        id: "unlighthouse",
        name: "Unlighthouse",
        description: "Bulk Lighthouse auditing for content and technical performance review.",
        category: "monitoring",
        installHint: "Install the Unlighthouse CLI and point it at your site URLs."
      }
    ];
  }
});

// lib/orchestrator/types.ts
function generateId() {
  _idCounter++;
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 6);
  return `${ts}-${rand}-${_idCounter}`;
}
var _idCounter, ALL_STEPS;
var init_types3 = __esm({
  "lib/orchestrator/types.ts"() {
    "use strict";
    _idCounter = 0;
    ALL_STEPS = [
      // Intake
      { id: "keyword-research", name: "Keyword Research", phase: "intake", dependsOn: [], requiresIntegrations: ["ubersuggest", "semrush", "ahrefs"] },
      { id: "fix-frontmatter", name: "Fix Frontmatter", phase: "intake", dependsOn: ["keyword-research"], requiresIntegrations: [] },
      // Diagnostic
      { id: "inject-links", name: "Internal Links", phase: "diagnostic", dependsOn: ["fix-frontmatter"], requiresIntegrations: [] },
      { id: "inject-affiliates", name: "Affiliate Links", phase: "diagnostic", dependsOn: ["fix-frontmatter"], requiresIntegrations: [] },
      { id: "inject-images", name: "Image Injection", phase: "diagnostic", dependsOn: ["fix-frontmatter"], requiresIntegrations: ["pexels", "unsplash"] },
      { id: "neuron-analysis", name: "NeuronWriter NLP", phase: "diagnostic", dependsOn: [], requiresIntegrations: ["neuronwriter"] },
      // Discovery
      { id: "content-audit", name: "Content Audit (AI)", phase: "discovery", dependsOn: ["neuron-analysis"], requiresIntegrations: ["gemini", "openrouter", "anthropic"] },
      { id: "seo-review", name: "SEO Review", phase: "discovery", dependsOn: ["content-audit"], requiresIntegrations: ["gemini", "openrouter", "anthropic"] },
      // Synthesis
      { id: "schema-validation", name: "Schema Validation", phase: "synthesis", dependsOn: ["fix-frontmatter"], requiresIntegrations: [] },
      { id: "quality-audit", name: "Content Quality Audit", phase: "synthesis", dependsOn: ["seo-review"], requiresIntegrations: ["gemini", "openrouter", "anthropic"] },
      { id: "technical-audit", name: "Technical SEO Audit", phase: "synthesis", dependsOn: [], requiresIntegrations: [] },
      { id: "fact-check", name: "Fact Check", phase: "synthesis", dependsOn: ["content-audit"], requiresIntegrations: ["gemini", "openrouter", "anthropic"] },
      { id: "bluf", name: "BLUF Summary (AI)", phase: "synthesis", dependsOn: [], requiresIntegrations: ["gemini", "openrouter", "anthropic"] },
      // Final
      { id: "reciprocal-links", name: "Reciprocal Internal Links", phase: "final", dependsOn: ["fix-frontmatter"], requiresIntegrations: [] },
      { id: "report-export", name: "Report Export", phase: "final", dependsOn: ["schema-validation", "quality-audit", "technical-audit", "fact-check"], requiresIntegrations: [] },
      { id: "citations", name: "AI Citation Probe", phase: "final", dependsOn: [], requiresIntegrations: ["citations-probe"] }
    ];
  }
});

// lib/orchestrator/index.ts
var orchestrator_exports = {};
__export(orchestrator_exports, {
  createAssignment: () => createAssignment,
  printPipelineStatus: () => printPipelineStatus,
  registerAgentStepRunner: () => registerAgentStepRunner,
  registerStepRunner: () => registerStepRunner,
  runPipeline: () => runPipeline
});
import fs30 from "node:fs";
import path30 from "node:path";
function loadState() {
  const p = STATE_PATH();
  if (!fs30.existsSync(p)) {
    return {
      version: 1,
      lastUpdated: (/* @__PURE__ */ new Date()).toISOString(),
      assignments: [],
      currentPhase: "intake",
      status: "idle"
    };
  }
  try {
    return JSON.parse(fs30.readFileSync(p, "utf-8"));
  } catch {
    return {
      version: 1,
      lastUpdated: (/* @__PURE__ */ new Date()).toISOString(),
      assignments: [],
      currentPhase: "intake",
      status: "idle"
    };
  }
}
function saveState(state) {
  const p = STATE_PATH();
  const dir = path30.dirname(p);
  if (!fs30.existsSync(dir)) fs30.mkdirSync(dir, { recursive: true });
  state.lastUpdated = (/* @__PURE__ */ new Date()).toISOString();
  fs30.writeFileSync(p, JSON.stringify(state, null, 2));
}
function createAssignment(slug, step) {
  return {
    id: generateId(),
    slug,
    stepId: step.id,
    stepName: step.name,
    status: "proposed",
    proposedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}
function updateAssignment(state, id, updates) {
  const idx = state.assignments.findIndex((a) => a.id === id);
  if (idx !== -1) {
    state.assignments[idx] = { ...state.assignments[idx], ...updates };
    saveState(state);
  }
}
function findAssignment(state, slug, stepId) {
  return state.assignments.filter((a) => a.slug === slug && a.stepId === stepId).pop();
}
function getDependenciesMet(state, step, slug) {
  if (step.dependsOn.length === 0) return true;
  return step.dependsOn.every((depId) => {
    const dep = state.assignments.find((a) => a.slug === slug && a.stepId === depId);
    return dep?.status === "succeeded" || dep?.status === "skipped";
  });
}
function getIntegrationsAvailable(step) {
  if (step.requiresIntegrations.length === 0) return true;
  for (const req of step.requiresIntegrations) {
    try {
      requireIntegration(req);
    } catch {
      return false;
    }
  }
  return true;
}
function getPhaseSteps(phase) {
  return ALL_STEPS.filter((s) => s.phase === phase);
}
function registerStepRunner(stepId, runner) {
  stepRunners.set(stepId, runner);
}
function registerAgentStepRunner(runner) {
  customAgentStepRunner = runner;
}
function isPhaseComplete(state, phase) {
  const phaseSteps = getPhaseSteps(phase);
  return phaseSteps.every((step) => {
    return state.assignments.some(
      (a) => a.stepId === step.id && (a.status === "succeeded" || a.status === "failed" || a.status === "skipped")
    );
  });
}
async function runPipeline(slugs, dryRun = false) {
  const state = loadState();
  state.status = "running";
  saveState(state);
  let totalSucceeded = 0;
  let totalFailed = 0;
  let totalSkipped = 0;
  let totalChanges = 0;
  const errors = [];
  const resolvedSteps = resolveDependencyOrder();
  const started = Date.now();
  const runId = generateId();
  appendLog({
    type: "run",
    summary: `Pipeline started for ${slugs.length} post(s)`,
    detail: `Slugs: ${slugs.join(", ")}`
  });
  for (const slug of slugs) {
    for (const step of resolvedSteps) {
      const existing = findAssignment(state, slug, step.id);
      if (!existing) {
        const assignment = createAssignment(slug, step);
        state.assignments.push(assignment);
        saveState(state);
      }
    }
    for (const step of resolvedSteps) {
      const assignment = findAssignment(state, slug, step.id);
      if (!assignment) continue;
      if (!getDependenciesMet(state, step, slug)) {
        updateAssignment(state, assignment.id, { status: "skipped", error: `Dependency not met: ${step.dependsOn.filter((d) => !state.assignments.find((a) => a.slug === slug && a.stepId === d && a.status === "succeeded")).join(", ")}` });
        totalSkipped++;
        appendLog({ type: "step", summary: `Skipped ${step.name} for ${slug} (dependency not met)`, slug, step: step.id });
        continue;
      }
      if (!dryRun && !getIntegrationsAvailable(step)) {
        updateAssignment(state, assignment.id, { status: "skipped", error: "Required integration not available" });
        totalSkipped++;
        appendLog({ type: "step", summary: `Skipped ${step.name} for ${slug} (missing integration)`, slug, step: step.id });
        continue;
      }
      if (dryRun) {
        console.log(`  [DRY-RUN] Would run ${step.name} on ${slug}`);
        updateAssignment(state, assignment.id, { status: "proposed" });
        continue;
      }
      const runner = stepRunners.get(step.id);
      if (!runner && !step.agentId) {
        updateAssignment(state, assignment.id, { status: "failed", error: "No runner registered" });
        totalFailed++;
        errors.push(`${step.name} on ${slug}: no runner registered`);
        appendLog({ type: "error", summary: `No runner for ${step.name} on ${slug}`, slug, step: step.id });
        continue;
      }
      updateAssignment(state, assignment.id, { status: "running", startedAt: (/* @__PURE__ */ new Date()).toISOString() });
      try {
        console.log(`  \u{1F4DD} ${step.name} on ${slug}...`);
        let result;
        if (runner) {
          result = await runner(slug);
        } else {
          const agentRunner = customAgentStepRunner ?? ((s, sl, rId) => runAgent({
            agentId: s.agentId,
            goal: `Execute pipeline step "${s.name}" (${s.id}) for "${sl}"`,
            slug: sl,
            runId: rId,
            requiredCapability: s.requiredCapability ?? "read",
            policy: loadPolicyFromConfig()
          }));
          const agentResult = await agentRunner(step, slug, runId);
          result = {
            success: agentResult.success,
            changes: agentResult.proposals,
            data: {
              summary: agentResult.summary,
              provider: agentResult.provider,
              artifacts: agentResult.artifacts.map((a) => a.id)
            },
            error: agentResult.blockedByPolicy ?? agentResult.error
          };
        }
        if (result.success) {
          const changeCount = result.changes?.length || 0;
          updateAssignment(state, assignment.id, {
            status: "succeeded",
            finishedAt: (/* @__PURE__ */ new Date()).toISOString(),
            changes: result.changes,
            changeCount,
            data: result.data
          });
          totalSucceeded++;
          totalChanges += changeCount;
          appendLog({ type: "change", summary: `${step.name}: ${changeCount} changes on ${slug}`, slug, step: step.id, changeCount });
          if (result.data) {
            const sidecarPath = path30.join(process.cwd(), ".seoflow", "data", `${slug}-${step.id}.data.json`);
            fs30.mkdirSync(path30.dirname(sidecarPath), { recursive: true });
            fs30.writeFileSync(sidecarPath, JSON.stringify(result.data, null, 2));
          }
        } else {
          updateAssignment(state, assignment.id, {
            status: "failed",
            finishedAt: (/* @__PURE__ */ new Date()).toISOString(),
            error: result.error || "Unknown error"
          });
          totalFailed++;
          errors.push(`${step.name} on ${slug}: ${result.error || "Unknown"}`);
          appendLog({ type: "error", summary: `${step.name} failed on ${slug}: ${result.error || "Unknown"}`, slug, step: step.id });
        }
      } catch (e) {
        if (e instanceof SkipStepError) {
          updateAssignment(state, assignment.id, { status: "skipped", error: e.message });
          totalSkipped++;
          appendLog({ type: "step", summary: `Skipped ${step.name} on ${slug}: ${e.message}`, slug, step: step.id });
        } else {
          const msg = e instanceof Error ? e.message : String(e);
          updateAssignment(state, assignment.id, { status: "failed", finishedAt: (/* @__PURE__ */ new Date()).toISOString(), error: msg });
          totalFailed++;
          errors.push(`${step.name} on ${slug}: ${msg}`);
          appendLog({ type: "error", summary: `${step.name} error on ${slug}: ${msg}`, slug, step: step.id });
        }
      }
    }
  }
  const currentPhase = state.currentPhase;
  for (const phase of ["intake", "diagnostic", "discovery", "synthesis", "final"]) {
    if (isPhaseComplete(state, phase)) {
      state.currentPhase = phase;
    }
  }
  const allComplete = isPhaseComplete(state, "final");
  state.status = allComplete ? "completed" : totalFailed > 0 ? "failed" : "completed";
  const duration = Date.now() - started;
  writeBrain({ lastRun: { timestamp: (/* @__PURE__ */ new Date()).toISOString(), duration, postsProcessed: slugs.length, errors: totalFailed, totalChanges } });
  saveState(state);
  return { succeeded: totalSucceeded, failed: totalFailed, skipped: totalSkipped, totalChanges, errors };
}
function resolveDependencyOrder() {
  const visited = /* @__PURE__ */ new Set();
  const result = [];
  const stepMap = new Map(ALL_STEPS.map((s) => [s.id, s]));
  function visit(id) {
    if (visited.has(id)) return;
    visited.add(id);
    const step = stepMap.get(id);
    if (!step) return;
    for (const dep of step.dependsOn) {
      visit(dep);
    }
    result.push(step);
  }
  for (const step of ALL_STEPS) {
    visit(step.id);
  }
  return result;
}
function printPipelineStatus() {
  const state = loadState();
  console.log("\n\u{1F4CA} Pipeline Status");
  console.log(`   Status: ${state.status}`);
  console.log(`   Current phase: ${state.currentPhase}`);
  console.log(`   Total assignments: ${state.assignments.length}`);
  console.log("");
  const phases = ["intake", "diagnostic", "discovery", "synthesis", "final"];
  for (const phase of phases) {
    const phaseSteps = getPhaseSteps(phase);
    const phaseAssignments = state.assignments.filter((a) => phaseSteps.some((s) => s.id === a.stepId));
    if (phaseAssignments.length === 0) continue;
    const succeeded = phaseAssignments.filter((a) => a.status === "succeeded").length;
    const failed = phaseAssignments.filter((a) => a.status === "failed").length;
    const skipped = phaseAssignments.filter((a) => a.status === "skipped").length;
    const pending = phaseAssignments.filter((a) => a.status === "proposed" || a.status === "queued").length;
    console.log(`   \u{1F4C1} ${phase.toUpperCase()}: ${succeeded} done, ${failed} failed, ${skipped} skipped, ${pending} pending`);
    const recent = phaseAssignments.slice(-3);
    for (const a of recent) {
      const icon = a.status === "succeeded" ? "\u2705" : a.status === "failed" ? "\u274C" : a.status === "skipped" ? "\u23ED" : "\u23F3";
      console.log(`     ${icon} ${a.stepName} on ${a.slug} \u2014 ${a.status}${a.changes?.length ? ` (${a.changes.length} changes)` : ""}`);
    }
  }
}
var STATE_PATH, stepRunners, customAgentStepRunner;
var init_orchestrator = __esm({
  "lib/orchestrator/index.ts"() {
    "use strict";
    init_agents();
    init_brain();
    init_degradation();
    init_types3();
    STATE_PATH = () => path30.join(process.cwd(), ".seoflow", "data", "pipeline-state.json");
    stepRunners = /* @__PURE__ */ new Map();
    customAgentStepRunner = null;
  }
});

// lib/pexels-client.ts
import https3 from "https";
function fetchPexelsImage(query) {
  const apiKey = process.env.PEXELS_API_KEY;
  if (!apiKey) return Promise.resolve(null);
  return new Promise((resolve) => {
    const url = `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=3&orientation=landscape`;
    const req = https3.get(url, { headers: { Authorization: apiKey } }, (res) => {
      let data = "";
      res.on("data", (d) => data += d);
      res.on("end", () => {
        try {
          const json = JSON.parse(data);
          const photo = json.photos?.[0];
          if (!photo) return resolve(null);
          resolve({
            url: photo.src.large2x,
            alt: photo.alt || query,
            photographer: photo.photographer,
            credit: `${photo.photographer} / Pexels`,
            source: "pexels"
          });
        } catch {
          resolve(null);
        }
      });
    });
    req.on("error", () => resolve(null));
    req.setTimeout(8e3, () => {
      req.destroy();
      resolve(null);
    });
  });
}
function fetchUnsplashImage(query) {
  const apiKey = process.env.UNSPLASH_API_KEY || process.env.NEXT_PUBLIC_UNSPLASH_ACCESS_KEY;
  if (!apiKey) return Promise.resolve(null);
  return new Promise((resolve) => {
    const url = `https://api.unsplash.com/search/photos?query=${encodeURIComponent(query)}&per_page=3&orientation=landscape`;
    const req = https3.get(url, { headers: { Authorization: `Client-ID ${apiKey}` } }, (res) => {
      let data = "";
      res.on("data", (d) => data += d);
      res.on("end", () => {
        try {
          const json = JSON.parse(data);
          const photo = json.results?.[0];
          if (!photo) return resolve(null);
          resolve({
            url: photo.urls.regular,
            alt: photo.alt_description || query,
            photographer: photo.user.name,
            credit: `${photo.user.name} / Unsplash`,
            source: "unsplash"
          });
        } catch {
          resolve(null);
        }
      });
    });
    req.on("error", () => resolve(null));
    req.setTimeout(8e3, () => {
      req.destroy();
      resolve(null);
    });
  });
}
async function fetchBestImage(query) {
  const pexels = await fetchPexelsImage(query);
  if (pexels) return pexels;
  return fetchUnsplashImage(query);
}
var init_pexels_client = __esm({
  "lib/pexels-client.ts"() {
    "use strict";
  }
});

// lib/imagekit-client.ts
import https4 from "https";
function hasImageKit() {
  const cfg = getImageKitConfig();
  if (!cfg) return false;
  const key = process.env[cfg.privateKeyEnv || "IMAGEKIT_PRIVATE_KEY"];
  return !!key;
}
function download(url) {
  return new Promise((resolve) => {
    const req = https4.get(url, (res) => {
      if (res.statusCode && res.statusCode >= 400) return resolve(null);
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => resolve(Buffer.concat(chunks)));
    });
    req.on("error", () => resolve(null));
    req.setTimeout(1e4, () => {
      req.destroy();
      resolve(null);
    });
  });
}
async function uploadToImageKit(sourceUrl, fileName) {
  const cfg = getImageKitConfig();
  if (!cfg) return null;
  const privateKey = process.env[cfg.privateKeyEnv || "IMAGEKIT_PRIVATE_KEY"];
  if (!privateKey) return null;
  const buffer = await download(sourceUrl);
  if (!buffer) return null;
  const boundary = `----seoflow${Date.now().toString(36)}`;
  const folder = cfg.folder || "/blog";
  const parts = [];
  const field = (name, value) => Buffer.from(`--${boundary}\r
Content-Disposition: form-data; name="${name}"\r
\r
${value}\r
`);
  parts.push(field("fileName", fileName));
  parts.push(field("folder", folder));
  parts.push(field("useUniqueFileName", "true"));
  parts.push(Buffer.from(`--${boundary}\r
Content-Disposition: form-data; name="file"; filename="${fileName}"\r
Content-Type: application/octet-stream\r
\r
`));
  parts.push(buffer);
  parts.push(Buffer.from(`\r
--${boundary}--\r
`));
  const body = Buffer.concat(parts);
  const auth = Buffer.from(`${privateKey}:`).toString("base64");
  return new Promise((resolve) => {
    const req = https4.request(
      {
        hostname: "upload.imagekit.io",
        path: "/api/v1/files/upload",
        method: "POST",
        headers: {
          Authorization: `Basic ${auth}`,
          "Content-Type": `multipart/form-data; boundary=${boundary}`,
          "Content-Length": body.length
        }
      },
      (res) => {
        let data = "";
        res.on("data", (d) => data += d);
        res.on("end", () => {
          try {
            const json = JSON.parse(data);
            resolve(json.url || null);
          } catch {
            resolve(null);
          }
        });
      }
    );
    req.on("error", () => resolve(null));
    req.setTimeout(15e3, () => {
      req.destroy();
      resolve(null);
    });
    req.write(body);
    req.end();
  });
}
var init_imagekit_client = __esm({
  "lib/imagekit-client.ts"() {
    "use strict";
    init_config();
  }
});

// lib/ubersuggest-client.ts
import fs31 from "fs";
import path31 from "path";
function cachePath() {
  return loadConfig().keywordCachePath;
}
function loadCache() {
  try {
    const p = cachePath();
    if (fs31.existsSync(p)) {
      return JSON.parse(fs31.readFileSync(p, "utf8"));
    }
  } catch {
  }
  return [];
}
function saveCache(cache) {
  fs31.writeFileSync(cachePath(), JSON.stringify(cache, null, 2));
}
function findRoot3() {
  let dir = process.cwd();
  for (let i = 0; i < 10; i++) {
    if (fs31.existsSync(path31.join(dir, "seoflow.config.json"))) return dir;
    const p = path31.dirname(dir);
    if (p === dir) break;
    dir = p;
  }
  return process.cwd();
}
async function researchKeywords(seed, slug, context) {
  const cache = loadCache();
  const cached = cache.find((c) => c.slug === slug && c.seed === seed);
  if (cached) {
    console.log(`     \u{1F4CA} Ubersuggest: using cached results for "${seed}" (cached: ${cached.cachedAt})`);
    return cached.result;
  }
  try {
    const result = await aiFallbackResearch(seed, context);
    if (result) {
      cacheKeywordResults(slug, seed, result);
      console.log(`     \u{1F916} AI fallback: keyword research generated via AI for "${seed}"`);
      return result;
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.log(`     \u26A0\uFE0F AI fallback failed for "${seed}": ${msg}`);
  }
  printMcpCommand(seed, slug, context);
  return {
    focusKeyword: seed,
    suggestions: [],
    relatedKeywords: [],
    searchVolume: 0,
    difficulty: 0,
    clusterScore: 0,
    source: "unavailable"
  };
}
function cacheKeywordResults(slug, seed, result) {
  const cache = loadCache();
  const existing = cache.findIndex((c) => c.slug === slug && c.seed === seed);
  const entry = {
    slug,
    seed,
    result,
    cachedAt: (/* @__PURE__ */ new Date()).toISOString().split("T")[0]
  };
  if (existing !== -1) {
    cache[existing] = entry;
  } else {
    cache.push(entry);
  }
  saveCache(cache);
  console.log(`     \u{1F4BE} Saved keyword research to cache: ${cachePath()}`);
}
async function aiFallbackResearch(seed, context) {
  console.log(`     \u{1F50D} AI fallback: researching "${seed}"...`);
  const provider = await selectProvider();
  const result = await provider.chat({
    tier: "routing",
    systemPrompt: "You are an SEO keyword research expert. Return ONLY valid JSON.",
    messages: [{
      role: "user",
      content: `Generate keyword research for the seed keyword '${seed}' in the context of '${context}'. Return a JSON object with: focusKeyword, searchVolume (number, estimate), difficulty (number 1-100, estimate), relatedKeywords (array of {keyword, volume, difficulty}), suggestions (array of {keyword, volume, difficulty, cpc (string), intent (string)}). Return ONLY valid JSON.`
    }],
    temperature: 0.3
  });
  if (!result?.text) return null;
  const text = result.text.trim();
  const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const jsonStr = jsonMatch ? jsonMatch[1] : text;
  const parsed = JSON.parse(jsonStr);
  return {
    focusKeyword: parsed.focusKeyword || seed,
    suggestions: (parsed.suggestions || []).map((s) => ({
      keyword: s.keyword ?? seed,
      volume: s.volume ?? 0,
      difficulty: s.difficulty ?? 0,
      cpc: s.cpc ?? "0",
      intent: s.intent ?? ""
    })),
    relatedKeywords: (parsed.relatedKeywords || []).map(
      (r) => typeof r === "string" ? r : r.keyword ?? ""
    ),
    searchVolume: parsed.searchVolume ?? 0,
    difficulty: parsed.difficulty ?? 0,
    clusterScore: parsed.clusterScore ?? 0,
    source: "ai-fallback"
  };
}
function printMcpCommand(seed, slug, context) {
  const divider = "\u2500".repeat(60);
  console.log(`
${divider}`);
  console.log(`     \u{1F511} KEYWORD RESEARCH NEEDED`);
  console.log(`${divider}`);
  console.log(`     Post: ${slug}`);
  console.log(`     Seed: "${seed}"`);
  console.log(`     Context: ${context || "travel blog post"}`);
  console.log(``);
  console.log(`     The Ubersuggest MCP uses OAuth and can only be called`);
  console.log(`     from within a Claude Code session.`);
  console.log(``);
  console.log(`     Step 1: Run this command in this Claude session:`);
  console.log(`     ${"".padEnd(5)}mcp__ubersuggest__keyword_ideas on "${seed}"`);
  console.log(``);
  console.log(`     Step 2: Save the result to data/keyword-research-cache.json:`);
  console.log(`     ${"".padEnd(5)}{"slug":"${slug}","seed":"${seed}","result":<MCP response>,"cachedAt":"$(date +%Y-%m-%d)"}`);
  console.log(`
${divider}
`);
}
var ROOT2;
var init_ubersuggest_client = __esm({
  "lib/ubersuggest-client.ts"() {
    "use strict";
    init_config();
    init_providers();
    ROOT2 = findRoot3();
  }
});

// lib/semrush-client.ts
function getDatabase() {
  return process.env.SEMRUSH_DATABASE || process.env.SEOFLOW_DATABASE || "us";
}
function parseSemrushCsv(text) {
  const lines = text.trim().split("\n");
  if (lines.length < 2) return [];
  const headers = lines[0].split(";").map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const values = line.split(";");
    const obj = { _raw: line };
    headers.forEach((h, i) => {
      obj[h] = (values[i] || "").trim();
    });
    return obj;
  });
}
function rowToKeyword(row) {
  const cleanKd = Number(String(row["Kd"] || "0").replace(/\+$/, "").trim());
  return {
    keyword: String(row["Ph"] || row["Phrase"] || ""),
    searchVolume: Number(row["Nq"] || 0),
    difficulty: cleanKd,
    cpc: Number(row["Cp"] || 0),
    competition: Number(row["Co"] || 0)
  };
}
async function researchKeywords2(seed, context = "") {
  return SEMrushClient.researchKeywords(seed, context);
}
var SEMRUSH_API, SEMrushClient;
var init_semrush_client = __esm({
  "lib/semrush-client.ts"() {
    "use strict";
    SEMRUSH_API = "https://api.semrush.com/";
    SEMrushClient = class {
      /**
       * Check if SEMrush API key is available
       */
      static hasKey() {
        return !!process.env.SEMRUSH_API_KEY;
      }
      /**
       * Research keywords using SEMrush API.
       * Fetches metrics for the seed + related keyword ideas.
       */
      static async researchKeywords(seed, context = "") {
        if (!this.hasKey()) {
          return this.fallbackResearch(seed);
        }
        try {
          const key = process.env.SEMRUSH_API_KEY;
          const database = getDatabase();
          const exportColumns = "Ph,Nq,Cp,Kd,Co";
          const overviewParams = new URLSearchParams();
          overviewParams.set("type", "phrase_this");
          overviewParams.set("key", key);
          overviewParams.set("phrase", seed);
          overviewParams.set("export_columns", exportColumns);
          overviewParams.set("database", database);
          const overviewResp = await fetch(`${SEMRUSH_API}?${overviewParams.toString()}`, {
            headers: { "Accept": "text/csv" }
          });
          const overviewText = await overviewResp.text();
          if (overviewText.startsWith("ERROR")) {
            console.error(`SEMrush phrase_this failed: ${overviewText.split("\n")[0]}`);
            return this.fallbackResearch(seed);
          }
          const overviewRows = parseSemrushCsv(overviewText);
          const seedData = overviewRows[0] ? rowToKeyword(overviewRows[0]) : null;
          const relatedParams = new URLSearchParams();
          relatedParams.set("type", "phrase_related");
          relatedParams.set("key", key);
          relatedParams.set("phrase", seed);
          relatedParams.set("export_columns", exportColumns);
          relatedParams.set("display_limit", "10");
          relatedParams.set("database", database);
          const relatedResp = await fetch(`${SEMRUSH_API}?${relatedParams.toString()}`, {
            headers: { "Accept": "text/csv" }
          });
          const relatedText = await relatedResp.text();
          let relatedKeywords = [];
          if (!relatedText.startsWith("ERROR")) {
            const relatedRows = parseSemrushCsv(relatedText);
            relatedKeywords = relatedRows.map(rowToKeyword).filter((kw) => kw.keyword && kw.keyword !== seed).slice(0, 10);
          } else {
            console.error(`SEMrush phrase_related failed: ${relatedText.split("\n")[0]}`);
          }
          if (!seedData) {
            return {
              focusKeyword: seed,
              searchVolume: 0,
              difficulty: 0,
              relatedKeywords,
              source: relatedKeywords.length > 0 ? "semrush" : "fallback"
            };
          }
          return {
            focusKeyword: seedData.keyword,
            searchVolume: seedData.searchVolume,
            difficulty: seedData.difficulty,
            relatedKeywords,
            source: "semrush"
          };
        } catch (error) {
          console.error("SEMrush research error:", error?.message);
          return this.fallbackResearch(seed);
        }
      }
      /**
       * Fallback research using basic keyword extraction
       */
      static fallbackResearch(seed) {
        return {
          focusKeyword: seed,
          searchVolume: 0,
          difficulty: 0,
          relatedKeywords: [],
          source: "fallback"
        };
      }
    };
  }
});

// lib/ahrefs-client.ts
function getCountry() {
  return process.env.AHREFS_COUNTRY || process.env.SEOFLOW_COUNTRY || "us";
}
function parseAhrefsKeyword(kw) {
  return {
    keyword: String(kw.keyword || ""),
    searchVolume: Number(kw.volume ?? 0),
    difficulty: Number(kw.difficulty ?? 0),
    cpc: Number(kw.cpc ?? 0),
    competition: 0,
    // not directly returned by Ahrefs
    traffic: Number(kw.clicks ?? 0),
    globalVolume: Number(kw.volume ?? 0)
  };
}
async function researchKeywords3(seed, context = "") {
  return AhrefsClient.researchKeywords(seed, context);
}
var AHREFS_BASE, AhrefsClient;
var init_ahrefs_client = __esm({
  "lib/ahrefs-client.ts"() {
    "use strict";
    AHREFS_BASE = "https://api.ahrefs.com/v3";
    AhrefsClient = class {
      /**
       * Check if Ahrefs API key is available
       */
      static hasKey() {
        return !!process.env.AHREFS_API_KEY;
      }
      /**
       * Research keywords using Ahrefs v3 API.
       * Fetches metrics for the seed + matching terms for related keywords.
       */
      static async researchKeywords(seed, context = "") {
        if (!this.hasKey()) {
          return this.fallbackResearch(seed);
        }
        try {
          const token = process.env.AHREFS_API_KEY;
          const country = getCountry();
          const headers = {
            "Authorization": `Bearer ${token}`,
            "Accept": "application/json"
          };
          const overviewUrl = new URL(`${AHREFS_BASE}/keywords-explorer/overview`);
          const params = overviewUrl.searchParams;
          params.set("keywords", seed);
          params.set("country", country);
          params.set("select", "keyword,volume,difficulty,cpc,clicks,cps");
          params.set("output", "json");
          const overviewResp = await fetch(overviewUrl.toString(), { headers });
          if (!overviewResp.ok) {
            const text = await overviewResp.text().catch(() => "");
            console.error(`Ahrefs overview failed: ${overviewResp.status} ${overviewResp.statusText}`, text.slice(0, 200));
            return this.fallbackResearch(seed);
          }
          const overview = await overviewResp.json();
          const seedData = overview.keywords?.[0] ?? {};
          const matchingUrl = new URL(`${AHREFS_BASE}/keywords-explorer/matching-terms`);
          const mParams = matchingUrl.searchParams;
          mParams.set("keyword", seed);
          mParams.set("country", country);
          mParams.set("select", "keyword,volume,difficulty,cpc,clicks,cps");
          mParams.set("limit", "10");
          mParams.set("output", "json");
          const matchingResp = await fetch(matchingUrl.toString(), { headers });
          let relatedKeywords = [];
          if (matchingResp.ok) {
            const matching = await matchingResp.json();
            if (Array.isArray(matching.keywords)) {
              relatedKeywords = matching.keywords.filter((k) => k.keyword && k.keyword !== seed).slice(0, 10).map((k) => parseAhrefsKeyword(k));
            }
          } else {
            console.error(`Ahrefs matching-terms failed: ${matchingResp.status} \u2014 continuing without related keywords`);
          }
          return {
            focusKeyword: String(seedData.keyword ?? seed),
            searchVolume: Number(seedData.volume ?? 0),
            difficulty: Number(seedData.difficulty ?? 0),
            relatedKeywords,
            source: "ahrefs"
          };
        } catch (error) {
          console.error("Ahrefs research error:", error?.message);
          return this.fallbackResearch(seed);
        }
      }
      /**
       * Fallback research using basic keyword extraction
       */
      static fallbackResearch(seed) {
        return {
          focusKeyword: seed,
          searchVolume: 0,
          difficulty: 0,
          relatedKeywords: [],
          source: "fallback"
        };
      }
    };
  }
});

// lib/schema.ts
var schema_exports = {};
__export(schema_exports, {
  detectSchemaType: () => detectSchemaType,
  extractSchema: () => extractSchema,
  formatSchema: () => formatSchema,
  generateArticleSchema: () => generateArticleSchema,
  generateBlogPostingSchema: () => generateBlogPostingSchema,
  generateCourseSchema: () => generateCourseSchema,
  generateDiscussionForumPostingSchema: () => generateDiscussionForumPostingSchema,
  generateEventSchema: () => generateEventSchema,
  generateFAQSchema: () => generateFAQSchema,
  generateJobPostingSchema: () => generateJobPostingSchema,
  generateLocalBusinessSchema: () => generateLocalBusinessSchema,
  generateNewsArticleSchema: () => generateNewsArticleSchema,
  generateOrganizationSchema: () => generateOrganizationSchema,
  generateProductSchema: () => generateProductSchema,
  generateReviewSchema: () => generateReviewSchema,
  generateSchema: () => generateSchema,
  generateServiceSchema: () => generateServiceSchema,
  generateTravelGuideSchema: () => generateTravelGuideSchema,
  generateWebPageSchema: () => generateWebPageSchema,
  generateWebSiteSchema: () => generateWebSiteSchema,
  processSchema: () => processSchema,
  validateSchema: () => validateSchema
});
function resolveAuthor(fm) {
  return fm.author || getSiteAuthor() || "Unknown";
}
function resolveDate(fm) {
  return fm.date || fm.publishedDate || fm.datePublished || fm.lastModified || (/* @__PURE__ */ new Date()).toISOString().split("T")[0];
}
function resolvePageUrl(fm) {
  const base = getSiteUrl().replace(/^https?:\/\//, "").replace(/\/+$/, "");
  if (!fm.slug) return `https://${base}`;
  return fm.pillar ? `https://${base}/${fm.pillar}/${fm.slug}` : `https://${base}/${fm.slug}`;
}
function detectSchemaType(fm, content) {
  if (fm.schema) {
    const schema = fm.schema.toLowerCase();
    if (schema.includes("faq")) return "FAQPage";
    if (schema.includes("product")) return "Product";
    if (schema.includes("local")) return "LocalBusiness";
    if (schema.includes("travel") || schema.includes("guide")) return "TravelGuide";
    if (schema.includes("review")) return "Review";
    if (schema.includes("blog")) return "BlogPosting";
    if (schema.includes("news")) return "NewsArticle";
    if (schema.includes("service")) return "Service";
    if (schema.includes("event")) return "Event";
    if (schema.includes("job")) return "JobPosting";
    if (schema.includes("course")) return "Course";
    if (schema.includes("forum")) return "DiscussionForumPosting";
    if (schema.includes("organization")) return "Organization";
    if (schema.includes("website")) return "WebSite";
    if (schema.includes("webpage")) return "WebPage";
    if (schema.includes("article")) return "Article";
  }
  const title = (fm.title || "").toLowerCase();
  const tags = (fm.tags || []).join(" ").toLowerCase();
  const contentLower = content.toLowerCase();
  if (title.includes("review") || tags.includes("review") || contentLower.includes("review")) {
    return "Review";
  }
  if (title.includes("faq") || title.includes("questions") || contentLower.includes("faq")) {
    return "FAQPage";
  }
  if (title.includes("guide") || title.includes("things to do") || title.includes("tips")) {
    return "TravelGuide";
  }
  if (title.includes("blog") || contentLower.includes("blog")) {
    return "BlogPosting";
  }
  if (title.includes("news") || contentLower.includes("breaking") || contentLower.includes("news")) {
    return "NewsArticle";
  }
  return "Article";
}
function generateArticleSchema(fm) {
  const schema = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: fm.title || "",
    description: fm.description || "",
    author: {
      "@type": "Person",
      name: resolveAuthor(fm)
    },
    datePublished: resolveDate(fm),
    dateModified: resolveDate(fm),
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": resolvePageUrl(fm)
    }
  };
  if (fm.category) {
    schema.articleSection = fm.category;
  }
  if (fm.tags && fm.tags.length > 0) {
    schema.keywords = fm.tags.join(", ");
  }
  return schema;
}
function generateFAQSchema(fm, content) {
  const faqSections = extractFAQSections(content);
  const schema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqSections.map((section) => ({
      "@type": "Question",
      name: section.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: section.answer
      }
    }))
  };
  return schema;
}
function generateProductSchema(fm) {
  const schema = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: fm.title || "",
    description: fm.description || ""
  };
  if (fm.price) {
    schema.offers = {
      "@type": "Offer",
      price: fm.price,
      priceCurrency: "USD",
      // Default
      availability: "https://schema.org/InStock"
    };
  }
  if (fm.rating) {
    schema.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: fm.rating,
      reviewCount: fm.reviewCount || 0
    };
  }
  return schema;
}
function generateLocalBusinessSchema(fm) {
  const schema = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: fm.title || "",
    description: fm.description || ""
  };
  if (fm.address) {
    schema.address = {
      "@type": "PostalAddress",
      streetAddress: fm.address.street || "",
      addressLocality: fm.address.city || "",
      addressRegion: fm.address.state || "",
      postalCode: fm.address.zip || "",
      addressCountry: fm.address.country || "US"
    };
  }
  if (fm.phone) {
    schema.telephone = fm.phone;
  }
  if (fm.geo) {
    schema.geo = {
      "@type": "GeoCoordinates",
      latitude: fm.geo.latitude,
      longitude: fm.geo.longitude
    };
  }
  return schema;
}
function generateTravelGuideSchema(fm) {
  const schema = {
    "@context": "https://schema.org",
    "@type": "TravelGuide",
    name: fm.title || "",
    description: fm.description || "",
    destination: fm.category || fm.tags?.[0] || ""
  };
  return schema;
}
function generateReviewSchema(fm) {
  const schema = {
    "@context": "https://schema.org",
    "@type": "Review",
    itemReviewed: {
      "@type": "Product",
      name: fm.title || ""
    },
    author: {
      "@type": "Person",
      name: resolveAuthor(fm)
    },
    datePublished: resolveDate(fm)
  };
  if (fm.rating) {
    schema.reviewRating = {
      "@type": "Rating",
      ratingValue: fm.rating,
      bestRating: 5
    };
  }
  return schema;
}
function extractFAQSections(content) {
  const faqs = [];
  const faqPattern = /###?\s*Q:?\s*(.*?)(?:\n|$)([\s\S]*?)(?=###?\s*Q:|$)/g;
  let match;
  while ((match = faqPattern.exec(content)) !== null) {
    const question = match[1].trim();
    const answer = match[2].trim();
    if (question && answer) {
      faqs.push({ question, answer });
    }
  }
  return faqs;
}
function generateWebSiteSchema(fm) {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: fm.siteName || "",
    url: fm.siteUrl || "",
    potentialAction: {
      "@type": "SearchAction",
      target: `${fm.siteUrl || ""}/search?q={search_term_string}`,
      "query-input": "required name=search_term_string"
    }
  };
}
function generateWebPageSchema(fm) {
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: fm.title || "",
    description: fm.description || "",
    url: resolvePageUrl(fm)
  };
}
function generateOrganizationSchema(fm) {
  const schema = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: fm.organization || "",
    url: fm.siteUrl || ""
  };
  if (fm.logo) {
    schema.logo = fm.logo;
  }
  if (fm.contactEmail || fm.phone) {
    schema.contactPoint = {
      "@type": "ContactPoint",
      telephone: fm.phone || "",
      email: fm.contactEmail || "",
      contactType: "customer service"
    };
  }
  if (fm.socialLinks) {
    schema.sameAs = Object.values(fm.socialLinks);
  }
  return schema;
}
function generateBlogPostingSchema(fm) {
  const schema = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: fm.title || "",
    description: fm.description || "",
    author: {
      "@type": "Person",
      name: resolveAuthor(fm)
    },
    datePublished: resolveDate(fm),
    dateModified: resolveDate(fm),
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": resolvePageUrl(fm)
    }
  };
  if (fm.category) {
    schema.articleSection = fm.category;
  }
  if (fm.tags && fm.tags.length > 0) {
    schema.keywords = fm.tags.join(", ");
  }
  return schema;
}
function generateNewsArticleSchema(fm) {
  const schema = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: fm.title || "",
    description: fm.description || "",
    author: {
      "@type": "Person",
      name: resolveAuthor(fm)
    },
    datePublished: resolveDate(fm),
    dateModified: resolveDate(fm),
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": resolvePageUrl(fm)
    },
    publisher: {
      "@type": "Organization",
      name: fm.organization || "",
      logo: {
        "@type": "ImageObject",
        url: fm.logo || ""
      }
    }
  };
  if (fm.category) {
    schema.articleSection = fm.category;
  }
  if (fm.tags && fm.tags.length > 0) {
    schema.keywords = fm.tags.join(", ");
  }
  return schema;
}
function generateServiceSchema(fm) {
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    name: fm.title || "",
    description: fm.description || "",
    provider: {
      "@type": "Organization",
      name: fm.organization || ""
    }
  };
}
function generateEventSchema(fm) {
  const schema = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: fm.title || "",
    description: fm.description || "",
    startDate: fm.startDate || "",
    endDate: fm.endDate || ""
  };
  if (fm.location) {
    schema.location = {
      "@type": "Place",
      name: fm.location.name || "",
      address: {
        "@type": "PostalAddress",
        streetAddress: fm.location.street || "",
        addressLocality: fm.location.city || "",
        addressRegion: fm.location.state || "",
        postalCode: fm.location.zip || "",
        addressCountry: fm.location.country || "US"
      }
    };
  }
  return schema;
}
function generateJobPostingSchema(fm) {
  const schema = {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: fm.title || "",
    description: fm.description || "",
    datePosted: fm.date || (/* @__PURE__ */ new Date()).toISOString().split("T")[0],
    employmentType: fm.employmentType || "FULL_TIME"
  };
  if (fm.location) {
    schema.jobLocation = {
      "@type": "Place",
      address: {
        "@type": "PostalAddress",
        streetAddress: fm.location.street || "",
        addressLocality: fm.location.city || "",
        addressRegion: fm.location.state || "",
        postalCode: fm.location.zip || "",
        addressCountry: fm.location.country || "US"
      }
    };
  }
  if (fm.salary) {
    schema.baseSalary = {
      "@type": "MonetaryAmount",
      currency: fm.salary.currency || "USD",
      value: {
        "@type": "QuantitativeValue",
        minValue: fm.salary.min || 0,
        maxValue: fm.salary.max || 0,
        unitText: "YEAR"
      }
    };
  }
  return schema;
}
function generateCourseSchema(fm) {
  return {
    "@context": "https://schema.org",
    "@type": "Course",
    name: fm.title || "",
    description: fm.description || "",
    provider: {
      "@type": "Organization",
      name: fm.organization || ""
    }
  };
}
function generateDiscussionForumPostingSchema(fm) {
  return {
    "@context": "https://schema.org",
    "@type": "DiscussionForumPosting",
    headline: fm.title || "",
    description: fm.description || "",
    author: {
      "@type": "Person",
      name: resolveAuthor(fm)
    },
    datePublished: resolveDate(fm),
    dateModified: resolveDate(fm)
  };
}
function generateSchema(fm, content) {
  const type = detectSchemaType(fm, content);
  switch (type) {
    case "FAQPage":
      return generateFAQSchema(fm, content);
    case "Product":
      return generateProductSchema(fm);
    case "LocalBusiness":
      return generateLocalBusinessSchema(fm);
    case "TravelGuide":
      return generateTravelGuideSchema(fm);
    case "Review":
      return generateReviewSchema(fm);
    case "BlogPosting":
      return generateBlogPostingSchema(fm);
    case "NewsArticle":
      return generateNewsArticleSchema(fm);
    case "Service":
      return generateServiceSchema(fm);
    case "Event":
      return generateEventSchema(fm);
    case "JobPosting":
      return generateJobPostingSchema(fm);
    case "Course":
      return generateCourseSchema(fm);
    case "DiscussionForumPosting":
      return generateDiscussionForumPostingSchema(fm);
    case "Organization":
      return generateOrganizationSchema(fm);
    case "WebSite":
      return generateWebSiteSchema(fm);
    case "WebPage":
      return generateWebPageSchema(fm);
    case "Article":
    default:
      return generateArticleSchema(fm);
  }
}
function validateSchema(schema) {
  const errors = [];
  const warnings = [];
  if (!schema["@context"] || schema["@context"] !== "https://schema.org") {
    errors.push("Missing or invalid @context");
  }
  if (!schema["@type"]) {
    errors.push("Missing @type");
  }
  const deprecatedTypes = ["HowTo", "SpecialAnnouncement", "CourseInfo", "EstimatedSalary", "LearningVideo", "ClaimReview", "VehicleListing", "PracticeProblem", "Dataset"];
  if (deprecatedTypes.includes(schema["@type"])) {
    errors.push(`${schema["@type"]} is a deprecated schema type and should not be used`);
  }
  if (schema["@type"] === "FAQPage") {
    warnings.push("FAQPage no longer appears as a rich result (Google May 2026 update), but still aids AI entity resolution");
  }
  switch (schema["@type"]) {
    case "Article":
    case "BlogPosting":
    case "NewsArticle":
      if (!schema.headline || schema.headline.length < 5) {
        errors.push(`${schema["@type"]} must have a valid headline`);
      }
      if (!schema.description || schema.description.length < 20) {
        errors.push(`${schema["@type"]} must have a valid description`);
      }
      if (!schema.author) {
        errors.push(`${schema["@type"]} must have an author`);
      }
      if (!schema.datePublished) {
        errors.push(`${schema["@type"]} must have a publication date`);
      }
      break;
    case "FAQPage":
      if (!schema.mainEntity || !Array.isArray(schema.mainEntity) || schema.mainEntity.length === 0) {
        errors.push("FAQPage must have at least one question");
      } else {
        schema.mainEntity.forEach((faq, idx) => {
          if (!faq["@type"] || faq["@type"] !== "Question") {
            errors.push(`FAQ ${idx + 1}: Must be a Question type`);
          }
          if (!faq.name || faq.name.length < 5) {
            errors.push(`FAQ ${idx + 1}: Question must be at least 5 characters`);
          }
          if (!faq.acceptedAnswer || !faq.acceptedAnswer.text) {
            errors.push(`FAQ ${idx + 1}: Must have an accepted answer`);
          }
        });
      }
      break;
    case "Product":
      if (!schema.name || schema.name.length < 2) {
        errors.push("Product must have a name");
      }
      if (!schema.description || schema.description.length < 20) {
        errors.push("Product must have a valid description");
      }
      if (schema.offers) {
        if (!schema.offers.price) {
          warnings.push("Product should have an offers.price for merchant listings");
        }
        if (!schema.offers.priceCurrency) {
          warnings.push("Product should have an offers.priceCurrency for merchant listings");
        }
      }
      break;
    case "Review":
      if (!schema.itemReviewed) {
        errors.push("Review must have an itemReviewed");
      }
      if (!schema.author) {
        errors.push("Review must have an author");
      }
      if (!schema.datePublished) {
        errors.push("Review must have a publication date");
      }
      if (!schema.reviewRating || !schema.reviewRating.ratingValue) {
        errors.push("Review must have a reviewRating with ratingValue");
      }
      break;
    case "LocalBusiness":
      if (!schema.name || schema.name.length < 2) {
        errors.push("LocalBusiness must have a name");
      }
      if (!schema.description || schema.description.length < 20) {
        errors.push("LocalBusiness must have a valid description");
      }
      if (!schema.address) {
        warnings.push("LocalBusiness should have an address");
      }
      if (!schema.telephone) {
        warnings.push("LocalBusiness should have a telephone");
      }
      break;
    case "WebSite":
      if (!schema.name || schema.name.length < 2) {
        errors.push("WebSite must have a name");
      }
      if (!schema.url || !schema.url.startsWith("http")) {
        errors.push("WebSite must have a valid URL");
      }
      break;
    case "WebPage":
      if (!schema.name || schema.name.length < 2) {
        errors.push("WebPage must have a name");
      }
      if (!schema.url || !schema.url.startsWith("http")) {
        errors.push("WebPage must have a valid URL");
      }
      break;
  }
  Object.entries(schema).forEach(([key, value]) => {
    if (typeof value === "string" && value.includes("[")) {
      warnings.push(`Property ${key} contains placeholder text`);
    }
    if (typeof value === "string" && value.startsWith("/") && !value.startsWith("//")) {
      warnings.push(`Property ${key} should use absolute URL instead of relative path`);
    }
    if (key.includes("date") && typeof value === "string") {
      const datePattern = /^\d{4}-\d{2}-\d{2}$/;
      if (!datePattern.test(value) && key !== "description") {
        warnings.push(`Property ${key} should be in ISO 8601 format (YYYY-MM-DD)`);
      }
    }
  });
  return {
    valid: errors.length === 0,
    errors,
    warnings
  };
}
function formatSchema(schema) {
  return `<script type="application/ld+json">
${JSON.stringify(schema, null, 2)}
</script>`;
}
function extractSchema(content) {
  const schemaPattern = /<script type="application\/ld\+json">(.*?)<\/script>/s;
  const match = content.match(schemaPattern);
  if (match) {
    try {
      return JSON.parse(match[1]);
    } catch {
      return null;
    }
  }
  return null;
}
function processSchema(fm, content) {
  const existingSchema = extractSchema(content);
  const schema = existingSchema || generateSchema(fm, content);
  const validation = validateSchema(schema);
  let updatedContent = content;
  const schemaTag = formatSchema(schema);
  if (getSchemaInjectBody()) {
    if (existingSchema) {
      updatedContent = content.replace(/<script type="application\/ld\+json">.*?<\/script>/s, schemaTag);
    } else {
      if (content.includes("<head>")) {
        updatedContent = content.replace("<head>", `<head>
${schemaTag}`);
      } else {
        updatedContent = schemaTag + "\n" + content;
      }
    }
  }
  return {
    schema,
    isValid: validation.valid,
    errors: validation.errors,
    warnings: validation.warnings,
    updatedContent
  };
}
var init_schema = __esm({
  "lib/schema.ts"() {
    "use strict";
    init_config();
  }
});

// lib/technical/psi.ts
import { spawnSync as spawnSync4 } from "child_process";
import path32 from "path";
function getPSIInstance(apiKey) {
  if (!psiInstance) {
    psiInstance = new PageSpeedInsights(apiKey);
  }
  return psiInstance;
}
function validateUrl(url) {
  try {
    const scriptPath = path32.join(process.cwd(), "python", "url_safety.py");
    const result = spawnSync4(PythonManager.getPythonPath(), [scriptPath, "--url", url], {
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"]
    });
    return !result.error && result.status === 0;
  } catch {
    return false;
  }
}
var PageSpeedInsights, psiInstance;
var init_psi = __esm({
  "lib/technical/psi.ts"() {
    "use strict";
    init_python_manager();
    PageSpeedInsights = class {
      apiKey;
      constructor(apiKey) {
        this.apiKey = apiKey;
      }
      /**
       * Runs PageSpeed Insights for a URL
       */
      async run(url, strategy = "mobile") {
        try {
          if (!PythonManager.isPythonAvailable()) {
            return this.mockResult(url, strategy);
          }
          const args = [
            "--url",
            url,
            "--strategy",
            strategy
          ];
          if (this.apiKey) {
            args.push("--api-key", this.apiKey);
          }
          args.push("--json");
          const result = PythonManager.run({
            scriptName: "pagespeed_check",
            args,
            timeout: 6e4
          });
          if (result.code === 0) {
            return JSON.parse(result.stdout);
          } else {
            console.error("PSI check failed:", result.stderr);
            return this.mockResult(url, strategy);
          }
        } catch (error) {
          console.error("PSI check failed:", error.message);
          return this.mockResult(url, strategy);
        }
      }
      /**
       * Gets CrUX (Chrome User Experience Report) data for a URL
       */
      async getCrUX(url) {
        try {
          if (!PythonManager.isPythonAvailable()) {
            return this.mockCrUXResult(url);
          }
          const args = [
            "--url",
            url,
            "--crux-only"
          ];
          if (this.apiKey) {
            args.push("--api-key", this.apiKey);
          }
          args.push("--json");
          const result = PythonManager.run({
            scriptName: "pagespeed_check",
            args,
            timeout: 6e4
          });
          if (result.code === 0) {
            return JSON.parse(result.stdout);
          } else {
            console.error("CrUX check failed:", result.stderr);
            return this.mockCrUXResult(url);
          }
        } catch (error) {
          console.error("CrUX check failed:", error.message);
          return this.mockCrUXResult(url);
        }
      }
      /**
       * Gets LCP subparts breakdown
       */
      async getLCPBreakdown(url, strategy = "mobile") {
        try {
          if (!PythonManager.isPythonAvailable()) {
            return this.mockLCPBreakdown();
          }
          const args = [
            "--url",
            url,
            "--strategy",
            strategy
          ];
          if (this.apiKey) {
            args.push("--api-key", this.apiKey);
          }
          args.push("--json");
          const result = PythonManager.run({
            scriptName: "lcp_subparts",
            args,
            timeout: 6e4
          });
          if (result.code === 0) {
            return JSON.parse(result.stdout);
          } else {
            console.error("LCP breakdown failed:", result.stderr);
            return this.mockLCPBreakdown();
          }
        } catch (error) {
          console.error("LCP breakdown failed:", error.message);
          return this.mockLCPBreakdown();
        }
      }
      /**
       * Mocks PSI result for development/testing
       */
      mockResult(url, strategy) {
        console.warn(`[seoflow] WARNING: PSI measurement unavailable for ${url} \u2014 returning MOCK data (not a real audit).`);
        return {
          lcp: 1.8,
          inp: 150,
          cls: 0.05,
          fcp: 0.9,
          tbt: 120,
          score: 92,
          url,
          device: strategy,
          strategy,
          isMock: true
        };
      }
      /**
       * Mocks CrUX result
       */
      mockCrUXResult(url) {
        console.warn(`[seoflow] WARNING: CrUX data unavailable for ${url} \u2014 returning MOCK data (not real field data).`);
        return {
          lcp: 2.1,
          inp: 180,
          cls: 0.08,
          origin: new URL(url).origin,
          effectiveConnectionType: "4G",
          formFactor: "PHONE",
          isMock: true
        };
      }
      /**
       * Mocks LCP breakdown
       */
      mockLCPBreakdown() {
        console.warn("[seoflow] WARNING: LCP breakdown unavailable \u2014 returning MOCK data (not a real measurement).");
        return {
          ttfb: 300,
          loadDelay: 400,
          loadDuration: 800,
          renderDelay: 300,
          total: 1800,
          isMock: true
        };
      }
    };
    psiInstance = null;
  }
});

// lib/technical/broken-links.ts
import fetch2 from "node-fetch";
async function checkBrokenLinks(url) {
  return BrokenLinksChecker.checkBrokenLinks(url);
}
async function checkRedirectChains(url) {
  return BrokenLinksChecker.checkRedirectChains(url);
}
async function checkCanonicalTag(url) {
  return BrokenLinksChecker.checkCanonicalTag(url);
}
async function checkHreflangTags(url) {
  return BrokenLinksChecker.checkHreflangTags(url);
}
async function checkSitemap(url) {
  return BrokenLinksChecker.checkSitemap(url);
}
async function checkRobotsTxt(url) {
  return BrokenLinksChecker.checkRobotsTxt(url);
}
async function checkMobileFriendly(url) {
  return BrokenLinksChecker.checkMobileFriendly(url);
}
var BrokenLinksChecker;
var init_broken_links = __esm({
  "lib/technical/broken-links.ts"() {
    "use strict";
    BrokenLinksChecker = class {
      /**
       * Check for broken links on a page
       */
      static async checkBrokenLinks(url) {
        try {
          const response = await fetch2(url);
          const html = await response.text();
          const links = this.extractLinks(html, url);
          return await this.runConcurrent(links, (link) => this.checkLink(link), 10);
        } catch (error) {
          console.error(`Failed to check broken links for ${url}:`, error.message);
          return [];
        }
      }
      /**
       * Check a single link
       */
      static async checkLink(url) {
        try {
          const response = await fetch2(url, {
            method: "HEAD",
            redirect: "follow"
          });
          return {
            url,
            status: response.status,
            statusText: response.statusText,
            isBroken: response.status >= 400
          };
        } catch (error) {
          return {
            url,
            status: 0,
            statusText: error.message,
            isBroken: true
          };
        }
      }
      /**
       * Check for redirect chains
       */
      static async checkRedirectChains(url) {
        try {
          const response = await fetch2(url);
          const html = await response.text();
          const links = this.extractLinks(html, url);
          return await this.runConcurrent(links, (link) => this.checkRedirectChain(link), 10);
        } catch (error) {
          console.error(`Failed to check redirect chains for ${url}:`, error.message);
          return [];
        }
      }
      /**
       * Check a single link's redirect chain
       */
      static async checkRedirectChain(url) {
        const chain = [];
        const seen = /* @__PURE__ */ new Set();
        try {
          let current = url;
          while (current) {
            if (seen.has(current)) {
              return {
                url,
                chain,
                isRedirectLoop: true,
                finalStatus: 0
              };
            }
            seen.add(current);
            chain.push(current);
            const response = await fetch2(current, {
              method: "HEAD",
              redirect: "manual"
            });
            if (response.status >= 300 && response.status < 400) {
              const location = response.headers.get("location");
              if (location) {
                const resolved = this.resolveUrl(location, url);
                if (resolved) current = resolved;
              } else {
                break;
              }
            } else {
              break;
            }
          }
          return {
            url,
            chain,
            isRedirectLoop: false,
            finalStatus: chain.length > 1 ? 301 : 200
          };
        } catch (error) {
          return {
            url,
            chain,
            isRedirectLoop: false,
            finalStatus: 0
          };
        }
      }
      /**
       * Run tasks with a concurrency limit
       */
      static async runConcurrent(items, fn, concurrency) {
        const results = [];
        for (let i = 0; i < items.length; i += concurrency) {
          const batch = items.slice(i, i + concurrency);
          results.push(...await Promise.all(batch.map(fn)));
        }
        return results;
      }
      /**
       * Extract links from HTML
       */
      static extractLinks(html, baseUrl) {
        const linkPattern = /<a[^>]+href=["']([^"']+)["']/g;
        const links = [];
        let match;
        while ((match = linkPattern.exec(html)) !== null) {
          const href = match[1].trim();
          if (href && !href.startsWith("#") && !href.startsWith("javascript:")) {
            const absoluteUrl = this.resolveUrl(href, baseUrl);
            if (absoluteUrl) {
              links.push(absoluteUrl);
            }
          }
        }
        return [...new Set(links)];
      }
      /**
       * Resolve relative URL to absolute
       */
      static resolveUrl(relative, base) {
        try {
          return new URL(relative, base).toString();
        } catch {
          return null;
        }
      }
      /**
       * Check canonical tag on a page
       */
      static async checkCanonicalTag(url) {
        try {
          const response = await fetch2(url);
          const html = await response.text();
          const canonicalPattern = /<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i;
          const match = html.match(canonicalPattern);
          if (match) {
            const canonicalUrl = match[1].trim();
            return this.resolveUrl(canonicalUrl, url);
          }
          return null;
        } catch (error) {
          console.error(`Failed to check canonical tag for ${url}:`, error.message);
          return null;
        }
      }
      /**
       * Check hreflang tags on a page
       */
      static async checkHreflangTags(url) {
        try {
          const response = await fetch2(url);
          const html = await response.text();
          const hreflangPattern = /<link[^>]+rel=["']alternate["'][^>]+hreflang=["']([^"']+)["'][^>]+href=["']([^"']+)["']/gi;
          const hreflangTags = [];
          let match;
          while ((match = hreflangPattern.exec(html)) !== null) {
            const lang = match[1].trim();
            const href = match[2].trim();
            const absoluteUrl = this.resolveUrl(href, url);
            if (absoluteUrl) {
              hreflangTags.push(`${lang}: ${absoluteUrl}`);
            }
          }
          return hreflangTags;
        } catch (error) {
          console.error(`Failed to check hreflang tags for ${url}:`, error.message);
          return [];
        }
      }
      /**
       * Check sitemap for errors
       */
      static async checkSitemap(url) {
        try {
          const sitemapUrl = new URL("/sitemap.xml", url).toString();
          const response = await fetch2(sitemapUrl);
          if (!response.ok) {
            return {
              valid: false,
              errors: [`Sitemap not found (${response.status} ${response.statusText})`],
              urls: []
            };
          }
          const xml = await response.text();
          if (!xml.startsWith("<?xml") && !xml.includes("<urlset")) {
            return {
              valid: false,
              errors: ["Not a valid sitemap XML"],
              urls: []
            };
          }
          const urlPattern = /<loc>([^<]+)<\/loc>/g;
          const urls = [];
          let match;
          while ((match = urlPattern.exec(xml)) !== null) {
            urls.push(match[1].trim());
          }
          return {
            valid: true,
            errors: [],
            urls
          };
        } catch (error) {
          return {
            valid: false,
            errors: [error.message],
            urls: []
          };
        }
      }
      /**
       * Check robots.txt for errors
       */
      static async checkRobotsTxt(url) {
        try {
          const robotsUrl = new URL("/robots.txt", url).toString();
          const response = await fetch2(robotsUrl);
          if (!response.ok) {
            return {
              valid: false,
              errors: [`Robots.txt not found (${response.status} ${response.statusText})`],
              rules: {}
            };
          }
          const content = await response.text();
          return {
            valid: true,
            errors: [],
            rules: this.parseRobotsTxt(content)
          };
        } catch (error) {
          return {
            valid: false,
            errors: [error.message],
            rules: {}
          };
        }
      }
      /**
       * Check if a page is mobile-friendly using Google's Mobile-Friendly Test API
       */
      static async checkMobileFriendly(url) {
        try {
          const response = await fetch2(url);
          const html = await response.text();
          const viewportPattern = /<meta[^>]+name=["']viewport["'][^>]+content=["']([^"']+)["']/i;
          const viewportMatch = html.match(viewportPattern);
          if (!viewportMatch) {
            return {
              isMobileFriendly: false,
              errors: ["Missing viewport meta tag"]
            };
          }
          const viewportContent = viewportMatch[1].toLowerCase();
          if (!viewportContent.includes("width=device-width") || !viewportContent.includes("initial-scale=1")) {
            return {
              isMobileFriendly: false,
              errors: ["Viewport meta tag is not properly configured for mobile devices"]
            };
          }
          return {
            isMobileFriendly: true,
            errors: []
          };
        } catch (error) {
          console.error(`Failed to check mobile-friendliness for ${url}:`, error.message);
          return {
            isMobileFriendly: false,
            errors: [error.message]
          };
        }
      }
      /**
       * Parse robots.txt content
       */
      static parseRobotsTxt(content) {
        const lines = content.split("\n").map((line) => line.trim()).filter((line) => line && !line.startsWith("#"));
        const rules = {};
        let currentUserAgent = "*";
        rules[currentUserAgent] = { allow: [], disallow: [] };
        for (const line of lines) {
          const [key, value] = line.split(":").map((s) => s.trim());
          if (key.toLowerCase() === "user-agent") {
            currentUserAgent = value;
            if (!rules[currentUserAgent]) {
              rules[currentUserAgent] = { allow: [], disallow: [] };
            }
          } else if (key.toLowerCase() === "allow") {
            rules[currentUserAgent].allow.push(value);
          } else if (key.toLowerCase() === "disallow") {
            rules[currentUserAgent].disallow.push(value);
          } else if (key.toLowerCase() === "sitemap") {
            if (!rules.sitemaps) rules.sitemaps = [];
            rules.sitemaps.push(value);
          }
        }
        return rules;
      }
    };
  }
});

// pipeline/technical.ts
async function stepTechnicalAudit(input) {
  const changes = [];
  const siteUrl = getSiteUrl().replace(/\/$/, "");
  const blogPrefix = loadConfig().blogPrefix || "/";
  const url = `${siteUrl}${blogPrefix}${input.slug}`;
  if (!validateUrl(url)) {
    changes.push("\u26A0\uFE0F  URL validation failed");
    return { content: input.content, frontmatter: input.frontmatter, changes };
  }
  const psi = getPSIInstance(process.env.PAGESPEED_API_KEY || process.env.GOOGLE_API_KEY);
  try {
    console.log(`     \u{1F4CA} Running technical SEO audit for ${url}`);
    const [psiResult, cruxResult, lcpBreakdown, brokenLinks, redirectChains, canonicalTag, hreflangTags, sitemapResult, robotsResult, mobileResult] = await Promise.all([
      psi.run(url),
      psi.getCrUX(url),
      psi.getLCPBreakdown(url),
      checkBrokenLinks(url),
      checkRedirectChains(url),
      checkCanonicalTag(url),
      checkHreflangTags(url),
      checkSitemap(url),
      checkRobotsTxt(url),
      checkMobileFriendly(url)
    ]);
    const auditResult = analyzeTechnicalData(psiResult, cruxResult, lcpBreakdown, brokenLinks, redirectChains, canonicalTag ?? void 0, hreflangTags, sitemapResult, robotsResult);
    if (auditResult.issues.length > 0) {
      changes.push(`\u{1F534} Technical issues found: ${auditResult.issues.length}`);
      auditResult.issues.forEach((issue) => changes.push(`   \u2022 ${issue}`));
    }
    if (auditResult.warnings.length > 0) {
      changes.push(`\u26A0\uFE0F  Technical warnings: ${auditResult.warnings.length}`);
      auditResult.warnings.forEach((warning) => changes.push(`   \u2022 ${warning}`));
    }
    if (auditResult.quickWins.length > 0) {
      changes.push(`\u2705 Quick wins: ${auditResult.quickWins.length}`);
      auditResult.quickWins.forEach((win) => changes.push(`   \u2022 ${win}`));
    }
    changes.push(`\u{1F4C8} PSI score: ${auditResult.psi.score}/100 (LCP: ${auditResult.psi.lcp}s, INP: ${auditResult.psi.inp}ms, CLS: ${auditResult.psi.cls})`);
    if (auditResult.crux) {
      changes.push(`\u{1F310} CrUX: LCP ${auditResult.crux.lcp}s, INP ${auditResult.crux.inp}ms, CLS ${auditResult.crux.cls}`);
    }
    return {
      content: input.content,
      frontmatter: input.frontmatter,
      changes,
      data: auditResult
    };
  } catch (error) {
    console.error(`     \u274C Technical audit failed: ${error.message}`);
    changes.push(`\u26A0\uFE0F  Technical audit failed: ${error.message}`);
    return { content: input.content, frontmatter: input.frontmatter, changes };
  }
}
function analyzeTechnicalData(psi, crux, lcpBreakdown, brokenLinks, redirectChains, canonicalTag, hreflangTags, sitemapResult, robotsResult, mobileResult) {
  const issues = [];
  const warnings = [];
  const quickWins = [];
  if (sitemapResult) {
    if (!sitemapResult.valid) {
      issues.push(`Sitemap errors: ${sitemapResult.errors.join(", ")}`);
    } else {
      quickWins.push(`Sitemap valid (${sitemapResult.urls.length} URLs)`);
    }
  }
  if (robotsResult) {
    if (!robotsResult.valid) {
      issues.push(`Robots.txt errors: ${robotsResult.errors.join(", ")}`);
    } else {
      quickWins.push("Robots.txt valid");
    }
  }
  if (mobileResult) {
    if (!mobileResult.isMobileFriendly) {
      issues.push(`Mobile-friendliness errors: ${mobileResult.errors.join(", ")}`);
    } else {
      quickWins.push("Page is mobile-friendly");
    }
  }
  if (canonicalTag) {
    const expectedCanonical = psi.url;
    if (canonicalTag !== expectedCanonical) {
      warnings.push(`Canonical tag mismatch: ${canonicalTag} (expected: ${expectedCanonical})`);
    } else {
      quickWins.push("Canonical tag is correct");
    }
  } else {
    warnings.push("No canonical tag found");
  }
  if (hreflangTags && hreflangTags.length > 0) {
    quickWins.push(`Found ${hreflangTags.length} hreflang tags`);
  }
  if (brokenLinks && brokenLinks.length > 0) {
    const broken = brokenLinks.filter((link) => link.isBroken);
    if (broken.length > 0) {
      issues.push(`Found ${broken.length} broken links`);
      broken.forEach((link) => {
        issues.push(`  \u2022 ${link.url} (${link.status} ${link.statusText})`);
      });
    }
  }
  if (redirectChains && redirectChains.length > 0) {
    const longChains = redirectChains.filter((chain) => chain.chain.length > 2);
    if (longChains.length > 0) {
      warnings.push(`Found ${longChains.length} long redirect chains`);
      longChains.forEach((chain) => {
        warnings.push(`  \u2022 ${chain.url} (${chain.chain.length} redirects)`);
      });
    }
    const loops = redirectChains.filter((chain) => chain.isRedirectLoop);
    if (loops.length > 0) {
      issues.push(`Found ${loops.length} redirect loops`);
      loops.forEach((loop) => {
        issues.push(`  \u2022 ${loop.url} (redirect loop)`);
      });
    }
  }
  const CWV_THRESHOLDS = {
    lcp: { good: 2.5, poor: 4 },
    inp: { good: 200, poor: 500 },
    cls: { good: 0.1, poor: 0.25 }
  };
  if (psi.lcp > CWV_THRESHOLDS.lcp.poor) {
    issues.push(`LCP is poor (${psi.lcp}s)`);
  } else if (psi.lcp > CWV_THRESHOLDS.lcp.good) {
    warnings.push(`LCP needs improvement (${psi.lcp}s)`);
  }
  if (psi.inp > CWV_THRESHOLDS.inp.poor) {
    issues.push(`INP is poor (${psi.inp}ms)`);
  } else if (psi.inp > CWV_THRESHOLDS.inp.good) {
    warnings.push(`INP needs improvement (${psi.inp}ms)`);
  }
  if (psi.cls > CWV_THRESHOLDS.cls.poor) {
    issues.push(`CLS is poor (${psi.cls})`);
  } else if (psi.cls > CWV_THRESHOLDS.cls.good) {
    warnings.push(`CLS needs improvement (${psi.cls})`);
  }
  if (crux) {
    if (crux.lcp > CWV_THRESHOLDS.lcp.poor) {
      issues.push(`Field LCP is poor (${crux.lcp}s)`);
    } else if (crux.lcp > CWV_THRESHOLDS.lcp.good) {
      warnings.push(`Field LCP needs improvement (${crux.lcp}s)`);
    }
    if (crux.inp > CWV_THRESHOLDS.inp.poor) {
      issues.push(`Field INP is poor (${crux.inp}ms)`);
    } else if (crux.inp > CWV_THRESHOLDS.inp.good) {
      warnings.push(`Field INP needs improvement (${crux.inp}ms)`);
    }
    if (crux.cls > CWV_THRESHOLDS.cls.poor) {
      issues.push(`Field CLS is poor (${crux.cls})`);
    } else if (crux.cls > CWV_THRESHOLDS.cls.good) {
      warnings.push(`Field CLS needs improvement (${crux.cls})`);
    }
  }
  if (lcpBreakdown) {
    if (lcpBreakdown.ttfb > 800) {
      warnings.push(`TTFB is high (${lcpBreakdown.ttfb}ms)`);
      quickWins.push("Optimize server response time");
    }
    if (lcpBreakdown.loadDuration > 1e3) {
      warnings.push(`LCP load duration is high (${lcpBreakdown.loadDuration}ms)`);
      quickWins.push("Optimize LCP image/video");
    }
  }
  if (psi.score < 50) {
    issues.push(`Overall PSI score is poor (${psi.score}/100)`);
  } else if (psi.score < 85) {
    warnings.push(`Overall PSI score needs improvement (${psi.score}/100)`);
  } else {
    quickWins.push("PSI score is excellent!");
  }
  return {
    psi,
    crux,
    lcpBreakdown,
    brokenLinks,
    redirectChains,
    sitemap: sitemapResult,
    robots: robotsResult,
    mobile: mobileResult,
    issues,
    warnings,
    quickWins
  };
}
var init_technical = __esm({
  "pipeline/technical.ts"() {
    "use strict";
    init_psi();
    init_broken_links();
    init_config();
  }
});

// lib/content-quality/content-quality.ts
var ContentQualityAnalyzer;
var init_content_quality = __esm({
  "lib/content-quality/content-quality.ts"() {
    "use strict";
    init_python_manager();
    ContentQualityAnalyzer = class {
      /**
       * Analyzes content quality and E-E-A-T
       */
      static analyze(text, title, category) {
        try {
          if (!PythonManager.isPythonAvailable()) {
            return this.mockQualityResult(text);
          }
          const args = [
            "--text",
            text
          ];
          if (title) {
            args.push("--title", title);
          }
          if (category) {
            args.push("--category", category);
          }
          args.push("--json");
          const result = PythonManager.run({
            scriptName: "content_quality",
            args,
            timeout: 6e4
          });
          if (result.code === 0) {
            return JSON.parse(result.stdout);
          } else {
            console.error("Content quality analysis failed:", result.stderr);
            return this.mockQualityResult(text);
          }
        } catch (error) {
          console.error("Content quality analysis failed:", error.message);
          return this.mockQualityResult(text);
        }
      }
      /**
       * Humanizes AI-generated content
       */
      static humanize(text) {
        try {
          if (!PythonManager.isPythonAvailable()) {
            return {
              originalText: text,
              humanizedText: text,
              changesMade: 0,
              aiPatternsRemoved: []
            };
          }
          const result = PythonManager.run({
            scriptName: "content_humanize",
            args: [
              "--text",
              text,
              "--json"
            ],
            timeout: 6e4
          });
          if (result.code === 0) {
            return JSON.parse(result.stdout);
          } else {
            console.error("Content humanization failed:", result.stderr);
            return {
              originalText: text,
              humanizedText: text,
              changesMade: 0,
              aiPatternsRemoved: []
            };
          }
        } catch (error) {
          console.error("Content humanization failed:", error.message);
          return {
            originalText: text,
            humanizedText: text,
            changesMade: 0,
            aiPatternsRemoved: []
          };
        }
      }
      /**
       * Verifies content claims
       */
      static verify(text, title) {
        try {
          if (!PythonManager.isPythonAvailable()) {
            return {
              claims: [],
              verifiedClaims: 0,
              claimsNeedingCitation: 0,
              factCheckResults: []
            };
          }
          const args = [
            "--text",
            text
          ];
          if (title) {
            args.push("--title", title);
          }
          args.push("--json");
          const result = PythonManager.run({
            scriptName: "content_verify",
            args,
            timeout: 6e4
          });
          if (result.code === 0) {
            return JSON.parse(result.stdout);
          } else {
            console.error("Content verification failed:", result.stderr);
            return {
              claims: [],
              verifiedClaims: 0,
              claimsNeedingCitation: 0,
              factCheckResults: []
            };
          }
        } catch (error) {
          console.error("Content verification failed:", error.message);
          return {
            claims: [],
            verifiedClaims: 0,
            claimsNeedingCitation: 0,
            factCheckResults: []
          };
        }
      }
      /**
       * Mocks content quality result
       */
      static mockQualityResult(text) {
        console.warn("[seoflow] WARNING: content quality analyzer unavailable \u2014 returning MOCK scores (not a real analysis).");
        const wordCount = text.split(/\s+/).filter(Boolean).length;
        const hasPersonalExperience = /I\s+(have|had|went|visited|experienced)/i.test(text);
        const hasSpecificDetails = /\d+(\.\d+)?\s*(€|\$|£|km|miles|hours|days)/i.test(text);
        return {
          score: wordCount > 800 ? 85 : 65,
          eeatScore: hasPersonalExperience && hasSpecificDetails ? 90 : 70,
          readabilityScore: 75,
          fleschKincaidScore: 70,
          // Easy to read
          gunningFogScore: 10,
          // Easy to read
          colemanLiauScore: 10,
          // Easy to read
          issues: wordCount < 400 ? ["Content is too short"] : [],
          warnings: !hasPersonalExperience ? ["Lacks personal experience signals"] : [],
          improvements: wordCount > 1e3 ? ["Consider breaking into shorter sections"] : [],
          aiPatternCount: 0,
          fillerWords: [],
          claimsNeedingCitation: [],
          isMock: true
        };
      }
    };
  }
});

// pipeline/content-quality.ts
var content_quality_exports = {};
__export(content_quality_exports, {
  stepContentQualityAudit: () => stepContentQualityAudit
});
async function stepContentQualityAudit(input) {
  const changes = [];
  let modifiedContent = input.content;
  console.log(`     \u{1F4CA} Running content quality audit`);
  const qualityResult = ContentQualityAnalyzer.analyze(
    input.content,
    input.frontmatter.title,
    input.frontmatter.category
  );
  if (qualityResult.issues.length > 0) {
    changes.push(`\u{1F534} Content quality issues: ${qualityResult.issues.length}`);
    qualityResult.issues.forEach((issue) => changes.push(`   \u2022 ${issue}`));
  }
  if (qualityResult.warnings.length > 0) {
    changes.push(`\u26A0\uFE0F  Content quality warnings: ${qualityResult.warnings.length}`);
    qualityResult.warnings.forEach((warning) => changes.push(`   \u2022 ${warning}`));
  }
  if (qualityResult.improvements.length > 0) {
    changes.push(`\u2705 Content quality improvements: ${qualityResult.improvements.length}`);
    qualityResult.improvements.forEach((improvement) => changes.push(`   \u2022 ${improvement}`));
  }
  if (qualityResult.aiPatternCount > 0) {
    changes.push(`\u{1F916} Found ${qualityResult.aiPatternCount} AI patterns`);
  }
  if (qualityResult.claimsNeedingCitation.length > 0) {
    changes.push(`\u{1F4DA} ${qualityResult.claimsNeedingCitation.length} claims need citation`);
  }
  changes.push(`\u{1F4C8} Quality score: ${qualityResult.score}/100, E-E-A-T: ${qualityResult.eeatScore}/100, Readability: ${qualityResult.readabilityScore}/100`);
  changes.push(`\u{1F4CA} Flesch-Kincaid: ${qualityResult.fleschKincaidScore}, Gunning Fog: ${qualityResult.gunningFogScore}, Coleman-Liau: ${qualityResult.colemanLiauScore}`);
  if (qualityResult.aiPatternCount > 0) {
    const humanizeResult = ContentQualityAnalyzer.humanize(modifiedContent);
    if (humanizeResult.changesMade > 0) {
      modifiedContent = humanizeResult.humanizedText;
      changes.push(`\u2705 Humanized content: ${humanizeResult.changesMade} changes`);
      humanizeResult.aiPatternsRemoved.forEach((pattern) => changes.push(`   \u2022 Removed: ${pattern}`));
    }
  }
  if (qualityResult.claimsNeedingCitation.length > 0) {
    const verifyResult = ContentQualityAnalyzer.verify(
      modifiedContent,
      input.frontmatter.title
    );
    if (verifyResult.verifiedClaims > 0) {
      changes.push(`\u2705 Verified ${verifyResult.verifiedClaims} claims`);
    }
    if (verifyResult.claimsNeedingCitation > 0) {
      changes.push(`\u26A0\uFE0F  Still need citation for ${verifyResult.claimsNeedingCitation} claims`);
    }
  }
  return {
    content: modifiedContent,
    frontmatter: input.frontmatter,
    changes,
    data: {
      quality: qualityResult,
      changesMade: qualityResult.aiPatternCount > 0 ? 1 : 0
    }
  };
}
var init_content_quality2 = __esm({
  "pipeline/content-quality.ts"() {
    "use strict";
    init_content_quality();
  }
});

// pipeline/geo.ts
function countQuestionHeadings(body) {
  const matches = body.match(/^#{2,3}\s+.*\?$/gm) || [];
  return matches.length;
}
function countFaqBlocks(body) {
  const qMatches = body.match(/^Q[.:]\s+/gm) || [];
  const aMatches = body.match(/^A[.:]\s+/gm) || [];
  return Math.min(qMatches.length, aMatches.length);
}
function countLongParagraphs(body) {
  const paras = body.split(/\n\s*\n/);
  let count = 0;
  for (const p of paras) {
    const trimmed = p.trim();
    if (!trimmed || trimmed.startsWith("#") || trimmed.startsWith("-") || trimmed.startsWith("|")) continue;
    const words = trimmed.split(/\s+/).length;
    if (words > 120) count++;
  }
  return count;
}
function countListsAndTables(body) {
  const lists = (body.match(/^[-*]\s+/gm) || []).length;
  const tables = (body.match(/^\|.+\|$/gm) || []).length;
  return lists + tables;
}
function findSelfContainedWarnings(body) {
  const warnings = [];
  const paras = body.split(/\n\s*\n/);
  for (const p of paras) {
    const trimmed = p.trim();
    if (!trimmed || trimmed.startsWith("#") || trimmed.startsWith("-")) continue;
    const firstSentence = trimmed.split(/(?<=[.!?])\s/)[0] || "";
    const lower = firstSentence.toLowerCase();
    if (/^(it|this|that|these|those|they|he|she|we|as mentioned|as noted|above|earlier|the former|the latter)\b/.test(lower) && !/^(it is|it's|it takes|it costs|it depends)/.test(lower)) {
      warnings.push(firstSentence.slice(0, 100) + (firstSentence.length > 100 ? "\u2026" : ""));
    }
  }
  return warnings.slice(0, 5);
}
function countAiPatterns(body) {
  const matches = body.match(AI_PATTERNS) || [];
  return matches.length;
}
function stepGeoAudit(input) {
  const changes = [];
  const body = input.content || "";
  const title = input.frontmatter?.title || "";
  const first60 = body.replace(/^#.*$/gm, "").trim().split(/\s+/).slice(0, 60).join(" ");
  const answerFirstPass = first60.split(/\s+/).length >= 15 && /(?:is|are|costs|takes|includes|offers|features|starts|runs|located|open|best|top|guide|plan|you can|how to|where to)\b/i.test(first60) && !/^(when i|i started|i remember|let me|so,|now,|imagine|as a traveler)/i.test(first60.trim());
  const questionHeadingCount = countQuestionHeadings(body);
  const faqBlocks = countFaqBlocks(body);
  const longParagraphs = countLongParagraphs(body);
  const listsAndTables = countListsAndTables(body);
  const selfContainedWarnings = findSelfContainedWarnings(body);
  const aiPatterns = countAiPatterns(body);
  const first40 = body.replace(/^#.*$/gm, "").trim().split(/\s+/).slice(0, 40).join(" ");
  const directAnswerFirst40 = first40.split(/\s+/).length >= 10 && /(?:is|are|costs|takes|includes|offers|features|starts|runs|located|open|best|top|guide|plan|you can|how to|where to)\b/i.test(first40) && !/^(when i|i started|i remember|let me|so,|now,|imagine|as a traveler)/i.test(first40.trim());
  const topChunk = body.replace(/^#.*$/gm, "").slice(0, 2e3);
  const keyFactsTable = /^\|.+\|$/m.test(topChunk);
  const quickAnswerSection = /^#{2,3}\s*(Quick Answer|Quick Summary|At a Glance|TL;DR|Bottom Line)/im.test(body);
  let score = 40;
  if (answerFirstPass) score += 15;
  if (faqBlocks >= 1) score += 10;
  if (faqBlocks >= 3) score += 5;
  if (questionHeadingCount >= 2) score += 10;
  if (questionHeadingCount >= 5) score += 5;
  if (listsAndTables >= 5) score += 10;
  if (listsAndTables >= 12) score += 5;
  if (longParagraphs === 0) score += 10;
  if (longParagraphs <= 2) score += 5;
  if (aiPatterns === 0) score += 5;
  if (selfContainedWarnings.length === 0) score += 5;
  score = Math.min(100, Math.max(0, score));
  const issues = [];
  const warnings = [];
  const quickWins = [];
  if (score >= 80) {
    changes.push(`\u2705 GEO citability score: ${score}/100 \u2014 strong AI-quote potential`);
  } else if (score >= 60) {
    changes.push(`\u{1F7E1} GEO citability score: ${score}/100 \u2014 good, room to improve`);
    warnings.push("GEO score 60-79: add question headings or FAQ block to push past 80.");
  } else {
    changes.push(`\u{1F534} GEO citability score: ${score}/100 \u2014 needs AI-quotability work`);
    issues.push("GEO score < 60: content likely passed over by AI answer engines.");
  }
  if (!answerFirstPass) {
    issues.push("No direct answer in first 60 words \u2014 AIs grab the top of a section; lead with the answer, then explain.");
    quickWins.push("Rewrite the opening paragraph to state the direct answer first (40-60 words).");
  }
  if (faqBlocks === 0) {
    warnings.push("No FAQ block \u2014 add Q:/A: pairs for ready-made quote fodder.");
    quickWins.push("Add an FAQ section with 3-5 Q:/A: pairs.");
  }
  if (questionHeadingCount === 0) {
    warnings.push('No question-form headings \u2014 make H2s the real questions ("How much does X cost?" beats "Pricing").');
  }
  if (longParagraphs > 0) {
    warnings.push(`${longParagraphs} paragraph(s) over 120 words \u2014 walls of text are hard for AIs to extract from.`);
    quickWins.push("Break long paragraphs into 2-4 sentence chunks.");
  }
  if (aiPatterns > 0) {
    warnings.push(`${aiPatterns} AI-sounding phrase(s) found (e.g. "nestled", "bustling", "when it comes to") \u2014 AI-quotable content reads human.`);
  }
  if (selfContainedWarnings.length > 0) {
    warnings.push("Opening sentences reference prior context \u2014 a section must make sense lifted out of the page to be quoted.");
  }
  if (listsAndTables < 5) {
    warnings.push("Few lists/tables \u2014 these are the easiest content for a model to copy cleanly.");
  }
  if (!directAnswerFirst40) {
    warnings.push("No direct answer in the first 40 words \u2014 BLUF-friendly posts state the bottom line before the preamble.");
    quickWins.push("Lead with a 1-2 sentence bottom-line answer in the first 40 words (BLUF).");
  }
  if (!keyFactsTable) {
    warnings.push("No markdown table near the top of the post \u2014 AI answer engines copy key-facts tables verbatim.");
    quickWins.push("Add a Key Facts table (fact | detail) near the top of the post.");
  }
  if (!quickAnswerSection) {
    warnings.push('No Quick Answer section \u2014 a "## Quick Answer" paragraph up top makes the verdict instantly quotable.');
    quickWins.push('Add a "## Quick Answer" section that answers the core question in one paragraph.');
  }
  if (score >= 80) quickWins.push("Post is AI-quotable \u2014 ensure it stays fresh (lastModified) since Perplexity rewards recency.");
  changes.push(`GEO audit: ${questionHeadingCount} question headings, ${faqBlocks} FAQ blocks, ${listsAndTables} lists/tables, ${longParagraphs} long paragraphs`);
  return {
    content: input.content,
    frontmatter: input.frontmatter,
    changes,
    data: {
      score,
      answerFirstPass,
      questionHeadingCount,
      faqBlocks,
      longParagraphs,
      listsAndTables,
      selfContainedWarnings,
      issues,
      warnings,
      quickWins,
      blufReadiness: {
        directAnswerFirst40,
        keyFactsTable,
        quickAnswerSection
      }
    }
  };
}
var AI_PATTERNS;
var init_geo = __esm({
  "pipeline/geo.ts"() {
    "use strict";
    AI_PATTERNS = /(?:as an AI|language model|delve|tapestry|testament|embark|unlock|moreover|furthermore|in conclusion|nestled|bustling|vibrant|picturesque|hidden gem|hassle-free|game-changer|breathtaking|wanderlust|adventure awaits|when it comes to|whether you'?re (?:a |an )?)/gi;
  }
});

// pipeline/bluf.ts
async function stepBlufAudit(input) {
  const result = await generateBluf(input.slug);
  if (result && !result.degraded && result.blufStatement) {
    try {
      saveBluf(result);
    } catch (e) {
      console.log(`     \u26A0\uFE0F  BLUF sidecar write failed: ${e instanceof Error ? e.message : "error"}`);
    }
  }
  return {
    content: input.content,
    frontmatter: input.frontmatter,
    changes: [],
    data: result
  };
}
var init_bluf2 = __esm({
  "pipeline/bluf.ts"() {
    "use strict";
    init_bluf();
  }
});

// lib/effort-score/effort-score.ts
var EffortScoreAnalyzer;
var init_effort_score = __esm({
  "lib/effort-score/effort-score.ts"() {
    "use strict";
    EffortScoreAnalyzer = class {
      static analyze(content, frontmatter = {}) {
        const diagnostics = [];
        const recommendations = [];
        let firsthandScore = 0;
        const pronounRegex = /\b(i visited|when i visited|in my experience|when i tested|i tested|we tested|when i went|i spent|we spent|during my visit|during our visit|my experience|i noticed|we noticed|i found|we found|i recommend|i bought|we bought|i paid|we paid|i took|we took|in our experience|during my stay|during our stay|we stayed|i stayed|when i walked|we walked|when i was in|my trip|our trip|i personally|firsthand|on the ground|my honest (?:verdict|take|opinion|impression))\b/gi;
        const pronounMatches = (content.match(pronounRegex) || []).map((m) => m.toLowerCase());
        const uniquePronouns = new Set(pronounMatches);
        if (uniquePronouns.size >= 4) firsthandScore += 12;
        else if (uniquePronouns.size >= 2) firsthandScore += 8;
        else if (uniquePronouns.size >= 1) firsthandScore += 4;
        else {
          recommendations.push('Add authentic firsthand narrative cues ("when I visited", "when I tested", "I bought").');
        }
        if (frontmatter.visitedDate) {
          firsthandScore += 6;
          diagnostics.push(`Frontmatter visitedDate detected: ${frontmatter.visitedDate}`);
        } else if (/\b(?:visited in|traveled in|stayed in)\s+(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{4}\b/i.test(content)) {
          firsthandScore += 4;
        } else {
          recommendations.push("Include explicit on-the-ground visit date (e.g., frontmatter `visitedDate: YYYY-MM-DD`).");
        }
        if (frontmatter.lastVerified) {
          firsthandScore += 7;
          diagnostics.push(`Freshness verification verified: ${frontmatter.lastVerified}`);
        } else {
          recommendations.push("Add `lastVerified: YYYY-MM-DD` in frontmatter to signal active fact-checking.");
        }
        firsthandScore = Math.min(25, firsthandScore);
        let visualProofScore = 0;
        const markdownImages = content.match(/!\[([^\]]*)\]\(([^)]+)\)/g) || [];
        const jsxImages = content.match(/<(?:img|TravelImage|Image)\b[^>]*>/gi) || [];
        const totalImages = markdownImages.length + jsxImages.length;
        if (totalImages >= 5) visualProofScore += 10;
        else if (totalImages >= 2) visualProofScore += 7;
        else if (totalImages >= 1) visualProofScore += 4;
        else recommendations.push("Embed original in-body photos or UI captures; currently lacks visual proof.");
        let componentScore = 0;
        if (/<VerifiedData\b/i.test(content)) componentScore += 4;
        if (/<PersonalVerdict\b/i.test(content)) componentScore += 3;
        if (/<CalculatorCTA\b/i.test(content)) componentScore += 2;
        if (/<(?:FAQ|Accordion)\b/i.test(content)) componentScore += 2;
        visualProofScore += Math.min(10, componentScore);
        let descriptiveAltCount = 0;
        for (const img of markdownImages) {
          const altMatch = img.match(/!\[([^\]]*)\]/);
          if (altMatch && altMatch[1].trim().length > 10) descriptiveAltCount++;
        }
        if (descriptiveAltCount >= 2) visualProofScore += 5;
        else if (totalImages > 0) visualProofScore += 2;
        visualProofScore = Math.min(25, visualProofScore);
        let originalDataScore = 0;
        const hasTable = /\|[\s-:]+\|/.test(content) || /<table\b/i.test(content) || /<VerifiedData\b/i.test(content);
        if (hasTable) {
          originalDataScore += 8;
        } else {
          recommendations.push("Add a structured comparison table showing gate prices vs pass totals.");
        }
        const priceMatches = content.match(/(?:€|\$|£)\s*\d+(?:[.,]\d{1,2})?|\b\d+(?:[.,]\d{1,2})?\s*(?:EUR|USD|GBP|euros?|dollars?|CZK|HUF|PLN|SEK|NOK|CHF)\b/gi) || [];
        if (priceMatches.length >= 20) originalDataScore += 8;
        else if (priceMatches.length >= 8) originalDataScore += 6;
        else if (priceMatches.length >= 3) originalDataScore += 3;
        else recommendations.push("Increase specific pricing data points (entry fees, tickets, public transit fares).");
        const hasDeltaMath = /(?:delta|difference of|saving of|saves? about|net saving|saved €|break-even)\s*(?:€|\$|£)?\s*\d+/i.test(content) || /<VerifiedData[^>]*delta/i.test(content);
        if (hasDeltaMath) {
          originalDataScore += 9;
        } else if (/(?:saving|cheaper|expensive|worth it|cost vs)/i.test(content)) {
          originalDataScore += 4;
          recommendations.push('Provide exact mathematical delta calculations (e.g. "saves \u20AC9.90 compared to individual gate tickets").');
        }
        originalDataScore = Math.min(25, originalDataScore);
        let authorshipScore = 0;
        const author = frontmatter.author || "";
        if (author && author.trim().length > 3) {
          authorshipScore += 8;
          diagnostics.push(`Author identified: ${author}`);
          if (frontmatter.authorBio || /about the author/i.test(content) || frontmatter.socials) {
            authorshipScore += 7;
          } else {
            authorshipScore += 4;
          }
        } else {
          recommendations.push("Assign a verified, transparent author byline in frontmatter.");
        }
        authorshipScore = Math.min(15, authorshipScore);
        let antiSafeIntroScore = 0;
        const introSnippet = content.slice(0, 800);
        const hasFastVerdict = /<AIQuickSummary\b/i.test(introSnippet) || /\*\*(?:verdict|quick answer|bottom line|is it worth it\?)\*\*[:\s]+[^\n]+/i.test(introSnippet);
        if (hasFastVerdict) {
          antiSafeIntroScore += 10;
        } else if (/\b(?:worth it|recommend|verdict)\b/i.test(introSnippet)) {
          antiSafeIntroScore += 5;
          recommendations.push("Move primary verdict or `<AIQuickSummary>` above the fold in the first 100 words.");
        }
        const fillerPatterns = [
          /(?:are you|so you are|if you are)\s+planning\s+(?:a\s+trip|to\s+visit)/i,
          /welcome to (?:our|the) (?:ultimate|complete) guide/i,
          /let us dive in/i,
          /nestled in the heart of/i
        ];
        let detectedFillers = 0;
        for (const pattern of fillerPatterns) {
          if (pattern.test(introSnippet)) detectedFillers++;
        }
        if (detectedFillers > 0) {
          antiSafeIntroScore = Math.max(0, antiSafeIntroScore - detectedFillers * 3);
          recommendations.push("Remove generic introductory filler phrases to avoid SAFE spam classification.");
        }
        const totalScore = firsthandScore + visualProofScore + originalDataScore + authorshipScore + antiSafeIntroScore;
        let rating = "HIGH_RISK";
        if (totalScore >= 80) rating = "EXEMPLARY";
        else if (totalScore >= 65) rating = "GOOD";
        else if (totalScore >= 50) rating = "MARGINAL";
        return {
          firsthandScore,
          visualProofScore,
          originalDataScore,
          authorshipScore,
          antiSafeIntroScore,
          totalScore,
          rating,
          diagnostics,
          recommendations
        };
      }
    };
  }
});

// pipeline/effort-score.ts
async function stepEffortScoreAudit(input) {
  const changes = [];
  console.log(`     \u{1F3AF} Running 2026 Content Effort & Anti-SAFE audit`);
  const breakdown = EffortScoreAnalyzer.analyze(input.content, input.frontmatter);
  changes.push(`\u{1F3C6} Effort Score: ${breakdown.totalScore}/100 [Rating: ${breakdown.rating}]`);
  changes.push(`   \u2022 Firsthand Experience: ${breakdown.firsthandScore}/25`);
  changes.push(`   \u2022 Visual Proof & Media: ${breakdown.visualProofScore}/25`);
  changes.push(`   \u2022 Original Data & Math: ${breakdown.originalDataScore}/25`);
  changes.push(`   \u2022 Authorship Verifiability: ${breakdown.authorshipScore}/15`);
  changes.push(`   \u2022 Anti-SAFE & Directness: ${breakdown.antiSafeIntroScore}/10`);
  if (breakdown.recommendations.length > 0) {
    changes.push(`\u26A0\uFE0F  Effort recommendations (${breakdown.recommendations.length}):`);
    breakdown.recommendations.forEach((rec) => changes.push(`      - ${rec}`));
  }
  return {
    content: input.content,
    frontmatter: input.frontmatter,
    changes,
    data: {
      breakdown
    }
  };
}
var init_effort_score2 = __esm({
  "pipeline/effort-score.ts"() {
    "use strict";
    init_effort_score();
  }
});

// lib/reports/pdf-generator.ts
import path33 from "path";
import fs32 from "fs";
var PDFGenerator;
var init_pdf_generator = __esm({
  "lib/reports/pdf-generator.ts"() {
    "use strict";
    init_python_manager();
    PDFGenerator = class {
      /**
       * Generates a PDF report using the Claude SEO report generator
       */
      static generate(data, outputPath) {
        const outputDir = path33.dirname(outputPath);
        if (!fs32.existsSync(outputDir)) {
          fs32.mkdirSync(outputDir, { recursive: true });
        }
        const tempDataPath = path33.join(outputDir, `temp-report-data-${Date.now()}.json`);
        fs32.writeFileSync(tempDataPath, JSON.stringify(data.data, null, 2));
        try {
          if (!PythonManager.isPythonAvailable()) {
            throw new Error("Python not available - install Python 3.10+");
          }
          const { missing } = PythonManager.checkDependencies();
          if (missing.length > 0) {
            console.warn(`Missing Python dependencies: ${missing.join(", ")}`);
            console.warn("Attempting to install dependencies...");
            const installResult = PythonManager.installDependencies();
            if (installResult.code !== 0) {
              throw new Error(`Failed to install dependencies: ${installResult.stderr}`);
            }
            console.log("Dependencies installed successfully");
          }
          const result = PythonManager.run({
            scriptName: "google_report",
            args: [
              "--type",
              data.type,
              "--data",
              tempDataPath,
              "--domain",
              data.domain,
              "--output",
              outputPath
            ],
            timeout: 12e4
            // 2 minutes
          });
          if (result.code === 0 && fs32.existsSync(outputPath)) {
            console.log(`PDF report generated successfully: ${outputPath}`);
            return outputPath;
          } else {
            const errorMsg = result.stderr || "PDF report generation failed - no file created";
            throw new Error(errorMsg);
          }
        } catch (error) {
          console.error("PDF generation error:", error);
          throw new Error(`PDF generation failed: ${error}`);
        } finally {
          if (fs32.existsSync(tempDataPath)) {
            fs32.unlinkSync(tempDataPath);
          }
        }
      }
      /**
       * Generates a simple PDF report with audit results
       */
      static generateSimpleReport(data, domain, outputPath) {
        const reportData = {
          type: "full",
          domain,
          data: {
            timestamp: (/* @__PURE__ */ new Date()).toISOString(),
            domain,
            ...data
          }
        };
        return this.generate(reportData, outputPath);
      }
      /**
       * Generates an audit report PDF
       */
      static generateAuditReport(results, domain, outputPath) {
        const reportData = {
          type: "full",
          domain,
          data: {
            timestamp: (/* @__PURE__ */ new Date()).toISOString(),
            domain,
            ...results
          }
        };
        return this.generate(reportData, outputPath);
      }
    };
  }
});

// lib/reports/reports.ts
import { spawnSync as spawnSync5 } from "child_process";
import path34 from "path";
import fs33 from "fs";
var ReportGenerator;
var init_reports = __esm({
  "lib/reports/reports.ts"() {
    "use strict";
    init_pdf_generator();
    init_python_manager();
    ReportGenerator = class {
      /**
       * Generates an SEO report
       */
      static generate(data, options = {}) {
        const {
          format = "pdf",
          includeTechnical = true,
          includeContent = true,
          includeSchema = true,
          includeBacklinks = false,
          outputDir = "reports",
          filename = `seoflow-report-${Date.now()}.${format}`
        } = options;
        if (!fs33.existsSync(outputDir)) {
          fs33.mkdirSync(outputDir, { recursive: true });
        }
        const outputPath = path34.join(outputDir, filename);
        try {
          if (format === "pdf") {
            return PDFGenerator.generateSimpleReport(data, new URL(data.url).hostname, outputPath);
          } else {
            const args = this.buildArgs(data, format, includeTechnical, includeContent, includeSchema, includeBacklinks, outputPath);
            const result = spawnSync5(PythonManager.getPythonPath(), args, { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
            if (result.error || result.status !== 0 && result.status !== null) {
              throw new Error(result.stderr || result.error?.message || `google_report exited with status ${result.status}`);
            }
            if (fs33.existsSync(outputPath)) {
              console.log(`\u2705 Report generated: ${outputPath}`);
              return outputPath;
            } else {
              throw new Error(`Report file not generated at: ${outputPath}`);
            }
          }
        } catch (error) {
          console.error("Report generation failed:", error.message);
          if (format === "pdf") {
            return this.generateFallbackJSONReport(data, outputPath.replace(".pdf", ".json"));
          }
          throw error;
        }
      }
      /**
       * Builds the argv array for the Python report generator.
       * Values are passed as individual argv entries — never through a shell.
       */
      static buildArgs(data, format, includeTechnical, includeContent, includeSchema, includeBacklinks, outputPath) {
        const args = [
          path34.join(process.cwd(), "python", "google_report.py"),
          "--url",
          data.url,
          "--score",
          data.score.toString(),
          "--output",
          outputPath,
          "--format",
          format
        ];
        if (includeTechnical && data.technical) {
          args.push("--technical", JSON.stringify(data.technical));
        }
        if (includeContent && data.content) {
          args.push("--content", JSON.stringify(data.content));
        }
        if (includeSchema && data.schema) {
          args.push("--schema", JSON.stringify(data.schema));
        }
        if (includeBacklinks && data.backlinks) {
          args.push("--backlinks", JSON.stringify(data.backlinks));
        }
        if (data.issues.length > 0) {
          args.push("--issues", JSON.stringify(data.issues));
        }
        if (data.warnings.length > 0) {
          args.push("--warnings", JSON.stringify(data.warnings));
        }
        if (data.quickWins.length > 0) {
          args.push("--quick-wins", JSON.stringify(data.quickWins));
        }
        return args;
      }
      /**
       * Generates a fallback JSON report if PDF fails
       */
      static generateFallbackJSONReport(data, outputPath) {
        const report = {
          generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
          version: "1.0",
          data
        };
        fs33.writeFileSync(outputPath, JSON.stringify(report, null, 2));
        console.log(`\u2705 Fallback report generated: ${outputPath}`);
        return outputPath;
      }
      /**
       * Generates a report from a list of posts
       */
      static generateBatchReport(posts, options = {}) {
        const batchData = {
          url: "Batch Report",
          score: Math.round(posts.reduce((sum, post) => sum + post.score, 0) / posts.length),
          issues: posts.flatMap((post) => post.issues.map((issue) => `${post.slug}: ${issue}`)),
          warnings: posts.flatMap((post) => post.warnings.map((warning) => `${post.slug}: ${warning}`)),
          quickWins: posts.flatMap((post) => post.quickWins.map((win) => `${post.slug}: ${win}`)),
          content: posts.map((post) => ({
            slug: post.slug,
            score: post.score,
            issues: post.issues.length,
            warnings: post.warnings.length,
            quickWins: post.quickWins.length
          }))
        };
        return this.generate(batchData, options);
      }
    };
  }
});

// pipeline/report-export.ts
function computeScore(input) {
  const fm = input.frontmatter;
  const body = input.content;
  const titleScore = fm.title && fm.title.length >= 30 && fm.title.length <= 60 ? 90 : fm.title ? 60 : 0;
  const descScore = fm.description && fm.description.length >= 120 && fm.description.length <= 160 ? 90 : fm.description ? 60 : 0;
  const wordCount = countWords(body);
  const wordScore = wordCount >= 2e3 ? 100 : wordCount >= 1500 ? 80 : wordCount >= 1e3 ? 60 : wordCount >= 500 ? 40 : 20;
  const linkCount = countInternalLinks(body);
  const linkScore = linkCount >= 5 ? 100 : linkCount >= 3 ? 80 : linkCount >= 1 ? 60 : 30;
  const imageCount = countImages(body);
  const imageScore = imageCount >= 4 ? 100 : imageCount >= 2 ? 80 : imageCount >= 1 ? 60 : 30;
  const schemaScore = fm.schema ? 80 : 0;
  const issues = Array.isArray(fm.issues) ? fm.issues : [];
  const warnings = Array.isArray(fm.warnings) ? fm.warnings : [];
  const deduction = issues.length * 5 + warnings.length * 2;
  const raw = (titleScore + descScore + wordScore + linkScore + imageScore + schemaScore) / 6;
  return Math.max(0, Math.min(100, Math.round(raw - deduction)));
}
function stepExportReport(input, options = {}) {
  const {
    format = "pdf",
    outputDir = "reports",
    filename = `report-${input.slug}-${Date.now()}.${format}`,
    includeTechnical = true,
    includeContent = true,
    includeSchema = true,
    includeBacklinks = false
  } = options;
  const changes = [];
  try {
    const score = computeScore(input);
    const issues = Array.isArray(input.frontmatter.issues) ? input.frontmatter.issues : [];
    const warnings = Array.isArray(input.frontmatter.warnings) ? input.frontmatter.warnings : [];
    const quickWins = Array.isArray(input.frontmatter.quickWins) ? input.frontmatter.quickWins : [];
    const reportData = {
      url: input.slug,
      score,
      issues,
      warnings,
      quickWins,
      wordCount: countWords(input.content),
      internalLinks: countInternalLinks(input.content),
      images: countImages(input.content)
    };
    const outputPath = ReportGenerator.generate(reportData, {
      format,
      outputDir,
      filename,
      includeTechnical,
      includeContent,
      includeSchema,
      includeBacklinks
    });
    changes.push(`Generated ${format.toUpperCase()} report: ${outputPath} (score: ${score}/100)`);
  } catch (error) {
    console.error(`Failed to generate report: ${error}`);
    changes.push(`\u26A0\uFE0F  Failed to generate report: ${error}`);
  }
  return {
    ...input,
    changes
  };
}
var init_report_export = __esm({
  "pipeline/report-export.ts"() {
    "use strict";
    init_reports();
    init_mdx_parser();
  }
});

// lib/drift/drift.ts
var drift_exports = {};
__export(drift_exports, {
  DriftMonitor: () => DriftMonitor
});
var DriftMonitor;
var init_drift = __esm({
  "lib/drift/drift.ts"() {
    "use strict";
    init_python_manager();
    DriftMonitor = class {
      /**
       * Captures a new baseline
       */
      static captureBaseline(url) {
        try {
          if (!PythonManager.isPythonAvailable()) {
            return this.mockBaseline(url);
          }
          const result = PythonManager.run({
            scriptName: "drift_baseline",
            args: [
              "--url",
              url,
              "--json"
            ],
            timeout: 6e4
          });
          if (result.code === 0) {
            const parsedResult = JSON.parse(result.stdout);
            return {
              id: parsedResult.id || Date.now().toString(),
              url,
              timestamp: parsedResult.timestamp || (/* @__PURE__ */ new Date()).toISOString(),
              contentSnapshot: parsedResult.contentSnapshot || "",
              seoMetrics: parsedResult.seoMetrics || {
                wordCount: 0,
                readabilityScore: 0,
                keywordDensity: {},
                links: 0,
                images: 0
              }
            };
          } else {
            console.error("Baseline capture failed:", result.stderr);
            return this.mockBaseline(url);
          }
        } catch (error) {
          console.error("Baseline capture failed:", error.message);
          return this.mockBaseline(url);
        }
      }
      /**
       * Compares current state with baseline
       */
      static compareWithBaseline(baselineId, url) {
        try {
          if (!PythonManager.isPythonAvailable()) {
            return this.mockComparison(baselineId, url);
          }
          const result = PythonManager.run({
            scriptName: "drift_compare",
            args: [
              "--baseline",
              baselineId,
              "--url",
              url,
              "--json"
            ],
            timeout: 6e4
          });
          if (result.code === 0) {
            return JSON.parse(result.stdout);
          } else {
            console.error("Drift comparison failed:", result.stderr);
            return this.mockComparison(baselineId, url);
          }
        } catch (error) {
          console.error("Drift comparison failed:", error.message);
          return this.mockComparison(baselineId, url);
        }
      }
      /**
       * Gets baseline history
       */
      static getHistory(url) {
        try {
          if (!PythonManager.isPythonAvailable()) {
            return [this.mockBaseline(url)];
          }
          const result = PythonManager.run({
            scriptName: "drift_history",
            args: [
              "--url",
              url,
              "--json"
            ],
            timeout: 6e4
          });
          if (result.code === 0) {
            return JSON.parse(result.stdout);
          } else {
            console.error("History retrieval failed:", result.stderr);
            return [this.mockBaseline(url)];
          }
        } catch (error) {
          console.error("History retrieval failed:", error.message);
          return [this.mockBaseline(url)];
        }
      }
      /**
       * Mocks a baseline
       */
      static mockBaseline(url) {
        console.warn(`[seoflow] WARNING: drift baseline capture unavailable for ${url} \u2014 returning MOCK data (not a real measurement).`);
        return {
          id: Date.now().toString(),
          url,
          timestamp: (/* @__PURE__ */ new Date()).toISOString(),
          contentSnapshot: "Sample content for testing",
          seoMetrics: {
            wordCount: 1250,
            readabilityScore: 78,
            keywordDensity: { "organic": 1.2, "blog": 0.8 },
            links: 15,
            images: 5
          },
          isMock: true
        };
      }
      /**
       * Mocks a comparison
       */
      static mockComparison(baselineId, url) {
        console.warn(`[seoflow] WARNING: drift comparison unavailable (baseline ${baselineId}) \u2014 returning MOCK data.`);
        const baseline = this.mockBaseline(url);
        const current = {
          ...baseline,
          id: "current",
          timestamp: (/* @__PURE__ */ new Date()).toISOString(),
          seoMetrics: {
            ...baseline.seoMetrics,
            wordCount: baseline.seoMetrics.wordCount + 50,
            readabilityScore: 75,
            keywordDensity: { ...baseline.seoMetrics.keywordDensity, "strategy": 0.5 },
            links: baseline.seoMetrics.links + 2,
            images: baseline.seoMetrics.images + 1
          }
        };
        return {
          baseline,
          current,
          changes: {
            contentScore: 0.95,
            wordCountChange: 50,
            readabilityChange: -3,
            keywordChanges: [
              { keyword: "strategy", oldDensity: 0, newDensity: 0.5 }
            ],
            linkChanges: 2,
            imageChanges: 1
          },
          issues: [],
          warnings: ["Readability score decreased slightly"],
          isMock: true
        };
      }
    };
  }
});

// pipeline/steps.ts
var steps_exports = {};
__export(steps_exports, {
  processPost: () => processPost,
  registerAllStepRunners: () => registerAllStepRunners,
  stepClaudeSeoReview: () => stepClaudeSeoReview,
  stepEffortScoreAudit: () => stepEffortScoreAudit,
  stepFactCheck: () => stepFactCheck,
  stepFixFrontmatter: () => stepFixFrontmatter,
  stepGeminiContent: () => stepGeminiContent,
  stepInjectAffiliates: () => stepInjectAffiliates,
  stepInjectImages: () => stepInjectImages,
  stepInjectLinks: () => stepInjectLinks,
  stepInjectReciprocalLinks: () => stepInjectReciprocalLinks,
  stepKeywordResearch: () => stepKeywordResearch,
  stepNeuronWriter: () => stepNeuronWriter
});
import fs34 from "fs";
import path35 from "node:path";
function sanitizeLog2(s) {
  return String(s ?? "").replace(/[\r\n]/g, " ");
}
function toolTriggers() {
  if (!_toolTriggers) _toolTriggers = getToolTriggers();
  return _toolTriggers;
}
function bookingTriggers() {
  if (!_bookingTriggers) _bookingTriggers = getBookingTriggers();
  return _bookingTriggers;
}
function affiliateTriggers() {
  if (!_affiliateTriggers) _affiliateTriggers = getAffiliateTriggers();
  return _affiliateTriggers;
}
async function stepKeywordResearch(input) {
  const changes = [];
  const fm = { ...input.frontmatter };
  const seed = fm.focusKeyword || fm.title || input.slug;
  const context = `${fm.category || getDefaultCategory()} ${(fm.tags || []).join(" ")}`;
  let kwResult;
  if (process.env.AHREFS_API_KEY) {
    kwResult = await researchKeywords3(seed, context);
  } else if (process.env.SEMRUSH_API_KEY) {
    kwResult = await researchKeywords2(seed, context);
  } else {
    kwResult = await researchKeywords(seed, input.slug, context);
  }
  if (kwResult.source === "ubersuggest" && kwResult.focusKeyword !== seed) {
    const oldKw = fm.focusKeyword || seed;
    fm.focusKeyword = kwResult.focusKeyword;
    changes.push(`Keyword research: "${oldKw}" \u2192 "${kwResult.focusKeyword}" (vol: ${kwResult.searchVolume}, diff: ${kwResult.difficulty})`);
  } else if (kwResult.source === "ubersuggest") {
    changes.push(`Keyword research: "${seed}" confirmed (vol: ${kwResult.searchVolume}, diff: ${kwResult.difficulty})`);
  } else if (kwResult.source === "fallback") {
    changes.push(`Keyword research: SERP analysis for "${seed}" (fallback mode)`);
  }
  if (kwResult.relatedKeywords.length > 0) {
    const existing = fm.keywords || [];
    if (Array.isArray(existing)) {
      fm.keywords = [.../* @__PURE__ */ new Set([...existing, ...kwResult.relatedKeywords])];
    }
    changes.push(`Added ${kwResult.relatedKeywords.length} related keywords from research`);
  }
  return { content: input.content, frontmatter: fm, changes };
}
function stepFixFrontmatter(input) {
  const changes = [];
  const fm = { ...input.frontmatter };
  const today = (/* @__PURE__ */ new Date()).toISOString().split("T")[0];
  const strictFm = loadConfig().frontmatter?.allowNewKeys === false;
  const originalKeys = new Set(Object.keys(input.frontmatter));
  if (!fm.schema && (!strictFm || originalKeys.has("schema"))) {
    const title = (fm.title || "").toLowerCase();
    const tags = (fm.tags || []).join(" ").toLowerCase();
    if (title.includes("review") || tags.includes("review")) fm.schema = "Review";
    else if (fm.focusKeyword && fm.focusKeyword.match(/\bfaq\b|\bwhat is\b|\bhow to\b/i)) fm.schema = "FAQPage";
    else if (title.includes("guide") || title.includes("things to do") || title.includes("tips")) fm.schema = "TravelGuide";
    else fm.schema = "Article";
    changes.push(`Added schema: ${fm.schema}`);
  }
  const desc = (fm.description || fm.excerpt || "").replace(/\s+/g, " ").trim();
  if (desc.length < 100 || desc.length > 165) {
    if (desc.length > 165) {
      fm.description = desc.slice(0, 158) + "...";
      changes.push("Trimmed description to 158 chars");
    }
    if (desc.length < 100) changes.push("FLAG: description too short \u2014 needs manual improvement");
  }
  if (!fm.focusKeyword && fm.title && (!strictFm || originalKeys.has("focusKeyword"))) {
    fm.focusKeyword = fm.title.split(" ").slice(0, 5).join(" ");
    changes.push(`Added focusKeyword from title`);
  }
  if (changes.length > 0 && (!strictFm || originalKeys.has("lastModified"))) {
    fm.lastModified = today;
    changes.push(`Updated lastModified to ${today}`);
  }
  return { content: input.content, frontmatter: fm, changes };
}
function stepInjectLinks(input) {
  const changes = [];
  let modified = input.content;
  const existingLinks = extractExistingLinks(modified);
  let linksAdded = 0;
  const tryInsertLink = (trigger) => {
    if (linksAdded >= 3) return;
    if (existingLinks.has(trigger.path)) return;
    for (const kw of trigger.keywords) {
      const safeKw = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const pattern = new RegExp(`(?<!\\[.*?)\\b(${safeKw})\\b(?!\\s*=)(?![^[]*?\\])(?![^(]*?\\))`, "i");
      const match = modified.match(pattern);
      if (match) {
        modified = modified.replace(pattern, `[$1](${trigger.path})`);
        existingLinks.add(trigger.path);
        changes.push(`Added internal link to ${trigger.path} (anchor: "${match[1]}")`);
        linksAdded++;
        return;
      }
    }
  };
  for (const trigger of toolTriggers()) tryInsertLink(trigger);
  for (const trigger of bookingTriggers()) tryInsertLink(trigger);
  return { content: modified, frontmatter: input.frontmatter, changes };
}
function stepInjectAffiliates(input) {
  const changes = [];
  let modified = input.content;
  const existingLinks = extractExistingLinks(modified);
  const affiliates = affiliateTriggers();
  let linksAdded = 0;
  const MAX_AFFILIATE_LINKS = 3;
  for (const trigger of affiliates) {
    if (linksAdded >= MAX_AFFILIATE_LINKS) break;
    if (existingLinks.has(trigger.url)) continue;
    for (const kw of trigger.keywords) {
      const safeKw = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const pattern = new RegExp(`(?<!\\[.*?)\\b(${safeKw})\\b(?!\\s*=)(?![^[]*?\\])(?![^(]*?\\))`, "i");
      const match = modified.match(pattern);
      if (match) {
        modified = modified.replace(pattern, `[$1](${trigger.url})`);
        existingLinks.add(trigger.url);
        changes.push(`Added affiliate link (${trigger.category || "affiliate"}) to ${trigger.url} (anchor: "${match[1]}")`);
        linksAdded++;
        break;
      }
    }
  }
  return { content: modified, frontmatter: input.frontmatter, changes };
}
function stepInjectReciprocalLinks(input, opts = {}) {
  const changes = [];
  const maxEdits = opts.maxEdits ?? 3;
  const postsDir = getPostsDir();
  const mySlug = input.slug;
  const myTags = (input.frontmatter.tags || []).map((t) => String(t).toLowerCase());
  const myTitle = input.frontmatter.title || mySlug;
  if (myTags.length === 0 || !fs34.existsSync(postsDir)) {
    return { content: input.content, frontmatter: input.frontmatter, changes };
  }
  const candidateFiles = fs34.readdirSync(postsDir).filter((f) => (f.endsWith(".mdx") || f.endsWith(".md")) && f.replace(/\.mdx?$/, "") !== mySlug);
  let edited = 0;
  for (const file of candidateFiles) {
    if (edited >= maxEdits) break;
    const filePath = path35.join(postsDir, file);
    const otherSlug = file.replace(/\.mdx?$/, "");
    let raw;
    try {
      raw = fs34.readFileSync(filePath, "utf8");
    } catch {
      continue;
    }
    const { frontmatter: otherFm, content: otherContent } = parseMdx(raw);
    if (otherFm.published === false) continue;
    const otherTags = (otherFm.tags || []).map((t) => String(t).toLowerCase());
    const sharesTag = otherTags.some((t) => myTags.includes(t));
    if (!sharesTag) continue;
    const alreadyLinked = extractExistingLinks(otherContent).has(`/${mySlug}`) || otherContent.includes(`(/${mySlug})`);
    if (alreadyLinked) continue;
    const relatedHeading = "## Related Guides";
    const linkLine = `- [${myTitle}](/${mySlug})`;
    let newContent;
    if (otherContent.includes(relatedHeading)) {
      const idx = otherContent.indexOf(relatedHeading);
      const afterHeading = otherContent.indexOf("\n", idx) + 1;
      newContent = otherContent.slice(0, afterHeading) + linkLine + "\n" + otherContent.slice(afterHeading);
    } else {
      newContent = otherContent.trimEnd() + `

${relatedHeading}
${linkLine}
`;
    }
    if (!opts.dryRun) {
      const updatedFm = otherFm.lastModified ? { ...otherFm, lastModified: (/* @__PURE__ */ new Date()).toISOString().split("T")[0] } : otherFm;
      const newRaw = buildFrontmatterBlock(updatedFm) + newContent;
      fs34.writeFileSync(filePath, newRaw, "utf8");
    }
    changes.push(`Reciprocal link: added "${myTitle}" to ${otherSlug} Related Guides`);
    edited++;
  }
  return { content: input.content, frontmatter: input.frontmatter, changes };
}
async function stepInjectImages(input) {
  const changes = [];
  const sections = getH2Sections(input.content);
  const destination = (input.frontmatter.tags || [])[0] || input.frontmatter.category || getImageSearchFallback();
  const contentDomain = getContentDomain();
  let modified = input.content;
  let imagesAdded = 0;
  const MAX_NEW_IMAGES = 2;
  for (const section of sections) {
    if (imagesAdded >= MAX_NEW_IMAGES) break;
    if (!sectionNeedsImage(section.lines)) continue;
    const searchQuery = `${section.heading} ${destination}`.replace(/[^a-zA-Z0-9 ]/g, " ").trim();
    console.log(`    \u{1F50D} Fetching image for: "${sanitizeLog2(searchQuery)}"`);
    const img = await fetchBestImage(searchQuery);
    if (!img) {
      console.log(`    \u26A0\uFE0F  No image found for: "${sanitizeLog2(searchQuery)}"`);
      continue;
    }
    let imgUrl = img.url;
    if (hasImageKit()) {
      const fileName = `${input.slug}-${imagesAdded + 1}.jpg`;
      const cdnUrl = await uploadToImageKit(img.url, fileName);
      if (cdnUrl) {
        imgUrl = cdnUrl;
        changes.push(`Uploaded ${img.source} image to ImageKit CDN`);
      }
    }
    const altText = `${section.heading} - ${destination} ${contentDomain}`;
    const imgMdx = `

![${altText}](${imgUrl})
*Photo: ${img.credit}*
`;
    const headingLine = `## ${section.heading}`;
    const idx = modified.indexOf(headingLine);
    if (idx !== -1) {
      const afterHeading = modified.indexOf("\n", idx) + 1;
      modified = modified.slice(0, afterHeading) + imgMdx + modified.slice(afterHeading);
      changes.push(`Added image from ${img.source} for section "${section.heading}" (${img.photographer})`);
      imagesAdded++;
    }
  }
  return { content: modified, frontmatter: input.frontmatter, changes };
}
async function stepNeuronWriter(input) {
  if (!hasNeuronKey()) {
    return { content: input.content, frontmatter: input.frontmatter, changes: [], neuronData: null };
  }
  const keyword = input.frontmatter.focusKeyword || input.frontmatter.title || input.slug;
  console.log(`     NW: fetching data for "${sanitizeLog2(keyword)}"`);
  const neuronData = await fetchNeuronData(keyword);
  if (neuronData?.missingTerms?.length) {
    console.log(`     NW missing terms: ${sanitizeLog2(neuronData.missingTerms.slice(0, 5).join(", "))}`);
  }
  if (neuronData?.targetWordCount) {
    console.log(`     NW target word count: ${neuronData.targetWordCount} (current: ${countWords(input.content)})`);
  }
  if (neuronData?.notes) {
    console.log(`     NW: ${sanitizeLog2(neuronData.notes)}`);
  }
  return { content: input.content, frontmatter: input.frontmatter, changes: [], neuronData };
}
async function stepGeminiContent(input, neuronData) {
  const changes = [];
  if (!process.env.GEMINI_API_KEY && !process.env.AI_PROVIDER) {
    console.log(`     \u26A0\uFE0F  No AI provider set (GEMINI_API_KEY or AI_PROVIDER) \u2014 skipping AI content audit`);
    return { content: input.content, frontmatter: input.frontmatter, changes };
  }
  const gsc = input.gsc;
  const content = input.content;
  const fm = input.frontmatter;
  const hasFaq = /##\s*(FAQ|Frequently Asked|Common Questions)/i.test(content);
  const sections = getH2Sections(content);
  const thinSections = sections.filter((s) => countWords(s.lines.join("\n")) < 100 && !s.heading.match(/FAQ|conclusion|final|wrap/i));
  const wordCount = countWords(content);
  const needsFaq = !hasFaq && ((gsc?.impressions || 0) > 500 || wordCount > 800);
  const needsExpansion = thinSections.length > 0;
  const needsNlpTerms = !!neuronData?.missingTerms?.length;
  if (!needsFaq && !needsExpansion && !needsNlpTerms) {
    return { content, frontmatter: fm, changes };
  }
  const ai = getAiContext();
  const contentType = fm.schema?.toLowerCase().includes("review") ? "review" : fm.schema?.toLowerCase().includes("itinerary") ? "itinerary" : fm.category || "guide";
  const writingSample = getWritingSample(contentType);
  const contentDomain = getContentDomain();
  const tasks = [];
  if (needsFaq) tasks.push(`- Add a "## Frequently Asked Questions" section at the end with 4 Q&As based on search intent for "${fm.focusKeyword || fm.title}". Format each as: **Q: question?** then the answer paragraph.`);
  if (needsExpansion) tasks.push(`- Expand these thin sections (under 100 words each) with 1-2 more practical paragraphs in ${ai.author}'s first-person voice: ${thinSections.map((s) => `"${s.heading}"`).join(", ")}`);
  if (needsNlpTerms) tasks.push(`- Naturally weave in these missing NLP terms where relevant (do not keyword-stuff): ${neuronData.missingTerms.slice(0, 8).join(", ")}`);
  const gscContext = [
    `Impressions: ${gsc?.impressions || 0} | Clicks: ${gsc?.clicks || 0} | Position: ${gsc?.position?.toFixed(1) || "n/a"} | CTR: ${gsc?.ctr?.toFixed(2) || 0}%`,
    gsc?.position && gsc.position > 5 && gsc.position < 20 ? "\u2192 Striking distance \u2014 small content improvements can push to page 1" : "",
    gsc?.impressions && gsc.impressions > 1e3 && gsc?.ctr && gsc.ctr < 3 ? "\u2192 High impressions + low CTR \u2014 title/meta and FAQ schema could improve clicks" : ""
  ].filter(Boolean).join("\n");
  const nwContext = neuronData ? [
    neuronData.targetWordCount ? `Target word count: ${neuronData.targetWordCount} (current: ${wordCount})` : "",
    neuronData.missingTerms?.length ? `Missing NLP terms: ${neuronData.missingTerms.slice(0, 10).join(", ")}` : "",
    neuronData.h2Terms?.length ? `Suggested headings: ${neuronData.h2Terms.slice(0, 5).join(" | ")}` : "",
    neuronData.peopleAlsoAsk?.length ? `People Also Ask: ${neuronData.peopleAlsoAsk.slice(0, 5).join(" | ")}` : "",
    neuronData.contentQuestions?.length ? `Content questions: ${neuronData.contentQuestions.slice(0, 5).join(" | ")}` : ""
  ].filter(Boolean).join("\n") : "NeuronWriter data unavailable";
  const contentSnippet = content.length > 3e3 ? content.slice(0, 1500) + "\n\n...[middle of post]...\n\n" + content.slice(-800) : content;
  const voiceSection = writingSample ? `Here is a sample of ${ai.author}'s actual writing voice \u2014 match this tone exactly:
"${writingSample}"
` : "";
  const prompt = `You are editing a ${contentDomain} post for ${ai.siteUrl} written by ${ai.author}${ai.authorLocation ? `, based in ${ai.authorLocation}` : ""}.
Voice: first-person, practical, authentic, specific. Never generic. Never AI-sounding. Never start a section with "I".

${voiceSection}
Style rules:
- Short, punchy sentences. Vary length.
- Specific, grounded observations (not vague praise)
- Practical details: prices, transit, timing
- Direct address to the reader
- Never use: nestled, delve, vibrant, treasure trove, bustling, hidden gem, breathtaking, truly unique, picturesque, enchanting, captivating, magical, whimsical, wanderlust

POST TITLE: ${fm.title}
FOCUS KEYWORD: ${fm.focusKeyword || fm.title}

GOOGLE SEARCH CONSOLE DATA:
${gscContext}

NEURONWRITER ANALYSIS:
${nwContext}

CURRENT CONTENT EXCERPT:
${contentSnippet}

YOUR TASKS (only what's needed \u2014 do not invent work):
${tasks.join("\n")}

OUTPUT RULES:
- Respond with ONLY a raw JSON object \u2014 no explanation, no markdown, no code fences
- Start your response with { and end with }
- Use \\n for newlines inside string values
- Only include keys you have content for

JSON FORMAT:
{"faq_section":"## Frequently Asked Questions\\n\\n**Q: question?**\\nAnswer in 2-3 sentences.\\n\\n**Q: ...**\\n...","expanded_sections":{"Exact Section Heading":"## Exact Section Heading\\n\\nExpanded content here."},"nlp_insertions":["sentence using missing term naturally"]}

FAQ must have exactly 4 Q&As drawn from People Also Ask data above.`;
  console.log(`     \u{1F916} AI content audit (FAQ: ${needsFaq}, thin sections: ${thinSections.length}, NLP terms: ${needsNlpTerms})`);
  const response = await aiChatWithRetry(prompt, "content-audit");
  if (!response) {
    console.log(`     \u26A0\uFE0F  AI content audit failed after 3 attempts`);
    return { content, frontmatter: fm, changes };
  }
  return applyGeminiResponse(response, content, fm, sections, changes, needsFaq, needsExpansion, needsNlpTerms);
}
function applyGeminiResponse(response, content, fm, sections, changes, needsFaq, needsExpansion, _needsNlpTerms) {
  let faqSection = null;
  let expanded = null;
  try {
    let raw = response.trim();
    raw = raw.replace(/^```(?:json)?\s*/im, "").replace(/```\s*$/m, "").trim();
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start !== -1 && end !== -1) {
      raw = raw.slice(start, end + 1);
      const parsed = JSON.parse(raw);
      faqSection = parsed.faq_section || null;
      expanded = parsed.expanded_sections || null;
    }
  } catch {
    const faqKeyMatch = response.match(/"faq_section"\s*:\s*"([\s\S]+?)(?=",\s*"|"\s*\}|$)/);
    if (faqKeyMatch && needsFaq) {
      faqSection = faqKeyMatch[1].replace(/\\n/g, "\n").replace(/\\"/g, '"').trim();
    }
  }
  let modified = content;
  if (faqSection && needsFaq) {
    modified = modified.trimEnd() + "\n\n" + faqSection.trim() + "\n";
    changes.push("AI: Added FAQ section (4 Q&As)");
    fm.schema = "FAQPage";
  }
  function qualityCheck(text) {
    const wordCount = text.replace(/[#*_\[\]()>]/g, "").split(/\s+/).filter(Boolean).length;
    if (wordCount < 80) return { pass: false, reason: `too short (${wordCount} words, need \u226580)` };
    const lower = text.toLowerCase();
    const hits = AI_PHRASES.filter((p) => lower.includes(p));
    if (hits.length >= 2) return { pass: false, reason: `AI phrases detected: ${hits.join(", ")}` };
    return { pass: true, reason: null };
  }
  if (expanded && needsExpansion) {
    for (const [heading, newSection] of Object.entries(expanded)) {
      const oldSection = sections.find((s) => s.heading === heading);
      if (oldSection) {
        const oldText = `## ${oldSection.heading}
${oldSection.lines.join("\n")}`;
        if (modified.includes(oldText)) {
          const qc = qualityCheck(newSection);
          if (qc.pass) {
            modified = modified.replace(oldText, newSection.trim());
            changes.push(`AI: Expanded thin section "${heading}"`);
          } else {
            changes.push(`\u23ED\uFE0F  Skipped AI expansion for "${heading}" (quality: ${qc.reason})`);
            console.log(`     \u23ED\uFE0F  Skipped "${heading}" \u2014 ${qc.reason}`);
          }
        }
      }
    }
  }
  return { content: modified, frontmatter: fm, changes };
}
async function stepClaudeSeoReview(input) {
  const changes = [];
  const { content, frontmatter, slug, gsc } = input;
  if (!process.env.GEMINI_API_KEY && !process.env.AI_PROVIDER) {
    return { content, frontmatter, changes };
  }
  const wordCount = countWords(content);
  const sections = getH2Sections(content);
  const existingLinks = [...extractExistingLinks(content)];
  const imageCount = countImages(content);
  const desc = frontmatter.description || "";
  const title = frontmatter.title || slug;
  const contentDomain = getContentDomain();
  const prompt = `You are an SEO quality reviewer. Analyze this ${contentDomain} post and return a JSON report.

POST: "${title}"
SLUG: ${slug}
FOCUS KEYWORD: "${frontmatter.focusKeyword || ""}"
WORD COUNT: ${wordCount}
META DESCRIPTION: "${desc}"
SCHEMA: ${frontmatter.schema || "none"}

GSC DATA:
- Impressions: ${gsc?.impressions || 0}
- Clicks: ${gsc?.clicks || 0}
- Avg Position: ${gsc?.position?.toFixed(1) || "n/a"}
- CTR: ${gsc?.ctr?.toFixed(2) || 0}%

CONTENT STRUCTURE:
${sections.map((s) => `## ${s.heading} (${countWords(s.lines.join("\n"))} words)`).join("\n")}

IMAGES: ${imageCount}
INTERNAL LINKS: ${existingLinks.length}
HEADINGS: ${sections.length}

Review checklist:
1. TITLE: Is the focus keyword near the start? Is it compelling and under 60 chars?
2. META: Does it include the keyword and a CTA? Is it 140-160 chars?
3. H1\u2192H2 HIERARCHY: Do H2s cover all relevant subtopics for this keyword?
4. FIRST 100 WORDS: Does the keyword appear naturally near the top?
5. E-E-A-T: Does the content show personal experience, specific details, practical tips?
6. COMPREHENSIVENESS: Are there obvious subtopics missing for this keyword?
7. READABILITY: Is the language natural and conversational (not AI-sounding)?
8. INTERNAL LINKS: Are there enough relevant internal links? Missing obvious link opportunities?
9. IMAGES: Do images have descriptive alt text?

OUTPUT FORMAT (raw JSON, no markdown):
{
  "score": 7,
  "key_issues": ["Issue 1", "Issue 2"],
  "quick_wins": ["Quick fix 1", "Quick fix 2"],
  "title_recommendation": "Suggested title or 'OK'",
  "meta_recommendation": "Suggested meta or 'OK'",
  "missing_subtopics": ["Subtopic 1", "Subtopic 2"],
  "eeat_signals": "Good: details about personal visit. Missing: specific price mentions.",
  "readability_note": "One or two concise sentences about the flow and voice.",
  "link_opportunities": "e.g. Could link to budget calculator when discussing costs",
  "overall_assessment": "Brief 1-2 sentence summary of the biggest issue to fix"
}`;
  console.log(`     \u{1F916} Claude SEO review...`);
  const response = await aiChatWithRetry(prompt, "seo-review");
  if (!response) {
    return { content, frontmatter, changes };
  }
  try {
    let raw = response.trim();
    raw = raw.replace(/^```(?:json)?\s*/im, "").replace(/```\s*$/m, "").trim();
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start !== -1 && end !== -1) {
      const review = JSON.parse(raw.slice(start, end + 1));
      const issues = review.key_issues || [];
      const quickWins = review.quick_wins || [];
      const score = review.score || "?";
      const titleRec = review.title_recommendation || "";
      const metaRec = review.meta_recommendation || "";
      if (issues.length > 0) {
        changes.push(`\u26A1 Claude SEO review score: ${score}/10`);
        for (const issue of issues) {
          changes.push(`   \u2022 Issue: ${issue}`);
        }
        for (const win of quickWins) {
          changes.push(`   \u2713 Quick win: ${win}`);
        }
      }
      if (titleRec && titleRec !== "OK" && titleRec !== frontmatter.title && titleRec.length < 90) {
        const oldTitle = frontmatter.title;
        frontmatter.title = titleRec;
        changes.push(`\u{1F527} Auto-fixed title: "${oldTitle?.slice(0, 50)}..." \u2192 "${titleRec.slice(0, 50)}..."`);
      }
      if (metaRec && metaRec !== "OK" && metaRec !== (frontmatter.description || "") && metaRec.length < 180) {
        const oldMeta = frontmatter.description;
        frontmatter.description = metaRec;
        changes.push(`\u{1F527} Auto-fixed meta description`);
      }
    }
  } catch {
    changes.push(`\u26A0\uFE0F  SEO review JSON parse failed \u2014 check raw output`);
  }
  return { content, frontmatter, changes };
}
async function stepFactCheck(input) {
  const changes = [];
  const { content, frontmatter, slug } = input;
  if (!process.env.GEMINI_API_KEY && !process.env.AI_PROVIDER) {
    return { content, frontmatter, changes };
  }
  const pricePattern = /[€$£]\s*\d+(?:[.,]\d+)?(?:\s*(?:€|euro|EUR|USD|GBP|dollars?|pounds?))?/g;
  const prices = [...new Set(content.match(pricePattern) || [])];
  const parsedPrices = prices.map((price) => {
    const match = price.match(/([€$£])(\d+(?:[.,]\d+)?)/);
    if (match) {
      const currency = match[1];
      const value = parseFloat(match[2].replace(",", "."));
      return {
        original: price,
        currency,
        value,
        formatted: `${currency}${value.toFixed(2)}`
      };
    }
    return null;
  }).filter(Boolean);
  const hoursPattern = /(?:open|closed|hours?)\s*(?:[:=]?\s*)?(?:\d{1,2}(?::\d{0,2})?\s*(?:am|pm|AM|PM|hrs?)?\s*(?:-|to|–)\s*\d{1,2}(?::\d{0,2})?\s*(?:am|pm|AM|PM|hrs?)?|24\s*hrs?|24\s*hours?)/gi;
  const openingHours = [...new Set(content.match(hoursPattern) || [])];
  const addressPattern = /\d{1,4}\s*[a-zA-Z\s]+(?:street|st|avenue|ave|road|rd|boulevard|blvd|lane|ln|drive|dr|court|ct|place|pl|square|sq|terrace|ter|circle|cir|way)\b/i;
  const addresses = [...new Set(content.match(addressPattern) || [])];
  const datePattern = /(?:\b(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2}(?:,\s*\d{4})?|\d{1,2}\s*(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s*(?:\d{4})?|\d{1,2}\/\d{1,2}\/\d{2,4}|\d{1,2}-\d{1,2}-\d{2,4})/g;
  const eventDates = [...new Set(content.match(datePattern) || [])];
  const postTitle = frontmatter.title || slug;
  const category = frontmatter.category || getDefaultCategory();
  const destination = (frontmatter.tags || [])[0] || "";
  const domain = getContentDomain();
  let prompt = `You are verifying claims in a ${domain} post.

POST TITLE: "${postTitle}"
CATEGORY: ${category}
DESTINATION: ${destination}

`;
  const hasPrices = prices.length > 0;
  const hasHours = openingHours.length > 0;
  const hasAddresses = addresses.length > 0;
  const hasEventDates = eventDates.length > 0;
  if (hasPrices) {
    prompt += `PRICES FOUND IN THE POST:
${parsedPrices.slice(0, 5).map((p, i) => `${i + 1}. ${p.original} (${p.currency}${p.value.toFixed(2)})`).join("\n")}

`;
  }
  if (hasHours) {
    prompt += `OPENING HOURS FOUND IN THE POST:
${openingHours.map((h, i) => `${i + 1}. ${h}`).join("\n")}

`;
  }
  if (hasAddresses) {
    prompt += `ADDRESSES FOUND IN THE POST:
${addresses.map((a, i) => `${i + 1}. ${a}`).join("\n")}

`;
  }
  if (hasEventDates) {
    prompt += `EVENT DATES FOUND IN THE POST:
${eventDates.map((d, i) => `${i + 1}. ${d}`).join("\n")}

`;
  }
  prompt += `For each claim, tell me:
1. Is this claim still realistic/current? (yes/no/uncertain)
2. What's the current information if it has changed?
3. What's your confidence level? (high/medium/low)

OUTPUT: Raw JSON object only, no markdown.
{"prices":[{"claim":"\u20AC30","still_accurate":"yes","current_price":"\u20AC30","confidence":"high","note":"Still accurate"}],"openingHours":[{"claim":"9am-5pm","still_accurate":"yes","current_hours":"9am-6pm","confidence":"medium","note":"Hours extended"}],"addresses":[{"claim":"123 Main Street","still_accurate":"yes","current_address":"123 Main Street","confidence":"high","note":"Address verified"}],"eventDates":[{"claim":"January 1, 2024","still_accurate":"no","current_date":"January 1, 2025","confidence":"high","note":"Event date updated"}]}
`;
  const itemsToCheck = prices.length + openingHours.length + addresses.length + eventDates.length;
  console.log(`     \u{1F50D} Fact check: ${itemsToCheck} items found`);
  const response = await aiChatWithRetry(prompt, "fact-check");
  if (!response) {
    console.log(`     \u26A0\uFE0F  Fact check failed after 3 attempts`);
    return { content, frontmatter, changes };
  }
  try {
    let raw = response.trim();
    raw = raw.replace(/^```(?:json)?\s*/im, "").replace(/```\s*$/m, "").trim();
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start !== -1 && end !== -1) {
      const report = JSON.parse(raw.slice(start, end + 1));
      if (report.prices && report.prices.length > 0) {
        const priceReports = report.prices;
        const flaggedPrices = priceReports.filter((p) => p.still_accurate === "no");
        if (flaggedPrices.length > 0) {
          for (const p of flaggedPrices) {
            changes.push(`\u{1F534} Price may be outdated: claimed "${p.claim}", current ~"${p.current_price}" (confidence: ${p.confidence})`);
          }
        } else {
          changes.push(`\u2705 All ${priceReports.length} prices verified (via Google Search grounding)`);
        }
      }
      if (report.openingHours && report.openingHours.length > 0) {
        const hoursReports = report.openingHours;
        const flaggedHours = hoursReports.filter((h) => h.still_accurate === "no");
        if (flaggedHours.length > 0) {
          for (const h of flaggedHours) {
            changes.push(`\u{1F534} Opening hours may be outdated: claimed "${h.claim}", current ~"${h.current_hours}" (confidence: ${h.confidence})`);
          }
        } else {
          changes.push(`\u2705 All ${hoursReports.length} opening hours verified (via Google Search grounding)`);
        }
      }
      if (report.addresses && report.addresses.length > 0) {
        const addressReports = report.addresses;
        const flaggedAddresses = addressReports.filter((a) => a.still_accurate === "no");
        if (flaggedAddresses.length > 0) {
          for (const a of flaggedAddresses) {
            changes.push(`\u{1F534} Address may be outdated: claimed "${a.claim}", current ~"${a.current_address}" (confidence: ${a.confidence})`);
          }
        } else {
          changes.push(`\u2705 All ${addressReports.length} addresses verified (via Google Search grounding)`);
        }
      }
      if (report.eventDates && report.eventDates.length > 0) {
        const eventDateReports = report.eventDates;
        const flaggedEventDates = eventDateReports.filter((d) => d.still_accurate === "no");
        if (flaggedEventDates.length > 0) {
          for (const d of flaggedEventDates) {
            changes.push(`\u{1F534} Event date may be outdated: claimed "${d.claim}", current ~"${d.current_date}" (confidence: ${d.confidence})`);
          }
        } else {
          changes.push(`\u2705 All ${eventDateReports.length} event dates verified (via Google Search grounding)`);
        }
      }
    }
  } catch {
    changes.push(`\u26A0\uFE0F  Fact check JSON parse failed`);
  }
  return { content, frontmatter, changes };
}
async function processPost(slug, filePath, gscPages, auditLog, opts) {
  const { mode, dryRun } = opts;
  const callsBefore = getAiCallCount();
  const maxCallsPerPost = (() => {
    try {
      return loadConfig().aiLimits?.maxCallsPerPost ?? Infinity;
    } catch {
      return Infinity;
    }
  })();
  function canCallAi() {
    const used = getAiCallCount() - callsBefore;
    if (used >= maxCallsPerPost) {
      console.log(`     \u26A0\uFE0F  Per-post AI limit (${maxCallsPerPost}) reached \u2014 skipping remaining AI steps`);
      return false;
    }
    return true;
  }
  if (opts.skipAlreadyDone && isAlreadyDone(auditLog, slug)) {
    return { slug, changes: 0, before: {}, after: {}, neuronData: null };
  }
  console.log(`
  \u{1F4C4} ${sanitizeLog2(slug)}`);
  const raw = fs34.readFileSync(filePath, "utf8");
  const parsed = parseMdx(raw);
  const originalKeys = new Set(Object.keys(parsed.frontmatter));
  const strictFm = loadConfig().frontmatter?.allowNewKeys === false;
  if (!parsed.frontmatter.slug) parsed.frontmatter.slug = slug;
  const gsc = gscPages[slug] || {};
  const input = { slug, filePath, content: parsed.content, frontmatter: parsed.frontmatter, gsc };
  const before = {
    word_count: countWords(parsed.content),
    internal_links: countInternalLinks(parsed.content),
    images: countImages(parsed.content),
    meta_description_length: (parsed.frontmatter.description || "").length,
    neuronwriter_score: null
  };
  console.log(`     Words: ${before.word_count} | Links: ${before.internal_links} | Images: ${before.images} | GSC pos: ${gsc.position?.toFixed(1) ?? "n/a"}`);
  const category = parsed.frontmatter.category || parsed.frontmatter.tags?.[0] || "unknown";
  if (gsc?.impressions && gsc.impressions > 0) {
    const delta = checkGscDelta(slug, mode, category, gsc);
    if (delta) {
      const dir = delta.positionChange < 0 ? "improved" : "declined";
      console.log(`     \u{1F4C8} GSC since last audit: pos ${delta.positionChange > 0 ? "+" : ""}${delta.positionChange.toFixed(1)} (${sanitizeLog2(dir)}), ${delta.clicksChange > 0 ? "+" : ""}${delta.clicksChange} clicks`);
    }
  }
  let state = { content: input.content, frontmatter: input.frontmatter };
  const allChanges = [];
  let neuronData = null;
  if (mode === "all" || mode === "keywords") {
    const result = await stepKeywordResearch({ ...input, content: state.content, frontmatter: state.frontmatter });
    state = { content: result.content, frontmatter: result.frontmatter };
    allChanges.push(...result.changes);
    recordStep(slug, "keywords", category, result.changes.length, gsc);
  }
  if (mode === "all" || mode === "meta") {
    const result = stepFixFrontmatter({ ...input, content: state.content, frontmatter: state.frontmatter });
    state = { content: result.content, frontmatter: result.frontmatter };
    allChanges.push(...result.changes);
    recordStep(slug, "meta", category, result.changes.length, gsc);
  }
  if (mode === "all" || mode === "links") {
    const result = stepInjectLinks({ ...input, content: state.content, frontmatter: state.frontmatter });
    state = { content: result.content, frontmatter: result.frontmatter };
    allChanges.push(...result.changes);
    recordStep(slug, "links", category, result.changes.length, gsc);
  }
  if (mode === "all" || mode === "links" || mode === "affiliates") {
    const result = stepInjectAffiliates({ ...input, content: state.content, frontmatter: state.frontmatter });
    state = { content: result.content, frontmatter: result.frontmatter };
    allChanges.push(...result.changes);
    recordStep(slug, "affiliates", category, result.changes.length, gsc);
  }
  if (mode === "all" || mode === "images") {
    if (before.images < 2 || before.word_count > 800 && before.images < 3) {
      const result = await stepInjectImages({ ...input, content: state.content, frontmatter: state.frontmatter });
      state = { content: result.content, frontmatter: result.frontmatter };
      allChanges.push(...result.changes);
      recordStep(slug, "images", category, result.changes.length, gsc);
    } else {
      console.log(`     \u2713 Images sufficient (${before.images})`);
    }
  }
  if (mode === "all" || mode === "neuron" || mode === "content") {
    const result = await stepNeuronWriter({ ...input, content: state.content, frontmatter: state.frontmatter });
    neuronData = result.neuronData;
    recordStep(slug, "neuron", category, 0, gsc);
  }
  if ((mode === "all" || mode === "content") && canCallAi()) {
    const result = await stepGeminiContent(
      { ...input, content: state.content, frontmatter: state.frontmatter },
      neuronData
    );
    state = { content: result.content, frontmatter: result.frontmatter };
    allChanges.push(...result.changes);
    recordStep(slug, "content", category, result.changes.length, gsc);
  }
  if ((mode === "all" || mode === "review") && canCallAi()) {
    const result = await stepClaudeSeoReview({ ...input, content: state.content, frontmatter: state.frontmatter });
    state = { content: result.content, frontmatter: result.frontmatter };
    allChanges.push(...result.changes);
    recordStep(slug, "review", category, result.changes.length, gsc);
  }
  if (mode === "all" || mode === "schema") {
    const schemaResult = processSchema(state.frontmatter, state.content);
    if (!schemaResult.isValid) {
      console.log(`     \u26A0\uFE0F  Schema validation errors:`);
      schemaResult.errors.forEach((error) => console.log(`        \u2022 ${error}`));
    }
    if (schemaResult.warnings.length > 0) {
      console.log(`     \u2139\uFE0F  Schema warnings:`);
      schemaResult.warnings.forEach((warning) => console.log(`        \u2022 ${warning}`));
    }
    state.content = schemaResult.updatedContent;
    allChanges.push(`Updated schema: ${schemaResult.schema["@type"]}`);
    recordStep(slug, "schema", category, 1, gsc);
  }
  if (mode === "all" || mode === "quality") {
    const result = await stepContentQualityAudit({ ...input, content: state.content, frontmatter: state.frontmatter });
    state.content = result.content;
    allChanges.push(...result.changes);
    recordStep(slug, "quality", category, result.changes.length, gsc);
  }
  if (mode === "all" || mode === "geo") {
    const geoResult = stepGeoAudit({ ...input, content: state.content, frontmatter: state.frontmatter });
    allChanges.push(...geoResult.changes);
    const data = geoResult.data;
    if (data) {
      data.issues.forEach((i) => console.log(`     \u{1F534} GEO: ${i}`));
      data.warnings.forEach((w) => console.log(`     \u26A0\uFE0F  GEO: ${w}`));
      data.quickWins.forEach((q) => console.log(`     \u{1F4A1} GEO: ${q}`));
    }
    recordStep(slug, "geo", category, geoResult.changes.length, gsc);
  }
  if ((mode === "all" || mode === "bluf") && canCallAi()) {
    const blufResult = await stepBlufAudit({ ...input, content: state.content, frontmatter: state.frontmatter });
    const data = blufResult.data;
    if (data && !data.degraded) {
      if (data.blufStatement) console.log(`     \u{1F4CC} BLUF: ${data.blufStatement.slice(0, 140)}`);
    } else if (data) {
      console.log(`     \u23ED  ${sanitizeLog2(data.message || "BLUF skipped")}`);
    }
    recordStep(slug, "bluf", category, blufResult.changes.length, gsc);
  }
  if (mode === "all" || mode === "technical") {
    const result = await stepTechnicalAudit({ ...input, content: state.content, frontmatter: state.frontmatter });
    allChanges.push(...result.changes);
    recordStep(slug, "technical", category, result.changes.length, gsc);
  }
  if ((mode === "all" || mode === "factcheck") && canCallAi()) {
    const result = await stepFactCheck({ ...input, content: state.content, frontmatter: state.frontmatter });
    allChanges.push(...result.changes);
    recordStep(slug, "factcheck", category, result.changes.length, gsc);
  }
  if (mode === "reciprocal-links") {
    const result = stepInjectReciprocalLinks({ ...input, content: state.content, frontmatter: state.frontmatter }, { dryRun });
    allChanges.push(...result.changes);
    recordStep(slug, "reciprocal-links", category, result.changes.length, gsc);
  }
  if (mode === "all" || mode === "report") {
    const reportResult = stepExportReport({
      ...input,
      content: state.content,
      frontmatter: state.frontmatter
    }, {
      format: "pdf",
      outputDir: "reports"
    });
    allChanges.push(...reportResult.changes);
    recordStep(slug, "report", category, reportResult.changes.length, gsc);
  }
  const after = {
    word_count: countWords(state.content),
    internal_links: countInternalLinks(state.content),
    images: countImages(state.content),
    meta_description_length: (state.frontmatter.description || "").length
  };
  if (allChanges.length > 0) {
    if (!dryRun) {
      const writeFm = {};
      if (strictFm) {
        for (const k of Object.keys(state.frontmatter)) {
          if (originalKeys.has(k)) writeFm[k] = state.frontmatter[k];
        }
      } else {
        Object.assign(writeFm, state.frontmatter);
      }
      const newRaw = buildFrontmatterBlock(writeFm) + state.content;
      fs34.writeFileSync(filePath, newRaw, "utf8");
    }
    console.log(`     ${dryRun ? "[DRY RUN] Would apply" : "\u2705 Written"} (${allChanges.length} changes)`);
    for (const c of allChanges) console.log(`       \u2022 ${c}`);
  } else {
    console.log(`     \u2713 No changes needed`);
  }
  if (!dryRun && gsc?.impressions) {
    logRun({ slug, step: mode, category, changesApplied: allChanges.length, gscBefore: null, gscAfter: { date: "", ...gsc }, gscDelta: null });
  }
  const reviewDate = /* @__PURE__ */ new Date();
  reviewDate.setDate(reviewDate.getDate() + 90);
  logEntry(auditLog, slug, {
    status: allChanges.length > 0 ? "completed" : "skipped",
    changes_made: allChanges,
    before,
    after,
    gsc_data: {
      impressions: gsc.impressions || 0,
      clicks: gsc.clicks || 0,
      position: gsc.position || null,
      ctr: gsc.ctr ? `${gsc.ctr.toFixed(2)}%` : null
    },
    neuronwriter_query_id: neuronData?.queryId || null,
    neuronwriter_notes: neuronData?.notes || null,
    neuronwriter_missing_terms: neuronData?.missingTerms || [],
    neuronwriter_suggested_h2s: neuronData?.h2Terms || [],
    next_review: allChanges.length > 0 ? reviewDate.toISOString().split("T")[0] : null,
    notes: gsc.impressions && gsc.impressions > 1e3 && gsc.ctr && gsc.ctr < 3 ? `High impressions (${gsc.impressions}) + low CTR (${gsc.ctr.toFixed(2)}%) \u2014 consider title rewrite` : "",
    flagged_for_manual: !!(before.word_count < 400 || neuronData?.targetWordCount && before.word_count < neuronData.targetWordCount * 0.5)
  });
  return { slug, changes: allChanges.length, before, after, neuronData };
}
function loadPost(slug) {
  const postsDir = getPostsDir();
  const filePath = path35.join(postsDir, `${slug}.mdx`);
  if (!filePath.endsWith(".mdx") && !filePath.endsWith(".md")) {
    const mdxPath = path35.join(postsDir, `${slug}.mdx`);
    const mdPath = path35.join(postsDir, `${slug}.md`);
    if (fs34.existsSync(mdxPath)) return readPostFile(mdxPath);
    if (fs34.existsSync(mdPath)) return readPostFile(mdPath);
    return null;
  }
  return fs34.existsSync(filePath) ? readPostFile(filePath) : null;
}
function readPostFile(filePath) {
  const raw = fs34.readFileSync(filePath, "utf-8");
  const { frontmatter, content } = parseMdx(raw);
  if (!frontmatter.slug) frontmatter.slug = path35.basename(filePath, path35.extname(filePath));
  return { filePath, content, frontmatter };
}
function registerAllStepRunners() {
  registerStepRunner("keyword-research", async (slug) => {
    try {
      const post = loadPost(slug);
      if (!post) return { success: true, changes: [], data: {} };
      const result = await stepKeywordResearch({ slug, filePath: post.filePath, content: post.content, frontmatter: post.frontmatter, gsc: {} });
      return { success: true, changes: result.changes, data: { focusKeyword: result.frontmatter.focusKeyword } };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Keyword research failed" };
    }
  });
  registerStepRunner("fix-frontmatter", async (slug) => {
    try {
      const post = loadPost(slug);
      if (!post) return { success: true, changes: [] };
      const result = stepFixFrontmatter({ slug, filePath: post.filePath, content: post.content, frontmatter: post.frontmatter, gsc: {} });
      return { success: true, changes: result.changes, data: { schema: result.frontmatter.schema } };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Fix frontmatter failed" };
    }
  });
  registerStepRunner("inject-links", async (slug) => {
    try {
      const post = loadPost(slug);
      if (!post) return { success: true, changes: [] };
      const result = stepInjectLinks({ slug, filePath: post.filePath, content: post.content, frontmatter: post.frontmatter, gsc: {} });
      return { success: true, changes: result.changes, data: { linksAdded: result.changes.length } };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Inject links failed" };
    }
  });
  registerStepRunner("inject-affiliates", async (slug) => {
    try {
      const post = loadPost(slug);
      if (!post) return { success: true, changes: [] };
      const result = stepInjectAffiliates({ slug, filePath: post.filePath, content: post.content, frontmatter: post.frontmatter, gsc: {} });
      return { success: true, changes: result.changes, data: { linksAdded: result.changes.length } };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Inject affiliates failed" };
    }
  });
  registerStepRunner("inject-images", async (slug) => {
    if (!checkIntegration("pexels").available && !checkIntegration("unsplash").available) {
      throw new SkipStepError("No image API configured");
    }
    try {
      const post = loadPost(slug);
      if (!post) return { success: true, changes: [] };
      const result = await stepInjectImages({ slug, filePath: post.filePath, content: post.content, frontmatter: post.frontmatter, gsc: {} });
      return { success: true, changes: result.changes, data: { imagesAdded: result.changes.length } };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Inject images failed" };
    }
  });
  registerStepRunner("content-audit", async (slug) => {
    try {
      const post = loadPost(slug);
      if (!post) return { success: true, changes: [] };
      const result = await stepGeminiContent({ slug, filePath: post.filePath, content: post.content, frontmatter: post.frontmatter, gsc: {} }, null);
      return { success: true, changes: result.changes, data: { expandedSections: result.changes.filter((c) => c.includes("expanded")).length } };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Content audit failed" };
    }
  });
  registerStepRunner("seo-review", async (slug) => {
    try {
      const post = loadPost(slug);
      if (!post) return { success: true, changes: [], data: { score: 5 } };
      const result = await stepClaudeSeoReview({ slug, filePath: post.filePath, content: post.content, frontmatter: post.frontmatter, gsc: {} });
      return { success: true, changes: result.changes, data: { score: 5 } };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "SEO review failed" };
    }
  });
  registerStepRunner("schema-validation", async (slug) => {
    try {
      const post = loadPost(slug);
      if (!post) return { success: true, changes: [], data: { types: [] } };
      const { processSchema: processSchema2 } = await Promise.resolve().then(() => (init_schema(), schema_exports));
      const result = processSchema2(post.frontmatter, post.content);
      return { success: true, changes: [], data: { types: result.schema?.["@type"] ? [result.schema["@type"]] : [] } };
    } catch (e) {
      return { success: true, changes: [], data: { types: [] } };
    }
  });
  registerStepRunner("quality-audit", async (slug) => {
    try {
      const post = loadPost(slug);
      if (!post) return { success: true, changes: [], data: { score: 50 } };
      const { stepContentQualityAudit: stepContentQualityAudit2 } = await Promise.resolve().then(() => (init_content_quality2(), content_quality_exports));
      const result = await stepContentQualityAudit2({ slug, filePath: post.filePath, content: post.content, frontmatter: post.frontmatter, gsc: {} });
      return { success: true, changes: result.changes, data: { qualityScore: result.changes.length > 0 ? 60 : 50 } };
    } catch (e) {
      return { success: true, changes: [], data: { score: 50 } };
    }
  });
  registerStepRunner("effort-audit", async (slug) => {
    try {
      const post = loadPost(slug);
      if (!post) return { success: true, changes: [], data: { effortScore: 50 } };
      const result = await stepEffortScoreAudit({ slug, filePath: post.filePath, content: post.content, frontmatter: post.frontmatter, gsc: {} });
      return { success: true, changes: result.changes, data: { effortScore: result.data?.breakdown.totalScore ?? 50, rating: result.data?.breakdown.rating } };
    } catch (e) {
      return { success: true, changes: [], data: { effortScore: 50 } };
    }
  });
  registerStepRunner("technical-audit", async (slug) => {
    try {
      const post = loadPost(slug);
      if (!post) return { success: true, changes: [], data: { scores: { crawl: 50, index: 50, mobile: 50, performance: 50, schema: 50 }, severityCounts: { high: 0, medium: 0, low: 0, info: 0 }, signals: [] } };
      const result = await stepTechnicalAudit({ slug, filePath: post.filePath, content: post.content, frontmatter: post.frontmatter, gsc: {} });
      return { success: true, changes: result.changes, data: { scores: { crawl: 50, index: 50, mobile: 50, performance: 50, schema: 50 } } };
    } catch (e) {
      return { success: true, changes: [], data: {} };
    }
  });
  registerStepRunner("fact-check", async (slug) => {
    try {
      const post = loadPost(slug);
      if (!post) return { success: true, changes: [] };
      const result = await stepFactCheck({ slug, filePath: post.filePath, content: post.content, frontmatter: post.frontmatter, gsc: {} });
      return { success: true, changes: result.changes, data: { verified: result.changes.some((c) => c.includes("verified")) } };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Fact check failed" };
    }
  });
  registerStepRunner("bluf", async (slug) => {
    try {
      const post = loadPost(slug);
      if (!post) return { success: true, changes: [], data: {} };
      const result = await stepBlufAudit({ slug, filePath: post.filePath, content: post.content, frontmatter: post.frontmatter, gsc: {} });
      return { success: true, changes: result.changes, data: result.data || {} };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "BLUF generation failed" };
    }
  });
  registerStepRunner("reciprocal-links", async (slug) => {
    try {
      const post = loadPost(slug);
      if (!post) return { success: true, changes: [] };
      const result = stepInjectReciprocalLinks({ slug, filePath: post.filePath, content: post.content, frontmatter: post.frontmatter, gsc: {} });
      return { success: true, changes: result.changes, data: { postsEdited: result.changes.length } };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Reciprocal links failed" };
    }
  });
  registerStepRunner("report-export", async (slug) => {
    try {
      const post = loadPost(slug);
      if (!post) return { success: true, changes: [] };
      const result = stepExportReport({ slug, filePath: post.filePath, content: post.content, frontmatter: post.frontmatter, gsc: {} }, { format: "json", outputDir: ".seoflow/reports" });
      return { success: true, changes: result.changes };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Report export failed" };
    }
  });
  registerStepRunner("backlinks", async (slug) => {
    try {
      const { BacklinkAnalyzer: BacklinkAnalyzer2 } = await Promise.resolve().then(() => (init_backlinks(), backlinks_exports));
      const { getSiteUrl: getSiteUrl3 } = await Promise.resolve().then(() => (init_config(), config_exports));
      const url = `${getSiteUrl3().replace(/\/$/, "")}/${slug}`;
      const result = BacklinkAnalyzer2.analyze(url, { includeBing: true, includeCommonCrawl: true });
      return { success: true, changes: [`Backlinks: ${result.totalBacklinks} from ${result.referringDomains} domains`], data: { totalBacklinks: result.totalBacklinks, referringDomains: result.referringDomains } };
    } catch (e) {
      return { success: true, changes: [], data: {} };
    }
  });
  registerStepRunner("drift-baseline", async (slug) => {
    try {
      const { DriftMonitor: DriftMonitor2 } = await Promise.resolve().then(() => (init_drift(), drift_exports));
      const { getSiteUrl: getSiteUrl3 } = await Promise.resolve().then(() => (init_config(), config_exports));
      const url = `${getSiteUrl3().replace(/\/$/, "")}/${slug}`;
      const baseline = DriftMonitor2.captureBaseline(url);
      return { success: true, changes: [`Drift baseline captured: ${baseline.id}`], data: { baselineId: baseline.id } };
    } catch (e) {
      return { success: true, changes: [], data: {} };
    }
  });
  let citationsRanThisProcess = false;
  registerStepRunner("citations", async (slug) => {
    if (citationsRanThisProcess) {
      return { success: true, changes: [], data: { note: "citations already probed this run" } };
    }
    citationsRanThisProcess = true;
    try {
      const { runCitationsProbes: runCitationsProbes2 } = await Promise.resolve().then(() => (init_citations(), citations_exports));
      const run = await runCitationsProbes2({});
      console.log(`   \u{1F50E} citations: ${run.probes.length} probes, ${run.budget.callsUsed}/${run.budget.callsCap} calls, est. $${run.budget.costUsd.toFixed(4)}, status ${run.status}`);
      return {
        success: true,
        changes: [],
        data: {
          runId: run.id,
          status: run.status,
          probes: run.probes.length,
          cited: run.probes.filter((p) => p.mentionCount > 0).length
        }
      };
    } catch (e) {
      if (e instanceof SkipStepError) throw e;
      return { success: false, error: e instanceof Error ? e.message : "Citations probe failed" };
    }
  });
  appendLog({ type: "note", summary: "Step runners registered with orchestrator" });
}
var AI_PHRASES, _toolTriggers, _bookingTriggers, _affiliateTriggers;
var init_steps = __esm({
  "pipeline/steps.ts"() {
    "use strict";
    init_mdx_parser();
    init_pexels_client();
    init_imagekit_client();
    init_neuronwriter();
    init_ai_provider();
    init_audit_log();
    init_ubersuggest_client();
    init_semrush_client();
    init_ahrefs_client();
    init_config();
    init_ai_provider();
    init_learning();
    init_schema();
    init_technical();
    init_content_quality2();
    init_geo();
    init_bluf2();
    init_effort_score2();
    init_report_export();
    init_orchestrator();
    init_brain();
    init_effort_score2();
    init_degradation();
    AI_PHRASES = ["nestled", "delve", "vibrant", "treasure trove", "bustling", "hidden gem", "breathtaking", "truly unique", "picturesque", "enchanting", "captivating", "metropolis", "testament to", "rich tapestry", "magical", "whimsical", "wanderlust", "a must-visit"];
    _toolTriggers = null;
    _bookingTriggers = null;
    _affiliateTriggers = null;
  }
});

// run.ts
var run_exports = {};
__export(run_exports, {
  runPipeline: () => runPipeline2
});
import fs35 from "fs";
import path36 from "path";
async function cmdCluster() {
  loadEnv();
  loadConfig();
  const seed = VERB_ARG || rawArgs.find((arg) => !arg.startsWith("--"));
  if (!seed) {
    console.log("\n\u274C No seed keyword provided");
    console.log("Usage: seoflow cluster <seed-keyword>\n");
    process.exit(1);
  }
  console.log(`
\u{1F3AF} Semantic Clustering: "${seed}"`);
  const { generateClusterPlan: generateClusterPlan2, saveClusterPlan: saveClusterPlan2 } = await Promise.resolve().then(() => (init_cluster(), cluster_exports));
  const plan = await generateClusterPlan2(seed);
  const outputDir = "cluster-plan";
  saveClusterPlan2(plan, outputDir);
  console.log(`
\u2705 Cluster plan generated!`);
  console.log(`   View: cat ${outputDir}/cluster-plan.md`);
  console.log(`   File: ${outputDir}/cluster-plan.json`);
  console.log(`   Total posts: ${plan.meta.totalPosts}`);
  console.log(`   Estimated words: ${plan.meta.estimatedWords.toLocaleString()}`);
  console.log("");
}
async function cmdBrief() {
  loadEnv();
  loadConfig();
  const keyword = VERB_ARG || rawArgs.find((arg) => !arg.startsWith("--"));
  if (!keyword) {
    console.log("\n\u274C No keyword provided");
    console.log("Usage: seoflow brief <keyword>\n");
    process.exit(1);
  }
  console.log(`
\u{1F4DD} Generating Content Brief: "${keyword}"`);
  const { generateContentBrief: generateContentBrief2, saveContentBrief: saveContentBrief2 } = await Promise.resolve().then(() => (init_content_brief(), content_brief_exports));
  const brief = await generateContentBrief2(keyword);
  saveContentBrief2(brief);
  console.log(`
\u2705 Content brief generated!`);
  const slug = keyword.toLowerCase().replace(/\s+/g, "-");
  console.log(`   View: cat content-briefs/${slug}-brief.md`);
  console.log(`   File: content-briefs/${slug}-brief.json`);
  console.log(`   Target word count: ${brief.targetWordCount.toLocaleString()} words`);
  console.log(`   Sections: ${brief.outline.length}`);
  console.log("");
}
async function cmdCitations() {
  loadEnv();
  const cfg = loadConfig();
  const topic = (() => {
    const i = rawArgs.indexOf("--topic");
    return i !== -1 ? rawArgs[i + 1] : null;
  })();
  const limit = (() => {
    const i = rawArgs.indexOf("--limit");
    return i !== -1 ? parseInt(rawArgs[i + 1]) || null : null;
  })();
  resetAiCallCounter();
  const { runCitationsProbes: runCitationsProbes2, loadHistory: loadHistory2, appendRun: appendRun2, formatRunTable: formatRunTable2 } = await Promise.resolve().then(() => (init_citations(), citations_exports));
  try {
    const run = await runCitationsProbes2({ topic, limit });
    const history = loadHistory2();
    if (!history.siteUrl) history.siteUrl = cfg.siteUrl;
    appendRun2(history, run);
    for (const line of formatRunTable2(run, cfg.siteName)) console.log(line);
    const aiCalls = getAiCallCount();
    const budget = cfg.aiLimits?.maxCallsPerRun;
    console.log(`   \u2705 citations: ${run.budget.callsUsed} calls used (cap ${run.budget.callsCap})${budget ? `, AI budget ${aiCalls}/${budget}` : ""}
`);
  } catch (e) {
    if (e instanceof SkipStepError) {
      console.log(`
\u23ED  ${e.message} \u2014 skipping citations run (exit 0).
`);
      return;
    }
    throw e;
  }
}
async function cmdSov() {
  loadEnv();
  const cfg = loadConfig();
  const { loadHistory: loadHistory2, aggregateSov: aggregateSov2, saveSov: saveSov2, formatSovTable: formatSovTable2, getCitationsPaths: getCitationsPaths2 } = await Promise.resolve().then(() => (init_citations(), citations_exports));
  const history = loadHistory2();
  if (!history.runs.length) {
    console.log("\n\u23ED  No citation history yet \u2014 run `seoflow citations` first.\n");
    return;
  }
  const windowRuns = cfg.citations?.windowRuns ?? 30;
  const summary = aggregateSov2(history, windowRuns);
  saveSov2(summary);
  for (const line of formatSovTable2(summary, cfg.siteName)) console.log(line);
  console.log(`   Data: ${getCitationsPaths2().sovPath}
`);
}
async function cmdBluf() {
  loadEnv();
  loadConfig();
  const slug = VERB_ARG || rawArgs.find((arg) => !arg.startsWith("--"));
  if (!slug) {
    console.log("\n\u274C No post slug provided");
    console.log("Usage: seoflow bluf <slug>\n");
    process.exit(1);
  }
  const safeSlug = slug.replace(/[\r\n]/g, " ");
  console.log(`
\u{1F4CC} Generating BLUF Summary: "${safeSlug}"`);
  const { generateBluf: generateBluf2, saveBluf: saveBluf2 } = await Promise.resolve().then(() => (init_bluf(), bluf_exports));
  const result = await generateBluf2(slug);
  if (!result || result.degraded) {
    const message = (result?.message || "BLUF skipped \u2014 no AI key configured").replace(/[\r\n]/g, " ");
    console.log(`
\u23ED  ${message}`);
    console.log("   Set GEMINI_API_KEY or OPENROUTER_API_KEY to enable BLUF summaries.");
    console.log("");
    return;
  }
  console.log(`
${"\u2550".repeat(60)}`);
  console.log(`\u{1F4CC} BLUF SUMMARY: ${result.title}`);
  console.log(`${"\u2550".repeat(60)}`);
  if (result.blufStatement) {
    console.log(`
${result.blufStatement}
`);
  }
  if (result.quickAnswer) {
    console.log(`Quick Answer:`);
    console.log(`${result.quickAnswer}
`);
  }
  if (result.keyFacts.length > 0) {
    console.log(`Key Facts:`);
    const factWidth = Math.max("Fact".length, ...result.keyFacts.map((k) => k.fact.length));
    console.log(`  ${"FACT".padEnd(factWidth)}  DETAIL`);
    console.log(`  ${"\u2500".repeat(factWidth)}  ${"\u2500".repeat(60)}`);
    for (const kf of result.keyFacts) {
      console.log(`  ${kf.fact.padEnd(factWidth)}  ${kf.detail.slice(0, 100)}`);
    }
    console.log("");
  }
  if (result.sections.length > 0) {
    console.log(`Scannable Sections:`);
    for (const s of result.sections) {
      console.log(`  \u2022 ${s.heading}`);
      if (s.summary) console.log(`      ${s.summary}`);
    }
    console.log("");
  }
  if (result.qaPairs.length > 0) {
    console.log(`Q&A:`);
    for (const q of result.qaPairs) {
      console.log(`  Q: ${q.question}`);
      console.log(`  A: ${q.answer}`);
    }
    console.log("");
  }
  const { mdPath, jsonPath } = saveBluf2(result);
  console.log(`\u2705 BLUF summary generated!`);
  console.log(`   View: cat ${mdPath}`);
  console.log(`   File: ${jsonPath}`);
  console.log("");
}
async function cmdExtensions() {
  const { formatExtensionStatus: formatExtensionStatus2, getSupportedExtensions: getSupportedExtensions2, installExtension: installExtension2, getExtensionState: getExtensionState2 } = await Promise.resolve().then(() => (init_extensions(), extensions_exports));
  const subcommand = rawArgs[1];
  const extensionId = rawArgs[2];
  if (subcommand === "install") {
    const result = installExtension2(extensionId || "", { rootDir: process.cwd() });
    if (result.status === "unavailable") {
      console.error(`Unknown extension: ${extensionId}`);
      process.exit(1);
    }
    console.log(`Installed extension: ${result.extensionId}`);
    return;
  }
  if (subcommand === "status") {
    const state = getExtensionState2(process.cwd());
    if (Object.keys(state).length === 0) {
      console.log("No extensions installed yet.");
      return;
    }
    for (const [id, extState] of Object.entries(state)) {
      console.log(`${id}: ${extState.status}`);
    }
    return;
  }
  console.log("Supported optional extensions:");
  for (const ext of getSupportedExtensions2()) {
    console.log(`- ${ext.id}: ${ext.name} \u2014 ${ext.description}`);
  }
  console.log("\nInstalled state:");
  for (const line of formatExtensionStatus2(process.cwd())) {
    console.log(line);
  }
}
async function cmdInit() {
  const configPath = path36.join(process.cwd(), "seoflow.config.json");
  if (fs35.existsSync(configPath)) {
    console.log("\u2713 seoflow.config.json already exists");
    console.log("  Delete it and re-run to reconfigure, or edit it directly.");
    return;
  }
  console.log("\n  Run the interactive installer:\n");
  console.log("  bash <(curl -s https://raw.githubusercontent.com/imsankz/seoflow/main/install.sh)\n");
  console.log("  Or copy the template and fill it in:");
  const templatePath = path36.join(process.cwd(), ".seoflow", "seoflow.config.template.json");
  if (fs35.existsSync(templatePath)) {
    console.log(`  cp ${templatePath} seoflow.config.json
`);
  }
}
async function cmdStatus() {
  loadEnv();
  const cfg = loadConfig();
  const auditLog = loadAuditLog();
  await detectGscSource();
  const postsDir = getPostsDir();
  const allFiles = fs35.existsSync(postsDir) ? fs35.readdirSync(postsDir).filter((f) => f.endsWith(".mdx")) : [];
  const posts = auditLog.posts || {};
  const completed = Object.values(posts).filter((p) => p.status === "completed").length;
  const pending = allFiles.length - completed;
  const flagged = Object.entries(posts).filter(([, p]) => p.flagged_for_manual);
  const gscPages = await parseGscPages(cfg.gscDays || 28);
  const { getCurrentVersion: getCurrentVersion2, checkForUpdates: checkForUpdates2 } = await Promise.resolve().then(() => (init_update_checker(), update_checker_exports));
  const currentVersion = getCurrentVersion2(process.cwd());
  const updateInfo = await checkForUpdates2({ cwd: process.cwd(), currentVersion }).catch(() => null);
  const versionLine = updateInfo?.updateAvailable && updateInfo.latestVersion ? `${currentVersion} (update available: ${updateInfo.latestVersion})` : `${currentVersion} (up to date)`;
  const lines = [
    `
\u{1F4CA} SeoFlow Status \u2014 ${cfg.siteName}`,
    "\u2500".repeat(50),
    `  Version:        ${versionLine}`,
    `  Posts total:    ${allFiles.length}`,
    `  Completed:      ${completed}`,
    `  Pending:        ${pending}`,
    `  Flagged:        ${flagged.length}`,
    `  GSC pages:      ${Object.keys(gscPages).length}`,
    `  GSC source:     ${gscSourceLabel()}`,
    `  Last run:       ${auditLog.last_run || "never"}`
  ];
  if (cfg.aiLimits?.maxCallsPerRun) {
    lines.push(`  AI budget:      ${cfg.aiLimits.maxCallsPerRun} calls/run, ${cfg.aiLimits.maxCallsPerPost || "\u221E"} calls/post`);
  }
  if (cfg.aiLimits?.enabledSteps) {
    lines.push(`  AI steps:       ${cfg.aiLimits.enabledSteps.join(", ")}`);
  }
  console.log(lines.join("\n"));
  if (flagged.length > 0) {
    console.log("\n\u26A0\uFE0F  Flagged for manual review:");
    for (const [slug] of flagged.slice(0, 10)) console.log(`    \u2022 ${slug}`);
  }
  const lessons = getLearningSummary();
  if (lessons.length > 0) {
    console.log("\n\u{1F9E0} Learning summary:");
    for (const l of lessons) console.log(l);
  }
  try {
    const brain = readBrain();
    if (brain.lastRun) {
      console.log(`
\u{1F9E0} Last run: ${brain.lastRun.timestamp} \u2014 ${brain.lastRun.postsProcessed} posts, ${brain.lastRun.totalChanges} changes, ${brain.lastRun.errors} errors`);
    }
    const entries = readLog(3);
    if (entries.length > 0) {
      console.log(`\u{1F4CB} Recent: ${entries.map((e) => e.summary).join(", ")}`);
    }
    const { vaultSummary: getVault, suggestNextActions: getActions } = await Promise.resolve().then(() => (init_brain_manager(), brain_manager_exports));
    const vText = getVault();
    if (vText && !vText.startsWith("No vault")) {
      const audits = vText.match(/- audits: (\d+) notes/);
      const findings = vText.match(/- findings: (\d+) notes/);
      const parts = [];
      if (audits) parts.push(`${audits[1]} audits`);
      if (findings) parts.push(`${findings[1]} findings`);
      if (parts.length > 0) console.log(`\u{1F4C1} Vault: ${parts.join(", ")}`);
    }
    const actions = getActions();
    if (actions.length > 0) {
      console.log(`\u{1F4CC} Next: ${actions.slice(0, 2).join(" | ")}`);
    }
  } catch {
  }
  console.log("");
}
function cmdLearn() {
  loadEnv();
  loadConfig();
  const learningPath = path36.join(
    path36.dirname(getAuditLogPath()),
    "learning.json"
  );
  if (!fs35.existsSync(learningPath)) {
    console.log("\n\u26A0\uFE0F  No learning data yet. Run the pipeline on some posts first.\n");
    return;
  }
  const db = JSON.parse(fs35.readFileSync(learningPath, "utf8"));
  console.log("\n\u{1F9E0} SeoFlow Learning Insights");
  console.log("\u2500".repeat(60));
  const steps = Object.entries(db.steps || {});
  if (steps.length > 0) {
    console.log("\nStep Effectiveness:");
    console.log("  Step          Runs  Success  Avg Pos Change  Best Categories");
    console.log("  " + "\u2500".repeat(70));
    for (const [name, s] of steps) {
      if (s.runs < 1) continue;
      const pct = s.runs > 0 ? Math.round(s.improved / s.runs * 100) : 0;
      const pos = s.avgPositionChange?.toFixed(1) ?? "0.0";
      const dir = (s.avgPositionChange ?? 0) < 0 ? "\u2191" : "\u2193";
      const cats = (s.bestForCategories || []).slice(0, 3).join(", ") || "\u2014";
      console.log(`  ${name.padEnd(14)}${String(s.runs).padEnd(6)}${String(pct + "%").padEnd(9)}${(dir + Math.abs(parseFloat(pos))).padEnd(16)}${cats}`);
    }
  }
  const patterns = Object.entries(db.patterns || {});
  if (patterns.length > 0) {
    console.log("\nContent Patterns (what correlates with higher CTR):");
    console.log("  " + "\u2500".repeat(60));
    for (const [dim, insights] of patterns) {
      const best = insights?.[0];
      if (!best || best.sampleSize < 3) continue;
      console.log(`  ${dim.padEnd(18)} best range: ${best.range.padEnd(12)} \u2192 ${best.avgCtr.toFixed(1)}% CTR, pos ${best.avgPosition.toFixed(1)} (n=${best.sampleSize})`);
    }
  }
  console.log(`
  Data file: ${learningPath}`);
  console.log("  Tip: seoflow learning export  \u2192  share with teammates or other sites\n");
}
function cmdLearningExport(outFile) {
  loadEnv();
  loadConfig();
  const dataDir = path36.dirname(getAuditLogPath());
  const learningPath = path36.join(dataDir, "learning.json");
  const baselinesPath = path36.join(dataDir, "gsc-baselines.json");
  const bundle = {
    exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
    version: "2.0"
  };
  if (fs35.existsSync(learningPath)) {
    bundle.learning = JSON.parse(fs35.readFileSync(learningPath, "utf8"));
  }
  if (fs35.existsSync(baselinesPath)) {
    bundle.gscBaselines = JSON.parse(fs35.readFileSync(baselinesPath, "utf8"));
  }
  const dest = outFile || `seoflow-learning-${(/* @__PURE__ */ new Date()).toISOString().split("T")[0]}.json`;
  fs35.writeFileSync(dest, JSON.stringify(bundle, null, 2));
  console.log(`
\u2705 Learning data exported to: ${dest}`);
  console.log("   Import on another machine: seoflow learning import " + dest + "\n");
}
function cmdLearningImport(inFile) {
  loadEnv();
  loadConfig();
  if (!inFile || !fs35.existsSync(inFile)) {
    console.error(`
\u274C File not found: ${inFile || "(no file specified)"}`);
    console.error("   Usage: seoflow learning import <file.json>\n");
    process.exit(1);
  }
  const bundle = JSON.parse(fs35.readFileSync(inFile, "utf8"));
  const dataDir = path36.dirname(getAuditLogPath());
  if (!fs35.existsSync(dataDir)) fs35.mkdirSync(dataDir, { recursive: true });
  if (bundle.learning) {
    fs35.writeFileSync(path36.join(dataDir, "learning.json"), JSON.stringify(bundle.learning, null, 2));
    console.log("  \u2705 Imported learning.json");
  }
  if (bundle.gscBaselines) {
    fs35.writeFileSync(path36.join(dataDir, "gsc-baselines.json"), JSON.stringify(bundle.gscBaselines, null, 2));
    console.log("  \u2705 Imported gsc-baselines.json");
  }
  console.log(`
\u2705 Learning data imported from: ${inFile}
`);
}
async function runPipeline2() {
  if (VERB === "init") {
    await cmdInit();
    return;
  }
  if (VERB === "extensions") {
    await cmdExtensions();
    return;
  }
  loadEnv();
  if (VERB === "status") {
    await cmdStatus();
    return;
  }
  if (VERB === "learn") {
    cmdLearn();
    return;
  }
  if (VERB === "brain") {
    const brainSummary = readBrainSummary();
    console.log(brainSummary);
    try {
      const { vaultSummary: vaultSummary2 } = await Promise.resolve().then(() => (init_brain_manager(), brain_manager_exports));
      console.log("\n" + vaultSummary2());
      const { suggestNextActions: suggestNextActions2 } = await Promise.resolve().then(() => (init_brain_manager(), brain_manager_exports));
      const actions = suggestNextActions2();
      if (actions.length > 0) {
        console.log("\n**Suggested next actions:**");
        for (const a of actions) console.log(`  \u2610 ${a}`);
      }
    } catch {
    }
    return;
  }
  if (VERB === "vault") {
    try {
      const { vaultSummary: vaultSummary2 } = await Promise.resolve().then(() => (init_brain_manager(), brain_manager_exports));
      console.log(vaultSummary2());
      const { suggestNextActions: suggestNextActions2 } = await Promise.resolve().then(() => (init_brain_manager(), brain_manager_exports));
      const actions = suggestNextActions2();
      if (actions.length > 0) {
        console.log("\n**Suggested next actions:**");
        for (const a of actions) console.log(`  \u2610 ${a}`);
      }
    } catch (e) {
      console.log("Vault not available:", e instanceof Error ? e.message : "error");
    }
    return;
  }
  if (VERB === "research") {
    try {
      const { recordResearch: recordResearch2, vaultSummary: vaultSummary2 } = await Promise.resolve().then(() => (init_brain_manager(), brain_manager_exports));
      const args = rawArgs.slice(1).filter((a) => !a.startsWith("--"));
      const topic = args.join(" ");
      const kindArg = rawArgs.find((a) => a.startsWith("--kind="));
      const srcArg = rawArgs.find((a) => a.startsWith("--source="));
      if (!topic) {
        console.log(vaultSummary2());
        console.log('\nUsage: seoflow research "<topic>" [--kind=competitor|keyword|finding|decision|topic] [--source=<url>]');
        return;
      }
      const kind = kindArg?.split("=")[1] || "finding";
      const source = srcArg?.split("=")[1];
      const note = recordResearch2(topic, kind, topic, source);
      console.log(`\u{1F4DD} Research logged: ${topic}`);
      console.log(`   \u2192 ${note}`);
      try {
        const { execSync } = await import("node:child_process");
        const syncScript = path36.join(process.cwd(), "scripts", "sync-seo-brain-to-obsidian.sh");
        if (fs35.existsSync(syncScript)) {
          execSync(`bash "${syncScript}"`, { stdio: "inherit", cwd: process.cwd() });
        }
      } catch {
      }
    } catch (e) {
      console.log("Research log not available:", e instanceof Error ? e.message : "error");
    }
    return;
  }
  if (VERB === "orchestrate" || VERB === "run") {
    const { runPipeline: orchestrate, printPipelineStatus: printPipelineStatus2 } = await Promise.resolve().then(() => (init_orchestrator(), orchestrator_exports));
    const { registerAllStepRunners: registerAllStepRunners2 } = await Promise.resolve().then(() => (init_steps(), steps_exports));
    registerAllStepRunners2();
    const slugs = rawArgs.slice(1).filter((a) => !a.startsWith("--"));
    const result = await orchestrate(slugs, DRY_RUN);
    console.log(`
\u2705 Pipeline complete: ${result.succeeded} succeeded, ${result.failed} failed, ${result.skipped} skipped, ${result.totalChanges} changes`);
    if (result.errors.length > 0) {
      console.log(`
\u274C Errors:`);
      for (const e of result.errors) console.log(`   \u2022 ${e}`);
    }
    return;
  }
  if (VERB === "learning") {
    const sub = rawArgs[1];
    if (sub === "export") {
      cmdLearningExport(rawArgs[2]);
      return;
    }
    if (sub === "import") {
      cmdLearningImport(rawArgs[2]);
      return;
    }
    console.error("Usage: seoflow learning export [file]  |  seoflow learning import <file>");
    process.exit(1);
  }
  if (VERB === "cluster") {
    await cmdCluster();
    return;
  }
  if (VERB === "brief") {
    await cmdBrief();
    return;
  }
  if (VERB === "citations") {
    await cmdCitations();
    return;
  }
  if (VERB === "sov") {
    await cmdSov();
    return;
  }
  if (VERB === "bluf") {
    await cmdBluf();
    return;
  }
  if (VERB === "audit" && VERB_ARG && isUrl(VERB_ARG)) {
    const { auditUrl: auditUrl2 } = await Promise.resolve().then(() => (init_url_auditor(), url_auditor_exports));
    const result = await auditUrl2(VERB_ARG);
    console.log(`
${"\u2550".repeat(60)}`);
    console.log(`\u{1F4CB} URL AUDIT REPORT: ${result.url}`);
    console.log(`${"\u2550".repeat(60)}`);
    console.log(`   HTTP status: ${result.signals.status}`);
    console.log(`   Title: ${result.signals.title || "(missing)"}`);
    if (result.performance) {
      console.log(`   PSI Score: ${result.performance.score}/100`);
      console.log(`   LCP: ${result.performance.lcp.toFixed(1)}s | CLS: ${result.performance.cls.toFixed(2)} | INP: ${result.performance.inp}ms`);
    }
    console.log(`   H1s: ${result.signals.h1.length} | H2s: ${result.signals.h2.length}`);
    console.log(`   Schema: ${result.signals.hasSchema ? "\u2705" : "\u274C"} | Canonical: ${result.signals.canonical ? "\u2705" : "\u274C"}`);
    console.log(`   Internal links: ${result.signals.links.internal} | External: ${result.signals.links.external}`);
    console.log(`
\u{1F4C4} AI Report:
`);
    console.log(result.report);
    if (!DRY_RUN) {
      const reportsDir = path36.join(process.cwd(), ".seoflow", "reports");
      if (!fs35.existsSync(reportsDir)) fs35.mkdirSync(reportsDir, { recursive: true });
      const domain = result.url.replace(/https?:\/\//, "").replace(/[\/:]/g, "_");
      const timestamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-").slice(0, 19);
      const reportPath = path36.join(reportsDir, `${timestamp}-${domain}.md`);
      const header = `# SEO Audit: ${result.url}

**Date:** ${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}
**PSI Score:** ${result.performance?.score ?? "N/A"}/100

`;
      let reportContent = header + result.report;
      if (result.data) {
        const { writeDataSidecar: writeDataSidecar2 } = await Promise.resolve().then(() => (init_structured_output(), structured_output_exports));
        writeDataSidecar2(reportPath, result.data);
      }
      fs35.writeFileSync(reportPath, reportContent);
      console.log(`
\u{1F4DD} Report saved: ${reportPath}`);
    }
    return;
  }
  const cfg = loadConfig();
  console.log(`
\u{1F50D} ${cfg.siteName} \u2014 SeoFlow Pipeline`);
  console.log(`   Mode: ${MODE} | Limit: ${SLUG_FILTER ? 1 : LIMIT} | Dry run: ${DRY_RUN}`);
  if (cfg.aiLimits?.maxCallsPerRun) {
    const limit = cfg.aiLimits.maxCallsPerRun;
    const perPost = cfg.aiLimits.maxCallsPerPost || 3;
    const estPosts = Math.min(SLUG_FILTER ? 1 : LIMIT, Math.floor(limit / perPost));
    console.log(`   AI budget: max ${limit} calls/run (~${estPosts} posts with AI, ${perPost} calls each)`);
  }
  console.log("");
  resetAiCallCounter();
  const auditLog = loadAuditLog();
  await detectGscSource();
  console.log(`\u{1F4CA} GSC source: ${gscSourceLabel()}`);
  const gscPages = await parseGscPages(cfg.gscDays || 28);
  const gscQueries = await parseGscQueries(cfg.gscDays || 28);
  const postsDir = getPostsDir();
  const auditLogPath = getAuditLogPath();
  console.log(`\u{1F4CA} GSC data: ${Object.keys(gscPages).length} pages, ${Object.keys(gscQueries).length} queries`);
  if (RESET_SLUG) {
    if (auditLog.posts[RESET_SLUG]) {
      auditLog.posts[RESET_SLUG].status = "pending";
      auditLog.posts[RESET_SLUG].next_review = null;
      saveAuditLog(auditLog, DRY_RUN);
      console.log(`\u2705 Reset ${RESET_SLUG}`);
    } else {
      console.log(`\u26A0\uFE0F  "${RESET_SLUG}" not found in audit log`);
    }
    return;
  }
  printValidation(cfg);
  if (hasNeuronKey()) console.log(`\u{1F4E1} NeuronWriter: ${getNeuronProjectId()}`);
  else console.log("\u26A0\uFE0F  NEURONWRITER_API_KEY not set");
  await logAiStatus();
  logIntegrationStatus();
  if (MODE === "generate") {
    const country = (() => {
      const i = rawArgs.indexOf("--country");
      return i !== -1 ? rawArgs[i + 1] : null;
    })();
    const destination = (() => {
      const i = rawArgs.indexOf("--destination");
      return i !== -1 ? rawArgs[i + 1] : null;
    })();
    const noAudit = rawArgs.includes("--no-audit");
    let gaps = [];
    if (SLUG_FILTER || country) {
      gaps = [
        { keyword: SLUG_FILTER || "top things to do", type: "things-to-do", destination: country || "", country: country || "" }
      ];
    } else {
      const { pickNextContentGaps: pickNextContentGaps2 } = await Promise.resolve().then(() => (init_generator(), generator_exports));
      gaps = pickNextContentGaps2(LIMIT, { destination: destination || void 0, country: country || void 0 });
      if (gaps.length === 0) {
        console.log("   No gaps to generate. Provide --slug/--country, or populate the gap queue at:");
        console.log(`   ${(await Promise.resolve().then(() => (init_config(), config_exports))).getGapQueuePath()}`);
        console.log("");
        return;
      }
      console.log(`\u{1F4CB} Picked ${gaps.length} gap(s) from queue: ${gaps.map((g) => g.slug).join(", ")}
`);
    }
    const results2 = await generateBatch(gaps, LIMIT);
    console.log(`
\u2705 Generated ${results2.length} posts in ${postsDir}`);
    if (results2.length === 0) return;
    if (noAudit) {
      console.log(`   Run \`seoflow audit <slug>\` to optimize them, or \`seoflow generate\` again without --no-audit.`);
      return;
    }
    console.log(`
\u{1F527} Post-processing ${results2.length} new post(s)...`);
    const { processPost: processPost3 } = await Promise.resolve().then(() => (init_steps(), steps_exports));
    for (const post of results2) {
      await processPost3(post.slug, post.filePath, gscPages, auditLog, { mode: "all", dryRun: DRY_RUN });
      await processPost3(post.slug, post.filePath, gscPages, auditLog, { mode: "reciprocal-links", dryRun: DRY_RUN });
      saveAuditLog(auditLog, DRY_RUN);
    }
    console.log(`
\u2705 Post-processing complete for: ${results2.map((p) => p.slug).join(", ")}`);
    console.log(`   Review and set published: true when ready.`);
    return;
  }
  if (MODE === "publish") {
    const goFlag = rawArgs.includes("--go");
    if (!goFlag) {
      console.log("\u26A0\uFE0F  Dry run mode. Use --go to actually publish.");
      console.log("");
    }
    const candidates2 = scanCandidates({ slug: SLUG_FILTER || void 0, limit: LIMIT });
    if (candidates2.length === 0) {
      console.log("\u{1F4ED} No unpublished posts found");
      console.log("");
      return;
    }
    console.log(`\u{1F4CB} ${candidates2.length} unpublished posts found:
`);
    for (const c of candidates2) console.log(`   ${c.priority} ${c.slug}`);
    console.log("");
    const result = publishBatch(candidates2, !goFlag);
    console.log(`
\u2705 Published ${result.published} posts (${result.errors.length} errors)`);
    if (result.errors.length > 0) {
      console.log(`
\u274C Errors:`);
      for (const e of result.errors) console.log(`   \u2022 ${e}`);
    }
    return;
  }
  const files = fs35.readdirSync(postsDir).filter((f) => f.endsWith(".mdx"));
  console.log(`\u{1F4C1} ${files.length} posts
`);
  let candidates = files.map((f) => {
    const slug = f.replace(".mdx", "");
    const gsc = gscPages[slug] || {};
    const prediction = predictPriority(slug, gsc);
    return {
      slug,
      filePath: path36.join(postsDir, f),
      priority: prediction.totalScore || 0,
      gsc,
      patterns: prediction.patterns
    };
  });
  if (SLUG_FILTER) {
    candidates = candidates.filter((c) => c.slug === SLUG_FILTER);
    if (!candidates.length) {
      console.error(`\u274C No post: ${SLUG_FILTER}`);
      process.exit(1);
    }
  } else {
    candidates = candidates.filter((c) => MODE === "review" || MODE === "factcheck" || !isAlreadyDone(auditLog, c.slug)).sort((a, b) => b.priority - a.priority).slice(0, LIMIT);
  }
  console.log(`\u{1F3AF} ${candidates.length} posts
${"\u2500".repeat(60)}`);
  const withPatterns = candidates.filter((c) => c.patterns && c.patterns.length > 0);
  if (withPatterns.length > 0 && MODE === "all") {
    console.log("\n\u{1F9E0} Predictive insights:");
    for (const c of withPatterns.slice(0, 3)) {
      for (const p of c.patterns) console.log(`   ${c.slug}: ${p}`);
    }
    console.log("");
  }
  const results = [];
  const pipelineStartTime = Date.now();
  const { processPost: processPost2 } = await Promise.resolve().then(() => (init_steps(), steps_exports));
  for (const c of candidates) {
    const r = await processPost2(c.slug, c.filePath, gscPages, auditLog, { mode: MODE, skipAlreadyDone: !SLUG_FILTER && MODE === "all", dryRun: DRY_RUN });
    results.push(r);
    if (!DRY_RUN) {
      try {
        const { initBrain: initBrain2, recordAuditRun: recordAuditRun2, recordFinding: recordFinding2 } = await Promise.resolve().then(() => (init_brain_manager(), brain_manager_exports));
        initBrain2();
        const fm = (() => {
          try {
            const raw = fs35.readFileSync(c.filePath, "utf8");
            const match = raw.match(/^---\n([\s\S]*?)\n---/);
            return {};
          } catch {
            return {};
          }
        })();
        const score = r.changes > 0 ? 70 : 50;
        recordAuditRun2(c.slug, `Pipeline audit: ${r.changes} changes`, score, r.changes);
        if (r.changes > 0) {
          recordFinding2(c.slug, "pipeline", `${r.changes} changes applied (${MODE} mode)`, r.changes > 5 ? "high" : "medium", "SeoFlow pipeline", 7);
        }
      } catch {
      }
    }
    if (!DRY_RUN && r.after) {
      try {
        const raw = fs35.readFileSync(c.filePath, "utf8");
        const parsed = await Promise.resolve().then(() => (init_mdx_parser(), mdx_parser_exports));
        const fm = parsed.parseMdx(raw).frontmatter;
        recordContentSnapshot(c.slug, {
          title: fm.title || c.slug,
          titleLength: (fm.title || "").length,
          descLength: (fm.description || "").length,
          wordCount: r.after.word_count || 0,
          imageCount: r.after.images || 0,
          imageDensity: r.after.word_count > 0 ? (r.after.images || 0) / (r.after.word_count / 1e3) : 0,
          linkCount: r.after.internal_links || 0,
          schema: fm.schema || "",
          category: fm.category || ""
        });
      } catch {
      }
    }
    saveAuditLog(auditLog, DRY_RUN);
  }
  let total = 0;
  let completed = 0;
  let improved = 0;
  try {
    total = results.reduce((s, r) => s + (r?.changes || 0), 0);
    improved = results.filter((r) => r.changes > 0).length;
    completed = auditLog?.posts ? Object.values(auditLog.posts).filter((e) => e?.status === "completed").length : 0;
  } catch {
  }
  console.log(`
${"\u2550".repeat(60)}
\u{1F4CB} SUMMARY
${"\u2550".repeat(60)}`);
  console.log(`  Processed: ${results.length} | Improved: ${improved} | Changes: ${total}`);
  console.log(`  Pending: ${files.length - completed}`);
  const aiCalls = getAiCallCount();
  if (aiCalls > 0) {
    const budget = cfg.aiLimits?.maxCallsPerRun;
    console.log(`  AI calls: ${aiCalls}${budget ? `/${budget}` : ""}`);
  }
  const flagged = auditLog?.posts ? Object.entries(auditLog.posts).filter(([, v]) => v.flagged_for_manual) : [];
  if (flagged.length) {
    console.log(`
\u26A0\uFE0F  Manual review (${flagged.length}):`);
    for (const [s] of flagged.slice(0, 10)) console.log(`    \u2022 ${s}`);
  }
  const lessons = getLearningSummary();
  if (lessons.length > 0) {
    console.log(`
\u{1F9E0} Learning (step effectiveness):`);
    for (const l of lessons) console.log(l);
  }
  const lowCtr = Object.entries(gscPages).filter(([, d]) => d.impressions > 2e3 && d.ctr < 3).sort((a, b) => b[1].impressions - a[1].impressions).slice(0, 5);
  if (lowCtr.length) {
    console.log(`
\u{1F3AF} CTR opportunities:`);
    for (const [s, d] of lowCtr) console.log(`    ${auditLog.posts[s]?.status === "completed" ? "\u2705" : "\u23F3"} ${s} \u2014 ${d.impressions.toLocaleString()} impressions, ${d.ctr.toFixed(2)}% CTR`);
  }
  console.log();
  if (!DRY_RUN) console.log(`\u2705 Log: ${auditLogPath}`);
  if (!DRY_RUN) {
    const pipelineDuration = Date.now() - pipelineStartTime;
    appendLog({
      type: "run",
      summary: `Pipeline completed: ${results.length} posts, ${total} changes, ${improved} improved`,
      detail: `Duration: ${(pipelineDuration / 1e3).toFixed(0)}s, AI calls: ${aiCalls}`
    });
  }
}
var rawArgs, VERB, VERB_ARG, DRY_RUN, LIMIT, SLUG_FILTER, RESET_SLUG, MODE;
var init_run = __esm({
  "run.ts"() {
    "use strict";
    init_env_loader();
    init_config();
    init_gsc_parser();
    init_audit_log();
    init_ai_provider();
    init_neuronwriter();
    init_learning();
    init_generator();
    init_publisher();
    init_validator();
    init_brain();
    init_url_auditor();
    init_degradation();
    rawArgs = process.argv.slice(2);
    VERB = rawArgs[0] && !rawArgs[0].startsWith("--") ? rawArgs[0] : null;
    VERB_ARG = rawArgs[1] && !rawArgs[1].startsWith("--") ? rawArgs[1] : null;
    DRY_RUN = rawArgs.includes("--dry-run");
    LIMIT = (() => {
      const i = rawArgs.indexOf("--limit");
      return i !== -1 ? parseInt(rawArgs[i + 1]) || 10 : 10;
    })();
    SLUG_FILTER = (() => {
      if (VERB === "audit" && VERB_ARG) return VERB_ARG;
      const i = rawArgs.indexOf("--slug");
      return i !== -1 ? rawArgs[i + 1] : null;
    })();
    RESET_SLUG = (() => {
      const i = rawArgs.indexOf("--reset-slug");
      return i !== -1 ? rawArgs[i + 1] : null;
    })();
    MODE = (() => {
      if (VERB === "audit") return "all";
      if (VERB === "generate") return "generate";
      if (VERB === "publish") return "publish";
      if (VERB === "cluster") return "cluster";
      if (VERB === "brief") return "brief";
      if (VERB === "bluf") return "bluf";
      const i = rawArgs.indexOf("--mode");
      const modeArg = i !== -1 ? rawArgs[i + 1] : "all";
      const validModes = ["all", "meta", "links", "affiliates", "images", "keywords", "neuron", "content", "review", "factcheck", "schema", "technical", "quality", "geo", "bluf", "report", "reciprocal-links"];
      return validModes.includes(modeArg) ? modeArg : "all";
    })();
    if (process.argv[1]?.endsWith("run.ts") || process.argv[1]?.endsWith("run.js")) {
      runPipeline2().catch((e) => {
        console.error("Fatal:", e?.message || e, e?.stack?.split("\n").slice(0, 3).join("\n") || "");
        process.exit(1);
      });
    }
  }
});

// lib/notifications/index.ts
var notifications_exports = {};
__export(notifications_exports, {
  createApprovalRequest: () => createApprovalRequest,
  loadApprovals: () => loadApprovals,
  resolveApproval: () => resolveApproval,
  saveApprovals: () => saveApprovals,
  sendNotification: () => sendNotification
});
import fs36 from "node:fs";
import path37 from "node:path";
function nextApprovalId() {
  _approvalCounter++;
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 6);
  return `apr-${ts}-${rand}-${_approvalCounter}`;
}
function getApprovalsPath(cwd) {
  const baseDir = cwd ?? process.cwd();
  return path37.join(baseDir, ".seoflow", "data", "approvals.json");
}
function loadApprovals(cwd) {
  const filePath = getApprovalsPath(cwd);
  if (!fs36.existsSync(filePath)) {
    return [];
  }
  try {
    const parsed = JSON.parse(fs36.readFileSync(filePath, "utf-8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
function saveApprovals(items, cwd) {
  const filePath = getApprovalsPath(cwd);
  fs36.mkdirSync(path37.dirname(filePath), { recursive: true });
  fs36.writeFileSync(filePath, JSON.stringify(items, null, 2), "utf-8");
}
function createApprovalRequest(input, cwd) {
  const approvals = loadApprovals(cwd);
  const entry = {
    id: nextApprovalId(),
    ...input,
    status: "pending",
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  approvals.push(entry);
  saveApprovals(approvals, cwd);
  return entry;
}
function resolveApproval(id, decision, cwd) {
  const approvals = loadApprovals(cwd);
  const target = approvals.find((item) => item.id === id);
  if (!target) {
    return null;
  }
  target.status = decision;
  target.resolvedAt = (/* @__PURE__ */ new Date()).toISOString();
  saveApprovals(approvals, cwd);
  return target;
}
function buildChannelRequest(payload, config) {
  if (config.channel === "slack") {
    if (!config.webhookUrl) {
      return { error: "Missing webhookUrl for Slack notification channel." };
    }
    return {
      url: config.webhookUrl,
      body: { text: `*${payload.title}*
${payload.message}` }
    };
  }
  if (config.channel === "telegram") {
    if (!config.chatId) {
      return { error: "Missing chatId for Telegram notification channel." };
    }
    const url = config.webhookUrl ?? (config.botToken ? `https://api.telegram.org/bot${config.botToken}/sendMessage` : void 0);
    if (!url) {
      return { error: "Missing botToken or webhookUrl for Telegram notification channel." };
    }
    return {
      url,
      body: {
        chat_id: config.chatId,
        text: `${payload.title}
${payload.message}`
      }
    };
  }
  if (!config.webhookUrl) {
    return { error: "Missing webhookUrl for webhook notification channel." };
  }
  return {
    url: config.webhookUrl,
    body: payload
  };
}
async function sendNotification(payload, config, options) {
  const cwd = options?.cwd;
  const policy = loadPolicyFromConfig(cwd);
  const agentId = payload.agentId ?? "notifications";
  if (!policy.allowedComms) {
    const reason = "allowedComms is false";
    recordActivity(
      {
        agentId,
        action: `notify:${config.channel}`,
        capability: "publish",
        allowed: false,
        detail: reason
      },
      cwd
    );
    return { sent: false, blockedByPolicy: reason };
  }
  const req = buildChannelRequest(payload, config);
  if ("error" in req) {
    return { sent: false, error: req.error };
  }
  const doFetch = options?.fetchFn ?? fetch;
  try {
    const res = await doFetch(req.url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req.body)
    });
    if (!res.ok) {
      const err = `HTTP ${res.status}`;
      recordActivity(
        {
          agentId,
          action: `notify:${config.channel}:failed`,
          capability: "publish",
          allowed: true,
          detail: err
        },
        cwd
      );
      return { sent: false, status: res.status, error: err };
    }
    recordActivity(
      {
        agentId,
        action: `notify:${config.channel}`,
        capability: "publish",
        allowed: true,
        detail: payload.title
      },
      cwd
    );
    return { sent: true, status: res.status };
  } catch (e) {
    const err = e instanceof Error ? e.message : String(e);
    recordActivity(
      {
        agentId,
        action: `notify:${config.channel}:error`,
        capability: "publish",
        allowed: true,
        detail: err
      },
      cwd
    );
    return { sent: false, error: err };
  }
}
var _approvalCounter;
var init_notifications = __esm({
  "lib/notifications/index.ts"() {
    "use strict";
    init_policy();
    _approvalCounter = 0;
  }
});

// lib/triggers/index.ts
var triggers_exports = {};
__export(triggers_exports, {
  addTrigger: () => addTrigger,
  evaluateTriggers: () => evaluateTriggers,
  loadTriggers: () => loadTriggers,
  saveTriggers: () => saveTriggers
});
import fs37 from "node:fs";
import path38 from "node:path";
function getTriggersPath(cwd) {
  const baseDir = cwd ?? process.cwd();
  return path38.join(baseDir, ".seoflow", "data", "triggers.json");
}
function loadTriggers(cwd) {
  const filePath = getTriggersPath(cwd);
  if (!fs37.existsSync(filePath)) {
    return [];
  }
  try {
    const parsed = JSON.parse(fs37.readFileSync(filePath, "utf-8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
function saveTriggers(rules, cwd) {
  const filePath = getTriggersPath(cwd);
  fs37.mkdirSync(path38.dirname(filePath), { recursive: true });
  fs37.writeFileSync(filePath, JSON.stringify(rules, null, 2), "utf-8");
}
function addTrigger(input, cwd) {
  const rules = loadTriggers(cwd);
  const rule = {
    ...input,
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  rules.push(rule);
  saveTriggers(rules, cwd);
  return rule;
}
function matchesCondition(actual, condition) {
  if (typeof actual !== "number" || Number.isNaN(actual)) {
    return false;
  }
  switch (condition.op) {
    case "gt":
      return actual > condition.value;
    case "lt":
      return actual < condition.value;
    case "eq":
      return actual === condition.value;
  }
}
async function evaluateTriggers(event, metrics, cwd) {
  const rules = loadTriggers(cwd).filter(
    (rule) => rule.enabled && rule.event === event
  );
  const results = [];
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
        requiredCapability: rule.action.requiredCapability ?? "read"
      },
      cwd
    );
    results.push({ ruleId: rule.id, matched: true, agentResult });
  }
  return results;
}
var init_triggers = __esm({
  "lib/triggers/index.ts"() {
    "use strict";
    init_runner();
  }
});

// bin/cli.ts
var [node, script, command, ...rest] = process.argv;
var HELP = `
  SeoFlow \u2014 AI-powered SEO pipeline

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
var RUN_TS_VERBS = /* @__PURE__ */ new Set([
  "status",
  "audit",
  "learn",
  "learning",
  "generate",
  "publish",
  "cluster",
  "brief",
  "citations",
  "sov",
  "bluf",
  "orchestrate",
  "run",
  "brain",
  "vault",
  "research",
  "validate",
  // Legacy flag-based invocation: seoflow --dry-run, seoflow --mode meta
  "--dry-run",
  "--mode",
  "--slug",
  "--limit",
  "--reset-slug"
]);
async function main() {
  if (!command || command === "--help" || command === "-h") {
    console.log(HELP);
    return;
  }
  if (command === "--version" || command === "-v") {
    const { getCurrentVersion: getCurrentVersion2 } = await Promise.resolve().then(() => (init_update_checker(), update_checker_exports));
    console.log(getCurrentVersion2(process.cwd()));
    return;
  }
  if (command === "update" || command === "check-update") {
    await runUpdateCli(command === "check-update" ? ["--check", ...rest] : rest);
    return;
  }
  const shouldNotifyUpdate = command !== "mcp";
  const updateCheckPromise = shouldNotifyUpdate ? Promise.resolve().then(() => (init_update_checker(), update_checker_exports)).then(({ checkForUpdates: checkForUpdates2 }) => checkForUpdates2({ cwd: process.cwd() })).catch(() => null) : Promise.resolve(null);
  const maybePrintUpdateNotice = async () => {
    if (!shouldNotifyUpdate || command === "ui") return;
    const info = await Promise.race([
      updateCheckPromise,
      new Promise((resolve) => setTimeout(() => resolve(null), 500))
    ]);
    if (info?.updateAvailable) {
      const { formatUpdateNotice: formatUpdateNotice2 } = await Promise.resolve().then(() => (init_update_checker(), update_checker_exports));
      const notice = formatUpdateNotice2(info, process.cwd());
      if (notice) console.error(notice);
    }
  };
  try {
    if (command === "init") {
      const { interactiveInit: interactiveInit2 } = await Promise.resolve().then(() => (init_init(), init_exports));
      await interactiveInit2();
      return;
    }
    if (command === "extensions") {
      await runExtensions(rest);
      return;
    }
    if (command === "mcp") {
      const { startMcpServer: startMcpServer2 } = await Promise.resolve().then(() => (init_server(), server_exports));
      startMcpServer2();
      return;
    }
    if (command === "schedule") {
      await runSchedule(rest);
      return;
    }
    if (command === "agent") {
      await runAgentCli(rest);
      return;
    }
    if (command === "ui") {
      const portIdx = rest.indexOf("--port");
      const port = portIdx !== -1 && rest[portIdx + 1] ? Number(rest[portIdx + 1]) : 4310;
      const { startUiServer: startUiServer2 } = await Promise.resolve().then(() => (init_server2(), server_exports2));
      startUiServer2({ port, cwd: process.cwd() });
      return;
    }
    if (command === "approvals") {
      await runApprovalsCli(rest);
      return;
    }
    if (command === "triggers") {
      await runTriggersCli(rest);
      return;
    }
    if (RUN_TS_VERBS.has(command) || command.startsWith("--")) {
      process.argv = [node, script, ...[command, ...rest].filter(Boolean)];
      const { runPipeline: runPipeline3 } = await Promise.resolve().then(() => (init_run(), run_exports));
      await runPipeline3();
      return;
    }
    console.error(`Unknown command: ${command}`);
    console.log(HELP);
    process.exit(1);
  } finally {
    await maybePrintUpdateNotice();
  }
}
async function runUpdateCli(args) {
  const fs38 = await import("node:fs");
  const path39 = await import("node:path");
  const { execFileSync: execFileSync3 } = await import("node:child_process");
  const { checkForUpdates: checkForUpdates2, formatUpdateNotice: formatUpdateNotice2 } = await Promise.resolve().then(() => (init_update_checker(), update_checker_exports));
  const checkOnly = args.includes("--check");
  const cwd = process.cwd();
  const result = await checkForUpdates2({ cwd, force: true });
  if (result.source === "error") {
    console.error(`\u26A0\uFE0F  ${result.error}`);
    console.log(`   Current version: ${result.currentVersion}`);
    process.exitCode = 1;
    return;
  }
  if (result.updateAvailable && result.latestVersion) {
    console.log(formatUpdateNotice2(result, cwd));
  } else {
    console.log(`\u2705 SeoFlow is up to date (v${result.currentVersion}).`);
  }
  if (checkOnly) return;
  const localUpdater = path39.join(cwd, ".seoflow", "update.sh");
  if (fs38.existsSync(localUpdater)) {
    console.log("\n\u{1F504} Running .seoflow/update.sh...");
    execFileSync3("bash", [localUpdater], { cwd, stdio: "inherit" });
  } else if (result.updateAvailable) {
    console.log("\nTo update your global/npm CLI, run:");
    console.log("  npm install -g @imsankz/seoflow@latest\n");
  }
}
async function runExtensions(args) {
  const { formatExtensionStatus: formatExtensionStatus2, getSupportedExtensions: getSupportedExtensions2, installExtension: installExtension2, getExtensionState: getExtensionState2 } = await Promise.resolve().then(() => (init_extensions(), extensions_exports));
  const subcommand = args[0];
  const extensionId = args[1];
  if (subcommand === "install") {
    const result = installExtension2(extensionId || "", { rootDir: process.cwd() });
    if (result.status === "unavailable") {
      console.error(`Unknown extension: ${extensionId}`);
      process.exit(1);
    }
    console.log(`Installed extension: ${result.extensionId}`);
    return;
  }
  if (subcommand === "status") {
    const state = getExtensionState2(process.cwd());
    const entries = Object.entries(state);
    if (entries.length === 0) {
      console.log("No extensions installed yet.");
      return;
    }
    for (const [id, extState] of entries) {
      console.log(`${id}: ${extState.status}`);
    }
    return;
  }
  const supported = getSupportedExtensions2();
  console.log("Supported optional extensions:");
  for (const ext of supported) {
    console.log(`- ${ext.id}: ${ext.name} \u2014 ${ext.description}`);
  }
  console.log("\nInstalled state:");
  for (const line of formatExtensionStatus2(process.cwd())) {
    console.log(line);
  }
}
async function runSchedule(args) {
  const { initSchedules: initSchedules2, loadSchedules: loadSchedules2, addSchedule: addSchedule2, removeSchedule: removeSchedule2 } = await Promise.resolve().then(() => (init_scheduler(), scheduler_exports));
  const sub = args[0] || "list";
  if (sub === "init") {
    const res = initSchedules2(process.cwd());
    console.log(`Initialized schedules: ${res.schedulesPath}`);
    console.log(`GitHub cron workflow: ${res.workflowPath}`);
    return;
  }
  if (sub === "add") {
    const id = args[1];
    const cron = args[2] || "0 6 * * 1";
    const cmd = args.slice(3).join(" ") || "npx seoflow audit --dry-run";
    if (!id) {
      console.error('Usage: seoflow schedule add <id> "<cron>" "<command>"');
      process.exit(1);
    }
    const job = addSchedule2({ id, name: id, cron, command: cmd, enabled: true }, process.cwd());
    console.log(`Added schedule ${job.id} (${job.cron}): ${job.command}`);
    return;
  }
  if (sub === "remove" || sub === "rm") {
    const id = args[1];
    if (!id) {
      console.error("Usage: seoflow schedule remove <id>");
      process.exit(1);
    }
    const removed = removeSchedule2(id, process.cwd());
    console.log(removed ? `Removed schedule ${id}` : `Schedule not found: ${id}`);
    return;
  }
  const jobs = loadSchedules2(process.cwd());
  if (jobs.length === 0) {
    console.log("No scheduled jobs configured. Run `seoflow schedule init` to scaffold defaults.");
    return;
  }
  for (const j of jobs) {
    console.log(`- ${j.id} [${j.enabled ? "enabled" : "disabled"}] (${j.cron}): ${j.command}`);
  }
}
async function runAgentCli(args) {
  const { listAvailableAgents: listAvailableAgents2, runAgent: runAgent2 } = await Promise.resolve().then(() => (init_agents(), agents_exports));
  const sub = args[0] || "list";
  if (sub === "run") {
    const agentId = args[1];
    if (!agentId) {
      console.error("Usage: seoflow agent run <agentId> [goal]");
      process.exit(1);
    }
    const goal = args.slice(2).join(" ") || `Run ${agentId} audit`;
    const result = await runAgent2({ agentId, goal }, process.cwd());
    console.log(JSON.stringify(result, null, 2));
    if (!result.success) process.exit(1);
    return;
  }
  const agents = listAvailableAgents2(process.cwd());
  console.log(`Available specialist agents (${agents.length}):`);
  for (const a of agents) {
    console.log(`- ${a.id}: ${a.description || a.name}`);
  }
}
async function runApprovalsCli(args) {
  const { loadApprovals: loadApprovals2, resolveApproval: resolveApproval2 } = await Promise.resolve().then(() => (init_notifications(), notifications_exports));
  const sub = args[0] || "list";
  if (sub === "approve" || sub === "reject") {
    const id = args[1];
    if (!id) {
      console.error(`Usage: seoflow approvals ${sub} <id>`);
      process.exit(1);
    }
    const decision = sub === "approve" ? "approved" : "rejected";
    const updated = resolveApproval2(id, decision, process.cwd());
    if (!updated) {
      console.error(`Approval not found: ${id}`);
      process.exit(1);
    }
    console.log(`${updated.status.toUpperCase()}: ${updated.id} (${updated.agentId})`);
    return;
  }
  const items = loadApprovals2(process.cwd());
  if (items.length === 0) {
    console.log("No approvals in queue.");
    return;
  }
  for (const item of items) {
    console.log(`- ${item.id} [${item.status}] ${item.agentId} (${item.capability}): ${item.summary}`);
  }
}
async function runTriggersCli(args) {
  const { loadTriggers: loadTriggers2, addTrigger: addTrigger2, evaluateTriggers: evaluateTriggers2 } = await Promise.resolve().then(() => (init_triggers(), triggers_exports));
  const sub = args[0] || "list";
  if (sub === "add") {
    const [id, event, metric, op, valStr, agentId, ...goalParts] = args.slice(1);
    if (!id || !event || !metric || !op || !valStr || !agentId) {
      console.error("Usage: seoflow triggers add <id> <event> <metric> <gt|lt|eq> <value> <agentId> [goal]");
      process.exit(1);
    }
    const rule = addTrigger2(
      {
        id,
        name: id,
        event,
        condition: { metric, op, value: Number(valStr) },
        action: { agentId, goal: goalParts.join(" ") || `Triggered by ${event}` },
        enabled: true
      },
      process.cwd()
    );
    console.log(`Added trigger ${rule.id}: on ${rule.event} when ${metric} ${op} ${valStr} -> ${agentId}`);
    return;
  }
  if (sub === "eval") {
    const event = args[1];
    const metricsJson = args[2] || "{}";
    if (!event) {
      console.error(`Usage: seoflow triggers eval <event> '{"metric": value}'`);
      process.exit(1);
    }
    const results = await evaluateTriggers2(event, JSON.parse(metricsJson), process.cwd());
    console.log(JSON.stringify(results, null, 2));
    return;
  }
  const rules = loadTriggers2(process.cwd());
  if (rules.length === 0) {
    console.log("No triggers configured.");
    return;
  }
  for (const r of rules) {
    console.log(`- ${r.id} [${r.enabled ? "enabled" : "disabled"}] on ${r.event} (${r.condition.metric} ${r.condition.op} ${r.condition.value}) -> ${r.action.agentId}`);
  }
}
main().catch((e) => {
  console.error("Fatal:", e?.message || e);
  process.exit(1);
});
//# sourceMappingURL=cli.js.map
