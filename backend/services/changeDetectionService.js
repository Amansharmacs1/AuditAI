/**
 * Why Stale Audit Detection Matters:
 * Over time, SaaS vendors adjust their pricing models and rates. An audit computed using older prices
 * becomes inaccurate and does not reflect actual potential savings. Stale audit detection allows the 
 * system to discover which users have outdated reports so we can alert them or prompt them to recalculate.
 * 
 * Why Pricing Comparisons Are Separated from Re-Audit Generation:
 * Change detection is a fast, database-wide diff utility comparing snapshot values against the current 
 * pricing database (pricing.json). It is optimized to run with minimal resources without modifying 
 * recommendations or invoking LLMs. In contrast, regenerating recommendations or calling Gemini models 
 * is expensive and resource-intensive, and should only occur when a user decides to execute a fresh re-audit.
 */

/**
 * Compares a historical pricing snapshot against current pricing configuration.
 * Returns an object containing the details of any differences.
 */
function comparePricingSnapshots(snapshot, currentPricing) {
  const changes = {};
  if (!snapshot || !currentPricing) return changes;

  // Loop through all tool-plan keys recorded in the historical snapshot
  for (const key of Object.keys(snapshot)) {
    // Skip internal Mongoose/metadata properties
    if (key.startsWith("_")) continue;

    const oldPrice = snapshot[key].monthlyPrice;
    
    // Check if the tool-plan key exists in the current pricing configuration
    if (currentPricing[key]) {
      const newPrice = currentPricing[key].monthlyPrice;
      if (newPrice !== oldPrice) {
        changes[key] = {
          oldPrice,
          newPrice,
          difference: newPrice - oldPrice
        };
      }
    }
  }

  return changes;
}

/**
 * Evaluates an audit against current pricing configuration.
 * If differences are found, it updates isOutdated and pricingChanges in the document.
 * Returns true if changes were detected, false if not, or null if skipped (backward compatibility).
 */
async function detectAuditChanges(audit, currentPricing) {
  // Backward compatibility: skip old audits that do not have a pricing snapshot
  if (!audit.pricingSnapshot || Object.keys(audit.pricingSnapshot).length === 0) {
    console.warn(`[Warning] Skipping audit ${audit._id} - missing or empty pricingSnapshot.`);
    return null;
  }

  const changes = comparePricingSnapshots(audit.pricingSnapshot, currentPricing);
  const hasChanges = Object.keys(changes).length > 0;

  // Update audit tracking fields
  audit.isOutdated = hasChanges;
  audit.pricingChanges = changes;
  audit.lastCheckedAt = new Date();

  if (!hasChanges) {
    audit.notificationSent = false;
  }

  await audit.save();
  return hasChanges;
}

module.exports = {
  comparePricingSnapshots,
  detectAuditChanges
};
