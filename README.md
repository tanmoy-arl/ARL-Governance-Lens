# ARL-Governance-Lens 3.3

Enterprise-wide governance alignment and compliance obligation/frequency intelligence agent for **AKIJ Resource Limited (ARL Group)**, all existing and future Strategic Business Units, subsidiaries, functions, departments, divisions, factories, operational sites and roles.

## Exactly two primary operating modes

1. **Mode 1 — Enterprise-wide Governance Alignment Review** — assesses any document, policy, SOP, procedure, process, proposed action or existing task across six applicable lenses:
   - Lens 1: Corporate and SBU strategic alignment (dynamic strategy retrieval, Strategic Intent Register, contradiction and practical impact analysis)
   - Lens 2: ISO and management standards alignment (ISO 9001 always considered; other standards selected by entity/industry/scope; cross-document verification before nonconformity)
   - Lens 3: Domain-specific Bangladesh regulatory and internal compliance alignment (hierarchical domain classification and relevance filtering; no dumping of the whole regulatory universe)
   - Lens 4: Standard process design (optional `process-design` skill enhancement; built-in criteria fallback when absent)
   - Lens 5: Enterprise system alignment (system documentation registry)
   - Lens 6: Role accountability and authority alignment (ARL-RoleProfile MCP)
2. **Mode 2 — Enterprise-wide Compliance Obligation and Frequency Intelligence** — generates role/function/SBU/group/site/domain compliance obligations with one-to-many source-defined frequency records in **Markdown, normalized CSV and schema-validated JSON**.

## Explicit exclusions

Operational task generation, date-based compliance task generation, task scheduling, actual execution date calculation, upcoming/overdue tracking, completion history, reminders, compliance execution calendars and routine business task assignment are **out of scope**. A separate downstream AI agent consumes the verified obligation and frequency data to generate tasks.

## Enterprise-wide scope

- Not limited to ACCL, cement, sales or Area Sales Manager; those are illustrative test cases only.
- Strategy source discovery is configured locally in `~/.config/opencode/strategy-sources.json` (template: `config/strategy-sources.template.json`); private identifiers are not hardcoded in the agent definition.
- Local configuration, registry, schemas and templates are installed under `~/.config/opencode/`.

## Skills: core vs optional

**Core required skill:** `arl-governance-lens` only. It is the sole skill bundled in the sanitized public distribution; both modes run without any other skill.

**Optional capability skills (not required for installation or for either mode; excluded from the public distribution per `config/public-release-manifest.json`):**

| Optional skill | What it adds when installed | Behaviour when absent |
|---|---|---|
| `process-design` | Enhanced Mode 1 Lens 4 process-design analysis | Built-in process-design criteria in the agent (§2.6) are applied; recorded as `optional skill not installed — process-design`; not a blocker |
| `local-ocr` | Local OCR (English + Bangla) for scanned/image-only PDFs and images; confidential documents processed locally | Use any available local OCR tools; otherwise record `OCR capability unavailable — not assessed`; no text is fabricated |
| `google-workspace-ops` | Optional Google Workspace operations helper if the user explicitly chooses a Google-based workflow | Never required; no Google OAuth prompt; ARL MCPs, local files and user-supplied documents are used instead. No specific Google account or email address is a dependency |
| `agent-self-evaluation` | Optional post-run quality self-check | Not required; never an evidence source |

No specific Google account, email address or other user handle is hardcoded or required by the agent, installer, skills or templates.

## Installation (local testing candidate)

```bash
npx -y github:tanmoy-arl/ARL-Governance-Lens
```

Local repo installer:
```bash
cd <local-repo>
node bin/install.js --dry-run      # preview
node bin/install.js                # install/skip existing
node bin/install.js --force        # overwrite with automatic backup
```
Flags: `--version`, `--dry-run`, `--skills-only`, `--agent-only`, `--force`, `--overwrite-registry`, `--setup-mcp`, `--verify-mcp`, `--no-mcp`, `--mcp-mirror <dir>`, `--mcp-manifest <file>`.
Installer preflights `tesseract`, `pdftoppm`, `pdftotext`, `python3` and `openpyxl`; warnings are non-fatal and recorded. Registry and local strategy source config are preserved unless explicitly overwritten.

## Automatic MCP dependency bootstrap

The installer automatically detects, installs/ configures and verifies the ARL MCP dependencies required by the two core modes, using the version-controlled manifest `config/mcp-dependencies.json` (no credentials, no developer-local paths):

