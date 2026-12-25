import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import mongoose from "mongoose";
import OpenAI from "openai";

import Student from "../models/student.js";
import Success from "../models/success.js";
import Notice from "../models/notice.js";
import Achievement from "../models/achievement.js";
import Analytics from "../models/analytics.js";
import { calculateAttendanceForYear } from "../utils/attendanceCalculator.js";

const router = express.Router();

/* ===================================================
   PATHS
=================================================== */

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/* ===================================================
   FAQ DATA
=================================================== */

const faqPath = path.join(
    __dirname,
    "../data/faqs.json"
);

let faqs = [];
try {
    faqs = JSON.parse(
        fs.readFileSync(faqPath, "utf8")
    );
} catch (err) {
    console.error("Failed to load faqs.json:", err);
}

/* ===================================================
   KNOWLEDGE BASE
=================================================== */

const knowledgePath = path.join(
    __dirname,
    "../data/knowledge.txt"
);

let knowledge = "";
try {
    knowledge = fs.readFileSync(
        knowledgePath,
        "utf8"
    );
} catch (err) {
    console.error("Failed to load knowledge.txt:", err);
}

/* ===================================================
   OPENAI
=================================================== */

let client = null;

function getOpenAIClient() {
    if (
        !process.env.OPENAI_API_KEY ||
        !process.env.OPENAI_API_KEY.startsWith("sk-")
    ) {
        return null;
    }

    if (!client) {
        client = new OpenAI({
            apiKey: process.env.OPENAI_API_KEY
        });
    }

    return client;
}

/* ===================================================
   CHAT API
=================================================== */
function buildEmploymentSummary(achievements){

    const uniqueStudents = new Set();

    const departmentMap = {};

    achievements.forEach(item=>{

        if(item.type!=="EMPLOYMENT") return;

        if(!item.studentId) return;

        uniqueStudents.add(item.studentId.toString());

        const category=(item.category || "").trim();

        departmentMap[category]=(departmentMap[category]||0)+1;

    });

    return{

        studentsEmployed:uniqueStudents.size,

        employmentAchievements:Object.values(departmentMap)
            .reduce((a,b)=>a+b,0),

        departments:Object.entries(departmentMap)
        .map(([name,total])=>({name,total}))
        .sort((a,b)=>b.total-a.total)

    };

}


