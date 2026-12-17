#!/usr/bin/env node
"use strict";
/*
 * Safe static extractor for JS-rendered strategy HTML.
 * Extracts embedded data model `const STRATEGY = {...}` and visible text WITHOUT executing JS.
 * Usage:
 *   node scripts/extract_strategy_html.js <file.html> [--json]
 *   cat strategy.html | node scripts/extract_strategy_html.js --stdin [--json]
 *   node scripts/extract_strategy_html.js --text-file strategy.html [--json]
 */
const fs = require("fs");

const args = process.argv.slice(2);
const jsonOut = args.includes("--json");
const useStdin = args.includes("--stdin");
let textFile = null;
const ti = args.indexOf("--text-file");
if (ti >= 0 && args[ti + 1]) textFile = args[ti + 1];
const file = args.find(a => !a.startsWith("--") && a !== textFile);

let html = "";
if (useStdin) html = fs.readFileSync(0, "utf8");
else if (textFile) html = fs.readFileSync(textFile, "utf8");
else if (file) html = fs.readFileSync(file, "utf8");
else {
  console.error("Usage: node extract_strategy_html.js <file.html> [--json] | --stdin | --text-file <file>");
  process.exit(2);
}

class Parser {
  constructor(s) { this.s = s; this.i = 0; }
  ws() {
    for (;;) {
      while (this.i < this.s.length && /\s/.test(this.s[this.i])) this.i++;
      if (this.s.startsWith("//", this.i)) { while (this.i < this.s.length && this.s[this.i] !== "\n") this.i++; continue; }
      if (this.s.startsWith("/*", this.i)) { const e = this.s.indexOf("*/", this.i + 2); this.i = e < 0 ? this.s.length : e + 2; continue; }
      break;
    }
  }
  peek() { this.ws(); return this.s[this.i]; }
  parseValue() {
    this.ws();
    const c = this.s[this.i];
    if (c === "{") return this.parseObject();
    if (c === "[") return this.parseArray();
    if (c === '"' || c === "'" || c === "`") return this.parseString();
    if (c === "-" || c === "+" || (c >= "0" && c <= "9")) return this.parseNumber();
    if (/[A-Za-z_$]/.test(c || "")) {
      const m = /^[A-Za-z_$][\w$]*/.exec(this.s.slice(this.i));
      const word = m[0]; this.i += word.length;
      if (word === "true") return true;
      if (word === "false") return false;
      if (word === "null" || word === "undefined") return null;
      // Preserve unquoted symbolic/enum values as strings; do not evaluate expressions.
      return String(word);
    }
    if (c === "(") { // skip balanced grouped literal/expression text as string
      let depth = 0, start = this.i, q = null, esc = false;
      for (; this.i < this.s.length; this.i++) {
        const ch = this.s[this.i];
        if (q) { if (esc) esc = false; else if (ch === "\\") esc = true; else if (ch === q) q = null; continue; }
        if (ch === '"' || ch === "'" || ch === "`") { q = ch; continue; }
        if (ch === "(") depth++; else if (ch === ")") { depth--; if (depth === 0) { this.i++; return this.s.slice(start, this.i); } }
      }
      return this.s.slice(start);
    }
    return null;
  }
  parseString() {
    const q = this.s[this.i++]; let out = "";
    while (this.i < this.s.length) {
      const c = this.s[this.i++];
      if (c === "\\") {
        const e = this.s[this.i++];
        const map = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", v: "\v", '"': '"', "'": "'", "`": "`", "\\": "\\", "/": "/" };
        if (e === "u") { const hex = this.s.slice(this.i, this.i + 4); out += String.fromCharCode(parseInt(hex, 16)); this.i += 4; }
        else if (e === "x") { const hex = this.s.slice(this.i, this.i + 2); out += String.fromCharCode(parseInt(hex, 16)); this.i += 2; }
        else out += (map[e] !== undefined ? map[e] : e);
      } else if (c === q) break;
      else out += c;
    }
    return out;
  }
  parseNumber() {
    const m = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/.exec(this.s.slice(this.i));
    if (!m) { this.i++; return null; }
    this.i += m[0].length; return Number(m[0]);
  }
  parseKey() {
    this.ws();
    const c = this.s[this.i];
    if (c === '"' || c === "'" || c === "`") return this.parseString();
    const m = /^[A-Za-z_$][\w$]*|^\d+/.exec(this.s.slice(this.i));
    if (!m) throw new Error("Unable to parse object key near char " + this.i);
    this.i += m[0].length; return m[0];
  }
  parseObject() {
    this.i++; const obj = {};
    this.ws();
    if (this.s[this.i] === "}") { this.i++; return obj; }
    for (;;) {
      const k = this.parseKey();
      this.ws();
      if (this.s[this.i] !== ":") throw new Error("Expected ':' after key " + k + " near char " + this.i);
      this.i++;
      obj[k] = this.parseValue();
      this.ws();
      if (this.s[this.i] === ",") { this.i++; this.ws(); if (this.s[this.i] === "}") { this.i++; break; } continue; }
      if (this.s[this.i] === "}") { this.i++; break; }
      throw new Error("Expected ',' or '}' after key " + k + " near char " + this.i);
    }
    return obj;
  }
  parseArray() {
    this.i++; const arr = [];
    this.ws();
    if (this.s[this.i] === "]") { this.i++; return arr; }
    for (;;) {
      arr.push(this.parseValue());
      this.ws();
      if (this.s[this.i] === ",") { this.i++; this.ws(); if (this.s[this.i] === "]") { this.i++; break; } continue; }
      if (this.s[this.i] === "]") { this.i++; break; }
      throw new Error("Expected ',' or ']' near char " + this.i);
    }
    return arr;
  }
}

