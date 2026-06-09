/**
 * AGM 360 - Google Services Integration (Sheets & Gmail)
 * Interacts with spreadsheet databases and handles email generation and drafts.
 */

// Spreadsheet IDs from original Apps Script config
export const REPS_LIST_SHEET_ID = "1odCSRWr56zJKOPMjJSDzimOKXpmjbsV7_-fhb3Xw0yw";
export const REFUND_ESCALATION_SHEET_ID = "1BMrFqjehyon1-mDZe5hFZHSXdK6qnlRzkGu8Ecvr3pI";
export const INBOUND_SAVES_SHEET_ID = "1FnKTs3YzOaehdfqh-aCGat3ri_Ti8QYQZPEfawvpGMs";
export const ROSTER_SHEET_ID = "1Z7hXglpOcxld0M8ibcBNTupLFJbnzNNaoc-ALsKebaU";
export const NEW_REFUND_SHEET_ID = "1T1Mg_EJLh2wbW12YiQcis_Ff0oVpf9YtboonqsuHQw4";

export interface RepUser {
  name: string;
  email: string;
  isActive: boolean;
  createdAt: string;
  lastLogin: string;
}

export interface HighRefundAlert {
  id: string;
  repName: string;
  amount: string;
  time: string;
  message: string;
  status: string;
  reviewedBy: string;
  reviewDate: string;
  notes: string;
}

export interface RosterSlot {
  time: string;
  Monday: string;
  Tuesday: string;
  Wednesday: string;
  Thursday: string;
  Friday: string;
  Saturday: string;
  Sunday: string;
  isStartOfBlock?: { [key: string]: boolean };
  [key: string]: any;
}

export interface InboundSaveRow {
  name: string;
  totalCalls: number;
  pac: number;
  cc: number;
  upsell: number;
  tr2: number;
  total: number;
  pacPct: number;
  ccPct: number;
  upsellPct: number;
  tr2Pct: number;
  totalPct: number;
  teamKey: string;
}

// === GENERIC GOOGLE API REQUESTS ===

async function callGoogleAPI(endpoint: string, options: RequestInit, token: string): Promise<any> {
  const headers = {
    ...options.headers,
    Authorization: `Bearer ${token}`,
  };

  const response = await fetch(endpoint, { ...options, headers });
  if (!response.ok) {
    const errorBody = await response.text();
    if (response.status === 401) {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("google_session_expired", { detail: errorBody }));
      }
    }
    throw new Error(`Google API Error (${response.status}): ${errorBody}`);
  }

  if (response.status === 204) return null; // No Content
  return await response.json();
}

/**
 * Ensures tab exists in a spreadsheet; if not, creates and initializes headers.
 */
export async function ensureSheetAndHeaders(
  spreadsheetId: string,
  sheetName: string,
  headers: string[],
  token: string
) {
  try {
    // Try downloading existing values to test if sheet exists
    await callGoogleAPI(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(sheetName)}!A1:A1`,
      { method: "GET" },
      token
    );
  } catch (err: any) {
    // If Range Not Found or parse error, try inserting the sheet and writing headers
    if (err.message.includes("400") || err.message.includes("404") || err.message.includes("NOT_FOUND")) {
      try {
        // Create the sheet range batch update
        await callGoogleAPI(
          `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              requests: [{ addSheet: { properties: { title: sheetName } } }]
            })
          },
          token
        );

        // Append headers
        await callGoogleAPI(
          `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(sheetName)}!A1?valueInputOption=USER_ENTERED`,
          {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ values: [headers] })
          },
          token
        );
      } catch (innerErr) {
        console.error(`Failed to create missing sheet tab: ${sheetName}`, innerErr);
      }
    }
  }
}

/**
 * Overwrite specific range values
 */
export async function updateSheetRange(
  spreadsheetId: string,
  range: string,
  values: any[][],
  token: string
) {
  return await callGoogleAPI(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ values })
    },
    token
  );
}

/**
 * Append row to sheet tab
 */
export async function appendSheetRow(
  spreadsheetId: string,
  sheetName: string,
  rowValues: any[],
  token: string
) {
  return await callGoogleAPI(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(sheetName)}!A1:append?valueInputOption=USER_ENTERED`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ values: [rowValues] })
    },
    token
  );
}

/**
 * Fetches Sheet values as string[][]
 */
export async function getSheetValues(
  spreadsheetId: string,
  range: string,
  token: string
): Promise<any[][] | null> {
  try {
    const data = await callGoogleAPI(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}`,
      { method: "GET" },
      token
    );
    return data.values || [];
  } catch (error) {
    console.error(`Failed to fetch sheet values for ${range}:`, error);
    return null;
  }
}

// === SHEETS MECHANICS FROM code.gs ===

/**
 * Returns Name & Email pairings from the REPS tab or database.
 */
export async function getRepsList(token: string): Promise<{ name: string; email: string }[]> {
  const values = await getSheetValues(REPS_LIST_SHEET_ID, "REPS!A1:B100", token);
  if (!values || values.length < 2) return [];

  const reps: { name: string; email: string }[] = [];
  for (let i = 1; i < values.length; i++) {
    const name = String(values[i][0] || "").trim();
    const email = String(values[i][1] || "").trim();
    if (name && email) reps.push({ name, email });
  }
  return reps;
}

/**
 * Checks a representative registration status and returns setup states.
 */
