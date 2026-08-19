/**
 * Build PE protocol-advice.json + compiled advice data from EDM-PE-01 excerpts.
 * Source document: EDM-PE-01 Premature Ejaculation Prescribing Protocol.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rules = JSON.parse(
  fs.readFileSync(path.join(root, 'src/conditions/premature-ejaculation/rules.json'), 'utf8'),
);

/** Protocol text keyed by rule id — wording taken from EDM-PE-01. */
const PROTOCOL = {
  'PE-CV-CARDIAC': {
    protocolSection: 'S5',
    conditionLabel: 'Heart conditions: angina, chest pain, heart failure, irregular heartbeat, heart attack, or narrowing of a heart valve',
    protocolOutcome: 'REJECT',
    basis: 'BNF contraindication: “significant cardiac disease”',
    summary: 'Reject. BNF contraindicates significant cardiac disease for dapoxetine.',
    rationale:
      'This list operationalises what the BNF’s “significant cardiac disease” contraindication covers in practice; dapoxetine also carries its own cardiovascular caution profile (hypotension, syncope, rare arrhythmia). Decline and signpost to GP.',
    rejectIf: [
      'Angina, chest pain, heart failure, irregular heartbeat, heart attack, or valvular narrowing on history/SCR',
      'Any disclosure that maps to significant cardiac disease',
    ],
  },
  'PE-CV-HYPOTENSION': {
    protocolSection: 'S5',
    conditionLabel: 'Low blood pressure (below 90/50) or a tendency to faint or feel light-headed on standing',
    protocolOutcome: 'REJECT',
    basis: 'BNF contraindications: “postural hypotension”, “history of syncope”; SmPC pre-treatment screening calls for a formal orthostatic test',
    summary: 'Reject. Postural hypotension / orthostatic intolerance — remote pathway cannot perform the SmPC orthostatic test.',
    rationale:
      'Postural hypotension and history of syncope are named BNF contraindications. The SmPC’s recommended safeguard — an in-person supine/standing blood pressure and pulse test before first prescribing — cannot be performed remotely (Section 1), so this service relies on self-reported history and declines rather than proceeding on an unverified answer.',
    rejectIf: [
      'BP below 90/50',
      'Tendency to faint or feel light-headed on standing',
      'Postural / orthostatic hypotension on SCR',
    ],
  },
  'PE-CV-SYNCOPE-RECURRENT': {
    protocolSection: 'S5',
    conditionLabel: 'Recurrent fainting (Syncope)',
    protocolOutcome: 'REJECT',
    basis: 'BNF contraindication: “history of syncope”',
    summary: 'Reject. Recurrent or unexplained syncope is a named BNF contraindication.',
    rationale:
      'Directly matches a named BNF contraindication; duplicated deliberately alongside the low blood pressure/light-headedness question for clarity. SCR wording suggesting recurrent, unexplained, or cardiac syncope blocks supply.',
    rejectIf: ['Recurrent syncope', 'Unexplained syncope', 'History of syncope without a clear benign trigger'],
  },
  'PE-CV-SYNCOPE-SINGLE': {
    protocolSection: 'S5 / S9',
    conditionLabel: 'Isolated vasovagal syncope with identified trigger (flagged tier)',
    protocolOutcome: 'FLAG',
    basis: 'BNF “history of syncope” — two-tier SCR rule; S9 framework not algorithm',
    summary: 'Flag for prescriber review. Isolated triggered vasovagal syncope is the softer tier of the two-tier syncope rule.',
    rationale:
      'Recurrent/unexplained syncope rejects. A single, clearly triggered vasovagal episode may be judged within the protocol’s framework rather than automatic decline — record reasoning. Escalate to reject if recurrent keywords also match.',
    rejectIf: [],
    askPatient: ['Was this a single vasovagal episode with a clear trigger?', 'Any recurrent or unexplained fainting?'],
  },
  'PE-CV-HYPERTENSION-TREATED': {
    protocolSection: 'S7',
    conditionLabel: 'Medicines that lower blood pressure or cause vasodilation / treated hypertension',
    protocolOutcome: 'REJECT',
    basis: 'S7 blood-pressure-lowering medicines — SERVICE-LEVEL POLICY',
    summary: 'Reject. Treated hypertension implies BP-lowering medicines that add to dapoxetine’s orthostatic risk.',
    rationale:
      'Dapoxetine causes dose-related postural hypotension and syncope (Section 6). Any medicine that independently lowers blood pressure is additive. This service cannot perform the SmPC’s recommended supine-and-standing BP test, so it declines rather than counselling.',
    rejectIf: ['Treated hypertension on SCR', 'Current antihypertensive therapy'],
  },
  'PE-BP-NUMERIC': {
    protocolSection: 'S5',
    conditionLabel: 'Low blood pressure (below 90/50)',
    protocolOutcome: 'REJECT',
    basis: 'BNF postural hypotension / SmPC orthostatic screening gap',
    summary: 'Reject when recorded BP is below 90/50 (or equivalent low reading triggering the numeric rule).',
    rationale:
      'Named BNF contraindication territory. Remote service cannot verify orthostatic reserve with the SmPC’s recommended in-person test, so low recorded BP blocks supply.',
    rejectIf: ['Systolic < 90 or diastolic < 50 on SCR reading matching the PE numeric rule'],
  },
  'PE-BP-POSTURAL-TEXT': {
    protocolSection: 'S1 / S12',
    conditionLabel: 'Recorded postural blood pressure assessment (orthostatic screening gap)',
    protocolOutcome: 'FLAG',
    basis: 'Section 1 / 12 — inability to perform SmPC orthostatic test is the largest known pathway gap',
    summary: 'Flag. Postural BP text on SCR highlights the orthostatic screening gap — review before supply.',
    rationale:
      'Inability to perform the SmPC’s recommended in-person orthostatic test is the single largest known gap between this protocol and intended safe use (Section 12). A recorded postural assessment should prompt careful review of values and symptoms.',
    askPatient: ['Confirm latest lying/standing BP and symptoms on standing'],
  },
  'PE-PSY-CONDITION': {
    protocolSection: 'S5',
    conditionLabel: 'History of depression (severe), mania, bipolar disorder, or schizophrenia',
    protocolOutcome: 'REJECT',
    basis: 'BNF contraindications for severe depression / mania / bipolar; schizophrenia SERVICE-LEVEL POLICY',
    summary: 'Reject. Severe depression, mania, bipolar disorder, or schizophrenia (service policy).',
    rationale:
      'Severe depression, mania and bipolar disorder are named BNF contraindications. Schizophrenia is not itself named in the BNF list for dapoxetine, but this service declines it as a precaution given the serotonergic/psychiatric-symptom profile and interaction risk with antipsychotics such as thioridazine (Section 7).',
    rejectIf: ['Severe depression', 'Mania', 'Bipolar disorder', 'Schizophrenia'],
  },
  'PE-PSY-SELFHARM': {
    protocolSection: 'S5 / S6',
    conditionLabel: 'Self-harm / suicidality (psychiatric safety)',
    protocolOutcome: 'REJECT',
    basis: 'S5 severe depression; S6 — discontinue if psychiatric disorder develops; S8 / S11 safety-netting',
    summary: 'Reject. Self-harm or suicidality signals block remote dapoxetine supply.',
    rationale:
      'Aligned with severe-depression contraindication and counselling that mood changes or thoughts of self-harm require stopping and seeking medical help immediately (Sections 6, 8, 11).',
    rejectIf: ['Self-harm', 'Suicidal ideation or attempt', 'Active psychiatric crisis markers on SCR'],
  },
  'PE-PSY-HISTORICAL': {
    protocolSection: 'S9',
    conditionLabel: 'Resolved single episode of non-severe depression (worked scenario 5)',
    protocolOutcome: 'FLAG',
    basis: 'BNF wording is “history of severe depression” — prescriber judgement; record reasoning',
    summary: 'Flag for review. Resolved, non-severe historical depression is not an automatic reject under S9 scenario 5.',
    rationale:
      'A 33-year-old with a single treated episode five years ago, fully resolved and not on antidepressants: under the BNF’s own wording the contraindication is specifically “history of severe depression”. Judgement whether a resolved non-severe episode meets that bar sits within this protocol’s framework; keep recorded reasoning (Section 1 — framework, not algorithm).',
    askPatient: ['Was the episode severe?', 'Current mood and antidepressants?'],
  },
  'PE-NEURO-EPILEPSY': {
    protocolSection: 'S5',
    conditionLabel: 'Epilepsy',
    protocolOutcome: 'REJECT',
    basis: 'BNF: uncontrolled epilepsy contraindication; controlled epilepsy caution — SERVICE-LEVEL POLICY to decline all',
    summary: 'Reject any epilepsy history — service cannot verify seizure control remotely.',
    rationale:
      'The BNF only contraindicates uncontrolled epilepsy outright; controlled epilepsy is a caution (discontinue if convulsions develop). This service cannot verify seizure control remotely, so it declines any history of epilepsy rather than attempt that distinction.',
    rejectIf: ['Epilepsy', 'Seizure disorder', 'Convulsions on history'],
  },
  'PE-LIVER': {
    protocolSection: 'S5',
    conditionLabel: 'Moderate or severe liver problems',
    protocolOutcome: 'REJECT',
    basis: 'BNF: avoid in moderate to severe hepatic impairment',
    summary: 'Reject. Moderate/severe hepatic impairment — disclosed liver problems declined because severity cannot be verified remotely.',
    rationale:
      'Direct BNF contraindication for moderate to severe hepatic impairment. Mild impairment is not addressed by that wording; disclosed liver problems of any stated severity are declined because severity cannot be verified remotely.',
    rejectIf: ['Moderate or severe liver disease', 'Cirrhosis / hepatic impairment on SCR'],
  },
  'PE-RENAL': {
    protocolSection: 'S5',
    conditionLabel: 'Kidney problems',
    protocolOutcome: 'REJECT',
    basis: 'BNF: caution CrCl 30–80; avoid if under 30 — remote service declines any disclosed kidney problem',
    summary: 'Reject. Any disclosed kidney problem — severity cannot be verified without a blood test this service does not routinely require.',
    rationale:
      'Renal impairment severity cannot be verified without a blood test this service does not routinely require. Any disclosed kidney problem is declined rather than risk unrecognised severe impairment, where dapoxetine should be avoided.',
    rejectIf: ['Kidney / renal disease on history or SCR'],
  },
  'PE-RENAL-NUMERIC': {
    protocolSection: 'S5',
    conditionLabel: 'Kidney problems (numeric eGFR)',
    protocolOutcome: 'REJECT',
    basis: 'BNF renal dosing — avoid if CrCl under 30; caution 30–80',
    summary: 'Reject when eGFR/CrCl on SCR triggers the PE renal numeric rule (severe impairment / unverified risk).',
    rationale:
      'BNF advises caution if creatinine clearance 30–80 mL/min and avoid if under 30. Numeric hits that indicate unsafe or unverifiable renal status block supply.',
    rejectIf: ['eGFR/CrCl matching PE-RENAL-NUMERIC threshold'],
  },
  'PE-EYE-GLAUCOMA': {
    protocolSection: 'S5',
    conditionLabel: 'History of glaucoma, told you are at increased risk of glaucoma, or raised intraocular pressure',
    protocolOutcome: 'REJECT',
    basis: 'BNF caution: susceptibility to angle-closure glaucoma — SERVICE-LEVEL POLICY to decline',
    summary: 'Reject. Glaucoma / raised IOP / told at increased risk — eye examination cannot be provided remotely.',
    rationale:
      'The BNF lists this as a caution requiring clinical judgement, not an absolute contraindication. This service declines rather than proceeds, since angle-closure glaucoma risk needs an eye examination this pathway cannot provide. Family-history “at increased risk” remains reject (unlike other family-history downgrades).',
    rejectIf: ['Glaucoma', 'Raised IOP', 'Told at increased risk of glaucoma (including family history wording)'],
  },
  'PE-EYE-DROPS': {
    protocolSection: 'S5',
    conditionLabel: 'Topical glaucoma treatments (corroborating signal)',
    protocolOutcome: 'REJECT',
    basis: 'S5 glaucoma exclusion — corroborating medication signal',
    summary: 'Reject. Glaucoma eye drops corroborate the S5 glaucoma / raised-IOP exclusion.',
    rationale:
      'Topical glaucoma treatments on the SCR support that the patient has glaucoma or raised IOP needing examination this pathway cannot provide — decline per Section 5 service policy.',
    rejectIf: ['Active topical glaucoma therapy on SCR'],
  },
  'PE-HAEM-BLEEDING': {
    protocolSection: 'S5',
    conditionLabel: 'History of bleeding or blood-clotting problems',
    protocolOutcome: 'REJECT',
    basis: 'BNF caution: bleeding disorders — SERVICE-LEVEL POLICY to decline rather than caution',
    summary: 'Reject. Bleeding/clotting disorders — remote pathway cannot grade severity.',
    rationale:
      'The BNF lists this as a caution, not an absolute contraindication, reflecting bleeding-risk interaction between serotonergic drugs and clotting. This service declines rather than proceeds with caution.',
    rejectIf: ['Bleeding disorder', 'Clotting disorder', 'Significant haemorrhage history'],
  },
  'PE-URO-PROSTATE': {
    protocolSection: 'S5',
    conditionLabel: 'Prostate problems',
    protocolOutcome: 'REJECT',
    basis: 'SERVICE-LEVEL POLICY — not a named BNF/SmPC contraindication for dapoxetine',
    summary: 'Reject. Prostate problems — may mimic PE/urinary symptoms; tamsulosin interaction risk (S7).',
    rationale:
      'Prostate disease is not itself listed as a dapoxetine contraindication. It is included because prostate conditions can cause or mimic ejaculatory and urinary symptoms that need proper assessment, and because tamsulosin (common BPH treatment) has a genuine additive hypotension interaction with dapoxetine (Section 7).',
    rejectIf: ['Prostate disease / BPH / prostate cancer markers on SCR'],
  },
  'PE-URO-GU': {
    protocolSection: 'S5',
    conditionLabel: 'Pain whilst ejaculating, or difficulty or pain passing urine',
    protocolOutcome: 'REJECT',
    basis: 'EAU guidelines as summarised in NICE ESNM40',
    summary: 'Reject. Dysuria or pain on ejaculation points away from straightforward PE and needs assessment first.',
    rationale:
      'EAU guidelines state that a genitourinary infection (for example prostatitis) or other cause should be identified and treated first; dysuria or pain on ejaculation needs assessment this pathway cannot provide.',
    rejectIf: ['Pain on ejaculation', 'Dysuria / difficulty passing urine'],
  },
  'PE-URO-ED': {
    protocolSection: 'S5',
    conditionLabel: 'Difficulty getting or keeping an erection (erectile dysfunction), whether currently treated or untreated',
    protocolOutcome: 'REJECT',
    basis: 'EAU (untreated ED); SERVICE-LEVEL POLICY for treated ED; SmPC PDE5 interaction',
    summary: 'Reject. ED — treated or untreated — is excluded from this PE pathway.',
    rationale:
      'EAU guidance: erectile dysfunction should be identified and treated before premature ejaculation, because PE is frequently secondary to it. Treated ED is also excluded because PDE5 inhibitors are a named contraindication to dapoxetine on syncope grounds (Section 7) and cannot be co-prescribed.',
    rejectIf: ['Erectile dysfunction (treated or untreated)'],
  },
  'PE-METAB-GALACTOSE': {
    protocolSection: 'S5',
    conditionLabel: 'Galactose intolerance, Lapp lactase deficiency, or glucose-galactose malabsorption',
    protocolOutcome: 'REJECT',
    basis: 'Standard excipient-based contraindication (lactose in film-coated tablets)',
    summary: 'Reject. Hereditary galactose/lactose-related disorders — tablet excipient contraindication.',
    rationale:
      'Standard safety wording for film-coated tablets that contain lactose as an excipient, consistent with other oral medicines in this class of consultation question.',
    rejectIf: ['Galactose intolerance', 'Lapp lactase deficiency', 'Glucose-galactose malabsorption'],
  },
  'PE-METAB-THYROID': {
    protocolSection: 'S5',
    conditionLabel: 'Thyroid dysfunction (acquired PE indicator — proposed)',
    protocolOutcome: 'FLAG',
    basis: 'Proposed acquired-PE row — flag for prescriber review',
    summary: 'Flag. Thyroid dysfunction may indicate acquired PE needing wider assessment.',
    rationale:
      'Acquired PE can be secondary to endocrine or other medical causes. Thyroid dysfunction on SCR should prompt review that the licensed PE diagnosis and exclusion pathway still hold.',
    askPatient: ['Is PE lifelong or acquired?', 'Thyroid status and treatment'],
  },
  'PE-MED-MAOI': {
    protocolSection: 'S7',
    conditionLabel: 'Monoamine oxidase inhibitors (e.g. selegiline, moclobemide, phenelzine) and linezolid (a weak MAOI)',
    protocolOutcome: 'REJECT',
    basis: 'SmPC (via ESNM40): named contraindicated class',
    summary: 'Reject. MAOIs / linezolid — named contraindication; washout not managed remotely.',
    rationale:
      'Named contraindicated class. A washout period is typically required either side of MAOI use with any serotonergic drug; this service declines outright rather than attempt to manage timing remotely.',
    rejectIf: ['Current or recent MAOI / linezolid'],
  },
  'PE-MED-ANTIDEPRESSANT': {
    protocolSection: 'S7',
    conditionLabel: 'SSRIs, SNRIs, TCAs and other antidepressants',
    protocolOutcome: 'REJECT',
    basis: 'SmPC (via ESNM40): concomitant SSRIs/TCAs contraindicated; SNRIs by class extension',
    summary: 'Reject. Antidepressants of all classes — serotonin syndrome / named contraindications.',
    rationale:
      'Concomitant SSRIs are contraindicated because of additive serotonergic effects and risk of serotonin syndrome. SNRIs carry the same risk by class extension. TCAs are a named contraindicated class.',
    rejectIf: ['SSRI, SNRI, TCA or other antidepressant on SCR'],
  },
  'PE-MED-ANTIPSYCHOTIC': {
    protocolSection: 'S7',
    conditionLabel: 'Thioridazine and lithium (service extension to antipsychotics class)',
    protocolOutcome: 'REJECT',
    basis: 'SmPC names thioridazine; lithium linked to bipolar contraindication + serotonergic risk',
    summary: 'Reject. Thioridazine, lithium, and service extension to antipsychotics.',
    rationale:
      'SmPC names thioridazine specifically as contraindicated. Lithium is included because it is typically prescribed for bipolar disorder (itself a dapoxetine contraindication in Section 5) and carries recognised serotonergic-interaction risk with SSRIs generally. Service extends caution across antipsychotics listed in consultation Step 6.',
    rejectIf: ['Thioridazine', 'Lithium', 'Antipsychotic medicines on SCR'],
  },
  'PE-MED-TRIPTAN': {
    protocolSection: 'S7',
    conditionLabel: 'Triptans (e.g. sumatriptan, rizatriptan, zolmitriptan)',
    protocolOutcome: 'REJECT',
    basis: 'Class-wide serotonin syndrome risk with SSRIs — precautionary reject',
    summary: 'Reject. Triptans — recognised serotonin syndrome risk with SSRIs.',
    rationale:
      'Recognised class-wide serotonin syndrome risk with SSRIs; not named specifically in the ESNM40 SmPC excerpt but a well-established interaction for this drug class, applied as a precaution. Cross-clinic note: EDM-MIG-01.',
    rejectIf: ['Triptan therapy on SCR'],
  },
  'PE-MED-SEROTONERGIC-OTHER': {
    protocolSection: 'S7',
    conditionLabel: "St John's Wort, tryptophan, tramadol and other serotonergic agents",
    protocolOutcome: 'REJECT',
    basis: 'SmPC herbal serotonergic products; tramadol serotonin + seizure-threshold risk',
    summary: 'Reject. St John’s Wort, L-tryptophan, tramadol and related serotonergic agents.',
    rationale:
      'SmPC contraindicates herbal/medicinal products with serotonergic effects. Tramadol inhibits serotonin and noradrenaline reuptake, creating serotonin syndrome risk with any SSRI, and independently lowers seizure threshold — additive with dapoxetine’s SSRI-class effect.',
    rejectIf: ["St John's Wort", 'L-tryptophan', 'Tramadol / serotonergic opioids'],
  },
  'PE-MED-CYP3A4-POTENT': {
    protocolSection: 'S7',
    conditionLabel: 'Potent CYP3A4 inhibitors (macrolides, azoles, HIV protease inhibitors)',
    protocolOutcome: 'REJECT',
    basis: 'BNF: avoid potent CYP3A4 inhibitors unless verified extensive CYP2D6 metaboliser',
    summary: 'Reject. Potent CYP3A4 inhibitors — genotype-dependent exception cannot be verified remotely.',
    rationale:
      'BNF: avoid with concurrent use of potent inhibitors of CYP3A4, except in patients verified as extensive CYP2D6 metabolisers (where a 30 mg cap applies) — a distinction this service cannot verify remotely, so it declines outright.',
    rejectIf: ['Erythromycin/clarithromycin/telithromycin', 'Ketoconazole/itraconazole/fluconazole/voriconazole', 'Ritonavir/atazanavir/nelfinavir/saquinavir etc.'],
  },
  'PE-MED-CYP3A4-MODERATE': {
    protocolSection: 'S7',
    conditionLabel: 'Moderate CYP3A4 inhibitors (e.g. some antifungals, nefazodone, verapamil, diltiazem)',
    protocolOutcome: 'REJECT',
    basis: 'BNF: max 30 mg with moderate inhibitors unless CYP2D6 status verified — service declines',
    summary: 'Reject. Moderate CYP3A4 inhibitors — cannot verify CYP2D6 status for 30 mg-only pathway.',
    rationale:
      'Manufacturer advises a maximum 30 mg dose with moderate CYP3A4 inhibitors unless CYP2D6 metaboliser status is verified. As this service cannot verify genotype, it declines rather than attempt a 30 mg-only pathway. Aprepitant is also treated under this CYP3A4 policy (Section 7).',
    rejectIf: ['Moderate CYP3A4 inhibitor on SCR (e.g. verapamil, diltiazem, aprepitant)'],
  },
  'PE-MED-NITRATE': {
    protocolSection: 'S7',
    conditionLabel: 'Nitrates and nitric oxide donors / vasodilators',
    protocolOutcome: 'REJECT',
    basis: 'S7 BP-lowering and vasodilating medicines — SERVICE-LEVEL POLICY',
    summary: 'Reject. Nitrates / NO donors add to dapoxetine’s postural hypotension and syncope risk.',
    rationale:
      'Dapoxetine causes dose-related postural hypotension and syncope. Any medicine that independently lowers blood pressure or causes vasodilation is additive. Without the SmPC orthostatic test, the service declines.',
    rejectIf: ['Nitrate or nitric oxide donor therapy'],
  },
  'PE-MED-ALPHA': {
    protocolSection: 'S7',
    conditionLabel: 'Alpha-blockers for prostate symptoms or blood pressure (e.g. tamsulosin, doxazosin)',
    protocolOutcome: 'REJECT',
    basis: 'Additive orthostatic hypotension risk with dapoxetine',
    summary: 'Reject. Alpha-blockers — additive orthostatic hypotension with dapoxetine.',
    rationale:
      'Additive orthostatic hypotension risk with dapoxetine’s own postural hypotension profile (Section 6). Applies whether prescribed for prostate symptoms or for blood pressure.',
    rejectIf: ['Tamsulosin, doxazosin or other alpha-blocker'],
  },
  'PE-MED-BP': {
    protocolSection: 'S7',
    conditionLabel: 'Antihypertensives and medicines affecting heart rate or rhythm (e.g. digoxin, beta-blockers)',
    protocolOutcome: 'REJECT',
    basis: 'S7 BP-lowering / rate-control medicines — SERVICE-LEVEL POLICY',
    summary: 'Reject. Antihypertensives and rate/rhythm medicines — additive cardiac/hypotension risk.',
    rationale:
      'Not always specifically named in the SmPC excerpt, but a reasonable precaution given dapoxetine’s cardiac and hypotension cautions and that this service already declines significant cardiac disease (Section 5). Beta-blockers, digoxin and other antihypertensives are declined.',
    rejectIf: ['Antihypertensive', 'Beta-blocker', 'Digoxin / rate-control agent'],
  },
  'PE-MED-PDE5': {
    protocolSection: 'S7',
    conditionLabel: 'Phosphodiesterase type 5 inhibitors for erectile dysfunction',
    protocolOutcome: 'REJECT',
    basis: 'SmPC (via ESNM40): do not use with PDE5 inhibitors — increased syncope risk',
    summary: 'Reject. PDE5 inhibitors — named contraindication (syncope / orthostatic tolerance).',
    rationale:
      'Dapoxetine should not be used in men taking PDE5 inhibitors, as the combination increases the risk of syncope. Also reflects that dapoxetine is not a treatment for ED and should not be combined with ED medicines. Cross-clinic: EDM-ED-01.',
    rejectIf: ['Sildenafil, tadalafil, vardenafil or other PDE5 inhibitor'],
  },
  'PE-MED-ANTICOAG': {
    protocolSection: 'S7',
    conditionLabel: 'Warfarin, and NSAIDs/aspirin / anticoagulants and antiplatelets',
    protocolOutcome: 'REJECT',
    basis: 'SSRIs increase bleeding risk with anticoagulants/NSAIDs; consistent with S5 bleeding decline',
    summary: 'Reject. Warfarin, NSAIDs, aspirin, antiplatelets — bleeding-risk consistency with S5.',
    rationale:
      'SSRIs, including dapoxetine, are recognised to increase bleeding risk in combination with anticoagulants and NSAIDs. Given this service already declines any history of bleeding or clotting problems (Section 5), disclosed warfarin or regular NSAID use is treated as a reject rather than a caution.',
    rejectIf: ['Warfarin / DOAC', 'Regular NSAID', 'Antiplatelet (e.g. clopidogrel)'],
  },
  'PE-MED-ASPIRIN-LOWDOSE': {
    protocolSection: 'S7',
    conditionLabel: 'Low-dose aspirin (split pending Clinical Lead decision)',
    protocolOutcome: 'REJECT',
    basis: 'S7 warfarin/NSAID/aspirin row — currently reject; may move to counsel later',
    summary: 'Reject (current policy). Low-dose aspirin tagged separately for possible future Clinical Lead change to counsel.',
    rationale:
      'Grouped with warfarin/NSAID/aspirin bleeding-risk reject for consistency with Section 5. Held as its own rule so Clinical Lead can switch outcome to counsel without losing SCR detection.',
    rejectIf: ['Low-dose aspirin on SCR'],
  },
  'PE-MED-SEDATIVE': {
    protocolSection: 'S8 Step 6',
    conditionLabel: 'Prescribed sedatives / benzodiazepines (consultation medicines list)',
    protocolOutcome: 'REJECT',
    basis: 'Consultation Step 6 lists benzodiazepines with recreational drugs — separated in SCR library',
    summary: 'Reject. Prescribed sedatives/benzodiazepines on the Step 6 exclusion list.',
    rationale:
      'Consultation Step 6 asks about recreational drugs including benzodiazepines. Prescribed sedatives are separated in the SCR keyword library but still block the remote pathway where they increase drowsiness/syncope risk alongside dapoxetine.',
    rejectIf: ['Benzodiazepine or prescribed sedative on SCR'],
  },
  'PE-MED-RECREATIONAL': {
    protocolSection: 'S7 / S8 Step 6',
    conditionLabel: 'Recreational drugs (e.g. MDMA/ecstasy, amphetamines, LSD, other narcotics)',
    protocolOutcome: 'REJECT',
    basis: 'SmPC (via ESNM40): do not combine dapoxetine with recreational drugs',
    summary: 'Reject. Recreational drugs — SmPC advice; several carry serotonin syndrome risk.',
    rationale:
      'Patients should be advised not to combine dapoxetine with recreational drugs. Several (MDMA, amphetamines) carry an additional specific serotonin syndrome risk.',
    rejectIf: ['Recreational drug use disclosed on SCR/history'],
  },
  'PE-COUNSEL-ALCOHOL': {
    protocolSection: 'S7',
    conditionLabel: 'Alcohol',
    protocolOutcome: 'COUNSEL',
    basis: 'SmPC (via ESNM40): do not combine with alcohol — counselling point, not decline',
    summary: 'Counsel — do not combine dapoxetine with alcohol (dizziness, drowsiness, syncope risk).',
    rationale:
      'Patients should be advised not to combine dapoxetine with alcohol, as both can cause drowsiness and additively increase the risk of dizziness or syncope. This service treats alcohol as a counselling point rather than an outright decline, consistent with the consultation script (warning, not a block) — but the warning must be given clearly.',
    counselText:
      'You should not drink alcohol while taking dapoxetine (Priligy). Alcohol can increase side effects including dizziness, drowsiness, reduced alertness and fainting, and may increase the risk of accidental injury.',
  },
  'PE-FLAG-FINASTERIDE-1MG': {
    protocolSection: 'S7',
    conditionLabel: 'Finasteride 1 mg for hair loss — NOT an exclusion',
    protocolOutcome: 'NONE',
    basis: 'S7 alpha-blocker row note — finasteride has no known direct interaction with dapoxetine',
    summary: 'Not an exclusion. Finasteride 1 mg (hair loss) does not itself contraindicate dapoxetine.',
    rationale:
      'Finasteride, sometimes co-prescribed with tamsulosin for BPH, has no known direct interaction with dapoxetine itself. Finasteride 1 mg for hair loss is tagged none so it does not decline the PE pathway. (Finasteride 5 mg / dutasteride remain linked to prostate exclusion.)',
  },
  'PE-MED-FINASTERIDE-5MG': {
    protocolSection: 'S5',
    conditionLabel: 'Finasteride 5 mg / dutasteride (prostate signal)',
    protocolOutcome: 'REJECT',
    basis: 'S5 prostate problems — 5 mg finasteride/dutasteride corroborate prostate pathway',
    summary: 'Reject. Finasteride 5 mg or dutasteride indicate prostate treatment — S5 prostate exclusion.',
    rationale:
      'Captured by the prostate-problems exclusion in Section 5. Distinct from finasteride 1 mg hair-loss dosing which is not an exclusion.',
    rejectIf: ['Finasteride 5 mg', 'Dutasteride'],
  },
  'PE-FLAG-ACQUIRED-PE': {
    protocolSection: 'S5',
    conditionLabel: 'Indicators of acquired premature ejaculation (proposed)',
    protocolOutcome: 'FLAG',
    basis: 'Proposed acquired-PE screening — flag for wider assessment',
    summary: 'Flag. Markers of acquired PE — confirm diagnosis and exclude secondary causes.',
    rationale:
      'Acquired PE may be secondary to ED, GU infection, endocrine disease or medicines. Flag for prescriber review that licensed diagnostic criteria and Section 5 exclusions still hold before supply.',
    askPatient: ['Lifelong vs acquired PE?', 'Any new meds, GU symptoms, or ED?'],
  },
  'PE-ALLERGY-DAPOXETINE': {
    protocolSection: 'S5',
    conditionLabel: 'Allergic or hypersensitive to dapoxetine',
    protocolOutcome: 'REJECT',
    basis: 'Standard hypersensitivity contraindication',
    summary: 'Reject. Allergy/hypersensitivity to dapoxetine (Priligy).',
    rationale:
      'Universal contraindication for any medicine in a patient with known hypersensitivity to it.',
    rejectIf: ['Documented allergy to dapoxetine / Priligy'],
  },
};

