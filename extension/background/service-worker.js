// Meesho Catalog Autofill Pro - Background Service Worker (Manifest V3)
const DEFAULT_API_BASE = 'http://localhost:5000/api';

// Do NOT open Chrome Side Panel when clicking the extension icon on the toolbar;
// the side drawer opens when the user clicks the "+ Autofill Tool" button on Meesho.
if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
  chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: false })
    .catch((error) => console.error('SidePanel behavior error:', error));
}

chrome.runtime.onInstalled.addListener(() => {
  console.log('Meesho Catalog Autofill Pro installed.');
  chrome.storage.local.get(['apiBaseUrl'], (result) => {
    if (!result.apiBaseUrl) {
      chrome.storage.local.set({ apiBaseUrl: DEFAULT_API_BASE });
    }
  });
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'VALIDATE_SUBSCRIPTION') {
    handleSubscriptionCheck().then(sendResponse);
    return true;
  }

  if (request.action === 'LOG_LISTING_RUN') {
    handleLogListing(request.payload).then(sendResponse);
    return true;
  }

  if (request.action === 'CHECK_MEESHO_TAB') {
    checkCurrentTab().then(sendResponse);
    return true;
  }

  if (request.action === 'NOTIFY_PROFILE_CREATED') {
    const profileName = request.profileName || 'New Profile';
    if (chrome.notifications) {
      chrome.notifications.create(`profile_${Date.now()}`, {
        type: 'basic',
        iconUrl: '../icons/icon128.png',
        title: 'Meesho Profile Created',
        message: `Profile "${profileName}" has been created and is ready to scan & autofill!`,
        priority: 2
      });
    }
    sendResponse({ success: true });
    return false;
  }

  if (request.action === 'OPEN_SIDE_PANEL') {
    if (sender.tab && sender.tab.windowId && chrome.sidePanel && chrome.sidePanel.open) {
      chrome.sidePanel.open({ windowId: sender.tab.windowId }).catch(() => {});
    }
    sendResponse({ success: true });
    return false;
  }
});

async function getStoredAuth() {
  return new Promise((resolve) => {
    chrome.storage.local.get(['authToken', 'apiBaseUrl', 'userProfile'], (result) => {
      resolve({
        token: result.authToken || null,
        apiBase: result.apiBaseUrl || DEFAULT_API_BASE,
        user: result.userProfile || null
      });
    });
  });
}

async function handleSubscriptionCheck() {
  const { token, apiBase } = await getStoredAuth();
  if (!token) {
    return {
      authenticated: false,
      isValid: false,
      message: 'Please sign in to your Meesho Catalog Autofill account'
    };
  }

  try {
    const res = await fetch(`${apiBase}/subscription/status`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    const data = await res.json();

    if (!data.success) {
      return {
        authenticated: false,
        isValid: false,
        message: data.message || 'Session expired. Please sign in again.'
      };
    }

    return {
      authenticated: true,
      isValid: data.subscription.isValid,
      subscription: data.subscription,
      plan: data.plan
    };
  } catch (error) {
    return {
      authenticated: true,
      isValid: true,
      offlineMode: true,
      subscription: { status: 'trial', daysRemaining: 7, isTrial: true }
    };
  }
}

async function handleLogListing(payload) {
  const { token, apiBase } = await getStoredAuth();
  if (!token) return { success: false, message: 'Unauthenticated' };

  try {
    const res = await fetch(`${apiBase}/logs`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });
    return await res.json();
  } catch (e) {
    return { success: false };
  }
}

async function checkCurrentTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.url) return { isMeesho: false };

  return {
    isMeesho: tab.url.includes('supplier.meesho.com'),
    tabId: tab.id,
    url: tab.url
  };
}
