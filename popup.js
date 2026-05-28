// popup.js
// Handles UI logic, event reporting, state polling, and extension toggling

document.addEventListener("DOMContentLoaded", () => {
  const toggle = document.getElementById("extension-toggle");
  const statusContainer = document.getElementById("status-container");
  const statusBadge = document.getElementById("status-badge");
  const statusText = document.getElementById("status-text");
  const logsContainer = document.getElementById("logs-container");
  const clearBtn = document.getElementById("btn-clear-logs");
  const footerActions = document.getElementById("footer-actions");
  const cancelBtn = document.getElementById("btn-cancel");
  const openGmailBtn = document.getElementById("btn-open-gmail");

  let currentGmailTabId = null;

  // Load state and configuration
  chrome.storage.local.get({ isEnabled: true, logs: [] }, (data) => {
    toggle.checked = data.isEnabled;
    renderLogs(data.logs);
    pollState();
  });

  // Enable/Disable Extension Switcher
  toggle.addEventListener("change", () => {
    const isEnabled = toggle.checked;
    chrome.storage.local.set({ isEnabled });
    
    if (!isEnabled) {
      // Cancel active searches if extension is disabled
      chrome.runtime.sendMessage({ action: "CANCEL_FLOW" });
      updateUI({ isWaitingForCode: false });
    } else {
      pollState();
    }
  });

  // Clear Activity Logs
  clearBtn.addEventListener("click", () => {
    chrome.storage.local.set({ logs: [] }, () => {
      renderLogs([]);
    });
  });

  // Cancel flow
  cancelBtn.addEventListener("click", () => {
    chrome.runtime.sendMessage({ action: "CANCEL_FLOW" }, () => {
      pollState();
    });
  });

  // Bring background Gmail tab to focus
  openGmailBtn.addEventListener("click", () => {
    if (currentGmailTabId) {
      chrome.tabs.update(currentGmailTabId, { active: true });
    }
  });

  // Poll state from background worker
  function pollState() {
    chrome.runtime.sendMessage({ action: "GET_STATE" }, (state) => {
      if (chrome.runtime.lastError) {
        console.warn("Background unavailable or not loaded yet.");
        return;
      }
      updateUI(state);
    });
  }

  // Update popup dashboard layout based on active/inactive background flows
  function updateUI(state) {
    if (!toggle.checked) {
      statusContainer.classList.remove("active");
      statusBadge.className = "status-badge idle";
      statusBadge.innerText = "Disabled";
      statusText.innerText = "Extension disabled. Enable it from the top switch to resume automated authorization OTP code extraction.";
      footerActions.style.display = "none";
      currentGmailTabId = null;
      return;
    }

    if (state && state.isWaitingForCode) {
      statusContainer.classList.add("active");
      statusBadge.className = "status-badge waiting";
      statusBadge.innerText = "Monitoring";
      statusText.innerText = "Active. Hack Club Auth page has requested OTP code. Opening and watching background Gmail mailbox for incoming code.";
      footerActions.style.display = "flex";
      currentGmailTabId = state.gmailTabId;
    } else {
      statusContainer.classList.remove("active");
      statusBadge.className = "status-badge idle";
      statusBadge.innerText = "Idle";
      statusText.innerText = "Ready. Initiate a step-up or email-based login flow at Hack Club to trigger automated retrieval.";
      footerActions.style.display = "none";
      currentGmailTabId = null;
    }
  }

  // Render logs nicely
  function renderLogs(logs) {
    logsContainer.innerHTML = "";
    if (logs.length === 0) {
      logsContainer.innerHTML = '<div class="empty-logs">No activity logged yet.</div>';
      return;
    }

    logs.forEach(log => {
      const item = document.createElement("div");
      item.className = `log-item ${log.type || "info"}`;
      
      const meta = document.createElement("div");
      meta.className = "log-meta";
      meta.innerHTML = `<span>[${log.timestamp}]</span> <span>${(log.type || "info").toUpperCase()}</span>`;
      item.appendChild(meta);

      const msg = document.createElement("div");
      msg.className = "log-msg";
      msg.innerText = log.message;
      item.appendChild(msg);

      if (log.details) {
        const details = document.createElement("div");
        details.className = "log-details";
        details.innerText = log.details;
        item.appendChild(details);
      }

      logsContainer.appendChild(item);
    });
  }

  // Listen for live updates from background worker
  chrome.runtime.onMessage.addListener((request) => {
    if (request.action === "LOGS_UPDATED") {
      renderLogs(request.logs);
      pollState();
    }
  });

  // Set up periodic polling
  setInterval(pollState, 1000);
});
