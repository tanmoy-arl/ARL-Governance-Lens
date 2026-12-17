# Changelog

# Changelog

## Unreleased (local) — authenticated enterprise MCP distribution + RoleProfile auth onboarding (17 Dec 2026)

- **Investigated package-source 404:** the private GitHub repositories were renamed/transferred to `tanmoy-arl/arl-cms-mcp` and `tanmoy-arl/arl-dms-mcp`; repositories remain private and unauthenticated requests return 404. Verified release assets exist (`v1.2.0` / `v1.5.0`) with SHA-256 matching the manifest pins.
- **Authenticated enterprise package distribution:** installer now downloads ARL-CMS/ARL-DMS release assets over HTTPS from manifest API URLs using the user's own `ARL_GITHUB_TOKEN` (or hidden prompt), verifies SHA-256, installs from the downloaded tarball, and deletes the temp download. No dependency on developer mirror/filesystem/credentials/cached packages for normal operation.
- **ARL-RoleProfile authentication onboarding:** verified key-gated implementation has no self-service login/token URL; keys are administrator-issued (scoped keys, 90-day expiry, renewal by new key, KV revocation). Installer instructions, hidden token input, HTTP 401/403 classification (expired/revoked/not recognised) and reauthentication guidance added; manifest still carries no token.
- **Tests:** synthetic installer tests updated for authenticated package-download auth path; new manifest checks for verified private release URLs and RoleProfile issuance metadata.

## Unreleased (local) — automatic MCP dependency bootstrap (17 Dec 2026)

