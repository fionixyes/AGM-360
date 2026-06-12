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
  addCcEmail,
  deleteCcEmail,
  logEmailHistory,
  getEmailHistory,
  getEmailHistoryFilterOptions,
  sendGmailHTML,
  Rep,
  TerminationReason,
  CcEmail,
  HistoryRecord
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

interface HRToolsDashboardProps {
  token: string;
  supervisorName: string;
  supervisorEmail: string;
  onAlert: (msg: string, type: "success" | "error" | "info") => void;
}

export default function HRToolsDashboard({ token, supervisorName, supervisorEmail, onAlert }: HRToolsDashboardProps) {
  const [activeTab, setActiveTab] = useState<"disciplinary" | "termination" | "payslip" | "itTicket" | "blank" | "manageReps" | "settings" | "history">("disciplinary");
  const [loading, setLoading] = useState(false);
  
  // Back-end data
  const [reps, setReps] = useState<Rep[]>([]);
  const [terminationReasons, setTerminationReasons] = useState<TerminationReason[]>([]);
  const [signatureBase64, setSignatureBase64] = useState<string | null>(null);

  // CC Emails State Cached
  const [ccLists, setCcLists] = useState<{ deactivation: CcEmail[]; disciplinary: CcEmail[]; termination: CcEmail[] }>({
    deactivation: [],
    disciplinary: [],
    termination: []
  });

  // DISCIPLINARY STATE
  const [discRepIdx, setDiscRepIdx] = useState<number | "">("");
  const [discDate, setDiscDate] = useState(new Date().toISOString().split("T")[0]);
  const [discJobTitle, setDiscJobTitle] = useState("Retention Specialist");
  const [discManagerName, setDiscManagerName] = useState("");
  const [discToEmail, setDiscToEmail] = useState("");
  const [discCcEmail, setDiscCcEmail] = useState("");
  const [discRepInitials, setDiscRepInitials] = useState("");
  const [discWarningType, setDiscWarningType] = useState("Final Warning");
  const [discOffenses, setDiscOffenses] = useState<string[]>(["Work Quality (QA)", "Failure to Follow Instructions"]);
  const [discDescription, setDiscDescription] = useState("");
  const [discPlan, setDiscPlan] = useState("");
  const [discConsequences, setDiscConsequences] = useState("");
  const [discAttachment, setDiscAttachment] = useState<{ name: string; type: string; data: string } | null>(null);

  // TERMINATION STATE
  const [termRepIdx, setTermRepIdx] = useState<number | "">("");
  const [termEmployeeName, setTermEmployeeName] = useState("");
  const [termDate, setTermDate] = useState(new Date().toISOString().split("T")[0]);
  const [termReasonIdx, setTermReasonIdx] = useState<number | "">("");
  const [termToEmail, setTermToEmail] = useState("");
  const [termCcEmail, setTermCcEmail] = useState("");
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

  // SETTINGS MODALS & REASON CREATOR STATE
  const [ccManagerType, setCcManagerType] = useState<"deactivation" | "disciplinary" | "termination" | null>(null);
  const [newCcEmailAddr, setNewCcEmailAddr] = useState("");
  const [newCcEmailName, setNewCcEmailName] = useState("");
  const [newReasonName, setNewReasonName] = useState("");
  const [newReasonTemplate, setNewReasonTemplate] = useState("");
  const [isReasonManagerOpen, setIsReasonManagerOpen] = useState(false);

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

      setCcLists({
        deactivation: savedCCDeactivation.emails || [],
        disciplinary: savedCCDisciplinary.emails || [],
        termination: savedCCTermination.emails || []
      });

      // Fetch default signature settings from supervisors table
      const meta = await getRepsForSupervisor(supervisorName, token); // gets reps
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

    const rep = reps[termRepIdx as number];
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
    const subject = `TERMINATION LETTER - ${rep.name}`;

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
            termToEmail || rep.personalEmail || rep.email,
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
              corporateEmail: rep.corporateEmail,
              username: rep.username,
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
        attachments: itAttachmentsList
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
            itAttachmentsList.length > 0 ? itAttachmentsList : undefined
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

  return (
    <div className="bg-slate-50 dark:bg-slate-900 border-2 border-indigo-650 p-6 rounded-3xl shadow-xl space-y-6 text-left">
      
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
        {[
          { tab: "disciplinary", label: "⚠️ Disciplinary Warn", icon: "fa-gavel" },
          { tab: "termination", label: "❌ Termination Setup", icon: "fa-user-times" },
          { tab: "payslip", label: "💵 Bulk Payslips", icon: "fa-money-check-alt" },
          { tab: "blank", label: "📧 Broadcaster Mails", icon: "fa-envelope" },
          { tab: "itTicket", label: "🛠 IT Ticketing Logs", icon: "fa-headset" },
          { tab: "manageReps", label: "👥 Representatives register", icon: "fa-users-cog" },
          { tab: "settings", label: "⚙️ Rule Configs", icon: "fa-cog" },
          { tab: "history", label: "📜 Mail audit history", icon: "fa-history" }
        ].map(t => (
          <button
            key={t.tab}
            onClick={() => setActiveTab(t.tab as any)}
            className={`py-2 px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${activeTab === t.tab ? "bg-indigo-650 text-white shadow font-black" : "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 border"}`}
          >
            <i className={`fas ${t.icon}`} /> {t.label}
          </button>
        ))}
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
                {["Attendance", "Tardiness", "Unauthorized Absence", "Work Quality (QA)", "Customer Neglect", "Failure to Follow Instructions", "Insubordination", "Performance"].map(val => (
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
                  <input type="text" value={discCcEmail} onChange={e => setDiscCcEmail(e.target.value)} className="p-2 border rounded-xl dark:bg-slate-950 text-slate-500" placeholder="hr@agmarketing.com, managers..." />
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
                        const r = reps[Number(v)];
                        setTermEmployeeName(r.name);
                        setTermToEmail(r.personalEmail || r.email || "");
                      } else {
                        setTermEmployeeName("");
                        setTermToEmail("");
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
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Effective termination date:</label>
                  <input type="date" value={termDate} onChange={e => setTermDate(e.target.value)} className="p-2 border rounded-xl text-xs dark:bg-slate-950" />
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
                    <input type="email" value={itEmail} onChange={e => setItEmail(e.target.value)} className="p-2 border border-red-200 rounded-xl text-xs dark:bg-slate-950" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-bold text-red-700 uppercase">CC audit logs addresses:</label>
                    <input type="text" value={deactivationCcEmail} onChange={e => setDeactivationCcEmail(e.target.value)} className="p-2 border border-red-200 rounded-xl text-xs dark:bg-slate-950" placeholder="ops@agmarketing.com..." />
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
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Dest Personal Email:</label>
                  <input type="email" value={termToEmail} onChange={e => setTermToEmail(e.target.value)} className="p-2 border rounded-xl dark:bg-slate-950 font-bold" />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">CC Notification addresses:</label>
                  <input type="text" value={termCcEmail} onChange={e => setTermCcEmail(e.target.value)} className="p-2 border rounded-xl dark:bg-slate-950" placeholder="hr@agmarketing.com..." />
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

                <button onClick={() => handleSendItTicket(itTemplateType)} className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-black text-xs uppercase rounded-xl tracking-wider cursor-pointer mt-3">
                  <i className="fas fa-paper-plane" /> Dispatch IT ticket
                </button>
              </div>
            </div>
          </div>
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
            <h4 className="text-sm font-bold border-b pb-2 text-slate-800"><i className="fas fa-envelope-open-text" /> Managed CC Rules configuration whitelists</h4>
            <div className="flex flex-col gap-2.5">
              {[
                { type: "disciplinary", label: "Disciplinary Warning rules CC lists" },
                { type: "termination", label: "Termination templates rules CC lists" },
                { type: "deactivation", label: "Credentials deactivation notice rules CC lists" }
              ].map(item => (
                <button
                  key={item.type}
                  onClick={() => {
                    setCcManagerType(item.type as any);
                    // loads list
                  }}
                  className="p-3.5 border rounded-xl text-left font-bold flex justify-between items-center bg-slate-50 hover:bg-slate-100 transition text-xs text-slate-700"
                >
                  <span>{item.label}</span>
                  <span className="text-[10px] bg-slate-200 p-1 px-3.5 rounded-full">Explore rule</span>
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
              <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full overflow-hidden">
                <div className="bg-indigo-650 p-4 text-white font-bold flex justify-between items-center capitalize">
                  <span>Manage CC settings Whitelists: {ccManagerType}</span>
                  <button type="button" onClick={() => setCcManagerType(null)} className="text-white/80 hover:text-white hover:scale-110 active:scale-95 transition-all text-lg font-bold cursor-pointer inline-flex items-center justify-center p-1 rounded-full hover:bg-white/10" title="Close">✕</button>
                </div>
                <div className="p-6 space-y-4 text-xs text-left">
                  <div className="flex gap-2.5 items-end">
                    <div className="flex-1 flex flex-col gap-1">
                      <label className="text-[9px] uppercase font-bold text-slate-400">Email Address *:</label>
                      <input type="email" required value={newCcEmailAddr} onChange={e => setNewCcEmailAddr(e.target.value)} className="p-2 border rounded-xl" />
                    </div>
                    <div className="flex-1 flex flex-col gap-1">
                      <label className="text-[9px] uppercase font-bold text-slate-400">Description tag:</label>
                      <input type="text" value={newCcEmailName} onChange={e => setNewCcEmailName(e.target.value)} className="p-2 border rounded-xl" placeholder="e.g. HR Distro" />
                    </div>
                    <button onClick={handleAddNewCcEmail} className="py-2.5 px-4 bg-indigo-600 text-white font-bold rounded-xl">Add</button>
                  </div>

                  <div className="border rounded-xl overflow-hidden max-h-56 overflow-y-auto">
                    <table className="min-w-full text-xs text-left">
                      <thead className="bg-slate-100 uppercase text-[9px] font-black tracking-widest text-slate-500">
                        <tr>
                          <th className="p-2.5">Email configured</th>
                          <th className="p-2.5">Category</th>
                          <th className="p-2.5 text-center">Discard</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y font-semibold">
                        {(ccLists[ccCcRefMappedHelper(ccManagerType)] || []).map((c, i) => (
                          <tr key={i}>
                            <td className="p-2.5">{c.email}</td>
                            <td className="p-2.5 text-slate-400">{c.name || "Default"}</td>
                            <td className="p-2.5 text-center">
                              <button onClick={() => handleDeleteCcEmail(c.email)} className="text-red-500 font-bold hover:underline">Remove</button>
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

    </div>
  );

  // Helper mapped CC type string
  function ccCcRefMappedHelper(typeStr: string): "deactivation" | "disciplinary" | "termination" {
    if (typeStr === "deactivation") return "deactivation";
    if (typeStr === "disciplinary") return "disciplinary";
    return "termination";
  }

  function paginatedHistory(): HistoryRecord[] {
    const start = (historyPage - 1) * historyPageSize;
    return historyDataTrimSafe().slice(start, start + historyPageSize);
  }

  function historyDataTrimSafe(): HistoryRecord[] {
    return historyItems || [];
  }
}
