import express from "express";
import XLSX from "xlsx";
import multer from "multer";
import mongoose from "mongoose";
import fs from "fs";
import adminAuth from "../middleware/adminAuth.js";

const router = express.Router();
const upload = multer({ dest: "uploads/", limits: { fileSize: 10 * 1024 * 1024 } });

// ✅ Upload page open
router.get("/upload-syllabus", adminAuth, (req, res) => {
  res.render("admin/upload-syllabus");
});

// ✅ Upload Excel
router.post("/upload-syllabus", adminAuth, upload.single("file"), async (req, res) => {
  const { course, year } = req.body;
  const months = [
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
    "January",
    "February",
    "March"
  ];

  function excelDateToJSDate(serial) {
    if (!serial) return "";
    const utc_days = Math.floor(serial - 25569);
    const utc_value = utc_days * 86400;
    const date_info = new Date(utc_value * 1000);

    const day = date_info.getDate().toString().padStart(2, '0');
    const month = (date_info.getMonth() + 1).toString().padStart(2, '0');
    const yr = date_info.getFullYear();

    return `${day}-${month}-${yr}`;
  }

  let data = [];

  try {
    if (req.file) {
      const workbook = XLSX.readFile(req.file.path);
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const raw = XLSX.utils.sheet_to_json(sheet, { range: 1 });

      data = raw.map((row, index) => ({
        sn: row["S.N"] || index + 1,
        subject: row["Subject"] || "",
        faculty: row["Faculty"] || "",

        startDate: excelDateToJSDate(row["Start Date"]),
        endDate: excelDateToJSDate(row["End Date"]),

        planned:
          Number(
            row["Planned"] ||
            row["Planned Classes"] ||
            row["No. of classes Planned"]
          ) || 0,

        executed:
          Number(
            row["Executed"] ||
            row["Executed Classes"] ||
            row["No. of Classes Executed"]
          ) || 0,

        status: row["Status"] || "",
        project: req.projectSlug,
        course,
        year
      }));

      if (data.length > 0) {
        await mongoose.connection
          .collection("syllabus")
          .deleteMany({ ...req.projectFilter, course, year });

        await mongoose.connection
          .collection("syllabus")
          .insertMany(data);
      }
    }

    let latestProgress = 0;

    for (const month of months) {
      const progress = Number(req.body[month]) || 0;

      if (progress > 0) {
        if (progress > latestProgress) {
          latestProgress = progress;
        }

        await mongoose.connection
          .collection("monthlyprogress")
          .updateOne(
            {
              course,
              year,
              month,
              ...req.projectFilter
            },
            {
              $set: {
                progress,
                project: req.projectSlug
              }
            },
            {
              upsert: true
            }
          );
      }
    }

    await mongoose.connection.collection("progress").updateOne(
      { ...req.projectFilter, course, year },
      {
        $set: {
          progress: latestProgress,
          project: req.projectSlug
        }
      },
      {
        upsert: true
      }
    );

    res.redirect(`/admin/syllabus?year=${year}`);
  } catch (err) {
    console.error("Upload syllabus error:", err);
    res.status(500).send("Server Error");
  } finally {
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
  }
});

// ✅ Show syllabus page
router.get("/syllabus", async (req, res) => {
  const year = req.selectedYear === "all" ? "2025-26" : req.selectedYear;

  const CGpscData = await mongoose.connection
    .collection("syllabus")
    .find({ ...req.projectFilter, course: "CGPSC", year })
    .sort({ sn: 1 })
    .toArray();

  const vyapamData = await mongoose.connection
    .collection("syllabus")
    .find({ ...req.projectFilter, course: "VYAPAM", year })
    .sort({ sn: 1 })
    .toArray();

  const cg = await mongoose.connection.collection("progress")
    .findOne({ ...req.projectFilter, course: "CGPSC", year });

  const vy = await mongoose.connection.collection("progress")
    .findOne({ ...req.projectFilter, course: "VYAPAM", year });

  const cgProgress = cg?.progress || 0;
  const vyapamProgress = vy?.progress || 0;

  res.render("syllabus", {
    selectedYear: year,
    CGpscData,
    vyapamData,
    CGpscProgress: cgProgress,
    vyapamProgress: vyapamProgress
  });
});

router.get("/api/monthly-progress/:year", async (req, res) => {
  const year = req.params.year;

  const cgpsc = await mongoose.connection
    .collection("monthlyprogress")
    .find({ ...req.projectFilter, course: "CGPSC", year })
    .toArray();

  const vyapam = await mongoose.connection
    .collection("monthlyprogress")
    .find({ ...req.projectFilter, course: "VYAPAM", year })
    .toArray();

  res.json({
    cgpsc,
    vyapam
  });
});

export default router;
