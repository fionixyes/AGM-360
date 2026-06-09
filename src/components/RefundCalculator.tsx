import React, { useState, useEffect } from "react";
import { CalcRow } from "../types";
import { appendSheetRow, logAdminAction } from "../services/googleService";
import { saveRecentCalculation } from "./RecentCalculationsDrawer";

interface RefundCalculatorProps {
  token: string;
  reps: { name: string; email: string }[];
  currentRepName: string;
  onAlert: (msg: string, type: "success" | "error" | "info") => void;
  loadedRefund?: any;
  onClearLoadedRefund?: () => void;
}

const PAC_VALID_TRIAL_FEES = [3.49, 3.99, 7.95];

export default function RefundCalculator({
  token,
  reps,
  currentRepName,
  onAlert,
  loadedRefund,
  onClearLoadedRefund
}: RefundCalculatorProps) {
  const [accountType, setAccountType] = useState<"CC" | "PAC">("CC");
  const [repName, setRepName] = useState(currentRepName || "");
  const [rows, setRows] = useState<CalcRow[]>([
    { id: "1", order: "", amount: "", months: "", trialFee: "", isTrialOnly: false }
  ]);
  const [showVerifyModal, setShowVerifyModal] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [lastSentMsg, setLastSentMsg] = useState<string | null>(null);

  useEffect(() => {
    if (currentRepName) {
      setRepName(currentRepName);
    }
  }, [currentRepName]);

  // Effect to load calculation details from history drawer
  useEffect(() => {
    if (loadedRefund && loadedRefund.data) {
      if (loadedRefund.data.accountType) {
        setAccountType(loadedRefund.data.accountType);
      }
      if (loadedRefund.data.rows) {
        // Deep copy rows to ensure each row gets a fresh React key
        const copied = loadedRefund.data.rows.map((r: any) => ({
          ...r,
          id: r.id || Date.now().toString() + Math.random().toString()
        }));
        setRows(copied);
      }
      if (onClearLoadedRefund) {
        onClearLoadedRefund();
      }
    }
  }, [loadedRefund, onClearLoadedRefund]);

  const addRow = () => {
    setRows([
      ...rows,
      { id: Date.now().toString(), order: "", amount: "", months: "", trialFee: "", isTrialOnly: false }
    ]);
  };

  const removeRow = (id: string) => {
    if (rows.length === 1) {
      setRows([{ id: "1", order: "", amount: "", months: "", trialFee: "", isTrialOnly: false }]);
    } else {
      setRows(rows.filter(r => r.id !== id));
    }
  };

  const updateRow = (id: string, field: keyof CalcRow, value: any) => {
    setRows(
      rows.map(row => {
        if (row.id === id) {
          const updated = { ...row, [field]: value };
          if (field === "isTrialOnly" && value === true) {
            updated.amount = "";
            updated.months = "";
          }
          return updated;
        }
        return row;
      })
    );
  };

  const formatMoney = (n: number) => `$${n.toFixed(2)}`;

  // Core math calculation
  const calculateRowTotal = (row: CalcRow): number => {
    const trial = parseFloat(row.trialFee) || 0;
    if (row.isTrialOnly) {
      return trial;
    }
    const amt = parseFloat(row.amount) || 0;
    const mos = parseInt(row.months, 10) || 0;
    return amt * mos + trial;
  };

  const grandTotal = rows.reduce((acc, row) => acc + calculateRowTotal(row), 0);

  // Checks validations
  const validateRow = (row: CalcRow) => {
    const isOrderValid = /^\d{5,}$/.test(row.order.trim());
    const trial = parseFloat(row.trialFee) || 0;
    const isTrialFeeValid =
      accountType === "CC" ||
      row.trialFee === "" ||
      PAC_VALID_TRIAL_FEES.some(f => Math.abs(f - trial) < 0.001);

    if (row.isTrialOnly) {
      return isOrderValid && trial > 0 && isTrialFeeValid;
    }
    const amt = parseFloat(row.amount) || 0;
    const mos = parseInt(row.months, 10) || 0;
    return isOrderValid && amt > 0 && mos > 0 && isTrialFeeValid;
  };

  const allRowsValid = rows.every(validateRow) && rows.length > 0;

  // Compile visual description string
  const compileMessageText = () => {
    const lines = rows.map(r => {
      const tot = calculateRowTotal(r);
      const trialVal = parseFloat(r.trialFee) || 0;
      if (r.isTrialOnly) {
        return `${r.order} - ${formatMoney(trialVal)} = ${formatMoney(tot)}`;
      } else if (trialVal > 0) {
        return `${r.order} - ${formatMoney(parseFloat(r.amount) || 0)} - x${r.months} + ${formatMoney(trialVal)} = ${formatMoney(tot)}`;
      } else {
        return `${r.order} - ${formatMoney(parseFloat(r.amount) || 0)} - x${r.months} = ${formatMoney(tot)}`;
      }
    });

    return `*Refund Request from:* ${repName}\n\n${lines.join("\n")}\n\n*Grand Total:* ${formatMoney(grandTotal)}`;
  };

  const handleCopyClipboard = () => {
    if (!allRowsValid) {
      alert("Please fill in all order rows correctly first.");
      return;
    }
    const text = rows
      .map(r => {
        const tot = calculateRowTotal(r);
        return `${r.order} - ${formatMoney(tot)}`;
      })
      .join("\n");
    navigator.clipboard.writeText(text).then(
      () => {
        onAlert("Calculations copied to clipboard!", "success");
        // Save to recent calculations
        const label = `Refund (${accountType}): ${rows.length} order${rows.length > 1 ? "s" : ""} - Total ${formatMoney(grandTotal)}`;
        saveRecentCalculation("refund", label, { accountType, rows });
      },
      () => onAlert("Fallback: copying failed", "error")
    );
  };

  const handlePostToChat = () => {
    if (!repName) {
      onAlert("Please select your name relative to Sheet registry first.", "error");
      return;
    }
    if (!allRowsValid) {
      onAlert("Please correct any highlighted formatting errors before sending.", "error");
      return;
    }
    setShowVerifyModal(true);
  };

  const executeSend = async () => {
    setIsSending(true);
    try {
      const compiledMsg = compileMessageText();
      const sendRes = await fetch("/api/chat-webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: compiledMsg })
      });

      let resData;
      const resText = await sendRes.text();
      try {
        resData = JSON.parse(resText);
      } catch (e) {
        throw new Error(`Server returned unexpected HTML/text response (HTTP ${sendRes.status}): ${resText.substring(0, 120)}...`);
      }

      if (!resData.success) {
        throw new Error(resData.error || "Sending failed");
      }

      // Log the interaction inside ADMIN_LOGS Google Sheet
      const formattedAmount = formatMoney(grandTotal);
      if (grandTotal <= 500) {
        await logAdminAction(
          "REFUND_CALC",
          "Send to Chat",
          repName,
          compiledMsg.substring(0, 1000),
          "Sent",
          formattedAmount,
          rows.length,
          "",
          token
        );
      } else {
        // High refund escalation mechanisms
        await logAdminAction(
          "HIGH_REFUND",
          "High Value Alert",
          repName,
          compiledMsg,
          "Pending Review",
          formattedAmount,
          rows.length,
          "Auto-logged from website calculator",
          token
        );

        // Forward Supervisor notification alerting space channel
        const supAlertText = `⚠️ *ALERT - HIGH REFUND DETECTED* ⚠️\n\n*Amount:* ${formattedAmount}\n*Rep:* ${repName}\n\n*Orders:* ${rows.length}\n\n*Details:*\n${compiledMsg}\n⏱️ ${new Date().toLocaleString()}`;
        await fetch("/api/supervisor-webhook", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: supAlertText })
        }).catch(err => console.error("Supervisor notification error:", err));
      }

      setLastSentMsg(compiledMsg);
      onAlert(`Successfully sent to Google Chat!${grandTotal > 500 ? " 🚨 High value alert dispatched." : ""}`, "success");
      setShowVerifyModal(false);

      // Save to recent calculations list
      const label = `Refund (${accountType}): ${rows.length} order${rows.length > 1 ? "s" : ""} - Total ${formatMoney(grandTotal)}`;
      saveRecentCalculation("refund", label, { accountType, rows });
    } catch (err: any) {
      onAlert("Communication error sending hook: " + err.message, "error");
    } finally {
      setIsSending(false);
    }
  };

  const handleEditResend = () => {
    if (!lastSentMsg) return;
    onAlert("Reloading last sent sequence values to inputs.", "info");
  };

  return (
    <div className="bg-white dark:bg-slate-900 border-2 border-blue-600 rounded-3xl p-6 shadow-xl font-sans">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center border-b-3 border-blue-600 pb-4 mb-6">
        <h2 className="text-2xl font-black font-display text-blue-600 flex items-center gap-2">
          <i className="fas fa-calculator" /> AGM Refund Calculator
        </h2>
        <span className="text-xs font-mono text-gray-500 bg-gray-100 dark:bg-slate-800 px-3 py-1.5 rounded-full">
          CC: Any trial fee | PAC: $3.49, $3.99, $7.95
        </span>
      </div>

      {/* Select Rep Profile */}
      <div className="flex flex-col md:flex-row gap-4 mb-6">
        <div className="flex-1 bg-blue-50 dark:bg-slate-800 border-2 border-blue-600 p-4 rounded-2xl flex items-center gap-4">
          <label className="font-bold text-blue-600 dark:text-blue-400 whitespace-nowrap">Your Profile:</label>
          {reps.length > 0 ? (
            <select
              value={repName}
              onChange={e => setRepName(e.target.value)}
              className="flex-1 p-2 border-2 border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-medium rounded-lg text-slate-900 dark:text-white"
            >
              <option value="">-- Choose Profile --</option>
              {reps.map(rep => (
                <option key={rep.email} value={rep.name}>
                  {rep.name}
                </option>
              ))}
            </select>
          ) : (
            <input
              type="text"
              value={repName}
              onChange={e => setRepName(e.target.value)}
              placeholder="Enter name"
              className="flex-1 p-2 border-2 border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
            />
          )}
        </div>

        {/* Account System */}
        <div className="flex-1 bg-amber-50 dark:bg-slate-800 border-2 border-amber-500 p-4 rounded-2xl flex items-center gap-4">
          <label className="font-bold text-amber-600 dark:text-amber-400 whitespace-nowrap">Account Type:</label>
          <select
            value={accountType}
            onChange={e => setAccountType(e.target.value as any)}
            className="flex-1 p-2 border-2 border-amber-400 bg-white dark:bg-slate-950 font-medium rounded-lg text-slate-800 dark:text-white"
          >
            <option value="CC">Credit Card (CC)</option>
            <option value="PAC">Pre-Authorized Check (PAC)</option>
          </select>
        </div>
      </div>

      {/* Roster Spreadsheet rows */}
      <div className="overflow-x-auto border-2 border-blue-600 rounded-2xl mb-6">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="bg-gradient-to-r from-blue-600 to-blue-800 text-white font-bold text-xs uppercase tracking-wider text-left">
              <th className="p-3">Order #</th>
              <th className="p-3">Amount ($)</th>
              <th className="p-3">Months</th>
              <th className="p-3">Trial Fee ($)</th>
              <th className="p-3">Type Flags</th>
              <th className="p-3 text-right">Row Total</th>
              <th className="p-3 text-center">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-slate-800 bg-slate-50 dark:bg-slate-900">
            {rows.map((row, idx) => {
              const isPACInvalidTrial =
                accountType === "PAC" &&
                row.trialFee !== "" &&
                !PAC_VALID_TRIAL_FEES.some(f => Math.abs(f - parseFloat(row.trialFee)) < 0.001);

              return (
                <tr
                  key={row.id}
                  className={`hover:bg-blue-50/50 dark:hover:bg-slate-800/40 transition-colors ${row.isTrialOnly ? "opacity-75" : ""}`}
                >
                  <td className="p-3">
                    <input
                      type="text"
                      value={row.order}
                      onChange={e => updateRow(row.id, "order", e.target.value)}
                      placeholder="e.g. 12345"
                      className={`w-full p-2 border-2 bg-white dark:bg-slate-950 rounded-lg text-slate-800 dark:text-white ${row.order && !/^\d{5,}$/.test(row.order) ? "border-red-500 bg-red-50" : "border-gray-200 dark:border-slate-800"}`}
                    />
                  </td>
                  <td className="p-3">
                    <input
                      type="number"
                      value={row.amount}
                      disabled={row.isTrialOnly}
                      onChange={e => updateRow(row.id, "amount", e.target.value)}
                      placeholder="39.95"
                      className="w-full p-2 border-2 border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-950 rounded-lg text-slate-800 dark:text-white disabled:opacity-50"
                    />
                  </td>
                  <td className="p-3">
                    <input
                      type="number"
                      value={row.months}
                      disabled={row.isTrialOnly}
                      onChange={e => updateRow(row.id, "months", e.target.value)}
                      placeholder="2"
                      className="w-full p-2 border-2 border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-950 rounded-lg text-slate-800 dark:text-white disabled:opacity-50"
                    />
                  </td>
                  <td className="p-3">
                    <input
                      type="number"
                      value={row.trialFee}
                      onChange={e => updateRow(row.id, "trialFee", e.target.value)}
                      placeholder="3.49"
                      className={`w-full p-2 border-2 bg-white dark:bg-slate-950 rounded-lg text-slate-800 dark:text-white ${isPACInvalidTrial ? "border-red-500 bg-red-50" : "border-gray-200 dark:border-slate-800"}`}
                    />
                  </td>
                  <td className="p-3">
                    <label className="inline-flex items-center gap-2 cursor-pointer font-bold text-xs text-green-700 dark:text-green-500">
                      <input
                        type="checkbox"
                        checked={row.isTrialOnly}
                        onChange={e => updateRow(row.id, "isTrialOnly", e.target.checked)}
                        className="w-4 h-4 rounded text-green-600"
                      />
                      Trial Only
                    </label>
                  </td>
                  <td className="p-3 text-right font-bold text-gray-700 dark:text-gray-300">
                    {formatMoney(calculateRowTotal(row))}
                  </td>
                  <td className="p-3 text-center">
                    <button
                      onClick={() => removeRow(row.id)}
                      className="text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-slate-800 p-2 rounded-lg transition-colors"
                    >
                      <i className="fas fa-trash" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Button Row Panels */}
      <div className="flex flex-wrap gap-3 mb-6">
        <button
          onClick={addRow}
          className="flex-1 min-w-[140px] bg-sky-100 hover:bg-sky-200 text-sky-800 px-4 py-3 rounded-xl font-bold transition-all flex items-center justify-center gap-2"
        >
          <i className="fas fa-plus" /> Add Order
        </button>
        <button
          onClick={() => setRows([{ id: Date.now().toString(), order: "", amount: "", months: "", trialFee: "", isTrialOnly: false }])}
          className="flex-1 min-w-[140px] bg-red-50 hover:bg-red-100 text-red-700 px-4 py-3 rounded-xl font-bold transition-all flex items-center justify-center gap-2"
        >
          <i className="fas fa-trash-alt" /> Clear All
        </button>
        <button
          onClick={handleCopyClipboard}
          className="flex-1 min-w-[140px] bg-emerald-50 hover:bg-emerald-100 text-emerald-700 px-4 py-3 rounded-xl font-bold transition-all flex items-center justify-center gap-2"
        >
          <i className="fas fa-copy" /> Copy CRM Format
        </button>
        <button
          onClick={handlePostToChat}
          className="flex-1 min-w-[140px] bg-gradient-to-r from-blue-600 to-blue-800 hover:from-blue-700 hover:to-blue-900 text-white px-4 py-3 rounded-xl font-bold transition-all shadow-md flex items-center justify-center gap-2"
        >
          <i className="fas fa-paper-plane" /> Send to Google Chat
        </button>
      </div>

      {/* Aggregated totals banner block */}
      <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl flex flex-col gap-4">
        <div className="flex justify-between items-center border-b border-gray-200 dark:border-slate-800 pb-3">
          <strong className="text-gray-600 dark:text-gray-400 font-bold text-lg">Grand Total Requested:</strong>
          <span className="text-3xl font-black text-blue-600 dark:text-blue-400">{formatMoney(grandTotal)}</span>
        </div>
        <textarea
          readOnly
          value={allRowsValid ? compileMessageText() : "Awaiting complete validated order row items..."}
          className="w-full bg-slate-900 text-green-400 font-mono text-xs p-4 rounded-xl resize-none h-28 border border-slate-800 focus:outline-none"
        />
      </div>

      {/* Verification popup overlay */}
      {showVerifyModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-gray-100 dark:border-slate-800 flex flex-col max-h-[90vh] scale-95 md:scale-100 transition-all">
            <div className="bg-gradient-to-r from-blue-600 to-blue-850 p-5 text-white text-center relative">
              <button
                type="button"
                onClick={() => setShowVerifyModal(false)}
                className="absolute right-4 top-4 text-white/70 hover:text-white hover:scale-110 active:scale-95 transition-all text-lg font-bold cursor-pointer inline-flex items-center justify-center p-1 rounded-full hover:bg-white/10"
                title="Close"
              >
                ✕
              </button>
              <h3 className="text-lg font-black tracking-tight flex items-center justify-center gap-2">
                <i className="fas fa-clipboard-check" /> Verify Information
              </h3>
              <p className="text-[11px] opacity-90 mt-0.5">Please confirm audit checks before dispatching representive logs.</p>
            </div>
            <div className="p-5 overflow-y-auto space-y-4">
              {grandTotal > 500 && (
                <div className="bg-red-50 dark:bg-red-950/30 border-l-4 border-red-500 text-red-800 dark:text-red-400 p-3 rounded-r-xl text-[11px] font-semibold flex gap-2">
                  <i className="fas fa-exclamation-triangle text-sm flex-shrink-0 mt-0.5" />
                  <div>
                    <strong>High Refund Alert:</strong> Since amount &gt; $500, supervisor authorization is flagged, auditing logs immediately.
                  </div>
                </div>
              )}

              <div className="space-y-1.5 border border-gray-150 dark:border-slate-850 p-3 rounded-xl bg-gray-50/50 dark:bg-slate-950 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400 font-semibold">Rep Name:</span>
                  <strong className="text-slate-900 dark:text-slate-100">{repName}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 font-semibold">Classification:</span>
                  <strong className="text-slate-900 dark:text-slate-100">{accountType} Log</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 font-semibold">Row count:</span>
                  <strong className="text-slate-900 dark:text-slate-100">{rows.length} row(s)</strong>
                </div>
                <div className="flex justify-between border-t pt-1.5 border-gray-150 dark:border-slate-800 font-bold text-sm">
                  <span className="text-slate-500">Refund Target:</span>
                  <span className="text-blue-600 dark:text-blue-400">{formatMoney(grandTotal)}</span>
                </div>
              </div>

              <textarea
                readOnly
                value={compileMessageText()}
                className="w-full bg-slate-950 text-green-400 font-mono text-[10px] p-3 rounded-xl h-28 focus:outline-none border border-slate-800"
              />

              <div className="flex gap-2 justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  onClick={() => setShowVerifyModal(false)}
                  className="bg-gray-100 hover:bg-gray-200 dark:bg-slate-850 dark:hover:bg-slate-800 text-gray-700 dark:text-gray-300 font-bold px-4 py-2 rounded-xl text-xs cursor-pointer transition-all"
                >
                  Cancel
                </button>
                <button
                  disabled={isSending}
                  onClick={executeSend}
                  className="bg-green-600 hover:bg-green-700 text-white font-bold px-5 py-2 rounded-xl text-xs flex items-center gap-1.5 disabled:opacity-50 cursor-pointer transition-all"
                >
                  {isSending ? (
                    <>
                      <i className="fas fa-spinner fa-spin" /> Sending...
                    </>
                  ) : (
                    <>
                      <i className="fas fa-check" /> Confirm & Send
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
