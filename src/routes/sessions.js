import { Router } from "express";
import mongoose from "mongoose";
import Session from "../models/Session.js";
import { analyzeBenefits } from "../services/groq.js";

const router = Router();

const US_STATES = [
  "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "DC", "FL", "GA", "HI",
  "ID", "IL", "IN", "IA", "KS", "KY", "LA", "ME", "MD", "MA", "MI", "MN",
  "MS", "MO", "MT", "NE", "NV", "NH", "NJ", "NM", "NY", "NC", "ND", "OH",
  "OK", "OR", "PA", "RI", "SC", "SD", "TN", "TX", "UT", "VT", "VA", "WA",
  "WV", "WI", "WY", "PR",
];

const profileFields = {
  age: {
    label: "Age",
    question: "Let’s start with your age.",
    validate: (value) =>
      Number.isInteger(value) && value >= 0 && value <= 120,
  },
  state: {
    label: "State",
    question: "Which U.S. state or territory do you live in?",
    validate: (value) =>
      typeof value === "string" && US_STATES.includes(value),
  },
  employmentStatus: {
    label: "Employment status",
    question: "What is your current employment status?",
    validate: (value) =>
      [
        "employed-full-time",
        "employed-part-time",
        "self-employed",
        "unemployed",
        "unable-to-work",
        "retired",
      ].includes(value),
  },
  incomeLevel: {
    label: "Annual household income",
    question: "What is your estimated annual household income?",
    validate: (value) => Number.isFinite(value) && value >= 0 && value <= 10000000,
  },
  familySize: {
    label: "Family size",
    question: "How many people are in your household?",
    validate: (value) => Number.isInteger(value) && value >= 1 && value <= 30,
  },
  studentStatus: {
    label: "Student status",
    question: "Are you currently a student?",
    validate: (value) => ["not-student", "part-time", "full-time"].includes(value),
  },
  disabilityStatus: {
    label: "Disability status",
    question: "Do you identify as having a disability?",
    validate: (value) => ["no", "yes", "prefer-not-to-say"].includes(value),
  },
};
const profileFieldNames = Object.keys(profileFields);

// One adaptive follow-up, chosen from prior answers. Deterministic and
// explainable on purpose — the rule that fired is shown to the user.
function buildFollowUp(profile) {
  if (profile.disabilityStatus === "yes") {
    return {
      key: "workHistory",
      reason: "Because you reported a disability",
      label: "Recent work history",
      question: "Have you worked and paid into Social Security in recent years?",
      help: "This helps separate SSDI (based on work credits) from SSI (based on need).",
      options: [
        ["recent-work", "Yes, recent work history"],
        ["little-or-no-work", "Little or no recent work"],
        ["unsure", "I’m not sure"],
      ],
    };
  }
  if (Number.isInteger(profile.familySize) && profile.familySize >= 2) {
    return {
      key: "youngChildOrPregnant",
      reason: "Because your household has more than one person",
      label: "Young child or pregnancy",
      question: "Is anyone in your household pregnant or under age 5?",
      help: "Pregnancy and young children can open programs like WIC and CHIP.",
      options: [
        ["yes", "Yes"],
        ["no", "No"],
        ["unsure", "I’m not sure"],
      ],
    };
  }
  if (Number.isInteger(profile.age) && profile.age >= 60) {
    return {
      key: "receivingSenior",
      reason: "Because you are age 60 or older",
      label: "Social Security or Medicare",
      question: "Are you currently receiving Social Security or Medicare?",
      help: "This helps focus on retirement, Medicare Savings, and related support.",
      options: [
        ["yes", "Yes"],
        ["no", "No"],
        ["unsure", "I’m not sure"],
      ],
    };
  }
  return {
    key: "housingCostBurden",
    reason: "To check for housing and energy assistance",
    label: "Housing cost burden",
    question: "Do housing costs take more than about a third of your income?",
    help: "A high rent or mortgage burden can point to housing and energy assistance.",
    options: [
      ["yes", "Yes"],
      ["no", "No"],
      ["unsure", "I’m not sure"],
    ],
  };
}

// Always attached to results server-side so it can never be dropped by the model.
const HUMAN_REFERRAL = {
  statement:
    "This tool does not decide your eligibility and does not submit any application for you. Before you rely on these results, a trained person should review your situation — only the responsible agency can make the official decision.",
  options: [
    {
      label: "Call 211",
      detail: "Free, confidential help finding local assistance, available 24/7.",
      url: "https://www.211.org",
    },
    {
      label: "Find local help on Benefits.gov",
      detail: "Locate caseworkers and benefit offices near you.",
      url: "https://www.benefits.gov",
    },
    {
      label: "Contact your state agency",
      detail: "Your state benefits office makes the official eligibility decision.",
      url: "https://www.usa.gov/state-social-services",
    },
  ],
};

