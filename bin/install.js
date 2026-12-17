#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const os = require("os");

const VERSION = "3.3.0";
const root = path.resolve(__dirname, "..");
const home = os.homedir();
const args = process.argv.slice(2);
const force = args.includes("--force");
const skillsOnly = args.includes("--skills-only");
const agentOnly = args.includes("--agent-only");
const dryRun = args.includes("--dry-run");
const overwriteRegistry = args.includes("--overwrite-registry");
const setupMcpFlag = args.includes("--setup-mcp");
const verifyMcpFlag = args.includes("--verify-mcp");
const noMcpFlag = args.includes("--no-mcp");
function argValue(flag) { const i = args.indexOf(flag); return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : null; }
const mcpManifestPath = argValue("--mcp-manifest");
const mcpMirrorDir = argValue("--mcp-mirror") || process.env.ARL_MCP_MIRROR_DIR || null;
const timestamp = new Date().toISOString().replace(/[:.]/g, "-");

if (args.includes("--version") || args.includes("-v")) {
  console.log("arl-governance-lens " + VERSION);
  process.exit(0);
}

const opencodeDir = path.join(home, ".config", "opencode");
const agentDest = path.join(opencodeDir, "agent", "ARL-Governance-Lens.md");
const registryDest = path.join(opencodeDir, "system-docs-registry.md");
const roleTemplateDest = path.join(opencodeDir, "role-obligation-register.template.csv");
const templatesDir = path.join(opencodeDir, "templates");
const skillsRoot = path.join(home, ".agents", "skills");
const bundledSkillsRoot = path.join(root, "skills");
const backupRoot = path.join(opencodeDir, "backups", "arl-governance-lens-" + timestamp);

function backupExisting(dest, label) {
  if (!fs.existsSync(dest)) return;
  const rel = path.relative(opencodeDir, dest).replace(/[\\/]/g, "__");
  const bkp = path.join(backupRoot, rel);
  if (dryRun) {
    console.log("[dry-run] would backup " + label + ": " + dest + " -> " + bkp);
    return;
  }
  fs.mkdirSync(path.dirname(bkp), { recursive: true });
  if (fs.statSync(dest).isDirectory()) {
    fs.cpSync(dest, bkp, { recursive: true });
  } else {
    fs.copyFileSync(dest, bkp);
  }
  console.log("backed up " + label + ": " + bkp);
}

function copyFile(src, dest, label) {
  if (fs.existsSync(dest) && !force) {
    console.log("skip (already exists): " + dest + "  [use --force to overwrite; backup is created automatically]");
    return false;
  }
  if (fs.existsSync(dest)) backupExisting(dest, label);
  if (dryRun) {
    console.log("[dry-run] would install " + label + ": " + dest);
    return true;
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
  console.log("installed " + label + ": " + dest);
  return true;
}

function copyDir(src, dest, label) {
  if (fs.existsSync(dest) && !force) {
    console.log("skip (already exists): " + dest + "  [use --force to overwrite; backup is created automatically]");
    return false;
  }
  if (fs.existsSync(dest)) backupExisting(dest, label);
  if (dryRun) {
    console.log("[dry-run] would install " + label + ": " + dest);
    return true;
  }
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.name === ".DS_Store") continue;
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(s, d, label);
    else fs.copyFileSync(s, d);
  }
  console.log("installed " + label + ": " + dest);
  return true;
}


function preflight() {
  const { spawnSync } = require("child_process");
  const checks = [
    ["tesseract", ["tesseract", "--version"], "OCR engine"],
    ["pdftoppm", ["pdftoppm", "-v"], "PDF page renderer (poppler)"],
    ["pdftotext", ["pdftotext", "-v"], "PDF text extractor (poppler)"],
    ["python3", ["python3", "--version"], "Python for extraction"],
    ["openpyxl", ["python3", "-c", "import openpyxl"], "Python openpyxl for XLSX"]
  ];
  const missing = [];
  for (const [name, cmd, label] of checks) {
    try {
      const r = spawnSync(cmd[0], cmd.slice(1), { stdio: "ignore", timeout: 5000 });
      if (r.status !== 0) missing.push(name + " (" + label + ")");
    } catch (e) { missing.push(name + " (" + label + ")"); }
  }
  if (missing.length) {
    console.log("PREFLIGHT WARNING — optional extraction dependencies unavailable: " + missing.join("; "));
    console.log("Agent will report blocked extraction capabilities if they are required; install them for full functionality.");
  } else {
    console.log("Preflight OK — OCR/PDF/XLSX dependencies available.");
  }
}
preflight();

console.log("ARL-Governance-Lens installer v" + VERSION + (dryRun ? " (dry-run)" : ""));

