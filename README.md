# Auto Hack Club Auth — Chrome Extension

A premium, highly optimized Google Chrome Extension that automates Hack Club's email-based **step-up / OIDC authentication** by running a background-tab Gmail crawler. When the Hack Club login screen triggers, the extension searches Gmail, retrieves the latest login code, and injects it seamlessly.

---

## ⚡ Key Features

* **Instant Detection**: Automatically detects the exact Hack Club OIDC reauth confirmation screen:
  `https://auth.hackclub.com/step_up?action_type=oidc_reauth&code_sent=true&method=email`
* **Silent Monitoring**: Spawns a background Gmail tab to scan your mailbox without interrupting your focus.
* **Precise Chronology**: Validates the absolute timestamp of the email to ensure it is fresh (received in the last 5 minutes) so that old login codes are never injected.
* **Force-Syncing Engine**: Automatically refreshes Gmail every 12 seconds if the email is pending to bypass standard inbox delays.
* **Sleek Floating Status Pill**: Displays a glowing glassmorphic interface directly on the Hack Club login page to keep you updated on extraction status in real-time.
* **Premium Dashboard Popup**: Offers a modern space-dark, responsive control deck inside the extension popup containing toggle switches, logs, and shortcuts.

---

## 📂 Extension File Map

All project assets are organized in the workspace directory:
```
auto-hc-auth/
├── manifest.json         # Extension registry & host permissions
├── background.js         # Service worker orchestration & state
├── content_auth.js       # Injection & status overlay on auth.hackclub.com
├── content_gmail.js      # Gmail DOM scrapers, chronological filters & reloaders
├── popup.html            # Premium glassmorphic interface structure
├── popup.js              # Controls, switches, state polling & log rendering
└── icons/                # High-definition theme assets
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

---

## 🛠️ System Architecture

```mermaid
sequenceDiagram
    autonumber
    actor User as User
    participant Auth as Hack Club Auth Page
    participant BG as Extension Background Worker
    participant Gmail as Background Gmail Tab
    
    User->>Auth: Lands on reauth page
    Note over Auth: content_auth.js active
    Auth->>BG: Message: START_AUTH_FLOW
    BG->>BG: Set waiting state & record start time
    BG->>Gmail: Open tab (active: false)
    Note over Gmail: content_gmail.js active
    Gmail->>BG: Message: GMAIL_READY
    BG->>Gmail: Message: START_SCANNING
    
    loop 2s Polling & 12s Reload Cycle
        Gmail->>Gmail: Scan DOM for Hack Club subjects
        Note over Gmail: Is it < 5 mins old?
    end
    
    Gmail->>BG: Message: CODE_FOUND (OTP Code)
    BG->>BG: Store log & Close Gmail Tab
    BG->>Auth: Message: INJECT_CODE
    Auth->>Auth: Focus field, type code, and auto-submit
    Auth->>BG: Message: AUTH_COMPLETED
    BG->>BG: Clear active states
```

---

## 🚀 How to Install & Use

### 1. Load the Extension into Google Chrome
1. Open Google Chrome.
2. In the URL bar, go to `chrome://extensions/`.
3. In the top-right corner, toggle the **Developer mode** switch on.
4. In the top-left corner, click **Load unpacked**.
5. Select the folder containing these files

### 2. Prepare Authentication
1. Make sure you are logged into your primary Gmail account in the active Chrome profile where the extension is running.
2. Click the **Extension icon** (the high-tech glowing red "H" badge) in the Chrome toolbar to open the dashboard. Verify that it says **System Status: Idle** and the enable switch is toggled on.

### 3. Initiate Hack Club Login
1. Go to your Hack Club application login or access the reauth page.
2. Trigger the code email (select the email option).
3. The extension will automatically take care of the rest:
   - A floating pill will appear in the bottom-right corner of the Hack Club page: `Auto Auth Active: Watching Gmail...`.
   - A silent tab will open to Gmail search.
   - Within seconds, the email will arrive, the code will be extracted, the Gmail tab will close, the code will be typed, and the form will be submitted!


## Disclaimer
This project is 100% vibe-coded. Use it at your own risk. I am not responsible for any consequences that may arise from the use of this extension.