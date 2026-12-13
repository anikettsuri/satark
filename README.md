# Satark (सतर्क): AI scam message investigator

**Satark** means "alert" in Hindi. It is an AI agent that helps people in India **check a suspicious SMS, WhatsApp message or email before they click, call or pay**.

Paste a message. The agent decides what to check: it opens links safely, looks up how old the domain is, detects look-alike bank websites, traces phone numbers and UPI IDs, and compares the message with known Indian fraud patterns. It then gives an evidence-backed verdict and clear next steps. You can share the scam with a community blocklist, but only after you approve it.

- **Live app:** _add your Vercel link here_
- **Demo video:** _add your Google Drive link here_

---

## Why this problem

Indians lose thousands of crores a year to "KYC update", fake parcel fee, "digital arrest", task-job and UPI refund scams. These messages arrive every day, and most people cannot tell whether `sbi-kyc-update.top` is the real State Bank of India. Checking means several separate lookups (domain age, the real brand domain, the phone number, known scam scripts). This is a good job for an agent: **the right checks depend on what is in the message**, and the answer must be backed by evidence, not by the AI's guess.

It works both ways. Real bank OTP alerts, delivery updates and messages from friends must come out **safe**, or people learn to ignore warnings.

## What the agent does

```
Message ──► 1. Pre-scan (code, instant, no AI)
              links, numbers, UPI IDs, pressure words, OTP requests,
              registered sender IDs, hidden characters, AI-manipulation attempts
        ──► 2. Agent loop (LLM decides, max 4-10 steps)
              inspect_link ─ check_domain ─ check_phone ─ check_upi ─ search_scam_patterns
        ──► 3. submit_verdict (Zod-validated) ──► guardrails in code
              every red flag must come from a real tool result; false-alarm rules
        ──► 4. You decide
              next steps, 1930 helpline, complaint text
              "Warn others" ──► report_scam runs only after your approval
```

## How it meets the assignment

| Requirement | Implementation |
|---|---|
| Agent with tool calling | The LLM picks from 7 tools ([`src/backend/agent/tools.ts`](src/backend/agent/tools.ts)). Each tool input is validated with Zod. |
| Step limit | `stopWhen: isStepCount(budget)`: 4 to 10 steps depending on message complexity, plus a per-tool cap (e.g. `inspect_link` max 4) |
| MCP | MCP server at **`/api/mcp`** exposes 6 read-only tools to any MCP client ([`src/app/api/mcp/route.ts`](src/app/api/mcp/route.ts)) |
| Orchestration | Vercel AI SDK v7 (`streamText` multi-step loop, `prepareStep`, tool approval) |
| Structured outputs | The verdict is a Zod schema ([`src/backend/agent/verdict.ts`](src/backend/agent/verdict.ts)), checked again by code before the UI uses it |
| Observability | Every LLM call (model, tokens, latency) and tool call (duration, cache hit) is streamed to the "Agent trace" panel and logged as structured JSON on the server |
| Guardrails | Prompt-injection detection and spotlighting, SSRF-safe link fetching, grounded red flags, false-alarm rules, model fallback chain, rule-based fallback verdict |
| Streaming + stop | Live timeline of agent steps, Stop button |
| Transparency | Every tool call is shown as a card with its real result, plus a raw JSON view |
| Human-in-the-loop | `report_scam` uses `toolApproval: 'user-approval'`. The approval is signed with `TOOL_APPROVAL_SECRET`. |
| Loading / error / retry | Skeletons, error card with Retry, "Run again" after a stop |
| Agentic RAG *(optional)* | `search_scam_patterns` returns a `sufficient` flag; the agent re-queries with better keywords when the match is weak |
| Generative UI *(optional)* | Verdict gauge, evidence cards, approval card, help card |
| Memory across sessions *(optional)* | Past checks are kept per browser (Upstash Redis or in-memory) |
| Evals *(optional)* | `npm run eval`: 18 labelled real and scam messages |
| Model routing *(optional)* | Gemini → Groq → rule-based fallback; cheap model, small step budget for simple messages |

---

## Run it on your computer (VS Code)

### 1. Install once
- **Node.js 22 LTS** (any version ≥ 20.9 works): https://nodejs.org. Check with `node -v`.
- **VS Code**: https://code.visualstudio.com

### 2. Open the project
Unzip the project, then in VS Code: **File → Open Folder…** and pick the `satark` folder.
Open a terminal: **Terminal → New Terminal**.

### 3. Install packages
```bash
npm install
```

### 4. Create your settings file
Windows (PowerShell):
```powershell
Copy-Item .env.example .env.local
```
Mac / Linux:
```bash
cp .env.example .env.local
```

### 5. Add your free Gemini API key
1. Go to https://aistudio.google.com/apikey and sign in with a Google account (free, no card).
2. Click **Create API key** and copy it.
3. Open `.env.local` in VS Code and paste it after the `=`:
   ```
   GOOGLE_GENERATIVE_AI_API_KEY=paste-your-key-here
   ```
