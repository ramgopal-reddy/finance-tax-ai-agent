# FineTax HUD v4.0 | Multi-Agent Tax Intelligence Frontend

Production-grade, futuristic React SPA for the FineTax Multi-Agent Tax Intelligence application.

Built with **Vite 6 + React 18/19 + TypeScript + Tailwind CSS + HTML5 Canvas2D + Lucide Icons**.

---

## 🚀 Key Features

### 1. 5 AI Holographic Personas (`HoloAvatar.tsx`)
- **Jarvis Arc-Core** (Obsidian navy `#030712`, electric cyan `#00f0ff`, Stark gold `#fbbf24`, rotating 3-ring gyroscopes).
- **Ultron Crimson** (Carbon pitch `#080204`, neon crimson `#ef4444`, amber warning `#f97316`, hexagonal lattice & pulsating singularity core).
- **FineTax Jade** (Deep emerald `#02140e`, cyber mint `#10b981`, brass `#eab308`, floating 3D Rupee `₹` prism & orbiting statutory nodes).
- **Neo-Matrix** (Void black `#020a04`, phosphor green `#22c55e`, CRT scanlines & radar sweeps).
- **Executive Platinum** (Sleek slate `#0f172a`, sky blue `#38bdf8`, clean minimalist wealth manager aesthetic).

### 2. 3 Workspace Layout Modes
- **Layout 1: Holo-Cockpit Center** (Immersive mode with top holographic avatar, live chat feed, stage progress rail, and collapsible session sidebar).
- **Layout 2: Executive Bloomberg Terminal** (Split-screen 3-column financial matrix with real-time sliders for salary, 80C, 80D, NPS, HRA, instant Old vs New regime diff highlight, and live telemetry audit log).
- **Layout 3: Ambient Copilot Mini** (Compact floating holographic eye in the bottom corner that expands into a conversational drawer on click).

### 3. Claude Code Spinner Verbs Engine (`ClaudeSpinner.tsx`)
- Cycles through all **187+ curated verbs** from the official specification (e.g., `Calculating…`, `Deciphering…`, `Synthesizing…`, `Auditing…`, `Wrangling…`).
- Theme-colored rotating glyphs (`✶`, `✽`, `✢`, `✳`, `✻`, `·`) every 800ms with floating `@keyframes cw-bob` animation.
- Dynamic stage lock-on when backend SSE stage events arrive.

### 4. Real-Time Staged SSE Streaming & ReAct Engine (`api.ts`)
- Connects to `POST /api/chat` with `Accept: text/event-stream`.
- Real-time `StageProgressRail` across the 6 pipeline stages:
  1. Gatekeeper (PII Redaction & Safety Guard)
  2. Supervisor (Intent Router & Cache Check)
  3. Hybrid RAG (Dense + BM25 + RRF Fusion)
  4. ReAct Calculator (Deterministic Tax Engine)
  5. Synthesizer (Draft Assembly)
  6. Auditor (Self-Critique & Faithfulness Check)
- Fallback intelligent local tax calculation engine ensures offline responsiveness if the backend worker is not running.

### 5. Statutory Legislation Inspector & Web Citations
- Interactive section citation pills in messages: `[§ 115BAC]`, `[§ 87A]`, `[§ 80C]`, `[§ 80D]`, `[§ 80CCD(1B)]`, `[§ 10(13A)]`.
- Clicking opens a slide-out drawer fetching legal clause texts, chapters, and effective dates.
- Dedicated Web Search Sources card for live CBDT/CBIC circulars with external URLs.

### 6. Scope Guardrail & PII Shield
- Scope Notice banner with recommended tax prompt chips when out-of-domain queries are detected.
- Client-side PII masking for PAN, Aadhaar, phone numbers, and bank accounts.

### 7. Native WebCrypto Auth & Quotas
- Tabbed Login / Signup modal with token persistence.
- Quota progress pill in header (500 Neurons/day).

---

## 🛠️ Getting Started

### 1. Install Dependencies
```bash
npm install
```

### 2. Start Vite Development Server
```bash
npm run dev
```
The application will launch at `http://localhost:5173`.

### 3. Typecheck & Production Build
```bash
npm run typecheck
npm run build
```
Vite builds the production-ready bundle into the `dist/` directory.

### 4. Cloudflare Worker Backend Integration
The Vite dev server is configured in `vite.config.ts` to automatically proxy `/api/*` calls to `http://localhost:8787`.
To start the Cloudflare Worker backend:
```bash
cd ../finetax-cloudflare/finetax-cloudflare
npm run dev
```
