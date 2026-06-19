const US_STATES = [
  ["AL", "Alabama"], ["AK", "Alaska"], ["AZ", "Arizona"], ["AR", "Arkansas"],
  ["CA", "California"], ["CO", "Colorado"], ["CT", "Connecticut"], ["DE", "Delaware"],
  ["DC", "District of Columbia"], ["FL", "Florida"], ["GA", "Georgia"], ["HI", "Hawaii"],
  ["ID", "Idaho"], ["IL", "Illinois"], ["IN", "Indiana"], ["IA", "Iowa"], ["KS", "Kansas"],
  ["KY", "Kentucky"], ["LA", "Louisiana"], ["ME", "Maine"], ["MD", "Maryland"],
  ["MA", "Massachusetts"], ["MI", "Michigan"], ["MN", "Minnesota"], ["MS", "Mississippi"],
  ["MO", "Missouri"], ["MT", "Montana"], ["NE", "Nebraska"], ["NV", "Nevada"],
  ["NH", "New Hampshire"], ["NJ", "New Jersey"], ["NM", "New Mexico"], ["NY", "New York"],
  ["NC", "North Carolina"], ["ND", "North Dakota"], ["OH", "Ohio"], ["OK", "Oklahoma"],
  ["OR", "Oregon"], ["PA", "Pennsylvania"], ["RI", "Rhode Island"], ["SC", "South Carolina"],
  ["SD", "South Dakota"], ["TN", "Tennessee"], ["TX", "Texas"], ["UT", "Utah"],
  ["VT", "Vermont"], ["VA", "Virginia"], ["WA", "Washington"], ["WV", "West Virginia"],
  ["WI", "Wisconsin"], ["WY", "Wyoming"], ["PR", "Puerto Rico"],
];

const questions = [
  {
    field: "age",
    title: "Let’s start with your age.",
    help: "Age can affect access to programs such as Medicare, Social Security, and student aid.",
    type: "number",
    placeholder: "Enter your age",
    min: 0,
    max: 120,
  },
  {
    field: "state",
    title: "Which U.S. state or territory do you live in?",
    help: "Many programs (SNAP, Medicaid, unemployment) are run by your state, so location changes your next steps.",
    type: "select",
    placeholder: "Select your state",
    options: US_STATES,
  },
  {
    field: "employmentStatus",
    title: "What is your current employment status?",
    help: "This helps us consider income support, unemployment programs, and work-related assistance.",
    type: "choices",
    options: [
      ["employed-full-time", "Employed full time"],
      ["employed-part-time", "Employed part time"],
      ["self-employed", "Self-employed"],
      ["unemployed", "Unemployed"],
      ["unable-to-work", "Unable to work"],
      ["retired", "Retired"],
    ],
  },
  {
    field: "incomeLevel",
    title: "What is your estimated annual household income?",
    help: "Use your household’s approximate income before taxes. An estimate is okay.",
    type: "currency",
    placeholder: "For example, 32000",
    min: 0,
    max: 10000000,
  },
  {
    field: "familySize",
    title: "How many people are in your household?",
    help: "Include yourself and people typically counted together for household benefits.",
    type: "number",
    placeholder: "Enter household size",
    min: 1,
    max: 30,
  },
  {
    field: "studentStatus",
    title: "Are you currently a student?",
    help: "Student status can affect financial aid and some income-based programs.",
    type: "choices",
    options: [
      ["not-student", "Not a student"],
      ["part-time", "Part-time student"],
      ["full-time", "Full-time student"],
    ],
  },
  {
    field: "disabilityStatus",
    title: "Do you identify as having a disability?",
    help: "You can skip sharing details. This helps us consider disability-related support programs.",
    type: "choices",
    options: [
      ["yes", "Yes"],
      ["no", "No"],
      ["prefer-not-to-say", "Prefer not to say"],
    ],
  },
];

const TOTAL_STEPS = questions.length + 1; // base questions + one adaptive follow-up

const state = {
  sessionId: null,
  phase: "base", // "base" | "followup"
  index: 0,
  followUp: null,
  selectedValue: null,
  selectedLabel: null,
};

const form = document.querySelector("#question-form");
const answerControl = document.querySelector("#answer-control");
const title = document.querySelector("#navigator-title");
const help = document.querySelector("#question-help");
const errorMessage = document.querySelector("#field-error");
const progressBar = document.querySelector("#progress-bar");
const stepLabel = document.querySelector("#step-label");
const button = form.querySelector("button");
const buttonLabel = document.querySelector("#button-label");

