#!/usr/bin/env node
"use strict";
/* ARL Governance Lens v3.0 compliance register validator.
 * Performs structural JSON Schema subset validation + semantic referential/frequency integrity validation.
 * Usage: node scripts/validate_register.js <register.json> [schema.json]
 * Default schema resolution works from repo (../config/schemas) and installed (~/.config/opencode/schemas).
 */
const fs = require("fs");
const path = require("path");
const os = require("os");

const args = process.argv.slice(2);
if (!args[0]) { console.error("Usage: node validate_register.js <register.json> [schema.json]"); process.exit(2); }
const schemaName = "compliance-obligation-register.schema.json";
function resolveSchemaPath() {
  if (args[1]) return path.resolve(args[1]);
  const candidates = [
    path.join(__dirname, "..", "schemas", schemaName),
    path.join(__dirname, "..", "config", "schemas", schemaName),
    path.join(os.homedir(), ".config", "opencode", "schemas", schemaName)
  ];
  for (const c of candidates) if (fs.existsSync(c)) return c;
  return null;
}
const schemaPath = resolveSchemaPath();
if (!schemaPath) {
  console.error("ERROR: schema not found in repo or installed locations: " + schemaName);
  process.exit(2);
}
let schema, data;
try { schema = JSON.parse(fs.readFileSync(schemaPath, "utf8")); } catch (e) { console.error("ERROR: invalid schema JSON: " + e.message); process.exit(2); }
try { data = JSON.parse(fs.readFileSync(args[0], "utf8")); } catch (e) { console.error("ERROR: invalid register JSON: " + e.message); process.exit(2); }

const errors = [];

// ---------- Structural validation (subset of JSON Schema) ----------
function typeOk(v, t) {
  const types = Array.isArray(t) ? t : [t];
  return types.some(x => {
    if (x === "null") return v === null;
    if (x === "array") return Array.isArray(v);
    if (x === "integer") return Number.isInteger(v);
    if (x === "number") return typeof v === "number" && Number.isFinite(v);
    if (x === "object") return v !== null && typeof v === "object" && !Array.isArray(v);
    return typeof v === x;
  });
}
function validate(v, s, p) {
  if (!s) return;
  if (s.const !== undefined && v !== s.const) errors.push(`${p}: expected const ${JSON.stringify(s.const)}`);
  if (s.enum && !s.enum.includes(v)) errors.push(`${p}: value ${JSON.stringify(v)} not in enum`);
  if (s.type && !typeOk(v, s.type)) { errors.push(`${p}: expected type ${JSON.stringify(s.type)}, got ${Array.isArray(v) ? "array" : v === null ? "null" : typeof v}`); return; }
  if (typeof v === "string") {
    if (s.minLength !== undefined && v.length < s.minLength) errors.push(`${p}: minLength ${s.minLength}`);
    if (s.pattern && !(new RegExp(s.pattern)).test(v)) errors.push(`${p}: pattern ${s.pattern} not matched`);
  }
  if (Array.isArray(v) && s.items) v.forEach((it, i) => validate(it, s.items, `${p}[${i}]`));
  if (v && typeof v === "object" && !Array.isArray(v)) {
    if (s.required) for (const k of s.required) if (!(k in v)) errors.push(`${p}: missing required property "${k}"`);
    if (s.properties) for (const [k, sub] of Object.entries(s.properties)) if (k in v) validate(v[k], sub, `${p}.${k}`);
    if (s.additionalProperties === false) for (const k of Object.keys(v)) if (!s.properties || !(k in s.properties)) errors.push(`${p}: additional property "${k}" not allowed`);
  }
}
validate(data, schema, "$");

// ---------- Semantic validation (only when top-level shape is usable) ----------
function isObj(x) { return x && typeof x === "object" && !Array.isArray(x); }
function arr(x) { return Array.isArray(x) ? x : []; }