export async function checkRepRegistration(name: string, email: string, token: string) {
  const normalizedEmail = email.toLowerCase().trim();
  const normalizedName = name.toLowerCase().trim();

  // 1. Check REPS list for name & email match
  const reps = await getRepsList(token);
  let foundInReps = false;
  let repsEmail = "";

  for (const rep of reps) {
    if (rep.name.toLowerCase().trim() === normalizedName) {
      foundInReps = true;
      repsEmail = rep.email.toLowerCase().trim();
      break;
    }
  }

  if (!foundInReps) return { exists: false };
  if (repsEmail !== normalizedEmail) return { exists: true, emailMatch: false };

  // 2. Ensure REPS_USERS is initialized
  await ensureSheetAndHeaders(
    REFUND_ESCALATION_SHEET_ID,
    "REPS_USERS",
    ["Name", "Email", "PasswordHash", "IsActive", "CreatedAt", "LastLogin"],
    token
  );

  // 3. Look up user configuration
  const usersData = await getSheetValues(REFUND_ESCALATION_SHEET_ID, "REPS_USERS!A1:F200", token);
  if (usersData) {
    for (let i = 1; i < usersData.length; i++) {
      const rowName = String(usersData[i][0] || "").trim().toLowerCase();
      const rowEmail = String(usersData[i][1] || "").trim().toLowerCase();
      if (rowName === normalizedName && rowEmail === normalizedEmail) {
        return {
          exists: true,
          emailMatch: true,
          hasPassword: !!(usersData[i][2] && String(usersData[i][2]).trim()),
          isActive: String(usersData[i][3]).trim().toUpperCase() !== "FALSE"
        };
      }
    }
  }

  return { exists: true, emailMatch: true, hasPassword: false, isActive: true, needsSetup: true };
}

/**
 * SHA-256 password hashing logic for browser.
 */