4. Generate an approval secret and paste it after `TOOL_APPROVAL_SECRET=`:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
   ```
5. Save the file. `.env.local` is in `.gitignore`, so it is never uploaded.

*Optional free backup model:* create a key at https://console.groq.com/keys and set `GROQ_API_KEY`. Satark switches to it automatically if Gemini hits its free limit.

### 6. Start it
```bash
npm run dev
```
Open **http://localhost:3000**. The pill in the top-right corner should say **AI online · gemini-…**.
If it says **Demo mode · no AI key**, the key is missing: check `.env.local`, then stop the server (Ctrl + C) and run `npm run dev` again.

### 7. Optional checks
```bash
npm run eval     # accuracy on 18 real and scam messages
npm run lint
npm run build    # the same build Vercel runs
```

---

## Deploy (free): GitHub + Vercel

### 1. Put the code on GitHub (public repo)
Easiest, inside VS Code: open the **Source Control** panel (Ctrl + Shift + G) → **Publish to GitHub** → choose **public repository**.

Or from the terminal (create an empty public repo named `satark` on github.com first):
```bash
git init
git add .
git commit -m "Satark: AI scam message investigator"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/satark.git
git push -u origin main
```
Then check on GitHub that **`.env.local` is not in the repo** and **`.env.example` is**.

### 2. Deploy on Vercel
1. Go to https://vercel.com and sign up with your GitHub account (Hobby plan, free).
2. **Add New → Project** → import the `satark` repository.
3. Framework: **Next.js** (detected automatically). Leave the build settings as they are.
4. Open **Environment Variables** and add:

   | Name | Value |
   |---|---|
   | `GOOGLE_GENERATIVE_AI_API_KEY` | your Gemini key |
   | `TOOL_APPROVAL_SECRET` | the random secret you generated |
   | `GROQ_API_KEY` | *(optional)* your Groq key |

5. Click **Deploy**. After about 1–2 minutes you get a link like `https://satark-xxxx.vercel.app`.
6. Open it in a private / incognito window and try the examples. The pill should say **AI online**.

Every `git push` to `main` redeploys automatically.

### 3. Optional: keep history and the blocklist between restarts
Without a database, history and community reports live in server memory, which Vercel resets from time to time. For persistence, create a free Redis database at https://console.upstash.com (or add **Upstash** from the Vercel Marketplace) and add `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` in Vercel. Then redeploy.

---

## Use the tools from an AI assistant (MCP)

Satark's tools are also an MCP server (Streamable HTTP) at `https://YOUR-APP.vercel.app/api/mcp`:
`prescan_message`, `inspect_link`, `check_domain`, `check_phone`, `check_upi`, `search_scam_patterns`.

Try it with the MCP Inspector:
```bash
npx @modelcontextprotocol/inspector
```
Choose transport **Streamable HTTP**, enter the URL above and connect.
`report_scam` is deliberately **not** exposed: external clients can auto-approve tool calls, and writing to the shared blocklist must have a human's approval.

---

## Project structure: where the frontend and backend are

Satark is one **Next.js full-stack app**: the frontend and the backend live in the same project and deploy together to Vercel as one link. You don't need two servers.

```
satark/
├── src/
│   ├── frontend/                  🎨 FRONTEND: React UI (runs in the browser)
│   │   ├── SatarkApp.tsx            main screen: streaming, Stop, Retry, approval wiring (useChat)
│   │   ├── Composer.tsx             message box, examples, hero
│   │   ├── ToolCard.tsx             one card per agent step (tool call + result)
│   │   ├── VerdictPanel.tsx         risk gauge, red flags, what to do, help card
│   │   ├── ApprovalCard.tsx         human-in-the-loop "Warn others" approval
│   │   ├── TracePanel.tsx           observability: LLM calls, tokens, latency, tool timings
│   │   ├── PrescanCard.tsx, HistoryDrawer.tsx, Logo.tsx, Models3D.tsx, BgPattern.tsx, ui.tsx
│   │
│   ├── backend/                   ⚙️ BACKEND: agent, tools, guardrails (runs on the server only)
│   │   ├── agent/
│   │   │   ├── run.ts               the agent loop: streamText, step budget, tracing, fallback
│   │   │   ├── tools.ts             7 tools the LLM can call, input validation, per-tool limits
│   │   │   ├── prompt.ts            system instructions + spotlighted untrusted message
│   │   │   ├── verdict.ts           Zod verdict schema + guardrails (proof rules, false-alarm rules)
│   │   │   ├── models.ts            Gemini → Groq fallback chain, step budget
│   │   │   ├── fallback.ts          rule-based verdict when no AI is available
│   │   │   ├── mock-model.ts        scripted stand-in model for local demo (off in production)
│   │   │   └── types.ts             shared message/stream types
│   │   ├── tools/                   link inspector, domain (RDAP + DNS + look-alikes), phone/UPI,
│   │   │                            BM25 scam-pattern search, community blocklist
│   │   ├── guardrails/              prompt-injection detection, SSRF protection
│   │   ├── knowledge/               16 fraud playbooks, brand → official domains
│   │   ├── prescan.ts               instant code-only extraction (links, numbers, pressure words…)
│   │   ├── legitimacy.ts            "does this look genuine?" checks
│   │   ├── store.ts                 Upstash Redis or in-memory storage
│   │   ├── request.ts               rate limiting, client IP
│   │   └── samples.ts               example messages (also used by the eval)
│   │
│   └── app/                       🔗 Next.js routes: connect the two
│       ├── page.tsx, layout.tsx     the web page (renders the frontend)
│       ├── globals.css, icon.svg    styles and tab icon
│       └── api/                     backend HTTP endpoints
│           ├── investigate/route.ts   POST: runs the agent, streams steps to the UI
│           ├── history/route.ts       GET: past checks + which AI model is online
│           └── mcp/route.ts           MCP server exposing the tools
│
├── evals/run.ts                   accuracy eval (npm run eval)
├── .env.example                   all settings, with comments (copy to .env.local)
└── package.json
```

