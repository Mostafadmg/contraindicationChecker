/**
 * Background — ReferenceFolder SCR pattern (in-memory userData per NHS tab).
 */

import {
  NHS_GUIDE_URL,
  NHS_OPEN_URL,
  isScrWorkflowUrl,
  resolveNhsOpenUrl,
} from '../config/portalUrls.js';
import { initLandingAutomation } from './landingAutomation.js';
import { initFindPatientAutomation } from './findPatientAutomation.js';

const NHS_URL = NHS_OPEN_URL;
const KEYWORDS_TOOL_PATH = 'keywords-tool.html';
const SCR_RETURN_KEY = 'scrReturnSession';
const RX_ORDER_RE = /rx\.everydaymeds\.co\.uk\/order\//i;

if (chrome.sidePanel?.setPanelBehavior) {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
}

/** @type {Map<number, { userData: object, originalTabId?: number, returnUrl?: string, created: number }>} */
const nhsTabData = new Map();
/** @type {number|''} */
let nhsTabId = '';
let keywordsToolTabId = '';
/** Patient data for the tab being opened (avoids NHS load race). */
let pendingOpen = null;

/** @type {{ tabId?: number, resolve?: () => void }} */
const tabLoadingTrap = {};

function tabGet(tabId) {
  return new Promise((resolve) => {
    chrome.tabs.get(tabId, (tab) => {
      if (chrome.runtime.lastError) resolve(null);
      else resolve(tab);
    });
  });
}

function tabsQuery(query) {
  return new Promise((resolve) => {
    chrome.tabs.query(query, (tabs) => resolve(tabs || []));
  });
}

function tabUpdate(tabId, props) {
  return new Promise((resolve) => {
    chrome.tabs.update(tabId, props, (tab) => {
      void chrome.runtime.lastError;
      resolve(tab || null);
    });
  });
}

function tabsRemove(tabIds) {
  return new Promise((resolve) => {
    if (!tabIds.length) { resolve(); return; }
    chrome.tabs.remove(tabIds, () => {
      void chrome.runtime.lastError;
      resolve();
    });
  });
}

function windowUpdate(windowId, props) {
  return new Promise((resolve) => {
    chrome.windows.update(windowId, props, () => {
      void chrome.runtime.lastError;
      resolve();
    });
  });
}

function orderPathname(url) {
  try { return new URL(url).pathname; } catch { return null; }
}

async function getScrReturnSession() {
  const r = await chrome.storage.session.get(SCR_RETURN_KEY);
  return r[SCR_RETURN_KEY] || null;
}

async function setScrReturnSession(session) {
  if (session) await chrome.storage.session.set({ [SCR_RETURN_KEY]: session });
  else await chrome.storage.session.remove(SCR_RETURN_KEY);
}

async function saveScrReturnSession(partial) {
  const prev = (await getScrReturnSession()) || {};
  await setScrReturnSession({ ...prev, ...partial });
}

function isScrWorkflowTab(url) {
  return isScrWorkflowUrl(url);
}

async function findExistingRxTab(originalTabId, returnUrl, windowId) {
  if (originalTabId) {
    const tab = await tabGet(originalTabId);
    if (tab?.id && tab.url && RX_ORDER_RE.test(tab.url)) return tab.id;
  }
  const wantPath = returnUrl ? orderPathname(returnUrl) : null;
  if (windowId != null) {
    const tabs = await tabsQuery({ windowId });
    if (wantPath) {
      for (const tab of tabs) {
        if (tab.id && tab.url && RX_ORDER_RE.test(tab.url) && orderPathname(tab.url) === wantPath) {
          return tab.id;
        }
      }
    }
    for (const tab of tabs) {
      if (tab.id && tab.url && RX_ORDER_RE.test(tab.url)) return tab.id;
    }
  }
  try {
    const matches = await tabsQuery({ url: 'https://rx.everydaymeds.co.uk/order/*' });
    if (wantPath) {
      const exact = matches.find((t) => t.id && orderPathname(t.url) === wantPath);
      if (exact?.id) return exact.id;
    }
    return matches[0]?.id ?? null;
  } catch {
    return null;
  }
}

