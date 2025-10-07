import axios from "axios";
import crypto from "crypto";
import dotenv from "dotenv";

dotenv.config();

const API_KEY = process.env.BYBIT_API_KEY;
const API_SECRET = process.env.BYBIT_API_SECRET;
const BASE_URL = "https://api.bybit.com";

// Generate signature
function getSignature(params) {
  const orderedParams = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");

  return crypto
    .createHmac("sha256", API_SECRET)
    .update(orderedParams)
    .digest("hex");
}

// 🔹 Fetch SPOT trades
export async function getSpotTradeHistory(symbol = "DOGEUSDT") {
  const timestamp = Date.now();
  const params = {
    api_key: API_KEY,
    recvWindow: 5000,
    timestamp,
    symbol,
    limit: 10,
  };

  const sign = getSignature(params);

  try {
    const res = await axios.get(`${BASE_URL}/spot/v3/private/my-trades`, {
      params: { ...params, sign },
    });
    return res.data;
  } catch (err) {
    console.error("Error fetching Spot trades:", err.response?.data || err.message);
    return null;
  }
}

// 🔹 Fetch PERPETUAL trades
export async function getPerpTradeHistory(symbol = "BTCUSDT") {
  const timestamp = Date.now();
  const params = {
    api_key: API_KEY,
    recvWindow: 5000,
    timestamp,
    symbol,
    limit: 10,
  };

  const sign = getSignature(params);

  try {
    const res = await axios.get(`${BASE_URL}/contract/v3/private/execution/list`, {
      params: { ...params, sign },
    });
    return res.data;
  } catch (err) {
    console.error("Error fetching Perpetual trades:", err.response?.data || err.message);
    return null;
  }
}
