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
    .map((o: string) => `<li style="margin-bottom:6px; color:#334155; font-weight:500;">${escapeHtml(o)}</li>`)
    .join("");

  const formattedDate = data.date ? formatDateMMDDYYYY(data.date) : "";

  const attachmentNotice = data.hasAttachment
    ? `<div style="background-color:#eff6ff; border:1px solid #bfdbfe; border-left:4px solid #3b82f6; border-radius:8px; padding:15px; margin:20px 0;">
        <p style="margin:0; font-size:14px; color:#1e40af; font-weight:700;">📎 Attachment Included</p>
        <p style="margin:4px 0 0 0; font-size:13px; color:#60a5fa;">Supporting documentation is attached to this email.</p>
       </div>`
    : "";

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Disciplinary Action Form</title>
</head>
<body style="margin:0; padding:0; font-family:'Inter', Arial, sans-serif; background-color:#f8fafc; color:#0f172a;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f8fafc; padding:20px 10px;">
    <tr>
      <td align="center">
        <table width="650" cellpadding="0" cellspacing="0" border="0" style="background-color:#ffffff; border-radius:12px; border:1px solid #e2e8f0; overflow:hidden; padding:30px;">
          
          <tr>
            <td align="center" style="text-align: center;">
              <h2 style="color:#dc2626; font-size:18px; font-weight:800; letter-spacing:0.5px; border-bottom:2px solid #dc2626; padding-bottom:12px; margin:0 0 25px 0; text-transform:uppercase; text-align:center;">AGM PROGRESSIVE DISCIPLINARY WARNING</h2>
            </td>
          </tr>

          <tr>
            <td>
              <div style="margin:20px 0; padding:20px; background-color:#f8fafc; border-radius:8px; border:1px solid #e2e8f0; border-left:4px solid #dc2626;">
                <h3 style="margin:0 0 15px 0; color:#0f172a; font-size:14px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px;">1. EMPLOYEE INFORMATION</h3>
                <table style="width:100\%; border-collapse:collapse; font-size:14px;">
                  <tr><td style="padding:6px 0; color:#475569; width:150px; font-weight:500;">Action Date:</td><td style="padding:6px 0; font-weight:700; color:#0f172a;">${escapeHtml(formattedDate)}</td></tr>
                  <tr><td style="padding:6px 0; color:#475569;">Employee Name:</td><td style="padding:6px 0; font-weight:700; color:#0f172a; text-transform:uppercase;">${escapeHtml(data.employeeName)}</td></tr>
                  <tr><td style="padding:6px 0; color:#475569;">Job Title:</td><td style="padding:6px 0; font-weight:700; color:#0f172a;">${escapeHtml(data.jobTitle)}</td></tr>
                  <tr><td style="padding:6px 0; color:#475569;">Manager:</td><td style="padding:6px 0; font-weight:700; color:#0f172a;">${escapeHtml(data.managerName)}</td></tr>
                  <tr><td style="padding:6px 0; color:#475569;">Supervisor:</td><td style="padding:6px 0; font-weight:700; color:#0f172a;">${escapeHtml(data.supervisor)}</td></tr>
                  <tr><td style="padding:6px 0; color:#475569;">Team Lead:</td><td style="padding:6px 0; font-weight:700; color:#0f172a;">${escapeHtml(data.tl)}</td></tr>
                </table>
              </div>

              <div style="margin:20px 0; padding:20px; background-color:#fef2f2; border-radius:8px; border:1px solid #fee2e2; border-left:4px solid #dc2626;">
                <h3 style="margin:0 0 10px 0; color:#0f172a; font-size:14px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px;">2. WARNING LEVEL</h3>
                <p style="margin:0; font-size:16px; color:#dc2626; font-weight:800; text-transform:uppercase; letter-spacing:0.5px;">${escapeHtml(data.warningType)}</p>
              </div>

              <div style="margin:20px 0; padding:20px; background-color:#fffdf5; border-radius:8px; border:1px solid #fef3c7; border-left:4px solid #ea580c;">
                <h3 style="margin:0 0 12px 0; color:#0f172a; font-size:14px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px;">3. TYPE OF OFFENSE(S)</h3>
                <ul style="margin:0; padding-left:20px; font-size:14px; line-height:1.6;">${offensesHtml}</ul>
              </div>

              <div style="margin:20px 0; padding:20px; background-color:#f8fafc; border-radius:8px; border:1px solid #e2e8f0; border-left:4px solid #4b5563;">
                <h3 style="margin:0 0 12px 0; color:#0f172a; font-size:14px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px;">4. INFRACTION DESCRIPTION</h3>
                <p style="margin:0; font-size:14px; color:#334155; line-height:1.6; white-space:pre-wrap;">${escapeHtml(data.description)}</p>
              </div>

              <div style="margin:20px 0; padding:20px; background-color:#f0fdf4; border-radius:8px; border:1px solid #d1fae5; border-left:4px solid #16a34a;">
                <h3 style="margin:0 0 12px 0; color:#0f172a; font-size:14px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px;">5. PLAN OF IMPROVEMENT & MEASURES</h3>
                <p style="margin:0; font-size:14px; color:#166534; line-height:1.6; white-space:pre-wrap;">${escapeHtml(data.plan)}</p>
              </div>

              <div style="margin:20px 0; padding:20px; background-color:#fff7ed; border-radius:8px; border:1px solid #ffedd5; border-left:4px solid #ea580c;">
                <h3 style="margin:0 0 12px 0; color:#0f172a; font-size:14px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px;">6. CONSEQUENCES</h3>
                <p style="margin:0; font-size:14px; color:#9a3412; line-height:1.6; white-space:pre-wrap;">${escapeHtml(data.consequences)}</p>
              </div>

              ${attachmentNotice}

              <div style="margin-top:25px; padding-top:20px; border-top:1px solid #e2e8f0;">
                <h3 style="margin:0 0 12px 0; color:#0f172a; font-size:14px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px;">Acknowledgment of Receipt:</h3>
                <p style="margin:0 0 15px 0; font-size:13px; color:#64748b; line-height:1.5;">By acknowledging this form, you confirm that your supervisor and manager have discussed the corrective action and plan of improvement.</p>
                <table style="width:100\%; font-size:14px; font-family:'Inter', Arial, sans-serif;">
                  <tr>
                    <td style="padding:8px 0; color:#334155;"><strong>Rep Initials:</strong> ${data.repInitials ? escapeHtml(data.repInitials) : "____________"}</td>
                    <td style="padding:8px 0; color:#334155; text-align:right;"><strong>Manager Signature:</strong> ${escapeHtml(data.managerName)}</td>
                  </tr>
                </table>
              </div>
            </td>
          </tr>

          <tr>
            <td style="margin-top:35px; border-top:1px solid #e2e8f0; padding-top:20px; color:#94a3b8; font-size:11px; text-align:center; font-family:monospace;">
              Sent via AGM HR Audits Terminal &bull; Confidential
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
  const rawReason = String(data.terminationTemplateText || "").trim();
  let terminationReasonText = "";
  if (rawReason) {
    if (rawReason.toLowerCase().includes("this decision")) {
      terminationReasonText = rawReason;
    } else {
      // Normalize and format
      const cleanReason = rawReason.replace(/\.$/, "").replace(/^following\s+/i, "");
      terminationReasonText = `This decision was made following ${cleanReason}.`;
    }
  } else {
    terminationReasonText = "This decision was made following job abandonment.";
  }

  const formattedDate = data.terminationDate ? formatDateMMDDYYYY(data.terminationDate) : "";

  const attachmentNotice = data.hasAttachment
    ? `<div style="background-color:#eff6ff; border:1px solid #bfdbfe; border-left:4px solid #3b82f6; border-radius:8px; padding:15px; margin:20px 0; font-family:'Inter', Arial, sans-serif;">
        <p style="margin:0; font-size:14px; color:#1e40af; font-weight:700;">📎 Attachment Included</p>
        <p style="margin:4px 0 0 0; font-size:13px; color:#60a5fa;">Supporting documentation is attached to this email.</p>
       </div>`
    : "";

  const signatureHtml = data.signatureBase64
    ? `<img src="cid:signature" alt="Supervisor Signature" style="max-width:200px; height:auto; margin-top:10px; display:block;" />`
    : "";

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Termination Letter</title>
</head>
<body style="margin:0; padding:0; font-family:'Helvetica Neue', Helvetica, Arial, sans-serif; background-color:#f8fafc; color:#2d3748;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f8fafc; padding:20px 10px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" border="0" style="background-color:#ffffff; border-radius:12px; border:1px solid #e2e8f0; overflow:hidden; box-shadow:0 4px 6px -1px rgba(0,0,0,0.1);">
          
          <!-- Header block -->
          <tr>
            <td style="background-color:#2e3b4e; padding:25px; text-align:center;">
              <h1 style="color:#ffffff; margin:0; font-size:24px; font-weight:bold; letter-spacing:0.5px;">AG Marketing</h1>
              <p style="color:#cbd5e0; margin:5px 0 0 0; font-size:14px; font-weight:600; text-transform:uppercase; letter-spacing:1px;">Termination Letter</p>
            </td>
          </tr>

          <!-- Content block -->
          <tr>
            <td style="padding:40px; font-size:15px; line-height:1.6; color:#2d3748; text-align:left;">
              <p style="margin:0 0 20px 0;">Hello, ${escapeHtml(data.employeeName)},</p>
              
              <p style="margin:0 0 20px 0;">This letter formally informs you that your employment with AG Marketing is terminated effective immediately as of ${escapeHtml(formattedDate)}.</p>
              
              <p style="margin:0 0 20px 0;">${escapeHtml(terminationReasonText)}</p>
              
              <p style="margin:0 0 20px 0;">As of the termination date, you are no longer an employee of AG Marketing and are not authorized to perform any duties on behalf of the company.</p>
              
              <p style="margin:0 0 20px 0;">Your final paycheck, including any outstanding payments if applicable, will be processed according to legal requirements and company policy.</p>
              
              <p style="margin:0 0 20px 0;">If you have any questions regarding this matter, feel free to reach out to the operations team.</p>
              
              <p style="margin:0 0 20px 0;">We wish you the best in your future endeavours.</p>
              
              ${attachmentNotice}

              <hr style="border:0; border-top:1px solid #e2e8f0; margin:30px 0;" />
              
              <div style="text-align:left;">
                <p style="margin:0 0 4px 0; color:#4a5568;">Regards,</p>
                <p style="margin:0 0 15px 0; font-weight:bold; color:#1a202c; font-size:16px;">AG Marketing</p>
                ${signatureHtml}
              </div>
            </td>
          </tr>

          <!-- Footer block -->
          <tr>
            <td style="background-color:#f7fafc; padding:15px; text-align:center; border-top:1px solid #edf2f7; color:#a0aec0; font-size:11px; font-weight:500;">
              AG Marketing &bull; Termination Letter &bull; Confidential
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
    ? `<img src="cid:signature" alt="Supervisor Signature" style="max-width:200px; height:auto; margin-top:10px; display:block;" />`
    : "";

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Deactivation Notice</title>
</head>
<body style="margin:0; padding:0; font-family:'Helvetica Neue', Helvetica, Arial, sans-serif; background-color:#fcfcfc; color:#2d3748;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#fcfcfc; padding:20px 10px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" border="0" style="background-color:#ffffff; border-radius:12px; border:1px solid #e2e8f0; overflow:hidden; box-shadow:0 4px 6px -1px rgba(0,0,0,0.1);">
          
          <!-- Header block -->
          <tr>
            <td style="background-color:#dc2626; padding:20px; text-align:center;">
              <h2 style="color:#ffffff; margin:0; font-size:20px; font-weight:bold; letter-spacing:0.5px;">⚠️ URGENT: Credential Deactivation Required</h2>
            </td>
          </tr>

          <!-- Content block -->
          <tr>
            <td style="padding:30px; font-size:15px; line-height:1.6; color:#2d3748; text-align:left;">
              <p style="margin:0 0 20px 0;">Hello Team,</p>
              <p style="margin:0 0 20px 0;">Please deactivate all system credentials and access for the following terminated employee:</p>

              <div style="margin:20px 0; padding:20px; background-color:#f8fafc; border-radius:8px; border:1px solid #e2e8f0; border-left:4px solid #dc2626;">
                <table style="width:100%; border-collapse:collapse; font-size:14px; color:#2d3748; line-height:1.5;">
                  <tr><td style="padding:6px 0; width:160px; font-weight:bold; color:#4a5568;">Employee Name:</td><td style="padding:6px 0; font-weight:bold; color:#1a202c;">${escapeHtml(data.employeeName)}</td></tr>
                  <tr><td style="padding:6px 0; font-weight:bold; color:#4a5568;">Corporate Email:</td><td style="padding:6px 0; color:#1d4ed8; text-decoration:underline;">${escapeHtml(data.corporateEmail || "N/A")}</td></tr>
                  <tr><td style="padding:6px 0; font-weight:bold; color:#4a5568;">Username:</td><td style="padding:6px 0; font-weight:bold; color:#1a202c;">${escapeHtml(data.username || "N/A")}</td></tr>
                  <tr><td style="padding:6px 0; font-weight:bold; color:#4a5568;">Termination Date:</td><td style="padding:6px 0; font-weight:bold; color:#1a202c;">${escapeHtml(formattedDate)}</td></tr>
                  <tr><td style="padding:6px 0; font-weight:bold; color:#4a5568;">Termination Type:</td><td style="padding:6px 0; font-weight:bold; color:#1a202c;">${escapeHtml(data.terminationReason || "N/A")}</td></tr>
                  <tr><td style="padding:6px 0; font-weight:bold; color:#4a5568;">Supervisor:</td><td style="padding:6px 0; font-weight:bold; color:#1a202c;">${escapeHtml(data.supervisorName || data.supervisor || "N/A")}</td></tr>
                </table>
              </div>

              <p style="margin:20px 0 0 0;">Thanks for your support</p>

              <hr style="border:0; border-top:1px solid #e2e8f0; margin:25px 0;" />

              <div style="text-align:left;">
                <p style="margin:0 0 4px 0; color:#4a5568;">Regards,</p>
                <p style="margin:0 0 15px 0; font-weight:bold; color:#1a202c; font-size:16px;">${escapeHtml(data.supervisorName || data.supervisor || "Supervisor")}</p>
                ${signatureHtml}
              </div>
            </td>
          </tr>

          <!-- Footer block -->
          <tr>
            <td style="background-color:#f7fafc; padding:15px; text-align:center; border-top:1px solid #edf2f7; color:#a0aec0; font-size:11px;">
              Urgent IT Action Ticket &bull; Sent via AGM HR Audits Terminal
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
    .map((p: string) => p.trim() ? `<p style="margin:0 0 15px 0; line-height:1.6; color:#334155;">${p.replace(/\n/g, "<br>")}</p>` : "")
    .join("");

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>AGM Internal Memo</title>
</head>
<body style="margin:0; padding:0; font-family:'Inter', Arial, sans-serif; background-color:#f8fafc; color:#0f172a;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f8fafc; padding:20px 10px;">
    <tr>
      <td align="center">
        <table width="650" cellpadding="0" cellspacing="0" border="0" style="background-color:#ffffff; border-radius:12px; border:1px solid #e2e8f0; overflow:hidden; padding:30px;">
          
          <tr>
            <td>
              <h2 style="color:#1e3c72; font-size:18px; font-weight:800; letter-spacing:0.5px; border-bottom:2px solid #1e3c72; padding-bottom:12px; margin:0 0 25px 0; text-transform:uppercase;">AGM OFFICIAL CORRESPONDENCE MEMO</h2>
              ${data.month ? `<p style="color:#d97706; margin:4px 0 15px 0; font-size:14px; font-weight:700;">Cycle Period: ${escapeHtml(data.month)}</p>` : ""}
            </td>
          </tr>

          <tr>
            <td>
              <p style="margin:0 0 20px 0; font-size:14px; font-weight:700; color:#111827;">Hello ${escapeHtml(data.firstName || "Employee")},</p>
              
              <div style="margin:20px 0; padding:20px; background-color:#f0f9ff; border-radius:8px; border:1px solid #e0f2fe; border-left:4px solid #1e3c72;">
                ${formattedBody}
              </div>

              <div style="margin-top:35px; padding-top:20px; border-top:1px solid #e2e8f0; text-align:left;">
                <div style="color:#64748b; font-size:14px; margin-bottom:4px;">Regards,</div>
                <div style="font-weight:800; color:#0f172a; margin-bottom:12px; font-size:16px;">${escapeHtml(senderName)}</div>
                ${signatureHtml}
              </div>
            </td>
          </tr>

          <tr>
            <td style="margin-top:35px; border-top:1px solid #e2e8f0; padding-top:20px; color:#94a3b8; font-size:11px; text-align:center; font-family:monospace;">
              Sent via AGM Admin Dashboard Memorandums Tool
            </td>
          </tr>
          
        </table>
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
    .map((p: string) => p.trim() ? `<p style="margin:0 0 15px 0; line-height:1.6; color:#334155;">${p.replace(/\n/g, "<br>")}</p>` : "")
    .join("");

  const signatureSection = signatureHtml
    ? `<div style="margin-top:35px; padding-top:20px; border-top:1px solid #e2e8f0; text-align:left;">
        <div style="color:#64748b; font-size:14px; margin-bottom:4px;">Regards,</div>
        <div style="font-weight:800; color:#0f172a; margin-bottom:12px; font-size:16px;">${escapeHtml(senderName)}</div>
        ${signatureHtml}
       </div>`
    : `<div style="margin-top:35px; padding-top:20px; border-top:1px solid #e2e8f0; text-align:left;">
        <div style="color:#64748b; font-size:14px; margin-bottom:4px;">Regards,</div>
        <div style="font-weight:800; color:#0f172a; margin-bottom:12px; font-size:16px;">${escapeHtml(senderName || "Best Regards")}</div>
       </div>`;

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>${COMPANY_NAME}</title>
</head>
<body style="margin:0; padding:0; font-family:'Inter', Arial, sans-serif; background-color:#ffffff; color:#0f172a;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#ffffff; padding:20px 10px;">
    <tr>
      <td align="center">
        <table width="650" cellpadding="0" cellspacing="0" border="0" style="background-color:#ffffff; border-radius:12px; border:1px solid #e2e8f0; overflow:hidden; padding:30px;">
          
          <tr>
            <td>
              <h2 style="color:#1e3c72; font-size:18px; font-weight:800; letter-spacing:0.5px; border-bottom:2px solid #1e3c72; padding-bottom:12px; margin:0 0 25px 0; text-transform:uppercase;">OFFICIAL COMMUNICATION</h2>
            </td>
          </tr>

          <tr>
            <td>
              <p style="margin:0 0 20px 0; font-size:14px; font-weight:700; color:#111827;">Dear ${escapeHtml(data.firstName || "Employee")},</p>
              
              <div style="margin:20px 0; padding:20px; background-color:#f8fafc; border-radius:8px; border:1px solid #e2e8f0; border-left:4px solid #1e3c72;">
                ${formattedBody}
              </div>

              ${signatureSection}
            </td>
          </tr>

          <tr>
            <td style="margin-top:35px; border-top:1px solid #e2e8f0; padding-top:20px; color:#94a3b8; font-size:11px; text-align:center; font-family:monospace;">
              Sent to ${escapeHtml(data.to || data.email || "recipient")}
            </td>
          </tr>
          
        </table>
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
      return `<div style="margin-bottom:8px; font-size:14px;"><input type="checkbox" ${isChecked} disabled style="margin-right:8px;"><strong>${escapeHtml(type)}</strong>${otherValue}</div>`;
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
      return `<div style="margin-bottom:8px; font-size:14px;"><input type="checkbox" ${isChecked} disabled style="margin-right:8px;"><strong>${escapeHtml(p.label)}</strong></div>`;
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
    checklistHtml += `<tr><td style="padding:15px; border-bottom:1px solid #e2e8f0;">`;
    checklistHtml += `<p style="margin:0 0 10px 0; font-weight:700; font-size:14px; color:#1e293b;">${escapeHtml(item.label)}</p>`;

    if (item.yesno) {
      const yesChecked = data[item.name] === "Yes" ? "checked" : "";
      const noChecked = data[item.name] === "No" ? "checked" : "";
      checklistHtml += `<div style="font-size:13px;"><input type="checkbox" ${yesChecked} disabled style="margin-right:4px;"> <strong>Yes</strong> `;
      checklistHtml += `<input type="checkbox" ${noChecked} disabled style="margin-left:15px; margin-right:4px;"> <strong>No</strong></div>`;
    }

    if (item.options) {
      item.options.forEach((opt: string) => {
        const checked = item.value === opt ? "checked" : "";
        checklistHtml += `<div style="margin-top:6px; font-size:13px;"><input type="checkbox" ${checked} disabled style="margin-right:8px;"><strong>${escapeHtml(opt)}</strong></div>`;
      });
    }

    if (item.text) {
      checklistHtml += `<div style="margin-top:8px; padding:12px; background:#f1f5f9; border-radius:6px; border-left:3px solid #64748b;"><p style="margin:0; font-size:13px; color:#334155; line-height:1.5;">${escapeHtml(item.text)}</p></div>`;
    }

    if (item.specify && data[item.name] === "Yes") {
      checklistHtml += `<div style="margin-top:8px; font-size:13px; color:#475569;">If yes, specify: <strong style="color:#0f172a;">${escapeHtml(item.specify)}</strong></div>`;
    }

    checklistHtml += `</td></tr>`;
  });

  const attachmentsHtml = data.attachments && data.attachments.length > 0
    ? `<div style="background-color:#eff6ff; border:1px solid #bfdbfe; border-left:4px solid #3b82f6; border-radius:8px; padding:15px; margin:20px 0;">
        <p style="margin:0; font-size:14px; color:#1e40af; font-weight:700;">📎 Attachments Included:</p>
        <ul style="margin:8px 0 0 0; padding-left:20px; font-size:13px; color:#1d4ed8;">
          ${data.attachments.map((att: any) => `<li style="margin-bottom:4px;">${escapeHtml(att.name)}</li>`).join("")}
        </ul>
       </div>`
    : "";

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>IT Support Request</title>
</head>
<body style="margin:0; padding:0; font-family:'Inter', Arial, sans-serif; background-color:#f8fafc; color:#0f172a;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f8fafc; padding:20px 10px;">
    <tr>
      <td align="center">
        <table width="650" cellpadding="0" cellspacing="0" border="0" style="background-color:#ffffff; border-radius:12px; border:1px solid #e2e8f0; overflow:hidden; padding:30px;">
          
          <tr>
            <td style="text-align: center;">
              <h2 style="color:#1d4ed8; font-size:18px; font-weight:800; letter-spacing:0.5px; border-bottom:2px solid #1d4ed8; padding-bottom:12px; margin:0 auto 25px auto; text-transform:uppercase; text-align:center; display:block;">AGM IT SUPPORT SYSTEMS TICKET</h2>
              <p style="color:#64748b; margin:4px 0 15px 0; font-size:14px; text-align:center;">Submitted by supervisor: <strong>${escapeHtml(data.supervisorName || "HR")}</strong></p>
            </td>
          </tr>

          <tr>
            <td>
              <div style="margin:20px 0; padding:20px; background-color:#f8fafc; border-radius:8px; border:1px solid #e2e8f0; border-left:4px solid #1d4ed8;">
                <h3 style="margin:0 0 15px 0; color:#0f172a; font-size:14px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px;">1. USER INFORMATION</h3>
                <table style="width:100\%; border-collapse:collapse; font-size:14px;">
                  <tr><td style="padding:6px 0; color:#475569; width:150px; font-weight:500;">User Full Name:</td><td style="padding:6px 0; font-weight:700; color:#0f172a; text-transform:uppercase;">${escapeHtml(data.fullName)}</td></tr>
                  <tr><td style="padding:6px 0; color:#475569;">Extension/Phone:</td><td style="padding:6px 0; font-weight:700; color:#0f172a;">${escapeHtml(data.phoneExt || "N/A")}</td></tr>
                  <tr><td style="padding:6px 0; color:#475569;">Filed By:</td><td style="padding:6px 0; font-weight:700; color:#0f172a;">${escapeHtml(data.supervisorName || "HR")}</td></tr>
                </table>
              </div>

              <div style="margin:20px 0; padding:20px; background-color:#fffdf5; border-radius:8px; border:1px solid #fef3c7; border-left:4px solid #f59e0b;">
                <h3 style="margin:0 0 15px 0; color:#0f172a; font-size:14px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px;">2. REQUEST CLASSIFICATION</h3>
                ${requestTypeHtml}
              </div>

              <div style="margin:20px 0; padding:20px; background-color:#f8fafc; border-radius:8px; border:1px solid #e2e8f0; border-left:4px solid #4b5563;">
                <h3 style="margin:0 0 12px 0; color:#0f172a; font-size:14px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px;">3. ISSUE DESCRIPTION</h3>
                <p style="margin:0; font-size:14px; color:#334155; line-height:1.6; white-space:pre-wrap;">${escapeHtml(data.description)}</p>
              </div>

              <div style="margin:20px 0; padding:20px; background-color:${data.priority === "High" ? "#fef2f2; border:1px solid #fee2e2; border-left:4px solid #ef4444;" : data.priority === "Medium" ? "#fffdf5; border:1px solid #fef3c7; border-left:4px solid #f59e0b;" : "#f0fdf4; border:1px solid #d1fae5; border-left:4px solid #10b981;"} border-radius:8px;">
                <h3 style="margin:0 0 15px 0; color:#0f172a; font-size:14px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px;">4. PRIORITY LEVEL SETTING</h3>
                ${priorityHtml}
              </div>

              <div style="margin:20px 0; padding:20px; background-color:#f8fafc; border-radius:8px; border:1px solid #e2e8f0; border-left:4px solid #4b5563;">
                <h3 style="margin:0 0 8px 0; color:#0f172a; font-size:14px; font-weight:800; text-transform:uppercase;">5. TRIGGER TIME INDICATOR</h3>
                <p style="margin:0; font-size:14px; color:#334155; font-weight:600;">${escapeHtml(data.issueStartTime || "N/A")}</p>
              </div>

              <div style="margin:20px 0; padding:20px; background-color:#f8fafc; border-radius:8px; border:1px solid #e2e8f0;">
                <table style="width:100\%; border-collapse:collapse;">
                  ${checklistHtml}
                </table>
              </div>

              ${attachmentsHtml}

              <div style="margin-top:35px; padding-top:20px; border-top:1px solid #e2e8f0; text-align:left;">
                <p style="margin:0 0 4px 0; color:#4a5568;">Regards,</p>
                <p style="margin:0 0 15px 0; font-weight:bold; color:#1a202c; font-size:16px;">${escapeHtml(data.supervisorName || "Supervisor")}</p>
                ${data.signatureBase64 ? `<img src="cid:signature" alt="Supervisor Signature" style="max-width:200px; height:auto; margin-top:10px; display:block;" />` : ""}
              </div>

            </td>
          </tr>

          <tr>
            <td style="margin-top:35px; border-top:1px solid #e2e8f0; padding-top:20px; color:#94a3b8; font-size:11px; text-align:center; font-family:monospace;">
              IT Department Queue Support Token &bull; AGM Tools Terminal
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
      return `<div style="margin-bottom:8px; font-size:14px;"><input type="checkbox" ${isChecked} disabled style="margin-right:8px;"><strong>${escapeHtml(tool.label)}</strong></div>`;
    })
    .join("");

  const wikiLink = "https://wiki.agmarketingapp.cc/link/8#bkmrk-do-they-need-access-";

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>User Creation Request</title>
</head>
<body style="margin:0; padding:0; font-family:'Inter', Arial, sans-serif; background-color:#f8fafc; color:#0f172a;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f8fafc; padding:20px 10px;">
    <tr>
      <td align="center">
        <table width="650" cellpadding="0" cellspacing="0" border="0" style="background-color:#ffffff; border-radius:12px; border:1px solid #e2e8f0; overflow:hidden; padding:30px;">
          
          <tr>
            <td>
              <h2 style="color:#059669; font-size:18px; font-weight:800; letter-spacing:0.5px; border-bottom:2px solid #059669; padding-bottom:12px; margin:0 0 25px 0; text-transform:uppercase;">NEW USER CREATION REQUEST</h2>
              <p style="color:#64748b; margin:4px 0 15px 0; font-size:14px;">Submitted by: <strong>${escapeHtml(data.supervisorName || "HR")}</strong></p>
            </td>
          </tr>

          <tr>
            <td>
              <div style="margin:20px 0; padding:20px; background-color:#ecfdf5; border-radius:8px; border:1px solid #a7f3d0; border-left:4px solid #059669;">
                <h3 style="margin:0 0 15px 0; color:#065f46; font-size:14px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px;">1. TARGET USER IDENTIFICATION</h3>
                <table style="width:100\%; border-collapse:collapse; font-size:14px;">
                  <tr><td style="padding:6px 0; color:#047857; width:180px; font-weight:500;">New User Full Name:</td><td style="padding:6px 0; font-weight:700; color:#065f46; text-transform:uppercase;">${escapeHtml(data.fullName)}</td></tr>
                  <tr><td style="padding:6px 0; color:#047857; font-weight:500;">Assigned Team/Dept:</td><td style="padding:6px 0; font-weight:700; color:#065f46;">${escapeHtml(data.department)}</td></tr>
                  <tr><td style="padding:6px 0; color:#047857; font-weight:500;">Request Supervisor:</td><td style="padding:6px 0; font-weight:700; color:#065f46;">${escapeHtml(data.supervisorName || "HR")}</td></tr>
                </table>
              </div>

              <div style="margin:20px 0; padding:20px; background-color:#eff6ff; border-radius:8px; border:1px solid #bfdbfe; border-left:4px solid #2563eb;">
                <h3 style="margin:0 0 15px 0; color:#1e40af; font-size:14px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px;">2. PROVISION ACCESS SYSTEM DELEGATE</h3>
                ${toolsHtml}
              </div>

              <div style="margin:20px 0; padding:15px; background-color:#eff6ff; border:1px solid #bfdbfe; border-radius:8px;">
                <p style="margin:0; font-size:13px; color:#1e40af;">Documentation reference checklist check: <a href="${wikiLink}" style="color:#1d4ed8; font-weight:700; text-decoration:underline;">Security standard Wiki link</a></p>
              </div>

              <div style="margin:20px 0; padding:20px; background-color:#f8fafc; border-radius:8px; border:1px solid #e2e8f0; border-left:4px solid #4b5563;">
                <h3 style="margin:0 0 10px 0; color:#0f172a; font-size:14px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px;">3. ACCESS REQUIREMENTS</h3>
                <p style="margin:0; font-size:14px; color:#334155; line-height:1.6; white-space:pre-wrap;">${escapeHtml(data.specificAccess || "None specified")}</p>
              </div>

            </td>
          </tr>

          <tr>
            <td style="margin-top:35px; border-top:1px solid #e2e8f0; padding-top:20px; color:#94a3b8; font-size:11px; text-align:center; font-family:monospace;">
              Provision System Agent Account Task &bull; AGM Tools Terminal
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
    Urgent: { bg: "#fef2f2", border: "#dc2626", text: "#7f1d1d" }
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
      docTypesHtml += `<div style="margin-bottom:8px; font-size:14px;"><input type="checkbox" checked disabled style="margin-right:8px;"><strong>${escapeHtml(doc.label)}</strong></div>`;
    }
  });

  const wikiLink = "https://wiki.agmarketingapp.cc/link/11#bkmrk-%5B-%5D-screenshot-or-ex";

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Script Modification Request</title>
</head>
<body style="margin:0; padding:0; font-family:'Inter', Arial, sans-serif; background-color:#f8fafc; color:#0f172a;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f8fafc; padding:20px 10px;">
    <tr>
      <td align="center">
        <table width="650" cellpadding="0" cellspacing="0" border="0" style="background-color:#ffffff; border-radius:12px; border:1px solid #e2e8f0; overflow:hidden; padding:30px;">
          
          <tr>
            <td>
              <h2 style="color:#7c3aed; font-size:18px; font-weight:800; letter-spacing:0.5px; border-bottom:2px solid #7c3aed; padding-bottom:12px; margin:0 0 25px 0; text-transform:uppercase;">SCRIPT MODIFICATION REQUEST</h2>
              <p style="color:#64748b; margin:4px 0 15px 0; font-size:14px;">Submitted by requestor: <strong>${escapeHtml(data.fullName)}</strong></p>
            </td>
          </tr>

          <tr>
            <td>
              <div style="background-color:${colors.bg}; border:1px solid ${colors.border}; border-left:4px solid ${colors.text}; border-radius:8px; padding:15px; margin-bottom:20px;">
                <p style="margin:0; font-size:14px; color:${colors.text}; font-weight:800; text-transform:uppercase;">Priority Level: ${escapeHtml(data.priority)}</p>
              </div>

              <div style="margin:20px 0; padding:20px; background-color:#f8fafc; border-radius:8px; border:1px solid #e2e8f0; border-left:4px solid #7c3aed;">
                <h3 style="margin:0 0 15px 0; color:#0f172a; font-size:14px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px;">1. REQUESTOR COORDINATES</h3>
                <table style="width:100\%; border-collapse:collapse; font-size:14px;">
                  <tr><td style="padding:6px 0; color:#475569; width:150px; font-weight:500;">Name:</td><td style="padding:6px 0; font-weight:700; color:#0f172a; text-transform:uppercase;">${escapeHtml(data.fullName)}</td></tr>
                  <tr><td style="padding:6px 0; color:#475569;">Assigned Dept:</td><td style="padding:6px 0; font-weight:700; color:#0f172a;">${escapeHtml(data.department)}</td></tr>
                  <tr><td style="padding:6px 0; color:#475569;">Corporate Email:</td><td style="padding:6px 0; font-weight:700; color:#0f172a;">${escapeHtml(data.requestorEmail)}</td></tr>
                  <tr><td style="padding:6px 0; color:#475569;">Filing Date:</td><td style="padding:6px 0; font-weight:700; color:#0f172a;">${escapeHtml(data.requestDate)}</td></tr>
                </table>
              </div>

              <div style="margin:20px 0; padding:20px; background-color:#f8fafc; border-radius:8px; border:1px solid #e2e8f0; border-left:4px solid #4b5563;">
                <h3 style="margin:0 0 10px 0; color:#0f172a; font-size:14px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px;">2. SCRIPT DETAILS</h3>
                <p style="margin:0 0 10px 0; font-size:14px; color:#111827;"><strong>Script Name:</strong> ${escapeHtml(data.scriptName)}</p>
                <div style="margin-top:10px; background-color:#f8fafc; padding:15px; border-radius:6px; border:1px solid #e2e8f0;">
                  <p style="margin:0 0 6px 0; font-size:12px; color:#64748b; text-transform:uppercase; font-weight:800;">Original Verbatim:</p>
                  <p style="margin:0; font-size:13px; color:#334155; line-height:1.6; white-space:pre-wrap; font-family:monospace; font-weight:500;">${escapeHtml(data.currentVerbatim)}</p>
                </div>
              </div>

              <div style="margin:20px 0; padding:20px; background-color:#eff6ff; border-radius:8px; border:1px solid #bfdbfe; border-left:4px solid #2563eb;">
                <h3 style="margin:0 0 10px 0; color:#1e40af; font-size:14px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px;">3. REQUESTED MODIFICATION</h3>
                <p style="margin:0; font-size:14px; color:#1e40af; line-height:1.6; white-space:pre-wrap;">${escapeHtml(data.requestedChange)}</p>
              </div>

              <div style="margin:20px 0; padding:20px; background-color:#f8fafc; border-radius:8px; border:1px solid #e2e8f0; border-left:4px solid #4b5563;">
                <h3 style="margin:0 0 10px 0; color:#0f172a; font-size:14px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px;">4. REASON FOR MUTATION</h3>
                <p style="margin:0; font-size:14px; color:#334155; line-height:1.6; white-space:pre-wrap;">${escapeHtml(data.reasonForChange)}</p>
              </div>

              <div style="margin:20px 0; padding:15px; background-color:#eff6ff; border-radius:8px; border:1px solid #bfdbfe;">
                <p style="margin:0; font-size:13px; color:#1e40af;">Compliance guidelines check: <a href="${wikiLink}" style="color:#1d4ed8; font-weight:700; text-decoration:underline;">Script standard Wiki Link</a></p>
              </div>

              ${docTypesHtml ? `
              <div style="margin:20px 0; padding:20px; background-color:#f8fafc; border-radius:8px; border:1px solid #e2e8f0;">
                <h3 style="margin:0 0 12px 0; color:#0f172a; font-size:13px; font-weight:800; text-transform:uppercase;">5. ENCLOSED PROOF REVIEW</h3>
                ${docTypesHtml}
              </div>` : ""}

            </td>
          </tr>

          <tr>
            <td style="margin-top:35px; border-top:1px solid #e2e8f0; padding-top:20px; color:#94a3b8; font-size:11px; text-align:center; font-family:monospace;">
              Compliance script audit request ticket &bull; AGM Tools Terminal
            </td>
          </tr>
          
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
