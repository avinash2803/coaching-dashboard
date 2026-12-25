import express from "express";
import multer from "multer";
import HomeContent from "../models/homeContent.js";
import adminAuth from "../middleware/adminAuth.js";
import { uploadToR2, deleteFromR2 } from "../utils/r2.js";

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file && file.mimetype && file.mimetype.startsWith("image/")) {
      return cb(null, true);
    }
    cb(new Error("Please upload a valid image file (JPG, PNG, WEBP, GIF)."));
  }
});

export const DEFAULT_HOME_CONTENT = {
  heroTag: "Empowering Rural Youth, Building Brighter Futures",
  heroTitle: "BCCP – Education\nSupport Program",
  heroSubtitle:
    "District Level Intervention for Empowering youth through structured academic support, mentorship, and competitive exam preparation.",
  heroInitiative: "An Initiative of BALCO CSR",
  heroSlides: [
    { imageUrl: "/logos/hero2.jpg?v=3", r2Key: "", posY: 35 },
    { imageUrl: "/logos/hero3.jpg", r2Key: "", posY: 35 }
  ],
  stats: [
    { icon: "🎓", target: 250, label: "Aspirants Mentored" },
    { icon: "🏆", target: 21, label: "Students Selected" },
    { icon: "👨‍🏫", target: 10, label: "Mentors & Faculty" },
    { icon: "🏘", target: 25, label: "Community Outreach" }
  ],
  envCards: [
    { imageUrl: "/images/env1.jpg", r2Key: "", caption: "Interactive Classroom Sessions" },
    { imageUrl: "/images/env2.jpg", r2Key: "", caption: "Collaborative Learning Environment" }
  ]
};

const getSlug = (req) =>
  (req.projectFilter && req.projectFilter.project) || req.projectSlug || "bhoramdev";

const clampPosY = (val) => {
  const n = Number(val);
  if (Number.isNaN(n)) return 35;
  return Math.max(0, Math.min(100, Math.round(n)));
};

const extFromMime = (mime) => {
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  if (mime === "image/gif") return "gif";
  return "jpg";
};

export async function getOrDefaultHomeContent(projectSlug) {
  const slug = projectSlug || "bhoramdev";
  const doc = await HomeContent.findOne({ project: slug }).lean();
  if (!doc) {
    return {
      project: slug,
      ...DEFAULT_HOME_CONTENT,
      heroSlides: DEFAULT_HOME_CONTENT.heroSlides.map((s) => ({ ...s })),
      stats: DEFAULT_HOME_CONTENT.stats.map((s) => ({ ...s })),
      envCards: DEFAULT_HOME_CONTENT.envCards.map((c) => ({ ...c }))
    };
  }
  return {
    project: slug,
    heroTag: doc.heroTag || DEFAULT_HOME_CONTENT.heroTag,
    heroTitle: doc.heroTitle || DEFAULT_HOME_CONTENT.heroTitle,
    heroSubtitle: doc.heroSubtitle || DEFAULT_HOME_CONTENT.heroSubtitle,
    heroInitiative: doc.heroInitiative || DEFAULT_HOME_CONTENT.heroInitiative,
    heroSlides:
      Array.isArray(doc.heroSlides) && doc.heroSlides.length > 0
        ? doc.heroSlides
        : DEFAULT_HOME_CONTENT.heroSlides.map((s) => ({ ...s })),
    stats:
      Array.isArray(doc.stats) && doc.stats.length > 0
        ? doc.stats
        : DEFAULT_HOME_CONTENT.stats.map((s) => ({ ...s })),
    envCards:
      Array.isArray(doc.envCards) && doc.envCards.length > 0
        ? doc.envCards
        : DEFAULT_HOME_CONTENT.envCards.map((c) => ({ ...c }))
  };
}

async function ensureDoc(projectSlug) {
  let doc = await HomeContent.findOne({ project: projectSlug });
  if (!doc) {
    doc = await HomeContent.create({
      project: projectSlug,
      ...DEFAULT_HOME_CONTENT
    });
  } else {
    let changed = false;
    if (!doc.heroSlides || doc.heroSlides.length === 0) {
      doc.heroSlides = DEFAULT_HOME_CONTENT.heroSlides;
      changed = true;
    }
    if (!doc.stats || doc.stats.length === 0) {
      doc.stats = DEFAULT_HOME_CONTENT.stats;
      changed = true;
    }
    if (!doc.envCards || doc.envCards.length === 0) {
      doc.envCards = DEFAULT_HOME_CONTENT.envCards;
      changed = true;
    }
    if (changed) await doc.save();
  }
  return doc;
}

