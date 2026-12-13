<p align="center">
  <img src="public/icon.png" width="96" alt="Answerify icon" />
</p>

<h1 align="center">Answerify</h1>

<p align="center">AI assistant for Windows: reads the question on your screen and shows the answer in a small window.<br/>
In Uzbek, Russian and English.</p>

<p align="center">
  <a href="https://answerifyapp.vercel.app"><img src="https://img.shields.io/badge/Download_for_Windows-2747D6?style=for-the-badge&logo=windows&logoColor=white" alt="Download for Windows" height="44" /></a>
</p>

<p align="center"><a href="https://answerifyapp.vercel.app">answerifyapp.vercel.app</a></p>

---

## About

Answerify is a personal, permission-gated Windows desktop companion built with Electron, React, TypeScript, Tailwind CSS, and Google's official Gemini SDK (`@google/genai`). It features a compact floating overlay, real-time screen context capture with frame deduplication, Windows DPAPI credential protection, and strict Electron security boundaries.

---

## Features

- **Autonomous Question Detection & Answering (Auto-Answer)**: When screen capture is active, Answerify continuously monitors screen changes. When a test question, quiz, multiple-choice problem, or coding challenge appears, Gemini automatically solves it and displays the answer in the floating overlay without requiring manual typing.
- **Compact Floating Overlay**: Draggable, resizable (default ~340×180 px), always-on-top overlay with configurable opacity (30%–100%) and hotkey summon (`Ctrl+Shift+Space`).
- **Permission-Gated Desktop Capture**: Source picker for displays and app windows with thumbnail previews. Captures locally in memory and never uploads without explicit user action.
- **Frame Deduplication**: Fast perceptual and hash-based frame diffing prevents unnecessary processing when the screen is static.
- **Windows DPAPI Credential Storage**: Protects your Google Gemini API key using Windows Data Protection API (`safeStorage` / `CryptProtectData`). Secrets are never stored in plaintext or logged.
- **Official Google Gemini Integration**: Configurable model support (`gemini-2.5-flash`, `gemini-2.5-pro`, `gemini-1.5-flash`, `gemini-1.5-pro`, or custom model IDs) with cancellation and structured error recovery.
- **Window Capture Shielding**: Leverages `setContentProtection(true)` on Windows so the overlay does not capture itself during screen sampling.
- **Polished Dark Interface**: Modern acrylic glassmorphism UI built with Tailwind CSS and Lucide React icons.
- **System Tray Integration**: Full background lifecycle management with quick pause/resume controls and status indicator.

---

## Tech Stack & Verified Versions

| Package | Version | Purpose |
| :--- | :--- | :--- |
| **Electron** | `34.2.0` | Desktop runtime & window management |
| **Node.js** | `26.1.0` | Backend runtime |
| **TypeScript** | `5.7.3` | Type-safe implementation across all layers |
| **React** | `19.0.0` | Component UI framework |
| **Vite** | `6.1.1` | Fast bundler for renderer, preload & main |
| **Tailwind CSS** | `3.4.17` | Utility-first ergonomic styling |
| **@google/genai** | `2.30.0` | Official Google Gemini Gen AI SDK |
| **electron-builder** | `26.15.3` | Windows x64 NSIS installer and portable packager |
| **Vitest** | `3.0.6` | Unit test runner |

---

## Windows Setup Instructions

### Prerequisites

1. **Windows 10 / 11 (64-bit)**
2. **Node.js (v18+)** and **npm** installed.
3. *PowerShell Note*: If running in Windows PowerShell where script execution is disabled, use `npm.cmd` instead of `npm`.

### Installation

Clone or open the workspace and install dependencies:

```powershell
npm.cmd install
```

---

## Running the Application

### 1. Development Mode

To build bundles and launch Answerify in Electron:

```powershell
npm.cmd run dev
```

### 2. Type Checking

Run the TypeScript compiler checks across the codebase:

```powershell
npm.cmd run typecheck
```

### 3. Running Unit Tests

Run the Vitest unit test suite covering settings, credential storage, frame deduplication, capture lifecycle, error categorization, and log redaction:

```powershell
npm.cmd test
```

### 4. Packaging the Windows Application

To build the unpacked executable directory:

```powershell
npm.cmd run package:dir
```
Output: `release\win-unpacked\Answerify.exe`

To build the complete Windows x64 NSIS installer and portable `.exe`:

```powershell
npm.cmd run package
```
Output:
- `release\Answerify Setup 1.0.0.exe` (NSIS Installer)
- `release\Answerify 1.0.0.exe` (Standalone Portable Executable)

---

## First Run & Setup Guide

1. **Summon / Dismiss Overlay**: Press <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Space</kbd> from anywhere on Windows.
2. **Gemini API Key**:
   - Open **Settings** (gear icon in overlay header or right-click Tray icon -> Settings).
   - Get a free key from [Google AI Studio](https://aistudio.google.com/apikey).
   - Enter your key and click **Test Connection**. Answerify will immediately verify latency and model status.
   - Click **Save Settings** to encrypt into Windows DPAPI.
3. **Screen Monitoring**:
   - Click the **Capture Status Pill** in the overlay header or the camera button in the input bar.
   - Select the target display or application window.
   - Click **Authorize & Start Capture**.
   - Type your question in the overlay and press <kbd>Enter</kbd> to receive concise AI answers with screen context.
4. **Autonomous Question Answering (Auto-Answer Mode)**:
   - By default, **AVTO** mode is active (visible as an amber badge in the overlay header).
   - Whenever an exam question, quiz, multiple-choice problem, or coding task appears on the captured screen, Answerify automatically detects the question, determines the correct answer/option, and displays it in the overlay without requiring manual typing.
   - When no question is on the screen, Answerify remains quiet without false alerts, using perceptual frame deduplication to conserve API quota.

---

## Security & Architecture

For complete architectural details, Electron checklist compliance, and credential lifecycle documentation, refer to [SECURITY.md](file:///c:/Users/sardo/Documents/Answerify/SECURITY.md).

---

## License

[MIT](LICENSE)
