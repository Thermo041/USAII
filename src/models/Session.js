import mongoose from "mongoose";

const messageSchema = new mongoose.Schema(
  {
    role: {
      type: String,
      enum: ["assistant", "user", "system"],
      required: true,
    },
    content: { type: String, required: true, maxlength: 10000 },
  },
  { timestamps: true, _id: false },
);

const referralOptionSchema = new mongoose.Schema(
  {
    label: { type: String, required: true },
    detail: { type: String, default: "" },
    url: { type: String, default: "" },
  },
  { _id: false },
);

const programSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    summary: { type: String, required: true },
    reasoning: { type: String, required: true },
    documents: [{ type: String }],
    nextSteps: [{ type: String }],
    officialUrl: { type: String, default: "" },
  },
  { _id: false },
);

const sessionSchema = new mongoose.Schema(
  {
    profile: {
      age: { type: Number, min: 0, max: 120 },
      state: { type: String },
      employmentStatus: {
        type: String,
        enum: [
          "employed-full-time",
          "employed-part-time",
          "self-employed",
          "unemployed",
          "unable-to-work",
          "retired",
        ],
      },
      incomeLevel: { type: Number, min: 0 },
      familySize: { type: Number, min: 1, max: 30 },
      studentStatus: {
        type: String,
        enum: ["not-student", "part-time", "full-time"],
      },
      disabilityStatus: {
        type: String,
        enum: ["no", "yes", "prefer-not-to-say"],
      },
      followUp: {
        key: { type: String, default: "" },
        question: { type: String, default: "" },
        answer: { type: String, default: "" },
      },
    },
    messages: [messageSchema],
    analysis: {
      overview: { type: String, default: "" },
      programs: [programSchema],
      generalNextSteps: [{ type: String }],
      humanReferral: {
        statement: { type: String, default: "" },
        options: [referralOptionSchema],
      },
      disclaimer: { type: String, default: "" },
      model: { type: String, default: "" },
      analyzedAt: { type: Date },
    },
    status: {
      type: String,
      enum: ["collecting", "analyzed"],
      default: "collecting",
    },
  },
  { timestamps: true },
);

export default mongoose.model("Session", sessionSchema);