**How a request flows:** the browser (`frontend/SatarkApp.tsx`) sends the message to `POST /api/investigate` → `backend/agent/run.ts` runs the agent and calls the tools in `backend/tools/` → each step streams back to the browser and appears as a card.

## Key decisions and trade-offs

- **A single agent, not multi-agent.** The checks are short and depend on each other (a link leads to a domain, which leads to a brand). One agent with a step budget is simpler, faster and cheaper. Multiple agents would add latency without better answers.
- **Code checks the AI's verdict.** The LLM decides *what to investigate*; code decides what counts as *proof*. A "scam" verdict needs at least one strong, verified red flag. A plain personal message, or a registered-sender message with only official links, is forced to "likely safe" unless a tool found hard evidence. A request for an OTP or PIN is never "safe". This keeps both missed scams and false alarms low, and it makes the system explainable.
- **The pre-scan runs before the AI.** Regex and parsing are instant, free and cannot be prompt-injected. The agent gets these facts as trusted input.
- **Free models only.** Gemini Flash-Lite has the most generous free tier; Groq (Llama 3.3 70B) is the backup; rule-based scoring is the last resort, so the app never just fails.
- **Vercel AI SDK instead of LangGraph.** This is TypeScript end to end, with built-in streaming to React, tool approval and a step limit, and no Python service to host.
- **BM25 keyword search instead of a vector database** for 16 playbooks: no embedding API costs, deterministic, easy to explain. A 3-shared-word rule stops one common word (e.g. "tonight") from counting as a match.
- **Links are opened on the server without JavaScript**, with SSRF protection (private IPs blocked, re-checked after each redirect), so the user's phone never touches the scam site.

## Accuracy

`npm run eval` runs 18 labelled messages (10 scams, 8 real: bank OTP, salary credit, friend, family, Amazon, Swiggy, a clinic reminder and a work message) and reports scams caught and false alarms. The rule-based baseline currently scores **10/10 scams caught with 0 false alarms**. With a real key set, it also scores the live agent. It is a small set: useful as a regression test, not as a benchmark.

## Known limitations

- Link inspection does not run JavaScript, so pages that build their phishing form with JavaScript may hide it.
- Some country domains do not publish registration dates over RDAP, so domain age can be "unknown".
- Phone and UPI checks cannot see who owns a number; they use numbering rules and community reports.
- Free-tier AI limits apply (requests per minute and per day); the fallback chain keeps the app answering.
- Without Upstash, history and the blocklist reset when the server restarts.
- Satark is an assistive tool and can be wrong. If money is lost, call **1930** or report at **cybercrime.gov.in**.

## How AI tools were used

This project was built with an AI coding assistant (Claude Code). I chose the problem, the architecture and the safety rules, then reviewed and tested what was generated. Examples of generated code that had to be fixed:

1. **Real messages flagged as scams (substring matching).** Keyword detection used `lower.includes(word)`, so "pin" matched inside "shop**pin**g", and "today" / "tonight" counted as pressure words. A friend's "dinner tonight?" message looked suspicious. Fixed with whole-word matching, by removing everyday time words, and by adding the legitimacy checks in `src/backend/legitimacy.ts`:
   ```ts
   // before
   words.filter((w) => lower.includes(w))
   // after
   words.filter((w) => new RegExp(`(?<![a-z0-9])${escapeRe(w)}(?![a-z0-9])`).test(lower))
   ```
2. **"Warn others" approval failed with HTTP 400.** The request schema required `metadata` on every message, but only the user's message has metadata; the assistant's message (which carries the approval) has none. Fixed with `metadataSchema: MetadataSchema.optional()` and a reproduction script that replayed the approval round trip.
3. **Genuine sign-in pages counted as phishing.** Any page asking for a password set the "phishing form" signal, including Amazon's real sign-in page. Fixed by only counting it when the page is *not* on the brand's official domain.

The accuracy eval was added to catch regressions like these.
