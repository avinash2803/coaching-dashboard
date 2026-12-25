import express from "express";
import multer from "multer";
import xlsx from "xlsx";
import fs from "fs";
import Student from "../models/student.js";
import adminAuth from "../middleware/adminAuth.js";

const router = express.Router();
const upload = multer({ dest: "uploads/", limits: { fileSize: 10 * 1024 * 1024 } });
const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/* ================= TEST UPLOAD ================= */

/* ================= TEST UPLOAD ================= */

router.post("/upload-tests", adminAuth, upload.single("file"), async (req, res) => {
  try {
    let { testName, subject, fullMarks, testType, batch } = req.body;
    const year = String(req.body.year).split("(")[0].trim();

    /* ================= NORMALIZE TEST TYPE ================= */

    if (testType === "Class Test") testType = "classTests";
    if (testType === "Mock Exam") testType = "mockTests";if (testType === "Mains Test" || testType === "Mains Exam") testType = "mainsTests";  const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); if (testType !== "classTests" && testType !== "mockTests" && testType !== "mainsTests") { return res.status(400).json({ error: "Invalid test type" }); } if (testName && (testName.includes(".") || testName.includes("$"))) { return res.status(400).json({ error: "Test name cannot contain '.' or '$'" }); }

    /* ================= BASIC VALIDATION ================= */

    if (!req.file) {
      return res.status(400).json({ error: "Excel file missing" });
    }

    if (!testName) {
      return res.status(400).json({ error: "Test name missing" });
    }

    if (!testType) {
      return res.status(400).json({ error: "Test type missing" });
    }

    if (!batch) {
      return res.status(400).json({ error: "Batch not selected" });
    }

    if (!req.body.year) {
      return res.status(400).json({ error: "Year missing" });
    }

    if (!subject) {
      return res.status(400).json({ error: "Subject missing" });
    }

    if (!fullMarks || isNaN(Number(fullMarks)) || Number(fullMarks) <= 0) {
      return res.status(400).json({ error: "Valid full marks required" });
    }

    let updated = 0;
    let notFound = [];
    let errors = [];

    /* ================= READ EXCEL ================= */

    const workbook = xlsx.readFile(req.file.path);
    const sheet = workbook.Sheets[workbook.SheetNames[0]];

    const data = xlsx.utils.sheet_to_json(sheet, {
      header: 1,
      defval: ""
    });

    fs.unlinkSync(req.file.path);

    console.log("FIRST ROW:", data[0]);
    console.log("TOTAL ROWS:", data.length);

    /*
      NEW EXCEL FORMAT:

      Row 1:
      BALCO Connect Bhoramdev Vidyapeeth

      Row 2:
      Subject | Type | Date | Max Marks

      Row 3:
      S.No. | Roll No. | Student Name | Obtained | Max

      Row 4 onwards:
      Student data

      Column mapping:

      A = row[0] → S.No.          IGNORE
      B = row[1] → Roll No.       USE
      C-E         → Student Name  IGNORE
      F = row[5] → Obtained       USE
      G = row[6] → Max            IGNORE

      Full Marks comes from the website form.
    */

    /* ================= READ STUDENT RESULTS ================= */

    const testResults = [];

    for (let i = 3; i < data.length; i++) {
      try {
        const row = data[i];

        const roll = Number(row[1]);   // Column B = Roll No.
        const rawScore = row[5]; if (rawScore === "" || rawScore === null || rawScore === undefined || String(rawScore).trim() === "") { continue; } const score = Number(rawScore);  // Column F = Obtained Marks

        // Ignore completely blank rows
        if (row.every(cell => String(cell).trim() === "")) {
          continue;
        }

        // Validate Roll and Score
        if (!roll || isNaN(score)) {
          errors.push({
            row: i + 1,
            data: row,
            reason: "Invalid Roll No. or Obtained Marks"
          });
          continue;
        }

        // Score cannot be negative
        if (score < 0) {
          errors.push({
            row: i + 1,
            data: row,
            reason: "Obtained marks cannot be negative"
          });
          continue;
        }

        // Score cannot exceed full marks
        if (score > Number(fullMarks)) {
          errors.push({
            row: i + 1,
            data: row,
            reason: "Obtained marks greater than full marks"
          });
          continue;
        }

        testResults.push({
          roll,
          score
        });

      } catch (err) {
        console.error("Excel row error:", err);
        errors.push({
          row: i + 1,
          data: data[i],
          reason: err.message
        });
      }
    }

    console.log("VALID TEST RESULTS:", testResults.length);

    /* ================= CHECK EXCEL DATA ================= */

    if (testResults.length === 0) {
      return res.status(400).json({
        error: "No valid student test data found in Excel",
        errorsCount: errors.length
      });
    }

    /* ================= CALCULATE RANK ================= */

    /*
      Rank is calculated automatically from Obtained Marks.

      Example:

      154.76 → Rank 1
      145.46 → Rank 2
      145.46 → Rank 2
      138.82 → Rank 4

      Competition ranking:
      1, 2, 2, 4
    */

    const rankedResults = [...testResults].sort(
      (a, b) => b.score - a.score
    );

    let previousScore = null;
    let currentRank = 0;

    rankedResults.forEach((result, index) => {

      if (
        previousScore === null ||
        result.score !== previousScore
      ) {
        currentRank = index + 1;
      }

      result.rank = currentRank;

      previousScore = result.score;
    });

    console.log("RANKED RESULTS:", rankedResults);

    /* ================= RESET OLD TEST ================= */

    /*
      IMPORTANT:
      We only reset/delete the existing test AFTER
      successfully reading and validating the Excel.

      Therefore a bad Excel file will not destroy
      an existing test.
    */

    await Student.updateMany(
      { ...req.projectFilter,
        course: {
          $regex: `^${escapeRegex(batch.trim())}$`,
          $options: "i"
        },
        year
      },
      {
        $unset: {
          [`${testType}.${testName}`]: ""
        }
      }
    );

    /* ================= SET ALL STUDENTS AS AB ================= */

    await Student.updateMany(
      { ...req.projectFilter,
        course: {
          $regex: `^${escapeRegex(batch.trim())}$`,
          $options: "i"
        },
        year, status: "Active"
      },
      {
        $set: {
          [`${testType}.${testName}`]: {
            subject,
            fullMarks: Number(fullMarks),
            score: "AB",
            percent: "AB",
            rank: "AB"
          }
        }
      }
    );

    /* ================= UPDATE STUDENTS ================= */

    for (const result of rankedResults) {
      try {

        const { roll, score, rank } = result;

        const cleanBatch = String(batch).trim();

        const student = await Student.findOne({ ...req.projectFilter,
          roll,
          year,
          course: {
            $regex: `^${escapeRegex(cleanBatch)}$`,
            $options: "i"
          }
        });

        /* ---------- STUDENT NOT FOUND ---------- */

        if (!student) {
          console.log("NOT FOUND:", {
            roll,
            batch,
            year
          });

          notFound.push(roll);
          continue;
        }

        /* ---------- CALCULATE PERCENTAGE ---------- */

        const percent =
          ((score / Number(fullMarks)) * 100).toFixed(2);

        /* ---------- SAVE TEST RESULT ---------- */

        student[testType] = student[testType] || {};

        student[testType][testName] = {
          subject,
          fullMarks: Number(fullMarks),
          score,
          percent,
          rank
        };

        student.markModified(testType);

        await student.save();

        console.log("TEST SAVED:", {
          roll,
          batch: student.course,
          year: student.year,
          testName,
          score,
          percent,
          rank
        });

        updated++;

      } catch (err) {

        console.error("Student update error:", err);

        errors.push({
          roll: result.roll,
          score: result.score,
          reason: err.message
        });
      }
    }

    /* ================= RESPONSE ================= */

    res.json({
      success: true,
      updated,
      notFound,
      errorsCount: errors.length
    });

  } catch (err) {

    console.error("TEST UPLOAD ERROR:", err);

    res.status(500).json({
      error: "Upload failed"
    });
  }
});


