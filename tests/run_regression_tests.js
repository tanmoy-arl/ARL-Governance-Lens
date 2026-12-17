#!/usr/bin/env node
"use strict";
const fs = require("fs");
const path = require("path");
const os = require("os");
const { execFileSync, spawnSync } = require("child_process");

const root = path.resolve(__dirname, "..");
let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { console.log("PASS  " + name); pass++; }
  else { console.log("FAIL  " + name + (detail ? " :: " + detail : "")); fail++; }
}
function read(p) { return fs.readFileSync(path.join(root, p), "utf8"); }

const pkg = JSON.parse(read("package.json"));
const agent = read("agent/ARL-Governance-Lens.md");
const wrapper = read("skills/arl-governance-lens/SKILL.md");
const coreAgent = agent.slice(agent.indexOf("\n---\n", 4) + 5);

check("package version is 3.3.0", pkg.version === "3.3.0", pkg.version);
check("agent declares version 3.x lineage", /ARL Governance Lens 3\.[0-9]/.test(agent));
check("exactly two primary modes", agent.includes("Mode 1 — Enterprise-wide Governance Alignment Review") && agent.includes("Mode 2 — Enterprise-wide Compliance Obligation and Frequency Intelligence"));
check("no active Mode 3 heading/instructions", !/Mode 3 — Date-based/.test(agent) && !/^###? .*Mode 3/m.test(agent));
check("scope excludes task scheduling/due-dates/overdue/completion", agent.includes("Task scheduling") && agent.includes("Actual execution date calculation") && agent.includes("Overdue compliance tracking") && agent.includes("Completion history"));
check("six Mode1 lenses present", agent.includes("Lens 1 — Corporate and SBU Strategic Alignment") && agent.includes("Lens 2 — ISO and Management Standards Alignment") && agent.includes("Lens 3 — Domain-Specific Bangladesh Regulatory and Internal Compliance Alignment") && agent.includes("Lens 4 — Standard Process Design") && agent.includes("Lens 5 — Enterprise System Alignment") && agent.includes("Lens 6 — Role Accountability and Authority Alignment"));
check("review-date-elapsed rule present", agent.includes("Review date elapsed — current validity requires confirmation"));
check("frequency separate types present", agent.includes("performance, monitoring, inspection, verification, review, reporting, submission, renewal"));
check("one-to-many frequency records contract present", agent.includes("Frequency Record ID") && agent.includes("Interval value") && agent.includes("Relative period"));
check("JSON schema output required", agent.includes("compliance-obligation-register.schema.json") && /structured json/i.test(agent));
check("strategy source registry config referenced", agent.includes("strategy-sources.json"));
check("safe static parser present (no vm/eval in agent/script)", !/\bvm\.runInContext\b|\bnew Function\b|\beval\s*\(/.test(read("scripts/extract_strategy_html.js")));
check("wrapper frontmatter valid", wrapper.startsWith("---\nname: arl-governance-lens\ndescription:"));
check("wrapper body matches agent body", wrapper.slice(wrapper.indexOf("\n---\n", 4) + 5).trim() === agent.slice(agent.indexOf("\n---\n", 4) + 5).trim());

const requiredTemplates = [
  "config/system-docs-registry.template.md",
  "config/role-obligation-register.template.csv",
  "config/strategy-sources.template.json",
  "config/schemas/compliance-obligation-register.schema.json",
  "config/templates/strategic-intent-register.template.md",
  "config/templates/strategy-alignment-matrix.template.md",
  "config/templates/iso-assessment.template.md",
  "config/templates/role-compliance-obligation-register.template.md",
  "config/templates/compliance-obligation-register.template.json",
  "config/templates/compliance-obligations.template.csv",
  "config/templates/compliance-frequency-records.template.csv",
  "config/templates/role-obligation-relationships.template.csv",
  "config/templates/evidence-sources.template.csv",
  "scripts/extract_strategy_html.js",
  "scripts/validate_register.js",
  "scripts/stable_id.js"
];
for (const t of requiredTemplates) check("required file exists: " + t, fs.existsSync(path.join(root, t)));
check("obsolete task schedule templates removed from active config", !fs.existsSync(path.join(root, "config/templates/compliance-task-schedule.template.md")) && !fs.existsSync(path.join(root, "config/templates/compliance-task-schedule.template.csv")));
check("README has exactly two primary prompt templates", read("README.md").includes("Template 1 — Enterprise Governance Alignment Review") && read("README.md").includes("Template 2 — Compliance Obligation and Frequency Intelligence") && !read("README.md").includes("Template 3"));

// Validate empty JSON template against schema
try {
  const out = execFileSync(process.execPath, [path.join(root, "scripts/validate_register.js"), path.join(root, "config/templates/compliance-obligation-register.template.json")], { encoding: "utf8" });
  check("JSON template validates against schema", out.includes("VALID"));
} catch (e) { check("JSON template validates against schema", false, String(e.stderr || e.message)); }

const secretRe = /(sk-[A-Za-z0-9]{16,}|Bearer\s+[A-Za-z0-9._-]{20,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,})/;
const HARDCODED_ACCOUNT_RE = new RegExp(["tanmoy","akijresource"].join("@") + "\\." + "com|" + "@" + "akijresource" + "\\." + "com|" + "user_google" + "_email", "i");
const OAUTH_PROMPT_RE = new RegExp("ACTION REQUIRED" + ": Google " + "Authentication", "i");
const files = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name === ".git" || e.name === "node_modules") continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p); else files.push(p);
  }
})(root);
const leaked = files.filter(f => secretRe.test(fs.readFileSync(f, "utf8")));
check("no obvious secrets/tokens in repository files", leaked.length === 0, leaked.join(", "));