async function api(url, options = {}) {
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || "Unable to complete that request.");
  }
  return payload;
}

async function createSession() {
  const payload = await api("/api/sessions", { method: "POST" });
  state.sessionId = payload.sessionId;
}

function renderChoices(options) {
  answerControl.innerHTML = `<div class="choice-grid">${options
    .map(
      ([value, label]) =>
        `<button class="choice" type="button" data-value="${value}">${label}</button>`,
    )
    .join("")}</div>`;

  answerControl.querySelectorAll(".choice").forEach((choice) => {
    choice.addEventListener("click", () => {
      answerControl
        .querySelectorAll(".choice")
        .forEach((item) => item.classList.remove("selected"));
      choice.classList.add("selected");
      state.selectedValue = choice.dataset.value;
      state.selectedLabel = choice.textContent;
    });
  });
}

function setStep(stepNumber) {
  stepLabel.textContent = `Step ${stepNumber} of ${TOTAL_STEPS}`;
  progressBar.style.width = `${(stepNumber / TOTAL_STEPS) * 100}%`;
}

function renderQuestion() {
  const question = questions[state.index];
  state.selectedValue = null;
  state.selectedLabel = null;
  title.textContent = question.title;
  help.textContent = question.help;
  setStep(state.index + 1);
  errorMessage.textContent = "";
  buttonLabel.textContent = "Continue";

  if (question.type === "choices") {
    renderChoices(question.options);
    return;
  }

  if (question.type === "select") {
    answerControl.innerHTML = `
      <select id="answer-input" aria-label="${question.title}" required>
        <option value="" disabled selected>${question.placeholder}</option>
        ${question.options
          .map(([value, label]) => `<option value="${value}">${label}</option>`)
          .join("")}
      </select>`;
    return;
  }

  answerControl.innerHTML = `
    <input
      id="answer-input"
      type="number"
      inputmode="numeric"
      min="${question.min}"
      max="${question.max}"
      placeholder="${question.placeholder}"
      aria-label="${question.title}"
      required
    />`;
  document.querySelector("#answer-input").focus();
}

function renderFollowUp(followUp) {
  state.selectedValue = null;
  state.selectedLabel = null;
  title.textContent = followUp.question;
  help.textContent = `${followUp.reason}. ${followUp.help}`;
  setStep(TOTAL_STEPS);
  errorMessage.textContent = "";
  buttonLabel.textContent = "See my results";
  renderChoices(followUp.options);
}

function readBaseAnswer() {
  const question = questions[state.index];

  if (question.type === "choices") {
    if (!state.selectedValue) {
      throw new Error("Choose the option that best matches your situation.");
    }
    return { value: state.selectedValue, displayValue: state.selectedLabel };
  }

  if (question.type === "select") {
    const select = document.querySelector("#answer-input");
    const value = select.value;
    if (!value) {
      throw new Error("Select your state to continue.");
    }
    return {
      value,
      displayValue: select.options[select.selectedIndex].textContent,
    };
  }

  const input = document.querySelector("#answer-input");
  const value = Number(input.value);
  if (
    input.value === "" ||
    !Number.isFinite(value) ||
    value < question.min ||
    value > question.max
  ) {
    throw new Error(`Enter a number from ${question.min} to ${question.max}.`);
  }

  const normalized = Math.round(value);
  return {
    value: normalized,
    displayValue:
      question.type === "currency"
        ? `$${normalized.toLocaleString()} per year`
        : String(normalized),
  };
}

function listMarkup(items) {
  return items.map((item) => `<li>${escapeHtml(item)}</li>`).join("");
}

function escapeHtml(value) {
  const element = document.createElement("div");
  element.textContent = String(value);
  return element.innerHTML;
}

function safeOfficialUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && /(^|\.)gov$/i.test(url.hostname)) {
      return url.href;
    }
  } catch {
    // Use the general federal benefits directory below.
  }
  return "https://www.usa.gov/benefits";
}

const REFERRAL_HOSTS = ["211.org", "benefits.gov", "usa.gov"];

