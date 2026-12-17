#!/usr/bin/env node
"use strict";
/**
 * ARL-Governance-Lens — automatic MCP dependency bootstrap, configuration and verification.
 *
 * Manifest: config/mcp-dependencies.json (version-controlled; no credentials)
 * Design rules:
 *  - Never invent endpoints, install commands or credentials; all specs come from the manifest.
 *  - Preserve existing working MCP configuration entries.
 *  - Back up opencode.json before any modification; write local config with 0600 permissions.
 *  - Idempotent: skip already-installed packages and already-configured entries.
 *  - Never print or report credentials/tokens.
 *  - Read-only connectivity/capability verification after setup.
 */
const fs = require("fs");
const path = require("path");
const os = require("os");
const crypto = require("crypto");
const { spawn, spawnSync } = require("child_process");

function resolveDefaultManifestPath() {
  const candidates = [
    path.join(__dirname, "..", "config", "mcp-dependencies.json"),
    path.join(__dirname, "..", "mcp-dependencies.json")
  ];
  for (const c of candidates) if (fs.existsSync(c)) return c;
  return candidates[0];
}
const PLACEHOLDER_RE = /\{\{([A-Z0-9_]+)\}\}/g;

function nowIso() { return new Date().toISOString(); }
function sha256File(p) { return crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex"); }
function expandHome(p, home) { return String(p).replace(/^~(?=[/\\]|$)/, home); }
function resolveVars(value, vars) {
  if (value === null || value === undefined) return value;
  if (typeof value === "string") {
    return value.replace(PLACEHOLDER_RE, (m, k) => (k in vars ? String(vars[k]) : m));
  }
  if (Array.isArray(value)) return value.map(v => resolveVars(v, vars));
  if (typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = resolveVars(v, vars);
    return out;
  }
  return value;
}

function loadManifest(manifestPath) {
  const p = manifestPath || resolveDefaultManifestPath();
  const raw = JSON.parse(fs.readFileSync(p, "utf8"));
  if (!raw || !Array.isArray(raw.dependencies)) throw new Error("Invalid MCP dependency manifest: dependencies array missing");
  return { manifest: raw, manifestPath: p };
}

function configPathFor(home) { return path.join(home, ".config", "opencode", "opencode.json"); }

function readConfigSafe(configPath) {
  if (!fs.existsSync(configPath)) return { exists: false, config: {}, error: null };
  try {
    const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
    if (!config || typeof config !== "object" || Array.isArray(config)) return { exists: true, config: null, error: "opencode.json is not a JSON object" };
    return { exists: true, config, error: null };
  } catch (e) {
    return { exists: true, config: null, error: "opencode.json is not valid JSON: " + e.message };
  }
}

function getServers(config) {
  if (!config || typeof config !== "object") return null;
  if (config.mcp && typeof config.mcp === "object" && !Array.isArray(config.mcp)) {
    if (config.mcp.servers && typeof config.mcp.servers === "object" && !Array.isArray(config.mcp.servers)) return config.mcp.servers;
    const keys = Object.keys(config.mcp).filter(k => config.mcp[k] && typeof config.mcp[k] === "object" && !Array.isArray(config.mcp[k]));
    if (keys.length) return config.mcp;
  }
  return null;
}

function ensureServers(config) {
  if (!config.mcp || typeof config.mcp !== "object" || Array.isArray(config.mcp)) config.mcp = {};
  if (config.mcp.servers && typeof config.mcp.servers === "object" && !Array.isArray(config.mcp.servers)) return config.mcp.servers;
  const existing = getServers(config);
  if (existing && existing === config.mcp) return config.mcp;
  config.mcp.servers = config.mcp.servers || {};
  return config.mcp.servers;
}

function backupConfig(configPath, home) {
  if (!fs.existsSync(configPath)) return null;
  const safeTs = nowIso().replace(/[:.]/g, "-");
  const backupDir = path.join(home, ".config", "opencode", "backups", "arl-mcp-setup-" + safeTs);
  fs.mkdirSync(backupDir, { recursive: true });
  const dest = path.join(backupDir, "opencode.json");
  fs.copyFileSync(configPath, dest);
  try { fs.chmodSync(dest, 0o600); } catch (e) { /* best effort */ }
  return dest;
}

function writeConfigSecure(configPath, config) {
  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  const tmp = configPath + ".tmp-" + process.pid;
  fs.writeFileSync(tmp, JSON.stringify(config, null, 2) + "\n", { encoding: "utf8", mode: 0o600 });
  fs.renameSync(tmp, configPath);
  try { fs.chmodSync(configPath, 0o600); } catch (e) { /* best effort */ }
}

function packageInstalled(dep, installDir) {
  if (!dep.package) return false;
  const pkgJson = path.join(installDir, "node_modules", dep.package.name, "package.json");
  if (!fs.existsSync(pkgJson)) return false;
  try {
    const p = JSON.parse(fs.readFileSync(pkgJson, "utf8"));
    if (p.name !== dep.package.name) return false;
    if (dep.package.version && p.version !== dep.package.version) return { present: false, reason: `installed ${p.name}@${p.version} does not match required ${dep.package.version}` };
    return true;
  } catch (e) { return false; }
}

function getEnvToken(auth, env) {
  if (!auth || !auth.required) return null;
  if (auth.envVar && env && env[auth.envVar]) return String(env[auth.envVar]);
  return null;
}
function getTokenFor(dep, env) { return getEnvToken(dep.auth, env); }

function promptHidden(question) {
  return new Promise(resolve => {
    if (!process.stdin.isTTY) { process.stdout.write(question + "\n"); resolve(""); return; }
    process.stdout.write(question);
    const stdin = process.stdin;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let input = "";
    const done = (val) => {
      try { stdin.setRawMode(false); } catch (e) {}
      stdin.pause();
      stdin.removeListener("data", onData);
      process.stdout.write("\n");
      resolve(val);
    };
    const onData = (ch) => {
      if (ch === "\u0003") { done(""); process.exitCode = 130; return; }
      if (ch === "\r" || ch === "\n") { done(input); return; }
      if (ch === "\u007f" || ch === "\b") { input = input.slice(0, -1); return; }
      input += ch;
    };
    stdin.on("data", onData);
  });
}

function promptYesNo(question) {
  return new Promise(resolve => {
    if (!process.stdin.isTTY) { resolve(false); return; }
    const readline = require("readline");
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(question, (ans) => { rl.close(); resolve(/^y(es)?$/i.test(String(ans || "").trim())); });
  });
}

function detectStatuses({ home, manifest, configPath }) {
  const cfgPath = configPath || configPathFor(home);
  const state = readConfigSafe(cfgPath);
  const servers = state.config ? (getServers(state.config) || {}) : {};
  const rows = [];
  for (const dep of manifest.dependencies) {
    const installDir = dep.installDir ? resolveVars(dep.installDir, { HOME: home }) : null;
    const configured = !!(servers[dep.id] && typeof servers[dep.id] === "object");
    const installed = dep.installType === "local-package" ? !!packageInstalled(dep, installDir) : true;
    let needs;
    if (configured && installed) needs = "verify-only";
    else if (configured && !installed) needs = "existing-config-preserved-verify";
    else if (!configured && installed) needs = "config-only";
    else if (!configured && !installed) needs = "install-and-config";
    rows.push({ id: dep.id, required: !!dep.required, configured, installed, needs, installDir: installDir || null });
  }
  return { configPath: cfgPath, configExists: state.exists, configError: state.error, rows };
}

function buildConnectionEntry(dep, home, token) {
  const installDir = dep.installDir ? resolveVars(dep.installDir, { HOME: home }) : "";
  const vars = { HOME: home, INSTALL_DIR: installDir };
  if (token) vars[dep.auth && dep.auth.envVar ? dep.auth.envVar : "TOKEN"] = token;
  if (token && dep.auth && dep.auth.envVar) vars[dep.auth.envVar] = token;
  // generic expansion for any env-var placeholder present in connection
  const entry = resolveVars(dep.connection, Object.assign({}, vars, process.env));
  if (dep.installType === "local-package") {
    // command template uses INSTALL_DIR expanded above; ensure absolute
    entry.type = "local";
  }
  return entry;
}

async function downloadApprovedPackage(dep, destPath, token) {
  const pkg = dep.package || {};
  const headers = { "Accept": "application/octet-stream", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "arl-governance-lens-installer" };
  if (pkg.auth && pkg.auth.required) headers[pkg.auth.header || "Authorization"] = (pkg.auth.prefix || "Bearer ") + token;
  const ctl = new AbortController();
  const timeout = setTimeout(() => ctl.abort(), 120000);
  try {
    const res = await fetch(pkg.approvedSource, { headers, redirect: "follow", signal: ctl.signal });
    if (!res.ok) {
      const status = res.status;
      if (pkg.auth && pkg.auth.required && (status === 401 || status === 403 || status === 404)) {
        return { ok: false, pendingAuth: true, httpStatus: status, reason: `authenticated package download failed (HTTP ${status}) — token may lack read access to private repository ${pkg.repository || "the approved package repository"}, or the approved release asset is unavailable`, requiredUserAction: (pkg.auth && pkg.auth.help) || "Request read access to the private MCP package repository from the ARL platform owner and supply your own token." };
      }
      return { ok: false, httpStatus: status, reason: `package download failed (HTTP ${status}) from approved source ${pkg.approvedSource}`, requiredUserAction: "Check network access to the approved public package source, or verify the public release asset is published." };
    }
    const buf = Buffer.from(await res.arrayBuffer());
    const digest = crypto.createHash("sha256").update(buf).digest("hex");
    if (pkg.sha256 && digest !== pkg.sha256) {
      return { ok: false, reason: `downloaded package integrity check failed: sha256 ${digest.slice(0, 12)}… does not match manifest pin ${String(pkg.sha256).slice(0, 12)}…`, requiredUserAction: "Do not install the package. Retry the approved download; if the mismatch persists, contact the ARL platform owner." };
    }
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    fs.writeFileSync(destPath, buf);
    return { ok: true, bytes: buf.length, digest };
  } catch (e) {
    const msg = e && e.name === "AbortError" ? "download timed out" : (e && e.message ? e.message : String(e));
    return { ok: false, reason: "package download error: " + msg };
  } finally { clearTimeout(timeout); }
}

async function installLocalPackage(dep, home, options) {
  const log = options.log || (() => {});
  const installDir = resolveVars(dep.installDir, { HOME: home });
  const already = packageInstalled(dep, installDir);
  if (already === true) return { ok: true, skipped: true, installDir, message: `${dep.package.name}@${dep.package.version} already installed` };
  if (already && typeof already === "object") return { ok: false, installDir, reason: already.reason || "installed package version mismatch" };
  fs.mkdirSync(installDir, { recursive: true });
  let source = dep.package.approvedSource;
  let sourceLabel = dep.package.approvedSource;
  let tempDownload = null;
  const mirrorDir = options.mirrorDir;
  if (mirrorDir) {
    const mirrorFile = path.join(mirrorDir, dep.package.mirrorFilename);
    if (!fs.existsSync(mirrorFile)) {
      return { ok: false, installDir, reason: `approved mirror package not found: ${mirrorFile}`, requiredUserAction: `Place the approved ${dep.package.mirrorFilename} package in ${mirrorDir}, or remove ARL_MCP_MIRROR_DIR to install from the manifest-approved authenticated source.` };
    }
    const digest = sha256File(mirrorFile);
    if (dep.package.sha256 && digest !== dep.package.sha256) {
      return { ok: false, installDir, reason: `mirror package sha256 mismatch for ${dep.package.mirrorFilename} (expected ${String(dep.package.sha256).slice(0, 12)}…, got ${digest.slice(0, 12)}…)`, requiredUserAction: "Obtain the unmodified approved package and retry." };
    }
    source = mirrorFile;
    sourceLabel = `${mirrorFile} (sha256 verified)`;
  } else if (/^https?:\/\//i.test(dep.package.approvedSource)) {
    if (dep.package.auth && dep.package.auth.required && !options.packageToken) {
      return { ok: false, pendingAuth: true, installDir, reason: "authentication required: " + (dep.package.auth.envVar || "package token") + " not provided for authenticated package distribution", requiredUserAction: dep.package.auth.help || "Supply your own token with read access to the approved private package repository." };
    }
    tempDownload = path.join(os.tmpdir(), `arl-mcp-pkg-${dep.id.replace(/[^A-Za-z0-9_.-]/g, "_")}-${process.pid}-${Date.now()}.tgz`);
    const distLabel = dep.package.distributionType === "public-package" ? "approved public package source" : (dep.package.repository || dep.package.releaseTag || "approved source");
    log(`downloading ${dep.id} package ${dep.package.name}@${dep.package.version} from ${distLabel}`);
    const dl = await downloadApprovedPackage(dep, tempDownload, options.packageToken);
    if (!dl.ok) {
      try { if (fs.existsSync(tempDownload)) fs.unlinkSync(tempDownload); } catch (e) {}
      return Object.assign({ installDir }, dl);
    }
    source = tempDownload;
    sourceLabel = `downloaded approved package (${dl.bytes} bytes, sha256 verified)`;
  }
  log(`installing ${dep.id} package ${dep.package.name}@${dep.package.version} from ${sourceLabel}`);
  const npm = process.platform === "win32" ? "npm.cmd" : "npm";
  const res = spawnSync(npm, ["install", "--prefix", installDir, "--no-audit", "--no-fund", "--omit=dev", "--loglevel=error", source], {
    encoding: "utf8", timeout: 240000, maxBuffer: 10 * 1024 * 1024, env: Object.assign({}, process.env, { npm_config_update_notifier: "false" })
  });
  if (tempDownload) { try { fs.unlinkSync(tempDownload); } catch (e) {} }
  if (res.error) return { ok: false, installDir, reason: "npm install failed: " + res.error.message, requiredUserAction: "Check Node.js/npm and network access to the approved package source, then re-run installer." };
  if (res.status !== 0) {
    const msg = String(res.stderr || res.stdout || "").trim().split(/\r?\n/).slice(-3).join(" | ").slice(0, 500);
    return { ok: false, installDir, reason: `npm install exited ${res.status}: ${msg}`, requiredUserAction: "Check network/package source access, then re-run installer." };
  }
  if (packageInstalled(dep, installDir) !== true) {
    return { ok: false, installDir, reason: "npm install reported success but expected package metadata was not found", requiredUserAction: "Inspect npm install log and retry." };
  }
  return { ok: true, skipped: false, installDir, message: `installed ${dep.package.name}@${dep.package.version}` };
}

// ---------------------------------------------------------------------------
// Read-only MCP verification
// ---------------------------------------------------------------------------
function parseJsonRpcBody(text) {
  if (!text) return null;
  const trimmed = text.trim();
  try { return JSON.parse(trimmed); } catch (e) {}
  // SSE framing
  const lines = trimmed.split(/\r?\n/);
  for (const line of lines) {
    if (line.startsWith("data:")) {
      try { return JSON.parse(line.slice(5).trim()); } catch (e) {}
    }
  }
  return null;
}

function verifyStdio(dep, entry, timeoutMs) {
  return new Promise(resolve => {
    const cmd = Array.isArray(entry.command) ? entry.command.slice() : null;
    if (!cmd || !cmd.length) { resolve({ ok: false, reason: "local MCP entry has no command" }); return; }
    const env = Object.assign({}, process.env, entry.environment || {});
    let child;
    try { child = spawn(cmd[0], cmd.slice(1), { stdio: ["pipe", "pipe", "pipe"], env }); }
    catch (e) { resolve({ ok: false, reason: "failed to start local MCP server: " + e.message }); return; }
    let buf = "";
    let stderr = "";
    let done = false;
    let nextId = 1;
    const responses = new Map();
    let tools = [];
    let initInfo = null;
    const finish = (result) => {
      if (done) return; done = true;
      clearTimeout(timer);
      try { child.kill("SIGTERM"); } catch (e) {}
      setTimeout(() => { try { child.kill("SIGKILL"); } catch (e) {} }, 500);
      resolve(result);
    };
    const timer = setTimeout(() => finish({ ok: false, reason: `local MCP verification timed out after ${Math.round((timeoutMs || 25000) / 1000)}s (stderr: ${stderr.trim().slice(-200) || "none"})` }), timeoutMs || 25000);
    const send = (obj) => { try { child.stdin.write(JSON.stringify(obj) + "\n"); } catch (e) {} };
    const call = (method, params) => {
      const id = nextId++;
      send({ jsonrpc: "2.0", id, method, params: params || {} });
      return new Promise((res, rej) => {
        responses.set(id, { res, rej });
      });
    };
    child.on("error", (e) => finish({ ok: false, reason: "local MCP server error: " + e.message }));
    child.on("exit", (code) => {
      if (!done) finish({ ok: false, reason: `local MCP server exited before verification completed (code ${code}; stderr: ${stderr.trim().slice(-200) || "none"})` });
    });
    child.stderr.on("data", (d) => { stderr += d.toString("utf8"); if (stderr.length > 4000) stderr = stderr.slice(-4000); });
    child.stdout.on("data", (d) => {
      buf += d.toString("utf8");
      let idx;
      while ((idx = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, idx).trim();
        buf = buf.slice(idx + 1);
        if (!line) continue;
        let msg;
        try { msg = JSON.parse(line); } catch (e) { continue; }
        if (msg && msg.id !== undefined && responses.has(msg.id)) {
          const { res, rej } = responses.get(msg.id);
          responses.delete(msg.id);
          if (msg.error) rej(new Error(msg.error.message || JSON.stringify(msg.error)));
          else res(msg.result);
        }
      }
    });
    (async () => {
      try {
        initInfo = await call("initialize", { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "arl-governance-lens-installer", version: "3.3.0" } });
        send({ jsonrpc: "2.0", method: "notifications/initialized", params: {} });
        const tl = await call("tools/list", {});
        tools = (tl && Array.isArray(tl.tools) ? tl.tools : []).map(t => t.name);
        const required = dep.requiredTools || [];
        const missing = required.filter(t => !tools.includes(t));
        if (missing.length) { finish({ ok: false, reason: `missing required tools: ${missing.join(", ")}`, toolsFound: tools }); return; }
        const v = dep.verification || {};
        if (v.readOnlyTool) {
          const r = await call("tools/call", { name: v.readOnlyTool, arguments: v.arguments || {} });
          if (!r || r.isError) { finish({ ok: false, reason: `read-only tool ${v.readOnlyTool} returned an error`, toolsFound: tools }); return; }
        }
        finish({ ok: true, toolsFound: tools, serverInfo: initInfo && initInfo.serverInfo ? initInfo.serverInfo : null, readOnlyTool: v.readOnlyTool || null });
      } catch (e) {
        finish({ ok: false, reason: e.message || String(e), toolsFound: tools });
      }
    })();
  });
}

