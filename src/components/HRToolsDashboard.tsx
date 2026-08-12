import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  saveSupervisorSignature,
  getRepsForSupervisor,
  addNewRep as addNewRepService,
  editRep as editRepService,
  deleteRep as deleteRepService,
  getTerminationReasons,
  addTerminationReason,
  deleteTerminationReason,
  getCcEmails,
  getRepsFromRepList,
  getItTicketsQueueAddresses,
  addCcEmail,
  deleteCcEmail,
  logEmailHistory,
  getEmailHistory,
  getEmailHistoryFilterOptions,
  sendGmailHTML,
  createGmailDraft,
  Rep,
  TerminationReason,
  CcEmail,
  HistoryRecord,
  getQCSpreadsheetTabs,
  getQCConfigurations,
  saveQCConfigurations,
  getFeedbackDataForRep,
  createCoachingReportDoc,
  QCConfig,
  getSupervisorsDetailed
} from "../services/googleService";
import {
  buildDisciplinaryEmailHtml,
  buildTerminationEmailHtml,
  buildDeactivationEmailHtml,
  buildPayslipTemplate,
  buildBlankTemplate,
  buildItSupportTemplate,
  buildUserCreationTemplate,
  buildScriptModificationTemplate,
  personalizeText,
  COMPANY_NAME
} from "../utils/hrTemplates";
import { translations, Language } from "../utils/translations";
import { PayslipGenerator } from "./PayslipGenerator";

interface HRToolsDashboardProps {
  token: string;
  supervisorName: string;
  supervisorEmail: string;
  onAlert: (msg: string, type: "success" | "error" | "info") => void;
  lang?: Language;
  canAccessPayslip?: boolean;
}

