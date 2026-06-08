import React, { useState, useEffect } from "react";
import { RosterSlot } from "../types";
import { getRosterData } from "../services/googleService";

interface RosterBoardProps {
  token: string;
  onAlert: (msg: string, type: "success" | "error" | "info") => void;
}

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const DAY_LABELS = { Monday: "Mon", Tuesday: "Tue", Wednesday: "Wed", Thursday: "Thu", Friday: "Fri", Saturday: "Sat", Sunday: "Sun" };

export default function RosterBoard({ token, onAlert }: RosterBoardProps) {
  const [loading, setLoading] = useState(false);
  const [roster, setRoster] = useState<RosterSlot[]>([]);
  const [filterDay, setFilterDay] = useState<string>("all");
  const [currentTimeEST, setCurrentTimeEST] = useState("");
  const [activeSlot, setActiveSlot] = useState<any | null>(null);
  const [nextSlot, setNextSlot] = useState<any | null>(null);
  const [timeLeftText, setTimeLeftText] = useState({ hours: "00", minutes: "00", seconds: "00" });
  const [progressPercent, setProgressPercent] = useState(0);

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

      const dayIdx = now.getDay();
      const currentDayName = DAYS[dayIdx === 0 ? 6 : dayIdx - 1]; // EST Day Name offset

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

      // Compute Countdown values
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
    <div className="bg-white dark:bg-slate-900 border-2 border-sky-600 rounded-3xl p-6 shadow-xl font-sans text-slate-800 dark:text-slate-100">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center border-b-3 border-sky-600 pb-4 mb-6">
        <h2 className="text-2xl font-black font-display text-sky-600 flex items-center gap-2">
          <i className="fas fa-business-time" /> AGM Floor Support Supervisor Board
        </h2>
        <button
          onClick={fetchRoster}
          className="bg-sky-50 dark:bg-slate-800 hover:bg-sky-100 text-sky-600 dark:text-sky-400 font-bold text-xs py-2 px-4 rounded-xl border border-sky-200 dark:border-slate-700"
        >
          <i className="fas fa-sync" /> Refresh Schedule
        </button>
      </div>

      {/* LIVE PROGRESS BOARD PANEL */}
      <div className="bg-gradient-to-r from-sky-800 to-sky-955 text-white p-6 rounded-2xl shadow-md mb-8 flex flex-col md:flex-row items-center justify-between gap-6 relative overflow-hidden">
        <div className="flex-1 text-center md:text-left z-10">
          <span className="inline-flex items-center gap-1.5 bg-green-500 text-white font-bold text-[10px] tracking-widest px-3 py-1 rounded-full uppercase shadow">
            <span className="w-2.5 h-2.5 bg-white rounded-full animate-ping" /> Live Status
          </span>
          <h3 className="text-sm font-semibold tracking-widest uppercase opacity-75 mt-3">Active Floor Support:</h3>
          <div className="text-3xl font-black font-display tracking-tight mt-1 text-yellow-350">
            {activeSlot ? activeSlot.agent : "No Active Duty supervisor"}
          </div>
          {activeSlot && (
            <div className="text-xs opacity-90 mt-2 font-mono">
              Role Shift Interval: {activeSlot.startTime} – {activeSlot.endTime} (EST)
            </div>
          )}
        </div>

        {/* TIME RETENTION BLOCKS COUNTER */}
        <div className="flex flex-col items-center bg-black/35 backdrop-blur border border-white/10 p-4 rounded-xl min-w-[240px] text-center z-10 w-full md:w-auto">
          <span className="text-[10px] font-bold tracking-widest uppercase opacity-75 mb-2">Shift Time Left:</span>
          <div className="flex items-center gap-1.5 justify-center font-mono">
            <div className="text-center">
              <span className="text-3xl font-bold font-mono">{timeLeftText.hours}</span>
              <div className="text-[9px] uppercase opacity-75">Hrs</div>
            </div>
            <span className="text-2xl font-light opacity-50">:</span>
            <div className="text-center">
              <span className="text-3xl font-bold font-mono">{timeLeftText.minutes}</span>
              <div className="text-[9px] uppercase opacity-75">Mins</div>
            </div>
            <span className="text-2xl font-light opacity-50">:</span>
            <div className="text-center">
              <span className="text-3xl font-bold font-mono">{timeLeftText.seconds}</span>
              <div className="text-[9px] uppercase opacity-75">Secs</div>
            </div>
          </div>

          <div className="w-full mt-4">
            <div className="flex justify-between text-[10px] opacity-75 mb-1 font-bold">
              <span>Shift Progress:</span>
              <span>{progressPercent}%</span>
            </div>
            <div className="h-2 w-full bg-white/20 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-green-400 to-green-600 rounded-full transition-all duration-1000"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Roster day filter options */}
      <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-4">
          <h4 className="font-bold text-gray-700 dark:text-gray-300 uppercase text-xs tracking-wider">
            📅 Floor shifts coordinates roster
          </h4>
          <div className="flex flex-wrap gap-1">
            <button
              onClick={() => setFilterDay("all")}
              className={`py-1.5 px-3 rounded-lg text-xs font-bold transition-all ${filterDay === "all" ? "bg-sky-600 text-white shadow-sm" : "hover:bg-slate-200 dark:hover:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500"}`}
            >
              All Days
            </button>
            {DAYS.map(day => (
              <button
                key={day}
                onClick={() => setFilterDay(day)}
                className={`py-1.5 px-3 rounded-lg text-xs font-bold transition-all ${filterDay === day ? "bg-sky-600 text-white shadow-sm" : "hover:bg-slate-200 dark:hover:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500"}`}
              >
                {DAY_LABELS[day as keyof typeof DAY_LABELS]}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="text-center py-12">
            <div className="animate-spin inline-block w-8 h-8 border-4 border-slate-200 border-t-sky-500 rounded-full" />
            <p className="text-xs text-slate-400 mt-2">Connecting roster sheets...</p>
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
                  <tr key={i} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="p-3 font-bold text-sky-600 dark:text-sky-400 font-mono bg-sky-50/30 dark:bg-slate-950/20 text-center">
                      {slot.time}
                    </td>
                    {DAYS.map(day => {
                      let agent = slot[day] || "";
                      const isMerged = agent.startsWith("__MERGED__");
                      if (isMerged) {
                        agent = agent.replace("__MERGED__", "");
                      }
                      const isFiltered = filterDay !== "all" && filterDay !== day;

                      return (
                        <td
                          key={day}
                          className={`p-3 text-center transition-all ${isFiltered ? "opacity-25" : ""} ${isMerged ? "text-gray-400 opacity-60" : "font-semibold text-slate-800 dark:text-white"}`}
                        >
                          {agent ? agent : "—"}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