function classifyAuthFailure(status, text) {
  let body = "";
  try { const j = JSON.parse(String(text || "")); body = String(j.error || j.message || ""); }
  catch (e) { body = String(text || "").slice(0, 160); }
  const low = body.toLowerCase();
  let authState = status === 401 ? "missing_or_malformed" : "forbidden_or_invalid";
  if (low.includes("expired")) authState = "expired";
  else if (low.includes("revoked")) authState = "revoked";
  else if (low.includes("not recognised") || low.includes("not recognized")) authState = "not_recognised";
  else if (low.includes("missing or malformed")) authState = "missing_or_malformed";
  else if (status === 429 || low.includes("rate limit")) authState = "rate_limited";
  const label = status === 429 ? "rate limit exceeded (HTTP 429)" : `authentication failed (HTTP ${status})${body ? ": " + body.slice(0, 120) : ""}`;
  return { authState, reason: label };
}

async function verifyHttp(dep, entry, timeoutMs) {
  const url = entry.url;
  if (!url) return { ok: false, reason: "remote MCP entry has no url" };
  const headers = Object.assign({ "Content-Type": "application/json", "Accept": "application/json, text/event-stream" }, entry.headers || {});
  let sessionId = null;
  const doPost = async (payload) => {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeoutMs || 20000);
    try {
      const res = await fetch(url, { method: "POST", headers: Object.assign({}, headers, sessionId ? { "mcp-session-id": sessionId } : {}), body: JSON.stringify(payload), signal: ctl.signal });
      const text = await res.text().catch(() => "");
      const sid = res.headers.get("mcp-session-id");
      if (sid) sessionId = sid;
      return { res, text };
    } finally { clearTimeout(t); }
  };
  try {
    const init = await doPost({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "arl-governance-lens-installer", version: "3.3.0" } } });
    if (init.res.status === 401 || init.res.status === 403 || init.res.status === 429) {
      const cls = classifyAuthFailure(init.res.status, init.text);
      return { ok: false, authRequired: init.res.status !== 429, authState: cls.authState, reason: cls.reason, httpStatus: init.res.status };
    }
    if (!init.res.ok) return { ok: false, reason: `remote MCP initialize failed (HTTP ${init.res.status})`, httpStatus: init.res.status };
    const initJson = parseJsonRpcBody(init.text);
    if (!initJson || initJson.error) return { ok: false, reason: "remote MCP initialize returned an error: " + (initJson && initJson.error ? initJson.error.message : "invalid response") };
    const serverInfo = initJson.result && initJson.result.serverInfo ? initJson.result.serverInfo : null;
    await doPost({ jsonrpc: "2.0", method: "notifications/initialized", params: {} }).catch(() => null);
    const tl = await doPost({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} });
    if (tl.res.status === 401 || tl.res.status === 403) return { ok: false, authRequired: true, reason: `authentication failed (HTTP ${tl.res.status})`, httpStatus: tl.res.status };
    if (!tl.res.ok) return { ok: false, reason: `remote MCP tools/list failed (HTTP ${tl.res.status})`, httpStatus: tl.res.status };
    const tlJson = parseJsonRpcBody(tl.text);
    if (!tlJson || tlJson.error) return { ok: false, reason: "remote MCP tools/list returned an error" };
    const tools = ((tlJson.result && tlJson.result.tools) || []).map(t => t.name);
    const missing = (dep.requiredTools || []).filter(t => !tools.includes(t));
    if (missing.length) return { ok: false, reason: `missing required tools: ${missing.join(", ")}`, toolsFound: tools };
    const v = dep.verification || {};
    if (v.readOnlyTool) {
      const r = await doPost({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: v.readOnlyTool, arguments: v.arguments || {} } });
      if (!r.res.ok) return { ok: false, reason: `read-only tool ${v.readOnlyTool} failed (HTTP ${r.res.status})`, httpStatus: r.res.status };
      const rj = parseJsonRpcBody(r.text);
      if (!rj || rj.error || (rj.result && rj.result.isError)) return { ok: false, reason: `read-only tool ${v.readOnlyTool} returned an error` };
    }
    return { ok: true, toolsFound: tools, serverInfo, readOnlyTool: v.readOnlyTool || null };
  } catch (e) {
    const msg = e && e.name === "AbortError" ? "connection timed out" : (e && e.message ? e.message : String(e));
    return { ok: false, reason: "remote MCP connection failed: " + msg };
  }
}

