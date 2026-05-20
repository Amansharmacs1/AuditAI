const fs = require("fs");
const path = require("path");

/**
 * Why Immutable Pricing Snapshots Are Needed:
 * SaaS tools change their pricing models and tiers frequently. If we dynamically query current prices
 * when displaying old audits, historical audits would retroactively change their calculated savings 
 * and totals. This violates audit trail integrity. Storing an immutable snapshot at the time of 
 * generation preserves historical state permanently.
 * 
 * Why Centralized Pricing Matters for Stale Audit Detection:
 * By maintaining a single source of truth in backend/data/pricing.json, we can check if a historical
 * audit has become "stale" by comparing its saved snapshot pricing against the current pricing.json.
 * If they differ, the system can prompt the user to re-run the audit.
 */

const PRICING_PATH = path.join(__dirname, "../data/pricing.json");

/**
 * Normalizes tool name and plan name into a canonical key.
 * E.g., Tool: "GitHub Copilot", Plan: "Business" -> "github_copilot_business"
 */
function getPricingKey(tool, plan) {
  const t = (tool || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  const p = (plan || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  return `${t}_${p}`;
}

/**
 * Loads the current pricing.json data from the file system.
 */
function loadPricing() {
  try {
    if (fs.existsSync(PRICING_PATH)) {
      const data = fs.readFileSync(PRICING_PATH, "utf8");
      return JSON.parse(data);
    }
  } catch (err) {
    console.error("Failed to load pricing config:", err.message);
  }
  return {};
}

/**
 * Gets the monthly price of a specific tool and plan.
 */
function getToolPrice(tool, plan) {
  const key = getPricingKey(tool, plan);
  const pricingData = loadPricing();
  
  if (pricingData[key]) {
    return pricingData[key].monthlyPrice;
  }
  
  // Fallbacks for known tools in case of key matching discrepancies
  const tLower = (tool || "").toLowerCase();
  const pLower = (plan || "").toLowerCase();

  if (tLower.includes("chatgpt")) {
    return pLower.includes("team") ? 30 : 20;
  }
  if (tLower.includes("claude")) {
    return pLower.includes("team") ? 30 : 20;
  }
  if (tLower.includes("cursor")) {
    return pLower.includes("business") ? 40 : 20;
  }
  
  return 0; // Default fallback for unknown tools
}

/**
 * Generates an immutable snapshot of ONLY the tools used in this audit.
 * Maps keys (e.g., "cursor_pro") to the pricing metadata and calculations.
 */
function createPricingSnapshot(tools) {
  const pricingData = loadPricing();
  const snapshot = {};

  if (!Array.isArray(tools)) return snapshot;

  tools.forEach((t) => {
    const key = getPricingKey(t.tool, t.plan);
    const seats = Number(t.seats ?? 1);
    
    // Look up in pricing.json first, fall back to inputted cost if not found
    let monthlyPrice = 0;
    if (pricingData[key]) {
      monthlyPrice = pricingData[key].monthlyPrice;
    } else {
      monthlyPrice = Number(t.cost ?? 0);
    }

    snapshot[key] = {
      monthlyPrice,
      seats,
      totalCost: monthlyPrice * seats
    };
  });

  return snapshot;
}

module.exports = {
  getPricingKey,
  getToolPrice,
  createPricingSnapshot,
};
