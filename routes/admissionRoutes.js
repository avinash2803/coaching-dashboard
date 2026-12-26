import express from "express";
import Admission from "../models/admission.js";
import adminAuth from "../middleware/adminAuth.js";

const router = express.Router();

const getSlug = (req) =>
  (req.projectFilter && req.projectFilter.project) || req.projectSlug || "bhoramdev";

const getYear = (req) =>
  String(req.query.year || req.body?.year || req.selectedYear || "2026-27").trim() || "2026-27";

const DEFAULT_STEP_COLORS = ["#2563eb", "#b91c1c", "#0f766e", "#d97706", "#15803d", "#0f172a"];

const BHORAMDEV_FY27_DEFAULT = {
  project: "bhoramdev",
  year: "2026-27",
  title: "Entrance Examination & Admission Process | Batch 2 - FY27",
  subtitle:
    "Transparent selection pathway from registration screening to merit-based counselling and batch commencement.",
  totalRegistrations: 2843,
  regLabel: "Applications received",
  duplicateRegistrations: 647,
  dupLabel: "Removed during validation",
  validRegistrations: 2196,
  validLabel: "Admit cards issued",
  candidatesAppeared: 1657,
  appearedLabel: "Entrance examination",
  examCentres: 9,
  examReachLabel: "Entrance exam conducted",
  processHeadline: "Admission started according to the merit list through the counselling process.",
  processSubtitle: "Classes for the new Batch 2nd commenced from 19 May 2026.",
  summaryText:
    "2,843 registrations → validation → 2,196 valid candidates → entrance exam at 9 centres → merit list → counselling → Batch 2 classes from 19 May",
  steps: [
    { num: "01", title: "Registration", subtitle: "2,843 received", color: "#2563eb" },
    { num: "02", title: "Validation", subtitle: "647 duplicate / incorrect", color: "#b91c1c" },
    { num: "03", title: "Admit Card", subtitle: "2,196 valid registrations", color: "#0f766e" },
    { num: "04", title: "Entrance Exam", subtitle: "1,657 appeared", color: "#d97706" },
    { num: "05", title: "Merit List", subtitle: "Selection basis", color: "#15803d" },
    { num: "06", title: "Counselling", subtitle: "Admission process", color: "#0f172a" }
  ]
};

function makeEmptyTemplate(project, year) {
  return {
    project,
    year,
    title: `Entrance Examination & Admission Process | ${year}`,
    subtitle:
      "Transparent selection pathway from registration screening to merit-based counselling and batch commencement.",
    totalRegistrations: 0,
    regLabel: "Applications received",
    duplicateRegistrations: 0,
    dupLabel: "Removed during validation",
    validRegistrations: 0,
    validLabel: "Admit cards issued",
    candidatesAppeared: 0,
    appearedLabel: "Entrance examination",
    examCentres: 0,
    examReachLabel: "Entrance exam conducted",
    processHeadline: "Admission started according to the merit list through the counselling process.",
    processSubtitle: "",
    summaryText: "",
    steps: [
      { num: "01", title: "Registration", subtitle: "", color: "#2563eb" },
      { num: "02", title: "Validation", subtitle: "", color: "#b91c1c" },
      { num: "03", title: "Admit Card", subtitle: "", color: "#0f766e" },
      { num: "04", title: "Entrance Exam", subtitle: "", color: "#d97706" },
      { num: "05", title: "Merit List", subtitle: "Selection basis", color: "#15803d" },
      { num: "06", title: "Counselling", subtitle: "Admission process", color: "#0f172a" }
    ]
  };
}

router.get("/admissions", async (req, res) => {
  try {
    const project = getSlug(req);
    const year = getYear(req);
    const doc = await Admission.findOne({ project, year }).lean();
    const admission =
      doc || (project === "bhoramdev" && year === "2026-27" ? BHORAMDEV_FY27_DEFAULT : null);

    res.render("admissions", {
      admission,
      admissionYear: year
    });
  } catch (err) {
    console.error("Admissions view error:", err);
    res.status(500).send("Unable to load admission process.");
  }
});

router.get("/admin/manage-admissions", adminAuth, async (req, res) => {
  try {
    const project = getSlug(req);
    const year = getYear(req);
    const doc = await Admission.findOne({ project, year }).lean();
    const admission =
      doc ||
      (project === "bhoramdev" && year === "2026-27"
        ? BHORAMDEV_FY27_DEFAULT
        : makeEmptyTemplate(project, year));

    res.render("admin/manage-admissions", {
      admission,
      admissionYear: year,
      msg: req.query.msg || "",
      type: req.query.type || "success"
    });
  } catch (err) {
    console.error("Manage admissions error:", err);
    res.status(500).send("Unable to load admissions editor.");
  }
});

router.post("/admin/manage-admissions", adminAuth, async (req, res) => {
  try {
    const project = getSlug(req);
    const year = String(req.body.year || "2026-27").trim() || "2026-27";

    const nums = [].concat(req.body.stepNum || []);
    const titles = [].concat(req.body.stepTitle || []);
    const subtitles = [].concat(req.body.stepSubtitle || []);
    const colors = [].concat(req.body.stepColor || []);

    const steps = [];
    for (let i = 0; i < Math.max(titles.length, 6); i++) {
      const title = String(titles[i] || "").trim();
      if (!title) continue;
      steps.push({
        num: String(nums[i] || String(i + 1).padStart(2, "0")).trim(),
        title,
        subtitle: String(subtitles[i] || "").trim(),
        color: String(colors[i] || DEFAULT_STEP_COLORS[i % DEFAULT_STEP_COLORS.length]).trim()
      });
    }

    const totalRegistrations = Math.max(0, Number(req.body.totalRegistrations) || 0);
    const duplicateRegistrations = Math.max(0, Number(req.body.duplicateRegistrations) || 0);
    const validRegistrations = Math.max(0, Number(req.body.validRegistrations) || 0);
    const candidatesAppeared = Math.max(0, Number(req.body.candidatesAppeared) || 0);
    const examCentres = Math.max(0, Number(req.body.examCentres) || 0);

    const payload = {
      project,
      year,
      title: String(req.body.title || "").trim() || `Entrance Examination & Admission Process | ${year}`,
      subtitle: String(req.body.subtitle || "").trim(),
      totalRegistrations,
      regLabel: String(req.body.regLabel || "Applications received").trim(),
      duplicateRegistrations,
      dupLabel: String(req.body.dupLabel || "Removed during validation").trim(),
      validRegistrations,
      validLabel: String(req.body.validLabel || "Admit cards issued").trim(),
      candidatesAppeared,
      appearedLabel: String(req.body.appearedLabel || "Entrance examination").trim(),
      examCentres,
      examReachLabel: String(req.body.examReachLabel || "Entrance exam conducted").trim(),
      processHeadline: String(req.body.processHeadline || "").trim(),
      processSubtitle: String(req.body.processSubtitle || "").trim(),
      summaryText: String(req.body.summaryText || "").trim(),
      steps
    };

    await Admission.findOneAndUpdate({ project, year }, payload, {
      upsert: true,
      new: true,
      setDefaultsOnInsert: true
    });

    res.redirect(
      `/admin/manage-admissions?year=${encodeURIComponent(year)}&msg=${encodeURIComponent(
        `Admission process saved for ${year}!`
      )}&type=success`
    );
  } catch (err) {
    console.error("Save admissions error:", err);
    res.redirect(
      `/admin/manage-admissions?msg=${encodeURIComponent("Failed to save admission data.")}&type=danger`
    );
  }
});

export default router;
