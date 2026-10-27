/**
 * ReferenceFolder-style full-document keyword scan with * wildcard support.
 * Pass the active condition's rules.json — never hardcode a condition here.
 *
 * Supports EDM-PE-01 outcomes: reject | flag | counsel | none
 * fail_if_found remains for ED/weight-loss matchers (true only for reject).
 */

const NEGATION_RE =
  /\b(no|not|nil|denies|denied|negative for|absence of|ruled out|excluded|never had|no history of|no personal history of|nil of note|without|no known|not known|screening for|at risk of|risk of|advice given|counselled about|leaflet given|information given|discussed|considered|query|suspected|possible|rule out|for exclusion|declined|did not attend|referral for|awaiting)\b/i;

const HL_SUPPRESS_RE =
  /\b(no history of|no evidence of|denies|denied|nil|nkda|none known|not known|negative for|ruled out|excluded|screening for|at risk of|advice given about|leaflet given|discussed|declined|offered|awaiting|query|suspected|possible|differential|to exclude|rule out|vaccination|immunisation)\b|\?/i;

const FAMILY_HISTORY_RE =
  /\b(family history|family history of|fhx?|fh of|father|mother|parent|parents|brother|sister|sibling|son|daughter|maternal|paternal|grandfather|grandmother)\b/i;

/**
 * Flatten SCR HTML to normalised searchable text (matches ReferenceFolder preprocessing).
 * @param {string} html
 * @returns {string}
 */
export function flattenScrHtml(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.body.querySelectorAll('*').forEach((el) => el.prepend(' '));
  return doc.body.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

/**
 * Build a case-insensitive RegExp from a keyword ( * → \S* ).
 * @param {string} keyword
 * @returns {RegExp}
 */
export function keywordToRegex(keyword) {
  const lower = keyword.toLowerCase();
  const escaped = lower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\*/g, '\\S*');
  return new RegExp(escaped, 'gi');
}

function isShortAbbreviation(keyword) {
  return keyword.length <= 4 && !/\s/.test(keyword);
}

/**
 * @param {string} text
 * @param {string} keyword
 * @param {{ wholeWord?: boolean }} [options]
 * @returns {{ index: number, actualMatch: string }[]}
 */