export async function hashPassword(password: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(password);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Creates or updates OTP and stores it in the OTP_STORE tab.
 */
export async function sendOTPToRep(repName: string, repEmail: string, token: string) {
  const otp = String(Math.floor(100000 + Math.random() * 900000));
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 mins

  await ensureSheetAndHeaders(
    REFUND_ESCALATION_SHEET_ID,
    "OTP_STORE",
    ["Email", "OTP", "ExpiresAt", "Used"],
    token
  );

  // Clear old OTPs for this email values
  const otpData = await getSheetValues(REFUND_ESCALATION_SHEET_ID, "OTP_STORE!A1:D300", token);
  if (otpData) {
    const listRequests = [];
    const normalizedEmail = repEmail.toLowerCase().trim();

    for (let i = otpData.length - 1; i >= 1; i--) {
      if (String(otpData[i][0]).trim().toLowerCase() === normalizedEmail) {
        listRequests.push({
          deleteDimension: {
            range: {
              sheetId: 0, // Since we don't have separate sheet tabs properties easily, we'll mark used.
              dimension: "ROWS",
              startIndex: i,
              endIndex: i + 1
            }
          }
        });
      }
    }
    // Alternatively, we can just mark them as 'true' or just overwrite. Overwriting used is easier! Just append.
  }

  await appendSheetRow(REFUND_ESCALATION_SHEET_ID, "OTP_STORE", [repEmail, otp, expiresAt.toISOString(), "false"], token);

  // Send Email with OTP
  const subject = "AGM 360 — Your One-Time Password";
  const htmlBody = `
    <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:30px;background:#f8fafc;border-radius:12px;">
      <div style="background:linear-gradient(135deg,#0066cc,#003d7a);padding:24px;text-align:center;border-radius:8px 8px 0 0;">
        <h2 style="color:white;margin:0;">AGM 360</h2>
      </div>
      <div style="background:white;padding:30px;border-radius:0 0 8px 8px;border:1px solid #e2e8f0;">
        <p style="color:#1e293b;font-size:16px;">Hello <strong>${repName}</strong>,</p>
        <p style="color:#475569;">Your one-time password (OTP):</p>
        <div style="background:#1a1a1a;color:#00ff00;font-family:monospace;font-size:36px;font-weight:700;letter-spacing:12px;text-align:center;padding:20px;border-radius:8px;margin:20px 0;">${otp}</div>
        <p style="color:#dc2626;font-weight:600;font-size:13px;">⏰ Expires in 15 minutes.</p>
        <p style="color:#94a3b8;font-size:12px;">Did not request? Contact admin.</p>
      </div>
    </div>
  `;

  await sendGmailHTML("me", repEmail, subject, htmlBody, token);

  const maskedEmail = repEmail.replace(/(.{2})(.*)(?=@)/, (_, a, b) => a + "*".repeat(b.length));
  return { success: true, maskedEmail };
}

/**
 * Validates OTP and updates the password in REPS_USERS.
 */
export async function verifyOTPAndSetPassword(
  repName: string,
  repEmail: string,
  otp: string,
  newPassword: string,
  token: string
) {
  const normalizedEmail = repEmail.toLowerCase().trim();
  const normalizedName = repName.toLowerCase().trim();

  // Retrieve OTP data
  const otpData = await getSheetValues(REFUND_ESCALATION_SHEET_ID, "OTP_STORE!A1:D500", token);
  if (!otpData || otpData.length < 2) throw new Error("No active OTP requests found.");

  let otpRowIndex = -1;
  for (let i = 1; i < otpData.length; i++) {
    const rowEmail = String(otpData[i][0]).trim().toLowerCase();
    const rowOTP = String(otpData[i][1]).trim();
    const expires = new Date(otpData[i][2]);
    const used = String(otpData[i][3]).trim().toLowerCase();

    if (rowEmail === normalizedEmail && rowOTP === otp.trim()) {
      if (used === "true") throw new Error("This OTP has already been used.");
      if (new Date() > expires) throw new Error("This OTP has expired.");
      otpRowIndex = i + 1;
      break;
    }
  }

  if (otpRowIndex === -1) throw new Error("Invalid or unmatching OTP code.");

  // Mark OTP used in Sheets
  await updateSheetRange(REFUND_ESCALATION_SHEET_ID, `OTP_STORE!D${otpRowIndex}`, [["true"]], token);

  // Hash & store new password
  const hashed = await hashPassword(newPassword);

  const usersData = await getSheetValues(REFUND_ESCALATION_SHEET_ID, "REPS_USERS!A1:C300", token);
  let userRowIndex = -1;
  if (usersData) {
    for (let i = 1; i < usersData.length; i++) {
      if (String(usersData[i][0]).trim().toLowerCase() === normalizedName) {
        userRowIndex = i + 1;
        break;
      }
    }
  }

  const timestamp = new Date().toLocaleString("en-US", { timeZone: "America/New_York" });
  if (userRowIndex > 0) {
    // Update existing user password and mark active
    await updateSheetRange(REFUND_ESCALATION_SHEET_ID, `REPS_USERS!B${userRowIndex}:E${userRowIndex}`, [[repEmail, hashed, "TRUE", timestamp]], token);
  } else {
    // Write fresh row [Name, Email, PasswordHash, IsActive, CreatedAt, LastLogin]
    await appendSheetRow(REFUND_ESCALATION_SHEET_ID, "REPS_USERS", [repName, repEmail, hashed, "TRUE", timestamp, ""], token);
  }

  return { success: true };
}

/**
 * Handles password-based authentication for representives.
 */
export async function repLogin(repName: string, repEmail: string, password: string, token: string) {
  const normalizedName = repName.toLowerCase().trim();
  const normalizedEmail = repEmail.toLowerCase().trim();
  const hashed = await hashPassword(password);

  const usersData = await getSheetValues(REFUND_ESCALATION_SHEET_ID, "REPS_USERS!A1:F300", token);
  if (!usersData || usersData.length < 2) throw new Error("REPS_USERS databases are empty, register or use OTP.");

  for (let i = 1; i < usersData.length; i++) {
    const rowName = String(usersData[i][0]).trim().toLowerCase();
    const rowEmail = String(usersData[i][1]).trim().toLowerCase();
    const rowHash = String(usersData[i][2]).trim();
    const isActive = String(usersData[i][3]).toUpperCase() !== "FALSE";

    if (rowName === normalizedName && rowEmail === normalizedEmail && rowHash === hashed) {
      if (!isActive) throw new Error("Account has been deactivated. Contact an administrator.");

      // Log Login Time
      const timestamp = new Date().toLocaleString("en-US", { timeZone: "America/New_York" });
      await updateSheetRange(REFUND_ESCALATION_SHEET_ID, `REPS_USERS!F${i + 1}`, [[timestamp]], token);

      return { success: true, repName };
    }
  }

  throw new Error("Invalid password provided.");
}

// === SUPERVISOR LOGIN & SYSTEM DATA ===

export async function getSupervisors(token: string): Promise<{ name: string; email: string; signature?: string }[]> {
  const hardcoded: { name: string; email: string; signature?: string }[] = [
    { name: "Gabriela Sequeira", email: "gabriela.sequeira@agmarketingflorida.com" },
    { name: "Jennifer Norris", email: "jen@agmarketingflorida.com" },
    { name: "Luis Centeno", email: "lcenteno@agmarketingflorida.com" },
    { name: "Maria Cano", email: "mcano@agmarketingflorida.com" },
    { name: "Mari Lacayo", email: "mari.lacayo@agmarketingflorida.com" },
    { name: "Sergio Larios", email: "slarios@agmarketingflorida.com" },
    { name: "Yenesome Samuel", email: "yenesome.samuel@agmarketingflorida.com" }
  ];

  try {
    await ensureSheetAndHeaders(
      REFUND_ESCALATION_SHEET_ID,
      "SUPERVISORS",
      ["Name", "Email", "Password", "Signature"],
      token
    );

    const data = await getSheetValues(REFUND_ESCALATION_SHEET_ID, "SUPERVISORS!A1:D100", token);
    if (!data || data.length < 2) {
      return hardcoded;
    }

    const supervisors = [...hardcoded];
    for (let i = 1; i < data.length; i++) {
      if (data[i][0] && data[i][1]) {
        const rowName = String(data[i][0]).trim();
        const rowEmail = String(data[i][1]).trim().toLowerCase();
        const rowSignature = data[i][3] ? String(data[i][3]).trim() : "";

        if (rowName && rowEmail) {
          // Avoid duplicating if they are already in the list
          if (!supervisors.some(s => s.email.toLowerCase().trim() === rowEmail)) {
            supervisors.push({
              name: rowName,
              email: rowEmail,
              signature: rowSignature
            });
          }
        }
      }
    }
    return supervisors;
  } catch (err) {
    console.warn("Failed to retrieve supervisors sheet, using static whitelist fallback", err);
    return hardcoded;
  }
}

export async function verifySupervisorLogin(name: string, pass: string, token: string) {
  const data = await getSheetValues(REFUND_ESCALATION_SHEET_ID, "SUPERVISORS!A1:D100", token);
  if (!data || data.length < 2) throw new Error("Supervisor list is empty.");

  for (let i = 1; i < data.length; i++) {
    const rName = String(data[i][0] || "").trim();
    const rEmail = String(data[i][1] || "").trim();
    const rPass = String(data[i][2] || "").trim();
    const rSig = String(data[i][3] || "").trim();

    if (rName === name && rPass === pass) {
      return { success: true, supervisorName: rName, supervisorEmail: rEmail, signature: rSig };
    }
  }
  throw new Error("Invalid supervisor credentials provided.");
}

export async function getSpreadsheetTabs(spreadsheetId: string, token: string): Promise<string[]> {
  try {
    const spreadsheetInfo = await callGoogleAPI(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}`,
      { method: "GET" },
      token
    );
    if (spreadsheetInfo && spreadsheetInfo.sheets) {
      return spreadsheetInfo.sheets.map((s: any) => s.properties.title);
    }
  } catch (err) {
    console.error("Failed to get spreadsheet tabs:", err);
  }
  return [];
}

// === UNIFIED REFUND STATUS FINDER ===

export async function searchRefundStatus(orderNumber: string, name: string, token: string, targetSheetName?: string) {
  let sheetName = "Sent Refund";
  let titles: string[] = [];
  
  try {
    // Dynamically retrieve spreadsheet info to find matching sheets
    const spreadsheetInfo = await callGoogleAPI(
      `https://sheets.googleapis.com/v4/spreadsheets/${NEW_REFUND_SHEET_ID}`,
      { method: "GET" },
      token
    );
    if (spreadsheetInfo && spreadsheetInfo.sheets && spreadsheetInfo.sheets.length > 0) {
      titles = spreadsheetInfo.sheets.map((s: any) => s.properties.title);
      console.log("Dynamically discovered Sheet Tabs in refund status spreadsheet:", titles);
      
      if (targetSheetName && titles.includes(targetSheetName)) {
        sheetName = targetSheetName;
      } else {
        // Try to find a sheet containing 'refund' or 'sent'
        const matchedTitle = titles.find(t => 
          t.toLowerCase().includes("refund") || 
          t.toLowerCase().includes("sent")
        );
        if (matchedTitle) {
          sheetName = matchedTitle;
        } else {
          sheetName = titles[0]; // fallback to first tab
        }
      }
    }
  } catch (err) {
    console.warn("Failed to dynamically read sheets metadata, using fallback tab 'Sent Refund'", err);
    sheetName = targetSheetName || "Sent Refund";
  }

  // Purely Hardcoded Column Indexes based on exact sheet offsets to eliminate mapping drift:
  const col = {
    name: 22,        // Column W (0-based Index 22) - Client Profile
    order: 24,       // Column Y (0-based Index 24) - Order#
    refundType: 25,  // Column Z (0-based Index 25) - Refund Class
    amount: 27,      // Column AB (0-based Index 27) - Amount Refunded
    status: 28,      // Column AC (0-based Index 28) - Stage Status
    requestedDate: 29, // Column AD (0-based Index 29) - Request Date
    sentDate: 30,    // Column AE (0-based Index 30) - Sent Date
    eta: 33,         // Column AH (0-based Index 33) - ETA
    comment: 16      // Column Q (0-based Index 16) - Comments / Alternative Numbers
  };

  const searchOrderVal = orderNumber ? orderNumber.replace(/\s+/g, "").toLowerCase() : "";
  const searchNameVal = name ? name.toLowerCase().replace(/\s+/g, " ").trim() : "";

  // Helper function to query a specific tab and return matches
  async function queryTab(tab: string) {
    console.log(`Querying Sheet Tab '${tab}' in spreadsheet: ${NEW_REFUND_SHEET_ID}`);
    let values: any[] = [];
    try {
      values = await getSheetValues(NEW_REFUND_SHEET_ID, `${tab}!A1:AZ3000`, token);
    } catch (e) {
      console.warn(`Failed to retrieve values for fallback tab '${tab}'`, e);
      return { matches: [], headerRowIndex: 0, header: [], valuesCount: 0, valuesRaw: [] };
    }

    if (!values || values.length < 1) {
      return { matches: [], headerRowIndex: 0, header: [], valuesCount: 0, valuesRaw: [] };
    }

    let headerRowIndex = 0;
    for (let i = 0; i < Math.min(values.length, 5); i++) {
      if (values[i] && values[i].some(v => String(v).trim().length > 0)) {
        headerRowIndex = i;
        break;
      }
    }

    const header = (values[headerRowIndex] || []).map(h => String(h).trim().toLowerCase());
    const tabMatches: any[] = [];

    for (let i = headerRowIndex + 1; i < values.length; i++) {
      const row = values[i];
      if (!row || row.length === 0) continue;

      // Retrieve cell values safely
      const rowW = String(row[col.name] || "").trim();
      const rowY = String(row[col.order] || "").trim();
      const rowQ = String(row[col.comment] || "").trim();

      // Skip the actual header row or empty data row safely
      const isHeaderOrTitle = 
        ["order#", "order #", "order number", "order number #", "order id", "order_id", "orderid", "order"].includes(rowY.toLowerCase()) || 
        ["name", "customer name", "client profile", "customer", "client"].includes(rowW.toLowerCase()) || 
        (!rowW && !rowY && !rowQ);
      if (isHeaderOrTitle) continue;

      // Cleaned versions for matching
      const rowYClean = rowY.replace(/\s+/g, "").toLowerCase();
      const rowWClean = rowW.toLowerCase().replace(/\s+/g, " ");
      const rowQClean = rowQ.toLowerCase();

      let orderMatched = false;
      let foundViaAlternative = false;
      let commentTextMatched = "";
      let displayOrderNumber = rowY;

      // 1. If searching by OrderNumber
      if (searchOrderVal) {
        const cleanSearchOrder = searchOrderVal.replace(/[^a-z0-9]/g, "");
        const cleanRowY = rowYClean.replace(/[^a-z0-9]/g, "");
        
        // Direct Y match with alphanumeric fallback
        if (
          rowYClean === searchOrderVal || 
          rowYClean.includes(searchOrderVal) || 
          searchOrderVal.includes(rowYClean) ||
          (cleanSearchOrder && cleanRowY && (cleanRowY.includes(cleanSearchOrder) || cleanSearchOrder.includes(cleanRowY)))
        ) {
          orderMatched = true;
        } 
        // Comment Q match (Alternative Order Fallback Engine)
        else if (rowQClean) {
          // Find alternative order numbers cleanly: split by commas, spaces, semicolon, brackets, periods
          const tokens = rowQ.split(/[^a-zA-Z0-9]+/).filter(Boolean);
          for (const token of tokens) {
            const cleanToken = token.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
            const cleanSearch = searchOrderVal.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
            
            if (cleanToken && cleanSearch && (cleanToken === cleanSearch || cleanToken.includes(cleanSearch) || cleanSearch.includes(cleanToken))) {
              orderMatched = true;
              foundViaAlternative = true;
              commentTextMatched = token;
              displayOrderNumber = token; // Return record under that alternative identifier 
              break;
            }
          }

          // Broad substring match fallback if tokenization didn't hit but the clean sequence exists
          if (!orderMatched) {
            const cleanRowQ = rowQClean.replace(/[^a-z0-9]/g, "");
            const cleanSearch = searchOrderVal.replace(/[^a-z0-9]/g, "");
            if (cleanRowQ && cleanSearch && cleanRowQ.includes(cleanSearch)) {
              orderMatched = true;
              foundViaAlternative = true;
              commentTextMatched = rowQ;
              displayOrderNumber = searchOrderVal; // Return record under that alternative identifier
            }
          }
        }
      }

      // 2. If searching by Name
      let nameMatched = false;
      if (searchNameVal) {
        const cleanRowW = rowWClean.replace(/[^a-z0-9]/g, "");
        const cleanSearchName = searchNameVal.replace(/[^a-z0-9]/g, "");
        const searchWords = searchNameVal.split(/\s+/).filter(w => w.length > 1);

        if (
          rowWClean.includes(searchNameVal) || 
          searchNameVal.includes(rowWClean) ||
          (cleanRowW && cleanSearchName && (cleanRowW.includes(cleanSearchName) || cleanSearchName.includes(cleanRowW)))
        ) {
          nameMatched = true;
        } else if (searchWords.length > 0 && searchWords.every(word => rowWClean.includes(word))) {
          nameMatched = true;
        }
      }

      // Determine overall row eligibility and tier:
      let matchType: "perfect" | "order_only" | "name_only" | "none" = "none";

      if (searchOrderVal && searchNameVal) {
        if (orderMatched && nameMatched) {
          matchType = "perfect";
        } else if (orderMatched) {
          matchType = "order_only";
        } else if (nameMatched) {
          matchType = "name_only";
        }
      } else if (searchOrderVal) {
        if (orderMatched) {
          matchType = "perfect";
        }
      } else if (searchNameVal) {
        if (nameMatched) {
          matchType = "perfect";
        }
      }

      if (matchType !== "none") {
        // Cell formatings
        let amount = String(row[col.amount] || "").replace(/^-/, "").trim();
        if (amount && !amount.startsWith("$")) {
          const rawNum = parseFloat(amount.replace(/[$,]/g, ""));
          if (!isNaN(rawNum)) {
            amount = "$" + rawNum.toFixed(2);
          } else {
            amount = "$" + amount;
          }
        }

        tabMatches.push({
          name: rowW || "N/A",
          orderNumber: displayOrderNumber || rowY || "N/A",
          originalOrderNumber: rowY || "N/A",
          refundType: String(row[col.refundType] || "").trim() || "N/A",
          amount: amount || "N/A",
          status: String(row[col.status] || "Pending").trim() || "Pending",
          requestedDate: String(row[col.requestedDate] || "").trim() || "N/A",
          sentDate: String(row[col.sentDate] || "").trim() || "N/A",
          eta: String(row[col.eta] || "").trim() || "N/A",
          foundViaAlternative,
          alternativeOrderNumber: foundViaAlternative ? commentTextMatched : "",
          matchType,
          tabName: tab
        });
      }
    }

    return {
      matches: tabMatches,
      headerRowIndex,
      header,
      valuesCount: values.length,
      valuesRaw: values
    };
  }

  // Helper to resolve preferred matches in list
  function filterBestMatches(matchesList: any[]) {
    if (searchOrderVal && searchNameVal && matchesList.length > 0) {
      const perfects = matchesList.filter(m => m.matchType === "perfect");
      const orderOnlies = matchesList.filter(m => m.matchType === "order_only");
      const nameOnlies = matchesList.filter(m => m.matchType === "name_only");

      if (perfects.length > 0) return { list: perfects, msg: "" };
      if (orderOnlies.length > 0) return { list: orderOnlies, msg: "No exact record matched BOTH your Order Number and Customer Name. However, we found these matching Order Number entries." };
      if (nameOnlies.length > 0) return { list: nameOnlies, msg: "No exact record matched BOTH your Order Number and Customer Name. However, we found these close Customer Name entries." };
    }
    return { list: matchesList, msg: "" };
  }

  // 1. Run query on selected tab
  const primaryResult = await queryTab(sheetName);
  let finalMatches = primaryResult.matches;
  let matchesTabName = sheetName;
  let fallbackMessage = "";

  const filteredPrimary = filterBestMatches(finalMatches);
  finalMatches = filteredPrimary.list;
  fallbackMessage = filteredPrimary.msg;

  const header = primaryResult.header;
  const headerRowIndex = primaryResult.headerRowIndex;

  // Set up diagnostics object based on the primary tab
  const rawDiagnostics = {
    sheetName,
    discoveredTabs: titles,
    headerRowIndex,
    headerMapped: {
      order: { label: "Order# (Col Y)", colIndex: col.order, headerValue: col.order < header.length ? header[col.order] : "N/A" },
      name: { label: "Client Profile (Col W)", colIndex: col.name, headerValue: col.name < header.length ? header[col.name] : "N/A" },
      comment: { label: "Comments (Col Q)", colIndex: col.comment, headerValue: col.comment < header.length ? header[col.comment] : "N/A" },
      refundType: { label: "Refund Class (Col Z)", colIndex: col.refundType, headerValue: col.refundType < header.length ? header[col.refundType] : "N/A" },
      amount: { label: "Amount Refunded (Col AB)", colIndex: col.amount, headerValue: col.amount < header.length ? header[col.amount] : "N/A" },
      status: { label: "Stage Status (Col AC)", colIndex: col.status, headerValue: col.status < header.length ? header[col.status] : "N/A" },
      requestedDate: { label: "Request Date (Col AD)", colIndex: col.requestedDate, headerValue: col.requestedDate < header.length ? header[col.requestedDate] : "N/A" },
      sentDate: { label: "Sent Date (Col AE)", colIndex: col.sentDate, headerValue: col.sentDate < header.length ? header[col.sentDate] : "N/A" },
      eta: { label: "ETA Date (Col AH)", colIndex: col.eta, headerValue: col.eta < header.length ? header[col.eta] : "N/A" }
    },
    rowCount: primaryResult.valuesCount,
    firstRows: primaryResult.valuesRaw.slice(0, 5).map((r, rIdx) => ({
      rowIndex: rIdx + 1,
      columnsCount: r.length,
      slice: r.slice(15, 35)
    }))
  };

  // 2. If no matches were located on the primary tab, scan ALL other tabs inside the Spreadsheet
  if (finalMatches.length === 0 && titles.length > 1) {
    console.log(`No results in '${sheetName}' tab database, conducting automatic search across all spreadsheet tabs:`, titles);
    for (const title of titles) {
      if (title === sheetName) continue;
      const otherResult = await queryTab(title);
      if (otherResult.matches.length > 0) {
        const filteredOther = filterBestMatches(otherResult.matches);
        if (filteredOther.list.length > 0) {
          finalMatches = filteredOther.list;
          matchesTabName = title;
          fallbackMessage = `No match records exist in the selected '${sheetName}' tab, but we located the records in the '${title}' tab! ${filteredOther.msg}`;
          break;
        }
      }
    }
  }

  if (finalMatches.length === 0) {
    return { 
      ok: false, 
      message: "No matching refund status records found in target sheet.",
      diagnostics: rawDiagnostics
    };
  }

  return { 
    ok: true, 
    results: finalMatches, 
    count: finalMatches.length,
    fallbackMessage,
    diagnostics: rawDiagnostics
  };
}

