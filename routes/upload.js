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