function findKeywordMatches(text, keyword, options = {}) {
  if (keyword.includes('*')) {
    return findWildcardMatches(text, keyword);
  }

  const hits = [];
  const lowerText = text.toLowerCase();
  const lowerKeyword = keyword.toLowerCase();
  const useWholeWord = Boolean(options.wholeWord) || isShortAbbreviation(keyword);

  if (useWholeWord) {
    const escaped = lowerKeyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?:^|[^a-z0-9])(${escaped})(?=[^a-z0-9]|$)`, 'gi');
    let match;
    while ((match = re.exec(lowerText)) !== null) {
      const index = lowerText.indexOf(match[1], match.index);
      hits.push({
        index,
        actualMatch: text.substring(index, index + match[1].length),
      });
    }
    return hits;
  }

  let from = 0;
  while (from < lowerText.length) {
    const index = lowerText.indexOf(lowerKeyword, from);
    if (index === -1) break;
    hits.push({
      index,
      actualMatch: text.substring(index, index + keyword.length),
    });
    from = index + 1;
  }

  return hits;
}

/**
 * Prefix / stem matches (word starts with stem).
 * Filters known false positives (e.g. heart → heartburn).
 * @param {string} text
 * @param {string} stem
 * @returns {{ index: number, actualMatch: string }[]}
 */
function findStemMatches(text, stem) {
  const hits = [];
  const lowerText = text.toLowerCase();
  const lowerStem = String(stem || '').toLowerCase();
  if (!lowerStem || lowerStem.length < 3) return hits;

  const falsePositives = STEM_FALSE_POSITIVES[lowerStem] || [];
  const escaped = lowerStem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Word-start stem: heart → heart / heartfailure; not "sweetheart"
  const re = new RegExp(`(?:^|[^a-z0-9])(${escaped}[a-z0-9]*)`, 'gi');
  let match;
  while ((match = re.exec(lowerText)) !== null) {
    const token = match[1].toLowerCase();
    if (falsePositives.some((fp) => token === fp || token.startsWith(fp))) continue;
    const index = lowerText.indexOf(match[1], match.index);
    hits.push({
      index,
      actualMatch: text.substring(index, index + match[1].length),
    });
  }
  return hits;
}

/** Stem → matched tokens to ignore */
const STEM_FALSE_POSITIVES = {
  heart: ['heartburn', 'heartache', 'hearth', 'heartily', 'heartfelt', 'heartland', 'heartwood'],
  stroke: ['keystroke', 'brushstroke'],
  cancer: ['cancelling', 'canceled', 'cancelled'],
  ulcer: ['ulcerative'],
  depress: [],
  alcohol: [],
  liver: [],
};

/**
 * Wildcard keywords (heart*, myocard*) — word-bounded prefix when * is trailing.
 * @param {string} text
 * @param {string} keyword
 * @returns {{ index: number, actualMatch: string }[]}
 */
function findWildcardMatches(text, keyword) {
  const lower = String(keyword || '').toLowerCase().trim();
  if (!lower.includes('*')) return [];

  // Trailing stem form: "heart*" / "myocard*"
  if (/^[a-z0-9][a-z0-9\s-]*\*$/i.test(keyword.trim()) && !lower.slice(0, -1).includes('*')) {
    const stem = lower.replace(/\*$/, '').trim();
    return findStemMatches(text, stem);
  }

  const hits = [];
  const re = keywordToRegex(keyword);
  let match;
  while ((match = re.exec(text)) !== null) {
    hits.push({ index: match.index, actualMatch: match[0] });
  }
  return hits;
}

/**
 * @param {string} text
 * @param {number} index
 * @param {number} matchLen
 * @returns {string}
 */
function buildSnippet(text, index, matchLen) {
  const start = Math.max(0, index - 50);
  const end = Math.min(text.length, index + matchLen + 50);
  let snippet = text.substring(start, end).trim();
  if (start > 0) snippet = '...' + snippet;
  if (end < text.length) snippet = snippet + '...';
  return snippet;
}

function precedingWindow(text, index, chars = 90) {
  return text.slice(Math.max(0, index - chars), index);
}

/**
 * @param {object} rule
 * @returns {'reject'|'flag'|'counsel'|'none'}
 */
export function ruleOutcome(rule) {
  if (rule?.action) return actionToOutcome(rule.action);
  if (rule?.outcome) return rule.outcome;
  return rule?.fail_if_found ? 'reject' : 'flag';
}

function actionToOutcome(action) {
  const raw = String(action ?? '');
  const lower = raw.toLowerCase();
  if (raw === 'CAP_FOUNDAYO_9MG' || raw === 'FLAG_PRESCRIBER') return 'flag';
  if (lower === 'reject' || raw.startsWith('REJECT')) return 'reject';
  if (lower === 'review') return 'flag';
  if (lower === 'counsel' || raw === 'COUNSEL') return 'counsel';
  if (lower === 'none') return 'none';
  return 'flag';
}

function pathwayEffect(action, conditionId = '') {
  switch (action) {
    case 'REJECT_SERVICE':
      return conditionId === 'weight-loss' ? 'all weight-loss products' : 'both';
    case 'REJECT_FINASTERIDE':
      return 'finasteride';
    case 'REJECT_MINOXIDIL':
      return 'minoxidil';
    case 'REJECT_MINOXIDIL_FOAM':
      return 'foam only';
    case 'REJECT_FOUNDAYO':
      return 'Foundayo only';
    case 'REJECT_WEGOVY_TABLETS':
      return 'Wegovy tablets only';
    case 'CAP_FOUNDAYO_9MG':
      return 'Foundayo max 9 mg';
    default:
      return 'none';
  }
}

/** R001–R006 keep fail_if_found and no action. Weight loss treats that as reject-all. */
function legacyWeightLossAction(rule, conditionId) {
  if (conditionId === 'weight-loss' && rule?.fail_if_found && !rule.action) {
    return 'REJECT_SERVICE';
  }
  return null;
}

function shouldScanRule(rule) {
  if (rule.match_type === 'computed') return false;
  if (rule.match_type === 'regex' || rule.id === 'HL-OBS-BP' || rule.id === 'HL-OBS-LABS') {
    return Boolean(
      rule.pattern
      || (Array.isArray(rule.patterns) && rule.patterns.length)
      || (Array.isArray(rule.lab_patterns) && rule.lab_patterns.length)
    );
  }
  return Array.isArray(rule.keywords) && rule.keywords.length > 0;
}

function classifyContext(rule, text, index) {
  const before = precedingWindow(text, index);
  const isHl = String(rule.id || '').startsWith('HL-');
  const negated = isHl ? HL_SUPPRESS_RE.test(before) : NEGATION_RE.test(before);
  const familyHistory = FAMILY_HISTORY_RE.test(before);
  return { negated, familyHistory };
}

function applyContextOutcome(rule, outcome, { negated, familyHistory }) {
  const isHl = String(rule.id || '').startsWith('HL-');
  if (isHl && negated) return 'none';
  if (isHl && familyHistory) return 'flag';
  if (negated && outcome === 'reject') return 'flag';
  if (familyHistory && rule.id !== 'PE-EYE-GLAUCOMA' && outcome === 'reject') return 'flag';
  return outcome;
}

function resolveHlAction(rule, extra = {}, ctx = {}) {
  let action = extra.action || rule.action || null;
  if (ctx.familyHistory && action && String(action).startsWith('REJECT')) {
    action = 'FLAG_PRESCRIBER';
  }
  if (ctx.negated) action = extra.action || 'FLAG_PRESCRIBER';
  if (rule.date_sensitive && extra.undated !== false && extra.datedWithinWindow !== true) {
    action = extra.datedWithinWindow === false
      ? (rule.action_if_outside_window || 'FLAG_PRESCRIBER')
      : (rule.action_if_undated || 'FLAG_PRESCRIBER');
  }
  return action;
}

function pushFinding(findings, rule, keyword, text, hit, occurrence, extra = {}, conditionId = '') {
  const ctx = classifyContext(rule, text, hit.index);
  if (String(rule.id || '').startsWith('HL-') && ctx.negated && !extra.keepNegated) {
    return;
  }
  let action = extra.action || resolveHlAction(rule, extra, ctx);
  if (!action) action = legacyWeightLossAction(rule, conditionId);
  const baseOutcome = extra.outcome || (action ? actionToOutcome(action) : ruleOutcome(rule));
  const outcome = extra.outcome || applyContextOutcome(rule, baseOutcome, ctx);
  const finding = {
    ruleId: rule.id,
    ruleName: rule.name,
    category: rule.category,
    protocolRef: rule.protocol_ref || '',
    basis: rule.basis || '',
    action: action || null,
    pathwayEffect: pathwayEffect(action, conditionId),
    overridePermitted: Boolean(rule.prescriber_override_permitted),
    outcome,
    counselText: rule.counsel_text || '',
    contextSensitive: Boolean(rule.context_sensitive),
    negated: ctx.negated,
    familyHistory: ctx.familyHistory,
    keyword,
    present: true,
    rationale: extra.rationale
      || rule.rationale
      || `Found "${keyword}" in clinical record (occurrence ${occurrence})`,
    snippet: extra.snippet || buildSnippet(text, hit.index, hit.actualMatch.length),
    matchIndex: hit.index,
    actualMatch: hit.actualMatch,
  };
  if (Array.isArray(rule.products) && rule.products.length) {
    finding.products = rule.products.slice();
  }
  findings.push(finding);
}

function scanKeywordRule(text, rule, findings, conditionId = '') {
  const matchMode = String(rule.match || '').toLowerCase();
  // Explicit whole_word (or whole_word_except_stems) → boundary-match every keyword on the rule.
  // Otherwise keep legacy behaviour: whole-word only for short acronyms (≤4, no spaces).
  const wholeWordAll =
    matchMode === 'whole_word'
    || matchMode === 'whole_word_except_stems';

  for (const keyword of rule.keywords || []) {
    const matches = findKeywordMatches(text, keyword, {
      wholeWord: wholeWordAll || isShortAbbreviation(keyword),
    });
    matches.forEach((hit, i) => {
      pushFinding(findings, rule, keyword, text, hit, i + 1, {}, conditionId);
    });
  }

  for (const stem of rule.stem_keywords || []) {
    const matches = findStemMatches(text, stem);
    matches.forEach((hit, i) => {
      pushFinding(findings, rule, stem, text, hit, i + 1, {}, conditionId);
    });
  }
}

function plausibleBp(sys, dia) {
  return sys > dia && sys >= 60 && sys <= 260 && dia >= 30 && dia <= 160;
}

function scanRegexRule(text, rule, findings, conditionId = '') {
  const patterns = (rule.patterns || []).map((p) => new RegExp(p, 'gi'));

  if (rule.id === 'PE-BP-NUMERIC') {
    const readings = [];
    for (const re of patterns) {
      re.lastIndex = 0;
      let match;
      while ((match = re.exec(text)) !== null) {
        if (match[1] && match[2]) {
          const sys = Number(match[1]);
          const dia = Number(match[2]);
          if (!plausibleBp(sys, dia)) continue;
          readings.push({ sys, dia, index: match.index, actualMatch: match[0] });
        }
      }
    }
    for (const reading of readings) {
      let outcome = 'flag';
      let reason = 'Blood pressure reading on SCR — review against Section 5.';
      if (reading.sys < 90 || reading.dia < 50) {
        outcome = 'reject';
        reason = 'Below the Section 5 threshold (90/50).';
      } else if (reading.sys <= 104 || reading.dia <= 64) {
        outcome = 'flag';
        reason = 'Low-normal; postural reserve reduced.';
      } else if (reading.sys >= 180 || reading.dia >= 110) {
        outcome = 'flag';
        reason = 'Severe hypertension — cardiovascular assessment likely indicated.';
      } else {
        continue;
      }
      pushFinding(findings, rule, `${reading.sys}/${reading.dia}`, text, {
        index: reading.index,
        actualMatch: reading.actualMatch,
      }, 1, { outcome, rationale: reason });
    }
    return;
  }

  if (rule.id === 'PE-RENAL-NUMERIC') {
    for (const re of patterns) {
      re.lastIndex = 0;
      let match;
      while ((match = re.exec(text)) !== null) {
        const egfr = Number(match[1]);
        if (!Number.isFinite(egfr) || egfr < 1 || egfr > 200) continue;
        let outcome = 'flag';
        let reason = `eGFR ${egfr}`;
        if (egfr < 30) {
          outcome = 'reject';
          reason = 'Severe renal impairment — dapoxetine contraindicated';
        } else if (egfr <= 59) {
          outcome = 'reject';
          reason = 'Moderate impairment; declined under the Section 5 kidney exclusion';
        } else if (egfr <= 89) {
          outcome = 'flag';
          reason = 'Mild reduction; prescriber to review alongside age and any other exclusion';
        } else {
          continue;
        }
        pushFinding(findings, rule, `eGFR ${egfr}`, text, {
          index: match.index,
          actualMatch: match[0],
        }, 1, { outcome, rationale: reason }, conditionId);
      }
    }
    return;
  }

  if (rule.id === 'HL-OBS-BP') {
    const source = rule.pattern || (rule.patterns || [])[0];
    if (!source) return;
    const re = new RegExp(source, 'gi');
    let match;
    while ((match = re.exec(text)) !== null) {
      const sys = Number(match[1]);
      const dia = Number(match[2]);
      if (!plausibleBp(sys, dia)) continue;
      const nearby = precedingWindow(text, match.index, 40) + text.slice(match.index, match.index + 40);
      const looksLikeDate = /\b(19|20)\d{2}\b/.test(nearby) && !/\b(BP|blood pressure|mm\s*Hg|systolic|diastolic)\b/i.test(nearby);
      if (looksLikeDate && !/\b(BP|blood pressure|mm\s*Hg)\b/i.test(nearby)) continue;
      let action = 'FLAG_PRESCRIBER';
      let reason = 'Blood pressure reading on SCR';
      if (sys >= 180 || dia >= 120) {
        action = 'REJECT_SERVICE';
        reason = 'Severe hypertension — urgent GP review';
      } else if (sys >= 140 || dia >= 90) {
        action = 'REJECT_MINOXIDIL';
        reason = 'Hypertensive-range reading';
      } else if (sys >= 130 && sys < 140) {
        action = 'FLAG_PRESCRIBER';
        reason = 'High-normal reading';
      } else if (sys <= 100 || dia <= 60) {
        action = 'FLAG_PRESCRIBER';
        reason = 'Hypotensive-range reading';
      } else {
        continue;
      }
      pushFinding(findings, rule, `${sys}/${dia}`, text, {
        index: match.index,
        actualMatch: match[0],
      }, 1, { action, outcome: actionToOutcome(action), rationale: reason, undated: false });
    }
    return;
  }

  if (rule.id === 'HL-OBS-LABS') {
    for (const lab of rule.lab_patterns || []) {
      const re = new RegExp(lab.regex, 'gi');
      let match;
      while ((match = re.exec(text)) !== null) {
        const v = Number(match[1]);
        if (!Number.isFinite(v)) continue;
        let action = 'FLAG_PRESCRIBER';
        let reason = `${lab.test} ${v} ${lab.unit || ''}`.trim();
        if (lab.test === 'PSA' && v >= 1.0) {
          action = 'REJECT_FINASTERIDE';
          reason = 'Recorded PSA — prostate monitoring in progress';
        } else if (lab.test === 'PSA' && v > 0) {
          action = 'FLAG_PRESCRIBER';
          reason = 'PSA on record';
        } else if (lab.test === 'ALT' && v > 50) {
          reason = 'Raised ALT';
        } else if (lab.test === 'AST' && v > 50) {
          reason = 'Raised AST';
        } else if (lab.test === 'Bilirubin' && v > 21) {
          reason = 'Raised bilirubin';
        } else if (lab.test === 'TSH' && (v > 4.5 || v < 0.4)) {
          reason = 'Abnormal TSH — consider thyroid cause of hair loss';
        } else if (lab.test === 'Ferritin' && v < 30) {
          reason = 'Low ferritin — consider telogen effluvium';
        } else if (lab.test === 'Haemoglobin' && v < 130) {
          reason = 'Anaemia — consider secondary cause';
        } else if (!['PSA'].includes(lab.test)) {
          continue;
        }
        pushFinding(findings, rule, `${lab.test} ${v}`, text, {
          index: match.index,
          actualMatch: match[0],
        }, 1, { action, outcome: actionToOutcome(action), rationale: reason, undated: false }, conditionId);
      }
    }
    return;
  }

  let occurrence = 0;
  for (const re of patterns) {
    re.lastIndex = 0;
    let match;
    while ((match = re.exec(text)) !== null) {
      if (!match[0]) {
        re.lastIndex += 1;
        continue;
      }
      occurrence += 1;
      pushFinding(findings, rule, match[0], text, {
        index: match.index,
        actualMatch: match[0],
      }, occurrence, {}, conditionId);
    }
  }
}

function applyHlPostRules(findings, text, rules) {
  const lower = String(text || '').toLowerCase();
  const ruleById = Object.fromEntries((rules || []).map((r) => [r.id, r]));

  for (const f of findings) {
    const rule = ruleById[f.ruleId];
    if (!rule?.escalate_if_cooccurs_with?.length || !rule.escalate_to) continue;
    const cooccurs = rule.escalate_if_cooccurs_with.some((term) =>
      lower.includes(String(term).toLowerCase())
    );
    if (cooccurs) {
      f.action = rule.escalate_to;
      f.outcome = actionToOutcome(rule.escalate_to);
      f.pathwayEffect = pathwayEffect(rule.escalate_to);
      f.rationale = `${f.rationale} (escalated: co-occurs with hair-loss terms)`;
    }
  }
  return findings;
}

function applyPePostRules(findings) {
  const hasRecurrentSyncope = findings.some(
    (f) => f.ruleId === 'PE-CV-SYNCOPE-RECURRENT' && f.outcome === 'reject'
  );
  if (hasRecurrentSyncope) {
    for (const f of findings) {
      if (f.ruleId === 'PE-CV-SYNCOPE-SINGLE') f.outcome = 'reject';
    }
  }

  const hairLossFinasteride = findings.some((f) => f.ruleId === 'PE-FLAG-FINASTERIDE-1MG');
  if (hairLossFinasteride) {
    return findings.filter((f) => {
      if (f.ruleId !== 'PE-URO-PROSTATE') return true;
      return !/psa|propecia|finasteride 1/i.test(f.keyword);
    });
  }
  return findings;
}

const WEIGHT_LOSS_PRODUCTS = ['mounjaro', 'wegovy_inj', 'wegovy_tab', 'foundayo'];

const VERDICT_RANK = { pass: 0, review: 1, cap_9mg: 2, reject: 3 };

function raiseProductVerdict(verdicts, product, next) {
  if (!Object.prototype.hasOwnProperty.call(verdicts, product)) return;
  if ((VERDICT_RANK[next] || 0) > (VERDICT_RANK[verdicts[product]] || 0)) {
    verdicts[product] = next;
  }
}

function productsForFinding(finding) {
  if (Array.isArray(finding.products) && finding.products.length) return finding.products;
  return WEIGHT_LOSS_PRODUCTS;
}

/**
 * Per-product verdict. Precedence: reject > cap_9mg > review > pass.
 * @param {object[]} findings
 */
function computeWeightLossProductVerdicts(findings) {
  const verdicts = {
    mounjaro: 'pass',
    wegovy_inj: 'pass',
    wegovy_tab: 'pass',
    foundayo: 'pass',
  };

  for (const finding of findings) {
    const action = finding.action;
    if (action === 'COUNSEL' || finding.outcome === 'counsel') continue;

    if (action === 'CAP_FOUNDAYO_9MG') {
      raiseProductVerdict(verdicts, 'foundayo', 'cap_9mg');
      continue;
    }

    if (finding.outcome === 'reject') {
      const targets = action === 'REJECT_FOUNDAYO'
        ? ['foundayo']
        : action === 'REJECT_WEGOVY_TABLETS'
          ? ['wegovy_tab']
          : WEIGHT_LOSS_PRODUCTS;
      for (const product of targets) raiseProductVerdict(verdicts, product, 'reject');
      continue;
    }

    if (action === 'FLAG_PRESCRIBER' || finding.outcome === 'flag') {
      for (const product of productsForFinding(finding)) {
        raiseProductVerdict(verdicts, product, 'review');
      }
    }
  }

  return verdicts;
}

/**
 * Scan flattened SCR text against a condition's rules.json.
 * @param {string} text
 * @param {object[]} rules
 * @param {{ conditionId?: string }|string} [options]
 * @returns {{ overallPass: boolean, findings: object[], productVerdicts?: object }}
 */
export function scanReferenceFolderKeywords(text, rules, options = {}) {
  if (!Array.isArray(rules) || !rules.length) {
    throw new Error('scanReferenceFolderKeywords requires a condition rules.json array');
  }
  const conditionId = typeof options === 'string' ? options : (options?.conditionId || '');
  let findings = [];

  for (const rule of rules) {
    if (!shouldScanRule(rule)) continue;
    if (rule.match_type === 'regex') {
      scanRegexRule(text, rule, findings, conditionId);
      continue;
    }
    scanKeywordRule(text, rule, findings, conditionId);
  }

  findings = applyPePostRules(findings);
  findings = applyHlPostRules(findings, text, rules);
  findings = findings.filter((f) => f.outcome !== 'none');

  const productVerdicts = conditionId === 'weight-loss'
    ? computeWeightLossProductVerdicts(findings)
    : null;
  const rejects = findings.filter((f) => f.outcome === 'reject');
  const overallPass = productVerdicts
    ? Object.values(productVerdicts).some((verdict) => verdict !== 'reject')
    : rejects.length === 0;

  return {
    overallPass,
    findings,
    ...(productVerdicts ? { productVerdicts } : {}),
  };
}

/**
 * Scan raw SCR HTML (primary entry point).
 * @param {string} html
 * @param {object[]} rules
 * @param {{ conditionId?: string }|string} [options]
 * @returns {{ overallPass: boolean, findings: object[], flattenedText: string, productVerdicts?: object }}
 */
export function scanReferenceFolderHtml(html, rules, options = {}) {
  const flattenedText = flattenScrHtml(html);
  const result = scanReferenceFolderKeywords(flattenedText, rules, options);
  return { ...result, flattenedText };
}