// Installer isolated test home + migration/backup test
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "arl-install-test-"));
try {
  // simulate obsolete v2 active task template to test migration
  const obsolete = path.join(tmp, ".config/opencode/templates/compliance-task-schedule.template.md");
  fs.mkdirSync(path.dirname(obsolete), { recursive: true });
  fs.writeFileSync(obsolete, "obsolete");
  execFileSync(process.execPath, [path.join(root, "bin/install.js")], { env: { ...process.env, HOME: tmp }, stdio: "pipe" });
  check("installer installs agent", fs.existsSync(path.join(tmp, ".config/opencode/agent/ARL-Governance-Lens.md")));
  check("installer installs registry template", fs.existsSync(path.join(tmp, ".config/opencode/system-docs-registry.md")));
  check("installer installs role obligation template", fs.existsSync(path.join(tmp, ".config/opencode/role-obligation-register.template.csv")));
  check("installer installs templates folder", fs.existsSync(path.join(tmp, ".config/opencode/templates/strategic-intent-register.template.md")));
  check("installer installs schema", fs.existsSync(path.join(tmp, ".config/opencode/schemas/compliance-obligation-register.schema.json")));
  check("installer installs strategy-sources template", fs.existsSync(path.join(tmp, ".config/opencode/strategy-sources.template.json")));
  check("installer archives/removes obsolete task template", !fs.existsSync(obsolete));
  check("installer creates backup for obsolete template", fs.existsSync(path.join(tmp, ".config/opencode/backups")));
  check("installer installs core skill arl-governance-lens", fs.existsSync(path.join(tmp, ".agents/skills", "arl-governance-lens", "SKILL.md")));
  for (const s of ["process-design", "local-ocr", "google-workspace-ops", "agent-self-evaluation"]) {
    const bundled = fs.existsSync(path.join(root, "skills", s, "SKILL.md"));
    if (bundled) check("installer installs optional bundled skill " + s, fs.existsSync(path.join(tmp, ".agents/skills", s, "SKILL.md")));
    else check("installer from sanitized artifact omits excluded skill " + s, !fs.existsSync(path.join(tmp, ".agents/skills", s)));
  }
  // Installed validator default schema resolution (installed at ~/.config/opencode/scripts -> ../schemas)
  const instValidator = path.join(tmp, ".config/opencode/scripts/validate_register.js");
  const outInstVal = execFileSync(process.execPath, [instValidator, path.join(root, "samples/compliance_obligation_frequency_sample.json")], { encoding: "utf8" });
  check("installed validator resolves schema without explicit schema path", outInstVal.includes("VALID") && outInstVal.includes(path.join(tmp, ".config/opencode/schemas/compliance-obligation-register.schema.json")));
  const outRepoVal = execFileSync(process.execPath, [path.join(root, "scripts/validate_register.js"), path.join(root, "samples/compliance_obligation_frequency_sample.json")], { encoding: "utf8" });
  check("repo validator resolves schema without explicit schema path", outRepoVal.includes("VALID") && outRepoVal.includes(path.join(root, "config/schemas/compliance-obligation-register.schema.json")));
  const outSkip = execFileSync(process.execPath, [path.join(root, "bin/install.js")], { env: { ...process.env, HOME: tmp }, encoding: "utf8" });
  check("installer skips existing without --force", outSkip.includes("skip (already exists)"));
  const outForce = execFileSync(process.execPath, [path.join(root, "bin/install.js"), "--force"], { env: { ...process.env, HOME: tmp }, encoding: "utf8" });
  check("installer --force creates backup", outForce.includes("backed up") && fs.existsSync(path.join(tmp, ".config/opencode/backups")));
  check("installer preserves existing local strategy-sources config", outForce.includes("preserve existing local strategy source configuration"));
  const tmp2 = fs.mkdtempSync(path.join(os.tmpdir(), "arl-dryrun-test-"));
  const outDry = execFileSync(process.execPath, [path.join(root, "bin/install.js"), "--dry-run"], { env: { ...process.env, HOME: tmp2 }, encoding: "utf8" });
  check("installer --dry-run makes no changes", outDry.includes("[dry-run]") && !fs.existsSync(path.join(tmp2, ".config/opencode/agent/ARL-Governance-Lens.md")));
  fs.rmSync(tmp2, { recursive: true, force: true });
} catch (e) {
  check("installer isolated test", false, String(e.stderr || e.message || e));
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

// ---------- Semantic negative regression tests (previously accepted invalid JSON scenarios) ----------
const samplePath = path.join(root, "samples/compliance_obligation_frequency_sample.json");
const baseSample = JSON.parse(fs.readFileSync(samplePath, "utf8"));
const validatorPath = path.join(root, "scripts/validate_register.js");
function clone(v) { return JSON.parse(JSON.stringify(v)); }
function expectInvalid(name, mutateFn, expectPattern) {
  const reg = clone(baseSample);
  mutateFn(reg);
  const tmpFile = path.join(os.tmpdir(), "arl-neg-" + Math.random().toString(36).slice(2) + ".json");
  fs.writeFileSync(tmpFile, JSON.stringify(reg));
  const res = spawnSync(process.execPath, [validatorPath, tmpFile], { encoding: "utf8" });
  fs.rmSync(tmpFile, { force: true });
  const out = String(res.stderr || "") + String(res.stdout || "");
  check(name + " rejected", res.status !== 0, out.slice(0, 300));
  if (expectPattern) check(name + " error identifies semantic cause", expectPattern.test(out), out.slice(0, 500));
}
expectInvalid("negative test: frequency references nonexistent obligation ID", r => { r.frequencyRecords[0].relatedObligationId = "OBL-DOESNOTEXIST"; }, /relatedObligationId.*not found/i);
expectInvalid("negative test: duplicate obligation ID", r => { r.obligations.push(clone(r.obligations[0])); }, /duplicate obligationId/i);
expectInvalid("negative test: negative frequency interval value", r => { r.frequencyRecords[0].intervalValue = -1; }, /intervalValue.*positive/i);
expectInvalid("negative test: relationship references nonexistent role ID", r => { r.roleObligationRelationships[0].roleId = "role.does.not.exist"; }, /roleId.*not found/i);
expectInvalid("negative test: duplicate frequency record ID", r => { r.frequencyRecords.push(clone(r.frequencyRecords[0])); }, /duplicate frequencyRecordId/i);
expectInvalid("negative test: duplicate relationship ID", r => { r.roleObligationRelationships.push(clone(r.roleObligationRelationships[0])); }, /duplicate relationshipId/i);
expectInvalid("negative test: invalid source reference", r => { r.obligations[0].sourceId = "SRC-MISSING"; }, /source reference.*does not match/i);
expectInvalid("negative test: inconsistent recurrence unit", r => { r.frequencyRecords[0].recurrenceType = "interval_days"; r.frequencyRecords[0].intervalValue = 30; r.frequencyRecords[0].intervalUnit = "years"; }, /inconsistent with recurrenceType/i);
expectInvalid("negative test: contradictory event_triggered with interval", r => { const f = r.frequencyRecords.find(x => x.recurrenceType === "event_triggered"); f.intervalValue = 5; f.intervalUnit = "days"; }, /event_triggered/i);
expectInvalid("negative test: orphan obligation without relationship", r => { const o = clone(r.obligations[0]); o.obligationId = "OBL-ORPHAN000001"; r.obligations.push(o); }, /orphan obligation/i);
// ---------- Frequency-representation corrections: retention duration vs recurrence; occurrence counts ----------
const schemaObj = JSON.parse(read("config/schemas/compliance-obligation-register.schema.json"));
const fprops = schemaObj.properties.frequencyRecords.items.properties;
check("schema payload version is 3.1.0", schemaObj.version === "3.1.0" && schemaObj.properties.schemaVersion.const === "3.1.0");
check("schema supports retention frequency type and retention_period recurrence", fprops.frequencyType.enum.includes("retention") && fprops.recurrenceType.enum.includes("retention_period"));
check("schema supports calendar_occurrences and occurrence-count fields", fprops.recurrenceType.enum.includes("calendar_occurrences") && !!fprops.occurrencesPerPeriod && !!fprops.occurrencePeriod && !!fprops.occurrencesMinimum);
check("sample contains valid retention_period record", baseSample.frequencyRecords.some(f => f.frequencyType === "retention" && f.recurrenceType === "retention_period" && f.intervalValue === 5 && f.intervalUnit === "years"));
check("sample contains valid calendar_occurrences record (minimum 2 per calendar month)", baseSample.frequencyRecords.some(f => f.recurrenceType === "calendar_occurrences" && f.occurrencesPerPeriod === 2 && f.occurrencePeriod === "calendar_month" && f.occurrencesMinimum === true && f.intervalValue === null));
expectInvalid("retention encoded as recurring multi_year rejected", r => { const f = r.frequencyRecords.find(x => x.frequencyType === "retention"); f.recurrenceType = "multi_year"; f.intervalValue = 5; f.intervalUnit = "years"; }, /retention.*only valid with recurrenceType "retention_period"/i);
expectInvalid("retention_period with non-retention frequencyType rejected", r => { const f = r.frequencyRecords.find(x => x.frequencyType === "retention"); f.frequencyType = "review"; }, /must be "retention"/i);
expectInvalid("retention_period without positive duration rejected", r => { const f = r.frequencyRecords.find(x => x.frequencyType === "retention"); f.intervalValue = null; f.intervalUnit = null; }, /intervalValue: required positive interval for recurrenceType "retention_period"/i);
expectInvalid("retention_period with occurrence fields rejected", r => { const f = r.frequencyRecords.find(x => x.frequencyType === "retention"); f.occurrencesPerPeriod = 1; }, /occurrence.*not valid for recurrenceType "retention_period"/i);
expectInvalid("calendar_occurrences without occurrencesPerPeriod rejected", r => { const f = r.frequencyRecords.find(x => x.recurrenceType === "calendar_occurrences"); f.occurrencesPerPeriod = null; }, /occurrencesPerPeriod: positive integer required/i);
expectInvalid("calendar_occurrences with non-positive count rejected", r => { const f = r.frequencyRecords.find(x => x.recurrenceType === "calendar_occurrences"); f.occurrencesPerPeriod = 0; }, /occurrencesPerPeriod: positive integer required/i);
expectInvalid("calendar_occurrences without occurrencePeriod rejected", r => { const f = r.frequencyRecords.find(x => x.recurrenceType === "calendar_occurrences"); f.occurrencePeriod = null; }, /occurrencePeriod: required/i);
expectInvalid("calendar_occurrences with interval fields rejected", r => { const f = r.frequencyRecords.find(x => x.recurrenceType === "calendar_occurrences"); f.intervalValue = 2; f.intervalUnit = "months"; }, /intervalValue: must be null for recurrenceType "calendar_occurrences"/i);
expectInvalid("occurrencesPerPeriod on plain monthly rejected", r => { const f = r.frequencyRecords.find(x => x.recurrenceType === "monthly"); f.occurrencesPerPeriod = 2; f.occurrencePeriod = "calendar_month"; f.occurrencesMinimum = true; }, /occurrencesPerPeriod: only valid for recurrenceType "calendar_occurrences"/i);
check("agent defines retention vs recurrence rule", agent.includes("Retention duration is not a recurring frequency") && agent.includes("retention_period"));
check("agent defines occurrence-count representation", agent.includes("Source-defined occurrence counts within a period") && agent.includes("calendar_occurrences"));
check("public release manifest excludes unverified third-party skills", (() => { const m = JSON.parse(read("config/public-release-manifest.json")); return ["skills/process-design","skills/google-workspace-ops","skills/agent-self-evaluation","skills/local-ocr"].every(x => m.excludeFromPublicDistribution.includes(x)); })());
check("cross-SBU applicability rule present in agent", agent.includes("Cross-SBU applicability rule") && agent.includes("comparative reference only"));
check("agent defines Mode 2 obligation discovery sequence", agent.includes("Obligation discovery sequence — role context is not the obligation source") && agent.includes("Minimum evidence test"));
check("agent forbids role-profile-Only evidence and separates legal verification from role attribution", agent.includes("Unapproved role profile must not block discovery") && agent.includes("must never be the only source type"));
check("agent requires discovery log in Mode 2 output", agent.includes("discovery log") && agent.includes("discoveryLog"));
// ---------- Sanitized public-release artifact tests ----------
const relTmp = fs.mkdtempSync(path.join(os.tmpdir(), "arlpub-"));
const relOut = path.join(relTmp, "artifact");
const outBuild = execFileSync(process.execPath, [path.join(root, "scripts/public_release.js"), "build", "--out", relOut], { encoding: "utf8" });
check("release builder reports build", outBuild.includes("BUILT"), outBuild.slice(0,200));
const manifestCfg = JSON.parse(read("config/public-release-manifest.json"));
check("release artifact excludes every manifest-listed third-party skill", manifestCfg.excludeFromPublicDistribution.every(x => !fs.existsSync(path.join(relOut, x))));
check("release artifact keeps own governance-lens skill", fs.existsSync(path.join(relOut, "skills/arl-governance-lens/SKILL.md")));
check("release artifact includes release manifest", fs.existsSync(path.join(relOut, "RELEASE_MANIFEST.json")));
const outVerify = execFileSync(process.execPath, [path.join(root, "scripts/public_release.js"), "verify", relOut], { encoding: "utf8" });
check("release verifier accepts clean artifact", outVerify.includes("VERIFIED"), outVerify.slice(0,200));
check("release artifact copies only manifest allowed components (no untracked test outputs)", !fs.existsSync(path.join(relOut, "Facility_Manager_Admin_2026-12-17")) && (() => { const files = []; (function walk(d){ for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.isFile() && e.name !== "RELEASE_MANIFEST.json") files.push(path.relative(relOut, p).split(path.sep).join("/")); } })(relOut); const allow = manifestCfg.includedPublicComponents.map(x => String(x).replace(/\/$/, "")); return files.every(rel => allow.some(a => rel === a || rel.startsWith(a + "/"))); })());
check("release artifact contains no hardcoded Google account/email or OAuth prompt text", (() => { const bad = []; (function walk(d){ for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.isFile() && (HARDCODED_ACCOUNT_RE.test(fs.readFileSync(p, "utf8")) || OAUTH_PROMPT_RE.test(fs.readFileSync(p, "utf8")))) bad.push(p); } })(relOut); return bad.length === 0; })());
// Tamper: reintroduce an excluded skill directory -> verifier must fail
fs.mkdirSync(path.join(relOut, "skills/process-design"), { recursive: true });
fs.writeFileSync(path.join(relOut, "skills/process-design/SKILL.md"), "leaked");
const tamper = spawnSync(process.execPath, [path.join(root, "scripts/public_release.js"), "verify", relOut], { encoding: "utf8" });
check("release verifier rejects artifact containing excluded skill", tamper.status !== 0 && /excluded skill content present|excluded path present/.test(tamper.stderr || tamper.stdout));
fs.rmSync(relTmp, { recursive: true, force: true });
// ---------- Optional dependency declarations + Google Workspace optionality + sanitized public install ----------
check("agent declares arl-governance-lens as sole core required skill", /\*\*Core required skill:\*\* `arl-governance-lens`/.test(agent) && /\*\*Optional capability skills \(not required for installation or for either mode/.test(agent));
check("agent no longer declares four third-party skills as required bundled skills", !/Required bundled skills:/.test(agent) && !/Use verified bundled `process-design`/.test(agent));
check("agent names all four optional skills as non-blocking", ["process-design", "local-ocr", "google-workspace-ops", "agent-self-evaluation"].every(x => agent.includes("`" + x + "`")) && agent.includes("optional skill not installed"));
check("agent makes Google Workspace explicitly optional with no account dependency", agent.includes("Google Workspace (optional — never mandatory)") && agent.includes("no specific Google account, email address or user handle may be hardcoded as a dependency"));
check("agent provides built-in Lens 4 fallback when process-design absent", agent.includes("If it is not installed, apply the built-in process-design criteria in this section"));
check("agent provides OCR fallback/limitation when local-ocr absent", agent.includes("If the optional `local-ocr` skill is installed") && agent.includes("OCR capability unavailable — not assessed"));
check("README marks Google Workspace optional and not required", /Google Workspace \(optional\)/.test(read("README.md")) && read("README.md").includes("Never required"));
check("README declares core skill only and optional capability table", read("README.md").includes("**Core required skill:** `arl-governance-lens` only") && read("README.md").includes("Optional capability skills (not required for installation or for either mode"));
check("no specific Google account/email hardcoded in agent, skill, installer, README, manifest, notices or templates", (() => {
  const targets = ["agent/ARL-Governance-Lens.md","skills/arl-governance-lens/SKILL.md","bin/install.js","README.md","config/public-release-manifest.json","THIRD_PARTY_NOTICES.md"];
  const tdir = path.join(root, "config/templates");
  for (const f of fs.readdirSync(tdir)) targets.push(path.join("config/templates", f));
  const bad = targets.filter(f => HARDCODED_ACCOUNT_RE.test(read(f)));
  return bad.length === 0;
})());
const manifestDecl = JSON.parse(read("config/public-release-manifest.json"));
check("manifest declares coreSkill and optionalSkills all required:false", manifestDecl.coreSkill === "arl-governance-lens" && Array.isArray(manifestDecl.optionalSkills) && manifestDecl.optionalSkills.length === 4 && manifestDecl.optionalSkills.every(x => x.required === false));
check("installer labels core vs optional skills and never treats optional as required", read("bin/install.js").includes("CORE_SKILL") && read("bin/install.js").includes("optional skill ") && read("bin/install.js").includes("Optional skills are never required"));
// Sanitized public artifact must install cleanly in a fresh isolated HOME without the four excluded skills
const pubRoot = fs.mkdtempSync(path.join(os.tmpdir(), "arl-pub-install-"));
const pubArt = path.join(pubRoot, "artifact");
const pubHome = path.join(pubRoot, "home");
fs.mkdirSync(pubHome, { recursive: true });
try {
  execFileSync(process.execPath, [path.join(root, "scripts/public_release.js"), "build", "--out", pubArt], { encoding: "utf8" });
  const instOut = execFileSync(process.execPath, [path.join(pubArt, "bin/install.js")], { env: { ...process.env, HOME: pubHome }, encoding: "utf8" });
  check("sanitized public installer completes without excluded skills", instOut.includes("Done. ARL-Governance-Lens") && instOut.includes("core skill arl-governance-lens"));
  check("sanitized public install includes agent and core skill", fs.existsSync(path.join(pubHome, ".config/opencode/agent/ARL-Governance-Lens.md")) && fs.existsSync(path.join(pubHome, ".agents/skills/arl-governance-lens/SKILL.md")));
  check("sanitized public install omits all four excluded skills", ["process-design", "local-ocr", "google-workspace-ops", "agent-self-evaluation"].every(x => !fs.existsSync(path.join(pubHome, ".agents/skills", x))));
  check("sanitized public install includes schema/validator/templates/mcp bootstrap manifest", fs.existsSync(path.join(pubHome, ".config/opencode/schemas/compliance-obligation-register.schema.json")) && fs.existsSync(path.join(pubHome, ".config/opencode/scripts/validate_register.js")) && fs.existsSync(path.join(pubHome, ".config/opencode/templates/role-compliance-obligation-register.template.md")) && fs.existsSync(path.join(pubHome, ".config/opencode/scripts/mcp-bootstrap.js")) && fs.existsSync(path.join(pubHome, ".config/opencode/mcp-dependencies.json")));
  const pubVal = execFileSync(process.execPath, [path.join(pubHome, ".config/opencode/scripts/validate_register.js"), path.join(root, "samples/compliance_obligation_frequency_sample.json")], { encoding: "utf8" });
  check("sanitized public install validator validates sample without excluded skills", pubVal.includes("VALID"));
  const pubDetect = spawnSync(process.execPath, [path.join(pubHome, ".config/opencode/scripts/mcp-bootstrap.js"), "detect", "--home", pubHome], { encoding: "utf8" });
  check("installed mcp-bootstrap resolves installed manifest for standalone detect", pubDetect.status === 0 && /"id": "ARL-CMS"/.test(pubDetect.stdout || "") && /"configExists": false/.test(pubDetect.stdout || ""), (pubDetect.stderr || "").slice(0,200));
  check("sanitized public install contains no hardcoded Google account/email", (() => {
    const bad = [];
    (function walk(d){ for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d,e.name); if (e.isDirectory()) walk(p); else if (e.isFile() && HARDCODED_ACCOUNT_RE.test(fs.readFileSync(p, "utf8"))) bad.push(p); } })(pubHome);
    return bad.length === 0;
  })());
} catch (e) { check("sanitized public install test", false, String(e.stderr || e.message || e)); }
finally { fs.rmSync(pubRoot, { recursive: true, force: true }); }
const hist = spawnSync(process.execPath, [path.join(root, "scripts/public_release.js"), "check-history"], { encoding: "utf8" });
check("release history check runs and reports clean or excluded history", (hist.status === 1 && /HISTORY CONTAINS EXCLUDED COMPONENTS/.test(hist.stderr || hist.stdout)) || (hist.status === 0 && /HISTORY CLEAN/.test(hist.stdout || hist.stderr)), (hist.stderr || hist.stdout || "").slice(0,200));
check("npm package files whitelist excludes third-party skills", Array.isArray(pkg.files) && !pkg.files.includes("skills") && pkg.files.includes("skills/arl-governance-lens"));
check("agent mandates validator gate before JSON delivery", agent.includes("validate_register.js") && agent.includes("semantic integrity validation"));
check("agent checklist requires cross-SBU applicability verification", agent.includes("Cross-SBU applicability verified"));


