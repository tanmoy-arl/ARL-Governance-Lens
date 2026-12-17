# Role-wise Compliance Obligation and Frequency Register — Template (v3.0)

| Field | Detail |
|---|---|
| Schema version | 3.1.0 |
| Organization / level / SBU | |
| Function / department / domain / site | |
| Role Title / Role ID | |
| Role profile source / fetch date / `review_status` | |
| Sources used | ARL-RoleProfile, ARL-CMS, ARL-DMS, authorized laws/regulators, approved policies, contracts, audit/CAPA records |
| Review date | |

## 1. Obligations (one row per obligation; stable ID)

| Obligation ID | Entity | Organizational Level | SBU | Function | Department | Domain | Subdomain | Applicable Site | Role ID | Role Title | Compliance Category | Obligation Description | Required Compliance Action | Legal Instrument or Internal Source | Specific Clause or Section | Source Version | Source Effective Date | Source Approval Status | Applicability | Role Responsibility Classification | Required Compliance Evidence | Escalation Authority | Compliance Risk | Verification Status | Source Reference | Limitations |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|

## 2. Frequency records (one-to-many; separate frequency types)

| Frequency Record ID | Related Obligation ID | Frequency Type (performance / monitoring / inspection / verification / review / reporting / submission / renewal / retention / other) | Original Source Wording or Frequency Description | Recurrence Type (… / calendar_occurrences / retention_period / …) | Interval Value | Interval Unit | Occurrences Per Period | Occurrence Period | Occurrences Minimum | Calendar Recurrence Pattern | Calendar Anchor | Event Trigger | Relative Period | Relative Period Unit | Frequency Basis | Exact Source Reference | Applicability Conditions | Verification Status | Limitations |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|

## 3. Role–obligation relationships

| Relationship ID | Obligation ID | Role ID | Role Title | Responsibility Classification | Authority Source | Verification Status | Limitations |
|---|---|---|---|---|---|---|---|

## 4. Evidence sources

| Source ID | Source Type | Title | Document ID or Reference | Owner | Approval Status | Version | Issue Date | Effective Date | Review Date | Expiry Date | Superseded Status | Retrieval Date | Applicability | Evidence Quality | Verification Status | Limitations |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|

## 5. Discovery log (mandatory — role context is not the obligation source)

| Step | Tool / source | Query or instrument | Result (ids found / retrieved / failed) | Outcome |
|---|---|---|---|---|
| 1 Role context | ARL-RoleProfile | role_id | profile status, functions/domains/activities | context only |
| 2 Regulatory discovery | ARL-CMS | cms_list_requirements / cms_get_requirement / cms_stats | requirement ids + catalogue verification status | ... |
| 3 Authoritative instrument | BDLaws / regulator | Act number + section | verified section text / failed | Verified / Insufficient evidence |
| 4 Internal discovery | ARL-DMS | search queries | document ids, approval, applicability | approved coverage / comparative only / unavailable |
| 5 Cross-map | — | obligation → role / entity / site | applicability result | included / excluded / provisional |

Evidence-source composition (counts by sourceType): regulatory instrument = ___ · ARL-CMS requirement = ___ · internal policy/SOP = ___ · role profile/JD = ___ · other = ___.

## 6. Coverage and status summary

| Total obligations | Confirmed approved | Draft/proposed | Unverified/insufficient | Frequency records | Roles assessed | Roles unverified | Excluded/blocked | Missing source documents |
|---|---|---|---|---|---|---|---|---|

## 7. Outputs and validation

- Markdown: this document
- CSV bundle: obligations, frequency records, role-obligation relationships, evidence sources
- JSON: validated against `compliance-obligation-register.schema.json` (schemaVersion 3.1.0)
- No actual due dates, overdue status, completion history or scheduling fields are included.
