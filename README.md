# FineTax: Serverless Multi-Agent Financial Assistant

FineTax is a serverless multi-agent architecture designed for statutory Indian direct taxation and GST queries. It decouples natural language understanding from deterministic tax arithmetic.

## Project Structure

- `backend/`: Cloudflare Workers application with StateGraph multi-agent orchestration, D1 SQLite storage, and deterministic tax calculators.
- `benchmark/`: Benchmark evaluation suites testing accuracy, statutory retrieval, arithmetic match, and safety guardrails.
- `frontend/`: Single-page application built with React, Vite, and Tailwind CSS, ready for deployment on Cloudflare Pages.

## Getting Started

### Backend
```bash
cd backend
npm install
npm run dev
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

To build for production:
```bash
npm run build
```

### Benchmark
```bash
cd benchmark
npx ts-node run_all_benchmarks.ts
```

## License
MIT