const redirectBack = (res, msg, type = "success") =>
  res.redirect(`/admin/manage-home?msg=${encodeURIComponent(msg)}&type=${type}`);

router.get("/admin/manage-home", adminAuth, async (req, res) => {
  try {
    const slug = getSlug(req);
    const homeContent = await getOrDefaultHomeContent(slug);
    res.render("admin/manage-home", {
      homeContent,
      msg: req.query.msg || "",
      type: req.query.type || "success"
    });
  } catch (err) {
    console.error("manage-home load error:", err);
    res.status(500).send("Failed to load home page manager");
  }
});

router.post("/admin/manage-home/hero-text", adminAuth, async (req, res) => {
  try {
    const slug = getSlug(req);
    const doc = await ensureDoc(slug);
    doc.heroTag = String(req.body.heroTag || "").trim() || DEFAULT_HOME_CONTENT.heroTag;
    doc.heroTitle = String(req.body.heroTitle || "").trim() || DEFAULT_HOME_CONTENT.heroTitle;
    doc.heroSubtitle = String(req.body.heroSubtitle || "").trim() || DEFAULT_HOME_CONTENT.heroSubtitle;
    doc.heroInitiative = String(req.body.heroInitiative || "").trim() || DEFAULT_HOME_CONTENT.heroInitiative;
    await doc.save();
    redirectBack(res, "Hero text updated successfully!");
  } catch (err) {
    console.error("hero-text update error:", err);
    redirectBack(res, "Failed to update hero text.", "danger");
  }
});

router.post("/admin/manage-home/hero-slides/add", adminAuth, upload.single("image"), async (req, res) => {
  try {
    if (!req.file) return redirectBack(res, "Please choose a hero banner image.", "danger");
    const slug = getSlug(req);
    const doc = await ensureDoc(slug);
    const ext = extFromMime(req.file.mimetype);
    const key = `home/${slug}/hero-${Date.now()}.${ext}`;
    const imageUrl = await uploadToR2(req.file.buffer, key, req.file.mimetype);
    doc.heroSlides.push({
      imageUrl,
      r2Key: key,
      posY: clampPosY(req.body.posY)
    });
    await doc.save();
    redirectBack(res, "Hero banner added successfully!");
  } catch (err) {
    console.error("hero-slides add error:", err);
    redirectBack(res, "Failed to add hero banner.", "danger");
  }
});

router.post("/admin/manage-home/hero-slides/update/:index", adminAuth, upload.single("image"), async (req, res) => {
  try {
    const slug = getSlug(req);
    const doc = await ensureDoc(slug);
    const idx = Number(req.params.index);
    if (!Number.isInteger(idx) || idx < 0 || idx >= doc.heroSlides.length) {
      return redirectBack(res, "Hero banner not found.", "danger");
    }
    const slide = doc.heroSlides[idx];
    slide.posY = clampPosY(req.body.posY);
    if (req.file) {
      const oldKey = slide.r2Key;
      const ext = extFromMime(req.file.mimetype);
      const newKey = `home/${slug}/hero-${Date.now()}.${ext}`;
      const newUrl = await uploadToR2(req.file.buffer, newKey, req.file.mimetype);
      slide.imageUrl = newUrl;
      slide.r2Key = newKey;
      if (oldKey) await deleteFromR2(oldKey);
    }
    doc.markModified("heroSlides");
    await doc.save();
    redirectBack(res, "Hero banner updated!");
  } catch (err) {
    console.error("hero-slides update error:", err);
    redirectBack(res, "Failed to update hero banner.", "danger");
  }
});

