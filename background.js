// background.js
// Service worker for Auto Hack Club Auth extension

let extensionState = {
  isWaitingForCode: false,
  authTabId: null,
  gmailTabId: null,
  startTime: null
};

// Initialize default settings on install
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.set({
    isEnabled: true,
    logs: []
  });
  console.log("Auto Hack Club Auth extension installed and initialized.");
});

// Helper to log operations for the popup UI
async function addLog(type, message, details = "") {
  const result = await chrome.storage.local.get({ logs: [] });
  const logs = result.logs;
  const newLog = {
    id: Date.now().toString(),
    timestamp: new Date().toLocaleTimeString(),
    type, // 'info', 'success', 'error', 'scan'
    message,
    details
  };
  
  // Keep only the last 50 logs
  const updatedLogs = [newLog, ...logs].slice(0, 50);
  await chrome.storage.local.set({ logs: updatedLogs });
  
  // Broadcast log update to popup if open
  try {
    chrome.runtime.sendMessage({ action: "LOGS_UPDATED", logs: updatedLogs });
  } catch (e) {
    // Popup might not be open, ignore
  }
}

// Watch for tab removal to clean up state
chrome.tabs.onRemoved.addListener((tabId) => {
  if (tabId === extensionState.authTabId) {
    console.log("Auth tab closed. Resetting state.");
    addLog("info", "Auth tab closed. Resetting search status.");
    cleanup();
  } else if (tabId === extensionState.gmailTabId) {
    console.log("Gmail tab closed.");
    if (extensionState.isWaitingForCode) {
      addLog("info", "Gmail monitoring tab closed. Restarting search...");
      // If we are still waiting, we can reopen Gmail
      reopenGmail();
    }
  }
});

function cleanup() {
  const gmailId = extensionState.gmailTabId;
  extensionState = {
    isWaitingForCode: false,
    authTabId: null,
    gmailTabId: null,
    startTime: null
  };
  
  // Close the Gmail monitoring tab if it exists
  if (gmailId) {
    chrome.tabs.remove(gmailId, () => {
      if (chrome.runtime.lastError) {
        // Tab might already be closed
      }
    });
  }
}

async function reopenGmail() {
  if (!extensionState.isWaitingForCode) return;
  
  try {
    const searchUrl = "https://mail.google.com/mail/u/0/#search/from%3Aauth%40hackclub.com+OR+subject%3A%22Hack+Club%22";
    const tab = await chrome.tabs.create({
      url: searchUrl,
      active: false // Keep it in the background so it doesn't disturb the user
    });
    extensionState.gmailTabId = tab.id;
    addLog("scan", "Reopened Gmail search tab in background.");
  } catch (error) {
    addLog("error", "Failed to reopen Gmail tab", error.message);
  }
}

// Handle incoming messages from content scripts and popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log("Background received message:", request);

  switch (request.action) {
    case "GET_STATE":
      sendResponse(extensionState);
      break;

    case "START_AUTH_FLOW":
      handleStartAuthFlow(sender.tab.id);
      sendResponse({ status: "started" });
      break;

    case "GMAIL_READY":
      // Gmail content script is loaded and ready
      if (extensionState.isWaitingForCode && sender.tab.id === extensionState.gmailTabId) {
        addLog("scan", "Gmail tab loaded. Initiating inbox scan...");
        chrome.tabs.sendMessage(sender.tab.id, { 
          action: "START_SCANNING", 
          startTime: extensionState.startTime 
        });
      }
      sendResponse({ status: "acknowledged" });
      break;

    case "CODE_FOUND":
      handleCodeFound(request.code, request.subject);
      sendResponse({ status: "received" });
      break;

    case "SCAN_LOG":
      addLog("scan", request.message, request.details || "");
      sendResponse({ status: "logged" });
      break;

    case "AUTH_COMPLETED":
      addLog("success", "Authentication code successfully injected!");
      cleanup();
      sendResponse({ status: "cleaned" });
      break;

    case "CANCEL_FLOW":
      addLog("info", "Authentication monitoring cancelled by user.");
      cleanup();
      sendResponse({ status: "cancelled" });
      break;

    default:
      sendResponse({ error: "Unknown action" });
  }
  return true; // Keep message channel open for async responses
});

async function handleStartAuthFlow(tabId) {
  // Check if extension is enabled
  const settings = await chrome.storage.local.get({ isEnabled: true });
  if (!settings.isEnabled) {
    console.log("Extension is disabled. Ignoring auth flow.");
    return;
  }

  extensionState.isWaitingForCode = true;
  extensionState.authTabId = tabId;
  extensionState.startTime = Date.now();

  addLog("info", "Hack Club Auth page detected.", "Starting automatic OTP extraction.");

  // Open Gmail in the background
  try {
    const searchUrl = "https://mail.google.com/mail/u/0/#search/from%3Aauth%40hackclub.com+OR+subject%3A%22Hack+Club%22";
    const tab = await chrome.tabs.create({
      url: searchUrl,
      active: false // Hidden/inactive tab
    });
    extensionState.gmailTabId = tab.id;
    addLog("scan", "Opened Gmail search in background tab.", `Tab ID: ${tab.id}`);
  } catch (error) {
    addLog("error", "Error opening Gmail tab", error.message);
    // Tell auth page we failed to open Gmail
    chrome.tabs.sendMessage(tabId, { action: "ERROR", message: "Failed to open Gmail background tab." });
  }
}

async function handleCodeFound(code, subject) {
  if (!extensionState.isWaitingForCode || !extensionState.authTabId) {
    console.log("Received code but not in waiting state. Ignoring.");
    return;
  }

  addLog("success", `OTP Code Extracted: ${code}`, `Subject: "${subject}"`);

  // Send code to the Auth tab for injection
  try {
    await chrome.tabs.sendMessage(extensionState.authTabId, {
      action: "INJECT_CODE",
      code: code
    });
    addLog("info", "Dispatched code to Auth page.");
  } catch (error) {
    addLog("error", "Failed to send code to Auth page", error.message);
  }

  // Close the Gmail tab to tidy up
  if (extensionState.gmailTabId) {
    const tabToClose = extensionState.gmailTabId;
    extensionState.gmailTabId = null; // Prevent the onRemoved handler from restarting it
    chrome.tabs.remove(tabToClose, () => {
      if (chrome.runtime.lastError) {
        // Tab might already be closed
      } else {
        addLog("info", "Closed background Gmail tab.");
      }
    });
  }
}