if (!skillsOnly) {
  copyFile(path.join(root, "agent", "ARL-Governance-Lens.md"), agentDest, "agent");
  if (fs.existsSync(registryDest) && !overwriteRegistry) {
    console.log("preserve existing registry: " + registryDest + "  [use --overwrite-registry only if you intend to replace it]");
  } else {
    copyFile(
      path.join(root, "config", "system-docs-registry.template.md"),
      registryDest,
      "registry template"
    );
  }
  copyFile(
    path.join(root, "config", "role-obligation-register.template.csv"),
    roleTemplateDest,
    "role-obligation CSV template"
  );
  const strategyScript = path.join(root, "scripts", "extract_strategy_html.js");
  if (fs.existsSync(strategyScript)) {
    copyFile(strategyScript, path.join(opencodeDir, "scripts", "extract_strategy_html.js"), "strategy HTML extractor");
  }
  const validatorScript = path.join(root, "scripts", "validate_register.js");
  if (fs.existsSync(validatorScript)) {
    copyFile(validatorScript, path.join(opencodeDir, "scripts", "validate_register.js"), "compliance register validator");
  }
  const stableIdScript = path.join(root, "scripts", "stable_id.js");
  if (fs.existsSync(stableIdScript)) {
    copyFile(stableIdScript, path.join(opencodeDir, "scripts", "stable_id.js"), "stable ID helper");
  }
  const mcpBootstrapScript = path.join(root, "scripts", "mcp-bootstrap.js");
  if (fs.existsSync(mcpBootstrapScript)) {
    copyFile(mcpBootstrapScript, path.join(opencodeDir, "scripts", "mcp-bootstrap.js"), "MCP dependency bootstrap");
  }
  const mcpManifestSrc = path.join(root, "config", "mcp-dependencies.json");
  if (fs.existsSync(mcpManifestSrc)) {
    copyFile(mcpManifestSrc, path.join(opencodeDir, "mcp-dependencies.json"), "MCP dependency manifest");
  }
  // Safely archive obsolete active v2 task-schedule templates (out of final scope)
  for (const obs of ["compliance-task-schedule.template.md", "compliance-task-schedule.template.csv"]) {
    const p = path.join(templatesDir, obs);
    if (fs.existsSync(p)) {
      backupExisting(p, "obsolete " + obs);
      if (!dryRun) { fs.unlinkSync(p); console.log("archived/removed obsolete template: " + p); }
    }
  }
  const schemasSrc = path.join(root, "config", "schemas");
  if (fs.existsSync(schemasSrc)) {
    const schemasDest = path.join(opencodeDir, "schemas");
    fs.mkdirSync(schemasDest, { recursive: true });
    for (const f of fs.readdirSync(schemasSrc)) {
      copyFile(path.join(schemasSrc, f), path.join(schemasDest, f), "schema " + f);
    }
  }
  const strategyTemplateSrc = path.join(root, "config", "strategy-sources.template.json");
  if (fs.existsSync(strategyTemplateSrc)) {
    const strategyDest = path.join(opencodeDir, "strategy-sources.json");
    const strategyTemplateDest = path.join(opencodeDir, "strategy-sources.template.json");
    copyFile(strategyTemplateSrc, strategyTemplateDest, "strategy-sources template");
    if (!fs.existsSync(strategyDest) && !overwriteRegistry) {
      copyFile(strategyTemplateSrc, strategyDest, "strategy-sources local config template");
    } else {
      console.log("preserve existing local strategy source configuration: " + strategyDest);
    }
  }

  const templatesSrc = path.join(root, "config", "templates");
  if (fs.existsSync(templatesSrc)) {
    fs.mkdirSync(templatesDir, { recursive: true });
    for (const f of fs.readdirSync(templatesSrc)) {
      copyFile(path.join(templatesSrc, f), path.join(templatesDir, f), "template " + f);
    }
  }
}

// Core skill is required; the other bundled skills (present only in the private repo,
// excluded from the sanitized public artifact) are optional enhancements, never mandatory.
const CORE_SKILL = "arl-governance-lens";
const OPTIONAL_SKILLS = ["process-design", "google-workspace-ops", "agent-self-evaluation", "local-ocr"];
let coreSkillInstalled = false;
if (!agentOnly) {
  if (fs.existsSync(bundledSkillsRoot)) {
    const skillDirs = fs
      .readdirSync(bundledSkillsRoot, { withFileTypes: true })
      .filter((d) => d.isDirectory());
    for (const d of skillDirs) {
      const isCore = d.name === CORE_SKILL;
      const label = (isCore ? "core skill " : (OPTIONAL_SKILLS.includes(d.name) ? "optional skill " : "skill ")) + d.name;
      const dest = path.join(skillsRoot, d.name);
      const changed = copyDir(path.join(bundledSkillsRoot, d.name), dest, label);
      if (isCore && (dryRun ? changed : fs.existsSync(path.join(dest, "SKILL.md")))) coreSkillInstalled = true;
    }
  } else {
    console.log("No bundled skills directory found at " + bundledSkillsRoot);
  }
  if (!coreSkillInstalled) {
    console.error("ERROR — core skill " + CORE_SKILL + " was not installed; cannot complete installation.");
    process.exit(1);
  }
  console.log("Core skill installed: " + CORE_SKILL + " (both modes run with this skill alone). Optional skills are never required.");
}

console.log("Bundled skills target: " + skillsRoot);
if (fs.existsSync(backupRoot)) console.log("Backup directory: " + backupRoot);

