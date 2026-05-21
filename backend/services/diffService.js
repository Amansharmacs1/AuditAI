/**
 * diffService.js
 *
 * Why this service exists:
 * When a user triggers a re-audit, we need to clearly show them what changed
 * between their original audit and the fresh one computed with updated pricing.
 * This service is the single place responsible for building that comparison.
 * It is intentionally kept separate from the audit engine and change detection
 * service so each module stays focused on one responsibility.
 *
 * Why we compare, not overwrite:
 * Historical audits are immutable. Re-audits create a new document that
 * references the original via parentAuditId. This service produces the
 * "bridge" — a structured diff — so the frontend can render a clear
 * before/after view without ever modifying the original record.
 */

const { comparePricingSnapshots } = require("./changeDetectionService");

/**
 * Builds a structured diff between an old audit and a newly generated audit.
 *
 * @param {Object} oldAudit  - The original (immutable) Mongoose audit document
 * @param {Object} newAudit  - The freshly generated audit document (not yet saved)
 * @param {Object} currentPricing - The current pricing.json data (already loaded by caller)
 * @returns {Object} diff - All comparison data needed by the frontend
 */
function buildReAuditDiff(oldAudit, newAudit, currentPricing) {

  // ─────────────────────────────────────────
  // 1. PRICING CHANGES (per tool-plan key)
  //    Uses existing comparePricingSnapshots from changeDetectionService
  // ─────────────────────────────────────────
  const oldSnapshot = oldAudit.pricingSnapshot || {};
  const pricingChanges = comparePricingSnapshots(oldSnapshot, currentPricing);

  // ─────────────────────────────────────────
  // 2. COST DELTA
  //    old total monthly cost vs new total monthly cost
  // ─────────────────────────────────────────
  const oldMonthlyCost = (oldAudit.tools || []).reduce(
    (sum, t) => sum + Number(t.totalCost ?? (t.cost * t.seats) ?? 0),
    0
  );

  // For the new audit, costs are still the same user-entered costs (seats × price)
  // because re-audit reuses the same tool data — only recommendations change.
  // So "new monthly cost" reflects what they'd actually pay at updated pricing.
  const newMonthlyCost = computeNewMonthlyCost(oldAudit.tools || [], currentPricing);

  const costDelta = newMonthlyCost - oldMonthlyCost; // positive = price went up

  // ─────────────────────────────────────────
  // 3. SAVINGS DELTA
  //    How much more or less the engine found after re-audit
  // ─────────────────────────────────────────
  const oldSavings = Number(oldAudit.totalSavings ?? 0);
  const newSavings = Number(newAudit.totalSavings ?? 0);
  const savingsDelta = newSavings - oldSavings; // positive = found MORE savings

  // ─────────────────────────────────────────
  // 4. RECOMMENDATION CHANGES
  //    Compare old vs new recs by tool name
  // ─────────────────────────────────────────
  const oldRecs = oldAudit.recommendations || [];
  const newRecs = newAudit.recommendations || [];

  const oldRecMap = {};
  oldRecs.forEach((r) => { oldRecMap[r.tool] = r; });

  const newRecMap = {};
  newRecs.forEach((r) => { newRecMap[r.tool] = r; });

  // Recommendations that appear in new but NOT in old (new findings)
  const addedRecs = newRecs.filter((r) => !oldRecMap[r.tool]);

  // Recommendations that appear in old but NOT in new (resolved / no longer applicable)
  const removedRecs = oldRecs.filter((r) => !newRecMap[r.tool]);

  // Recommendations present in both — check if savings amount changed
  const changedRecs = newRecs
    .filter((r) => oldRecMap[r.tool])
    .map((r) => ({
      tool: r.tool,
      action: r.action,
      reason: r.reason,
      oldSavings: oldRecMap[r.tool].savings,
      newSavings: r.savings,
      savingsDelta: r.savings - oldRecMap[r.tool].savings,
    }))
    .filter((r) => r.savingsDelta !== 0); // only flag if savings amount changed

  // Recommendations that are identical in both (no change)
  const unchangedRecs = newRecs.filter(
    (r) => oldRecMap[r.tool] && oldRecMap[r.tool].savings === r.savings
  );

  // ─────────────────────────────────────────
  // 5. TOOLS AFFECTED BY PRICING CHANGES
  //    Human-readable list of what changed
  // ─────────────────────────────────────────
  const toolsAffected = Object.entries(pricingChanges).map(([key, change]) => ({
    key,
    // Convert "cursor_pro" back to "Cursor Pro" for display
    displayName: key
      .split("_")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" "),
    oldPrice: change.oldPrice,
    newPrice: change.newPrice,
    difference: change.difference,
  }));

  return {
    pricingChanges,
    toolsAffected,
    oldMonthlyCost,
    newMonthlyCost,
    costDelta,
    oldSavings,
    newSavings,
    savingsDelta,
    addedRecs,
    removedRecs,
    changedRecs,
    unchangedRecs,
  };
}

/**
 * Computes what the user's total monthly cost would be at CURRENT prices.
 * Uses user-entered seats but replaces per-seat price from current pricing.json.
 * Falls back to original cost if tool/plan not found in pricing.json.
 *
 * @param {Array} tools - Original audit tools array
 * @param {Object} currentPricing - Current pricing.json data
 * @returns {number} total monthly cost at updated prices
 */
function computeNewMonthlyCost(tools, currentPricing) {
  return tools.reduce((sum, t) => {
    const key = getPricingKey(t.tool, t.plan);
    const seats = Number(t.seats ?? 1);
    if (currentPricing[key]) {
      return sum + currentPricing[key].monthlyPrice * seats;
    }
    // Fall back to original cost if tool not in pricing.json
    return sum + Number(t.totalCost ?? (t.cost * seats) ?? 0);
  }, 0);
}

/**
 * Local helper — mirrors pricingService.getPricingKey without importing it
 * to avoid a circular dependency between services.
 */
function getPricingKey(tool, plan) {
  const t = (tool || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  const p = (plan || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  return `${t}_${p}`;
}

module.exports = { buildReAuditDiff };
