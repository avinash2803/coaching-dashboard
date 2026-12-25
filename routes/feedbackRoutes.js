import express from "express";
import mongoose from "mongoose";
import Feedback from "../models/feedback.js";
import adminAuth from "../middleware/adminAuth.js";

const router = express.Router();

const getSlug = (req) =>
  (req.projectFilter && req.projectFilter.project) || req.projectSlug || "bhoramdev";

const VALID_ROLES = ["Student", "Parent", "Alumni", "Visitor", "Other"];
const VALID_CATEGORIES = ["Teaching", "Study Material", "Tests & Evaluation", "Facilities", "Suggestion", "General"];
const VALID_STATUSES = ["New", "Reviewed", "Resolved"];

router.get("/feedback", (req, res) => {
  res.render("feedback", {
    msg: req.query.msg || "",
    type: req.query.type || "success"
  });
});

router.post("/feedback", async (req, res) => {
  try {
    const project = getSlug(req);
    const name = String(req.body.name || "").trim().slice(0, 120);
    const message = String(req.body.message || "").trim().slice(0, 2000);
    const role = VALID_ROLES.includes(req.body.role) ? req.body.role : "Student";
    const category = VALID_CATEGORIES.includes(req.body.category) ? req.body.category : "General";
    const ratingNum = Number(req.body.rating);
    const rating = Number.isFinite(ratingNum) ? Math.max(1, Math.min(5, Math.round(ratingNum))) : 5;

    if (!name || !message) {
      return res.redirect("/feedback?msg=" + encodeURIComponent("Please enter your name and feedback message.") + "&type=danger");
    }

    await Feedback.create({ project, name, role, category, rating, message, status: "New" });
    return res.redirect("/feedback?msg=" + encodeURIComponent("Thank you! Your feedback has been submitted.") + "&type=success");
  } catch (err) {
    console.error("Feedback submit error:", err);
    return res.redirect("/feedback?msg=" + encodeURIComponent("Could not submit feedback. Please try again.") + "&type=danger");
  }
});

router.get("/admin/manage-feedback", adminAuth, async (req, res) => {
  try {
    const filter = { ...(req.projectFilter || { project: getSlug(req) }) };
    const statusFilter = VALID_STATUSES.includes(req.query.status) ? req.query.status : "";
    const listFilter = statusFilter ? { ...filter, status: statusFilter } : filter;

    const [allItems, items] = await Promise.all([
      Feedback.find(filter).sort({ createdAt: -1 }).lean(),
      Feedback.find(listFilter).sort({ createdAt: -1 }).lean()
    ]);

    const counts = { total: allItems.length, New: 0, Reviewed: 0, Resolved: 0 };
    let ratingSum = 0;
    for (const f of allItems) {
      if (counts[f.status] !== undefined) counts[f.status]++;
      ratingSum += Number(f.rating) || 0;
    }
    const avgRating = allItems.length ? (ratingSum / allItems.length).toFixed(1) : "0.0";

    res.render("admin/manage-feedback", {
      items,
      counts,
      avgRating,
      statusFilter,
      msg: req.query.msg || "",
      type: req.query.type || "success"
    });
  } catch (err) {
    console.error("Manage feedback error:", err);
    res.status(500).send("Unable to load feedback.");
  }
});

router.post("/admin/manage-feedback/:id/update", adminAuth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.redirect("/admin/manage-feedback?msg=" + encodeURIComponent("Invalid feedback ID.") + "&type=danger");
    }
    const filter = { _id: req.params.id, ...(req.projectFilter || { project: getSlug(req) }) };
    const status = VALID_STATUSES.includes(req.body.status) ? req.body.status : "Reviewed";
    const adminNote = String(req.body.adminNote || "").trim().slice(0, 1000);
    await Feedback.findOneAndUpdate(filter, { status, adminNote });
    return res.redirect("/admin/manage-feedback?msg=" + encodeURIComponent("Feedback updated.") + "&type=success");
  } catch (err) {
    console.error("Feedback update error:", err);
    return res.redirect("/admin/manage-feedback?msg=" + encodeURIComponent("Update failed.") + "&type=danger");
  }
});

router.post("/admin/manage-feedback/:id/delete", adminAuth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.redirect("/admin/manage-feedback?msg=" + encodeURIComponent("Invalid feedback ID.") + "&type=danger");
    }
    const filter = { _id: req.params.id, ...(req.projectFilter || { project: getSlug(req) }) };
    await Feedback.findOneAndDelete(filter);
    return res.redirect("/admin/manage-feedback?msg=" + encodeURIComponent("Feedback deleted.") + "&type=success");
  } catch (err) {
    console.error("Feedback delete error:", err);
    return res.redirect("/admin/manage-feedback?msg=" + encodeURIComponent("Delete failed.") + "&type=danger");
  }
});

export default router;
