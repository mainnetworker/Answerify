# Answerify — Desktop Security Review & Architecture Checklist

This document details the security posture and Electron checklist compliance implemented in Answerify for personal desktop AI assistance on Windows.

## 1. Electron Security Checklist Matrix

| Security Rule | Status | Implementation Mechanism |
| :--- | :--- | :--- |
| **Context Isolation** | **Enforced** | `contextIsolation: true` configured on all `BrowserWindow` instances. Preload script communicates strictly across the isolated boundary. |
| **Node.js Integration** | **Enforced** | `nodeIntegration: false` enforced everywhere. Renderer has zero access to Node.js built-ins (`fs`, `child_process`, `net`, etc.). |
| **Process Sandboxing** | **Enforced** | `sandbox: true` enabled on all `webPreferences`. Renderer runs within Chromium's restricted sandbox. |
| **Content Security Policy** | **Enforced** | Strict CSP: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self';` prevents inline remote script execution. |
| **IPC Sender Validation** | **Enforced** | Every IPC invocation in `src/main/ipc.ts` verifies `event.senderFrame.url` matches trusted local app origins before processing payloads. |
| **Restricted Navigation** | **Enforced** | `win.webContents.on('will-navigate')` cancels navigation and prevents hijacking of the application frame. |
| **Blocked Window Creation** | **Enforced** | `setWindowOpenHandler` denies all popup/child window creations, routing safe web links to the user's default browser. |
| **External Link Validation** | **Enforced** | Only `https:` and `http:` protocols are permitted when launching external URLs via `shell.openExternal`. Insecure protocols (`file:`, `javascript:`, `data:`, etc.) are rejected. |
| **Web Permission Lockdown** | **Enforced** | `setPermissionRequestHandler` rejects all unsolicited web permission requests (geolocation, camera, microphone, notifications). |
| **Self-Capture Shielding** | **Enforced** | `overlayWindow.setContentProtection(true)` is applied on Windows using display affinity flags (`WDA_EXCLUDEFROMCAPTURE`) to prevent recursive feedback or capturing overlay controls in screenshots. |

---

## 2. Windows Credential & Secret Management

- **Storage Engine**: Windows DPAPI (`CryptProtectData` and `CryptUnprotectData`) accessed through Electron's `safeStorage` API.
- **Scope**: Credentials are encrypted using the current logged-in Windows user profile key. They cannot be decrypted by unauthorized users or copied to another machine.
- **No Plaintext Persistence**: The Gemini API key is never written to `settings.json`, logs, or plain text configuration files. Encrypted bytes reside in `credentials.enc` within `app.getPath('userData')`.
- **Renderer Isolation**: Decrypted keys are strictly kept within the privileged main process. The React renderer only receives masked placeholders (e.g. `••••••••••••a1b2`) and boolean flags (`hasStoredApiKey: true`).
- **Zero Third-Party Relays**: Gemini requests are made directly from the user's machine to Google's official API (`@google/genai`). No middleman server, authentication proxy, or analytics telemetry is utilized.

---

## 3. Screen Capture & User Consent Safeguards

- **Explicit Authorization**: Screen capture never starts silently. Capture is gated behind user source selection (`SourcePickerModal`) and user action ("Authorize & Start Capture").
- **Obvious Active Indicator**: A persistent, pulsing status indicator is displayed in the floating overlay and system tray whenever capture is active.
- **In-Memory Frame Processing**: Sampled frames are held strictly in temporary memory buffers for duplicate checking and the active session. Frames are never written to disk.
- **On-Demand AI Transmission**: Gemini uploads are separated from local frame sampling. Sampled frames are only sent to the Gemini API when the user explicitly triggers an "Ask" query with screen context enabled.
- **Lifecycle Guarantees**: When capture is stopped or a captured window/monitor disappears, timers are cancelled and memory buffers are immediately cleared. Capture will never restart silently.

---

## 4. Log Redaction & Token Sanitization

- The `redactSensitiveInfo` utility scrubs Google Gemini API keys (`AIzaSy...`), Bearer authorization tokens, and key-value credential fields from all console outputs and error stack traces.