// === UNIFIED LOGS AND HIGH REFUNDS REVIEW ===

export async function logAdminAction(
  type: string,
  action: string,
  user: string,
  details: string,
  status: string,
  amount: string,
  orderCount: number | string,
  notes: string,
  token: string
) {
  await ensureSheetAndHeaders(
    REFUND_ESCALATION_SHEET_ID,
    "ADMIN_LOGS",
    ["Timestamp", "Type", "Action", "User", "Details", "Status", "Amount", "OrderCount", "Notes", "ID"],
    token
  );

  const timestamp = new Date().toLocaleString("en-US", { timeZone: "America/New_York" });
  const id = "ID_" + Math.random().toString(36).substr(2, 9).toUpperCase();

  await appendSheetRow(
    REFUND_ESCALATION_SHEET_ID,
    "ADMIN_LOGS",
    [timestamp, type, action, user, details, status, amount, String(orderCount), notes, id],
    token
  );

  // If type is HIGH_REFUND, also append to the "High Refund Log" tab values
  if (type === "HIGH_REFUND") {
    await ensureSheetAndHeaders(
      REFUND_ESCALATION_SHEET_ID,
      "High Refund Log",
      ["ID", "Timestamp", "Rep Name", "Amount", "Full Message", "Status", "Reviewed By", "Review Date", "Notes"],
      token
    );

    const amountNum = parseFloat(amount.replace(/[$,]/g, "")) || 0;
    await appendSheetRow(
      REFUND_ESCALATION_SHEET_ID,
      "High Refund Log",
      [id, timestamp, user, amountNum, details, "Pending Review", "", "", ""],
      token
    );
  }

  return { success: true, id };
}