function buildQualificationSummary(achievements){

    const uniqueStudents=new Set();

    const examMap={};

    achievements.forEach(item=>{

        if(item.type!=="QUALIFICATION") return;

        if(!item.studentId) return;

        uniqueStudents.add(item.studentId.toString());

        const category=(item.category || "").trim();

        examMap[category]=(examMap[category]||0)+1;

    });

    return{

        studentsQualified:uniqueStudents.size,

        qualificationAchievements:Object.values(examMap)
            .reduce((a,b)=>a+b,0),

        exams:Object.entries(examMap)
        .map(([name,total])=>({name,total}))
        .sort((a,b)=>b.total-a.total)

    };

}
router.post("/", async (req, res) => {

try {

    /* ============================
       USER MESSAGE
    ============================ */

    const message = typeof req.body?.message === "string"
        ? req.body.message.trim().toLowerCase()
        : "";

    const normalizeMatch = (s) =>
        String(s || "").toLowerCase().replace(/[-_()/]+/g, " ").replace(/\s+/g, " ").trim();
    const normalizedMessage = normalizeMatch(message);
    /* ===================================================
   ACADEMIC YEAR SELECTION
=================================================== */

if (message === "select academic year") {

    const years = (await Analytics.find(req.projectFilter).distinct("year"))
        .filter(Boolean)
        .sort();

    return res.json({

        reply: "📅 Please select your Academic Year",

        suggestions: years.map(
            y => `📅 ${y}`
        )

    });

}


/* ============================
   YEAR DETECTION
============================ */

const yearMatch =
    message.match(/\d{4}-\d{2}/);


/* ============================
   ALL ACADEMIC YEARS MODE
============================ */

const allYears =
    message.includes("all academic years") ||
    /\ball\s*$/.test(message);


/* ============================
   NORMAL YEAR MODE
============================ */

let year;

if (yearMatch) {

    year = yearMatch[0];

} else {

    const latest =
        await Analytics
        .findOne({ ...req.projectFilter })
        .sort({ year: -1 })
        .select("year");

    year =
        latest?.year || "2025-26";

}


/* ============================
   SELECTED YEAR
============================ */

const selectedYear = year;

// Shared attendance calculation used by Analytics and the chatbot.
// Attendance is intentionally not combined in "All Academic Years" mode.
const attendanceSummary = allYears
    ? null
    : await calculateAttendanceForYear(selectedYear, req.projectFilter);

const formatAttendance = value =>
    value == null ? "Not Available" : `${value}%`;

/* ============================
   ANALYTICS
============================ */

/*
   Analytics remains year-specific.

   This is intentional because attendance,
   active students, dropout and other
   year-specific metrics should not be
   combined across academic years.
*/

const analytics =
    await Analytics.findOne({
        ...req.projectFilter,
        year: selectedYear
    }) || {};

const achievementData =
    allYears
        ? await Achievement.find({ ...req.projectFilter })
        : await Achievement.find({ ...req.projectFilter, year });
const employmentSummary =
    buildEmploymentSummary(achievementData);

const qualificationSummary =
    buildQualificationSummary(achievementData); let _allYearAchievementData = allYears ? achievementData : null; const getAllYearAchievementData = async () => { if (!_allYearAchievementData) { _allYearAchievementData = await Achievement.find({ ...req.projectFilter }); } return _allYearAchievementData; };

    const cgpscProgress =
        await mongoose.connection
        .collection("progress")
        .findOne({
            ...req.projectFilter,
            course: "CGPSC",
            year
        });

    const vyapamProgress =
        await mongoose.connection
        .collection("progress")
        .findOne({
            ...req.projectFilter,
            course: "VYAPAM",
            year
        });

    const syllabus =
        await mongoose.connection
        .collection("syllabus")
        .find({
            ...req.projectFilter,
            year
        })
        .toArray();

/* ===================================================
   TOTAL ENROLLMENT
=================================================== */

if (
    [
        "student",
        "students",
        "enrollment",
        "enrolled",
        "admission",
        "total strength",
        "total enrollment"
    ].some(word => message.includes(word))
) {

   const students =
    allYears
        ? await Student.find({ ...req.projectFilter })
        : await Student.find({ ...req.projectFilter, year });

const totalStudents = students.length;

const maleStudents = students.filter(
    s => s.gender?.toUpperCase() === "MALE"
).length;

const femaleStudents = students.filter(
    s => s.gender?.toUpperCase() === "FEMALE"
).length;

const cgpscStudents = students.filter(
    s => s.course === "CGPSC"
).length;

const vyapamStudents = students.filter(
    s => s.course === "VYAPAM"
).length;

// Category-wise
const categoryMap = {};

students.forEach(student => {

    const category = student.category || "Unknown";

    categoryMap[category] =
        (categoryMap[category] || 0) + 1;

});

let reply = `👨‍🎓 Enrollment Summary
────────────────────

🎓 Total Students
• ${totalStudents}

👨 Male Students
• ${maleStudents}

👩 Female Students
• ${femaleStudents}

📚 Course-wise Enrollment

• CGPSC : ${cgpscStudents}
• VYAPAM : ${vyapamStudents}

🏷 Category-wise

`;

Object.entries(categoryMap).forEach(([name,total])=>{

    reply += `• ${name} : ${total}\n`;

});

reply += `

⚠ Student Status

• Active : ${allYears ? "All Years" : (analytics.activeStudents || 0)}
• Dropout : ${allYears ? "All Years" : (analytics.dropoutStudents || 0)}

📅 Academic Year
• ${allYears ? "All Academic Years" : year}`;

return res.json({
    reply,
    suggestions: [
        "Attendance",
        "Dropout",
        "Achievements"
    ]
});

}


/* ===================================================
   ATTENDANCE
=================================================== */
const isMonthWiseAttendance =
    message.includes("month-wise") ||
    message.includes("month wise");

const isAttendanceQuestion =
    [
        "attendance",
        "present",
        "attendance report",
        "average attendance",
        "attendance percentage"
    ].some(word => message.includes(word)) ||
    /^\d{4}-\d{2}\s*$/.test(message);

if (allYears && isAttendanceQuestion) {
    return res.json({
        reply: `📊 Attendance is maintained separately by Academic Year.

Please select a specific Academic Year:

• 2025-26
• 2026-27

📅 All Academic Years is intended for cumulative information such as achievements, selections and employment.`,
        suggestions: [
            "Attendance 2025-26",
            "Attendance 2026-27"
        ]
    });
}

if (isAttendanceQuestion) {
    const cgpsc = attendanceSummary?.batches?.CGPSC;
    const vyapam = attendanceSummary?.batches?.VYAPAM;

    if (isMonthWiseAttendance) {
        let reply = `📅 Month-wise Attendance

Academic Year : ${selectedYear}

`;

        for (const month of attendanceSummary?.months || []) {
            reply += `${month}
CGPSC : ${cgpsc?.monthlyAttendance?.[month] ?? "N/A"}%
VYAPAM : ${vyapam?.monthlyAttendance?.[month] ?? "N/A"}%

`;
        }

        return res.json({ reply, suggestions: [] });
    }

    const overallAverage =
        attendanceSummary?.overallAverage ?? "Not Available";
    const cgpscAverage = cgpsc?.average ?? "Not Available";
    const vyapamAverage = vyapam?.average ?? "Not Available";

    const formatPercent = value =>
        value === "Not Available" ? value : `${value}%`;

    const reply = `📊 Attendance Summary
────────────────────

📅 Academic Year
• ${selectedYear}

📈 Overall Average Attendance
• ${formatPercent(overallAverage)}

🎓 CGPSC Average Attendance
• ${formatPercent(cgpscAverage)}

📝 VYAPAM Average Attendance
• ${formatPercent(vyapamAverage)}

👇 Choose an option below`;

    return res.json({
        reply,
        suggestions: [`📅 Month-wise Attendance ${selectedYear}`]
    });
}

/* ===================================================
   ACTIVE STUDENTS
=================================================== */

if (message.includes("active")) {

    return res.json({

        reply:
`📈 Active Students

${analytics.activeStudents || 0}

Academic Year : ${year}`

    });

}


/* ===================================================
   DROPOUT
=================================================== */

if (message.includes("dropout")) {

    return res.json({

        reply:
`📉 Dropout Students

${analytics.dropoutStudents || 0}

Academic Year : ${year}`

    });

}

/* ===================================================
   AREA / VILLAGE / RURAL / URBAN
=================================================== */

if (/\b(village|rural|urban|area)\b/.test(message)) {

    const areaFilter = {
        ...req.projectFilter,
        ...(allYears ? {} : { year: selectedYear })
    };

    const studentsForArea = await Student.find(areaFilter)
        .select("area")
        .lean();

    let ruralCount = 0;
    let urbanCount = 0;
    let otherCount = 0;

    for (const s of studentsForArea) {
        const val = String(s?.area || "").trim().toLowerCase();
        if (val === "rural") {
            ruralCount++;
        } else if (val === "urban") {
            urbanCount++;
        } else {
            otherCount++;
        }
    }

    const totalAreaStudents = studentsForArea.length;
    const areaYearLabel = allYears ? "All Academic Years" : selectedYear;

    let areaReply = `🏘️ Area / Village Breakdown\n\n• Total Students : ${totalAreaStudents}\n• Rural : ${ruralCount}\n• Urban : ${urbanCount}`;

    if (otherCount > 0) {
        areaReply += `\n• Other / Unspecified : ${otherCount}`;
    }

    areaReply += `\n\nAcademic Year : ${areaYearLabel}`;

    return res.json({
        reply: areaReply,
        suggestions: ["📊 Total Enrollment", "📅 Attendance", "🏆 Achievements"]
    });

}

/* ===================================================
   SELECTION RATE
=================================================== */

if (message.includes("selection rate")) {

    return res.json({

        reply:
`🏆 Selection Rate

${analytics.selectionRate != null ? `${analytics.selectionRate}%` : "Not Available"}

Academic Year : ${year}`

    });

}


/* ===================================================
   QUALIFICATION
=================================================== */
const isGeneralExamInfoQuery = /\b(syllabus|pattern|eligibility|preparation|prepare|strategy|books|study|routine|cutoff|cut off|tips|how to)\b/.test(message);
   
const matchExam = e => { const normExam = normalizeMatch(e.name); return normExam && (normalizedMessage.includes(normExam) || (normExam.split(" ").length > 1 && normExam.includes(normalizedMessage) && normalizedMessage.length >= 3)); };
let exam = qualificationSummary.exams.find(matchExam);
let examUsedAllYearsFallback = false;
if (!exam && !allYears) {
    const allYearAchievementData = await getAllYearAchievementData();
    const allQualSummary = buildQualificationSummary(allYearAchievementData);
    const fallbackExam = allQualSummary.exams.find(matchExam);
    if (fallbackExam) {
        exam = fallbackExam;
        examUsedAllYearsFallback = true;
    }
}

if (

    exam ||

    message.includes("qualified") ||

    message.includes("qualification") ||

    message.includes("exam") ||

    message.includes("pass")

) {

    if (exam && !isGeneralExamInfoQuery) {

    const students = await Achievement.find({

    ...req.projectFilter,

    ...((allYears || examUsedAllYearsFallback) ? {} : { year }),

    type: "QUALIFICATION",

    category: exam.name

}).populate("studentId", "name");

    let reply = `🎯 ${exam.name} Qualified Students${examUsedAllYearsFallback ? "\nAcademic Year: All Years (No records in " + year + ")" : ""}
────────────────────

`;

    students.forEach((item, index) => {
        reply += `${index + 1}. ${item.studentId?.name}\n`;
    });

    reply += `

🏅 Total Qualified
• ${students.length}`;

    return res.json({ reply });

}

let reply = `🎯 Qualification Summary
────────────────────

👨‍🎓 Students Qualified (Unique)
• ${qualificationSummary.studentsQualified}

🏅 Qualification Achievements
• ${qualificationSummary.qualificationAchievements}

📚 Exam-wise Qualification

`;

qualificationSummary.exams.forEach(exam => {

    reply += `• ${exam.name} : ${exam.total}\n`;

});

reply += `

💬 Try asking

• CTET
• CGTET
• CGPSC Pre
• SSC GD
• CG SI


ℹ Some students have qualified multiple examinations.`;

return res.json({
    reply,
    suggestions: qualificationSummary.exams.map(exam => exam.name)
});

}

/* ===================================================
   TOTAL SELECTED
=================================================== */

if (
    message.includes("selected") ||
    message.includes("selection")
) {

    const total =
    allYears
        ? await Success.countDocuments({ ...req.projectFilter })
        : await Success.countDocuments({
            ...req.projectFilter,
            year
        });

return res.json({

    reply:
`🏆 Total Selected Students

${total}

${allYears
    ? "📅 Academic Year\n• All Academic Years"
    : `📅 Academic Year\n• ${year}`}`

});

}


/* ===================================================
   ACHIEVEMENTS
=================================================== */

if (
    message.includes("achievement") ||
    message.includes("achievements")
) {

    const uniqueAchievers = new Set();

    achievementData.forEach(item => {
        if (!item.studentId) return;
        uniqueAchievers.add(item.studentId.toString());
    });

    const totalAchievements =
        qualificationSummary.qualificationAchievements +
        employmentSummary.employmentAchievements;

    let reply = `🏆 Achievement Dashboard
────────────────────

👨‍🎓 Students Qualified (Unique)
• ${qualificationSummary.studentsQualified}

👨‍💼 Students Employed (Unique)
• ${employmentSummary.studentsEmployed}

🏅 Qualification Achievements
• ${qualificationSummary.qualificationAchievements}

💼 Employment Achievements
• ${employmentSummary.employmentAchievements}

📊 Overall

🌟 Total Unique Achievers
• ${uniqueAchievers.size}

🎖 Total Achievements
• ${totalAchievements}

📅 Academic Year
• ${allYears ? "All Academic Years" : year}`;

    return res.json({
    reply,
    suggestions: [
        "Employment",
        "Qualification"
    ]
});

}


/* ===================================================
   LATEST NOTICE
=================================================== */

if (
    message.includes("notice") ||
    message.includes("announcement")
) {

    const latest =
        await Notice.findOne({ ...req.projectFilter, year })
        .sort({ createdAt: -1 });

    if (latest) {

        return res.json({

            reply:
`📢 Latest Notice

${latest.title || latest.notice || latest.message}`

        });

    }

}



/* ===================================================
   EMPLOYMENT
=================================================== */

const matchDepartment = dep => { const normDep = normalizeMatch(dep.name); return normDep && (normalizedMessage.includes(normDep) || (normDep.split(" ").length > 1 && normDep.includes(normalizedMessage) && normalizedMessage.length >= 3)); };
let department = employmentSummary.departments.find(matchDepartment);
let departmentUsedAllYearsFallback = false;
if (!department && !allYears) {
    const allYearAchievementData = await getAllYearAchievementData();
    const allEmpSummary = buildEmploymentSummary(allYearAchievementData);
    const fallbackDepartment = allEmpSummary.departments.find(matchDepartment);
    if (fallbackDepartment) {
        department = fallbackDepartment;
        departmentUsedAllYearsFallback = true;
    }
}

if (

    department ||

    message.includes("employment") ||

    message.includes("employed") ||

    message.includes("job") ||

    message.includes("placed")

) {

    if (department && !isGeneralExamInfoQuery) {

   const students = await Achievement.find({

    ...req.projectFilter,

    ...((allYears || departmentUsedAllYearsFallback) ? {} : { year }),

    type: "EMPLOYMENT",

    category: department.name

}).populate("studentId", "name");

    let reply = `💼 ${department.name}${departmentUsedAllYearsFallback ? "\nAcademic Year: All Years (No records in " + year + ")" : ""}
────────────────────

`;

    students.forEach((item, index) => {

        reply += `${index + 1}. ${item.studentId?.name}\n`;

    });

    reply += `

🏅 Total Selected
• ${students.length}`;

    return res.json({ reply });

}

  let reply = `💼 Employment Summary
────────────────────

👨‍🎓 Students Employed
   • ${employmentSummary.studentsEmployed}

🏅 Employment Achievements
   • ${employmentSummary.employmentAchievements}

📂 Department-wise Employment

`;

employmentSummary.departments.forEach(dep => {

    reply += `   • ${dep.name.padEnd(22, ".")} ${dep.total}\n`;

});

reply += `

💬 Try asking

• CG Police
• CG Homeguard
• BSF
• CRPF
• Lab Attendant
• Excise Constable

ℹ Some students have secured multiple employment selections.`;

return res.json({
    reply,
    suggestions: employmentSummary.departments.map(dep => dep.name)
});

}


/* ===================================================
   SYLLABUS STATUS
=================================================== */

const isCoachingSyllabusProgress = message.replace(/[^a-z\s]/g, "").trim() === "syllabus" || /\b(progress|status|complete|completed|completion|percent|percentage|coverage|covered|update|remaining|left)\b/.test(message);
   const isDetailedExamSyllabus = /\b(detail|detailed|full|subject\s*wise|topic|topics|pattern|exam|police|cgtet|ctet|si|adeo|vyapam\s+exam|psc\s+exam|pre|prelims|mains)\b/.test(message) && !/\b(progress|status|complete|completed|completion|percent|percentage|coverage|covered)\b/.test(message);
   const isExamSyllabusRequest = message.includes("syllabus") && !isCoachingSyllabusProgress;
   if (!isDetailedExamSyllabus && !isExamSyllabusRequest && (

    message.includes("syllabus") ||

    message.includes("progress"))

) {

    return res.json({

        reply:

`📚 Syllabus Progress

CGPSC : ${cgpscProgress?.progress || 0}%

VYAPAM : ${vyapamProgress?.progress || 0}%

Academic Year : ${year}`

    });

}


/* ===================================================
   SUBJECT WISE SEARCH
=================================================== */

const subject = (isDetailedExamSyllabus || isExamSyllabusRequest) ? null : syllabus.find(s =>

    ((s.subject || "").trim() && message.includes((s.subject || "").trim().toLowerCase())) ||

    ((s.faculty || "").trim() && message.includes((s.faculty || "").trim().toLowerCase()))

);

if (subject) {

    return res.json({

        reply:

`📖 ${subject.subject}

👨‍🏫 Faculty : ${subject.faculty}

📅 Status : ${subject.status}

📘 Classes :

${subject.executed} / ${subject.planned}`

    });

}


/* ===================================================
   FACULTY LIST
=================================================== */

if (

    message.includes("faculty") ||

    message.includes("teacher")

) {

    const faculty = [

        ...new Set(

            syllabus.map(

                s => s.faculty

            )

        )

    ];

    return res.json({

        reply:

`👨‍🏫 Faculty Members

${faculty.join("\n")}`

    });

}


/* ===================================================
   SUBJECT LIST
=================================================== */

if (

    message.includes("subject") ||

    message.includes("subjects")

) {

    const subjects = syllabus.map(

        s => s.subject

    );

    return res.json({

        reply:

`📚 Subjects

${subjects.join("\n")}`

    });

}


/* ===================================================
   FAQ SEARCH
=================================================== */

for (const faq of (isGeneralExamInfoQuery && message.includes("syllabus") ? [] : faqs)) {

    const found = faq.keywords.some(keyword =>
        (keyword || "").trim() && message.includes((keyword || "").trim().toLowerCase())
    );

    if (found) {

        return res.json({
            reply: faq.answer
        });

    }

}


/* ===================================================
   OPENAI FALLBACK
=================================================== */

const syllabusSummary = syllabus
.map(s =>
`${s.subject}
Faculty : ${s.faculty}
Status : ${s.status}
Classes : ${s.executed}/${s.planned}`
)
.join("\n\n");
const latestNoticeDoc = await Notice.findOne({ ...req.projectFilter, year }).sort({ createdAt: -1 }).lean();
   let qualificationCountsText = qualificationSummary.exams.length ? qualificationSummary.exams.map(e => e.name + ": " + e.total).join(", ") : "None";
   let employmentCountsText = employmentSummary.departments.length ? employmentSummary.departments.map(d => d.name + ": " + d.total).join(", ") : "None";
   if (!allYears && (qualificationCountsText === "None" || employmentCountsText === "None")) {
       const allYearAchievementData = await getAllYearAchievementData();
       if (qualificationCountsText === "None") {
           const allQualSummary = buildQualificationSummary(allYearAchievementData);
           if (allQualSummary.exams.length) {
               qualificationCountsText = allQualSummary.exams.map(e => e.name + ": " + e.total).join(", ") + " (All Years)";
           }
       }
       if (employmentCountsText === "None") {
           const allEmpSummary = buildEmploymentSummary(allYearAchievementData);
           if (allEmpSummary.departments.length) {
               employmentCountsText = allEmpSummary.departments.map(d => d.name + ": " + d.total).join(", ") + " (All Years)";
           }
       }
   }
   const latestNoticeTitle = latestNoticeDoc?.title || "None";
   
const systemContext = `

You are the official AI Assistant of the
Bhoramdev Vidyapeeth Coaching Program (BCCP).

Always answer politely.

The selected academic year is:

${allYears ? "All Academic Years" : year}

Use the selected academic year for the user's question.

If the selected academic year is "All Academic Years",
use cumulative information only where appropriate.

Do not combine attendance percentages across academic years.

If the user explicitly mentions an academic year,
answer only for that year.

Never invent data.

Use ONLY the information below.

--------------------------------------------------

PROGRAM INFORMATION

${knowledge}

--------------------------------------------------

ACADEMIC YEAR

${year}

--------------------------------------------------

TOTAL STUDENTS

${analytics.totalStudents || 0}

--------------------------------------------------

ACTIVE STUDENTS

${analytics.activeStudents || 0}

--------------------------------------------------

DROPOUT STUDENTS

${analytics.dropoutStudents || 0}

--------------------------------------------------

QUALIFIED STUDENTS

${analytics.qualifiedStudents || 0}

--------------------------------------------------

ATTENDANCE SUMMARY

Academic Year

${selectedYear}

--------------------------------------------------

Overall Average Attendance

${formatAttendance(attendanceSummary?.overallAverage)}

--------------------------------------------------

CGPSC Average Attendance

${formatAttendance(attendanceSummary?.batches?.CGPSC?.average)}

--------------------------------------------------

VYAPAM Average Attendance

${formatAttendance(attendanceSummary?.batches?.VYAPAM?.average)}

--------------------------------------------------

If the user asks for month-wise attendance, use this data.

CGPSC

${JSON.stringify(attendanceSummary?.batches?.CGPSC?.monthlyAttendance || {})}

VYAPAM

${JSON.stringify(attendanceSummary?.batches?.VYAPAM?.monthlyAttendance || {})}

--------------------------------------------------

SELECTION RATE

${analytics.selectionRate != null ? `${analytics.selectionRate}%` : "Not Available"}

--------------------------------------------------

CGPSC SYLLABUS

${cgpscProgress?.progress || 0}%

--------------------------------------------------

VYAPAM SYLLABUS

${vyapamProgress?.progress || 0}%

--------------------------------------------------

SUBJECT DETAILS

${syllabusSummary}

--------------------------------------------------

Answer ONLY questions related to:

• Students

• Enrollment

• Attendance

• Faculty

• Subjects

• Syllabus

• Achievements

• Qualified Students

• Employment

• Notices

• Library

• Coaching Centre

• BCCP

If information is unavailable simply reply:

"Sorry, this information is currently unavailable."
Live Qualification counts: ${qualificationCountsText}
Live Employment counts: ${employmentCountsText}
Latest notice title: ${latestNoticeTitle}
For any program-specific or website-specific facts and numbers (students, attendance, tests, achievements, jobs like CG Police/BSF, exams like CGTET/CG SI, syllabus, faculty, notices, fees, or location), answer STRICTLY using the live BCCP data above — never invent or guess numbers or claim unavailable details exist. For general exam preparation, official exam syllabi (such as CGPSC, CG Police, CG Vyapam, CGTET), study routines, motivation, or study-strategy questions not tied to BCCP internal stats, give a helpful, concise, well-structured answer.

`;

/* ===================================================
   GEMINI API FALLBACK (FREE TIER, NATIVE FETCH)
=================================================== */

if (process.env.GEMINI_API_KEY) {

    try {

        let geminiRes = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    contents: [
                        {
                            role: "user",
                            parts: [
                                {
                                    text: `${systemContext}\n\nUser Question: ${message}`
                                }
                            ]
                        }
                    ]
                })
            }
        );
if (!geminiRes.ok) {
   const errText = await geminiRes.text().catch(() => "");
   console.warn(`Gemini API gemini-3.5-flash-lite returned status ${geminiRes.status}: ${errText.slice(0, 200)}`);
   geminiRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: `${systemContext}\n\nUser Question: ${message}` }] }] }) });
}
       
        if (geminiRes.ok) {
            const geminiData = await geminiRes.json();
            const geminiText =
                geminiData?.candidates?.[0]?.content?.parts?.[0]?.text;

            if (geminiText && geminiText.trim()) {
                return res.json({
                    reply: geminiText.trim(),
                    suggestions: ["📊 Total Enrollment", "📅 Attendance", "🏆 Achievements", "📚 Syllabus"]
                });
            }
        } else {
            console.warn(`Gemini API fallback returned status ${geminiRes.status}`);
        }

    } catch (geminiErr) {
        console.warn("Gemini API fallback error:", geminiErr?.message || geminiErr);
    }

}

