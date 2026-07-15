import React, { useState } from "react";

interface PhoneFormatterProps {
  onAlert: (msg: string, type: "success" | "error" | "info") => void;
}

export default function PhoneFormatter({ onAlert }: PhoneFormatterProps) {
  const [phoneNumber, setPhoneNumber] = useState("");
  const [formatted, setFormatted] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [showHistory, setShowHistory] = useState(false);

  const handleFormat = () => {
    setErrorMsg(null);
    setFormatted(null);

    const digits = phoneNumber.replace(/\D/g, "");

    if (digits.length === 10) {
      setFormatted(digits);
      if (!history.includes(digits)) {
        setHistory([digits, ...history].slice(0, 20)); // Limit to 20 items in history
      }
      setPhoneNumber("");
    } else {
      const diff = Math.abs(10 - digits.length);
      setErrorMsg(
        digits.length < 10
          ? `❌ Too short! You entered ${digits.length} digits. Needs exactly 10 digits (adds ${diff} more).`
          : `❌ Too long! You entered ${digits.length} digits. Needs exactly 10 digits (remove ${diff} redundant).`
      );
    }
  };

  const copyNumber = (val: string) => {
    navigator.clipboard.writeText(val).then(
      () => onAlert("Phone formatted digits copied!", "success"),
      () => {
        // Fallback copying
        const ta = document.createElement("textarea");
        ta.value = val;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
        onAlert("Phone formatted digits copied via fallback!", "success");
      }
    );
  };

  return (
    <div className="bg-cyan-50/95 dark:bg-slate-900 border-2 border-sky-500 rounded-3xl p-6 shadow-xl font-sans text-slate-900 dark:text-slate-100">
      <div className="flex justify-between items-center border-b-3 border-sky-500 pb-4 mb-6">
        <h2 className="text-2xl font-black font-display text-sky-600 flex items-center gap-2">
          <i className="fas fa-phone" /> CS Calls Phone Number Formatter
        </h2>
      </div>

      <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center max-w-lg mx-auto">
        <div className="w-16 h-16 bg-gradient-to-r from-sky-500 to-sky-700 text-white rounded-full flex items-center justify-center text-3xl mx-auto mb-4 shadow-lg">
          <i className="fas fa-magic" />
        </div>
        <h3 className="font-bold text-gray-700 dark:text-gray-300 text-lg mb-2">CS Calls Phone Sync</h3>
        <p className="text-xs text-slate-500 mb-6 max-w-sm mx-auto">
          Cleanly parses alphanumeric characters or punctuation from call sheets to reveal CRM-compatible strings.
        </p>

        <input
          type="text"
          value={phoneNumber}
          onChange={e => setPhoneNumber(e.target.value)}
          placeholder="Enter phone number (e.g. (509) 388-3712)"
          className="w-full p-4 border-2 border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-2xl text-center text-lg font-bold font-mono focus:outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-500/10 mb-4 text-slate-900 dark:text-white"
          onKeyPress={e => e.key === "Enter" && handleFormat()}
        />

        <button
          onClick={handleFormat}
          className="w-full bg-gradient-to-r from-sky-500 to-sky-700 hover:from-sky-600 hover:to-sky-800 text-white font-bold py-3.5 rounded-2xl transition-all shadow-md flex items-center justify-center gap-2"
        >
          <i className="fas fa-magic" /> Strip and Format Phone
        </button>

        {errorMsg && (
          <div className="mt-4 p-3 bg-red-50 dark:bg-red-950/20 text-red-700 dark:text-red-400 font-bold text-xs rounded-xl text-left border border-red-200 dark:border-red-950/40">
            {errorMsg}
          </div>
        )}

        {formatted && (
          <div className="mt-6 p-5 bg-slate-900 border border-slate-800 rounded-2xl animate-fade-in">
            <div className="text-green-400 font-mono text-2xl font-black tracking-widest">{formatted}</div>
            <button
              onClick={() => copyNumber(formatted)}
              className="mt-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-1.5 px-6 rounded-lg text-xs"
            >
              Copy to Clipboard
            </button>
          </div>
        )}
      </div>

      <div className="max-w-lg mx-auto mt-6">
        <span
          className="text-xs text-sky-600 dark:text-sky-400 font-bold hover:underline cursor-pointer flex items-center justify-center gap-1.5"
          onClick={() => setShowHistory(!showHistory)}
        >
          <i className="fas fa-history" /> {showHistory ? "Hide Output History" : "View Output History"}
        </span>

        {showHistory && (
          <div className="mt-4 border border-slate-200 dark:border-slate-850 p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 text-sm max-h-56 overflow-y-auto">
            {history.length === 0 ? (
              <p className="text-center font-bold text-xs text-slate-400 py-4">No recent formatted items available.</p>
            ) : (
              <div className="space-y-2">
                {history.map((num, idx) => (
                  <div key={idx} className="flex justify-between items-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5 rounded-xl">
                    <span className="font-mono text-sm font-bold tracking-wider">{num}</span>
                    <button
                      onClick={() => copyNumber(num)}
                      className="bg-sky-50 dark:bg-slate-850 text-sky-600 dark:text-sky-400 border border-sky-200 dark:border-slate-805 hover:bg-sky-500 hover:text-white px-3 py-1 rounded-md text-xs font-bold transition-all"
                    >
                      Copy
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