function safeReferralUrl(value) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    const allowed = REFERRAL_HOSTS.some(
      (base) => host === base || host.endsWith(`.${base}`),
    );
    if (url.protocol === "https:" && allowed) {
      return url.href;
    }
  } catch {
    // Fall through to a safe default.
  }
  return "https://www.usa.gov/benefits";
}

function renderHumanReferral(humanReferral) {
  const container = document.querySelector("#human-referral");
  if (!humanReferral || !container) {
    return;
  }
  const options = Array.isArray(humanReferral.options)
    ? humanReferral.options
    : [];
  container.innerHTML = `
    <h3>Talk to a person before you act</h3>
    <p>${escapeHtml(humanReferral.statement)}</p>
    <div class="referral-grid">
      ${options
        .map(
          (option) => `
            <a class="referral-card" href="${safeReferralUrl(option.url)}" target="_blank" rel="noreferrer">
              <strong>${escapeHtml(option.label)}</strong>
              <span>${escapeHtml(option.detail)}</span>
            </a>`,
        )
        .join("")}
    </div>`;
  container.hidden = false;
}

function renderResults(analysis) {
  document.querySelector(".navigator-shell").hidden = true;
  const results = document.querySelector("#results");
  document.querySelector("#overview").textContent = analysis.overview;
  document.querySelector("#program-list").innerHTML = analysis.programs
    .map(
      (program, index) => `
        <article class="program-card">
          <span class="program-number">POSSIBILITY ${String(index + 1).padStart(2, "0")}</span>
          <h3>${escapeHtml(program.name)}</h3>
          <p>${escapeHtml(program.summary)}</p>
          <p class="reasoning"><strong>Why it may fit:</strong> ${escapeHtml(program.reasoning)}</p>
          <h4>Documents you may need</h4>
          <ul>${listMarkup(program.documents)}</ul>
          <h4>How to continue</h4>
          <ul>${listMarkup(program.nextSteps)}</ul>
          <a class="official-link" href="${safeOfficialUrl(program.officialUrl)}" target="_blank" rel="noreferrer">
            Visit official program site →
          </a>
        </article>`,
    )
    .join("");
  document.querySelector("#general-next-steps").innerHTML = listMarkup(
    analysis.generalNextSteps,
  );
  renderHumanReferral(analysis.humanReferral);
  document.querySelector("#disclaimer").textContent = analysis.disclaimer;
  results.hidden = false;
  results.scrollIntoView({ behavior: "smooth", block: "start" });
}

async function submitBaseAnswer() {
  const answer = readBaseAnswer();
  button.disabled = true;
  buttonLabel.textContent = "Saving...";
  await api(`/api/sessions/${state.sessionId}/profile`, {
    method: "PATCH",
    body: JSON.stringify({
      field: questions[state.index].field,
      ...answer,
    }),
  });

  if (state.index < questions.length - 1) {
    state.index += 1;
    renderQuestion();
    return;
  }

  buttonLabel.textContent = "One more question...";
  const payload = await api(`/api/sessions/${state.sessionId}/followup`);
  state.followUp = payload.followUp;
  state.phase = "followup";
  renderFollowUp(state.followUp);
}

async function submitFollowUp() {
  if (!state.selectedValue) {
    throw new Error("Choose the option that best matches your situation.");
  }
  button.disabled = true;
  buttonLabel.textContent = "Saving...";
  await api(`/api/sessions/${state.sessionId}/followup`, {
    method: "PATCH",
    body: JSON.stringify({
      value: state.selectedValue,
      displayValue: state.selectedLabel,
    }),
  });

  buttonLabel.textContent = "Finding possibilities...";
  const payload = await api(`/api/sessions/${state.sessionId}/analyze`, {
    method: "POST",
  });
  renderResults(payload.analysis);
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  errorMessage.textContent = "";

  try {
    if (state.phase === "followup") {
      await submitFollowUp();
    } else {
      await submitBaseAnswer();
    }
  } catch (error) {
    errorMessage.textContent = error.message;
  } finally {
    button.disabled = false;
    if (!document.querySelector(".navigator-shell").hidden) {
      buttonLabel.textContent =
        state.phase === "followup" ? "See my results" : "Continue";
    }
  }
});

document.querySelector("#start-over").addEventListener("click", () => {
  window.location.reload();
});

createSession()
  .then(renderQuestion)
  .catch((error) => {
    title.textContent = "We couldn’t start the navigator.";
    help.textContent = error.message;
    form.hidden = true;
  });
