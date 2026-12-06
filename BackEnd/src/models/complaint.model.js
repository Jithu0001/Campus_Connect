const mongoose = require("mongoose");
const { COMPLAINT_STATUSES, URGENCY_LEVELS } = require("./constants");
const imageAttachmentSchema = mongoose.Schema(
  {
    url: {
      type: String,
      required: true,
    },
    publicId: {
      type: String,
      required: true,
    },
  },
  { _id: false },
);
const complaintSchema = new mongoose.Schema(
  {
    complaintTitle: { type: String, required: true, minlength: 3 },
    complaintDescription: { type: String, required: true },
    anonymous: { type: Boolean, required: true },
    submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Students" },
    branchName: { type: String },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "Hod" },
    urgency: { type: String, enum: URGENCY_LEVELS },
    status: { type: String, enum: COMPLAINT_STATUSES, default: "Submitted" },
    studentPinNo: { type: String },
    escalatedAt: { type: Date },
    escalatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Admins" },
    escalatedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admins",
      default: null,
    },
    images: {
      type: [imageAttachmentSchema],
      default: [],
      validate: [arrayLimit, "{PATH} exceeds the limit of 3 attachments"],
    },
    // Filled in by the AI worker (src/worker.js). New complaints start as "pending".
    ai: {
      status: {
        type: String,
        enum: ["pending", "processing", "done", "failed"],
        default: "pending",
      },
      attempts: { type: Number, default: 0 },
      startedAt: { type: Date },
      processedAt: { type: Date },
      lastError: { type: String },
      category: { type: String },
      urgency: { type: String, enum: URGENCY_LEVELS },
      confidence: { type: Number },
      rationale: { type: String },
      summary: { type: String },
      source: { type: String, enum: ["llm", "rules"] },
      model: { type: String },
      embeddingModel: { type: String },
      similar: [
        {
          _id: false,
          complaintId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Complaints",
          },
          title: { type: String },
          score: { type: Number },
        },
      ],
      embedding: { type: [Number], select: false },
    },
  },
  { timestamps: true },
);
function arrayLimit(val) {
  return val.length <= 3;
}
module.exports = mongoose.model("Complaints", complaintSchema);
