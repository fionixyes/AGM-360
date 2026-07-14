import React, { useState, useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import { StoredCalculation } from "../types";

// Helper function to save calculation data into localStorage
export const saveRecentCalculation = (
  type: "refund" | "extension" | "discount",
  label: string,
  data: any
) => {
  try {
    const email = typeof window !== "undefined" ? localStorage.getItem("agm_logged_email") || "guest" : "guest";
    const key = `agm_recent_calcs_${email}`;
    const raw = localStorage.getItem(key);
    let list: StoredCalculation[] = raw ? JSON.parse(raw) : [];

    const newItem: StoredCalculation = {
      id: Date.now().toString(),
      type,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + " " + new Date().toLocaleDateString([], { month: 'short', day: 'numeric' }),
      label,
      data
    };

    // Filter duplicates by checking serialized data payload
    const serializedData = JSON.stringify(data);
    list = list.filter(item => JSON.stringify(item.data) !== serializedData);

    list.unshift(newItem);
    list = list.slice(0, 5);

    localStorage.setItem(key, JSON.stringify(list));
    window.dispatchEvent(new Event("agm_recent_calcs_changed"));
  } catch (err) {
    console.error("Failed to save calculation:", err);
  }
};

interface RecentCalculationsDrawerProps {
  onLoadCalculation: (calc: StoredCalculation) => void;
  onAlert: (msg: string, type: "success" | "error" | "info") => void;
}

export default function RecentCalculationsDrawer({
  onLoadCalculation,
  onAlert
}: RecentCalculationsDrawerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [calcs, setCalcs] = useState<StoredCalculation[]>([]);

  // Load calculations initially and listen to modifications
  const loadList = () => {
    try {
      const email = typeof window !== "undefined" ? localStorage.getItem("agm_logged_email") || "guest" : "guest";
      const key = `agm_recent_calcs_${email}`;
      const raw = localStorage.getItem(key);
      setCalcs(raw ? JSON.parse(raw) : []);
    } catch (err) {
      console.error("Error loading localStorage content", err);
    }
  };

  useEffect(() => {
    loadList();
    window.addEventListener("agm_recent_calcs_changed", loadList);
    return () => {
      window.removeEventListener("agm_recent_calcs_changed", loadList);
    };
  }, []);

  const handleDeleteItem = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const email = typeof window !== "undefined" ? localStorage.getItem("agm_logged_email") || "guest" : "guest";
      const key = `agm_recent_calcs_${email}`;
      const filtered = calcs.filter(c => c.id !== id);
      localStorage.setItem(key, JSON.stringify(filtered));
      setCalcs(filtered);
      onAlert("Removed item from calculations history", "info");
    } catch (err) {
      console.error(err);
    }
  };

  const handleClearAll = () => {
    if (!confirm("Are you sure you want to clear your calculations history?")) return;
    try {
      const email = typeof window !== "undefined" ? localStorage.getItem("agm_logged_email") || "guest" : "guest";
      const key = `agm_recent_calcs_${email}`;
      localStorage.removeItem(key);
      setCalcs([]);
      onAlert("Calculations history cleared", "success");
    } catch (err) {
      console.error(err);
    }
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case "refund":
        return <i className="fas fa-undo-alt text-blue-500" />;
      case "extension":
        return <i className="fas fa-calendar-alt text-yellow-500" />;
      case "discount":
        return <i className="fas fa-percentage text-emerald-500" />;
      default:
        return <i className="fas fa-calculator text-slate-500" />;
    }
  };

  return (
    <>
      {/* Floating Toggle Tab Button */}
      <button
        onClick={() => setIsOpen(true)}
        className="fixed right-0 top-1/2 -translate-y-1/2 z-40 bg-gradient-to-l from-blue-700 to-blue-600 hover:from-blue-800 hover:to-blue-700 text-white font-bold p-3.5 pr-2.5 rounded-l-2xl shadow-xl flex flex-col items-center gap-2 border border-r-0 border-blue-500 hover:scale-105 active:scale-95 transition-all group select-none cursor-pointer"
        title="View Recent Calculations"
        id="recent-calcs-toggle"
      >
        <span className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest leading-none [writing-mode:vertical-lr] rotate-180">
          <i className="fas fa-history text-yellow-400 text-xs animate-pulse" />
          Recent Calculations
        </span>
      </button>

      {/* Drawer Overlay backdrop */}
      <AnimatePresence>
        {isOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.6 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsOpen(false)}
              className="fixed inset-0 bg-black z-50 cursor-pointer"
            />

            {/* Sliding Drawer Body Container */}
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 220 }}
              className="fixed right-0 top-0 bottom-0 w-full max-w-sm bg-slate-900 border-l border-slate-800 text-slate-100 shadow-2xl z-50 flex flex-col font-sans"
            >
              {/* Drawer Title Block */}
              <div className="bg-slate-950 p-6 border-b border-slate-800 flex justify-between items-center bg-gradient-to-r from-slate-950 to-slate-900">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-sm shadow text-white border border-blue-400">
                    <i className="fas fa-history text-yellow-400" />
                  </div>
                  <div>
                    <h2 className="text-sm font-black uppercase tracking-wider text-yellow-400">
                      Recent Calcs
                    </h2>
                    <p className="text-[10px] text-slate-400 block font-semibold">LAST 5 ENTRIES PERSISTED</p>
                  </div>
                </div>
                <button
                  onClick={() => setIsOpen(false)}
                  className="p-1 px-2.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg text-sm border border-slate-800 font-bold cursor-pointer"
                >
                  <i className="fas fa-times" />
                </button>
              </div>

              {/* Drawer Calculations List Area */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {calcs.length === 0 ? (
                  <div className="text-center py-16 px-4 space-y-4">
                    <div className="w-16 h-16 bg-slate-950/60 rounded-full flex items-center justify-center mx-auto text-slate-500 text-2xl border border-slate-800">
                      <i className="fas fa-folder-open text-yellow-500/50" />
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed font-medium">
                      No calculations saved yet. Calculators automatically persist your last 5 actions (copy, save, submit).
                    </p>
                  </div>
                ) : (
                  calcs.map(item => (
                    <div
                      key={item.id}
                      onClick={() => {
                        onLoadCalculation(item);
                        setIsOpen(false);
                      }}
                      className="group relative bg-slate-950 hover:bg-slate-950/80 border border-slate-800 hover:border-blue-500 rounded-2xl p-4 transition-all duration-150 cursor-pointer text-left block overflow-hidden shadow-md"
                    >
                      {/* Accent glow line or subtle side bar for types */}
                      <div className={`absolute top-0 bottom-0 left-0 w-1.5 ${
                        item.type === "refund" ? "bg-blue-600" : item.type === "extension" ? "bg-yellow-500" : "bg-emerald-500"
                      }`} />

                      <div className="pl-2">
                        {/* Type Row info */}
                        <div className="flex justify-between items-center text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                          <span className="flex items-center gap-1">
                            {getTypeIcon(item.type)}
                            <span className={
                              item.type === "refund" ? "text-blue-400" : item.type === "extension" ? "text-yellow-400" : "text-emerald-400"
                            }>
                              {item.type}
                            </span>
                          </span>
                          <span className="text-[9px] text-slate-500">{item.timestamp}</span>
                        </div>

                        {/* Label value */}
                        <p className="text-xs font-semibold text-slate-200 line-clamp-2 leading-tight pr-6">
                          {item.label}
                        </p>

                        {/* Hover hint */}
                        <div className="mt-2.5 flex items-center gap-1.5 text-[9px] text-indigo-400 font-bold uppercase tracking-wide opacity-0 group-hover:opacity-100 transition-opacity">
                          <i className="fas fa-redo-alt text-yellow-400" /> Click to re-load fields
                        </div>
                      </div>

                      {/* Floating Trash Action Button */}
                      <button
                        onClick={(e) => handleDeleteItem(item.id, e)}
                        className="absolute right-3 top-3 p-1 px-1.5 text-[10px] rounded-md text-slate-500 hover:text-red-400 hover:bg-slate-800 border border-transparent hover:border-slate-800 cursor-pointer"
                        title="Delete entry"
                      >
                        <i className="fas fa-trash-alt" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              {/* Drawer footer clear block */}
              {calcs.length > 0 && (
                <div className="p-4 bg-slate-950 border-t border-slate-800">
                  <button
                    onClick={handleClearAll}
                    className="w-full bg-slate-900 border border-slate-800 hover:border-red-500/50 hover:bg-red-950/20 text-slate-400 hover:text-red-400 text-xs font-bold py-3 px-4 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2"
                  >
                    <i className="fas fa-trash-alt" /> Clear Calculations History
                  </button>
                </div>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
