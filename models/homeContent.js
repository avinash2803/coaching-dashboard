import mongoose from "mongoose";

const heroSlideSchema = new mongoose.Schema(
  {
    imageUrl: { type: String, required: true },
    r2Key: { type: String, default: "" },
    posY: { type: Number, default: 35, min: 0, max: 100 }
  },
  { _id: false }
);

const statCardSchema = new mongoose.Schema(
  {
    icon: { type: String, default: "🎓" },
    target: { type: Number, default: 0 },
    label: { type: String, required: true }
  },
  { _id: false }
);

const envCardSchema = new mongoose.Schema(
  {
    imageUrl: { type: String, required: true },
    r2Key: { type: String, default: "" },
    caption: { type: String, default: "" }
  },
  { _id: false }
);

const homeContentSchema = new mongoose.Schema(
  {
    project: { type: String, required: true, unique: true, default: "bhoramdev" },
    heroTag: { type: String, default: "Empowering Rural Youth, Building Brighter Futures" },
    heroTitle: { type: String, default: "BCCP – Education\nSupport Program" },
    heroSubtitle: {
      type: String,
      default: "District Level Intervention for Empowering youth through structured academic support, mentorship, and competitive exam preparation."
    },
    heroInitiative: { type: String, default: "An Initiative of BALCO CSR" },
    heroSlides: { type: [heroSlideSchema], default: [] },
    stats: { type: [statCardSchema], default: [] },
    envCards: { type: [envCardSchema], default: [] }
  },
  { timestamps: true }
);

export default mongoose.model("HomeContent", homeContentSchema);
