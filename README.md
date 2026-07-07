# EveryDayMeds SCR Pre-Screen

Chrome extension that automates NHS Summary Care Record (SCR) navigation and pre-screens prescriptions against clinical keyword rules.

## Project structure

```
edm-scr-prescreen/
├── manifest.json                 # Extension entry (Chrome requires this at root)
├── keywords-tool.html            # SCR results page (React bundle host)
│
├── src/
│   ├── background/               # Service worker + NHS automation helpers
│   │   ├── service-worker.js     # Main background script
│   │   ├── buildScanResult.js
│   │   ├── findPatientAutomation.js
│   │   └── landingAutomation.js
│   │
│   ├── content/                  # Page scripts injected into Rx + NHS portal
│   │   ├── scripts/              # Legacy entry scripts (manifest content_scripts)
│   │   │   ├── config.js
│   │   │   ├── main-page.js
│   │   │   └── automate-scr.js
│   │   ├── orchestrator.js       # Modern modular NHS pipeline
│   │   └── …                     # findPatient, scan, patientPage, etc.
│   │
│   ├── conditions/               # ★ Prescription condition keyword rules
│   │   ├── registry.json         # Lists all conditions + file paths
│   │   ├── weight-loss/          # Mounjaro / Wegovy (default)
│   │   │   ├── rules.json        # Scan rules (R001–R006)
│   │   │   ├── keyword-groups.json
│   │   │   └── meta.json         # Human-readable rule guide
│   │   ├── period-delay/
│   │   └── erectile-dysfunction/
│   │
│   ├── config/                   # Selectors + shared config (not keyword rules)
│   ├── engine/                   # Keyword scan + BMI extractors
│   ├── lib/                      # DOM, dates, storage helpers
│   └── ui/
│       ├── sidepanel/            # Condition picker (opens from extension icon)
│       ├── result.html / result.js
│       └── …
│
├── compiled/                     # Built UI bundles (keywords-tool, advice, etc.)
└── scripts/                      # Build / patch utilities
```

## How conditions work

1. Prescriber clicks the **extension icon** → side panel opens.
2. They select **Weight Loss**, **Period Delay**, or **Erectile Dysfunction**.
3. Selection is saved to `chrome.storage.local` (`edmSelectedCondition`).
4. When SCR content loads, `compiled/condition-engine.js` fetches the matching `rules.json` and injects it into the keyword scanner.

**Default:** Weight Loss (Mounjaro / Wegovy rules).

## Editing keywords

Each condition folder contains:

| File | Purpose |
|------|---------|
| `rules.json` | Keywords the SCR scanner searches for. Same schema as Mounjaro: `id`, `name`, `category`, `keywords[]`, `fail_if_found`, `weight`. |
| `keyword-groups.json` | Optional sub-groups shown in the Keywords reference modal (for large “Other” rules). |
| `meta.json` | Plain-English guide to what each rule means — for clinicians and developers. |

See `src/conditions/README.md` for the full editing guide.

## Reload after changes

1. Edit the relevant `rules.json` under `src/conditions/<condition>/`.
2. Go to `chrome://extensions` → reload **EveryDayMeds SCR Pre-Screen**.
3. Re-run an SCR check (or switch condition in the side panel to trigger a re-scan).

## Scripts

| Command | Purpose |
|---------|---------|
| `node scripts/patch-keywords-tool.mjs` | Patch compiled bundle for dynamic per-condition rules |
| `node scripts/extract-reference-folder-rules.mjs` | Re-extract weight-loss rules from ReferenceFolder bundle |
