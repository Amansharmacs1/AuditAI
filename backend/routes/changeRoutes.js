const express = require("express");
const router = express.Router();
const fs = require("fs");
const path = require("path");

const Audit = require("../models/Audit");
const { detectAuditChanges } = require("../services/changeDetectionService");

const PRICING_PATH = path.join(__dirname, "../data/pricing.json");

/**
 * POST /api/detect-changes
 * Manually trigger change detection across all historical audits.
 */
router.post("/", async (req, res) => {
  try {
    console.log("Starting database-wide stale audit detection...");
    
    // Load current pricing.json configuration
    if (!fs.existsSync(PRICING_PATH)) {
      return res.status(500).json({
        success: false,
        message: "Pricing configuration file (pricing.json) is missing."
      });
    }

    const currentPricing = JSON.parse(fs.readFileSync(PRICING_PATH, "utf8"));
    
    // Retrieve all audits
    const audits = await Audit.find({});
    
    let totalAuditsChecked = 0;
    let outdatedAudits = 0;
    const updatedAuditIds = [];

    for (const audit of audits) {
      // detectAuditChanges returns:
      // - true if audit is outdated
      // - false if audit is up-to-date
      // - null if audit is skipped (missing snapshot)
      const result = await detectAuditChanges(audit, currentPricing);
      
      if (result !== null) {
        totalAuditsChecked++;
        if (result === true) {
          outdatedAudits++;
          updatedAuditIds.push(audit._id.toString());
          console.log(`[Stale Audit Detected] Checked audit: ${audit._id} - Marked as outdated.`);
        }
      }
    }

    console.log(`Stale audit detection completed. Checked: ${totalAuditsChecked}, Outdated: ${outdatedAudits}`);

    return res.json({
      totalAuditsChecked,
      outdatedAudits,
      updatedAuditIds
    });

  } catch (error) {
    console.error("❌ Stale Audit Detection Error:", error);
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

module.exports = router;