export async function getHighRefunds(token: string): Promise<HighRefundAlert[]> {
  const data = await getSheetValues(REFUND_ESCALATION_SHEET_ID, "ADMIN_LOGS!A1:J2000", token);
  if (!data || data.length < 2) return [];

  const refunds: HighRefundAlert[] = [];
  const cutoffTime = new Date();
  cutoffTime.setHours(cutoffTime.getHours() - 24); // Show limits to past 24 hrs like GAS

  for (let i = data.length - 1; i >= 1; i--) {
    const row = data[i];
    if (row[1] !== "HIGH_REFUND") continue;

    const rowDate = new Date(row[0] as string);
    if (rowDate < cutoffTime) continue; // Too old, filter out

    // Parse reviewer metadata
    let reviewedBy = "";
    let reviewDate = "";
    let notes = String(row[8] || "");

    if (row[8]) {
      const parts = String(row[8]).split("|");
      if (parts.length >= 2) {
        reviewedBy = parts[0].trim();
        reviewDate = parts[1].trim();
        notes = parts.slice(2).join("|").replace("Notes:", "").trim();
      }
    }

    refunds.push({
      id: String(row[9] || i),
      repName: String(row[3] || "Unknown"),
      amount: String(row[6] || "$0.00"),
      time: String(row[0] || ""),
      message: String(row[4] || ""),
      status: String(row[5] || "Pending"),
      reviewedBy,
      reviewDate,
      notes
    });
  }

  return refunds;
}