async function collectScrTabsToClose(windowId, trackedIds, senderTabId, rxTabId) {
  const toClose = new Set(Array.isArray(trackedIds) ? trackedIds : []);
  if (senderTabId) toClose.add(senderTabId);
  const tabs = windowId != null ? await tabsQuery({ windowId }) : await tabsQuery({});
  for (const tab of tabs) {
    if (!tab.id || tab.id === rxTabId) continue;
    if (isScrWorkflowTab(tab.url)) toClose.add(tab.id);
  }
  if (rxTabId) toClose.delete(rxTabId);
  return [...toClose];
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'ping_automate_scr') {
    sendResponse({ loaded: true });
    return false;
  }

  if (request.type === 'OPEN_PORTAL_TAB') {
    handleOpenPortalTab(request, sender, sendResponse);
    return true;
  }

  switch (request.action) {
    case 'openNHSPage':
      handleOpenNHSPage(request, sender, sendResponse);
      return true;

    case 'should_run_automation':
      handleShouldRunAutomation(request, sender, sendResponse);
      return false;

    case 'scrContentRetrieved':
      handleScrContentRetrieved(request, sender, sendResponse);
      return true;

    case 'rescanSCR':
    case 'rescanScrContent':
      handleRescanScrContent(sendResponse);
      return true;

    case 'closeScrAndReturn':
      handleCloseScrAndReturn(sender, sendResponse);
      return true;

    case 'noSearchResults':
    case 'multiplePatientsFound':
    case 'noSCRForPatient':
    case 'patientSearchNotLoaded':
      console.warn('[edm-scr]', request.action, request.userData);
      sendResponse({ ok: true });
      return false;

    default:
      return false;
  }
});

/**
 * Lightweight open from orderLinkOverride / orderPage (no patient scrape yet).
 * Still uses the CIS2-safe legacy portal entry URL.
 */
function handleOpenPortalTab(request, sender, sendResponse) {
  const nhsUrl = resolveNhsOpenUrl(request.url || NHS_URL);
  handleOpenNHSPage(
    {
      action: 'openNHSPage',
      url: nhsUrl,
      userData: request.userData || null,
    },
    sender,
    sendResponse
  );
}

function handleOpenNHSPage(request, sender, sendResponse) {
  const originalTabId = sender.tab?.id;
  const returnUrl = sender.tab?.url || '';
  const windowId = sender.tab?.windowId;

  pendingOpen = {
    userData: request.userData,
    originalTabId,
    returnUrl,
  };

  saveScrReturnSession({
    originalTabId,
    returnUrl,
    windowId,
    openedTabIds: [],
  });

  if (nhsTabId) {
    chrome.tabs.remove(nhsTabId, () => {
      void chrome.runtime.lastError;
    });
  }

  chrome.tabs.create({ url: NHS_OPEN_URL, active: true }, (tab) => {
    if (chrome.runtime.lastError) {
      sendResponse({ success: false, error: chrome.runtime.lastError.message });
      return;
    }

    if (tab.id != null) {
      nhsTabData.set(tab.id, {
        userData: request.userData,
        originalTabId,
        returnUrl,
        created: Date.now(),
      });
      nhsTabId = tab.id;
      pendingOpen = null;
      saveScrReturnSession({ nhsTabId: tab.id });
      trackOpenedTab(tab.id);

      // Backup path for background landing/find-patient injectors (MAIN world).
      // Keep findPatientDone false so automation resumes after CIS2 login.
      chrome.storage.session.set({
        pendingPatient: request.userData || null,
        portalTabId: tab.id,
        scanPending: true,
        flow: {
          active: true,
          landingDone: false,
          findPatientDone: false,
          scanComplete: false,
        },
      });
    }

    console.info('[edm-scr] Opened NHS find patient:', NHS_OPEN_URL, 'tabId=', tab.id);
    sendResponse({ success: true, tabId: tab.id });
  });
}

