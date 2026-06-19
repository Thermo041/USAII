const GROQ_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";

const systemPrompt = `You are an informational U.S. public-benefits navigator.

Your job is to identify programs a person MAY qualify for based only on the limited profile provided. You are not a government agency, attorney, caseworker, or eligibility system.

Non-negotiable rules:
- Never say or imply "you qualify", "you are eligible", approval, certainty, or a guarantee.
- Use cautious phrases such as "you may qualify", "may be worth checking", or "could be relevant".
- Explain that eligibility depends on state, household rules, assets, citizenship/immigration rules, program-specific definitions, and current agency verification.
- The profile includes the person's state. When a program is state-administered (such as SNAP, Medicaid, TANF, LIHEAP, or unemployment), note that their state runs it and prefer that state's agency in next steps, but do not invent state-specific income limits or rules you are not certain about.
- The profile may include a "followUp" object with one extra answer (for example work history, pregnancy/young child, senior benefits, or housing cost burden). Use it to refine which programs you surface and reflect it in the reasoning.
- Do not infer disability details, immigration status, assets, pregnancy, veteran status, or other facts not supplied. Only use the state and follow-up answer that are explicitly provided.
- Do not expose hidden chain-of-thought. Provide a short, user-facing rationale based on stated facts.
- Prefer broadly available U.S. programs: SNAP, Medicaid/CHIP, ACA Marketplace savings, WIC, TANF, unemployment insurance, SSI/SSDI, LIHEAP, housing assistance, Pell Grants/Federal Student Aid, Social Security retirement, Medicare, and state/local programs.
- Include only plausible programs and use official government URLs.
- Return valid JSON only, matching the requested structure.

Required JSON structure:
{
  "overview": "brief cautious summary",
  "programs": [
    {
      "name": "program name",
      "summary": "what it may help with",
      "reasoning": "short user-facing rationale",
      "documents": ["likely document"],
      "nextSteps": ["concrete action"],
      "officialUrl": "https:// official government URL"
    }
  ],
  "generalNextSteps": ["action"],
  "disclaimer": "clear no-guarantee statement"
}`;

function extractJson(content) {
  const cleaned = content
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/\s*```$/, "");
  return JSON.parse(cleaned);
}

function enforceCautiousLanguage(value) {
  if (typeof value === "string") {
    return value
      .replace(/\byou qualify for\b/gi, "you may qualify for")
      .replace(/\byou are eligible for\b/gi, "you may be eligible for")
      .replace(/\byou will receive\b/gi, "you may be able to receive");
  }

  if (Array.isArray(value)) {
    return value.map(enforceCautiousLanguage);
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        enforceCautiousLanguage(item),
      ]),
    );
  }

  return value;
}

function validateAnalysis(result) {
  if (
    !result ||
    typeof result.overview !== "string" ||
    !Array.isArray(result.programs) ||
    !Array.isArray(result.generalNextSteps)
  ) {
    throw new Error("Groq returned an invalid analysis structure.");
  }

  result.programs = result.programs.slice(0, 6).map((program) => ({
    name: String(program.name || "Potential program"),
    summary: String(program.summary || ""),
    reasoning: String(program.reasoning || ""),
    documents: Array.isArray(program.documents)
      ? program.documents.map(String).slice(0, 8)
      : [],
    nextSteps: Array.isArray(program.nextSteps)
      ? program.nextSteps.map(String).slice(0, 6)
      : [],
    officialUrl:
      typeof program.officialUrl === "string" &&
      /^https:\/\/([a-z0-9-]+\.)*gov(\/|$)/i.test(program.officialUrl)
        ? program.officialUrl
        : "https://www.usa.gov/benefits",
  }));

  result.disclaimer =
    "This is an informational screening, not an eligibility decision. Only the responsible government agency can determine whether you qualify.";

  return enforceCautiousLanguage(result);
}

export async function analyzeBenefits(profile) {
  if (!process.env.GROQ_API_KEY) {
    const error = new Error("GROQ_API_KEY is not configured.");
    error.status = 503;
    throw error;
  }

  const model = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";
  const response = await fetch(GROQ_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      max_completion_tokens: 1800,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        {
          role: "user",
          content: `Review this profile:\n${JSON.stringify(profile, null, 2)}`,
        },
      ],
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    console.error("Groq API error:", response.status, detail);
    const error = new Error("The AI analysis service is unavailable.");
    error.status = 502;
    throw error;
  }

  const completion = await response.json();
  const content = completion.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("Groq returned an empty response.");
  }

  return {
    result: validateAnalysis(extractJson(content)),
    model: completion.model || model,
  };
}