async function verifyDependency(dep, entry) {
  const method = dep.verification && dep.verification.method;
  if (method === "stdio" || (entry.type === "local" && method !== "http")) return verifyStdio(dep, entry);
  if (method === "http" || entry.type === "remote") return verifyHttp(dep, entry);
  return { ok: false, reason: "unsupported verification method: " + method };
}

// ---------------------------------------------------------------------------
// Main setup flow
// ---------------------------------------------------------------------------
async function setupMcp(options) {
  const opts = options || {};
  const home = opts.home || os.homedir();
  const log = opts.log || ((m) => console.log(m));
  const { manifest, manifestPath } = opts.manifestObj ? { manifest: opts.manifestObj, manifestPath: opts.manifestPath || "<custom>" } : loadManifest(opts.manifestPath);
  const configPath = opts.configPath || configPathFor(home);
  const env = opts.env || process.env;
  const state = readConfigSafe(configPath);
  if (state.error) {
    return { ok: false, configPath, manifestPath, configError: state.error, results: manifest.dependencies.map(d => ({ id: d.id, required: !!d.required, status: "failed", reason: state.error, requiredUserAction: "Fix or restore opencode.json (backup is not overwritten when JSON is invalid), then re-run installer.", affectedCapabilities: d.affectedCapabilitiesIfUnavailable || [] })) };
  }
  const config = state.config;
  const plan = detectStatuses({ home, manifest, configPath });
  const results = [];
  let configDirty = false;
  let backupPath = null;
  let tokensObtained = {};
  let packageTokens = {};

  // Determine missing items up front (for dry-run / clear plan)
  const missing = plan.rows.filter(r => r.needs !== "verify-only");
  if (opts.dryRun) {
    return { ok: false, dryRun: true, configPath, manifestPath, backupPath: null, planned: plan.rows, results: [] };
  }

  for (const dep of manifest.dependencies) {
    const row = plan.rows.find(r => r.id === dep.id);
    const servers = getServers(config) || {};
    let entry = servers[dep.id];
    const result = { id: dep.id, required: !!dep.required, status: "pending", configured: false, packageInstalled: false, actionTaken: "none", affectedCapabilities: dep.affectedCapabilitiesIfUnavailable || [] };

    // 1. Local package install if needed
    if (dep.installType === "local-package" && !row.installed && !entry && !opts.verifyOnly) {
      const mirrorDir = opts.mirrorDir || env.ARL_MCP_MIRROR_DIR || null;
      let packageToken = null;
      if (!mirrorDir && dep.package && dep.package.auth && dep.package.auth.required) {
        packageToken = packageTokens[dep.id] || getEnvToken(dep.package.auth, env);
        if (!packageToken && opts.interactive && process.stdin.isTTY) {
          log(`${dep.id} package is distributed via an authenticated private enterprise package source (${dep.package.repository || dep.package.releaseTag || "approved source"}).`);
          log(dep.package.auth.help || "Supply your own token with read access to the approved package repository.");
          const answer = await promptHidden(`Enter your own GitHub token for ${dep.id} package download (input hidden; leave blank to skip): `);
          if (answer) packageToken = answer;
        }
        if (!packageToken && !opts.interactive) {
          // Non-interactive without token: record pending authentication for package distribution
          result.status = "pending_auth";
          result.configured = false;
          result.actionTaken = "package download/configuration deferred pending authentication";
          result.reason = `authentication required: ${dep.package.auth.envVar || "package token"} not provided for authenticated package distribution`;
          result.requiredUserAction = dep.package.auth.help || `Supply your own token via ${dep.package.auth.envVar || "the configured environment variable"}.`;
          result.affectedCapabilities = dep.affectedCapabilitiesIfUnavailable || [];
          results.push(result);
          continue;
        }
        if (packageToken) packageTokens[dep.id] = packageToken;
      }
      const inst = await installLocalPackage(dep, home, { log, mirrorDir, packageToken });
      if (!inst.ok) {
        result.status = inst.pendingAuth ? "pending_auth" : "failed";
        result.reason = inst.reason;
        result.requiredUserAction = inst.requiredUserAction || "Check package source/network access and re-run installer.";
        result.affectedCapabilities = dep.affectedCapabilitiesIfUnavailable || [];
        results.push(result);
        continue;
      }
      result.actionTaken = inst.skipped ? "package already installed (skipped)" : "package installed";
      result.packageInstalled = true;
    } else if (dep.installType === "local-package") {
      result.packageInstalled = row.installed;
      result.actionTaken = row.installed ? "package already installed (skipped)" : "existing local MCP configuration preserved (no duplicate install)";
    } else {
      result.packageInstalled = null;
    }

    // 2. Configure entry if missing
    if (!entry) {
      // Auth handling for remote authenticated services
      let token = null;
      if (dep.auth && dep.auth.required) {
        token = tokensObtained[dep.id] || getTokenFor(dep, env);
        if (!token && opts.interactive && process.stdin.isTTY) {
          log(`${dep.id} requires your own authorized key.`);
          if (dep.auth.issuance === "administrator_issued") {
            log(`No self-service login or token-generation URL exists for ${dep.id} (verified: key-gated MCP with no token/login endpoint).`);
            log("How to obtain your key:");
            log("  1. Request access from the ARL platform key administrator (the operator of the ARL-RoleProfile deployment / make_keys process). No named contact details are hardcoded; use your organisation's directory for that role.");
            log("  2. Ask for the key scope covering your function: " + (dep.auth.scopeGuidance || "request the scope for your role/team"));
            log("  3. When issued, enter your own key below (input hidden). Do not share or reuse another person's key.");
            log("  4. " + (dep.auth.validity || "Keys have limited validity") + " Renewal: " + (dep.auth.renewal || "request a new key") + " Revocation: " + (dep.auth.revocation || "administrator revokes the key") + ".");
          } else {
            log(dep.auth.help || "Obtain your own token from the service owner.");
          }
          const answer = await promptHidden(`Enter ${dep.id} key/token (input hidden; leave blank to skip): `);
          if (answer) token = answer;
        }
        if (!token) {
          // Do not write an entry with an unresolved token placeholder
          result.status = "pending_auth";
          result.configured = false;
          result.actionTaken = "configuration deferred pending authentication";
          result.reason = `authentication required: ${dep.auth.envVar || "token"} not provided`;
          result.authState = "missing_token";
          result.requiredUserAction = dep.auth.help || `Provide your own token via ${dep.auth.envVar} or re-run installer interactively.`;
          results.push(result);
          continue;
        }
        tokensObtained[dep.id] = token;
      }
      if (opts.verifyOnly) {
        result.status = "failed";
        result.configured = false;
        result.reason = "not configured";
        result.requiredUserAction = "Run installer with --setup-mcp to configure missing MCP dependency.";
        results.push(result);
        continue;
      }
      const newEntry = buildConnectionEntry(dep, home, token);
      // ensure placeholder resolution did not leave unresolved tokens
      const serialized = JSON.stringify(newEntry);
      if (/\{\{[A-Z0-9_]+\}\}/.test(serialized)) {
        result.status = "failed";
        result.reason = "unresolved configuration placeholder";
        result.requiredUserAction = "Review MCP dependency manifest and re-run installer.";
        results.push(result);
        continue;
      }
      const serversToWrite = ensureServers(config);
      serversToWrite[dep.id] = newEntry;
      configDirty = true;
      entry = newEntry;
      result.configured = true;
      result.newlyConfigured = true;
      result.actionTaken = result.actionTaken === "none" ? "configured" : result.actionTaken + ", configured";
    } else {
      result.configured = true;
      result.actionTaken = "existing MCP configuration preserved";
    }

    // 3. Verify connection (read-only)
    const verify = await verifyDependency(dep, entry);
    if (verify.ok) {
      result.status = "verified";
      result.verification = { ok: true, toolsFound: verify.toolsFound, readOnlyTool: verify.readOnlyTool, serverInfo: verify.serverInfo || null };
    } else if (verify.authRequired || (dep.auth && dep.auth.required && /([Aa]uthorization|[Aa]uthentication|token|HTTP 401|HTTP 403)/.test(verify.reason || ""))) {
      result.status = "pending_auth";
      result.reason = verify.reason || "authentication required";
      result.authState = verify.authState || "authentication_failed";
      const isReauth = ["expired", "revoked", "not_recognised", "forbidden_or_invalid"].includes(result.authState);
      result.requiredUserAction = dep.auth ? ((isReauth && dep.auth.reauthHelp) || dep.auth.help || "Provide valid credentials/token and re-run verification.") : "Provide valid credentials/token and re-run verification.";
      result.verification = { ok: false, reason: verify.reason, httpStatus: verify.httpStatus || null, authState: result.authState };
    } else {
      result.status = "failed";
      result.reason = verify.reason || "connection verification failed";
      result.requiredUserAction = dep.installType === "local-package"
        ? "Inspect local MCP package installation and server stderr, then re-run installer."
        : "Check network access to the approved remote MCP endpoint and token validity, then re-run installer.";
      result.verification = { ok: false, reason: verify.reason, toolsFound: verify.toolsFound || null };
    }
    // Do not persist a newly-added entry whose verification failed (e.g. invalid/expired/revoked token)
    if (result.newlyConfigured && result.status !== "verified") {
      try {
        const cur = getServers(config);
        if (cur && cur[dep.id]) delete cur[dep.id];
      } catch (e) {}
      result.configured = false;
      result.actionTaken = "configuration not saved — verification failed";
    }
    results.push(result);
  }

  // Recompute configDirty (only verified/preserved entries should remain; existing preserved entries are not dirty)
  const finalServers = getServers(config) || {};
  configDirty = results.some(r => r.newlyConfigured && r.status === "verified" && finalServers[r.id]);

  // Write config only after all planned entries resolved and after backup
  if (configDirty) {
    if (!opts.verifyOnly) {
      backupPath = backupConfig(configPath, home);
      writeConfigSecure(configPath, config);
    }
  }

  // If configuration failed before writing but we added entries? No entries written if configDirty false.
  const requiredFailed = results.some(r => r.required && r.status !== "verified");
  const ok = !requiredFailed;
  const report = {
    generatedAt: nowIso(),
    manifestVersion: manifest.manifestVersion || null,
    manifestPath,
    configPath,
    backupPath,
    ok,
    counts: {
      total: results.length,
      verified: results.filter(r => r.status === "verified").length,
      pendingAuth: results.filter(r => r.status === "pending_auth").length,
      failed: results.filter(r => r.status === "failed").length
    },
    results
  };
  // Persist sanitized setup report (no credentials/tokens)
  if (!opts.verifyOnly) {
    try {
      const reportDir = path.join(home, ".config", "opencode");
      fs.mkdirSync(reportDir, { recursive: true });
      const reportPath = path.join(reportDir, "arl-mcp-setup-report.json");
      fs.writeFileSync(reportPath, JSON.stringify(Object.assign({ reportPath }, report), null, 2) + "\n", "utf8");
      report.reportPath = reportPath;
    } catch (e) { /* non-fatal */ }
  }
  return report;
}

