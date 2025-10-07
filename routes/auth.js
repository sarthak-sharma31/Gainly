// routes/auth.js
import express from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import User from "../models/User.js";

const router = express.Router();

// Register
router.post("/register", async (req, res) => {
  try {
    const { email, password, name } = req.body;

    // auto-generate username like @user123
    const randomNum = Math.floor(1000 + Math.random() * 9000);
    const username = `@${name.toLowerCase().replace(/\s+/g, '')}${randomNum}`;

    // check if email exists
    const existingUser = await User.findOne({ email });
    if (existingUser) return res.status(400).json({ error: "Email already registered" });

    // hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // create user
    const newUser = new User({
      email,
      password: hashedPassword,
      username,
      name,
    });
    await newUser.save();

    res.json({ message: "User registered successfully", user: { email, username, name, plan: newUser.plan } });
  } catch (err) {
    console.error("Registration error:", err);  // 🟢 ADD THIS
    res.status(500).json({ error: "Registration failed" });
  }
});


// Login
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    // find user
    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ error: "Invalid credentials" });

    // check password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(400).json({ error: "Invalid credentials" });

    // generate token
    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: "7d" });

    res.json({ token, user: { email: user.email, username: user.username, name: user.name, plan: user.plan } });
  } catch (err) {
    res.status(500).json({ error: "Login failed" });
  }
});

export default router;
