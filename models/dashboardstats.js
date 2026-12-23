import mongoose from "mongoose";

const dashboardstatsSchema = new mongoose.Schema({
  project: {
    type: String,
    enum: ["bhoramdev", "maniyari", "korba"],
    default: "bhoramdev",
    index: true
  },
  year: { type: String, required: true },

  students: {
    total: Number,
    boys: Number,
    girls: Number
  },

qualified: [
  {
    name: String,
    boys: Number,
    girls: Number
  }
],

 employment: [
  {
    name: String,
    boys: Number,
    girls: Number
  }
],

achievementNote: {
  type: String,
  default: ""
}

}, { timestamps: true });

dashboardstatsSchema.index({ project: 1, year: 1 }, { unique: true });

export default mongoose.model("Dashboardstats", dashboardstatsSchema);