function outcomeToAction(outcome) {
  if (outcome === 'reject') return 'REJECT';
  if (outcome === 'counsel') return 'COUNSEL';
  if (outcome === 'none') return 'NONE';
  return 'REVIEW';
}

function outcomeToTab(outcome) {
  if (outcome === 'reject') return { tab: 'absolute', tabLabel: 'Absolute / service reject' };
  if (outcome === 'counsel') return { tab: 'counsel', tabLabel: 'Counsel' };
  if (outcome === 'none') return { tab: 'info', tabLabel: 'Not an exclusion' };
  return { tab: 'prescriber-review', tabLabel: 'Prescriber review' };
}

const advice = rules.map((rule) => {
  const p = PROTOCOL[rule.id];
  if (!p) {
    throw new Error(`Missing protocol excerpt for ${rule.id}`);
  }
  const { tab, tabLabel } = outcomeToTab(rule.outcome);
  const searchTags = (rule.keywords || []).slice(0, 40);

  return {
    id: rule.id,
    title: rule.name,
    matchRuleNames: [rule.name],
    conditionScope: 'premature-ejaculation',
    protocolRef: rule.protocol_ref,
    protocolSection: p.protocolSection,
    protocolCondition: p.conditionLabel,
    protocolOutcome: p.protocolOutcome,
    tab,
    tabLabel,
    action: outcomeToAction(rule.outcome),
    outcome: rule.outcome,
    summary: p.summary,
    source: `EDM-PE-01 ${p.protocolSection} — ${p.basis}`,
    rationale: p.rationale,
    rejectIf: p.rejectIf || [],
    askPatient: p.askPatient || [],
    counselText: p.counselText || null,
    searchTags,
  };
});