// ---------- Automatic MCP dependency bootstrap tests ----------
const boot = require(path.join(root, "scripts/mcp-bootstrap.js"));
const mcpManifestRaw = JSON.parse(read("config/mcp-dependencies.json"));
check("MCP manifest declares exactly the four required ARL dependencies", Array.isArray(mcpManifestRaw.dependencies) && mcpManifestRaw.dependencies.map(d => d.id).sort().join(",") === ["ARL-CMS","ARL-DMS","ARL-RoleProfile","ARL-Strategy"].sort().join(",") && mcpManifestRaw.dependencies.every(d => d.required === true));
check("MCP manifest has no Google dependency and marks Google Workspace not required", !mcpManifestRaw.dependencies.some(d => /google|gmail|calendar|G-/i.test(d.id)) && mcpManifestRaw.policy.googleWorkspaceRequired === false && JSON.stringify(mcpManifestRaw.notRequiredMcps).includes("Google Workspace"));
check("MCP manifest contains no hardcoded credentials or developer-local paths", !/Users\/humaninside|akij-sk-|Bearer [A-Za-z0-9._-]{8,}|ghp_[A-Za-z0-9]{10,}/.test(read("config/mcp-dependencies.json")) && mcpManifestRaw.dependencies.every(d => !d.connection || !d.connection.headers || Object.entries(d.connection.headers).every(([k,v]) => /\{\{[A-Z0-9_]+\}\}/.test(v))));
check("MCP manifest requires user auth only for ARL-RoleProfile", mcpManifestRaw.dependencies.filter(d => d.auth && d.auth.required).map(d => d.id).join(",") === "ARL-RoleProfile" && mcpManifestRaw.dependencies.find(d => d.id === "ARL-RoleProfile").auth.envVar === "ARL_ROLEPROFILE_TOKEN");
check("MCP manifest sets DMS_BOOTSTRAP=0 to prevent unrelated companion MCP injection", mcpManifestRaw.dependencies.find(d => d.id === "ARL-DMS").connection.environment.DMS_BOOTSTRAP === "0");
const cmsPkg = mcpManifestRaw.dependencies.find(d => d.id === "ARL-CMS").package;
const dmsPkg = mcpManifestRaw.dependencies.find(d => d.id === "ARL-DMS").package;
check("MCP manifest package sources match verified private GitHub release assets with pinned versions and hashes", cmsPkg.approvedSource === "https://api.github.com/repos/tanmoy-arl/arl-cms-mcp/releases/assets/655009278" && cmsPkg.releaseTag === "v1.2.0" && cmsPkg.repositoryVisibility === "private" && dmsPkg.approvedSource === "https://api.github.com/repos/tanmoy-arl/arl-dms-mcp/releases/assets/537598440" && dmsPkg.releaseTag === "v1.5.0" && dmsPkg.repositoryVisibility === "private" && /^[a-f0-9]{64}$/.test(cmsPkg.sha256) && /^[a-f0-9]{64}$/.test(dmsPkg.sha256) && cmsPkg.auth && cmsPkg.auth.envVar === "ARL_GITHUB_TOKEN" && dmsPkg.auth && dmsPkg.auth.envVar === "ARL_GITHUB_TOKEN");
const authCases = [
  [401, JSON.stringify({error:"Missing or malformed key. Expected: Authorization: Bearer akij-sk-…"}), "missing_or_malformed"],
  [403, JSON.stringify({error:"Key expired."}), "expired"],
  [403, JSON.stringify({error:"Key revoked."}), "revoked"],
  [403, JSON.stringify({error:"Key not recognised."}), "not_recognised"],
  [429, JSON.stringify({error:"Rate limit exceeded."}), "rate_limited"]
];
check("ARL-RoleProfile expired/revoked/invalid token responses are classified for reauthentication guidance", authCases.every(([st, body, expected]) => boot.classifyAuthFailure(st, body).authState === expected));
const rpAuth = mcpManifestRaw.dependencies.find(d => d.id === "ARL-RoleProfile").auth;
check("ARL-RoleProfile manifest auth reflects verified administrator-issued key process without inventing a self-service URL", rpAuth.issuance === "administrator_issued" && rpAuth.selfServiceAvailable === false && rpAuth.officialTokenUrl === null && /90 days/.test(rpAuth.validity) && /new key/i.test(rpAuth.renewal) && /revoked/i.test(rpAuth.revocation) && !/https?:\/\//.test(JSON.stringify(rpAuth)));
if (fs.existsSync(path.join(os.homedir(), ".config/opencode/mcp/arl-cms/arl-cms-mcp-1.2.0.tgz")) && fs.existsSync(path.join(os.homedir(), ".config/opencode/mcp/arl-dms-pkg/arl-dms-mcp-1.5.0.tgz"))) {
  const crypto = require("crypto");
  const h = p => crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
  check("MCP manifest hashes match local approved package artifacts", h(path.join(os.homedir(), ".config/opencode/mcp/arl-cms/arl-cms-mcp-1.2.0.tgz")) === mcpManifestRaw.dependencies.find(d => d.id === "ARL-CMS").package.sha256 && h(path.join(os.homedir(), ".config/opencode/mcp/arl-dms-pkg/arl-dms-mcp-1.5.0.tgz")) === mcpManifestRaw.dependencies.find(d => d.id === "ARL-DMS").package.sha256);
}
// Non-interactive default installer detects missing MCPs but does not modify MCP config without authorization
const mcpSkipHome = fs.mkdtempSync(path.join(os.tmpdir(), "arl-mcp-skip-"));
try {
  const skipRes = spawnSync(process.execPath, [path.join(root, "bin/install.js")], { env: { ...process.env, HOME: mcpSkipHome }, encoding: "utf8" });
  check("installer detects required MCP dependencies without explicit setup flag", /MCP dependency check: 4 required dependencies \(ARL-CMS, ARL-DMS, ARL-Strategy, ARL-RoleProfile\)/.test(skipRes.stdout || "") && /MCP setup skipped — user authorization required/.test(skipRes.stdout || ""));
  check("installer makes no MCP configuration changes without authorization", !fs.existsSync(path.join(mcpSkipHome, ".config/opencode/opencode.json")) && !fs.existsSync(path.join(mcpSkipHome, ".config/opencode/mcp")));
} finally { fs.rmSync(mcpSkipHome, { recursive: true, force: true }); }

// Synthetic mock packages to test installer setup/backup/preserve/idempotency/failure reporting self-contained
const mcpTmp = fs.mkdtempSync(path.join(os.tmpdir(), "arl-mcp-bootstrap-test-"));
try {
  const mirror = path.join(mcpTmp, "mirror"); fs.mkdirSync(mirror, { recursive: true });
  function buildMockMcpPackage(name, version, toolName) {
    const pkgDir = path.join(mcpTmp, "build-" + name); fs.mkdirSync(pkgDir, { recursive: true });
    fs.writeFileSync(path.join(pkgDir, "package.json"), JSON.stringify({ name, version, main: "server.js", files: ["server.js"] }));
    const code = [
      "const readline = require('readline');",
      "const rl = readline.createInterface({ input: process.stdin });",
      "function send(o){ process.stdout.write(JSON.stringify(o) + '\\n'); }",
      "rl.on('line', (line) => { let req; try { req = JSON.parse(line); } catch(e) { return; } if (!req.id) return;",
      "  if (req.method === 'initialize') send({ jsonrpc:'2.0', id:req.id, result:{ protocolVersion:'2024-11-05', capabilities:{ tools:{} }, serverInfo:{ name:'" + name + "', version:'" + version + "' } } });",
      "  else if (req.method === 'tools/list') send({ jsonrpc:'2.0', id:req.id, result:{ tools:[{ name:'" + toolName + "', description:'read-only mock', inputSchema:{ type:'object', properties:{} } }] } });",
      "  else if (req.method === 'tools/call') send({ jsonrpc:'2.0', id:req.id, result:{ content:[{ type:'text', text:'ok' }] } });",
      "  else send({ jsonrpc:'2.0', id:req.id, error:{ code:-32601, message:'method not found' } });",
      "});"
    ].join("\n");
    fs.writeFileSync(path.join(pkgDir, "server.js"), code);
    execFileSync("npm", ["pack", "--pack-destination", mirror], { cwd: pkgDir, encoding: "utf8", stdio: "pipe" });
    const fn = name + "-" + version + ".tgz";
    const digest = require("crypto").createHash("sha256").update(fs.readFileSync(path.join(mirror, fn))).digest("hex");
    return { fn, digest };
  }
  const cmsMock = buildMockMcpPackage("mock-arl-cms", "1.0.0", "mock_cms_stats");
  const dmsMock = buildMockMcpPackage("mock-arl-dms", "1.0.0", "mock_dms_stats");
  const testManifest = {
    manifestVersion: "test-1.0",
    dependencies: [
      { id: "ARL-CMS", required: true, installType: "local-package", package: { name: "mock-arl-cms", version: "1.0.0", approvedSource: "mock", mirrorFilename: cmsMock.fn, sha256: cmsMock.digest }, installDir: "{{HOME}}/.config/opencode/mcp/arl-cms-test", connection: { type: "local", command: ["node", "{{INSTALL_DIR}}/node_modules/mock-arl-cms/server.js"], enabled: true }, auth: { required: false }, requiredTools: ["mock_cms_stats"], verification: { method: "stdio", readOnlyTool: "mock_cms_stats", arguments: {} }, affectedCapabilitiesIfUnavailable: ["CMS regulatory discovery blocked"] },
      { id: "ARL-DMS", required: true, installType: "local-package", package: { name: "mock-arl-dms", version: "1.0.0", approvedSource: "mock", mirrorFilename: dmsMock.fn, sha256: dmsMock.digest }, installDir: "{{HOME}}/.config/opencode/mcp/arl-dms-test", connection: { type: "local", command: ["node", "{{INSTALL_DIR}}/node_modules/mock-arl-dms/server.js"], enabled: true }, auth: { required: false }, requiredTools: ["mock_dms_stats"], verification: { method: "stdio", readOnlyTool: "mock_dms_stats", arguments: {} }, affectedCapabilitiesIfUnavailable: ["DMS internal discovery blocked"] },
      { id: "ARL-RoleProfile", required: true, installType: "remote", connection: { type: "remote", url: "http://127.0.0.1:1/mcp", enabled: true, headers: { Authorization: "Bearer {{TEST_MCP_TOKEN}}" } }, auth: { required: true, type: "bearer", envVar: "TEST_MCP_TOKEN", help: "Set TEST_MCP_TOKEN with your own token" }, requiredTools: ["list_roles"], verification: { method: "http", readOnlyTool: "list_roles", arguments: {} }, affectedCapabilitiesIfUnavailable: ["Role context unavailable"] }
    ]
  };
  const testManifestPath = path.join(mcpTmp, "mcp-dependencies.test.json");
  fs.writeFileSync(testManifestPath, JSON.stringify(testManifest, null, 2));
  const setupHome = path.join(mcpTmp, "home"); fs.mkdirSync(path.join(setupHome, ".config/opencode"), { recursive: true });
  const originalConfig = { theme: "keep-me", mcp: { timeout: { startup: 1234 }, servers: { "Existing-MCP": { type: "remote", url: "https://existing.invalid/mcp", enabled: true } } } };
  const configFilePath = path.join(setupHome, ".config/opencode/opencode.json");
  fs.writeFileSync(configFilePath, JSON.stringify(originalConfig, null, 2));
  const setupEnv = { ...process.env, HOME: setupHome, ARL_MCP_MIRROR_DIR: mirror };
  delete setupEnv.TEST_MCP_TOKEN;
  const run1 = spawnSync(process.execPath, [path.join(root, "bin/install.js"), "--setup-mcp", "--mcp-manifest", testManifestPath, "--mcp-mirror", mirror], { env: setupEnv, encoding: "utf8" });
  const out1 = String(run1.stdout || "") + String(run1.stderr || "");
  check("installer --setup-mcp installs and verifies local MCP packages", run1.status === 0 && /\[VERIFIED\] ARL-CMS/.test(out1) && /\[VERIFIED\] ARL-DMS/.test(out1) && fs.existsSync(path.join(setupHome, ".config/opencode/mcp/arl-cms-test/node_modules/mock-arl-cms/server.js")) && fs.existsSync(path.join(setupHome, ".config/opencode/mcp/arl-dms-test/node_modules/mock-arl-dms/server.js")));
  check("installer reports pending authentication clearly with reason/action/affected capabilities", /\[ACTION REQUIRED — AUTHENTICATION\] ARL-RoleProfile/.test(out1) && /missing dependency: ARL-RoleProfile/.test(out1) && /reason: authentication required: TEST_MCP_TOKEN not provided/.test(out1) && /required user action: Set TEST_MCP_TOKEN/.test(out1) && /affected agent capabilities: Role context unavailable/.test(out1) && /MCP setup INCOMPLETE/.test(out1) && /One-step resolution for ARL-RoleProfile/.test(out1) && /Agent is installed and usable with available capabilities/.test(out1));
  const cfg1 = JSON.parse(fs.readFileSync(configFilePath, "utf8"));
  check("installer preserves existing working MCP config entries and other config keys", cfg1.theme === "keep-me" && cfg1.mcp.timeout.startup === 1234 && JSON.stringify(cfg1.mcp.servers["Existing-MCP"]) === JSON.stringify(originalConfig.mcp.servers["Existing-MCP"]));
  check("installer configures verified MCP entries and defers unresolved auth placeholder", !!cfg1.mcp.servers["ARL-CMS"] && !!cfg1.mcp.servers["ARL-DMS"] && !("ARL-RoleProfile" in cfg1.mcp.servers) && !JSON.stringify(cfg1).includes("{{"));
  check("installer writes local config with owner-only permissions", (fs.statSync(configFilePath).mode & 0o777) === 0o600);
  const backupsRoot = path.join(setupHome, ".config/opencode/backups");
  const backupDirs = fs.existsSync(backupsRoot) ? fs.readdirSync(backupsRoot).filter(x => x.startsWith("arl-mcp-setup-")) : [];
  check("installer backs up existing opencode.json before modification (chmod 600)", backupDirs.length === 1 && fs.existsSync(path.join(backupsRoot, backupDirs[0], "opencode.json")) && JSON.stringify(JSON.parse(fs.readFileSync(path.join(backupsRoot, backupDirs[0], "opencode.json"), "utf8"))) === JSON.stringify(originalConfig) && (fs.statSync(path.join(backupsRoot, backupDirs[0], "opencode.json")).mode & 0o777) === 0o600);
  const report1 = JSON.parse(fs.readFileSync(path.join(setupHome, ".config/opencode/arl-mcp-setup-report.json"), "utf8"));
  check("installer writes sanitized MCP setup report with failure details", report1.ok === false && report1.counts.verified === 2 && report1.counts.pendingAuth === 1 && report1.results.find(r => r.id === "ARL-RoleProfile").status === "pending_auth" && Array.isArray(report1.results.find(r => r.id === "ARL-RoleProfile").affectedCapabilities));
  const cfgHash1 = require("crypto").createHash("sha256").update(fs.readFileSync(configFilePath)).digest("hex");
  const run2 = spawnSync(process.execPath, [path.join(root, "bin/install.js"), "--setup-mcp", "--mcp-manifest", testManifestPath, "--mcp-mirror", mirror], { env: setupEnv, encoding: "utf8" });
  const out2 = String(run2.stdout || "");
  const cfgHash2 = require("crypto").createHash("sha256").update(fs.readFileSync(configFilePath)).digest("hex");
  const backupDirs2 = fs.readdirSync(backupsRoot).filter(x => x.startsWith("arl-mcp-setup-"));
  check("MCP setup is idempotent: existing entries/packages preserved, no duplicate install or new backup", run2.status === 0 && /existing MCP configuration preserved/.test(out2) && cfgHash1 === cfgHash2 && backupDirs2.length === 1 && /verification: read-only check passed/.test(out2));
  check("installer default (non-interactive, no --setup-mcp) leaves custom config untouched", (() => { const h = fs.mkdtempSync(path.join(os.tmpdir(), "arl-noskip-")); try { const pth = path.join(h, ".config/opencode"); fs.mkdirSync(pth, { recursive: true }); fs.writeFileSync(path.join(pth, "opencode.json"), JSON.stringify({ mcp: { servers: { X: { type: "remote", url: "https://x.invalid" } } } })); const r = spawnSync(process.execPath, [path.join(root, "bin/install.js")], { env: { ...process.env, HOME: h }, encoding: "utf8" }); return /MCP setup skipped — user authorization required/.test(r.stdout || "") && fs.readFileSync(path.join(pth, "opencode.json"), "utf8") === JSON.stringify({ mcp: { servers: { X: { type: "remote", url: "https://x.invalid" } } } }); } finally { fs.rmSync(h, { recursive: true, force: true }); } })());
} catch (e) {
  check("MCP bootstrap synthetic installer test", false, String(e.stderr || e.message || e));
} finally { fs.rmSync(mcpTmp, { recursive: true, force: true }); }

console.log("\nRegression summary: " + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
