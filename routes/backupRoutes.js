import express from "express";
import mongoose from "mongoose";
import adminAuth from "../middleware/adminAuth.js";

const router = express.Router();

// Never include authentication/session secrets in downloadable backups
const SKIP_COLLECTIONS = new Set(["users", "sessions", "system.indexes"]);

router.get("/admin/export-backup", adminAuth, async (req, res) => {
  try {
    const db = mongoose.connection.db;
    if (!db) {
      return res.status(500).send("Database not connected.");
    }

    const user = req.session && req.session.user;
    const isSuperAdmin = user && user.role === "superadmin";
    const wantAll = isSuperAdmin && req.query.scope === "all";
    const activeSlug =
      (req.projectFilter && req.projectFilter.project) || req.projectSlug || "bhoramdev";

    const list = await db.listCollections().toArray();
    const collections = {};
    const counts = {};

    for (const info of list) {
      const name = info.name;
      if (SKIP_COLLECTIONS.has(name) || name.startsWith("system.")) continue;
      const col = db.collection(name);
      const query = wantAll ? {} : { project: activeSlug };
      const docs = await col.find(query).toArray();
      collections[name] = docs;
      counts[name] = docs.length;
    }

    const dateStr = new Date().toISOString().slice(0, 10);
    const scopeLabel = wantAll ? "all-projects" : activeSlug;
    const fileName = `balco-connect-backup-${scopeLabel}-${dateStr}.json`;

    const payload = {
      exportedAt: new Date().toISOString(),
      scope: scopeLabel,
      excludedCollections: ["users", "sessions"],
      counts,
      collections
    };

    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
    res.setHeader("Cache-Control", "no-store");
    return res.send(JSON.stringify(payload, null, 2));
  } catch (err) {
    console.error("Backup export error:", err);
    return res.status(500).send("Failed to export backup.");
  }
});

export default router;