const jsonPath = path.join(root, 'src/conditions/premature-ejaculation/protocol-advice.json');
fs.writeFileSync(jsonPath, `${JSON.stringify(advice, null, 2)}\n`);

const jsPath = path.join(root, 'compiled/advice/rules/premature-ejaculation.data.js');
const js = `/**
 * Premature ejaculation (EDM-PE-01) advice — clickable protocol text for SCR findings.
 * Generated from src/conditions/premature-ejaculation/protocol-advice.json
 * Source protocol: EDM-PE-01 Premature Ejaculation Prescribing Protocol.
 *
 * @module advice/rules/premature-ejaculation
 */
window.EDM_ADVICE_RULES = window.EDM_ADVICE_RULES || {};

window.EDM_ADVICE_RULES.prematureEjaculation = ${JSON.stringify(advice, null, 2)};
`;
fs.writeFileSync(jsPath, js);

const demoRulesPath = path.join(root, 'demo/data/pe-rules.data.js');
fs.mkdirSync(path.dirname(demoRulesPath), { recursive: true });
fs.writeFileSync(
  demoRulesPath,
  `window.EDM_PE_RULES = ${JSON.stringify(rules, null, 2)};\n`,
);

console.log(`Wrote ${advice.length} PE advice rules →`);
console.log(`  ${jsonPath}`);
console.log(`  ${jsPath}`);
console.log(`  ${demoRulesPath}`);
