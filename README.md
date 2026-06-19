# BenefitPath — AI Benefits Navigator

BenefitPath is a hackathon-ready web application for USAII Global AI Hackathon 2026 Direction A. It asks users a short set of guided questions plus one adaptive follow-up chosen from their earlier answers, stores their answers and chat history in MongoDB Atlas, and uses the Groq API to identify U.S. public benefits they may qualify for.

The application is intentionally non-deterministic and informational. It never guarantees eligibility; only the responsible government agency can make an eligibility decision.

## Features

- Guided chatbot-style intake for age, state, employment, annual household income, family size, student status, and disability status
- One adaptive follow-up question chosen by explainable rules from prior answers (work history, pregnancy/young child, senior benefits, or housing cost burden)
- Groq-powered, state-aware benefit analysis with guarded, non-guaranteeing language
- Possible programs, user-facing reasoning, likely documents, and recommended next steps
- A human-referral block (211, Benefits.gov, state agency) wired into every result
- Official `.gov` program links
- MongoDB Atlas persistence for profiles, conversation messages, and analysis results
- Responsive, accessible HTML/CSS/JavaScript frontend
- Server-side validation, security headers, and output sanitization

## Folder Structure

```text
benefits-navigator/
├── public/
│   ├── app.js
│   ├── index.html
│   └── styles.css
├── src/
│   ├── config/
│   │   └── database.js
│   ├── models/
│   │   └── Session.js
│   ├── routes/
│   │   └── sessions.js
│   └── services/
│       └── groq.js
├── .env.example
├── .gitignore
├── package.json
├── README.md
└── server.js
```

## Prerequisites

- Node.js 20 or later
- A [Groq API key](https://console.groq.com/keys)
- A [MongoDB Atlas](https://www.mongodb.com/atlas/database) cluster

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create `.env` from `.env.example`:

   ```env
   GROQ_API_KEY=YOUR_GROQ_API_KEY
   MONGODB_URI=YOUR_MONGODB_URI
   GROQ_MODEL=llama-3.3-70b-versatile
   PORT=3000
   ```

3. In MongoDB Atlas, add your current IP address to **Network Access** and create a database user with read/write access. Use that user's connection string for `MONGODB_URI`.

4. Start the application:

   ```bash
   npm run dev
   ```

5. Open [http://localhost:3000](http://localhost:3000).

## API Routes

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Health check |
| `POST` | `/api/sessions` | Start and persist a screening session |
| `PATCH` | `/api/sessions/:sessionId/profile` | Save one intake response and chat entry |
| `GET` | `/api/sessions/:sessionId/followup` | Compute the adaptive follow-up question from saved answers |
| `PATCH` | `/api/sessions/:sessionId/followup` | Save the follow-up answer |
| `POST` | `/api/sessions/:sessionId/analyze` | Run Groq analysis and persist results |
| `GET` | `/api/sessions/:sessionId` | Retrieve a stored session |

Example profile update:

```json
{
  "field": "employmentStatus",
  "value": "unemployed",
  "displayValue": "Unemployed"
}
```

## Data Model

Each MongoDB `Session` document contains:

- `profile`: the intake responses (age, state, employment, income, family size, student and disability status) plus the adaptive `followUp` answer
- `messages`: timestamped user and assistant chat history
- `analysis`: possible programs, reasoning, documents, next steps, the human-referral block, model name, and disclaimer
- `status`: `collecting` or `analyzed`
- automatic `createdAt` and `updatedAt` timestamps

## Responsible AI Notes

- The system prompt prohibits guaranteed eligibility language.
- A server-side language guard replaces common accidental certainty phrases.
- Results are limited to plausible programs and official government links.
- A human-in-the-loop referral block is injected server-side into every analysis (so the model cannot omit it): the AI never decides eligibility or submits an application — it routes the user to 211, Benefits.gov, and their state agency for the actual decision.
- The UI and every saved analysis include a clear informational disclaimer.
- Production deployments should add authentication or anonymous-session controls, encryption policies, retention/deletion controls, rate limiting, consent language, and a formal privacy review before collecting sensitive personal information.

## Groq Integration

The server calls Groq's OpenAI-compatible chat completions endpoint using Node's built-in `fetch`. The default model is `llama-3.3-70b-versatile`; it can be changed with `GROQ_MODEL`.

The API key is only used server-side and is never exposed to the browser.