function formatReport(report) {
  const lines = [];
  lines.push("MCP dependency setup report (" + (report.manifestPath || "manifest") + "):");
  if (report.backupPath) lines.push("Config backup: " + report.backupPath);
  if (report.configPath) lines.push("Config file: " + report.configPath + " (preserved existing entries; credential fields not displayed)");
  for (const r of report.results || []) {
    const tag = r.status === "verified" ? "VERIFIED" : r.status === "pending_auth" ? "ACTION REQUIRED — AUTHENTICATION" : "FAILED";
    lines.push(`[${tag}] ${r.id}${r.required ? " (required)" : ""}`);
    if (r.actionTaken) lines.push("  action: " + r.actionTaken);
    if (r.status === "verified") {
      lines.push("  verification: read-only check passed (" + ((r.verification && r.verification.readOnlyTool) || "tools/list") + ")");
      if (r.verification && Array.isArray(r.verification.toolsFound)) lines.push("  capabilities: " + r.verification.toolsFound.length + " tools discovered");
    } else {
      if (r.authState) lines.push("  authentication state: " + r.authState);
      lines.push("  missing dependency: " + r.id);
      lines.push("  reason: " + (r.reason || "unknown"));
      lines.push("  required user action: " + (r.requiredUserAction || "See installer guidance"));
      if (r.affectedCapabilities && r.affectedCapabilities.length) lines.push("  affected agent capabilities: " + r.affectedCapabilities.join(" "));
    }
  }
  if (!report.results || !report.results.length) lines.push("No MCP setup actions performed.");
  const c = report.counts || {};
  if (report.ok) lines.push(`MCP setup OK — ${c.verified}/${c.total} required MCP dependencies verified. Agent ready for use.`);
  else lines.push(`MCP setup INCOMPLETE — verified ${c.verified || 0}/${c.total || 0}; pending authentication ${c.pendingAuth || 0}; failed ${c.failed || 0}. Resolve the items above and re-run verification; do not treat the installation as fully successful until all required MCPs are verified.`);
  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// CLI (optional standalone usage)
// ---------------------------------------------------------------------------
async function cli() {
  const args = process.argv.slice(2);
  const cmd = args[0] || "detect";
  function val(flag) { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : undefined; }
  const home = val("--home") || os.homedir();
  const manifestPath = val("--manifest") || undefined;
  const configPath = val("--config") || configPathFor(home);
  const mirrorDir = val("--mirror") || process.env.ARL_MCP_MIRROR_DIR || null;
  if (cmd === "detect") {
    const { manifest, manifestPath: mp } = loadManifest(manifestPath);
    const plan = detectStatuses({ home, manifest, configPath });
    console.log(JSON.stringify({ configPath: plan.configPath, configExists: plan.configExists, configError: plan.configError, dependencies: plan.rows }, null, 2));
    process.exit(plan.configError ? 2 : 0);
  } else if (cmd === "setup") {
    const report = await setupMcp({ home, manifestPath, configPath, mirrorDir, interactive: args.includes("--interactive") && !args.includes("--yes") });
    console.log(formatReport(report));
    process.exit(report.ok ? 0 : 2);
  } else if (cmd === "verify") {
    const report = await setupMcp({ home, manifestPath, configPath, verifyOnly: true });
    console.log(formatReport(report));
    process.exit(report.ok ? 0 : 2);
  } else {
    console.error("Usage: node scripts/mcp-bootstrap.js detect|setup|verify [--home <dir>] [--manifest <file>] [--config <file>] [--mirror <dir>] [--yes|--interactive]");
    process.exit(2);
  }
}

if (require.main === module) cli().catch(e => { console.error("mcp-bootstrap error: " + (e && e.message ? e.message : e)); process.exit(2); });

module.exports = {
  resolveDefaultManifestPath, loadManifest, resolveVars, configPathFor, readConfigSafe, getServers, ensureServers,
  backupConfig, writeConfigSecure, packageInstalled, detectStatuses, installLocalPackage, verifyDependency,
  verifyStdio, verifyHttp, setupMcp, formatReport, getTokenFor, getEnvToken, downloadApprovedPackage, classifyAuthFailure, promptYesNo
};
