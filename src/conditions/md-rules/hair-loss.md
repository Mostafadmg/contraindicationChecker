# EDM-HL-01 — SCR Screening Keyword Library

**Service:** Male Pattern Hair Loss (finasteride 1 mg / topical minoxidil 5%)  
**Purpose:** keyword and pattern set for automated screening of the NHS Summary Care Record before prescriber approval  
**Status:** draft for clinical review — no keyword set should go live without a prescriber having reviewed false-positive behaviour on real records

**JSON (scanner):** `src/conditions/hair-loss/rules.json`  
**Keyword groups (UI):** `src/conditions/hair-loss/keyword-groups.json`  
**Meta:** `src/conditions/hair-loss/meta.json`

---

## How this differs from ED

Hair loss routes **by product**. A boolean cannot express that, so each rule carries an `action`:

| `action` | Meaning | Effect |
|---|---|---|
| `REJECT_SERVICE` | Neither product may be supplied | Consultation declined, refer to GP |
| `REJECT_FINASTERIDE` | Finasteride pathway closed | Minoxidil remains available |
| `REJECT_MINOXIDIL` | Minoxidil pathways closed | Finasteride remains available |
| `FLAG_PRESCRIBER` | Not an exclusion | Surfaced for a recorded decision |
| `FLAG_CONTINUING` | Existing hair-loss treatment | Continuing-patient checks per §8 Step 4 |

`fail_if_found` is `true` for any `REJECT_*` action and `false` for flags (ED matcher compatibility).

**A hit is never a decision.** The matcher surfaces evidence; a prescriber decides every order.

---

## Condition groups (full keywords in rules.json)

1. Whole-service alternative diagnosis — `HL-ALT-DIAGNOSIS`
2. Secondary / systemic cause (flag; escalate if co-occurs with hair-loss terms) — `HL-SECONDARY-CAUSE`
3. Finasteride-only — `HL-PROSTATE`, `HL-BREAST-CA`, `HL-GYNAECOMASTIA`, `HL-LIVER`, `HL-PORPHYRIA`, `HL-MH`, `HL-SEXUAL`, `HL-FERTILITY`, `HL-ALLERGY-FIN`
4. Minoxidil-only — `HL-HTN`, `HL-CV`, `HL-HYPOTENSION`, `HL-PHAEO`, `HL-SCALP`, `HL-ALLERGY-MIN`
5. Medicines — `HL-MED-5ARI-OTHER`, `HL-MED-CONTINUING`, `HL-MED-ANTIHYPERTENSIVE`, `HL-MED-GUANETHIDINE`, `HL-MED-TOPICAL-SCALP`, `HL-MED-CYP3A4`, `HL-MED-DRUG-INDUCED`, `HL-MED-OTHER-FLAG`
6. Numeric observations — `HL-OBS-BP`, `HL-OBS-LABS`

`HL-MH` and `HL-SEXUAL` are date-sensitive (12 months). Undated hits **flag**, they do not auto-reject.

`HL-HTN`: “well controlled / treated / resolved” must **not** suppress the hit.

---

## Negation and family history

- Hair-loss negation **suppresses** the match (does not reject).
- Family history is shown as `FLAG_PRESCRIBER` and never triggers an exclusion.
- Hypertension control qualifiers do not clear `HL-HTN`.

---

## Coverage vs §5

| Exclusion | Rule / action |
|---|---|
| Not androgenetic alopecia | `HL-ALT-DIAGNOSIS` → REJECT_SERVICE |
| Secondary cause | `HL-SECONDARY-CAUSE` (escalate with co-occurrence) |
| Prostate / PSA | `HL-PROSTATE`, `HL-OBS-LABS` PSA → REJECT_FINASTERIDE |
| Breast cancer | `HL-BREAST-CA` → REJECT_FINASTERIDE |
| Hepatic impairment | `HL-LIVER` → REJECT_FINASTERIDE |
| Porphyria | `HL-PORPHYRIA` → REJECT_FINASTERIDE |
| Mental health (12 months) | `HL-MH` → REJECT_FINASTERIDE if dated |
| Sexual health (12 months) | `HL-SEXUAL` → REJECT_FINASTERIDE if dated |
| Hypertension | `HL-HTN`, `HL-OBS-BP`, `HL-MED-ANTIHYPERTENSIVE` → REJECT_MINOXIDIL |
| Cardiovascular disease | `HL-CV` → REJECT_MINOXIDIL |
| Phaeochromocytoma | `HL-PHAEO` → REJECT_MINOXIDIL |
| Scalp abnormality | `HL-SCALP`, `HL-MED-TOPICAL-SCALP` → REJECT_MINOXIDIL |
| Product allergy | `HL-ALLERGY-FIN` / `HL-ALLERGY-MIN` |

Age/sex (under 18, over 65, female, foam ≥50) are consultation/demographics, not SCR keywords.

Prepared for EveryDayMeds / OVIO Ltd. Draft until a prescriber has reviewed false-positive behaviour on real records.
