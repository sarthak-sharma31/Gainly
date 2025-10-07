import express from "express";
import dotenv from "dotenv";
import mongoose from "mongoose";
import authRoutes from "./routes/auth.js";
import bybitRoutes from "./routes/bybitTrade.js";
import authMiddleware from "./middleware/authMiddleware.js";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// MongoDB connection
mongoose.connect(process.env.MONGO_URI)
    .then(() => console.log("MongoDB connected"))
    .catch(err => console.error("MongoDB error:", err));

// Routes
app.use("/auth", authRoutes);
app.use("/", bybitRoutes);             // /trades

app.get('/', (req, res) => {
    res.send("Gainly is Running....!");
});

app.get("/auth/me", authMiddleware, (req, res) => {
    res.json({ user: req.user });
});

app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
