// content_gmail.js
// Content script to run on the background Gmail tab

let isScanning = false;
let scanIntervalId = null;
let startTime = null;
let scanCount = 0;

console.log("[HC Gmail Content] Script loaded.");

// Notify background script that this Gmail tab is ready
chrome.runtime.sendMessage({ action: "GMAIL_READY" });

// Handle commands from the background service worker
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "START_SCANNING") {
    startTime = request.startTime || Date.now();
    scanCount = 0;
    startScanningInbox();
    sendResponse({ status: "started" });
  } else if (request.action === "STOP_SCANNING") {
    stopScanningInbox();
    sendResponse({ status: "stopped" });
  }
  return true;
});

function startScanningInbox() {
  if (isScanning) return;
  isScanning = true;
  chrome.runtime.sendMessage({ 
    action: "SCAN_LOG", 
    message: "Scanning Gmail interface for verification emails..." 
  });

  // Check immediately, then poll
  scanGmailDOM();
  
  // Set up polling interval every 2 seconds
  scanIntervalId = setInterval(() => {
    scanGmailDOM();
  }, 2000);
}

function stopScanningInbox() {
  isScanning = false;
  if (scanIntervalId) {
    clearInterval(scanIntervalId);
    scanIntervalId = null;
  }
}

// Scrape Gmail DOM for relevant Hack Club email elements
function scanGmailDOM() {
  if (!isScanning) return;

  // Track scan counts. If we've scanned 6 times (12 seconds) without seeing anything,
  // trigger a page reload to force Gmail to fetch new background emails.
  scanCount++;
  if (scanCount >= 6) {
    scanCount = 0;
    chrome.runtime.sendMessage({ 
      action: "SCAN_LOG", 
      message: "Syncing Gmail... Reloading search to pull new messages." 
    });
    stopScanningInbox();
    window.location.reload();
    return;
  }

  // Gmail DOM element selectors for email subjects in lists
  const subjects = document.querySelectorAll(".bog, span.bog, td.xY.a4W span, .y6 span");
  
  if (subjects.length === 0) {
    chrome.runtime.sendMessage({
      action: "SCAN_LOG",
      message: "Waiting for Gmail inbox elements to render...",
      details: `Scan attempt ${scanCount}/6. No subject elements found.`
    });
    return;
  }

  for (const subjectEl of subjects) {
    const subjectText = subjectEl.textContent.trim();
    if (!subjectText) continue;

    // Check if the subject relates to Hack Club Verification / Login
    const hasHackClub = /hack\s*club/i.test(subjectText);
    if (hasHackClub) {
      // Get the email table row to check for timestamp and unread status
      const row = subjectEl.closest("tr");
      let isRecent = true;
      let emailAgeSeconds = null;

      if (row) {
        // Find the absolute timestamp title in Gmail's date cell
        const timeEl = row.querySelector(".xW span, [title]");
        if (timeEl) {
          const title = timeEl.getAttribute("title");
          if (title) {
            const emailTime = new Date(title).getTime();
            if (!isNaN(emailTime)) {
              const timeDifference = Date.now() - emailTime;
              emailAgeSeconds = Math.round(timeDifference / 1000);
              
              // If the email is older than 5 minutes, ignore it
              if (timeDifference > 5 * 60 * 1000) {
                isRecent = false;
              }
            }
          }
        }
      }

      if (isRecent) {
        // Find numbers/codes in the subject line format: 000-000
        const codeMatch = subjectText.match(/\b\d{3}-\d{3}\b/)
        
        if (codeMatch) {
          const otpCode = codeMatch[0];
          const ageInfo = emailAgeSeconds !== null ? `Received ${emailAgeSeconds}s ago` : "Timestamp unknown";
          console.log(`[HC Gmail Content] Match! "${subjectText}" -> OTP: ${otpCode} (${ageInfo})`);
          
          // Stop scanning to prevent multiple triggers
          stopScanningInbox();
          
          // Forward code to background script
          chrome.runtime.sendMessage({
            action: "CODE_FOUND",
            code: otpCode,
            subject: `${subjectText} (${ageInfo})`
          });
          return;
        }
      }
    }
  }
  
  // Send scan update to popup
  chrome.runtime.sendMessage({
    action: "SCAN_LOG",
    message: "Scanning inbox...",
    details: `Checked ${subjects.length} subjects in view. Scan attempt ${scanCount}/6.`
  });
}

