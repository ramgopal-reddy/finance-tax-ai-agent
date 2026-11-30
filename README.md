<div align="center">

<!-- Animated Capsule Header -->
<img src="https://capsule-render.vercel.app/api?type=waving&color=0:09090b,50:312e81,100:06b6d4&height=210&section=header&text=FineTax%20AI&fontSize=56&fontColor=ffffff&fontAlignY=38&desc=Serverless%20Multi-Agent%20Financial%20%26%20AY%202026-27%20Tax%20Intelligence&descAlignY=62&descSize=17&animation=fadeIn" width="100%" alt="FineTax AI Header" />

<!-- Animated Typing Tagline -->
<a href="https://finance-tax-ai-agent.pages.dev/">
  <img src="https://readme-typing-svg.demolab.com?font=JetBrains+Mono&weight=600&size=18&duration=3200&pause=1000&color=38BDF8&center=true&vCenter=true&width=780&lines=AY+2026-27+Updated+New+Tax+Regime+(%E2%82%B912L+87A+%2B+Marginal+Relief);Automated+Tax+Filing+%26+AIS+vs+Form+16+Reconciliation+(ITR-1%2F2%2F4);Startup+%26+Founder+Mode+(Sec.+80-IAC+%7C+35(2AB)+%7C+115BAA+%7C+ESOPs);Zero-Hallucination+Deterministic+Math+%2B+384-Dim+Hybrid+RAG" alt="Typing SVG" />
</a>

<br />

