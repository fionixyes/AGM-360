import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { RosterSlot } from "../types";
import { getRosterData } from "../services/googleService";

interface RosterBoardProps {
  token: string;
  onAlert: (msg: string, type: "success" | "error" | "info") => void;
}

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const DAY_LABELS = { Monday: "Mon", Tuesday: "Tue", Wednesday: "Wed", Thursday: "Thu", Friday: "Fri", Saturday: "Sat", Sunday: "Sun" };

function formatTo12Hour(timeStr: string): string {
  if (!timeStr) return "";
  const parts = timeStr.trim().split(":");
  if (parts.length < 2) return timeStr;
  let hours = parseInt(parts[0], 10);
  const minutes = parts[1];
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12;
  hours = hours ? hours : 12; // '0' should be '12'
  return `${hours}:${minutes} ${ampm}`;
}

export default function RosterBoard({ token, onAlert }: RosterBoardProps) {
  const [loading, setLoading] = useState(false);
  const [roster, setRoster] = useState<RosterSlot[]>([]);
  const [filterDay, setFilterDay] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [currentTimeEST, setCurrentTimeEST] = useState("");
  const [activeSlot, setActiveSlot] = useState<any | null>(null);
  const [nextSlot, setNextSlot] = useState<any | null>(null);
  const [timeLeftText, setTimeLeftText] = useState({ hours: "00", minutes: "00", seconds: "00" });
  const [nextShiftTimeLeft, setNextShiftTimeLeft] = useState({ hours: "00", minutes: "00", seconds: "00" });
  const [progressPercent, setProgressPercent] = useState(0);
  const [rosterVisible, setRosterVisible] = useState(true);

  const fetchRoster = async () => {
    setLoading(true);
    try {
      const data = await getRosterData(token);
      setRoster(data);
    } catch (err: any) {
      console.error(err);
      onAlert("Roster database error: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRoster();
  }, [token]);

  // Real-time ticking logic
  useEffect(() => {
    const interval = setInterval(() => {
      // Force Eastern Standard Time (EST) since database shifts operate relative to EST
      const now = new Date();
      const estStr = now.toLocaleString("en-US", {
        timeZone: "America/New_York",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false
      });
      setCurrentTimeEST(estStr);

      const estDayStr = now.toLocaleString("en-US", {
        timeZone: "America/New_York",
        weekday: "long"
      });
      const currentDayName = estDayStr;

      if (roster.length === 0) return;

      const currentSecs = now.getSeconds();
      const [hStr, mStr] = estStr.split(":");
      const currentMinOffset = parseInt(hStr, 10) * 60 + parseInt(mStr, 10);

      // Extract day-specific schedule items
      const todayBlocks: any[] = [];
      const dayEndTimes: { [k: string]: string } = {
        Monday: "21:00",
        Tuesday: "21:00",
        Wednesday: "21:00",
        Thursday: "21:00",
        Friday: "21:00",
        Saturday: "19:00",
        Sunday: "17:00",
      };

      roster.forEach((slot, i) => {
        const agentRaw = slot[currentDayName];
        if (!agentRaw || agentRaw.startsWith("__MERGED__")) return;

        const endTime = slot[currentDayName + "_blockEnd"] || (i < roster.length - 1 ? roster[i + 1].time : dayEndTimes[currentDayName]);
        const startMin = timeToMinutes(slot.time);
        const endMin = timeToMinutes(endTime);

        todayBlocks.push({
          agent: agentRaw.trim(),
          startTime: slot.time,
          endTime,
          startMin,
          endMin,
          duration: endMin - startMin
        });
      });

      // Find current and up next shift slots
      let currentItem = null;
      let nextItem = null;

      for (let i = 0; i < todayBlocks.length; i++) {
        const block = todayBlocks[i];
        if (currentMinOffset >= block.startMin && currentMinOffset < block.endMin) {
          currentItem = block;
          if (i < todayBlocks.length - 1) nextItem = todayBlocks[i + 1];
          break;
        }
        if (i < todayBlocks.length - 1 && currentMinOffset >= block.endMin && currentMinOffset < todayBlocks[i + 1].startMin) {
          nextItem = todayBlocks[i + 1];
        }
      }

      if (!currentItem && !nextItem && todayBlocks.length > 0 && currentMinOffset < todayBlocks[0].startMin) {
        nextItem = todayBlocks[0];
      }

      setActiveSlot(currentItem);
      setNextSlot(nextItem);

      // Compute Countdown values for active shift (Shift Time Left)
      if (currentItem) {
        const totalRemainingSecs = (currentItem.endMin - currentMinOffset) * 60 - currentSecs;
        if (totalRemainingSecs > 0) {
          const hoursLeft = Math.floor(totalRemainingSecs / 3600);
          const minsLeft = Math.floor((totalRemainingSecs % 3600) / 60);
          const secsLeft = totalRemainingSecs % 60;
          setTimeLeftText({
            hours: String(hoursLeft).padStart(2, "0"),
            minutes: String(minsLeft).padStart(2, "0"),
            seconds: String(secsLeft).padStart(2, "0")
          });

          // Percentage filling
          const elapsedMins = currentMinOffset - currentItem.startMin;
          const percentage = Math.round((elapsedMins / currentItem.duration) * 100);
          setProgressPercent(Math.max(0, Math.min(100, percentage)));
        } else {
          resetCountdown();
        }
      } else {
        resetCountdown();
      }

      // Compute Countdown values for next shift (Time left for Next Shift to Start)
      if (nextItem) {
        let secsUntilNextStart = 0;
        if (currentMinOffset < nextItem.startMin) {
          // If we are before the next shift's start time
          secsUntilNextStart = (nextItem.startMin - currentMinOffset) * 60 - currentSecs;
        } else if (currentItem && currentMinOffset >= currentItem.startMin && currentMinOffset < currentItem.endMin) {
          // If current shift is active, next shift starts at nextItem.startMin
          secsUntilNextStart = (nextItem.startMin - currentMinOffset) * 60 - currentSecs;
        }

        if (secsUntilNextStart > 0) {
          const hoursNext = Math.floor(secsUntilNextStart / 3600);
          const minsNext = Math.floor((secsUntilNextStart % 3600) / 60);
          const secsNext = secsUntilNextStart % 60;
          setNextShiftTimeLeft({
            hours: String(hoursNext).padStart(2, "0"),
            minutes: String(minsNext).padStart(2, "0"),
            seconds: String(secsNext).padStart(2, "0")
          });
        } else {
          setNextShiftTimeLeft({ hours: "00", minutes: "00", seconds: "00" });
        }
      } else {
        setNextShiftTimeLeft({ hours: "00", minutes: "00", seconds: "00" });
      }

    }, 1000);

    return () => clearInterval(interval);
  }, [roster]);

  const resetCountdown = () => {
    setTimeLeftText({ hours: "00", minutes: "00", seconds: "00" });
    setProgressPercent(0);
  };

  const timeToMinutes = (tStr: string): number => {
    if (!tStr) return 0;
    const parts = tStr.split(":");
    return parseInt(parts[0], 10) * 60 + parseInt(parts[1], 10);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="bg-white dark:bg-slate-900 border-2 border-sky-600 rounded-3xl p-6 shadow-xl font-sans text-slate-800 dark:text-slate-100"
    >
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center border-b-3 border-sky-600 pb-4 mb-6">
        <h2 className="text-2xl font-black font-display text-sky-600 flex items-center gap-2">
          <i className="fas fa-business-time" /> AGM Floor Support Supervisor Board
        </h2>
        <motion.button
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          onClick={fetchRoster}
          className="bg-sky-50 dark:bg-slate-800 hover:bg-sky-100 text-sky-600 dark:text-sky-400 font-bold text-xs py-2 px-4 rounded-xl border border-sky-200 dark:border-slate-700 cursor-pointer"
        >
          <i className="fas fa-sync" /> Refresh Schedule
        </motion.button>
      </div>

      {/* LIVE PROGRESS BOARD PANEL */}
      <div className="bg-gradient-to-r from-sky-800 to-sky-950 text-white p-6 rounded-2xl shadow-lg mb-8 flex flex-col lg:flex-row items-stretch justify-between gap-6 relative overflow-hidden">
        {/* Decorative ambient lighting backdrops */}
        <div className="absolute top-0 right-0 w-64 h-64 bg-sky-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-10 -left-10 w-48 h-48 bg-emerald-500/10 rounded-full blur-2xl pointer-events-none" />

        {/* ACTIVE DUTY SUPERVISOR */}
        <div className="flex-1 text-center lg:text-left z-10 flex flex-col justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 bg-green-500 text-white font-bold text-[10px] tracking-widest px-3 py-1 rounded-full uppercase shadow">
              <span className="w-2 h-2 bg-white rounded-full animate-ping" /> Live Status
            </span>
            <h3 className="text-xs font-extrabold tracking-widest uppercase text-sky-200 mt-3.5">Active Floor Support:</h3>
            <AnimatePresence mode="wait">
              <motion.div
                key={activeSlot ? activeSlot.agent : "vacant"}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3 }}
                className="text-3xl font-black font-display tracking-tight mt-1 text-yellow-350"
              >
                {activeSlot ? activeSlot.agent : "No Active Duty supervisor"}
              </motion.div>
            </AnimatePresence>
          </div>
          {activeSlot && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-[11px] opacity-90 mt-2 font-mono bg-sky-900/45 p-1 px-2.5 rounded border border-white/5 inline-block w-fit text-left text-sky-100"
            >
              Role Shift Interval: <span className="font-bold text-yellow-350">{formatTo12Hour(activeSlot.startTime)} – {formatTo12Hour(activeSlot.endTime)}</span> (EST)
            </motion.div>
          )}
        </div>

        {/* NEXT UP IN SCHEDULE */}
        <div className="flex-1 bg-black/20 backdrop-blur-xs border border-white/5 p-4 rounded-xl z-10 flex flex-col justify-between text-center lg:text-left transition-all hover:bg-black/30">
          <div>
            <span className="inline-flex items-center gap-1 bg-amber-500 text-white font-bold text-[10px] tracking-widest px-2 py-0.5 rounded uppercase shadow-xs">
              Next Up
            </span>
            <h3 className="text-xs font-extrabold tracking-widest uppercase text-amber-100/90 mt-3">Next Supervisor up:</h3>
            <AnimatePresence mode="wait">
              <motion.div
                key={nextSlot ? nextSlot.agent : "empty"}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3 }}
                className="text-2xl font-black font-display tracking-tight mt-1 text-amber-350"
              >
                {nextSlot ? nextSlot.agent : "End of Schedule Day"}
              </motion.div>
            </AnimatePresence>
          </div>
          {nextSlot ? (
            <div className="text-[11px] opacity-90 mt-2 font-mono bg-black/20 p-1 px-2.5 rounded border border-white/5 inline-block w-fit text-left text-amber-100">
              Role Shift Interval: <span className="font-bold text-amber-300">{formatTo12Hour(nextSlot.startTime)} – {formatTo12Hour(nextSlot.endTime)}</span> (EST)
            </div>
          ) : (
            <div className="text-[11px] opacity-75 mt-2 font-mono italic">
              No further shifts scheduled for today
            </div>
          )}
        </div>

        {/* TIME RETENTION BLOCKS COUNTER */}
        <div className="flex flex-col justify-center items-center bg-black/35 backdrop-blur border border-white/10 p-5 rounded-xl min-w-[280px] text-center z-10 w-full lg:w-auto gap-3 transition-all hover:bg-black/45">
          <div className="w-full text-center">
            <span className="text-[10px] font-black tracking-widest uppercase opacity-85 text-sky-200 mb-1.5 block">Shift Time Left (Expires):</span>
            {activeSlot ? (
              <div className="flex items-center gap-1.5 justify-center font-mono">
                <div className="text-center">
                  <span className="text-2xl font-bold font-mono text-white">{timeLeftText.hours}</span>
                  <div className="text-[8px] uppercase tracking-wider opacity-65">Hrs</div>
                </div>
                <span className="text-xl font-light opacity-50">:</span>
                <div className="text-center">
                  <span className="text-2xl font-bold font-mono text-white">{timeLeftText.minutes}</span>
                  <div className="text-[8px] uppercase tracking-wider opacity-65">Mins</div>
                </div>
                <span className="text-xl font-light opacity-50">:</span>
                <div className="text-center">
                  <span className="text-2xl font-bold font-mono text-white">{timeLeftText.seconds}</span>
                  <div className="text-[8px] uppercase tracking-wider opacity-65">Secs</div>
                </div>
              </div>
            ) : (
              <span className="text-[11px] text-slate-350 italic font-medium block mt-1">No active shift running</span>
            )}

            {activeSlot && (
              <div className="w-full mt-2.5">
                <div className="flex justify-between text-[9px] opacity-75 mb-1 font-bold">
                  <span>Shift Progress:</span>
                  <span>{progressPercent}%</span>
                </div>
                <div className="h-1.5 w-full bg-white/20 rounded-full overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${progressPercent}%` }}
                    className="h-full bg-gradient-to-r from-green-400 to-green-600 rounded-full transition-all duration-1000"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Roster day filter options */}
      <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm animate-fade-in">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-5 border-b border-slate-100 dark:border-slate-900 pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full justify-between">
            <h4 className="font-bold text-gray-700 dark:text-gray-300 uppercase text-xs tracking-wider flex items-center gap-1.5">
              📅 Floor shifts coordinates roster
            </h4>
            <div className="flex flex-wrap items-center gap-2 mt-2 sm:mt-0 w-full sm:w-auto">
              <div className="relative flex-1 sm:flex-none sm:w-60">
                <span className="absolute inset-y-0 left-0 flex items-center pl-2.5 pointer-events-none text-slate-400 dark:text-slate-500">
                  <i className="fas fa-search text-[10px]" />
                </span>
                <input
                  type="text"
                  placeholder="Search supervisor name..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-7 pr-7 py-1 w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500 font-medium transition-all shadow-2xs"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery("")}
                    className="absolute inset-y-0 right-0 flex items-center pr-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    <i className="fas fa-times-circle text-[10px]" />
                  </button>
                )}
              </div>
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => setRosterVisible(!rosterVisible)}
                className="text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:text-sky-800 dark:hover:text-sky-300 flex items-center gap-1.5 px-3 py-1 rounded-xl bg-sky-50 dark:bg-slate-900 border border-sky-100 dark:border-slate-800 transition-all cursor-pointer shadow-2xs"
              >
                {rosterVisible ? (
                  <>
                    <i className="fas fa-eye-slash" /> Hide Roster
                  </>
                ) : (
                  <>
                    <i className="fas fa-eye" /> Show Roster
                  </>
                )}
              </motion.button>
            </div>
          </div>
          
          <AnimatePresence>
            {rosterVisible && (
              <motion.div 
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                className="flex flex-wrap gap-1"
              >
                <button
                  onClick={() => setFilterDay("all")}
                  className={`py-1.5 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${filterDay === "all" ? "bg-sky-600 text-white shadow-sm" : "hover:bg-slate-200 dark:hover:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500"}`}
                >
                  All Days
                </button>
                {DAYS.map(day => (
                  <button
                    key={day}
                    onClick={() => setFilterDay(day)}
                    className={`py-1.5 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${filterDay === day ? "bg-sky-600 text-white shadow-sm" : "hover:bg-slate-200 dark:hover:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500"}`}
                  >
                    {DAY_LABELS[day as keyof typeof DAY_LABELS]}
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <AnimatePresence initial={false}>
          {rosterVisible && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.35, ease: "easeInOut" }}
              className="overflow-hidden"
            >
              {loading ? (
                <div className="text-center py-12">
                  <div className="animate-spin inline-block w-8 h-8 border-4 border-slate-200 border-t-sky-500 rounded-full" />
                  <p className="text-xs text-slate-400 mt-2 font-bold">Connecting roster sheets...</p>
                </div>
              ) : (
                <div className="overflow-x-auto border border-gray-200 dark:border-slate-850 rounded-xl">
                  <table className="w-full text-xs text-left border-collapse min-w-[700px]">
                    <thead>
                      <tr className="bg-slate-100 dark:bg-slate-950 font-bold border-b border-gray-200 dark:border-slate-800 text-slate-700 dark:text-slate-300">
                        <th className="p-3 w-24">Shift Time</th>
                        {DAYS.map(day => {
                          const isFiltered = filterDay !== "all" && filterDay !== day;
                          return (
                            <th
                              key={day}
                              className={`p-3 text-center transition-all ${isFiltered ? "opacity-25" : "bg-sky-50/20"}`}
                            >
                              {day}
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-slate-850">
                      {roster.map((slot, i) => (
                        <motion.tr 
                          key={i} 
                          initial={{ opacity: 0, y: 5 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.2, delay: Math.min(i * 0.015, 0.2) }}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="p-3 font-bold text-sky-600 dark:text-sky-400 font-mono bg-sky-50/30 dark:bg-slate-950/20 text-center select-none">
                            {formatTo12Hour(slot.time)}
                          </td>
                          {DAYS.map(day => {
                            let agent = slot[day] || "";
                            const isMerged = agent.startsWith("__MERGED__");
                            if (isMerged) {
                              agent = agent.replace("__MERGED__", "");
                            }
                            const isFiltered = filterDay !== "all" && filterDay !== day;
                            
                            // Live matching indicators
                            const estDayStr = new Date().toLocaleString("en-US", {
                              timeZone: "America/New_York",
                              weekday: "long"
                            });
                            const isAgentActive = activeSlot && activeSlot.agent === agent && estDayStr === day;
                            
                            // Search filter queries
                            const matchesSearch = searchQuery && agent.toLowerCase().includes(searchQuery.toLowerCase());
                            const dimDueToSearch = searchQuery && !matchesSearch;

                            return (
                              <td
                                key={day}
                                className={`p-3 text-center transition-all duration-200 ${isFiltered ? "opacity-25" : ""} ${isAgentActive ? "bg-emerald-500/10 dark:bg-emerald-500/5 font-extrabold border-2 border-emerald-500/80 rounded-xl" : ""} ${dimDueToSearch ? "opacity-15 blur-[0.5px]" : ""} ${matchesSearch ? "bg-amber-500/20 text-amber-900 dark:text-amber-200 font-extrabold border border-amber-500/45 rounded-xl scale-[1.01]" : ""} ${isMerged ? "text-gray-400 opacity-60 font-medium" : "font-semibold text-slate-800 dark:text-white"}`}
                              >
                                {isAgentActive ? (
                                  <span className="inline-flex items-center gap-1 bg-emerald-500 text-white font-black text-[10px] px-2.5 py-1 rounded-full shadow-sm animate-pulse">
                                    <span className="w-1.5 h-1.5 bg-white rounded-full animate-ping" />
                                    {agent}
                                  </span>
                                ) : matchesSearch ? (
                                  <span className="bg-amber-500 text-slate-950 dark:text-slate-950 font-black px-2.5 py-0.5 rounded shadow-sm">
                                    {agent}
                                  </span>
                                ) : agent ? (
                                  agent
                                ) : (
                                  "—"
                                )}
                              </td>
                            );
                          })}
                        </motion.tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
