import React, { useState, useEffect } from "react";
import { HighRefundAlert } from "../types";
import { getSheetValues, updateSheetRange } from "../services/googleService";
import UserManagement from "./UserManagement";
import InboundSavesPanel from "./InboundSavesPanel";
import RosterBoard from "./RosterBoard";
import ApprovalEmailForm from "./ApprovalEmailForm";

interface AdminDashboardProps {
  token: string;
  supervisorName: string;
  supervisorEmail: string;
  onAlert: (msg: string, type: "success" | "error" | "info") => void;
}

export default function AdminDashboard({ token, supervisorName, supervisorEmail, onAlert }: AdminDashboardProps) {
  const [adminTab, setAdminTab] = useState<"monitor" | "emails" | "saves" | "floor" | "users">("monitor");
  const [loadingAlerts, setLoadingAlerts] = useState(false);
  const [alerts, setAlerts] = useState<HighRefundAlert[]>([]);
  const [processingIdx, setProcessingIdx] = useState<number | null>(null);
  const [reviewNotes, setReviewNotes] = useState<string>("");

  const ESCALATION_SPREADSHEET_ID = "1BMrFqjehyon1-mDZe5hFZHSXdK6qnlRzkGu8Ecvr3pI";

  const fetchAlertsFromSheet = async (showLoading = true) => {
    if (showLoading) setLoadingAlerts(true);
    try {
      // Fetch headers and rows from ADMIN_LOGS sheet
      // Schema: ["ActionType", "Notes", "RepName", "DetailsCode", "Status", "Amount", "OrdersCount", "ReviewNotes", "Timestamp"]
      const data = await getSheetValues(ESCALATION_SPREADSHEET_ID, "ADMIN_LOGS!A1:I300", token);
      if (!data || data.length < 2) {
        setAlerts([]);
        return;
      }

      const parsed: HighRefundAlert[] = [];
      for (let i = 1; i < data.length; i++) {
        if (data[i][0] === "HIGH_REFUND") {
          parsed.push({
            id: String(i + 1), // Store rows index for direct updating
            repName: String(data[i][2] || "N/A"),
            amount: String(data[i][5] || "$0.00"),
            time: String(data[i][8] || "N/A"),
            message: String(data[i][3] || ""),
            status: String(data[i][4] || "Pending Review"),
            reviewedBy: "",
            reviewDate: "",
            notes: String(data[i][7] || "")
          });
        }
      }

      // Show newest first on top of list
      setAlerts(parsed.reverse());
    } catch (err: any) {
      console.error(err);
    } finally {
      if (showLoading) setLoadingAlerts(false);
    }
  };

  useEffect(() => {
    fetchAlertsFromSheet();
  }, [token]);

  // Automated scheduling polling: monitors high refund actions and updates sheet metrics every 5 seconds
  useEffect(() => {
    const poll = setInterval(() => {
      fetchAlertsFromSheet(false);
    }, 5000); // 5s interval

    return () => clearInterval(poll);
  }, [token]);

  const handleReviewAction = async (alertItem: HighRefundAlert, index: number, action: "Approved" | "Declined") => {
    setProcessingIdx(index);
    try {
      const rowIdx = alertItem.id;
      // Index 4 -> Column E is "Status"
      // Index 7 -> Column H is "ReviewNotes"
      await updateSheetRange(ESCALATION_SPREADSHEET_ID, `ADMIN_LOGS!E${rowIdx}`, [[action]], token);
      await updateSheetRange(ESCALATION_SPREADSHEET_ID, `ADMIN_LOGS!H${rowIdx}`, [[reviewNotes || "Reviewed and authorized"]], token);

      // Trigger chat escalation notification detailing reviews results
      const resText = `📢 *REFUND CASE REVIEWED* 📢\n\n*Amount:* ${alertItem.amount}\n*Rep:* ${alertItem.repName}\n*Decision:* ${action === "Approved" ? "✅ APPROVED" : "❌ DECLINED"}\n*Manager:* ${supervisorName}\n*Notes:* ${reviewNotes || "Reviewed and authenticated."}`;
      await fetch("/api/supervisor-webhooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: resText })
      }).catch(err => console.error("Escalation review post error:", err));

      onAlert(`High refund reviewed successfully: ${action}!`, "success");
      setReviewNotes("");
      fetchAlertsFromSheet(false);
    } catch (err: any) {
      onAlert("Review assignment failed: " + err.message, "error");
    } finally {
      setProcessingIdx(null);
    }
  };

  return (
    <div className="bg-slate-50 dark:bg-slate-950 min-h-screen p-4 md:p-6 font-sans">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Supervisor Profile banner */}
        <div className="bg-gradient-to-r from-indigo-900 to-indigo-950 text-white rounded-3xl p-6 shadow-xl flex flex-col md:flex-row justify-between items-center gap-4 relative overflow-hidden">
          <div className="z-10 text-center md:text-left">
            <span className="bg-indigo-500/30 text-indigo-300 border border-indigo-500 text-[10px] tracking-widest font-bold px-3 py-1 rounded-full uppercase">
              <i className="fas fa-crown" /> Corporate Administrator Privilege
            </span>
            <h2 className="text-2xl font-black font-display tracking-tight mt-3">
              Good day, Supervisor {supervisorName}
            </h2>
            <p className="text-xs text-indigo-200 mt-1">{supervisorEmail}</p>
          </div>
          <div className="flex gap-2 z-10">
            <button
              onClick={() => setAdminTab("monitor")}
              className={`p-3.5 px-5 rounded-2xl text-xs font-bold transition-all flex items-center gap-2 ${adminTab === "monitor" ? "bg-white text-indigo-950 shadow" : "bg-white/10 text-white hover:bg-white/20"}`}
            >
              <i className="fas fa-shield-alt" /> High Value Escapes
            </button>
            <button
              onClick={() => setAdminTab("emails")}
              className={`p-3.5 px-5 rounded-2xl text-xs font-bold transition-all flex items-center gap-2 ${adminTab === "emails" ? "bg-white text-indigo-950 shadow" : "bg-white/10 text-white hover:bg-white/20"}`}
            >
              <i className="fas fa-envelope-open-text" /> Ops Email Composers
            </button>
          </div>
        </div>

        {/* Global Nav Menu tabs for general corporate databases */}
        <div className="flex flex-wrap gap-2 border-b border-gray-250 dark:border-slate-800 pb-2">
          {["monitor", "emails", "saves", "floor", "users"].map((tab: any) => {
            const labels = {
              monitor: "🎯 Escalated refunds log",
              emails: "📧 Ops email composers",
              saves: "📊 Inbound saves report",
              floor: "🏢 Floor support schedules",
              users: "👥 Representatives register"
            };
            return (
              <button
                key={tab}
                onClick={() => setAdminTab(tab)}
                className={`py-2 px-4 rounded-xl text-xs font-bold capitalize transition-all ${adminTab === tab ? "bg-indigo-600 text-white shadow" : "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-900 border border-transparent"}`}
              >
                {labels[tab as keyof typeof labels]}
              </button>
            );
          })}
        </div>

        {/* TAB 1: HIGH REFUND MONITOR LIST PANEL */}
        {adminTab === "monitor" && (
          <div className="bg-white dark:bg-slate-900 border-2 border-indigo-600 p-6 rounded-3xl shadow-lg space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <h3 className="text-xl font-black font-display text-indigo-600 flex items-center gap-1.5">
                  <i className="fas fa-satellite-dish" /> Interactive High Value Monitor
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Checks and validates refund logs exceeding standard thresholds ($500). Auto-polls sheets updates every 5 seconds.
                </p>
              </div>
              <button
                onClick={() => fetchAlertsFromSheet()}
                className="bg-indigo-50 dark:bg-slate-800 hover:bg-indigo-100 text-indigo-600 dark:text-indigo-400 font-bold text-xs py-2 px-4 rounded-xl border border-indigo-200 dark:border-slate-700"
              >
                <i className="fas fa-sync" /> Refresh Database logs
              </button>
            </div>

            {loadingAlerts && alerts.length === 0 ? (
              <div className="text-center py-20">
                <div className="animate-spin inline-block w-8 h-8 border-4 border-slate-250 border-t-indigo-600 rounded-full" />
                <p className="text-xs text-slate-400 mt-2 font-bold uppercase">Downloading audits log files...</p>
              </div>
            ) : alerts.length === 0 ? (
              <div className="border border-dashed border-gray-300 dark:border-slate-850 rounded-2xl p-16 text-center text-gray-500 bg-gray-50/50 dark:bg-slate-950">
                <i className="fas fa-check-double text-4xl text-gray-300 mb-3" />
                <p className="font-bold text-sm">Perfect Score! No pending flags above standards.</p>
                <p className="text-xs text-gray-400 mt-1">Transactions completed cleanly in lower limits.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {alerts.map((alertItem, idx) => {
                  const isPending = alertItem.status.toLowerCase().includes("pending");
                  const isApproved = alertItem.status.toLowerCase().includes("approved");

                  return (
                    <div
                      key={alertItem.id}
                      className={`border-2 rounded-2xl overflow-hidden transition-all text-left ${isApproved ? "border-green-500 bg-green-50/10" : isPending ? "border-amber-500 bg-amber-50/10 animate-pulse-subtle" : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-905"}`}
                    >
                      <div className="bg-slate-100 dark:bg-slate-950 p-4 border-b border-slate-200 dark:border-slate-850 flex flex-col sm:flex-row justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <strong className="text-red-550 dark:text-red-400 text-lg font-black">{alertItem.amount}</strong>
                          <span className="text-xs font-semibold bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-400 p-1 px-3 rounded-md">
                            By {alertItem.repName}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-slate-400 text-[10px] uppercase font-bold">{alertItem.time}</span>
                          <span className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${isApproved ? "bg-green-100 text-green-800" : isPending ? "bg-amber-100 text-amber-800" : "bg-red-100 text-red-800"}`}>
                            {alertItem.status}
                          </span>
                        </div>
                      </div>

                      <div className="p-5 space-y-4">
                        <textarea
                          readOnly
                          value={alertItem.message}
                          className="w-full bg-slate-950 text-green-400 font-mono text-xs p-4 rounded-xl h-24 border border-slate-800 resize-none focus:outline-none"
                        />

                        {alertItem.notes && (
                          <div className="text-xs bg-slate-100 dark:bg-slate-850 p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 font-semibold italic">
                            📌 Evaluation Notes: "{alertItem.notes}"
                          </div>
                        )}

                        {isPending && (
                          <div className="flex flex-col gap-4 border-t pt-4 border-slate-200 dark:border-slate-800">
                            <div className="flex flex-col gap-1">
                              <label className="text-[10px] uppercase font-bold text-slate-400">Review Appraisal Notes:</label>
                              <input
                                type="text"
                                value={reviewNotes}
                                onChange={e => setReviewNotes(e.target.value)}
                                placeholder="Add supervisor resolution comments..."
                                className="p-3 border-2 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 rounded-xl text-sm text-slate-900 dark:text-white"
                              />
                            </div>
                            <div className="flex gap-2 justify-end">
                              <button
                                disabled={processingIdx !== null}
                                onClick={() => handleReviewAction(alertItem, idx, "Declined")}
                                className="bg-red-650 hover:bg-red-705 text-white font-bold py-2 px-5 rounded-lg text-xs"
                              >
                                {processingIdx === idx ? "Processing..." : "Decline Refund"}
                              </button>
                              <button
                                disabled={processingIdx !== null}
                                onClick={() => handleReviewAction(alertItem, idx, "Approved")}
                                className="bg-green-600 hover:bg-green-700 text-white font-bold py-2 px-6 rounded-lg text-xs"
                              >
                                {processingIdx === idx ? "Processing..." : "Approve Refund"}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: EMAILS COMPOSER */}
        {adminTab === "emails" && (
          <ApprovalEmailForm token={token} senderEmail={supervisorEmail} onAlert={onAlert} />
        )}

        {/* TAB 3: INBOUND SAVES GRAPH AND METRICS */}
        {adminTab === "saves" && <InboundSavesPanel token={token} onAlert={onAlert} />}

        {/* TAB 4: REVENUE FLOOR RETAIN BOARD SCHEDULES */}
        {adminTab === "floor" && <RosterBoard token={token} onAlert={onAlert} />}

        {/* TAB 5: REPRESENTATIVE USER REGISTER DATABASE */}
        {adminTab === "users" && <UserManagement token={token} onAlert={onAlert} />}
      </div>
    </div>
  );
}
