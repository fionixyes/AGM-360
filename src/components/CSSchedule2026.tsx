import React, { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  getScheduleCS2026Raw, 
  saveCSAttendanceLog 
} from "../services/googleService";
import { 
  Calendar, 
  Users, 
  Clock, 
  Download, 
  Check, 
  X, 
  Search, 
  RefreshCw, 
  Sliders, 
  Copy, 
  FileText, 
  HelpCircle,
  TrendingUp,
  AlertCircle,
  Coffee,
  Utensils,
  Play,
  ExternalLink
} from "lucide-react";

interface CSSchedule2026Props {
  token: string;
  onAlert: (msg: string, type: "success" | "error" | "info") => void;
}

// Country mapping details explicitly targeting SV, NG, JM, PH and displaying flags
function parseCountry(countryStr: string) {
  const norm = String(countryStr || "").trim().toUpperCase();
  // Strip non-alphabetic chars for clean code matching
  const cleanCode = norm.replace(/[^A-Z]/g, "");

  if (cleanCode === "SV" || norm.includes("SV") || norm.includes("SALVADOR")) {
    return { name: "El Salvador", flag: "🇸🇻" };
  }
  if (cleanCode === "NG" || norm.includes("NG") || norm.includes("NIGERIA")) {
    return { name: "Nigeria", flag: "🇳🇬" };
  }
  if (cleanCode === "JM" || norm.includes("JM") || norm.includes("JAMAICA")) {
    return { name: "Jamaica", flag: "🇯🇲" };
  }
  if (cleanCode === "PH" || norm.includes("PH") || norm.includes("PHILIPPINES") || norm.includes("PHIL")) {
    return { name: "Philippines", flag: "🇵🇭" };
  }
  if (cleanCode === "NI" || cleanCode === "NIC" || norm.includes("NICARAGUA") || norm.includes("NICARAGUAN")) {
    return { name: "Nicaragua", flag: "🇳🇮" };
  }
  
  // Extra mapping resilience for common countries
  const lower = norm.toLowerCase();
  if (lower.includes("united states") || lower === "usa" || lower === "us") return { name: "USA", flag: "🇺🇸" };
  if (lower.includes("honduras")) return { name: "Honduras", flag: "🇭🇳" };
  if (lower.includes("colombia")) return { name: "Colombia", flag: "🇨🇴" };
  if (lower.includes("india")) return { name: "India", flag: "🇮🇳" };
  if (lower.includes("ukraine")) return { name: "Ukraine", flag: "🇺🇦" };
  if (lower.includes("canada")) return { name: "Canada", flag: "🇨🇦" };
  
  return { name: countryStr || "Unknown", flag: "🏳️" };
}

interface AgentSchedule {
  name: string;
  country: string;
  flag: string;
  schedules: {
    [day: string]: {
      raw: string;
      shiftStart: number | null; // minutes from midnight
      shiftEnd: number | null;   // minutes from midnight
      breaks: { start: number; end: number }[]; // minutes from midnight
      lunch: { start: number; end: number } | null; // minutes from midnight
    };
  };
}

interface ColInfo {
  index: number;
  day: string;
  type: "shift" | "break" | "lunch";
  headerText: string;
  headerTime: { start: number | null; end: number | null } | null;
}

