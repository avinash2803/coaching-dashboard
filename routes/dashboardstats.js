import express from "express";
import Dashboardstats from "../models/dashboardstats.js";
import adminAuth from "../middleware/adminAuth.js";

const router = express.Router();


// ✅ SAVE (Create ya Update)
router.post("/save-dashboard-stats", adminAuth, async (req, res) => {
  try {
    const {
      year,
      students,
      qualified,
      employment,
      achievementNote
    } = req.body;

    if (!year) {
      return res.status(400).json({ error: "Year is required" });
    }

    const existing = await Dashboardstats.findOne({ ...req.projectFilter, year });

    if (existing) {
      // update
      if (students !== undefined) existing.students = students;
      if (qualified !== undefined) existing.qualified = qualified;
      if (employment !== undefined) existing.employment = employment;
      if (achievementNote !== undefined) existing.achievementNote = achievementNote;

      await existing.save();
    } else {
      // create new
      await Dashboardstats.create({
        project: req.projectSlug,
        year,
        students,
        qualified,
        employment,
        achievementNote
      });
    }

    res.json({ success: true, message: "Dashboard data saved" });

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server Error" });
  }
});


// ✅ GET (year wise data)
router.get("/dashboard-stats", async (req, res) => {
  try {
    const { year } = req.query;

    if (!year) {
      return res.status(400).json({ error: "Year is required" });
    }

    const data = await Dashboardstats.findOne({ ...req.projectFilter, year });

    res.json(data || {});

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server Error" });
  }
});

export default router;
