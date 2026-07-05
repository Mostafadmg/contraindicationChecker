# Condition keyword rules

This folder holds **all prescription-condition keyword rules** for the SCR checker.

## Quick start

1. Open `registry.json` — lists every condition and where its files live.
2. Pick a condition folder (e.g. `weight-loss/`).
3. Edit `rules.json` to add or remove keywords.
4. Reload the extension in Chrome.

## Rule file schema (same as Mounjaro / Weight Loss)

Each item in `rules.json` is one screening rule:

```json
{
  "id": "R003",
  "name": "Insulin",
  "category": "medication",
  "keywords": ["Insulin", "Lantus", "NovoRapid"],
  "fail_if_found": true,
  "weight": 1
}
```

| Field | Meaning |
|-------|---------|
| `id` | Unique rule code (e.g. `R003`, `PD-VTE`, `ED-NITRATE`) |
| `name` | Label shown on finding cards |
| `category` | `medication` or `condition` |
| `keywords` | Terms searched in the SCR (case-insensitive) |
| `fail_if_found` | `true` = flag as contraindication when found |
| `weight` | Reserved for future scoring (always `1` today) |

## Weight Loss (Mounjaro / Wegovy) — reference structure

| Rule ID | Name | Category |
|---------|------|----------|
| R003 | Insulin | medication |
| R006 | Medication | medication — GLP-1 overlap, diabetic meds, NTI drugs, anticoagulants, Orlistat, Mysimba |
| R002 | Eating disorders | condition |
| R001 | Pancreatitis | condition |
| R004 | Retinopathy | condition |
| R005 | Other | condition — CKD, cancer, bariatric, cardiovascular, mental health, VTE, pregnancy, etc. |

The large **R005 Other** list is also split into readable groups in `weight-loss/keyword-groups.json` (kidney, oncology, bariatric, cardiovascular, …). Those groups are for the **Keywords reference modal** only — scanning still uses the flat list in `rules.json`.

## Adding a new condition

1. Create a folder: `src/conditions/my-condition/`
2. Add `rules.json` (required), `keyword-groups.json` (optional), `meta.json` (recommended).
3. Register it in `registry.json`:

```json
{
  "id": "my-condition",
  "label": "My Condition",
  "description": "Short description for the side panel",
  "icon": "📋",
  "rulesFile": "src/conditions/my-condition/rules.json",
  "keywordGroupsFile": "src/conditions/my-condition/keyword-groups.json",
  "metaFile": "src/conditions/my-condition/meta.json"
}
```

4. Reload the extension — no code changes needed if paths match `src/conditions/**/*` in `manifest.json`.

## Files per condition

```
weight-loss/
├── rules.json           ← SCR scanner reads this
├── keyword-groups.json  ← UI grouping for “Other” / large rules
└── meta.json            ← SOP-style documentation for prescribers/devs
```

When you receive an updated SOP, update `rules.json` keywords and `meta.json` summaries to match.