function extractStrategyObject(source) {
  const declRe = /\b(?:const|let|var)\s+STRATEGY\s*=\s*/g;
  const m = declRe.exec(source);
  if (!m) return null;
  const start = declRe.lastIndex;
  if (source[start] !== "{") throw new Error("STRATEGY declaration is not an object literal");
  const p = new Parser(source.slice(start));
  const obj = p.parseValue();
  return obj;
}

const out = { source: useStdin ? "stdin" : (textFile || file), extraction: "safe-static-parser", strategyDataModel: null, visibleTextLength: 0, headings: [] };
try {
  out.strategyDataModel = extractStrategyObject(html);
} catch (e) { out.strategyDataModelError = String(e).slice(0, 300); }

const stripped = html.replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<script[\s\S]*?<\/script>/gi, " ")
  .replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
out.visibleTextLength = stripped.length;
out.headings = [...html.matchAll(/<h[1-4][^>]*>([\s\S]*?)<\/h[1-4]>/gi)].map(m => m[1].replace(/<[^>]+>/g, "").trim()).filter(Boolean);

if (jsonOut) console.log(JSON.stringify(out, null, 2));
else {
  console.log("Source:", out.source);
  console.log("Extraction: safe static parser (no JS execution)");
  console.log("Visible text chars:", out.visibleTextLength, "| Headings:", out.headings.length);
  if (out.strategyDataModel) {
    const s = out.strategyDataModel;
    console.log("Strategy data keys:", Object.keys(s).join(", "));
    if (s.northstar) {
      console.log("\nMISSION:", s.northstar.mission || "not stated");
      console.log("VISION:", s.northstar.vision || "not stated");
      console.log("VALUES:", (s.northstar.values || []).join("; ") || "not stated");
    }
    if (s.pillars) console.log("\nPILLARS:", s.pillars.map(p => (p.n || "") + " " + (p.name || "")).join("; "));
    for (const k of Object.keys(s)) {
      if (/objective|goal|kpi|initiative|risk|bsc|scorecard/i.test(k)) {
        console.log("KEY", k, Array.isArray(s[k]) ? "array[" + s[k].length + "]" : typeof s[k]);
      }
    }
  } else console.log("No embedded STRATEGY data model found.", out.strategyDataModelError || "");
}
