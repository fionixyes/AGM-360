import React, { useState } from "react";
import { fetchInboundSavesRawData } from "../services/googleService";
import { calculateInboundSaves, InboundSavesResult } from "../services/inboundSavesHelper";
import html2canvas from "html2canvas";

interface InboundSavesPanelProps {
  token: string;
  onAlert: (msg: string, type: "success" | "error" | "info") => void;
}

export default function InboundSavesPanel({ token, onAlert }: InboundSavesPanelProps) {
  const [loading, setLoading] = useState(false);
  const [savesResult, setSavesResult] = useState<InboundSavesResult | null>(null);
  const [savesFilter, setSavesFilter] = useState("ALL");
  const [activeTab, setActiveTab] = useState<"v1" | "v2" | "v3">("v1");
  const [capturedBlobUrl, setCapturedBlobUrl] = useState<string | null>(null);

  const handleGenerateReport = async () => {
    setLoading(true);
    try {
      const rawData = await fetchInboundSavesRawData(token);
      const metrics = calculateInboundSaves(rawData.sales, rawData.cs, rawData.teams);
      setSavesResult(metrics);
      onAlert("Inbound Saves report generated and computed successfully!", "success");
    } catch (err: any) {
      console.error(err);
      onAlert("Failed to compile saves report: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const handleCopyReportText = () => {
    if (!savesResult) return;
    navigator.clipboard.writeText(savesResult.view3.textReport).then(
      () => onAlert("Full saves text report copied to clipboard!", "success")
    );
  };

  const handleCaptureScreenshot = async () => {
    if (!savesResult) {
      onAlert("Please generate the report first before taking a screenshot.", "info");
      return;
    }

    try {
      // Find the relative visual report container element
      const element = document.getElementById("isv1-table");
      if (!element) {
        onAlert("Element table container was not found.", "error");
        return;
      }

      onAlert("Rendering high-quality image preview via html2canvas...", "info");
      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#0d1b3e",
      });

      const url = canvas.toDataURL("image/png");
      setCapturedBlobUrl(url);
    } catch (err: any) {
      console.error("Screenshot error:", err);
      onAlert("Failed to capture image: " + err.message, "error");
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border-2 border-indigo-600 rounded-3xl p-6 shadow-xl font-sans text-slate-800 dark:text-slate-100">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center border-b-3 border-indigo-650 pb-4 mb-6 gap-4">
        <div>
          <h2 className="text-2xl font-black font-display text-indigo-600 flex items-center gap-2">
            <i className="fas fa-chart-line" /> AGM Inbound Saves Reports
          </h2>
          <p className="text-xs text-slate-400 mt-1 font-bold">
            Compiles RAW_SALES, CALL_STATUS_RAW, and AGENTS_TEAMS values.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handleGenerateReport}
            disabled={loading}
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 px-5 rounded-xl text-xs flex items-center gap-1.5 shadow"
          >
            {loading ? (
              <>
                <i className="fas fa-spinner fa-spin" /> Fetching Sheets...
              </>
            ) : (
              <>
                <i className="fas fa-sync" /> Compile Report
              </>
            )}
          </button>
          {savesResult && (
            <button
              onClick={handleCaptureScreenshot}
              className="bg-sky-50 dark:bg-slate-800 hover:bg-sky-100 text-sky-600 dark:text-sky-400 font-bold py-2.5 px-4 rounded-xl text-xs border border-sky-200 dark:border-slate-700 flex items-center gap-1.5"
            >
              <i className="fas fa-camera" /> Screenshot
            </button>
          )}
        </div>
      </div>

      {savesResult && (
        <div className="flex gap-2 border-2 border-slate-200 dark:border-slate-800 p-1 rounded-xl max-w-sm mb-6 bg-white dark:bg-slate-950 font-bold">
          <button
            onClick={() => setActiveTab("v1")}
            className={`flex-1 py-1.5 rounded-lg text-xs transition-all ${activeTab === "v1" ? "bg-indigo-600 text-white" : "text-slate-500"}`}
          >
            Overview
          </button>
          <button
            onClick={() => setActiveTab("v2")}
            className={`flex-1 py-1.5 rounded-lg text-xs transition-all ${activeTab === "v2" ? "bg-indigo-600 text-white" : "text-slate-500"}`}
          >
            Breakdown
          </button>
          <button
            onClick={() => setActiveTab("v3")}
            className={`flex-1 py-1.5 rounded-lg text-xs transition-all ${activeTab === "v3" ? "bg-indigo-600 text-white" : "text-slate-500"}`}
          >
            Text Report
          </button>
        </div>
      )}

      {loading && (
        <div className="text-center py-16">
          <div className="animate-spin inline-block w-10 h-10 border-4 border-slate-200 border-t-indigo-600 rounded-full" />
          <p className="text-xs text-slate-400 mt-2 font-bold uppercase">Downloading metrics tables...</p>
        </div>
      )}

      {!loading && savesResult === null && (
        <div className="border border-dashed border-gray-300 dark:border-slate-800 rounded-2xl p-12 text-center text-gray-500 bg-gray-50/50 dark:bg-slate-950">
          <i className="fas fa-chart-pie text-4xl text-gray-300 mb-3" />
          <p className="font-bold text-sm">No report compiled yet for today.</p>
          <p className="text-xs text-gray-400 mt-1">Click "Compile Report" above to aggregate and compute values.</p>
        </div>
      )}

      {!loading && savesResult !== null && (
        <>
          {/* TAB 1: OVERVIEW */}
          {activeTab === "v1" && (
            <div className="space-y-6" id="isv1-table">
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-slate-100 dark:bg-slate-950 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
                <div>
                  <h3 className="font-bold text-slate-700 dark:text-slate-300 text-sm">Saves Overview Metrics</h3>
                  <span className="text-[10px] text-slate-400">Values calculated against active CALL_STATUS_RAW totals</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-500 uppercase">Team Filter:</span>
                  <select
                    value={savesFilter}
                    onChange={e => setSavesFilter(e.target.value)}
                    className="p-1 px-3 border border-slate-350 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 text-xs font-semibold"
                  >
                    <option value="ALL">All Support Teams</option>
                    <option value="InternalCSSV">Luis sharks team</option>
                    <option value="InternalCS">Sergio savengers team</option>
                    <option value="InternalCSGR">Sam elite team</option>
                    <option value="InternalCSFA">Gabriela stars team</option>
                  </select>
                </div>
              </div>

              <div className="overflow-x-auto border-2 border-slate-200 dark:border-slate-850 rounded-2xl">
                <table className="w-full text-xs border-collapse text-left">
                  <thead>
                    <tr className="bg-slate-150 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 font-bold text-slate-700 dark:text-slate-300 uppercase tracking-widest text-[10px]">
                      <th className="p-3">Agent Profile Name</th>
                      <th className="p-3 text-center">Total calls</th>
                      <th className="p-3 text-center">PAC Saves</th>
                      <th className="p-3 text-center">CC Saves</th>
                      <th className="p-3 text-center">Upsell</th>
                      <th className="p-3 text-center">TR2</th>
                      <th className="p-3 text-center">Saves</th>
                      <th className="p-3 text-center">PAC %</th>
                      <th className="p-3 text-center">CC %</th>
                      <th className="p-3 text-center">Upsell %</th>
                      <th className="p-3 text-center">TR2 %</th>
                      <th className="p-3 text-center text-blue-600 dark:text-blue-400">Total Saves %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-850">
                    {savesResult.view1.rows
                      .filter(r => savesFilter === "ALL" || r.teamKey === savesFilter)
                      .map((r, i) => (
                        <tr key={i} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="p-3 font-semibold text-slate-900 dark:text-slate-100">{r.name}</td>
                          <td className="p-3 text-center font-mono">{r.totalCalls}</td>
                          <td className="p-3 text-center font-mono">{r.pac}</td>
                          <td className="p-3 text-center font-mono">{r.cc}</td>
                          <td className="p-3 text-center font-mono">{r.upsell}</td>
                          <td className="p-3 text-center font-mono">{r.tr2}</td>
                          <td className="p-3 text-center font-bold text-emerald-600 font-mono">{r.total}</td>
                          <td className="p-3 text-center font-bold text-slate-500 font-mono">{r.pacPct}%</td>
                          <td className="p-3 text-center font-bold text-slate-500 font-mono">{r.ccPct}%</td>
                          <td className="p-3 text-center font-bold text-slate-500 font-mono">{r.upsellPct}%</td>
                          <td className="p-3 text-center font-bold text-slate-500 font-mono">{r.tr2Pct}%</td>
                          <td className="p-3 text-center font-extrabold text-blue-600 dark:text-blue-450 font-mono">
                            {r.totalPct}%
                          </td>
                        </tr>
                      ))}

                    {/* Floor Totals Row */}
                    <tr className="bg-indigo-600 text-white font-extrabold">
                      <td className="p-3">{savesResult.view1.floor.label}</td>
                      <td className="p-3 text-center font-mono">{savesResult.view1.floor.totalCalls}</td>
                      <td className="p-3 text-center font-mono">{savesResult.view1.floor.pac}</td>
                      <td className="p-3 text-center font-mono">{savesResult.view1.floor.cc}</td>
                      <td className="p-3 text-center font-mono">{savesResult.view1.floor.upsell}</td>
                      <td className="p-3 text-center font-mono">{savesResult.view1.floor.tr2}</td>
                      <td className="p-3 text-center font-mono">{savesResult.view1.floor.total}</td>
                      <td className="p-3 text-center font-mono">{savesResult.view1.floor.pacPct}%</td>
                      <td className="p-3 text-center font-mono">{savesResult.view1.floor.ccPct}%</td>
                      <td className="p-3 text-center font-mono">{savesResult.view1.floor.upsellPct}%</td>
                      <td className="p-3 text-center font-mono">{savesResult.view1.floor.tr2Pct}%</td>
                      <td className="p-3 text-center font-mono">{savesResult.view1.floor.totalPct}%</td>
                    </tr>

                    {/* Team Summaries Rows */}
                    {savesResult.view1.teamSummary
                      .filter(r => savesFilter === "ALL" || r.teamKey === savesFilter)
                      .map((r, i) => (
                        <tr key={i} className="bg-slate-100 dark:bg-slate-950 font-bold border-t border-slate-200">
                          <td className="p-3 italic text-indigo-600 dark:text-indigo-400">{r.label}</td>
                          <td className="p-3 text-center font-mono">{r.totalCalls}</td>
                          <td className="p-3 text-center font-mono">{r.pac}</td>
                          <td className="p-3 text-center font-mono">{r.cc}</td>
                          <td className="p-3 text-center font-mono">{r.upsell}</td>
                          <td className="p-3 text-center font-mono">{r.tr2}</td>
                          <td className="p-3 text-center font-mono text-emerald-600">{r.total}</td>
                          <td className="p-3 text-center font-mono">{r.pacPct}%</td>
                          <td className="p-3 text-center font-mono">{r.ccPct}%</td>
                          <td className="p-3 text-center font-mono">{r.upsellPct}%</td>
                          <td className="p-3 text-center font-mono">{r.tr2Pct}%</td>
                          <td className="p-3 text-center font-mono text-indigo-400">{r.totalPct}%</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 2: BREAKDOWN */}
          {activeTab === "v2" && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {Object.keys(savesResult.view2.teams).map(key => {
                  const t = savesResult.view2.teams[key];
                  if (!t) return null;
                  const calls = t.metrics.calls || 0;
                  const saves = t.metrics.saves || 0;
                  const pct = calls ? Math.round((saves / calls) * 100) : 0;

                  return (
                    <div
                      key={key}
                      className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-5"
                    >
                      <div className="flex justify-between items-center mb-4 pb-2 border-b border-slate-200 dark:border-slate-850">
                        <strong className="font-bold text-slate-800 dark:text-slate-100">{t.name}</strong>
                        <span className="bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-400 px-3 py-1 rounded-full text-xs font-bold">
                          {pct}% Saves
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {/* Agent performance values list */}
                        <div className="border border-slate-200 dark:border-slate-850 rounded-xl p-3 max-h-44 overflow-y-auto bg-white dark:bg-slate-900 divide-y divide-slate-100">
                          {t.agents.length === 0 ? (
                            <p className="text-slate-400 text-xs text-center py-6">No mapped agents in spreadsheet.</p>
                          ) : (
                            t.agents.map((a: any, i: number) => (
                              <div key={i} className="py-2 flex justify-between text-xs font-semibold">
                                <span className="text-slate-700 dark:text-slate-300">{a.name}</span>
                                <span className="text-slate-500 font-mono">
                                  {a.total} (PAC {a.pac} | CC {a.cc})
                                </span>
                              </div>
                            ))
                          )}
                        </div>

                        {/* Team key performance indicators */}
                        <div className="space-y-1.5 text-xs text-slate-500 font-bold">
                          <div className="flex justify-between border-b pb-1 dark:border-slate-800">
                            <span>Total Calls Received</span>
                            <span className="text-slate-900 dark:text-slate-100">{t.metrics.calls}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Standard cancels</span>
                            <span>{t.metrics.cancel}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>⚡ Same-day cancel</span>
                            <span>{t.metrics.sameDayCancel}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>💸 Refund/Void cancels</span>
                            <span>{t.metrics.refundCancel}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>🚫 Invalid Leads GI/NP</span>
                            <span>{t.metrics.giNp}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>📱 Dialer Saves</span>
                            <span>{t.metrics.dialerSaves}</span>
                          </div>
                          <div className="flex justify-between text-indigo-500 border-t pt-1.5 dark:border-slate-800">
                            <span>Net Retains Saves</span>
                            <span>{t.metrics.saves}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* General Global performance logs footer cards */}
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                {[
                  { label: "Saves Index Total", val: savesResult.view2.global.totalSaves, bg: "bg-indigo-500" },
                  { label: "Phone Calls Total", val: savesResult.view2.global.totalCalls, bg: "bg-emerald-500" },
                  { label: "Saves Efficiency", val: savesResult.view2.global.savePct + "%", bg: "bg-teal-500" },
                  { label: "Drop Index Rate", val: savesResult.view2.global.droppedPct + "%", bg: "bg-red-500" },
                  { label: "CC Payments Log", val: savesResult.view2.global.cc, bg: "bg-amber-500" },
                  { label: "PAC Check Logs", val: savesResult.view2.global.pac, bg: "bg-violet-500" }
                ].map((item, idx) => (
                  <div key={idx} className="border border-slate-200 dark:border-slate-850 p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 flex flex-col justify-between">
                    <span className="text-[10px] uppercase font-bold text-slate-400">{item.label}</span>
                    <strong className="text-xl font-bold dark:text-white mt-1">{item.val}</strong>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: TEXT REPORT */}
          {activeTab === "v3" && (
            <div className="space-y-4">
              <textarea
                readOnly
                value={savesResult.view3.textReport}
                className="w-full bg-slate-900 border-2 border-slate-800 rounded-2xl text-green-400 font-mono text-xs p-6 h-[400px]"
              />
              <button
                onClick={handleCopyReportText}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 px-6 rounded-2xl transition-all shadow flex items-center justify-center gap-2 max-w-xs"
              >
                <i className="fas fa-copy" /> Copy saves Text Report
              </button>
            </div>
          )}

          {/* SCREENSHOT DRAWER PREVIEW */}
          {capturedBlobUrl && (
            <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 max-w-4xl w-full rounded-2xl overflow-hidden shadow-2xl flex flex-col">
                <div className="bg-slate-100 dark:bg-slate-950 p-4 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center text-sm font-bold uppercase tracking-wide">
                  <span>📸 Screenshot Image Preview</span>
                  <button
                    onClick={() => setCapturedBlobUrl(null)}
                    className="text-slate-500 hover:text-slate-800 dark:hover:text-white font-black text-lg"
                  >
                    ✕
                  </button>
                </div>
                <div className="p-6 bg-slate-950 flex justify-auto items-center overflow-auto max-h-[60vh]">
                  <img src={capturedBlobUrl} alt="Captured Roster table" className="rounded shadow max-w-full mx-auto" />
                </div>
                <div className="p-4 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-3">
                  <a
                    href={capturedBlobUrl}
                    download="AGM_Inbound_Saves.png"
                    className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs py-2 px-5 rounded-lg text-center"
                  >
                    Save Image (Download PNG)
                  </a>
                  <button
                    onClick={() => setCapturedBlobUrl(null)}
                    className="bg-gray-200 dark:bg-slate-800 text-gray-700 dark:text-gray-300 font-bold text-xs py-2 px-4 rounded-lg"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
