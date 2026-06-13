import React, { useState, useEffect } from "react";

export interface AnnouncementMessage {
  id: string;
  text: string;
  severity: "info" | "warning" | "success" | "danger";
  active: boolean;
}

const DEFAULT_ANNOUNCEMENTS: AnnouncementMessage[] = [
  { id: "1", text: "AGM Refund Status Checker is now updated with columns W and Y mapping! 🚀", severity: "success", active: true },
  { id: "2", text: "High volume calculations (>$500) will automatically dispatch supervisor alert notifications. 🚨", severity: "warning", active: true },
  { id: "3", text: "Ensure all customer refund logs are checked with precise customer details before confirmation.", severity: "info", active: true }
];

export function getAnnouncements(): AnnouncementMessage[] {
  const stored = localStorage.getItem("agm_announcements");
  if (!stored) {
    localStorage.setItem("agm_announcements", JSON.stringify(DEFAULT_ANNOUNCEMENTS));
    return DEFAULT_ANNOUNCEMENTS;
  }
  try {
    return JSON.parse(stored);
  } catch (e) {
    return DEFAULT_ANNOUNCEMENTS;
  }
}

export function saveAnnouncements(messages: AnnouncementMessage[]) {
  localStorage.setItem("agm_announcements", JSON.stringify(messages));
  window.dispatchEvent(new CustomEvent("agm_announcements_changed"));
}

export function getGloballyControlledSpeed(): number {
  return Number(localStorage.getItem("agm_broadcaster_speed") || "3");
}

export function saveGloballyControlledSpeed(level: number) {
  localStorage.setItem("agm_broadcaster_speed", String(level));
  window.dispatchEvent(new CustomEvent("agm_broadcaster_speed_changed"));
}

export default function ScrollingAnnouncements() {
  const [messages, setMessages] = useState<AnnouncementMessage[]>([]);
  const [isPaused, setIsPaused] = useState(false);
  const [speedLevel, setSpeedLevel] = useState<number>(getGloballyControlledSpeed);

  const SPEED_DURATIONS: Record<number, number> = {
    1: 150, // Ultra slow (even slower option!)
    2: 100, // Very slow
    3: 60,  // Slow
    4: 35,  // Normal
    5: 20,  // Fast
    6: 10   // Fastest
  };

  const duration = SPEED_DURATIONS[speedLevel] || 35;

  const loadMessages = () => {
    const list = getAnnouncements().filter(m => m.active);
    setMessages(list);
  };

  useEffect(() => {
    loadMessages();

    const handleUpdate = () => {
      loadMessages();
    };

    const handleSpeedUpdate = () => {
      setSpeedLevel(getGloballyControlledSpeed());
    };

    window.addEventListener("agm_announcements_changed", handleUpdate);
    window.addEventListener("agm_broadcaster_speed_changed", handleSpeedUpdate);
    return () => {
      window.removeEventListener("agm_announcements_changed", handleUpdate);
      window.removeEventListener("agm_broadcaster_speed_changed", handleSpeedUpdate);
    };
  }, []);

  if (messages.length === 0) {
    return null;
  }

  // Concatenate multiple messages for a seamless ribbon
  const marqueeText = messages
    .map(m => {
      const severityIcon = 
        m.severity === "success" ? "✅" :
        m.severity === "warning" ? "🚨" :
        m.severity === "danger" ? "🔥" : "ℹ️";
      return `${severityIcon} ${m.text}`;
    })
    .join("  •  •  •  ");

  return (
    <div 
      className="bg-indigo-950 text-indigo-100 border-b border-indigo-900 py-2.5 text-xs font-semibold select-none relative overflow-hidden z-50 h-9"
      id="scrolling-announcements-root"
    >
      <style>{`
        .marquee-container {
          display: flex;
          align-items: center;
          white-space: nowrap;
          width: max-content;
          animation: marquee-scroll 45s linear infinite;
        }
        .marquee-container:hover {
          animation-play-state: paused;
        }
        .marquee-paused {
          animation-play-state: paused !important;
        }
        @keyframes marquee-scroll {
          0% {
            transform: translate3d(0, 0, 0);
          }
          100% {
            transform: translate3d(-50%, 0, 0);
          }
        }
      `}</style>
      
      <div className="absolute left-0 top-0 bottom-0 px-3 bg-indigo-950 flex items-center z-10 border-r border-indigo-900 shadow-lg text-[10px] font-black uppercase text-indigo-400 tracking-wider">
        <span className="flex h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse mr-1.5" />
        Broadcast
      </div>

      <div className="pl-24 pr-4 h-full flex items-center">
        <div 
          className={`marquee-container ${isPaused ? "marquee-paused" : ""}`}
          style={{ animationDuration: `${duration}s` }}
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          onClick={() => setIsPaused(!isPaused)}
          title="Click to toggle resume/pause scrolling"
        >
          {/* Scroll Track 1 */}
          <span className="inline-block px-4 pr-12 text-indigo-200 uppercase tracking-wide">
            {marqueeText}
          </span>
          {/* Scroll Track 2 for seamless loop */}
          <span className="inline-block px-4 pr-12 text-indigo-200 uppercase tracking-wide">
            {marqueeText}
          </span>
        </div>
      </div>
    </div>
  );
}
