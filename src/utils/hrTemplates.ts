/**
 * AGM HR Tools - Email HTML & Plaintext Template Builders
 */

export const COMPANY_NAME = "AG Marketing";

function escapeHtml(text: string): string {
  if (!text) return "";
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function formatDateMMDDYYYY(dateString: string): string {
  if (!dateString) return "";
  const date = new Date(dateString);
  if (isNaN(date.getTime())) return dateString;

  const month = (date.getMonth() + 1).toString().padStart(2, "0");
  const day = (date.getDate() + 1).toString().padStart(2, "0"); // compensate for ISO timezone shift
  const year = date.getFullYear();

  return `${month}-${day}-${year}`;
}

export function personalizeText(text: string, emp: { firstName?: string; fullName?: string; email?: string; month?: string }): string {
  if (!text) return "";
  return text
    .replace(/\{\{FirstName\}\}/gi, emp.firstName || "")
    .replace(/\{\{FullName\}\}/gi, emp.fullName || "")
    .replace(/\{\{Email\}\}/gi, emp.email || "")
    .replace(/\{\{Month\}\}/gi, emp.month || "");
}

// 1. DISCIPLINARY EMAIL
export function buildDisciplinaryEmailHtml(data: any): string {
  const offensesHtml = (data.offenses || [])
    .map((o: string) => `<li style="margin-bottom:5px;color:#4b5563;">${escapeHtml(o)}</li>`)
    .join("");

  const formattedDate = data.date ? formatDateMMDDYYYY(data.date) : "";

  const attachmentNotice = data.hasAttachment
    ? `<div style="background:#eff6ff;border:1px solid #3b82f6;border-radius:8px;padding:15px;margin:20px 0;">
        <p style="margin:0;font-size:14px;color:#1e40af;font-weight:600;">&#128206; Attachment Included</p>
        <p style="margin:5px 0 0 0;font-size:13px;color:#3b82f6;">Supporting documentation is attached to this email.</p>
       </div>`
    : "";

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Disciplinary Action Form</title>
</head>
<body style="margin:0;padding:0;font-family:Arial,Helvetica,sans-serif;background-color:#f3f4f6;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f3f4f6;">
    <tr>
      <td align="center" style="padding:20px 10px;">
        <table width="600" cellpadding="0" cellspacing="0" border="0" style="background-color:#ffffff;border-radius:12px;box-shadow:0 4px 6px -1px rgba(0,0,0,0.1);overflow:hidden;">
          
          <tr>
            <td style="background:linear-gradient(135deg,#dc2626 0%,#ea580c 100%);padding:30px;text-align:center;">
              <h1 style="color:#ffffff;margin:0;font-size:24px;font-weight:600;">AG Marketing</h1>
              <p style="color:#fee2e2;margin:8px 0 0 0;font-size:16px;font-weight:600;">Progressive Disciplinary Action Form</p>
            </td>
          </tr>
          
          <tr>
            <td style="padding:30px;">
              
              <h2 style="color:#dc2626;margin:0 0 20px 0;font-size:18px;border-bottom:2px solid #fee2e2;padding-bottom:10px;">Employee Information</h2>
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:20px;">
                <tr><td style="padding:5px 0;font-size:14px;color:#6b7280;width:150px;">Date:</td><td style="padding:5px 0;font-size:14px;color:#111827;font-weight:500;">${escapeHtml(formattedDate)}</td></tr>
                <tr><td style="padding:5px 0;font-size:14px;color:#6b7280;">Employee Name:</td><td style="padding:5px 0;font-size:14px;color:#111827;font-weight:500;">${escapeHtml(data.employeeName)}</td></tr>
                <tr><td style="padding:5px 0;font-size:14px;color:#6b7280;">Job Title:</td><td style="padding:5px 0;font-size:14px;color:#111827;font-weight:500;">${escapeHtml(data.jobTitle)}</td></tr>
                <tr><td style="padding:5px 0;font-size:14px;color:#6b7280;">Manager:</td><td style="padding:5px 0;font-size:14px;color:#111827;font-weight:500;">${escapeHtml(data.managerName)}</td></tr>
                <tr><td style="padding:5px 0;font-size:14px;color:#6b7280;">Supervisor:</td><td style="padding:5px 0;font-size:14px;color:#111827;font-weight:500;">${escapeHtml(data.supervisor)}</td></tr>
                <tr><td style="padding:5px 0;font-size:14px;color:#6b7280;">Team Lead:</td><td style="padding:5px 0;font-size:14px;color:#111827;font-weight:500;">${escapeHtml(data.tl)}</td></tr>
              </table>
              
              <div style="background:#fef2f2;border-left:4px solid #dc2626;padding:15px;margin:20px 0;">
                <p style="margin:0 0 10px 0;font-size:14px;color:#991b1b;font-weight:600;">Type of Warning:</p>
                <p style="margin:0;font-size:18px;color:#dc2626;font-weight:700;">${escapeHtml(data.warningType)}</p>
              </div>
              
              <h3 style="color:#374151;margin:20px 0 10px 0;font-size:14px;font-weight:600;">Type of Offense(s):</h3>
              <ul style="margin:0 0 20px 0;padding-left:20px;">${offensesHtml}</ul>
              
              <h3 style="color:#374151;margin:20px 0 10px 0;font-size:14px;font-weight:600;">Description of Infraction:</h3>
              <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;padding:15px;margin-bottom:20px;">
                <p style="margin:0;font-size:14px;color:#4b5563;line-height:1.6;white-space:pre-wrap;">${escapeHtml(data.description)}</p>
              </div>
              
              <h3 style="color:#374151;margin:20px 0 10px 0;font-size:14px;font-weight:600;">Plan of Improvement:</h3>
              <div style="background:#f0fdf4;border-left:4px solid #16a34a;padding:15px;margin-bottom:20px;">
                <p style="margin:0;font-size:14px;color:#166534;line-height:1.6;white-space:pre-wrap;">${escapeHtml(data.plan)}</p>
              </div>
              
              <h3 style="color:#374151;margin:20px 0 10px 0;font-size:14px;font-weight:600;">Consequences of Further Infractions:</h3>
              <div style="background:#fff7ed;border-left:4px solid #ea580c;padding:15px;margin-bottom:20px;">
                <p style="margin:0;font-size:14px;color:#9a3412;line-height:1.6;white-space:pre-wrap;">${escapeHtml(data.consequences)}</p>
              </div>
              
              ${attachmentNotice}
              
              <div style="border-top:2px solid #e5e7eb;padding-top:20px;margin-top:30px;">
                <h3 style="color:#374151;margin:0 0 15px 0;font-size:14px;font-weight:600;">Acknowledgment of Receipt:</h3>
                <p style="margin:0 0 15px 0;font-size:13px;color:#6b7280;line-height:1.5;">By acknowledging this form, you confirm that your supervisor and your manager have discussed the corrective action and a plan of improvement.</p>
                <table width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td style="padding:10px 0;font-size:14px;color:#374151;"><strong>Rep Initials:</strong> ${data.repInitials ? escapeHtml(data.repInitials) : "____________"}</td>
                    <td style="padding:10px 0;font-size:14px;color:#374151;text-align:right;"><strong>Manager Signature:</strong> ${escapeHtml(data.managerName)}</td>
                  </tr>
                </table>
              </div>
              
            </td>
          </tr>
          
          <tr>
            <td style="background:#f9fafb;padding:20px;border-top:1px solid #e5e7eb;text-align:center;">
              <p style="margin:0;font-size:12px;color:#9ca3af;">AG Marketing &bull; Progressive Disciplinary Action &bull; Confidential</p>
            </td>
          </tr>
          
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

// 2. TERMINATION LETTER
export function buildTerminationEmailHtml(data: any): string {
  const terminationReasonText = data.terminationTemplateText || "This decision was made following company policies.";
  const formattedDate = data.terminationDate ? formatDateMMDDYYYY(data.terminationDate) : "";

  const attachmentNotice = data.hasAttachment
    ? `<div style="background:#eff6ff;border:1px solid #3b82f6;border-radius:8px;padding:15px;margin:30px 0;">
        <p style="margin:0;font-size:14px;color:#1e40af;font-weight:600;">&#128206; Attachment Included</p>
        <p style="margin:5px 0 0 0;font-size:13px;color:#3b82f6;">Supporting documentation is attached to this email.</p>
       </div>`
    : "";

  const signatureHtml = data.signatureBase64
    ? `<img src="cid:signature" alt="Supervisor Signature" style="max-width:200px;height:auto;margin-top:10px;" />`
    : "";

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Termination Letter</title>
</head>
<body style="margin:0;padding:0;font-family:Arial,Helvetica,sans-serif;background-color:#f3f4f6;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f3f4f6;">
    <tr>
      <td align="center" style="padding:20px 10px;">
        <table width="600" cellpadding="0" cellspacing="0" border="0" style="background-color:#ffffff;border-radius:12px;box-shadow:0 4px 6px -1px rgba(0,0,0,0.1);overflow:hidden;">
          
          <tr>
            <td style="background:linear-gradient(135deg,#1f2937 0%,#374151 100%);padding:30px;text-align:center;">
              <h1 style="color:#ffffff;margin:0;font-size:24px;font-weight:600;">AG Marketing</h1>
              <p style="color:#d1d5db;margin:8px 0 0 0;font-size:16px;font-weight:600;">Termination Letter</p>
            </td>
          </tr>
          
          <tr>
            <td style="padding:40px 30px;">
              
              <p style="margin:0 0 20px 0;font-size:16px;color:#111827;line-height:1.6;">Hello, ${escapeHtml(data.employeeName)},</p>
              
              <p style="margin:0 0 20px 0;font-size:14px;color:#374151;line-height:1.6;">
                This letter formally informs you that your employment with AG Marketing is terminated effective immediately as of ${escapeHtml(formattedDate)}.
              </p>
              
              <p style="margin:0 0 20px 0;font-size:14px;color:#374151;line-height:1.6;">
                ${terminationReasonText}
              </p>
              
              <p style="margin:0 0 20px 0;font-size:14px;color:#374151;line-height:1.6;">
                As of the termination date, you are no longer an employee of AG Marketing and are not authorized to perform any duties on behalf of the company.
              </p>
              
              <p style="margin:0 0 20px 0;font-size:14px;color:#374151;line-height:1.6;">
                Your final paycheck, including any outstanding payments, will be processed according to legal requirements and company policy.
              </p>
              
              <p style="margin:0 0 20px 0;font-size:14px;color:#374151;line-height:1.6;">
                If you have any questions regarding this matter, feel free to reach out to the operations team.
              </p>
              
              <p style="margin:0 0 30px 0;font-size:14px;color:#374151;line-height:1.6;">
                We wish you the best in your future endeavours.
              </p>
              
              ${attachmentNotice}
              
              <div style="margin-top:40px;padding-top:20px;border-top:1px solid #e5e7eb;">
                <p style="margin:0 0 5px 0;font-size:14px;color:#111827;">Regards,</p>
                <p style="margin:0 0 15px 0;font-size:14px;color:#111827;font-weight:600;">${escapeHtml(data.supervisorName || "Supervisor")}</p>
                ${signatureHtml}
              </div>
              
            </td>
          </tr>
          
          <tr>
            <td style="background:#f9fafb;padding:20px;border-top:1px solid #e5e7eb;text-align:center;">
              <p style="margin:0;font-size:12px;color:#9ca3af;">AG Marketing &bull; Termination Letter &bull; Confidential</p>
            </td>
          </tr>
          
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

// 3. DEACTIVATION NOTICE TO IT
export function buildDeactivationEmailHtml(data: any): string {
  const formattedDate = data.terminationDate ? formatDateMMDDYYYY(data.terminationDate) : "";
  const signatureHtml = data.signatureBase64
    ? `<img src="cid:signature" alt="Supervisor Signature" style="max-width:200px;height:auto;margin-top:10px;" />`
    : "";

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
</head>
<body style="margin:0;padding:20px;font-family:Arial,Helvetica,sans-serif;background-color:#fef2f2;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" border="0" style="background-color:#ffffff;border-radius:12px;box-shadow:0 4px 6px -1px rgba(0,0,0,0.1);">
          <tr>
            <td style="background:#dc2626;padding:20px;text-align:center;">
              <h1 style="color:#ffffff;margin:0;font-size:20px;">&#9888; URGENT: Credential Deactivation Required</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:30px;">
              <p style="font-size:16px;color:#111827;margin-bottom:20px;">Hello Team,</p>
              <p style="font-size:14px;color:#374151;line-height:1.6;margin-bottom:20px;">
                Please deactivate all system credentials and access for the following terminated employee:
              </p>
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f9fafb;border-radius:8px;margin-bottom:20px;">
                <tr>
                  <td style="padding:15px;">
                    <p style="margin:5px 0;font-size:14px;"><strong>Employee Name:</strong> ${escapeHtml(data.employeeName)}</p>
                    <p style="margin:5px 0;font-size:14px;"><strong>Corporate Email:</strong> ${escapeHtml(data.corporateEmail || "N/A")}</p>
                    <p style="margin:5px 0;font-size:14px;"><strong>Username:</strong> ${escapeHtml(data.username || "N/A")}</p>
                    <p style="margin:5px 0;font-size:14px;"><strong>Termination Date:</strong> ${escapeHtml(formattedDate)}</p>
                    <p style="margin:5px 0;font-size:14px;"><strong>Termination Type:</strong> ${escapeHtml(data.terminationReason || "N/A")}</p>
                    <p style="margin:5px 0;font-size:14px;"><strong>Supervisor:</strong> ${escapeHtml(data.supervisorName)}</p>
                  </td>
                </tr>
              </table>
              <p style="font-size:14px;color:#374151;line-height:1.6;margin-bottom:20px;">
                Thanks for your support
              </p>
              
              <div style="margin-top:40px;padding-top:20px;border-top:1px solid #e5e7eb;">
                <p style="margin:0 0 5px 0;font-size:14px;color:#111827;">Regards,</p>
                <p style="margin:0 0 15px 0;font-size:14px;color:#111827;font-weight:600;">${escapeHtml(data.supervisorName || "Supervisor")}</p>
                ${signatureHtml}
              </div>
              
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

// 4. PAYSLIP EMAIL
export function buildPayslipTemplate(data: any): string {
  const messageBody = data.messageBody || "";
  const senderName = data.senderName || "HR Department";
  const signatureHtml = data.signatureHtml || "";

  const formattedBody = messageBody
    .split("\n\n")
    .map((p: string) => p.trim() ? `<p style="margin:0 0 15px 0; line-height:1.6; color:#555555;">${p.replace(/\n/g, "<br>")}</p>` : "")
    .join("");

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>AGM Internal Memo</title>
</head>
<body style="margin:0; padding:20px; background-color:#f5f5f5; font-family:Arial,Helvetica,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px; margin:0 auto; background:#ffffff; border-radius:8px; box-shadow:0 2px 4px rgba(0,0,0,0.1);">

    <tr>
      <td style="background:linear-gradient(135deg,#1e3c72 0%,#2a5298 100%); padding:30px; text-align:center; border-radius:8px 8px 0 0;">
        <h1 style="color:#ffffff; margin:0; font-size:24px; letter-spacing:2px;">AGM Internal Memo</h1>
        ${data.month ? `<p style="color:#FFD700; margin:10px 0 0 0; font-size:14px;">${escapeHtml(data.month)}</p>` : ""}
      </td>
    </tr>

    <tr>
      <td style="padding:30px 30px 20px 30px; color:#333333; font-size:16px; line-height:1.6;">
        <p style="margin:0 0 20px 0;">Hello ${escapeHtml(data.firstName || "Employee")},</p>
        ${formattedBody}
      </td>
    </tr>

    <tr>
      <td style="padding:0 30px 30px 30px;">
        <div style="border-top:1px solid #e0e0e0; padding-top:20px;">
          <p style="margin:0 0 5px 0; color:#666; font-size:14px;">Best regards,</p>
          <p style="margin:0 0 15px 0; font-weight:bold; color:#333; font-size:16px;">${escapeHtml(senderName)}</p>
          ${signatureHtml}
        </div>
      </td>
    </tr>

    <tr>
      <td style="background:#f5f5f5; padding:20px; text-align:center; border-radius:0 0 8px 8px; font-size:12px; color:#666;">
        <p style="margin:0;">&copy; ${new Date().getFullYear()} ${COMPANY_NAME}</p>
      </td>
    </tr>

  </table>
</body>
</html>`;
}

// 5. BLANK TEMPLATE
export function buildBlankTemplate(data: any): string {
  const messageBody = data.messageBody || "";
  const senderName = data.senderName || "";
  const signatureHtml = data.signatureHtml || "";

  const formattedBody = messageBody
    .split("\n\n")
    .map((p: string) => p.trim() ? `<p style="margin:0 0 15px 0; line-height:1.6; color:#333;">${p.replace(/\n/g, "<br>")}</p>` : "")
    .join("");

  const signatureSection = signatureHtml
    ? `<tr>
        <td style="padding:20px 0; border-top:1px solid #eee;">
          <p style="margin:0 0 10px 0; color:#666;">Regards,</p>
          <div style="color:#333; font-weight:600; margin-bottom:10px;">${escapeHtml(senderName)}</div>
          ${signatureHtml}
        </td>
      </tr>`
    : `<tr>
        <td style="padding:20px 0; border-top:1px solid #eee;">
          <p style="margin:0; color:#666;">Regards,</p>
          <p style="margin:5px 0 0 0; color:#333; font-weight:600;">${escapeHtml(senderName || "Best Regards")}</p>
        </td>
      </tr>`;

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${COMPANY_NAME}</title>
</head>
<body style="margin:0; padding:20px; background-color:#ffffff; font-family:'Segoe UI',Tahoma,Geneva,Verdana,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px; margin:0 auto;">
    
    <tr>
      <td style="padding:20px 0; border-bottom:2px solid #1e3c72; margin-bottom:20px;">
        <h2 style="margin:0; color:#1e3c72; font-weight:600;">${COMPANY_NAME}</h2>
      </td>
    </tr>
    
    <tr>
      <td style="padding:30px 0; color:#333333; font-size:16px; line-height:1.6;">
        <p style="margin:0 0 20px 0;">Dear ${escapeHtml(data.firstName || "Employee")},</p>
        ${formattedBody}
      </td>
    </tr>
    
    ${signatureSection}
    
    <tr>
      <td style="padding:20px 0; text-align:center; font-size:12px; color:#999; border-top:1px solid #eee; margin-top:20px;">
        <p style="margin:0;">Sent to ${escapeHtml(data.to || data.email || "recipient")}</p>
      </td>
    </tr>
    
  </table>
</body>
</html>`;
}

// 6. IT SUPPORT TICKET
export function buildItSupportTemplate(data: any): string {
  const requestTypes = ["Technical Issue", "Access Request", "Software Installation", "Network Issue", "Other"];
  const requestTypeHtml = requestTypes
    .map(type => {
      const isChecked = data.requestType === type ? "checked" : "";
      const otherValue = type === "Other" && data.requestTypeOther ? ` (${escapeHtml(data.requestTypeOther)})` : "";
      return `<div style="margin-bottom:8px;"><input type="checkbox" ${isChecked} disabled style="margin-right:8px;">${escapeHtml(type)}${otherValue}</div>`;
    })
    .join("");

  const priorities = [
    { value: "Low", label: "Low (non-urgent)" },
    { value: "Medium", label: "Medium (affects productivity)" },
    { value: "High", label: "High (critical or system down)" }
  ];
  const priorityHtml = priorities
    .map(p => {
      const isChecked = data.priority === p.value ? "checked" : "";
      return `<div style="margin-bottom:8px;"><input type="checkbox" ${isChecked} disabled style="margin-right:8px;">${escapeHtml(p.label)}</div>`;
    })
    .join("");

  const checklistItems = [
    { name: "restarted", label: "Have you restarted the device or application?", yesno: true },
    { name: "error", label: "Are there any error messages?", text: data.errorMessageText || "" },
    { name: "affecting", label: "Is the issue affecting only you or others as well?", options: ["Just me", "Multiple users"], value: data.affectingWho },
    { name: "recentSoftware", label: "Have you recently installed or updated any software?", yesno: true, specify: data.recentSoftwareText || "" },
    { name: "stepsTried", label: "What steps have you already tried to fix the issue?", text: data.stepsTried || "" },
    { name: "recurring", label: "Is the issue recurring or one-time?", options: ["Recurring", "One-time"], value: data.recurringType }
  ];

  let checklistHtml = "";
  checklistItems.forEach((item: any) => {
    checklistHtml += `<tr><td style="padding:12px;border-bottom:1px solid #e5e7eb;">`;
    checklistHtml += `<p style="margin:0 0 8px 0;font-weight:600;color:#374151;">${escapeHtml(item.label)}</p>`;

    if (item.yesno) {
      const yesChecked = data[item.name] === "Yes" ? "checked" : "";
      const noChecked = data[item.name] === "No" ? "checked" : "";
      checklistHtml += `<div><input type="checkbox" ${yesChecked} disabled style="margin-right:4px;"> Yes `;
      checklistHtml += `<input type="checkbox" ${noChecked} disabled style="margin-left:12px;margin-right:4px;"> No</div>`;
    }

    if (item.options) {
      item.options.forEach((opt: string) => {
        const checked = item.value === opt ? "checked" : "";
        checklistHtml += `<div style="margin-top:4px;"><input type="checkbox" ${checked} disabled style="margin-right:8px;">${escapeHtml(opt)}</div>`;
      });
    }

    if (item.text) {
      checklistHtml += `<div style="margin-top:8px;padding:8px;background:#f3f4f6;border-radius:4px;"><p style="margin:0;font-size:13px;color:#4b5563;">${escapeHtml(item.text)}</p></div>`;
    }

    if (item.specify && data[item.name] === "Yes") {
      checklistHtml += `<div style="margin-top:8px;"><p style="margin:0;font-size:13px;color:#6b7280;">If yes, please specify: <strong>${escapeHtml(item.specify)}</strong></p></div>`;
    }

    checklistHtml += `</td></tr>`;
  });

  const attachmentsHtml = data.attachments && data.attachments.length > 0
    ? `<div style="background:#eff6ff;border:1px solid #3b82f6;border-radius:8px;padding:15px;margin:20px 0;">
        <p style="margin:0;font-size:14px;color:#1e40af;font-weight:600;"><i class="fas fa-paperclip mr-2"></i>Attachments Included:</p>
        <ul style="margin:8px 0 0 0;padding-left:20px;">
          ${data.attachments.map((att: any) => `<li style="font-size:13px;color:#3b82f6;">${escapeHtml(att.name)}</li>`).join("")}
        </ul>
       </div>`
    : "";

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>IT Support Request</title>
</head>
<body style="margin:0;padding:0;font-family:Arial,Helvetica,sans-serif;background-color:#f3f4f6;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f3f4f6;">
    <tr>
      <td align="center" style="padding:20px 10px;">
        <table width="600" cellpadding="0" cellspacing="0" border="0" style="background-color:#ffffff;border-radius:12px;box-shadow:0 4px 6px -1px rgba(0,0,0,0.1);overflow:hidden;">
          
          <tr>
            <td style="background:linear-gradient(135deg,#2563eb 0%,#1d4ed8 100%);padding:30px;text-align:center;">
              <h1 style="color:#ffffff;margin:0;font-size:24px;font-weight:600;">IT Support Request</h1>
              <p style="color:#dbeafe;margin:8px 0 0 0;font-size:14px;">Submitted by ${escapeHtml(data.supervisorName || "HR")}</p>
            </td>
          </tr>
          
          <tr>
            <td style="padding:30px;">
              
              <h2 style="color:#1e40af;margin:0 0 20px 0;font-size:18px;border-bottom:2px solid #dbeafe;padding-bottom:10px;">User Information</h2>
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:20px;">
                <tr><td style="padding:8px 0;font-size:14px;color:#6b7280;width:150px;">Full Name:</td><td style="padding:8px 0;font-size:14px;color:#111827;font-weight:500;">${escapeHtml(data.fullName)}</td></tr>
                <tr><td style="padding:8px 0;font-size:14px;color:#6b7280;">Phone/Extension:</td><td style="padding:8px 0;font-size:14px;color:#111827;font-weight:500;">${escapeHtml(data.phoneExt || "N/A")}</td></tr>
                <tr><td style="padding:8px 0;font-size:14px;color:#6b7280;">Submitted by:</td><td style="padding:8px 0;font-size:14px;color:#111827;font-weight:500;">${escapeHtml(data.supervisorName || "HR")}</td></tr>
              </table>
              
              <h2 style="color:#1e40af;margin:20px 0 20px 0;font-size:18px;border-bottom:2px solid #dbeafe;padding-bottom:10px;">Request Details</h2>
              
              <div style="margin-bottom:20px;">
                <p style="margin:0 0 10px 0;font-weight:600;color:#374151;">Type of Request:</p>
                <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;padding:15px;">
                  ${requestTypeHtml}
                </div>
              </div>
              
              <div style="margin-bottom:20px;">
                <p style="margin:0 0 10px 0;font-weight:600;color:#374151;">Brief Description:</p>
                <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;padding:15px;">
                  <p style="margin:0;font-size:14px;color:#4b5563;line-height:1.6;white-space:pre-wrap;">${escapeHtml(data.description)}</p>
                </div>
              </div>
              
              <div style="margin-bottom:20px;">
                <p style="margin:0 0 10px 0;font-weight:600;color:#374151;">Priority Level:</p>
                <div style="background:${data.priority === "High" ? "#fef2f2;border-color:#dc2626;" : data.priority === "Medium" ? "#fffbeb;border-color:#f59e0b;" : "#f0fdf4;border-color:#16a34a;"}border:1px solid;border-radius:8px;padding:15px;">
                  ${priorityHtml}
                </div>
              </div>
              
              <div style="margin-bottom:20px;">
                <p style="margin:0 0 10px 0;font-weight:600;color:#374151;">Date/Time Issue Started:</p>
                <p style="margin:0;font-size:14px;color:#4b5563;">${escapeHtml(data.issueStartTime || "N/A")}</p>
              </div>
              
              <h2 style="color:#1e40af;margin:20px 0 20px 0;font-size:18px;border-bottom:2px solid #dbeafe;padding-bottom:10px;">Troubleshooting Checklist</h2>
              <table width="100%" cellpadding="0" cellspacing="0" border="0">
                ${checklistHtml}
              </table>
              
              ${attachmentsHtml}
              
            </td>
          </tr>
          
          <tr>
            <td style="background:#f9fafb;padding:20px;border-top:1px solid #e5e7eb;text-align:center;">
              <p style="margin:0;font-size:12px;color:#9ca3af;">AG Marketing &bull; IT Support Request</p>
            </td>
          </tr>
          
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

// 7. IT USER CREATION TICKET
export function buildUserCreationTemplate(data: any): string {
  const tools = [
    { key: "corporateEmail", label: "Corporate Email" },
    { key: "vpn", label: "VPN" },
    { key: "crm", label: "CRM" },
    { key: "vici", label: "VICI" },
    { key: "xLite", label: "X-Lite" },
    { key: "zoom", label: "Zoom" },
    { key: "kronos", label: "Kronos" }
  ];

  const toolsHtml = tools
    .map(tool => {
      const isChecked = data[tool.key] ? "checked" : "";
      return `<div style="margin-bottom:8px;"><input type="checkbox" ${isChecked} disabled style="margin-right:8px;">${escapeHtml(tool.label)}</div>`;
    })
    .join("");

  const wikiLink = "https://wiki.agmarketingapp.cc/link/8#bkmrk-do-they-need-access-";

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>User Creation Request</title>
</head>
<body style="margin:0;padding:0;font-family:Arial,Helvetica,sans-serif;background-color:#f3f4f6;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f3f4f6;">
    <tr>
      <td align="center" style="padding:20px 10px;">
        <table width="600" cellpadding="0" cellspacing="0" border="0" style="background-color:#ffffff;border-radius:12px;box-shadow:0 4px 6px -1px rgba(0,0,0,0.1);overflow:hidden;">
          
          <tr>
            <td style="background:linear-gradient(135deg,#059669 0%,#047857 100%);padding:30px;text-align:center;">
              <h1 style="color:#ffffff;margin:0;font-size:24px;font-weight:600;">User Creation Request</h1>
              <p style="color:#d1fae5;margin:8px 0 0 0;font-size:14px;">Submitted by ${escapeHtml(data.supervisorName || "HR")}</p>
            </td>
          </tr>
          
          <tr>
            <td style="padding:30px;">
              
              <h2 style="color:#047857;margin:0 0 20px 0;font-size:18px;border-bottom:2px solid #d1fae5;padding-bottom:10px;">Information</h2>
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:20px;">
                <tr><td style="padding:8px 0;font-size:14px;color:#6b7280;width:180px;">Full Name of User:</td><td style="padding:8px 0;font-size:14px;color:#111827;font-weight:500;">${escapeHtml(data.fullName)}</td></tr>
                <tr><td style="padding:8px 0;font-size:14px;color:#6b7280;">Department/Team:</td><td style="padding:8px 0;font-size:14px;color:#111827;font-weight:500;">${escapeHtml(data.department)}</td></tr>
                <tr><td style="padding:8px 0;font-size:14px;color:#6b7280;">Submitted by:</td><td style="padding:8px 0;font-size:14px;color:#111827;font-weight:500;">${escapeHtml(data.supervisorName || "HR")}</td></tr>
              </table>
              
              <h2 style="color:#047857;margin:20px 0 20px 0;font-size:18px;border-bottom:2px solid #d1fae5;padding-bottom:10px;">Tools Access Required</h2>
              <div style="background:#f0fdf4;border:1px solid #86efac;border-radius:8px;padding:20px;margin-bottom:20px;">
                ${toolsHtml}
              </div>
              
              <div style="background:#eff6ff;border:1px solid #3b82f6;border-radius:8px;padding:15px;margin-bottom:20px;">
                <p style="margin:0 0 8px 0;font-size:13px;color:#1e40af;">Reference: <a href="${wikiLink}" style="color:#1e40af;text-decoration:underline;">${wikiLink}</a></p>
              </div>
              
              <div style="margin-bottom:20px;">
                <p style="margin:0 0 10px 0;font-weight:600;color:#374151;">Specific Access Requirements:</p>
                <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;padding:15px;">
                  <p style="margin:0;font-size:14px;color:#4b5563;line-height:1.6;white-space:pre-wrap;">${escapeHtml(data.specificAccess || "None specified")}</p>
                </div>
              </div>
              
            </td>
          </tr>
          
          <tr>
            <td style="background:#f9fafb;padding:20px;border-top:1px solid #e5e7eb;text-align:center;">
              <p style="margin:0;font-size:12px;color:#9ca3af;">AG Marketing &bull; User Creation Request</p>
            </td>
          </tr>
          
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

// 8. IT SCRIPT MODIFICATION TICKET
export function buildScriptModificationTemplate(data: any): string {
  const priorityColors: { [key: string]: { bg: string; border: string; text: string } } = {
    Low: { bg: "#f0fdf4", border: "#86efac", text: "#166534" },
    Medium: { bg: "#fffbeb", border: "#fcd34d", text: "#92400e" },
    High: { bg: "#fef2f2", border: "#fca5a5", text: "#991b1b" },
    Urgent: { bg: "#fef2f2", border: "#dc2626", text: "#991b1b" }
  };

  const colors = priorityColors[data.priority] || priorityColors["Medium"];

  const docTypes = [
    { key: "screenshot", label: "Screenshot or excerpt from QA review" },
    { key: "customerFeedback", label: "Customer feedback (if applicable)" },
    { key: "compliance", label: "Compliance/legal note (if applicable)" },
    { key: "other", label: "Other: " + (data.otherDocType || "") }
  ];

  let docTypesHtml = "";
  docTypes.forEach(doc => {
    if (data[doc.key] || (doc.key === "other" && data.otherDocType)) {
      docTypesHtml += `<div style="margin-bottom:8px;"><input type="checkbox" checked disabled style="margin-right:8px;">${escapeHtml(doc.label)}</div>`;
    }
  });

  const wikiLink = "https://wiki.agmarketingapp.cc/link/11#bkmrk-%5B-%5D-screenshot-or-ex";

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Script Modification Request</title>
</head>
<body style="margin:0;padding:0;font-family:Arial,Helvetica,sans-serif;background-color:#f3f4f6;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f3f4f6;">
    <tr>
      <td align="center" style="padding:20px 10px;">
        <table width="600" cellpadding="0" cellspacing="0" border="0" style="background-color:#ffffff;border-radius:12px;box-shadow:0 4px 6px -1px rgba(0,0,0,0.1);overflow:hidden;">
          
          <tr>
            <td style="background:linear-gradient(135deg,#7c3aed 0%,#6d28d9 100%);padding:30px;text-align:center;">
              <h1 style="color:#ffffff;margin:0;font-size:24px;font-weight:600;">Script Modification Request</h1>
              <p style="color:#ede9fe;margin:8px 0 0 0;font-size:14px;">Submitted by ${escapeHtml(data.fullName)}</p>
            </td>
          </tr>
          
          <tr>
            <td style="padding:30px;">
              
              <div style="background:${colors.bg};border:2px solid ${colors.border};border-radius:8px;padding:15px;margin-bottom:20px;">
                <p style="margin:0;font-size:14px;color:${colors.text};font-weight:600;">Priority: ${escapeHtml(data.priority)}</p>
              </div>
              
              <h2 style="color:#6d28d9;margin:0 0 20px 0;font-size:18px;border-bottom:2px solid #ede9fe;padding-bottom:10px;">Requestor Information</h2>
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:20px;">
                <tr><td style="padding:8px 0;font-size:14px;color:#6b7280;width:150px;">Name:</td><td style="padding:8px 0;font-size:14px;color:#111827;font-weight:500;">${escapeHtml(data.fullName)}</td></tr>
                <tr><td style="padding:8px 0;font-size:14px;color:#6b7280;">Department:</td><td style="padding:8px 0;font-size:14px;color:#111827;font-weight:500;">${escapeHtml(data.department)}</td></tr>
                <tr><td style="padding:8px 0;font-size:14px;color:#6b7280;">Email:</td><td style="padding:8px 0;font-size:14px;color:#111827;font-weight:500;">${escapeHtml(data.requestorEmail)}</td></tr>
                <tr><td style="padding:8px 0;font-size:14px;color:#6b7280;">Date of Request:</td><td style="padding:8px 0;font-size:14px;color:#111827;font-weight:500;">${escapeHtml(data.requestDate)}</td></tr>
              </table>
              
              <h2 style="color:#6d28d9;margin:20px 0 20px 0;font-size:18px;border-bottom:2px solid #ede9fe;padding-bottom:10px;">Script Details</h2>
              <div style="margin-bottom:20px;">
                <p style="margin:0 0 8px 0;font-weight:600;color:#374151;">Script/Scenario Name:</p>
                <p style="margin:0;font-size:14px;color:#111827;">${escapeHtml(data.scriptName)}</p>
              </div>
              <div style="margin-bottom:20px;">
                <p style="margin:0 0 8px 0;font-weight:600;color:#374151;">Current Verbatim:</p>
                <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;padding:15px;">
                  <p style="margin:0;font-size:14px;color:#4b5563;line-height:1.6;white-space:pre-wrap;font-family:monospace;">${escapeHtml(data.currentVerbatim)}</p>
                </div>
              </div>
              
              <h2 style="color:#6d28d9;margin:20px 0 20px 0;font-size:18px;border-bottom:2px solid #ede9fe;padding-bottom:10px;">Modification Details</h2>
              <div style="margin-bottom:20px;">
                <p style="margin:0 0 8px 0;font-weight:600;color:#374151;">Requested Modification:</p>
                <div style="background:#eff6ff;border:1px solid #3b82f6;border-radius:8px;padding:15px;">
                  <p style="margin:0;font-size:14px;color:#1e40af;line-height:1.6;white-space:pre-wrap;">${escapeHtml(data.requestedChange)}</p>
                </div>
              </div>
              <div style="margin-bottom:20px;">
                <p style="margin:0 0 8px 0;font-weight:600;color:#374151;">Reason for Change:</p>
                <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;padding:15px;">
                  <p style="margin:0;font-size:14px;color:#4b5563;line-height:1.6;white-space:pre-wrap;">${escapeHtml(data.reasonForChange)}</p>
                </div>
              </div>
              
              <h2 style="color:#6d28d9;margin:20px 0 20px 0;font-size:18px;border-bottom:2px solid #ede9fe;padding-bottom:10px;">Supporting Documentation</h2>
              <div style="background:#eff6ff;border:1px solid #3b82f6;border-radius:8px;padding:15px;margin-bottom:15px;">
                <p style="margin:0 0 10px 0;font-size:13px;color:#1e40af;">Reference: <a href="${wikiLink}" style="color:#1e40af;text-decoration:underline;">${wikiLink}</a></p>
              </div>
              <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;padding:15px;">
                ${docTypesHtml}
              </div>
              
            </td>
          </tr>
          
          <tr>
            <td style="background:#f9fafb;padding:20px;border-top:1px solid #e5e7eb;text-align:center;">
              <p style="margin:0;font-size:12px;color:#9ca3af;">AG Marketing &bull; Script Modification Request</p>
            </td>
          </tr>
          
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
