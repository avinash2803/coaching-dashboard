import express from "express";
import Success from "../models/success.js";
import adminAuth from "../middleware/adminAuth.js";
import multer from "multer";
import mongoose from "mongoose";
import { GridFSBucket } from "mongodb";
import sharp from "sharp";
import { uploadToR2, deleteFromR2 } from "../utils/r2.js";

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

let gfs;
mongoose.connection.once("open", () => {
  gfs = new GridFSBucket(mongoose.connection.db, { bucketName: "photos" });
});

router.get("/admin/manage-success", adminAuth, async (req, res) => {
  const stories = await Success.find(req.projectFilter);
  res.render("admin/managesuccess", { stories });
});

router.get("/admin/add-success", adminAuth, (_req, res) => {
  res.render("admin/addsuccess");
});

router.post("/admin/add-success", adminAuth, upload.single("photo"), async (req, res) => {
  try {
    const { name, title, subtitle, achievement, village, story } = req.body;
    const newStory = new Success({ project: req.projectSlug, name, title, subtitle, achievement, village, story });

    if (req.file) {
      const compressed = await sharp(req.file.buffer)
        .resize(800, 800, { fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 75 })
        .toBuffer();

      const fileId = new mongoose.Types.ObjectId();
      await uploadToR2(compressed, `photos/${fileId.toString()}.jpg`, "image/jpeg");
      newStory.photoId = fileId;
    }

    await newStory.save();
    res.redirect("/admin/manage-success");
  } catch (err) {
    console.error(err);
    res.redirect("/admin/manage-success");
  }
});

router.get("/admin/edit-success/:id", adminAuth, async (req, res) => {
  try {
    const story = await Success.findOne({ _id: req.params.id, ...req.projectFilter });
    if (!story) return res.redirect("/admin/manage-success");
    res.render("admin/edit-success", { story });
  } catch (err) {
    console.error(err);
    res.redirect("/admin/manage-success");
  }
});

router.post("/admin/update-success/:id", adminAuth, upload.single("photo"), async (req, res) => {
  try {
    const { name, title, subtitle, achievement, village, story } = req.body;
    const success = await Success.findOne({ _id: req.params.id, ...req.projectFilter });
    if (!success) return res.redirect("/admin/manage-success");

    success.name = name;
    success.title = title;
    success.subtitle = subtitle;
    success.achievement = achievement;
    success.village = village;
    success.story = story;

    const oldPhotoId = success.photoId;
    if (req.file) {
      const compressed = await sharp(req.file.buffer)
        .resize(800, 800, { fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 75 })
        .toBuffer();

      const fileId = new mongoose.Types.ObjectId();
      await uploadToR2(compressed, `photos/${fileId.toString()}.jpg`, "image/jpeg");
      success.photoId = fileId;
    }

    await success.save();

    if (req.file && oldPhotoId) {
      try {
        await deleteFromR2(`photos/${oldPhotoId.toString()}.jpg`);
        if (gfs) {
          await gfs.delete(new mongoose.Types.ObjectId(oldPhotoId));
        }
      } catch {}
    }

    res.redirect("/admin/manage-success");
  } catch (err) {
    console.error(err);
    res.redirect("/admin/manage-success");
  }
});

router.post("/admin/delete-success/:id", adminAuth, async (req, res) => {
  try {
    const success = await Success.findOne({ _id: req.params.id, ...req.projectFilter });
    if (!success) return res.redirect("/admin/manage-success");

    if (success.photoId) {
      try {
        await deleteFromR2(`photos/${success.photoId.toString()}.jpg`);
        if (gfs) {
          await gfs.delete(new mongoose.Types.ObjectId(success.photoId));
        }
      } catch (err) {
        console.error("Failed to delete success photo:", err);
      }
    }

    await Success.findOneAndDelete({ _id: req.params.id, ...req.projectFilter });
    res.redirect("/admin/manage-success");
  } catch (err) {
    console.error(err);
    res.redirect("/admin/manage-success");
  }
});

export default router;
