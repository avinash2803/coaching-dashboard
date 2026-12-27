import express from "express";
import Student from "../models/student.js";
import adminAuth from "../middleware/adminAuth.js";
import { isValidProject, buildProjectFilter } from "../config/projects.js";

const router = express.Router();

function getReadCentreFilter(req) {
  const rawCentre = String(req.query.centre || "").toLowerCase();
  if (rawCentre === "all") return {};
  if (isValidProject(rawCentre)) return buildProjectFilter(rawCentre);
  return req.projectFilter;
}

/* ✅ IMPORT JSON (NEW – ADD THIS) */
router.post("/import", adminAuth, async (req, res) => {
  try {
    const students = req.body;

    if (!Array.isArray(students) || students.length === 0) {
      return res.status(400).json({ error: "No students provided" });
    }

    // Optional: clear old records before import
    await Student.deleteMany({ ...req.projectFilter, year: students[0].year });

    // Insert all students
    await Student.insertMany(students.map((s) => ({ ...s, project: req.projectSlug })));

    res.json({ message: "Students imported into MongoDB successfully" });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/* CREATE */
router.post("/", adminAuth, async (req, res) => {
  const student = await Student.create({ ...req.body, project: req.projectSlug });
  res.json(student);
});
/* READ BY YEAR */
router.get("/year/:year", async (req, res) => {

  try {

    const year = req.params.year;

    // student login → return only their profile
    if(req.session.user && req.session.user.role === "student"){

      const student = await Student.findById(req.session.user.studentId);

      if(!student){
        return res.json([]);
      }

      if(student.year !== year){
        return res.json([]);
      }

      return res.json([student]);

    }

    // admin login → return all students for that year
    const { course } = req.query;

let filter = { ...getReadCentreFilter(req), year };

if (course) {
  filter.course = course;
}

const students = await Student.find(filter).sort({ roll: 1 });

    res.json(students);

  } catch (error) {

    res.status(500).json({ error: error.message });

  }

});
/* READ ALL + SEARCH */
router.get("/", async (req, res) => {
  const { q } = req.query;
  const centreFilter = getReadCentreFilter(req);
  const filter = q
    ? { $and: [centreFilter, { name: { $regex: q, $options: "i" } }] }
    : centreFilter;

  const students = await Student.find(filter).sort({ roll: 1 });
  res.json(students);
});

/* UPDATE */
router.put("/:id", adminAuth, async (req, res) => {
  try {
    const { _id, project, ...updateData } = req.body;
    const student = await Student.findOneAndUpdate(
      { _id: req.params.id, ...req.projectFilter },
      updateData,
      { new: true }
    );
    if (!student) {
      return res.status(404).json({ error: "Student not found" });
    }
    res.json(student);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/* DELETE */
router.delete("/:id", async (req, res) => {

  if(!req.session.user ||( req.session.user.role !== "admin" && req.session.user.role !== "superadmin")){
    return res.status(403).json({error:"Admin access required"});
  }

  try {

    await Student.findOneAndDelete({ _id: req.params.id, ...req.projectFilter });

    res.json({ success: true });

  } catch(err){

    res.status(500).json({error:"Delete failed"});

  }

});
/* UPDATE PHOTO */
/* UPDATE PHOTO */
router.put("/:id/photo", async (req, res) => {
  try {
    const { fileId } = req.body;

    if (!fileId) {
      return res.status(400).json({ error: "fileId required" });
    }

    const student = await Student.findByIdAndUpdate(
      req.params.id,
      { photo: fileId },
      { new: true }
    );

    res.json(student);
  } catch (err) {
    res.status(500).json({ error: "Photo update failed" });
  }
});


export default router;
