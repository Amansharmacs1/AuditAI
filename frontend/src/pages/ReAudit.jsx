import React, { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { getSessionToken } from "../utils/authSession";
import { endpoints } from "../utils/apiConfig";

/**
 * ReAudit.jsx — Re-Audit + Diff View Page
 *
 * Why this page exists:
 * When SaaS tool pricing changes, old audits become stale. This page lets users
 * trigger a fresh audit against updated pricing and immediately see a clear
 * before/after comparison — pricing changes, savings delta, and recommendation shifts.
 *
 * Why comparison matters for the user:
 * Users need to understand *what changed* and *by how much* — not just see a
 * new number. A clear diff prevents confusion ("why are my savings different?")
 * and builds trust in the tool's accuracy.
 */

const ReAudit = () => {
  const { id } = useParams(); // original audit ID
  const navigate = useNavigate();

  const [originalAudit, setOriginalAudit] = useState(null);
  const [loading, setLoading] = useState(true);      // loading original audit
  const [running, setRunning] = useState(false);     // re-audit in progress
  const [result, setResult] = useState(null);        // { oldAudit, newAudit, diff }
  const [error, setError] = useState("");

  // ─────────────────────────────────────────────────
  // Step 1: Load the original audit to show context
  // ─────────────────────────────────────────────────
  useEffect(() => {
    const fetchOriginal = async () => {
      try {
        const token = getSessionToken();
        if (!token) { navigate("/login"); return; }

        const res = await fetch(endpoints.getAuditById(id), {
          headers: { Authorization: `Bearer ${token}` },
        });
        const json = await res.json();

        if (!res.ok || !json.success) {
          setError(json.message || "Could not load audit.");
          setLoading(false);
          return;
        }
        setOriginalAudit(json.data);
      } catch (err) {
        setError("Failed to load audit. Please try again.");
      } finally {
        setLoading(false);
      }
    };
    fetchOriginal();
  }, [id, navigate]);

  // ─────────────────────────────────────────────────
  // Step 2: Run the re-audit when user clicks the CTA
  // ─────────────────────────────────────────────────
  const handleRunReAudit = async () => {
    try {
      setRunning(true);
      setError("");

      const token = getSessionToken();
      if (!token) { navigate("/login"); return; }

      const res = await fetch(endpoints.reAudit(id), {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      });
      const json = await res.json();

      if (!res.ok || !json.success) {
        setError(json.message || json.error || "Re-audit failed.");
        return;
      }

      setResult(json);
    } catch (err) {
      setError("Re-audit failed. Please try again.");
    } finally {
      setRunning(false);
    }
  };

  // ─────────────────────────────────────────────────
  // Render helpers
  // ─────────────────────────────────────────────────
  const fmtDate = (d) => d ? new Date(d).toLocaleString() : "—";
  const fmtDelta = (n) => {
    if (n === 0) return { label: "No change", color: "#6c757d" };
    return n > 0
      ? { label: `+$${n.toFixed(2)}/mo`, color: "#dc3545" }
      : { label: `-$${Math.abs(n).toFixed(2)}/mo`, color: "#198754" };
  };

  // ─────────────────────────────────────────────────
  // LOADING STATE
  // ─────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="container py-5 text-center">
        <div className="spinner-border text-primary mb-3" role="status" />
        <p className="text-muted">Loading audit…</p>
      </div>
    );
  }

  if (error && !result) {
    return (
      <div className="container py-5 text-center">
        <div className="alert alert-danger">{error}</div>
        <Link to="/history" className="btn btn-outline-primary">← Back to History</Link>
      </div>
    );
  }

  const diff = result?.diff;
  const oldAudit = result?.oldAudit || originalAudit;
  const newAudit = result?.newAudit;

  return (
    <div className="container py-5">

      {/* ── PAGE HEADER ── */}
      <div className="d-flex align-items-center justify-content-between mb-4 flex-wrap gap-3">
        <div>
          <h2 className="fw-bold mb-1" style={{ color: "#0B3C5D" }}>
            Re-Audit & Comparison
          </h2>
          <p className="text-muted mb-0">
            Original audit from {fmtDate(originalAudit?.createdAt)}
          </p>
        </div>
        <div className="d-flex gap-2 flex-wrap">
          <Link to="/history" className="btn btn-outline-secondary">
            ← View History
          </Link>
          {!result && (
            <button
              id="run-re-audit-btn"
              className="btn btn-primary fw-bold px-4"
              onClick={handleRunReAudit}
              disabled={running}
            >
              {running ? (
                <>
                  <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true" />
                  Running Re-Audit…
                </>
              ) : "🔄 Run Re-Audit"}
            </button>
          )}
          {result && (
            <button
              className="btn btn-outline-primary fw-bold px-4"
              onClick={() => { setResult(null); setError(""); }}
            >
              🔄 Re-run Again
            </button>
          )}
        </div>
      </div>

      {error && <div className="alert alert-danger mb-4">{error}</div>}

      {/* ── PRE-RUN STATE: Show original audit summary ── */}
      {!result && originalAudit && (
        <div className="card border-0 shadow-sm rounded-4 p-4 mb-4">
          <h5 className="fw-bold mb-3" style={{ color: "#0B3C5D" }}>Original Audit Summary</h5>
          <div className="row g-3 mb-3">
            <div className="col-md-4">
              <div className="p-3 rounded-3 bg-light text-center">
                <small className="text-muted d-block">Total Monthly Spend</small>
                <strong className="fs-4">
                  ${(originalAudit.tools || []).reduce((s, t) => s + Number(t.totalCost ?? 0), 0)}
                </strong>
              </div>
            </div>
            <div className="col-md-4">
              <div className="p-3 rounded-3 bg-light text-center">
                <small className="text-muted d-block">Savings Found</small>
                <strong className="fs-4 text-success">${originalAudit.totalSavings ?? 0}</strong>
              </div>
            </div>
            <div className="col-md-4">
              <div className="p-3 rounded-3 bg-light text-center">
                <small className="text-muted d-block">Tools Audited</small>
                <strong className="fs-4">{(originalAudit.tools || []).length}</strong>
              </div>
            </div>
          </div>
          <div className="alert alert-info mb-0" style={{ borderRadius: "12px" }}>
            <strong>ℹ️ How Re-Audit Works:</strong> We'll rerun the audit engine using the
            same tools and seats, but against <strong>current pricing data</strong>. A new
            audit record will be created — your original is kept intact for comparison.
          </div>
        </div>
      )}

      {/* ── POST-RUN: DIFF VIEW ── */}
      {result && diff && (
        <>
          {/* ── 1. SAVINGS DELTA HERO — Most prominent section ── */}
          <div
            className="rounded-4 p-4 p-md-5 mb-4 text-white"
            style={{ background: "linear-gradient(135deg, #0B3C5D, #145DA0)" }}
          >
            <h3 className="fw-bold mb-4 text-center opacity-75">
              Re-Audit Complete — Here's What Changed
            </h3>

            {/* Cost delta row */}
            <div className="row text-center mb-4">
              <div className="col-md-4 mb-3 mb-md-0">
                <p className="mb-1 opacity-75">Old Monthly Cost</p>
                <h2 className="fw-bold">${diff.oldMonthlyCost.toFixed(2)}</h2>
              </div>
              <div className="col-md-4 mb-3 mb-md-0 d-flex flex-column align-items-center justify-content-center">
                <p className="mb-1 opacity-75">Cost Change</p>
                <h2
                  className="fw-bold"
                  style={{
                    color: diff.costDelta > 0 ? "#fca5a5" : diff.costDelta < 0 ? "#86efac" : "#e2e8f0",
                  }}
                >
                  {diff.costDelta === 0 ? "No change" : `${diff.costDelta > 0 ? "+" : ""}$${diff.costDelta.toFixed(2)}/mo`}
                </h2>
              </div>
              <div className="col-md-4">
                <p className="mb-1 opacity-75">New Monthly Cost</p>
                <h2 className="fw-bold">${diff.newMonthlyCost.toFixed(2)}</h2>
              </div>
            </div>

            {/* Savings delta row */}
            <div
              className="rounded-3 p-4 text-center"
              style={{ background: "rgba(255,255,255,0.12)", backdropFilter: "blur(4px)" }}
            >
              <div className="row justify-content-center">
                <div className="col-md-4 mb-3 mb-md-0">
                  <small className="opacity-75 d-block mb-1">Previous Savings Found</small>
                  <span className="fs-3 fw-bold">${diff.oldSavings}</span>
                </div>
                <div className="col-md-4 mb-3 mb-md-0">
                  <small className="opacity-75 d-block mb-1">Updated Savings Found</small>
                  <span className="fs-3 fw-bold text-warning">${diff.newSavings}</span>
                </div>
                <div className="col-md-4">
                  <small className="opacity-75 d-block mb-1">Savings Delta</small>
                  <span
                    className="fs-3 fw-bold"
                    style={{ color: diff.savingsDelta >= 0 ? "#86efac" : "#fca5a5" }}
                  >
                    {fmtDelta(diff.savingsDelta).label}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="row g-4">

            {/* ── 2. PRICING CHANGES ── */}
            <div className="col-12">
              <div className="card border-0 shadow-sm rounded-4 p-4">
                <h5 className="fw-bold mb-3" style={{ color: "#0B3C5D" }}>
                  💰 Pricing Changes
                </h5>
                {diff.toolsAffected.length === 0 ? (
                  <div className="alert alert-success mb-0">
                    ✅ No pricing changes detected. All tool rates are the same as when this audit was created.
                  </div>
                ) : (
                  <div className="row g-3">
                    {diff.toolsAffected.map((t, i) => (
                      <div key={i} className="col-md-4">
                        <div
                          className="p-3 rounded-3 border h-100"
                          style={{
                            borderColor: t.difference > 0 ? "#fca5a5" : "#86efac",
                            background: t.difference > 0 ? "#fff5f5" : "#f0fdf4",
                          }}
                        >
                          <div className="fw-bold mb-2">{t.displayName}</div>
                          <div className="d-flex align-items-center gap-2">
                            <span className="text-muted text-decoration-line-through">
                              ${t.oldPrice}/mo
                            </span>
                            <span>→</span>
                            <span
                              className="fw-bold"
                              style={{ color: t.difference > 0 ? "#dc3545" : "#198754" }}
                            >
                              ${t.newPrice}/mo
                            </span>
                          </div>
                          <small
                            className="mt-1 d-block fw-semibold"
                            style={{ color: t.difference > 0 ? "#dc3545" : "#198754" }}
                          >
                            {t.difference > 0 ? `↑ +$${t.difference}/mo per seat` : `↓ -$${Math.abs(t.difference)}/mo per seat`}
                          </small>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* ── 3. PREVIOUS vs UPDATED RECOMMENDATIONS ── */}
            <div className="col-12">
              <div className="card border-0 shadow-sm rounded-4 p-4">
                <h5 className="fw-bold mb-4" style={{ color: "#0B3C5D" }}>
                  📋 Recommendation Changes
                </h5>

                {/* New recommendations found */}
                {diff.addedRecs.length > 0 && (
                  <div className="mb-4">
                    <h6 className="text-success fw-bold mb-3">✅ New Findings</h6>
                    <div className="row g-3">
                      {diff.addedRecs.map((r, i) => (
                        <div key={i} className="col-12">
                          <div className="p-3 rounded-3 border border-success" style={{ background: "#f0fdf4" }}>
                            <div className="d-flex justify-content-between align-items-start flex-wrap gap-2">
                              <strong className="text-primary">{r.tool}</strong>
                              <span className="badge bg-success fs-6 px-3 py-2 rounded-pill">
                                New: Save ${r.savings}/mo
                              </span>
                            </div>
                            <div className="text-danger fw-semibold small mt-2">Action: {r.action}</div>
                            <p className="text-muted small mb-0 mt-1">{r.reason}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Changed recommendations */}
                {diff.changedRecs.length > 0 && (
                  <div className="mb-4">
                    <h6 className="text-warning fw-bold mb-3">⚡ Updated Savings Amounts</h6>
                    <div className="row g-3">
                      {diff.changedRecs.map((r, i) => (
                        <div key={i} className="col-12">
                          <div className="p-3 rounded-3 border border-warning" style={{ background: "#fffbeb" }}>
                            <div className="d-flex justify-content-between align-items-start flex-wrap gap-2">
                              <strong className="text-primary">{r.tool}</strong>
                              <div className="d-flex gap-2 align-items-center">
                                <span className="text-muted text-decoration-line-through small">
                                  Was: ${r.oldSavings}/mo
                                </span>
                                <span>→</span>
                                <span
                                  className="fw-bold"
                                  style={{ color: r.savingsDelta > 0 ? "#198754" : "#dc3545" }}
                                >
                                  Now: ${r.newSavings}/mo
                                </span>
                              </div>
                            </div>
                            <div className="text-danger fw-semibold small mt-2">Action: {r.action}</div>
                            <p className="text-muted small mb-0 mt-1">{r.reason}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Removed recommendations */}
                {diff.removedRecs.length > 0 && (
                  <div className="mb-4">
                    <h6 className="text-danger fw-bold mb-3">🚫 No Longer Applicable</h6>
                    <div className="row g-3">
                      {diff.removedRecs.map((r, i) => (
                        <div key={i} className="col-12">
                          <div className="p-3 rounded-3 border" style={{ background: "#fff5f5", borderColor: "#fca5a5", opacity: 0.8 }}>
                            <div className="d-flex justify-content-between align-items-start flex-wrap gap-2">
                              <strong className="text-secondary">{r.tool}</strong>
                              <span className="badge bg-secondary fs-6 px-3 py-2 rounded-pill">
                                Resolved (was ${r.savings}/mo)
                              </span>
                            </div>
                            <div className="text-muted small mt-2">Previously: {r.action}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Unchanged */}
                {diff.unchangedRecs.length > 0 && (
                  <div>
                    <h6 className="text-muted fw-bold mb-3">— Unchanged</h6>
                    <div className="row g-3">
                      {diff.unchangedRecs.map((r, i) => (
                        <div key={i} className="col-12">
                          <div className="p-3 rounded-3 border bg-light">
                            <div className="d-flex justify-content-between align-items-start flex-wrap gap-2">
                              <strong className="text-primary">{r.tool}</strong>
                              <span className="badge bg-light text-dark border fs-6 px-3 py-2 rounded-pill">
                                Save ${r.savings}/mo
                              </span>
                            </div>
                            <div className="text-danger fw-semibold small mt-2">Action: {r.action}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {diff.addedRecs.length === 0 && diff.removedRecs.length === 0 &&
                  diff.changedRecs.length === 0 && diff.unchangedRecs.length === 0 && (
                  <div className="alert alert-info mb-0">
                    No specific tool recommendations found for this stack configuration.
                  </div>
                )}
              </div>
            </div>

            {/* ── 4. SIDE-BY-SIDE TOOL TABLE ── */}
            <div className="col-12">
              <div className="card border-0 shadow-sm rounded-4 p-4">
                <h5 className="fw-bold mb-4" style={{ color: "#0B3C5D" }}>
                  🔧 Tools Audited
                </h5>
                <div className="table-responsive">
                  <table className="table table-hover align-middle">
                    <thead className="table-dark">
                      <tr>
                        <th>Tool</th>
                        <th>Plan</th>
                        <th>Seats</th>
                        <th>Monthly Cost</th>
                        <th>Pricing Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(newAudit.tools || []).map((tool, i) => {
                        const { getPricingKey } = (() => {
                          const key = (t, p) =>
                            [t, p].map(s => (s || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "")).join("_");
                          return { getPricingKey: key };
                        })();
                        const key = getPricingKey(tool.tool, tool.plan);
                        const change = diff.pricingChanges[key];
                        return (
                          <tr key={i}>
                            <td className="fw-semibold">{tool.tool}</td>
                            <td>{tool.plan || "—"}</td>
                            <td>{tool.seats}</td>
                            <td>${tool.totalCost ?? (tool.cost * tool.seats)}</td>
                            <td>
                              {change ? (
                                <span className="badge rounded-pill" style={{
                                  background: change.difference > 0 ? "#dc3545" : "#198754",
                                  fontSize: "0.8rem", padding: "6px 12px"
                                }}>
                                  ${change.oldPrice} → ${change.newPrice}
                                  {change.difference > 0 ? " ↑" : " ↓"}
                                </span>
                              ) : (
                                <span className="badge bg-light text-muted border rounded-pill" style={{ fontSize: "0.8rem", padding: "6px 12px" }}>
                                  Unchanged
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* ── 5. CTA FOOTER ── */}
            <div className="col-12">
              <div className="d-flex gap-3 flex-wrap">
                <button
                  className="btn btn-outline-primary fw-bold"
                  onClick={() => { setResult(null); setError(""); }}
                >
                  🔄 Re-run Again
                </button>
                <Link to="/history" className="btn btn-outline-secondary fw-bold">
                  📋 Back to History
                </Link>
                <Link to="/" className="btn btn-primary fw-bold">
                  ➕ New Audit
                </Link>
              </div>
              <small className="text-muted mt-3 d-block">
                A new audit record has been saved to your history. Original audit #{String(id).slice(-6)} is preserved.
              </small>
            </div>

          </div>
        </>
      )}
    </div>
  );
};

export default ReAudit;