/* ================= ATTENDANCE UPLOAD ================= */

router.post("/upload-attendance", adminAuth, upload.single("file"), async (req, res) => {
  try {
    const rawBatch = req.body?.batch;
    const rawMonth = req.body?.month;
    const rawYear = req.body?.year;
    const rawTotalDays = req.body?.totalDays;

    if (!req.file) return res.status(400).json({ error: "Excel file missing" });

    if (typeof rawBatch !== "string" || !rawBatch.trim()) {
      return res.status(400).json({ error: "Batch missing" });
    }
    const batch = rawBatch.trim();

    if (typeof rawMonth !== "string" || !rawMonth.trim()) {
      return res.status(400).json({ error: "Month missing" });
    }
    const month = rawMonth.trim();

    if (typeof rawYear !== "string" || !rawYear.trim()) {
      return res.status(400).json({ error: "Year missing" });
    }
    const year = rawYear.split("(")[0].trim();
    if (!year) {
      return res.status(400).json({ error: "Year missing" });
    }

    if (rawTotalDays === undefined || rawTotalDays === null || String(rawTotalDays).trim() === "") {
      return res.status(400).json({ error: "Total days missing" });
    }
    const totalDays = Number(rawTotalDays);
    if (!Number.isFinite(totalDays) || !Number.isInteger(totalDays) || totalDays < 1 || totalDays > 31) {
      return res.status(400).json({ error: "Total days must be an integer between 1 and 31" });
    }

    let updated = 0;
    let notFound = [];
    let errors = [];

    const workbook = xlsx.readFile(req.file.path);
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const data = xlsx.utils.sheet_to_json(sheet, {
      range: 2
    });

    for (const row of data) {
      try {
        const roll = Number(row["Roll No"]);
        const rawPresent = row["Present"];
        const rawAbsent = row["Absent"];

        const isBlank = (v) => v === undefined || v === null || String(v).trim() === "";
        if (!Number.isFinite(roll) || roll <= 0 || isBlank(rawPresent) || isBlank(rawAbsent)) {
          errors.push(row);
          continue;
        }

        const present = Number(rawPresent);
        const absent = Number(rawAbsent);

        if (!Number.isFinite(present) || !Number.isFinite(absent)) {
          errors.push(row);
          continue;
        }

        if (present < 0 || absent < 0 || present > totalDays) {
          errors.push(row);
          continue;
        }

        const cleanBatch = String(batch).trim();
        console.log("MATCH TRY:", {
          roll: Number(roll),
          batch,
          year
        });

        const student = await Student.findOne({
          ...req.projectFilter,
          roll: Number(roll),
          year: year,
          status: "Active",
          course: { $regex: `^${escapeRegex(cleanBatch)}$`, $options: "i" }
        });

        if (!student) {
          console.log("NOT FOUND:", {
            roll: Number(roll),
            batch,
            year
          });
          notFound.push(roll);
          continue;   // 🔥 VERY IMPORTANT
        }

        student.attendance = student.attendance || {};

        student.attendance[month] = {
          total: totalDays,
          present,
          absent
        };
        student.markModified("attendance");
        await student.save();
        console.log("SAVED:", {
          roll,
          batch: student.course,
          year: student.year,
          month,
          data: student.attendance[month]
        });

        updated++;

      } catch (err) {
        errors.push(row);
      }
    }

    res.json({
      success: true,
      updated,
      notFound,
      errorsCount: errors.length
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Upload failed" });
  } finally {
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
  }
});

/* ================= LIST UPLOADED TESTS ================= */

const ALLOWED_TEST_TYPES = ["classTests", "mockTests", "mainsTests"];

function normalizeTestType(rawType) {
  let type = String(rawType || "").trim();
  if (type === "Class Test") type = "classTests";
  if (type === "Mock Exam") type = "mockTests";
  if (type === "Mains Test" || type === "Mains Exam") type = "mainsTests";
  return type;
}

router.get("/list-tests", adminAuth, async (req, res) => {
  try {
    const { year, batch } = req.query;
    const testType = normalizeTestType(req.query.testType);

    if (!ALLOWED_TEST_TYPES.includes(testType)) {
      return res.status(400).json({ error: "Invalid test type" });
    }

    const filter = { ...req.projectFilter };

    if (year && String(year).trim()) {
      filter.year = String(year).split("(")[0].trim();
    }

    if (batch && String(batch).trim() && String(batch).trim() !== "All Batches") {
      const cleanBatch = String(batch).trim();
      filter.course = {
        $regex: `^${escapeRegex(cleanBatch)}$`,
        $options: "i"
      };
    }

    const tests = await Student.aggregate([
      { $match: filter },
      {
        $project: {
          testEntries: {
            $objectToArray: { $ifNull: [`$${testType}`, {}] }
          }
        }
      },
      { $unwind: "$testEntries" },
      {
        $group: {
          _id: "$testEntries.k",
          count: { $sum: 1 }
        }
      },
      {
        $project: {
          _id: 0,
          testName: "$_id",
          count: 1
        }
      },
      { $sort: { testName: 1 } }
    ]);

    return res.json({ success: true, tests });
  } catch (err) {
    console.error("LIST TESTS ERROR:", err);
    return res.status(500).json({ error: "Failed to list tests" });
  }
});

/* ================= MOVE UPLOADED TEST ================= */

router.post("/move-test", adminAuth, async (req, res) => {
  try {
    const { year, batch, testName } = req.body;
    const fromType = normalizeTestType(req.body.fromType);
    const toType = normalizeTestType(req.body.toType);

    if (!ALLOWED_TEST_TYPES.includes(fromType) || !ALLOWED_TEST_TYPES.includes(toType)) {
      return res.status(400).json({ error: "Invalid test type" });
    }

    if (fromType === toType) {
      return res.status(400).json({ error: "Source and destination test types must be different" });
    }

    const cleanYear = year ? String(year).split("(")[0].trim() : "";
    if (!cleanYear) {
      return res.status(400).json({ error: "Year is required" });
    }

    const cleanTestName = typeof testName === "string" ? testName.trim() : "";
    if (!cleanTestName) {
      return res.status(400).json({ error: "Test name is required" });
    }

    if (cleanTestName.includes(".") || cleanTestName.includes("$")) {
      return res.status(400).json({ error: "Test name cannot contain '.' or '$'" });
    }

    const filter = {
      ...req.projectFilter,
      year: cleanYear,
      [`${fromType}.${cleanTestName}`]: { $exists: true }
    };

    if (batch && String(batch).trim() && String(batch).trim() !== "All Batches") {
      const cleanBatch = String(batch).trim();
      filter.course = {
        $regex: `^${escapeRegex(cleanBatch)}$`,
        $options: "i"
      };
    }

    const result = await Student.updateMany(filter, {
      $rename: {
        [`${fromType}.${cleanTestName}`]: `${toType}.${cleanTestName}`
      }
    });

    return res.json({ success: true, movedCount: result.modifiedCount });
  } catch (err) {
    console.error("MOVE TEST ERROR:", err);
    return res.status(500).json({ error: "Failed to move test" });
  }
});

/* ================= BULK STUDENT TEMPLATE ================= */
router.get("/students-template", adminAuth, (req, res) => {
  try {
    const headers = ["Roll", "Name", "Father Name", "Mobile", "Father Mobile", "Email", "DOB", "Gender", "Category", "Course", "Admission Date", "Area", "Status"];
    const sampleRow = [101, "Sample Student", "Sample Father", "9876543210", "9876543211", "student@example.com", "2004-05-15", "Male", "OBC", "CGPSC", "2025-07-01", "Raipur", "Active"];
    const wb = xlsx.utils.book_new();
    const ws = xlsx.utils.aoa_to_sheet([headers, sampleRow]);
    xlsx.utils.book_append_sheet(wb, ws, "Students");
    const buffer = xlsx.write(wb, { type: "buffer", bookType: "xlsx" });
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", 'attachment; filename="students_template.xlsx"');
    return res.send(buffer);
  } catch (err) {
    console.error("STUDENTS TEMPLATE ERROR:", err);
    return res.status(500).json({ error: "Failed to generate template" });
  }
});
/* ================= BULK UPLOAD STUDENTS ================= */
const STUDENT_HEADER_MAP = {
  roll: "roll",
  rollno: "roll",
  rollnumber: "roll",
  name: "name",
  studentname: "name",
  fathername: "father",
  father: "father",
  fathersname: "father",
  mobile: "studentMobile",
  studentmobile: "studentMobile",
  mobileno: "studentMobile",
  phone: "studentMobile",
  fathermobile: "fatherMobile",
  fathersmobile: "fatherMobile",
  fatherphone: "fatherMobile",
  fathermobileno: "fatherMobile",
  email: "email",
  emailid: "email",
  dob: "dob",
  dateofbirth: "dob",
  gender: "gender",
  sex: "gender",
  category: "category",
  course: "course",
  batch: "course",
  admissiondate: "admissionDate",
  doj: "admissionDate",
  area: "area",
  address: "area",
  status: "status",
  nameofstudent: "name",
  fullname: "name",
  candidatename: "name",
  rollnum: "roll",
  studentsmobileno: "studentMobile",
  studentmobileno: "studentMobile",
  contact: "studentMobile",
  contactno: "studentMobile",
  fathersmobileno: "fatherMobile",
  parentmobile: "fatherMobile",
  emailaddress: "email",
  mail: "email",
  birthdate: "dob",
  dateofadmission: "admissionDate",
  doa: "admissionDate",
  caste: "category",
  socialcategory: "category",
  rank: "rank",
  meritrank: "rank",
  aadharno: "aadhaar",
  aadhaarno: "aadhaar",
  aadhar: "aadhaar",
  aadhaar: "aadhaar",
  bloodgroup: "bloodGroup",
  bg: "bloodGroup",
  village: "area"
};

function normalizeHeaderKey(header) {
  return String(header || "").toLowerCase().replace(/[\s_.'"]/g, "");
}

function normalizeStudentStatus(rawStatus) {
  const s = String(rawStatus || "").trim().toLowerCase();
  if (s === "dropout") return "Dropout";
  return "Active";
}

function formatExcelDate(val) {
  if (val === undefined || val === null || String(val).trim() === "") return "";
  if (typeof val === "number" && Number.isFinite(val)) {
    const parsed = xlsx.SSF.parse_date_code(val);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, "0")}-${String(parsed.d).padStart(2, "0")}`;
    }
  }
  const str = String(val).trim();
  if (/^\d{4,6}(\.\d+)?$/.test(str)) {
    const num = Number(str);
    if (num >= 1000 && num <= 100000) {
      const parsed = xlsx.SSF.parse_date_code(num);
      if (parsed && parsed.y && parsed.m && parsed.d) {
        return `${parsed.y}-${String(parsed.m).padStart(2, "0")}-${String(parsed.d).padStart(2, "0")}`;
      }
    }
  }
  return str;
}

router.post("/upload-students", adminAuth, upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "Excel or CSV file missing" });
    }
    const rawYear = req.body && req.body.year ? String(req.body.year) : "";
    const cleanYear = rawYear.split("(")[0].trim();
    if (!cleanYear) {
      return res.status(400).json({ error: "Year is required" });
    }
    const updateExisting = String(req.body && req.body.updateExisting) === "true";
    const workbook = xlsx.readFile(req.file.path);
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = xlsx.utils.sheet_to_json(sheet, { defval: "" });

    let addedCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    let invalidCount = 0;

    for (const row of rows) {
      const mapped = {};
      for (const [key, val] of Object.entries(row)) {
        const schemaField = STUDENT_HEADER_MAP[normalizeHeaderKey(key)];
        if (schemaField) {
          mapped[schemaField] = val;
        }
      }

      const rawRoll = mapped.roll;
      const roll = rawRoll === "" || rawRoll === null || rawRoll === undefined ? NaN : Number(String(rawRoll).trim());
      const name = String(mapped.name || "").trim();

      if (!Number.isFinite(roll) || roll <= 0 || !name) {
        invalidCount++;
        continue;
      }

      const cleanData = { name };
      const textFields = ["rank", "aadhaar", "bloodGroup", "father", "studentMobile", "fatherMobile", "email", "dob", "gender", "category", "course", "admissionDate", "area"];
      for (const field of textFields) {
        const val = mapped[field];
        if (val !== undefined && val !== null && String(val).trim() !== "") {
          cleanData[field] = String(val).trim();
          if (field === "dob" || field === "admissionDate") {
            cleanData[field] = formatExcelDate(val);
          }
        }
      }

      const rawStatus = mapped.status !== undefined && mapped.status !== null ? String(mapped.status).trim() : "";

      const existing = await Student.findOne({
        ...req.projectFilter,
        year: cleanYear,
        roll
      });

      if (existing) {
        if (!updateExisting) {
          skippedCount++;
          continue;
        }
        for (const [field, value] of Object.entries(cleanData)) {
          existing[field] = value;
        }
        if (rawStatus !== "") {
          existing.status = normalizeStudentStatus(rawStatus);
        }
        await existing.save();
        updatedCount++;
      } else {
        await Student.create({
          project: req.projectSlug || "bhoramdev",
          year: cleanYear,
          roll,
          ...cleanData,
          status: normalizeStudentStatus(rawStatus)
        });
        addedCount++;
      }
    }

    return res.json({
      success: true,
      project: req.projectSlug,
      year: cleanYear,
      addedCount,
      updatedCount,
      skippedCount,
      invalidCount,
      ...(invalidCount > 0 && addedCount === 0
        ? {
            detectedHeaders: rows.length > 0 ? Object.keys(rows[0]) : [],
            hint: `No valid rows imported. Detected headers: ${rows.length > 0 ? Object.keys(rows[0]).join(", ") : "(none)"}`
          }
        : {})
    });
  } catch (err) {
    console.error("BULK UPLOAD STUDENTS ERROR:", err);
    return res.status(500).json({ error: "Failed to upload students" });
  } finally {
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
  }
});


export default router;
