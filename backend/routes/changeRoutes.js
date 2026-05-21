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
    const pendingNotifications = {}; // userEmail -> [ { audit, toolChangesText, reAuditUrl } ]

    for (const audit of audits) {
      const result = await detectAuditChanges(audit, currentPricing);
      
      if (result !== null) {
        totalAuditsChecked++;
        if (result === true) {
          outdatedAudits++;
          updatedAuditIds.push(audit._id.toString());
          
          if (!audit.notificationSent) {
            // Format changes text: e.g. "Cursor Pro changed from $20 → $25."
            const changesTextList = [];
            for (const key of Object.keys(audit.pricingChanges)) {
              const change = audit.pricingChanges[key];
              const toolPlanName = key.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase());
              changesTextList.push(`${toolPlanName} changed from $${change.oldPrice} → $${change.newPrice}`);
            }
            const toolChangesText = changesTextList.join(", ");
            
            const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, "");
            const reAuditUrl = `${frontendUrl}/audit/${audit._id}/re-audit`;

            const emailKey = audit.userEmail.toLowerCase();
            if (!pendingNotifications[emailKey]) {
              pendingNotifications[emailKey] = [];
            }
            pendingNotifications[emailKey].push({
              audit,
              toolChangesText,
              reAuditUrl
            });
          }
        }
      }
    }

    // Send consolidated notifications per user to prevent spamming
    for (const [email, items] of Object.entries(pendingNotifications)) {
      try {
        console.log(`📧 Sending consolidated notification to user ${email} for ${items.length} outdated audit(s)...`);
        
        let toolChangesText = "";
        let finalReAuditUrl = "";

        if (items.length === 1) {
          toolChangesText = items[0].toolChangesText.replace(/, /g, "\n");
          finalReAuditUrl = items[0].reAuditUrl;
        } else {
          const lines = [];
          items.forEach((item, index) => {
            const dateStr = new Date(item.audit.createdAt).toLocaleDateString();
            lines.push(`Audit #${index + 1} (${dateStr}): ${item.toolChangesText}`);
            lines.push(`👉 Re-audit here: ${item.reAuditUrl}`);
          });
          toolChangesText = lines.join("\n");
          const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, "");
          finalReAuditUrl = `${frontendUrl}/history`;
        }

        await sendStaleAuditNotification(email, toolChangesText, finalReAuditUrl);

        // Mark all processed audits in this group as notificationSent = true
        for (const item of items) {
          item.audit.notificationSent = true;
          await item.audit.save();
        }
        console.log(`✅ Notification successfully sent and logged for ${email}`);
      } catch (emailErr) {
        console.error(`❌ Consolidated email notification failed for ${email}:`, emailErr.message);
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
