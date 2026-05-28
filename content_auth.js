// content_auth.js
// Content script for Hack Club step_up auth pages

let state = {
  injecting: false
};

// Check if we are on the specific target URL structure
function checkAuthUrl() {
  const currentUrl = window.location.href;
  console.log("[HC Auth Content] Current URL:", currentUrl);
  
  // Matches URLs like: https://auth.hackclub.com/step_up?action_type=oidc_reauth&code_sent=true&method=email
  // Also be flexible for order of parameters
  const isMatch = currentUrl.includes("auth.hackclub.com/step_up") && 
                  currentUrl.includes("action_type=oidc_reauth") && 
                  currentUrl.includes("code_sent=true") && 
                  currentUrl.includes("method=email");

  if (isMatch) {
    console.log("[HC Auth Content] Matching Auth step_up URL detected. Notifying background script.");
    createStatusOverlay("Auto Auth Active: Watching Gmail...");
    chrome.runtime.sendMessage({ action: "START_AUTH_FLOW" });
  }
}

// Create an informative overlay on the auth page to let the user know the extension is working
function createStatusOverlay(message, statusType = "info") {
  let overlay = document.getElementById("auto-hc-auth-overlay");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.id = "auto-hc-auth-overlay";
    
    // Style the overlay
    Object.assign(overlay.style, {
      position: "fixed",
      bottom: "20px",
      right: "20px",
      padding: "12px 20px",
      borderRadius: "12px",
      boxShadow: "0 10px 25px rgba(0,0,0,0.15)",
      fontFamily: "'Outfit', 'Inter', -apple-system, sans-serif",
      fontSize: "14px",
      fontWeight: "600",
      zIndex: "99999",
      transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
      display: "flex",
      alignItems: "center",
      gap: "10px",
      border: "1px solid rgba(255,255,255,0.1)"
    });
    
    // Add pulsing badge
    const badge = document.createElement("span");
    badge.id = "auto-hc-auth-badge";
    Object.assign(badge.style, {
      width: "8px",
      height: "8px",
      borderRadius: "50%",
      display: "inline-block"
    });
    overlay.appendChild(badge);
    
    // Add text container
    const textNode = document.createElement("span");
    textNode.id = "auto-hc-auth-text";
    overlay.appendChild(textNode);

    document.body.appendChild(overlay);
  }

  const textNode = document.getElementById("auto-hc-auth-text");
  const badge = document.getElementById("auto-hc-auth-badge");
  textNode.innerText = message;

  // Apply visual styles based on status type
  if (statusType === "info") {
    overlay.style.backgroundColor = "#0f172a"; // Sleek dark slate
    overlay.style.color = "#f8fafc";
    badge.style.backgroundColor = "#38bdf8"; // Bright sky blue
    badge.style.boxShadow = "0 0 8px #38bdf8";
    badge.style.animation = "pulse 1.5s infinite";
  } else if (statusType === "success") {
    overlay.style.backgroundColor = "#064e3b"; // Deep green
    overlay.style.color = "#ecfdf5";
    badge.style.backgroundColor = "#34d399"; // Vibrant green
    badge.style.boxShadow = "0 0 8px #34d399";
    badge.style.animation = "none";
  } else if (statusType === "error") {
    overlay.style.backgroundColor = "#7f1d1d"; // Deep red
    overlay.style.color = "#fef2f2";
    badge.style.backgroundColor = "#f87171"; // Vibrant red
    badge.style.boxShadow = "0 0 8px #f87171";
    badge.style.animation = "none";
  }

  // Inject keyframe animation for the pulsing badge if not already injected
  if (!document.getElementById("auto-hc-auth-styles")) {
    const style = document.createElement("style");
    style.id = "auto-hc-auth-styles";
    style.innerHTML = `
      @keyframes pulse {
        0% { transform: scale(0.95); opacity: 0.5; }
        50% { transform: scale(1.15); opacity: 1; }
        100% { transform: scale(0.95); opacity: 0.5; }
      }
    `;
    document.head.appendChild(style);
  }
}

