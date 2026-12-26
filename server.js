/*
Student Performance Portal
Developed by: Avinash
Copyright © 2025
All Rights Reserved
*/
import dotenv from "dotenv";
dotenv.config();
import authRoutes from "./routes/auth.js";
import adminAuth from "./middleware/adminAuth.js";
import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import session from "express-session";        // ✅ ADD THIS
import MongoStore from "connect-mongo";       // ✅ ADD THIS
import noticeRoutes from "./routes/noticeRoutes.js";
import excelUpload from "./routes/excelUpload.js";
import studentsRoutes from "./routes/student.js";
import uploadRoutes from "./routes/upload.js"; // ✅ IMPORTANT
import Student from "./models/student.js";
import Success from "./models/success.js";
import Notice from "./models/notice.js";
import successRoutes from "./routes/success.js";
import syllabusRoutes from "./routes/syllabus.js";
import achievementRoutes from "./routes/achievementRoutes.js";
import dashboardRoutes from "./routes/dashboardstats.js";
import analyticsRoutes from "./routes/analyticsRoutes.js";
import manageAnalytics from "./routes/manageAnalytics.js";
import chatRoutes from "./routes/chatRoutes.js";
import staffRoutes from "./routes/staffRoutes.js";
import projectContext from "./middleware/projectContext.js";
import homeContentRoutes, { getOrDefaultHomeContent } from "./routes/homeContent.js";
import feedbackRoutes from "./routes/feedbackRoutes.js";
import backupRoutes from "./routes/backupRoutes.js";
import admissionRoutes from "./routes/admissionRoutes.js";
import Staff from "./models/Staff.js";
import Achievement from "./models/achievement.js";
import HomeContent from "./models/homeContent.js";
import Admission from "./models/admission.js";
import { PROJECTS } from "./config/projects.js";

const app = express();



app.use(session({
  secret: process.env.SESSION_SECRET || "secret-key",
  resave: false,
  saveUninitialized: false,
  store: MongoStore.create({
    mongoUrl: process.env.MONGO_URI
  })
}));

/* Fix __dirname */
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/* Middleware */
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));


app.use(express.static(path.join(__dirname, "public")));
app.use("/Years", express.static(path.join(__dirname, "Years")));

app.use((req,res,next)=>{
  res.locals.user = req.session.user;  const currentPath = req.path || ""; res.locals.isAdminPage = currentPath === "/admin" || currentPath.startsWith("/admin/") || currentPath.includes("/admin/");
  next();
});
app.use(projectContext);


app.get("/logout",(req,res)=>{
req.session.destroy(()=>{
res.redirect("/");
});
});


// ✅ STUDENT LOGIN (Step 3)

app.post("/student-login", async (req,res)=>{

const {year,course,roll,dob} = req.body;

const student = await Student.findOne({ ...req.projectFilter,
year,
course,
roll: Number(roll)
});
if(!student){
return res.json({success:false,message:"Student not found"});
}

if(student.dob !== dob){
return res.json({success:false,message:"Wrong password"});
}

req.session.user = { project: student.project || "bhoramdev",
studentId: student._id,
role: "student"
};

res.json({success:true});

});

/* View Engine Setup */
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));



 /* MongoDB */
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log("MongoDB Connected"))
  .catch(err => console.log(err));

/* Routes */
app.use("/api/upload", uploadRoutes);  // ✅ MUST be BEFORE app.listen
app.use("/api/students", studentsRoutes);
app.use("/api/chat", chatRoutes);
app.use("/", authRoutes);
app.use("/", staffRoutes);
app.use("/", homeContentRoutes);;
app.use("/", feedbackRoutes);
app.use("/", backupRoutes);
app.use("/", admissionRoutes);
app.use("/api/excel", excelUpload);
app.use("/", successRoutes);
app.use("/admin", syllabusRoutes);
app.use("/admin", dashboardRoutes);
app.use("/admin", noticeRoutes);
app.use("/achievement", achievementRoutes);
app.use("/analytics", analyticsRoutes);
app.use("/manageanalytics", manageAnalytics);
app.put("/api/students/:id/tests", adminAuth, async (req, res) => {
  
  try {

    const studentId = req.params.id;
    const tests = req.body;

    console.log("Saving tests for student:", studentId);
    console.log("Tests:", tests);

    const updated = await Student.findOneAndUpdate(
      { _id: studentId, ...req.projectFilter },
      { tests: tests },
      { new: true }
    );
    if (!updated) return res.status(404).json({ error: "Student not found" });
    res.json(updated);

  } catch (err) {

    console.error("Error saving tests:", err);
    res.status(500).json({ error: "Failed to update tests" });

  }

});
/* Lightweight health check (for uptime monitoring / keeping Render warm) */
app.get("/health", (_req, res) => {
  res.status(200).json({ ok: true, ts: Date.now() });
});

