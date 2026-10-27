# Weight Loss

**Condition:** Weight Loss  
**JSON rules:** `src/conditions/weight-loss/rules.json`  
**Keyword groups:** `src/conditions/weight-loss/keyword-groups.json`

**Products:** Mounjaro, Wegovy injection, Wegovy tablets, Foundayo, Ozempic, Orlistat, Mysimba



## Rules

| ID | Name | Category | Summary |
|---|---|---|---|
| R003 | Insulin | medication | Absolute rejection — insulin or insulin-treated diabetes. |
| R006 | Medication | medication | Diabetic meds, GLP-1 overlap, NTI drugs, anticoagulants, orlistat, Mysimba, and related interacting medicines. |
| R002 | Eating disorders | condition | Anorexia, bulimia, binge eating, ARFID. |
| R001 | Pancreatitis | condition | Pancreatitis, gallstones, cholecystectomy, hepatitis, liver transplant. |
| R004 | Retinopathy | condition | Diabetic or macular retinopathy findings. |
| R005 | Other | condition | CKD, cancer, bariatric surgery, cardiovascular, mental health, VTE, pregnancy, and other absolute exclusions. See keyword-groups.json for sub-categories. |

Edit keywords in the JSON files above. This markdown is the human-readable protocol index.

## Product-specific rules (SOP v2.3)

Source: EDM-WM-01 v2.3 §7.10, §7.11 and §9.8. Existing R001–R006 hits still reject all four products. A counsel hit does not change the product verdict.

| Finding | Mounjaro | Wegovy inj | Wegovy tab | Foundayo |
|---|---|---|---|---|
| Any existing R001–R006 hit | ❌ | ❌ | ❌ | ❌ |
| Ritonavir / Paxlovid / cobicistat | ✅ | ✅ | ✅ | ❌ |
| Rifampicin / St John's wort / primidone | ✅ | ✅ | ✅ | ❌ |
| Simvastatin / bosentan / efavirenz / topotecan | ✅ | ✅ | ✅ | ❌ |
| Rosuvastatin 40 mg | ✅ | ✅ | ✅ | ❌ |
| Rosuvastatin (dose not 40 mg / unclear) | ✅ | ✅ | ✅ | ⚠ review |
| Clarithromycin / itraconazole / posaconazole / voriconazole | ✅ | ✅ | ✅ | ⚠ max 9 mg |
| Ketoconazole | ✅ | ✅ | ✅ | ⚠ review |
| Levothyroxine / liothyronine | ✅ | ✅ | ❌ | ✅ |
| Other GLP-1 RA | ⚠ | ⚠ | ⚠ | ⚠ |
| NAION / MEN 2 (new spellings) | ❌ | ❌ | ❌ | ❌ |
| Oral contraceptive | ℹ counsel | ✅ | ✅ | ℹ counsel |
| Liver failure / severe hepatic impairment | ✅* | ✅* | ✅* | ❌ |
| Hypotension / syncope | ✅ | ✅ | ✅ | ⚠ review |
| Nateglinide / saxagliptin (added to R006) | ❌ | ❌ | ❌ | ❌ |

\*Injections: prescriber review per the normal liver-disease process. R005 still contains the broad keywords `liver` and `hepatic`, so those phrases currently reject all four products until that list is narrowed.