// Attempts to find the OTP input field and inject the code
function injectOTPCode(code) {
  if (state.injecting) return;
  state.injecting = true;

  createStatusOverlay(`Found Code: ${code}. Injecting...`, "success");
  
  // Let's search for typical verification code input fields
  // 1. Look for code input elements (inputs with type=text, autocomplete=one-time-code, placeholder containing code, or numeric-only attributes)
  const selectors = [
    "input[autocomplete='one-time-code']",
    "input[name='code']",
    "input[name='otp']",
    "input[type='text'][pattern='[0-9]*']",
    "input[placeholder*='code' i]",
    "input[placeholder*='verification' i]",
    "input[type='number']",
    "input[type='text']" // Fallback to first text input
  ];

  let inputField = null;
  for (const selector of selectors) {
    const el = document.querySelector(selector);
    if (el && isElementVisible(el)) {
      inputField = el;
      break;
    }
  }

  if (inputField) {
    console.log("[HC Auth Content] Targeting input field:", inputField);
    inputField.focus();
    inputField.value = code;
    
    // Dispatch input & change events so React/Vue or vanilla listeners register the new value
    inputField.dispatchEvent(new Event('input', { bubbles: true }));
    inputField.dispatchEvent(new Event('change', { bubbles: true }));

    // Auto-submit the form if a submit button or the containing form is found
    setTimeout(() => {
      submitForm(inputField);
    }, 500);
  } else {
    console.warn("[HC Auth Content] Could not automatically locate verification code input field.");
    createStatusOverlay(`Code: ${code} (Fill manually)`, "success");
    chrome.runtime.sendMessage({ 
      action: "SCAN_LOG", 
      message: `Failed to auto-fill. Code is ${code}. Please paste manually.`,
      details: "No visible input field matched standard selectors."
    });
    state.injecting = false;
  }
}

function isElementVisible(el) {
  const rect = el.getBoundingClientRect();
  return (
    rect.width > 0 &&
    rect.height > 0 &&
    window.getComputedStyle(el).display !== 'none' &&
    window.getComputedStyle(el).visibility !== 'hidden'
  );
}

function submitForm(inputField) {
  // Look for the containing form
  const form = inputField.closest("form");
  if (form) {
    console.log("[HC Auth Content] Submitting containing form.");
    form.submit();
    chrome.runtime.sendMessage({ action: "AUTH_COMPLETED" });
    return;
  }

  // Look for a submit button (button with type=submit, or containing keywords like submit, verify, continue, step up)
  const buttons = Array.from(document.querySelectorAll("button, input[type='submit']"));
  const submitKeywords = ["verify", "submit", "continue", "step up", "step_up", "confirm", "approve"];
  
  let submitBtn = null;
  
  // Priority 1: explicitly marked submit buttons
  submitBtn = buttons.find(btn => btn.type === "submit");
  
  // Priority 2: buttons with text match
  if (!submitBtn) {
    submitBtn = buttons.find(btn => {
      const txt = btn.textContent.trim().toLowerCase();
      return submitKeywords.some(keyword => txt.includes(keyword));
    });
  }

  if (submitBtn) {
    console.log("[HC Auth Content] Clicking submit button:", submitBtn);
    submitBtn.click();
    chrome.runtime.sendMessage({ action: "AUTH_COMPLETED" });
  } else {
    // Press Enter inside input field as fallback
    console.log("[HC Auth Content] Pressing Enter key on input field.");
    const enterEvent = new KeyboardEvent("keydown", {
      key: "Enter",
      keyCode: 13,
      code: "Enter",
      which: 13,
      bubbles: true,
      cancelable: true
    });
    inputField.dispatchEvent(enterEvent);
    chrome.runtime.sendMessage({ action: "AUTH_COMPLETED" });
  }
}

// Listening for the code from background script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "INJECT_CODE") {
    console.log("[HC Auth Content] Received verification code from background:", request.code);
    injectOTPCode(request.code);
    sendResponse({ status: "injected" });
  } else if (request.action === "ERROR") {
    createStatusOverlay(request.message, "error");
    sendResponse({ status: "acknowledged" });
  }
  return true;
});

// Run URL check on load
checkAuthUrl();