const openaiClient = getOpenAIClient();

if (openaiClient) {

    const completion =
    await openaiClient.chat.completions.create({

        model: "gpt-4o-mini",

        messages: [

            {

                role: "system",

                content: `

You are the official AI Assistant of the
Bhoramdev Vidyapeeth Coaching Program (BCCP).

Always answer politely.

The selected academic year is:

${allYears ? "All Academic Years" : year}

Use the selected academic year for the user's question.

If the selected academic year is "All Academic Years",
use cumulative information only where appropriate.

Do not combine attendance percentages across academic years.

If the user explicitly mentions an academic year,
answer only for that year.

Never invent data.

Use ONLY the information below.

--------------------------------------------------

PROGRAM INFORMATION

${knowledge}

--------------------------------------------------

ACADEMIC YEAR

${year}

--------------------------------------------------

TOTAL STUDENTS

${analytics.totalStudents || 0}

--------------------------------------------------

ACTIVE STUDENTS

${analytics.activeStudents || 0}

--------------------------------------------------

DROPOUT STUDENTS

${analytics.dropoutStudents || 0}

--------------------------------------------------

QUALIFIED STUDENTS

${analytics.qualifiedStudents || 0}

--------------------------------------------------

ATTENDANCE SUMMARY

Academic Year

${selectedYear}

--------------------------------------------------

Overall Average Attendance

${formatAttendance(attendanceSummary?.overallAverage)}

--------------------------------------------------

CGPSC Average Attendance

${formatAttendance(attendanceSummary?.batches?.CGPSC?.average)}

--------------------------------------------------

VYAPAM Average Attendance

${formatAttendance(attendanceSummary?.batches?.VYAPAM?.average)}

--------------------------------------------------

If the user asks for month-wise attendance, use this data.

CGPSC

${JSON.stringify(attendanceSummary?.batches?.CGPSC?.monthlyAttendance || {})}

VYAPAM

${JSON.stringify(attendanceSummary?.batches?.VYAPAM?.monthlyAttendance || {})}

--------------------------------------------------

SELECTION RATE

${analytics.selectionRate != null ? `${analytics.selectionRate}%` : "Not Available"}

--------------------------------------------------

CGPSC SYLLABUS

${cgpscProgress?.progress || 0}%

--------------------------------------------------

VYAPAM SYLLABUS

${vyapamProgress?.progress || 0}%

--------------------------------------------------

SUBJECT DETAILS

${syllabusSummary}

--------------------------------------------------

Answer ONLY questions related to:

• Students

• Enrollment

• Attendance

• Faculty

• Subjects

• Syllabus

• Achievements

• Qualified Students

• Employment

• Notices

• Library

• Coaching Centre

• BCCP

If information is unavailable simply reply:

"Sorry, this information is currently unavailable."

`

            },

            {

                role: "user",

                content: message

            }

        ]

    });

    const reply =
completion?.choices?.[0]?.message?.content ||
"Sorry, this information is currently unavailable.";

let suggestions = [];

if (
    message.includes("attendance") ||
    message.includes("present")
) {

    suggestions = [
        `📅 Month-wise Attendance ${year}`
    ];

}

return res.json({

    reply,

    suggestions

});

}


/* ===================================================
   DEFAULT RESPONSE
=================================================== */

return res.json({

    reply:

`Sorry, I couldn't understand your question.

You can ask me about:

👨‍🎓 Enrollment

📊 Attendance

📚 Syllabus

👨‍🏫 Faculty

🏆 Achievements

💼 Employment

📢 Latest Notice

📖 Subjects`

});

}
catch (error) {

    console.error(error);

    if (

        error.code === "insufficient_quota" ||

        error.status === 429

    ) {

        return res.json({

            reply:

"I couldn't answer that open-ended question right now, but I can show live program stats instantly! Try asking about:",

            suggestions: ["📊 Total Enrollment", "📅 Attendance", "🏆 Achievements", "💼 Employment", "📚 Syllabus", "👨‍🏫 Faculty", "📢 Notice"]

        });

    }

    return res.json({

        reply:

"Sorry, something went wrong while processing your request."

    });

}

});

export default router;
