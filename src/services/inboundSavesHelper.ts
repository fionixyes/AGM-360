/**
 * AGM 360 - Inbound Saves Aggregation and Report Calculation Utility
 * Replicates the exact parsing and mathematics from original Apps Script v6.0.
 */

export interface InboundSavesResult {
  generatedAt: string;
  view1: {
    rows: any[];
    floor: any;
    teamSummary: any[];
  };
  view2: {
    teams: { [key: string]: any };
    global: {
      totalSaves: number;
      totalCalls: number;
      savePct: number;
      droppedPct: number;
      cc: number;
      pac: number;
      dropped: number;
    };
  };
  view3: {
    textReport: string;
  };
}

// Clean and normalize keys for scanning headers
function cleanHeader(v: any): string {
  return String(v || "").toLowerCase().replace(/\s+/g, "").trim().replace(/[^a-z0-9]/g, "");
}

function findColIndex(headerRow: any[], possibleNames: string[]): number {
  const cleanedHeaders = headerRow.map(h => cleanHeader(h));
  const pats = possibleNames.map(p => cleanHeader(p));

  for (let i = 0; i < cleanedHeaders.length; i++) {
    for (const p of pats) {
      if (cleanedHeaders[i] === p) return i;
    }
  }

  for (let i = 0; i < cleanedHeaders.length; i++) {
    for (const p of pats) {
      if (p && cleanedHeaders[i].includes(p)) return i;
    }
  }

  return -1;
}

function normalizeTeam(v: any): string {
  const cleaned = String(v || "").trim().toLowerCase().replace(/[^a-z]/g, "");
  if (cleaned.includes("internalcssv") || cleaned.includes("sharks")) return "InternalCSSV";
  if (cleaned.includes("internalcsfa") || cleaned.includes("stars") || cleaned.includes("agmstars")) return "InternalCSFA";
  if (cleaned.includes("internalcsgr") || cleaned.includes("elite") || cleaned.includes("internaclsgr")) return "InternalCSGR";
  if (cleaned.includes("internalcs") || cleaned.includes("savengers")) return "InternalCS";
  return "";
}

function initTeamContainer(name: string) {
  return {
    name,
    agents: [] as any[],
    metrics: {
      calls: 0,
      cancel: 0,
      sameDayCancel: 0,
      refundCancel: 0,
      giNp: 0,
      dialerSaves: 0,
      saves: 0,
      dropped: 0
    }
  };
}

function cellVal(row: any[], idx: number): number {
  if (idx === -1 || idx >= row.length) return 0;
  const v = Number(row[idx]);
  return isNaN(v) ? 0 : v;
}

