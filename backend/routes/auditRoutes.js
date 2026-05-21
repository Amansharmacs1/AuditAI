const express = require("express");
const fs = require("fs");
const path = require("path");

const router = express.Router();

const Audit = require("../models/Audit");
const authMiddleware = require("../middleware/authMiddleware");
const { runAuditEngine } = require("../utils/auditEngine");
const pricingService = require("../services/pricingService");
const { buildReAuditDiff } = require("../services/diffService");

const PRICING_PATH = path.join(__dirname, "../data/pricing.json");

router.use(authMiddleware);


// =============================
// 🟢 POST - SAVE AUDIT
// =============================

router.post("/", async (req, res) => {

  try {

    const { tools } = req.body;

    // enrich tools
    const enrichedTools =
      tools.map((t) => ({

        ...t,

        totalCost:
          t.cost * t.seats,

      }));

    // create audit
    const newAudit =
      new Audit({

        userEmail:
          req.user.email,

        tools:
          enrichedTools,

      });

    const saved =
      await newAudit.save();

    res.status(201).json({

      success: true,

      message:
        "Audit saved successfully 🚀",

      data: saved,

    });

  } catch (error) {

    res.status(500).json({

      success: false,

      message:
        "Error saving data",

      error:
        error.message,

    });
  }
});


// =============================
// 🟢 GET ALL AUDITS
// =============================

router.get("/", async (req, res) => {

  try {

    const data =
      await Audit.find({
        userEmail:
          req.user.email,
      });

    const formatted =
      data.map((item) => ({

        id: item._id,

        userEmail:
          item.userEmail,

        tools:
          item.tools,

        totalSessionCost:
          item.tools.reduce(

            (sum, t) =>
              sum + t.totalCost,

            0
          ),

        createdAt:
          item.createdAt,

      }));

    res.json({

      success: true,

      count:
        formatted.length,

      data: formatted,

    });

  } catch (error) {

    res.status(500).json({

      success: false,

      message:
        "Error fetching data",

      error:
        error.message,

    });
  }
});


// =============================
// 🟢 GET LATEST AUDIT
// =============================

router.get(
  "/latest",

  async (req, res) => {

    try {

      const latest =
        await Audit.findOne({
          userEmail:
            req.user.email,
        })
          .sort({
            _id: -1,
          });

      res.json({

        success: true,

        data: latest,

      });

    } catch (err) {

      res.status(500).json({

        success: false,

        error:
          err.message,

      });
    }
  }
);


// =============================
// 🟢 GET USER HISTORY
// =============================

router.get(
  "/history/:email",

  async (req, res) => {

    try {

      const { email } =
        req.params;

      if (email !== req.user.email) {
        return res.status(403).json({
          success: false,
          message:
            "Forbidden: cannot access another user's history",
        });
      }

      const audits =
        await Audit.find({

          userEmail:
            email.toLowerCase().trim(),

        }).sort({
          createdAt: -1,
        });

      res.json({

        success: true,

        data: audits,

      });

    } catch (err) {

      res.status(500).json({

        success: false,

        error:
          err.message,

      });
    }
  }
);


// =============================
// 🟢 GET SINGLE AUDIT BY ID
// =============================

router.get(
  "/:id",

  async (req, res) => {

    try {
      const { id } = req.params;
      const mongoose = require("mongoose");

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid Audit ID format",
        });
      }

      const audit = await Audit.findOne({
        _id: id,
        userEmail: req.user.email,
      });

      if (!audit) {
        return res.status(404).json({
          success: false,
          message: "Audit not found",
        });
      }

      res.json({
        success: true,
        data: audit,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Error retrieving audit",
        error: error.message,
      });
    }
  }
);


// =============================
// 🟢 DELETE ONE AUDIT
// =============================

router.delete(
  "/:id",

  async (req, res) => {

    try {
      const { id } = req.params;

      const deletedAudit = await Audit.findOneAndDelete({
        _id: id,
        userEmail: req.user.email,
      });

      if (!deletedAudit) {
        return res.status(404).json({
          success: false,
          message: "Audit not found",
        });
      }

      return res.json({
        success: true,
        message: "Audit deleted successfully",
      });
    } catch (error) {
      return res.status(500).json({
        success: false,
        message: "Error deleting audit",
        error: error.message,
      });
    }
  }
);


// =============================
// 🟢 DELETE ALL
// =============================