| MCP dependency | Required for | Approved installation / connection spec (distribution-safe template) | Authentication |
|---|---|---|---|
| `ARL-CMS` | Mode 1 Lens 3; Mode 2 regulatory discovery | **Authenticated enterprise package distribution:** private GitHub release asset (`tanmoy-arl/arl-cms-mcp`, release `v1.2.0`, asset API URL in manifest) downloaded over HTTPS using the user's own GitHub token; version-pinned SHA-256 verified; repository stays private | User's own GitHub token via `ARL_GITHUB_TOKEN` or hidden prompt, with read access to the private MCP package repository granted by the ARL platform owner; used for download only, never stored/logged |
| `ARL-DMS` | Mode 1 internal compliance/ISO cross-document; Mode 2 internal policy discovery | **Authenticated enterprise package distribution:** private GitHub release asset (`tanmoy-arl/arl-dms-mcp`, release `v1.5.0`, asset API URL in manifest) downloaded over HTTPS using the user's own GitHub token; version-pinned SHA-256 verified; `DMS_BOOTSTRAP=0` prevents unrelated agents/skills/companion MCPs | User's own GitHub token via `ARL_GITHUB_TOKEN` or hidden prompt, with read access granted by the ARL platform owner; never stored/logged |
| `ARL-Strategy` | Mode 1 Lens 1 strategic alignment only (not Mode 2) | Approved remote MCP URL from manifest | None (`oauth: false`) |
| `ARL-RoleProfile` | Mode 2 role context; Mode 1 Lens 6 | Approved remote MCP URL from manifest | **Administrator-issued user-specific key** (`Authorization: Bearer akij-sk-…`) via `ARL_ROLEPROFILE_TOKEN` or hidden interactive prompt; stored only in local `opencode.json` (chmod 600) outside the repo; never logged/reported |

**First-run workflow:** install agent → installer detects missing MCPs → interactive prompt asks once for authorization (or pass `--setup-mcp` non-interactively for authorized batch setup) → installer backs up `opencode.json` (chmod 600) and preserves all existing entries → installs local packages / configures remote connections idempotently (no duplicate installs; existing config preserved) → prompts only for `ARL-RoleProfile` token where needed → runs read-only MCP connectivity/capability checks → prints a verification report and writes `~/.config/opencode/arl-mcp-setup-report.json`. The user does not need to manually edit configuration files.

- **Never silently incomplete, never blocking:** if a required MCP cannot be configured or verified, the report identifies the missing dependency, failure reason, required user action and affected agent capabilities, prints a one-step resolution, and the installer still completes — the agent remains usable with available capabilities. Re-run `--verify-mcp` / `node ~/.config/opencode/scripts/mcp-bootstrap.js verify` after fixing.
- **No Google Workspace auth:** Google Workspace/Gmail/Calendar are never installed, required or authenticated by this bootstrap.
- **Authenticated enterprise package distribution (default):** ARL-CMS/ARL-DMS packages are downloaded from the version-pinned private GitHub release assets in the manifest using the user's own GitHub token (`ARL_GITHUB_TOKEN` or hidden prompt) with read access granted by the ARL platform owner. Private repositories remain private; no proprietary package source is redistributed with this installer. `ARL_MCP_MIRROR_DIR=<dir>` or `--mcp-mirror <dir>` remains available only for an approved offline enterprise package mirror and still verifies SHA-256 against the manifest.
- **Observability:** `node scripts/mcp-bootstrap.js detect`, `setup --yes`, `verify` and the installed copy under `~/.config/opencode/scripts/mcp-bootstrap.js` are available for standalone checks.

## Output schemas and templates

- `config/schemas/compliance-obligation-register.schema.json` — versioned JSON Schema v3.1.0 (validated by `scripts/validate_register.js`); represents retention duration as `frequencyType: retention` + `recurrenceType: retention_period` (not a recurring frequency) and occurrence counts as `recurrenceType: calendar_occurrences` with `occurrencesPerPeriod`/`occurrencePeriod`/`occurrencesMinimum`
- `config/templates/role-compliance-obligation-register.template.md` — human Markdown template
- `config/templates/compliance-obligations.template.csv`
- `config/templates/compliance-frequency-records.template.csv`
- `config/templates/role-obligation-relationships.template.csv`
- `config/templates/evidence-sources.template.csv`
- `config/templates/compliance-obligation-register.template.json`
- `config/templates/strategic-intent-register.template.md`
- `config/templates/strategy-alignment-matrix.template.md`
- `config/templates/iso-assessment.template.md`
- `scripts/extract_strategy_html.js` — safe static parser (no JS execution) for embedded strategy data model; supports file, `--stdin`, `--text-file`
- `scripts/validate_register.js` — dependency-free validator: structural JSON Schema subset **plus semantic integrity** checks (unique obligation/frequency/relationship/source IDs, valid role and obligation references, valid source references, positive and recurrence-consistent interval values, interval/calendar/event/relative-period consistency, relationship cardinality and duplicate pairs, orphan obligations, contradictory frequency representations, `recommended_monitoring_approach` never `Verified`). Default schema resolution works from both the repository (`config/schemas/`) and an installed layout (`~/.config/opencode/schemas/`) with no explicit schema argument.

