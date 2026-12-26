import mongoose from "mongoose";

const stepSchema = new mongoose.Schema(
  {
    num: { type: String, required: true },
    title: { type: String, required: true },
    subtitle: { type: String, default: "" },
    color: { type: String, default: "#2563eb" }
  },
  { _id: false }
);

const admissionSchema = new mongoose.Schema(
  {
    project: { type: String, required: true, default: "bhoramdev" },
    year: { type: String, required: true, default: "2026-27" },
    title: { type: String, default: "Entrance Examination & Admission Process | Batch 2 - FY27" },
    subtitle: {
      type: String,
      default: "Transparent selection pathway from registration screening to merit-based counselling and batch commencement."
    },
    totalRegistrations: { type: Number, default: 0 },
    regLabel: { type: String, default: "Applications received" },
    duplicateRegistrations: { type: Number, default: 0 },
    dupLabel: { type: String, default: "Removed during validation" },
    validRegistrations: { type: Number, default: 0 },
    validLabel: { type: String, default: "Admit cards issued" },
    candidatesAppeared: { type: Number, default: 0 },
    appearedLabel: { type: String, default: "Entrance examination" },
    examCentres: { type: Number, default: 0 },
    examReachLabel: { type: String, default: "Entrance exam conducted" },
    processHeadline: {
      type: String,
      default: "Admission started according to the merit list through the counselling process."
    },
    processSubtitle: {
      type: String,
      default: "Classes for the new Batch 2nd commenced from 19 May 2026."
    },
    summaryText: { type: String, default: "" },
    steps: { type: [stepSchema], default: [] }
  },
  { timestamps: true }
);

admissionSchema.index({ project: 1, year: 1 }, { unique: true });

export default mongoose.model("Admission", admissionSchema);