export function calculateInboundSaves(
  salesRaw: any[][],
  csRaw: any[][],
  teamsRaw: any[][]
): InboundSavesResult {
  if (salesRaw.length < 2 || csRaw.length < 2 || teamsRaw.length < 2) {
    throw new Error("Lacking required database entries rows.");
  }

  // Find RAW_SALES headers
  const idxRepSf = findColIndex(salesRaw[0], ["representative", "rep", "agent"]);
  const idxRetSf = findColIndex(salesRaw[0], ["customerretai", "customerretain", "customerretained", "retai", "retain"]);
  const idxPaySf = findColIndex(salesRaw[0], ["paymenttype", "payment", "paytype"]);
  const idxTypeSf = findColIndex(salesRaw[0], ["savetype", "save type", "type"]);

  if ([idxRepSf, idxRetSf, idxPaySf, idxTypeSf].some(val => val === -1)) {
    throw new Error("RAW_SALES table headers not recognized.");
  }

  // Find AGENTS_TEAMS headers
  const idxAgentNameTm = findColIndex(teamsRaw[0], ["agentname", "rep", "name"]);
  const idxTeamTm = findColIndex(teamsRaw[0], ["team"]);

  if ([idxAgentNameTm, idxTeamTm].some(val => val === -1)) {
    throw new Error("AGENTS_TEAMS table headers not recognized.");
  }

  // Map agents to teams
  const agentToTeam: { [agentName: string]: string } = {};
  for (let i = 1; i < teamsRaw.length; i++) {
    const agent = String(teamsRaw[i][idxAgentNameTm] || "").trim().toLowerCase();
    const team = normalizeTeam(teamsRaw[i][idxTeamTm]);
    if (agent && team) {
      agentToTeam[agent] = team;
    }
  }

  // Accumulate sales indicators
  const salesByAgent: { [repName: string]: { pac: number; cc: number; upsell: number; tr2: number } } = {};
  const ensureAgent = (repName: string) => {
    if (!salesByAgent[repName]) {
      salesByAgent[repName] = { pac: 0, cc: 0, upsell: 0, tr2: 0 };
    }
    return salesByAgent[repName];
  };

  for (let i = 1; i < salesRaw.length; i++) {
    const row = salesRaw[i];
    const rep = String(row[idxRepSf] || "").trim().toLowerCase();
    if (!rep) continue;

    const retainedRaw = row[idxRetSf];
    const retained = String(retainedRaw || "").trim().toLowerCase() === "yes" || retainedRaw === true || retainedRaw === 1;
    if (!retained) continue;

    const payment = String(row[idxPaySf] || "").trim().toUpperCase();
    const saveType = String(row[idxTypeSf] || "").trim().toLowerCase();
    const bucket = ensureAgent(rep);

    if (saveType.includes("upsell")) {
      bucket.upsell++;
      continue;
    }

    if (saveType === "inbound" || saveType === "callback" || saveType === "") {
      if (payment === "PAC") bucket.pac++;
      if (payment === "CC") bucket.cc++;
    } else if (saveType === "tr2" || saveType === "tr 2") {
      bucket.tr2++;
    }
  }

  // Find CALL_STATUS_RAW indexes and metrics
  const idxRepIdCs = findColIndex(csRaw[0], ["repid", "rep id", "rep"]);
  if (idxRepIdCs === -1) {
    throw new Error("CALL_STATUS_RAW table headers are not recognized.");
  }

  const colIdx = {
    cxlcc: findColIndex(csRaw[0], ["cxlcc"]),
    cxlpac: findColIndex(csRaw[0], ["cxlpac"]),
    crcc: findColIndex(csRaw[0], ["crcc"]),
    crpac: findColIndex(csRaw[0], ["crpac"]),
    rfcc: findColIndex(csRaw[0], ["rfcc"]),
    rfpac: findColIndex(csRaw[0], ["rfpac"]),
    samedc: findColIndex(csRaw[0], ["samedc"]),
    gi: findColIndex(csRaw[0], ["gi"]),
    gipmu: findColIndex(csRaw[0], ["gipmu"]),
    np: findColIndex(csRaw[0], ["np"]),
    savesc: findColIndex(csRaw[0], ["savesc"]),
    savesp: findColIndex(csRaw[0], ["savesp"]),
    rgc: findColIndex(csRaw[0], ["rgc"])
  };

  const TEAM_LABELS: { [key: string]: string } = {
    InternalCS: "Savengers – Sergio",
    InternalCSSV: "Sharks – Luis",
    InternalCSGR: "Elite – Sam",
    InternalCSFA: "AGM Stars – Gabriela"
  };

  const teamData: { [key: string]: any } = {
    InternalCS: initTeamContainer(TEAM_LABELS.InternalCS),
    InternalCSSV: initTeamContainer(TEAM_LABELS.InternalCSSV),
    InternalCSGR: initTeamContainer(TEAM_LABELS.InternalCSGR),
    InternalCSFA: initTeamContainer(TEAM_LABELS.InternalCSFA)
  };

  const overviewRows: any[] = [];
  const global = {
    totalCalls: 0,
    pac: 0,
    cc: 0,
    upsell: 0,
    tr2: 0,
    totalSaves: 0,
    saves: 0,
    dropped: 0,
    cancel: 0,
    sameDayCancel: 0,
    refundCancel: 0,
    giNp: 0,
    dialerSaves: 0
  };

  const toTitleCase = (v: any) => {
    return String(v || "")
      .trim()
      .split(/\s+/)
      .map(w => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ""))
      .join(" ");
  };

  const calculatePct = (num: number, den: number) => {
    if (!den) return 0;
    return Math.round((num / den) * 100);
  };

  for (let i = 1; i < csRaw.length; i++) {
    const row = csRaw[i];
    const rawRepId = String(row[idxRepIdCs] || "").trim();
    const rep = rawRepId.toLowerCase();
    if (!rep) continue;

    // Sum calls for this agent
    let totalCalls = 0;
    for (let c = 0; c < row.length; c++) {
      if (c === idxRepIdCs) continue;
      const val = Number(row[c]);
      if (!isNaN(val)) totalCalls += val;
    }

    const s = salesByAgent[rep] || { pac: 0, cc: 0, upsell: 0, tr2: 0 };
    const totalSales = s.pac + s.cc + s.upsell + s.tr2;
    const teamKey = agentToTeam[rep] || "";

    overviewRows.push({
      name: toTitleCase(rawRepId),
      totalCalls,
      pac: s.pac,
      cc: s.cc,
      upsell: s.upsell,
      tr2: s.tr2,
      total: totalSales,
      pacPct: calculatePct(s.pac, totalCalls),
      ccPct: calculatePct(s.cc, totalCalls),
      upsellPct: calculatePct(s.upsell, totalCalls),
      tr2Pct: calculatePct(s.tr2, totalCalls),
      totalPct: calculatePct(totalSales, totalCalls),
      teamKey
    });

    if (teamKey && teamData[teamKey]) {
      const team = teamData[teamKey];
      team.agents.push({
        name: toTitleCase(rawRepId),
        total: s.pac + s.cc + s.upsell,
        pac: s.pac,
        cc: s.cc,
        upsell: s.upsell
      });

      // Accumulate team indicators from row cells
      const tm = team.metrics;
      tm.calls += totalCalls;
      tm.cancel += cellVal(row, colIdx.cxlcc) + cellVal(row, colIdx.cxlpac);
      tm.sameDayCancel += cellVal(row, colIdx.samedc);
      tm.refundCancel += cellVal(row, colIdx.crcc) + cellVal(row, colIdx.crpac) + cellVal(row, colIdx.rfcc) + cellVal(row, colIdx.rfpac);
      tm.giNp += cellVal(row, colIdx.gi) + cellVal(row, colIdx.gipmu) + cellVal(row, colIdx.np);
      tm.dialerSaves += cellVal(row, colIdx.savesc) + cellVal(row, colIdx.savesp);
      tm.dropped += cellVal(row, colIdx.rgc);
      tm.saves += s.pac + s.cc + s.upsell;
    }

    // Global aggregations
    global.totalCalls += totalCalls;
    global.pac += s.pac;
    global.cc += s.cc;
    global.upsell += s.upsell;
    global.tr2 += s.tr2;
    global.totalSaves += totalSales;
    global.saves += s.pac + s.cc + s.upsell;

    global.cancel += cellVal(row, colIdx.cxlcc) + cellVal(row, colIdx.cxlpac);
    global.sameDayCancel += cellVal(row, colIdx.samedc);
    global.refundCancel += cellVal(row, colIdx.crcc) + cellVal(row, colIdx.crpac) + cellVal(row, colIdx.rfcc) + cellVal(row, colIdx.rfpac);
    global.giNp += cellVal(row, colIdx.gi) + cellVal(row, colIdx.gipmu) + cellVal(row, colIdx.np);
    global.dialerSaves += cellVal(row, colIdx.savesc) + cellVal(row, colIdx.savesp);
    global.dropped += cellVal(row, colIdx.rgc);
  }

  const teamsOrder = ["InternalCSSV", "InternalCS", "InternalCSGR", "InternalCSFA"];
  const sumField = (agents: any[], field: string) => {
    return agents.reduce((acc, curr) => acc + Number(curr[field] || 0), 0);
  };

  const teamSummary = teamsOrder.map(key => {
    const t = teamData[key];
    const calls = t.metrics.calls;
    const pac = sumField(t.agents, "pac");
    const cc = sumField(t.agents, "cc");
    const upsell = sumField(t.agents, "upsell");
    const total = pac + cc + upsell;

    return {
      label: t.name,
      totalCalls: calls,
      pac,
      cc,
      upsell,
      tr2: 0,
      total,
      pacPct: calculatePct(pac, calls),
      ccPct: calculatePct(cc, calls),
      upsellPct: calculatePct(upsell, calls),
      tr2Pct: 0,
      totalPct: calculatePct(total, calls),
      teamKey: key
    };
  });

  const floorRow = {
    label: "TOTAL FLOOR",
    totalCalls: global.totalCalls,
    pac: global.pac,
    cc: global.cc,
    upsell: global.upsell,
    tr2: global.tr2,
    total: global.totalSaves,
    pacPct: calculatePct(global.pac, global.totalCalls),
    ccPct: calculatePct(global.cc, global.totalCalls),
    upsellPct: calculatePct(global.upsell, global.totalCalls),
    tr2Pct: calculatePct(global.tr2, global.totalCalls),
    totalPct: calculatePct(global.totalSaves, global.totalCalls)
  };

  // Compile visual copyable text report (buildInboundSavesTextReport)
  const textReport = buildInboundSavesTextReport(teamData, global, floorRow);

  return {
    generatedAt: new Date().toISOString(),
    view1: {
      rows: overviewRows,
      floor: floorRow,
      teamSummary
    },
    view2: {
      teams: teamData,
      global: {
        totalSaves: global.totalSaves,
        totalCalls: global.totalCalls,
        savePct: floorRow.totalPct,
        droppedPct: global.totalCalls ? Number(((global.dropped / global.totalCalls) * 100).toFixed(2)) : 0,
        cc: global.cc,
        pac: global.pac,
        dropped: global.dropped
      }
    },
    view3: {
      textReport
    }
  };
}

