#!/usr/bin/env node
"use strict";
/* ARL Governance Lens — public-release artifact builder and verifier.
 *
 * Usage:
 *   node scripts/public_release.js build [--out <dir>] [--git]
 *   node scripts/public_release.js verify <dir>
 *   node scripts/public_release.js check-history
 *
 * Enforces config/public-release-manifest.json: excluded paths (unlicensed third-party
 * skills) are never copied into the public artifact. `--git` creates a fresh local
 * repository with a single clean commit inside the artifact (never pushes).
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execFileSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const MANIFEST_PATH = path.join(ROOT, "config", "public-release-manifest.json");
const DEFAULT_EXCLUDES = [".git", "node_modules", "dist", ".DS_Store", ".env", ".env.local"];
const SECRET_PATTERNS = [
  /ghp_[A-Za-z0-9]{20,}/,
  /github_pat_[A-Za-z0-9_]{20,}/,
  /sk-[A-Za-z0-9]{20,}/,
  /AIza[0-9A-Za-z_-]{30,}/,
  /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /xox[baprs]-[A-Za-z0-9-]{10,}/,
];

function loadManifest() {
  return JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));
}
function sha256(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}
function toPosix(p) { return p.split(path.sep).join("/"); }

function isExcluded(relPosix, excludes) {
  return excludes.some(ex => relPosix === ex || relPosix.startsWith(ex.replace(/\/$/, "") + "/"));
}

function listFiles(dir, base, excludes, acc) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    const rel = toPosix(path.relative(base, abs));
    if (isExcluded(rel, excludes) || DEFAULT_EXCLUDES.includes(entry.name)) continue;
    if (entry.isDirectory()) listFiles(abs, base, excludes, acc);
    else if (entry.isFile()) acc.push(rel);
  }
  return acc;
}

function scanSecrets(dir, files) {
  const hits = [];
  for (const rel of files) {
    const abs = path.join(dir, rel);
    const st = fs.statSync(abs);
    if (st.size > 2 * 1024 * 1024) continue;
    const text = fs.readFileSync(abs, "utf8");
    for (const re of SECRET_PATTERNS) if (re.test(text)) hits.push(rel + " :: " + re);
  }
  return hits;
}

function build(argv) {
  let out = path.join(ROOT, "dist", "public-release");
  let makeGit = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--out") out = path.resolve(argv[++i]);
    else if (argv[i] === "--git") makeGit = true;
  }
  const manifest = loadManifest();
  const excludes = [...(manifest.excludeFromPublicDistribution || []), ...DEFAULT_EXCLUDES];
  if (fs.existsSync(out)) fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  const allFiles = listFiles(ROOT, ROOT, excludes, []);
  const allow = (manifest.includedPublicComponents || []).map(x => String(x).replace(/\/$/, ""));
  const files = allow.length
    ? allFiles.filter(rel => allow.some(a => rel === a || rel.startsWith(a + "/")))
    : allFiles;
  for (const rel of files) {
    const dest = path.join(out, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(path.join(ROOT, rel), dest);
  }
  const secrets = scanSecrets(out, files);
  if (secrets.length) {
    console.error("BUILD FAILED — potential secret material detected:\n - " + secrets.join("\n - "));
    process.exit(1);
  }
  let commit = null;
  if (makeGit) {
    execFileSync("git", ["init", "-q"], { cwd: out });
    execFileSync("git", ["add", "-A"], { cwd: out });
    execFileSync("git", ["-c", "user.name=ARL Release Builder", "-c", "user.email=release@local.invalid", "commit", "-q", "-m", "Public release artifact (sanitized)"], { cwd: out });
    commit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: out, encoding: "utf8" }).trim();
  }
  const record = {
    manifestVersion: manifest.manifestVersion,
    artifactType: "sanitized-public-release",
    builtAt: new Date().toISOString(),
    source: "local working tree",
    excludedPaths: manifest.excludeFromPublicDistribution || [],
    privateInstallPaths: manifest.privateInstallPaths || [],
    cleanHistoryCommit: commit,
    files: files.map(rel => ({ path: rel, sha256: sha256(path.join(out, rel)) })),
  };
  fs.writeFileSync(path.join(out, "RELEASE_MANIFEST.json"), JSON.stringify(record, null, 2) + "\n");
  console.log("BUILT — " + files.length + " files → " + out + (commit ? " | clean single-commit repo " + commit.slice(0, 12) : ""));
  console.log("Excluded: " + (manifest.excludeFromPublicDistribution || []).join(", "));
}

function verify(dirArg) {
  if (!dirArg) { console.error("Usage: node scripts/public_release.js verify <dir>"); process.exit(2); }
  const dir = path.resolve(dirArg);
  const manifest = loadManifest();
  const excludes = manifest.excludeFromPublicDistribution || [];
  const errors = [];
  const present = listFiles(dir, dir, [], []);
  // 1. Excluded paths or any directory named like an excluded skill must be absent
  for (const ex of excludes) {
    if (fs.existsSync(path.join(dir, ex))) errors.push("excluded path present: " + ex);
    const skillName = ex.replace(/^skills\//, "");
    for (const rel of present) if (rel.split("/").includes(skillName)) errors.push("excluded skill content present: " + rel);
  }
  // 2. Manifest file list + hashes
  const mf = path.join(dir, "RELEASE_MANIFEST.json");
  if (!fs.existsSync(mf)) errors.push("RELEASE_MANIFEST.json missing");
  else {
    const rec = JSON.parse(fs.readFileSync(mf, "utf8"));
    const listed = new Map((rec.files || []).map(f => [f.path, f.sha256]));
    for (const rel of present) {
      if (rel === "RELEASE_MANIFEST.json") continue;
      if (!listed.has(rel)) errors.push("unlisted file in artifact: " + rel);
      else if (sha256(path.join(dir, rel)) !== listed.get(rel)) errors.push("hash mismatch: " + rel);
    }
    for (const rel of listed.keys()) if (!fs.existsSync(path.join(dir, rel))) errors.push("manifest lists missing file: " + rel);
  }
  // 3. Required core files
  for (const req of ["agent/ARL-Governance-Lens.md", "skills/arl-governance-lens/SKILL.md", "bin/install.js", "THIRD_PARTY_NOTICES.md", "config/public-release-manifest.json"]) {
    if (!fs.existsSync(path.join(dir, req))) errors.push("required file missing: " + req);
  }
  // 4. Secret scan
  for (const hit of scanSecrets(dir, present)) errors.push("potential secret: " + hit);
  if (errors.length) {
    console.error("VERIFY FAILED — " + errors.length + " issue(s):");
    errors.slice(0, 50).forEach(e => console.error(" - " + e));
    process.exit(1);
  }
  console.log("VERIFIED — sanitized public artifact (" + present.length + " files); excluded paths absent: " + excludes.join(", "));
}

function checkHistory() {
  const manifest = loadManifest();
  const excludes = manifest.excludeFromPublicDistribution || [];
  let out = "";
  try { out = execFileSync("git", ["log", "--all", "--pretty=format:", "--name-only"], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }); }
  catch (e) {
    const em = String((e && e.stderr) || (e && e.message) || e);
    if (/not a git repository/i.test(em)) { console.log("HISTORY CLEAN — no git repository/history present in this artifact."); process.exit(0); }
    console.error("git log failed: " + em); process.exit(2);
  }
  const files = out.split(/\r?\n/).filter(Boolean);
  const hits = new Set();
  for (const f of files) {
    const p = toPosix(f);
    for (const ex of excludes) if (p === ex || p.startsWith(ex.replace(/\/$/, "") + "/")) hits.add(p.split("/").slice(0, 2).join("/"));
  }
  if (hits.size) {
    console.error("HISTORY CONTAINS EXCLUDED COMPONENTS — a public push of this history would publish them:");
    [...hits].sort().forEach(h => console.error(" - " + h));
    console.error("Use the sanitized artifact (`public_release.js build --git`) as the publication source, not this repository's history.");
    process.exit(1);
  }
  console.log("HISTORY CLEAN — no excluded component in git history.");
}

const cmd = process.argv[2];
if (cmd === "build") build(process.argv.slice(3));
else if (cmd === "verify") verify(process.argv[3]);
else if (cmd === "check-history") checkHistory();
else { console.error("Usage: node scripts/public_release.js build [--out <dir>] [--git] | verify <dir> | check-history"); process.exit(2); }
