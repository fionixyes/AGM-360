import React, { useState, useEffect } from "react";
import { HighRefundAlert } from "../types";
import { getSheetValues, updateSheetRange, getSupervisorsDetailed, ensureSheetAndHeaders } from "../services/googleService";
import { logout } from "../services/firebaseAuth";
import UserManagement from "./UserManagement";
import InboundSavesPanel from "./InboundSavesPanel";
import RosterBoard from "./RosterBoard";
import ApprovalEmailForm from "./ApprovalEmailForm";
import HRToolsDashboard from "./HRToolsDashboard";
import SupervisorsManagement from "./SupervisorsManagement";
import QCDisputeCenter from "./QCDisputeCenter";
import { getAnnouncements, saveAnnouncements, AnnouncementMessage, getGloballyControlledSpeed, saveGloballyControlledSpeed } from "./ScrollingAnnouncements";
import { translations, Language } from "../utils/translations";

interface AdminDashboardProps {
  token: string;
  supervisorName: string;
  supervisorEmail: string;
  onAlert: (msg: string, type: "success" | "error" | "info") => void;
  lang?: Language;
}

export default function AdminDashboard({ token, supervisorName, supervisorEmail, onAlert, lang = "en" }: AdminDashboardProps) {
  const isOwner = (supervisorEmail || "").toLowerCase().trim() === "yenesome.samuel@agmarketingflorida.com";
  const [adminTab, setAdminTab] = useState<"monitor" | "emails" | "saves" | "floor" | "users" | "messages" | "hrTools" | "admins" | "exceptionForm" | "qcDisputes">("monitor");

  const [isQCSupervisor, setIsQCSupervisor] = useState<boolean>(false);
  const [canAccessPayslip, setCanAccessPayslip] = useState<boolean>(false);

  const loadPermissions = () => {
    if (!token || !supervisorEmail) return;
    const isOwnerEmail = supervisorEmail.toLowerCase().trim() === "yenesome.samuel@agmarketingflorida.com";

    getSupervisorsDetailed(token)
      .then((sups) => {
        const match = sups.find(s => s.email.toLowerCase().trim() === supervisorEmail.toLowerCase().trim());
        if (match) {
          setIsQCSupervisor(!!match.isQCSupervisor);
          setCanAccessPayslip(!!match.canAccessPayslip);
        } else {
          setIsQCSupervisor(isOwnerEmail);
          setCanAccessPayslip(isOwnerEmail);
        }
      })
      .catch((err) => {
        console.error("Failed to load detailed supervisor permissions:", err);
        setIsQCSupervisor(isOwnerEmail);
        setCanAccessPayslip(isOwnerEmail);
      });
  };

  useEffect(() => {
    loadPermissions();

    const handlePermsUpdated = () => {
      loadPermissions();
    };

    window.addEventListener("agm_permissions_updated", handlePermsUpdated);
    return () => {
      window.removeEventListener("agm_permissions_updated", handlePermsUpdated);
    };
  }, [token, supervisorEmail]);

  const isOnlyQCSup = isQCSupervisor && !canAccessPayslip && !isOwner;

  useEffect(() => {
    if (isOnlyQCSup && adminTab !== "qcDisputes") {
      setAdminTab("qcDisputes");
    } else if (!isOwner && adminTab === "admins") {
      setAdminTab("monitor");
    }
  }, [isOnlyQCSup, isOwner, adminTab]);
  const [loadingAlerts, setLoadingAlerts] = useState(false);
  const [alerts, setAlerts] = useState<HighRefundAlert[]>([]);
  const [processingIdx, setProcessingIdx] = useState<number | null>(null);
  const [reviewNotes, setReviewNotes] = useState<string>("");

  // Scrolling Announcements states
  const [announcements, setAnnouncements] = useState<AnnouncementMessage[]>([]);
  const [newMsgText, setNewMsgText] = useState("");
  const [newMsgSeverity, setNewMsgSeverity] = useState<"info" | "warning" | "success" | "danger">("info");
  const [newMsgActive, setNewMsgActive] = useState(true);
  const [speedLevel, setSpeedLevel] = useState<number>(0.5);

  useEffect(() => {
    setAnnouncements(getAnnouncements());
  }, [adminTab]);

  useEffect(() => {
    const handleSpeedChanged = () => {
      setSpeedLevel(0.5);
    };
    window.addEventListener("agm_broadcaster_speed_changed", handleSpeedChanged);
    return () => {
      window.removeEventListener("agm_broadcaster_speed_changed", handleSpeedChanged);
    };
  }, []);

  const handleSpeedLevelChange = (level: number) => {
    onAlert("Announcements scrolling speed is locked to x0.5 for perfect readability.", "info");
  };

  const handleAddMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMsgText.trim()) return;
    const newMsg: AnnouncementMessage = {
      id: Date.now().toString(),
      text: newMsgText.trim(),
      severity: newMsgSeverity,
      active: newMsgActive
    };
    const updated = [...announcements, newMsg];
    setAnnouncements(updated);
    saveAnnouncements(updated);
    setNewMsgText("");
    onAlert("New broadcasting message added and saved successfully!", "success");
  };

  const handleToggleActive = (id: string) => {
    const updated = announcements.map(m => m.id === id ? { ...m, active: !m.active } : m);
    setAnnouncements(updated);
    saveAnnouncements(updated);
    onAlert("Message status updated.", "info");
  };

  const handleSeverityChange = (id: string, severity: "info" | "warning" | "success" | "danger") => {
    const updated = announcements.map(m => m.id === id ? { ...m, severity } : m);
    setAnnouncements(updated);
    saveAnnouncements(updated);
  };

  const handleTextChange = (id: string, index: number, text: string) => {
    const updated = [...announcements];
    updated[index] = { ...updated[index], text };
    setAnnouncements(updated);
    // Debounced or direct save
    saveAnnouncements(updated);
  };

  const handleDeleteMessage = (id: string) => {
    const updated = announcements.filter(m => m.id !== id);
    setAnnouncements(updated);
    saveAnnouncements(updated);
    onAlert("Announcements updated (message deleted).", "info");
  };

  const ESCALATION_SPREADSHEET_ID = "1BMrFqjehyon1-mDZe5hFZHSXdK6qnlRzkGu8Ecvr3pI";

  const fetchAlertsFromSheet = async (showLoading = true) => {
    if (!token) return;
    if (showLoading) setLoadingAlerts(true);
    try {
      // Ensure headers and tab exist before fetching from ADMIN_LOGS sheet
      await ensureSheetAndHeaders(
        ESCALATION_SPREADSHEET_ID,
        "ADMIN_LOGS",
        ["Timestamp", "Type", "Action", "User", "Details", "Status", "Amount", "OrderCount", "Notes", "ID"],
        token
      );
      const data = await getSheetValues(ESCALATION_SPREADSHEET_ID, "ADMIN_LOGS!A1:I300", token);
      if (!data) return; // If fetch failed or token expired, keep existing state
      if (data.length < 2) {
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
      const errMsg = String(err?.message || err);
      if (!errMsg.includes("401") && !errMsg.includes("UNAUTHENTICATED")) {
        console.error("Error fetching ADMIN_LOGS alerts:", err);
      }
    } finally {
      if (showLoading) setLoadingAlerts(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
    } catch (e) {
      console.error("Logout error:", e);
    }
    window.location.reload();
  };

  useEffect(() => {
    if (token) {
      fetchAlertsFromSheet();
    }
  }, [token]);

  // Automated scheduling polling: monitors high refund actions and updates sheet metrics every 60 seconds when authenticated
  useEffect(() => {
    if (!token) return;
    const poll = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      fetchAlertsFromSheet(false);
    }, 60000); // 60s interval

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
        {/* Supervisor Panel Header & Module Navigation */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm space-y-4">
          <div className="flex flex-col items-center justify-center text-center border-b border-slate-100 dark:border-slate-800 pb-3">
            <h2 className="text-xl font-black text-slate-900 dark:text-white flex items-center justify-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-500 animate-pulse" />
              Supervisor Command Center
            </h2>
            <p className="text-xs md:text-sm text-slate-500 dark:text-slate-400 font-medium mt-0.5">
              Manage escalations, HR audits, agent whitelists, rosters, and operational tools.
            </p>
          </div>

          {/* Supervisor Action Tabs */}
          <div className="flex flex-wrap items-center gap-2">
          {(() => {
            const isOwner = supervisorEmail.toLowerCase().trim() === "yenesome.samuel@agmarketingflorida.com";
            const tabsList = ["monitor", "emails", "hrTools", "saves", "floor", "users", "messages", "exceptionForm", "qcDisputes", "admins"];
            const labels: Record<string, string> = {
              monitor: translations[lang].escalated_refunds,
              emails: translations[lang].ops_emails,
              hrTools: translations[lang].hr_audits,
              saves: translations[lang].inbound_saves,
              floor: translations[lang].floor_support,
              users: translations[lang].reps_register,
              messages: translations[lang].scrolling_banner,
              exceptionForm: translations[lang].exception_form,
              qcDisputes: translations[lang].qc_dispute_center || "⚖️ QC Call Evaluation Dispute Center",
              admins: translations[lang].admin_registry
            };

            const filteredTabs = tabsList.filter((tab) => {
              if (isOnlyQCSup) {
                return tab === "qcDisputes";
              }
              if (!isOwner && tab === "admins") return false;
              return true;
            });

            return filteredTabs.map((tab) => (
              <button
                key={tab}
                onClick={() => setAdminTab(tab as any)}
                className={`py-2 px-4 rounded-xl text-xs font-bold capitalize transition-all cursor-pointer ${
                  adminTab === tab
                    ? tab === "admins"
                      ? "bg-rose-600 text-white shadow-md scale-102"
                      : "bg-blue-600 text-white shadow-md scale-102"
                    : "text-slate-600 dark:text-slate-400 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800"
                }`}
              >
                {labels[tab]}
              </button>
            ));
          })()}
          </div>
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

        {/* TAB 2.5: HR TOOLS ACTIONS AND AUDITS */}
        {adminTab === "hrTools" && (
          <HRToolsDashboard
            token={token}
            supervisorName={supervisorName}
            supervisorEmail={supervisorEmail}
            onAlert={onAlert}
            lang={lang}
            canAccessPayslip={canAccessPayslip}
          />
        )}

        {/* TAB 3: INBOUND SAVES GRAPH AND METRICS */}
        {adminTab === "saves" && <InboundSavesPanel token={token} onAlert={onAlert} />}

        {/* TAB 4: REVENUE FLOOR RETAIN BOARD SCHEDULES */}
        {adminTab === "floor" && <RosterBoard token={token} onAlert={onAlert} />}

        {/* TAB 5: REPRESENTATIVE USER REGISTER DATABASE */}
        {adminTab === "users" && <UserManagement token={token} onAlert={onAlert} />}

        {/* TAB 5.5: AG MARKETING EXCEPTION FORM EMBEDDED DASHBOARD */}
        {adminTab === "exceptionForm" && (
          <div id="exception-form-embedded-panel" className="bg-white dark:bg-slate-900 border-2 border-indigo-500 rounded-3xl p-6 shadow-xl w-full mx-auto font-sans flex flex-col gap-6 animate-fadeIn">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center border-b dark:border-slate-800 pb-4 gap-4">
              <div>
                <h3 className="text-xl font-bold text-slate-850 dark:text-slate-150 flex items-center gap-2">
                  <i className="fas fa-clipboard-list text-indigo-505 animate-pulse" /> AG Marketing Exception Form Dashboard
                </h3>
                <p className="text-xs text-slate-400 mt-0.5 font-bold">
                  Submit and manage corporate operational exceptions and tracker reports directly from the supervisor workspace.
                </p>
              </div>
            </div>

            {/* Info section with external link fallback */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-slate-50 dark:bg-slate-950 p-4 rounded-2xl border border-slate-150 dark:border-slate-850 gap-4">
              <div>
                <h4 className="text-sm font-extrabold text-slate-800 dark:text-slate-200">
                  AG Marketing Exception Google Form
                </h4>
                <p className="text-xs text-slate-400 mt-1">
                  If the form does not display correctly below, use the quick-access button to open the form in a new tab.
                </p>
              </div>
              <a
                href="https://docs.google.com/forms/d/e/1FAIpQLSfazqLUej2B7DBs_X3QkRjrC_X-OKayCDXBq7mt3292q6x8gQ/viewform"
                target="_blank"
                rel="noreferrer"
                className="bg-indigo-50 dark:bg-slate-900 hover:bg-indigo-100 dark:hover:bg-slate-800 text-indigo-600 dark:text-indigo-400 font-extrabold text-xs px-4 py-2.5 rounded-xl border border-indigo-150 dark:border-slate-800 flex items-center gap-1.5 self-stretch sm:self-auto justify-center cursor-pointer transition-all"
              >
                <i className="fas fa-external-link-alt text-[10px]" /> Open in New Tab
              </a>
            </div>

            {/* Embedded Frame Panel Container */}
            <div className="w-full bg-slate-50 dark:bg-slate-950 border-2 border-indigo-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-inner relative flex justify-center items-center min-h-[500px]">
              <iframe
                src="https://docs.google.com/forms/d/e/1FAIpQLSfazqLUej2B7DBs_X3QkRjrC_X-OKayCDXBq7mt3292q6x8gQ/viewform?embedded=true"
                className="w-full h-[750px] border-none bg-slate-100 dark:bg-slate-900"
                title="AG Marketing Exception Form"
              />
            </div>
          </div>
        )}

        {/* TAB 6: SCROLLING BANNER BROADCAST MESSAGES EDITOR */}
        {adminTab === "messages" && (
          <div className="bg-white dark:bg-slate-900 border-2 border-indigo-600 p-6 rounded-3xl shadow-lg space-y-8">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b dark:border-slate-800 pb-4">
              <div>
                <h3 className="text-xl font-black font-display text-indigo-600 flex items-center gap-1.5 animate-fadeIn">
                  <i className="fas fa-bullhorn text-indigo-505" /> Scrolling Broadcast Announcements Editor
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Design and broadcast running text announcements at the very top of the workspace suite. Support inline editing, active states, and custom alert levels.
                </p>
              </div>
            </div>

            {/* Speed Level Gauge Section */}
            <div className="p-5 bg-indigo-50/50 dark:bg-slate-950/40 rounded-2xl border border-indigo-100 dark:border-indigo-950/60 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <i className="fas fa-tachometer-alt text-amber-500 animate-pulse" /> Global Scrolling Speed Governor
                </h4>
                <p className="text-[11px] text-slate-450 leading-relaxed max-w-xl">
                  Adjust the speed rate of the running banner at the top of the application for everyone. Level 1 is the slowest and Level 6 is the fastest.
                </p>
              </div>
              
              <div className="flex items-center gap-4 bg-white dark:bg-slate-900 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs self-stretch md:self-auto justify-between md:justify-start">
                <span className="text-xs font-black uppercase tracking-wider text-slate-450 shrink-0">
                  Speed Gauge:
                </span>
                <div className="flex gap-1.5 items-end h-5 select-none" title="Configure global announcements scrolling speed">
                  {[1, 2, 3, 4, 5, 6].map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => handleSpeedLevelChange(lvl)}
                      className={`w-4 rounded-xs transition-colors cursor-pointer ${
                        lvl <= speedLevel
                          ? "bg-amber-400 hover:bg-amber-300 shadow-xs"
                          : "bg-slate-250 dark:bg-slate-800 hover:bg-slate-350"
                      }`}
                      style={{ height: `${(lvl * 100) / 6}%` }}
                      title={`Set global speed level ${lvl} of 6`}
                    />
                  ))}
                </div>
                <span className="font-mono text-xs font-black bg-slate-100 dark:bg-slate-950 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 min-w-[28px] text-center">
                  {speedLevel}x
                </span>
              </div>
            </div>

            {/* Part 1: Add New Message form */}
            <form onSubmit={handleAddMessage} className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 p-5 rounded-2xl space-y-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <i className="fas fa-plus-circle text-indigo-500" /> Create Broadcast Message Alert
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2 flex flex-col gap-1">
                  <label className="text-[10px] font-bold uppercase text-slate-400">Message Content:</label>
                  <input
                    type="text"
                    required
                    value={newMsgText}
                    onChange={e => setNewMsgText(e.target.value)}
                    placeholder="e.g. System maintenance scheduled for 10 PM. Please save recent calculations."
                    className="p-3 border-2 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold uppercase text-slate-400">Alert Priority Level:</label>
                  <select
                    value={newMsgSeverity}
                    onChange={e => setNewMsgSeverity(e.target.value as any)}
                    className="p-3 border-2 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl text-sm focus:border-indigo-500 focus:outline-none font-bold"
                  >
                    <option value="info">🔵 Info / Standard</option>
                    <option value="success">🟢 Success / Milestone</option>
                    <option value="warning">🟡 Warning / Action Required</option>
                    <option value="danger">🔴 Danger / Critical Alert</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-between items-center pt-2">
                <label className="flex items-center gap-2 cursor-pointer text-xs select-none">
                  <input
                    type="checkbox"
                    checked={newMsgActive}
                    onChange={e => setNewMsgActive(e.target.checked)}
                    className="rounded border-slate-350 text-indigo-600 focus:ring-indigo-500 w-4 h-4 cursor-pointer"
                  />
                  <span className="font-bold text-slate-600 dark:text-slate-305">Activate Broadcast Immediately</span>
                </label>
                <button
                  type="submit"
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs py-3 px-6 rounded-xl shadow-md cursor-pointer transition-all flex items-center gap-2"
                >
                  <i className="fas fa-plus" /> Save & Launch Broadcast
                </button>
              </div>
            </form>

            {/* Part 2: Edit Existing Message list */}
            <div className="space-y-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-450">
                Active Broadcast Pool ({announcements.length} Alert Messages)
              </h4>

              {announcements.length === 0 ? (
                <div className="border border-dashed border-gray-300 dark:border-slate-850 p-10 text-center rounded-2xl bg-gray-50 dark:bg-slate-950/40 text-slate-400">
                  <i className="fas fa-volume-mute text-2xl mb-2" />
                  <p className="text-xs font-bold">No announcements created yet. Populate using form above.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {announcements.map((item, idx) => {
                    const sevColor = 
                      item.severity === "success" ? "border-green-500 bg-green-50/5 text-green-700" :
                      item.severity === "warning" ? "border-yellow-500 bg-amber-50/5 text-amber-700" :
                      item.severity === "danger" ? "border-red-500 bg-red-50/5 text-red-700" : "border-blue-500 bg-blue-50/5 text-blue-700";

                    return (
                      <div 
                        key={item.id} 
                        className={`flex flex-col md:flex-row gap-4 p-4 border rounded-2xl items-stretch ${sevColor} ${item.active ? "opacity-100" : "opacity-60 grayscale"}`}
                      >
                        {/* Message content */}
                        <div className="flex-1 flex flex-col gap-1.5">
                          <label className="text-[9px] uppercase font-bold text-slate-400">Live Banner Alert Text:</label>
                          <textarea
                            value={item.text}
                            onChange={e => handleTextChange(item.id, idx, e.target.value)}
                            className="p-2 w-full text-xs font-semibold bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500 resize-y h-16 min-h-12"
                            placeholder="Announcing message content text..."
                          />
                        </div>

                        {/* Priority level */}
                        <div className="flex flex-col gap-1.5 md:w-48">
                          <label className="text-[9px] uppercase font-bold text-slate-400">Priority Color Tag:</label>
                          <select
                            value={item.severity}
                            onChange={e => handleSeverityChange(item.id, e.target.value as any)}
                            className="p-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 rounded-lg text-xs font-bold text-slate-705 dark:text-slate-200 focus:outline-none"
                          >
                            <option value="info">🔵 Info / Standard</option>
                            <option value="success">🟢 Success / Milestone</option>
                            <option value="warning">🟡 Warning / Action</option>
                            <option value="danger">🔴 Danger / Critical</option>
                          </select>
                        </div>

                        {/* Actions Control */}
                        <div className="flex md:flex-col justify-between items-center md:justify-center gap-2 md:w-36 pt-2 md:pt-0">
                          <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-bold select-none text-slate-600 dark:text-slate-400">
                            <input
                              type="checkbox"
                              checked={item.active}
                              onChange={() => handleToggleActive(item.id)}
                              className="rounded border-slate-350 text-indigo-600 w-3.5 h-3.5 cursor-pointer"
                            />
                            <span>{item.active ? "Active" : "Paused"}</span>
                          </label>

                          <button
                            type="button"
                            onClick={() => handleDeleteMessage(item.id)}
                            className="bg-red-50 hover:bg-red-100 text-red-650 hover:text-red-755 border border-red-200 dark:border-red-950/40 p-2 px-4 rounded-xl text-xs font-bold cursor-pointer transition-all flex items-center justify-center gap-1 leading-none"
                          >
                            <i className="fas fa-trash text-[10px]" /> Remove Message
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
        {/* TAB 8: ADMIN ACCESS CONTROL PANEL */}
        {adminTab === "admins" && isOwner && (
          <SupervisorsManagement token={token} onAlert={onAlert} />
        )}

        {/* TAB 9: CALL QC EVALUATION DISPUTE CENTER */}
        {adminTab === "qcDisputes" && (
          <QCDisputeCenter
            token={token}
            supervisorName={supervisorName}
            supervisorEmail={supervisorEmail}
            onAlert={onAlert}
            lang={lang}
          />
        )}
      </div>
    </div>
  );
}
