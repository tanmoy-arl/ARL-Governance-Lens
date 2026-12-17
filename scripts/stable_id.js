#!/usr/bin/env node
"use strict";
/* Deterministic stable ID helper for ARL Governance Lens v3.
 * Usage:
 *   node scripts/stable_id.js obligation "entity|sbu|function|sourceId|clause|obligation-key"
 *   node scripts/stable_id.js frequency "<obligationId>|frequencyType|sourceWording|sourceRef"
 *   node scripts/stable_id.js relationship "<obligationId>|roleId|responsibilityClass>"
 */
const crypto = require("crypto");
const [kind, key] = process.argv.slice(2);
if (!kind || !key) { console.error("Usage: node stable_id.js obligation|frequency|relationship <normalized-key>"); process.exit(2); }
const prefixes = { obligation: "OBL-", frequency: "FR-", relationship: "ROR-" };
if (!prefixes[kind]) { console.error("Unknown kind: " + kind); process.exit(2); }
const normalized = key.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
const hash = crypto.createHash("sha256").update(normalized, "utf8").digest("hex").slice(0, 12).toUpperCase();
console.log(prefixes[kind] + hash);
