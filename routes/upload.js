import express from "express";
import multer from "multer";
import mongoose from "mongoose";
import { GridFSBucket } from "mongodb";
import sharp from "sharp";
import Student from "../models/student.js";
import Success from "../models/success.js";
import {
  uploadToR2,
  deleteFromR2,
  existsInR2,
  getPublicR2Url
} from "../utils/r2.js";
import adminAuth from "../middleware/adminAuth.js";

const router = express.Router();

let gfs;
mongoose.connection.once("open", () => {
  gfs = new GridFSBucket(mongoose.connection.db, { bucketName: "photos" });
});

const upload = multer({
  storage: multer.memoryStorage(),
  fileFilter: (_req, file, cb) => {
    if (["image/jpeg", "image/png", "image/webp"].includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Only image files allowed"));
    }
  }
});

router.post("/", upload.single("photo"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "No file uploaded" });
  }

  const { studentId, successId } = req.body;

  try {
    let doc = null;
    if (studentId) doc = await Student.findById(studentId);
    else if (successId) doc = await Success.findById(successId);

    if (!doc) {
      return res.status(404).json({ error: "Record not found" });
    }

    if (doc.photoId) {
      await deleteFromR2(`photos/${doc.photoId.toString()}.jpg`);
      if (gfs) {
        try {
          await gfs.delete(new mongoose.Types.ObjectId(doc.photoId));
        } catch {}
      }
    }

    const compressedImage = await sharp(req.file.buffer)
      .resize(400, 400, { fit: "cover" })
      .jpeg({ quality: 70 })
      .toBuffer();

    const fileId = new mongoose.Types.ObjectId();
    const key = `photos/${fileId.toString()}.jpg`;
    const url = await uploadToR2(compressedImage, key, "image/jpeg");

    doc.photoId = fileId;
    await doc.save();

    res.json({
      fileId: fileId.toString(),
      filename: `${doc.name}.jpg`,
      url
    });
  } catch (err) {
    console.error("Upload error:", err);
    res.status(500).json({ error: "Upload failed" });
  }
});

/* ---------- One-time Copy-Only Migration: GridFS -> Cloudflare R2 ---------- */
router.get("/migrate-to-r2", adminAuth, async (_req, res) => {
  if (!gfs) {
    return res.status(500).json({ error: "GridFS not ready yet" });
  }

  try {
    const files = await gfs.find({}).toArray();
    let copied = 0;
    let skipped = 0;
    const errors = [];

    for (const file of files) {
      const id = file._id.toString();
      const key = `photos/${id}.jpg`;
      try {
        if (await existsInR2(key)) {
          skipped++;
          continue;
        }

        const chunks = [];
        await new Promise((resolve, reject) => {
          const stream = gfs.openDownloadStream(file._id);
          stream.on("data", (chunk) => chunks.push(chunk));
          stream.on("error", reject);
          stream.on("end", resolve);
        });

        const buffer = Buffer.concat(chunks);
        await uploadToR2(buffer, key, file.contentType || "image/jpeg");
        copied++;
      } catch (err) {
        errors.push({ id, filename: file.filename, error: err.message });
      }
    }

    return res.json({
      total: files.length,
      copied,
      skipped,
      errorCount: errors.length,
      errors,
      note: "Copy-only completed. Nothing was deleted from MongoDB GridFS."
    });
  } catch (err) {
    console.error("Migration error:", err);
    return res.status(500).json({ error: "Migration failed", details: err.message });
  }
});

/* ---------- One-time Safe Cleanup: Delete GridFS copies ONLY if verified in R2 ---------- */
router.get("/cleanup-gridfs", adminAuth, async (_req, res) => {
  if (!gfs) {
    return res.status(500).json({ error: "GridFS not ready yet" });
  }

  try {
    const files = await gfs.find({}).toArray();
    let deleted = 0;
    let skippedNotInR2 = 0;
    const errors = [];

    for (const file of files) {
      const id = file._id.toString();
      const key = `photos/${id}.jpg`;
      try {
        const inR2 = await existsInR2(key);
        if (!inR2) {
          skippedNotInR2++;
          continue;
        }
        await gfs.delete(file._id);
        deleted++;
      } catch (err) {
        errors.push({ id, filename: file.filename, error: err.message });
      }
    }

    return res.json({
      total: files.length,
      deleted,
      skippedNotInR2,
      errorCount: errors.length,
      errors,
      note: "Deleted only GridFS files confirmed present in Cloudflare R2."
    });
  } catch (err) {
    console.error("Cleanup error:", err);
    return res.status(500).json({ error: "Cleanup failed", details: err.message });
  }
});

router.get("/:id", async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: "Invalid file id format" });
    }

    const key = `photos/${req.params.id}.jpg`;
    if (process.env.R2_PUBLIC_URL && (await existsInR2(key))) {
      return res.redirect(302, getPublicR2Url(key));
    }

    if (!gfs) {
      return res.status(404).json({ error: "File not found" });
    }

    const fileId = new mongoose.Types.ObjectId(req.params.id);
    const downloadStream = gfs.openDownloadStream(fileId);
    downloadStream.on("error", () => {
      res.status(404).json({ error: "File not found" });
    });

    res.set("Content-Type", "image/jpeg");
    downloadStream.pipe(res);
  } catch {
    res.status(400).json({ error: "Invalid file id" });
  }
});

export default router;
