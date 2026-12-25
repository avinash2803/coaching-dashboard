import mongoose from "mongoose";

const feedbackSchema = new mongoose.Schema(
  {
    project: { type: String, required: true, default: "bhoramdev", index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    role: {
      type: String,
      enum: ["Student", "Parent", "Alumni", "Visitor", "Other"],
      default: "Student"
    },
    category: {
      type: String,
      enum: ["Teaching", "Study Material", "Tests & Evaluation", "Facilities", "Suggestion", "General"],
      default: "General"
    },
    rating: { type: Number, min: 1, max: 5, required: true, default: 5 },
    message: { type: String, required: true, trim: true, maxlength: 2000 },
    status: {
      type: String,
      enum: ["New", "Reviewed", "Resolved"],
      default: "New"
    },
    adminNote: { type: String, default: "", trim: true, maxlength: 1000 }
  },
  { timestamps: true }
);

export default mongoose.model("Feedback", feedbackSchema);
