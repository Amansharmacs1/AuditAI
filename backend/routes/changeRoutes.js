const express = require("express");
const router = express.Router();
const fs = require("fs");
const path = require("path");

const Audit = require("../models/Audit");
const { detectAuditChanges } = require("../services/changeDetectionService");
const { sendStaleAuditNotification } = require("../utils/emailService");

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
          
          if (!audit.notificationSent) {
            console.log(`[Stale Audit Detected] Checked audit: ${audit._id} - Marked as outdated. Sending email...`);
            
            // Format changes text: e.g. "Cursor Pro changed from $20 → $25."
            const changesTextList = [];
            for (const key of Object.keys(audit.pricingChanges)) {
              const change = audit.pricingChanges[key];
              const toolPlanName = key.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase());
              changesTextList.push(`${toolPlanName} changed from $${change.oldPrice} → $${change.newPrice}.`);
            }
            const toolChangesText = changesTextList.join("\n");
            
            const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, "");
            const reAuditUrl = `${frontendUrl}/audit/${audit._id}/re-audit`;

            try {
              console.log(`Sending notification email to ${audit.userEmail}`);
              await sendStaleAuditNotification(audit.userEmail, toolChangesText, reAuditUrl);
              audit.notificationSent = true;
              await audit.save();
              console.log(`Notification sent successfully to ${audit.userEmail}`);
            } catch (emailErr) {
              console.error(`❌ Email notification failed for audit ${audit._id} (${audit.userEmail}):`, emailErr.message);
              // Do NOT crash the endpoint. The audit remains saved as outdated.
            }
          }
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
