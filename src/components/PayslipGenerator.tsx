import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { 
  getPayslipSheetReps, 
  PayslipRepData, 
  sendGmailHTML, 
  logEmailHistory,
  PAYSLIP_DETAILS_SHEET_ID 
} from "../services/googleService";
import jsPDF from "jspdf";
import { html2canvasSafe } from "../utils/html2canvasSafe";
import agMarketingLogo from "../assets/ag-marketing-logo-lockup.png";

interface PayslipGeneratorProps {
  token: string | null;
  supervisorName: string;
  supervisorEmail: string;
  triggerAlert: (message: string, type?: "success" | "error" | "info") => void;
  lang?: "en" | "es";
}

const PAYSLIP_MANAGER_EMAIL = "mcano@agmarketingflorida.com";

const parseCcAddresses = (value: string): string[] => {
  return value.split(/[;,]/).map(email => email.trim()).filter(Boolean);
};

const isValidEmailAddress = (email: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

const getPayslipCc = (supervisorEmail?: string, additionalCc = ""): string => {
  return Array.from(new Set([supervisorEmail, ...parseCcAddresses(additionalCc)]
    .map(email => email?.trim().toLowerCase())
    .filter((email): email is string => !!email && isValidEmailAddress(email))))
    .join(", ");
};

export const PayslipGenerator: React.FC<PayslipGeneratorProps> = ({
  token,
  supervisorName,
  triggerAlert
}) => {
  const [loading, setLoading] = useState<boolean>(false);
  const [customSheetId, setCustomSheetId] = useState<string>(() => {
    return localStorage.getItem("agm_payslip_custom_sheet_id") || PAYSLIP_DETAILS_SHEET_ID;
  });
  const [tabs, setTabs] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<string>("");
  const [customMonthYear, setCustomMonthYear] = useState<string>("");
  const [reps, setReps] = useState<PayslipRepData[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  
  // Helper for dynamic month/year options (infinite future generator)
  const currentYearNum = new Date().getFullYear();
  const currentDynamicMonthYear = new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const presetMonthYears: string[] = [];
  // Generate presets starting from 2024 to currentYear + 15
  for (let y = 2024; y <= currentYearNum + 15; y++) {
    for (const m of ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]) {
      presetMonthYears.push(`${m} ${y}`);
    }
  }
  // Custom email composition
  const [emailSubject, setEmailSubject] = useState<string>("AG Marketing - Payslip for {{Month}}");
  const [emailBody, setEmailBody] = useState<string>(
    "Dear {{FirstName}},\n\nPlease find attached your payslip for {{Month}}.\n\nKindly review and acknowledge receipt.\n\nIf you have any questions regarding your payment, please don't hesitate to reach out."
  );
  const [ccEmails, setCcEmails] = useState<string>(PAYSLIP_MANAGER_EMAIL);
  const [signatureImg, setSignatureImg] = useState<string | null>(() => {
    return localStorage.getItem("agm_email_signature_img") || null;
  });

  // Helper to build formatted email HTML matching AG Marketing Internal Memo
  const buildFormattedEmailHTML = (
    repName: string,
    rawMonth: string,
    rawBody: string,
    sigImg: string | null
  ): string => {
    const firstName = repName.split(" ")[0] || repName;
    const cleanMonth = (rawMonth || "Current Period")
      .replace(/\s*payslip.*$/i, "")
      .replace(/\.\.*$/g, "")
      .trim() || "Current Period";

    const parsedBody = rawBody
      .replace(/\{\{FirstName\}\}/g, firstName)
      .replace(/\{\{FullName\}\}/g, repName)
      .replace(/\{\{Month\}\}/g, cleanMonth);

    // Clean up greeting at beginning if present to avoid duplication
    let contentText = parsedBody.replace(/^(Dear|Hello)\s+[^,\n]+,\s*/i, "");

    // Clean up sign-off / complimentary close at end if present to avoid duplication
    contentText = contentText.replace(/(Best\s+regards|Regards|Sincerely|Thanks|Best),?\s*(AG\s+Marketing\s+Operations\s*(Team)?)?\s*$/i, "").trim();

    const paragraphs = contentText
      .trim()
      .split(/\n\s*\n/)
      .map(p => `<p style="margin: 0 0 12px 0; font-family: Arial, sans-serif; font-size: 13.5px; color: #334155; line-height: 1.65;">${p.replace(/\n/g, "<br/>")}</p>`)
      .join("");

    return `
      <div style="max-width: 600px; margin: 0 auto; font-family: Arial, sans-serif; color: #1e293b; background-color: #ffffff; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05);">
        <!-- Centralized Header -->
        <div style="text-align: center; margin-bottom: 20px;">
          <h2 style="margin: 0; font-family: Arial, sans-serif; font-size: 18px; font-weight: 800; color: #0B213F; letter-spacing: 0.5px; text-transform: uppercase;">
            AG MARKETING INTERNAL MEMO
          </h2>
          <div style="height: 2px; background-color: #0B213F; width: 100%; margin-top: 8px;"></div>
        </div>

        <!-- Cycle Period -->
        <div style="color: #D97706; font-weight: 700; font-size: 14px; margin-bottom: 14px; font-family: Arial, sans-serif;">
          Cycle Period: ${cleanMonth}
        </div>

        <!-- Greeting -->
        <div style="font-weight: 700; font-size: 14px; color: #1E293B; margin-bottom: 14px; font-family: Arial, sans-serif;">
          Hello ${firstName},
        </div>

        <!-- Styled Card Box Matching Reference Image -->
        <div style="background-color: #F0F7FF; border-left: 4px solid #0B213F; border-radius: 6px; padding: 20px 22px; margin-bottom: 22px;">
          ${paragraphs}
        </div>

        <!-- Separator -->
        <hr style="border: none; border-top: 1px solid #E2E8F0; margin: 22px 0 16px 0;" />

        <!-- Complimentary Close -->
        <div style="font-family: Arial, sans-serif; font-size: 13px; color: #64748b; margin-bottom: 4px;">
          Regards,
        </div>
        <div style="font-family: Arial, sans-serif; font-size: 14.5px; font-weight: 800; color: #0F172A; margin-bottom: 6px;">
          AG Marketing
        </div>

        <!-- Image Signature -->
        ${
          sigImg
            ? `<div style="margin-top: 10px;"><img src="${sigImg}" alt="Email Signature" style="max-height: 80px; max-width: 260px; display: block; object-fit: contain;" /></div>`
            : ""
        }
      </div>
    `;
  };

  // Preview & Processing state
  const [previewRepId, setPreviewRepId] = useState<string | null>(null);
  const [generatingPdfId, setGeneratingPdfId] = useState<string | null>(null);
  const [sendingEmailId, setSendingEmailId] = useState<string | null>(null);
  const [bulkSending, setBulkSending] = useState<boolean>(false);
  const [bulkProgress, setBulkProgress] = useState<{ current: number; total: number; sent: number; failed: number } | null>(null);
  const [bulkResults, setBulkResults] = useState<{ name: string; email: string; status: "sent" | "failed"; error?: string }[] | null>(null);
  const [bulkActionPrompt, setBulkActionPrompt] = useState<{
    action: "download" | "email";
    selectedIds: string[];
    availableIds: string[];
    emails: Record<string, string>;
    single?: boolean;
  } | null>(null);

  // Session sent history tracker
  const [sentHistory, setSentHistory] = useState<{ [key: string]: { timestamp: string; email: string; repName: string } }>({});

  // Double-send prompt modal state
  const [doubleSendPrompt, setDoubleSendPrompt] = useState<{
    isOpen: boolean;
    rep?: PayslipRepData;
    isBulk?: boolean;
    bulkAlreadySent?: PayslipRepData[];
    bulkNewReps?: PayslipRepData[];
    onConfirmSingle?: () => void;
    onConfirmBulkAll?: () => void;
    onConfirmBulkSkip?: () => void;
  } | null>(null);

  // System processing overlay modal state
  const [systemOverlay, setSystemOverlay] = useState<{
    active: boolean;
    title: string;
    subtitle: string;
    icon?: string;
    progress?: { current: number; total: number; sent: number; failed: number };
    currentRepName?: string;
  } | null>(null);

  // Success modal state
  const [successModal, setSuccessModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    repName?: string;
    repEmail?: string;
    type: "single_email" | "pdf_download" | "bulk_email";
    bulkResults?: { name: string; email: string; status: "sent" | "failed"; error?: string }[];
  } | null>(null);

  // Hidden/Offscreen DOM refs for capturing canvas
  const cardRefs = useRef<{ [key: string]: HTMLDivElement | null }>({});

  // Helper currency formatter
  const formatCurrency = (val: string | number | undefined): string => {
    if (val === undefined || val === null || val === "" || val === "-") return "-";
    const str = String(val).trim();
    if (str === "-") return "-";
    const num = parseFloat(str.replace(/[^0-9.-]/g, ""));
    if (isNaN(num)) return str;
    return `$${num.toFixed(2)}`;
  };

  // Load data from Google Sheet
  const fetchSheetData = async (tabToLoad?: string, overrideSheetId?: string) => {
    if (!token) {
      triggerAlert("Please connect your Google Account to fetch payslip details from Sheet.", "error");
      return;
    }
    const targetSheetId = (overrideSheetId !== undefined ? overrideSheetId : customSheetId).trim() || PAYSLIP_DETAILS_SHEET_ID;
    localStorage.setItem("agm_payslip_custom_sheet_id", targetSheetId);
    setLoading(true);
    setBulkResults(null);
    try {
      const res = await getPayslipSheetReps(token, tabToLoad, targetSheetId);
      if (res.success && res.reps) {
        const overrideMonth = customMonthYear.trim();
        const mappedReps = res.reps.map(r => ({
          ...r,
          month: overrideMonth || r.month
        }));
        setReps(mappedReps);
        setSelectedIds(mappedReps.map(r => r.id));
        if (mappedReps.length > 0) {
          setPreviewRepId(mappedReps[0].id);
        }
        if (res.tabs) setTabs(res.tabs);
        if (res.activeTab) setActiveTab(res.activeTab);
        triggerAlert(`Extracted ${mappedReps.length} representatives from tab "${res.activeTab || 'Sheet1'}".`, "success");
      } else {
        triggerAlert(`Failed to extract data: ${res.error || 'Unknown error'}`, "error");
      }
    } catch (err: any) {
      triggerAlert(`Error extracting sheet data: ${err.message || String(err)}`, "error");
    } finally {
      setLoading(false);
    }
  };

  const handleCustomMonthChange = (val: string) => {
    setCustomMonthYear(val);
    if (val.trim()) {
      setReps(prev => prev.map(r => ({ ...r, month: val.trim() })));
    } else if (activeTab) {
      setReps(prev => prev.map(r => ({ ...r, month: activeTab })));
    }
  };

  useEffect(() => {
    if (token) {
      fetchSheetData();
    }
  }, [token]);

  // Toggle BBB 5 Star Reviews for a specific rep
  const toggleBBBReview = (repId: string) => {
    setReps(prev =>
      prev.map(r => {
        if (r.id !== repId) return r;
        const nextIncluded = !r.includeBBBReview;
        const count = nextIncluded ? (r.bbbCount && r.bbbCount > 0 ? r.bbbCount : 1) : 0;
        return {
          ...r,
          includeBBBReview: nextIncluded,
          bbbCount: count,
          bbbReviewAmount: `$${(count * 5).toFixed(2)}`
        };
      })
    );
  };

  // Update BBB Review Count ($5 each)
  const updateBBBCount = (repId: string, count: number) => {
    const safeCount = Math.max(0, count);
    setReps(prev =>
      prev.map(r => {
        if (r.id !== repId) return r;
        const includeBBBReview = safeCount > 0;
        const totalAmt = `$${(safeCount * 5).toFixed(2)}`;
        return {
          ...r,
          bbbCount: safeCount,
          includeBBBReview,
          bbbReviewAmount: totalAmt
        };
      })
    );
  };

  // Toggle selection checkbox for a rep
  const toggleSelectRep = (repId: string) => {
    setSelectedIds(prev =>
      prev.includes(repId) ? prev.filter(id => id !== repId) : [...prev, repId]
    );
  };

  const selectAllReps = () => setSelectedIds(reps.map(r => r.id));
  const deselectAllReps = () => setSelectedIds([]);

  // Generate PDF object from DOM element
  const generatePdfBlob = async (repId: string): Promise<{ pdf: jsPDF; base64: string; filename: string }> => {
    const el = cardRefs.current[repId];
    if (!el) {
      throw new Error("Payslip card element not found for rendering.");
    }

    const rep = reps.find(r => r.id === repId);
    const repName = rep ? rep.name : "Representative";
    const month = rep ? rep.month : "Payslip";

    // Ensure the bundled logo is decoded before html2canvas clones the card.
    await Promise.all(Array.from(el.querySelectorAll("img")).map(image => image.decode().catch(() => undefined)));

    // Capture at print quality while keeping canvas memory use manageable.
    const canvas = await Promise.race([
      html2canvasSafe(el, {
        scale: 2.5,
        useCORS: true,
        logging: false,
        backgroundColor: "#ffffff"
      }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("PDF generation timed out. Please try again.")), 15000)
      )
    ]);

    // Use JPEG with 0.82 quality to dramatically compress payload size from ~8MB down to ~150KB
    const imgData = canvas.toDataURL("image/jpeg", 0.82);
    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4"
    });

    // Fit the complete payslip inside the printable A4 area.
    const pageWidth = 210;
    const pageHeight = 297;
    const margin = 15;
    const maxImgWidth = pageWidth - margin * 2;
    const maxImgHeight = pageHeight - margin * 2;
    const imageScale = Math.min(maxImgWidth / canvas.width, maxImgHeight / canvas.height);
    const imgWidth = canvas.width * imageScale;
    const imgHeight = canvas.height * imageScale;
    const imageX = (pageWidth - imgWidth) / 2;
    const imageY = (pageHeight - imgHeight) / 2;

    pdf.addImage(imgData, "JPEG", imageX, imageY, imgWidth, imgHeight, undefined, "FAST");

    const base64 = pdf.output("datauristring").split(",")[1];
    const cleanRepName = (repName || "Representative").replace(/[\\/:*?"<>|]/g, "").trim();
    const cleanMonth = (month || "Current Period")
      .replace(/\s*payslip.*$/i, "")
      .replace(/\.\.*$/g, "")
      .replace(/[\\/:*?"<>|]/g, "")
      .trim() || "Current Period";

    const filename = `${cleanRepName} - ${cleanMonth} - AGM Payslip.pdf`;

    return { pdf, base64, filename };
  };

  // Re-verify corporate email addresses from Rep List tab (Sheet 1BMrFqjehyon1-mDZe5hFZHSXdK6qnlRzkGu8Ecvr3pI)
  const handleVerifyEmailsWithRepList = async () => {
    if (!token) {
      triggerAlert("Google Auth token missing. Please sign in with Google.", "error");
      return;
    }
    setSystemOverlay({
      active: true,
      title: "Cross-Checking Corporate Emails...",
      subtitle: "Connecting to Rep List tab in Sheet 1BMrFqjehyon1-mDZe5hFZHSXdK6qnlRzkGu8Ecvr3pI...",
      icon: "fa-sync fa-spin"
    });
    try {
      const res = await getPayslipSheetReps(token, activeTab, customSheetId || PAYSLIP_DETAILS_SHEET_ID);
      if (res.success && res.reps) {
        let updatedCount = 0;
        const mapById = new Map(res.reps.map(r => [r.id, r]));
        setReps(prev =>
          prev.map(r => {
            const fresh = mapById.get(r.id);
            if (fresh && fresh.email && fresh.email !== r.email) {
              updatedCount++;
              return {
                ...r,
                email: fresh.email,
                emailMatchSource: fresh.emailMatchSource,
                emailMatchConfidence: fresh.emailMatchConfidence,
                matchedRepListName: fresh.matchedRepListName
              };
            }
            return {
              ...r,
              emailMatchSource: fresh?.emailMatchSource || r.emailMatchSource,
              emailMatchConfidence: fresh?.emailMatchConfidence || r.emailMatchConfidence,
              matchedRepListName: fresh?.matchedRepListName || r.matchedRepListName
            };
          })
        );
        triggerAlert(`Verified ${reps.length} representatives against Rep List Sheet. ${updatedCount} email(s) updated.`, "success");
      } else {
        triggerAlert("Could not verify Rep List sheet. Please check permissions.", "error");
      }
    } catch (err: any) {
      triggerAlert(`Error cross-checking Rep List: ${err.message || String(err)}`, "error");
    } finally {
      setSystemOverlay(null);
    }
  };

  // Single Rep PDF Download
  const executeDownloadPdf = async (rep: PayslipRepData) => {
    setGeneratingPdfId(rep.id);
    setSystemOverlay({
      active: true,
      title: "Generating PDF Payslip...",
      subtitle: `Compiling PDF document for ${rep.name}...`,
      icon: "fa-file-pdf",
      currentRepName: rep.name
    });
    try {
      const { pdf, filename } = await generatePdfBlob(rep.id);
      pdf.save(filename);
      setSystemOverlay(null);
      setSuccessModal({
        isOpen: true,
        title: "✅ PDF Downloaded Successfully",
        message: `The PDF payslip document (${filename}) for ${rep.name} was downloaded.`,
        repName: rep.name,
        type: "pdf_download"
      });
    } catch (err: any) {
      setSystemOverlay(null);
      triggerAlert(`Failed to generate PDF: ${err.message || String(err)}`, "error");
    } finally {
      setGeneratingPdfId(null);
    }
  };

  const openBulkActionPrompt = (action: "download" | "email", targetIds = selectedIds, single = false) => {
    if (targetIds.length === 0) {
      triggerAlert(action === "download" ? "Please select at least one rep to download." : "Please select at least one representative to email.", "error");
      return;
    }

    setBulkActionPrompt({
      action,
      selectedIds: [...targetIds],
      availableIds: single ? [...targetIds] : reps.map(rep => rep.id),
      emails: Object.fromEntries(reps.map(rep => [rep.id, rep.email])),
      single
    });
  };

  // Bulk Download selected PDFs
  const handleBulkDownload = () => openBulkActionPrompt("download");
  const handleDownloadPdf = (rep: PayslipRepData) => openBulkActionPrompt("download", [rep.id], true);

  const executeBulkDownload = async (selectedReps: PayslipRepData[]) => {
    setLoading(true);
    setSystemOverlay({
      active: true,
      title: "Downloading Selected PDFs...",
      subtitle: `Generating PDF documents for ${selectedReps.length} representatives...`,
      icon: "fa-file-pdf"
    });

    let downloadedCount = 0;
    for (const rep of selectedReps) {
      try {
        const { pdf, filename } = await generatePdfBlob(rep.id);
        pdf.save(filename);
        downloadedCount++;
        await new Promise(res => setTimeout(res, 400));
      } catch (err) {
        console.error(`Error downloading PDF for ${rep.name}:`, err);
      }
    }
    setLoading(false);
    setSystemOverlay(null);
    triggerAlert(`Successfully downloaded ${downloadedCount} PDF payslips.`, "success");
  };

  // Single Rep Email Send
  const handleSendSingleEmail = (rep: PayslipRepData) => {
    if (!token) {
      triggerAlert("Google Auth token missing. Please sign in with Google.", "error");
      return;
    }
    openBulkActionPrompt("email", [rep.id], true);
  };

  const executeSendSingleEmail = async (rep: PayslipRepData) => {
    setDoubleSendPrompt(null);
    setSendingEmailId(rep.id);
    setSystemOverlay({
      active: true,
      title: "Sending Payslip Email",
      subtitle: `Delivering PDF payslip to ${rep.name} at corporate email (${rep.email})...`,
      icon: "fa-paper-plane animate-bounce",
      currentRepName: rep.name
    });

    try {
      const { base64, filename } = await generatePdfBlob(rep.id);

      const firstName = rep.name.split(" ")[0] || rep.name;
      const cleanMonth = (rep.month || "Current Period").replace(/\s*payslip.*$/i, "").replace(/\.\.*$/g, "").trim() || "Current Period";
      const parsedSubject = emailSubject
        .replace(/\{\{FirstName\}\}/g, firstName)
        .replace(/\{\{FullName\}\}/g, rep.name)
        .replace(/\{\{Month\}\}/g, cleanMonth)
        .replace(/\{\{TotalPay\}\}/g, String(rep.total));

      const htmlBody = buildFormattedEmailHTML(
        rep.name,
        rep.month || "Current Period",
        emailBody,
        signatureImg
      );
      const cc = getPayslipCc(rep.supervisorEmail, ccEmails);

      await sendGmailHTML(
        supervisorName || "AG Marketing HR",
        rep.email,
        parsedSubject,
        htmlBody,
        token,
        cc,
        [{ name: filename, mimeType: "application/pdf", data: base64 }]
      );

      const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setSentHistory(prev => ({
        ...prev,
        [rep.id]: { timestamp: timeStr, email: rep.email, repName: rep.name },
        [rep.email]: { timestamp: timeStr, email: rep.email, repName: rep.name }
      }));

      try {
        await logEmailHistory({
          supervisor: supervisorName,
          repName: rep.name,
          repEmail: rep.email,
          emailType: "Payslip PDF",
          hasAttachment: "Yes",
          details: `Payslip PDF (${filename}) sent to corporate email ${rep.email} for ${rep.month}`
        }, token);
      } catch (logErr) {
        console.warn("Could not log email history to sheet:", logErr);
      }

      setSystemOverlay(null);
      setSuccessModal({
        isOpen: true,
        title: "🎉 Email Delivered Successfully!",
        message: `The PDF payslip for ${rep.name} was sent to corporate email ${rep.email}.`,
        repName: rep.name,
        repEmail: rep.email,
        type: "single_email"
      });
    } catch (err: any) {
      console.error("Single email error:", err);
      setSystemOverlay(null);
      triggerAlert(`Failed to send email to ${rep.name}: ${err.message || String(err)}`, "error");
    } finally {
      setSendingEmailId(null);
    }
  };

  // Bulk Send Emails to Selected Reps
  const handleBulkSendEmails = () => {
    if (!token) {
      triggerAlert("Google Auth token missing. Please sign in with Google.", "error");
      return;
    }
    openBulkActionPrompt("email");
  };

  const confirmBulkAction = () => {
    if (!bulkActionPrompt) return;
    const targetReps = reps
      .filter(rep => bulkActionPrompt.selectedIds.includes(rep.id))
      .map(rep => ({ ...rep, email: bulkActionPrompt.emails[rep.id]?.trim() || "" }));
    if (targetReps.length === 0) {
      triggerAlert("Select at least one representative to continue.", "error");
      return;
    }

    if (bulkActionPrompt.action === "email") {
      const invalidCc = parseCcAddresses(ccEmails).filter(email => !isValidEmailAddress(email));
      if (invalidCc.length > 0) {
        triggerAlert(`Enter valid CC email address(es): ${invalidCc.join(", ")}.`, "error");
        return;
      }

      const invalid = targetReps.find(rep => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rep.email));
      if (invalid) {
        triggerAlert(`Enter a valid recipient email for ${invalid.name}.`, "error");
        return;
      }
      const invalidSupervisor = targetReps.find(rep =>
        rep.supervisorEmail?.trim() && !isValidEmailAddress(rep.supervisorEmail.trim())
      );
      if (invalidSupervisor) {
        triggerAlert(`Enter a valid supervisor CC email for ${invalidSupervisor.name}, or clear the field.`, "error");
        return;
      }
      setReps(prev => prev.map(rep => {
        const edited = targetReps.find(target => target.id === rep.id);
        return edited ? { ...rep, email: edited.email, emailMatchSource: "Custom Confirmed" } : rep;
      }));
    }

    setSelectedIds(targetReps.map(rep => rep.id));
    setBulkActionPrompt(null);

    if (bulkActionPrompt.action === "download") {
      if (bulkActionPrompt.single) {
        void executeDownloadPdf(targetReps[0]);
        return;
      }
      void executeBulkDownload(targetReps);
      return;
    }

    if (bulkActionPrompt.single) {
      const rep = targetReps[0];
      if (sentHistory[rep.id] || sentHistory[rep.email]) {
        setDoubleSendPrompt({
          isOpen: true,
          rep,
          onConfirmSingle: () => executeSendSingleEmail(rep)
        });
        return;
      }
      void executeSendSingleEmail(rep);
      return;
    }

    const alreadySent = targetReps.filter(r => sentHistory[r.id] || sentHistory[r.email]);
    const newReps = targetReps.filter(r => !sentHistory[r.id] && !sentHistory[r.email]);

    if (alreadySent.length > 0) {
      setDoubleSendPrompt({
        isOpen: true,
        isBulk: true,
        bulkAlreadySent: alreadySent,
        bulkNewReps: newReps,
        onConfirmBulkAll: () => executeBulkSend(targetReps),
        onConfirmBulkSkip: () => executeBulkSend(newReps)
      });
      return;
    }

    void executeBulkSend(targetReps);
  };

  const executeBulkSend = async (targetReps: PayslipRepData[]) => {
    setDoubleSendPrompt(null);
    if (targetReps.length === 0) {
      triggerAlert("No reps selected for broadcast.", "info");
      return;
    }

    setBulkSending(true);
    setBulkResults([]);
    const totalCount = targetReps.length;
    setBulkProgress({ current: 0, total: totalCount, sent: 0, failed: 0 });

    setSystemOverlay({
      active: true,
      title: "Broadcasting Payslip Emails...",
      subtitle: `Starting broadcast to ${totalCount} representatives...`,
      icon: "fa-paper-plane animate-bounce",
      progress: { current: 0, total: totalCount, sent: 0, failed: 0 }
    });

    const results: { name: string; email: string; status: "sent" | "failed"; error?: string }[] = [];

    for (let i = 0; i < targetReps.length; i++) {
      const rep = targetReps[i];
      const currentProg = {
        current: i + 1,
        total: totalCount,
        sent: results.filter(r => r.status === "sent").length,
        failed: results.filter(r => r.status === "failed").length
      };
      setBulkProgress(currentProg);
      setSystemOverlay({
        active: true,
        title: `Broadcasting Email ${i + 1} of ${totalCount}`,
        subtitle: `Delivering payslip to ${rep.name} (${rep.email || 'N/A'})...`,
        icon: "fa-paper-plane animate-bounce",
        progress: currentProg,
        currentRepName: rep.name
      });

      if (!rep.email) {
        results.push({ name: rep.name, email: "N/A", status: "failed", error: "Missing email address" });
        setBulkResults([...results]);
        continue;
      }

      try {
        const { base64, filename } = await generatePdfBlob(rep.id);

        const firstName = rep.name.split(" ")[0] || rep.name;
        const cleanMonth = (rep.month || "Current Period").replace(/\s*payslip.*$/i, "").replace(/\.\.*$/g, "").trim() || "Current Period";
        const parsedSubject = emailSubject
          .replace(/\{\{FirstName\}\}/g, firstName)
          .replace(/\{\{FullName\}\}/g, rep.name)
          .replace(/\{\{Month\}\}/g, cleanMonth)
          .replace(/\{\{TotalPay\}\}/g, String(rep.total));

        const htmlBody = buildFormattedEmailHTML(
          rep.name,
          rep.month || "Current Period",
          emailBody,
          signatureImg
        );
        const cc = getPayslipCc(rep.supervisorEmail, ccEmails);

        await sendGmailHTML(
          supervisorName || "AG Marketing HR",
          rep.email,
          parsedSubject,
          htmlBody,
          token,
          cc,
          [{ name: filename, mimeType: "application/pdf", data: base64 }]
        );

        const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        setSentHistory(prev => ({
          ...prev,
          [rep.id]: { timestamp: timeStr, email: rep.email, repName: rep.name },
          [rep.email]: { timestamp: timeStr, email: rep.email, repName: rep.name }
        }));

        try {
          await logEmailHistory({
            supervisor: supervisorName,
            repName: rep.name,
            repEmail: rep.email,
            emailType: "Payslip PDF",
            hasAttachment: "Yes",
            details: `Payslip PDF (${filename}) sent to corporate email ${rep.email} for ${rep.month}`
          }, token);
        } catch (logErr) {
          console.warn("Could not log email history to sheet:", logErr);
        }

        results.push({ name: rep.name, email: rep.email, status: "sent" });
      } catch (err: any) {
        console.error(`Bulk email send failed for ${rep.name}:`, err);
        results.push({ name: rep.name, email: rep.email, status: "failed", error: err.message || String(err) });
      }
      setBulkResults([...results]);
      await new Promise(r => setTimeout(r, 450));
    }

    setBulkSending(false);
    setSystemOverlay(null);

    const totalSent = results.filter(r => r.status === "sent").length;
    setSuccessModal({
      isOpen: true,
      title: "🎉 Bulk Broadcast Completed!",
      message: `Finished broadcast! Successfully sent ${totalSent} of ${targetReps.length} payslip emails.`,
      type: "bulk_email",
      bulkResults: results
    });
  };

  const previewRep = reps.find(r => r.id === previewRepId) || reps[0];

  return (
    <div className="payslip-glass-page space-y-6 animate-fadeIn">
      {/* Hidden container for crisp rendering of all rep cards to PDF */}
      <div style={{ position: "fixed", top: 0, left: 0, width: "420px", pointerEvents: "none", visibility: "visible", opacity: 0 }}>
        {reps.map(rep => (
          <div
            key={`card-render-${rep.id}`}
            ref={el => { cardRefs.current[rep.id] = el; }}
            className="bg-white text-black p-5 w-[420px] font-sans"
            style={{ boxSizing: "border-box" }}
          >
            <div className="border-x-2 border-t-2 border-black">
            {/* Header logo banner */}
            <div className="bg-[#0B213F] h-[66px] px-4 flex items-center justify-center border-b-2 border-black">
              <img
                src={agMarketingLogo}
                alt="AG Marketing"
                className="max-h-[48px] w-[270px] object-contain"
              />
            </div>

            {/* Month Bar */}
            <div className="bg-[#133B6E] text-white text-center py-1.5 font-bold text-xs tracking-wider border-b-2 border-black uppercase">
              {rep.month || activeTab || currentDynamicMonthYear}
            </div>

            {/* Name Row */}
            <div className="grid grid-cols-12 border-b-2 border-black text-xs font-bold">
              <div className="col-span-4 bg-[#2E68A8] text-white px-3 py-2 flex items-center border-r-2 border-black">
                Name:
              </div>
              <div className="col-span-8 bg-white text-black px-3 py-2 flex items-center justify-center font-black text-sm">
                {rep.name}
              </div>
            </div>

            {/* Salary Header */}
            <div className="bg-[#133B6E] text-white text-center py-1 font-bold text-xs uppercase border-b-2 border-black">
              Salary
            </div>

            {/* Salary Rows */}
            <div className="grid grid-cols-12 border-b-2 border-black text-xs">
              <div className="col-span-4 bg-[#2E68A8] text-white px-3 py-1.5 font-bold border-r-2 border-black flex items-center">
                Days Worked
              </div>
              <div className="col-span-8 bg-white text-black px-3 py-1.5 text-center font-bold flex items-center justify-center border-b border-black">
                {rep.daysWorked || "30"}
              </div>
              
              <div className="col-span-4 bg-[#2E68A8] text-white px-3 py-1.5 font-bold border-r-2 border-black flex items-center">
                Monthly Pay
              </div>
              <div className="col-span-8 bg-white text-black px-3 py-1.5 text-center font-black flex items-center justify-center">
                {formatCurrency(rep.monthlyPay)}
              </div>
            </div>

            {/* Bonus Header */}
            <div className="bg-[#133B6E] text-white text-center py-1 font-bold text-xs uppercase border-b-2 border-black">
              Bonus
            </div>

            {/* Bonus Rows */}
            <div className="grid grid-cols-12 border-b-2 border-black text-xs">
              {[
                { label: "Commission", val: rep.commission },
                { label: "Total Spiffs", val: rep.totalSpiffs },
                { label: "Top Performer", val: rep.topPerformer },
                { label: "CSAT Bonus", val: rep.csatBonus },
                { label: "Floor Support", val: rep.floorSupport },
                { label: "Total Bonus", val: rep.totalBonus, isBold: true }
              ].map((item, idx, arr) => (
                <React.Fragment key={`bonus-${rep.id}-${idx}`}>
                  <div className="col-span-4 bg-[#2E68A8] text-white px-3 py-1.5 font-bold border-r-2 border-black flex items-center">
                    {item.label}
                  </div>
                  <div className={`col-span-8 bg-white text-black px-3 py-1.5 text-center flex items-center justify-center ${item.isBold ? "font-black" : "font-bold"} ${idx < arr.length - 1 ? "border-b border-black" : ""}`}>
                    {formatCurrency(item.val)}
                  </div>
                </React.Fragment>
              ))}
            </div>

            {/* OT Row */}
            <div className="grid grid-cols-12 border-b-2 border-black text-xs font-bold">
              <div className="col-span-4 bg-[#3B72B0] text-white px-3 py-1.5 flex items-center border-r-2 border-black">
                OT
              </div>
              <div className="col-span-8 bg-white text-black px-3 py-1.5 flex items-center justify-center font-black">
                {formatCurrency(rep.ot)}
              </div>
            </div>

            {/* Deductions Row */}
            <div className="grid grid-cols-12 border-b-2 border-black text-xs font-bold">
              <div className="col-span-4 bg-[#B22222] text-white px-3 py-1.5 flex items-center border-r-2 border-black">
                Deductions
              </div>
              <div className="col-span-8 bg-white text-black px-3 py-1.5 flex items-center justify-center font-black">
                {formatCurrency(rep.deductions)}
              </div>
            </div>

            {/* Other / Bonus Row */}
            <div className="grid grid-cols-12 border-b-2 border-black text-xs font-bold">
              <div className="col-span-4 bg-[#2E68A8] text-white px-3 py-1.5 flex items-center border-r-2 border-black">
                Other / Bonus
              </div>
              <div className="col-span-8 bg-white text-black px-3 py-1.5 flex items-center justify-center font-bold">
                {formatCurrency(rep.otherBonus)}
              </div>
            </div>
            </div>

            {/* Total Row */}
            <div className="grid grid-cols-12 border-2 border-black text-sm mt-3">
              <div className="col-span-4 bg-[#0F2C59] text-white px-3 py-2.5 flex items-center justify-center font-black text-base border-r-2 border-black">
                Total
              </div>
              <div className="col-span-8 bg-white text-black px-3 py-2.5 flex items-center justify-center font-black text-lg">
                {formatCurrency(rep.total)}
              </div>
            </div>

            {/* BBB 5 Star Reviews Conditional Block */}
            {rep.includeBBBReview && (
              <div className="mt-3">
                <div className="grid grid-cols-12 border-2 border-black text-xs font-bold">
                  <div className="col-span-6 bg-[#133B6E] text-white px-3 py-1.5 flex items-center border-r-2 border-black">
                    BBB 5 Star Reviews {rep.bbbCount && rep.bbbCount > 1 ? `(${rep.bbbCount})` : ""}
                  </div>
                  <div className="col-span-6 bg-white text-black px-3 py-1.5 flex items-center justify-center font-black text-sm">
                    {rep.bbbAmountEarned ? formatCurrency(rep.bbbAmountEarned) : ""}
                  </div>
                </div>
                <p className="text-[9px] font-black italic text-black mt-1">
                  * BBB Spiff is Included Inside the Total Spiffs amount
                </p>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Top Controls Header */}
      <div className="payslip-glass-card payslip-top-panel p-3 sm:p-4 rounded-2xl space-y-3">
        <div className="payslip-setup-head">
          <div className="payslip-setup-intro">
            <h3 className="text-lg font-black text-slate-800 dark:text-white flex items-center gap-2">
              <i className="fas fa-file-invoice-dollar text-indigo-600" /> Payslip PDF Generator
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Extract representative payment details from Google Sheet, toggle BBB 5 Star Reviews, download PDFs, or send generated PDF payslips directly to reps' corporate emails (<code className="text-indigo-600 font-mono text-[11px]">@agmarketingflorida.com</code>).
            </p>
          </div>

          <div className="payslip-setup-controls">
            {/* Sheet ID Input */}
            <div className="payslip-sheet-field flex items-center gap-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 p-1.5 rounded-xl">
              <i className="fas fa-table text-indigo-600 text-xs pl-1.5" />
              <input
                type="text"
                value={customSheetId}
                onChange={e => setCustomSheetId(e.target.value)}
                placeholder="Enter Google Sheet ID..."
                className="bg-transparent text-xs font-mono text-slate-800 dark:text-slate-200 outline-none w-48 md:w-64"
                title="Google Sheet ID"
              />
              {customSheetId !== PAYSLIP_DETAILS_SHEET_ID && (
                <button
                  type="button"
                  onClick={() => {
                    setCustomSheetId(PAYSLIP_DETAILS_SHEET_ID);
                    fetchSheetData(undefined, PAYSLIP_DETAILS_SHEET_ID);
                  }}
                  className="text-[10px] font-bold text-amber-600 hover:text-amber-800 px-1"
                  title="Reset to default Sheet ID"
                >
                  Reset
                </button>
              )}
            </div>

            {/* Month & Year Override Field */}
            <div className="payslip-month-field flex items-center gap-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 p-1.5 rounded-xl">
              <i className="fas fa-calendar-alt text-indigo-600 text-xs pl-1.5" />
              <input
                type="text"
                list="payslip-month-presets"
                value={customMonthYear}
                onChange={e => handleCustomMonthChange(e.target.value)}
                placeholder={activeTab ? `Month & Year (${activeTab})` : `Choose Month & Year (e.g. ${currentDynamicMonthYear})`}
                className="bg-transparent text-xs font-semibold text-slate-800 dark:text-slate-200 outline-none w-44 md:w-56"
                title="Select or enter custom Month and Year for payslips"
              />
              <datalist id="payslip-month-presets">
                {presetMonthYears.map(my => (
                  <option key={my} value={my} />
                ))}
              </datalist>
              {customMonthYear && (
                <button
                  type="button"
                  onClick={() => handleCustomMonthChange("")}
                  className="text-[10px] font-bold text-slate-400 hover:text-slate-600 px-1 cursor-pointer"
                  title="Clear month override and use tab default"
                >
                  <i className="fas fa-times" />
                </button>
              )}
            </div>

            {tabs.length > 0 && (
              <select
                value={activeTab}
                onChange={e => {
                  setActiveTab(e.target.value);
                  fetchSheetData(e.target.value);
                }}
                disabled={loading}
                className="payslip-tab-select px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
              >
                {tabs.map(t => (
                  <option key={t} value={t}>Tab: {t}</option>
                ))}
              </select>
            )}

            <button
              onClick={() => fetchSheetData(activeTab)}
              disabled={loading}
              className="payslip-extract-button px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm"
            >
              <i className={`fas fa-sync-alt ${loading ? "fa-spin" : ""}`} /> Extract Data
            </button>
          </div>
        </div>

        {/* Action Toolbar */}
        <div className="payslip-action-toolbar">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
              Selected: <strong className="text-indigo-600">{selectedIds.length}</strong> / {reps.length} Reps
            </span>
            <button
              onClick={selectAllReps}
              className="px-2.5 py-1 text-[11px] font-bold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/50 dark:text-indigo-300 rounded-lg border border-indigo-200 dark:border-indigo-800"
            >
              Select All
            </button>
            <button
              onClick={deselectAllReps}
              className="px-2.5 py-1 text-[11px] font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 rounded-lg border border-slate-300 dark:border-slate-700"
            >
              Clear
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleBulkDownload}
              disabled={loading || selectedIds.length === 0}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow flex items-center gap-1.5 disabled:opacity-50 transition-all cursor-pointer"
            >
              <i className="fas fa-file-download" /> Download Selected PDFs ({selectedIds.length})
            </button>

            <button
              onClick={handleBulkSendEmails}
              disabled={bulkSending || selectedIds.length === 0}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow flex items-center gap-1.5 disabled:opacity-50 transition-all cursor-pointer"
            >
              <i className={`fas ${bulkSending ? "fa-spinner fa-spin" : "fa-paper-plane"}`} />
              Email Payslips to Selected Reps ({selectedIds.length})
            </button>
          </div>
        </div>
      </div>

      {/* Main Grid: Left = Rep List with BBB Toggle | Right = Live Preview & Email Template */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Extracted Representatives List */}
        <div className="lg:col-span-7 space-y-4">
          <div className="payslip-glass-card rounded-2xl overflow-hidden">
            <div className="p-4 border-b border-blue-200/70 dark:border-blue-900/60 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 bg-blue-50/40 dark:bg-slate-950/35">
              <div>
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <i className="fas fa-users text-indigo-500" /> Extracted Representatives ({reps.length})
                </h4>
                <span className="text-[11px] font-bold text-slate-400">
                  Cross-checks Column A & D of Rep List sheet tab
                </span>
              </div>

              <button
                onClick={handleVerifyEmailsWithRepList}
                className="px-3 py-1.5 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900 border border-indigo-200 dark:border-indigo-800 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
                title="Cross-check names against Column A and corporate emails in Column D of the Rep List sheet tab"
              >
                <i className="fas fa-check-circle text-indigo-500" /> Re-Verify Corporate Emails
              </button>
            </div>

            {loading ? (
              <div className="p-12 text-center text-slate-500 dark:text-slate-400">
                <i className="fas fa-spinner fa-spin text-2xl text-indigo-600 mb-2 block" />
                <p className="text-xs font-bold">Extracting representative details from Google Sheet...</p>
              </div>
            ) : reps.length === 0 ? (
              <div className="p-12 text-center text-slate-400 dark:text-slate-500 space-y-2">
                <i className="fas fa-folder-open text-3xl block" />
                <p className="text-xs font-bold">No representatives extracted yet.</p>
                <button
                  onClick={() => fetchSheetData(activeTab)}
                  className="px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-xs font-bold hover:bg-indigo-700"
                >
                  Fetch Sheet Data
                </button>
              </div>
            ) : (
              <div className="divide-y divide-blue-100/80 dark:divide-blue-950/70 max-h-[600px] overflow-y-auto">
                {reps.map((rep) => {
                  const isSelected = selectedIds.includes(rep.id);
                  const isPreviewing = previewRepId === rep.id;

                  return (
                    <div
                      key={rep.id}
                      className={`p-3.5 transition-all flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 ${
                        isPreviewing ? "bg-indigo-50/50 dark:bg-indigo-950/30 border-l-4 border-indigo-600" : "hover:bg-slate-50 dark:hover:bg-slate-850"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectRep(rep.id)}
                          className="mt-1 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer w-4 h-4"
                        />
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <strong className="text-xs font-black text-slate-800 dark:text-slate-100">
                              {rep.name}
                            </strong>
                            <span className="text-[10px] bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded font-mono font-bold text-slate-600 dark:text-slate-300">
                              Total: {formatCurrency(rep.total)}
                            </span>
                            {(sentHistory[rep.id] || sentHistory[rep.email]) && (
                              <span className="text-[10px] bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 rounded-full font-black flex items-center gap-1">
                                <i className="fas fa-check" /> Sent ({sentHistory[rep.id]?.timestamp || sentHistory[rep.email]?.timestamp})
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                            <div className="flex items-center gap-1">
                              <input
                                type="email"
                                value={rep.email}
                                onChange={e => {
                                  const newEmail = e.target.value;
                                  setReps(prev => prev.map(r => r.id === rep.id ? { ...r, email: newEmail, emailMatchSource: "Custom Confirmed" } : r));
                                }}
                                placeholder="Corporate Email (@agmarketingflorida.com)"
                                className="px-2 py-0.5 border border-slate-200 dark:border-slate-700 rounded text-[11px] bg-white dark:bg-slate-950 font-mono w-56 focus:outline-none focus:border-indigo-500"
                              />

                              {/* Match Source Badge */}
                              {rep.emailMatchSource === "Rep List (Exact)" && (
                                <span className="text-[10px] bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-bold px-1.5 py-0.5 rounded flex items-center gap-0.5" title="Matched Column D of Rep List sheet">
                                  ✓ Rep List
                                </span>
                              )}
                              {rep.emailMatchSource === "Rep List (Fuzzy)" && (
                                <span className="text-[10px] bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-bold px-1.5 py-0.5 rounded flex items-center gap-0.5" title={`Matched Rep List Name: ${rep.matchedRepListName}`}>
                                  ⚠️ Fuzzy Match
                                </span>
                              )}
                              {rep.emailMatchSource === "Custom Confirmed" && (
                                <span className="text-[10px] bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 font-bold px-1.5 py-0.5 rounded flex items-center gap-0.5">
                                  ✏️ Custom
                                </span>
                              )}
                              {rep.emailMatchSource === "Generated Fallback" && (
                                <span className="text-[10px] bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 font-bold px-1.5 py-0.5 rounded flex items-center gap-0.5">
                                  ⚡ Fallback
                                </span>
                              )}
                            </div>

                            <div className="flex flex-col gap-0.5">
                              <label
                                htmlFor={`payslip-supervisor-cc-${rep.id}`}
                                className="text-[9px] font-bold uppercase text-slate-400"
                              >
                                Supervisor CC
                              </label>
                              <input
                                id={`payslip-supervisor-cc-${rep.id}`}
                                type="email"
                                value={rep.supervisorEmail || ""}
                                onChange={e => {
                                  const supervisorEmail = e.target.value;
                                  setReps(prev => prev.map(r =>
                                    r.id === rep.id ? { ...r, supervisorEmail } : r
                                  ));
                                }}
                                placeholder="Supervisor email (optional)"
                                aria-label={`Supervisor CC email for ${rep.name}`}
                                title={rep.supervisorValue ? `Column P: ${rep.supervisorValue}` : "No supervisor value found in Column P"}
                                className="px-2 py-0.5 border border-slate-200 dark:border-slate-700 rounded text-[11px] bg-white dark:bg-slate-950 font-mono w-56 focus:outline-none focus:border-indigo-500"
                              />
                              {rep.supervisorValue && (
                                <span className="text-[9px] text-slate-400" title="Original value in Column P">
                                  Sheet: {rep.supervisorValue}
                                </span>
                              )}
                            </div>

                            <span>Base: {formatCurrency(rep.monthlyPay)}</span>
                            <span>Bonus: {formatCurrency(rep.totalBonus)}</span>
                          </div>

                          {rep.matchedRepListName && rep.matchedRepListName.toLowerCase() !== rep.name.toLowerCase() && (
                            <div className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold italic mt-0.5">
                              Matched Rep List: "{rep.matchedRepListName}"
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Controls: BBB Review Toggle + Individual Actions */}
                      <div className="flex flex-wrap items-center gap-2 self-end sm:self-center">
                        {/* BBB 5 Star Reviews Checkbox / Count Selector */}
                        <div className="flex items-center gap-1.5 px-2.5 py-1 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-xl text-[11px] font-bold text-amber-900 dark:text-amber-300">
                          <label className="flex items-center gap-1.5 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={!!rep.includeBBBReview}
                              onChange={() => toggleBBBReview(rep.id)}
                              className="rounded text-amber-600 focus:ring-amber-500 w-3.5 h-3.5 cursor-pointer"
                            />
                            <span>BBB 5★ Review</span>
                          </label>

                          {rep.includeBBBReview && (
                            <div className="flex items-center gap-1 ml-1 pl-1.5 border-l border-amber-300 dark:border-amber-800">
                              <span className="text-[10px] text-amber-700 dark:text-amber-400">Qty:</span>
                              <select
                                value={rep.bbbCount || 1}
                                onChange={(e) => updateBBBCount(rep.id, parseInt(e.target.value, 10))}
                                className="px-1.5 py-0.5 bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 rounded text-[11px] font-extrabold text-amber-900 dark:text-amber-200 focus:outline-none focus:ring-1 focus:ring-amber-500 cursor-pointer"
                              >
                                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                                  <option key={num} value={num}>
                                    {num} (${num * 5}.00)
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}
                          {rep.bbbAmountEarned && (
                            <span className="ml-1 border-l border-amber-300 pl-2 text-[10px] font-black text-amber-800 dark:border-amber-800 dark:text-amber-200">
                              BBB Spiff: {formatCurrency(rep.bbbAmountEarned)}
                            </span>
                          )}
                        </div>

                        {/* Actions */}
                        <button
                          onClick={() => setPreviewRepId(rep.id)}
                          className={`px-2.5 py-1 text-[11px] font-bold rounded-lg border transition-all ${
                            isPreviewing
                              ? "bg-indigo-600 text-white border-indigo-600"
                              : "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 hover:bg-slate-200"
                          }`}
                        >
                          <i className="fas fa-eye" /> Preview
                        </button>

                        <button
                          onClick={() => handleDownloadPdf(rep)}
                          disabled={generatingPdfId === rep.id}
                          title="Download PDF"
                          className="p-1.5 px-2 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 rounded-lg text-xs font-bold cursor-pointer"
                        >
                          <i className={`fas ${generatingPdfId === rep.id ? "fa-spinner fa-spin" : "fa-download"}`} />
                        </button>

                        <button
                          onClick={() => handleSendSingleEmail(rep)}
                          disabled={sendingEmailId === rep.id}
                          title="Email to Rep"
                          className="p-1.5 px-2 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 rounded-lg text-xs font-bold cursor-pointer"
                        >
                          <i className={`fas ${sendingEmailId === rep.id ? "fa-spinner fa-spin" : "fa-paper-plane"}`} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Email Body Composer Settings */}
          <div className="payslip-glass-card payslip-composer-card p-4 rounded-2xl space-y-4">
            <h4 className="text-xs font-black uppercase text-slate-700 dark:text-slate-300 flex items-center gap-1.5 border-b pb-2">
              <i className="fas fa-envelope-open-text text-indigo-500" /> Email Broadcast Composition Template & Signature
            </h4>

            <div className="space-y-3">
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase">CC addresses (comma- or semicolon-separated):</label>
                <input
                  type="text"
                  value={ccEmails}
                  onChange={e => setCcEmails(e.target.value)}
                  placeholder="name@example.com, another@example.com"
                  aria-label="Payslip email CC addresses"
                  className="w-full p-2 border border-slate-200 dark:border-slate-800 rounded-xl text-xs bg-slate-50 dark:bg-slate-950 font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                />
                <p className="text-[9px] text-slate-500 mt-1">
                  Effective CC for {previewRep?.name || "the selected representative"}:{" "}
                  <span className="font-semibold text-indigo-600 dark:text-indigo-300">
                    {getPayslipCc(previewRep?.supervisorEmail, ccEmails) || "None"}
                  </span>
                  {previewRep?.supervisorEmail
                    ? " (includes their supervisor from Column P when available)."
                    : " (no supervisor email found for this representative)."}
                </p>
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase">Subject line:</label>
                <input
                  type="text"
                  value={emailSubject}
                  onChange={e => setEmailSubject(e.target.value)}
                  className="w-full p-2 border border-slate-200 dark:border-slate-800 rounded-xl text-xs bg-slate-50 dark:bg-slate-950 font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase">Email Message Body:</label>
                <textarea
                  rows={12}
                  value={emailBody}
                  onChange={e => setEmailBody(e.target.value)}
                  className="w-full p-2 border border-slate-200 dark:border-slate-800 rounded-xl text-xs bg-slate-50 dark:bg-slate-950 font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
                />
                <p className="text-[9px] text-slate-400 italic mt-1">
                  Placeholders: <code className="text-indigo-500">{"{{FirstName}}"}</code>, <code className="text-indigo-500">{"{{FullName}}"}</code>, <code className="text-indigo-500">{"{{Month}}"}</code>, <code className="text-indigo-500">{"{{TotalPay}}"}</code>
                </p>
              </div>

              {/* Upload Image Signature Field */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1">
                    <i className="fas fa-signature text-indigo-500" /> Email Image Signature (App Setup):
                  </label>
                  {signatureImg && (
                    <button
                      type="button"
                      onClick={() => {
                        setSignatureImg(null);
                        localStorage.removeItem("agm_email_signature_img");
                        triggerAlert("Image signature removed.", "info");
                      }}
                      className="text-red-500 hover:text-red-600 text-[10px] font-bold cursor-pointer"
                    >
                      <i className="fas fa-trash-alt mr-1" /> Remove Signature
                    </button>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      if (file.size > 2 * 1024 * 1024) {
                        triggerAlert("Image file must be under 2MB.", "error");
                        return;
                      }
                      const reader = new FileReader();
                      reader.onload = () => {
                        const res = reader.result as string;
                        setSignatureImg(res);
                        localStorage.setItem("agm_email_signature_img", res);
                        triggerAlert("Email image signature uploaded and saved to setup!", "success");
                      };
                      reader.readAsDataURL(file);
                    }}
                    className="text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-indigo-50 file:text-indigo-700 dark:file:bg-indigo-950/60 dark:file:text-indigo-300 hover:file:bg-indigo-100 cursor-pointer"
                  />
                  {signatureImg && (
                    <div className="p-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl flex items-center gap-2">
                      <span className="text-[9px] font-bold text-slate-400">Preview:</span>
                      <img src={signatureImg} alt="Signature" className="h-8 max-w-[120px] object-contain" />
                    </div>
                  )}
                </div>
              </div>

            </div>
          </div>

          {/* Bulk Live Broadcast Progress Banner */}
          {bulkSending && bulkProgress && (
            <div className="bg-indigo-900 text-white p-4 rounded-2xl border border-indigo-700 shadow-md space-y-2">
              <div className="flex justify-between items-center text-xs font-black uppercase tracking-wider">
                <span className="flex items-center gap-2">
                  <i className="fas fa-paper-plane text-indigo-300 animate-bounce" /> Sending Email Broadcast...
                </span>
                <span>{bulkProgress.current} / {bulkProgress.total} ({Math.round((bulkProgress.current / bulkProgress.total) * 100)}%)</span>
              </div>
              <div className="w-full bg-indigo-950 rounded-full h-2.5 overflow-hidden">
                <div
                  className="bg-emerald-400 h-2.5 rounded-full transition-all duration-300"
                  style={{ width: `${(bulkProgress.current / bulkProgress.total) * 100}%` }}
                />
              </div>
              <div className="flex justify-between text-[11px] font-bold text-indigo-200">
                <span>✅ Sent: {bulkProgress.sent}</span>
                {bulkProgress.failed > 0 && <span className="text-red-300 font-black">❌ Failed: {bulkProgress.failed}</span>}
              </div>
            </div>
          )}

          {/* Bulk Results Log */}
          {bulkResults && bulkResults.length > 0 && (
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
              <h4 className="text-xs font-black uppercase text-slate-700 dark:text-slate-300 flex items-center gap-1.5 border-b pb-2">
                <i className="fas fa-list-check text-indigo-500" /> Email Broadcast Results
              </h4>
              <div className="space-y-1.5 max-h-48 overflow-y-auto text-xs">
                {bulkResults.map((res, i) => (
                  <div
                    key={i}
                    className={`p-2 rounded-xl flex justify-between items-center ${
                      res.status === "sent" ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300" : "bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-300"
                    }`}
                  >
                    <span><strong>{res.name}</strong> ({res.email})</span>
                    <span className="font-bold text-[10px] uppercase">{res.status === "sent" ? "✅ Sent" : `❌ ${res.error}`}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Live Payslip Visual Preview */}
        <div className="lg:col-span-5 space-y-4">
          <div className="payslip-glass-card p-4 rounded-2xl space-y-3">
            <div className="flex justify-between items-center border-b pb-2 border-slate-300 dark:border-slate-800">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <i className="fas fa-search-dollar text-indigo-500" /> Live Payslip Preview
              </h4>
              {previewRep && (
                <button
                  onClick={() => handleDownloadPdf(previewRep)}
                  className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow flex items-center gap-1 cursor-pointer"
                >
                  <i className="fas fa-download" /> Download PDF
                </button>
              )}
            </div>

            {previewRep ? (
              <div className="flex flex-col items-center justify-center py-2">
                {/* Visual Card Display matching the image precisely */}
                <div className="bg-white text-black p-4 w-[380px] sm:w-[400px] font-sans shadow-xl rounded-sm">
                  <div className="border-x-2 border-t-2 border-black">
                  {/* Top Logo Banner */}
                  <div className="bg-[#0B213F] h-[66px] px-4 flex items-center justify-center border-b-2 border-black">
                    <img
                      src={agMarketingLogo}
                      alt="AG Marketing"
                      className="max-h-[48px] w-[270px] object-contain"
                    />
                  </div>

                  {/* Month Bar */}
                  <div className="bg-[#133B6E] text-white text-center py-1.5 font-bold text-xs tracking-wider border-b-2 border-black uppercase">
                    {previewRep.month || activeTab || currentDynamicMonthYear}
                  </div>

                  {/* Name Row */}
                  <div className="grid grid-cols-12 border-b-2 border-black text-xs font-bold">
                    <div className="col-span-4 bg-[#2E68A8] text-white px-3 py-2 flex items-center border-r-2 border-black">
                      Name:
                    </div>
                    <div className="col-span-8 bg-white text-black px-3 py-2 flex items-center justify-center font-black text-sm">
                      {previewRep.name}
                    </div>
                  </div>

                  {/* Salary Header */}
                  <div className="bg-[#133B6E] text-white text-center py-1 font-bold text-xs uppercase border-b-2 border-black">
                    Salary
                  </div>

                  {/* Salary Rows */}
                  <div className="grid grid-cols-12 border-b-2 border-black text-xs">
                    <div className="col-span-4 bg-[#2E68A8] text-white px-3 py-1.5 font-bold border-r-2 border-black flex items-center">
                      Days Worked
                    </div>
                    <div className="col-span-8 bg-white text-black px-3 py-1.5 text-center font-bold flex items-center justify-center border-b border-black">
                      {previewRep.daysWorked || "30"}
                    </div>
                    
                    <div className="col-span-4 bg-[#2E68A8] text-white px-3 py-1.5 font-bold border-r-2 border-black flex items-center">
                      Monthly Pay
                    </div>
                    <div className="col-span-8 bg-white text-black px-3 py-1.5 text-center font-black flex items-center justify-center">
                      {formatCurrency(previewRep.monthlyPay)}
                    </div>
                  </div>

                  {/* Bonus Header */}
                  <div className="bg-[#133B6E] text-white text-center py-1 font-bold text-xs uppercase border-b-2 border-black">
                    Bonus
                  </div>

                  {/* Bonus Rows */}
                  <div className="grid grid-cols-12 border-b-2 border-black text-xs">
                    {[
                      { label: "Commission", val: previewRep.commission },
                      { label: "Total Spiffs", val: previewRep.totalSpiffs },
                      { label: "Top Performer", val: previewRep.topPerformer },
                      { label: "CSAT Bonus", val: previewRep.csatBonus },
                      { label: "Floor Support", val: previewRep.floorSupport },
                      { label: "Total Bonus", val: previewRep.totalBonus, isBold: true }
                    ].map((item, idx, arr) => (
                      <React.Fragment key={`prev-bonus-${idx}`}>
                        <div className="col-span-4 bg-[#2E68A8] text-white px-3 py-1.5 font-bold border-r-2 border-black flex items-center">
                          {item.label}
                        </div>
                        <div className={`col-span-8 bg-white text-black px-3 py-1.5 text-center flex items-center justify-center ${item.isBold ? "font-black" : "font-bold"} ${idx < arr.length - 1 ? "border-b border-black" : ""}`}>
                          {formatCurrency(item.val)}
                        </div>
                      </React.Fragment>
                    ))}
                  </div>

                  {/* OT Row */}
                  <div className="grid grid-cols-12 border-b-2 border-black text-xs font-bold">
                    <div className="col-span-4 bg-[#3B72B0] text-white px-3 py-1.5 flex items-center border-r-2 border-black">
                      OT
                    </div>
                    <div className="col-span-8 bg-white text-black px-3 py-1.5 flex items-center justify-center font-black">
                      {formatCurrency(previewRep.ot)}
                    </div>
                  </div>

                  {/* Deductions Row */}
                  <div className="grid grid-cols-12 border-b-2 border-black text-xs font-bold">
                    <div className="col-span-4 bg-[#B22222] text-white px-3 py-1.5 flex items-center border-r-2 border-black">
                      Deductions
                    </div>
                    <div className="col-span-8 bg-white text-black px-3 py-1.5 flex items-center justify-center font-black">
                      {formatCurrency(previewRep.deductions)}
                    </div>
                  </div>

                  {/* Other / Bonus Row */}
                  <div className="grid grid-cols-12 border-b-2 border-black text-xs font-bold">
                    <div className="col-span-4 bg-[#2E68A8] text-white px-3 py-1.5 flex items-center border-r-2 border-black">
                      Other / Bonus
                    </div>
                    <div className="col-span-8 bg-white text-black px-3 py-1.5 flex items-center justify-center font-bold">
                      {formatCurrency(previewRep.otherBonus)}
                    </div>
                  </div>
                  </div>

                  {/* Total Row */}
                  <div className="grid grid-cols-12 border-2 border-black text-sm mt-3">
                    <div className="col-span-4 bg-[#0F2C59] text-white px-3 py-2 flex items-center justify-center font-black text-base border-r-2 border-black">
                      Total
                    </div>
                    <div className="col-span-8 bg-white text-black px-3 py-2 flex items-center justify-center font-black text-lg">
                      {formatCurrency(previewRep.total)}
                    </div>
                  </div>

                  {/* BBB 5 Star Reviews Block */}
                  {previewRep.includeBBBReview ? (
                    <div className="mt-3">
                      <div className="grid grid-cols-12 border-2 border-black text-xs font-bold">
                        <div className="col-span-5 bg-[#133B6E] text-white px-3 py-1.5 flex items-center border-r-2 border-black">
                          BBB 5 Star Reviews
                        </div>
                        <div className="col-span-7 bg-white text-black px-3 py-1.5 flex items-center justify-center font-black text-sm">
                          {previewRep.bbbAmountEarned ? formatCurrency(previewRep.bbbAmountEarned) : ""}
                        </div>
                      </div>
                      <p className="text-[9px] font-black italic text-black mt-1">
                        * BBB Spiff is Included Inside the Total Spiffs amount
                      </p>
                    </div>
                  ) : (
                    <div className="mt-2 text-center">
                      <span className="text-[10px] text-slate-400 italic">
                        (BBB 5 Star Reviews box disabled for this rep)
                      </span>
                    </div>
                  )}
                </div>

                <div className="mt-3 flex items-center gap-2">
                  <label className="flex items-center gap-2 bg-amber-100 text-amber-900 border border-amber-300 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer shadow-sm">
                    <input
                      type="checkbox"
                      checked={!!previewRep.includeBBBReview}
                      onChange={() => toggleBBBReview(previewRep.id)}
                      className="rounded text-amber-600 focus:ring-amber-500 w-4 h-4 cursor-pointer"
                    />
                    <span>Toggle BBB 5 Star Reviews for {previewRep.name}</span>
                  </label>
                </div>
              </div>
            ) : (
              <div className="p-8 text-center text-slate-400">
                Select a representative from the list to preview their payslip.
              </div>
            )}
          </div>
          <div className="payslip-glass-card p-4 rounded-2xl space-y-3">
            <label className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1">
              <i className="fas fa-eye text-indigo-500" /> Correspondence Memo Email Layout Preview:
            </label>
            <div
              className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white overflow-x-auto text-xs"
              dangerouslySetInnerHTML={{
                __html: buildFormattedEmailHTML(
                  previewRep ? previewRep.name : "Representative",
                  previewRep ? (previewRep.month || currentDynamicMonthYear) : currentDynamicMonthYear,
                  emailBody,
                  signatureImg
                )
              }}
            />
          </div>
        </div>
      </div>

      {bulkActionPrompt && createPortal(
        <div className="fixed inset-0 bg-slate-950/65 backdrop-blur-sm z-[100000] flex items-center justify-center p-3 sm:p-4 animate-fadeIn">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="bulk-action-title"
            className="w-full max-w-xl max-h-[76vh] overflow-hidden rounded-2xl border border-blue-200 bg-white shadow-2xl flex flex-col"
          >
            <header className="flex items-start justify-between gap-4 px-5 py-4 text-white bg-gradient-to-r from-[#062765] via-[#0b459f] to-[#0756c4]">
              <div>
                <h3 id="bulk-action-title" className="text-base font-black">
                  {bulkActionPrompt.action === "email" ? "Confirm Payslip Email Recipients" : "Confirm Payslip Downloads"}
                </h3>
                <p className="mt-1 text-xs text-blue-100">
                  {bulkActionPrompt.action === "email"
                    ? "Review names and edit recipient email addresses before sending."
                    : "Choose which payslip files to download."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBulkActionPrompt(null)}
                aria-label="Close confirmation"
                className="rounded-lg px-2 py-1 text-white hover:bg-white/15"
              >
                <i className="fas fa-times" />
              </button>
            </header>

            <div className="px-5 py-3 flex items-center justify-between gap-3 border-b border-blue-100 bg-blue-50/70">
              <span className="text-xs font-bold text-blue-950">
                Selected {bulkActionPrompt.selectedIds.length} of {bulkActionPrompt.availableIds.length} payslips
              </span>
              {!bulkActionPrompt.single && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setBulkActionPrompt(prev => prev ? { ...prev, selectedIds: reps.map(rep => rep.id) } : prev)}
                    className="rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-bold text-blue-800"
                  >Select All</button>
                  <button
                    type="button"
                    onClick={() => setBulkActionPrompt(prev => prev ? { ...prev, selectedIds: [] } : prev)}
                    className="rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-bold text-blue-800"
                  >Clear</button>
                </div>
              )}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-4 space-y-2">
              {reps.filter(rep => bulkActionPrompt.availableIds.includes(rep.id)).map(rep => {
                const isSelected = bulkActionPrompt.selectedIds.includes(rep.id);
                const month = (rep.month || "Current Period")
                  .replace(/\s*payslip.*$/i, "")
                  .replace(/\.\.*$/g, "")
                  .trim() || "Current Period";
                const filename = `${rep.name.replace(/[\\/:*?"<>|]/g, "").trim()} - ${month.replace(/[\\/:*?"<>|]/g, "").trim()} - AGM Payslip.pdf`;

                return (
                  <div key={`bulk-confirm-${rep.id}`} className={`rounded-xl border p-3 ${isSelected ? "border-blue-300 bg-blue-50/70" : "border-slate-200 bg-slate-50/60"}`}>
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => setBulkActionPrompt(prev => prev ? {
                          ...prev,
                          selectedIds: isSelected
                            ? prev.selectedIds.filter(id => id !== rep.id)
                            : [...prev.selectedIds, rep.id]
                        } : prev)}
                        aria-label={`Include payslip for ${rep.name}`}
                        className="mt-1 h-4 w-4 rounded text-blue-600"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-extrabold text-slate-900">{rep.name}</div>
                        {bulkActionPrompt.action === "email" ? (
                          <label className="mt-1 block text-[10px] font-bold uppercase tracking-wide text-slate-500">
                            Recipient email
                            <input
                              type="email"
                              value={bulkActionPrompt.emails[rep.id] || ""}
                              disabled={!isSelected}
                              onChange={event => setBulkActionPrompt(prev => prev ? {
                                ...prev,
                                emails: { ...prev.emails, [rep.id]: event.target.value }
                              } : prev)}
                              className="mt-1 w-full rounded-lg border border-blue-200 bg-white px-2.5 py-2 text-xs font-medium normal-case text-slate-800 disabled:opacity-50"
                            />
                          </label>
                        ) : (
                          <div className="mt-1 break-all font-mono text-[11px] text-slate-600">{filename}</div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <footer className="flex flex-col-reverse sm:flex-row justify-end gap-2 border-t border-blue-100 bg-slate-50 px-5 py-4">
              <button
                type="button"
                onClick={() => setBulkActionPrompt(null)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700"
              >Cancel</button>
              <button
                type="button"
                disabled={bulkActionPrompt.selectedIds.length === 0}
                onClick={confirmBulkAction}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-extrabold text-white shadow disabled:cursor-not-allowed disabled:opacity-50"
              >
                {bulkActionPrompt.action === "email" ? "Confirm & Send Emails" : "Confirm & Download PDFs"}
              </button>
            </footer>
          </section>
        </div>,
        document.body
      )}

      {/* 1. Full-Screen System Processing Overlay */}
      {systemOverlay && systemOverlay.active && (
        <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-md z-[9999] flex flex-col items-center justify-center p-6 text-white text-center animate-fadeIn select-none">
          <div className="relative mb-6">
            <div className="w-20 h-20 rounded-full border-4 border-indigo-500/20 border-t-indigo-400 animate-spin" />
            <div className="absolute inset-0 flex items-center justify-center text-indigo-400 text-2xl">
              <i className={`fas ${systemOverlay.icon || "fa-paper-plane animate-bounce"}`} />
            </div>
          </div>

          <h3 className="text-xl font-black text-white tracking-tight mb-2">
            {systemOverlay.title}
          </h3>
          <p className="text-sm font-medium text-slate-300 max-w-md mb-4">
            {systemOverlay.subtitle}
          </p>

          {systemOverlay.progress && (
            <div className="w-full max-w-md bg-slate-900 border border-slate-800 p-4 rounded-2xl shadow-xl space-y-3">
              <div className="flex justify-between items-center text-xs font-black uppercase text-indigo-300">
                <span>Progress</span>
                <span>{systemOverlay.progress.current} / {systemOverlay.progress.total} ({Math.round((systemOverlay.progress.current / systemOverlay.progress.total) * 100)}%)</span>
              </div>
              <div className="w-full bg-slate-950 rounded-full h-3 overflow-hidden border border-slate-800">
                <div
                  className="bg-indigo-500 h-3 rounded-full transition-all duration-300"
                  style={{ width: `${(systemOverlay.progress.current / systemOverlay.progress.total) * 100}%` }}
                />
              </div>
              <div className="flex justify-between text-xs font-bold text-slate-400">
                <span className="text-emerald-400">✅ Delivered: {systemOverlay.progress.sent}</span>
                {systemOverlay.progress.failed > 0 && <span className="text-rose-400">❌ Failed: {systemOverlay.progress.failed}</span>}
              </div>
            </div>
          )}

          <div className="mt-6 text-xs text-slate-400 font-semibold bg-slate-900/60 border border-slate-800 px-4 py-2 rounded-xl">
            <i className="fas fa-lock text-indigo-400 mr-1.5" /> Please wait while the action completes securely.
          </div>
        </div>
      )}

      {/* 2. Double-Send Warning Modal */}
      {doubleSendPrompt && doubleSendPrompt.isOpen && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-[9998] flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-900/50 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 flex items-center justify-center text-amber-600 dark:text-amber-400 text-xl flex-shrink-0">
                <i className="fas fa-exclamation-triangle" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  Warning: Double-Send Alert
                </h3>
                <p className="text-xs font-bold text-amber-600 dark:text-amber-400">
                  {doubleSendPrompt.isBulk ? "Duplicate Emails Detected in Selection" : "Email Already Sent in This Session"}
                </p>
              </div>
            </div>

            {!doubleSendPrompt.isBulk && doubleSendPrompt.rep && (
              <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 p-4 rounded-2xl text-xs text-amber-900 dark:text-amber-200 space-y-2">
                <p className="font-bold">
                  A payslip email was <strong>ALREADY sent</strong> to this recipient in this session:
                </p>
                <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-amber-200/80 dark:border-amber-800/80 font-mono text-[11px] space-y-1">
                  <div><strong className="text-slate-700 dark:text-slate-200">Name:</strong> {doubleSendPrompt.rep.name}</div>
                  <div><strong className="text-slate-700 dark:text-slate-200">Email:</strong> {doubleSendPrompt.rep.email}</div>
                  <div><strong className="text-slate-700 dark:text-slate-200">Previously Sent At:</strong> {sentHistory[doubleSendPrompt.rep.id]?.timestamp || sentHistory[doubleSendPrompt.rep.email]?.timestamp || 'Earlier today'}</div>
                </div>
                <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                  Are you sure you want to send the email again?
                </p>
              </div>
            )}

            {doubleSendPrompt.isBulk && (
              <div className="space-y-3">
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  <strong>{doubleSendPrompt.bulkAlreadySent?.length}</strong> of your selected representatives have already received a payslip email during this session.
                </p>
                <div className="max-h-36 overflow-y-auto bg-slate-50 dark:bg-slate-950 p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-[11px] space-y-1">
                  <div className="font-bold text-slate-500 uppercase text-[10px] mb-1">Previously Sent Representatives:</div>
                  {doubleSendPrompt.bulkAlreadySent?.map(r => (
                    <div key={r.id} className="flex justify-between items-center text-slate-700 dark:text-slate-300 py-0.5 border-b border-slate-100 dark:border-slate-900 last:border-0">
                      <span>• {r.name} ({r.email})</span>
                      <span className="text-[10px] font-mono text-amber-600">Sent at {sentHistory[r.id]?.timestamp || sentHistory[r.email]?.timestamp}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                onClick={() => setDoubleSendPrompt(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                Cancel
              </button>

              {doubleSendPrompt.isBulk ? (
                <>
                  {doubleSendPrompt.bulkNewReps && doubleSendPrompt.bulkNewReps.length > 0 && (
                    <button
                      onClick={() => doubleSendPrompt.onConfirmBulkSkip && doubleSendPrompt.onConfirmBulkSkip()}
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer"
                    >
                      Skip Sent ({doubleSendPrompt.bulkNewReps.length} Unsent Reps)
                    </button>
                  )}
                  <button
                    onClick={() => doubleSendPrompt.onConfirmBulkAll && doubleSendPrompt.onConfirmBulkAll()}
                    className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer"
                  >
                    Resend To All ({doubleSendPrompt.bulkAlreadySent?.length! + (doubleSendPrompt.bulkNewReps?.length || 0)})
                  </button>
                </>
              ) : (
                <button
                  onClick={() => doubleSendPrompt.onConfirmSingle && doubleSendPrompt.onConfirmSingle()}
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center gap-1.5 cursor-pointer"
                >
                  <i className="fas fa-paper-plane" /> Resend Email Anyways
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 3. Completion Success Modal */}
      {successModal && successModal.isOpen && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-[9998] flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 flex items-center justify-center text-emerald-600 dark:text-emerald-400 text-2xl flex-shrink-0">
                <i className="fas fa-check-circle" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  {successModal.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                  {successModal.message}
                </p>
              </div>
            </div>

            {successModal.type === "bulk_email" && successModal.bulkResults && (
              <div className="max-h-52 overflow-y-auto bg-slate-50 dark:bg-slate-950 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
                <div className="font-bold text-slate-500 uppercase text-[10px] mb-1">Broadcast Log Results:</div>
                {successModal.bulkResults.map((r, idx) => (
                  <div key={idx} className="flex justify-between items-center py-1 border-b border-slate-200/50 dark:border-slate-800/50 last:border-0">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{r.name} ({r.email})</span>
                    {r.status === "sent" ? (
                      <span className="text-[10px] bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 px-2 py-0.5 rounded-full font-bold">✅ Sent</span>
                    ) : (
                      <span className="text-[10px] bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 px-2 py-0.5 rounded-full font-bold">❌ {r.error || 'Failed'}</span>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                onClick={() => setSuccessModal(null)}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer"
              >
                OK, Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
