# Third-Party Skill Notices, Publication Blockers and Authorized Private Installation

| Component | Provenance / origin observed | License / redistribution status | Public distribution decision |
|---|---|---|---|
| `skills/process-design` | Installed from `cbrock84/headcount` via skills CLI; local copy | No explicit license file detected; redistribution right not established | **Excluded from public distribution unless written license verification is obtained.** Install from the authorized private source into `~/.agents/skills/process-design` on each machine. |
| `skills/google-workspace-ops` | ECC-origin skill metadata | No explicit license file detected; redistribution right not established | **Excluded from public distribution unless verified.** Install from authorized private source into `~/.agents/skills/google-workspace-ops`. |
| `skills/agent-self-evaluation` | ECC-origin skill metadata | No explicit license file detected; redistribution right not established | **Excluded from public distribution unless verified.** Install from authorized private source into `~/.agents/skills/agent-self-evaluation`. |
| `skills/local-ocr` | Local OCR skill wrapping scripts derived from internal ARL-DMS (`dms_ocr.py` / `extract_document.py`); labeled MIT in SKILL.md | Origin script ownership/redistribution right not verified | **Excluded from public distribution unless confirmed.** Install from authorized private source into `~/.agents/skills/local-ocr`. |
| `skills/arl-governance-lens` | Local wrapper for this agent | Internal | Publish only with owner approval. |

## Authorized private installation method

Public distribution of ARL-Governance-Lens must exclude the four components listed above (see `config/public-release-manifest.json`). On each authorized machine:

1. Obtain the private skill packages through the authorized internal channel and place them under:
   ```
   ~/.agents/skills/process-design/SKILL.md
   ~/.agents/skills/local-ocr/SKILL.md (+ scripts/)
   ~/.agents/skills/google-workspace-ops/SKILL.md
   ~/.agents/skills/agent-self-evaluation/SKILL.md
   ```
2. Install the public agent package (containing agent, templates, schemas, scripts, and `skills/arl-governance-lens` only). The installer skips existing skill directories and preserves existing MCP/registry/strategy configuration.
3. These four skills are **optional enhancements, not mandatory dependencies**. If one is missing, the agent continues with built-in instructions and records `optional skill not installed — <name>` (never a blocker). Functionality affected: `process-design` enhances Mode 1 Lens 4 (built-in criteria fallback applies); `local-ocr` enables OCR of scanned/image-only documents (otherwise OCR is reported unavailable/not assessed); `google-workspace-ops` is an optional Google Workspace helper (never required; no specific Google account or OAuth dependency); `agent-self-evaluation` is an optional quality self-check. If the user explicitly wants a missing skill installed, the agent asks for authorization before any network installation and installs only from a pinned verified release tag/commit; it never installs from an unpinned public branch.

The ARL MCP dependency manifest `config/mcp-dependencies.json` contains distribution-safe connection templates and approved package sources; it contains no credentials, bearer tokens, API keys or hardcoded user accounts (including any specific Google account/email). `ARL-RoleProfile` requires each user's own token, supplied at install time and stored only in their local configuration outside the repository. Internal organizational identifiers/config are kept in local configuration and templates use placeholders.

## Enforcement of the public-release exclusion

The exclusion is enforced by `scripts/public_release.js`, not only documented:

- `build` copies only permitted components from the working tree (per `config/public-release-manifest.json`), refuses potential secret material, writes `RELEASE_MANIFEST.json` with per-file SHA-256 and, with `--git`, creates a fresh single-commit local repository inside the artifact.
- `verify <dir>` fails if any excluded path/skill appears, if files are unlisted or hashes differ, if required core files are missing, or if secret patterns are detected.
- `check-history` reports excluded components already present in the local repository's git history; this repository's history contains the third-party skill folders, so **public distribution must be built from the sanitized artifact and pushed with fresh history — never by pushing this repository's existing history**.
- `package.json` `files` whitelist contains only `skills/arl-governance-lens`, so packaging excludes the third-party skills.
