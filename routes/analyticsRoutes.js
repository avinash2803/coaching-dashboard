import express from "express";
import Analytics
from "../models/analytics.js";
import Student from "../models/student.js";
import { calculateAttendanceForYear } from "../utils/attendanceCalculator.js";
import Achievement from "../models/achievement.js";
import { isValidProject, buildProjectFilter } from "../config/projects.js";
const router = express.Router();

function isEligible(student, month) {

    const monthMap = {
        June: 5,
        July: 6,
        August: 7,
        September: 8,
        October: 9,
        November: 10,
        December: 11,
        January: 0,
        February: 1,
        March: 2,
        April: 3,
        May: 4
    };
    if(!student.year) return false;

    const startYear = Number(student.year.split("-")[0]);

    const monthIndex = monthMap[month];

    const currentYear =
        monthIndex <= 4
            ? startYear + 1
            : startYear;

    const monthStart = new Date(currentYear, monthIndex, 1);
    const monthEnd = new Date(currentYear, monthIndex + 1, 0);

    // Admission Date
    let admission = monthStart;

    if (student.admissionDate) {

        const [d, m, y] =
            student.admissionDate.split("-");

        admission = new Date(y, m - 1, d);

        // Not admitted yet
        if (admission > monthEnd)
            return false;
    }

    // Dropout Date
    let dropout = monthEnd;

    if (
        student.status === "Dropout" &&
        student.dropoutDate
    ) {

        const [d, m, y] =
            student.dropoutDate.split("-");

        dropout = new Date(y, m - 1, d);

        // Left before this month
        if (dropout < monthStart)
            return false;
    }

    // Calculate actual overlap
    const effectiveStart =
        admission > monthStart
            ? admission
            : monthStart;

    const effectiveEnd =
        dropout < monthEnd
            ? dropout
            : monthEnd;

    const enrolledDays =
        Math.floor(
            (effectiveEnd - effectiveStart)
            / (1000 * 60 * 60 * 24)
        ) + 1;

    return enrolledDays >= 10;
}
router.get("/", async (req, res) => {

  try {
    
    const today = new Date();

const currentYear =
today.getMonth() >= 5
? `${today.getFullYear()}-${String(today.getFullYear() + 1).slice(-2)}`
: `${today.getFullYear() - 1}-${String(today.getFullYear()).slice(-2)}`;

const selectedYear =
req.query.year || req.selectedYear || "2025-26";

const rawCentre = String(req.query.centre || "").toLowerCase();
const isAllCentres = rawCentre === "all";
const selectedCentre = isAllCentres ? "all" : (isValidProject(rawCentre) ? rawCentre : req.projectSlug);
const centreFilter = isAllCentres ? {} : buildProjectFilter(selectedCentre);


    const attendanceSummary =
        await calculateAttendanceForYear(selectedYear, centreFilter);

    const cgpscResult = attendanceSummary.batches.CGPSC;
    const vyapamResult = attendanceSummary.batches.VYAPAM;

    const cgpscAttendance = cgpscResult.monthlyAverage;
    const vyapamAttendance = vyapamResult.monthlyAverage;
    const averageAttendance = attendanceSummary.overallAverage ?? 0;

const testFilter = { ...centreFilter };

const isAllYears =
  !selectedYear ||
  selectedYear.toLowerCase() === "all";

if (!isAllYears) {
  testFilter.year = selectedYear;
}


function generateTestAnalytics(
  students,
  testField
){

  const testMap = {};

  students.forEach(student => {

    const tests =
    student[testField] || {};

    Object.entries(tests)
    .forEach(([testName, testData]) => {

      const displayKey =
        isAllYears && student.year
          ? `${testName} (${student.year})`
          : testName;

      if(!testMap[displayKey]){

        testMap[displayKey] = {

          testName: displayKey,

          subject:
          testData.subject || "-",

          appeared: 0, totalPercent: 0,

          above60: 0,

          topper: "",

          topScore: -1,

          fullMarks:
          testData.fullMarks || 0
        };
      }

const rawScore = testData.score;
const normalizedScore =
  typeof rawScore === "string"
    ? rawScore.trim()
    : rawScore;

if(
  normalizedScore === "" ||
  normalizedScore === null ||
  normalizedScore === undefined ||
  String(normalizedScore).toUpperCase() === "AB"
){

  return;
}

const score = Number(normalizedScore);

if (Number.isNaN(score)) {
  return;
}

const fullMarks = Number(
  testData.fullMarks || 0
);

const calculatedPercentage =

fullMarks > 0
? (score / fullMarks) * 100
: 0;
if(score >= 0 && fullMarks > 0){

  testMap[displayKey]
  .appeared++; testMap[displayKey].totalPercent += calculatedPercentage;

  if(calculatedPercentage >= 60){

    testMap[displayKey]
    .above60++;
  }

  const entry = testMap[displayKey];
  if (score > entry.topScore) {
    entry.topScore = score;
    entry.topper = student.name || "";
  } else if (score === entry.topScore && entry.topScore >= 0) {
    const existingToppers = entry.topper
      ? entry.topper.split(", ").filter(Boolean)
      : [];
    if (student.name && !existingToppers.includes(student.name)) {
      existingToppers.push(student.name);
      entry.topper = existingToppers.join(", ");
    }
  }
}
    });
  });

  return Object.values(testMap).map(({ totalPercent, ...item }) => ({
    ...item,
    avgPercent: item.appeared > 0 ? Number((totalPercent / item.appeared).toFixed(1)) : 0, topScore: item.topScore >= 0 ? item.topScore : 0
  }));
}

const cgpscStudents =
await Student.find({
  ...testFilter,
  course: /^CGPSC$/i
});

const vyapamStudents =
await Student.find({
  ...testFilter,
  course: /^VYAPAM$/i
});

const cgpscClassTests =
generateTestAnalytics(
  cgpscStudents,
  "classTests"
);

const cgpscMockTests =
generateTestAnalytics(
  cgpscStudents,
  "mockTests"
);

const cgpscMainsTests =
generateTestAnalytics(
  cgpscStudents,
  "mainsTests"
);

const vyapamClassTests =
generateTestAnalytics(
  vyapamStudents,
  "classTests"
);

const vyapamMockTests =
generateTestAnalytics(
  vyapamStudents,
  "mockTests"
);


const totalClassTests =

cgpscClassTests.length +
vyapamClassTests.length;

const totalMockTests =

cgpscMockTests.length +
vyapamMockTests.length;

const totalMainsTests =

cgpscMainsTests.length;

const totalTests =

totalClassTests +
totalMockTests +
totalMainsTests;
if (!isAllCentres && selectedYear && selectedYear.toLowerCase() !== "all") {

    console.log("===== UPDATE START =====");
console.log("selectedYear =", selectedYear);
console.log("averageAttendance =", averageAttendance);

const result = await Analytics.findOneAndUpdate(
        { ...req.projectFilter, year: selectedYear },
        {
            $set: { project: req.projectSlug,
                averageAttendance: Number(averageAttendance),

                attendance: {
                    cgpsc: cgpscResult.monthlyAttendance,
                    vyapam: vyapamResult.monthlyAttendance
                }
            }
        },
        {
            upsert: true,
            new: true
        }
    );
console.log("Mongo Result =", result);
console.log("===== UPDATE END =====");
}
const achievementFilter =
  selectedYear && selectedYear.toLowerCase() !== "all"
    ? { ...centreFilter, year: selectedYear }
    : centreFilter;

const achievementRecords = await Achievement.find(
  achievementFilter
).select("studentId type").lean();

const employedStudents = new Set(
  achievementRecords
    .filter(a => a.type === "EMPLOYMENT" && a.studentId)
    .map(a => a.studentId.toString())
).size;

const qualifiedStudents = new Set(
  achievementRecords
    .filter(a => a.type === "QUALIFICATION" && a.studentId)
    .map(a => a.studentId.toString())
).size;
let analyticsData = {};

if(
  !selectedYear ||
  selectedYear.toLowerCase() === "all"
){

  const allAnalytics =
  await Analytics.find(centreFilter);

 analyticsData = {

  totalStudents:
    allAnalytics.reduce(
      (sum, item) =>
      sum + (item.totalStudents || 0),
      0
    ),

  activeStudents:
    allAnalytics.reduce(
      (sum, item) =>
      sum + (item.activeStudents || 0),
      0
    ),

  dropoutStudents:
    allAnalytics.reduce(
      (sum, item) =>
      sum + (item.dropoutStudents || 0),
      0
    ),

  employedStudents:
    allAnalytics.reduce(
      (sum, item) =>
      sum + (item.employedStudents || 0),
      0
    ),

  qualifiedStudents:
    allAnalytics.reduce(
      (sum, item) =>
      sum + (item.qualifiedStudents || 0),
      0
    ),

  hybridStudents:
    allAnalytics.reduce(
      (sum, item) =>
      sum + (item.hybridStudents || 0),
      0
    )
};

}else{

  const yearStudents =
    await Student.find({
      ...centreFilter,
      year: selectedYear
    });

  let existingAnalytics = {};
  let hybridStudents = 0;

  if (isAllCentres) {
    const existingAnalyticsDocs = await Analytics.find({
      ...centreFilter,
      year: selectedYear
    }).lean();
    hybridStudents = existingAnalyticsDocs.reduce(
      (sum, item) => sum + (item.hybridStudents || 0),
      0
    );
  } else {
    existingAnalytics =
      await Analytics.findOne({
        ...centreFilter,
        year: selectedYear
      }) || {};
    hybridStudents = existingAnalytics.hybridStudents || 0;
  }

  analyticsData = {

    ...((existingAnalytics && typeof existingAnalytics.toObject === "function") ? existingAnalytics.toObject() : {}),

    totalStudents:
      yearStudents.length,

    activeStudents:
      yearStudents.filter(
        student => student.status === "Active"
      ).length,

    dropoutStudents:
      yearStudents.filter(
        student => student.status === "Dropout"
      ).length,

    employedStudents,

    qualifiedStudents,

    // Keep existing Hybrid Learning value unchanged
    hybridStudents

  };
}

let totalDays = 0;

const sampleStudent =
[
  ...cgpscStudents,
  ...vyapamStudents
].find(student => student.attendance);

if(sampleStudent){

  Object.values(sampleStudent.attendance)
  .forEach(month => {

    if (month && Number(month.total) > 0) totalDays += Number(month.total);

  });

}

const totalSessions =
Math.round(totalDays * 4.5);

const totalHours =
totalSessions * 2;


res.render("analytics", {

  totalDays,

totalSessions,

totalHours,
  averageAttendance,

  cgpscAttendance,

  vyapamAttendance,

 cgpscClassTests,
cgpscMockTests,
cgpscMainsTests,

vyapamClassTests,
vyapamMockTests,

  totalClassTests,

  totalMockTests,

  totalMainsTests,

  totalTests,

  analyticsData,

  selectedYear,

  selectedCentre,

  isAllCentres
});



  } catch (error) {

  console.log(error);

  res.send(error.message);
}
});

export default router;