function asyncRoute(handler) {
  return (request, response, next) => {
    Promise.resolve(handler(request, response, next)).catch(next);
  };
}

router.param("sessionId", (request, _response, next, id) => {
  if (!mongoose.isValidObjectId(id)) {
    const error = new Error("Invalid session ID.");
    error.status = 400;
    return next(error);
  }
  return next();
});

router.post(
  "/",
  asyncRoute(async (_request, response) => {
    const session = await Session.create({
      messages: [
        {
          role: "assistant",
          content:
            "Welcome. I’ll ask a few quick questions, then one follow-up based on your answers, and identify benefits you may qualify for.",
        },
        {
          role: "assistant",
          content: profileFields.age.question,
        },
      ],
    });
    response.status(201).json({ sessionId: session.id });
  }),
);

router.patch(
  "/:sessionId/profile",
  asyncRoute(async (request, response) => {
    const { field, value, displayValue } = request.body;
    const rule = profileFields[field];

    if (!rule || !rule.validate(value)) {
      const error = new Error("Please provide a valid response.");
      error.status = 400;
      throw error;
    }

    const session = await Session.findById(request.params.sessionId);
    if (!session) {
      const error = new Error("Session not found.");
      error.status = 404;
      throw error;
    }

    session.profile[field] = value;
    session.messages.push({
      role: "user",
      content: `${rule.label}: ${String(displayValue || value).slice(0, 200)}`,
    });
    const nextField = profileFieldNames[profileFieldNames.indexOf(field) + 1];
    if (nextField) {
      session.messages.push({
        role: "assistant",
        content: profileFields[nextField].question,
      });
    }
    await session.save();

    response.json({ saved: true });
  }),
);

router.get(
  "/:sessionId/followup",
  asyncRoute(async (request, response) => {
    const session = await Session.findById(request.params.sessionId);
    if (!session) {
      const error = new Error("Session not found.");
      error.status = 404;
      throw error;
    }

    const missing = profileFieldNames.filter(
      (name) => session.profile[name] === undefined,
    );
    if (missing.length) {
      const error = new Error("Answer the earlier questions first.");
      error.status = 400;
      throw error;
    }

    const followUp = buildFollowUp(session.profile.toObject());
    response.json({
      followUp: {
        key: followUp.key,
        reason: followUp.reason,
        label: followUp.label,
        question: followUp.question,
        help: followUp.help,
        options: followUp.options,
      },
    });
  }),
);

router.patch(
  "/:sessionId/followup",
  asyncRoute(async (request, response) => {
    const session = await Session.findById(request.params.sessionId);
    if (!session) {
      const error = new Error("Session not found.");
      error.status = 404;
      throw error;
    }

    const missing = profileFieldNames.filter(
      (name) => session.profile[name] === undefined,
    );
    if (missing.length) {
      const error = new Error("Answer the earlier questions first.");
      error.status = 400;
      throw error;
    }

    const followUp = buildFollowUp(session.profile.toObject());
    const { value, displayValue } = request.body;
    const allowed = followUp.options.map(([optionValue]) => optionValue);
    if (!allowed.includes(value)) {
      const error = new Error("Please choose one of the offered options.");
      error.status = 400;
      throw error;
    }

    session.profile.followUp = {
      key: followUp.key,
      question: followUp.question,
      answer: value,
    };
    session.messages.push({
      role: "user",
      content: `${followUp.label}: ${String(displayValue || value).slice(0, 200)}`,
    });
    await session.save();

    response.json({ saved: true });
  }),
);

router.post(
  "/:sessionId/analyze",
  asyncRoute(async (request, response) => {
    const session = await Session.findById(request.params.sessionId);
    if (!session) {
      const error = new Error("Session not found.");
      error.status = 404;
      throw error;
    }

    const missing = profileFieldNames.filter(
      (field) => session.profile[field] === undefined,
    );
    if (missing.length) {
      const error = new Error(`Missing profile fields: ${missing.join(", ")}`);
      error.status = 400;
      throw error;
    }

    const { result, model } = await analyzeBenefits(session.profile.toObject());
    session.analysis = {
      ...result,
      humanReferral: HUMAN_REFERRAL,
      model,
      analyzedAt: new Date(),
    };
    session.status = "analyzed";
    session.messages.push({
      role: "assistant",
      content: result.overview,
    });
    await session.save();

    response.json({ analysis: session.analysis });
  }),
);

router.get(
  "/:sessionId",
  asyncRoute(async (request, response) => {
    const session = await Session.findById(request.params.sessionId).select(
      "profile messages analysis status createdAt updatedAt",
    );
    if (!session) {
      const error = new Error("Session not found.");
      error.status = 404;
      throw error;
    }
    response.json({ session });
  }),
);

export default router;
