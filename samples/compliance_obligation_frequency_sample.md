# Compliance Obligation and Frequency Register — Sample (v3.1.0)
- Organization: ARL Group / Group / ESG & Sustainability
- Role: ESG & Sustainability Lead (`esg.esg-sustainability-lead`) — auto-generated pending sign-off
- Generated: 2026-12-17
- Schema: 3.1.0 (validated JSON + normalized CSV bundle) — retention duration is distinct from recurring frequency; occurrence counts within a period supported

## Obligations
| Obligation ID | Domain | Description | Source | Approval | Role Classification | Verification |
|---|---|---|---|---|---|---|
| OBL-9FAB6C9AE6DE | Environmental Compliance | Maintain Environmental Clearance and operate within its conditions | ARL-CMS Environmental Clearance; Bangladesh Environment Conservation Act 1995; Environment Conservation Rules 2023 | unverified | Oversight | Partially verified |
| OBL-E5E43D33E53B | Environmental Compliance | পরিবেশগত ছাড়পত্র ও বর্জ্য ব্যবস্থাপনা — Prevent untreated effluent discharge and monitor effluent | ARL-CMS Effluent Treatment; Environment Conservation Rules 2023 | unverified | Oversight | Partially verified |
| OBL-359A10748A3B | Environmental Compliance | Maintain environmental aspects register, operational control and monitoring | ISO 14001 clause family §6.1.2, §8.1, §9.1.1 (role profile §5) | standard reference — edition verification unverified | Accountable owner | Partially verified |
| OBL-D5D3F4ADE40F | ESG Reporting | Publish annual Sustainability Report within 120 calendar days of fiscal year-end | Internal procedure PROC-2025-009 §4.1-4.3 (approval unverified) | unverified | Responsible executor | Unverified |
| OBL-A5498989D776 | Environmental Compliance | Notify regulator within 5 business days after a reportable spill event | Bangladesh Environment Conservation Act 1995 (sample reference) | unverified | Escalation owner | Partially verified |
| OBL-353B2C957B4B | Records | Record keeping is continuous | Approved internal policy P-5 (sample) | unverified | Contributor | Unverified |

## Frequency records (separate frequency types, one-to-many; retention duration vs recurrence; occurrence counts)
| Frequency ID | Obligation ID | Type | Source wording | Recurrence | Interval | Basis | Verification |
|---|---|---|---|---|---|---|---|
| FR-0469A0BD1BB8 | OBL-9FAB6C9AE6DE | renewal | Environmental Clearance renewed annually; renewal before expiry | annual | 1 year | licence_or_permit_condition | Partially verified |
| FR-0957CA05E730 | OBL-9FAB6C9AE6DE | monitoring | Validity monitoring monthly under approved internal procedure | monthly | 1 month | approved_internal_policy | Unverified |
| FR-8A61C60C0324 | OBL-E5E43D33E53B | monitoring | Effluent monitoring performed monthly | monthly | 1 month | approved_internal_policy | Partially verified |
| FR-53EB0EDE4163 | OBL-E5E43D33E53B | inspection | ETP inspection every 30 days | interval_days | 30 days | approved_sop | Unverified |
| FR-F1A1A1FB2919 | OBL-E5E43D33E53B | reporting | Environmental compliance report submitted quarterly | quarterly | 1 quarter | approved_internal_policy | Unverified |
| FR-E286984530C9 | OBL-359A10748A3B | verification | Internal IMS audit every two years | multi_year | 2 years | applicable_management_standard | Unverified |
| FR-A66063AEFDBA | OBL-359A10748A3B | review | Management review half-yearly | half_yearly | 6 months | approved_management_decision | Unverified |
| FR-1C5D0E939627 | OBL-359A10748A3B | inspection | Weekly site inspection under approved local procedure | weekly | 1 week | approved_sop | Unverified |
| FR-8C0D494A395D | OBL-D5D3F4ADE40F | reporting | Sustainability Report published annually within 120 calendar days of fiscal year-end | annual | 1 year | approved_internal_policy | Unverified |
| FR-2D2342F5CA26 | OBL-A5498989D776 | reporting | Notify regulator within 5 business days after a reportable spill event | event_triggered |   | statutory_or_regulatory | Partially verified |
| FR-A569426CC6FA | OBL-353B2C957B4B | performance | Record keeping is continuous | continuous |   | approved_internal_policy | Unverified |
| FR-3F57FA50BCD8 | OBL-359A10748A3B | monitoring | Monitoring frequency not specified in the applicable regulation | not_specified |   | not_specified | Insufficient evidence |
| FR-0B7CF49EDB01 | OBL-353B2C957B4B | retention | VAT-related records (invoices and registers) must be preserved for 5 years for audit | retention_period | 5 years | statutory_or_regulatory | Unverified — synthetic sample |
| FR-95B8526895B8 | OBL-359A10748A3B | inspection | Site inspection performed at least twice per calendar month under approved local procedure | calendar_occurrences (2 per calendar_month, minimum) | — | approved_sop | Unverified — synthetic sample |

## Evidence sources
| Source ID | Title | Approval | Review date | Expiry date | Verification |
|---|---|---|---|---|---|
| SRC-ARL-CMS-ENV | Environmental Clearance / Effluent Treatment / ISO 14001 requirements | catalogue reference — applicability validation required |  |  | Partially verified |
| SRC-ARL-RP-ESG | ESG & Sustainability Lead role profile | unverified — auto-generated pending functional owner sign-off |  |  | Unverified |
| SRC-PROC-2025-009 | PROC-2025-009 Implementing Sustainability & Social Responsibility Procedure | unverified |  |  | Unverified |
| SRC-GH-POLICY-SAMPLE | Grievance Handling Policy ARL/HR/GHP/01/02 v01 | approval unverified | 2024-12-31 |  | Unverified |

## Limitations
- Sample register built from retrieved ARL-RoleProfile/CMS/DMS evidence plus clearly marked synthetic frequency rows for schema demonstration.
- No actual due dates, overdue status, completion history or scheduling fields included.
- Review date elapsed is reported as requiring confirmation, not automatically expired.
