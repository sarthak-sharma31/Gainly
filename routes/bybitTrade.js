import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import User from "../models/User.js";
import crypto from "crypto";
import axios from "axios";
import dotenv from "dotenv";

dotenv.config();

const router = express.Router();
const API_KEY = process.env.BYBIT_API_KEY;
const API_SECRET = process.env.BYBIT_API_SECRET;
const BASE_URL = "https://api.bybit.com";

// -------------------------------
// 🔐 SIGNING FUNCTION
// -------------------------------
function signRequest(queryString, timestamp, recvWindow = 5000) {
  const preSign = timestamp + API_KEY + recvWindow + queryString;
  return crypto.createHmac("sha256", API_SECRET).update(preSign).digest("hex");
}

// -------------------------------
// 📦 FETCH TRADES FOR A SINGLE WINDOW
// -------------------------------
async function fetchTradesForRange(category, startTime, endTime, settleCoin = "USDT") {
  let allTrades = [];
  let cursor = null;

  do {
    const timestamp = Date.now().toString();
    const recvWindow = 5000;

    const params = new URLSearchParams({
      category,
      settleCoin,
      startTime: startTime.toString(),
      endTime: endTime.toString(),
    });
    if (cursor) params.append("cursor", cursor);

    const queryString = params.toString();
    const sign = signRequest(queryString, timestamp, recvWindow);

    const headers = {
      "X-BAPI-API-KEY": API_KEY,
      "X-BAPI-SIGN": sign,
      "X-BAPI-TIMESTAMP": timestamp,
      "X-BAPI-RECV-WINDOW": recvWindow,
    };

    const url = `${BASE_URL}/v5/execution/list?${queryString}`;
    const response = await axios.get(url, { headers });

    if (response.data.retCode !== 0) {
      throw new Error(`Bybit API error: ${response.data.retMsg}`);
    }

    allTrades = allTrades.concat(response.data.result.list || []);
    cursor = response.data.result.nextPageCursor || null;
  } while (cursor);

  return allTrades;
}

// -------------------------------
// 🧠 SPLIT RANGE INTO 7-DAY CHUNKS
// -------------------------------
function splitIntoChunks(start, end, chunkSizeMs) {
  const chunks = [];
  let current = start;
  while (current < end) {
    const next = Math.min(current + chunkSizeMs, end);
    chunks.push({ startTime: current, endTime: next });
    current = next;
  }
  return chunks;
}

// -------------------------------
// ⚡ CALCULATE STATS
// -------------------------------
function calculateStats(trades) {
  // Filter only closed trades (fully executed)
  const closedTrades = trades.filter(trade => parseFloat(trade.closedSize || 0) > 0);

  let totalPnl = 0,
      longPnl = 0,
      shortPnl = 0,
      profitableTrades = 0;

  closedTrades.forEach(trade => {
    const execPrice = parseFloat(trade.execPrice || 0);
    const orderPrice = parseFloat(trade.orderPrice || 0);
    const qty = parseFloat(trade.execQty || 0);
    const fee = parseFloat(trade.execFee || 0);
    let pnl = 0;

    // Buy → long, Sell → short
    if (trade.side === "Buy") pnl = (execPrice - orderPrice) * qty - fee;
    else if (trade.side === "Sell") pnl = (orderPrice - execPrice) * qty - fee;

    totalPnl += pnl;
    if (trade.side === "Buy") longPnl += pnl;
    if (trade.side === "Sell") shortPnl += pnl;
    if (pnl > 0) profitableTrades++;
  });

  const totalTrades = closedTrades.length;
  const winRate = totalTrades > 0 ? (profitableTrades / totalTrades) * 100 : 0;

  return { totalTrades, profitableTrades, winRate: winRate.toFixed(2), totalPnl: totalPnl.toFixed(2), longPnl: longPnl.toFixed(2), shortPnl: shortPnl.toFixed(2) };
}

// -------------------------------
// 🚀 MAIN ROUTE
// -------------------------------
router.get("/trades", authMiddleware, async (req, res) => {
  try {
    const { category = "linear" } = req.query;

    // Default past 90 days
    const finalEndTime = Date.now();
    const finalStartTime = new Date(new Date().setMonth(new Date().getMonth() - 3)).getTime();

    const chunkSize = 7 * 24 * 60 * 60 * 1000; // 7 days in ms
    const chunks = splitIntoChunks(finalStartTime, finalEndTime, chunkSize);

    let allTrades = [];
    for (const chunk of chunks) {
      const trades = await fetchTradesForRange(category, chunk.startTime, chunk.endTime, "USDT");
      allTrades = allTrades.concat(trades);
      await new Promise(r => setTimeout(r, 300)); // slight delay
    }

    // Calculate stats
    const stats = calculateStats(allTrades);

    // Save in DB
    const userId = req.user._id;
    const updatedUser = await User.findByIdAndUpdate(
      userId,
      { ...stats, lastUpdated: new Date() },
      { new: true }
    );

    res.json({
      message: "Trades fetched and stats calculated",
      totalTrades: allTrades.length,
      stats: updatedUser,
      trades: allTrades
    });

  } catch (err) {
    console.error("Error in fetching trades:", err.message);
    res.status(500).json({ error: "Failed to fetch trades and calculate stats", details: err.message });
  }
});

export default router;