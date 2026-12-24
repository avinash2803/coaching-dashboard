import express from "express";
import User from "../models/user.js";

const router = express.Router();

/* LOGIN */
router.post("/login", async (req, res) => {
  try {
    const { username, password } = req.body || {};

    if (typeof username !== "string" || typeof password !== "string") {
      return res.status(400).json({ message: "Username and password must be strings" });
    }

    const user = await User.findOne({ username: username.trim(), password });

    if (!user) {
      return res.status(401).json({ message: "Invalid login" });
    }

    if (user.role !== "superadmin" && !user.project) {
      return res.status(403).json({ message: "User account has no assigned project" });
    }

    req.session.user = {
      id: user._id,
      role: user.role,
      project: user.role === "superadmin" ? "all" : user.project,
      studentId: user.studentId
    };

    res.redirect("/");
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ message: "Login failed" });
  }
});

/* LOGOUT */
router.get("/logout", (req, res) => {
  req.session.destroy(() => {
    res.redirect("/");
  });
});

export default router;
