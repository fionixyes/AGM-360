import React, { useState, useEffect } from "react";
import { saveRecentCalculation } from "./RecentCalculationsDrawer";

interface ExtAndDiscountCalculatorProps {
  onAlert: (msg: string, type: "success" | "error" | "info") => void;
  loadedExtension?: any;
  onClearLoadedExtension?: () => void;
}

export default function ExtAndDiscountCalculator({
  onAlert,
  loadedExtension,
  onClearLoadedExtension
}: ExtAndDiscountCalculatorProps) {
  // Discount Calculator States
  const [discountAmount, setDiscountAmount] = useState("");
  const [discountPercent, setDiscountPercent] = useState("");
  const [discountedResult, setDiscountedResult] = useState(0);

  // Extension Calculator States
  const [accountStatus, setAccountStatus] = useState<"existing" | "waitingIP">("existing");
  const [existingDate, setExistingDate] = useState("");
  const [existingDays, setExistingDays] = useState("");
  const [waitingIPDate, setWaitingIPDate] = useState("");
  const [waitingNBDDate, setWaitingNBDDate] = useState("");
  const [waitingDays, setWaitingIPDays] = useState("");

  const discountPercents = Array.from({ length: 100 }, (_, i) => i + 1);

  useEffect(() => {
    // Set default dates to today
    const todayStr = new Date().toISOString().split("T")[0];
    setExistingDate(todayStr);
    setWaitingIPDate(todayStr);
    setWaitingNBDDate(todayStr);
  }, []);

  // Effect to load calculation details from history drawer
  useEffect(() => {
    if (loadedExtension && loadedExtension.data) {
      const data = loadedExtension.data;
      if (loadedExtension.type === "discount") {
        if (data.discountAmount !== undefined) setDiscountAmount(data.discountAmount);
        if (data.discountPercent !== undefined) setDiscountPercent(data.discountPercent);
      } else if (loadedExtension.type === "extension") {
        if (data.accountStatus !== undefined) setAccountStatus(data.accountStatus);
        if (data.existingDate !== undefined) setExistingDate(data.existingDate);
        if (data.existingDays !== undefined) setExistingDays(data.existingDays);
        if (data.waitingIPDate !== undefined) setWaitingIPDate(data.waitingIPDate);
        if (data.waitingNBDDate !== undefined) setWaitingNBDDate(data.waitingNBDDate);
        if (data.waitingDays !== undefined) setWaitingIPDays(data.waitingDays);
      }
      if (onClearLoadedExtension) {
        onClearLoadedExtension();
      }
    }
  }, [loadedExtension, onClearLoadedExtension]);

  const formatMoney = (n: number) => `$${n.toFixed(2)}`;

  // Correct half-up monetary decimal calculation
  const calculateDiscount = () => {
    const rawAmt = parseFloat(discountAmount);
    const rawPct = parseFloat(discountPercent);
    if (isNaN(rawAmt) || isNaN(rawPct) || rawAmt <= 0) {
      setDiscountedResult(0);
      return;
    }
    const discount = rawAmt * (rawPct / 100);
    const newAmt = rawAmt - discount;
    const rounded = Math.round(newAmt * 100) / 100;
    setDiscountedResult(rounded);
  };

  useEffect(() => {
    calculateDiscount();
  }, [discountAmount, discountPercent]);

  const copyDiscountResult = () => {
    if (!discountedResult) return;
    navigator.clipboard.writeText(formatMoney(discountedResult)).then(
      () => {
        onAlert(`New amount copied: ${formatMoney(discountedResult)}`, "success");
        // Save to history
        const label = `Discount: -${discountPercent}% off ${formatMoney(parseFloat(discountAmount))} -> New total: ${formatMoney(discountedResult)}`;
        saveRecentCalculation("discount", label, { discountAmount, discountPercent });
      }
    );
  };

  const copyDiscountDetails = () => {
    if (!discountedResult) return;
    const rawAmt = parseFloat(discountAmount) || 0;
    const rawPct = parseFloat(discountPercent) || 0;
    const savedAmt = rawAmt - discountedResult;
    const text = `Original Program Value: ${formatMoney(rawAmt)}\nDiscount: ${rawPct}% (${formatMoney(savedAmt)})\nFinal Due Value: ${formatMoney(discountedResult)}`;
    navigator.clipboard.writeText(text).then(
      () => {
        onAlert("Full discount summary copied!", "success");
        // Save to history
        const label = `Discount: -${discountPercent}% off ${formatMoney(rawAmt)} -> New total: ${formatMoney(discountedResult)}`;
        saveRecentCalculation("discount", label, { discountAmount, discountPercent });
      }
    );
  };

  // Date Extension rules: "starts counting from the day after the given date (1 + days)"
  const addDaysToDate = (dateVal: string, days: number): string => {
    if (!dateVal) return "--";
    const date = new Date(dateVal);
    // Add 1 day first (counting from next day), then add extension days
    date.setDate(date.getDate() + 1 + days);
    return date.toLocaleDateString("en-US", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    });
  };

  const existingResultDate = existingDate && parseInt(existingDays) > 0
    ? addDaysToDate(existingDate, parseInt(existingDays))
    : "--";

  const waitingIPResultDate = waitingIPDate && parseInt(waitingDays) > 0
    ? addDaysToDate(waitingIPDate, parseInt(waitingDays))
    : "--";

  const waitingNBDResultDate = waitingNBDDate && parseInt(waitingDays) > 0
    ? addDaysToDate(waitingNBDDate, parseInt(waitingDays))
    : "--";

  const copyExistingExtensionDate = () => {
    if (existingResultDate === "--") return;
    navigator.clipboard.writeText(existingResultDate).then(
      () => {
        onAlert(`Extension charge date copied: ${existingResultDate}`, "success");
        // Save to history
        const label = `Extension (Active): Extend ${existingDays} days from ${existingDate} -> New date: ${existingResultDate}`;
        saveRecentCalculation("extension", label, {
          accountStatus: "existing",
          existingDate,
          existingDays
        });
      }
    );
  };

  const copyWaitingBothDates = () => {
    if (waitingIPResultDate === "--" || waitingNBDResultDate === "--") return;
    const text = `New Initial Payment (IP) Date: ${waitingIPResultDate}\nNew Billing (NBD) Date: ${waitingNBDResultDate}`;
    navigator.clipboard.writeText(text).then(
      () => {
        onAlert("Both waiting extension dates copied!", "success");
        // Save to history
        const label = `Extension (IP/NBD): Extend ${waitingDays} days -> New IP: ${waitingIPResultDate}, NBD: ${waitingNBDResultDate}`;
        saveRecentCalculation("extension", label, {
          accountStatus: "waitingIP",
          waitingIPDate,
          waitingNBDDate,
          waitingDays
        });
      }
    );
  };

  return (
    <div className="bg-indigo-50/95 dark:bg-slate-900 border-2 border-indigo-650 rounded-3xl p-6 shadow-xl font-sans text-slate-900 dark:text-slate-100">
      <div className="flex justify-between items-center border-b-3 border-indigo-500 pb-4 mb-6">
        <h2 className="text-2xl font-black font-display text-indigo-600 flex items-center gap-2">
          <i className="fas fa-coins" /> AGM Extensions & Discounts
        </h2>
      </div>

      {/* BLOCK 1: DISCOUNT PERCENT CALCULATOR */}
      <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 mb-8">
        <h3 className="font-bold text-lg text-emerald-600 dark:text-emerald-400 mb-4 flex items-center gap-2">
          <i className="fas fa-percentage" /> Program Discount Estimator
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-bold uppercase text-slate-400">Regular Program Cost ($):</label>
            <input
              type="number"
              step="0.01"
              value={discountAmount}
              onChange={e => setDiscountAmount(e.target.value)}
              placeholder="e.g. 199.00"
              className="p-3 border-2 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-bold uppercase text-slate-400">Apply Discount %:</label>
            <select
              value={discountPercent}
              onChange={e => setDiscountPercent(e.target.value)}
              className="p-3 border-2 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl"
            >
              <option value="">-- Choose percentage --</option>
              {discountPercents.map(pct => (
                <option key={pct} value={pct}>
                  {pct}%
                </option>
              ))}
            </select>
          </div>
        </div>

        {discountedResult > 0 && (
          <div className="bg-emerald-50 dark:bg-emerald-950/20 border-2 border-emerald-500 rounded-2xl p-4 flex flex-col gap-3">
            <div className="flex justify-between items-center">
              <strong className="text-xs text-slate-500 font-bold uppercase">Estimated Dus After Discount:</strong>
              <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                {formatMoney(discountedResult)}
              </span>
            </div>
            <div className="flex gap-2">
              <button
                onClick={copyDiscountResult}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 px-4 rounded-lg text-xs"
              >
                Copy Value
              </button>
              <button
                onClick={copyDiscountDetails}
                className="bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-350 dark:border-slate-700 font-semibold py-2 px-4 rounded-lg text-xs text-slate-700 dark:text-slate-200"
              >
                Copy Summary Details
              </button>
            </div>
          </div>
        )}
      </div>

      {/* BLOCK 2: NEXT CHARGE DATE EXTENSIONS */}
      <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
        <h3 className="font-bold text-lg text-indigo-600 dark:text-indigo-400 mb-4 flex items-center gap-2">
          <i className="fas fa-calendar-plus" /> Schedule Billing Extender
        </h3>

        <div className="flex gap-2 border-2 border-slate-200 dark:border-slate-800 p-1.5 rounded-xl max-w-sm ml-0 mb-6 bg-white dark:bg-slate-950">
          <button
            onClick={() => setAccountStatus("existing")}
            className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold transition-all ${accountStatus === "existing" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-500"}`}
          >
            Active Accounts
          </button>
          <button
            onClick={() => setAccountStatus("waitingIP")}
            className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold transition-all ${accountStatus === "waitingIP" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-500"}`}
          >
            New Billing Setup (IP)
          </button>
        </div>

        {/* Existing Accounts UI */}
        {accountStatus === "existing" ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold uppercase text-slate-400">Current Next Billing Date:</label>
                <input
                  type="date"
                  value={existingDate}
                  onChange={e => setExistingDate(e.target.value)}
                  className="p-3 border-2 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl text-sm"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold uppercase text-slate-400">Days to Extend:</label>
                <input
                  type="number"
                  value={existingDays}
                  onChange={e => setExistingDays(e.target.value)}
                  placeholder="e.g. 7"
                  className="p-3 border-2 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl text-sm"
                />
              </div>
            </div>

            {existingResultDate !== "--" && (
              <div className="bg-indigo-50/50 dark:bg-indigo-950/20 border-2 border-indigo-500 rounded-2xl p-4 flex justify-between items-center">
                <div>
                  <div className="text-xs text-slate-400 font-bold uppercase">New Billings Start Date:</div>
                  <strong className="text-2xl font-black text-indigo-600 dark:text-indigo-400 mt-1 block">
                    {existingResultDate}
                  </strong>
                </div>
                <button
                  onClick={copyExistingExtensionDate}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-4 py-2 rounded-lg text-xs"
                >
                  Copy Date
                </button>
              </div>
            )}
          </div>
        ) : (
          /* Waiting to IP Billing Accounts UI */
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold uppercase text-slate-400">Initial Payment (IP) Date:</label>
                <input
                  type="date"
                  value={waitingIPDate}
                  onChange={e => setWaitingIPDate(e.target.value)}
                  className="p-3 border-2 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl text-sm"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold uppercase text-slate-400">Next billing (NBD) Date:</label>
                <input
                  type="date"
                  value={waitingNBDDate}
                  onChange={e => setWaitingNBDDate(e.target.value)}
                  className="p-3 border-2 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl text-sm"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold uppercase text-slate-400">Extension Days:</label>
                <input
                  type="number"
                  value={waitingDays}
                  onChange={e => setWaitingIPDays(e.target.value)}
                  placeholder="e.g. 15"
                  className="p-3 border-2 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl text-sm"
                />
              </div>
            </div>

            {waitingIPResultDate !== "--" && (
              <div className="bg-indigo-50/50 dark:bg-indigo-950/20 border-2 border-indigo-500 rounded-2xl p-5 flex flex-col gap-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs text-slate-400 font-bold uppercase">New Valid IP Date:</div>
                    <span className="text-lg font-black text-indigo-600 dark:text-indigo-400">{waitingIPResultDate}</span>
                  </div>
                  <div>
                    <div className="text-xs text-slate-400 font-bold uppercase">New Setup NBD Date:</div>
                    <span className="text-lg font-black text-indigo-600 dark:text-indigo-400">{waitingNBDResultDate}</span>
                  </div>
                </div>
                <button
                  onClick={copyWaitingBothDates}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 rounded-lg text-xs"
                >
                  Copy Combined Config Coordinates
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