if (isObj(data)) {
  const roles = arr(data.roles), obligations = arr(data.obligations), freq = arr(data.frequencyRecords), rels = arr(data.roleObligationRelationships), sources = arr(data.evidenceSources);

  const roleIds = new Set(), obligationIds = new Set(), frequencyIds = new Set(), relationshipIds = new Set(), sourceIds = new Set();
  function addUnique(set, id, label, p) {
    if (typeof id !== "string" || !id.trim()) { errors.push(`${p}: missing/empty ${label}`); return; }
    if (set.has(id)) errors.push(`${p}: duplicate ${label} "${id}"`);
    else set.add(id);
  }
  roles.forEach((r, i) => addUnique(roleIds, r && r.roleId, "roleId", `$.roles[${i}]`));
  obligations.forEach((o, i) => addUnique(obligationIds, o && o.obligationId, "obligationId", `$.obligations[${i}]`));
  freq.forEach((f, i) => addUnique(frequencyIds, f && f.frequencyRecordId, "frequencyRecordId", `$.frequencyRecords[${i}]`));
  rels.forEach((r, i) => addUnique(relationshipIds, r && r.relationshipId, "relationshipId", `$.roleObligationRelationships[${i}]`));
  sources.forEach((s, i) => addUnique(sourceIds, s && s.sourceId, "sourceId", `$.evidenceSources[${i}]`));

  function checkSourceRef(ref, p) {
    if (ref === null || ref === undefined || ref === "") return;
    if (typeof ref === "string") {
      if (/^SRC-[A-Z0-9-]+$/.test(ref) && !sourceIds.has(ref)) errors.push(`${p}: source reference "${ref}" does not match any evidenceSources.sourceId`);
    } else errors.push(`${p}: invalid source reference type`);
  }
  obligations.forEach((o, i) => {
    const p = `$.obligations[${i}]`;
    if (o.roleId && !roleIds.has(o.roleId)) errors.push(`${p}.roleId: role "${o.roleId}" not found in roles`);
    checkSourceRef(o.sourceReference, `${p}.sourceReference`);
    if (o.sourceId !== undefined) checkSourceRef(o.sourceId, `${p}.sourceId`);
    for (const k of ["sourceIds", "evidenceSourceIds"]) if (o[k] !== undefined) {
      if (!Array.isArray(o[k])) errors.push(`${p}.${k}: must be array`);
      else o[k].forEach((x, j) => checkSourceRef(x, `${p}.${k}[${j}]`));
    }
  });

  // Relationships: referential integrity + cardinality/dedup
  const relPairs = new Set();
  const relByObligation = new Map();
  rels.forEach((r, i) => {
    const p = `$.roleObligationRelationships[${i}]`;
    if (!obligationIds.has(r.obligationId)) errors.push(`${p}.obligationId: obligation "${r.obligationId}" not found in obligations`);
    if (!roleIds.has(r.roleId)) errors.push(`${p}.roleId: role "${r.roleId}" not found in roles`);
    const pair = `${r.obligationId}::${r.roleId}`;
    if (relPairs.has(pair)) errors.push(`${p}: duplicate role-obligation relationship for obligation "${r.obligationId}" and role "${r.roleId}"`);
    relPairs.add(pair);
    if (!relByObligation.has(r.obligationId)) relByObligation.set(r.obligationId, []);
    relByObligation.get(r.obligationId).push(r.roleId);
    if (r.authoritySource !== undefined && r.authoritySource !== null) checkSourceRef(r.authoritySource, `${p}.authoritySource`);
  });
  obligations.forEach((o, i) => {
    const p = `$.obligations[${i}]`;
    const linked = relByObligation.get(o.obligationId) || [];
    if (linked.length === 0) errors.push(`${p}: orphan obligation "${o.obligationId}" has no roleObligationRelationships entry`);
    if (o.roleId && !linked.includes(o.roleId)) errors.push(`${p}: obligation roleId "${o.roleId}" lacks matching roleObligationRelationships entry`);
  });

  // Frequency records: referential integrity + semantic consistency
  const allowedUnitsFor = {
    interval_days: ["day", "days"],
    interval_months: ["month", "months"],
    multi_year: ["year", "years"],
    daily: ["day", "days"],
    weekly: ["week", "weeks"],
    monthly: ["month", "months"],
    quarterly: ["quarter", "quarters", "month", "months"],
    half_yearly: ["month", "months", "year", "years"],
    annual: ["year", "years"],
    retention_period: ["day", "days", "month", "months", "year", "years"],
    calendar_occurrences: null,
    calendar_recurrence: null,
    continuous: null,
    per_transaction: null,
    event_triggered: null,
    one_time: null,
    not_specified: null,
    proposed: null
  };
  const calendarTypes = new Set(["daily", "weekly", "monthly", "quarterly", "half_yearly", "annual", "calendar_recurrence", "multi_year"]);
  const nonIntervalTypes = new Set(["continuous", "per_transaction", "event_triggered", "one_time", "not_specified"]);
  const empty = v => v === null || v === undefined || v === "";
  freq.forEach((f, i) => {
    const p = `$.frequencyRecords[${i}]`;
    if (!obligationIds.has(f.relatedObligationId)) errors.push(`${p}.relatedObligationId: obligation "${f.relatedObligationId}" not found in obligations`);
    checkSourceRef(f.sourceId, `${p}.sourceId`);
    for (const k of ["sourceIds", "evidenceSourceIds"]) if (f[k] !== undefined) {
      if (!Array.isArray(f[k])) errors.push(`${p}.${k}: must be array`);
      else f[k].forEach((x, j) => checkSourceRef(x, `${p}.${k}[${j}]`));
    }

    const rt = f.recurrenceType, basis = f.frequencyBasis;
    const iv = f.intervalValue, iu = f.intervalUnit, cp = f.calendarRecurrencePattern, ca = f.calendarAnchor;
    const et = f.eventTrigger, rp = f.relativePeriod, rpu = f.relativePeriodUnit;

    // Positive interval values and paired interval fields
    if (iv !== null && iv !== undefined) {
      if (typeof iv !== "number" || !Number.isFinite(iv) || iv <= 0) errors.push(`${p}.intervalValue: must be positive number or null (got ${JSON.stringify(iv)})`);
      if (empty(iu)) errors.push(`${p}.intervalUnit: required positive unit when intervalValue is provided`);
    }
    if (!empty(iu) && (iv === null || iv === undefined)) errors.push(`${p}.intervalValue: required when intervalUnit is provided`);

    if (Object.prototype.hasOwnProperty.call(allowedUnitsFor, rt)) {
      const units = allowedUnitsFor[rt];
      if (units && !empty(iu) && !units.includes(String(iu).toLowerCase())) errors.push(`${p}.intervalUnit: "${iu}" is inconsistent with recurrenceType "${rt}" (expected ${units.join("/")})`);
      if (rt === "interval_days" || rt === "interval_months" || rt === "multi_year" || rt === "retention_period") {
        if (iv === null || iv === undefined) errors.push(`${p}.intervalValue: required positive interval for recurrenceType "${rt}"`);
        if (empty(iu)) errors.push(`${p}.intervalUnit: required for recurrenceType "${rt}"`);
      }
      if (calendarTypes.has(rt) && !empty(cp) && (rt === "daily" || rt === "weekly")) { /* calendar pattern allowed but optional */ }
      if (rt === "calendar_recurrence") {
        if (empty(cp)) errors.push(`${p}.calendarRecurrencePattern: required for recurrenceType "calendar_recurrence"`);
      }
    }

    // Contradictory combinations
    if (rt === "event_triggered") {
      if (empty(et)) errors.push(`${p}.eventTrigger: required for recurrenceType "event_triggered"`);
      if (iv !== null && iv !== undefined) errors.push(`${p}.intervalValue: must be null for event_triggered (use relativePeriod)`);
      if (!empty(iu)) errors.push(`${p}.intervalUnit: must be null for event_triggered`);
      if (!empty(cp)) errors.push(`${p}.calendarRecurrencePattern: contradictory for event_triggered`);
    } else {
      if (!empty(et)) errors.push(`${p}.eventTrigger: only valid for recurrenceType "event_triggered"`);
      if (!empty(rp) || !empty(rpu)) errors.push(`${p}: relativePeriod/relativePeriodUnit only valid for recurrenceType "event_triggered"`);
    }
    if (rt === "event_triggered" || !empty(rp) || !empty(rpu)) {
      if (!empty(rp) && (typeof rp === "number" && rp <= 0)) errors.push(`${p}.relativePeriod: must be positive when numeric`);
      if (!empty(rp) && empty(rpu)) errors.push(`${p}.relativePeriodUnit: required when relativePeriod provided`);
      if (empty(rp) && !empty(rpu)) errors.push(`${p}.relativePeriod: required when relativePeriodUnit provided`);
    }
    if (nonIntervalTypes.has(rt)) {
      if (rt !== "event_triggered" && iv !== null && iv !== undefined) errors.push(`${p}.intervalValue: contradictory for recurrenceType "${rt}"`);
      if (rt !== "event_triggered" && !empty(iu)) errors.push(`${p}.intervalUnit: contradictory for recurrenceType "${rt}"`);
      if (rt !== "event_triggered" && !empty(cp)) errors.push(`${p}.calendarRecurrencePattern: contradictory for recurrenceType "${rt}"`);
    }
    if (rt === "proposed") {
      if (iv === null || iv === undefined) errors.push(`${p}.intervalValue: positive proposed interval is required for recurrenceType "proposed"`);
      if (empty(iu)) errors.push(`${p}.intervalUnit: required for recurrenceType "proposed"`);
    }
    if (basis === "not_specified") {
      if (rt !== "not_specified") errors.push(`${p}: frequencyBasis "not_specified" inconsistent with recurrenceType "${rt}"`);
      if (iv !== null && iv !== undefined) errors.push(`${p}.intervalValue: must be null when frequencyBasis is not_specified`);
    }
    if (basis === "recommended_monitoring_approach" && f.verificationStatus === "Verified") {
      errors.push(`${p}: recommended_monitoring_approach cannot be marked Verified as a source requirement`);
    }

    // ---- Retention duration is NOT a recurring compliance frequency ----
    const occ = f.occurrencesPerPeriod, occPeriod = f.occurrencePeriod, occMin = f.occurrencesMinimum;
    const hasOcc = !(occ === null || occ === undefined);
    const hasOccPeriod = !empty(occPeriod);
    const hasOccMin = !(occMin === null || occMin === undefined);
    if (rt === "retention_period") {
      if (f.frequencyType !== "retention") errors.push(`${p}.frequencyType: must be "retention" when recurrenceType is "retention_period" (retention duration is not a recurring frequency)`);
      if (!empty(et)) errors.push(`${p}.eventTrigger: not valid for recurrenceType "retention_period"`);
      if (!empty(rp) || !empty(rpu)) errors.push(`${p}: relativePeriod/relativePeriodUnit not valid for recurrenceType "retention_period"`);
      if (!empty(cp)) errors.push(`${p}.calendarRecurrencePattern: not valid for recurrenceType "retention_period"`);
      if (hasOcc || hasOccPeriod || hasOccMin) errors.push(`${p}: occurrencesPerPeriod/occurrencePeriod/occurrencesMinimum not valid for recurrenceType "retention_period"`);
    } else if (f.frequencyType === "retention") {
      errors.push(`${p}: frequencyType "retention" is only valid with recurrenceType "retention_period" (a retention duration must not be encoded as a recurring frequency such as "${rt}")`);
    }

    // ---- Source-defined occurrence counts within a period (e.g. at least twice per calendar month) ----
    const OCC_PERIODS = ["day", "week", "calendar_month", "calendar_quarter", "calendar_year"];
    if (rt === "calendar_occurrences") {
      if (!Number.isInteger(occ) || occ < 1) errors.push(`${p}.occurrencesPerPeriod: positive integer required for recurrenceType "calendar_occurrences" (got ${JSON.stringify(occ)})`);
      if (!OCC_PERIODS.includes(occPeriod)) errors.push(`${p}.occurrencePeriod: required and must be one of ${OCC_PERIODS.join("/")} for recurrenceType "calendar_occurrences" (got ${JSON.stringify(occPeriod)})`);
      if (typeof occMin !== "boolean") errors.push(`${p}.occurrencesMinimum: boolean required for recurrenceType "calendar_occurrences" (true when the source states "at least")`);
      if (iv !== null && iv !== undefined) errors.push(`${p}.intervalValue: must be null for recurrenceType "calendar_occurrences"`);
      if (!empty(iu)) errors.push(`${p}.intervalUnit: must be null for recurrenceType "calendar_occurrences"`);
      if (!empty(et)) errors.push(`${p}.eventTrigger: not valid for recurrenceType "calendar_occurrences"`);
      if (!empty(rp) || !empty(rpu)) errors.push(`${p}: relativePeriod/relativePeriodUnit not valid for recurrenceType "calendar_occurrences"`);
    } else if (rt !== "retention_period") {
      if (hasOcc) errors.push(`${p}.occurrencesPerPeriod: only valid for recurrenceType "calendar_occurrences"`);
      if (hasOccPeriod) errors.push(`${p}.occurrencePeriod: only valid for recurrenceType "calendar_occurrences"`);
      if (hasOccMin) errors.push(`${p}.occurrencesMinimum: only valid for recurrenceType "calendar_occurrences"`);
    }
  });
}

if (errors.length) {
  console.error("INVALID — " + errors.length + " error(s) [schema: " + schemaPath + "]:");
  errors.slice(0, 80).forEach(e => console.error(" - " + e));
  process.exit(1);
} else {
  console.log("VALID — schemaVersion " + data.schemaVersion + " | obligations=" + data.obligations.length + " | frequencyRecords=" + data.frequencyRecords.length + " | roles=" + data.roles.length + " | relationships=" + data.roleObligationRelationships.length + " | sources=" + data.evidenceSources.length + " | schema=" + schemaPath);
}
