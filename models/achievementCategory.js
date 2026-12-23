import mongoose from "mongoose";

const achievementCategorySchema = new mongoose.Schema({
  project: {
    type: String,
    enum: ["bhoramdev", "maniyari", "korba"],
    default: "bhoramdev",
    index: true
  },

    name: {
        type: String,
        required: true,
        trim: true
    },

    type: {
        type: String,
        enum: ["EMPLOYMENT", "QUALIFICATION"],
        required: true
    },

    active: {
        type: Boolean,
        default: true
    }

}, {
    timestamps: true
});

export default mongoose.model(
    "AchievementCategory",
    achievementCategorySchema
);