/* Combined Impact Hub (/) */
app.get("/", async (_req, res) => {
  try {
    const [studentCountsAgg, totalAchievements, totalStaff, homeDocs, latestNotices, admDoc] =
      await Promise.all([
        Student.aggregate([{ $group: { _id: { $ifNull: ["$project", "bhoramdev"] }, count: { $sum: 1 } } }]),
        Achievement.countDocuments(),
        Staff.countDocuments({ status: "Active" }),
        HomeContent.find().lean(),
        Notice.find().sort({ createdAt: -1 }).limit(3).lean(),
        Admission.findOne({ project: "bhoramdev", year: "2026-27" }).lean()
      ]);

    const countMap = {};
    let totalStudentsLive = 0;
    for (const row of studentCountsAgg) {
      countMap[row._id] = row.count;
      totalStudentsLive += row.count;
    }

    const homeMap = {};
    for (const d of homeDocs) homeMap[d.project] = d;

    const centres = PROJECTS.map((p, idx) => {
      const h = homeMap[p.slug];
      const slide =
        h && Array.isArray(h.heroSlides) && h.heroSlides.length > 0 && h.heroSlides[0].imageUrl
          ? h.heroSlides[0].imageUrl
          : idx === 0
          ? "/logos/hero2.jpg?v=3"
          : "/logos/hero3.jpg";
      return {
        slug: p.slug,
        name: p.name,
        shortName: p.shortName,
        location: p.location,
        imageUrl: slide,
        studentCount: countMap[p.slug] || 0
      };
    });

    const heroSlides = Array.from(
      new Set([
        ...centres.map((c) => c.imageUrl).filter(Boolean),
        "/logos/hero2.jpg?v=3",
        "/logos/hero3.jpg"
      ])
    ).slice(0, 4);

    // Avoid double-counting defaults: use live DB totals, floor to Bhoramdev's saved HomeContent stat if higher
    const bStats = (homeMap.bhoramdev && Array.isArray(homeMap.bhoramdev.stats)) ? homeMap.bhoramdev.stats : [];
    const findStat = (kw) => {
      const m = bStats.find((s) => String(s.label || "").toLowerCase().includes(kw));
      return m ? Number(m.target) || 0 : 0;
    };

    const hubData = {
      heroSlides,
      currentYear: (() => {
        const now = new Date();
        const startYr = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
        return `${startYr}-${String(startYr + 1).slice(-2)}`;
      })(),
      centres,
      totals: {
        students: totalStudentsLive,
        achievements: totalAchievements > 0 ? totalAchievements : (findStat("selected") || 0),
        mentors: findStat("mentor") || totalStaff
      },
      admission: {
        totalRegistrations: admDoc ? admDoc.totalRegistrations : 2843,
        validRegistrations: admDoc ? admDoc.validRegistrations : 2196,
        examCentres: admDoc ? admDoc.examCentres : 9
      },
      notices: latestNotices
    };

    return res.render("hub", { isHubPage: true, hubData });
  } catch (err) {
    console.error("Hub page error:", err);
    const notices = await Notice.find({ project: "bhoramdev" }).sort({ createdAt: -1 });
    const homeContent = await getOrDefaultHomeContent("bhoramdev");
    return res.render("index", { notices, homeContent });
  }
});

["/bhoramdev", "/maniyari", "/korba"].forEach((routePath) => {
  app.get(routePath, async (req, res) => {
  const projectSlug = (req.projectFilter && req.projectFilter.project) || req.projectSlug || "bhoramdev";
  const [notices, homeContent, liveStudents, liveAchievements, liveStaff] = await Promise.all([
    Notice.find(req.projectFilter).sort({ createdAt: -1 }),
    getOrDefaultHomeContent(projectSlug),
    Student.countDocuments(req.projectFilter),
    Achievement.countDocuments(req.projectFilter),
    Staff.countDocuments({ ...req.projectFilter, status: "Active" })
    ]);
    // Sync KPI stats with real live DB counts (Community Outreach stays editable)
    if (homeContent && Array.isArray(homeContent.stats)) {
      homeContent.stats = homeContent.stats.map((st) => {
        const lbl = String(st.label || "").toLowerCase();
        if (lbl.includes("aspirant") || lbl.includes("student mentored") || lbl.includes("enrolled")) {
          return { ...st, target: liveStudents };
        }
        if (lbl.includes("selected") && liveAchievements > 0) {
          return { ...st, target: liveAchievements };
        }
        return st;
        });
    }
    res.render("index", { notices, homeContent });
  });
});

app.get("/student", (req,res)=>{

if(!req.session.user){
return res.redirect("/login")
}

res.render("student")

})


app.get("/achievements", (req, res) => {
  res.render("achievements");
});

app.get("/testimonials", (req, res) => {
  res.render("testimonials");
});
app.get("/success", async (req, res) => {

  const stories = await Success.find(req.projectFilter);

  res.render("successstory", { stories });

});
app.get("/login", (req,res)=>{
res.render("login");
});

/* Health check */
app.get("/health", (req, res) => {
  res.status(200).send("OK");
});
app.get("/ping", (req, res) => {
  res.status(200).end();
});

app.get("/admin/dashboard", adminAuth, (req,res)=>{
res.render("admin/dashboard");
});

app.get("/admin/upload-attendance", adminAuth, (req, res) => {
  res.render("admin/uploadAttendance");
});
app.get("/admin/upload-tests", adminAuth, (req, res) => {
  res.render("admin/uploadTests");
});
app.get("/admin/editstudent-profile", adminAuth, (req, res) => {
  res.render("admin/editstudent-profile");
});

/* Start Server */
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});
