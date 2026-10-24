import { useEffect, useMemo, useState } from "react";
import { CSATSurveyEntry, getCSATSurveyEntries } from "../services/googleService";

interface CSATBonusDashboardProps {
  token: string;
}

interface AgentSummary {
  agent: string;
  surveys: number;
  points: number;
  companyDSAT: number;
  agentDSAT: number;
  unclassifiedDSAT: number;
}

function toISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseSheetDate(value: string): Date | null {
  const trimmed = value.trim();
  const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const usMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const match = isoMatch || usMatch;

  if (match) {
    const year = Number(isoMatch ? match[1] : match[3]);
    const month = Number(isoMatch ? match[2] : match[1]);
    const day = Number(isoMatch ? match[3] : match[2]);
    const date = new Date(year, month - 1, day);
    if (date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day) {
      return date;
    }
    return null;
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime())
    ? null
    : new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

function classifyDSAT(entry: CSATSurveyEntry): "agent" | "company" | "unclassified" | null {
  const dsat = entry.dsat.trim().toLowerCase();
  if (!dsat || ["false", "no", "n", "0", "none", "n/a"].includes(dsat)) return null;

  const category = `${dsat} ${entry.reason} ${entry.specialFindings}`.toLowerCase();
  if (category.includes("agent")) return "agent";
  if (category.includes("company")) return "company";
  if (["true", "yes", "y", "1", "x"].includes(dsat) || dsat.includes("dsat")) return "unclassified";
  return null;
}

function bonusForAgent(summary: AgentSummary): number | "Review" {
  const csat = summary.points / (summary.surveys * 5);
  if (csat < 0.7) return 0;

  if (summary.unclassifiedDSAT > 0) return "Review";
  const totalDSAT = summary.companyDSAT + summary.agentDSAT;
  if (totalDSAT > 0 && summary.agentDSAT / totalDSAT > 0.5) return 0;

  return csat >= 0.85 ? 50 : 25;
}

function formatPercent(value: number): string {
  return `${(value * 100).toFixed(2)}%`;
}

export default function CSATBonusDashboard({ token }: CSATBonusDashboardProps) {
  const today = new Date();
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const [startDate, setStartDate] = useState(toISODate(monthStart));
  const [endDate, setEndDate] = useState(toISODate(today));
  const [appliedStartDate, setAppliedStartDate] = useState(toISODate(monthStart));
  const [appliedEndDate, setAppliedEndDate] = useState(toISODate(today));
  const [entries, setEntries] = useState<CSATSurveyEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isCurrent = true;
    setIsLoading(true);
    setError(null);
    getCSATSurveyEntries(token)
      .then(data => {
        if (isCurrent) setEntries(data);
      })
      .catch((loadError: unknown) => {
        if (isCurrent) {
          setError(loadError instanceof Error ? loadError.message : String(loadError));
        }
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [token]);

  const filteredEntries = useMemo(() => {
    const start = parseSheetDate(appliedStartDate);
    const end = parseSheetDate(appliedEndDate);
    if (!start || !end) return [];
    end.setHours(23, 59, 59, 999);

    return entries.filter(entry => {
      const date = parseSheetDate(entry.dateReceived);
      return date !== null
        && date >= start
        && date <= end
        && entry.agent.length > 0
        && Number.isFinite(entry.rating)
        && entry.rating >= 1
        && entry.rating <= 5;
    });
  }, [entries, appliedStartDate, appliedEndDate]);

  const dashboard = useMemo(() => {
    const agents = new Map<string, AgentSummary>();
    let totalPoints = 0;
    let companyDSAT = 0;
    let agentDSAT = 0;
    let unclassifiedDSAT = 0;

    filteredEntries.forEach(entry => {
      const key = entry.agent.trim();
      const summary = agents.get(key) || {
        agent: key,
        surveys: 0,
        points: 0,
        companyDSAT: 0,
        agentDSAT: 0,
        unclassifiedDSAT: 0
      };
      summary.surveys += 1;
      summary.points += entry.rating;
      totalPoints += entry.rating;

      const dsatType = classifyDSAT(entry);
      if (dsatType === "company") {
        summary.companyDSAT += 1;
        companyDSAT += 1;
      } else if (dsatType === "agent") {
        summary.agentDSAT += 1;
        agentDSAT += 1;
      } else if (dsatType === "unclassified") {
        summary.unclassifiedDSAT += 1;
        unclassifiedDSAT += 1;
      }
      agents.set(key, summary);
    });

    const rows = Array.from(agents.values())
      .map(summary => ({ ...summary, bonus: bonusForAgent(summary) }))
      .sort((a, b) => {
        if (a.bonus === "Review") return 1;
        if (b.bonus === "Review") return -1;
        if (b.bonus !== a.bonus) return b.bonus - a.bonus;
        const aCSAT = a.points / (a.surveys * 5);
        const bCSAT = b.points / (b.surveys * 5);
        return bCSAT - aCSAT || a.agent.localeCompare(b.agent);
      });

    return {
      rows,
      surveyCount: filteredEntries.length,
      csat: filteredEntries.length ? totalPoints / (filteredEntries.length * 5) : 0,
      companyDSAT,
      agentDSAT,
      unclassifiedDSAT,
      bonusTotal: rows.reduce((total, row) => total + (typeof row.bonus === "number" ? row.bonus : 0), 0)
    };
  }, [filteredEntries]);

  const applyFilters = () => {
    if (!startDate || !endDate) {
      setError("Choose both a start date and an end date.");
      return;
    }
    if (startDate > endDate) {
      setError("The start date must be on or before the end date.");
      return;
    }
    setError(null);
    setAppliedStartDate(startDate);
    setAppliedEndDate(endDate);
  };

  const clearFilters = () => {
    const currentDate = new Date();
    const currentMonthStart = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
    const start = toISODate(currentMonthStart);
    const end = toISODate(currentDate);
    setStartDate(start);
    setEndDate(end);
    setAppliedStartDate(start);
    setAppliedEndDate(end);
    setError(null);
  };

  const summaryCards = [
    { label: "Surveys", value: dashboard.surveyCount.toLocaleString(), detail: "Rated interactions", accent: "bg-blue-500" },
    { label: "CSAT", value: formatPercent(dashboard.csat), detail: "Weighted rating score", accent: "bg-cyan-500" },
    { label: "Company DSAT", value: dashboard.companyDSAT.toLocaleString(), detail: "Company-attributed", accent: "bg-violet-500" },
    { label: "Bonus total", value: `$${dashboard.bonusTotal}`, detail: "Eligible agents in range", accent: "bg-emerald-500" }
  ];

  return (
    <section className="space-y-5 animate-fadeIn" aria-labelledby="csat-dashboard-title">
      <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-indigo-500">Customer Service</p>
            <h2 id="csat-dashboard-title" className="mt-1 text-xl font-black text-slate-900 dark:text-white">
              AG Marketing | CSAT Bonus Dashboard
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Bonus-cycle results based on survey receipt date.
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-[9px] font-bold uppercase tracking-wide text-slate-500">
              Start date
              <input
                type="date"
                value={startDate}
                onChange={event => setStartDate(event.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </label>
            <label className="flex flex-col gap-1 text-[9px] font-bold uppercase tracking-wide text-slate-500">
              End date
              <input
                type="date"
                value={endDate}
                onChange={event => setEndDate(event.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </label>
            <button
              type="button"
              onClick={applyFilters}
              className="rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm"
            >
              Apply
            </button>
            <button
              type="button"
              onClick={clearFilters}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              Clear
            </button>
          </div>
        </div>
      </header>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </div>
      )}

      {isLoading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-950">
          <i className="fas fa-spinner fa-spin mr-2" /> Loading CSAT survey entries...
        </div>
      ) : !error && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {summaryCards.map(card => (
              <article key={card.label} className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-950">
                <span className={`absolute right-0 top-0 h-12 w-12 rounded-bl-full ${card.accent} opacity-10`} />
                <p className="text-[9px] font-black uppercase tracking-wider text-slate-500">{card.label}</p>
                <p className="mt-1 text-2xl font-black tracking-tight text-slate-900 dark:text-white">{card.value}</p>
                <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">{card.detail}</p>
              </article>
            ))}
          </div>

          {dashboard.unclassifiedDSAT > 0 && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
              {dashboard.unclassifiedDSAT} DSAT {dashboard.unclassifiedDSAT === 1 ? "entry is" : "entries are"} not labeled Agent or Company. Affected bonus results are marked Review.
            </p>
          )}

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Bonus dashboard by agent</h3>
              <span className="text-[10px] font-semibold text-slate-500">{dashboard.rows.length} agents</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left">
                <thead className="bg-slate-50 dark:bg-slate-900">
                  <tr>
                    {["Agent", "Count of Surveys", "Percentage", "Company DSAT", "Agent DSAT", "Agent DSAT Percentage", "Bonus"].map(header => (
                      <th key={header} className="whitespace-nowrap border-b border-slate-200 px-3 py-3 text-[9px] font-black uppercase tracking-wide text-slate-500 dark:border-slate-800">
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {dashboard.rows.map(row => {
                    const totalDSAT = row.companyDSAT + row.agentDSAT + row.unclassifiedDSAT;
                    const agentDSATPercentage = totalDSAT ? row.agentDSAT / totalDSAT : 0;
                    const bonus = row.bonus;
                    return (
                      <tr key={row.agent} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/70 dark:border-slate-800 dark:hover:bg-slate-900/50">
                        <td className="px-3 py-3 text-xs font-bold text-slate-800 dark:text-slate-200">{row.agent}</td>
                        <td className="px-3 py-3 text-xs text-slate-700 dark:text-slate-300">{row.surveys}</td>
                        <td className="px-3 py-3 text-xs text-slate-700 dark:text-slate-300">{formatPercent(row.points / (row.surveys * 5))}</td>
                        <td className="px-3 py-3 text-xs text-slate-700 dark:text-slate-300">{row.companyDSAT}</td>
                        <td className="px-3 py-3 text-xs text-slate-700 dark:text-slate-300">{row.agentDSAT}</td>
                        <td className="px-3 py-3 text-xs text-slate-700 dark:text-slate-300">{formatPercent(agentDSATPercentage)}</td>
                        <td className="px-3 py-3">
                          <span className={`rounded-full px-2.5 py-1 text-[10px] font-black ${
                            bonus === "Review"
                              ? "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                              : bonus > 0
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                                : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                          }`}>
                            {bonus === "Review" ? bonus : `$${bonus}`}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                  {dashboard.rows.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-xs font-medium text-slate-500">
                        No rated survey entries found for the selected date range.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <p className="border-t border-slate-100 px-4 py-3 text-[10px] leading-relaxed text-slate-500 dark:border-slate-800 dark:text-slate-400">
              CSAT = total rating points ÷ (surveys × 5). Bonuses: $50 at 85%+, $25 at 70%+, subject to Agent DSAT being no more than half of all DSATs. A 50% share qualifies.
            </p>
          </div>
        </>
      )}
    </section>
  );
}
