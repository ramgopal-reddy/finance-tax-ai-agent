# FineTax

Privacy-preserving, multi-agent Indian income-tax and GST assistant built entirely on Cloudflare's **no-credit-card free tier**: Workers + Static Assets, Agents SDK on a SQLite Durable Object, Workers AI (Llama 3.1 8B fp8-fast, bge-small), D1 with FTS5, and KV. No fine-tuning, no Vectorize, no R2, no paid APIs.

```bash
npm install
npx wrangler login
npm run provision && npm run db:migrate:remote
npm run deploy          # then open the URL and click "Seed Knowledge Base"
```

Full instructions in [docs/SETUP.md](docs/SETUP.md). Architecture, RAG/agent internals, evaluation and the CO1-CO6 mapping are in `docs/`.
