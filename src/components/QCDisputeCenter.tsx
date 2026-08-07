import React, { useState, useEffect } from "react";
import {
  QCDisputeItem,
  getQCDisputes,
  submitQCDispute,
  updateQCDisputeResolution,
  getReviewEmailSentTimestamp,
  getSupervisorsDetailed,
  getRepsList,
  sendGmailHTML,
  getCallDisputeCCList,
  saveCallDisputeCCList,
  CallDisputeCCItem
} from "../services/googleService";

interface QCDisputeCenterProps {
  token: string;
  supervisorName: string;
  supervisorEmail: string;
  onAlert: (msg: string, type: "success" | "error" | "info") => void;
  lang?: "en" | "es";
}

const PRIMARY_ADMIN = "yenesome.samuel@agmarketingflorida.com";
const DEFAULT_DISPUTE_EMAIL = "yenesome.samuel@agmarketingflorida.com";

export default function QCDisputeCenter({
  token,
  supervisorName,
  supervisorEmail,
  onAlert,
  lang = "en"
}: QCDisputeCenterProps) {
  const [activeSubTab, setActiveSubTab] = useState<"form" | "dashboard" | "qcReview">("dashboard");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [disputes, setDisputes] = useState<QCDisputeItem[]>([]);
  const [isQCSupervisor, setIsQCSupervisor] = useState(false);

  // Lists for dropdowns
  const [supervisorsList, setSupervisorsList] = useState<string[]>([]);
  const [repsList, setRepsList] = useState<string[]>([]);

  // Form State
  const [formEmail, setFormEmail] = useState(supervisorEmail);
  const [formAgentName, setFormAgentName] = useState("");
  const [formSupervisor, setFormSupervisor] = useState(supervisorName);
  const [formCallDate, setFormCallDate] = useState(new Date().toISOString().split("T")[0]);
  const [formCallType, setFormCallType] = useState<string>("Save");
  const [formPhoneNumber, setFormPhoneNumber] = useState("");
  const [formOrderId, setFormOrderId] = useState("");
  const [formLeadId, setFormLeadId] = useState("");
  const [formDisputeExplanation, setFormDisputeExplanation] = useState("");
  const [formCcEmail, setFormCcEmail] = useState("");

  // Search & Filter State
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [callTypeFilter, setCallTypeFilter] = useState<string>("All");

  // Resolution Modal State
  const [selectedDispute, setSelectedDispute] = useState<QCDisputeItem | null>(null);
  const [resStatus, setResStatus] = useState<"Approved" | "Reconsidered" | "Resolved" | "Denied">("Approved");
  const [resExplanation, setResExplanation] = useState("");

  // Email Preview Modal State
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [emailTo, setEmailTo] = useState("");
  const [emailCc, setEmailCc] = useState("");
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);

  // Call Dispute CC List Manager State
  const [ccRecipients, setCcRecipients] = useState<CallDisputeCCItem[]>([]);
  const [showCcManagerModal, setShowCcManagerModal] = useState(false);
  const [newCcName, setNewCcName] = useState("");
  const [newCcEmail, setNewCcEmail] = useState("");
  const [savingCcList, setSavingCcList] = useState(false);

  // Dispute Detail View Modal State
  const [viewingDetailDispute, setViewingDetailDispute] = useState<QCDisputeItem | null>(null);

  // Load Data
  const fetchDisputes = async () => {
    setLoading(true);
    try {
      const data = await getQCDisputes(token);
      setDisputes(data);
    } catch (err: any) {
      console.error(err);
      onAlert("Failed to load QC disputes: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const loadMetadata = async () => {
    try {
      // Check QC privilege
      const detailedSups = await getSupervisorsDetailed(token);
      const matched = detailedSups.find(s => s.email.toLowerCase() === supervisorEmail.toLowerCase());
      const isQC = supervisorEmail.toLowerCase().trim() === "yenesome.samuel@agmarketingflorida.com" || (matched ? !!matched.isQCSupervisor : false);
      setIsQCSupervisor(isQC);

      if (detailedSups && detailedSups.length > 0) {
        setSupervisorsList(detailedSups.map(s => s.name));
      }

      const repsRes = await getRepsList(token);
      if (repsRes && Array.isArray(repsRes) && repsRes.length > 0) {
        setRepsList(repsRes.map(r => r.name));
      }

      // Fetch Call Dispute CC List from "Call Dispute CC" tab
      const ccList = await getCallDisputeCCList(token);
      setCcRecipients(ccList);
    } catch (err) {
      console.warn("Error loading dispute metadata", err);
    }
  };

  const handleSaveCcList = async (updatedList: CallDisputeCCItem[]) => {
    setSavingCcList(true);
    try {
      await saveCallDisputeCCList(updatedList, token);
      setCcRecipients(updatedList);
      onAlert("Call Dispute CC List updated successfully!", "success");
    } catch (err: any) {
      console.error("Failed to save Call Dispute CC list:", err);
      onAlert("Failed to update CC List: " + (err.message || String(err)), "error");
    } finally {
      setSavingCcList(false);
    }
  };

  const handleAddCcRecipient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCcEmail.trim()) {
      onAlert("Please enter an email address for the CC list.", "error");
      return;
    }
    const name = newCcName.trim() || newCcEmail.trim();
    const email = newCcEmail.trim().toLowerCase();
    if (ccRecipients.some(c => c.email.toLowerCase() === email)) {
      onAlert("This email is already in the CC list.", "info");
      return;
    }
    const updated = [...ccRecipients, { name, email }];
    await handleSaveCcList(updated);
    setNewCcName("");
    setNewCcEmail("");
  };

  const handleRemoveCcRecipient = async (emailToRemove: string) => {
    const updated = ccRecipients.filter(c => c.email.toLowerCase() !== emailToRemove.toLowerCase());
    await handleSaveCcList(updated);
  };

  useEffect(() => {
    fetchDisputes();
    loadMetadata();
  }, [token, supervisorEmail]);

  useEffect(() => {
    setFormEmail(supervisorEmail);
    if (supervisorName) setFormSupervisor(supervisorName);
  }, [supervisorEmail, supervisorName]);

  // Handle Form Clear
  const handleClearForm = () => {
    setFormEmail(supervisorEmail);
    setFormAgentName("");
    setFormSupervisor(supervisorName);
    setFormCallDate(new Date().toISOString().split("T")[0]);
    setFormCallType("Save");
    setFormPhoneNumber("");
    setFormOrderId("");
    setFormLeadId("");
    setFormDisputeExplanation("");
    setFormCcEmail("");
  };

  // Handle Form Submit
  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formAgentName.trim()) {
      onAlert("Please enter or select an Agent Name.", "error");
      return;
    }
    if (!formCallDate) {
      onAlert("Please select a Call Date.", "error");
      return;
    }
    if (!formPhoneNumber.trim()) {
      onAlert("Please enter a Phone Number.", "error");
      return;
    }
    if (!formOrderId.trim()) {
      onAlert("Please enter an Order ID.", "error");
      return;
    }
    if (!formLeadId.trim()) {
      onAlert("Please enter a Lead ID.", "error");
      return;
    }
    if (!formDisputeExplanation.trim()) {
      onAlert("Please provide a Dispute Explanation.", "error");
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitQCDispute(
        {
          email: formEmail.trim(),
          agentName: formAgentName.trim(),
          supervisor: formSupervisor.trim(),
          callDate: formCallDate,
          callType: formCallType,
          phoneNumber: formPhoneNumber.trim(),
          orderId: formOrderId.trim(),
          leadId: formLeadId.trim(),
          disputeExplanation: formDisputeExplanation.trim()
        },
        token
      );

      if (!res.success) {
        throw new Error(res.error || "Failed to submit dispute");
      }

      // Automated Confirmation Email to Submitter & Dispute Email List
      const mailTo = formEmail.trim();
      const sheetCcEmails = ccRecipients.map(c => c.email.trim()).filter(Boolean);
      const userCcEmails = formCcEmail.split(",").map(e => e.trim()).filter(Boolean);
      const mailCc = Array.from(new Set([...sheetCcEmails, ...userCcEmails, DEFAULT_DISPUTE_EMAIL])).join(", ");
      const mailSubject = `New Call Dispute Submitted - ${formAgentName.trim()} - Lead ID: ${formLeadId.trim()}`;
      const submissionTs = new Date().toLocaleString("en-US", { timeZone: "America/New_York" }) + " EST";

      const htmlContent = `
        <div style="font-family: Arial, Helvetica, sans-serif; max-width: 650px; margin: 0 auto; border: 1px solid #cbd5e1; border-radius: 14px; padding: 28px; background-color: #ffffff; box-shadow: 0 4px 12px rgba(0,0,0,0.06);">
          <!-- Header & Title -->
          <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid #f1f5f9; padding-bottom: 16px; margin-bottom: 20px;">
            <div>
              <div style="font-size: 11px; font-weight: 800; letter-spacing: 1.2px; color: #7c3aed; text-transform: uppercase;">
                AGM QC CALL EVALUATION
              </div>
              <div style="font-size: 18px; font-weight: 900; color: #0f172a; margin-top: 2px;">
                Dispute Submission
              </div>
            </div>
            <div style="background-color: #0284c7; color: #ffffff; padding: 6px 14px; border-radius: 9999px; font-weight: 800; font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px;">
              SUBMITTED
            </div>
          </div>

          <!-- Greeting & Summary -->
          <p style="margin: 0 0 16px 0; font-size: 15px; color: #1e293b; line-height: 1.5;">
            Hello <strong>${formSupervisor.trim() || "Supervisor"}</strong>,
          </p>
          <div style="background-color: #e0f2fe; border: 1px solid #7dd3fc; padding: 14px 18px; border-radius: 10px; margin-bottom: 20px; color: #0369a1; font-size: 14.5px; font-weight: 700; line-height: 1.5;">
            You submitted a new QC Call Evaluation Dispute for agent <strong>${formAgentName.trim()}</strong>.
          </div>

          <!-- Call & Agent Details Table -->
          <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px; margin-bottom: 20px;">
            <div style="font-size: 11px; font-weight: 800; color: #64748b; border-bottom: 1px solid #e2e8f0; padding-bottom: 8px; margin-bottom: 14px; text-transform: uppercase; letter-spacing: 1px;">
              Call & Agent Details
            </div>
            <table style="width: 100%; border-collapse: collapse; font-size: 13px; color: #1e293b; line-height: 1.6;">
              <tr>
                <td style="padding: 6px 0; font-weight: 700; color: #64748b; width: 38%;">Agent:</td>
                <td style="padding: 6px 0; font-weight: 800; color: #0f172a; font-size: 14px;">${formAgentName.trim()}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; font-weight: 700; color: #64748b;">Call Date:</td>
                <td style="padding: 6px 0; font-weight: 700; color: #0f172a;">${formCallDate}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; font-weight: 700; color: #64748b;">Call Type:</td>
                <td style="padding: 6px 0;"><span style="background-color: #f3e8ff; color: #6b21a8; padding: 3px 8px; border-radius: 6px; font-weight: 800; font-size: 12px; border: 1px solid #e9d5ff;">${formCallType}</span></td>
              </tr>
              <tr>
                <td style="padding: 6px 0; font-weight: 700; color: #64748b;">Phone Number:</td>
                <td style="padding: 6px 0; font-family: monospace; font-weight: 700; color: #0f172a;">${formPhoneNumber.trim()}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; font-weight: 700; color: #64748b;">Order ID:</td>
                <td style="padding: 6px 0; font-family: monospace; font-weight: 800; color: #7c3aed;">${formOrderId.trim()}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; font-weight: 700; color: #64748b;">Lead ID:</td>
                <td style="padding: 6px 0; font-family: monospace; font-weight: 800; color: #7c3aed;">${formLeadId.trim()}</td>
              </tr>
            </table>
          </div>

          <!-- Submitted Dispute Explanation -->
          <div style="background-color: #f1f5f9; border: 1px solid #cbd5e1; border-left: 5px solid #3b82f6; padding: 18px; border-radius: 0 10px 10px 0; margin-bottom: 20px;">
            <div style="font-size: 11px; font-weight: 800; color: #1e40af; text-transform: uppercase; letter-spacing: 0.8px; margin-bottom: 8px;">
              Submitted Dispute Explanation
            </div>
            <div style="font-size: 13.5px; color: #1e293b; line-height: 1.6; white-space: pre-wrap; font-weight: 500;">${formDisputeExplanation.trim()}</div>
          </div>

          <!-- QC Remark Note -->
          <div style="background-color: #faf5ff; border: 1px solid #e9d5ff; border-radius: 8px; padding: 14px 18px; margin-bottom: 20px; color: #6b21a8; font-size: 13px; line-height: 1.5; font-weight: 600;">
            ℹ️ <strong>QC Remark:</strong> This dispute will be reviewed within 24 to 48 business hours. You will be notified automatically upon resolution. Thank you.
          </div>

          <!-- Footer -->
          <div style="border-top: 1px solid #e2e8f0; padding-top: 16px; font-size: 11px; color: #94a3b8; text-align: center;">
            Submitted timestamp: ${submissionTs} &bull; AGM QC Call Evaluation Center
          </div>
        </div>
      `;

      try {
        await sendGmailHTML("AGM QC Dispute Center", mailTo, mailSubject, htmlContent, token, mailCc);
      } catch (mailErr) {
        console.warn("Auto submission email warning:", mailErr);
      }

      onAlert("QC Evaluation Dispute submitted successfully and confirmation email sent!", "success");
      handleClearForm();
      await fetchDisputes();
      setActiveSubTab("dashboard");
    } catch (err: any) {
      onAlert("Failed to submit dispute: " + err.message, "error");
    } finally {
      setSubmitting(false);
    }
  };

  // Open Resolution Modal (For QC Supervisor)
  const handleOpenResolutionModal = (dispute: QCDisputeItem) => {
    setSelectedDispute(dispute);
    setResStatus(dispute.status === "Under review" ? "Approved" : dispute.status as any);
    setResExplanation(dispute.explanation || "");
  };

  // Prepare Resolution Email Modal
  const handlePrepareEmailModal = () => {
    if (!selectedDispute) return;
    if (!resExplanation.trim()) {
      onAlert("Please enter a resolution explanation.", "error");
      return;
    }

    setEmailTo(selectedDispute.email || supervisorEmail);
    const sheetCcEmails = ccRecipients.map(c => c.email.trim()).filter(Boolean);
    const defaultCc = Array.from(new Set([...sheetCcEmails, DEFAULT_DISPUTE_EMAIL])).join(", ");
    setEmailCc(defaultCc);
    
    // Exact subject line format from user reference image: Dispute Reviewed - Agent Name - Lead ID: Lead ID - Status
    setEmailSubject(`Dispute Reviewed - ${selectedDispute.agentName} - Lead ID: ${selectedDispute.leadId} - ${resStatus}`);

    const defaultRemarkHeader = `This dispute has been ${resStatus.toLowerCase()}.`;
    const userRemarks = resExplanation.trim();
    const finalQaRemarks = userRemarks.toLowerCase().startsWith("this dispute has been")
      ? userRemarks
      : `${defaultRemarkHeader}\n\n${userRemarks}`;

    // Structure matching user's exact specification & reference image:
    // 1. DISPUTE REVIEW header
    // 2. Original Dispute Explanation (Hi ...)
    // 3. Summary of Resolution (Your dispute has been ...)
    // 4. Agent name & Basic Call Info
    // 5. Status
    // 6. QA Remarks
    const bodyText = `DISPUTE REVIEW

Hi ${selectedDispute.disputeExplanation}

Your dispute has been ${resStatus} after review.

Agent: ${selectedDispute.agentName}
Call Date: ${selectedDispute.callDate}
Call Type: ${selectedDispute.callType}
Phone Number: ${selectedDispute.phoneNumber}
Order ID: ${selectedDispute.orderId}
Lead ID: ${selectedDispute.leadId}

Status: ${resStatus}

QA Remarks: ${finalQaRemarks}`;

    setEmailBody(bodyText);
    setShowEmailModal(true);
  };

  // Send Resolution Email & Save Resolution to Sheet
  const handleSendResolutionEmailAndSave = async () => {
    if (!selectedDispute || !selectedDispute.rowIndex) {
      onAlert("Invalid dispute record selected.", "error");
      return;
    }

    setSendingEmail(true);
    try {
      const sentNowTs = getReviewEmailSentTimestamp();

      // 1. Update Sheet ID 1Q8fRKiYxVVDLOtGp70AwpQkchc7Uiow71dJPJWFDyf8 (Dispute Items tab)
      const updateRes = await updateQCDisputeResolution(
        {
          rowIndex: selectedDispute.rowIndex,
          status: resStatus,
          explanation: resExplanation.trim(),
          sentNow: sentNowTs
        },
        token
      );

      if (!updateRes.success) {
        throw new Error(updateRes.error || "Failed to update Google Sheet resolution.");
      }

      // 2. Format HTML Body using rich UI design maintaining structured content
      const badgeBg = resStatus === "Approved" ? "#059669" : resStatus === "Reconsidered" ? "#4f46e5" : resStatus === "Resolved" ? "#0d9488" : "#dc2626";
      const badgeColor = "#ffffff";
      const lightBadgeBg = resStatus === "Approved" ? "#d1fae5" : resStatus === "Reconsidered" ? "#e0e7ff" : resStatus === "Resolved" ? "#ccfbf1" : "#fee2e2";
      const lightBadgeText = resStatus === "Approved" ? "#065f46" : resStatus === "Reconsidered" ? "#3730a3" : resStatus === "Resolved" ? "#115e59" : "#991b1b";

      const userRemarks = resExplanation.trim();
      const finalQaRemarks = userRemarks.toLowerCase().startsWith("this dispute has been")
        ? userRemarks
        : `This dispute has been ${resStatus.toLowerCase()}.\n\n${userRemarks}`;

      const htmlContent = `
        <div style="font-family: Arial, Helvetica, sans-serif; max-width: 650px; margin: 0 auto; border: 1px solid #cbd5e1; border-radius: 14px; padding: 28px; background-color: #ffffff; box-shadow: 0 4px 12px rgba(0,0,0,0.06);">
          <!-- 1. Header & Title -->
          <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid #f1f5f9; padding-bottom: 16px; margin-bottom: 20px;">
            <div>
              <div style="font-size: 11px; font-weight: 800; letter-spacing: 1.2px; color: #64748b; text-transform: uppercase;">
                AGM QC CALL REVIEW
              </div>
              <div style="font-size: 18px; font-weight: 900; color: #0f172a; margin-top: 2px;">
                Dispute Review Resolution
              </div>
            </div>
            <div style="background-color: ${badgeBg}; color: ${badgeColor}; padding: 6px 14px; border-radius: 9999px; font-weight: 800; font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px;">
              ${resStatus.toUpperCase()}
            </div>
          </div>

          <!-- 2. Greeting & Status Announcement Banner -->
          <p style="margin: 0 0 16px 0; font-size: 15px; color: #1e293b; line-height: 1.5;">
            Hello <strong>${selectedDispute.supervisor || selectedDispute.agentName || "Supervisor"}</strong>,
          </p>
          <div style="background-color: ${lightBadgeBg}; border: 1px solid ${badgeBg}44; padding: 14px 18px; border-radius: 10px; margin-bottom: 20px; color: ${lightBadgeText}; font-size: 14.5px; font-weight: 700; line-height: 1.5;">
            Your QC Call Evaluation Dispute for agent <strong>${selectedDispute.agentName}</strong> has been <strong>${resStatus.toUpperCase()}</strong> after QC review.
          </div>

          <!-- 3. Call & Agent Details Table -->
          <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px; margin-bottom: 20px;">
            <div style="font-size: 11px; font-weight: 800; color: #64748b; border-bottom: 1px solid #e2e8f0; padding-bottom: 8px; margin-bottom: 14px; text-transform: uppercase; letter-spacing: 1px;">
              Call & Agent Details
            </div>
            <table style="width: 100%; border-collapse: collapse; font-size: 13px; color: #1e293b; line-height: 1.6;">
              <tr>
                <td style="padding: 6px 0; font-weight: 700; color: #64748b; width: 38%;">Agent:</td>
                <td style="padding: 6px 0; font-weight: 800; color: #0f172a; font-size: 14px;">${selectedDispute.agentName}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; font-weight: 700; color: #64748b;">Call Date:</td>
                <td style="padding: 6px 0; font-weight: 700; color: #0f172a;">${selectedDispute.callDate}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; font-weight: 700; color: #64748b;">Call Type:</td>
                <td style="padding: 6px 0;"><span style="background-color: #f3e8ff; color: #6b21a8; padding: 3px 8px; border-radius: 6px; font-weight: 800; font-size: 12px; border: 1px solid #e9d5ff;">${selectedDispute.callType}</span></td>
              </tr>
              <tr>
                <td style="padding: 6px 0; font-weight: 700; color: #64748b;">Phone Number:</td>
                <td style="padding: 6px 0; font-family: monospace; font-weight: 700; color: #0f172a;">${selectedDispute.phoneNumber}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; font-weight: 700; color: #64748b;">Order ID:</td>
                <td style="padding: 6px 0; font-family: monospace; font-weight: 800; color: #7c3aed;">${selectedDispute.orderId}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; font-weight: 700; color: #64748b;">Lead ID:</td>
                <td style="padding: 6px 0; font-family: monospace; font-weight: 800; color: #7c3aed;">${selectedDispute.leadId}</td>
              </tr>
            </table>
          </div>

          <!-- 4. Original Dispute Explanation -->
          <div style="background-color: #f1f5f9; border: 1px solid #cbd5e1; border-left: 5px solid #3b82f6; padding: 18px; border-radius: 0 10px 10px 0; margin-bottom: 20px;">
            <div style="font-size: 11px; font-weight: 800; color: #1e40af; text-transform: uppercase; letter-spacing: 0.8px; margin-bottom: 8px;">
              Original Dispute Explanation
            </div>
            <div style="font-size: 13.5px; color: #1e293b; line-height: 1.6; white-space: pre-wrap; font-weight: 500;">${selectedDispute.disputeExplanation}</div>
          </div>

          <!-- 5. QC Resolution Status & QA Remarks -->
          <div style="background-color: #faf5ff; border: 1px solid #e9d5ff; border-left: 5px solid ${badgeBg}; padding: 18px; border-radius: 0 10px 10px 0; margin-bottom: 20px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
              <div style="font-size: 11px; font-weight: 800; color: #6b21a8; text-transform: uppercase; letter-spacing: 0.8px;">
                QA Remarks & Audit Findings
              </div>
              <div style="font-size: 11px; font-weight: 800; color: #581c87;">
                QC Supervisor: ${supervisorName || "QC Supervisor"}
              </div>
            </div>
            <div style="font-size: 13.5px; color: #0f172a; line-height: 1.6; white-space: pre-wrap; font-weight: 600;">${finalQaRemarks}</div>
          </div>

          <!-- Footer -->
          <div style="border-top: 1px solid #e2e8f0; padding-top: 16px; font-size: 11px; color: #94a3b8; text-align: center;">
            Resolution timestamp: ${sentNowTs} &bull; Reviewed by ${supervisorName || "QC Supervisor"} &bull; AGM QC Call Evaluation Center
          </div>
        </div>
      `;

      await sendGmailHTML(supervisorName || "AGM QC Supervisor", emailTo.trim(), emailSubject.trim(), htmlContent, token, emailCc.trim());

      onAlert(`Dispute resolution set to "${resStatus}" and notification email dispatched successfully!`, "success");
      setShowEmailModal(false);
      setSelectedDispute(null);
      await fetchDisputes();
    } catch (err: any) {
      onAlert("Failed to send resolution: " + err.message, "error");
    } finally {
      setSendingEmail(false);
    }
  };

  // Statistics Calculation
  const totalSubmitted = disputes.length;
  const totalApprovedReconsidered = disputes.filter(
    d => d.status === "Approved" || d.status === "Reconsidered"
  ).length;
  const totalDenied = disputes.filter(d => d.status === "Denied").length;
  const totalPending = disputes.filter(d => d.status === "Under review").length;

  // Filtered List
  const filteredDisputes = disputes.filter(d => {
    if (statusFilter !== "All" && d.status !== statusFilter) return false;
    if (callTypeFilter !== "All" && d.callType !== callTypeFilter) return false;
    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase().trim();
      const matchAgent = d.agentName.toLowerCase().includes(term);
      const matchSup = d.supervisor.toLowerCase().includes(term);
      const matchOrder = d.orderId.toLowerCase().includes(term);
      const matchLead = d.leadId.toLowerCase().includes(term);
      const matchPhone = d.phoneNumber.toLowerCase().includes(term);
      const matchExp = d.disputeExplanation.toLowerCase().includes(term);
      return matchAgent || matchSup || matchOrder || matchLead || matchPhone || matchExp;
    }
    return true;
  });

  return (
    <div className="bg-slate-900 text-slate-100 border-2 border-purple-500/40 p-4 md:p-6 rounded-3xl shadow-2xl space-y-6 font-sans">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center border-b border-slate-800 pb-4 gap-4">
        <div>
          <h2 className="text-xl md:text-2xl font-black text-white flex items-center gap-2.5">
            <span className="w-3 h-3 rounded-full bg-purple-500 animate-pulse" />
            <i className="fas fa-balance-scale text-purple-400" />
            QC Call Evaluation Dispute Center
          </h2>
          <p className="text-xs md:text-sm text-slate-300 font-medium mt-1">
            Submit QC evaluation disputes, track real-time resolution status, and manage supervisor audits.
          </p>
        </div>

        {/* Action Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2 self-stretch md:self-auto">
          <button
            onClick={() => setActiveSubTab("dashboard")}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
              activeSubTab === "dashboard"
                ? "bg-purple-600 text-white shadow-lg scale-102"
                : "bg-slate-800 text-slate-300 hover:bg-slate-700 border border-slate-700"
            }`}
          >
            <i className="fas fa-chart-line text-xs" /> Dispute Dashboard
          </button>

          <button
            onClick={() => setActiveSubTab("form")}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
              activeSubTab === "form"
                ? "bg-purple-600 text-white shadow-lg scale-102"
                : "bg-slate-800 text-slate-300 hover:bg-slate-700 border border-slate-700"
            }`}
          >
            <i className="fas fa-plus-circle text-xs" /> Submit New Dispute
          </button>

          {isQCSupervisor && (
            <>
              <button
                type="button"
                onClick={() => setShowCcManagerModal(true)}
                className="px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all bg-indigo-950/80 text-indigo-200 border border-indigo-700 hover:bg-indigo-900 flex items-center gap-1.5 cursor-pointer shadow-xs"
                title="Manage Call Dispute CC Recipient List (Saved in Google Sheets)"
              >
                <i className="fas fa-users-cog text-indigo-400" /> Manage CC List ({ccRecipients.length})
              </button>
              <span className="bg-purple-950/90 text-purple-200 text-[10px] font-black uppercase px-3 py-1.5 rounded-xl border border-purple-700 flex items-center gap-1.5">
                <i className="fas fa-gavel text-purple-400 text-xs" /> QC Supervisor Privileged
              </span>
            </>
          )}
        </div>
      </div>

      {/* SUMMARY METRICS CARDS */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
        <div className="bg-slate-800/90 p-4 rounded-2xl border border-slate-700 flex items-center gap-3 shadow-md">
          <div className="w-10 h-10 rounded-xl bg-blue-950 text-blue-400 border border-blue-800 flex items-center justify-center text-lg font-bold shrink-0">
            <i className="fas fa-folder-open" />
          </div>
          <div>
            <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">Total Submitted</p>
            <p className="text-xl md:text-2xl font-black text-white">{totalSubmitted}</p>
          </div>
        </div>

        <div className="bg-slate-800/90 p-4 rounded-2xl border border-amber-500/40 flex items-center gap-3 shadow-md">
          <div className="w-10 h-10 rounded-xl bg-amber-950 text-amber-400 border border-amber-800 flex items-center justify-center text-lg font-bold shrink-0">
            <i className="fas fa-hourglass-half animate-spin" />
          </div>
          <div>
            <p className="text-[10px] font-extrabold text-amber-400 uppercase tracking-wider">Under Review (Pending)</p>
            <p className="text-xl md:text-2xl font-black text-amber-300">{totalPending}</p>
          </div>
        </div>

        <div className="bg-slate-800/90 p-4 rounded-2xl border border-emerald-500/40 flex items-center gap-3 shadow-md">
          <div className="w-10 h-10 rounded-xl bg-emerald-950 text-emerald-400 border border-emerald-800 flex items-center justify-center text-lg font-bold shrink-0">
            <i className="fas fa-check-double" />
          </div>
          <div>
            <p className="text-[10px] font-extrabold text-emerald-400 uppercase tracking-wider">Approved / Reconsidered</p>
            <p className="text-xl md:text-2xl font-black text-emerald-300">{totalApprovedReconsidered}</p>
          </div>
        </div>

        <div className="bg-slate-800/90 p-4 rounded-2xl border border-rose-500/40 flex items-center gap-3 shadow-md">
          <div className="w-10 h-10 rounded-xl bg-rose-950 text-rose-400 border border-rose-800 flex items-center justify-center text-lg font-bold shrink-0">
            <i className="fas fa-times-circle" />
          </div>
          <div>
            <p className="text-[10px] font-extrabold text-rose-400 uppercase tracking-wider">Total Denied</p>
            <p className="text-xl md:text-2xl font-black text-rose-300">{totalDenied}</p>
          </div>
        </div>
      </div>

      {/* SUB TAB 1: SUBMIT NEW DISPUTE FORM */}
      {activeSubTab === "form" && (
        <form onSubmit={handleSubmitForm} className="bg-slate-800/90 p-6 rounded-2xl border border-slate-700/80 space-y-5 animate-fadeIn shadow-lg">
          <div className="border-b border-slate-700 pb-3 flex justify-between items-center">
            <h3 className="text-base font-extrabold text-white flex items-center gap-2">
              <i className="fas fa-edit text-purple-400" /> QC Call Evaluation Dispute Form
            </h3>
            <span className="text-xs text-slate-400 font-bold">* Required fields</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Email Field */}
            <div>
              <label className="block text-xs font-bold text-slate-200 mb-1">
                Email <span className="text-rose-400">*</span>
              </label>
              <input
                type="email"
                required
                value={formEmail}
                onChange={e => setFormEmail(e.target.value)}
                placeholder="supervisor@agmarketingflorida.com"
                className="w-full p-2.5 rounded-xl border border-slate-700 bg-slate-950 text-white text-xs font-semibold focus:ring-2 focus:ring-purple-500 focus:outline-none placeholder:text-slate-500"
              />
              <p className="text-[10px] text-slate-400 mt-1">
                Recorded as the response address for dispute resolution emails.
              </p>
            </div>

            {/* Agent Name */}
            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="block text-xs font-bold text-slate-200">
                  Agent Name <span className="text-rose-400">*</span>
                </label>
                {repsList.length > 0 && (
                  <span className="text-[10px] text-purple-300 font-bold">
                    ✓ {repsList.length} Reps loaded from Rep List tab
                  </span>
                )}
              </div>
              {repsList.length > 0 ? (
                <div className="space-y-1.5">
                  <select
                    value={repsList.includes(formAgentName) ? formAgentName : ""}
                    onChange={e => {
                      if (e.target.value) setFormAgentName(e.target.value);
                    }}
                    className="w-full p-2.5 rounded-xl border border-slate-700 bg-slate-950 text-white text-xs font-semibold focus:ring-2 focus:ring-purple-500 focus:outline-none"
                  >
                    <option value="">-- Select Representative from Rep List --</option>
                    {repsList.map((rep, idx) => (
                      <option key={idx} value={rep}>
                        {rep}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    list="reps-list-suggestions"
                    value={formAgentName}
                    onChange={e => setFormAgentName(e.target.value)}
                    placeholder="Or type Agent Name manually..."
                    className="w-full p-2 rounded-xl border border-slate-700 bg-slate-950 text-white text-xs font-medium focus:ring-2 focus:ring-purple-500 focus:outline-none placeholder:text-slate-500"
                  />
                </div>
              ) : (
                <input
                  type="text"
                  required
                  value={formAgentName}
                  onChange={e => setFormAgentName(e.target.value)}
                  placeholder="e.g. Aira Jezua Anquilo"
                  className="w-full p-2.5 rounded-xl border border-slate-700 bg-slate-950 text-white text-xs font-semibold focus:ring-2 focus:ring-purple-500 focus:outline-none placeholder:text-slate-500"
                />
              )}
              <datalist id="reps-list-suggestions">
                {repsList.map((rep, idx) => (
                  <option key={idx} value={rep} />
                ))}
              </datalist>
            </div>

            {/* Supervisor */}
            <div>
              <label className="block text-xs font-bold text-slate-200 mb-1">
                Supervisor
              </label>
              {supervisorsList.length > 0 ? (
                <select
                  value={formSupervisor}
                  onChange={e => setFormSupervisor(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-700 bg-slate-950 text-white text-xs font-semibold focus:ring-2 focus:ring-purple-500 focus:outline-none"
                >
                  <option value="">-- Select Supervisor --</option>
                  {supervisorsList.map((sup, idx) => (
                    <option key={idx} value={sup}>
                      {sup}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={formSupervisor}
                  onChange={e => setFormSupervisor(e.target.value)}
                  placeholder="Supervisor Name"
                  className="w-full p-2.5 rounded-xl border border-slate-700 bg-slate-950 text-white text-xs font-semibold focus:ring-2 focus:ring-purple-500 focus:outline-none placeholder:text-slate-500"
                />
              )}
            </div>

            {/* Call Date */}
            <div>
              <label className="block text-xs font-bold text-slate-200 mb-1">
                Call Date <span className="text-rose-400">*</span>
              </label>
              <input
                type="date"
                required
                value={formCallDate}
                onChange={e => setFormCallDate(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-700 bg-slate-950 text-white text-xs font-semibold focus:ring-2 focus:ring-purple-500 focus:outline-none"
              />
            </div>

            {/* Call Type */}
            <div>
              <label className="block text-xs font-bold text-slate-200 mb-1">
                Call Type <span className="text-rose-400">*</span>
              </label>
              <select
                value={formCallType}
                onChange={e => setFormCallType(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-700 bg-slate-950 text-white text-xs font-semibold focus:ring-2 focus:ring-purple-500 focus:outline-none"
              >
                <option value="Save">Save</option>
                <option value="Cancel/Cancel & Refund">Cancel/Cancel & Refund</option>
                <option value="Refund">Refund</option>
                <option value="Others">Others</option>
              </select>
            </div>

            {/* Phone Number */}
            <div>
              <label className="block text-xs font-bold text-slate-200 mb-1">
                Phone Number <span className="text-rose-400">*</span>
              </label>
              <input
                type="text"
                required
                value={formPhoneNumber}
                onChange={e => setFormPhoneNumber(e.target.value)}
                placeholder="e.g. 555-019-2834"
                className="w-full p-2.5 rounded-xl border border-slate-700 bg-slate-950 text-white text-xs font-semibold focus:ring-2 focus:ring-purple-500 focus:outline-none font-mono placeholder:text-slate-500"
              />
            </div>

            {/* Order ID */}
            <div>
              <label className="block text-xs font-bold text-slate-200 mb-1">
                Order ID <span className="text-rose-400">*</span>
              </label>
              <input
                type="text"
                required
                value={formOrderId}
                onChange={e => setFormOrderId(e.target.value)}
                placeholder="e.g. 7247832154"
                className="w-full p-2.5 rounded-xl border border-slate-700 bg-slate-950 text-white text-xs font-semibold focus:ring-2 focus:ring-purple-500 focus:outline-none font-mono placeholder:text-slate-500"
              />
            </div>

            {/* Lead ID */}
            <div>
              <label className="block text-xs font-bold text-slate-200 mb-1">
                Lead ID <span className="text-rose-400">*</span>
              </label>
              <input
                type="text"
                required
                value={formLeadId}
                onChange={e => setFormLeadId(e.target.value)}
                placeholder="e.g. 6430181"
                className="w-full p-2.5 rounded-xl border border-slate-700 bg-slate-950 text-white text-xs font-semibold focus:ring-2 focus:ring-purple-500 focus:outline-none font-mono placeholder:text-slate-500"
              />
            </div>

            {/* Dispute Email Address & CC */}
            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-200 mb-1">
                Dispute Email Address & CC List (Optional extra notification recipients)
              </label>
              <input
                type="text"
                value={formCcEmail}
                onChange={e => setFormCcEmail(e.target.value)}
                placeholder="e.g. mcano@agmarketingflorida.com, diego@agmarketingflorida.com"
                className="w-full p-2.5 rounded-xl border border-slate-700 bg-slate-950 text-white text-xs font-semibold focus:ring-2 focus:ring-purple-500 focus:outline-none font-mono placeholder:text-slate-500"
              />
            </div>

            {/* Dispute Explanation */}
            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-200 mb-1">
                Dispute Explanation <span className="text-rose-400">*</span>
              </label>
              <textarea
                required
                rows={4}
                value={formDisputeExplanation}
                onChange={e => setFormDisputeExplanation(e.target.value)}
                placeholder="e.g. At minute 02:05, Aira offered an extension. At minute 03:53, she offered the reward dollars..."
                className="w-full p-3 rounded-xl border border-slate-700 bg-slate-950 text-white text-xs font-medium focus:ring-2 focus:ring-purple-500 focus:outline-none leading-relaxed placeholder:text-slate-500"
              />
            </div>
          </div>

          {/* Form Controls */}
          <div className="flex flex-wrap items-center justify-end gap-3 pt-3 border-t border-slate-700">
            <button
              type="button"
              onClick={handleClearForm}
              className="px-5 py-2.5 rounded-xl text-xs font-bold text-slate-300 bg-slate-900 border border-slate-700 hover:bg-slate-800 transition-all cursor-pointer"
            >
              <i className="fas fa-eraser mr-1.5" /> Clear Form
            </button>

            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 rounded-xl text-xs font-black text-white bg-purple-600 hover:bg-purple-700 transition-all shadow-md flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <i className="fas fa-spinner fa-spin" /> Submitting & Sending Notification...
                </>
              ) : (
                <>
                  <i className="fas fa-paper-plane" /> Submit Dispute
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {/* SUB TAB 2: DISPUTE DASHBOARD & REAL-TIME TRACKING */}
      {activeSubTab === "dashboard" && (
        <div className="space-y-4 animate-fadeIn">
          {/* Search & Filter Bar */}
          <div className="bg-slate-800/90 p-4 rounded-2xl border border-slate-700/80 flex flex-col md:flex-row justify-between items-stretch md:items-center gap-3 shadow-md">
            <div className="relative flex-1">
              <i className="fas fa-search absolute left-3.5 top-3 text-slate-400 text-xs" />
              <input
                type="text"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="Search by Agent, Order ID, Lead ID, Phone, Supervisor..."
                className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-700 bg-slate-950 text-white text-xs font-semibold focus:ring-2 focus:ring-purple-500 focus:outline-none placeholder:text-slate-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
                className="p-2 rounded-xl border border-slate-700 bg-slate-950 text-white text-xs font-bold focus:ring-2 focus:ring-purple-500 focus:outline-none cursor-pointer"
              >
                <option value="All">All Statuses</option>
                <option value="Under review">Under Review</option>
                <option value="Approved">Approved</option>
                <option value="Reconsidered">Reconsidered</option>
                <option value="Resolved">Resolved</option>
                <option value="Denied">Denied</option>
              </select>

              <select
                value={callTypeFilter}
                onChange={e => setCallTypeFilter(e.target.value)}
                className="p-2 rounded-xl border border-slate-700 bg-slate-950 text-white text-xs font-bold focus:ring-2 focus:ring-purple-500 focus:outline-none cursor-pointer"
              >
                <option value="All">All Call Types</option>
                <option value="Save">Save</option>
                <option value="Cancel/Cancel & Refund">Cancel/Cancel & Refund</option>
                <option value="Refund">Refund</option>
                <option value="Others">Others</option>
              </select>

              <button
                onClick={fetchDisputes}
                disabled={loading}
                title="Refresh Real-Time Disputes"
                className="p-2 px-3.5 rounded-xl border border-slate-700 bg-slate-950 hover:bg-slate-900 text-slate-200 text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
              >
                <i className={`fas fa-sync-alt ${loading ? "fa-spin" : ""}`} /> Refresh
              </button>
            </div>
          </div>

          {/* REAL-TIME DISPUTES TABLE / CARDS */}
          {loading ? (
            <div className="py-16 text-center text-slate-400 space-y-2 bg-slate-800/50 rounded-2xl border border-slate-700">
              <i className="fas fa-spinner fa-spin text-3xl text-purple-400" />
              <p className="text-xs font-bold uppercase tracking-wider">Loading QC Call Disputes from Google Sheet...</p>
            </div>
          ) : filteredDisputes.length === 0 ? (
            <div className="py-16 border-2 border-dashed border-slate-700 rounded-2xl text-center text-slate-400 text-xs font-semibold bg-slate-800/40">
              <i className="fas fa-inbox text-3xl mb-2 text-slate-500 block" />
              No QC disputes match the current filters.
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-700/80 rounded-2xl bg-slate-800/90 shadow-xl">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="bg-slate-950/90 text-purple-300 uppercase font-black text-[11px] tracking-wider border-b border-slate-700">
                    <th className="p-3.5 pl-4">Timestamp & Call Date</th>
                    <th className="p-3.5">Agent & Supervisor</th>
                    <th className="p-3.5">Call Type</th>
                    <th className="p-3.5">Order / Lead / Phone</th>
                    <th className="p-3.5 max-w-xs">Dispute Explanation</th>
                    <th className="p-3.5">Real-Time Status</th>
                    <th className="p-3.5 text-right pr-4">QC Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-700/60 font-medium text-slate-200">
                  {filteredDisputes.map((item, idx) => {
                    const isPending = item.status === "Under review";

                    return (
                      <tr
                        key={idx}
                        onClick={() => setViewingDetailDispute(item)}
                        className="hover:bg-purple-950/40 cursor-pointer transition-colors group"
                        title="Click to view full dispute details"
                      >
                        <td className="p-3.5 pl-4">
                          <span className="font-bold text-white block">{item.callDate}</span>
                          <span className="text-[10px] text-slate-400 font-mono block mt-0.5">{item.timestamp}</span>
                        </td>
                        <td className="p-3.5">
                          <span className="font-black text-purple-300 group-hover:text-purple-200 group-hover:underline flex items-center gap-1">
                            {item.agentName}
                            <i className="fas fa-external-link-alt text-[9px] opacity-0 group-hover:opacity-100 transition-opacity" />
                          </span>
                          <span className="text-[11px] text-slate-300 block">Sup: {item.supervisor || "N/A"}</span>
                          <span className="text-[10px] text-slate-400 font-mono block">{item.email}</span>
                        </td>
                        <td className="p-3.5">
                          <span className="bg-purple-950/80 text-purple-200 font-bold px-2.5 py-1 rounded-lg text-[11px] border border-purple-800/80 inline-block shadow-2xs">
                            {item.callType}
                          </span>
                        </td>
                        <td className="p-3.5 font-mono text-[11px] text-slate-200">
                          <div><strong className="text-slate-400 font-sans">Order:</strong> {item.orderId}</div>
                          <div><strong className="text-slate-400 font-sans">Lead:</strong> {item.leadId}</div>
                          <div><strong className="text-slate-400 font-sans">Phone:</strong> {item.phoneNumber}</div>
                        </td>
                        <td className="p-3.5 max-w-xs">
                          <p className="text-slate-200 line-clamp-3 text-xs leading-relaxed font-medium">
                            {item.disputeExplanation}
                          </p>
                          {item.explanation && (
                            <div className="mt-1.5 p-2 rounded-lg bg-slate-950/80 border border-purple-800/70 text-[11px]">
                              <span className="font-bold text-purple-300 block">QC Resolution Feedback:</span>
                              <span className="text-slate-300 italic">{item.explanation}</span>
                            </div>
                          )}
                        </td>
                        <td className="p-3.5">
                          {isPending ? (
                            <span className="bg-amber-950/90 text-amber-200 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border border-amber-600/80 flex items-center gap-1.5 w-max shadow-2xs">
                              <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
                              Under review
                            </span>
                          ) : item.status === "Approved" ? (
                            <span className="bg-emerald-950/90 text-emerald-200 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border border-emerald-600/80 flex items-center gap-1.5 w-max shadow-2xs">
                              <i className="fas fa-check-circle text-emerald-400" />
                              Approved
                            </span>
                          ) : item.status === "Reconsidered" ? (
                            <span className="bg-indigo-950/90 text-indigo-200 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border border-indigo-600/80 flex items-center gap-1.5 w-max shadow-2xs">
                              <i className="fas fa-redo text-indigo-400" />
                              Reconsidered
                            </span>
                          ) : item.status === "Resolved" ? (
                            <span className="bg-teal-950/90 text-teal-200 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border border-teal-600/80 flex items-center gap-1.5 w-max shadow-2xs">
                              <i className="fas fa-check-double text-teal-400" />
                              Resolved
                            </span>
                          ) : (
                            <span className="bg-rose-950/90 text-rose-200 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border border-rose-600/80 flex items-center gap-1.5 w-max shadow-2xs">
                              <i className="fas fa-times-circle text-rose-400" />
                              Denied
                            </span>
                          )}

                          {item.sentNow && (
                            <span className="text-[9px] text-slate-400 font-mono block mt-1">
                              Resolved: {item.sentNow}
                            </span>
                          )}
                        </td>
                        <td className="p-3.5 text-right pr-4" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setViewingDetailDispute(item)}
                              className="px-2.5 py-1.5 bg-slate-700/80 hover:bg-slate-600 text-slate-100 border border-slate-600 rounded-xl text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
                              title="View Full Dispute Details"
                            >
                              <i className="fas fa-eye text-xs" /> View
                            </button>
                            {isQCSupervisor && (
                              <button
                                type="button"
                                onClick={() => handleOpenResolutionModal(item)}
                                className="px-3 py-1.5 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-black transition-all shadow-md flex items-center gap-1 cursor-pointer"
                              >
                                <i className="fas fa-gavel text-xs" /> {isPending ? "Resolve" : "Edit Status"}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* MODAL 1: QC SUPERVISOR RESOLUTION MODAL */}
      {selectedDispute && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs animate-fadeIn">
          <div className="bg-slate-900 border-2 border-purple-500 rounded-3xl max-w-2xl w-full p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto font-sans text-white">
            <div className="flex justify-between items-start border-b border-slate-700/80 pb-3">
              <div>
                <h3 className="text-lg font-black text-white flex items-center gap-2">
                  <i className="fas fa-gavel text-purple-400" /> QC Dispute Resolution Review
                </h3>
                <p className="text-xs text-slate-300 font-medium mt-0.5">
                  Set dispute resolution status, provide explanation, and send resolution notification.
                </p>
              </div>
              <button
                onClick={() => setSelectedDispute(null)}
                className="text-slate-400 hover:text-white text-xl font-bold cursor-pointer"
              >
                &times;
              </button>
            </div>

            {/* Dispute Summary Block */}
            <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-2 text-xs">
              <div className="grid grid-cols-2 gap-2 font-semibold">
                <div><strong className="text-slate-400">Agent Name:</strong> <span className="text-white font-bold">{selectedDispute.agentName}</span></div>
                <div><strong className="text-slate-400">Supervisor:</strong> <span className="text-slate-200">{selectedDispute.supervisor}</span></div>
                <div><strong className="text-slate-400">Call Date:</strong> <span className="text-slate-200">{selectedDispute.callDate}</span></div>
                <div><strong className="text-slate-400">Call Type:</strong> <span className="text-slate-200">{selectedDispute.callType}</span></div>
                <div><strong className="text-slate-400">Order ID:</strong> <span className="font-mono text-purple-300">{selectedDispute.orderId}</span></div>
                <div><strong className="text-slate-400">Lead ID:</strong> <span className="font-mono text-purple-300">{selectedDispute.leadId}</span></div>
              </div>
              <div className="pt-2 border-t border-slate-800">
                <strong className="text-slate-400 block mb-1">Dispute Explanation:</strong>
                <p className="text-slate-200 italic bg-slate-900 p-2.5 rounded-xl border border-slate-800 leading-relaxed">
                  {selectedDispute.disputeExplanation}
                </p>
              </div>
            </div>

            {/* Status Selection */}
            <div>
              <label className="block text-xs font-extrabold text-slate-200 mb-2">
                Select Resolution Status <span className="text-rose-400">*</span>
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <button
                  type="button"
                  onClick={() => setResStatus("Approved")}
                  className={`p-3 rounded-2xl border-2 text-xs font-black transition-all flex flex-col items-center gap-1 cursor-pointer ${
                    resStatus === "Approved"
                      ? "bg-emerald-600 text-white border-emerald-400 shadow-md scale-102"
                      : "bg-slate-950 text-slate-300 border-slate-800 hover:bg-slate-800"
                  }`}
                >
                  <i className="fas fa-check-circle text-lg" /> Approved
                </button>

                <button
                  type="button"
                  onClick={() => setResStatus("Reconsidered")}
                  className={`p-3 rounded-2xl border-2 text-xs font-black transition-all flex flex-col items-center gap-1 cursor-pointer ${
                    resStatus === "Reconsidered"
                      ? "bg-indigo-600 text-white border-indigo-400 shadow-md scale-102"
                      : "bg-slate-950 text-slate-300 border-slate-800 hover:bg-slate-800"
                  }`}
                >
                  <i className="fas fa-redo text-lg" /> Reconsidered
                </button>

                <button
                  type="button"
                  onClick={() => setResStatus("Resolved")}
                  className={`p-3 rounded-2xl border-2 text-xs font-black transition-all flex flex-col items-center gap-1 cursor-pointer ${
                    resStatus === "Resolved"
                      ? "bg-teal-600 text-white border-teal-400 shadow-md scale-102"
                      : "bg-slate-950 text-slate-300 border-slate-800 hover:bg-slate-800"
                  }`}
                >
                  <i className="fas fa-check-double text-lg" /> Resolved
                </button>

                <button
                  type="button"
                  onClick={() => setResStatus("Denied")}
                  className={`p-3 rounded-2xl border-2 text-xs font-black transition-all flex flex-col items-center gap-1 cursor-pointer ${
                    resStatus === "Denied"
                      ? "bg-rose-600 text-white border-rose-400 shadow-md scale-102"
                      : "bg-slate-950 text-slate-300 border-slate-800 hover:bg-slate-800"
                  }`}
                >
                  <i className="fas fa-times-circle text-lg" /> Denied
                </button>
              </div>
            </div>

            {/* Resolution Explanation */}
            <div>
              <label className="block text-xs font-extrabold text-slate-200 mb-1">
                Resolution Explanation & Feedback <span className="text-rose-400">*</span>
              </label>
              <textarea
                required
                rows={4}
                value={resExplanation}
                onChange={e => setResExplanation(e.target.value)}
                placeholder="Detail the QC evaluation audit findings, minute timestamps, policy justifications, or coaching points..."
                className="w-full p-3 rounded-xl border border-slate-700 bg-slate-950 text-white text-xs font-medium focus:ring-2 focus:ring-purple-500 focus:outline-none placeholder:text-slate-500"
              />
            </div>

            {/* Modal Controls */}
            <div className="flex justify-end gap-3 pt-3 border-t border-slate-800">
              <button
                onClick={() => setSelectedDispute(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-300 bg-slate-800 hover:bg-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handlePrepareEmailModal}
                className="px-5 py-2 rounded-xl text-xs font-black text-white bg-purple-600 hover:bg-purple-500 transition-all shadow-md flex items-center gap-2 cursor-pointer"
              >
                <i className="fas fa-envelope-open-text" /> Preview & Edit Resolution Email
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: RESOLUTION EMAIL COMPOSER MODAL (EDIT CONTENT BEFORE SENDING) */}
      {showEmailModal && selectedDispute && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-xs animate-fadeIn">
          <div className="bg-slate-900 border-2 border-indigo-500 rounded-3xl max-w-3xl w-full p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto font-sans text-white">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <i className="fas fa-paper-plane text-indigo-400" /> Edit Resolution Email Content
              </h3>
              <button
                onClick={() => setShowEmailModal(false)}
                className="text-slate-400 hover:text-white text-xl font-bold cursor-pointer"
              >
                &times;
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-300 mb-1">Sender (QC Reviewer):</label>
                <div className="w-full p-2.5 rounded-xl border border-slate-700 bg-slate-950/80 text-purple-300 font-bold flex items-center justify-between cursor-not-allowed select-none">
                  <span className="flex items-center gap-2">
                    <i className="fas fa-user-shield text-purple-400" />
                    {supervisorName || "QC Supervisor"} ({supervisorEmail})
                  </span>
                  <span className="text-[10px] bg-purple-900/60 text-purple-200 border border-purple-700 px-2 py-0.5 rounded-md font-extrabold uppercase">
                    Locked Sender
                  </span>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-300 mb-1">To (Supervisor):</label>
                <input
                  type="email"
                  value={emailTo}
                  onChange={e => setEmailTo(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-700 bg-slate-950 text-white font-mono"
                />
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block font-bold text-slate-300">CC List:</label>
                  <button
                    type="button"
                    onClick={() => setShowCcManagerModal(true)}
                    className="text-[11px] font-bold text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <i className="fas fa-cog text-xs" /> Manage Call Dispute CC List
                  </button>
                </div>
                <input
                  type="text"
                  value={emailCc}
                  onChange={e => setEmailCc(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-700 bg-slate-950 text-white font-mono text-xs"
                />
                {/* Quick Toggle CC Recipients from Call Dispute CC tab */}
                {ccRecipients.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 bg-slate-950 p-2 rounded-xl border border-slate-800">
                    <span className="text-[10px] font-extrabold uppercase text-slate-400 mr-1">Quick Add CC:</span>
                    {ccRecipients.map((rec, idx) => {
                      const isSelected = emailCc.toLowerCase().includes(rec.email.toLowerCase());
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            const list = emailCc.split(",").map(s => s.trim()).filter(Boolean);
                            let newList: string[];
                            if (isSelected) {
                              newList = list.filter(e => e.toLowerCase() !== rec.email.toLowerCase());
                            } else {
                              newList = [...list, rec.email];
                            }
                            setEmailCc(newList.join(", "));
                          }}
                          className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold transition-all border cursor-pointer flex items-center gap-1 ${
                            isSelected
                              ? "bg-indigo-600 text-white border-indigo-500 shadow-2xs"
                              : "bg-slate-900 text-slate-300 border-slate-700 hover:border-indigo-400"
                          }`}
                        >
                          <i className={`fas ${isSelected ? "fa-check-circle" : "fa-plus-circle"} text-[10px]`} />
                          {rec.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-300 mb-1">Subject:</label>
                <input
                  type="text"
                  value={emailSubject}
                  onChange={e => setEmailSubject(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-700 bg-slate-950 text-white font-bold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-300 mb-1">Email Content (Editable):</label>
                <textarea
                  rows={12}
                  value={emailBody}
                  onChange={e => setEmailBody(e.target.value)}
                  className="w-full p-3 rounded-xl border border-slate-700 bg-slate-950 text-white font-mono text-xs leading-relaxed focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-slate-800">
              <button
                onClick={() => setShowEmailModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-300 bg-slate-800 hover:bg-slate-700 cursor-pointer"
              >
                Back to Edit Status
              </button>
              <button
                onClick={handleSendResolutionEmailAndSave}
                disabled={sendingEmail}
                className="px-6 py-2.5 rounded-xl text-xs font-black text-white bg-indigo-600 hover:bg-indigo-500 transition-all shadow-md flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {sendingEmail ? (
                  <>
                    <i className="fas fa-spinner fa-spin" /> Dispatching Email & Updating Sheet...
                  </>
                ) : (
                  <>
                    <i className="fas fa-paper-plane" /> Send Resolution Email & Finalize
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: CALL DISPUTE CC LIST MANAGER MODAL */}
      {showCcManagerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-xs animate-fadeIn font-sans">
          <div className="bg-slate-900 border-2 border-indigo-500 rounded-3xl max-w-xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto text-white">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <i className="fas fa-users-cog text-indigo-400" /> Call Dispute CC List Manager
              </h3>
              <button
                onClick={() => setShowCcManagerModal(false)}
                className="text-slate-400 hover:text-white text-xl font-bold cursor-pointer"
              >
                &times;
              </button>
            </div>

            <p className="text-xs text-slate-300 font-medium leading-relaxed">
              QC Supervisors can add or remove members from the default CC list below. Updates are saved directly to Google Sheets tab <strong className="text-purple-300">Call Dispute CC</strong>.
            </p>

            {/* Add New Recipient Form */}
            <form onSubmit={handleAddCcRecipient} className="bg-indigo-950/40 p-3.5 rounded-2xl border border-indigo-800/80 space-y-3">
              <span className="text-xs font-bold text-indigo-200 block">Add New CC Recipient</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Full Name (e.g. Maria Cano)"
                  value={newCcName}
                  onChange={e => setNewCcName(e.target.value)}
                  className="p-2 rounded-xl border border-indigo-800 bg-slate-950 text-white text-xs font-semibold focus:outline-none placeholder:text-slate-500"
                />
                <input
                  type="email"
                  required
                  placeholder="Email Address (e.g. mcano@...)"
                  value={newCcEmail}
                  onChange={e => setNewCcEmail(e.target.value)}
                  className="p-2 rounded-xl border border-indigo-800 bg-slate-950 text-white text-xs font-semibold focus:outline-none placeholder:text-slate-500"
                />
              </div>
              <button
                type="submit"
                disabled={savingCcList}
                className="w-full py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {savingCcList ? <i className="fas fa-spinner fa-spin" /> : <i className="fas fa-user-plus" />} Add Recipient & Save to Sheet
              </button>
            </form>

            {/* Current Recipient List */}
            <div className="space-y-2">
              <span className="text-xs font-extrabold text-slate-200 block">
                Current Configured CC Recipients ({ccRecipients.length})
              </span>
              <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                {ccRecipients.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">No CC recipients configured.</p>
                ) : (
                  ccRecipients.map((c, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between bg-slate-950 p-2.5 rounded-xl border border-slate-800 text-xs"
                    >
                      <div className="flex flex-col">
                        <span className="font-bold text-slate-100">{c.name}</span>
                        <span className="text-[11px] text-slate-400 font-mono">{c.email}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveCcRecipient(c.email)}
                        disabled={savingCcList}
                        className="text-rose-500 hover:text-rose-700 p-1.5 hover:bg-rose-50 dark:hover:bg-rose-950 rounded-lg transition-colors cursor-pointer"
                        title="Remove from CC List"
                      >
                        <i className="fas fa-trash-alt text-xs" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                onClick={() => setShowCcManagerModal(false)}
                className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-slate-800 hover:bg-slate-900 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: FULL DISPUTE DETAILS DIALOGUE BOX */}
      {viewingDetailDispute && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs animate-fadeIn font-sans">
          <div className="bg-white dark:bg-slate-900 border border-purple-500/30 rounded-3xl max-w-2xl w-full p-6 shadow-2xl space-y-5 max-h-[92vh] overflow-y-auto">
            {/* Header */}
            <div className="flex justify-between items-start border-b border-slate-200 dark:border-slate-800 pb-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-black uppercase tracking-wider text-purple-700 dark:text-purple-300 bg-purple-100 dark:bg-purple-950/80 px-3 py-1 rounded-lg border border-purple-200 dark:border-purple-800 flex items-center gap-1.5">
                    <i className="fas fa-file-alt text-purple-600 dark:text-purple-400" /> QC Call Dispute Record
                  </span>
                  {viewingDetailDispute.status === "Under review" ? (
                    <span className="bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider border border-amber-300 dark:border-amber-800 inline-flex items-center gap-1.5 shadow-2xs">
                      <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
                      Under Review
                    </span>
                  ) : viewingDetailDispute.status === "Approved" ? (
                    <span className="bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider border border-emerald-300 dark:border-emerald-800 inline-flex items-center gap-1.5 shadow-2xs">
                      <i className="fas fa-check-circle" /> Approved
                    </span>
                  ) : viewingDetailDispute.status === "Reconsidered" ? (
                    <span className="bg-indigo-100 dark:bg-indigo-950/80 text-indigo-800 dark:text-indigo-300 px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider border border-indigo-300 dark:border-indigo-800 inline-flex items-center gap-1.5 shadow-2xs">
                      <i className="fas fa-redo" /> Reconsidered
                    </span>
                  ) : viewingDetailDispute.status === "Resolved" ? (
                    <span className="bg-teal-100 dark:bg-teal-950/80 text-teal-800 dark:text-teal-300 px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider border border-teal-300 dark:border-teal-800 inline-flex items-center gap-1.5 shadow-2xs">
                      <i className="fas fa-check-double" /> Resolved
                    </span>
                  ) : (
                    <span className="bg-rose-100 dark:bg-rose-950/80 text-rose-800 dark:text-rose-300 px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider border border-rose-300 dark:border-rose-800 inline-flex items-center gap-1.5 shadow-2xs">
                      <i className="fas fa-times-circle" /> Denied
                    </span>
                  )}
                </div>
                <h2 className="text-2xl font-black text-slate-900 dark:text-white pt-1">
                  {viewingDetailDispute.agentName}
                </h2>
              </div>
              <button
                onClick={() => setViewingDetailDispute(null)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 text-lg font-bold flex items-center justify-center transition-colors cursor-pointer"
                title="Close"
              >
                &times;
              </button>
            </div>

            {/* Structured Information Cards */}
            <div className="space-y-3">
              {/* Personnel & Call Meta Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Personnel Card */}
                <div className="bg-slate-50 dark:bg-slate-950/80 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-purple-600 dark:text-purple-400 border-b border-slate-200 dark:border-slate-800/80 pb-1.5">
                    <i className="fas fa-user-tie text-purple-500" /> Personnel Information
                  </div>
                  <div className="space-y-2 text-xs">
                    <div>
                      <span className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase block">Agent Name</span>
                      <span className="text-sm font-black text-slate-900 dark:text-white">{viewingDetailDispute.agentName}</span>
                    </div>
                    <div>
                      <span className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase block">Supervisor</span>
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200">{viewingDetailDispute.supervisor || "N/A"}</span>
                    </div>
                    <div>
                      <span className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase block">Submitter Email</span>
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 font-mono break-all">{viewingDetailDispute.email}</span>
                    </div>
                  </div>
                </div>

                {/* Call Metadata Card */}
                <div className="bg-slate-50 dark:bg-slate-950/80 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-purple-600 dark:text-purple-400 border-b border-slate-200 dark:border-slate-800/80 pb-1.5">
                    <i className="fas fa-phone-alt text-purple-500" /> Call Details
                  </div>
                  <div className="space-y-2 text-xs">
                    <div>
                      <span className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase block">Call Date</span>
                      <span className="text-sm font-black text-slate-900 dark:text-white">{viewingDetailDispute.callDate}</span>
                    </div>
                    <div>
                      <span className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase block">Call Type</span>
                      <span className="inline-block mt-0.5 px-2.5 py-0.5 rounded-md bg-purple-100 dark:bg-purple-900/60 text-purple-800 dark:text-purple-200 font-extrabold text-xs border border-purple-200 dark:border-purple-800">
                        {viewingDetailDispute.callType}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase block">Dispute Submitted At</span>
                      <span className="text-xs font-medium text-slate-600 dark:text-slate-400 font-mono">{viewingDetailDispute.timestamp}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Reference Numbers Banner */}
              <div className="bg-slate-50 dark:bg-slate-950/80 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-2 flex items-center gap-1">
                  <i className="fas fa-hashtag text-purple-500" /> Reference Identifiers
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Lead ID</span>
                    <span className="text-xs font-extrabold font-mono text-purple-700 dark:text-purple-300">
                      {viewingDetailDispute.leadId || "N/A"}
                    </span>
                  </div>
                  <div className="bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Order ID</span>
                    <span className="text-xs font-extrabold font-mono text-slate-800 dark:text-slate-200">
                      {viewingDetailDispute.orderId || "N/A"}
                    </span>
                  </div>
                  <div className="bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Phone Number</span>
                    <span className="text-xs font-extrabold font-mono text-slate-800 dark:text-slate-200">
                      {viewingDetailDispute.phoneNumber || "N/A"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Full Dispute Explanation */}
              <div className="bg-slate-50 dark:bg-slate-950/80 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
                <span className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <i className="fas fa-quote-left text-purple-600" /> Full Dispute Explanation
                </span>
                <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap font-medium max-h-56 overflow-y-auto">
                  {viewingDetailDispute.disputeExplanation}
                </div>
              </div>

              {/* QC Resolution Feedback if present */}
              {viewingDetailDispute.explanation && (
                <div className="bg-purple-50/80 dark:bg-purple-950/40 p-4 rounded-2xl border border-purple-200 dark:border-purple-800 space-y-2">
                  <span className="text-xs font-black uppercase tracking-wider text-purple-800 dark:text-purple-300 flex items-center gap-1.5">
                    <i className="fas fa-gavel text-purple-600" /> QC Resolution Feedback
                  </span>
                  <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900/90 border border-purple-200 dark:border-purple-800/80 text-xs sm:text-sm text-slate-800 dark:text-slate-200 italic leading-relaxed">
                    "{viewingDetailDispute.explanation}"
                  </div>
                  {viewingDetailDispute.sentNow && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono flex items-center gap-1 pt-1">
                      <i className="fas fa-clock text-[10px]" /> Resolved Timestamp: {viewingDetailDispute.sentNow}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer Actions */}
            <div className="flex justify-between items-center pt-3 border-t border-slate-200 dark:border-slate-800">
              {isQCSupervisor ? (
                <button
                  type="button"
                  onClick={() => {
                    const disputeToResolve = viewingDetailDispute;
                    setViewingDetailDispute(null);
                    handleOpenResolutionModal(disputeToResolve);
                  }}
                  className="px-5 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-extrabold transition-all shadow-md flex items-center gap-2 cursor-pointer"
                >
                  <i className="fas fa-gavel text-xs" /> {viewingDetailDispute.status === "Under review" ? "Resolve Dispute" : "Edit Resolution Status"}
                </button>
              ) : (
                <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold italic flex items-center gap-1.5">
                  <i className="fas fa-info-circle text-slate-400" /> {viewingDetailDispute.status === "Under review" ? "Awaiting QC Supervisor Review" : "Dispute Status Finalized"}
                </span>
              )}

              <button
                type="button"
                onClick={() => setViewingDetailDispute(null)}
                className="px-6 py-2.5 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
