# Operational System Documentation Registry

Used by the `ARL-Governance-Lens` agent (Lens 4 — System alignment).
When a reviewed document references or depends on an operational system listed here, the agent checks the document against that system's documentation.

## Registered systems

| System | Aliases / trigger terms | Documentation file (local) | Drive location | Document date | Scope covered |
|---|---|---|---|---|---|
| Example System | System name, app aliases, process terms that trigger the check | `/absolute/path/to/SYSTEM-COMPLETE-DOCUMENTATION.md` | Folder `<drive-folder-id>`, file `<drive-file-id>` | YYYY-MM-DD | Modules, controllers/endpoints or screens covered |

## Adding a new system

1. Save the documentation locally or place it in a Google Drive folder.
2. Add one row to the table above with: system name, aliases/trigger terms, local path, Drive folder/file ID, document date, scope covered.
3. Update the row when a newer system documentation version replaces it.

## Notes

- One system may have multiple documentation files; list them in the same row separated by `;`.
- The agent must not assume capability across systems; each system is assessed against its own documentation.
- A system documentation snapshot proves capability only — not production configuration, data quality or actual usage.
