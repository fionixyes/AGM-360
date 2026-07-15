import React, { useState, useEffect } from "react";
import { Attachment, Supervisor } from "../types";
import {
  getSupervisors,
  createGmailDraft,
  sendGmailHTML,
  getCcEmails
} from "../services/googleService";

interface ApprovalEmailFormProps {
  token: string;
  senderEmail: string;
  onAlert: (msg: string, type: "success" | "error" | "info") => void;
}

export default function ApprovalEmailForm({ token, senderEmail, onAlert }: ApprovalEmailFormProps) {
  const [activeSubTab, setActiveTab] = useState<"approval" | "law" | "recording">("approval");
  const [loadingSups, setLoadingSups] = useState(false);
  const [supervisors, setSupervisors] = useState<Supervisor[]>([]);
  const [chosenSupIdx, setChosenSupIdx] = useState<number | null>(null);

  // Core Email Envelopes States
  const [recipientsList] = useState([
    { name: "Ops Distro", email: "Operations@agmarketingflorida.com" },
    { name: "Maria Cano", email: "mcano@agmarketingflorida.com" },
    { name: "Carlos Garcia", email: "carlos@agmarketingflorida.com" },
    { name: "Jennifer Norris", email: "jen@agmarketingflorida.com" }
  ]);
  const [selectedTo, setSelectedTo] = useState<string[]>([]);
  const [selectedCc, setSelectedCc] = useState<string[]>([]);
  const [additionalTo, setAdditionalTo] = useState("");
  const [additionalCc, setAdditionalCc] = useState("");
  const [ccSuggestions, setCcSuggestions] = useState<{ email: string; name: string }[]>([]);

  useEffect(() => {
    async function loadCcSuggestions() {
      if (!token) return;
      try {
        const disc = await getCcEmails("disciplinary", token);
        const term = await getCcEmails("termination", token);
        const deact = await getCcEmails("deactivation", token);
        const coach = await getCcEmails("coaching", token);
        
        const combined: { email: string; name: string }[] = [];
        const seen = new Set<string>();
        
        const allItems = [
          ...(disc.emails || []),
          ...(term.emails || []),
          ...(deact.emails || []),
          ...(coach.emails || [])
        ];
        
        allItems.forEach(item => {
          if (item && item.email && !seen.has(item.email.toLowerCase())) {
            seen.add(item.email.toLowerCase());
            combined.push({ email: item.email, name: item.name });
          }
        });
        
        setCcSuggestions(combined);
      } catch (err) {
        console.warn("Could not load CC suggestions for Ops Form", err);
      }
    }
    loadCcSuggestions();
  }, [token]);

  const [signatureImage, setSignatureImage] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);

  // Template-Specific Form States
  // 1. Refund Approval
  const [customerName, setCustomerName] = useState("");
  const [orderNumbers, setOrderNumbers] = useState("");
  const [leadIdUrl, setLeadIdUrl] = useState("");
  const [caseOverview, setCaseOverview] = useState("");
  const [callSummary, setCallSummary] = useState("");
  const [refundAmount, setRefundAmount] = useState("");
  const [approvalDate, setApprovalDate] = useState("");
  const [managerReview, setManagerReview] = useState("Maria Cano");

  // 2. Law Enforcement
  const [lawPhone, setLawPhone] = useState("");
  const [lawEmail, setLawEmail] = useState("");
  const [lawLeadId, setLawLeadId] = useState("");
  const [lawAgency, setLawAgency] = useState("");
  const [lawOfficer, setLawOfficer] = useState("");
  const [lawOfficerContact, setLawOfficerContact] = useState("");
  const [lawSummary, setLawSummary] = useState("");
  const [lawActionTaken, setLawActionTaken] = useState("");
  const [lawSubject, setLawSubject] = useState("Law Enforcement Contact Notification – Customer Case");

  // 3. Call Recording
  const [recPhone, setRecPhone] = useState("");
  const [recEmail, setRecEmail] = useState("");
  const [recLeadId, setRecLeadId] = useState("");
  const [recReason, setRecReason] = useState("");
  const [recCcJenn, setRecCcJenn] = useState(true);

  // Run initial date selection value
  useEffect(() => {
    setApprovalDate(new Date().toISOString().split("T")[0]);
    loadSupervisorsList();
  }, []);

  const loadSupervisorsList = async () => {
    setLoadingSups(true);
    try {
      const data = await getSupervisors(token);
      setSupervisors(data);
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoadingSups(false);
    }
  };

  const handleSignatureDrop = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      if (file.size > 2 * 1024 * 1024) {
        onAlert("Signature image must be under 2MB.", "info");
        return;
      }
      const reader = new FileReader();
      reader.onload = imgE => {
        setSignatureImage(imgE.target?.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleAttachmentUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const newFiles = Array.from(e.target.files) as File[];
      const prepared: Attachment[] = [];

      newFiles.forEach((file: File) => {
        if (file.size > 25 * 1024 * 1025) {
          onAlert(`Attachment "${file.name}" exceeds maximum limits (>25MB).`, "error");
          return;
        }
        const reader = new FileReader();
        reader.onload = fE => {
          const rawBase64 = (fE.target?.result as string).split("base64,")[1];
          setAttachments(prev => [
            ...prev,
            { name: file.name, mimeType: file.type, size: file.size, data: rawBase64 }
          ]);
        };
        reader.readAsDataURL(file);
      });
    }
  };

  const toggleRecipient = (email: string, listType: "to" | "cc") => {
    if (listType === "to") {
      setSelectedTo(prev => (prev.includes(email) ? prev.filter(e => e !== email) : [...prev, email]));
    } else {
      setSelectedCc(prev => (prev.includes(email) ? prev.filter(e => e !== email) : [...prev, email]));
    }
  };

  // HTML MIME messages body structures builders
  const getSubjectLine = () => {
    if (activeSubTab === "approval") {
      return `Refund Approval Request - ${customerName || "[Customer Name]"}`;
    } else if (activeSubTab === "law") {
      return lawSubject;
    } else {
      return `Call Recording Request – CX Request: ${customerName || "[Customer Name]"}`;
    }
  };

  const buildHTMLBody = () => {
    const timeDisplay = new Date().toLocaleString("en-US", { timeZone: "America/New_York" }) + " (EST)";
    const tlName = chosenSupIdx !== null ? supervisors[chosenSupIdx].name : "AGM TL Advisor";
    const sigLine = signatureImage
      ? `<br><img src="cid:signature" style="max-width:200px;max-height:80px;display:block;" alt="Signature">`
      : "";

    const formatLeadIdUrls = (urlStr: string) => {
      if (!urlStr) return "N/A";
      const urls = urlStr.split(/[\s,]+/).filter(u => u.trim().startsWith("http"));
      if (urls.length === 0) {
        return `<a href="${urlStr}" style="color:#1d4ed8; text-decoration:none; word-break:break-all; font-family:'Inter', Arial, sans-serif; font-size:13px;">${urlStr}</a>`;
      }
      return urls.map(u => `<div style="margin-bottom: 6px;"><a href="${u}" style="color:#1d4ed8; text-decoration:none; word-break:break-all; font-family:'Inter', Arial, sans-serif; font-size:13px;">${u}</a></div>`).join("");
    };

    if (activeSubTab === "approval") {
      return `
        <div style="font-family:'Inter', Arial, sans-serif; max-width:800px; margin:0 auto; color:#0f172a; padding:10px;">
          <h2 style="color:#1d4ed8; font-size:20px; font-weight:800; letter-spacing:0.5px; border-bottom:2px solid #1d4ed8; padding-bottom:12px; margin:0 0 25px 0; text-transform:uppercase;">REFUND APPROVAL REQUEST</h2>
          
          <div style="margin:20px 0; padding:20px; background-color:#f8fafc; border-radius:8px; border:1px solid #e2e8f0; border-left:4px solid #1d4ed8;">
            <h3 style="margin:0 0 15px 0; color:#0f172a; font-size:14px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px;">1. CUSTOMER PROFILE</h3>
            <table style="width:100%; border-collapse:collapse; font-size:14px;">
              <tr><td style="padding:8px 0; color:#475569; width:150px; font-weight:500; vertical-align:top;">Customer Name:</td><td style="padding:8px 0; font-weight:700; color:#0f172a; text-transform:uppercase;">${customerName || "N/A"}</td></tr>
              <tr><td style="padding:8px 0; color:#475569; width:150px; font-weight:500; vertical-align:top;">Order Number(s):</td><td style="padding:8px 0; font-weight:700; color:#0f172a; text-transform:uppercase;">${orderNumbers || "N/A"}</td></tr>
              ${leadIdUrl ? `<tr><td style="padding:8px 0; color:#475569; width:150px; font-weight:500; vertical-align:top;">Lead ID URL:</td><td style="padding:8px 0; vertical-align:top;">${formatLeadIdUrls(leadIdUrl)}</td></tr>` : ""}
            </table>
          </div>
          
          <div style="margin:20px 0; padding:20px; background-color:#fffdf5; border-radius:8px; border:1px solid #fef3c7; border-left:4px solid #f97316;">
            <h3 style="margin:0 0 12px 0; color:#0f172a; font-size:14px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px;">2. REFUND CASE OVERVIEW</h3>
            <p style="margin:0; font-size:14px; color:#334155; line-height:1.6; white-space:pre-wrap;">${caseOverview || "No overview details provided."}</p>
          </div>
          
          <div style="margin:20px 0; padding:20px; background-color:#f0fdf4; border-radius:8px; border:1px solid #d1fae5; border-left:4px solid #10b981;">
            <h3 style="margin:0 0 12px 0; color:#0f172a; font-size:14px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px;">3. CALL HANDLING SUMMARY</h3>
            <p style="margin:0; font-size:14px; color:#334155; line-height:1.6; white-space:pre-wrap;">${callSummary || "No call summary details provided."}</p>
          </div>
          
          <div style="margin:20px 0; padding:20px; background-color:#fef2f2; border-radius:8px; border:1px solid #fee2e2; border-left:4px solid #ef4444;">
            <h3 style="margin:0 0 15px 0; color:#0f172a; font-size:14px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px;">4. AUTHORIZATION</h3>
            <table style="width:100%; border-collapse:collapse; font-size:14px;">
              <tr><td style="padding:8px 0; color:#475569; width:180px; font-weight:500; vertical-align:top;">Approval Date:</td><td style="padding:8px 0; font-weight:700; color:#0f172a;">${approvalDate || "N/A"}</td></tr>
              <tr><td style="padding:8px 0; color:#475569; font-weight:500; vertical-align:top;">Refund Amount:</td><td style="padding:8px 0; font-weight:700; color:#ef4444; font-size:16px;">${refundAmount || "$0.00"}</td></tr>
              <tr><td style="padding:8px 0; color:#475569; font-weight:500; vertical-align:top;">Prepared By:</td><td style="padding:8px 0; font-weight:700; color:#0f172a;">${tlName}</td></tr>
              <tr><td style="padding:8px 0; color:#475569; font-weight:500; vertical-align:top;">CS Manager Review:</td><td style="padding:8px 0; font-weight:700; color:#0f172a;">${managerReview || "Pending"}</td></tr>
            </table>
          </div>
          
          <div style="margin-top:35px; padding-top:20px; border-top:1px solid #e2e8f0; text-align:left;">
            <div style="color:#64748b; font-size:14px; margin-bottom:4px;">Regards,</div>
            <div style="font-weight:800; color:#0f172a; margin-bottom:12px; font-size:16px;">${tlName}</div>
            ${sigLine}
          </div>
          <div style="margin-top:35px; padding-top:20px; border-top:1px solid #e2e8f0; color:#94a3b8; font-size:11px; text-align:center; font-family:monospace;">
            Sent via AGM Refund Approval Email Tool<br>${timeDisplay}
          </div>
        </div>
      `;
    } else if (activeSubTab === "law") {
      return `
        <div style="font-family:'Inter', Arial, sans-serif; max-width:800px; margin:0 auto; color:#0f172a; padding:10px;">
          <h2 style="color:#dc2626; font-size:20px; font-weight:800; letter-spacing:0.5px; border-bottom:2px solid #dc2626; padding-bottom:12px; margin:0 0 25px 0; text-transform:uppercase;">LAW ENFORCEMENT NOTIFICATION</h2>
          <p style="margin:0 0 20px 0; font-size:14px; line-height:1.6; color:#334155;">Team,</p>
          <p style="margin:0 0 20px 0; font-size:14px; line-height:1.6; color:#334155;">I am reporting an interaction involving a law enforcement agency regarding one of our customers, in accordance with the required procedure.</p>
          
          <div style="margin:20px 0; padding:20px; background-color:#f8fafc; border-radius:8px; border:1px solid #e2e8f0; border-left:4px solid #dc2626;">
            <h3 style="margin:0 0 15px 0; color:#0f172a; font-size:14px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px;">1. CUSTOMER INFORMATION</h3>
            <table style="width:100%; border-collapse:collapse; font-size:14px;">
              <tr><td style="padding:8px 0; color:#475569; width:180px; font-weight:500;">Customer Name:</td><td style="padding:8px 0; font-weight:700; color:#0f172a; text-transform:uppercase;">${customerName || "N/A"}</td></tr>
              <tr><td style="padding:8px 0; color:#475569; font-weight:500;">Phone Number:</td><td style="padding:8px 0; font-weight:700; color:#0f172a;">${lawPhone || "N/A"}</td></tr>
              <tr><td style="padding:8px 0; color:#475569; font-weight:500;">Email:</td><td style="padding:8px 0; font-weight:700; color:#0f172a;">${lawEmail || "N/A"}</td></tr>
              <tr><td style="padding:8px 0; color:#475569; font-weight:500;">Order #:</td><td style="padding:8px 0; font-weight:700; color:#0f172a; text-transform:uppercase;">${orderNumbers || "N/A"}</td></tr>
              ${lawLeadId ? `<tr><td style="padding:8px 0; color:#475569; font-weight:500; vertical-align:top;">Lead ID URL:</td><td style="padding:8px 0; vertical-align:top;">${formatLeadIdUrls(lawLeadId)}</td></tr>` : ""}
            </table>
          </div>

          <div style="margin:20px 0; padding:20px; background-color:#fef2f2; border-radius:8px; border:1px solid #fee2e2; border-left:4px solid #dc2626;">
            <h3 style="margin:0 0 15px 0; color:#0f172a; font-size:14px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px;">2. LAW ENFORCEMENT INFORMATION</h3>
            <table style="width:100%; border-collapse:collapse; font-size:14px;">
              <tr><td style="padding:8px 0; color:#475569; width:180px; font-weight:500;">Agency Name:</td><td style="padding:8px 0; font-weight:700; color:#0f172a; text-transform:uppercase;">${lawAgency || "N/A"}</td></tr>
              <tr><td style="padding:8px 0; color:#475569; font-weight:500;">Officer/Representative:</td><td style="padding:8px 0; font-weight:700; color:#0f172a; text-transform:uppercase;">${lawOfficer || "N/A"}</td></tr>
              <tr><td style="padding:8px 0; color:#475569; font-weight:500;">Contact Info:</td><td style="padding:8px 0; font-weight:700; color:#0f172a;">${lawOfficerContact || "N/A"}</td></tr>
            </table>
          </div>

          <div style="margin:20px 0; padding:20px; background-color:#fffdf5; border-radius:8px; border:1px solid #fef3c7; border-left:4px solid #f59e0b;">
            <h3 style="margin:0 0 12px 0; color:#0f172a; font-size:14px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px;">3. SUMMARY OF INTERACTION</h3>
            <p style="margin:0; font-size:14px; color:#334155; line-height:1.6; white-space:pre-wrap;">${lawSummary || "No interaction summary logged."}</p>
          </div>

          <div style="margin:20px 0; padding:20px; background-color:#f0fdf4; border-radius:8px; border:1px solid #d1fae5; border-left:4px solid #10b981;">
            <h3 style="margin:0 0 12px 0; color:#0f172a; font-size:14px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px;">4. ACTION TAKEN</h3>
            <p style="margin:0; font-size:14px; color:#334155; line-height:1.6; white-space:pre-wrap;">${lawActionTaken || "No corrective actions recorded."}</p>
          </div>

          <div style="margin-top:35px; padding-top:20px; border-top:1px solid #e2e8f0; text-align:left;">
            <div style="color:#64748b; font-size:14px; margin-bottom:4px;">Regards,</div>
            <div style="font-weight:800; color:#0f172a; margin-bottom:12px; font-size:16px;">${tlName}</div>
            ${sigLine}
          </div>
          <div style="margin-top:35px; padding-top:20px; border-top:1px solid #e2e8f0; color:#94a3b8; font-size:11px; text-align:center; font-family:monospace;">
            Sent via AGM Law Enforcement Contacts Tool<br>${timeDisplay}
          </div>
        </div>
      `;
    } else {
      return `
        <div style="font-family:'Inter', Arial, sans-serif; max-width:800px; margin:0 auto; color:#0f172a; padding:10px;">
          <h2 style="color:#b45309; font-size:20px; font-weight:800; letter-spacing:0.5px; border-bottom:2px solid #b45309; padding-bottom:12px; margin:0 0 25px 0; text-transform:uppercase;">CALL RECORDING REQUEST</h2>
          <p style="margin-bottom:20px; font-size:14px; color:#334155;">Hello System Operations,</p>
          <p style="margin-bottom:20px; font-size:14px; color:#334155;">Please assist with retrieving the call recording for the following customer based on their request.</p>

          <div style="margin:20px 0; padding:20px; background-color:#f8fafc; border-radius:8px; border:1px solid #e2e8f0; border-left:4px solid #b45309;">
            <h3 style="margin:0 0 15px 0; color:#0f172a; font-size:14px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px;">Customer Profile Data Coordinates</h3>
            <table style="width:100%; border-collapse:collapse; font-size:14px;">
              <tr><td style="padding:6px 0; width:150px; color:#475569;">Customer Name:</td><td style="font-weight:700; color:#0f172a; text-transform:uppercase;">${customerName || "N/A"}</td></tr>
              <tr><td style="padding:6px 0; color:#475569;">Phone Number:</td><td style="font-weight:700; color:#0f172a;">${recPhone || "N/A"}</td></tr>
              <tr><td style="padding:6px 0; color:#475569;">Email:</td><td style="font-weight:700; color:#0f172a;">${recEmail || "N/A"}</td></tr>
              <tr><td style="padding:6px 0; color:#475569;">Order #:</td><td style="font-weight:700; color:#0f172a; text-transform:uppercase;">${orderNumbers || "N/A"}</td></tr>
              ${recLeadId ? `<tr><td style="padding:6px 0; color:#475569; vertical-align:top;">Lead ID URL:</td><td style="vertical-align:top;">${formatLeadIdUrls(recLeadId)}</td></tr>` : ""}
            </table>
          </div>

          <div style="margin:20px 0; padding:20px; background-color:#fffdf5; border-radius:8px; border:1px solid #fef3c7; border-left:4px solid #b45309;">
            <h4 style="margin:0 0 8px 0; color:#b45309; font-size:14px; font-weight:800; text-transform:uppercase;">Reason for Recording Request</h4>
            <p style="margin:0; font-size:14px; color:#334155; line-height:1.5; white-space:pre-wrap;">${recReason || "No context reason defined."}</p>
          </div>

          <p style="font-size:14px; color:#334155;">Please advise once the requested recording audio files have been located in systems.</p>
          <p style="font-size:14px; color:#334155;">Thank you.</p>

          <div style="margin-top:35px; padding-top:20px; border-top:1px solid #e2e8f0; text-align:left;">
            <div style="color:#64748b; font-size:14px; margin-bottom:4px;">Regards,</div>
            <div style="font-weight:800; color:#0f172a; margin-bottom:12px; font-size:16px;">${tlName}</div>
            ${sigLine}
          </div>
          <div style="margin-top:35px; padding-top:20px; border-top:1px solid #e2e8f0; color:#94a3b8; font-size:11px; text-align:center; font-family:monospace;">
            Sent via AGM Call Recording Request Tool<br>${timeDisplay}
          </div>
        </div>
      `;
    }
  };

  const getCombinedRecipients = (): { to: string; cc: string } => {
    const listToArr = [...selectedTo];
    if (additionalTo.trim()) {
      listToArr.push(...additionalTo.split(",").map(e => e.trim()).filter(e => e));
    }
    const listCcArr = [...selectedCc];
    if (additionalCc.trim()) {
      listCcArr.push(...additionalCc.split(",").map(e => e.trim()).filter(e => e));
    }

    if (activeSubTab === "recording" && recCcJenn) {
      listCcArr.push("jen@agmarketingflorida.com");
    }

    return {
      to: listToArr.join(", "),
      cc: listCcArr.join(", ")
    };
  };

  const handleCreateDraft = async () => {
    const envelope = getCombinedRecipients();
    if (!envelope.to) {
      onAlert("Please select or add at least one recipient address.", "error");
      return;
    }

    setIsProcessing(true);
    try {
      const subject = getSubjectLine();
      const body = buildHTMLBody();
      const fromName = chosenSupIdx !== null ? supervisors[chosenSupIdx].name : "Refund Admin";

      await createGmailDraft(
        fromName,
        envelope.to,
        subject,
        body,
        token,
        envelope.cc,
        attachments,
        signatureImage || undefined
      );

      onAlert("Gmail email draft composed and synchronized successfully!", "success");
    } catch (err: any) {
      onAlert("Drafting failed: " + err.message, "error");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSendEmail = async () => {
    const envelope = getCombinedRecipients();
    if (!envelope.to) {
      onAlert("Please select or add at least one recipient address.", "error");
      return;
    }

    if (!confirm(`Confirm dispatching email: "${getSubjectLine()}" now?`)) return;

    setIsProcessing(true);
    try {
      const subject = getSubjectLine();
      const body = buildHTMLBody();
      const fromName = chosenSupIdx !== null ? supervisors[chosenSupIdx].name : "Refund Admin";

      await sendGmailHTML(
        fromName,
        envelope.to,
        subject,
        body,
        token,
        envelope.cc,
        attachments,
        signatureImage || undefined
      );

      onAlert("Gmail direct message successfully dispatched!", "success");
      resetForm();
    } catch (err: any) {
      onAlert("Sending failed: " + err.message, "error");
    } finally {
      setIsProcessing(false);
    }
  };

  const resetForm = () => {
    setCustomerName("");
    setOrderNumbers("");
    setLeadIdUrl("");
    setCaseOverview("");
    setCallSummary("");
    setRefundAmount("");
    setManagerReview("");
    setLawPhone("");
    setLawEmail("");
    setLawLeadId("");
    setLawAgency("");
    setLawOfficer("");
    setLawOfficerContact("");
    setLawSummary("");
    setLawActionTaken("");
    setRecPhone("");
    setRecEmail("");
    setRecLeadId("");
    setRecReason("");
    setSignatureImage(null);
    setAttachments([]);
    setSelectedTo([]);
    setSelectedCc([]);
    setAdditionalTo("");
    setAdditionalCc("");
  };

  return (
    <div className="bg-emerald-50/95 dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-xl font-sans text-slate-900 dark:text-slate-100 max-w-4xl mx-auto">
      {/* Tab controls */}
      <div className="flex gap-2 border-b border-gray-200 dark:border-slate-800 pb-3 mb-6 font-bold">
        <button
          onClick={() => {
            setActiveTab("approval");
            resetForm();
          }}
          className={`py-2 px-4 rounded-xl text-xs transition-all ${activeSubTab === "approval" ? "bg-blue-600 text-white shadow" : "hover:bg-slate-50 dark:hover:bg-slate-850"}`}
        >
          Refund Approval Template
        </button>
        <button
          onClick={() => {
            setActiveTab("law");
            resetForm();
          }}
          className={`py-2 px-4 rounded-xl text-xs transition-all ${activeSubTab === "law" ? "bg-red-600 text-white shadow" : "hover:bg-slate-50 dark:hover:bg-slate-850"}`}
        >
          Law Enforcement Template
        </button>
        <button
          onClick={() => {
            setActiveTab("recording");
            resetForm();
          }}
          className={`py-2 px-4 rounded-xl text-xs transition-all ${activeSubTab === "recording" ? "bg-amber-600 text-white shadow" : "hover:bg-slate-50 dark:hover:bg-slate-850"}`}
        >
          Call Recording Template
        </button>
      </div>

      <div className="space-y-6">
        {/* Supervisor Selector block */}
        <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-805 p-5 rounded-2xl">
          <h4 className="font-bold text-xs uppercase text-slate-400 mb-3 tracking-widest flex items-center justify-between">
            <span>Prepared By (Supervisor alias authorization):</span>
            <button
              onClick={loadSupervisorsList}
              className="text-indigo-500 hover:text-indigo-700 hover:underline"
            >
              Refresh Aliases
            </button>
          </h4>
          {loadingSups ? (
            <p className="text-center font-bold text-xs py-4">Polling Supervisor aliases...</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              {supervisors.map((sup, idx) => (
                <div
                  key={sup.email}
                  onClick={() => setChosenSupIdx(idx)}
                  className={`border-2 rounded-xl p-3.5 cursor-pointer text-left transition-all ${chosenSupIdx === idx ? "border-indigo-650 bg-indigo-50/20" : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"}`}
                >
                  <strong className="text-sm block">{sup.name}</strong>
                  <span className="text-[10px] opacity-75">{sup.email}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recipients checkblocks */}
        <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 p-5 rounded-2xl text-left space-y-4">
          <div>
            <label className="text-xs font-bold uppercase text-slate-450 tracking-wider">Default Ops Recipients List:</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 mt-2">
              {recipientsList.map((rec, i) => (
                <div
                  key={i}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 rounded-xl flex items-center justify-between text-xs"
                >
                  <div>
                    <strong className="block leading-tight">{rec.name}</strong>
                    <span className="opacity-75 text-[9px] block truncate">{rec.email}</span>
                  </div>
                  <div className="flex flex-col gap-1 text-[10px]">
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedTo.includes(rec.email)}
                        onChange={() => toggleRecipient(rec.email, "to")}
                      />
                      To
                    </label>
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedCc.includes(rec.email)}
                        onChange={() => toggleRecipient(rec.email, "cc")}
                      />
                      Cc
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="flex flex-col gap-1">
              <label className="text-[10px] uppercase font-bold text-slate-400">Additional To (commas separated):</label>
              <input
                type="text"
                value={additionalTo}
                onChange={e => setAdditionalTo(e.target.value)}
                placeholder="extra@marketing.com"
                className="p-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg text-xs"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[10px] uppercase font-bold text-slate-400">Additional Cc (commas separated):</label>
              <input
                type="text"
                value={additionalCc}
                onChange={e => setAdditionalCc(e.target.value)}
                placeholder="cc@marketing.com"
                className="p-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg text-xs"
              />
              {ccSuggestions && ccSuggestions.length > 0 && (
                <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                  <span className="text-[10px] text-slate-500 font-bold uppercase">Quick add CC:</span>
                  <select
                    onChange={(e) => {
                      const val = e.target.value;
                      if (!val) return;
                      if (additionalCc) {
                        const parts = additionalCc.split(",").map(p => p.trim()).filter(Boolean);
                        if (!parts.includes(val)) parts.push(val);
                        setAdditionalCc(parts.join(", "));
                      } else {
                        setAdditionalCc(val);
                      }
                      e.target.value = "";
                    }}
                    className="p-1 px-2 border rounded-lg text-[10px] bg-slate-50 dark:bg-slate-900 cursor-pointer text-slate-650 font-bold focus:outline-none"
                  >
                    <option value="">-- Choose CC to append --</option>
                    {ccSuggestions.map((item, idx) => (
                      <option key={idx} value={item.email}>
                        {item.name ? `${item.name} (${item.email})` : item.email}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* INPUT FORM FIELDS (REFUND TAB COMPOSER) */}
        {activeSubTab === "approval" && (
          <div className="bg-white dark:bg-slate-950 border border-slate-250 dark:border-slate-800 p-6 rounded-2xl text-left space-y-4">
            <h3 className="font-bold text-slate-700 dark:text-slate-300 text-sm uppercase border-b pb-2 tracking-wide flex items-center gap-1">
              <i className="fas fa-user-circle text-blue-500" /> 1. Customer profile and values definitions
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold uppercase text-slate-400">Customer Full Name *</label>
                <input
                  type="text"
                  value={customerName}
                  onChange={e => setCustomerName(e.target.value)}
                  placeholder="e.g. John Doe"
                  className="p-3 border-2 border-slate-200 dark:border-slate-800 rounded-xl text-sm"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold uppercase text-slate-400">Order number(s) *</label>
                <input
                  type="text"
                  value={orderNumbers}
                  onChange={e => setOrderNumbers(e.target.value)}
                  placeholder="#12345"
                  className="p-3 border-2 border-slate-200 dark:border-slate-800 rounded-xl text-sm"
                />
              </div>
              <div className="flex flex-col gap-1 sm:col-span-2">
                <label className="text-xs font-bold uppercase text-slate-400">Lead ID URL</label>
                <input
                  type="url"
                  value={leadIdUrl}
                  onChange={e => setLeadIdUrl(e.target.value)}
                  placeholder="https://crm.company.com/lead/12345"
                  className="p-3 border-2 border-slate-200 dark:border-slate-800 rounded-xl text-sm"
                />
              </div>
            </div>

            <h3 className="font-bold text-slate-700 dark:text-slate-300 text-sm uppercase border-b pb-2 pt-4 tracking-wide flex items-center gap-1">
              <i className="fas fa-file-invoice-dollar text-orange-500" /> 2. Refund explanation overview
            </h3>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-bold uppercase text-slate-400">Detailed Case Overview *</label>
              <textarea
                value={caseOverview}
                onChange={e => setCaseOverview(e.target.value)}
                placeholder="Explain why the refund is justified..."
                className="p-3 border-2 border-slate-200 dark:border-slate-800 rounded-xl h-24 text-sm"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                <button
                  onClick={() => setCaseOverview(prev => prev + "Customer contacted CS requesting a refund for a transaction charged on ")}
                  className="bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-350 p-1.5 px-3 rounded text-[10px] font-bold"
                >
                  Insert template overview...
                </button>
              </div>
            </div>

            <h3 className="font-bold text-slate-700 dark:text-slate-300 text-sm uppercase border-b pb-2 pt-4 tracking-wide flex items-center gap-1">
              <i className="fas fa-headphones text-green-500" /> 3. Call handling review
            </h3>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-bold uppercase text-slate-400">Detailed Call Summary *</label>
              <textarea
                value={callSummary}
                onChange={e => setCallSummary(e.target.value)}
                placeholder="Summarize the verbal verification and education sequence..."
                className="p-3 border-2 border-slate-200 dark:border-slate-800 rounded-xl h-24 text-sm"
              />
            </div>

            <h3 className="font-bold text-slate-700 dark:text-slate-300 text-sm uppercase border-b pb-2 pt-4 tracking-wide flex items-center gap-1">
              <i className="fas fa-user-shield text-red-500" /> 4. Authorization parameters
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold uppercase text-slate-400">Refund value requested ($) *</label>
                <input
                  type="text"
                  value={refundAmount}
                  onChange={e => setRefundAmount(e.target.value)}
                  placeholder="$39.95"
                  className="p-3 border-2 border-slate-200 dark:border-slate-800 rounded-xl text-sm font-bold text-red-600"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold uppercase text-slate-400">CS Manager review *</label>
                <select
                  value={managerReview}
                  onChange={e => setManagerReview(e.target.value)}
                  className="p-3 border-2 border-slate-200 dark:border-slate-800 rounded-xl text-sm"
                >
                  <option value="">-- Choose Manager reviewer --</option>
                  <option value="Maria Cano">Maria Cano</option>
                  <option value="Jennifer Norris">Jennifer Norris</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {/* INPUT FORM FIELDS (LAW ENFORCEMENT COMPOSER) */}
        {activeSubTab === "law" && (
          <div className="bg-white dark:bg-slate-950 border border-slate-250 dark:border-slate-850 p-6 rounded-2xl text-left space-y-4">
            <h3 className="font-bold text-slate-700 dark:text-slate-300 text-sm uppercase border-b pb-2 tracking-wide flex items-center gap-1">
              <i className="fas fa-file-signature text-red-650" /> Law Enforcement Contacts overview
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold uppercase text-slate-400">Client Name *</label>
                <input
                  type="text"
                  value={customerName}
                  onChange={e => setCustomerName(e.target.value)}
                  placeholder="e.g. John Doe"
                  className="p-3 border-2 border-slate-200 dark:border-slate-800 rounded-xl text-sm"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold uppercase text-slate-400">Phone</label>
                <input
                  type="text"
                  value={lawPhone}
                  onChange={e => setLawPhone(e.target.value)}
                  placeholder="(555) 123-4567"
                  className="p-3 border-2 border-slate-200 dark:border-slate-800 rounded-xl text-sm"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold uppercase text-slate-400">Email</label>
                <input
                  type="email"
                  value={lawEmail}
                  onChange={e => setLawEmail(e.target.value)}
                  placeholder="client@mail.com"
                  className="p-3 border-2 border-slate-200 dark:border-slate-800 rounded-xl text-sm"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold uppercase text-slate-400">Order Numbers</label>
                <input
                  type="text"
                  value={orderNumbers}
                  onChange={e => setOrderNumbers(e.target.value)}
                  placeholder="#12345"
                  className="p-3 border-2 border-slate-200 dark:border-slate-800 rounded-xl text-sm"
                />
              </div>
              <div className="flex flex-col gap-1 sm:col-span-2">
                <label className="text-xs font-bold uppercase text-slate-400">Lead ID URL</label>
                <input
                  type="text"
                  value={lawLeadId}
                  onChange={e => setLawLeadId(e.target.value)}
                  placeholder="lead ID URL link"
                  className="p-3 border-2 border-slate-200 dark:border-slate-800 rounded-xl text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold uppercase text-slate-400">Police/Law Agency Name *</label>
                <input
                  type="text"
                  value={lawAgency}
                  onChange={e => setLawAgency(e.target.value)}
                  placeholder="Sheriff Office"
                  className="p-3 border-2 border-slate-200 dark:border-slate-800 rounded-xl text-sm"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold uppercase text-slate-400">Officer/Rank Representative *</label>
                <input
                  type="text"
                  value={lawOfficer}
                  onChange={e => setLawOfficer(e.target.value)}
                  placeholder="Rank / Officer"
                  className="p-3 border-2 border-slate-200 dark:border-slate-800 rounded-xl text-sm"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1 pt-2">
              <label className="text-xs font-bold uppercase text-slate-400">Officer Badge/Contacts coordinates</label>
              <input
                type="text"
                value={lawOfficerContact}
                onChange={e => setLawOfficerContact(e.target.value)}
                placeholder="Ph / Mail"
                className="p-3 border-2 border-slate-200 dark:border-slate-800 rounded-xl text-sm"
              />
            </div>

            <div className="flex flex-col gap-1 pt-2">
              <label className="text-xs font-bold uppercase text-slate-400">Summary description of interaction *</label>
              <textarea
                value={lawSummary}
                onChange={e => setLawSummary(e.target.value)}
                placeholder="State the reasons or details of contact..."
                className="p-3 border-2 border-slate-200 dark:border-slate-800 rounded-xl h-24 text-sm"
              />
            </div>

            <div className="flex flex-col gap-1 pt-2">
              <label className="text-xs font-bold uppercase text-slate-400">Action taken steps *</label>
              <textarea
                value={lawActionTaken}
                onChange={e => setLawActionTaken(e.target.value)}
                placeholder="Describe actions taken (retained program cuts/voids)..."
                className="p-3 border-2 border-slate-200 dark:border-slate-800 rounded-xl h-20 text-sm"
              />
            </div>
          </div>
        )}

        {/* INPUT FORM FIELDS (CALL RECORDINGS REQUEST) */}
        {activeSubTab === "recording" && (
          <div className="bg-white dark:bg-slate-950 border border-slate-250 dark:border-slate-850 p-6 rounded-2xl text-left space-y-4">
            <h3 className="font-bold text-slate-700 dark:text-slate-300 text-sm uppercase border-b pb-2 tracking-wide flex items-center gap-1">
              <i className="fas fa-microphone-alt text-amber-500" /> CX Call Recordings extraction coordinates
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold uppercase text-slate-400">Client Profile Name *</label>
                <input
                  type="text"
                  value={customerName}
                  onChange={e => setCustomerName(e.target.value)}
                  placeholder="e.g. John Doe"
                  className="p-3 border-2 border-slate-200 dark:border-slate-800 rounded-xl text-sm"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold uppercase text-slate-400">Phone</label>
                <input
                  type="text"
                  value={recPhone}
                  onChange={e => setRecPhone(e.target.value)}
                  placeholder="Ph"
                  className="p-3 border-2 border-slate-200 dark:border-slate-800 rounded-xl text-sm"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold uppercase text-slate-400">Email Address</label>
                <input
                  type="email"
                  value={recEmail}
                  onChange={e => setRecEmail(e.target.value)}
                  placeholder="Mail"
                  className="p-3 border-2 border-slate-200 dark:border-slate-800 rounded-xl text-sm"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold uppercase text-slate-400">Order Numbers</label>
                <input
                  type="text"
                  value={orderNumbers}
                  onChange={e => setOrderNumbers(e.target.value)}
                  placeholder="#12345"
                  className="p-3 border-2 border-slate-200 dark:border-slate-800 rounded-xl text-sm"
                />
              </div>
              <div className="flex flex-col gap-1 sm:col-span-2">
                <label className="text-xs font-bold uppercase text-slate-400">Lead ID</label>
                <input
                  type="text"
                  value={recLeadId}
                  onChange={e => setRecLeadId(e.target.value)}
                  placeholder="Lead ID"
                  className="p-3 border-2 border-slate-200 dark:border-slate-800 rounded-xl text-sm"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1 pt-2">
              <label className="text-xs font-bold uppercase text-slate-400">Reason for Recordings request *</label>
              <textarea
                value={recReason}
                onChange={e => setRecReason(e.target.value)}
                placeholder="Stated reasons for calling context retrieval..."
                className="p-3 border-2 border-slate-200 dark:border-slate-800 rounded-xl h-24 text-sm"
              />
            </div>

            <div className="pt-2 flex items-center gap-2">
              <input
                type="checkbox"
                id="recCcJenn"
                checked={recCcJenn}
                onChange={e => setRecCcJenn(e.target.checked)}
                className="w-4 h-4 rounded text-amber-500"
              />
              <label htmlFor="recCcJenn" className="text-xs font-bold text-amber-700 dark:text-amber-500 cursor-pointer">
                📌 Always CC Jenn (jen@agmarketingflorida.com) relative to visible transparency rules
              </label>
            </div>
          </div>
        )}

        {/* SIGNATURE CONFIGURATION & DRAG-DROP DRIVER */}
        <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 p-5 rounded-2xl flex flex-col md:flex-row gap-4 items-center justify-between">
          <div className="flex-1 text-left w-full">
            <h4 className="font-bold text-xs uppercase text-slate-400 mb-1.5 tracking-widest">
              Manager / Supervisor Signature
            </h4>
            <div className="border-2 border-dashed border-slate-300 hover:border-indigo-500 rounded-xl p-4 bg-white dark:bg-slate-900 text-center text-xs relative cursor-pointer">
              <i className="fas fa-signature text-xl text-slate-400 mb-1 block" />
              <span>Click to upload png inline signature</span>
              <input
                type="file"
                accept="image/*"
                onChange={handleSignatureDrop}
                className="absolute inset-0 opacity-0 cursor-pointer"
              />
            </div>
          </div>

          {signatureImage && (
            <div className="bg-white dark:bg-slate-905 border border-slate-200 max-w-[200px] p-2 rounded-lg text-center flex flex-col items-center">
              <img src={signatureImage} alt="Uploaded inline signature" className="max-h-12 max-w-full" />
              <button
                onClick={() => setSignatureImage(null)}
                className="text-[9px] font-bold text-red-500 hover:underline mt-1.5 uppercase"
              >
                Clear Signature
              </button>
            </div>
          )}
        </div>

        {/* FILE DETECTORS ATTACHMENT CARD */}
        <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 p-5 rounded-2xl text-left">
          <h4 className="font-bold text-xs uppercase text-slate-440 mb-3 tracking-widest">
            Documents attachments list:
          </h4>
          <div className="border-2 border-dashed border-slate-300 hover:border-indigo-650 rounded-xl p-5 bg-white dark:bg-slate-900 text-center text-xs relative cursor-pointer mb-3">
            <i className="fas fa-file-upload text-2xl text-slate-400 mb-2 block" />
            <span className="font-bold block mb-0.5">Click or drop attachments here</span>
            <span className="opacity-75 text-[10px]">Max 25MB combined files</span>
            <input type="file" multiple onChange={handleAttachmentUpload} className="absolute inset-0 opacity-0 cursor-pointer" />
          </div>

          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {attachments.map((att, idx) => (
                <div
                  key={idx}
                  className="bg-indigo-50 dark:bg-slate-850 border border-indigo-200 dark:border-slate-800 p-2 text-xs rounded-xl flex items-center gap-2"
                >
                  <i className="fas fa-file-pdf text-red-500" />
                  <span className="truncate max-w-[140px] font-semibold">{att.name}</span>
                  <button
                    onClick={() => setAttachments(prev => prev.filter((_, idx2) => idx2 !== idx))}
                    className="text-red-500 font-bold ml-1.5"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* CORE DISPATCH ENVELOP ACTIONS PANEL */}
        <div className="flex flex-col sm:flex-row gap-3 pt-6 border-t border-slate-200 dark:border-slate-800 justify-end">
          <button
            onClick={handleCreateDraft}
            disabled={isProcessing}
            className="flex-1 max-w-[200px] border-2 border-slate-300 hover:border-slate-400 text-slate-700 dark:text-slate-200 dark:border-slate-700 bg-white dark:bg-slate-850 font-bold py-3.5 px-6 rounded-2xl transition-all flex items-center justify-center gap-1.5 text-sm"
          >
            {isProcessing ? <i className="fas fa-spinner fa-spin" /> : <i className="fas fa-save" />}{" "}
            Save Gmail Draft
          </button>
          <button
            onClick={handleSendEmail}
            disabled={isProcessing}
            className="flex-1 max-w-[240px] bg-gradient-to-r from-blue-650 to-blue-800 hover:from-blue-700 hover:to-blue-900 text-white font-bold py-3.5 px-6 rounded-2xl transition-all shadow-md flex items-center justify-center gap-1.5 text-sm"
          >
            {isProcessing ? <i className="fas fa-spinner fa-spin" /> : <i className="fas fa-paper-plane" />}{" "}
            Send Email Direct
          </button>
        </div>
      </div>
    </div>
  );
}