<!-- Shields.io Status Badges -->
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare%20Workers-Edge%20Native-F38020?style=for-the-badge&logo=cloudflare&logoColor=white)
![React](https://img.shields.io/badge/React%2018-Vite%20%2B%20Tailwind-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Benchmarks](https://img.shields.io/badge/Benchmarks-48%2F48%20Passed-10B981?style=for-the-badge&logo=checkmarx&logoColor=white)
![Arithmetic](https://img.shields.io/badge/Arithmetic%20Exact%20Match-100.0%25-8B5CF6?style=for-the-badge)
![License](https://img.shields.io/badge/License-MIT-zinc?style=for-the-badge)

<br />

<!-- Action CTA Buttons -->
<a href="https://finance-tax-ai-agent.pages.dev/">
  <img src="https://img.shields.io/badge/%F0%9F%9A%80%20Launch%20Live%20App-finance--tax--ai--agent.pages.dev-4F46E5?style=for-the-badge" alt="Launch Live App" />
</a>
<a href="https://finetax.redabothularamgopalreddy.workers.dev/api/health">
  <img src="https://img.shields.io/badge/%E2%9A%A1%20Edge%20API%20Health-Cloudflare%20Worker-0EA5E9?style=for-the-badge" alt="Edge API Health" />
</a>
<a href="./researchPaper_contain/output_6/IEEE_Paper.pdf">
  <img src="https://img.shields.io/badge/%F0%9F%93%84%20IEEE%20Research%20Paper-6--Page%20PDF-10B981?style=for-the-badge" alt="IEEE Research Paper" />
</a>
<a href="./benchmark/BENCHMARK_SCORECARD.md">
  <img src="https://img.shields.io/badge/%F0%9F%93%8A%20Benchmark%20Scorecard-100%25%20Faithfulness-F59E0B?style=for-the-badge" alt="Benchmark Scorecard" />
</a>

</div>

---

## Core Capabilities

| Capability | Details |
| :--- | :--- |
| **AY 2026-27 Updated New Tax Regime** | Full 7-slab computation (`0-4L: 0%`, `4-8L: 5%`, `8-12L: 10%`, `12-16L: 15%`, `16-20L: 20%`, `20-24L: 25%`, `>24L: 30%`), `₹75,000` standard deduction, **Sec. 87A rebate up to ₹12,00,000**, **Marginal Relief**, `Sec. 80CCD(2)` (up to 14%), and `Sec. 57(iia)` (`₹25,000`). |
| **Automated Filing & AIS Reconciliation** | Deterministic **Form 16 vs AIS/26AS** mismatch alerts, missing TDS detection, **SFT high-value reporting alerts**, **ITR-1 / ITR-2 / ITR-4** recommendation, and step-by-step filing checklist. |
| **Startup & Founder Mode** | Evaluates **Sec. 115BAA** (22% + surcharge/cess), **Sec. 80-IAC** 3-year 100% tax holiday, **Sec. 35(2AB)** R&D 100% deduction, **Sec. 32(1)(ii)** 40% IT depreciation + **GST ITC**, and **Sec. 192(1C)** ESOP tax deferral. |
| **Dynamic Exact-Number Inputs** | Direct formatted INR numeric inputs + custom dynamic line items (`+Inc`, `-Ded`, `+TDS`) supporting any exact figure (e.g., `156284`, `814500`), synced to `/chats/:id` session memory. |
| **Capital Gains Engine** | Updated **Sec. 111A** (20% equity STCG), **Sec. 112A** (12.5% equity LTCG above `₹1.25L`), and **Sec. 112** (12.5% other LTCG), automatically excluding 87A rebate on special-rate gains. |
| **Zero-Leakage PII Shield** | Validates PAN (`ABCDE1234F`) & IFSC formats locally/at edge *before* redacting PAN, Aadhaar, phone, email, and bank accounts to `[PAN_REDACTED]` prior to LLM inference. |
| **Real-Time DO SSE & `/chats/:id`** | ChatGPT/Claude-style URL routing (`/chats/:id` & `/api/chats/:id/stream`) with native Durable Object `TransformStream` stage streaming (`1.0s–1.5s` sync delays) and live Claude spinner animations. |

---

## System Architecture (6-Stage StateGraph)

```mermaid
flowchart TD
    User["React SPA (/chats/:id)\nLocal PII Shield + Exact INR Inputs"] -->|"POST /api/chats/:id/stream"| Worker["Cloudflare Worker (index.ts)\nJWT Auth + Quota Guard"]
    Worker -->|"stub.fetch('/stream')"| DO["FineTaxAgent Durable Object (SQLite)\nNative TransformStream SSE"]

    subgraph Pipeline ["6-Stage Execution Pipeline"]
        S1["01. Gatekeeper\nZero-Leakage PAN/IFSC + PII Mask + Llama Guard 3"]
        S2["02. Supervisor\nSession Filing/Startup State + 8B Intent + KV FAQ"]
        S3["03. Researcher\n384-dim BGE + D1 FTS5 RRF + Gemini 2.5 Flash Search"]
        S4["04. Calculator\nAY 2026-27 New Regime, Cap Gains, AIS & Startup 80-IAC"]
        S5["05. Synthesizer\nLlama-3.3-70B Grounded Advisory + [Sec. X] Citations"]
        S6["06. Auditor\nFaithfulness Scoring + 1x Rewrite + Follow-up Extractor"]
        S1 --> S2 --> S3 --> S4 --> S5 --> S6
    end

    DO --> S1
    S2 <--> KV["Cloudflare KV\nSHORT_TERM_MEMORY & FAQ Cache"]
    S3 <--> D1["Cloudflare D1 (SQLite + FTS5)\nstatutes, 384-dim chunks, long_term_memories"]
```

---

## Project Structure

```text
TaxAI/
├── backend/                 # Cloudflare Worker + Durable Object (FineTaxAgent) + D1/KV + Deterministic Engines
├── frontend/                # React 18 + Vite + Tailwind + Three.js WebGL Cockpit / Filing & Startup Terminal
├── benchmark/               # 48-case automated RAGAS/AgentBench/AEM evaluation suite
└── researchPaper_contain/   # IEEE LaTeX paper sources, project.json generator & PDF build runner
```

---

<details>
<summary><b>Quickstart & Environment Configuration (Click to expand)</b></summary>

### 1. Backend (Cloudflare Workers)
```bash
cd backend
npm install
npm run typecheck
npm test        # Runs all 48 benchmark tests
npm run dev     # Starts local Wrangler dev server
```

### 2. Frontend (React + Vite)
```bash
cd frontend
npm install
cp .env.example .env
npm run dev     # Starts Vite on http://localhost:5173
```

**Frontend `.env` Variables:**
```env
VITE_API_BASE_URL=https://finetax.redabothularamgopalreddy.workers.dev
VITE_API_SECRET=your_api_secret_here
VITE_ALLOW_TEXT_COPY=true
```

### 3. IEEE Research Paper Build
```bash
cd researchPaper_contain
python generate_project_json.py
python build_ieee_paper.py --pdf
```

</details>

---

## Empirical Benchmark Results

| Metric | Score | Notes |
| :--- | :---: | :--- |
| **Total Automated Cases** | **48 / 48 (100%)** | Home Loan, Safety/PII, Statutory RAG, Golden E2E |
| **Arithmetic Exact Match (AEM)** | **100.0%** | Zero LLM math drift (deterministic TypeScript engine) |
| **Faithfulness (Legal Grounding)** | **100.0%** | Negative grounding + Auditor citation verification |
| **PII Token Masking Precision** | **100.0%** | Client + Gatekeeper regex & zero-leakage validation |
| **Noise Sensitivity** | **0.0%** | 384-dim `bge-small-en-v1.5` + FTS5 BM25 + RRF |

---

<div align="center">
  <img src="https://capsule-render.vercel.app/api?type=waving&color=0:06b6d4,50:312e81,100:09090b&height=110&section=footer" width="100%" alt="FineTax AI Footer" />
  <sub>Built with Cloudflare Free Tier (Workers, D1, KV, Durable Objects, Workers AI) &amp; Google Gemini Search Grounding • MIT License</sub>
</div>