export default function HRToolsDashboard({ token, supervisorName, supervisorEmail, onAlert, lang = "en", canAccessPayslip }: HRToolsDashboardProps) {
  const [activeTab, setActiveTab] = useState<"disciplinary" | "termination" | "payslipGen" | "payslip" | "itTicket" | "blank" | "coaching" | "manageReps" | "settings" | "history">("disciplinary");
  const [loading, setLoading] = useState(false);
  
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [reps, setReps] = useState<Rep[]>([]);
  const [termReps, setTermReps] = useState<Rep[]>([]);
  const [itQueueEmails, setItQueueEmails] = useState<string[]>([]);
  const [terminationReasons, setTerminationReasons] = useState<TerminationReason[]>([]);
  const [signatureBase64, setSignatureBase64] = useState<string | null>(null);

  // CC Emails State Cached
  const [ccLists, setCcLists] = useState<Record<string, CcEmail[]>>({
    deactivation: [],
    disciplinary: [],
    termination: [],
    coaching: []
  });

  // DISCIPLINARY STATE
  const [discRepIdx, setDiscRepIdx] = useState<number | "">("");
  const [discDate, setDiscDate] = useState(new Date().toISOString().split("T")[0]);
  const [discJobTitle, setDiscJobTitle] = useState("Retention Specialist");
  const [discManagerName, setDiscManagerName] = useState("Maria Cano");
  const [discToEmail, setDiscToEmail] = useState("");
  const [discCcEmail, setDiscCcEmail] = useState("");
  const [discRepInitials, setDiscRepInitials] = useState("");
  const [discWarningType, setDiscWarningType] = useState("Final Warning");
  const [discOffenses, setDiscOffenses] = useState<string[]>(["Work Quality (QA)", "Failure to Follow Instructions"]);
  const [discDescription, setDiscDescription] = useState("");
  const [discPlan, setDiscPlan] = useState("");
  const [discConsequences, setDiscConsequences] = useState("");
  const [discAttachment, setDiscAttachment] = useState<{ name: string; type: string; data: string } | null>(null);

  // OFFENSES CATALOG ADMIN STATE
  const [availableOffenses, setAvailableOffenses] = useState<string[]>(() => {
    const saved = localStorage.getItem("agm_available_offenses");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        // ignore
      }
    }
    return ["Attendance", "Tardiness", "Unauthorized Absence", "Work Quality (QA)", "Customer Neglect", "Failure to Follow Instructions", "Insubordination", "Performance"];
  });
  const [newOffenseInput, setNewOffenseInput] = useState("");
  const [editingOffenseIdx, setEditingOffenseIdx] = useState<number | null>(null);
  const [editingOffenseText, setEditingOffenseText] = useState("");

  const saveOffenses = (newList: string[]) => {
    setAvailableOffenses(newList);
    localStorage.setItem("agm_available_offenses", JSON.stringify(newList));
  };

  const handleAddOffense = () => {
    const trimmed = newOffenseInput.trim();
    if (!trimmed) return;
    if (availableOffenses.includes(trimmed)) {
      onAlert("Offense category already exists.", "info");
      return;
    }
    const updated = [...availableOffenses, trimmed];
    saveOffenses(updated);
    setNewOffenseInput("");
    onAlert(`Added "${trimmed}" successfully!`, "success");
  };

  const handleSaveOffenseEdit = (index: number) => {
    const trimmed = editingOffenseText.trim();
    if (!trimmed) return;
    const oldVal = availableOffenses[index];
    if (availableOffenses.includes(trimmed) && trimmed !== oldVal) {
      onAlert("Another offense already has this name.", "info");
      return;
    }
    const updated = [...availableOffenses];
    updated[index] = trimmed;
    saveOffenses(updated);
    setEditingOffenseIdx(null);
    setEditingOffenseText("");
    
    // Also update current selections if it included the old one
    if (discOffenses.includes(oldVal)) {
      setDiscOffenses(discOffenses.map(o => o === oldVal ? trimmed : o));
    }
    
    onAlert("Offense updated successfully!", "success");
  };

  const handleDeleteOffense = (value: string) => {
    if (!confirm(`Are you sure you want to delete "${value}" from the catalog?`)) return;
    const updated = availableOffenses.filter(o => o !== value);
    saveOffenses(updated);
    setDiscOffenses(discOffenses.filter(o => o !== value));
    onAlert(`Deleted "${value}" from offenses catalog.`, "success");
  };

  // TERMINATION STATE
  const [termRepIdx, setTermRepIdx] = useState<number | "">("");
  const [termEmployeeName, setTermEmployeeName] = useState("");
  const [termDate, setTermDate] = useState(new Date().toISOString().split("T")[0]);
  const [termReasonIdx, setTermReasonIdx] = useState<number | "">("");
  const [termToEmail, setTermToEmail] = useState("");
  const [termCcEmail, setTermCcEmail] = useState("");
  const [termUsername, setTermUsername] = useState("");
  const [termCorporateEmail, setTermCorporateEmail] = useState("");
  const [saveSignatureCheck, setSaveSignatureCheck] = useState(true);
  const [sendDeactivationCheck, setSendDeactivationCheck] = useState(false);
  const [itEmail, setItEmail] = useState("tickets-it@agmarketingflorida.com");
  const [deactivationCcEmail, setDeactivationCcEmail] = useState("");
  const [termAttachment, setTermAttachment] = useState<{ name: string; type: string; data: string } | null>(null);
  const [repInfoAttachment, setRepInfoAttachment] = useState<{ name: string; type: string; data: string } | null>(null);

  // PAYSLIP BULK STATE
  const [payslipMonth, setPayslipMonth] = useState("");
  const [payslipSubject, setPayslipSubject] = useState("Payslip | {{Month}}");
  const [payslipBody, setPayslipBody] = useState("\nPlease find attached your payslip for {{Month}}.\n\nKindly review and acknowledge receipt.\n\nIf you have any questions regarding your payment, please don't hesitate to reach out.");
  const [payslipSelectedIndices, setPayslipSelectedIndices] = useState<number[]>([]);
  const [payslipAttachments, setPayslipAttachments] = useState<{ [email: string]: { name: string; type: string; data: string } }>({});
  const [payslipPreviewIdx, setPayslipPreviewIdx] = useState<number | "">("");
  const [payslipResults, setPayslipMonthResults] = useState<{ name: string; status: string; error?: string }[] | null>(null);

  // BLANK EMAIL BULK STATE
  const [blankSubject, setBlankSubject] = useState("Important Corporate Announcement");
  const [blankBody, setBlankBody] = useState("");
  const [blankSelectedIndices, setBlankSelectedIndices] = useState<number[]>([]);
  const [blankAttachments, setBlankAttachments] = useState<{ [email: string]: { name: string; type: string; data: string } }>({});
  const [blankPreviewIdx, setBlankPreviewIdx] = useState<number | " font">("");
  const [blankResults, setBlankResults] = useState<{ name: string; status: string; error?: string }[] | null>(null);

  // REPRESENTATIVES MANAGER STATE
  const [newRepName, setNewRepName] = useState("");
  const [newRepEmail, setNewRepEmail] = useState("");
  const [newRepCorpEmail, setNewRepCorpEmail] = useState("");
  const [newRepUsername, setNewRepUsername] = useState("");
  const [editingRep, setEditingRep] = useState<Rep | null>(null);

  // IT SUPPORT TICKET STATE
  const [itTemplateType, setItTemplateType] = useState<"support" | "userCreation" | "scriptMod">("support");
  const [itSupportForm, setItSupportForm] = useState({
    fullName: "",
    phone: "",
    requestType: "Technical Issue",
    requestTypeOther: "",
    description: "",
    priority: "Medium",
    issueStartTime: "",
    restarted: "No" as "Yes" | "No",
    error: "No" as "Yes" | "No",
    errorText: "",
    affecting: "Just me" as "Just me" | "Multiple users",
    recentSoftware: "No" as "Yes" | "No",
    recentSoftwareText: "",
    stepsTried: "",
    recurring: "One-time" as "Recurring" | "One-time"
  });
  const [itUserForm, setItUserForm] = useState({
    fullName: "",
    department: "",
    corporateEmail: true,
    vpn: false,
    crm: false,
    vici: false,
    xLite: false,
    zoom: false,
    kronos: false,
    specificAccess: ""
  });
  const [itScriptForm, setItScriptForm] = useState({
    fullName: supervisorName || "",
    department: "Customer Retention",
    email: supervisorEmail || "",
    date: new Date().toISOString().split("T")[0],
    scenarioName: "",
    currentVerbatim: "",
    requestedChange: "",
    reasonForChange: "",
    priority: "Medium" as "Low" | "Medium" | "High" | "Urgent",
    screenshot: false,
    customerFeedback: false,
    compliance: false,
    other: false,
    otherDocType: ""
  });
  const [itAttachmentsList, setItAttachmentsList] = useState<{ name: string; type: string; data: string }[]>([]);
  const [itSignatureBase64, setItSignatureBase64] = useState<string | null>(null);

  // SETTINGS MODALS & REASON CREATOR STATE
  const [ccManagerType, setCcManagerType] = useState<"deactivation" | "disciplinary" | "termination" | "coaching" | null>(null);
  const [newCcEmailAddr, setNewCcEmailAddr] = useState("");
  const [newCcEmailName, setNewCcEmailName] = useState("");
  const [newReasonName, setNewReasonName] = useState("");
  const [newReasonTemplate, setNewReasonTemplate] = useState("");
  const [isReasonManagerOpen, setIsReasonManagerOpen] = useState(false);

  // === COACHING TOOL STATES ===
  const [coachingConfigs, setCoachingConfigs] = useState<QCConfig[]>([]);
  const [coachingRepIdx, setCoachingRepIdx] = useState<number | "">("");
  const [coachingDepartment, setCoachingDepartment] = useState<"Customer Retention" | "Client Experience" | "Data Entry">("Customer Retention");
  const [coachingStartDate, setCoachingStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 14); // default search past 2 weeks
    return d.toISOString().split("T")[0];
  });
  const [coachingEndDate, setCoachingEndDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [coachingFeedbacks, setCoachingFeedbacks] = useState<any[]>([]);
  const [activeQCSpreadsheetName, setActiveQCSpreadsheetName] = useState("None");
  const [coachingSearchError, setCoachingSearchError] = useState<string | null>(null);
  const [coachingSearchLoading, setCoachingSearchLoading] = useState(false);
  const [selectedQCItems, setSelectedQCItems] = useState<number[]>([]);
  const [activeAudioUrl, setActiveAudioUrl] = useState<string | null>(null);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [audioVolume, setAudioVolume] = useState(0.8);
  const [coachingStep, setCoachingStep] = useState<"search" | "form" | "sent">("search");

  // AI AOO analysis and clickable details states
  const [detailedFeedbackItem, setDetailedFeedbackItem] = useState<any | null>(null);
  const [coachingPrevFeedbacks, setCoachingPrevFeedbacks] = useState<any[]>([]);
  const [aiAooAnalysis, setAiAooAnalysis] = useState<any | null>(null);
  const [aiAooLoading, setAiAooLoading] = useState(false);
  const [aiAooError, setAiAooError] = useState<string | null>(null);

  // Coaching Email Form States
  // Helper to detect if a feedback entry is disputed or appealed
  const isFeedbackDisputed = (f: any) => {
    if (!f) return false;
    const text = (
      (f.feedbackText || "") + " " +
      (f.qaFeedback || "") + " " +
      (f.comments || "") + " " +
      (f.disposition || "") + " " +
      (f.qaPassed || "") + " " +
      (f.reason || "")
    ).toLowerCase();

    return (
      f.isDisputed === true ||
      f.disputeStatus === "Disputed" ||
      text.includes("disput") ||
      text.includes("appeal") ||
      text.includes("reconsider") ||
      text.includes("contest") ||
      text.includes("incorrect") ||
      text.includes("audit pending")
    );
  };

  const [coachingToEmail, setCoachingToEmail] = useState("");
  const [coachingCcEmail, setCoachingCcEmail] = useState("");
  const [newCoachingCcInput, setNewCoachingCcInput] = useState("");
  const [coachingSubject, setCoachingSubject] = useState("QC Coaching Follow-Up - {{RepName}}");
  const [coachingSaves, setCoachingSaves] = useState("");
  const [coachingCancellations, setCoachingCancellations] = useState("");
  const [coachingRefunds, setCoachingRefunds] = useState("");
  const [coachingAction, setCoachingAction] = useState<"Improve" | "Replicate">("Improve");
  const [coachingNotes, setCoachingNotes] = useState("");
  const [coachingIncludeDoc, setCoachingIncludeDoc] = useState(true);
  const [coachingDocUrl, setCoachingDocUrl] = useState<string | null>(null);
  const [coachingResults, setCoachingResults] = useState<any | null>(null);
  const [showCoachingPreviewModal, setShowCoachingPreviewModal] = useState(false);
  const [previewHtml, setPreviewHtml] = useState("");

  // Settings & Sysowner Spreadsheet Management States
  const [selectedConfigSupEmail, setSelectedConfigSupEmail] = useState(supervisorEmail || "");
  const [settingsQCSheetID, setSettingsQCSheetID] = useState("");
  const [settingsQCSheetName, setSettingsQCSheetName] = useState("");
  const [settingsQCDept, setSettingsQCDept] = useState<"Customer Retention" | "Client Experience" | "Data Entry">("Customer Retention");
  const [supervisorsDetailed, setSupervisorsDetailed] = useState<{ name: string; email: string }[]>([]);

  // GENERAL SIGNATURE SETS
  const [settingsSenderName, setSettingsSenderName] = useState("");

  // CENTRAL EMAILS SORTS/FILTERS CENTRAL HISTORY
  const [historyItems, setHistoryItems] = useState<HistoryRecord[]>([]);
  const [historyHeaders, setHistoryHeaders] = useState<string[]>([]);
  const [historySummary, setHistorySummary] = useState<any>(null);
  const [historyFilters, setHistoryFilters] = useState({
    search: "",
    supervisor: "all",
    repName: "all",
    emailType: "all",
    dateFrom: "",
    dateTo: "",
    logSheet: "Disciplinary Log"
  });
  const [historyFilterOptions, setHistoryFilterOptions] = useState<{ supervisors: string[]; reps: string[]; emailTypes: string[] }>({
    supervisors: [],
    reps: [],
    emailTypes: []
  });
  const [historyPage, setHistoryPage] = useState(1);
  const historyPageSize = 10;

  // MODAL LIVE COMPILE EMAIL PREVIEW
  const [previewModalPayload, setPreviewModalPayload] = useState<{ title: string; html: string; onConfirm: () => void } | null>(null);
  const [selectedHistoryItem, setSelectedHistoryItem] = useState<HistoryRecord | null>(null);

  // Memoized merged list of reps for termination (termReps from Rep List + reps from REPS_USERS fallback)
  const finalTermReps = useMemo(() => {
    const merged = [...termReps];
    const seenNames = new Set(merged.map(r => r.name.toLowerCase()));
    for (const r of reps) {
      if (!seenNames.has(r.name.toLowerCase())) {
        merged.push(r);
        seenNames.add(r.name.toLowerCase());
      }
    }
    return merged;
  }, [termReps, reps]);

  // 1. Initial Load Hook
  useEffect(() => {
    fetchCoreData();
  }, [token, supervisorName]);

  const fetchCoreData = async () => {
    if (!token) return;
    setLoading(true);
    try {
      // 1. Load active reps
      const repsRes = await getRepsForSupervisor(supervisorName, token);
      if (repsRes.success && repsRes.reps) {
        setReps(repsRes.reps);
        // Default select all in bulk menus
        setPayslipSelectedIndices(repsRes.reps.map((_, i) => i));
        setBlankSelectedIndices(repsRes.reps.map((_, i) => i));
      }

      // 2. Load termination reasons
      const reasonsRes = await getTerminationReasons(token);
      if (reasonsRes.success && reasonsRes.reasons) {
        setTerminationReasons(reasonsRes.reasons);
      }

      // 3. Load supervisor's existing signature (from Whitelist tab properties index column)
      // Whitelist fetch gets whitelisted supervisor, which aligns with supervisorName
      const supsRes = await getCcEmails("termination", token); // just to ensure sheet
      // Ensure all sheet environments
      await getCcEmails("deactivation", token);
      await getCcEmails("disciplinary", token);

      // Cache supervisor custom settings signature if present
      const savedCCDeactivation = await getCcEmails("deactivation", token);
      const savedCCDisciplinary = await getCcEmails("disciplinary", token);
      const savedCCTermination = await getCcEmails("termination", token);
      const savedCCCoaching = await getCcEmails("coaching", token);

      setCcLists({
        deactivation: savedCCDeactivation.emails || [],
        disciplinary: savedCCDisciplinary.emails || [],
        termination: savedCCTermination.emails || [],
        coaching: savedCCCoaching.emails || []
      });

      // Load Rep List for termination letter
      const termRepsRes = await getRepsFromRepList(supervisorName, token);
      if (termRepsRes.success && termRepsRes.reps) {
        setTermReps(termRepsRes.reps);
      }

      // Load IT Queue Address
      const queueRes = await getItTicketsQueueAddresses(token);
      if (queueRes.success && queueRes.emails) {
        setItQueueEmails(queueRes.emails);
        if (queueRes.emails.length > 0) {
          setItEmail(queueRes.emails[0]);
        }
      }

      // Fetch default signature settings from supervisors table
      const meta = await getRepsForSupervisor(supervisorName, token); // gets reps

      // Load QC Spreadsheet configurations
      const qcConfigsRes = await getQCConfigurations(token);
      setCoachingConfigs(qcConfigsRes);

      // Load whitelisted supervisors for Sysowner dropdown configs
      const detailedSups = await getSupervisorsDetailed(token);
      setSupervisorsDetailed(detailedSups || []);
      
      // Auto load the current supervisor's signature from detailedSups
      if (detailedSups && detailedSups.length > 0) {
        const currentSup = detailedSups.find(s => 
          (s.name && s.name.toLowerCase().trim() === supervisorName.toLowerCase().trim()) || 
          (s.email && s.email.toLowerCase().trim() === supervisorEmail.toLowerCase().trim())
        );
        if (currentSup && currentSup.signature) {
          setSignatureBase64(currentSup.signature);
        }
      }
    } catch (err: any) {
      console.warn("Failed core bootstrapping of HR environment", err);
    } finally {
      setLoading(false);
    }
  };

  // Helper file converter base64
  const convertFileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = e => resolve(e.target?.result as string);
      reader.onerror = err => reject(err);
      reader.readAsDataURL(file);
    });
  };

  const handleFileDrop = async (e: React.ChangeEvent<HTMLInputElement>, fieldSetter: (fileData: { name: string; type: string; data: string } | null) => void) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      if (file.size > 5 * 1024 * 1024) {
        onAlert("Attachment must be under 5MB.", "error");
        return;
      }
      try {
        const base64Url = await convertFileToBase64(file);
        // clean base64 data
        const base64Raw = base64Url.split(",")[1] || base64Url;
        fieldSetter({
          name: file.name,
          type: file.type || "application/octet-stream",
          data: base64Raw
        });
        onAlert(`File attached: ${file.name}`, "success");
      } catch (err) {
        onAlert("Failed to compile file attachment.", "error");
      }
    }
  };

  // === COACHING TOOL HANDLERS ===

  const getCoachingSelectedRep = () => {
    if (coachingRepIdx === "" || !reps[coachingRepIdx]) return null;
    return reps[coachingRepIdx];
  };

  const handleRunAooAnalysis = (currList: any[], prevList: any[]) => {
    setAiAooLoading(true);
    setAiAooError(null);
    setAiAooAnalysis(null);

    // Artificial tiny timeout for polished feel
    setTimeout(() => {
      try {
        const rep = getCoachingSelectedRep();
        const repName = rep ? rep.name : "Agent";

        if (currList.length === 0 && prevList.length === 0) {
          setAiAooAnalysis({
            summary: "No evaluation outcomes recorded in either the current or previous period to analyze.",
            categories: [],
            coachingDirectives: ["Select a date range with populated evaluations to view comparisons."]
          });
          setAiAooLoading(false);
          return;
        }

        // Split raw values, normalize them, and default to "Passed" if blank
        const splitRawAoo = (val: string): string[] => {
          const raw = String(val || "").trim();
          if (!raw || raw.toUpperCase() === "N/A" || raw.toUpperCase() === "NULL" || raw.toUpperCase() === "NONE") {
            return ["Passed"];
          }
          return raw
            .split(/[,/;|&]|\band\b/i)
            .map(s => s.trim())
            .filter(s => s.length > 0);
        };

        const normalizeAooPart = (part: string): string => {
          const low = part.toLowerCase();
          if (low.includes("profes") || low.includes("attitude") || low.includes("tone") || low.includes("language") || low.includes("courtesy") || low.includes("professionalism")) {
            return "Professionalism";
          }
          if (low.includes("dead") || low.includes("air") || low.includes("silence") || low.includes("pause")) {
            return "Dead Air";
          }
          if (low.includes("hold") || low.includes("transfer")) {
            return "Hold Procedure";
          }
          if (low.includes("verif") || low.includes("verify") || low.includes("customer id")) {
            return "Verification";
          }
          if (low.includes("dispo") || low.includes("status")) {
            return "Disposition";
          }
          if (low.includes("avoid") || low.includes("hung up") || low.includes("avoidance")) {
            return "Call Avoidance";
          }
          if (low.includes("script") || low.includes("disclosure") || low.includes("verbatim")) {
            return "Script Adherence";
          }
          if (low.includes("control") || low.includes("listening")) {
            return "Call Control";
          }
          if (low.includes("save") || low.includes("saves") || low.includes("retention")) {
            return "Customer Retention Save";
          }
          if (low.includes("pass") || low === "compliant" || low === "perfect" || low === "successful" || low === "none") {
            return "Passed";
          }
          if (low.includes("work quality") || low === "qa" || low === "quality") {
            return "Work Quality";
          }
          return part
            .trim()
            .split(/\s+/)
            .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
            .join(" ");
        };

        const getsCategoryMatch = (f: any, targetCategory: string): boolean => {
          const parts = splitRawAoo(f.aoo).map(normalizeAooPart);
          return parts.includes(targetCategory);
        };

        const isPositiveCategory = (name: string): boolean => {
          const norm = name.toLowerCase();
          return (
            norm.includes("pass") ||
            norm.includes("success") ||
            norm.includes("save") ||
            norm.includes("compliant") ||
            norm.includes("satisfactory") ||
            norm.includes("perfect") ||
            norm.includes("excellent") ||
            norm.includes("positive")
          );
        };

        // Determine all unique normalized categories present across both weeks
        const allAoos = new Set<string>();
        currList.forEach(f => {
          splitRawAoo(f.aoo).map(normalizeAooPart).forEach(cat => allAoos.add(cat));
        });
        prevList.forEach(f => {
          splitRawAoo(f.aoo).map(normalizeAooPart).forEach(cat => allAoos.add(cat));
        });

        const categories: any[] = [];
        let totalCurrentIncidents = 0;
        let totalPreviousIncidents = 0;

        allAoos.forEach(aooName => {
          const currentMatches = currList.filter(f => getsCategoryMatch(f, aooName));
          const prevMatches = prevList.filter(f => getsCategoryMatch(f, aooName));

          const currentCount = currentMatches.length;
          const previousCount = prevMatches.length;

          totalCurrentIncidents += currentCount;
          totalPreviousIncidents += previousCount;

          const examples = currentMatches.slice(0, 3).map(f => {
            return f.leadId && f.leadId !== "N/A" ? `Lead ID: ${f.leadId}` : `Date: ${f.date || "N/A"}`;
          });

          // Custom explanation & dynamic trend classifier
          const isPositive = isPositiveCategory(aooName);
          let trendType: "improvement" | "regression" | "neutral" = "neutral";
          let explanation = "";

          if (currentCount > previousCount) {
            const diff = currentCount - previousCount;
            if (isPositive) {
              trendType = "improvement";
              explanation = `Excellent upward trend! "${aooName}" has improved by +${diff} relative to the last period baseline. Keep up the high standard!`;
            } else {
              trendType = "regression";
              explanation = `Occurrences escalated by +${diff} relative to the last period baseline. Recommend targeted coaching focus here.`;
            }
          } else if (currentCount < previousCount) {
            const diff = previousCount - currentCount;
            if (isPositive) {
              trendType = "regression";
              explanation = `Occurrences decreased by -${diff} compared to the previous period. Focus on increasing successful outcome counts.`;
            } else {
              trendType = "improvement";
              explanation = `Outstanding improvement trend! Occurrences reduced by -${diff} compared to the previous period baseline.`;
            }
          } else {
            trendType = "neutral";
            if (currentCount > 0) {
              explanation = `Maintained a steady count of ${currentCount} instance(s) across both periods. Continue quality monitoring.`;
            } else {
              explanation = `No active occurrences of "${aooName}" in either period.`;
            }
          }

          categories.push({
            name: aooName,
            currentCount,
            previousCount,
            explanation,
            examples,
            isPositiveEffect: isPositive,
            trendType
          });
        });

        // Sort descending by current count
        categories.sort((a, b) => b.currentCount - a.currentCount);

        let summary = "";
        const regressed = categories.filter(c => c.trendType === "regression");
        const improved = categories.filter(c => c.trendType === "improvement");

        if (currList.length === 0) {
          summary = `No active evaluation records exist for ${repName} in the current period.`;
        } else {
          summary = `Performance Analysis: Out of ${currList.length} current period evaluations, we mapped ${totalCurrentIncidents} cumulative AOO category flags comparison against ${totalPreviousIncidents} from the previous period.`;
          if (regressed.length > 0) {
            summary += ` Note performance regression in the "${regressed.map(c => c.name).slice(0, 1).join("")}" category.`;
          }
          if (improved.length > 0) {
            summary += ` Positive progress was achieved in minimizing errors or increasing successes such as "${improved.map(c => c.name).slice(0, 1).join("")}".`;
          }
        }

        const coachingDirectives: string[] = [];
        if (regressed.length > 0) {
          regressed.slice(0, 2).forEach(cat => {
            coachingDirectives.push(`Perform active listening session on recent audits flagged with "${cat.name}".`);
          });
        }
        coachingDirectives.push("Establish positive reinforcement on correct standard outcome dispositions during team huddles.");
        coachingDirectives.push("Address any procedural gaps in the customer retention flow to ensure a stable saves pipeline.");

        setAiAooAnalysis({
          summary,
          categories,
          coachingDirectives
        });
      } catch (err: any) {
        console.error(err);
        setAiAooError(err.message || String(err));
      } finally {
        setAiAooLoading(false);
      }
    }, 400);
  };

  const handleSearchQC = async () => {
    const rep = getCoachingSelectedRep();
    if (!rep) {
      onAlert("Please select a target representative first.", "error");
      return;
    }

    setCoachingSearchLoading(true);
    setCoachingSearchError(null);
    setCoachingFeedbacks([]);
    setCoachingPrevFeedbacks([]);
    setAiAooAnalysis(null);
    setAiAooError(null);
    setSelectedQCItems([]);
    
    // Stop any playing audio on search
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setAudioPlaying(false);
    setActiveAudioUrl(null);

    try {
      // 1. Fetch current week's evaluations
      const res = await getFeedbackDataForRep(
        rep.name,
        coachingStartDate,
        coachingEndDate,
        supervisorEmail,
        coachingDepartment,
        token
      );

      // 2. Compute previous week's date range
      const currentStart = new Date(coachingStartDate);
      const currentEnd = new Date(coachingEndDate);
      let diffTime = Math.abs(currentEnd.getTime() - currentStart.getTime());
      let diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) || 7;
      if (diffDays <= 0) diffDays = 7;

      const prevStart = new Date(currentStart);
      prevStart.setDate(prevStart.getDate() - diffDays);
      const prevEnd = new Date(currentStart);
      prevEnd.setDate(prevEnd.getDate() - 1);

      const prevStartStr = prevStart.toISOString().split("T")[0];
      const prevEndStr = prevEnd.toISOString().split("T")[0];

      // 3. Fetch previous week's evaluations
      const prevRes = await getFeedbackDataForRep(
        rep.name,
        prevStartStr,
        prevEndStr,
        supervisorEmail,
        coachingDepartment,
        token
      );

      let prevList = prevRes.success ? (prevRes.feedbacks || []) : [];
      setCoachingPrevFeedbacks(prevList);

      if (res.success) {
        const currList = res.feedbacks || [];
        setCoachingFeedbacks(currList);
        setActiveQCSpreadsheetName(res.activeSheetName || "QC Sheet");
        
        if (currList.length === 0) {
          onAlert(`No QC evaluations found for ${rep.name} in selected dates.`, "info");
        } else {
          onAlert(`Loaded ${currList.length} evaluations (and ${prevList.length} from previous week)! Starting AI AOO analysis...`, "success");
          // Pre-select all current week items by default
          setSelectedQCItems(currList.map((_, i) => i));

          // Run AI analysis
          handleRunAooAnalysis(currList, prevList);
        }
      } else {
        setCoachingSearchError(res.error || "Failed to search QC spreadsheet.");
        setActiveQCSpreadsheetName(res.activeSheetName || "Error");
        onAlert(res.error || "QC spreadsheet query failed.", "error");
      }
    } catch (err: any) {
      setCoachingSearchError(err.message || String(err));
      onAlert("Error searching QC evaluations.", "error");
    } finally {
      setCoachingSearchLoading(false);
    }
  };

  const handlePlayRecording = (recordingUrl: string) => {
    if (!recordingUrl) return;

    if (activeAudioUrl === recordingUrl) {
      // Toggle play state
      if (audioRef.current) {
        if (audioPlaying) {
          audioRef.current.pause();
          setAudioPlaying(false);
        } else {
          setAudioLoading(true);
          audioRef.current.play()
            .then(() => {
              setAudioPlaying(true);
              setAudioLoading(false);
            })
            .catch(() => {
              setAudioLoading(false);
              onAlert("CORS Audio streaming block encountered. Playing fallback...", "info");
            });
        }
      }
      return;
    }

    // New url
    setAudioLoading(true);
    setActiveAudioUrl(recordingUrl);
    setAudioProgress(0);
    setAudioPlaying(false);

    setTimeout(() => {
      if (audioRef.current) {
        audioRef.current.volume = audioVolume;
        audioRef.current.play()
          .then(() => {
            setAudioPlaying(true);
            setAudioLoading(false);
          })
          .catch(err => {
            console.warn("Playback stream failed, retrying through proxy...", err);
            // Fallback will stream via our Node proxy route directly!
            if (audioRef.current) {
              audioRef.current.src = `/api/proxy-recording?url=${encodeURIComponent(recordingUrl)}`;
              audioRef.current.play()
                .then(() => {
                  setAudioPlaying(true);
                  setAudioLoading(false);
                })
                .catch(() => {
                  setAudioLoading(false);
                  onAlert("Recording fetch source is currently offline or unreachable.", "error");
                });
            }
          });
      }
    }, 100);
  };

  const handleAudioTimeUpdate = () => {
    if (audioRef.current && audioRef.current.duration) {
      setAudioProgress((audioRef.current.currentTime / audioRef.current.duration) * 100);
    }
  };

  const handleAudioLoadedMetadata = () => {
    if (audioRef.current) {
      setAudioDuration(audioRef.current.duration || 0);
    }
  };

  const handleAudioEnded = () => {
    setAudioPlaying(false);
    setAudioProgress(0);
  };

  const handleAudioVolumeChange = (v: number) => {
    setAudioVolume(v);
    if (audioRef.current) {
      audioRef.current.volume = v;
    }
  };

  const handleAudioSeek = (percentage: number) => {
    if (audioRef.current && audioRef.current.duration) {
      const time = (percentage / 100) * audioRef.current.duration;
      audioRef.current.currentTime = time;
      setAudioProgress(percentage);
    }
  };

  const handleGoToCoachingForm = () => {
    const rep = getCoachingSelectedRep();
    if (!rep) {
      onAlert("Please select a representative first.", "error");
      return;
    }
    
    // Check if the Selected rep has a corporate email, if not prompt
    setCoachingToEmail(rep.corporateEmail || rep.email || "");
    
    // Pre-populate CC with logged-in supervisor email and custom QC cc defaults
    const coachingCcs = (ccLists.coaching || []).map(c => c.email).join(", ");
    setCoachingCcEmail(coachingCcs ? `${supervisorEmail}, ${coachingCcs}` : supervisorEmail);
    
    let defaultSubject = `QC Evaluations Coaching Follow-Up - ${rep.name}`;
    setCoachingSubject(defaultSubject);
    
    // Clear rated forms
    setCoachingSaves("");
    setCoachingCancellations("");
    setCoachingRefunds("");
    setCoachingNotes("");
    setCoachingDocUrl(null);
    setCoachingResults(null);
    setCoachingStep("form");
  };

  const generateCoachingHTMLBody = (
    repName: string,
    selectedFeedbacks: any[],
    docUrl: string | null
  ) => {
    const isRetention = coachingDepartment === "Customer Retention";
    const isCX = coachingDepartment === "Client Experience";
    const isReplicate = coachingAction === "Replicate";

    // 1. Calculate color thresholds and percentage displays for saves, cancel, refund
    const formatPct = (valStr: string) => {
      if (!valStr || valStr.trim() === "" || valStr.trim() === "N/A") return "N/A";
      let clean = valStr.trim().replace(/%/g, "");
      let num = parseFloat(clean);
      if (isNaN(num)) return valStr;
      if (num > 0 && num < 1) num = num * 100;
      return num.toFixed(2) + "%";
    };

    const getPtcDetails = (valStr: string, type: "saves" | "cancellation" | "refund") => {
      const formatted = formatPct(valStr);
      if (formatted === "N/A") return { formatted, color: "#6b7280" };
      const num = parseFloat(formatted.replace(/%/g, ""));
      if (isNaN(num)) return { formatted, color: "#6b7280" };
      let isHealthy = false;
      if (type === "saves") isHealthy = num >= 40;
      else if (type === "cancellation") isHealthy = num < 30;
      else if (type === "refund") isHealthy = num < 20;
      return { formatted, color: isHealthy ? "#059669" : "#dc2626" };
    };

    const savesDetails = getPtcDetails(coachingSaves, "saves");
    const cancellationDetails = getPtcDetails(coachingCancellations, "cancellation");
    const refundDetails = getPtcDetails(coachingRefunds, "refund");

    const statusBorderColor = isReplicate ? "#059669" : "#dc2626";
    const statusActionText = isReplicate ? "replicate" : "improve";

    // Signature display HTML inside email
    const signatureHtml = signatureBase64
      ? `<img src="cid:signature" alt="Supervisor Signature" style="max-width:200px; max-height:80px; margin-top:10px; display:block;" />`
      : "";

    let html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin: 0; padding: 0; font-family: Arial, Helvetica, sans-serif; background-color: #f3f4f6;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f3f4f6; padding: 20px 10px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" border="0" style="background-color: #ffffff; border-radius: 12px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1); overflow: hidden;">
          
          <!-- Elegant Purple Header -->
          <tr>
            <td style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; text-align: center;">
              <h1 style="color: #ffffff; margin: 0; font-size: 24px; font-weight: 600; font-family: Arial, Helvetica, sans-serif;">Coaching Follow-Up</h1>
              <p style="color: #e0e7ff; margin: 8px 0 0 0; font-size: 14px; font-family: Arial, Helvetica, sans-serif;">Performance Feedback &amp; Development Plan</p>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td style="padding: 40px 30px; font-family: Arial, Helvetica, sans-serif;">
              <p style="font-size: 16px; color: #111827; margin: 0 0 20px 0; font-weight: 600;">${repName},</p>
              <p style="font-size: 14px; color: #4b5563; margin: 0 0 25px 0; line-height: 1.6;">As we discussed, I've attached the feedback evaluation and the numbers.</p>
    `;

    if (isRetention) {
      html += `
              <!-- Dynamic Status Block (Improve / Replicate) -->
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f9fafb; border-left: 4px solid ${statusBorderColor}; border-radius: 8px; margin: 20px 0;">
                <tr>
                  <td style="padding: 20px; font-family: Arial, Helvetica, sans-serif;">
                    <p style="font-size: 14px; color: #374151; margin: 0; line-height: 1.7;">
                      This is a follow-up email to our feedback session. We need to <strong style="color: ${statusBorderColor};">${statusActionText}</strong> last week's performance in terms of <strong style="color: ${savesDetails.color};">saves (${savesDetails.formatted})</strong>, <strong style="color: ${cancellationDetails.color};">cancellations (${cancellationDetails.formatted})</strong> and <strong style="color: ${refundDetails.color};">refund percentage (${refundDetails.formatted})</strong>. Finally, make sure to focus on correcting the discussed behaviors and auto-fails to perform better during these scenarios and capitalize with the CSAT.
                    </p>
                  </td>
                </tr>
              </table>
      `;
    } else {
      html += `
              <!-- CX/DE Style Status Block -->
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f9fafb; border-left: 4px solid ${statusBorderColor}; border-radius: 8px; margin: 20px 0;">
                <tr>
                  <td style="padding: 20px; font-family: Arial, Helvetica, sans-serif;">
                    <p style="font-size: 14px; color: #374151; margin: 0; line-height: 1.7;">
                      Thank you for taking the time to attend our coaching session. I appreciate your engagement and willingness to improve. Please actively implement the corrections we discussed and continue to <strong style="color: ${statusBorderColor};">replicate positive behaviors</strong> to enhance your overall performance.
                    </p>
                  </td>
                </tr>
              </table>
      `;
    }

    // Google Doc shared report
    if (docUrl) {
      html += `
              <!-- Google Doc Report Block -->
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #eff6ff; border: 1px solid #3b82f6; border-radius: 8px; margin: 20px 0;">
                <tr>
                  <td style="padding: 15px; font-family: Arial, Helvetica, sans-serif;">
                    <p style="font-size: 14px; color: #1e40af; margin: 0; font-weight: 600;">Feedback Evaluation Report</p>
                    <p style="font-size: 13px; color: #3b82f6; margin: 8px 0 0 0;">
                      <a href="${docUrl}" target="_blank" style="color: #2563eb; text-decoration: underline; font-weight: 500;">Click here to view the full feedback report</a>
                    </p>
                  </td>
                </tr>
              </table>
      `;
    }

    // Additional Notes
    if (coachingNotes.trim()) {
      html += `
              <!-- Additional Notes Block -->
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #fefce8; border-left: 4px solid #ca8a04; border-radius: 8px; margin: 20px 0;">
                <tr>
                  <td style="padding: 20px; font-family: Arial, Helvetica, sans-serif;">
                    <p style="font-size: 14px; color: #854d0e; margin: 0 0 8px 0; font-weight: 600;">Additional Notes:</p>
                    <p style="font-size: 14px; color: #374151; margin: 0; line-height: 1.7;">${coachingNotes.trim().replace(/\n/g, "<br>")}</p>
                  </td>
                </tr>
              </table>
      `;
    }

    html += `
              <p style="font-size: 14px; color: #4b5563; margin: 25px 0 0 0;">If you have any questions, please let me know.</p>
            </td>
          </tr>

          <!-- Regards & Signature Image -->
          <tr>
            <td style="background-color: #f9fafb; padding: 30px; border-top: 1px solid #e5e7eb; border-radius: 0 0 12px 12px; font-family: Arial, Helvetica, sans-serif;">
              <p style="font-size: 14px; color: #6b7280; margin: 0 0 5px 0; font-style: italic;">Regards,</p>
              <p style="font-size: 16px; color: #111827; margin: 0 0 10px 0; font-weight: 600;">${supervisorName}</p>
              ${signatureHtml}
            </td>
          </tr>

          <!-- Fine-print Footer -->
          <tr>
            <td style="background-color: #f3f4f6; padding: 15px; text-align: center; border-top: 1px solid #e5e7eb;">
              <p style="margin: 0; font-size: 12px; color: #9ca3af; font-family: Arial, Helvetica, sans-serif;">AGM Coaching Tool &bull; Automated Follow-Up System</p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

    return html;
  };

  const generatePreCoachingNoticeHTML = (
    repName: string,
    department: string,
    selectedFeedbacks: any[],
    docUrl: string | null,
    startDate?: string,
    endDate?: string,
    notes?: string
  ) => {
    const signatureHtml = signatureBase64
      ? `<img src="cid:signature" alt="Supervisor Signature" style="max-width:200px; max-height:80px; margin-top:10px; display:block;" />`
      : "";

    // Google Doc Report Link Block
    let docLinkHtml = "";
    if (docUrl) {
      docLinkHtml = `
        <!-- Extracted Evaluation Google Doc Attachment Banner -->
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%); border: 1.5px solid #3b82f6; border-radius: 12px; margin: 25px 0; box-shadow: 0 2px 4px rgba(59,130,246,0.08);">
          <tr>
            <td style="padding: 20px; font-family: Arial, Helvetica, sans-serif;">
              <table width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="vertical-align: top;">
                    <p style="font-size: 15px; color: #1e40af; margin: 0 0 6px 0; font-weight: 700;">
                      📄 Extracted QC Evaluation Report (Google Doc)
                    </p>
                    <p style="font-size: 13px; color: #1e3a8a; margin: 0 0 14px 0; line-height: 1.5;">
                      The complete extracted evaluation document with itemized scores, verbatim call notes, and compliance details has been generated in Google Docs and linked below:
                    </p>
                    <a href="${docUrl}" target="_blank" style="display: inline-block; background-color: #2563eb; color: #ffffff; text-decoration: none; font-size: 13px; font-weight: 700; padding: 10px 22px; border-radius: 8px; box-shadow: 0 2px 4px rgba(37,99,235,0.25);">
                      🔗 Open Extracted Evaluation Document
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      `;
    }

    // Additional Notes / Agenda
    let notesHtml = "";
    if (notes && notes.trim()) {
      notesHtml = `
        <!-- Session Notes / Directives -->
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #fefce8; border-left: 4px solid #eab308; border-radius: 8px; margin: 20px 0;">
          <tr>
            <td style="padding: 18px; font-family: Arial, Helvetica, sans-serif;">
              <p style="font-size: 12px; color: #854d0e; margin: 0 0 6px 0; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px;">Coaching Agenda & Directives:</p>
              <p style="font-size: 14px; color: #334155; margin: 0; line-height: 1.6;">${notes.trim().replace(/\n/g, "<br>")}</p>
            </td>
          </tr>
        </table>
      `;
    }

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin: 0; padding: 0; font-family: Arial, Helvetica, sans-serif; background-color: #f1f5f9;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f1f5f9; padding: 30px 10px;">
    <tr>
      <td align="center">
        <table width="620" cellpadding="0" cellspacing="0" border="0" style="background-color: #ffffff; border-radius: 16px; box-shadow: 0 10px 25px -5px rgba(0,0,0,0.1); overflow: hidden; border: 1px solid #e2e8f0;">
          
          <!-- Indigo-Purple Gradient Header Banner -->
          <tr>
            <td style="background: linear-gradient(135deg, #1e1b4b 0%, #3730a3 50%, #4f46e5 100%); padding: 32px 28px; text-align: center;">
              <table width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="center">
                    <span style="background-color: rgba(255,255,255,0.15); color: #e0e7ff; font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 1.5px; padding: 4px 12px; border-radius: 20px; border: 1px solid rgba(255,255,255,0.25);">
                      Notice &bull; Scheduled Feedback Session
                    </span>
                    <h1 style="color: #ffffff; margin: 14px 0 6px 0; font-size: 22px; font-weight: 800; font-family: Arial, Helvetica, sans-serif; letter-spacing: -0.3px;">
                      QC Coaching Session Notice
                    </h1>
                    <p style="color: #c7d2fe; margin: 0; font-size: 13px; font-family: Arial, Helvetica, sans-serif; font-weight: 500;">
                      Quality Control Performance Review &amp; Compliance Sync
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Notice Body -->
          <tr>
            <td style="padding: 36px 30px; font-family: Arial, Helvetica, sans-serif;">
              <p style="font-size: 16px; color: #0f172a; margin: 0 0 18px 0; font-weight: 700;">
                Hello ${repName},
              </p>

              <p style="font-size: 14px; color: #334155; margin: 0 0 18px 0; line-height: 1.7;">
                Please be advised that we have scheduled an upcoming <strong>QC Coaching Feedback Session</strong> to review your recent Quality Control (QC) evaluations on the floor.
              </p>

              <p style="font-size: 14px; color: #334155; margin: 0 0 24px 0; line-height: 1.7;">
                We will sync up shortly to review call recordings, outline quality improvements, analyze areas of opportunity (AOO), and clarify compliance standards to support your performance in <strong>${department}</strong>.
              </p>

              <!-- Session Details Summary Card -->
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; margin: 20px 0;">
                <tr>
                  <td style="padding: 20px; font-family: Arial, Helvetica, sans-serif;">
                    <p style="font-size: 11px; color: #64748b; font-weight: 800; text-transform: uppercase; letter-spacing: 0.8px; margin: 0 0 12px 0;">
                      Session Details
                    </p>
                    <table width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td width="50%" style="padding-bottom: 8px; font-size: 13px; color: #334155;">
                          <strong>Representative:</strong> ${repName}
                        </td>
                        <td width="50%" style="padding-bottom: 8px; font-size: 13px; color: #334155;">
                          <strong>Department:</strong> ${department}
                        </td>
                      </tr>
                      <tr>
                        <td width="50%" style="padding-bottom: 8px; font-size: 13px; color: #334155;">
                          <strong>Supervisor / Coach:</strong> ${supervisorName}
                        </td>
                        <td width="50%" style="padding-bottom: 8px; font-size: 13px; color: #334155;">
                          <strong>Evaluations Selected:</strong> ${selectedFeedbacks.length}
                        </td>
                      </tr>
                      ${startDate && endDate ? `
                      <tr>
                        <td colspan="2" style="font-size: 13px; color: #334155;">
                          <strong>Evaluation Period:</strong> ${startDate} to ${endDate}
                        </td>
                      </tr>` : ""}
                    </table>
                  </td>
                </tr>
              </table>

              ${docLinkHtml}

              ${notesHtml}

              <p style="font-size: 14px; color: #475569; margin: 28px 0 0 0; line-height: 1.6;">
                If you have any questions prior to our meeting, please let me know.
              </p>
            </td>
          </tr>

          <!-- Regards & Signature -->
          <tr>
            <td style="background-color: #f8fafc; padding: 28px 30px; border-top: 1px solid #e2e8f0; font-family: Arial, Helvetica, sans-serif;">
              <p style="font-size: 13px; color: #64748b; margin: 0 0 4px 0; font-style: italic;">Best regards,</p>
              <p style="font-size: 16px; color: #0f172a; margin: 0 0 4px 0; font-weight: 700;">${supervisorName}</p>
              ${signatureHtml}
            </td>
          </tr>

          <!-- Fine-Print Footer -->
          <tr>
            <td style="background-color: #f1f5f9; padding: 16px; text-align: center; border-top: 1px solid #e2e8f0;">
              <p style="margin: 0; font-size: 11px; color: #94a3b8; font-family: Arial, Helvetica, sans-serif;">
                AGM Quality Assurance &bull; Automated Pre-Coaching Notification System
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
  };

  const handleSendPreCoachingNotice = async () => {
    const rep = getCoachingSelectedRep();
    if (!rep) {
      onAlert("Please select a candidate representative first.", "info");
      return;
    }

    setLoading(true);
    try {
      const selectedFeedbacks = coachingFeedbacks.filter((_, idx) => selectedQCItems.includes(idx));
      
      // Auto-generate Google Doc for selected evaluations matching current selection
      let generatedDocUrl: string | null = null;
      if (coachingIncludeDoc && selectedFeedbacks.length > 0) {
        try {
          generatedDocUrl = await createCoachingReportDoc(
            rep.name,
            supervisorName,
            selectedFeedbacks,
            coachingDepartment,
            token
          );
          setCoachingDocUrl(generatedDocUrl);
        } catch (docErr: any) {
          console.warn("Notice doc generation warning:", docErr);
        }
      }

      const subject = `Notice: Scheduled QC Feedback Session - ${rep.name}`;
      const noticeBody = generatePreCoachingNoticeHTML(
        rep.name,
        coachingDepartment,
        selectedFeedbacks,
        generatedDocUrl,
        coachingStartDate,
        coachingEndDate,
        coachingNotes
      );

      await sendGmailHTML(
        supervisorName,
        coachingToEmail,
        subject,
        noticeBody,
        token,
        coachingCcEmail,
        undefined,
        signatureBase64
      );

      // Log pre-coaching notice email to master sheet
      await logEmailHistory(
        {
          timestamp: new Date().toISOString(),
          supervisor: supervisorName,
          repName: rep.name,
          emailType: "Pre-Coaching Notice",
          warningType: "QC Pre-Coaching Notice",
          details: `Pre-Coaching feedback session notice sent for ${selectedFeedbacks.length} evaluation(s). ${generatedDocUrl ? `Attached Doc: ${generatedDocUrl}` : ""}`,
          sentTo: coachingToEmail,
          cc: coachingCcEmail,
          hasAttachment: generatedDocUrl ? "Yes" : "No"
        },
        token
      );

      onAlert("Pre-coaching session notification sent successfully to the representative!", "success");
    } catch (err: any) {
      onAlert(`Failed to send pre-coaching notice: ${err.message || String(err)}`, "error");
    } finally {
      setLoading(false);
    }
  };

  const handlePreCoachingNoticePreview = () => {
    const rep = getCoachingSelectedRep();
    if (!rep) {
      onAlert("Please select a candidate representative first.", "info");
      return;
    }
    const selectedFeedbacks = coachingFeedbacks.filter((_, idx) => selectedQCItems.includes(idx));
    
    // In preview mode use existing or mock Google Doc URL if option enabled
    const mockOrRealDocUrl = coachingIncludeDoc
      ? (coachingDocUrl || "https://docs.google.com/document/d/mock-coaching-report-doc-id/edit")
      : null;

    let renderedHtml = generatePreCoachingNoticeHTML(
      rep.name,
      coachingDepartment,
      selectedFeedbacks,
      mockOrRealDocUrl,
      coachingStartDate,
      coachingEndDate,
      coachingNotes
    );

    if (signatureBase64) {
      renderedHtml = renderedHtml.replace(/src="cid:signature"/g, `src="${signatureBase64}"`);
    }

    setPreviewHtml(renderedHtml);
    setShowCoachingPreviewModal(true);
  };

  const handleCoachingEmailPreview = () => {
    const rep = getCoachingSelectedRep();
    if (!rep) {
      onAlert("Please select a candidate representative first.", "info");
      return;
    }
    const selectedFeedbacks = coachingFeedbacks.filter((_, idx) => selectedQCItems.includes(idx));
    
    // In preview mode we don't call createCoachingReportDoc to prevent generating spam files.
    // Instead, we pass a mocked URL if coachingIncludeDoc is checked, so the user can see how it will render.
    const mockDocUrl = coachingIncludeDoc ? "https://docs.google.com/document/d/mock-coaching-report-doc-id/edit" : null;
    
    let renderedHtml = generateCoachingHTMLBody(rep.name, selectedFeedbacks, mockDocUrl);
    // In browser preview, we allow inline base64 images relative to the CID reference
    if (signatureBase64) {
      renderedHtml = renderedHtml.replace(/src="cid:signature"/g, `src="${signatureBase64}"`);
    }
    setPreviewHtml(renderedHtml);
    setShowCoachingPreviewModal(true);
  };

  const handleSubmitSimpleTrackCoaching = async (createDraft: boolean) => {
    const rep = getCoachingSelectedRep();
    if (!rep) return;

    setLoading(true);
    try {
      const selectedFeedbacks = coachingFeedbacks.filter((_, idx) => selectedQCItems.includes(idx));
      
      let generatedDocUrl: string | null = null;
      if (coachingIncludeDoc) {
        generatedDocUrl = await createCoachingReportDoc(
          rep.name,
          supervisorName,
          selectedFeedbacks,
          coachingDepartment,
          token
        );
        setCoachingDocUrl(generatedDocUrl);
      }

      const replacedSubject = coachingSubject.replace(/\{\{RepName\}\}/gi, rep.name);
      const emailBodyHTML = generateCoachingHTMLBody(rep.name, selectedFeedbacks, generatedDocUrl);

      // Autosave signature to supervisor profile
      if (saveSignatureCheck && signatureBase64) {
        await saveSupervisorSignature(supervisorName, signatureBase64, token);
      }

      if (createDraft) {
        await createGmailDraft(
          supervisorName,
          coachingToEmail,
          replacedSubject,
          emailBodyHTML,
          token,
          coachingCcEmail,
          undefined,
          signatureBase64 || undefined
        );

        // SECURE LOG DRAFT TO SPREADSHEET 
        await logEmailHistory(
          {
            timestamp: new Date().toISOString(),
            supervisor: supervisorName,
            repName: rep.name,
            emailType: "Coaching Draft",
            warningType: coachingAction === "Improve" ? "Performance Improvement Plan (Draft)" : "Success Replication Plan (Draft)", 
            details: coachingNotes || `QC Review Draft from ${coachingStartDate} to ${coachingEndDate}`,
            sentTo: coachingToEmail,
            cc: coachingCcEmail,
            hasAttachment: generatedDocUrl ? "Yes" : "No"
          },
          token
        );

        onAlert("Coaching session email draft constructed inside your Gmail account!", "success");
        setCoachingResults({ status: "Draft Created", docUrl: generatedDocUrl });
      } else {
        await sendGmailHTML(
          supervisorName,
          coachingToEmail,
          replacedSubject,
          emailBodyHTML,
          token,
          coachingCcEmail,
          undefined,
          signatureBase64 || undefined
        );

        // SECURE LOG TO SPREADSHEET 
        await logEmailHistory(
          {
            timestamp: new Date().toISOString(),
            supervisor: supervisorName,
            repName: rep.name,
            emailType: "Coaching",
            warningType: coachingAction === "Improve" ? "Performance Improvement Plan" : "Success Replication Plan", 
            details: coachingNotes || `QC Review from ${coachingStartDate} to ${coachingEndDate}`,
            sentTo: coachingToEmail,
            cc: coachingCcEmail,
            hasAttachment: generatedDocUrl ? "Yes" : "No"
          },
          token
        );

        onAlert("QC Coaching Session closed and emailed successfully!", "success");
        setCoachingResults({ status: "Sent Live", docUrl: generatedDocUrl });
      }

      setCoachingStep("sent");
    } catch (err: any) {
      console.error(err);
      onAlert(`Failed submitting coaching instance: ${err.message || String(err)}`, "error");
    } finally {
      setLoading(false);
    }
  };

  // SPREADSHEET SETTINGS CONFIG HANDLERS
  
  const handleSaveQCConfig = async () => {
    if (!settingsQCSheetID.trim()) {
      onAlert("Spreadsheet ID is required.", "error");
      return;
    }

    setLoading(true);
    try {
      const copy = [...coachingConfigs].filter(
        c => !(c.supervisorEmail.toLowerCase().trim() === selectedConfigSupEmail.toLowerCase().trim() &&
               c.department.toLowerCase().replace(/\s+/g, "") === settingsQCDept.toLowerCase().replace(/\s+/g, ""))
      );

      const newConfig: QCConfig = {
        supervisorEmail: selectedConfigSupEmail.toLowerCase().trim(),
        department: settingsQCDept,
        sheetId: settingsQCSheetID.trim(),
        sheetName: settingsQCSheetName.trim() || `${settingsQCDept} QC Spreadsheet`,
        isActive: true
      };

      copy.push(newConfig);

      // Save to Sheet
      await saveQCConfigurations(copy, token);
      
      // Reload cache
      const updated = await getQCConfigurations(token);
      setCoachingConfigs(updated);

      onAlert(`QC config registered successfully for supervisor: ${selectedConfigSupEmail}!`, "success");
    } catch (err: any) {
      onAlert(`Failed saving spreadsheet settings: ${err.message || String(err)}`, "error");
    } finally {
      setLoading(false);
    }
  };

  const handleTestQCConfig = async () => {
    if (!settingsQCSheetID.trim()) {
      onAlert("Please enter a Spreadsheet ID to test connection.", "error");
      return;
    }

    setLoading(true);
    try {
      const tabs = await getQCSpreadsheetTabs(settingsQCSheetID.trim(), token);
      if (tabs.length > 0) {
        onAlert(`Connection Success! Discovered ${tabs.length} tabs inside this Spreadsheet: ${tabs.join(", ")}`, "success");
      } else {
        onAlert("No worksheets or tabs found. Verify Spreadsheet share permissions in Google Drive.", "error");
      }
    } catch (err: any) {
      onAlert(`Connection error: ${err.message || String(err)}. Check ID and Drive Access permissions.`, "error");
    } finally {
      setLoading(false);
    }
  };

  const handleEditQCConfig = (cfg: QCConfig) => {
    setSelectedConfigSupEmail(cfg.supervisorEmail);
    setSettingsQCDept(cfg.department as any);
    setSettingsQCSheetID(cfg.sheetId);
    setSettingsQCSheetName(cfg.sheetName || "");
    onAlert(`Loaded settings: ${cfg.supervisorEmail} (${cfg.department}). You can now modify the fields and click "Save Registry" to apply edits.`, "info");
  };

  const handleDeleteQCConfig = async (email: string, dept: string) => {
    if (!confirm(`Are you sure you want to remove the spreadsheet mapping for ${email} under ${dept}?`)) {
      return;
    }
    setLoading(true);
    try {
      const copy = [...coachingConfigs].filter(
        c => !(c.supervisorEmail.toLowerCase().trim() === email.toLowerCase().trim() &&
               c.department.toLowerCase().replace(/\s+/g, "") === dept.toLowerCase().replace(/\s+/g, ""))
      );
      await saveQCConfigurations(copy, token);
      const updated = await getQCConfigurations(token);
      setCoachingConfigs(updated);
      onAlert(`Spreadsheet mapping deleted successfully!`, "success");
    } catch (err: any) {
      onAlert(`Failed deleting config: ${err.message || String(err)}`, "error");
    } finally {
      setLoading(false);
    }
  };

  // REPS SYSTEM SERVICES COORD
  const handleAddNewRep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRepName.trim()) {
      onAlert("Rep Name is required.", "error");
      return;
    }
    setLoading(true);
    try {
      const res = await addNewRepService(newRepName, newRepEmail, supervisorName, newRepCorpEmail, newRepUsername, token);
      if (res.success) {
        onAlert("Representative registered cleanly inside sheet database!", "success");
        setNewRepName("");
        setNewRepEmail("");
        setNewRepCorpEmail("");
        setNewRepUsername("");
        fetchCoreData();
      } else {
        onAlert(res.error || "Failed to register rep", "error");
      }
    } catch (err: any) {
      onAlert(err.message || "Failed to add rep", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleEditRepSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRep || !editingRep.name.trim()) return;
    setLoading(true);
    try {
      const res = await editRepService(editingRep.fullName, editingRep.name, editingRep.email, supervisorName, editingRep.corporateEmail, editingRep.username, token);
      if (res.success) {
        onAlert("Representative updated in central register database!", "success");
        setEditingRep(null);
        fetchCoreData();
      } else {
        onAlert(res.error || "Failed to edit representative", "error");
      }
    } catch (err: any) {
      onAlert(err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteRep = async (rep: Rep) => {
    if (!confirm(`Are you absolutely sure you want to delete ${rep.name}? This will remove them from the sheet log.`)) return;
    setLoading(true);
    try {
      const res = await deleteRepService(rep.name, supervisorName, token);
      if (res.success) {
        onAlert("Representative cleanly removed from the database.", "success");
        fetchCoreData();
      } else {
        onAlert(res.error || "Failed to delete rep", "error");
      }
    } catch (err: any) {
      onAlert(err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  // DISCIPLINARY NOTIFICATION SEND FLOW
  const handleSendDisciplinary = async () => {
    if (discRepIdx === "") {
      onAlert("Please select a recipient representative.", "error");
      return;
    }
    if (!discDescription.trim() || !discPlan.trim() || !discConsequences.trim()) {
      onAlert("Please fill in infraction description, improvement plan, and consequences.", "error");
      return;
    }

    const rep = reps[discRepIdx as number];
    const emailData = {
      date: discDate,
      employeeName: rep.name,
      jobTitle: discJobTitle,
      managerName: discManagerName || supervisorName,
      supervisor: supervisorName,
      tl: supervisorName,
      warningType: discWarningType,
      offenses: discOffenses,
      description: discDescription,
      plan: discPlan,
      consequences: discConsequences,
      repInitials: discRepInitials,
      hasAttachment: !!discAttachment
    };

    const finalHtml = buildDisciplinaryEmailHtml(emailData);
    const subject = `DISCIPLINARY ACTION - ${discWarningType} - ${rep.name}`;

    setPreviewModalPayload({
      title: "Preview Disciplinary Action Form Email",
      html: finalHtml,
      onConfirm: async () => {
        setPreviewModalPayload(null);
        setLoading(true);
        try {
          const attachmentsPayload = discAttachment ? [{ name: discAttachment.name, mimeType: discAttachment.type, data: discAttachment.data }] : undefined;
          
          await sendGmailHTML(
            supervisorName,
            discToEmail || rep.corporateEmail || rep.email,
            subject,
            finalHtml,
            token,
            discCcEmail || undefined,
            attachmentsPayload
          );

          // Log in Email History & Disciplinary audits tab
          await logEmailHistory({
            timestamp: new Date().toISOString(),
            supervisor: supervisorName,
            repName: rep.name,
            repEmail: discToEmail || rep.corporateEmail || rep.email,
            emailType: "Disciplinary",
            subject,
            warningType: discWarningType,
            cc: discCcEmail || "",
            hasAttachment: discAttachment ? "Yes" : "No",
            status: "Sent",
            details: `Offenses: ${discOffenses.join(", ")} | Description: ${discDescription.substring(0, 50)}...`
          }, token);

          onAlert(`${discWarningType} sent successfully to ${rep.name}!`, "success");
          // Reset
          setDiscDescription("");
          setDiscPlan("");
          setDiscConsequences("");
          setDiscAttachment(null);
        } catch (err: any) {
          onAlert("Failed to send warning email: " + err.message, "error");
        } finally {
          setLoading(false);
        }
      }
    });
  };

  // TERMINATION DISPATCH FLOW
  const handleSendTermination = async () => {
    if (termRepIdx === "") {
      onAlert("Please select a representative to terminate.", "error");
      return;
    }
    if (termReasonIdx === "") {
      onAlert("Please select a termination justification scenario.", "error");
      return;
    }

    const rep = finalTermReps[termRepIdx as number];
    const reason = terminationReasons[termReasonIdx as number];
    const termEmailData = {
      employeeName: rep.name,
      terminationDate: termDate,
      terminationTemplateText: reason.template,
      supervisorName: supervisorName,
      signatureBase64: signatureBase64,
      hasAttachment: !!termAttachment
    };

    const finalHtml = buildTerminationEmailHtml(termEmailData);
    // Format YYYY-MM-DD -> MM/DD/YYYY
    const getSlashDate = (dateStr: string) => {
      const parts = dateStr.split("-");
      if (parts.length === 3) {
        return `${parts[1]}/${parts[2]}/${parts[0]}`;
      }
      return dateStr;
    };
    const subject = `TERMINATION LETTER - ${rep.name} -${getSlashDate(termDate)}`;

    setPreviewModalPayload({
      title: "Preview Representative Termination Letter",
      html: finalHtml,
      onConfirm: async () => {
        setPreviewModalPayload(null);
        setLoading(true);
        try {
          const attachmentsPayload = termAttachment ? [{ name: termAttachment.name, mimeType: termAttachment.type, data: termAttachment.data }] : undefined;

          // Dispatch principal termination notice
          await sendGmailHTML(
            supervisorName,
            termToEmail || rep.personalEmail,
            subject,
            finalHtml,
            token,
            termCcEmail || undefined,
            attachmentsPayload,
            signatureBase64 || undefined
          );

          // Digital signature autosave coordinator
          if (saveSignatureCheck && signatureBase64) {
            await saveSupervisorSignature(supervisorName, signatureBase64, token);
          }

          // Optional credentials deactivation rules
          let deactivationLogged = "";
          if (sendDeactivationCheck) {
            const deactivationHtml = buildDeactivationEmailHtml({
              employeeName: rep.name,
              corporateEmail: termCorporateEmail || rep.corporateEmail || "N/A",
              username: termUsername || rep.username || "N/A",
              terminationDate: termDate,
              terminationReason: reason.reason,
              supervisorName: supervisorName,
              signatureBase64: signatureBase64
            });

            const deacAttachments = repInfoAttachment ? [{ name: repInfoAttachment.name, mimeType: repInfoAttachment.type, data: repInfoAttachment.data }] : undefined;
            const deacCcStr = deactivationCcEmail || ccLists.deactivation.map(c => c.email).join(", ");

            await sendGmailHTML(
              supervisorName,
              itEmail,
              `URGENT: Deactivate Credentials - ${rep.name}`,
              deactivationHtml,
              token,
              deacCcStr || undefined,
              deacAttachments,
              signatureBase64 || undefined
            );
            deactivationLogged = " | Deactivation Ticket Sent";
          }

          // Master Email audit write
          await logEmailHistory({
            timestamp: new Date().toISOString(),
            supervisor: supervisorName,
            repName: rep.name,
            repEmail: termToEmail || rep.personalEmail || rep.email,
            emailType: "Termination",
            subject,
            terminationReason: reason.reason,
            cc: termCcEmail || "",
            hasAttachment: termAttachment ? "Yes" : "No",
            status: "Sent",
            details: `Reason: ${reason.reason}${deactivationLogged}`
          }, token);

          onAlert(`Termination letter dispatched cleanly to ${rep.name}!`, "success");
          setTermRepIdx("");
          setTermReasonIdx("");
          setTermAttachment(null);
          setRepInfoAttachment(null);
        } catch (err: any) {
          onAlert("Failed termination processing: " + err.message, "error");
        } finally {
          setLoading(false);
        }
      }
    });
  };

  // BULK PAYSLIPS DISPATCHER
  const handleSendPayslipMails = async () => {
    if (payslipSelectedIndices.length === 0) {
      onAlert("Please select at least one recipient representitive.", "info");
      return;
    }
    if (!confirm(`Are you sure you want to broadcast ${payslipSelectedIndices.length} personalized payslips immediately?`)) return;

    setLoading(true);
    const resultsLogged: { name: string; status: string; error?: string }[] = [];

    // Convert selection YYYY-MM to humanized words Month YYYY (e.g. "May 2026")
    const now = new Date();
    let monthYearLabel = `${now.toLocaleString("en-US", { month: "long" })} ${now.getFullYear()}`;
    if (payslipMonth) {
      const parsedPart = payslipMonth.split("-");
      const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
      monthYearLabel = `${monthNames[parseInt(parsedPart[1], 10) - 1]} ${parsedPart[0]}`;
    }

    for (const idx of payslipSelectedIndices) {
      const rep = reps[idx];
      const repEmail = rep.corporateEmail || rep.email;
      const payslipFile = payslipAttachments[repEmail];

      const personalizedSubject = personalizeText(payslipSubject, { ...rep, month: monthYearLabel });
      const personalizedBody = personalizeText(payslipBody, { ...rep, month: monthYearLabel });
      
      const compileData = {
        firstName: rep.firstName || rep.name.split(" ")[0],
        month: monthYearLabel,
        messageBody: personalizedBody,
        senderName: settingsSenderName || supervisorName,
        signatureHtml: ""
      };

      const finalHtml = buildPayslipTemplate(compileData);

      try {
        const attPayload = payslipFile ? [{ name: payslipFile.name, mimeType: payslipFile.type, data: payslipFile.data }] : undefined;
        
        await sendGmailHTML(
          supervisorName,
          repEmail,
          personalizedSubject,
          finalHtml,
          token,
          undefined,
          attPayload
        );

        await logEmailHistory({
          timestamp: new Date().toISOString(),
          supervisor: supervisorName,
          repName: rep.name,
          repEmail,
          emailType: "Payslip",
          subject: personalizedSubject,
          hasAttachment: payslipFile ? "Yes" : "No",
          status: "Sent",
          details: `Month: ${monthYearLabel}`
        }, token);

        resultsLogged.push({ name: rep.name, status: "sent" });
      } catch (err: any) {
        console.error(`Failed sending to rep ${rep.name}`, err);
        resultsLogged.push({ name: rep.name, status: "failed", error: err.message || "Sending failed" });
      }
    }

    setPayslipMonthResults(resultsLogged);
    setLoading(false);
    onAlert("Broadcast processed successfully!", "success");
  };

  // BLANK BULK DISPATCHER
  const handleSendBlankMails = async () => {
    if (blankSelectedIndices.length === 0) {
      onAlert("Please select at least one recipient representative.", "info");
      return;
    }
    if (!confirm(`Broadcast this general custom message to ${blankSelectedIndices.length} reps?`)) return;

    setLoading(true);
    const resultsLogged: { name: string; status: string; error?: string }[] = [];

    for (const idx of blankSelectedIndices) {
      const rep = reps[idx];
      const repEmail = rep.corporateEmail || rep.email;
      const fileData = blankAttachments[repEmail];

      const personalizedSubject = personalizeText(blankSubject, rep);
      const personalizedBody = personalizeText(blankBody, rep);

      const compileData = {
        firstName: rep.firstName || rep.name.split(" ")[0],
        messageBody: personalizedBody,
        senderName: settingsSenderName || supervisorName,
        signatureHtml: "",
        to: repEmail
      };

      const finalHtml = buildBlankTemplate(compileData);

      try {
        const attPayload = fileData ? [{ name: fileData.name, mimeType: fileData.type, data: fileData.data }] : undefined;

        await sendGmailHTML(
          supervisorName,
          repEmail,
          personalizedSubject,
          finalHtml,
          token,
          undefined,
          attPayload
        );

        await logEmailHistory({
          timestamp: new Date().toISOString(),
          supervisor: supervisorName,
          repName: rep.name,
          repEmail,
          emailType: "Blank Email",
          subject: personalizedSubject,
          hasAttachment: fileData ? "Yes" : "No",
          status: "Sent",
          details: `Subject: ${personalizedSubject.substring(0, 30)}...`
        }, token);

        resultsLogged.push({ name: rep.name, status: "sent" });
      } catch (err: any) {
        resultsLogged.push({ name: rep.name, status: "failed", error: err.message || "Failed" });
      }
    }

    setBlankResults(resultsLogged);
    setLoading(false);
    onAlert("Custom general broadcast complete!", "success");
  };

  // IT SUPPORT TICKET FLOWS
  const handleSendItTicket = async (type: "support" | "userCreation" | "scriptMod") => {
    let finalHtml = "";
    let plainTextSubject = "";

    if (type === "support") {
      if (!itSupportForm.fullName || !itSupportForm.description) {
        onAlert("Name and Problem description are required fields.", "error");
        return;
      }
      finalHtml = buildItSupportTemplate({
        fullName: itSupportForm.fullName,
        phoneExt: itSupportForm.phone,
        supervisorName,
        requestType: itSupportForm.requestType,
        requestTypeOther: itSupportForm.requestTypeOther,
        description: itSupportForm.description,
        priority: itSupportForm.priority,
        issueStartTime: itSupportForm.issueStartTime,
        restarted: itSupportForm.restarted,
        error: itSupportForm.error,
        errorMessageText: itSupportForm.errorText,
        affectingWho: itSupportForm.affecting,
        recentSoftware: itSupportForm.recentSoftware,
        recentSoftwareText: itSupportForm.recentSoftwareText,
        stepsTried: itSupportForm.stepsTried,
        recurringType: itSupportForm.recurring,
        attachments: itAttachmentsList,
        signatureBase64: itSignatureBase64 || signatureBase64
      });
      plainTextSubject = `IT Support Request - ${itSupportForm.fullName}`;
    } else if (type === "userCreation") {
      if (!itUserForm.fullName || !itUserForm.department) {
        onAlert("Full name and Team Department are required.", "error");
        return;
      }
      finalHtml = buildUserCreationTemplate({
        fullName: itUserForm.fullName,
        department: itUserForm.department,
        supervisorName,
        corporateEmail: itUserForm.corporateEmail,
        vpn: itUserForm.vpn,
        crm: itUserForm.crm,
        vici: itUserForm.vici,
        xLite: itUserForm.xLite,
        zoom: itUserForm.zoom,
        kronos: itUserForm.kronos,
        specificAccess: itUserForm.specificAccess
      });
      plainTextSubject = `User Creation Request - ${itUserForm.fullName}`;
    } else {
      if (!itScriptForm.fullName || !itScriptForm.scenarioName || !itScriptForm.currentVerbatim || !itScriptForm.requestedChange) {
        onAlert("Required fields representing QA excerpt script updates must be supplied.", "error");
        return;
      }
      finalHtml = buildScriptModificationTemplate({
        fullName: itScriptForm.fullName,
        department: itScriptForm.department,
        requestorEmail: itScriptForm.email,
        requestDate: itScriptForm.date,
        scriptName: itScriptForm.scenarioName,
        currentVerbatim: itScriptForm.currentVerbatim,
        requestedChange: itScriptForm.requestedChange,
        reasonForChange: itScriptForm.reasonForChange,
        priority: itScriptForm.priority,
        screenshot: itScriptForm.screenshot,
        customerFeedback: itScriptForm.customerFeedback,
        compliance: itScriptForm.compliance,
        other: itScriptForm.other,
        otherDocType: itScriptForm.otherDocType
      });
      plainTextSubject = `Script Modification Request - ${itScriptForm.fullName}`;
    }

    setPreviewModalPayload({
      title: "Preview IT Systems Audits Ticket Envelope",
      html: finalHtml,
      onConfirm: async () => {
        setPreviewModalPayload(null);
        setLoading(true);
        try {
          await sendGmailHTML(
            supervisorName,
            itEmail,
            plainTextSubject,
            finalHtml,
            token,
            undefined,
            itAttachmentsList.length > 0 ? itAttachmentsList : undefined,
            itSignatureBase64 || signatureBase64 || undefined
          );

          await logEmailHistory({
            timestamp: new Date().toISOString(),
            supervisor: supervisorName,
            repName: itSupportForm.fullName || itUserForm.fullName || itScriptForm.fullName,
            repEmail: itEmail,
            emailType: type === "support" ? "IT Support" : type === "userCreation" ? "User Creation" : "Script Modification",
            subject: plainTextSubject,
            cc: "",
            hasAttachment: itAttachmentsList.length > 0 ? "Yes" : "No",
            status: "Sent",
            details: `Queue request classified and integrated into IT dashboards.`
          }, token);

          onAlert("IT audit logs ticket successfully filed!", "success");
          setItAttachmentsList([]);
          // clear forms
        } catch (err: any) {
          onAlert("Filing ticket failed: " + err.message, "error");
        } finally {
          setLoading(false);
        }
      }
    });
  };

  // CC LISTS SETS MANAGER SERVICES
  const handleAddNewCcEmail = async () => {
    if (!ccManagerType || !newCcEmailAddr) return;
    setLoading(true);
    try {
      const res = await addCcEmail(ccManagerType, newCcEmailAddr, newCcEmailName, false, token);
      if (res.success) {
        onAlert(`${newCcEmailAddr} added cleanly to whitelists Rule CC configurations!`, "success");
        setNewCcEmailAddr("");
        setNewCcEmailName("");
        fetchCoreData();
      } else {
        onAlert(res.error || "Failed registration", "error");
      }
    } catch (err: any) {
      onAlert(err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteCcEmail = async (email: string) => {
    if (!ccManagerType) return;
    if (!confirm(`Remove ${email} from CC whitelists?`)) return;
    setLoading(true);
    try {
      const res = await deleteCcEmail(ccManagerType, email, token);
      if (res.success) {
        onAlert(`Whitelist rule deleted!`, "success");
        fetchCoreData();
      } else {
        onAlert(res.error || "Deletions failed", "error");
      }
    } catch (err: any) {
      onAlert(err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  // TERMINATIONS REASONS CONFIGS
  const handleAddReason = async () => {
    if (!newReasonName) return;
    setLoading(true);
    try {
      const res = await addTerminationReason(newReasonName, newReasonTemplate, terminationReasons.length + 1, token);
      if (res.success) {
        onAlert("Termination reason code generated and written into sheets databases!", "success");
        setNewReasonName("");
        setNewReasonTemplate("");
        fetchCoreData();
      } else {
        onAlert(res.error || "Fail", "error");
      }
    } catch (err: any) {
      onAlert(err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteReason = async (reason: string) => {
    if (!confirm(`Are you sure you want to delete "${reason}"?`)) return;
    setLoading(true);
    try {
      const res = await deleteTerminationReason(reason, token);
      if (res.success) {
        onAlert("Scenario deleted.", "success");
        fetchCoreData();
      } else {
        onAlert(res.error || "Reason deletion failed", "error");
      }
    } catch (err: any) {
      onAlert(err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  // AUDIT LOGS HISTORY SYSTEM FETCH
  const loadHistory = async () => {
    setLoading(true);
    try {
      const res = await getEmailHistory(historyFilters, token);
      if (res.success && res.history) {
        setHistoryItems(res.history);
        setHistoryHeaders(res.headers || []);
        setHistorySummary(res.summary);
      }
      const optionsRes = await getEmailHistoryFilterOptions(historyFilters.logSheet, token);
      if (optionsRes.success) {
        setHistoryFilterOptions({
          supervisors: optionsRes.supervisors,
          reps: optionsRes.reps,
          emailTypes: optionsRes.emailTypes
        });
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (canAccessPayslip === false && (activeTab === "payslipGen" || activeTab === "payslip")) {
      setActiveTab("disciplinary");
    }
  }, [canAccessPayslip, activeTab]);

  useEffect(() => {
    if (activeTab === "history") {
      loadHistory();
    }
  }, [activeTab, historyFilters]);

  const calculatedStats = useMemo(() => {
    let total = historyItems.length;
    let warnings = 0;
    let dismissals = 0;
    let memos = 0;

    historyItems.forEach(item => {
      const type = (item.emailType || "").toLowerCase();
      if (type.includes("warning") || type.includes("write") || type.includes("disciplinary")) {
        warnings++;
      } else if (type.includes("termination") || type.includes("dismiss") || type.includes("discharge")) {
        dismissals++;
      } else {
        memos++;
      }
    });

    return { total, warnings, dismissals, memos };
  }, [historyItems]);

  const exportToExcel = () => {
    if (historyItems.length === 0) {
      onAlert("No logs available to export.", "info");
      return;
    }
    
    const headers = historyHeaders.length > 0 ? historyHeaders : [
      "Timestamp",
      "Supervisor",
      "Employee Name",
      "Warning Type",
      "Offenses",
      "Manager",
      "Sent To",
      "CC",
      "Has Attachment"
    ];

    const rows = historyItems.map(item => {
      if (item.rawRow && item.rawRow.length > 0) {
        return headers.map((_, colIdx) => {
          let cellVal = item.rawRow ? item.rawRow[colIdx] : "";
          if (cellVal === undefined || cellVal === null) cellVal = "";
          return String(cellVal).replace(/\r?\n/g, " ");
        });
      } else {
        return [
          item.timestamp ? new Date(item.timestamp).toLocaleString() : "N/A",
          item.supervisor || "N/A",
          item.repName || "N/A",
          item.emailType || "N/A",
          (item.subject || item.offenses || item.details || "N/A").replace(/\r?\n/g, " "),
          item.manager || "N/A",
          item.sentTo || item.repEmail || "N/A",
          item.cc || "N/A",
          item.hasAttachment || "No"
        ];
      }
    });

    const csvContent = [
      headers.join(","),
      ...rows.map(row => 
        row.map(cell => {
          const escaped = String(cell).replace(/"/g, '""');
          return `"${escaped}"`;
        }).join(",")
      )
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    const filename = `${historyFilters.logSheet.toLowerCase().replace(/\s+/g, "_")}_export_${new Date().toISOString().slice(0,10)}.csv`;
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    onAlert(`${historyFilters.logSheet} successfully exported to Excel (CSV) format!`, "success");
  };

  const exportToPDF = () => {
    if (historyItems.length === 0) {
      onAlert("No logs available to print.", "info");
      return;
    }

    const styleId = "print-override-style";
    let style = document.getElementById(styleId) as HTMLStyleElement;
    if (!style) {
      style = document.createElement("style");
      style.id = styleId;
      style.innerHTML = `
        @media print {
          /* Hide everything except the print-section */
          body * {
            visibility: hidden;
            background: none !important;
          }
          #print-section, #print-section * {
            visibility: visible;
          }
          #print-section {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            background: white !important;
            color: black !important;
          }
          /* Hide non-printable elements */
          .no-print, .no-print * {
            display: none !important;
          }
          /* Custom styles for tables during printing */
          table {
            border-collapse: collapse !important;
            width: 100% !important;
            margin-top: 20px !important;
          }
          th, td {
            border: 1px solid #000 !important;
            padding: 8px !important;
            font-size: 10px !important;
            color: black !important;
          }
          th {
            background-color: #f2f2f2 !important;
            font-weight: bold !important;
          }
        }
      `;
      document.head.appendChild(style);
    }
    
    window.print();
    onAlert("PDF Print wizard launched. Select 'Save as PDF' to save your file.", "success");
  };

  // Helper mapped CC type string
  function ccCcRefMappedHelper(typeStr: string): "deactivation" | "disciplinary" | "termination" | "coaching" {
    if (typeStr === "deactivation") return "deactivation";
    if (typeStr === "disciplinary") return "disciplinary";
    if (typeStr === "coaching") return "coaching";
    return "termination";
  }

  function paginatedHistory(): HistoryRecord[] {
    const start = (historyPage - 1) * historyPageSize;
    return historyDataTrimSafe().slice(start, start + historyPageSize);
  }

  function historyDataTrimSafe(): HistoryRecord[] {
    return historyItems || [];
  }

  return (
    <div className="bg-amber-50/95 dark:bg-slate-900 border-2 border-indigo-650 p-6 rounded-3xl shadow-xl space-y-6 text-left text-slate-900 dark:text-slate-100">
      
      {/* Banner Title */}
      <div className="flex justify-between items-center border-b pb-4 border-slate-205 dark:border-slate-800">
        <div>
          <h3 className="text-xl font-black font-display text-indigo-600 flex items-center gap-2">
            <i className="fas fa-file-contract text-red-600" /> AGM HR audit logs Terminal
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            Dispatch warning notices, file IT support, bulk-transmit payslips, manage representatives whitelists, and review central logs directories.
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b pb-3 border-slate-200 dark:border-slate-800">
        {(() => {
          const emailClean = (supervisorEmail || "").toLowerCase().trim();
          const defaultPayslipAllowed = [
            "mcano@agmarketingflorida.com",
            "diego@agmarketingflorida.com",
            "yenesome.samuel@agmarketingflorida.com"
          ];
          
          let hasPayslipAccess = canAccessPayslip !== undefined 
            ? canAccessPayslip 
            : defaultPayslipAllowed.includes(emailClean);

          if (canAccessPayslip === undefined) {
            try {
              const cachedList = localStorage.getItem("agm_supervisors_detailed");
              if (cachedList) {
                const parsed: any[] = JSON.parse(cachedList);
                const match = parsed.find((s: any) => (s.email || "").toLowerCase().trim() === emailClean);
                if (match && typeof match.canAccessPayslip === "boolean") {
                  hasPayslipAccess = match.canAccessPayslip;
                }
              }
            } catch (e) {
              // fallback
            }
          }

          const allTabs = [
            { tab: "disciplinary", label: translations[lang].disciplinary_warn, icon: "fa-gavel" },
            { tab: "termination", label: translations[lang].termination_setup, icon: "fa-user-times" },
            { tab: "payslipGen", label: translations[lang].payslip_generator, icon: "fa-file-invoice-dollar", restricted: true },
            { tab: "payslip", label: translations[lang].bulk_payslips, icon: "fa-money-check-alt", restricted: true },
            { tab: "blank", label: translations[lang].broadcaster_mails, icon: "fa-envelope" },
            { tab: "itTicket", label: translations[lang].it_ticketing_logs, icon: "fa-headset" },
            { tab: "coaching", label: translations[lang].coaching_qc, icon: "fa-bullseye" },
            { tab: "manageReps", label: translations[lang].reps_register, icon: "fa-users-cog" },
            { tab: "settings", label: translations[lang].rule_configs, icon: "fa-cog" },
            { tab: "history", label: translations[lang].mail_audit_history, icon: "fa-history" }
          ];

          return allTabs
            .filter(t => !t.restricted || hasPayslipAccess)
            .map(t => (
              <button
                key={t.tab}
                onClick={() => setActiveTab(t.tab as any)}
                className={`py-2 px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  activeTab === t.tab 
                    ? "bg-indigo-600 text-white shadow font-black" 
                    : "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-250 dark:border-slate-800 bg-white dark:bg-slate-900"
                }`}
              >
                <i className={`fas ${t.icon}`} /> {t.label}
              </button>
            ));
        })()}
      </div>

      {loading && (
        <div className="text-center py-10 bg-white/40 rounded-2xl dark:bg-slate-900/40 border">
          <div className="animate-spin inline-block w-6 h-6 border-2 border-slate-250 border-t-indigo-600 rounded-full" />
          <p className="text-[10px] text-slate-400 mt-2 font-bold uppercase tracking-widest">Updating cloud spreadsheet databases...</p>
        </div>
      )}

      {/* TAB 1: DISCIPLINARY WARNINGS */}
      {activeTab === "disciplinary" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-fadeIn">
          <div className="lg:col-span-2 space-y-4">
            <div className="bg-white dark:bg-slate-910 p-5 rounded-2xl border border-slate-200 dark:border-slate-850 space-y-3 shadow-sm">
              <h4 className="text-sm font-bold text-gray-800 dark:text-gray-200 border-b pb-2 flex items-center gap-2">
                <i className="fas fa-id-card text-red-500" /> Employee Warning Audits Card
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Select Target Rep:</label>
                  <select
                    value={discRepIdx}
                    onChange={e => {
                      const v = e.target.value;
                      setDiscRepIdx(v === "" ? "" : Number(v));
                      if (v !== "") {
                        const r = reps[Number(v)];
                        setDiscToEmail(r.corporateEmail || r.email || "");
                      } else {
                        setDiscToEmail("");
                      }
                    }}
                    className="p-2.5 border rounded-xl text-xs dark:bg-slate-950 font-bold focus:border-red-500"
                  >
                    <option value="">-- Choose Representative --</option>
                    {reps.map((r, i) => (
                      <option key={i} value={i}>{r.name}</option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Date of Offense:</label>
                  <input type="date" value={discDate} onChange={e => setDiscDate(e.target.value)} className="p-2 border rounded-xl text-xs dark:bg-slate-950" />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Infraction warning level:</label>
                  <select value={discWarningType} onChange={e => setDiscWarningType(e.target.value)} className="p-2 border rounded-xl text-xs dark:bg-slate-950 font-bold">
                    <option value="Verbal Warning">🟡 Verbal Warning</option>
                    <option value="Written Warning">🟠 Written Warning</option>
                    <option value="Final Warning">🔴 Final Warning</option>
                    <option value="Suspension">🚫 Suspension Notice</option>
                    <option value="Termination">💀 Immediate Dismissal</option>
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Job Position Title:</label>
                  <input type="text" value={discJobTitle} onChange={e => setDiscJobTitle(e.target.value)} className="p-2 border rounded-xl text-xs dark:bg-slate-950" />
                </div>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-910 p-5 rounded-2xl border border-slate-200 dark:border-slate-850 space-y-3 shadow-sm">
              <h4 className="text-sm font-bold text-gray-800 dark:text-gray-200 border-b pb-2 flex items-center gap-2">
                <i className="fas fa-list text-red-500" /> Offenses & Description Code
              </h4>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-50 dark:bg-slate-950 p-3 rounded-xl border border-dashed">
                {availableOffenses.map(val => (
                  <label key={val} className="flex items-center gap-1.5 cursor-pointer text-xs font-semibold p-1 hover:bg-slate-100 dark:hover:bg-slate-900 rounded">
                    <input
                      type="checkbox"
                      checked={discOffenses.includes(val)}
                      onChange={e => {
                        if (e.target.checked) setDiscOffenses([...discOffenses, val]);
                        else setDiscOffenses(discOffenses.filter(x => x !== val));
                      }}
                      className="rounded"
                    />
                    <span>{val}</span>
                  </label>
                ))}
              </div>

              {/* Offences Catalog inline editor */}
              <div className="bg-slate-50/40 dark:bg-slate-950/40 p-4 rounded-xl border border-dashed border-slate-205 space-y-3 mt-3">
                <div className="flex items-center justify-between">
                  <h5 className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                    <i className="fas fa-edit text-indigo-500" /> Manage Offences Catalog
                  </h5>
                  <span className="text-[9px] uppercase font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 p-0.5 px-1.5 rounded">
                    Supervisor Console
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {availableOffenses.map((val, idx) => (
                    <div key={idx} className="flex items-center gap-1.5 bg-white dark:bg-slate-900 p-1 px-2 rounded-lg border text-[11px] font-bold shadow-xs">
                      {editingOffenseIdx === idx ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            value={editingOffenseText}
                            onChange={e => setEditingOffenseText(e.target.value)}
                            onKeyDown={e => {
                              if (e.key === "Enter") handleSaveOffenseEdit(idx);
                              if (e.key === "Escape") setEditingOffenseIdx(null);
                            }}
                            className="p-1 border rounded text-[11px] font-bold dark:bg-slate-950 w-24"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveOffenseEdit(idx)}
                            className="text-emerald-650 hover:text-emerald-800 p-0.5"
                          >
                            <i className="fas fa-check" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingOffenseIdx(null)}
                            className="text-slate-400 hover:text-slate-600 p-0.5"
                          >
                            <i className="fas fa-times" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <span className="text-slate-700 dark:text-slate-300">{val}</span>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingOffenseIdx(idx);
                              setEditingOffenseText(val);
                            }}
                            className="text-indigo-500 hover:text-indigo-700 p-0.5"
                            title="Rename Offense"
                          >
                            <i className="fas fa-pencil-alt text-[9px]" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteOffense(val)}
                            className="text-red-500 hover:text-red-700 p-0.5"
                            title="Delete"
                          >
                            <i className="fas fa-trash-alt text-[9px]" />
                          </button>
                        </>
                      )}
                    </div>
                  ))}
                </div>

                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={newOffenseInput}
                    onChange={e => setNewOffenseInput(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === "Enter") handleAddOffense();
                    }}
                    placeholder="Type new offense category (e.g. Call Avoidance)"
                    className="p-2 border rounded-xl text-xs dark:bg-slate-950 flex-1 font-semibold shadow-inner"
                  />
                  <button
                    type="button"
                    onClick={handleAddOffense}
                    className="p-2 px-3.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-sm"
                  >
                    + Add
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">QA Infraction Narrative:</label>
                  <textarea rows={3} value={discDescription} onChange={e => setDiscDescription(e.target.value)} placeholder="Provide detailed narration of facts..." className="p-2 border rounded-xl text-xs dark:bg-slate-950 focus:border-red-500 font-mono" />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Agreed Improvement Plan:</label>
                  <textarea rows={2} value={discPlan} onChange={e => setDiscPlan(e.target.value)} placeholder="Action items to satisfy targets limits..." className="p-2 border rounded-xl text-xs dark:bg-slate-950 font-mono" />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Impact consequences of failures:</label>
                  <textarea rows={1} value={discConsequences} onChange={e => setDiscConsequences(e.target.value)} placeholder="Additional infractions shall lead to immediate limits deactivation..." className="p-2 border rounded-xl text-xs dark:bg-slate-950 font-mono" />
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="bg-white dark:bg-slate-910 p-5 rounded-2xl border border-slate-205 dark:border-slate-850 space-y-4 shadow-sm">
              <h4 className="text-sm font-bold text-gray-800 dark:text-gray-200 border-b pb-2 flex items-center gap-2">
                <i className="fas fa-paper-plane text-red-500" /> Warning Delivery
              </h4>
              <div className="flex flex-col gap-3 text-xs">
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Destination Rep Email:</label>
                  <input type="email" value={discToEmail} onChange={e => setDiscToEmail(e.target.value)} className="p-2 border rounded-xl dark:bg-slate-950" />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">CC Email List:</label>
                  <input type="text" value={discCcEmail} onChange={e => setDiscCcEmail(e.target.value)} className="p-2 border rounded-xl dark:bg-slate-950 text-slate-500 font-bold text-xs" placeholder="hr@agmarketing.com, managers..." />
                  {ccLists.disciplinary && ccLists.disciplinary.length > 0 && (
                    <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                      <span className="text-[10px] text-slate-500 font-bold uppercase">Quick add CC:</span>
                      <select
                        onChange={(e) => {
                          const val = e.target.value;
                          if (!val) return;
                          if (discCcEmail) {
                            const parts = discCcEmail.split(",").map(p => p.trim()).filter(Boolean);
                            if (!parts.includes(val)) parts.push(val);
                            setDiscCcEmail(parts.join(", "));
                          } else {
                            setDiscCcEmail(val);
                          }
                          e.target.value = "";
                        }}
                        className="p-1 px-2 border rounded-lg text-[10px] bg-slate-50 dark:bg-slate-900 cursor-pointer text-slate-650 font-bold focus:outline-none"
                      >
                        <option value="">-- Choose CC to append --</option>
                        {ccLists.disciplinary.map((item, idx) => (
                          <option key={idx} value={item.email}>
                            {item.name ? `${item.name} (${item.email})` : item.email}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">User initials acknowledging receipt:</label>
                  <input type="text" value={discRepInitials} onChange={e => setDiscRepInitials(e.target.value)} className="p-2 border rounded-xl dark:bg-slate-950" placeholder="e.g. JS" />
                </div>
                <div className="flex flex-col gap-1.5 border border-dashed p-3 rounded-xl">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Infraction report screenshot / PDF:</label>
                  <input type="file" accept="image/*,.pdf" onChange={e => handleFileDrop(e, setDiscAttachment)} className="w-full text-xs" />
                  {discAttachment && (
                    <span className="text-[10px] text-green-600 bg-green-50 p-1 px-2.5 rounded-full inline-block font-semibold">📎 Attached: {discAttachment.name}</span>
                  )}
                </div>

                <div className="space-y-2 pt-2">
                  <button onClick={handleSendDisciplinary} className="w-full py-3 bg-red-650 hover:bg-red-700 text-white text-xs font-black rounded-xl transition-all shadow-md flex items-center justify-center gap-1.5 cursor-pointer uppercase">
                    <i className="fas fa-paper-plane" /> Send Warning notice
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: TERMINATIONS LETTERS WITH IT NOTIFICATIONS */}
      {activeTab === "termination" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-fadeIn">
          <div className="lg:col-span-2 space-y-4">
            <div className="bg-white dark:bg-slate-910 p-5 rounded-2xl border border-slate-200 dark:border-slate-850 space-y-3 shadow-sm">
              <h4 className="text-sm font-bold text-gray-800 dark:text-gray-200 border-b pb-2 flex items-center gap-2">
                <i className="fas fa-user-times text-slate-700" /> Dismissal Setup Card
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Select representative:</label>
                  <select
                    value={termRepIdx}
                    onChange={e => {
                      const v = e.target.value;
                      setTermRepIdx(v === "" ? "" : Number(v));
                      if (v !== "") {
                        const r = finalTermReps[Number(v)];
                        setTermEmployeeName(r.name);
                        const personal = r.personalEmail || (r.email && !r.email.includes("@agmarketing") ? r.email : "");
                        setTermToEmail(personal || r.personalEmail || r.email || "");
                        setTermUsername(r.username || "");
                        setTermCorporateEmail(r.corporateEmail || "");
                      } else {
                        setTermEmployeeName("");
                        setTermToEmail("");
                        setTermUsername("");
                        setTermCorporateEmail("");
                      }
                    }}
                    className="p-2.5 border rounded-xl text-xs dark:bg-slate-950 font-bold focus:border-red-500"
                  >
                    <option value="">-- Choose Representative --</option>
                    {finalTermReps.map((r, i) => (
                      <option key={i} value={i}>{r.name}</option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Effective termination date:</label>
                  <input type="date" value={termDate} onChange={e => setTermDate(e.target.value)} className="p-2 border rounded-xl text-xs dark:bg-slate-950" />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Corporate Email:</label>
                  <input
                    type="email"
                    value={termCorporateEmail}
                    onChange={e => setTermCorporateEmail(e.target.value)}
                    placeholder="e.g. employee@agmarketingflorida.com"
                    className="p-2 border rounded-xl text-xs dark:bg-slate-950 font-bold focus:border-red-500"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Username (from Column E of Rep List):</label>
                  <input
                    type="text"
                    value={termUsername}
                    onChange={e => setTermUsername(e.target.value)}
                    placeholder="Username for deactivation"
                    className="p-2 border rounded-xl text-xs dark:bg-slate-950 font-bold focus:border-red-500"
                  />
                </div>
                <div className="flex flex-col gap-1 col-span-2">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Justification reason Scenario:</label>
                  <select
                    value={termReasonIdx}
                    onChange={e => setTermReasonIdx(e.target.value === "" ? "" : Number(e.target.value))}
                    className="p-2 border rounded-xl text-xs dark:bg-slate-950 font-bold col-span-2"
                  >
                    <option value="">-- Choose Justification reason --</option>
                    {terminationReasons.map((tr, i) => (
                      <option key={i} value={i}>{tr.reason}</option>
                    ))}
                  </select>
                </div>
              </div>

              {termReasonIdx !== "" && (
                <div className="bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 p-4 rounded-xl text-xs italic font-semibold text-slate-600 dark:text-slate-300">
                  <p className="not-italic text-[10px] uppercase font-bold text-amber-600 mb-1">Formatted memo details:</p>
                  "{terminationReasons[termReasonIdx as number].template}"
                </div>
              )}
            </div>

            {/* IT Auto systems deactivation rule */}
            <div className="bg-red-50/20 dark:bg-red-950/10 border border-red-200 dark:border-red-900/60 p-5 rounded-2xl space-y-4">
              <label className="flex items-center gap-2 cursor-pointer font-black text-xs text-red-700 select-none">
                <input
                  type="checkbox"
                  checked={sendDeactivationCheck}
                  onChange={e => setSendDeactivationCheck(e.target.checked)}
                  className="rounded w-4 h-4 cursor-pointer text-red-650 focus:ring-red-500"
                />
                <span>PROMPT AUTOMATED SYSTEM DEACTIVATION TO IT LOG TERMINALS</span>
              </label>

              {sendDeactivationCheck && (
                <div className="space-y-3 pt-3 border-t border-red-200 dark:border-red-900/40 grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-bold text-red-700 uppercase">IT Tickets Queue Address:</label>
                    <div className="flex gap-2">
                      {itQueueEmails.length > 0 && (
                        <select
                          value={itQueueEmails.includes(itEmail) ? itEmail : ""}
                          onChange={e => {
                            if (e.target.value) setItEmail(e.target.value);
                          }}
                          className="p-2 border border-red-200 rounded-xl text-xs dark:bg-slate-950 font-bold flex-1"
                        >
                          <option value="">-- Select Queue Email --</option>
                          {itQueueEmails.map((email, idx) => (
                            <option key={idx} value={email}>{email}</option>
                          ))}
                        </select>
                      )}
                      <input type="email" value={itEmail} onChange={e => setItEmail(e.target.value)} className="p-2 border border-red-200 rounded-xl text-xs dark:bg-slate-950 font-bold w-1/2" placeholder="Custom queue email..." />
                    </div>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-bold text-red-700 uppercase">CC audit logs addresses:</label>
                    <input type="text" value={deactivationCcEmail} onChange={e => setDeactivationCcEmail(e.target.value)} className="p-2 border border-red-200 rounded-xl text-xs dark:bg-slate-950 font-bold" placeholder="ops@agmarketing.com..." />
                    {ccLists.deactivation && ccLists.deactivation.length > 0 && (
                      <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                        <span className="text-[10px] text-red-600 font-bold uppercase">Quick add CC:</span>
                        <select
                          onChange={(e) => {
                            const val = e.target.value;
                            if (!val) return;
                            if (deactivationCcEmail) {
                              const parts = deactivationCcEmail.split(",").map(p => p.trim()).filter(Boolean);
                              if (!parts.includes(val)) parts.push(val);
                              setDeactivationCcEmail(parts.join(", "));
                            } else {
                              setDeactivationCcEmail(val);
                            }
                            e.target.value = "";
                          }}
                          className="p-1 px-2 border border-red-200 rounded-lg text-[10px] bg-red-50 dark:bg-slate-900 cursor-pointer text-red-700 font-bold focus:outline-none"
                        >
                          <option value="">-- Choose CC to append --</option>
                          {ccLists.deactivation.map((item, idx) => (
                            <option key={idx} value={item.email}>
                              {item.name ? `${item.name} (${item.email})` : item.email}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col gap-1.5 col-span-2 border border-dashed border-red-200 p-3 rounded-xl">
                    <label className="text-[10px] font-bold text-red-700 uppercase">Rep Active Credentials page screenshot (PNG/JPG):</label>
                    <input type="file" accept="image/*" onChange={e => handleFileDrop(e, setRepInfoAttachment)} className="w-full text-xs text-red-800" />
                    {repInfoAttachment && (
                      <span className="text-[10px] text-green-700 font-bold bg-green-50 p-1 px-3 rounded-full">📎 Attached screenshot: {repInfoAttachment.name}</span>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="space-y-4">
            <div className="bg-white dark:bg-slate-910 p-5 rounded-2xl border border-slate-205 dark:border-slate-850 space-y-4 shadow-sm">
              <h4 className="text-sm font-bold text-gray-800 dark:text-gray-200 border-b pb-2 flex items-center gap-2">
                <i className="fas fa-file-sig text-slate-700" /> Signature & Delivery
              </h4>
              <div className="flex flex-col gap-3 text-xs">
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Dest Personal Email (Rep List Column C):</label>
                  <input type="email" value={termToEmail} onChange={e => setTermToEmail(e.target.value)} className="p-2 border rounded-xl dark:bg-slate-950 font-bold" />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">CC Notification addresses:</label>
                  <input type="text" value={termCcEmail} onChange={e => setTermCcEmail(e.target.value)} className="p-2 border rounded-xl dark:bg-slate-950 font-bold" placeholder="hr@agmarketing.com..." />
                  {ccLists.termination && ccLists.termination.length > 0 && (
                    <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                      <span className="text-[10px] text-slate-500 font-bold uppercase">Quick add CC:</span>
                      <select
                        onChange={(e) => {
                          const val = e.target.value;
                          if (!val) return;
                          if (termCcEmail) {
                            const parts = termCcEmail.split(",").map(p => p.trim()).filter(Boolean);
                            if (!parts.includes(val)) parts.push(val);
                            setTermCcEmail(parts.join(", "));
                          } else {
                            setTermCcEmail(val);
                          }
                          e.target.value = "";
                        }}
                        className="p-1 px-2 border rounded-lg text-[10px] bg-slate-50 dark:bg-slate-900 cursor-pointer text-slate-650 font-bold focus:outline-none"
                      >
                        <option value="">-- Choose CC to append --</option>
                        {ccLists.termination.map((item, idx) => (
                          <option key={idx} value={item.email}>
                            {item.name ? `${item.name} (${item.email})` : item.email}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-1.5 border border-dashed p-3 rounded-xl bg-slate-50 dark:bg-slate-950">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Digital signature Image:</label>
                  <input type="file" accept="image/*" onChange={async e => {
                    if (e.target.files && e.target.files.length > 0) {
                      const base64 = await convertFileToBase64(e.target.files[0]);
                      setSignatureBase64(base64);
                    }
                  }} className="w-full text-[10px]" />
                  {signatureBase64 && (
                    <div className="mt-2 text-center p-2 bg-white rounded border flex flex-col items-center gap-1.5">
                      <img src={signatureBase64} className="h-14 object-contain" alt="Current Dig Signature" />
                      <button onClick={() => setSignatureBase64(null)} className="text-[9px] font-black text-red-650 hover:underline">Clear Signature</button>
                    </div>
                  )}
                  <label className="flex items-center gap-1.5 cursor-pointer text-[10px] font-bold select-none text-slate-500">
                    <input type="checkbox" checked={saveSignatureCheck} onChange={e => setSaveSignatureCheck(e.target.checked)} className="rounded" />
                    <span>Autosave signature to Whitelist profile block</span>
                  </label>
                </div>

                <div className="space-y-2 pt-2">
                  <button onClick={handleSendTermination} className="w-full py-3 bg-gray-800 hover:bg-gray-900 dark:bg-slate-950 text-white text-xs font-black rounded-xl transition-all shadow-md flex items-center justify-center gap-1.5 cursor-pointer uppercase">
                    <i className="fas fa-gavel" /> Terminate profile access
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: PAYSLIP GENERATOR (FROM GOOGLE SHEET) */}
      {activeTab === "payslipGen" && (
        <PayslipGenerator
          token={token}
          supervisorName={supervisorName}
          supervisorEmail={supervisorEmail}
          triggerAlert={onAlert}
          lang={lang}
        />
      )}

      {/* TAB 3: BULK PAYSLIPS BROADCAST */}
      {activeTab === "payslip" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-fadeIn">
          <div className="lg:col-span-2 space-y-4">
            <div className="bg-white dark:bg-slate-910 p-5 rounded-2xl border border-slate-200 dark:border-slate-850 space-y-3 shadow-sm">
              <h4 className="text-sm font-bold text-indigo-650 border-b pb-2 flex items-center gap-2">
                <i className="fas fa-edit" /> Compose Block Broadcast Content
              </h4>

              <div className="flex flex-col gap-1 w-full md:w-1/2">
                <label className="text-[10px] font-bold text-slate-400 uppercase">Target Payslip Month interval:</label>
                <input type="month" value={payslipMonth} onChange={e => setPayslipMonth(e.target.value)} className="p-2 border rounded-xl text-xs dark:bg-slate-950 font-bold" />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase">Email Subject:</label>
                <input type="text" value={payslipSubject} onChange={e => setPayslipSubject(e.target.value)} className="p-2 border rounded-xl text-xs dark:bg-slate-950 font-bold" />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase">Email Body:</label>
                <textarea rows={8} value={payslipBody} onChange={e => setPayslipBody(e.target.value)} className="p-2 border rounded-xl text-xs dark:bg-slate-950 font-mono h-48 focus:border-indigo-500" />
                <p className="text-[9px] text-slate-400 italic">Formatting helpers: Supports {"{{FirstName}}, {{FullName}}, {{Email}}, {{Month}}"} placeholder tags.</p>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-910 p-5 rounded-2xl border border-slate-200 dark:border-slate-850 space-y-3 shadow-sm">
              <div className="flex justify-between items-center border-b pb-2">
                <h4 className="text-sm font-bold text-indigo-650">Select Bulk Recipients ({payslipSelectedIndices.length} checked)</h4>
                <div className="flex gap-2">
                  <button onClick={() => setPayslipSelectedIndices(reps.map((_, i) => i))} className="text-[10px] font-black text-indigo-600 uppercase border border-indigo-100 p-1 px-2.5 rounded-lg bg-indigo-50/50 hover:bg-indigo-50">Select All</button>
                  <button onClick={() => setPayslipSelectedIndices([])} className="text-[10px] font-black text-slate-500 uppercase border border-slate-200 p-1 px-2.5 rounded-lg bg-slate-50 hover:bg-slate-100">Clear</button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-64 overflow-y-auto">
                {reps.map((r, i) => {
                  const repKey = r.corporateEmail || r.email;
                  const customFileAttached = payslipAttachments[repKey];

                  return (
                    <div key={i} className={`p-3 border rounded-xl flex flex-col justify-between gap-1.5 transition-all ${payslipSelectedIndices.includes(i) ? "border-indigo-550 bg-indigo-50/5" : "border-slate-200 bg-white"}`}>
                      <div className="flex justify-between items-start gap-1">
                        <div>
                          <strong className="text-xs font-black block text-slate-800 dark:text-slate-200">{r.name}</strong>
                          <span className="text-[9px] text-slate-400 block break-all">{repKey}</span>
                        </div>
                        <input
                          type="checkbox"
                          checked={payslipSelectedIndices.includes(i)}
                          onChange={e => {
                            if (e.target.checked) setPayslipSelectedIndices([...payslipSelectedIndices, i]);
                            else setPayslipSelectedIndices(payslipSelectedIndices.filter(x => x !== i));
                          }}
                          className="rounded text-indigo-650"
                        />
                      </div>

                      <div className="flex flex-col gap-1 border-t pt-1.5 border-dashed">
                        {customFileAttached ? (
                          <div className="flex justify-between items-center bg-green-50/50 p-1.5 rounded-lg text-[9px] text-green-700 font-bold border border-green-200">
                            <span className="truncate max-w-[120px]">📎 {customFileAttached.name}</span>
                            <button onClick={() => {
                              const copy = { ...payslipAttachments };
                              delete copy[repKey];
                              setPayslipAttachments(copy);
                            }} className="text-red-500 font-black hover:underline cursor-pointer uppercase">Clear</button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between text-[9px] text-slate-400">
                            <span>No custom payslip PDF</span>
                            <input
                              type="file"
                              accept=".pdf,.png,.jpg,.jpeg"
                              onChange={async e => {
                                if (e.target.files && e.target.files.length > 0) {
                                  const file = e.target.files[0];
                                  const base64 = await convertFileToBase64(file);
                                  const raw = base64.split(",")[1] || base64;
                                  setPayslipAttachments({
                                    ...payslipAttachments,
                                    [repKey]: { name: file.name, type: file.type, data: raw }
                                  });
                                }
                              }}
                              className="w-24 text-[8px]"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="bg-white dark:bg-slate-910 p-5 rounded-2xl border border-slate-200 dark:border-slate-850 space-y-4 shadow-sm">
              <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200 border-b pb-2">Broadcast controls</h4>
              <div className="space-y-3">
                <button onClick={handleSendPayslipMails} className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white font-black rounded-xl text-xs shadow-md tracking-wider uppercase flex items-center justify-center gap-1.5 cursor-pointer">
                  <i className="fas fa-paper-plane" /> Launch Bulk broadcast
                </button>
              </div>
            </div>

            {/* Bulk send results indicators */}
            {payslipResults && (
              <div className="bg-white dark:bg-slate-910 p-5 rounded-2xl border border-slate-200 dark:border-slate-850 space-y-3 shadow-md max-h-80 overflow-y-auto">
                <h4 className="text-xs font-black uppercase text-slate-400 tracking-wider">Reports outcomes metrics</h4>
                <div className="space-y-2">
                  {payslipResults.map((r, i) => (
                    <div key={i} className={`p-2 rounded-xl text-xs flex justify-between items-center ${r.status === "sent" ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"}`}>
                      <strong>{r.name}</strong>
                      <span className="text-[10px] uppercase font-bold">{r.status === "sent" ? "✅ Sent" : `❌ ${r.error}`}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: GENERAL CUSTOM BLACK BULK MAIL BROADCASTER */}
      {activeTab === "blank" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-fadeIn">
          <div className="lg:col-span-2 space-y-4">
            <div className="bg-white dark:bg-slate-910 p-5 rounded-2xl border border-slate-200 dark:border-slate-850 space-y-3 shadow-sm">
              <h4 className="text-sm font-bold text-slate-800 dark:text-gray-200 border-b pb-2 flex items-center gap-2">
                <i className="fas fa-edit text-slate-700" /> Compose customized announcement bulletin
              </h4>
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase">Subject line:</label>
                <input type="text" value={blankSubject} onChange={e => setBlankSubject(e.target.value)} className="p-2 border rounded-xl text-xs dark:bg-slate-950 font-bold" />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase">Body content message:</label>
                <textarea rows={8} value={blankBody} onChange={e => setBlankBody(e.target.value)} className="p-2 border rounded-xl text-xs dark:bg-slate-950 font-mono h-48 focus:border-slate-700" placeholder="Supports personalization placeholder tags..." />
              </div>
            </div>

            <div className="bg-white dark:bg-slate-910 p-5 rounded-2xl border border-slate-200 dark:border-slate-850 space-y-3 shadow-sm">
              <div className="flex justify-between items-center border-b pb-2">
                <h4 className="text-sm font-bold text-slate-800">Target Recipients ({blankSelectedIndices.length} active)</h4>
                <div className="flex gap-2">
                  <button onClick={() => setBlankSelectedIndices(reps.map((_, i) => i))} className="text-[10px] font-black text-slate-700 uppercase border p-1 px-2.5 rounded-lg bg-slate-50 hover:bg-slate-100">Select All</button>
                  <button onClick={() => setBlankSelectedIndices([])} className="text-[10px] font-black text-slate-500 uppercase border p-1 px-2.5 rounded-lg bg-slate-50 hover:bg-slate-100">Clear</button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-64 overflow-y-auto">
                {reps.map((r, i) => {
                  const repKey = r.corporateEmail || r.email;
                  const customFileAttached = blankAttachments[repKey];

                  return (
                    <div key={i} className={`p-3 border rounded-xl flex flex-col justify-between gap-1.5 transition-all ${blankSelectedIndices.includes(i) ? "border-slate-700 bg-slate-50/20" : "border-slate-200 bg-white"}`}>
                      <div className="flex justify-between items-start gap-1">
                        <div>
                          <strong className="text-xs font-black block text-slate-800 dark:text-slate-200">{r.name}</strong>
                          <span className="text-[9px] text-slate-400 block break-all">{repKey}</span>
                        </div>
                        <input
                          type="checkbox"
                          checked={blankSelectedIndices.includes(i)}
                          onChange={e => {
                            if (e.target.checked) setBlankSelectedIndices([...blankSelectedIndices, i]);
                            else setBlankSelectedIndices(blankSelectedIndices.filter(x => x !== i));
                          }}
                          className="rounded text-slate-700"
                        />
                      </div>

                      <div className="flex flex-col gap-1 border-t pt-1.5 border-dashed">
                        {customFileAttached ? (
                          <div className="flex justify-between items-center bg-green-50/50 p-1.5 rounded-lg text-[9px] text-green-700 font-bold border border-green-200">
                            <span className="truncate max-w-[120px]">📎 {customFileAttached.name}</span>
                            <button onClick={() => {
                              const copy = { ...blankAttachments };
                              delete copy[repKey];
                              setBlankAttachments(copy);
                            }} className="text-red-500 font-black hover:underline cursor-pointer uppercase">Clear</button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between text-[9px] text-slate-400">
                            <span>Optional Bulletin attachment</span>
                            <input
                              type="file"
                              onChange={async e => {
                                if (e.target.files && e.target.files.length > 0) {
                                  const file = e.target.files[0];
                                  const base64 = await convertFileToBase64(file);
                                  const raw = base64.split(",")[1] || base64;
                                  setBlankAttachments({
                                    ...blankAttachments,
                                    [repKey]: { name: file.name, type: file.type, data: raw }
                                  });
                                }
                              }}
                              className="w-24 text-[8px]"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="bg-white dark:bg-slate-910 p-5 rounded-2xl border border-slate-200 dark:border-slate-850 space-y-4 shadow-sm">
              <h4 className="text-sm font-bold text-slate-800 border-b pb-2">Broadcast Controls</h4>
              <button onClick={handleSendBlankMails} className="w-full py-3.5 bg-gray-800 hover:bg-gray-900 border text-white font-black rounded-xl text-xs uppercase cursor-pointer">
                <i className="fas fa-paper-plane mr-1" /> Dispatch announcement mails
              </button>
            </div>

            {blankResults && (
              <div className="bg-white dark:bg-slate-910 p-5 rounded-2xl border border-slate-200 dark:border-slate-850 space-y-3 shadow-md max-h-80 overflow-y-auto">
                <h4 className="text-xs font-black uppercase text-slate-400 tracking-wider">Mails outbound metrics</h4>
                <div className="space-y-2">
                  {blankResults.map((r, i) => (
                    <div key={i} className={`p-2 rounded-xl text-xs flex justify-between items-center ${r.status === "sent" ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"}`}>
                      <strong>{r.name}</strong>
                      <span className="text-[10px] uppercase font-bold">{r.status === "sent" ? "✅ Sent" : `❌ ${r.error}`}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: IT SYSTEMS MULTI-TASK SECURITY SUPPORT TICKETS */}
      {activeTab === "itTicket" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-fadeIn">
          <div className="lg:col-span-2 space-y-4">
            {/* Nav selection cards */}
            <div className="grid grid-cols-3 gap-3">
              {[
                { type: "support", label: "🛠 IT Support", icon: "fa-tools" },
                { type: "userCreation", label: "👤 New account", icon: "fa-user-plus" },
                { type: "scriptMod", label: "📋 Script QA change", icon: "fa-file-code" }
              ].map((s: any) => (
                <button
                  key={s.type}
                  onClick={() => setItTemplateType(s.type)}
                  className={`p-4 border rounded-xl text-center flex flex-col items-center justify-center gap-1.5 transition-all ${itTemplateType === s.type ? "bg-slate-900 text-white font-black border-slate-900 shadow-md" : "bg-white hover:bg-slate-50 text-slate-500 border-slate-200"}`}
                >
                  <i className={`fas ${s.icon} text-lg`} />
                  <span className="text-[11px] uppercase font-bold tracking-wider">{s.label}</span>
                </button>
              ))}
            </div>

            {/* Specific dynamic forms */}
            {itTemplateType === "support" && (
              <div className="bg-white dark:bg-slate-910 p-5 rounded-2xl border border-slate-200 space-y-4 shadow-sm animate-fadeIn">
                <h4 className="text-sm font-bold text-blue-600 border-b pb-2 flex items-center gap-2"><i className="fas fa-tools" /> File technical support logs</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] uppercase font-bold text-slate-400">User full name *:</label>
                    <input type="text" required value={itSupportForm.fullName} onChange={e => setItSupportForm({ ...itSupportForm, fullName: e.target.value })} className="p-2 border rounded-xl dark:bg-slate-950 font-bold" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] uppercase font-bold text-slate-400">Phone extension:</label>
                    <input type="text" value={itSupportForm.phone} onChange={e => setItSupportForm({ ...itSupportForm, phone: e.target.value })} className="p-2 border rounded-xl dark:bg-slate-950" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] uppercase font-bold text-slate-400">Request Type *:</label>
                    <select value={itSupportForm.requestType} onChange={e => setItSupportForm({ ...itSupportForm, requestType: e.target.value })} className="p-2 border rounded-xl dark:bg-slate-950 font-bold">
                      <option value="Technical Issue">Technical Issue</option>
                      <option value="Access Request">Access Request</option>
                      <option value="Software Installation">Software Installation</option>
                      <option value="Network Issue">Network Issue</option>
                      <option value="Other">Other (Please specify)</option>
                    </select>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] uppercase font-bold text-slate-400">Priority Level *:</label>
                    <select value={itSupportForm.priority} onChange={e => setItSupportForm({ ...itSupportForm, priority: e.target.value })} className="p-2 border rounded-xl dark:bg-slate-950 font-bold">
                      <option value="Low">Low (non-urgent)</option>
                      <option value="Medium">Medium (affects productivity)</option>
                      <option value="High">High (critical or system down)</option>
                    </select>
                  </div>
                  {itSupportForm.requestType === "Other" && (
                    <div className="flex flex-col gap-1 col-span-2">
                      <label className="text-[10px] uppercase font-bold text-blue-500">Specify other request type:</label>
                      <input type="text" value={itSupportForm.requestTypeOther} onChange={e => setItSupportForm({ ...itSupportForm, requestTypeOther: e.target.value })} className="p-2 border rounded-xl dark:bg-slate-950 font-semibold" placeholder="e.g. Printer Offline" />
                    </div>
                  )}
                  <div className="flex flex-col gap-1 col-span-2">
                    <label className="text-[10px] uppercase font-bold text-slate-400">Date/Time Issue Started:</label>
                    <input type="text" value={itSupportForm.issueStartTime} onChange={e => setItSupportForm({ ...itSupportForm, issueStartTime: e.target.value })} placeholder="e.g. Tuesday morning, June 9th at 9:15 AM" className="p-2 border rounded-xl dark:bg-slate-950" />
                  </div>
                  <div className="flex flex-col gap-1 col-span-2">
                    <label className="text-[10px] uppercase font-bold text-slate-400">Problem description *:</label>
                    <textarea rows={3} value={itSupportForm.description} onChange={e => setItSupportForm({ ...itSupportForm, description: e.target.value })} placeholder="Describe details of the crash error screen..." className="p-2 border rounded-xl font-mono" />
                  </div>

                  <div className="col-span-2 border border-dashed rounded-xl p-4 bg-slate-50 dark:bg-slate-950 space-y-4">
                    <h5 className="font-bold text-xs text-blue-800 uppercase tracking-widest border-b pb-1.5 flex items-center gap-1.5"><i className="fas fa-tasks" /> Troubleshooting Checklist Verification</h5>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="flex justify-between items-center text-[11px]">
                        <span className="font-bold text-slate-600">Have you restarted the application?</span>
                        <div className="flex gap-4">
                          {["Yes", "No"].map(v => (
                            <label key={v} className="flex items-center gap-1 cursor-pointer font-bold select-none">
                              <input type="radio" name="restarted" value={v} checked={itSupportForm.restarted === v} onChange={() => setItSupportForm({ ...itSupportForm, restarted: v as any })} />
                              <span>{v}</span>
                            </label>
                          ))}
                        </div>
                      </div>

                      <div className="flex justify-between items-center text-[11px]">
                        <span className="font-bold text-slate-600">Are there any error messages?</span>
                        <div className="flex gap-4">
                          {["Yes", "No"].map(v => (
                            <label key={v} className="flex items-center gap-1 cursor-pointer font-bold select-none">
                              <input type="radio" name="error" value={v} checked={itSupportForm.error === v} onChange={() => setItSupportForm({ ...itSupportForm, error: v as any })} />
                              <span>{v}</span>
                            </label>
                          ))}
                        </div>
                      </div>

                      {itSupportForm.error === "Yes" && (
                        <div className="flex flex-col gap-1 col-span-1 md:col-span-2">
                          <label className="text-[10px] uppercase font-bold text-red-500">Provide the error message verbatim:</label>
                          <input type="text" value={itSupportForm.errorText} onChange={e => setItSupportForm({ ...itSupportForm, errorText: e.target.value })} className="p-2 border rounded-xl dark:bg-slate-950 font-mono text-red-650 font-bold" placeholder="e.g. Error code 0x80070005: Access Denied" />
                        </div>
                      )}

                      <div className="flex flex-col gap-1.5 col-span-1 md:col-span-2 border-t pt-3 border-slate-201 text-[11px]">
                        <span className="font-bold text-slate-600 block mb-1">Is this issue affecting only you or other supervisors/reps:</span>
                        <div className="flex gap-6">
                          {["Just me", "Multiple users"].map(opt => (
                            <label key={opt} className="flex items-center gap-1.5 cursor-pointer font-bold select-none">
                              <input type="radio" name="affecting" value={opt} checked={itSupportForm.affecting === opt} onChange={() => setItSupportForm({ ...itSupportForm, affecting: opt as any })} />
                              <span>{opt}</span>
                            </label>
                          ))}
                        </div>
                      </div>

                      <div className="flex justify-between items-center text-[11px] col-span-1 md:col-span-2 border-t pt-3 border-slate-201">
                        <span className="font-bold text-slate-600">Have you recently installed/updated software?</span>
                        <div className="flex gap-4">
                          {["Yes", "No"].map(v => (
                            <label key={v} className="flex items-center gap-1 cursor-pointer font-bold select-none">
                              <input type="radio" name="recentSoftware" value={v} checked={itSupportForm.recentSoftware === v} onChange={() => setItSupportForm({ ...itSupportForm, recentSoftware: v as any })} />
                              <span>{v}</span>
                            </label>
                          ))}
                        </div>
                      </div>

                      {itSupportForm.recentSoftware === "Yes" && (
                        <div className="flex flex-col gap-1 col-span-1 md:col-span-2">
                          <label className="text-[10px] uppercase font-bold text-blue-500">Specify details of installed software:</label>
                          <input type="text" value={itSupportForm.recentSoftwareText} onChange={e => setItSupportForm({ ...itSupportForm, recentSoftwareText: e.target.value })} className="p-2 border rounded-xl dark:bg-slate-950" placeholder="e.g. Adobe Acrobat Updater, Zoom Plugin" />
                        </div>
                      )}

                      <div className="flex flex-col gap-1.5 col-span-1 md:col-span-2 border-t pt-3 border-slate-201 text-[11px]">
                        <span className="font-bold text-slate-600 block mb-1 font-mono uppercase text-[9px]">Is the issue recurring or one-time?</span>
                        <div className="flex gap-6">
                          {["One-time", "Recurring"].map(rOption => (
                            <label key={rOption} className="flex items-center gap-1.5 cursor-pointer font-bold select-none">
                              <input type="radio" name="recurring" value={rOption} checked={itSupportForm.recurring === rOption} onChange={() => setItSupportForm({ ...itSupportForm, recurring: rOption as any })} />
                              <span>{rOption}</span>
                            </label>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-col gap-1 col-span-1 md:col-span-2 border-t pt-3 border-slate-201">
                        <label className="text-[10px] uppercase font-bold text-slate-400">What steps have you already tried to fix the issue?</label>
                        <textarea rows={1} value={itSupportForm.stepsTried} onChange={e => setItSupportForm({ ...itSupportForm, stepsTried: e.target.value })} placeholder="e.g. Cleared Chrome cache, powered down router for 10s..." className="p-2 border rounded-xl text-xs dark:bg-slate-950 font-mono" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {itTemplateType === "userCreation" && (
              <div className="bg-white dark:bg-slate-910 p-5 rounded-2xl border border-slate-200 space-y-4 shadow-sm animate-fadeIn">
                <h4 className="text-sm font-bold text-green-600 border-b pb-2 flex items-center gap-2"><i className="fas fa-user-plus" /> Request user accounts setups</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] uppercase font-bold text-slate-400">New User Full Name:</label>
                    <input type="text" value={itUserForm.fullName} onChange={e => setItUserForm({ ...itUserForm, fullName: e.target.value })} className="p-2 border rounded-xl dark:bg-slate-950 font-bold" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] uppercase font-bold text-slate-400">Department Team:</label>
                    <input type="text" value={itUserForm.department} onChange={e => setItUserForm({ ...itUserForm, department: e.target.value })} className="p-2 border rounded-xl dark:bg-slate-950" />
                  </div>
                  <div className="col-span-2 bg-slate-50 dark:bg-slate-950 p-4 rounded-xl border border-dashed space-y-2.5">
                    <p className="text-[10px] font-bold text-slate-400 uppercase">Select Target platforms access:</p>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2 flex-wrap text-[11px]">
                      {[
                        { key: "corporateEmail", label: "Corporate Email" },
                        { key: "vpn", label: "VPN Access" },
                        { key: "crm", label: "CRM System" },
                        { key: "vici", label: "VICI Dial" },
                        { key: "xLite", label: "X-Lite Softphone" },
                        { key: "zoom", label: "Zoom Conferencing" },
                        { key: "kronos", label: "Kronos Punchclock" }
                      ].map((t: any) => (
                        <label key={t.key} className="flex items-center gap-1.5 cursor-pointer font-semibold p-1.5 hover:bg-slate-100 dark:hover:bg-slate-900 rounded select-none">
                          <input type="checkbox" checked={(itUserForm as any)[t.key]} onChange={e => setItUserForm({ ...itUserForm, [t.key]: e.target.checked })} className="rounded text-green-600" />
                          <span>{t.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-col gap-1 col-span-2 border-t pt-3">
                    <label className="text-[10px] uppercase font-bold text-green-700">Specific & Custom Access Requirements Details:</label>
                    <textarea rows={3} value={itUserForm.specificAccess} onChange={e => setItUserForm({ ...itUserForm, specificAccess: e.target.value })} placeholder="State specific call queues, active lists, groups whitelists..." className="p-2 border rounded-xl font-mono" />
                  </div>
                </div>
              </div>
            )}

            {itTemplateType === "scriptMod" && (
              <div className="bg-white dark:bg-slate-910 p-5 rounded-2xl border border-slate-205 space-y-4 shadow-sm animate-fadeIn">
                <h4 className="text-sm font-bold text-purple-600 border-b pb-2 flex items-center gap-2"><i className="fas fa-file-code" /> QA script verbatim updates</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] uppercase font-bold text-slate-400">Requestor Full Name *:</label>
                    <input type="text" required value={itScriptForm.fullName} onChange={e => setItScriptForm({ ...itScriptForm, fullName: e.target.value })} className="p-2 border rounded-xl dark:bg-slate-950 font-bold" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] uppercase font-bold text-slate-400">Requestor Email *:</label>
                    <input type="email" required value={itScriptForm.email} onChange={e => setItScriptForm({ ...itScriptForm, email: e.target.value })} className="p-2 border rounded-xl dark:bg-slate-950" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] uppercase font-bold text-slate-400">Department / Portfolio Unit *:</label>
                    <input type="text" required value={itScriptForm.department} onChange={e => setItScriptForm({ ...itScriptForm, department: e.target.value })} className="p-2 border rounded-xl dark:bg-slate-950" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] uppercase font-bold text-slate-400">Date of Request *:</label>
                    <input type="date" required value={itScriptForm.date} onChange={e => setItScriptForm({ ...itScriptForm, date: e.target.value })} className="p-2 border rounded-xl dark:bg-slate-950" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] uppercase font-bold text-slate-400">Script Campaign Name *:</label>
                    <input type="text" required value={itScriptForm.scenarioName} onChange={e => setItScriptForm({ ...itScriptForm, scenarioName: e.target.value })} className="p-2 border rounded-xl dark:bg-slate-950 font-bold" placeholder="e.g. Inbound Saves Retention" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] uppercase font-bold text-slate-400">Urgency Priority Level *:</label>
                    <select value={itScriptForm.priority} onChange={e => setItScriptForm({ ...itScriptForm, priority: e.target.value as any })} className="p-2 border rounded-xl dark:bg-slate-950 font-bold">
                      <option value="Low">Low</option>
                      <option value="Medium">Medium</option>
                      <option value="High">High</option>
                      <option value="Urgent">Urgent</option>
                    </select>
                  </div>
                  <div className="flex flex-col gap-1 col-span-2">
                    <label className="text-[10px] uppercase font-bold text-slate-400">Current Verbatim paragraph *:</label>
                    <textarea rows={3} value={itScriptForm.currentVerbatim} onChange={e => setItScriptForm({ ...itScriptForm, currentVerbatim: e.target.value })} className="p-2 border rounded-xl font-mono text-[11px]" placeholder="Paste current text blocks as coded on dials..." />
                  </div>
                  <div className="flex flex-col gap-1 col-span-2">
                    <label className="text-[10px] uppercase font-bold text-slate-400">Requested new modifications *:</label>
                    <textarea rows={3} value={itScriptForm.requestedChange} onChange={e => setItScriptForm({ ...itScriptForm, requestedChange: e.target.value })} className="p-2 border rounded-xl font-mono text-[11px]" placeholder="Incorporate specific new discounts conditions thresholds..." />
                  </div>
                  <div className="flex flex-col gap-1 col-span-2">
                    <label className="text-[10px] uppercase font-bold text-slate-400">Reason / Narrative For Change:</label>
                    <textarea rows={2} value={itScriptForm.reasonForChange} onChange={e => setItScriptForm({ ...itScriptForm, reasonForChange: e.target.value })} className="p-2 border rounded-xl text-xs" placeholder="e.g. Compliance guidelines mandate disclosures updates." />
                  </div>

                  <div className="col-span-2 bg-slate-50 dark:bg-slate-950 p-4 rounded-xl border border-dashed space-y-2.5">
                    <p className="text-[10px] font-bold text-purple-705 uppercase tracking-wider">Provide Supporting Documents verification checklist:</p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px]">
                      <label className="flex items-center gap-1.5 cursor-pointer font-semibold p-1 hover:bg-slate-100 dark:hover:bg-slate-900 rounded select-none">
                        <input type="checkbox" checked={itScriptForm.screenshot} onChange={e => setItScriptForm({ ...itScriptForm, screenshot: e.target.checked })} className="rounded cursor-pointer text-purple-600" />
                        <span>Screenshot or excerpt from QA review</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer font-semibold p-1 hover:bg-slate-100 dark:hover:bg-slate-900 rounded select-none">
                        <input type="checkbox" checked={itScriptForm.customerFeedback} onChange={e => setItScriptForm({ ...itScriptForm, customerFeedback: e.target.checked })} className="rounded cursor-pointer text-purple-600" />
                        <span>Customer feedback log/transcript</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer font-semibold p-1 hover:bg-slate-100 dark:hover:bg-slate-900 rounded select-none">
                        <input type="checkbox" checked={itScriptForm.compliance} onChange={e => setItScriptForm({ ...itScriptForm, compliance: e.target.checked })} className="rounded cursor-pointer text-purple-600" />
                        <span>Compliance or legal directive guidelines</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer font-semibold p-1 hover:bg-slate-100 dark:hover:bg-slate-900 rounded select-none">
                        <input type="checkbox" checked={itScriptForm.other} onChange={e => setItScriptForm({ ...itScriptForm, other: e.target.checked })} className="rounded cursor-pointer text-purple-600" />
                        <span>Other documentary proofs</span>
                      </label>
                    </div>
                    {itScriptForm.other && (
                      <div className="flex flex-col gap-1 pt-1.5 border-t border-slate-200">
                        <label className="text-[9px] uppercase font-bold text-slate-400">Specify other proof type:</label>
                        <input type="text" value={itScriptForm.otherDocType} onChange={e => setItScriptForm({ ...itScriptForm, otherDocType: e.target.value })} className="p-2 border rounded-xl dark:bg-slate-950 font-semibold text-xs" />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div className="bg-white dark:bg-slate-910 p-5 rounded-2xl border border-slate-200 space-y-4">
              <h4 className="text-sm font-bold text-slate-800 border-b pb-2">Outbound Destinations</h4>
              <div className="flex flex-col gap-3 text-xs">
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] uppercase font-bold text-slate-400">Send To Queue Email:</label>
                  <input type="email" value={itEmail} onChange={e => setItEmail(e.target.value)} className="p-2 border rounded-xl dark:bg-slate-950 font-bold" />
                </div>
                <div className="flex flex-col gap-1.5 border border-dashed p-3 rounded-xl">
                  <label className="text-[10px] uppercase font-bold text-slate-400">Ticket attachments (PDF/Images):</label>
                  <input type="file" multiple accept="image/*,.pdf" onChange={async e => {
                    if (e.target.files) {
                      const list = [...itAttachmentsList];
                      for (let i = 0; i < e.target.files.length; i++) {
                        const file = e.target.files[i];
                        const base64 = await convertFileToBase64(file);
                        const raw = base64.split(",")[1] || base64;
                        list.push({ name: file.name, type: file.type, data: raw });
                      }
                      setItAttachmentsList(list);
                    }
                  }} className="w-full text-[10px]" />
                  {itAttachmentsList.length > 0 && (
                    <div className="space-y-1 mt-2">
                      {itAttachmentsList.map((att, idx) => (
                        <div key={idx} className="flex justify-between items-center text-[10px] bg-slate-100 p-1 px-2 rounded">
                          <span className="truncate max-w-[120px] font-semibold">{att.name}</span>
                          <button onClick={() => setItAttachmentsList(itAttachmentsList.filter((_, i) => i !== idx))} className="text-red-500 font-bold">Clear</button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* IMAGE SIGNATURE UPLOAD */}
                <div className="flex flex-col gap-1.5 border border-dashed p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border-slate-300 dark:border-slate-800">
                  <div className="flex justify-between items-center">
                    <label className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
                      <i className="fas fa-signature text-blue-500" /> Support Image Signature:
                    </label>
                    {signatureBase64 && !itSignatureBase64 && (
                      <span className="text-[8px] text-amber-600 font-semibold bg-amber-50 dark:bg-amber-950/40 px-1.5 py-0.5 rounded">
                        Using Default Signature
                      </span>
                    )}
                  </div>
                  
                  {!itSignatureBase64 ? (
                    <div className="relative group flex flex-col items-center justify-center border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-3 hover:border-blue-500 transition-colors bg-white dark:bg-slate-950 cursor-pointer text-center">
                      <input 
                        type="file" 
                        accept="image/*" 
                        onChange={async e => {
                          if (e.target.files && e.target.files[0]) {
                            const file = e.target.files[0];
                            const base64 = await convertFileToBase64(file);
                            setItSignatureBase64(base64);
                          }
                        }} 
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" 
                      />
                      <i className="fas fa-cloud-upload-alt text-xl text-slate-400 group-hover:text-blue-500 transition-colors mb-1" />
                      <span className="text-[9px] font-bold text-slate-600 dark:text-slate-350">
                        Upload custom image signature
                      </span>
                      <span className="text-[8px] text-slate-400">
                        Drag & drop or click to select
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-2 p-2 bg-white dark:bg-slate-950 border rounded-xl relative group">
                      <div className="bg-slate-50 dark:bg-slate-900 p-1.5 rounded border max-h-16 w-full flex items-center justify-center overflow-hidden">
                        <img 
                          src={itSignatureBase64} 
                          className="max-h-12 object-contain" 
                          alt="Uploaded IT Support Signature" 
                        />
                      </div>
                      <div className="flex justify-between items-center w-full text-[9px]">
                        <span className="text-green-600 font-semibold flex items-center gap-1">
                          <i className="fas fa-check-circle" /> Signature Added
                        </span>
                        <button 
                          onClick={() => setItSignatureBase64(null)} 
                          className="text-red-500 font-bold hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <button onClick={() => handleSendItTicket(itTemplateType)} className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-black text-xs uppercase rounded-xl tracking-wider cursor-pointer mt-3">
                  <i className="fas fa-paper-plane" /> Dispatch IT ticket
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 8: COACHING QC TOOL & PLAY CALL RECORDINGS */}
      {activeTab === "coaching" && (
        <div className="space-y-6 animate-fadeIn">
          {/* Header Description */}
          <div className="bg-slate-900 text-white p-6 rounded-2xl border border-slate-800 shadow-xl space-y-2 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="bg-indigo-600/30 text-indigo-400 text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full border border-indigo-500/20">Quality Control Module</span>
              <h3 className="text-xl font-bold font-sans tracking-tight">AGM 360 Floor Coaching Panel</h3>
              <p className="text-xs text-slate-400">
                Instantly fetch representative evaluations from departments QC sheets, review verbatim evaluation remarks, generate G-Doc reports, and send follow-ups.
              </p>
            </div>
            
            <div className="flex items-center gap-3 bg-white/5 p-3 rounded-xl border border-white/10 text-xs">
              <i className="fas fa-database text-green-400 text-base" />
              <div>
                <p className="font-bold text-white/95">Connected Registry</p>
                <p className="text-[10px] text-slate-400">Sheet ID updates are managed dynamically under Settings.</p>
              </div>
            </div>
          </div>

          {/* Call recording playback bar disabled for compliance */}

          {/* STEP 1: EVALUATIONS QUERY & SELECTION */}
          {coachingStep === "search" && (
            <div className="space-y-6">
              {/* Query Panel Form */}
              <div className="bg-white dark:bg-slate-910 p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
                <h4 className="text-sm font-bold text-slate-800 border-b pb-2 flex items-center gap-2">
                  <i className="fas fa-search-plus text-indigo-500" /> Define QA Search Parameters
                </h4>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] uppercase font-bold text-slate-400">Representative Name *:</label>
                    <select
                      value={coachingRepIdx}
                      onChange={(e) => setCoachingRepIdx(e.target.value === "" ? "" : Number(e.target.value))}
                      className="p-2 border rounded-xl text-xs dark:bg-slate-950 font-bold"
                    >
                      <option value="">-- Choose Representative --</option>
                      {reps.map((r, i) => (
                        <option key={i} value={i}>{r.name} ({r.username || "No Username"})</option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] uppercase font-bold text-slate-400">Department Channel *:</label>
                    <select
                      value={coachingDepartment}
                      onChange={(e) => setCoachingDepartment(e.target.value as any)}
                      className="p-2 border rounded-xl text-xs dark:bg-slate-950 font-bold"
                    >
                      <option value="Customer Retention">Customer Retention</option>
                      <option value="Client Experience">Client Experience (CX)</option>
                      <option value="Data Entry">Data Entry (DE)</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] uppercase font-bold text-slate-400">Evaluations From Date *:</label>
                    <input
                      type="date"
                      value={coachingStartDate}
                      onChange={(e) => setCoachingStartDate(e.target.value)}
                      className="p-2 border rounded-xl text-xs dark:bg-slate-950 font-semibold"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] uppercase font-bold text-slate-400">Evaluations To Date *:</label>
                    <input
                      type="date"
                      value={coachingEndDate}
                      onChange={(e) => setCoachingEndDate(e.target.value)}
                      className="p-2 border rounded-xl text-xs dark:bg-slate-950 font-semibold"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    onClick={handleSearchQC}
                    disabled={coachingSearchLoading}
                    className="px-6 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white font-bold text-xs uppercase rounded-xl flex items-center justify-center gap-2 cursor-pointer shadow-md transition-all active:scale-95"
                  >
                    {coachingSearchLoading ? (
                      <>
                        <div className="animate-spin inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                        <span>Fetching Database...</span>
                      </>
                    ) : (
                      <>
                        <i className="fas fa-cloud-download-alt" />
                        <span>Fetch QC Evaluations</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* SEARCH RESULTS DETAILS OR EMPTY STATS */}
              {coachingSearchLoading ? (
                <div className="bg-white dark:bg-slate-910 p-12 text-center rounded-2xl border space-y-3">
                  <div className="animate-spin inline-block w-10 h-10 border-4 border-slate-200 border-t-indigo-600 rounded-full" />
                  <p className="text-xs font-bold text-slate-500">Querying active QC workbook registers... Please wait.</p>
                </div>
              ) : coachingSearchError ? (
                <div className="bg-red-50 text-red-800 p-6 rounded-2xl border border-red-200 space-y-2">
                  <p className="font-bold flex items-center gap-2 text-xs">
                    <i className="fas fa-exclamation-triangle" /> QC Spreadsheet Query Failed
                  </p>
                  <p className="text-xs font-mono">{coachingSearchError}</p>
                  <p className="text-[10px] text-slate-400">
                    Target Spreadsheet ID could be missing or disconnected for this supervisor and department combo. Go to Settings tab to verify or configure Sheet IDs.
                  </p>
                </div>
              ) : coachingFeedbacks.length > 0 ? (
                <div className="space-y-4">
                  {/* Results summary header */}
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-50 dark:bg-slate-900 p-4 rounded-xl border">
                    <div>
                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Sheet Source Registry</p>
                      <h4 className="text-xs font-black text-slate-700 dark:text-slate-200 truncate max-w-lg">
                        📖 {activeQCSpreadsheetName}
                      </h4>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-xs font-bold text-slate-600">
                        Selected: <strong className="text-indigo-600">{selectedQCItems.length}</strong> / {coachingFeedbacks.length}
                      </span>
                      
                      <button
                        onClick={() => {
                          if (selectedQCItems.length === coachingFeedbacks.length) {
                            setSelectedQCItems([]);
                          } else {
                            setSelectedQCItems(coachingFeedbacks.map((_, i) => i));
                          }
                          setCoachingDocUrl(null);
                        }}
                        className="py-1 px-2.5 border text-[10px] font-bold rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        {selectedQCItems.length === coachingFeedbacks.length ? "Deselect All" : "Select All"}
                      </button>

                      {coachingFeedbacks.some(isFeedbackDisputed) && (
                        <button
                          type="button"
                          onClick={() => {
                            const nonDisputedIndices = coachingFeedbacks
                              .map((f, i) => (isFeedbackDisputed(f) ? -1 : i))
                              .filter(i => i !== -1);
                            setSelectedQCItems(nonDisputedIndices);
                            setCoachingDocUrl(null);
                          }}
                          className="py-1 px-2.5 bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400 text-[10px] font-bold rounded-lg hover:bg-amber-500/20 transition-all flex items-center gap-1 cursor-pointer"
                          title="Deselect all feedback flagged as disputed"
                        >
                          <i className="fas fa-exclamation-triangle text-amber-500" /> Deselect Disputed
                        </button>
                      )}

                      <button
                        onClick={handleGoToCoachingForm}
                        className="py-1.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-[10px] uppercase tracking-wider rounded-lg shadow"
                      >
                        Proceed to Coaching →
                      </button>
                    </div>
                  </div>

                  {/* AI AOO PERFORMANCE ANALYSIS PANEL */}
                  {aiAooLoading ? (
                    <div className="bg-gradient-to-r from-violet-600/5 to-indigo-600/5 p-6 rounded-2xl border border-indigo-500/15 space-y-4 animate-pulse">
                      <div className="flex items-center gap-3">
                        <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-indigo-100 dark:bg-indigo-950 text-indigo-600 animate-spin">
                          <i className="fas fa-spinner" />
                        </div>
                        <div>
                          <h5 className="text-xs font-black text-slate-800 dark:text-slate-200">AI Quality Analyst is Category-Mapping AOO Columns...</h5>
                          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Comparing current week vs previous week stats</p>
                        </div>
                      </div>
                      <div className="space-y-2">
                        <div className="h-2 bg-slate-200 dark:bg-slate-800 rounded w-full flex"></div>
                        <div className="h-2 bg-slate-200 dark:bg-slate-800 rounded w-5/6 flex"></div>
                      </div>
                    </div>
                  ) : aiAooError ? (
                    <div className="bg-amber-50 text-amber-900 p-4 rounded-xl border border-amber-300 space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="font-bold text-xs flex items-center gap-1.5 text-amber-800">
                          <i className="fas fa-magic" /> AI AOO Analysis Suspended
                        </p>
                        <button
                          onClick={() => handleRunAooAnalysis(coachingFeedbacks, coachingPrevFeedbacks)}
                          className="px-2.5 py-1 bg-amber-600 font-bold text-[9px] text-white rounded uppercase hover:bg-amber-700 transition"
                        >
                          Retry analysis
                        </button>
                      </div>
                      <p className="text-[10px]">{aiAooError}</p>
                    </div>
                  ) : aiAooAnalysis ? (
                    <div className="bg-gradient-to-br from-indigo-50/50 via-white to-violet-50/50 dark:from-slate-900/40 dark:to-slate-950/40 p-5 rounded-2xl border border-indigo-500/10 space-y-5 shadow-sm">
                      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 border-b pb-3 border-slate-100 dark:border-slate-800">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="p-1 px-2.5 bg-indigo-600 text-white rounded-lg text-[9px] font-black uppercase tracking-wider flex items-center gap-1">
                              <i className="fas fa-robot" /> Co-Pilot
                            </span>
                            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">
                              Agent Order Outcome (AOO) Weekly Comparison
                            </span>
                          </div>
                          <h4 className="text-sm font-black text-slate-800 dark:text-slate-100 flex items-center gap-2">
                            AOO Performance & Trend Report
                          </h4>
                        </div>

                        <button
                          onClick={() => handleRunAooAnalysis(coachingFeedbacks, coachingPrevFeedbacks)}
                          className="px-3 py-1.5 border border-indigo-500/20 text-indigo-600 dark:text-indigo-400 font-bold text-[9px] uppercase tracking-wider rounded-lg hover:bg-indigo-50 dark:hover:bg-indigo-950 transition-all flex items-center gap-1.5"
                          title="Refresh AI Analysis"
                        >
                          <i className="fas fa-redo-alt" /> Recheck Stats
                        </button>
                      </div>

                      {/* Brief executive trend summary */}
                      <div className="bg-white/80 dark:bg-slate-910 p-3 rounded-xl border border-slate-100 text-[11px] text-slate-600 dark:text-slate-350 italic leading-relaxed">
                        " {aiAooAnalysis.summary} "
                      </div>

                      {/* Category Grid */}
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {aiAooAnalysis.categories && aiAooAnalysis.categories.map((cat: any, cIdx: number) => {
                          const currentVal = cat.currentCount || 0;
                          const prevVal = cat.previousCount || 0;
                          const diff = currentVal - prevVal;
                          
                          // Determine color & symbol
                          let trendBadge = null;
                          const absDiff = Math.abs(diff);
                          const arrowIcon = diff > 0 ? "fa-arrow-up" : "fa-arrow-down";

                          if (cat.trendType === "regression") {
                            trendBadge = (
                              <span className="p-0.5 px-1.5 bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-400 border border-red-200 dark:border-red-900/50 rounded text-[9px] font-bold flex items-center gap-0.5 animate-pulse">
                                <i className={`fas ${arrowIcon}`} /> {absDiff} (Regression)
                              </span>
                            );
                          } else if (cat.trendType === "improvement") {
                            trendBadge = (
                              <span className="p-0.5 px-1.5 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/50 rounded text-[9px] font-bold flex items-center gap-0.5">
                                <i className={`fas ${arrowIcon}`} /> {absDiff} (Improved)
                              </span>
                            );
                          } else {
                            trendBadge = (
                              <span className="p-0.5 px-1.5 bg-slate-50 text-slate-600 dark:bg-slate-900 dark:text-slate-450 border dark:border-slate-800 rounded text-[9px] font-bold flex items-center gap-0.5">
                                No Change
                              </span>
                            );
                          }

                          return (
                            <div key={cIdx} className="bg-white dark:bg-slate-905 p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 space-y-2.5 flex flex-col justify-between hover:border-slate-200">
                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between gap-2 border-b pb-1">
                                  <h5 className="font-bold text-slate-850 dark:text-slate-100 text-[11px] truncate max-w-[120px]" title={cat.name}>
                                    {cat.name}
                                  </h5>
                                  {trendBadge}
                                </div>
                                <p className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-3">
                                  {cat.explanation}
                                </p>
                              </div>

                              <div className="space-y-2 pt-2 border-t border-slate-100/60 dark:border-slate-850">
                                <div className="grid grid-cols-2 gap-2 text-center">
                                  <div className="bg-slate-50 dark:bg-slate-950 p-1 rounded-lg flex flex-col justify-center items-center">
                                    <div className="text-[14px] font-black text-indigo-600 dark:text-indigo-400 flex items-center justify-center gap-1">
                                      <span>{currentVal}</span>
                                      {diff !== 0 && (
                                        <i 
                                          className={`fas ${diff > 0 ? "fa-arrow-up" : "fa-arrow-down"} text-[10px] ${
                                            cat.trendType === "improvement" ? "text-emerald-500" : "text-red-500"
                                          }`} 
                                          title={cat.trendType === "improvement" ? "Positive Trend comparison" : "Negative Trend comparison"}
                                        />
                                      )}
                                    </div>
                                    <div className="text-[8px] uppercase font-bold text-slate-400">Current Week</div>
                                  </div>
                                  <div className="bg-slate-50 dark:bg-slate-950 p-1 rounded-lg">
                                    <div className="text-[14px] font-black text-slate-500">{prevVal}</div>
                                    <div className="text-[8px] uppercase font-bold text-slate-400">Previous Week</div>
                                  </div>
                                </div>

                                {cat.examples && cat.examples.length > 0 && (
                                  <div className="flex flex-wrap gap-1">
                                    {cat.examples.slice(0, 2).map((ex: string, exIdx: number) => (
                                      <span key={exIdx} className="text-[8.5px] bg-indigo-50/50 text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-350 p-0.5 px-1.5 rounded truncate max-w-full">
                                        {ex}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Direct coaching directives checklist */}
                      {aiAooAnalysis.coachingDirectives && aiAooAnalysis.coachingDirectives.length > 0 && (
                        <div className="bg-indigo-600/5 p-4 rounded-xl border border-indigo-400/10 space-y-2">
                          <h5 className="text-[11px] uppercase font-black text-indigo-700 dark:text-indigo-400 flex items-center gap-1.5">
                            <i className="fas fa-list-check" /> Targeted Coaching Agenda Recommendations:
                          </h5>
                          <ul className="space-y-1 text-[11px] text-slate-700 dark:text-slate-350">
                            {aiAooAnalysis.coachingDirectives.map((cmd: string, cmdIdx: number) => (
                              <li key={cmdIdx} className="flex items-start gap-1.5">
                                <span className="text-indigo-500 font-bold">✓</span>
                                <span>{cmd}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  ) : null}

                  {/* Evaluations Stack */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {coachingFeedbacks.map((f, i) => {
                      const isSelected = selectedQCItems.includes(i);
                      const hasRecording = !!f.recording;
                      const comments = f.feedbackText || f.qaFeedback || f.comments || "No comments captured.";
                      const disputed = isFeedbackDisputed(f);
                      
                      return (
                        <div
                          key={i}
                          onClick={() => setDetailedFeedbackItem(f)}
                          className={`p-4 rounded-xl border transition-all relative cursor-pointer hover:border-indigo-450 hover:shadow-md ${isSelected ? "border-indigo-500 bg-indigo-50/20 shadow-sm" : "border-slate-200 bg-white dark:bg-slate-900"}`}
                        >
                          {/* Selection Checkbox floating */}
                          <div className="absolute top-4 right-4 z-10 flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                            {disputed && (
                              <span className="p-0.5 px-2 bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 rounded-md text-[9px] font-black uppercase flex items-center gap-1">
                                <i className="fas fa-exclamation-triangle" /> Disputed
                              </span>
                            )}
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => {
                                if (isSelected) {
                                  setSelectedQCItems(selectedQCItems.filter(x => x !== i));
                                } else {
                                  setSelectedQCItems([...selectedQCItems, i]);
                                }
                                setCoachingDocUrl(null);
                              }}
                              className="rounded cursor-pointer h-4 w-4 text-indigo-600 focus:ring-indigo-500"
                            />
                          </div>

                          <div className="space-y-2 text-xs">
                            <div className="flex items-center justify-between pr-6 font-bold text-slate-600 dark:text-slate-300">
                              <span className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 px-2 rounded-lg text-[9px] font-black uppercase text-slate-500">
                                <i className="fas fa-calendar-alt text-indigo-400" /> Date: {f.date || "N/A"}
                              </span>
                              
                              {coachingDepartment !== "Client Experience" && (
                                <span className={`p-1 px-2 rounded-lg text-[10px] font-black ${String(f.score).includes("Fail") || f.autofail === "Yes" ? "bg-red-100 text-red-800" : "bg-emerald-100 text-emerald-800"}`}>
                                  Score: {f.score || "N/A"}
                                </span>
                              )}
                            </div>

                            <div className="grid grid-cols-2 gap-2 text-[10.5px] border-b pb-1.5 text-slate-500 border-dashed dark:border-slate-800">
                              <div><b>Lead ID:</b> {f.leadId || "N/A"}</div>
                              <div><b>Phone:</b> {f.phoneNumber || "N/A"}</div>
                              <div><b>QA Evaluator:</b> {f.evaluator || "N/A"}</div>
                              {coachingDepartment !== "Client Experience" && (
                                <div><b>Disposition:</b> {f.disposition || "N/A"}</div>
                              )}
                            </div>

                            <div className="space-y-1">
                              <p className="text-[9px] uppercase font-bold text-slate-400">QC Comments / Verbatim Context:</p>
                              <div className="bg-slate-50 dark:bg-slate-950 p-2 rounded-lg text-[11px] text-slate-700 dark:text-slate-300 max-h-24 overflow-y-auto italic line-clamp-4">
                                "{comments}"
                              </div>
                            </div>

                            {/* Call playback disabled for compliance */}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="bg-white dark:bg-slate-910 p-12 text-center rounded-2xl border space-y-3">
                  <i className="fas fa-file-excel text-slate-300 text-4xl" />
                  <p className="text-xs font-bold text-slate-500">
                    No QC evaluations found yet. Choose a representative, time window, and trigger Search above.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* STEP 2: DETAILS COACHING FORM ENTRY */}
          {coachingStep === "form" && (
            <div className="bg-white dark:bg-slate-910 p-6 rounded-2xl border border-slate-200 shadow-lg space-y-6 animate-slideUp">
              <div className="flex justify-between items-center border-b pb-3.5">
                <div className="space-y-0.5">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Step 2 of 3</p>
                  <h4 className="text-base font-bold text-slate-800">
                    Draft QC Coaching Wrap-Up & Sync
                  </h4>
                </div>

                <button
                  onClick={() => setCoachingStep("search")}
                  className="py-1 px-3 border rounded-lg text-xs font-bold hover:bg-slate-50"
                >
                  ← Back to Evaluations
                </button>
              </div>

              {/* Rep Summary Tag */}
              <div className="bg-slate-50 p-4 rounded-xl border grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs font-medium">
                <div>
                  <span className="text-[9px] uppercase font-bold text-slate-400 block">Candidate Representative:</span>
                  <strong className="text-slate-850 font-black">{getCoachingSelectedRep()?.name}</strong>
                </div>

                <div>
                  <span className="text-[9px] uppercase font-bold text-slate-400 block">Delivery Email:</span>
                  <span className="font-mono text-slate-600">{coachingToEmail || "No corporate email added"}</span>
                </div>

                <div>
                  <span className="text-[9px] uppercase font-bold text-slate-400 block">Department Channel:</span>
                  <span className="font-semibold">{coachingDepartment}</span>
                </div>

                <div>
                  <span className="text-[9px] uppercase font-bold text-slate-400 block">Selected QC Evaluations:</span>
                  <span className="font-bold text-indigo-600">{selectedQCItems.length} Log entries matched</span>
                </div>
              </div>

              {/* Interactive QC Feedback Selection Panel for Step 2 */}
              <div className="bg-slate-50 dark:bg-slate-900/80 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="p-1 px-2.5 bg-indigo-600 text-white rounded-lg text-[9px] font-black uppercase tracking-wider">
                        <i className="fas fa-tasks mr-1" /> Attached Feedback List
                      </span>
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        Selected for Email & Google Doc Attachment: <strong className="text-indigo-600 dark:text-indigo-400">{selectedQCItems.length}</strong> / {coachingFeedbacks.length} items
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      Select or deselect which QC evaluations will be attached in the Google Doc and included in the Pre-Coaching and Coaching emails. Deselect disputed or inaccurate feedback to prevent sending incorrect QC assessments.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedQCItems.length === coachingFeedbacks.length) {
                          setSelectedQCItems([]);
                        } else {
                          setSelectedQCItems(coachingFeedbacks.map((_, i) => i));
                        }
                        setCoachingDocUrl(null);
                      }}
                      className="py-1.5 px-3 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-[11px] font-bold rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer"
                    >
                      {selectedQCItems.length === coachingFeedbacks.length ? "Deselect All" : "Select All"}
                    </button>

                    {coachingFeedbacks.some(isFeedbackDisputed) && (
                      <button
                        type="button"
                        onClick={() => {
                          const nonDisputedIndices = coachingFeedbacks
                            .map((f, i) => (isFeedbackDisputed(f) ? -1 : i))
                            .filter(i => i !== -1);
                          setSelectedQCItems(nonDisputedIndices);
                          setCoachingDocUrl(null);
                        }}
                        className="py-1.5 px-3 bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400 text-[11px] font-bold rounded-lg hover:bg-amber-500/20 transition-all cursor-pointer flex items-center gap-1.5"
                        title="Deselect all feedback flagged as disputed or appealed"
                      >
                        <i className="fas fa-exclamation-triangle text-amber-500" /> Deselect Disputed
                      </button>
                    )}
                  </div>
                </div>

                {/* Evaluations Checklist Grid */}
                {coachingFeedbacks.length === 0 ? (
                  <div className="p-4 bg-white dark:bg-slate-950 rounded-xl border text-center text-xs text-slate-500">
                    No QC evaluations loaded. Go back to Step 1 to search and fetch evaluations for this representative.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-80 overflow-y-auto pr-1">
                    {coachingFeedbacks.map((f, i) => {
                      const isSelected = selectedQCItems.includes(i);
                      const disputed = isFeedbackDisputed(f);
                      const comments = f.feedbackText || f.qaFeedback || f.comments || "No comments captured.";

                      return (
                        <div
                          key={i}
                          onClick={() => {
                            if (isSelected) {
                              setSelectedQCItems(selectedQCItems.filter(x => x !== i));
                            } else {
                              setSelectedQCItems([...selectedQCItems, i]);
                            }
                            setCoachingDocUrl(null);
                          }}
                          className={`p-3.5 rounded-xl border transition-all cursor-pointer relative flex flex-col justify-between space-y-2 ${
                            isSelected
                              ? "border-indigo-500/70 bg-indigo-50/40 dark:bg-indigo-950/30 shadow-sm"
                              : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 opacity-70 hover:opacity-100"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={(e) => {
                                  e.stopPropagation();
                                  if (isSelected) {
                                    setSelectedQCItems(selectedQCItems.filter(x => x !== i));
                                  } else {
                                    setSelectedQCItems([...selectedQCItems, i]);
                                  }
                                  setCoachingDocUrl(null);
                                }}
                                className="rounded cursor-pointer h-4 w-4 text-indigo-600 focus:ring-indigo-500 mt-0.5"
                              />
                              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                                {f.date ? `Date: ${f.date}` : `Evaluation #${i + 1}`}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 flex-wrap justify-end">
                              {disputed && (
                                <span className="p-0.5 px-2 bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 rounded text-[9px] font-black uppercase flex items-center gap-1">
                                  <i className="fas fa-exclamation-triangle" /> Disputed
                                </span>
                              )}
                              <span
                                className={`p-0.5 px-2 rounded text-[9px] font-black uppercase ${
                                  isSelected
                                    ? "bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800"
                                    : "bg-slate-100 dark:bg-slate-800 text-slate-500 border border-slate-300 dark:border-slate-700"
                                }`}
                              >
                                {isSelected ? "✓ Included" : "✕ Excluded"}
                              </span>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-1.5 text-[10px] text-slate-500 dark:text-slate-400 bg-white/70 dark:bg-slate-900/70 p-2 rounded-lg border border-slate-100 dark:border-slate-800">
                            <div><b>Lead ID:</b> {f.leadId || "N/A"}</div>
                            <div><b>Phone:</b> {f.phoneNumber || "N/A"}</div>
                            <div><b>Evaluator:</b> {f.evaluator || "N/A"}</div>
                            {f.score && <div><b>Score:</b> {f.score}</div>}
                            {f.disposition && <div><b>Disposition:</b> {f.disposition}</div>}
                            {f.qaPassed && <div><b>QA Status:</b> {f.qaPassed}</div>}
                          </div>

                          <div className="text-[10.5px] text-slate-600 dark:text-slate-300 italic bg-slate-100/60 dark:bg-slate-900/80 p-2 rounded-lg line-clamp-2">
                            "{comments}"
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {selectedQCItems.length === 0 && (
                  <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/50 rounded-xl text-amber-800 dark:text-amber-300 text-xs font-semibold flex items-center gap-2">
                    <i className="fas fa-exclamation-circle text-amber-500 text-base" />
                    <span>
                      No feedback evaluations selected. The pre-coaching notice, coaching follow-up email, and attached Google Doc will contain 0 evaluation entries.
                    </span>
                  </div>
                )}
              </div>

              {/* Coaching parameters form */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                
                {/* Outbound Headers block */}
                <div className="space-y-4">
                  <h5 className="text-xs font-bold uppercase text-indigo-650 tracking-wider">Recipient Transmission Rules</h5>
                  
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] uppercase font-bold text-slate-400">Send To corporate email *:</label>
                    <input
                      type="email"
                      required
                      value={coachingToEmail}
                      onChange={(e) => setCoachingToEmail(e.target.value)}
                      className="p-2 border rounded-xl text-xs dark:bg-slate-950 font-bold"
                    />
                  </div>

                  <div className="flex flex-col gap-2 bg-slate-50 dark:bg-slate-900/60 p-3 rounded-2xl border border-slate-200 dark:border-slate-800">
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                        <i className="fas fa-at text-sky-500" /> CC Recipients ({coachingCcEmail ? coachingCcEmail.split(",").map(s => s.trim()).filter(Boolean).length : 0})
                      </label>
                      {ccLists.coaching && ccLists.coaching.length > 0 && (
                        <select
                          onChange={(e) => {
                            const val = e.target.value;
                            if (!val) return;
                            const parts = coachingCcEmail ? coachingCcEmail.split(",").map(p => p.trim()).filter(Boolean) : [];
                            if (!parts.includes(val)) parts.push(val);
                            setCoachingCcEmail(parts.join(", "));
                            e.target.value = "";
                          }}
                          className="p-1 px-2 border rounded-lg text-[10px] bg-white dark:bg-slate-950 cursor-pointer text-slate-700 dark:text-slate-300 font-bold focus:outline-none border-slate-300 dark:border-slate-700"
                        >
                          <option value="">+ Add from Saved CC List</option>
                          {ccLists.coaching.map((item, idx) => (
                            <option key={idx} value={item.email}>
                              {item.name ? `${item.name} (${item.email})` : item.email}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    {/* Active CC Badges/Chips with Remove buttons */}
                    {coachingCcEmail && coachingCcEmail.split(",").map(s => s.trim()).filter(Boolean).length > 0 ? (
                      <div className="flex flex-wrap gap-1.5 p-2 bg-white dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 max-h-28 overflow-y-auto">
                        {coachingCcEmail.split(",").map(s => s.trim()).filter(Boolean).map((email, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800/80 group"
                          >
                            <span>{email}</span>
                            <button
                              type="button"
                              onClick={() => {
                                const parts = coachingCcEmail.split(",").map(p => p.trim()).filter(Boolean);
                                const filtered = parts.filter(p => p !== email);
                                setCoachingCcEmail(filtered.join(", "));
                              }}
                              className="text-sky-400 hover:text-red-500 font-bold text-xs p-0.5 leading-none transition-colors cursor-pointer rounded hover:bg-red-50 dark:hover:bg-red-950/40"
                              title={`Remove ${email}`}
                            >
                              ✕
                            </button>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-400 italic px-1">
                        No CC recipients added yet.
                      </div>
                    )}

                    {/* Add Custom CC Email Input & Button */}
                    <div className="flex gap-1.5 mt-1">
                      <input
                        type="email"
                        placeholder="Add CC email address..."
                        value={newCoachingCcInput}
                        onChange={(e) => setNewCoachingCcInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === ",") {
                            e.preventDefault();
                            const val = newCoachingCcInput.replace(/,/g, "").trim();
                            if (val) {
                              const parts = coachingCcEmail ? coachingCcEmail.split(",").map(p => p.trim()).filter(Boolean) : [];
                              if (!parts.includes(val)) parts.push(val);
                              setCoachingCcEmail(parts.join(", "));
                              setNewCoachingCcInput("");
                            }
                          }
                        }}
                        className="flex-1 p-2 border rounded-xl text-xs dark:bg-slate-950 font-bold border-slate-300 dark:border-slate-700"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const val = newCoachingCcInput.replace(/,/g, "").trim();
                          if (val) {
                            const parts = coachingCcEmail ? coachingCcEmail.split(",").map(p => p.trim()).filter(Boolean) : [];
                            if (!parts.includes(val)) parts.push(val);
                            setCoachingCcEmail(parts.join(", "));
                            setNewCoachingCcInput("");
                          }
                        }}
                        className="px-3.5 py-2 bg-sky-500 hover:bg-sky-600 text-slate-950 font-bold text-xs rounded-xl transition-all cursor-pointer shrink-0"
                      >
                        <i className="fas fa-plus mr-1" /> Add CC
                      </button>
                    </div>

                    {/* Manual Direct Editing Toggle */}
                    <details className="mt-1">
                      <summary className="text-[10px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 cursor-pointer font-bold select-none">
                        ⚙️ Edit raw comma-separated list directly
                      </summary>
                      <input
                        type="text"
                        value={coachingCcEmail}
                        onChange={(e) => setCoachingCcEmail(e.target.value)}
                        placeholder="email1@domain.com, email2@domain.com"
                        className="w-full mt-1 p-2 border rounded-xl text-xs dark:bg-slate-950 font-mono text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700"
                      />
                    </details>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] uppercase font-bold text-slate-400">Email Subject Line *:</label>
                    <input
                      type="text"
                      required
                      value={coachingSubject}
                      onChange={(e) => setCoachingSubject(e.target.value)}
                      className="p-2 border rounded-xl text-xs dark:bg-slate-950 font-black"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] uppercase font-bold text-slate-400">Coaching Action Plan Focus:</label>
                    <div className="grid grid-cols-2 gap-2 mt-0.5">
                      <button
                        type="button"
                        onClick={() => setCoachingAction("Improve")}
                        className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${coachingAction === "Improve" ? "bg-red-50 border-red-500 text-red-800 font-extrabold" : "bg-white hover:bg-slate-50 text-slate-500"}`}
                      >
                        🔴 Performance Improvement
                      </button>
                      
                      <button
                        type="button"
                        onClick={() => setCoachingAction("Replicate")}
                        className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${coachingAction === "Replicate" ? "bg-emerald-50 border-emerald-500 text-emerald-800 font-extrabold" : "bg-white hover:bg-slate-50 text-slate-500"}`}
                      >
                        🟢 Best Practice Replication
                      </button>
                    </div>
                  </div>
                </div>

                {/* Performance Goals / Metrics */}
                <div className="space-y-4">
                  <h5 className="text-xs font-bold uppercase text-indigo-650 tracking-wider">
                    {coachingDepartment === "Customer Retention" ? "Monthly Target KPI Metrics Check" : "Coaching Target Goals"}
                  </h5>

                  {coachingDepartment === "Customer Retention" ? (
                    <div className="space-y-4 bg-slate-50 p-4 rounded-xl border">
                      <div className="grid grid-cols-3 gap-3">
                        <div className="flex flex-col gap-1 bg-white p-2 rounded-lg border">
                          <label className="text-[9px] uppercase font-bold text-slate-400">Saves Rate %:</label>
                          <input
                            type="number"
                            placeholder="e.g. 45"
                            value={coachingSaves}
                            onChange={(e) => setCoachingSaves(e.target.value)}
                            className="p-1.5 border rounded-lg text-xs font-bold text-center"
                          />
                          <span className="text-[8px] text-slate-400 text-center mt-1">Goal: &gt;= 40%</span>
                        </div>

                        <div className="flex flex-col gap-1 bg-white p-2 rounded-lg border">
                          <label className="text-[9px] uppercase font-bold text-slate-400">Cancellations %:</label>
                          <input
                            type="number"
                            placeholder="e.g. 23"
                            value={coachingCancellations}
                            onChange={(e) => setCoachingCancellations(e.target.value)}
                            className="p-1.5 border rounded-lg text-xs font-bold text-center"
                          />
                          <span className="text-[8px] text-slate-400 text-center mt-1">Goal: &lt; 30%</span>
                        </div>

                        <div className="flex flex-col gap-1 bg-white p-2 rounded-lg border">
                          <label className="text-[9px] uppercase font-bold text-slate-400">Refund Rate %:</label>
                          <input
                            type="number"
                            placeholder="e.g. 12"
                            value={coachingRefunds}
                            onChange={(e) => setCoachingRefunds(e.target.value)}
                            className="p-1.5 border rounded-lg text-xs font-bold text-center"
                          />
                          <span className="text-[8px] text-slate-400 text-center mt-1">Goal: &lt; 20%</span>
                        </div>
                      </div>

                      {/* Goal verification visual */}
                      <div className="p-3 bg-indigo-50/50 rounded-lg text-[11px] text-indigo-800 leading-relaxed font-semibold">
                        <p className="flex items-center gap-1.5 font-bold mb-1">
                          <i className="fas fa-info-circle text-indigo-500" /> Threshold Checks:
                        </p>
                        <p>
                          Saves Goal Status:{" "}
                          {coachingSaves ? (Number(coachingSaves) >= 40 ? "🟢 Submissions healthy" : "🔴 Substructures below threshold") : "⚪ Not Provided"}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-slate-50 p-4 rounded-xl border text-xs text-slate-500 leading-relaxed space-y-2">
                      <p className="font-bold text-slate-700">Generic Quality Metrics Review:</p>
                      <p>
                        Client Experience and General Data Entry tasks are evaluated based on accurate logging and supervisor reviews of specific ticket cases. Ensure comments below specify any quality errors.
                      </p>
                    </div>
                  )}

                  {/* Attachment Google Doc Flag */}
                  <div className="bg-indigo-50/40 p-4 rounded-xl border border-indigo-100 flex items-start gap-3 select-none cursor-pointer">
                    <input
                      type="checkbox"
                      id="coachingIncludeDocCheck"
                      checked={coachingIncludeDoc}
                      onChange={(e) => setCoachingIncludeDoc(e.target.checked)}
                      className="rounded cursor-pointer mt-0.5 h-4 w-4 text-indigo-650"
                    />
                    <label htmlFor="coachingIncludeDocCheck" className="text-xs cursor-pointer">
                      <strong className="text-indigo-900 block font-bold">Auto-Generate & Attach Shared Google Doc</strong>
                      <span className="text-[10px] text-indigo-600/80 block mt-0.5">
                        Creates an editable meeting report document in your Team Drive and appends access links to this follow-up notice automatically.
                      </span>
                    </label>
                  </div>

                  {/* Digital Signature Panel for Coaching */}
                  <div className="flex flex-col gap-2 border border-dashed border-slate-300 dark:border-slate-800 p-4 rounded-xl bg-slate-50 dark:bg-slate-950/40">
                    <label className="text-[10px] font-bold text-slate-450 uppercase flex items-center gap-1.5">
                      <i className="fas fa-file-signature text-indigo-500" /> Embedded Image Signature (Appends below your supervisor name):
                    </label>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={async e => {
                        if (e.target.files && e.target.files.length > 0) {
                          const file = e.target.files[0];
                          const reader = new FileReader();
                          reader.onloadend = () => {
                            setSignatureBase64(reader.result as string);
                          };
                          reader.readAsDataURL(file);
                        }
                      }}
                      className="w-full text-[10px] block font-bold file:mr-2 file:py-1 file:px-2 file:rounded file:border file:text-[9px] file:font-semibold"
                    />
                    {signatureBase64 ? (
                      <div className="mt-1 text-center p-2 bg-white dark:bg-slate-900 rounded border flex flex-col items-center gap-1.5 shadow-inner">
                        <img src={signatureBase64} className="h-10 object-contain" alt="Current Signature" />
                        <button type="button" onClick={() => setSignatureBase64(null)} className="text-[9px] font-extrabold text-red-650 hover:underline">Clear Signature Image</button>
                      </div>
                    ) : (
                      <span className="text-[9px] text-slate-400 italic">No image signature loaded. Upload to display below name.</span>
                    )}
                    <label className="flex items-center gap-1.5 cursor-pointer text-[10px] font-bold select-none text-slate-500 mt-1">
                      <input
                        type="checkbox"
                        checked={saveSignatureCheck}
                        onChange={e => setSaveSignatureCheck(e.target.checked)}
                        className="rounded"
                      />
                      <span>Autosave signature to Whitelist profile block</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* Commentary Textarea */}
              <div className="flex flex-col gap-1 pt-2">
                <label className="text-[10px] uppercase font-bold text-slate-400">Coaching Session Commentary / Action Plan Directives *:</label>
                <textarea
                  required
                  rows={6}
                  value={coachingNotes}
                  onChange={(e) => setCoachingNotes(e.target.value)}
                  placeholder="Enter specific areas of improvement, what parts of the recordings were analyzed, supervisor suggestions, and representative commitments discussed during the sync..."
                  className="p-3 border rounded-xl text-xs dark:bg-slate-950 font-mono font-bold leading-relaxed shadow-inner"
                />
              </div>

              {/* Action Buttons */}
              <div className="border-t pt-4 flex flex-col md:flex-row md:justify-between items-center gap-3">
                <div className="w-full md:w-auto flex flex-col sm:flex-row gap-2">
                  <button
                    type="button"
                    onClick={handlePreCoachingNoticePreview}
                    disabled={loading}
                    className="py-2.5 px-4 border border-indigo-300 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 text-xs font-bold uppercase rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <i className="fas fa-eye text-indigo-500" /> Preview Notice
                  </button>
                  <button
                    type="button"
                    onClick={handleSendPreCoachingNotice}
                    disabled={loading}
                    className="py-2.5 px-5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs uppercase rounded-xl transition-all shadow-md flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <i className="fas fa-bell mr-1" /> Send Pre-Coaching Notice
                  </button>
                </div>

                <div className="w-full md:w-auto flex flex-col md:flex-row gap-3">
                  <button
                    type="button"
                    onClick={handleCoachingEmailPreview}
                    disabled={loading}
                    className="py-2.5 px-6 border border-amber-500/30 text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/20 text-xs font-bold uppercase rounded-xl transition-all flex items-center justify-center gap-1.5"
                  >
                    <i className="fas fa-eye" />
                    <span>Preview Email</span>
                  </button>

                  <button
                    onClick={() => handleSubmitSimpleTrackCoaching(true)}
                    disabled={loading}
                    className="py-2.5 px-6 bg-slate-100 hover:bg-slate-205 text-slate-800 text-xs font-bold uppercase rounded-xl transition-all"
                  >
                    📝 Create Gmail Draft Only
                  </button>

                  <button
                    onClick={() => handleSubmitSimpleTrackCoaching(false)}
                    disabled={loading}
                    className="py-2.5 px-8 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black uppercase rounded-xl shadow-lg flex items-center justify-center gap-2"
                  >
                    {loading ? (
                      <div className="animate-spin inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                    ) : (
                      <>
                        <i className="fas fa-paper-plane" />
                        <span>Submit & Send Final Follow-Up</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: WORKFLOW COMPLETION STATS */}
          {coachingStep === "sent" && (
            <div className="bg-white dark:bg-slate-910 p-10 text-center rounded-2xl border border-dashed border-slate-300 max-w-xl mx-auto space-y-6 animate-fadeIn">
              <div className="inline-flex items-center justify-center bg-emerald-100 text-emerald-800 p-4 rounded-full h-16 w-16 shadow-inner mx-auto mb-2">
                <i className="fas fa-check-double text-2xl" />
              </div>

              <div className="space-y-1.5">
                <h4 className="text-lg font-black text-slate-800 font-sans tracking-tight">
                  QC Coaching Session successfully logged!
                </h4>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Gmail notification has been dispatched to {getCoachingSelectedRep()?.name} with all details, and logs synced immediately inside your central registers.
                </p>
              </div>

              {coachingDocUrl && (
                <div className="bg-indigo-50 border border-indigo-200 p-4 rounded-xl text-left text-xs text-indigo-900 space-y-2">
                  <span className="font-bold flex items-center gap-1"><i className="fas fa-folder-open text-indigo-500" /> Active shared workbook doc:</span>
                  <p className="text-[10px] text-slate-500 font-medium">This document contains all evaluation verbatims, metrics targets, and comments. Permissions are set dynamically so anyone with this shared link can view.</p>
                  <a
                    href={coachingDocUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-bold text-indigo-700 hover:underline border-b border-indigo-600 pb-0.5"
                  >
                    📂 Click here to open generated Google Document Report <i className="fas fa-external-link-alt text-[9px]" />
                  </a>
                </div>
              )}

              <button
                onClick={() => {
                  setCoachingStep("search");
                  setCoachingFeedbacks([]);
                }}
                className="w-full py-3 bg-slate-900 hover:bg-slate-800 text-white hover:scale-101 active:scale-99 transition-all text-xs font-bold uppercase rounded-xl tracking-wider cursor-pointer"
              >
                Launch New Coaching Session
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB 6: REPRESENTATIVES PROFILE DATABASE REGISTER */}
      {activeTab === "manageReps" && (
        <div className="space-y-6 animate-fadeIn">
          {/* Add Form */}
          <form onSubmit={handleAddNewRep} className="bg-white dark:bg-slate-910 p-5 rounded-2xl border border-slate-200 grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
            <div className="flex flex-col gap-1">
              <label className="text-[10px] uppercase font-bold text-slate-400">Rep Name *:</label>
              <input type="text" required value={newRepName} onChange={e => setNewRepName(e.target.value)} className="p-2 border rounded-xl text-xs dark:bg-slate-950 font-bold" />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[10px] uppercase font-bold text-slate-400">Personal Email:</label>
              <input type="email" value={newRepEmail} onChange={e => setNewRepEmail(e.target.value)} className="p-2 border rounded-xl text-xs dark:bg-slate-950" />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[10px] uppercase font-bold text-slate-400">Corporate Email:</label>
              <input type="email" value={newRepCorpEmail} onChange={e => setNewRepCorpEmail(e.target.value)} className="p-2 border rounded-xl text-xs dark:bg-slate-950" />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[10px] uppercase font-bold text-slate-400">Username ID:</label>
              <input type="text" value={newRepUsername} onChange={e => setNewRepUsername(e.target.value)} className="p-2 border rounded-xl text-xs dark:bg-slate-950" />
            </div>
            <div className="col-span-1 md:col-span-4 flex justify-end">
              <button type="submit" className="px-6 py-2.5 bg-green-600 hover:bg-green-700 text-white font-bold text-xs uppercase rounded-xl cursor-pointer">Register representative</button>
            </div>
          </form>

          {/* Directory Records Table */}
          <div className="bg-white dark:bg-slate-910 rounded-2xl border overflow-hidden shadow-sm">
            <div className="px-6 py-4 bg-slate-50 border-b flex justify-between items-center">
              <span className="font-bold text-slate-800">Representatives roster registers directory for {supervisorName}</span>
              <span className="text-xs bg-slate-200 text-slate-700 p-1 px-3 rounded-full font-bold">{reps.length} active profiles</span>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full text-xs text-left">
                <thead className="bg-slate-100 text-slate-700 uppercase font-black tracking-widest text-[9px]">
                  <tr>
                    <th className="p-3">Profile Name</th>
                    <th className="p-3">Personal Mail Address</th>
                    <th className="p-3">Corporate Mail Address</th>
                    <th className="p-3">System Username ID</th>
                    <th className="p-3 text-center">Manage Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y font-semibold text-slate-650">
                  {reps.map((r, i) => (
                    <tr key={i} className="hover:bg-slate-50">
                      <td className="p-3 font-bold text-slate-800">{r.name}</td>
                      <td className="p-3">{r.personalEmail || r.email || "-"}</td>
                      <td className="p-3 max-w-xs truncate">{r.corporateEmail || "-"}</td>
                      <td className="p-3">{r.username || "-"}</td>
                      <td className="p-3">
                        <div className="flex items-center justify-center gap-3">
                          <button onClick={() => setEditingRep(r)} className="text-blue-600 hover:underline">Edit</button>
                          <button onClick={() => handleDeleteRep(r)} className="text-red-500 hover:underline">Delete</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {reps.length === 0 && (
                    <tr><td colSpan={5} className="text-center py-8 text-slate-400">Roster directory database empty under your oversight portfolio. Keep added representatives inside sheets rules.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Edit popup modal */}
          {editingRep && (
            <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
              <form onSubmit={handleEditRepSave} className="bg-white rounded-2xl shadow-xl max-w-md w-full overflow-hidden">
                <div className="bg-slate-900 p-4 text-white font-bold flex justify-between items-center">
                  <span>Edit Representative profile</span>
                  <button type="button" onClick={() => setEditingRep(null)} className="text-white/80 hover:text-white hover:scale-110 active:scale-95 transition-all text-lg font-bold cursor-pointer inline-flex items-center justify-center p-1 rounded-full hover:bg-white/10" title="Close">✕</button>
                </div>
                <div className="p-6 space-y-4 text-xs text-left">
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] uppercase font-bold text-slate-405">Rep Name *:</label>
                    <input type="text" required value={editingRep.name} onChange={e => setEditingRep({ ...editingRep, name: e.target.value })} className="p-2 border rounded-xl" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] uppercase font-bold text-slate-405">Personal Email:</label>
                    <input type="email" value={editingRep.personalEmail || ""} onChange={e => setEditingRep({ ...editingRep, personalEmail: e.target.value, email: e.target.value })} className="p-2 border rounded-xl" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] uppercase font-bold text-slate-405">Corporate Email:</label>
                    <input type="email" value={editingRep.corporateEmail || ""} onChange={e => setEditingRep({ ...editingRep, corporateEmail: e.target.value })} className="p-2 border rounded-xl" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] uppercase font-bold text-slate-405">Username ID:</label>
                    <input type="text" value={editingRep.username || ""} onChange={e => setEditingRep({ ...editingRep, username: e.target.value })} className="p-2 border rounded-xl" />
                  </div>
                  <div className="flex gap-2 pt-2">
                    <button type="button" onClick={() => setEditingRep(null)} className="flex-1 py-2 border rounded-xl">Cancel</button>
                    <button type="submit" className="flex-1 py-2 bg-blue-600 text-white font-black rounded-xl">Save updates</button>
                  </div>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* TAB 7: WHIELISTS & CC EMAIL CONFIGURATIONS MANAGER */}
      {activeTab === "settings" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-fadeIn">
          {/* CC Emails config cards */}
          <div className="bg-white dark:bg-slate-910 p-5 rounded-2xl border space-y-4">
            <h4 className="text-sm font-bold border-b pb-2 text-slate-800 dark:text-slate-200 flex items-center justify-between">
              <span className="flex items-center gap-2">
                <i className="fas fa-envelope-open-text text-indigo-500" /> Managed CC Rules Whitelists
              </span>
            </h4>

            {/* Dropdown List in Setup for selecting CC category */}
            <div className="flex flex-col gap-1.5 bg-slate-50 dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
              <label className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400">
                Select CC Category Dropdown List to Add/Remove:
              </label>
              <select
                value={ccManagerType || ""}
                onChange={(e) => {
                  const val = e.target.value;
                  setCcManagerType(val ? (val as any) : null);
                }}
                className="p-2 border rounded-xl text-xs font-bold bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700 cursor-pointer focus:outline-none"
              >
                <option value="">-- Select CC Category --</option>
                <option value="coaching">Pre Coaching Notice CC List</option>
                <option value="disciplinary">Disciplinary Warning CC List</option>
                <option value="termination">Termination Templates CC List</option>
                <option value="deactivation">Credentials Deactivation CC List</option>
              </select>
            </div>

            <div className="flex flex-col gap-2">
              {[
                { type: "coaching", label: "Pre Coaching Notice CC List" },
                { type: "disciplinary", label: "Disciplinary Warning rules CC lists" },
                { type: "termination", label: "Termination templates rules CC lists" },
                { type: "deactivation", label: "Credentials deactivation notice rules CC lists" }
              ].map(item => (
                <button
                  key={item.type}
                  onClick={() => setCcManagerType(item.type as any)}
                  className="p-3.5 border rounded-xl text-left font-bold flex justify-between items-center bg-slate-50 hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-850 transition text-xs text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <i className="fas fa-at text-sky-500" /> {item.label}
                  </span>
                  <span className="text-[10px] bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 p-1 px-3 rounded-full font-bold">
                    {(ccLists[ccCcRefMappedHelper(item.type)] || []).length} Configured
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Reasons configs */}
          <div className="bg-white dark:bg-slate-910 p-5 rounded-2xl border space-y-3">
            <h4 className="text-sm font-bold border-b pb-2 text-purple-600"><i className="fas fa-list-alt" /> Termination Justification Reasons</h4>
            <p className="text-xs text-slate-400">Configure or extend core dismissal templates text aligned with regulatory limits rules.</p>
            <button onClick={() => setIsReasonManagerOpen(true)} className="w-full py-2.5 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl text-xs uppercase cursor-pointer">
              Launch reasons manager console
            </button>
          </div>

          {/* Popup settings CC Rule Email list manager modal */}
          {ccManagerType && (
            <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
              <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl max-w-lg w-full overflow-hidden border dark:border-slate-800">
                <div className="bg-indigo-650 p-4 text-white font-bold flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs uppercase tracking-wide">Category:</span>
                    <select
                      value={ccManagerType}
                      onChange={(e) => setCcManagerType(e.target.value as any)}
                      className="p-1.5 px-2.5 rounded-lg bg-indigo-800 text-white font-bold text-xs border border-indigo-400 focus:outline-none cursor-pointer"
                    >
                      <option value="coaching">Pre Coaching Notice CC List</option>
                      <option value="disciplinary">Disciplinary Warning CC List</option>
                      <option value="termination">Termination Templates CC List</option>
                      <option value="deactivation">Credentials Deactivation CC List</option>
                    </select>
                  </div>
                  <button type="button" onClick={() => setCcManagerType(null)} className="text-white/80 hover:text-white hover:scale-110 active:scale-95 transition-all text-lg font-bold cursor-pointer inline-flex items-center justify-center p-1 rounded-full hover:bg-white/10" title="Close">✕</button>
                </div>
                <div className="p-6 space-y-4 text-xs text-left">
                  <div className="flex gap-2.5 items-end bg-slate-50 dark:bg-slate-950 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                    <div className="flex-1 flex flex-col gap-1">
                      <label className="text-[9px] uppercase font-bold text-slate-500 dark:text-slate-400">Email Address *:</label>
                      <input type="email" required value={newCcEmailAddr} onChange={e => setNewCcEmailAddr(e.target.value)} className="p-2 border rounded-xl text-xs dark:bg-slate-900 border-slate-300 dark:border-slate-700 font-bold" placeholder="name@company.com" />
                    </div>
                    <div className="flex-1 flex flex-col gap-1">
                      <label className="text-[9px] uppercase font-bold text-slate-500 dark:text-slate-400">Description tag:</label>
                      <input type="text" value={newCcEmailName} onChange={e => setNewCcEmailName(e.target.value)} className="p-2 border rounded-xl text-xs dark:bg-slate-900 border-slate-300 dark:border-slate-700" placeholder="e.g. Ops Distro" />
                    </div>
                    <button onClick={handleAddNewCcEmail} className="py-2 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl transition cursor-pointer">Add</button>
                  </div>

                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden max-h-56 overflow-y-auto">
                    <table className="min-w-full text-xs text-left">
                      <thead className="bg-slate-100 dark:bg-slate-800 uppercase text-[9px] font-black tracking-widest text-slate-500 dark:text-slate-400">
                        <tr>
                          <th className="p-2.5">Email configured</th>
                          <th className="p-2.5">Category Tag</th>
                          <th className="p-2.5 text-center">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-semibold text-slate-700 dark:text-slate-300">
                        {(ccLists[ccCcRefMappedHelper(ccManagerType)] || []).map((c, i) => (
                          <tr key={i} className="hover:bg-slate-50 dark:hover:bg-slate-850">
                            <td className="p-2.5 font-bold">{c.email}</td>
                            <td className="p-2.5 text-slate-400">{c.name || "Default"}</td>
                            <td className="p-2.5 text-center">
                              <button onClick={() => handleDeleteCcEmail(c.email)} className="text-red-500 hover:text-red-700 font-bold hover:underline cursor-pointer">Remove</button>
                            </td>
                          </tr>
                        ))}
                        {(ccLists[ccCcRefMappedHelper(ccManagerType)] || []).length === 0 && (
                          <tr>
                            <td colSpan={3} className="p-4 text-center text-slate-400 italic">No CC emails configured for this rule yet.</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Dismissal Reason Manager Panel */}
          {isReasonManagerOpen && (
            <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
              <div className="bg-white rounded-2xl shadow-xl max-w-xl w-full overflow-hidden">
                <div className="bg-purple-750 bg-indigo-950 p-4 text-white font-bold flex justify-between items-center">
                  <span>Manage Termination scenarios Rules whitelist</span>
                  <button type="button" onClick={() => setIsReasonManagerOpen(false)} className="text-white/80 hover:text-white hover:scale-110 active:scale-95 transition-all text-lg font-bold cursor-pointer inline-flex items-center justify-center p-1 rounded-full hover:bg-white/10" title="Close">✕</button>
                </div>
                <div className="p-6 space-y-4 text-xs text-left">
                  <div className="bg-slate-50 p-4 rounded-xl border border-dashed grid grid-cols-1 gap-2.5">
                    <p className="text-[10px] font-bold text-slate-405 uppercase">Register new dismissal category reason:</p>
                    <div className="flex flex-col gap-1">
                      <label className="text-[9px] uppercase font-bold text-slate-400">Category name (Reason):</label>
                      <input type="text" value={newReasonName} onChange={e => setNewReasonName(e.target.value)} className="p-2 border rounded-xl" placeholder="e.g. Failure to comply with security rules" />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-[9px] uppercase font-bold text-slate-400">Legal templates text memo:</label>
                      <textarea rows={2} value={newReasonTemplate} onChange={e => setNewReasonTemplate(e.target.value)} className="p-2 border rounded-xl font-mono text-[10px]" placeholder="This decision was prompted after extensive QA analysis of compliance infractions..." />
                    </div>
                    <button onClick={handleAddReason} className="py-2 bg-purple-700 text-white font-bold uppercase rounded-lg">Register Justification Reason</button>
                  </div>

                  <div className="border rounded-xl overflow-hidden max-h-56 overflow-y-auto">
                    <table className="min-w-full text-xs text-left">
                      <thead className="bg-slate-100 text-[10px] uppercase font-bold text-slate-505">
                        <tr>
                          <th className="p-2">Reason Name</th>
                          <th className="p-2">Template Memo Details</th>
                          <th className="p-2 text-center">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y font-semibold">
                        {terminationReasons.map((t, i) => (
                          <tr key={i}>
                            <td className="p-2 font-bold">{t.reason}</td>
                            <td className="p-2 text-slate-405 truncate max-w-xs" title={t.template}>{t.template}</td>
                            <td className="p-2 text-center">
                              <button onClick={() => handleDeleteReason(t.reason)} className="text-red-500 font-bold hover:underline">Remove</button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SYSTEM OWNER & SUPERVISOR QC SHEET CONFIGURATION MANAGER */}
          <div className="bg-white dark:bg-slate-910 p-5 rounded-2xl border space-y-4 md:col-span-2 shadow-sm">
            <div className="border-b pb-2 flex flex-col md:flex-row md:items-center justify-between gap-2">
              <div className="space-y-0.5">
                <h4 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                  <i className="fas fa-file-excel text-green-600" /> Coaching QC Spreadsheet ID Registry Configs
                </h4>
                <p className="text-xs text-slate-400">
                  Manage the official Google Sheets sources mapped per supervisor and department channels.
                </p>
              </div>
              
              <span className="bg-green-150 text-green-800 text-[10px] font-bold px-2.5 py-1 rounded-full border border-green-200">
                Active Configurations: {coachingConfigs.length} Sheet Channels Mapped
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Settings Input Form */}
              <div className="lg:col-span-1 space-y-3 p-4 bg-slate-50 dark:bg-slate-900 rounded-xl border border-dashed text-xs">
                <p className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">Add / Update spreadsheet map:</p>
                
                {/* Check if system owner (Sam) - otherwise lock to supervisor email */}
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] uppercase font-bold text-slate-400">Target Supervisor Email:</label>
                  {(supervisorEmail.toLowerCase().includes("samuel") || supervisorEmail.toLowerCase().includes("sam") || supervisorName.toLowerCase().includes("sam")) ? (
                    <select
                      value={selectedConfigSupEmail}
                      onChange={e => setSelectedConfigSupEmail(e.target.value)}
                      className="p-2 border rounded-xl text-xs dark:bg-slate-950 font-bold"
                    >
                      <option value="">-- Choose Supervisor --</option>
                      {supervisorsDetailed.map((s, idx) => (
                        <option key={idx} value={s.email}>{s.name} ({s.email})</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      disabled
                      value={selectedConfigSupEmail || supervisorEmail}
                      className="p-2 border rounded-xl text-xs bg-slate-100 text-slate-500 font-bold"
                    />
                  )}
                  <span className="text-[9px] text-slate-405 mt-0.5">
                    {(supervisorEmail.toLowerCase().includes("samuel") || supervisorEmail.toLowerCase().includes("sam") || supervisorName.toLowerCase().includes("sam")) ? "⭐ System Owner Privileges Enabled: Manage any supervisor" : "Locked: Manage your own Spreadsheet mappings"}
                  </span>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[10px] uppercase font-bold text-slate-400">Department Channel:</label>
                  <select
                    value={settingsQCDept}
                    onChange={e => setSettingsQCDept(e.target.value as any)}
                    className="p-2 border rounded-xl text-xs dark:bg-slate-950 font-bold"
                  >
                    <option value="Customer Retention font-bold">Customer Retention</option>
                    <option value="Client Experience">Client Experience (CX)</option>
                    <option value="Data Entry">Data Entry (DE)</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[10px] uppercase font-bold text-slate-400 font-bold">Google Spreadsheet ID *:</label>
                  <input
                    type="text"
                    required
                    value={settingsQCSheetID}
                    onChange={e => setSettingsQCSheetID(e.target.value)}
                    placeholder="e.g. 1aBCDeFGhIjkLMNoPqRStUVwXyZ"
                    className="p-2 border rounded-xl text-xs dark:bg-slate-950 font-mono font-bold"
                  />
                  <span className="text-[8px] text-slate-400">Can be extracted from the Google Sheet URL path.</span>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[10px] uppercase font-bold text-slate-450 font-semibold">Worksheet Tab Location Name (optional):</label>
                  <input
                    type="text"
                    value={settingsQCSheetName}
                    onChange={e => setSettingsQCSheetName(e.target.value)}
                    placeholder="e.g. QC evaluations, Sheet1, etc."
                    className="p-2 border rounded-xl text-xs dark:bg-slate-950 font-bold"
                  />
                  <span className="text-[8px] text-slate-400">Defaults to Department Name if blank.</span>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2">
                  <button
                    onClick={handleTestQCConfig}
                    className="p-2 bg-slate-200 hover:bg-slate-305 rounded-lg text-[10px] font-bold text-slate-700 cursor-pointer"
                  >
                    🧪 Test Access
                  </button>
                  <button
                    onClick={handleSaveQCConfig}
                    className="p-2 bg-green-600 hover:bg-green-700 text-white rounded-lg text-[10px] font-bold text-center cursor-pointer"
                  >
                    💾 Save Registry
                  </button>
                </div>
              </div>

              {/* Mapped Channels Table */}
              <div className="lg:col-span-2 space-y-2 text-xs">
                <p className="font-bold text-slate-750 uppercase tracking-wider text-[10px]">Registered supervisor mappings:</p>
                <div className="border rounded-xl bg-white dark:bg-slate-900 overflow-hidden max-h-[340px] overflow-y-auto shadow-inner">
                  <table className="min-w-full text-left text-xs bg-white dark:bg-slate-900">
                    <thead className="bg-slate-100 dark:bg-slate-800 uppercase text-[9px] font-bold text-slate-600">
                      <tr>
                        <th className="p-2.5">Supervisor Email</th>
                        <th className="p-2.5">Channel Dept</th>
                        <th className="p-2.5">Spreadsheet ID Source Mapping</th>
                        <th className="p-2.5">Sheet Tab Name</th>
                        <th className="p-2.5 text-center">Status</th>
                        <th className="p-2.5 text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y font-semibold text-slate-705 dark:divide-slate-850">
                      {coachingConfigs.length > 0 ? (
                        coachingConfigs.map((cfg, idx) => (
                          <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800">
                            <td className="p-2.5 font-bold">{cfg.supervisorEmail}</td>
                            <td className="p-2.5 font-bold">{cfg.department}</td>
                            <td className="p-2.5 font-mono text-[10px] max-w-[150px] truncate" title={cfg.sheetId}>
                              {cfg.sheetId}
                            </td>
                            <td className="p-2.5">{cfg.sheetName}</td>
                            <td className="p-2.5 text-center">
                              <span className="inline-block px-2 py-0.5 bg-green-100 text-green-800 text-[9px] font-bold rounded-lg border border-green-200">
                                Active
                              </span>
                            </td>
                            <td className="p-2.5 text-center space-x-1.5 whitespace-nowrap">
                              <button
                                onClick={() => handleEditQCConfig(cfg)}
                                className="px-2 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-400 rounded text-[10px] font-bold cursor-pointer inline-flex items-center gap-1"
                                title="Edit mapping"
                              >
                                <i className="fas fa-edit text-[9px]" /> Edit
                              </button>
                              <button
                                onClick={() => handleDeleteQCConfig(cfg.supervisorEmail, cfg.department)}
                                className="px-2 py-1 bg-red-50 hover:bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-405 rounded text-[10px] font-bold cursor-pointer inline-flex items-center gap-1"
                                title="Delete mapping"
                              >
                                <i className="fas fa-trash-alt text-[9px]" /> Delete
                              </button>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={6} className="p-6 text-center text-slate-400">
                            No active QC spreadsheet coordinates mapped yet. Map the first channel above.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 8: MAIL AUDIT HISTORY LEDGER */}
      {activeTab === "history" && (
        <div className="space-y-6 animate-fadeIn">
          {/* Export and Header Area */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white dark:bg-slate-950 p-4 border rounded-2xl no-print">
            <div>
              <h4 className="text-sm font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-2">
                <i className="fas fa-history text-indigo-600" /> Disciplinary & Mail logs Directory
              </h4>
              <p className="text-[10px] text-slate-405 leading-normal mt-0.5">Filter on-the-fly and download official ledger reports instantly below.</p>
            </div>
            <div className="flex items-center gap-2.5 w-full sm:w-auto">
              <button
                onClick={exportToExcel}
                className="flex-1 sm:flex-none py-2 px-4 bg-emerald-600 hover:bg-emerald-700 active:scale-98 transition-all text-white font-black text-xs uppercase tracking-wider rounded-xl shadow-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <i className="fas fa-file-excel" /> Export to Excel
              </button>
              <button
                onClick={exportToPDF}
                className="flex-1 sm:flex-none py-2 px-4 bg-indigo-600 hover:bg-indigo-700 active:scale-98 transition-all text-white font-black text-xs uppercase tracking-wider rounded-xl shadow-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <i className="fas fa-file-pdf" /> Export to PDF
              </button>
            </div>
          </div>

          {/* Sheet Selector Tabs */}
          <div className="flex flex-wrap gap-2 pb-2 border-b dark:border-slate-800 no-print">
            {[
              { id: "Disciplinary Log", label: "Disciplinary Log", icon: "fa-gavel", color: "hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 text-red-650" },
              { id: "IT Ticket Log", label: "IT Ticket Log", icon: "fa-ticket-alt", color: "hover:bg-amber-50 hover:text-amber-700 dark:hover:bg-amber-950/40 text-amber-650" },
              { id: "Payslip Log", label: "Payslip Log", icon: "fa-receipt", color: "hover:bg-emerald-50 hover:text-emerald-700 dark:hover:bg-emerald-950/40 text-emerald-650" },
              { id: "Coaching Log", label: "Coaching Log", icon: "fa-user-graduate", color: "hover:bg-purple-50 hover:text-purple-700 dark:hover:bg-purple-950/40 text-purple-650" },
              { id: "Termination Log", label: "Termination Log", icon: "fa-user-times", color: "hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40 text-rose-650" }
            ].map(tab => {
              const isActive = historyFilters.logSheet === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    setHistoryPage(1);
                    setHistoryFilters(prev => ({ 
                      ...prev, 
                      logSheet: tab.id, 
                      supervisor: "all", 
                      repName: "all", 
                      emailType: "all" 
                    }));
                  }}
                  className={`py-2 px-4 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer border ${
                    isActive
                      ? "bg-slate-900 border-slate-900 text-white dark:bg-slate-100 dark:border-slate-100 dark:text-slate-950 shadow-md"
                      : `bg-white border-slate-200 dark:bg-slate-915 dark:border-slate-800 text-slate-600 ${tab.color}`
                  }`}
                >
                  <i className={`fas ${tab.icon}`} /> {tab.label}
                </button>
              );
            })}
          </div>

          <div id="print-section" className="space-y-6">
            {/* History count panels stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="p-4 bg-blue-50 dark:bg-slate-905 border rounded-xl shadow-xs">
                <span className="text-[10px] uppercase text-slate-405 font-bold">Total audit logs</span>
                <strong className="text-2xl font-black block text-blue-900 dark:text-blue-400 mt-1">{calculatedStats.total}</strong>
              </div>
              <div className="p-4 bg-red-50 dark:bg-slate-905 border rounded-xl shadow-xs">
                <span className="text-[10px] uppercase text-slate-405 font-bold">Warnings File</span>
                <strong className="text-2xl font-black block text-red-900 dark:text-red-400 mt-1">{calculatedStats.warnings}</strong>
              </div>
              <div className="p-4 bg-gray-105 border rounded-xl dark:bg-slate-905 shadow-xs">
                <span className="text-[10px] uppercase text-slate-455 font-bold">Dismissals Letters</span>
                <strong className="text-2xl font-black block text-slate-800 dark:text-slate-300 mt-1">{calculatedStats.dismissals}</strong>
              </div>
              <div className="p-4 bg-indigo-50 border rounded-xl dark:bg-slate-905 shadow-xs">
                <span className="text-[10px] uppercase text-indigo-505 font-bold">Memos Bulletins</span>
                <strong className="text-2xl font-black block text-indigo-905 dark:text-indigo-400 mt-1">{calculatedStats.memos}</strong>
              </div>
            </div>

            {/* Interactive Filters Grid */}
            <div className="bg-slate-50 dark:bg-slate-950 p-4 border rounded-2xl grid grid-cols-1 md:grid-cols-3 gap-3 text-xs no-print">
              <div className="flex flex-col gap-1">
                <label className="text-[10px] uppercase font-bold text-slate-400">Search text Query:</label>
                <input type="text" value={historyFilters.search} onChange={e => setHistoryFilters({ ...historyFilters, search: e.target.value })} placeholder="Rep Name, Email, keywords..." className="p-2 border rounded-xl" />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[10px] uppercase font-bold text-slate-400">Filter Supervisor Oversight:</label>
                <select value={historyFilters.supervisor} onChange={e => setHistoryFilters({ ...historyFilters, supervisor: e.target.value })} className="p-2 border rounded-xl font-bold">
                  <option value="all">All Supervisors whitelists</option>
                  {historyFilterOptions.supervisors.map(s => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[10px] uppercase font-bold text-slate-400 font-sans">Filter Category Type:</label>
                <select value={historyFilters.emailType} onChange={e => setHistoryFilters({ ...historyFilters, emailType: e.target.value })} className="p-2 border rounded-xl font-bold">
                  <option value="all">All categories types</option>
                  {historyFilterOptions.emailTypes.map(t => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Logs Table */}
            <div className="bg-white dark:bg-slate-910 border rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="min-w-full text-xs text-left font-sans">
                  <thead className="bg-slate-100 text-slate-700 uppercase tracking-widest text-[9px] font-black border-b">
                    <tr>
                      {historyHeaders.map((header, idx) => (
                        <th key={idx} className="p-3">{header}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y font-semibold text-slate-650">
                    {paginatedHistory().map((item, idx) => (
                      <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800 border-b cursor-pointer transition-colors" onClick={() => setSelectedHistoryItem(item)}>
                        {historyHeaders.map((header, colIdx) => {
                          const cellVal = item.rawRow && item.rawRow[colIdx] !== undefined ? String(item.rawRow[colIdx]).trim() : "";
                          const lowerHeader = header.toLowerCase().trim();

                          if (["timestamp", "date & time", "date", "time", "date/time", "log date"].includes(lowerHeader)) {
                            let displayTime = cellVal || "N/A";
                            if (cellVal) {
                              try {
                                const parsed = new Date(cellVal);
                                if (!isNaN(parsed.getTime())) {
                                  displayTime = parsed.toLocaleString();
                                }
                              } catch {}
                            }
                            return (
                              <td key={colIdx} className="p-3 text-[10px] text-slate-405 font-mono">
                                {displayTime}
                              </td>
                            );
                          }

                          if (["warning type", "type", "email type", "log type", "ticket type", "coaching topic"].includes(lowerHeader)) {
                            const valStr = cellVal || "N/A";
                            const isWrite = valStr.includes("Written") || valStr.includes("Disciplinary") || valStr.includes("Warning");
                            const isTerm = valStr.includes("Termination") || valStr.includes("Dismiss") || valStr.includes("Discharge");
                            return (
                              <td key={colIdx} className="p-3">
                                <span className={`inline-block px-2 py-0.5 rounded-full text-[9px] font-bold ${
                                  isWrite 
                                    ? "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-400" 
                                    : isTerm 
                                      ? "bg-slate-900 text-white dark:bg-slate-800" 
                                      : "bg-blue-50 text-blue-800 dark:bg-blue-950/40 dark:text-blue-400"
                                }`}>
                                  {valStr}
                                </span>
                              </td>
                            );
                          }

                          if (["has attachment", "attachments", "attachment"].includes(lowerHeader)) {
                            const hasAtt = cellVal.toLowerCase() === "yes";
                            return (
                              <td key={colIdx} className="p-3 text-center">
                                <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  hasAtt 
                                    ? "bg-green-100 text-green-800 dark:bg-green-950/40 dark:text-green-300" 
                                    : "bg-slate-100 text-slate-500"
                                }`}>
                                  {cellVal || "No"}
                                </span>
                              </td>
                            );
                          }

                          if (["employee name", "rep name", "representative", "employee", "name", "requestor name", "requester name"].includes(lowerHeader)) {
                            return (
                              <td key={colIdx} className="p-3">
                                <span className="font-bold block text-slate-900 dark:text-slate-100">{cellVal || "N/A"}</span>
                              </td>
                            );
                          }

                          return (
                            <td key={colIdx} className="p-3 truncate max-w-xs text-slate-705" title={cellVal}>
                              {cellVal || "N/A"}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                    {historyItems.length === 0 && (
                      <tr><td colSpan={historyHeaders.length || 9} className="text-center py-12 text-slate-400 font-bold">No entries match requested filters.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {historyItems.length > historyPageSize && (
                <div className="flex justify-between items-center p-3 bg-slate-50 border-t no-print">
                  <button disabled={historyPage === 1} onClick={() => setHistoryPage(p => p - 1)} className="px-3 py-1 bg-white hover:bg-slate-100 rounded-lg border text-[11px] font-bold disabled:opacity-50">Previous</button>
                  <span className="text-[10px] font-bold text-slate-500">Page {historyPage} of {Math.ceil(historyItems.length / historyPageSize)}</span>
                  <button disabled={historyPage >= Math.ceil(historyItems.length / historyPageSize)} onClick={() => setHistoryPage(p => p + 1)} className="px-3 py-1 bg-white hover:bg-slate-100 rounded-lg border text-[11px] font-bold disabled:opacity-50 font-sans">Next</button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL EMAIL PREVIEW WINDOW */}
      {previewModalPayload && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-[9999] p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full h-[85vh] flex flex-col overflow-hidden animate-fadeIn">
            <div className="bg-slate-900 text-white p-4 font-bold flex justify-between items-center">
              <span>{previewModalPayload.title}</span>
              <button type="button" onClick={() => setPreviewModalPayload(null)} className="text-white/80 hover:text-white hover:scale-110 active:scale-95 transition-all text-lg font-bold cursor-pointer inline-flex items-center justify-center p-1 rounded-full hover:bg-white/10" title="Close">✕</button>
            </div>
            <div className="flex-1 overflow-y-auto bg-slate-100 p-6">
              <div className="bg-white rounded-xl shadow border overflow-hidden min-h-[400px]">
                <iframe
                  title="Mails Audits Layout Previews Frame"
                  srcDoc={previewModalPayload.html}
                  className="w-full h-[500px] border-0"
                />
              </div>
            </div>
            <div className="bg-slate-50 p-4 border-t flex justify-end gap-2.5">
              <button onClick={() => setPreviewModalPayload(null)} className="py-2 px-5 border rounded-xl text-xs font-bold font-sans">Discard</button>
              <button onClick={previewModalPayload.onConfirm} className="py-2 px-6 bg-red-650 hover:bg-red-700 text-white font-black text-xs uppercase rounded-xl">Confirm & Dispatch</button>
            </div>
          </div>
        </div>
      )}

      {/* HISTORY ITEM DETAILS MODAL */}
      {selectedHistoryItem && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-[9999] p-4 animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl max-w-xl w-full overflow-hidden border dark:border-slate-800">
            <div className="bg-slate-900 text-white p-4 font-bold flex justify-between items-center">
              <span className="flex items-center gap-2"><i className="fas fa-file-invoice text-indigo-400"></i> Audit History Log Details</span>
              <button type="button" onClick={() => setSelectedHistoryItem(null)} className="text-white/80 hover:text-white hover:scale-110 active:scale-95 transition-all text-lg font-bold cursor-pointer inline-flex items-center justify-center p-1 rounded-full hover:bg-white/10" title="Close">✕</button>
            </div>
            
            <div className="p-6 space-y-4 text-xs overflow-y-auto max-h-[70vh]">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(historyHeaders.length > 0 ? historyHeaders : [
                  "Timestamp",
                  "Supervisor",
                  "Employee Name",
                  "Warning Type",
                  "Offenses",
                  "Manager",
                  "Sent To",
                  "CC",
                  "Has Attachment"
                ]).map((header, colIdx) => {
                  const cellVal = selectedHistoryItem.rawRow && selectedHistoryItem.rawRow[colIdx] !== undefined 
                    ? String(selectedHistoryItem.rawRow[colIdx]).trim() 
                    : "";
                  
                  let finalVal = cellVal;
                  if (!selectedHistoryItem.rawRow || selectedHistoryItem.rawRow.length === 0) {
                    const lowerHeader = header.toLowerCase().trim();
                    if (lowerHeader.includes("timestamp") || lowerHeader.includes("date")) {
                      finalVal = selectedHistoryItem.timestamp ? new Date(selectedHistoryItem.timestamp).toLocaleString() : "N/A";
                    } else if (lowerHeader.includes("supervisor")) {
                      finalVal = selectedHistoryItem.supervisor || "N/A";
                    } else if (lowerHeader.includes("employee") || lowerHeader.includes("rep") || lowerHeader.includes("requester")) {
                      finalVal = selectedHistoryItem.repName || "N/A";
                    } else if (lowerHeader.includes("type") || lowerHeader.includes("warning") || lowerHeader.includes("topic")) {
                      finalVal = selectedHistoryItem.emailType || selectedHistoryItem.warningType || "N/A";
                    } else if (lowerHeader.includes("sent to") || lowerHeader.includes("email") || lowerHeader.includes("to")) {
                      finalVal = selectedHistoryItem.sentTo || selectedHistoryItem.repEmail || "N/A";
                    } else if (lowerHeader.includes("cc")) {
                      finalVal = selectedHistoryItem.cc || "N/A";
                    } else if (lowerHeader.includes("attachment")) {
                      finalVal = selectedHistoryItem.hasAttachment || "No";
                    } else if (lowerHeader.includes("manager")) {
                      finalVal = selectedHistoryItem.manager || "N/A";
                    } else {
                      finalVal = selectedHistoryItem.subject || selectedHistoryItem.offenses || selectedHistoryItem.details || "N/A";
                    }
                  }

                  const isLongField = header.toLowerCase().includes("offenses") || 
                                     header.toLowerCase().includes("details") || 
                                     header.toLowerCase().includes("reason") ||
                                     header.toLowerCase().includes("message") || 
                                     finalVal.length > 55;

                  return (
                    <div key={header} className={`space-y-1 ${isLongField ? "col-span-1 md:col-span-2" : ""}`}>
                      <span className="text-[10px] uppercase font-black text-slate-400 tracking-wider font-mono">{header}</span>
                      <div className={`p-2.5 bg-slate-50 dark:bg-slate-950 rounded-xl border dark:border-slate-800 text-slate-800 dark:text-slate-200 font-bold ${
                        isLongField ? "whitespace-pre-wrap leading-relaxed max-h-48 overflow-y-auto" : "truncate"
                      }`}>
                        {finalVal || <span className="text-slate-350 italic font-mono text-[10px]">empty</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-slate-50 dark:bg-slate-950 p-4 border-t dark:border-slate-800 flex justify-end">
              <button onClick={() => setSelectedHistoryItem(null)} className="py-2 px-6 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-xl text-xs uppercase cursor-pointer transition-all">Close</button>
            </div>
          </div>
        </div>
      )}

      {/* DETAILED FEEDBACK DIALOGUE BOX & INTEGRATED MP3 PLAYER MODEL */}
      {detailedFeedbackItem && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="bg-slate-900 text-white p-5 flex items-center justify-between border-b border-slate-850">
              <div className="space-y-0.5">
                <span className="p-1 px-2.5 bg-indigo-600 text-white rounded text-[8px] font-black uppercase tracking-wider">
                  Evaluation Record # {detailedFeedbackItem.leadId || "N/A"}
                </span>
                <h4 className="text-sm font-black font-sans leading-none text-slate-100">
                  Detailed QC Feedback & Coach Insight
                </h4>
              </div>
              
              <button
                onClick={() => setDetailedFeedbackItem(null)}
                className="p-1.5 text-slate-400 hover:text-white transition-all text-xs border border-slate-800 hover:border-slate-700 bg-slate-950 rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Modal Body Scroll Area */}
            <div className="p-6 overflow-y-auto space-y-6">
              {/* Main parameters details grid */}
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4 bg-slate-50 dark:bg-slate-950 p-4 rounded-2xl border border-slate-100 dark:border-slate-800">
                <div className="space-y-0.5">
                  <p className="text-[9px] uppercase font-bold text-slate-400">Date Checked</p>
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-200">{detailedFeedbackItem.date || "N/A"}</p>
                </div>
                <div className="space-y-0.5">
                  <p className="text-[9px] uppercase font-bold text-slate-400">Representative</p>
                  <p className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                    {getCoachingSelectedRep()?.name || "Representative"}
                  </p>
                </div>
                {detailedFeedbackItem.tabName && (
                  <div className="space-y-0.5">
                    <p className="text-[9px] uppercase font-bold text-slate-400">Sheet Resource</p>
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      📝 {detailedFeedbackItem.tabName}
                    </p>
                  </div>
                )}
                {detailedFeedbackItem.evaluator && (
                  <div className="space-y-0.5">
                    <p className="text-[9px] uppercase font-bold text-slate-400">QA Lead Evaluator</p>
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-200">{detailedFeedbackItem.evaluator}</p>
                  </div>
                )}
                {detailedFeedbackItem.score && (
                  <div className="space-y-0.5">
                    <p className="text-[9px] uppercase font-bold text-slate-400">Performance Score</p>
                    <span className={`p-0.5 px-2 rounded font-black text-[10px] inline-block ${String(detailedFeedbackItem.score).includes("Fail") || detailedFeedbackItem.autofail === "Yes" ? "bg-red-100 text-red-850" : "bg-emerald-100 text-emerald-850"}`}>
                      {detailedFeedbackItem.score}
                    </span>
                  </div>
                )}
                <div className="space-y-0.5">
                  <p className="text-[9px] uppercase font-bold text-slate-400">Agent Order Outcome (AOO)</p>
                  <span className="p-0.5 px-2 bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-400 rounded font-black text-[10px] inline-block">
                    {detailedFeedbackItem.aoo || "N/A"}
                  </span>
                </div>
                {detailedFeedbackItem.leadId && (
                  <div className="space-y-0.5">
                    <p className="text-[9px] uppercase font-bold text-slate-400">Customer Lead ID</p>
                    <p className="text-xs font-mono font-bold text-slate-700 dark:text-slate-350">{detailedFeedbackItem.leadId}</p>
                  </div>
                )}
                {detailedFeedbackItem.phoneNumber && (
                  <div className="space-y-0.5">
                    <p className="text-[9px] uppercase font-bold text-slate-400">Phone Number</p>
                    <p className="text-xs font-bold text-slate-700 dark:text-slate-300">{detailedFeedbackItem.phoneNumber}</p>
                  </div>
                )}
                {detailedFeedbackItem.disposition && (
                  <div className="space-y-0.5">
                    <p className="text-[9px] uppercase font-bold text-slate-400">Reported Disposition</p>
                    <p className="text-xs font-bold text-slate-755 dark:text-slate-300">{detailedFeedbackItem.disposition}</p>
                  </div>
                )}
                {detailedFeedbackItem.callType && (
                  <div className="space-y-0.5">
                    <p className="text-[9px] uppercase font-bold text-slate-400">Call Type Direction</p>
                    <p className="text-xs font-bold text-slate-700 dark:text-slate-300">{detailedFeedbackItem.callType}</p>
                  </div>
                )}
              </div>

              {/* Retention Savings discounts options sub-grid */}
              {(!["clientexperience", "dataentry"].includes(coachingDepartment.toLowerCase().replace(/\s+/g, ""))) && (
                <div className="space-y-1.5">
                  <p className="text-[10px] uppercase font-extrabold text-slate-450 tracking-wider">Verified Products & Pitched Items</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px] font-bold">
                    <div className="p-2 border rounded-lg flex justify-between bg-white dark:bg-slate-900 border-slate-150">
                      <span className="text-slate-400">Savings Discount</span>
                      <span className="text-slate-800 dark:text-white uppercase text-[9px]">{detailedFeedbackItem.savingsDiscount || "No"}</span>
                    </div>
                    <div className="p-2 border rounded-lg flex justify-between bg-white dark:bg-slate-900 border-slate-150">
                      <span className="text-slate-400">ID Theft</span>
                      <span className="text-slate-800 dark:text-white uppercase text-[9px]">{detailedFeedbackItem.idTheftProtection || "No"}</span>
                    </div>
                    <div className="p-2 border rounded-lg flex justify-between bg-white dark:bg-slate-900 border-slate-150">
                      <span className="text-slate-400">TeleMedicine</span>
                      <span className="text-slate-800 dark:text-white uppercase text-[9px]">{detailedFeedbackItem.teleMedicine || "No"}</span>
                    </div>
                    <div className="p-2 border rounded-lg flex justify-between bg-white dark:bg-slate-900 border-slate-150">
                      <span className="text-slate-400">Magazines</span>
                      <span className="text-slate-800 dark:text-white uppercase text-[9px]">{detailedFeedbackItem.magazine || "No"}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Complete verbatim notes block */}
              <div className="space-y-1.5">
                <p className="text-[10px] uppercase font-extrabold text-slate-400 tracking-wider">Evaluation Comments & Verbatim Content</p>
                <div className="bg-indigo-50/10 dark:bg-slate-950 p-4 rounded-2xl border border-dashed dark:border-slate-800 text-xs text-slate-70s dark:text-slate-200 italic leading-relaxed max-h-40 overflow-y-auto">
                  "{detailedFeedbackItem.feedbackText || detailedFeedbackItem.qaFeedback || detailedFeedbackItem.comments || "No verbatim evaluation remarks entered."}"
                </div>
              </div>

              {/* Call recording playback disabled for compliance */}
              <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-2xl border text-center text-slate-400 text-xs font-semibold">
                <i className="fas fa-shield-alt text-slate-300 block text-lg mb-1" />
                Call playback and download features are disabled for compliance.
              </div>
            </div>

            {/* Modal Footer */}
            <div className="bg-slate-50 dark:bg-slate-950 p-4 border-t border-slate-100 dark:border-slate-850 flex justify-end gap-2">
              <button
                onClick={() => setDetailedFeedbackItem(null)}
                className="py-1.5 px-4 bg-slate-900 hover:bg-slate-850 text-white font-bold text-[11px] rounded-lg cursor-pointer"
              >
                Close Dialogue
              </button>
            </div>
          </div>
        </div>
      )}

      {/* COACHING EMAIL PREVIEW RENDERING MODAL */}
      {showCoachingPreviewModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-[10000] p-4 animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl max-w-4xl w-full overflow-hidden border dark:border-slate-800 flex flex-col h-[90vh]">
            {/* Modal Header */}
            <div className="bg-slate-900 text-white p-4 font-bold flex justify-between items-center">
              <span className="flex items-center gap-2">
                <i className="fas fa-eye text-amber-400" /> Coaching Follow-Up Email Rendered Preview
              </span>
              <button
                type="button"
                onClick={() => setShowCoachingPreviewModal(false)}
                className="text-white/85 hover:text-white hover:scale-110 active:scale-95 transition-all text-sm font-bold cursor-pointer inline-flex items-center justify-center p-1 rounded-full hover:bg-white/10"
                title="Close"
              >
                ✕
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-5 flex-1 bg-slate-50 dark:bg-slate-950 overflow-y-auto flex flex-col space-y-4">
              <div className="bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/40 p-4 rounded-xl flex items-start gap-3 text-xs shadow-xs">
                <i className="fas fa-info-circle text-indigo-500 text-base mt-0.5 flex-shrink-0" />
                <div className="text-slate-650 dark:text-slate-300 leading-relaxed font-semibold space-y-1">
                  <p>
                    Verify layout structure, metrics, supervisor branding, and optional base64 signature attachments before committing transmission.
                  </p>
                  <div className="pt-1.5 border-t border-indigo-100 dark:border-indigo-900/30 text-[11px] grid grid-cols-1 md:grid-cols-3 gap-y-1 gap-x-4">
                    <p>
                      <strong className="text-indigo-500 dark:text-indigo-400">Recipient Delivery:</strong>{" "}
                      <span className="font-mono text-slate-700 dark:text-slate-300">{coachingToEmail}</span>
                    </p>
                    <p>
                      <strong className="text-indigo-500 dark:text-indigo-400">CC Addresses:</strong>{" "}
                      <span className="font-mono text-slate-700 dark:text-slate-300">{coachingCcEmail || "None"}</span>
                    </p>
                    <p>
                      <strong className="text-indigo-500 dark:text-indigo-400">Subject Line:</strong>{" "}
                      <span className="text-slate-700 dark:text-slate-300 font-bold col-span-3">
                        {coachingSubject.replace(/\{\{RepName\}\}/gi, getCoachingSelectedRep()?.name || "")}
                      </span>
                    </p>
                  </div>
                </div>
              </div>

              {/* Encapsulated Content Visual */}
              <div className="flex-1 min-h-[350px] border dark:border-slate-800 rounded-xl overflow-hidden bg-white shadow-inner flex flex-col">
                <iframe
                  srcDoc={previewHtml}
                  className="w-full h-full flex-1 border-none"
                  title="Rendered Email Follow-Up Follows"
                />
              </div>
            </div>

            {/* Modal Footer */}
            <div className="bg-slate-50 dark:bg-slate-950 p-4 border-t border-slate-100 dark:border-slate-850 flex justify-end gap-3.5">
              <button
                type="button"
                onClick={() => setShowCoachingPreviewModal(false)}
                className="py-2 px-5 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-750 dark:text-slate-250 font-bold text-xs uppercase rounded-xl transition-all"
              >
                Close Preview
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowCoachingPreviewModal(false);
                  handleSubmitSimpleTrackCoaching(true);
                }}
                className="py-2 px-5 bg-slate-800 hover:bg-slate-900 dark:bg-slate-750 dark:hover:bg-slate-700 text-white font-bold text-xs uppercase rounded-xl transition-all shadow-sm flex items-center gap-1"
              >
                📝 Save as Gmail Draft
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowCoachingPreviewModal(false);
                  handleSubmitSimpleTrackCoaching(false);
                }}
                className="py-2 px-6 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs uppercase rounded-xl transition-all shadow-md flex items-center justify-center gap-1.5 active:scale-98"
              >
                <i className="fas fa-paper-plane" />
                <span>Transmit & Send Live</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
