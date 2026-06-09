import React, { useState, useEffect } from "react";
import { searchRefundStatus, getSpreadsheetTabs, NEW_REFUND_SHEET_ID } from "../services/googleService";

interface StatusCheckerProps {
  token: string;
  onAlert: (msg: string, type: "success" | "error" | "info") => void;
}

export default function StatusChecker({ token, onAlert }: StatusCheckerProps) {
  const [orderNum, setOrderNum] = useState("");
  const [custName, setCustName] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<any[] | null>(null);
  const [fallbackMsg, setFallbackMsg] = useState("");
  const [diagnostics, setDiagnostics] = useState<any | null>(null);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [diagnosticsOpenRequest, setDiagnosticsOpenRequest] = useState(false);
  
  const [sheetTabs, setSheetTabs] = useState<string[]>([]);
  const [selectedTab, setSelectedTab] = useState<string>("");
  const [loadingTabs, setLoadingTabs] = useState(false);

  useEffect(() => {
    if (token) {
      setLoadingTabs(true);
      getSpreadsheetTabs(NEW_REFUND_SHEET_ID, token)
        .then(discovered => {
          setSheetTabs(discovered);
          if (discovered.length > 0) {
            const matchedTab = discovered.find(t => 
              t.toLowerCase().includes("refund") || 
              t.toLowerCase().includes("sent")
            );
            setSelectedTab(matchedTab || discovered[0]);
          }
        })
        .catch(err => {
          console.error("Error loading spreadsheet tabs:", err);
        })
        .finally(() => {
          setLoadingTabs(false);
        });
    }
  }, [token]);

  const handleSearch = async () => {
    if (!orderNum.trim() && !custName.trim()) {
      onAlert("Please enter an Order Number or Customer Name to search.", "info");
      return;
    }

    setLoading(true);
    setResults(null);
    setDiagnostics(null);
    setFallbackMsg("");

    try {
      const res = await searchRefundStatus(orderNum.trim(), custName.trim(), token, selectedTab);
      if (res.diagnostics) {
        setDiagnostics(res.diagnostics);
      }
      if (res.ok && res.results) {
        setResults(res.results);
        setFallbackMsg(res.fallbackMessage || "");
        if (res.fallbackMessage) {
          onAlert(res.fallbackMessage, "info");
        } else {
          onAlert(`Located ${res.results.length} record(s) matches successfully.`, "success");
        }
      } else {
        setResults([]);
        setFallbackMsg("");
        onAlert(res.message || "No results found matching that criteria.", "info");
      }
    } catch (err: any) {
      console.error(err);
      onAlert("Database connection error: " + err.message, "error");
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadge = (status: string) => {
    const sLower = (status || "").toLowerCase();
    if (sLower.includes("cash") || sLower.includes("sent") || sLower.includes("complete") || sLower.includes("processed")) {
      return (
        <span className="inline-flex items-center gap-1 bg-green-50 border border-green-500 text-green-700 text-xs font-bold px-2 py-1 rounded-full uppercase">
          ✅ {status}
        </span>
      );
    } else if (sLower.includes("cancel") || sLower.includes("void") || sLower.includes("reject")) {
      return (
        <span className="inline-flex items-center gap-1 bg-red-50 border border-red-500 text-red-700 text-xs font-bold px-2 py-1 rounded-full uppercase">
          ❌ {status}
        </span>
      );
    } else {
      return (
        <span className="inline-flex items-center gap-1 bg-amber-50 border border-amber-500 text-amber-700 text-xs font-bold px-2 py-1 rounded-full uppercase">
          🕐 {status}
        </span>
      );
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border-2 border-blue-600 rounded-3xl p-6 shadow-xl font-sans text-slate-800 dark:text-slate-100">
      <div className="flex justify-between items-center border-b-3 border-blue-600 pb-4 mb-6">
        <h2 className="text-2xl font-black font-display text-blue-600 flex items-center gap-2">
          <i className="fas fa-search text-yellow-500" /> AGM Refund Status Checker
        </h2>
      </div>

      <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 dark:border-slate-900 pb-3 mb-4">
          <h3 className="font-bold text-gray-700 dark:text-gray-300 flex items-center gap-2 text-sm uppercase tracking-wide">
            <i className="fas fa-funnel-dollar text-yellow-500" /> Query Criteria Search Parameters
          </h3>
          {loadingTabs ? (
            <div className="flex items-center gap-1 text-[11px] text-slate-400 font-bold uppercase tracking-wider">
              <div className="animate-spin w-3 h-3 border-2 border-slate-350 border-t-blue-500 rounded-full" />
              Loading Tab List...
            </div>
          ) : (
            sheetTabs.length > 0 && (
              <div className="flex items-center gap-1.5 text-xs text-slate-500 font-sans tracking-normal font-semibold">
                <span className="font-extrabold text-slate-400 uppercase text-[10px]">Select Sheet Tab:</span>
                <select
                  value={selectedTab}
                  onChange={e => {
                    setSelectedTab(e.target.value);
                    setResults(null);
                    setFallbackMsg("");
                  }}
                  className="bg-white dark:bg-slate-905 border border-slate-250 dark:border-slate-800 px-2.5 py-1.5 rounded-xl font-bold text-blue-600 focus:outline-none focus:border-blue-500 cursor-pointer text-xs"
                >
                  {sheetTabs.map((t, idx) => (
                    <option key={idx} value={t}>{t}</option>
                  ))}
                </select>
              </div>
            )
          )}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-bold uppercase text-slate-400">Order Number:</label>
            <input
              type="text"
              value={orderNum}
              onChange={e => setOrderNum(e.target.value)}
              placeholder="e.g. 98765"
              className="p-3 border-2 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl focus:border-blue-500 focus:outline-none"
              onKeyPress={e => e.key === "Enter" && handleSearch()}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-bold uppercase text-slate-400">Customer Full Name:</label>
            <input
              type="text"
              value={custName}
              onChange={e => setCustName(e.target.value)}
              placeholder="e.g. John Doe"
              className="p-3 border-2 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl focus:border-blue-500 focus:outline-none"
              onKeyPress={e => e.key === "Enter" && handleSearch()}
            />
          </div>
        </div>
        <p className="text-xs text-slate-400 font-medium italic mb-4">
          💡 If direct lookup does not match, the query processes automated alternative references check in comments.
        </p>
        <div className="flex gap-2">
          <button
            onClick={handleSearch}
            className="flex-1 bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-bold py-3 rounded-xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
          >
            <i className="fas fa-search text-yellow-300" /> Search Database Record
          </button>
          <button
            onClick={() => {
              setOrderNum("");
              setCustName("");
              setResults(null);
              setFallbackMsg("");
              setDiagnostics(null);
              setShowDiagnostics(false);
            }}
            className="bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-350 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold px-5 py-3 rounded-xl cursor-pointer"
          >
            Clear Fields
          </button>
        </div>
      </div>

      {loading && (
        <div className="text-center py-12">
          <div className="animate-spin inline-block w-10 h-10 border-4 border-slate-200 border-t-blue-600 rounded-full" />
          <p className="text-xs text-slate-400 mt-2 font-bold uppercase">Polling Sheet coordinates...</p>
        </div>
      )}

      {results !== null && (
        <div className="mt-6">
          {results.length === 0 ? (
            <div className="border border-dashed border-gray-300 dark:border-slate-800 rounded-xl p-8 text-center text-gray-500 bg-gray-50 dark:bg-slate-950">
              <i className="fas fa-ghost text-3xl text-gray-300 mb-2" />
              <p className="font-medium text-sm">No match details located in database spreadsheets.</p>
              <p className="text-xs text-gray-400 mt-1">Check credentials or try spelling variant references.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {fallbackMsg && (
                <div className="bg-amber-50 dark:bg-amber-950/40 border-2 border-amber-300 dark:border-amber-900 text-amber-900 dark:text-amber-200 p-4 rounded-xl flex items-start gap-3 text-xs font-semibold animate-fadeIn">
                  <i className="fas fa-exclamation-triangle text-base text-amber-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold uppercase tracking-wider mb-0.5">Semi-Match Notification</p>
                    <p>{fallbackMsg}</p>
                  </div>
                </div>
              )}
              <div className="flex justify-between items-center text-xs font-bold text-slate-450 uppercase pb-1">
                <span>Matching Records Overview</span>
                <span>{results.length} item(s) found</span>
              </div>
               <div className="overflow-x-auto border-2 border-slate-200 dark:border-slate-800 rounded-xl">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-100 dark:bg-slate-950 font-bold text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-850">
                      <th className="p-3">Client Profile</th>
                      <th className="p-3">Spreadsheet Tab</th>
                      <th className="p-3">Order Number</th>
                      <th className="p-3">Refund Class</th>
                      <th className="p-3">Amount Refunded</th>
                      <th className="p-3">Stage Status</th>
                      <th className="p-3">Request Date</th>
                      <th className="p-3">Sent Date</th>
                      <th className="p-3">ETA Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-850 bg-white dark:bg-slate-900">
                    {results.map((r, i) => (
                      <tr key={i} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="p-3 font-semibold text-slate-900 dark:text-slate-100">
                          <div>{r.name}</div>
                          {r.foundViaAlternative && (
                            <span className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 font-bold text-[9px] uppercase tracking-wider border border-amber-200 dark:border-amber-900 animate-pulse">
                              <i className="fas fa-link" /> ALT ID MATCH
                            </span>
                          )}
                        </td>
                        <td className="p-3">
                          <span className="bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 px-2 py-1 rounded-lg text-blue-700 dark:text-blue-300 font-semibold inline-flex items-center gap-1 whitespace-nowrap">
                            <i className="far fa-folder-open text-[10px]" /> {r.tabName || "N/A"}
                          </span>
                        </td>
                        <td className="p-3 font-mono">
                          {r.orderNumber}
                          {r.foundViaAlternative && (
                            <div className="text-[10px] text-orange-600 dark:text-orange-400 font-bold mt-1">
                              📌 Found via alternative reference check: {r.alternativeOrderNumber}
                            </div>
                          )}
                        </td>
                        <td className="p-3 font-medium">{r.refundType || "N/A"}</td>
                        <td className="p-3 font-bold text-red-650 dark:text-red-400">{r.amount || "N/A"}</td>
                        <td className="p-3">{getStatusBadge(r.status)}</td>
                        <td className="p-3 text-slate-500">{r.requestedDate || "—"}</td>
                        <td className="p-3 text-slate-500">{r.sentDate || "—"}</td>
                        <td className="p-3 text-slate-500">{r.eta || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {diagnostics && (
        <div className="mt-8 border border-blue-250 dark:border-blue-900 bg-blue-50/40 dark:bg-blue-950/20 rounded-2xl p-5 shadow-sm">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-2">
              <span className="flex h-2 w-2 rounded-full bg-blue-500 animate-pulse" />
              <span className="text-xs font-black text-blue-700 dark:text-blue-400 uppercase tracking-wider">
                🔧 Database Spreadsheet Mapping Diagnostics
              </span>
            </div>
            <button
              onClick={() => setShowDiagnostics(!showDiagnostics)}
              className="text-xs bg-blue-100 hover:bg-blue-200 dark:bg-blue-900/50 text-blue-800 dark:text-blue-300 px-3 py-2 rounded-xl font-bold transition-all shadow-sm"
            >
              {showDiagnostics ? "Hide Specifications" : "View Database Mappings"}
            </button>
          </div>
          
          {showDiagnostics && (
            <div className="mt-5 space-y-4 text-xs transition-all animate-fadeIn">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-white/60 dark:bg-slate-950/40 p-4 border border-blue-100 dark:border-blue-950 rounded-xl">
                <div className="space-y-1">
                  <p className="text-slate-450 font-bold uppercase text-[10px]">Active Sheet Tab Name:</p>
                  <p className="font-semibold text-slate-800 dark:text-slate-100">"{diagnostics.sheetName}"</p>
                </div>
                <div className="space-y-1">
                  <p className="text-slate-450 font-bold uppercase text-[10px]">All Accessible Spreadsheet Tabs:</p>
                  <p className="text-slate-700 dark:text-slate-300">
                    {diagnostics.discoveredTabs && diagnostics.discoveredTabs.length > 0
                      ? diagnostics.discoveredTabs.join(", ")
                      : "None listed / single fallback"}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-slate-450 font-bold uppercase text-[10px]">Total Rows Downloaded:</p>
                  <p className="font-bold text-emerald-600 dark:text-emerald-400">{diagnostics.rowCount} rows</p>
                </div>
                <div className="space-y-1">
                  <p className="text-slate-450 font-bold uppercase text-[10px]">Header Column Mapping Strategy:</p>
                  <p className="text-slate-700 dark:text-slate-300">Row index {diagnostics.headerRowIndex} mapped (0-indexed)</p>
                </div>
              </div>

              <div>
                <p className="text-slate-450 font-extrabold uppercase text-[10px] mb-2 tracking-wider">Calculated Column Mapping Values:</p>
                <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-950 font-bold text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-850">
                        <th className="p-3">Target Field</th>
                        <th className="p-3">Expected Column Letter</th>
                        <th className="p-3 text-center">0-Based Index Offset</th>
                        <th className="p-3">Found Header Name Cell Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-150 dark:divide-slate-850 bg-white dark:bg-slate-900/60 font-mono">
                      {Object.entries(diagnostics.headerMapped).map(([key, item]: any) => (
                        <tr key={key} className="hover:bg-slate-50 dark:hover:bg-slate-850">
                          <td className="p-3 font-semibold capitalize text-slate-700 dark:text-slate-300">{key.replace(/([A-Z])/g, ' $1')}</td>
                          <td className="p-3 font-mono font-bold text-blue-600 dark:text-blue-400">{item.label}</td>
                          <td className="p-3 text-center text-slate-400">{item.colIndex}</td>
                          <td className="p-3">
                            <span className="bg-amber-50 dark:bg-amber-950 border border-amber-200 dark:border-amber-900 px-2 py-0.5 rounded text-amber-800 dark:text-amber-200 font-semibold inline-block">
                              {item.headerValue || "[EMPTY CELL]"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <p className="text-slate-450 font-extrabold uppercase text-[10px] mb-2 tracking-wider">Sheet Data Preview Sample (Col U to Col AJ / Index 20 to 35):</p>
                <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl font-mono">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-950 font-bold text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-850">
                        <th className="p-3 w-16">Row ID</th>
                        <th className="p-3 w-20">Cols Count</th>
                        <th className="p-3">Row Slice Data (Letters represent approximated column offsets)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-150 dark:divide-slate-850 bg-white dark:bg-slate-900/60 divide-dashed">
                      {diagnostics.firstRows && diagnostics.firstRows.map((r: any, rIdx: number) => (
                        <tr key={rIdx} className="hover:bg-slate-50 dark:hover:bg-slate-850">
                          <td className="p-3 font-bold text-slate-500">Row {r.rowIndex}</td>
                          <td className="p-3 text-slate-400">{r.columnsCount} cols</td>
                          <td className="p-3">
                            <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
                              {r.slice && r.slice.length > 0 
                                ? r.slice.map((cell: any, cIdx: number) => {
                                    const rawColIndex = 15 + cIdx;
                                    let label = "";
                                    if (rawColIndex < 26) {
                                      label = String.fromCharCode(65 + rawColIndex); // A-Z
                                    } else {
                                      const firstLetterVal = Math.floor(rawColIndex / 26) - 1;
                                      const secondLetterVal = rawColIndex % 26;
                                      label = String.fromCharCode(65 + firstLetterVal) + String.fromCharCode(65 + secondLetterVal);
                                    }
                                    return (
                                      <div key={cIdx} className="bg-slate-100 dark:bg-slate-900 p-1 rounded-md border border-slate-200 dark:border-slate-850 flex items-center gap-1.5" title={`0-based Column Offset: ${rawColIndex}`}>
                                        <span className="font-extrabold text-blue-600 dark:text-blue-400 text-[9px] uppercase">{label}:</span>
                                        <span className="text-slate-800 dark:text-slate-200 font-semibold">{cell !== undefined && cell !== "" ? `"${cell}"` : <span className="text-slate-305 dark:text-slate-700">[empty]</span>}</span>
                                      </div>
                                    );
                                  })
                                : <span className="text-slate-450 font-bold">No cols populated in range U to AJ.</span>}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
