/**
 * Email Service using EmailJS REST API
 */

const EMAILJS_SERVICE_ID = process.env.EMAILJS_SERVICE_ID;
const EMAILJS_PUBLIC_KEY = process.env.EMAILJS_PUBLIC_KEY;
const EMAILJS_PRIVATE_KEY = process.env.EMAILJS_PRIVATE_KEY;

// Startup Debug Check
console.log("🛠️  EmailJS Initialization Check:", {
  serviceId: EMAILJS_SERVICE_ID ? "PRESENT ✅" : "MISSING ❌",
  publicKey: EMAILJS_PUBLIC_KEY ? "PRESENT ✅" : "MISSING ❌",
  privateKey: EMAILJS_PRIVATE_KEY ? "PRESENT ✅" : "MISSING ❌",
});

/**
 * Generic internal function to send email via EmailJS REST API.
 */
const sendEmail = async ({ templateId, templateParams }) => {
  // Debug logging for configuration
  if (!EMAILJS_SERVICE_ID || !EMAILJS_PUBLIC_KEY || !EMAILJS_PRIVATE_KEY) {
    console.error("❌ EmailJS Config Missing:", {
      service: !!EMAILJS_SERVICE_ID,
      public: !!EMAILJS_PUBLIC_KEY,
      private: !!EMAILJS_PRIVATE_KEY
    });
    throw new Error("Email service is currently unavailable.");
  }

  try {
    console.log(`📧 Attempting to send email via EmailJS (Template: ${templateId})...`);
    
    const response = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        service_id: EMAILJS_SERVICE_ID,
        template_id: templateId,
        user_id: EMAILJS_PUBLIC_KEY,
        accessToken: EMAILJS_PRIVATE_KEY,
        template_params: templateParams,
      }),
    });

    const responseText = await response.text();

    if (!response.ok) {
      console.error("❌ EmailJS API Error:", {
        status: response.status,
        text: responseText,
        template: templateId
      });
      throw new Error(`EmailJS failed with status ${response.status}: ${responseText}`);
    }

    console.log(`✅ Email sent successfully via EmailJS! Response: ${responseText}`);
    return { success: true };
  } catch (err) {
    console.error("❌ Email sending failed (Network/Other):", err.message);
    throw err;
  }
};

/**
 * Sends a transactional confirmation email to the user.
 * Reuses the 'audit_results' template with dynamic subject and body.
 */
const sendAuditConfirmationEmail = async (toEmail, fullName, totalSavings, publicShareUrl) => {
  const email_subject = "Your AuditAI Savings Report is Ready! 🚀";
  const email_body = `
    <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e1e8ed; border-radius: 10px;">
      <h2 style="color: #0070f3; margin-top: 0;">Savings Report Ready</h2>
      <p>Hello <strong>${fullName || 'there'}</strong>,</p>
      <p>Great news! We have analyzed your SaaS stack and identified potential monthly savings of <strong style="color: #10b981; font-size: 1.1em;">$${totalSavings}</strong>.</p>
      <p>You can view your full interactive report by clicking the button below:</p>
      <p style="margin: 25px 0;">
        <a href="${publicShareUrl}" target="_blank" style="background-color: #0070f3; color: white; padding: 12px 24px; text-decoration: none; border-radius: 5px; font-weight: bold; display: inline-block; box-shadow: 0 4px 6px rgba(0,112,243,0.2);">
          View Savings Report
        </a>
      </p>
      <p style="font-size: 0.9em; color: #666; border-top: 1px solid #eee; padding-top: 15px; margin-top: 25px;">
        Thank you for using AuditAI!<br/>
        The AuditAI Team
      </p>
    </div>
  `;

  return sendEmail({
    templateId: process.env.EMAILJS_AUDIT_TEMPLATE_ID || "audit_results",
    templateParams: {
      to_email: toEmail,
      email_subject,
      email_body,
    },
  });
};

/**
 * Sends a login verification link.
 * Expects template ID 'login_verify' in EmailJS
 */
const sendLoginVerificationEmail = async (toEmail, verifyLink) => {
  return sendEmail({
    templateId: process.env.EMAILJS_VERIFY_TEMPLATE_ID || "login_verify",
    templateParams: {
      to_email: toEmail,
      verifyLink: verifyLink,
    },
  });
};

/**
 * Sends a stale audit notification email when prices change.
 * Reuses the 'audit_results' template with dynamic subject and body to save template slots.
 */
const sendStaleAuditNotification = async (toEmail, toolChangesText, reAuditUrl) => {
  const email_subject = "Action Required: Price Changes Detected in Your SaaS Stack ⚠️";
  
  // Format tool changes lines into bullet points
  const formattedChanges = toolChangesText
    .split("\n")
    .map(line => `<li style="margin-bottom: 8px;"><strong>${line}</strong></li>`)
    .join("");

  const email_body = `
    <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e1e8ed; border-radius: 10px;">
      <h2 style="color: #e02424; margin-top: 0;">SaaS Price Changes Detected</h2>
      <p>Hello,</p>
      <p>Some of the SaaS tools in your digital supply chain have updated their subscription rates:</p>
      <ul style="background-color: #f9fafb; padding: 15px 15px 15px 35px; border-left: 4px solid #e02424; border-radius: 4px; margin: 20px 0; list-style-type: square;">
        ${formattedChanges}
      </ul>
      <p>Because of these pricing updates, your previous AuditAI savings recommendations and optimization reports may now be outdated.</p>
      <p>Click the button below to run a fresh audit, compare current prices, and view the recommendations diff:</p>
      <p style="margin: 25px 0;">
        <a href="${reAuditUrl}" target="_blank" style="background-color: #e02424; color: white; padding: 12px 24px; text-decoration: none; border-radius: 5px; font-weight: bold; display: inline-block; box-shadow: 0 4px 6px rgba(224,36,36,0.2);">
          Re-Audit & View Changes
        </a>
      </p>
      <p style="font-size: 0.9em; color: #666; border-top: 1px solid #eee; padding-top: 15px; margin-top: 25px;">
        Best regards,<br/>
        The AuditAI Team
      </p>
    </div>
  `;

  return sendEmail({
    templateId: process.env.EMAILJS_AUDIT_TEMPLATE_ID || "audit_results",
    templateParams: {
      to_email: toEmail,
      email_subject,
      email_body,
    },
  });
};

module.exports = {
  sendAuditConfirmationEmail,
  sendLoginVerificationEmail,
  sendStaleAuditNotification,
};