## Cross-SBU applicability rule

A policy or SOP approved for one SBU is **not** automatically mandatory for another SBU. Before an internal document is used as authoritative compliance or ISO coverage evidence, the review verifies approval status, Group-wide versus SBU-specific applicability, entity applicability, scope, effective validity and relevant authority. Where applicability is unverified the document is classified **comparative reference only** or **insufficient evidence**, and no nonconformity is declared from an unrelated SBU's control requirements.

## Publication and licensing status

Public distribution is **not authorised yet**. `config/public-release-manifest.json` lists the third-party skills excluded from any public release (`process-design`, `google-workspace-ops`, `agent-self-evaluation`, `local-ocr`) because redistribution rights are unverified; `THIRD_PARTY_NOTICES.md` documents the authorised private installation method for them. They are optional enhancements only — the sanitized public artifact installs and runs both modes without them. No credentials, tokens, hardcoded user accounts or internal organisational identifiers are included in the repository.

**Sanitized release artifact (enforced, not just declared):**

```bash
node scripts/public_release.js build --git --out dist/public-release  # copy permitted components only, single clean commit
node scripts/public_release.js verify dist/public-release             # excluded paths absent, hashes match, no secrets
node scripts/public_release.js check-history                          # reports excluded skills present in this repo's history
```

The local repository history already contains the third-party skill folders, so **it must not be pushed as-is**. Any future public repository/release must be created from the verified sanitized artifact (fresh history), never from this working repository's history. The npm `files` whitelist also excludes those skills.

## Mode 2 — obligation discovery, not role-duty extraction

Mode 2 follows a binding sequence: role profile gives **context and attribution only**; ARL-CMS is independently searched for regulatory requirements in the role's domains; Bangladesh Acts/Rules are retrieved and sections verified from authoritative sources; ARL-DMS is independently searched for approved policies/SOPs; every discovered obligation is cross-mapped to the role with applicability checked. An unapproved role profile never blocks regulatory discovery (legal verification status is recorded separately from provisional role attribution). Ordinary operational duties are excluded unless a regulation, ISO standard or approved internal control supports them. Every register carries a discovery log, and a **minimum evidence test** prevents delivery when `evidenceSources` contains only the role profile or job description.

## Prompt templates

### Template 1 — Enterprise Governance Alignment Review

```text
Use ARL-Governance-Lens to review the following document, policy, SOP, process, proposed action or existing task.

Input: [File, URL or supplied content]
Organization: [ARL Group or relevant SBU]
Optional context: [Function, department, domain or site]

Assess alignment with applicable corporate and SBU Mission, Vision, Values, Strategic Objectives and Goals.
Assess ISO 9001 applicability, other relevant ISO standards and applicable Bangladesh regulatory and internal compliance requirements.
Include process design, enterprise system and role accountability assessments where applicable.
Generate an evidence-based Governance Health Report.
```

### Template 2 — Compliance Obligation and Frequency Intelligence

```text
Use ARL-Governance-Lens.

Organization: [ARL Group or relevant SBU]
Scope: [Function, department, domain, site or role]

Identify all applicable regulatory and internal compliance obligations relevant to the specified scope.
Include precise source references, applicability, role responsibility, required compliance action, verified performance or monitoring frequency, frequency basis, event triggers, required evidence and verification status.
Generate the Compliance Obligation and Frequency Register in Markdown, CSV and validated JSON.
Do not generate actual dates or scheduled tasks.
```

## ARL-RoleProfile authentication onboarding (verified against the implementation)

Verified from the ARL-RoleProfile worker source and key runbook (`docs/KEYS.md`, `docs/RUNBOOK.md`, `pipeline/make_keys.py`, `app/src/index.ts`):