export default function CSSchedule2026({ token, onAlert }: CSSchedule2026Props) {
  const [loading, setLoading] = useState(false);
  const [rawData, setRawData] = useState<any[][] | null>(null);
  const [agents, setAgents] = useState<AgentSchedule[]>([]);
  const [currentTime, setCurrentTime] = useState(new Date());
  
  // Navigation states
  const [scheduleView, setScheduleView] = useState<"first" | "second">("first");
  const [activeTab, setActiveTab] = useState<"schedules" | "attendance">("schedules");
  const [activeDay, setActiveDay] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRepFilter, setSelectedRepFilter] = useState<string>("all");
  
  // Custom manual time override (optional slider for debugging/demo)
  const [timeOverrideActive, setTimeOverrideActive] = useState(false);
  const [overrideMinutes, setOverrideMinutes] = useState(720); // 12:00 PM

  // Attendance tracker state
  const [attendanceStatuses, setAttendanceStatuses] = useState<{ [agentName: string]: "Logged In" | "Offline" | "Sick" | "NCNS-No Call No Show" | "Personal / Emergency" | "Technical Issue" | "Power Outage" | "Vacation" | "Day Off" }>({});
  const [isFloorListMinimized, setIsFloorListMinimized] = useState(false);
  
  // Show Mapping Settings toggle
  const [showSettings, setShowSettings] = useState(false);

  const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  
  // Tick time
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Determine current EST day and time
  const currentEstInfo = useMemo(() => {
    const estString = currentTime.toLocaleString("en-US", { timeZone: "America/New_York" });
    const estDate = new Date(estString);
    const dayIndex = estDate.getDay(); // 0 is Sunday, 1 is Monday etc.
    const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const estDayName = dayNames[dayIndex];
    
    // Total minutes from midnight
    const estMinutes = estDate.getHours() * 60 + estDate.getMinutes();
    
    // Time string format 12 hour
    const timeFormatted = estDate.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true });
    
    return {
      dayName: estDayName,
      minutes: estMinutes,
      timeFormatted,
      estDate
    };
  }, [currentTime]);

  // Set the default view day to today
  useEffect(() => {
    if (currentEstInfo.dayName && !activeDay) {
      setActiveDay(currentEstInfo.dayName);
    }
  }, [currentEstInfo.dayName]);

  // Parse time like "9:00 AM", "6:00 PM", "13:00", "08:00" into minutes from midnight
  const parseTimeToMinutes = (timeStr: string): number | null => {
    if (!timeStr || typeof timeStr !== "string") return null;
    const clean = timeStr.trim().toUpperCase();
    if (clean === "OFF" || clean === "VACATION" || clean === "SICK" || clean === "-") return null;
    
    // 12-hour AM/PM matching
    const ampmMatch = clean.match(/^(\d+):?(\d+)?\s*(AM|PM)$/);
    if (ampmMatch) {
      let hours = parseInt(ampmMatch[1], 10);
      const minutes = ampmMatch[2] ? parseInt(ampmMatch[2], 10) : 0;
      const meridiem = ampmMatch[3];
      
      if (meridiem === "PM" && hours < 12) hours += 12;
      if (meridiem === "AM" && hours === 12) hours = 0;
      return hours * 60 + minutes;
    }
    
    // 24-hour HH:MM matching
    const militaryMatch = clean.match(/^(\d{1,2}):(\d{2})$/);
    if (militaryMatch) {
      const hours = parseInt(militaryMatch[1], 10);
      const minutes = parseInt(militaryMatch[2], 10);
      return hours * 60 + minutes;
    }

    // Direct hour number check
    const singleHourMatch = clean.match(/^(\d{1,2})$/);
    if (singleHourMatch) {
      return parseInt(singleHourMatch[1], 10) * 60;
    }
    
    return null;
  };

  // Helper to parse interval range like "9:00 AM - 6:00 PM"
  const parseInterval = (rangeStr: string) => {
    if (!rangeStr || typeof rangeStr !== "string") return { start: null, end: null, duration: null };
    const clean = rangeStr.toUpperCase().trim();
    if (clean === "OFF" || clean === "VACATION" || clean === "SICK" || clean === "-") {
      return { start: null, end: null, duration: null };
    }
    const parts = clean.split("-");
    if (parts.length === 2) {
      const start = parseTimeToMinutes(parts[0]);
      const end = parseTimeToMinutes(parts[1]);
      if (start !== null && end !== null) {
        let duration = end - start;
        if (duration < 0) duration += 24 * 60; // overnight shifts
        return { start, end, duration };
      }
    } else {
      const single = parseTimeToMinutes(clean);
      if (single !== null) {
        return { start: single, end: null, duration: null };
      }
    }
    return { start: null, end: null, duration: null };
  };

  // Process and analyze raw rows
  const processSheetData = (rows: any[][]) => {
    if (!rows || rows.length < 2) return;
    
    // We parse the headers dynamically from columns D to AC (column index 3 to 28)
    const colInfos: ColInfo[] = [];
    let lastDay = "";

    for (let c = 3; c <= 28; c++) {
      // Row 1 (index 0) has the Day Names
      const dayVal = rows[0] && rows[0][c] ? String(rows[0][c]).trim() : "";
      if (dayVal) {
        const normalized = dayVal.toLowerCase();
        let matchedDay = "";
        if (normalized.includes("mon")) matchedDay = "Monday";
        else if (normalized.includes("tue")) matchedDay = "Tuesday";
        else if (normalized.includes("wed")) matchedDay = "Wednesday";
        else if (normalized.includes("thu")) matchedDay = "Thursday";
        else if (normalized.includes("fri")) matchedDay = "Friday";
        else if (normalized.includes("sat")) matchedDay = "Saturday";
        else if (normalized.includes("sun")) matchedDay = "Sunday";
        
        if (matchedDay) {
          lastDay = matchedDay;
        }
      }
      
      if (!lastDay) continue;

      // Row 2 (index 1) has the Break & Lunch time header
      const headerText = rows[1] && rows[1][c] ? String(rows[1][c]).trim() : "";
      const headerLower = headerText.toLowerCase();

      // Parse the time interval in the header (e.g. "11:00 AM" or "1:00 PM - 2:00 PM")
      const interval = parseInterval(headerText);
      
      let type: "shift" | "break" | "lunch" = "shift";
      if (headerLower.includes("break")) {
        type = "break";
      } else if (headerLower.includes("lunch")) {
        type = "lunch";
      } else if (interval.duration !== null) {
        if (interval.duration > 0 && interval.duration <= 30) {
          type = "break";
        } else if (interval.duration > 30 && interval.duration <= 90) {
          type = "lunch";
        } else {
          type = "shift";
        }
      } else if (interval.start !== null) {
        // Single time in header defaults to break, unless it's explicitly lunch
        type = headerLower.includes("lunch") ? "lunch" : "break";
      } else {
        // Guess based on existing columns for this day
        const dayCols = colInfos.filter(info => info.day === lastDay);
        const hasShift = dayCols.some(info => info.type === "shift");
        if (!hasShift) {
          type = "shift";
        } else {
          const hasLunch = dayCols.some(info => info.type === "lunch");
          type = hasLunch ? "break" : "lunch";
        }
      }

      colInfos.push({
        index: c,
        day: lastDay,
        type,
        headerText,
        headerTime: interval.start !== null ? { start: interval.start, end: interval.end } : null
      });
    }

    const parsedAgents: AgentSchedule[] = [];
    
    // Real representative rows start at row index 2 (A3 on spreadsheet)
    for (let i = 2; i < rows.length; i++) {
      const row = rows[i];
      if (!row) continue;
      
      const rawName = row[0] ? String(row[0]).trim() : "";
      
      // Filter out any row where Name is empty or "NAME"
      if (!rawName || rawName.toUpperCase() === "NAME" || rawName.toUpperCase() === "REPRESENTATIVE" || rawName.toUpperCase() === "AGENT") {
        continue;
      }
      
      const val1 = row[1] ? String(row[1]).trim().toUpperCase() : "";
      const val2 = row[2] ? String(row[2]).trim().toUpperCase() : "";
      
      const isCountry = (val: string) => {
        return ["SV", "NG", "JM", "PH", "EL SALVADOR", "NIGERIA", "JAMAICA", "PHILIPPINES"].includes(val) || 
               val.includes("SALVADOR") || val.includes("NIGERIA") || val.includes("JAMAICA") || val.includes("PHILIPPINES") ||
               val.includes("SV") || val.includes("NG") || val.includes("JM") || val.includes("PH");
      };
      
      let rawCountry = "";
      if (isCountry(val1)) {
        rawCountry = String(row[1]).trim();
      } else if (isCountry(val2)) {
        rawCountry = String(row[2]).trim();
      } else {
        rawCountry = row[1] ? String(row[1]).trim() : (row[2] ? String(row[2]).trim() : "");
      }
      
      const { name: countryName, flag: countryFlag } = parseCountry(rawCountry);
      
      // Initialize daily schedules
      const schedules: { [day: string]: any } = {};
      DAYS.forEach(day => {
        schedules[day] = {
          raw: "OFF",
          shiftStart: null,
          shiftEnd: null,
          breaks: [],
          lunch: null
        };
      });

      // Populate schedule intervals by checking column info mappings
      colInfos.forEach(info => {
        const cellVal = row[info.index] ? String(row[info.index]).trim() : "";
        if (!cellVal || cellVal.toUpperCase() === "OFF" || cellVal === "-" || cellVal.toUpperCase() === "VACATION" || cellVal.toUpperCase() === "SICK") {
          return;
        }

        if (info.type === "shift") {
          const interval = parseInterval(cellVal);
          if (interval.start !== null && interval.end !== null) {
            schedules[info.day].shiftStart = interval.start;
            schedules[info.day].shiftEnd = interval.end;
            schedules[info.day].raw = cellVal;
          }
        } else if (info.type === "break") {
          let start: number | null = null;
          let end: number | null = null;
          const cellInterval = parseInterval(cellVal);
          
          if (cellInterval.start !== null) {
            start = cellInterval.start;
            end = cellInterval.end !== null ? cellInterval.end : start + 15;
          } else if (info.headerTime && info.headerTime.start !== null) {
            start = info.headerTime.start;
            end = info.headerTime.end !== null ? info.headerTime.end : start + 15;
          } else {
            // regex fallback to extract time
            const tMatch = cellVal.match(/(\d+):?(\d+)?\s*(AM|PM)/i);
            if (tMatch) {
              const parsedTime = parseTimeToMinutes(tMatch[0]);
              if (parsedTime !== null) {
                start = parsedTime;
                end = start + 15;
              }
            }
          }

          if (start !== null && end !== null) {
            schedules[info.day].breaks.push({ start, end });
          }
        } else if (info.type === "lunch") {
          let start: number | null = null;
          let end: number | null = null;
          const cellInterval = parseInterval(cellVal);

          if (cellInterval.start !== null) {
            start = cellInterval.start;
            end = cellInterval.end !== null ? cellInterval.end : start + 60;
          } else if (info.headerTime && info.headerTime.start !== null) {
            start = info.headerTime.start;
            end = info.headerTime.end !== null ? info.headerTime.end : start + 60;
          } else {
            // regex fallback
            const tMatch = cellVal.match(/(\d+):?(\d+)?\s*(AM|PM)/i);
            if (tMatch) {
              const parsedTime = parseTimeToMinutes(tMatch[0]);
              if (parsedTime !== null) {
                start = parsedTime;
                end = start + 60;
              }
            }
          }

          if (start !== null && end !== null) {
            schedules[info.day].lunch = { start, end };
          }
        }
      });

      parsedAgents.push({
        name: rawName,
        country: countryName,
        flag: countryFlag,
        schedules
      });
    }

    setAgents(parsedAgents);

    // Bootstrap default attendance
    const initialStatuses: { [key: string]: any } = {};
    parsedAgents.forEach(a => {
      const todaySched = a.schedules[currentEstInfo.dayName];
      const isScheduled = todaySched && todaySched.shiftStart !== null;
      initialStatuses[a.name] = isScheduled ? "Logged In" : "Offline";
    });
    
    setAttendanceStatuses(prev => ({
      ...initialStatuses,
      ...prev
    }));
  };

  // Fetch CS sheet data 
  const fetchSchedules = async () => {
    setLoading(true);
    try {
      const data = await getScheduleCS2026Raw(token);
      if (data && data.length > 0) {
        setRawData(data);
        processSheetData(data);
      } else {
        onAlert("CS Schedule sheet could not be fetched or is empty.", "info");
      }
    } catch (err: any) {
      console.error(err);
      onAlert("Failed to fetch CS Schedule 2026: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      fetchSchedules();
    }
  }, [token]);

  // Determine active minutes
  const displayMinutes = timeOverrideActive ? overrideMinutes : currentEstInfo.minutes;
  
  // Format the clock timestamp (Force vibrant Red text style)
  const displayTimeFormatted = useMemo(() => {
    const totalMins = timeOverrideActive ? overrideMinutes : currentEstInfo.minutes;
    const hours = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    const ampm = hours >= 12 ? "PM" : "AM";
    const dispHours = hours % 12 === 0 ? 12 : hours % 12;
    const suffix = timeOverrideActive ? " (DEMO OVERRIDE)" : "";
    return `${dispHours}:${String(mins).padStart(2, "0")} ${ampm} EST${suffix}`;
  }, [timeOverrideActive, overrideMinutes, currentEstInfo]);

  // Active agents for the selected day
  const activeDayAgents = useMemo(() => {
    return agents.filter(a => {
      const daySched = a.schedules[activeDay];
      return daySched && daySched.shiftStart !== null;
    });
  }, [agents, activeDay]);

  // Compute coverage metrics
  const stats = useMemo(() => {
    let totalRostered = activeDayAgents.length;
    let onFloorNow = 0;
    let onBreakNow = 0;
    let onLunchNow = 0;

    activeDayAgents.forEach(a => {
      const daySched = a.schedules[activeDay];
      if (!daySched || daySched.shiftStart === null || daySched.shiftEnd === null) return;
      
      const start = daySched.shiftStart;
      const end = daySched.shiftEnd;
      
      if (displayMinutes >= start && displayMinutes < end) {
        const isBreak = daySched.breaks.some(b => displayMinutes >= b.start && displayMinutes < b.end);
        const isLunch = daySched.lunch && displayMinutes >= daySched.lunch.start && displayMinutes < daySched.lunch.end;
        
        if (isBreak) onBreakNow++;
        else if (isLunch) onLunchNow++;
        else onFloorNow++;
      }
    });

    return {
      totalRostered,
      onFloorNow,
      onBreakNow,
      onLunchNow
    };
  }, [activeDayAgents, activeDay, displayMinutes]);

  // Compute Real-time Operations Status Lists ( rers currently in Active, Break, and Lunch )
  const realTimeStatusGroups = useMemo(() => {
    const activeOnFloor: AgentSchedule[] = [];
    const onBreak: AgentSchedule[] = [];
    const onLunch: AgentSchedule[] = [];
    const offlineToday: AgentSchedule[] = [];

    agents.forEach(a => {
      const daySched = a.schedules[activeDay];
      if (!daySched || daySched.shiftStart === null || daySched.shiftEnd === null) {
        offlineToday.push(a);
        return;
      }

      const start = daySched.shiftStart;
      const end = daySched.shiftEnd;

      if (displayMinutes >= start && displayMinutes < end) {
        const isBreak = daySched.breaks.some(b => displayMinutes >= b.start && displayMinutes < b.end);
        const isLunch = daySched.lunch && displayMinutes >= daySched.lunch.start && displayMinutes < daySched.lunch.end;

        if (isBreak) {
          onBreak.push(a);
        } else if (isLunch) {
          onLunch.push(a);
        } else {
          activeOnFloor.push(a);
        }
      } else {
        offlineToday.push(a);
      }
    });

    return {
      activeOnFloor,
      onBreak,
      onLunch,
      offlineToday
    };
  }, [agents, activeDay, displayMinutes]);

  // Search filter
  const filteredAgents = useMemo(() => {
    return agents.filter(a => {
      const matchesSearch = searchQuery === "" || 
        a.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
        a.country.toLowerCase().includes(searchQuery.toLowerCase());
      
      const matchesRep = selectedRepFilter === "all" || a.name === selectedRepFilter;
      return matchesSearch && matchesRep;
    });
  }, [agents, searchQuery, selectedRepFilter]);

  // Timeline agents (only those on-duty/scheduled with an active shift on activeDay)
  const timelineAgents = useMemo(() => {
    return filteredAgents.filter(a => {
      const daySched = a.schedules[activeDay];
      return daySched && daySched.shiftStart !== null && daySched.shiftEnd !== null;
    });
  }, [filteredAgents, activeDay]);

  // Grouped countries
  const groupedAttendance = useMemo(() => {
    const groups: { [country: string]: { flag: string; agents: AgentSchedule[] } } = {};
    
    filteredAgents.forEach(a => {
      const cNorm = a.country.trim();
      if (!groups[cNorm]) {
        groups[cNorm] = {
          flag: a.flag,
          agents: []
        };
      }
      groups[cNorm].agents.push(a);
    });

    return Object.keys(groups).sort().reduce((acc, key) => {
      acc[key] = groups[key];
      return acc;
    }, {} as typeof groups);
  }, [filteredAgents]);

  // Attendance Metrics 
  const attendanceCounts = useMemo(() => {
    let scheduled = activeDayAgents.length;
    let loggedIn = 0;
    let sickLeave: string[] = [];
    const countryCounts: { [country: string]: { flag: string; count: number } } = {};

    activeDayAgents.forEach(a => {
      const status = attendanceStatuses[a.name] || "Offline";
      if (status === "Logged In") {
        loggedIn++;
        const cName = a.country.trim();
        if (!countryCounts[cName]) {
          countryCounts[cName] = { flag: a.flag, count: 0 };
        }
        countryCounts[cName].count++;
      } else if (status === "Sick Leave" || status === "Sick") {
        sickLeave.push(a.name.split(" ")[0]);
      }
    });

    return {
      scheduled,
      loggedIn,
      sickLeave,
      countryCounts
    };
  }, [activeDayAgents, attendanceStatuses]);

  // Copy Slack/Email instant report text format
  const generatedReportText = useMemo(() => {
    const roundedHourStr = currentTime.toLocaleTimeString("en-US", { hour: "numeric", hour12: true, timeZone: "America/New_York" });
    
    let text = `📢 CS ATTENDANCE REPORT (${roundedHourStr} EST)\n`;
    text += `━━━━━━━━━━━━━━━━━━━━━\n`;
    text += `👥 Logged In: ${attendanceCounts.loggedIn} / ${attendanceCounts.scheduled} Scheduled Agents\n\n`;
    
    text += `🏳️ GROUPED BY COUNTRY:\n`;
    Object.keys(attendanceCounts.countryCounts).forEach(c => {
      const record = attendanceCounts.countryCounts[c];
      text += ` • ${record.flag} ${c}: ${record.count} Active\n`;
    });
    text += `\n`;

    // Only add a comment on the bottom for these custom status categories when selected
    const sickList: string[] = [];
    const ncnsList: string[] = [];
    const personalList: string[] = [];
    const techList: string[] = [];
    const powerList: string[] = [];

    activeDayAgents.forEach(a => {
      const status = attendanceStatuses[a.name];
      if (status === "Sick" || status === "Sick Leave") {
        sickList.push(a.name);
      } else if (status === "NCNS-No Call No Show") {
        ncnsList.push(a.name);
      } else if (status === "Personal / Emergency") {
        personalList.push(a.name);
      } else if (status === "Technical Issue") {
        techList.push(a.name);
      } else if (status === "Power Outage") {
        powerList.push(a.name);
      }
    });

    let remarksBlock = "";
    if (sickList.length > 0) {
      remarksBlock += `🤒 Sick: ${sickList.join(", ")}\n`;
    }
    if (ncnsList.length > 0) {
      remarksBlock += `⚠️ NCNS-No Call No Show: ${ncnsList.join(", ")}\n`;
    }
    if (personalList.length > 0) {
      remarksBlock += `🚨 Personal / Emergency: ${personalList.join(", ")}\n`;
    }
    if (techList.length > 0) {
      remarksBlock += `💻 Technical Issue: ${techList.join(", ")}\n`;
    }
    if (powerList.length > 0) {
      remarksBlock += `🔌 Power Outage: ${powerList.join(", ")}\n`;
    }

    if (remarksBlock) {
      text += `📝 ATTENDANCE REMARKS:\n` + remarksBlock;
    }

    return text.trim();
  }, [attendanceCounts, currentTime, attendanceStatuses, activeDayAgents]);

  const copyReportToClipboard = () => {
    navigator.clipboard.writeText(generatedReportText);
    onAlert("Instant attendance report copied!", "success");
  };

  const markAllLoggedIn = () => {
    const updated = { ...attendanceStatuses };
    activeDayAgents.forEach(a => {
      updated[a.name] = "Logged In";
    });
    setAttendanceStatuses(updated);
    onAlert("All scheduled reps marked as Logged In", "info");
  };

  const markAllOffline = () => {
    const updated = { ...attendanceStatuses };
    activeDayAgents.forEach(a => {
      updated[a.name] = "Offline";
    });
    setAttendanceStatuses(updated);
    onAlert("All scheduled reps marked as Offline", "info");
  };

  const exportSnapshot = async () => {
    setLoading(true);
    try {
      const timestamp = new Date().toLocaleString("en-US", { timeZone: "America/New_York" });
      const currentEstTimeStr = currentTime.toLocaleTimeString("en-US", { hour: "numeric", hour12: true, timeZone: "America/New_York" });
      const reportName = `HC snapshot (${currentEstTimeStr} EST)`;
      
      const loggedInNames = activeDayAgents
        .filter(a => attendanceStatuses[a.name] === "Logged In")
        .map(a => a.name)
        .join(", ");
        
      const absentNames = activeDayAgents
        .filter(a => attendanceStatuses[a.name] !== "Logged In")
        .map(a => `${a.name} (${attendanceStatuses[a.name] || "Offline"})`)
        .join(", ");

      const rowValues = [
        timestamp,
        reportName,
        attendanceCounts.scheduled,
        attendanceCounts.loggedIn,
        generatedReportText,
        loggedInNames,
        absentNames
      ];

      await saveCSAttendanceLog(rowValues, token);
      onAlert("Attendance log exported to Google Sheets successfully!", "success");
    } catch (err: any) {
      console.error(err);
      onAlert("Export error: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const getAgentStatusText = (agent: AgentSchedule, day: string, mins: number) => {
    const daySched = agent.schedules[day];
    if (!daySched || daySched.shiftStart === null || daySched.shiftEnd === null) return "Offline";
    if (mins < daySched.shiftStart || mins >= daySched.shiftEnd) return "Offline";
    
    const isBreak = daySched.breaks.some(b => mins >= b.start && mins < b.end);
    if (isBreak) return "On Break";
    
    const isLunch = daySched.lunch && mins >= daySched.lunch.start && mins < daySched.lunch.end;
    if (isLunch) return "On Lunch";
    
    return "Active";
  };

  return (
    <div className="bg-slate-950 text-slate-100 border-2 border-sky-500 rounded-3xl p-6 shadow-2xl shadow-sky-500/10 w-full mx-auto font-sans flex flex-col gap-6 animate-fadeIn">
      
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center border-b border-sky-950 pb-4 gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-sky-950/50 rounded-xl text-sky-400 border border-sky-900/50">
              <Calendar className="w-6 h-6 text-sky-400" />
            </div>
            <div>
              <h3 className="text-xl font-extrabold text-sky-400 tracking-tight flex items-center gap-2">
                CS Schedule 2026
              </h3>
              <p className="text-xs text-slate-400 font-medium">
                Live Support Coverage Operations & Real-time Attendance Snapshot.
              </p>
            </div>
          </div>
        </div>

        {/* Main View Mode Selector (First View vs Second View) */}
        <div className="flex bg-slate-900 p-1.5 rounded-2xl border border-sky-900/60 self-stretch lg:self-auto gap-1">
          <button
            onClick={() => setScheduleView("first")}
            className={`flex-1 lg:flex-initial py-2 px-5 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              scheduleView === "first"
                ? "bg-sky-500 text-slate-950 shadow-md font-extrabold"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Calendar className="w-3.5 h-3.5" /> First View
          </button>
          <button
            onClick={() => setScheduleView("second")}
            className={`flex-1 lg:flex-initial py-2 px-5 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              scheduleView === "second"
                ? "bg-sky-500 text-slate-950 shadow-md font-extrabold"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <FileText className="w-3.5 h-3.5" /> Second View
          </button>
        </div>
      </div>

      {/* FIRST VIEW CONTENT */}
      {scheduleView === "first" && (
        <div className="flex flex-col gap-6">
          {/* Sub-Tab Swappers for First View */}
          <div className="flex flex-col sm:flex-row bg-slate-900/80 p-2 rounded-2xl border border-sky-950/60 items-start sm:items-center justify-between gap-3">
            <span className="text-xs font-extrabold text-sky-400/90 pl-3">Dashboard Sections:</span>
            <div className="flex gap-1.5 self-stretch sm:self-auto">
              <button
                onClick={() => setActiveTab("schedules")}
                className={`flex-1 sm:flex-initial py-2 px-4 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  activeTab === "schedules"
                    ? "bg-sky-500 text-slate-950 shadow font-extrabold"
                    : "bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800"
                }`}
              >
                <Calendar className="w-3.5 h-3.5" /> Operations Timeline
              </button>
              <button
                onClick={() => setActiveTab("attendance")}
                className={`flex-1 sm:flex-initial py-2 px-4 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  activeTab === "attendance"
                    ? "bg-sky-500 text-slate-950 shadow font-extrabold"
                    : "bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800"
                }`}
              >
                <Users className="w-3.5 h-3.5" /> Attendance Roster
              </button>
            </div>
          </div>

      {/* Control Action Widgets Bar */}
      <div className="flex flex-col xl:flex-row justify-between gap-4 bg-slate-900/60 p-4 rounded-2xl border border-sky-950/40">
        
        {/* Search, Filters */}
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative min-w-[240px] flex-1 sm:flex-initial">
            <Search className="w-4 h-4 text-sky-500/70 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search representative name or country..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-950 text-slate-100 border border-sky-900/50 rounded-xl pl-10 pr-4 py-2 text-xs focus:ring-2 focus:ring-sky-500 outline-none text-slate-200"
            />
          </div>

          {activeTab === "schedules" && (
            <select
              value={selectedRepFilter}
              onChange={(e) => setSelectedRepFilter(e.target.value)}
              className="bg-slate-950 text-slate-300 border border-sky-900/50 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-sky-500 outline-none"
            >
              <option value="all">All Representatives</option>
              {agents.map(a => (
                <option key={a.name} value={a.name}>{a.flag} {a.name}</option>
              ))}
            </select>
          )}

          <button
            onClick={fetchSchedules}
            disabled={loading}
            className="flex items-center gap-1.5 bg-sky-950/30 hover:bg-sky-900/40 text-sky-400 font-extrabold text-xs px-4 py-2.5 rounded-xl border border-sky-900/60 transition-all disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Reload Sheet
          </button>
        </div>

        {/* Current Time Stamp - MUST BE RED */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
          <div className="flex items-center gap-2 px-4 py-2 bg-rose-950/20 border-2 border-rose-500/80 rounded-xl text-rose-500 font-mono text-xs font-black justify-center animate-pulse">
            <Clock className="w-4 h-4 text-rose-550 shrink-0" />
            <span>{displayTimeFormatted}</span>
          </div>

          <button
            onClick={() => setShowSettings(prev => !prev)}
            className="flex items-center justify-center gap-1.5 bg-slate-950 hover:bg-slate-900 text-sky-400 px-3 py-2 rounded-xl text-xs font-bold border border-sky-900/50"
          >
            <Sliders className="w-3.5 h-3.5" /> Settings
          </button>
        </div>
      </div>

      {/* Map Settings Panel */}
      {showSettings && (
        <motion.div 
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          className="bg-slate-900 p-4 rounded-2xl border border-sky-900/60 flex flex-col gap-4 text-xs"
        >
          <div className="font-bold text-sky-400 flex items-center justify-between">
            <span>⚙️ CS Operation Settings</span>
            <span className="text-[10px] uppercase opacity-75 font-black">Simulation Controls</span>
          </div>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-950 p-3 rounded-xl border border-sky-950">
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="timeOverrideCheck"
                checked={timeOverrideActive}
                onChange={(e) => setTimeOverrideActive(e.target.checked)}
                className="w-4 h-4 rounded text-sky-500 border-sky-900 focus:ring-sky-500 cursor-pointer bg-slate-950"
              />
              <label htmlFor="timeOverrideCheck" className="font-extrabold text-slate-300 cursor-pointer select-none">
                Activate Time Override Slider (Testing coverage & shifts)
              </label>
            </div>
            {timeOverrideActive && (
              <div className="flex-1 max-w-md flex items-center gap-3">
                <input
                  type="range"
                  min="0"
                  max="1439"
                  value={overrideMinutes}
                  onChange={(e) => setOverrideMinutes(parseInt(e.target.value))}
                  className="w-full accent-sky-500 bg-slate-800"
                />
                <span className="font-mono text-xs font-bold shrink-0 bg-sky-950 text-sky-400 px-2 py-1 rounded border border-sky-900">
                  {Math.floor(overrideMinutes / 60)}:{(overrideMinutes % 60).toString().padStart(2, "0")}
                </span>
              </div>
            )}
          </div>
          <p className="text-[10px] text-slate-500 leading-normal">
            The columns D to AC are parsed automatically according to dynamic headers. If Day Name is modified in the sheet, the system automatically realigns.
          </p>
        </motion.div>
      )}

      {/* Roster Timeline View Screen */}
      {activeTab === "schedules" && (
        <div className="space-y-6">
          
          {/* Day Selector Buttons */}
          <div className="flex flex-wrap gap-1 bg-slate-900 p-1 rounded-2xl border border-sky-950/60">
            {DAYS.map(day => {
              const isToday = currentEstInfo.dayName === day;
              const isActive = activeDay === day;
              return (
                <button
                  key={day}
                  onClick={() => setActiveDay(day)}
                  className={`flex-1 min-w-[80px] py-2.5 rounded-xl text-xs font-bold transition-all relative cursor-pointer ${
                    isActive
                      ? "bg-sky-500 text-slate-950 shadow-md font-extrabold"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <span>{day}</span>
                  {isToday && (
                    <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 w-1.5 h-1.5 bg-rose-500 rounded-full" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Core Metrics Cards Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-slate-900 p-4 rounded-2xl border border-sky-950/50 flex flex-col justify-between">
              <span className="text-[10px] text-slate-400 font-extrabold uppercase tracking-widest">Floor Coverage (Now)</span>
              <div className="text-3xl font-black text-sky-400 mt-2 flex items-baseline gap-1">
                {stats.onFloorNow}
                <span className="text-xs text-slate-500 font-normal">Active reps</span>
              </div>
            </div>
            <div className="bg-slate-900 p-4 rounded-2xl border border-sky-950/50 flex flex-col justify-between">
              <span className="text-[10px] text-slate-400 font-extrabold uppercase tracking-widest">In Break (Now)</span>
              <div className="text-3xl font-black text-amber-400 mt-2 flex items-baseline gap-1">
                {stats.onBreakNow}
                <span className="text-xs text-slate-500 font-normal">On floor</span>
              </div>
            </div>
            <div className="bg-slate-900 p-4 rounded-2xl border border-sky-950/50 flex flex-col justify-between">
              <span className="text-[10px] text-slate-400 font-extrabold uppercase tracking-widest">In Lunch (Now)</span>
              <div className="text-3xl font-black text-orange-400 mt-2 flex items-baseline gap-1">
                {stats.onLunchNow}
                <span className="text-xs text-slate-500 font-normal">Eating</span>
              </div>
            </div>
            <div className="bg-slate-900 p-4 rounded-2xl border border-sky-950/50 flex flex-col justify-between">
              <span className="text-[10px] text-slate-400 font-extrabold uppercase tracking-widest">Total Rostered</span>
              <div className="text-3xl font-black text-sky-400 mt-2 flex items-baseline gap-1">
                {stats.totalRostered}
                <span className="text-xs text-slate-500 font-normal">Scheduled today</span>
              </div>
            </div>
          </div>

          {/* Real-time Representatives Break/Lunch Operational Panel (NEW) */}
          <div className="bg-slate-900 border border-sky-950 rounded-2xl p-4 space-y-4">
            <h4 className="text-sm font-extrabold text-sky-400 flex items-center gap-2 border-b border-sky-950 pb-2">
              <Users className="w-4 h-4 text-sky-400" /> Real-time Support Floor Breakdown
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              
              {/* Active on Floor */}
              <div className="bg-slate-950 p-3.5 rounded-xl border border-emerald-950 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <button 
                      onClick={() => setIsFloorListMinimized(!isFloorListMinimized)}
                      className="text-xs font-bold text-emerald-400 flex items-center gap-1.5 hover:text-emerald-300 transition-colors focus:outline-none cursor-pointer"
                    >
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" /> Active on Floor
                      <i className={`fas ${isFloorListMinimized ? 'fa-chevron-right' : 'fa-chevron-down'} text-[10px] ml-1 opacity-75`} />
                    </button>
                    <button 
                      onClick={() => setIsFloorListMinimized(!isFloorListMinimized)}
                      className="text-[10px] bg-emerald-950 hover:bg-emerald-900 transition-all text-emerald-400 px-2 py-0.5 rounded-full border border-emerald-900 font-extrabold cursor-pointer"
                    >
                      {realTimeStatusGroups.activeOnFloor.length} reps
                    </button>
                  </div>
                  
                  {!isFloorListMinimized && (
                    realTimeStatusGroups.activeOnFloor.length === 0 ? (
                      <p className="text-[10px] text-slate-500 italic">No representatives active on the floor currently.</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5 max-h-[300px] overflow-y-auto pr-1">
                        {realTimeStatusGroups.activeOnFloor.map(a => (
                          <span key={a.name} className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-950/45 text-emerald-300 border border-emerald-900/60 rounded-lg text-[10px] font-bold hover:bg-emerald-900/40 transition-colors">
                            <span>{a.flag}</span>
                            <span>{a.name}</span>
                          </span>
                        ))}
                      </div>
                    )
                  )}
                </div>
              </div>

              {/* On Break */}
              <div className="bg-slate-950 p-3.5 rounded-xl border border-amber-950">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                    <Coffee className="w-3.5 h-3.5 text-amber-400" /> On Break
                  </span>
                  <span className="text-xs bg-amber-950 text-amber-400 px-2 py-0.5 rounded-full border border-amber-900 font-extrabold">
                    {realTimeStatusGroups.onBreak.length} reps
                  </span>
                </div>
                {realTimeStatusGroups.onBreak.length === 0 ? (
                  <p className="text-[10px] text-slate-500 italic">No representatives on break currently.</p>
                ) : (
                  <div className="flex flex-col gap-2 max-h-[300px] overflow-y-auto pr-1">
                    {realTimeStatusGroups.onBreak.map(a => {
                      const daySched = a.schedules[activeDay];
                      const activeBreak = daySched?.breaks.find(b => displayMinutes >= b.start && displayMinutes < b.end);
                      const totalBreak = activeBreak ? (activeBreak.end - activeBreak.start) : 15;
                      const spentBreak = activeBreak ? (displayMinutes - activeBreak.start) : 0;
                      const leftBreak = activeBreak ? (activeBreak.end - displayMinutes) : 0;

                      return (
                        <div key={a.name} className="flex flex-col gap-1.5 p-2.5 bg-amber-950/35 text-amber-300 border border-amber-900/45 rounded-xl text-[10px] transition-all hover:bg-amber-950/50">
                          <div className="flex items-center gap-1.5 font-bold">
                            <span>{a.flag}</span>
                            <span className="truncate">{a.name}</span>
                          </div>
                          <div className="grid grid-cols-3 gap-1 text-[9px] text-amber-400/80 font-mono bg-amber-950/60 p-1.5 rounded-lg text-center border border-amber-900/30">
                            <div>
                              <span className="block text-[7px] text-amber-500/80 font-black uppercase tracking-wider mb-0.5">Has</span>
                              <span className="font-bold">{totalBreak}m</span>
                            </div>
                            <div>
                              <span className="block text-[7px] text-amber-500/80 font-black uppercase tracking-wider mb-0.5">Spent</span>
                              <span className="font-bold">{spentBreak}m</span>
                            </div>
                            <div>
                              <span className="block text-[7px] text-amber-500/80 font-black uppercase tracking-wider mb-0.5">Left</span>
                              <span className="font-bold text-amber-200">{leftBreak}m</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* On Lunch */}
              <div className="bg-slate-950 p-3.5 rounded-xl border border-orange-950">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-orange-400 flex items-center gap-1.5">
                    <Utensils className="w-3.5 h-3.5 text-orange-400" /> On Lunch
                  </span>
                  <span className="text-xs bg-orange-950 text-orange-400 px-2 py-0.5 rounded-full border border-orange-900 font-extrabold">
                    {realTimeStatusGroups.onLunch.length} reps
                  </span>
                </div>
                {realTimeStatusGroups.onLunch.length === 0 ? (
                  <p className="text-[10px] text-slate-500 italic">No representatives on lunch currently.</p>
                ) : (
                  <div className="flex flex-col gap-2 max-h-[300px] overflow-y-auto pr-1">
                    {realTimeStatusGroups.onLunch.map(a => {
                      const daySched = a.schedules[activeDay];
                      const activeLunch = daySched?.lunch && (displayMinutes >= daySched.lunch.start && displayMinutes < daySched.lunch.end) ? daySched.lunch : null;
                      const totalLunch = activeLunch ? (activeLunch.end - activeLunch.start) : 60;
                      const spentLunch = activeLunch ? (displayMinutes - activeLunch.start) : 0;
                      const leftLunch = activeLunch ? (activeLunch.end - displayMinutes) : 0;

                      return (
                        <div key={a.name} className="flex flex-col gap-1.5 p-2.5 bg-orange-950/35 text-orange-300 border border-orange-900/45 rounded-xl text-[10px] transition-all hover:bg-orange-950/50">
                          <div className="flex items-center gap-1.5 font-bold">
                            <span>{a.flag}</span>
                            <span className="truncate">{a.name}</span>
                          </div>
                          <div className="grid grid-cols-3 gap-1 text-[9px] text-orange-400/80 font-mono bg-orange-950/60 p-1.5 rounded-lg text-center border border-orange-900/30">
                            <div>
                              <span className="block text-[7px] text-orange-500/80 font-black uppercase tracking-wider mb-0.5">Has</span>
                              <span className="font-bold">{totalLunch}m</span>
                            </div>
                            <div>
                              <span className="block text-[7px] text-orange-500/80 font-black uppercase tracking-wider mb-0.5">Spent</span>
                              <span className="font-bold">{spentLunch}m</span>
                            </div>
                            <div>
                              <span className="block text-[7px] text-orange-500/80 font-black uppercase tracking-wider mb-0.5">Left</span>
                              <span className="font-bold text-orange-200">{leftLunch}m</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

            </div>
          </div>

          {/* Operational Timeline Grid Widget */}
          <div className="border border-sky-950 rounded-2xl overflow-hidden bg-slate-950 shadow-lg relative">
            
            {/* Timeline Hour Titles */}
            <div className="flex bg-slate-900 text-[10px] font-bold text-sky-400 uppercase border-b border-sky-950 p-3 select-none">
              <div className="w-48 shrink-0 pl-2">Representative</div>
              <div className="flex-1 flex justify-between relative pl-4 pr-2 font-mono">
                {Array.from({ length: 19 }).map((_, i) => {
                  const hour = 6 + i;
                  const ampm = hour >= 12 ? (hour === 12 ? "12 PM" : `${hour - 12} PM`) : `${hour} AM`;
                  return (
                    <div key={i} className="text-center w-10 shrink-0 select-none flex flex-col items-center">
                      <span className="hidden sm:inline">{ampm.replace(" ", "")}</span>
                      <span className="sm:hidden">{hour % 12 || 12}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Rep list rows */}
            <div className="divide-y divide-sky-950/50 relative">
              
              {/* CURRENT TIME SLIDER VERTICAL RED LINE INDICATOR */}
              {displayMinutes >= 360 && displayMinutes <= 1440 && (
                <div 
                  className="absolute top-0 bottom-0 z-10 w-0.5 bg-rose-500 pointer-events-none"
                  style={{
                    left: `calc(12rem + (100% - 12rem) * ${(displayMinutes - 360) / 1080})`
                  }}
                >
                  <div className="absolute -top-1.5 -left-1 w-2.5 h-2.5 bg-rose-500 rounded-full animate-ping" />
                  <div className="absolute top-0 -left-1 w-2.5 h-2.5 bg-rose-500 rounded-full" />
                </div>
              )}

              {timelineAgents.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500 font-bold">
                  No representatives match your criteria or are active today.
                </div>
              ) : (
                timelineAgents.map(a => {
                  const daySched = a.schedules[activeDay];
                  const hasShift = daySched && daySched.shiftStart !== null && daySched.shiftEnd !== null;
                  
                  const agentStatus = getAgentStatusText(a, activeDay, displayMinutes);
                  const statusColors: { [k: string]: string } = {
                    "Active": "bg-emerald-950/60 text-emerald-400 border-emerald-900",
                    "On Break": "bg-amber-950/60 text-amber-400 border-amber-900",
                    "On Lunch": "bg-orange-950/60 text-orange-400 border-orange-900",
                    "Offline": "bg-slate-900 text-slate-500 border-slate-800"
                  };

                  return (
                    <div key={a.name} className="flex items-center p-3 hover:bg-slate-900/30 transition-all text-xs border-b border-sky-950/30">
                      
                      {/* Rep details card */}
                      <div className="w-48 shrink-0 flex items-center gap-2.5 pr-2">
                        <div className="truncate">
                          <strong className="block text-slate-200 truncate font-extrabold">{a.name}</strong>
                          <span className="text-[10px] text-sky-400/85 font-black uppercase tracking-wider block">
                            {a.country}
                          </span>
                        </div>
                      </div>

                      {/* Timeline Graphic range bars */}
                      <div className="flex-1 pl-4 pr-2 relative h-10 flex items-center">
                        {hasShift ? (
                          <div className="w-full relative h-6 bg-slate-900/80 border border-sky-950 rounded-lg overflow-hidden">
                            
                            {/* Blue Shift range bar */}
                            <div 
                              className="absolute top-0 bottom-0 bg-sky-500/10 border-l border-r border-sky-500/40"
                              style={{
                                left: `${Math.max(0, Math.min(100, ((daySched.shiftStart! - 360) / 1080) * 100))}%`,
                                right: `${100 - Math.max(0, Math.min(100, ((daySched.shiftEnd! - 360) / 1080) * 100))}%`
                              }}
                            >
                              <span className="absolute left-1.5 top-1/2 -translate-y-1/2 text-[9px] font-extrabold text-sky-300 pointer-events-none truncate select-none">
                                {daySched.raw}
                              </span>
                            </div>

                            {/* Yellow Break periods */}
                            {daySched.breaks.map((brk, idx) => (
                              <div
                                key={idx}
                                className="absolute top-0 bottom-0 bg-amber-500 border-l border-r border-amber-600 shadow-sm"
                                style={{
                                  left: `${Math.max(0, Math.min(100, ((brk.start - 360) / 1080) * 100))}%`,
                                  width: `${((brk.end - brk.start) / 1080) * 100}%`
                                }}
                                title="15-min Break"
                              />
                            ))}

                            {/* Orange Lunch period */}
                            {daySched.lunch && (
                              <div
                                className="absolute top-0 bottom-0 bg-orange-500 border-l border-r border-orange-600 shadow-sm"
                                style={{
                                  left: `${Math.max(0, Math.min(100, ((daySched.lunch.start - 360) / 1080) * 100))}%`,
                                  width: `${((daySched.lunch.end - daySched.lunch.start) / 1080) * 100}%`
                                }}
                                title="60-min Lunch"
                              />
                            )}
                          </div>
                        ) : (
                          <span className="text-[9px] text-slate-600 font-extrabold tracking-widest uppercase italic border border-dashed border-slate-800 px-3 py-1 rounded-lg">
                            OFF TODAY
                          </span>
                        )}
                        
                        {/* Interactive floating state badge */}
                        {hasShift && (
                          <div className={`absolute -right-1 text-[9px] font-black py-0.5 px-2.5 rounded-full border ${statusColors[agentStatus]} shrink-0 scale-90 select-none z-10`}>
                            {agentStatus}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Attendance Log Tab Screen */}
      {activeTab === "attendance" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-fadeIn">
          
          {/* Grouped Status List triggers (Left columns) */}
          <div className="lg:col-span-2 space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-slate-900 p-4 rounded-2xl border border-sky-950/60 gap-4">
              <div>
                <h4 className="text-sm font-extrabold text-sky-400">
                  {attendanceCounts.loggedIn} out of {attendanceCounts.scheduled} Agents Active Today
                </h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  Update statuses to compile the instant report format snapshot.
                </p>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={markAllLoggedIn}
                  className="bg-emerald-955 border border-emerald-900 hover:bg-emerald-900/60 text-emerald-400 font-extrabold text-xs px-3 py-1.5 rounded-xl cursor-pointer transition-all"
                >
                  Mark All Logged In
                </button>
                <button
                  onClick={markAllOffline}
                  className="bg-rose-955 border border-rose-900 hover:bg-rose-900/60 text-rose-400 font-extrabold text-xs px-3 py-1.5 rounded-xl cursor-pointer transition-all"
                >
                  Mark All Offline
                </button>
              </div>
            </div>

            {/* Country groupings with custom SV, NG, JM, PH flag replacement icons */}
            {Object.keys(groupedAttendance).length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 font-bold border border-dashed rounded-2xl border-sky-950">
                No active representatives loaded.
              </div>
            ) : (
              <div className="space-y-6">
                {Object.keys(groupedAttendance).map(countryName => {
                  const record = groupedAttendance[countryName];
                  
                  // Filter out only scheduled for count
                  const activeCount = record.agents.filter(a => {
                    return attendanceStatuses[a.name] === "Logged In";
                  }).length;

                  return (
                    <div key={countryName} className="bg-slate-900/40 border border-sky-950 rounded-2xl overflow-hidden shadow-md">
                      <div className="bg-slate-900 border-b border-sky-950 px-4 py-2.5 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="text-2xl select-none">{record.flag}</span>
                          <h5 className="font-extrabold text-slate-200 text-xs uppercase tracking-wider">
                            {countryName}
                          </h5>
                        </div>
                        <span className="bg-sky-500/10 text-sky-400 font-bold text-[10px] px-2.5 py-1 rounded-full border border-sky-500/20">
                          {activeCount} Active
                        </span>
                      </div>

                      {/* Rep Grid list */}
                      <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        {record.agents.map(a => {
                          const todaySched = a.schedules[currentEstInfo.dayName];
                          const isScheduled = todaySched && todaySched.shiftStart !== null;
                          const currentStatus = attendanceStatuses[a.name] || "Offline";
                          
                          const colors: { [k: string]: string } = {
                            "Logged In": "bg-emerald-500 text-slate-950 font-black border-emerald-400",
                            "Offline": "bg-slate-950 text-slate-400 border-sky-950/60",
                            "Sick": "bg-rose-500 text-slate-950 font-black border-rose-400",
                            "Sick Leave": "bg-rose-500 text-slate-950 font-black border-rose-400",
                            "NCNS-No Call No Show": "bg-amber-600 text-slate-950 font-black border-amber-500",
                            "Personal / Emergency": "bg-purple-500 text-slate-950 font-black border-purple-400",
                            "Technical Issue": "bg-indigo-500 text-slate-950 font-black border-indigo-400",
                            "Power Outage": "bg-yellow-500 text-slate-950 font-black border-yellow-400",
                            "Vacation": "bg-sky-500 text-slate-950 font-black border-sky-400",
                            "Day Off": "bg-teal-500 text-slate-950 font-black border-teal-400"
                          };

                          return (
                            <div 
                              key={a.name} 
                              className={`p-3 rounded-xl border transition-all flex items-center justify-between gap-2 bg-slate-950 ${
                                isScheduled ? "border-sky-950/80" : "border-slate-900/40 opacity-40"
                              }`}
                            >
                              <div className="truncate">
                                <strong className="block text-xs text-slate-200 truncate">{a.name}</strong>
                                <span className="text-[9px] text-slate-400 font-extrabold flex items-center gap-1 mt-0.5">
                                  Shift: {todaySched ? todaySched.raw : "OFF"}
                                </span>
                              </div>

                              {/* Toggle option list */}
                              <select
                                value={currentStatus}
                                onChange={(e) => {
                                  setAttendanceStatuses(prev => ({
                                    ...prev,
                                    [a.name]: e.target.value as any
                                  }));
                                }}
                                className={`text-[10px] rounded-lg px-2 py-1 focus:ring-1 focus:ring-sky-500 outline-none border cursor-pointer transition-all ${colors[currentStatus] || "bg-slate-900 text-slate-300"}`}
                              >
                                <option value="Logged In" className="bg-slate-950 text-emerald-400 font-bold">Logged In</option>
                                <option value="Offline" className="bg-slate-950 text-slate-400 font-bold">Offline</option>
                                <option value="Sick" className="bg-slate-950 text-rose-400 font-bold">Sick</option>
                                <option value="NCNS-No Call No Show" className="bg-slate-950 text-amber-500 font-bold">NCNS-No Call No Show</option>
                                <option value="Personal / Emergency" className="bg-slate-950 text-purple-400 font-bold">Personal / Emergency</option>
                                <option value="Technical Issue" className="bg-slate-950 text-indigo-400 font-bold">Technical Issue</option>
                                <option value="Power Outage" className="bg-slate-950 text-yellow-400 font-bold">Power Outage</option>
                                <option value="Vacation" className="bg-slate-950 text-sky-400 font-bold">Vacation</option>
                                <option value="Day Off" className="bg-slate-950 text-teal-400 font-bold">Day Off</option>
                              </select>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Compile Snapshot & Copy text section (Right Column) */}
          <div className="space-y-6">
            <div className="bg-slate-900 border border-sky-950 rounded-2xl p-4 flex flex-col gap-4 shadow-md">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-sky-400 uppercase tracking-widest">Instant Status Copy</span>
                <button
                  onClick={copyReportToClipboard}
                  className="flex items-center gap-1 bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs py-1.5 px-3 rounded-lg font-extrabold transition-all cursor-pointer"
                >
                  <Copy className="w-3 h-3" /> Copy Text
                </button>
              </div>

              <div className="bg-slate-950 rounded-xl p-3 border border-sky-950 font-mono text-xs text-sky-400/90 leading-relaxed whitespace-pre-wrap select-all">
                {generatedReportText}
              </div>

              <p className="text-[10px] text-slate-500 leading-normal">
                Click Copy Text to paste this beautifully structured operational report instantly into Slack, Skype, or email.
              </p>
            </div>

            <div className="bg-slate-900 border border-sky-950 rounded-2xl p-4 flex flex-col gap-3 shadow-md">
              <span className="text-xs font-black text-sky-400 uppercase tracking-widest">Database Logging</span>
              <p className="text-xs text-slate-400 leading-normal">
                Save an immutable time-stamped history of today's attendance snapshot into Google Sheets.
              </p>
              <button
                onClick={exportSnapshot}
                disabled={loading}
                className="w-full bg-slate-950 hover:bg-slate-900 text-sky-400 border border-sky-500/35 hover:border-sky-500 py-2.5 px-4 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4 text-sky-550" /> Export Snapshot Row
              </button>
            </div>
          </div>

        </div>
      )}

      </div>
      )}

      {/* SECOND VIEW CONTENT (SURVEY FORM EMBEDDED DASHBOARD) */}
      {scheduleView === "second" && (
        <div className="flex flex-col gap-6 animate-fadeIn">
          {/* Info section with external link fallback */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-slate-900/80 p-4.5 rounded-2xl border border-sky-950/60 gap-4">
            <div>
              <h4 className="text-sm font-extrabold text-sky-400 flex items-center gap-2">
                <FileText className="w-4 h-4 text-sky-400" /> CS Schedule Survey & Form
              </h4>
              <p className="text-xs text-slate-400 mt-1">
                Complete schedule forms, shift updates, and survey submissions directly within the application.
              </p>
            </div>
            <a
              href="https://script.google.com/a/macros/agmarketingflorida.com/s/AKfycbz46zlHHfr9aVry0uxbWokpN3NXxe6qnFfhnV0HVPlsqp5YPUGAoprv990jUrEJaTVssQ/exec"
              target="_blank"
              rel="noreferrer"
              className="bg-sky-950/50 hover:bg-sky-900/60 text-sky-400 font-extrabold text-xs px-4 py-2.5 rounded-xl border border-sky-800/80 flex items-center gap-1.5 self-stretch sm:self-auto justify-center cursor-pointer transition-all shadow-sm"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Open in New Tab
            </a>
          </div>

          {/* Embedded Frame Panel Container */}
          <div className="w-full bg-slate-900 border-2 border-sky-900/60 rounded-2xl overflow-hidden shadow-2xl relative flex justify-center items-center min-h-[500px]">
            <iframe
              src="https://script.google.com/a/macros/agmarketingflorida.com/s/AKfycbz46zlHHfr9aVry0uxbWokpN3NXxe6qnFfhnV0HVPlsqp5YPUGAoprv990jUrEJaTVssQ/exec"
              className="w-full h-[750px] border-none bg-slate-900"
              title="CS Schedule 2026 Survey Form"
            />
          </div>
        </div>
      )}

    </div>
  );
}