/** Click "Access the National Care Records Service" / For health and care staff. */
async function clickStaffAccessCard(tabId) {
  for (let attempt = 1; attempt <= 15; attempt++) {
    const tab = await tabGet(tabId);
    if (!tab) return;
    const onGuide = String(tab.url || '').startsWith(NHS_GUIDE_URL);
    if (!onGuide || tab.status !== 'complete') {
      await new Promise((resolve) => setTimeout(resolve, 300));
      continue;
    }
    try {
      const [injected] = await chrome.scripting.executeScript({
        target: { tabId },
        world: 'MAIN',
        func: () => {
          const link = document.querySelector('a[aria-label="Access the National Care Records Service"]')
            || document.querySelector('a.nhsd-a-box-link[href="https://national-care-records-service.nhs.uk"]');
          if (!link) return false;
          link.target = '_self';
          link.click();
          return true;
        },
      });
      if (injected?.result) {
        console.info('[edm-scr] Clicked NCRS staff access card');
        return;
      }
    } catch (err) {
      console.warn('[edm-scr] Staff card click failed', err);
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  console.warn('[edm-scr] Staff access card was not on the NCRS guide page');
}

function isBareAal2Url(url) {
  try {
    const parsed = new URL(url);
    if (parsed.hostname !== 'am.nhsidentity.spineservices.nhs.uk') return false;
    if (!parsed.pathname.startsWith('/openam/XUI')) return false;
    if (parsed.searchParams.get('authIndexValue') !== 'AAL2AuthDecisionTree') return false;
    const goto = parsed.searchParams.get('goto') || '';
    return !/authorize/i.test(goto);
  } catch {
    return false;
  }
}

const bareRedirectCount = new Map();

function stealBareAal2Tab(tabId) {
  const now = Date.now();
  const prev = bareRedirectCount.get(tabId) || { count: 0, at: 0 };
  if (now - prev.at > 20000) prev.count = 0;
  if (prev.count >= 2) return;
  prev.count += 1;
  prev.at = now;
  bareRedirectCount.set(tabId, prev);
  nhsTabId = tabId;
  chrome.tabs.update(tabId, { url: NHS_OPEN_URL }, () => {
    void chrome.runtime.lastError;
  });
}

chrome.webNavigation.onBeforeNavigate.addListener((details) => {
  if (details.frameId !== 0) return;
  if (!isBareAal2Url(details.url)) return;
  console.info('[edm-scr] Replacing bare CIS2 tree with the staff access card');
  stealBareAal2Tab(details.tabId);
});

async function trackOpenedTab(tabId) {
  if (!tabId) return;
  const session = (await getScrReturnSession()) || {};
  const openedTabIds = Array.isArray(session.openedTabIds) ? [...session.openedTabIds] : [];
  if (!openedTabIds.includes(tabId)) openedTabIds.push(tabId);
  await saveScrReturnSession({ openedTabIds });
}

function handleShouldRunAutomation(_request, sender, sendResponse) {
  const tabId = sender.tab?.id;

  if (tabId != null && nhsTabData.has(tabId)) {
    sendResponse({
      shouldRun: true,
      userData: nhsTabData.get(tabId).userData,
    });
    return;
  }

  if (pendingOpen) {
    sendResponse({
      shouldRun: true,
      userData: pendingOpen.userData,
    });
    return;
  }

  sendResponse({ shouldRun: false });
}

/** ReferenceFolder: open keywords-tool.html and push SCR HTML via renderSCRContent. */
async function handleScrContentRetrieved(request, _sender, sendResponse) {
  const { content, userData } = request;

  try {
    await openKeywordToolPage(userData || {}, content);
    sendResponse({ success: true });
  } catch (err) {
    console.error('[edm-scr] Failed to open keyword tool:', err);
    sendResponse({ success: false, error: String(err) });
  }
}

async function openKeywordToolPage(userData, content) {
  const toolUrl = chrome.runtime.getURL(KEYWORDS_TOOL_PATH);
  const tab = await chrome.tabs.create({ url: toolUrl, active: true });
  if (tab.id == null) {
    throw new Error('Failed to create keyword tool tab');
  }
  keywordsToolTabId = tab.id;
  await saveScrReturnSession({ keywordsToolTabId: tab.id });
  await trackOpenedTab(tab.id);

  await waitForTabLoadingToComplete(tab.id);

  const payload = { action: 'renderSCRContent', content, userData };
  const maxAttempts = 8;
  let lastError = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await new Promise((resolve, reject) => {
        chrome.tabs.sendMessage(tab.id, payload, (response) => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
            return;
          }
          resolve(response);
        });
      });
      return tab.id;
    } catch (err) {
      lastError = err;
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 300));
      }
    }
  }

  throw lastError ?? new Error('Keyword tool did not respond');
}