### Added
- **`config/mcp-dependencies.json`**: version-controlled MCP dependency manifest for the four dependencies genuinely required by the two core modes — `ARL-CMS` (local package 1.2.0), `ARL-DMS` (local package 1.5.0, `DMS_BOOTSTRAP=0`), `ARL-Strategy` (remote, no auth), `ARL-RoleProfile` (remote, user's own bearer token). Distribution-safe connection templates with no credentials, no developer-local paths, explicit not-required list (Google Workspace and unrelated ARL MCPs).
- **`scripts/mcp-bootstrap.js`**: automatic detection, package installation/remote configuration, config backup (chmod 600), preservation of existing MCP entries, idempotency, hidden user-token prompt, read-only MCP stdio/HTTP connectivity + required-tool + read-only tool call verification, sanitized report (`arl-mcp-setup-report.json`) and clear failure reporting (missing dependency, reason, required user action, affected capabilities).
- **Installer integration** (`bin/install.js`): interactive one-time authorization prompt; `--setup-mcp`, `--verify-mcp`, `--no-mcp`, `--mcp-mirror <dir>`, `--mcp-manifest <file>`; copies manifest + bootstrap script; non-zero exit when authorized MCP setup is incomplete.
- Regression tests for manifest shape, required dependency set, no hardcoded credentials/accounts, authorization-skip safety, backup/preserve/idempotency and failure reporting.

## Unreleased (local) — release-readiness dependency correction (17 Dec 2026)

- **Resolved conflicting dependency declarations** across agent, skill wrapper, installer, README, THIRD_PARTY_NOTICES and public-release manifest: `arl-governance-lens` is the sole core required skill; `process-design`, `local-ocr`, `google-workspace-ops` and `agent-self-evaluation` are optional capability skills (excluded from public distribution), with built-in fallbacks/limitations recorded as `optional skill not installed — <name>` (never a blocker).
- **Google Workspace confirmed optional:** no dependency on any specific Google account/email, no Gmail/Calendar OAuth request for core modes; optional Google Workspace section added (agent §4.7 / §1.5); README prerequisites updated.
- **Installer** labels core vs optional skills, requires core skill installation, and works from the sanitized public artifact without the four excluded skills.
- **Regression tests** added for optionality declarations, absence of hardcoded Google accounts, sanitized public-artifact install without excluded skills (suite 130 checks).

## 3.3.0 — Frequency representation corrections (local, 17 Dec 2026)

Two targeted frequency-representation corrections; no architecture change, no new modes, no task generation.

### Added
- **Retention duration separated from recurring frequency**: `frequencyType: "retention"` + `recurrenceType: "retention_period"` with `intervalValue`/`intervalUnit` (days/months/years). A five-year record-retention duty can no longer be validly encoded as `multi_year` or any recurring frequency; validator rejects that combination and retention_period without a positive duration, event/relative-period/calendar/occurrence fields.
- **Source-defined occurrence counts within a period**: `recurrenceType: "calendar_occurrences"` with `occurrencesPerPeriod` (positive integer), `occurrencePeriod` (`day`/`week`/`calendar_month`/`calendar_quarter`/`calendar_year`) and `occurrencesMinimum` (true for "at least"). Validator rejects missing/invalid count or period, interval fields on occurrence records, and occurrence fields on other recurrence types.
- JSON Schema payload version **3.1.0** (schema `version`/`schemaVersion` const, frequency enums, new fields); sample records, sample CSV/Markdown, CSV/Markdown templates updated; focused positive and negative regression tests added.
- Agent §3.4 binding rules and run checklist updated; wrapper regenerated; package/installer 3.3.0.

### Preserved
- Original source wording and verification status unchanged; no invented mandatory frequencies; two modes, six lenses, no task scheduling/due dates/overdue/completion history.

## 3.2.0 — Mode 2 obligation discovery + sanitized public-release artifact (local, 17 Dec 2026)

### Added
- **Binding Mode 2 obligation-discovery sequence (§3.2)**: role context from ARL-RoleProfile → independent ARL-CMS regulatory search → authoritative Bangladesh instrument/section retrieval → independent ARL-DMS policy/SOP search → applicability cross-mapping → exclusion of ordinary operational duties → evidence-source recording. Role-profile silence never limits discovery; an unapproved role profile never blocks regulatory discovery (legal verification status is separated from provisional role attribution); source-defined frequencies only; **minimum evidence test** blocks delivery of role-duty-only registers.
- **Discovery log** required in Mode 2 Markdown and JSON (`discoveryLog`) and added to the role-obligation register template.
- **Sanitized public-release artifact builder/verifier** `scripts/public_release.js` (`build [--out] [--git]`, `verify <dir>`, `check-history`): copies only permitted components, refuses secret material, writes `RELEASE_MANIFEST.json` with per-file SHA-256, can create a clean single-commit local repo, and flags excluded components in git history.
- Regression tests for the release builder, verifier, tamper rejection, history detection and npm `files` whitelist (suite now 88 checks).

### Changed
- `package.json` `files` whitelist now includes only `skills/arl-governance-lens` (third-party skills are not packable); npm scripts `release:build`, `release:verify`, `release:check-history`.
- Version 3.2.0 (package, installer, agent description); payload schema remains 3.0.0; two modes and six lenses unchanged; no task generation added.

## 3.1.0 — Quality correction (local, 17 Dec 2026)

Targeted quality correction of 3.0.0. No architectural redesign, no additional operating modes, six lenses unchanged.

### Added
- **Semantic integrity validation** in `scripts/validate_register.js` on top of structural JSON Schema subset validation: unique obligation/frequency-record/relationship/source IDs, valid role and obligation references, valid source references, positive and recurrence-consistent interval values, interval/calendar/event/relative-period consistency, relationship cardinality and duplicate-pair detection, orphan-obligation detection, contradictory frequency representations, and rejection of `recommended_monitoring_approach` marked `Verified`.
- **Negative regression tests** proving the four previously accepted invalid registers are rejected (frequency → nonexistent obligation, duplicate obligation ID, negative interval value, relationship → nonexistent role) plus six further semantic negatives (duplicate frequency ID, duplicate relationship ID, invalid source reference, inconsistent recurrence unit, contradictory event-triggered interval, orphan obligation).
- **Default schema resolution test** executed from both the repository and an installed `~/.config/opencode` layout without an explicit schema argument.
- **Cross-SBU applicability rule** in the agent definition and README: approval status, Group-wide versus SBU-specific applicability, entity, scope, validity and authority must be verified before an internal document counts as coverage; otherwise `comparative reference only` or `insufficient evidence`.
- **`config/public-release-manifest.json`** and rewritten `THIRD_PARTY_NOTICES.md` documenting excluded third-party components and the authorised private installation method.

### Fixed
- The installed validator no longer looks for its schema at `~/.config/opencode/config/schemas/…`; it resolves `~/.config/opencode/schemas/…` (installed) and `config/schemas/…` (repository) automatically.

### Unchanged
- Exactly two primary modes, six governance lenses, schema version `3.0.0` payload contract; no task scheduling, due dates, overdue tracking or completion history.

## 2.0.0 — Local development candidate (17 Dec 2026)

### Added
- Defined exactly three operating modes: Document Governance Review, Role-wise Compliance Intelligence, Date-based Compliance Task Generation; explicit exclusion of operational task generation.
- Corporate/SBU Strategic Intent Register schema (mission, vision, core values, pillars, corporate/SBU objectives and goals, initiatives, BSC, KPIs/targets, annual priorities, risks, commitments) with source metadata and approval-status verification.
- JS-rendered strategy HTML extraction fallback protocol and explicit limitation reporting.
- Strategic contradiction and practical impact analysis with required fields and impact categories.
- ISO cross-document coverage verification before nonconformity, using ARL-DMS; verdict taxonomy includes Insufficient evidence; edition verification status recorded.
- Standard process-design evidence distinction and no invented cycle times/bottlenecks.
- Enterprise system alignment across registry systems with explicit unregistered-system limitations.
- Role accountability and authority lens with ARL-RoleProfile status labeling (approved vs auto-generated/pending sign-off).
- Common evidence and source validation engine with metadata fields, evidence labels and conflict handling.
- Mode 2 full obligation register fields (stable IDs, source/legal reference, approval status, responsibility classification, frequency + basis, evidence, escalation, verification status, limitations) and bulk coverage summary.
- Mode 3 compliance-only task generation with exact date-window rule, separate mandatory/deadline attributes, task status taxonomy, completion-history limitation, seven-section output structure and strict exclusions.
- Governance health scorecard with weights, applicable/non-applicable/unverified counts, evidence coverage and confidence; critical findings highlighted regardless of score.
- Required 23-section Governance Health Report structure.
- Templates: strategic intent register, strategy alignment matrix, ISO assessment, role compliance obligation register, compliance task schedule (MD + CSV), expanded role-obligation CSV.
- Secure installer improvements: version flag, dry-run, backup before overwrite, templates folder installation, explicit preservation of MCP configuration.
- Regression test script covering repository integrity, schema/sections, templates, secret scan, isolated installer/backup/dry-run.
- Local-first development and release approval protocol documented.

### Changed
- Agent name/version updated to ARL-Governance-Lens 2.0 (version 2.0.0).
- Skill bootstrap now requires user authorization before network installation and pins to a verified release tag/commit (no unpinned main).
- README updated with three user-facing prompt templates and installation guidance.
- Package version bumped to 2.0.0 and test script added.

### Preserved
- Verified process-design, local-ocr, google-workspace-ops, agent-self-evaluation and skill-wrapper bundles.
- ARL-RoleProfile MCP fetch-once caching and install guidance; ARL-CMS, ARL-DMS, ARL-Strategy and system registry integrations.
- Local OCR English + Bangla and evidence limitation guardrails.

### Known limitations / not yet verified
- Authoritative strategy content for JS-rendered group strategy HTML requires live fallback test after publication/authorization; if inaccessible, report limitation.
- Approved ACCL Sales SOP is not present in ARL-DMS index; operational task generation is intentionally excluded; Mode 1 can review draft with draft labeling.
- Completion history / live compliance calendar / due-date sources are not integrated unless available/authorized.
- Cross-client MCP installation and skill wrapper compatibility need client-specific verification.
- Public release/push/tag deliberately not performed; local review and user acceptance pending.

## 3.0.0 — Final enterprise-wide local candidate (17 Dec 2026)

### Added
- Final two-mode architecture: Enterprise-wide Governance Alignment Review and Enterprise-wide Compliance Obligation and Frequency Intelligence.
- Mandatory Lens 3 domain-specific Bangladesh regulatory and internal compliance alignment with hierarchical classification and relevance filtering.
- Six-lens Mode 1 report structure (23 sections) covering organizational context, regulatory/internal compliance matrices, strategic contradiction, cross-document ISO coverage, process, system and role authority.
- Structured one-to-many Compliance Obligation and Frequency data contract: obligations, frequency records with separate frequency types/recurrence/interval/event/relative period/basis, role-obligation relationships and evidence sources.
- Versioned JSON Schema `config/schemas/compliance-obligation-register.schema.json` (v3.0.0), normalized CSV templates, JSON/Markdown templates, schema validator `scripts/validate_register.js`.
- Safe static strategy HTML parser (`scripts/extract_strategy_html.js`) replacing JS VM execution; supports file, `--stdin`, `--text-file`; no `eval`/`new Function`/`vm`.
- Local private strategy source registry template `config/strategy-sources.template.json`; private identifiers removed from agent logic.
- Document validity rules: issue/effective/review/expiry/approval/superseded separated; elapsed review date not called expired.
- Installer v3.0.0 dependency preflight, schema/template installation, migration archive/removal of obsolete task-schedule templates, backup/rollback preservation.
- README with two final prompt templates only.

### Removed / archived (out of final scope)
- Active Mode 3 — Date-based Compliance Task Generation instructions, output structure, checklist and routing.
- Active installed/repo task-schedule templates `compliance-task-schedule.template.md/.csv` (backed up before removal).
- Task scheduling/due-date/overdue/upcoming/completion-history generation instructions from active agent definition and tests.

### Changed
- Agent version 3.0.0; package version 3.0.0.
- Frequency categories expanded and separated by frequency type; deterministic ID recommendation and normalized output contract specified.
- ARL-CMS routing avoids repeated unavailable `cms_check_compliance` calls; reports method unavailable and uses authorized equivalents.
- Security: confidential strategy/paths/config separated into local configuration; third-party licensing notice added.

### Historical
- Previous v1/v2 reports and entries above retained as historical records; v2 active third-mode instructions are no longer active.