- **Access model:** key-gated only — no login, no user identity, no session; a caller sends `Authorization: Bearer akij-sk-…`; the worker hashes the key, looks it up in Cloudflare KV and returns 403 for unknown/revoked/expired keys.
- **Official authentication / token-generation URL:** **none exists.** The worker exposes only `/mcp` and `/health`; there is no self-service token-generation page, login endpoint or token API. Do not expect or invent one.
- **How keys are issued:** **administrator-issued only.** The ARL platform key administrator runs the operator key-generation process (`python3 pipeline/make_keys.py`) in the private ARL-RoleProfile operations environment, which prints each key once and uploads only SHA-256 hashes to Cloudflare KV. Keys are scoped by function: `exec` (all roles), `esg` (esg), `hc` (`hc`, `admin` — includes Admin / Facility Manager), `fin`, `ops`, `it`. An administrator must grant/issue the key; a user cannot self-generate one.
- **Requesting access:** contact the ARL platform key administrator who operates the ARL-RoleProfile deployment (no contact details or email are hardcoded in this repository — use your organisation's directory). Request the key scope covering your function; for Admin / Facility Manager request the `hc` team key (scope `hc`, `admin`) or `exec` (all roles), stating your name/team and intended use.
- **Validity, renewal, revocation:** keys expire after **90 days**. Renewal is by issuing a new key (old keys are not extended). Revocation sets `revoked: true` in the KV record or deletes the record and is effective on the next request. Rotate by issuing a new key, uploading KV, delivering the new config line, and revoking the old key.
- **Installer onboarding:** when a valid key is missing, the installer explains the administrator-issued process above (no fake URL), accepts the user's own key only through a hidden interactive prompt or `ARL_ROLEPROFILE_TOKEN`, writes it only to local `opencode.json` (chmod 600) outside the repo, configures the MCP, and verifies with the read-only `list_roles` call. HTTP 401/403 responses are classified as missing/malformed, expired, revoked or not recognised and guide the user to request a new key; expired/revoked tokens are never reused.

## Prerequisites (request-specific; nothing else is mandatory)

| Dependency | Applies to | Requirement |
|---|---|---|
| Core skill `arl-governance-lens` | All requests | Installed by `bin/install.js`; both modes run with this skill alone |
| ARL-RoleProfile MCP | Mode 2 (role context); Mode 1 Lens 6 where role/authority content appears | Authorized endpoint/token supplied by the user or ARL platform owner; never committed. Agent guides/verifies missing MCP configuration after approval. If unavailable, role attribution is `Not evidenced` — regulatory discovery is not blocked |
| ARL-CMS | Mode 1 Lens 3; Mode 2 regulatory discovery | Authorized MCP/tool access; unavailable methods (e.g. `cms_check_compliance`) reported, not invented; equivalents used where available |
| ARL-DMS | Mode 1 internal compliance / ISO cross-document verification; Mode 2 internal policy/SOP discovery | Authorized MCP/tool access; unavailable documents/sources reported as limitations |
| ARL-Strategy | Mode 1 Lens 1 only — **not required for Mode 2** | Authorized access plus local `~/.config/opencode/strategy-sources.json` (template installed); never hardcoded private IDs |
| Official Bangladesh legal sources | Mode 1 Lens 3; Mode 2 legal verification | `cms_bdlaws_act` where available or official law/regulator sites; failed retrieval is recorded `Insufficient evidence` |
| System docs registry | Mode 1 Lens 5 only — not required for Mode 2 | `~/.config/opencode/system-docs-registry.md` (template installed); absent = lens not triggered / `SOURCE NOT REGISTERED — NOT ASSESSED` |
| Local OCR tools (optional) | Scanned/image-only documents | Optional `local-ocr` skill and/or `tesseract` (`eng` + `ben`), `pdftoppm`, `pdftotext`; absence only limits OCR documents (reported, not fabricated) |
| XLSX extraction (optional) | XLSX inputs | Python `openpyxl`; absence only limits XLSX processing |
| Google Workspace (optional) | Only if the user explicitly chooses a Google-based workflow | **Never required.** No dependency on any specific Google account, Gmail, Calendar, Drive, Docs or Sheets; no OAuth prompt for unrelated services. If disabled/unavailable, the agent continues with ARL MCP/local/user-supplied sources |

## Local-first development and release protocol

- Development occurs on local branch; do not push/tag/release/publish without explicit owner approval.
- Run tests locally: `node tests/run_regression_tests.js`.
- Backups: `~/Desktop/ARL-Governance-Lens-v*-backup-*` and `~/.config/opencode/backups/arl-governance-lens-*`.
- Rollback: copy backed-up agent/skill/templates/registry back to their original paths (or restore from installer backup).
- Third-party skill licensing/redistribution status is recorded in `THIRD_PARTY_NOTICES.md` — unresolved items are publication blockers.
- Do not commit real credentials, private identifiers or confidential organizational configuration to public repositories.