async function handleRescanScrContent(sendResponse) {
  const tabId = keywordsToolTabId || (await getScrReturnSession())?.keywordsToolTabId;
  if (!tabId) {
    sendResponse({ success: false, error: 'Keyword tool tab not open' });
    return;
  }
  try {
    await new Promise((resolve, reject) => {
      chrome.tabs.sendMessage(tabId, { action: 'rescanSCR' }, (response) => {
        if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
        else resolve(response);
      });
    });
    sendResponse({ success: true });
  } catch (err) {
    sendResponse({ success: false, error: String(err) });
  }
}

async function handleCloseScrAndReturn(sender, sendResponse) {
  try {
    const stored = (await getScrReturnSession()) || {};
    let originalTabId = stored.originalTabId ?? null;
    let returnUrl = stored.returnUrl || '';
    let windowId = stored.windowId ?? sender.tab?.windowId ?? null;

    for (const data of nhsTabData.values()) {
      if (data.originalTabId != null) originalTabId = data.originalTabId;
      if (data.returnUrl) returnUrl = data.returnUrl;
    }
    if (originalTabId == null && pendingOpen?.originalTabId != null) {
      originalTabId = pendingOpen.originalTabId;
      returnUrl = pendingOpen.returnUrl || returnUrl;
    }

    const tracked = [
      ...(Array.isArray(stored.openedTabIds) ? stored.openedTabIds : []),
      nhsTabId,
      keywordsToolTabId,
      stored.nhsTabId,
      stored.keywordsToolTabId,
    ].filter(Boolean);

    const rxTabId = await findExistingRxTab(originalTabId, returnUrl, windowId);

    if (rxTabId) {
      await tabUpdate(rxTabId, { active: true });
      const rxTab = await tabGet(rxTabId);
      if (rxTab?.windowId != null) {
        windowId = rxTab.windowId;
        await windowUpdate(rxTab.windowId, { focused: true });
      }
    }

    const idsToRemove = await collectScrTabsToClose(
      windowId,
      tracked,
      sender.tab?.id,
      rxTabId
    );
    await tabsRemove(idsToRemove);

    nhsTabId = '';
    keywordsToolTabId = '';
    nhsTabData.clear();
    pendingOpen = null;
    await setScrReturnSession(null);

    sendResponse({
      success: true,
      activatedTabId: rxTabId || null,
      closedCount: idsToRemove.length,
    });
  } catch (err) {
    sendResponse({ success: false, error: String(err) });
  }
}

function waitForTabLoadingToComplete(tabId) {
  tabLoadingTrap.tabId = tabId;
  return new Promise((resolve) => {
    tabLoadingTrap.resolve = resolve;
  });
}

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (tabId === tabLoadingTrap.tabId && changeInfo.status === 'complete') {
    tabLoadingTrap.resolve?.();
    tabLoadingTrap.tabId = undefined;
    tabLoadingTrap.resolve = undefined;
  }
  const url = changeInfo.url || tab?.url || '';
  if (url && isScrWorkflowTab(url)) {
    trackOpenedTab(tabId);
    if (nhsTabData.has(tabId) || tabId === nhsTabId || /\/app\/patient/i.test(url)) {
      nhsTabId = tabId;
      saveScrReturnSession({ nhsTabId: tabId });
    }
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  nhsTabData.delete(tabId);
  if (tabId === nhsTabId) {
    nhsTabId = '';
  }
  if (tabId === keywordsToolTabId) {
    keywordsToolTabId = '';
  }
});

chrome.runtime.onInstalled.addListener(async () => {
  if (chrome.sidePanel?.setPanelBehavior) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  }
  const stored = await chrome.storage.local.get(['edmSelectedCondition']);
  if (!stored.edmSelectedCondition) {
    chrome.storage.local.set({ edmSelectedCondition: 'weight-loss' });
  }
});

initLandingAutomation();
initFindPatientAutomation();