export async function updateHighRefundStatus(
  refundId: string,
  status: "Approved" | "Declined",
  notes: string,
  supervisorEmail: string,
  token: string
) {
  const data = await getSheetValues(REFUND_ESCALATION_SHEET_ID, "ADMIN_LOGS!A1:J2000", token);
  if (!data || data.length < 2) throw new Error("Database not loaded.");

  let logRowIdx = -1;
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][9]) === refundId) {
      logRowIdx = i + 1;
      break;
    }
  }

  if (logRowIdx === -1) throw new Error("High value refund entry not located.");

  const supervisorName = supervisorEmail.split("@")[0].toUpperCase();
  const timestamp = new Date().toLocaleString("en-US", { timeZone: "America/New_York" });
  const reviewMeta = `${supervisorName} (${supervisorEmail}) | ${timestamp} | Notes: ${notes}`;

  // Update original admin logs
  await updateSheetRange(REFUND_ESCALATION_SHEET_ID, `ADMIN_LOGS!F${logRowIdx}`, [[status]], token);
  await updateSheetRange(REFUND_ESCALATION_SHEET_ID, `ADMIN_LOGS!I${logRowIdx}`, [[reviewMeta]], token);

  // Update corresponding tab in supervisor high-refund log if found
  const highLogs = await getSheetValues(REFUND_ESCALATION_SHEET_ID, "High Refund Log!A1:I2000", token);
  if (highLogs) {
    let hlRowIdx = -1;
    for (let i = 1; i < highLogs.length; i++) {
      if (String(highLogs[i][0]) === refundId) {
        hlRowIdx = i + 1;
        break;
      }
    }
    if (hlRowIdx !== -1) {
      await updateSheetRange(
        REFUND_ESCALATION_SHEET_ID,
        `High Refund Log!F${hlRowIdx}:I${hlRowIdx}`,
        [[status + " Review", supervisorName, timestamp, notes]],
        token
      );
    }
  }

  return { success: true, supervisorName };
}