router.delete(
  "/",

  async (req, res) => {

    try {

      await Audit.deleteMany({
        userEmail:
          req.user.email,
      });

      res.json({

        success: true,

        message:
          "All data deleted 🧹",

      });

    } catch (error) {

      res.status(500).json({

        success: false,

        message:
          "Error deleting data",

        error:
          error.message,

      });
    }
  }
);


// =============================
// 🟢 GET SINGLE AUDIT BY ID
// =============================

router.get(
  "/:id",
  async (req, res) => {
    try {
      const { id } = req.params;

      const audit = await Audit.findOne({
        _id: id,
        userEmail: req.user.email,
      });

      if (!audit) {
        return res.status(404).json({
          success: false,
          message: "Audit not found",
        });
      }

      return res.json({ success: true, data: audit });
    } catch (err) {
      return res.status(500).json({
        success: false,
        error: err.message,
      });
    }
  }
);


// ===================================================
// 🟢 POST RE-AUDIT — regenerate from existing audit
// ===================================================
//
// Why create a NEW document instead of updating the old one?
// Historical audits are immutable records. Overwriting them would destroy
// the user's audit trail and make comparison impossible. Instead, every
// re-audit produces a fresh Audit document linked via parentAuditId.
// The original audit is never touched.
//
// Why only re-audit on user demand?
// Re-auditing calls the audit engine and pricing snapshot logic which is
// cheap but intentional — we never trigger it automatically during stale
// detection or on a schedule. Performance and user control are preserved.

router.post(
  "/:id/re-audit",
  async (req, res) => {
    try {
      const { id } = req.params;

      // 1. Fetch the original audit — verify ownership
      const oldAudit = await Audit.findOne({
        _id: id,
        userEmail: req.user.email,
      });

      if (!oldAudit) {
        return res.status(404).json({
          success: false,
          message: "Audit not found or access denied",
        });
      }

      // 2. Load current pricing.json
      if (!fs.existsSync(PRICING_PATH)) {
        return res.status(500).json({
          success: false,
          message: "Pricing configuration file is missing",
        });
      }
      const currentPricing = JSON.parse(fs.readFileSync(PRICING_PATH, "utf8"));

      // 3. Re-enrich tools using the SAME user data (seats, tool, plan) —
      //    only pricing from pricing.json may have changed.
      const enrichedTools = (oldAudit.tools || []).map((t) => ({
        tool: t.tool,
        plan: t.plan,
        cost: t.cost,
        seats: t.seats,
        totalCost: t.cost * t.seats,
      }));

      // 4. Reuse existing audit engine — no duplication of logic
      const { recommendations, totalSavings } = runAuditEngine(enrichedTools);

      // 5. Create fresh pricing snapshot at current prices
      const newPricingSnapshot = pricingService.createPricingSnapshot(enrichedTools);

      // 6. Build the diff between old and new — what changed?
      const diff = buildReAuditDiff(
        oldAudit,
        { tools: enrichedTools, recommendations, totalSavings },
        currentPricing
      );

      // 7. Save the new audit — OLD audit is NEVER modified
      const newAudit = new Audit({
        userEmail: req.user.email,
        tools: enrichedTools,
        recommendations,
        totalSavings,
        summary: oldAudit.summary || "", // carry forward summary; no LLM call for re-audit
        pricingSnapshot: newPricingSnapshot,
        parentAuditId: oldAudit._id,     // lineage link back to original
      });

      const savedNewAudit = await newAudit.save();

      // 8. Return everything the frontend needs to render the diff page
      return res.status(201).json({
        success: true,
        newAuditId: savedNewAudit._id,
        oldAudit: {
          _id: oldAudit._id,
          tools: oldAudit.tools,
          recommendations: oldAudit.recommendations,
          totalSavings: oldAudit.totalSavings,
          pricingSnapshot: oldAudit.pricingSnapshot,
          createdAt: oldAudit.createdAt,
        },
        newAudit: {
          _id: savedNewAudit._id,
          tools: savedNewAudit.tools,
          recommendations: savedNewAudit.recommendations,
          totalSavings: savedNewAudit.totalSavings,
          pricingSnapshot: savedNewAudit.pricingSnapshot,
          createdAt: savedNewAudit.createdAt,
        },
        diff,
      });

    } catch (err) {
      console.error("Re-Audit Error:", err);
      return res.status(500).json({
        success: false,
        error: err.message,
      });
    }
  }
);


module.exports = router;