function buildInboundSavesTextReport(teamData: any, global: any, floorRow: any): string {
  const sep = "━━━━━━━━━━━━━━";
  const now = new Date();
  const estTime = now.toLocaleString("en-US", { timeZone: "America/New_York" }) + " (EST)";

  const estFormatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: "long",
    hour: "numeric",
    hourCycle: "h23"
  });

  const parts = estFormatter.formatToParts(now);
  let estDayName = "";
  let estHour = 0;

  for (const part of parts) {
    if (part.type === "weekday") estDayName = part.value;
    if (part.type === "hour") estHour = parseInt(part.value, 10);
  }

  let isFinal = false;
  if (estDayName === "Saturday") {
    isFinal = estHour >= 20;
  } else if (estDayName === "Sunday") {
    isFinal = estHour >= 17;
  } else {
    isFinal = estHour >= 21;
  }

  const title = isFinal ? "📋 INBOUND SAVES FINAL REPORT" : "📋 INBOUND SAVES REPORT";

  let out = `${title}\nGenerated: ${estTime}\n${sep}\n\n`;

  const order = ["InternalCS", "InternalCSSV", "InternalCSGR", "InternalCSFA"];
  for (const key of order) {
    const t = teamData[key];
    if (!t) continue;

    out += `▸ ${t.name.toUpperCase()}\n`;
    for (const a of t.agents) {
      const agentTotal = a.pac + a.cc + a.upsell;
      out += `• ${a.name}: ${agentTotal} – PAC ${a.pac} | CC ${a.cc}\n`;
    }

    const calls = t.metrics.calls;
    const saves = t.metrics.saves;
    const pct = calls ? ((saves / calls) * 100).toFixed(2) : "0";

    out += `\n📊 TEAM METRICS\n📈 ${pct}%\n📞 Calls: ${calls}\n❌ Cancel: ${t.metrics.cancel}\n⚡ Same-day cancel: ${t.metrics.sameDayCancel}\n💰 Refund/Cancel: ${t.metrics.refundCancel}\n🚫 GI/NP: ${t.metrics.giNp}\n📱 Dialer Saves: ${t.metrics.dialerSaves}\n✅ Saves: ${saves}\n`;
    out += `${sep}\n\n`;
  }

  const savePct = floorRow?.totalPct || 0;
  const droppedPct = global.totalCalls ? ((global.dropped / global.totalCalls) * 100).toFixed(2) : "0";

  out += `⭐ FLOOR SUMMARY\n✅ Total Saves: ${floorRow.total}\n📞 Total Calls: ${floorRow.totalCalls}\n📈 Save Percentage: ${savePct}%\n📉 Dropped Percentage: ${droppedPct}%\n💳 CC: ${global.cc}\n💵 PAC: ${global.pac + global.upsell}`;

  return out.trim();
}