// ---------------------------------------------------------------------------
// Automatic MCP dependency bootstrap (after agent/skills/config templates are installed)
// ---------------------------------------------------------------------------
(async function finishWithMcpBootstrap() {
  let mcpExitIncomplete = false;
  if (skillsOnly || agentOnly || noMcpFlag) {
    if (!skillsOnly && !agentOnly && noMcpFlag) console.log("\nMCP setup skipped (--no-mcp). Required MCP dependencies will remain unconfigured.");
  } else {
    try {
      const boot = require(path.join(root, "scripts", "mcp-bootstrap.js"));
      const { manifest } = boot.loadManifest(mcpManifestPath || undefined);
      const configPath = boot.configPathFor(home);
      const plan = boot.detectStatuses({ home, manifest, configPath });
      if (plan.configError) {
        console.error("\nMCP dependency check failed: " + plan.configError);
        mcpExitIncomplete = true;
      } else {
        const missing = plan.rows.filter(r => r.needs !== "verify-only");
        console.log("\nMCP dependency check: " + plan.rows.length + " required dependencies (" + plan.rows.map(r => r.id).join(", ") + ")");
        if (dryRun) {
          console.log("[dry-run] MCP setup plan (no changes made):");
          for (const r of plan.rows) console.log("  - " + r.id + ": " + (r.needs === "verify-only" ? "configured — would run read-only verification" : r.needs));
          console.log("[dry-run] re-run without --dry-run (interactive) or with --setup-mcp to authorize this one-time MCP setup.");
        } else if (verifyMcpFlag) {
          const report = await boot.setupMcp({ home, manifestPath: mcpManifestPath || undefined, configPath, verifyOnly: true });
          console.log(boot.formatReport(report));
          if (!report.ok) mcpExitIncomplete = true;
        } else if (setupMcpFlag) {
          const report = await boot.setupMcp({ home, manifestPath: mcpManifestPath || undefined, configPath, mirrorDir: mcpMirrorDir, interactive: false });
          console.log(boot.formatReport(report));
          if (!report.ok) {
            mcpExitIncomplete = true;
            const unresolved = (report.results || []).filter(r => r.required && r.status !== "verified");
            for (const r of unresolved) {
              console.log(`One-step resolution for ${r.id}: ${r.requiredUserAction || "resolve the item above and re-run installer --setup-mcp"}`);
            }
            console.log("Agent is installed and usable with available capabilities; missing MCP integrations do not block the agent.");
          }
        } else if (missing.length) {
          // No explicit flag: interactive first-run asks once for authorization; non-interactive reports what was skipped.
          let authorized = false;
          if (process.stdin.isTTY) {
            console.log("Missing or incomplete MCP dependencies: " + missing.map(r => r.id).join(", "));
            authorized = await boot.promptYesNo("Authorize one-time MCP dependency setup (backup config, preserve existing MCP entries, install/configure missing ARL MCPs, then run read-only verification)? [y/N] ");
          }
          if (authorized) {
            const report = await boot.setupMcp({ home, manifestPath: mcpManifestPath || undefined, configPath, mirrorDir: mcpMirrorDir, interactive: true });
            console.log(boot.formatReport(report));
            if (!report.ok) {
              mcpExitIncomplete = true;
              const unresolved = (report.results || []).filter(r => r.required && r.status !== "verified");
              for (const r of unresolved) console.log(`One-step resolution for ${r.id}: ${r.requiredUserAction || "resolve the item above and re-run installer --setup-mcp"}`);
              console.log("Agent is installed and usable with available capabilities; missing MCP integrations do not block the agent.");
            }
          } else {
            console.log("MCP setup skipped — user authorization required before configuration changes.");
            console.log("Missing/incomplete MCP dependencies: " + missing.map(r => r.id + " (" + r.needs + ")").join("; "));
            console.log("Re-run: node bin/install.js --setup-mcp" + (mcpMirrorDir ? " --mcp-mirror <approved-package-dir>" : ""));
            if (!process.stdin.isTTY) console.log("(Non-interactive environment: no MCP configuration was modified; run interactively or with --setup-mcp to authorize setup.)");
          }
        } else {
          console.log("All required MCP dependencies are already configured; existing entries preserved. Run installer --verify-mcp to run read-only connectivity checks.");
        }
      }
    } catch (e) {
      console.error("\nMCP dependency setup failed: " + (e && e.message ? e.message : e));
      mcpExitIncomplete = true;
    }
  }
  console.log("\nDone. ARL-Governance-Lens " + VERSION + (mcpExitIncomplete ? " (agent installed; some MCP integrations unavailable — agent continues with available capabilities)" : ""));
  if (!skillsOnly) {
    console.log("Next steps:");
    console.log("  1. Restart OpenCode so the agent and any newly configured MCP servers load.");
    console.log("  2. Select agent 'ARL-Governance-Lens' and give it a policy/SOP link/file (Mode 1) or role/scope (Mode 2).");
    console.log("  3. Templates are in ~/.config/opencode/templates/.");
    if (mcpExitIncomplete) console.log("  4. When convenient, apply the one-step resolution above and re-run: node bin/install.js --setup-mcp");
  }
})();