// === FLOOR SUPPORT ROSTER ===

export async function getRosterData(token: string): Promise<RosterSlot[]> {
  const rows = await getSheetValues(ROSTER_SHEET_ID, "Supervisor Support Ops!A15:H40", token);
  if (!rows || rows.length < 2) return [];

  const roster: RosterSlot[] = [];
  const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row[0] && !row[1]) continue;

    let timeStr = String(row[0] || "");
    if (/^\d+(\.\d+)?$/.test(timeStr)) {
      // Excel/decimal float serial time conversion
      const dNum = parseFloat(timeStr);
      const totalMinutes = Math.round(dNum * 24 * 60);
      const hours = Math.floor(totalMinutes / 60) % 24;
      const mins = totalMinutes % 60;
      timeStr = `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
    }

    if (timeStr) {
      const slot: RosterSlot = {
        time: timeStr,
        Monday: String(row[1] || ""),
        Tuesday: String(row[2] || ""),
        Wednesday: String(row[3] || ""),
        Thursday: String(row[4] || ""),
        Friday: String(row[5] || ""),
        Saturday: String(row[6] || ""),
        Sunday: String(row[7] || ""),
      };
      roster.push(slot);
    }
  }

  // Merging Roster logic from GAS mergeRosterSlots_
  return mergeRosterSlots(roster);
}

function mergeRosterSlots(roster: RosterSlot[]): RosterSlot[] {
  if (roster.length === 0) return [];

  const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const weekdayEnd = "21:00";
  const dayEndTimes: { [k: string]: string } = {
    Monday: weekdayEnd,
    Tuesday: weekdayEnd,
    Wednesday: weekdayEnd,
    Thursday: weekdayEnd,
    Friday: weekdayEnd,
    Saturday: "19:00",
    Sunday: "17:00",
  };

  const merged: RosterSlot[] = [];

  for (let i = 0; i < roster.length; i++) {
    const current = roster[i];
    const mergedRow: RosterSlot = {
      time: current.time,
      Monday: current.Monday,
      Tuesday: current.Tuesday,
      Wednesday: current.Wednesday,
      Thursday: current.Thursday,
      Friday: current.Friday,
      Saturday: current.Saturday,
      Sunday: current.Sunday,
      isStartOfBlock: {},
    };

    days.forEach(day => {
      const currentAgent = current[day];
      if (!currentAgent || currentAgent.trim() === "") {
        mergedRow.isStartOfBlock![day] = false;
        return;
      }

      if (i > 0) {
        const prevAgent = roster[i - 1][day];
        if (prevAgent && prevAgent.trim() === currentAgent.trim()) {
          mergedRow.isStartOfBlock![day] = false;
          mergedRow[day] = "__MERGED__" + currentAgent;
        } else {
          mergedRow.isStartOfBlock![day] = true;
        }
      } else {
        mergedRow.isStartOfBlock![day] = true;
      }
    });

    merged.push(mergedRow);
  }

  // Calculate block parameters
  for (let i = 0; i < merged.length; i++) {
    const row = merged[i];
    days.forEach(day => {
      if (row.isStartOfBlock![day] && row[day] && !row[day].startsWith("__MERGED__")) {
        let blockEndIdx = i;
        const agentName = row[day];

        for (let j = i + 1; j < merged.length; j++) {
          const checkAgent = merged[j][day];
          if (checkAgent && (checkAgent === agentName || checkAgent === "__MERGED__" + agentName)) {
            blockEndIdx = j;
          } else {
            break;
          }
        }

        const startTime = row.time;
        const endTime = blockEndIdx < merged.length - 1 ? merged[blockEndIdx + 1].time : dayEndTimes[day];

        row[day + "_blockEnd"] = endTime;
        row[day + "_duration"] = timeToMinutes(endTime) - timeToMinutes(startTime);
        row[day + "_blockRows"] = blockEndIdx - i + 1;
      }
    });
  }

  return merged;
}

function timeToMinutes(tStr: string): number {
  if (!tStr) return 0;
  const parts = tStr.split(":");
  return parseInt(parts[0], 10) * 60 + parseInt(parts[1], 10);
}

// === INBOUND SAVES REPORT ===

export async function fetchInboundSavesRawData(token: string) {
  const [sales, cs, teams] = await Promise.all([
    getSheetValues(INBOUND_SAVES_SHEET_ID, "RAW_SALES!A1:R1000", token),
    getSheetValues(INBOUND_SAVES_SHEET_ID, "CALL_STATUS_RAW!A1:Z1000", token),
    getSheetValues(INBOUND_SAVES_SHEET_ID, "AGENTS_TEAMS!A1:C500", token)
  ]);

  if (!sales || sales.length < 2) throw new Error("RAW_SALES lacks matching values.");
  if (!cs || cs.length < 2) throw new Error("CALL_STATUS_RAW has no usable rows.");
  if (!teams || teams.length < 2) throw new Error("AGENTS_TEAMS lists are empty.");

  return { sales, cs, teams };
}

// === GMAIL SEND & DRAFTS ENGINES ===

/**
 * Sends a HTML styled email via the Gmail REST API (users.messages.send)
 */
export async function sendGmailHTML(
  fromName: string,
  to: string,
  subject: string,
  htmlBody: string,
  token: string,
  cc?: string,
  attachments?: { name: string; mimeType: string; data: string }[],
  signatureBase64?: string
) {
  const rawMime = buildMimeMultipart(fromName, to, subject, htmlBody, cc, attachments, signatureBase64);
  const base64UrlSafe = btoa(unescape(encodeURIComponent(rawMime)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  return await callGoogleAPI(
    "https://gmail.googleapis.com/v1/users/me/messages/send",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ raw: base64UrlSafe })
    },
    token
  );
}

/**
 * Creates an email draft inside user folder (users.drafts.create)
 */
export async function createGmailDraft(
  fromName: string,
  to: string,
  subject: string,
  htmlBody: string,
  token: string,
  cc?: string,
  attachments?: { name: string; mimeType: string; data: string }[],
  signatureBase64?: string
) {
  const rawMime = buildMimeMultipart(fromName, to, subject, htmlBody, cc, attachments, signatureBase64);
  const base64UrlSafe = btoa(unescape(encodeURIComponent(rawMime)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  return await callGoogleAPI(
    "https://gmail.googleapis.com/v1/users/me/drafts",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: { raw: base64UrlSafe } })
    },
    token
  );
}

/**
 * Compact helper to construct RFC-822 / MIME Multipart formatted email envelopes.
 */
function buildMimeMultipart(
  fromName: string,
  to: string,
  subject: string,
  htmlBody: string,
  cc?: string,
  attachments?: { name: string; mimeType: string; data: string }[],
  signatureBase64?: string
): string {
  const boundaryMixed = `AGM_MIXED_${Date.now()}`;
  const boundaryRelated = `AGM_RELATED_${Date.now()}`;

  const headers = [
    `To: ${to}`,
    cc ? `Cc: ${cc}` : "",
    `Subject: =?utf-8?B?${btoa(unescape(encodeURIComponent(subject)))}?=`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/mixed; boundary="${boundaryMixed}"`,
    ""
  ].filter(h => h !== "").join("\r\n");

  const mimeLines: string[] = [headers];

  // Start multipart mixed division
  mimeLines.push(`--${boundaryMixed}`);
  mimeLines.push(`Content-Type: multipart/related; boundary="${boundaryRelated}"`);
  mimeLines.push("");

  // Append HTML body section
  mimeLines.push(`--${boundaryRelated}`);
  mimeLines.push('Content-Type: text/html; charset="utf-8"');
  mimeLines.push("Content-Transfer-Encoding: base64");
  mimeLines.push("");

  // If inline image signature has been provided, inject in HTML
  let processedHtml = htmlBody;
  if (signatureBase64) {
    processedHtml = processedHtml.replace('src="cid:signature"', 'src="cid:signature_emb"');
  }

  const base64Html = btoa(unescape(encodeURIComponent(processedHtml)));
  mimeLines.push(base64Html);

  // If there's an embedded signature image, add it in related boundary block
  if (signatureBase64) {
    const rawData = signatureBase64.includes("base64,") ? signatureBase64.split("base64,")[1] : signatureBase64;
    mimeLines.push(`--${boundaryRelated}`);
    mimeLines.push('Content-Type: image/png; name="signature.png"');
    mimeLines.push("Content-Transfer-Encoding: base64");
    mimeLines.push("Content-ID: <signature_emb>");
    mimeLines.push('Content-Disposition: inline; filename="signature.png"');
    mimeLines.push("");
    mimeLines.push(rawData);
  }

  // Close related segment
  mimeLines.push(`--${boundaryRelated}--`);

  // Add file attachments if any
  if (attachments && attachments.length > 0) {
    attachments.forEach(att => {
      mimeLines.push(`--${boundaryMixed}`);
      mimeLines.push(`Content-Type: ${att.mimeType || "application/octet-stream"}; name="${att.name}"`);
      mimeLines.push("Content-Transfer-Encoding: base64");
      mimeLines.push(`Content-Disposition: attachment; filename="${att.name}"`);
      mimeLines.push("");
      mimeLines.push(att.data);
    });
  }

  // End mixed document
  mimeLines.push(`--${boundaryMixed}--`);

  return mimeLines.join("\r\n");
}