router.post("/admin/manage-home/hero-slides/delete/:index", adminAuth, async (req, res) => {
  try {
    const slug = getSlug(req);
    const doc = await ensureDoc(slug);
    const idx = Number(req.params.index);
    if (!Number.isInteger(idx) || idx < 0 || idx >= doc.heroSlides.length) {
      return redirectBack(res, "Hero banner not found.", "danger");
    }
    if (doc.heroSlides.length <= 1) {
      return redirectBack(res, "At least 1 hero banner must remain.", "danger");
    }
    const [removed] = doc.heroSlides.splice(idx, 1);
    await doc.save();
    if (removed && removed.r2Key) await deleteFromR2(removed.r2Key);
    redirectBack(res, "Hero banner removed.");
  } catch (err) {
    console.error("hero-slides delete error:", err);
    redirectBack(res, "Failed to delete hero banner.", "danger");
  }
});

router.post("/admin/manage-home/stats", adminAuth, async (req, res) => {
  try {
    const slug = getSlug(req);
    const doc = await ensureDoc(slug);
    const icons = [].concat(req.body.icon || []);
    const targets = [].concat(req.body.target || []);
    const labels = [].concat(req.body.label || []);
    const nextStats = [];
    const len = Math.max(icons.length, targets.length, labels.length);
    for (let i = 0; i < len; i++) {
      const label = String(labels[i] || "").trim();
      if (!label) continue;
      nextStats.push({
        icon: String(icons[i] || "📌").trim() || "📌",
        target: Math.max(0, Number(targets[i]) || 0),
        label
      });
    }
    if (nextStats.length === 0) {
      return redirectBack(res, "Please keep at least 1 stat card.", "danger");
    }
    doc.stats = nextStats;
    await doc.save();
    redirectBack(res, "Stats below hero updated!");
  } catch (err) {
    console.error("stats update error:", err);
    redirectBack(res, "Failed to update stats.", "danger");
  }
});

router.post("/admin/manage-home/env/add", adminAuth, upload.single("image"), async (req, res) => {
  try {
    if (!req.file) return redirectBack(res, "Please choose an image.", "danger");
    const slug = getSlug(req);
    const doc = await ensureDoc(slug);
    const ext = extFromMime(req.file.mimetype);
    const key = `home/${slug}/env-${Date.now()}.${ext}`;
    const imageUrl = await uploadToR2(req.file.buffer, key, req.file.mimetype);
    doc.envCards.push({
      imageUrl,
      r2Key: key,
      caption: String(req.body.caption || "").trim() || "Learning Environment"
    });
    await doc.save();
    redirectBack(res, "Learning Environment card added!");
  } catch (err) {
    console.error("env add error:", err);
    redirectBack(res, "Failed to add Learning Environment card.", "danger");
  }
});

router.post("/admin/manage-home/env/update/:index", adminAuth, upload.single("image"), async (req, res) => {
  try {
    const slug = getSlug(req);
    const doc = await ensureDoc(slug);
    const idx = Number(req.params.index);
    if (!Number.isInteger(idx) || idx < 0 || idx >= doc.envCards.length) {
      return redirectBack(res, "Card not found.", "danger");
    }
    const card = doc.envCards[idx];
    card.caption = String(req.body.caption || "").trim() || card.caption;
    if (req.file) {
      const oldKey = card.r2Key;
      const ext = extFromMime(req.file.mimetype);
      const newKey = `home/${slug}/env-${Date.now()}.${ext}`;
      const newUrl = await uploadToR2(req.file.buffer, newKey, req.file.mimetype);
      card.imageUrl = newUrl;
      card.r2Key = newKey;
      if (oldKey) await deleteFromR2(oldKey);
    }
    doc.markModified("envCards");
    await doc.save();
    redirectBack(res, "Learning Environment card updated!");
  } catch (err) {
    console.error("env update error:", err);
    redirectBack(res, "Failed to update Learning Environment card.", "danger");
  }
});

router.post("/admin/manage-home/env/delete/:index", adminAuth, async (req, res) => {
  try {
    const slug = getSlug(req);
    const doc = await ensureDoc(slug);
    const idx = Number(req.params.index);
    if (!Number.isInteger(idx) || idx < 0 || idx >= doc.envCards.length) {
      return redirectBack(res, "Card not found.", "danger");
    }
    const [removed] = doc.envCards.splice(idx, 1);
    await doc.save();
    if (removed && removed.r2Key) await deleteFromR2(removed.r2Key);
    redirectBack(res, "Learning Environment card removed.");
  } catch (err) {
    console.error("env delete error:", err);
    redirectBack(res, "Failed to delete card.", "danger");
  }
});

export default router;
