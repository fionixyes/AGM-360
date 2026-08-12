/**
 * AGM 360 - Google Services Integration (Sheets & Gmail)
 * Interacts with spreadsheet databases and handles email generation and drafts.
 */

// Spreadsheet IDs from original Apps Script config
export const REPS_LIST_SHEET_ID = "1BMrFqjehyon1-mDZe5hFZHSXdK6qnlRzkGu8Ecvr3pI";
export const REFUND_ESCALATION_SHEET_ID = "1BMrFqjehyon1-mDZe5hFZHSXdK6qnlRzkGu8Ecvr3pI";
export const INBOUND_SAVES_SHEET_ID = "1FnKTs3YzOaehdfqh-aCGat3ri_Ti8QYQZPEfawvpGMs";
export const ROSTER_SHEET_ID = "1Z7hXglpOcxld0M8ibcBNTupLFJbnzNNaoc-ALsKebaU";
export const NEW_REFUND_SHEET_ID = "1T1Mg_EJLh2wbW12YiQcis_Ff0oVpf9YtboonqsuHQw4";
export const BACKUP_REFUND_SHEET_ID = "1SZBKU-QsROHrqCuUNtvWrslt2XX6JqaAZDJyX3c7sVI";
export const PAYSLIP_DETAILS_SHEET_ID = "17Sh2wRIF0ZUdmaKsaCaQUL0AtwFwWhi-MaSCPaKqU80";
export const PRIMARY_ADMIN_EMAIL = "yenesome.samuel@agmarketingflorida.com";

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

// In-memory cache for GET requests to mitigate Google Sheets API 429 quota limits.
const googleApiCache = new Map<string, { data: any; expiry: number }>();
const CACHE_TTL_MS = 6000; // Cache GET reads for 6 seconds

async function callGoogleAPI(endpoint: string, options: RequestInit, token: string): Promise<any> {
  if (!token || token.trim() === "" || token === "null" || token === "undefined") {
    throw new Error("Google authentication token is missing. Please sign in with Google.");
  }
  let targetUrl = endpoint;
  let fetchOptions = { ...options };

  // Since Gmail API blocks CORS requests from standard browsers, we proxy all Google Gmail API requests through our NodeJS server backend.
  if (endpoint.includes("gmail.googleapis.com")) {
    targetUrl = "/api/gmail-proxy";
    
    // We decode and bundle the request parameters safely into a JSON body payload
    const bodyObj = options.body ? JSON.parse(options.body as string) : undefined;
    
    fetchOptions = {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify({
        endpoint: endpoint,
        method: options.method || "POST",
        body: bodyObj
      })
    };
  } else {
    fetchOptions.headers = {
      ...options.headers,
      Authorization: `Bearer ${token}`
    };
  }

  const method = (options.method || "GET").toUpperCase();
  const isGet = method === "GET";
  const cacheKey = `${token}_${targetUrl}`;

  // Invalidate cache on any mutation (POST, PUT, DELETE, etc.)
  if (!isGet) {
    googleApiCache.clear();
  } else {
    const cached = googleApiCache.get(cacheKey);
    if (cached && cached.expiry > Date.now()) {
      return cached.data;
    }
  }

  let lastError: any = null;
  const maxRetries = 4;
  const initialDelay = 1000;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await fetch(targetUrl, fetchOptions);

      if (response.status === 429) {
        if (attempt === maxRetries) {
          throw new Error(`Google API Error (429): Quota exceeded. Max retries reached.`);
        }
        const backoffDelay = initialDelay * Math.pow(2, attempt) + Math.random() * 500;
        console.warn(`Google Sheets API 429 Rate Limited. Retrying attempt ${attempt + 1}/${maxRetries} after ${Math.round(backoffDelay)}ms...`);
        await new Promise(resolve => setTimeout(resolve, backoffDelay));
        continue;
      }

      if (!response.ok) {
        const errorBody = await response.text();
        if (response.status === 401) {
          if (typeof window !== "undefined") {
            const hadToken = Boolean(localStorage.getItem("google_oauth_token"));
            try {
              localStorage.removeItem("google_oauth_token");
            } catch (_) {}
            if (hadToken) {
              window.dispatchEvent(new CustomEvent("google_session_expired", { detail: errorBody }));
            }
          }
        }
        throw new Error(`Google API Error (${response.status}): ${errorBody}`);
      }

      if (response.status === 204) return null; // No Content
      const data = await response.json();

      if (isGet) {
        googleApiCache.set(cacheKey, {
          data,
          expiry: Date.now() + CACHE_TTL_MS
        });
      }

      return data;
    } catch (error: any) {
      lastError = error;
      const is429 = error?.message?.includes("429") || false;
      if (attempt === maxRetries || !is429) {
        throw error;
      }
      const backoffDelay = initialDelay * Math.pow(2, attempt) + Math.random() * 500;
      await new Promise(resolve => setTimeout(resolve, backoffDelay));
    }
  }

  throw lastError || new Error("Failed to call Google API after retries");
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
    const errMsg = String(err?.message || err);
    if (errMsg.includes("401") || errMsg.includes("UNAUTHENTICATED") || errMsg.includes("token")) {
      return;
    }
    // If Range Not Found or parse error, try inserting the sheet and writing headers
    if (errMsg.includes("400") || errMsg.includes("404") || errMsg.includes("NOT_FOUND")) {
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
  if (!token || token.trim() === "" || token === "null" || token === "undefined") {
    return null;
  }
  try {
    const data = await callGoogleAPI(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}`,
      { method: "GET" },
      token
    );
    return data?.values || [];
  } catch (error: any) {
    const errMsg = String(error?.message || error);
    const isAuthErr =
      errMsg.includes("401") ||
      errMsg.includes("UNAUTHENTICATED") ||
      errMsg.includes("invalid authentication credentials") ||
      errMsg.includes("token");
    if (isAuthErr) {
      console.warn(`[Google Sheets API] Token expired or unauthenticated while fetching range ${range}.`);
    } else {
      console.warn(`[Google Sheets API] Failed to fetch sheet values for ${range}:`, error?.message || error);
    }
    return null;
  }
}

// === SHEETS MECHANICS FROM code.gs ===

/**
 * Returns Name & Email pairings from the REPS tab or database.
 */
export async function checkUserActiveState(email: string, token: string): Promise<boolean> {
  const normEmail = email.toLowerCase().trim();
  try {
    await ensureSheetAndHeaders(
      REFUND_ESCALATION_SHEET_ID,
      "REPS_USERS",
      ["Name", "Email", "PasswordHash", "IsActive", "CreatedAt", "LastLogin", "PersonalEmail"],
      token
    );
    const data = await getSheetValues(REFUND_ESCALATION_SHEET_ID, "REPS_USERS!A1:G500", token);
    if (!data || data.length < 1) return true;

    const headers = (data[0] || []).map((h: any) => String(h || "").trim().toLowerCase());
    const emailIdx = headers.indexOf("email");
    const personalEmailIdx = headers.indexOf("personalemail");
    const isActiveIdx = headers.indexOf("isactive");

    for (let i = 1; i < data.length; i++) {
      const row = data[i];
      if (!row) continue;
      
      const corpEmail = row[emailIdx !== -1 ? emailIdx : 1] ? String(row[emailIdx !== -1 ? emailIdx : 1]).toLowerCase().trim() : "";
      const personalEmail = row[personalEmailIdx !== -1 ? personalEmailIdx : 6] ? String(row[personalEmailIdx !== -1 ? personalEmailIdx : 6]).toLowerCase().trim() : "";
      
      if ((corpEmail && corpEmail === normEmail) || (personalEmail && personalEmail === normEmail)) {
        const activeCell = row[isActiveIdx !== -1 ? isActiveIdx : 3];
        const isActive = activeCell !== undefined && activeCell !== null && String(activeCell).trim().toUpperCase() === "FALSE" ? false : true;
        return isActive;
      }
    }
  } catch (error) {
    console.error("Error checking user active state:", error);
  }
  return true;
}

export async function getRepsList(token: string): Promise<{ name: string; email: string; personalEmail?: string; corporateEmail?: string }[]> {
  const reps: { name: string; email: string; personalEmail?: string; corporateEmail?: string }[] = [];
  const nameSet = new Set<string>();

  // 1. Fetch from "Rep List" tab in REFUND_ESCALATION_SHEET_ID (1BMrFqjehyon1-mDZe5hFZHSXdK6qnlRzkGu8Ecvr3pI)
  // Column A (0): Rep Name | Column B (1): Supervisor | Column C (2): Personal Email | Column D (3): Corporate Email
  try {
    const data = await getSheetValues(REFUND_ESCALATION_SHEET_ID, "Rep List!A1:L500", token);
    if (data && data.length > 1) {
      const headers = data[0].map((h: any) => String(h || "").trim().toLowerCase());
      const nameIdx = headers.indexOf("rep name") !== -1 ? headers.indexOf("rep name") : 0;
      
      // Column C (index 2) is Personal Email
      let emailIdx = headers.findIndex((h: string, idx: number) => idx === 2 || h.includes("personal") || (h.includes("email") && !h.includes("corporate")));
      if (emailIdx === -1) emailIdx = 2;

      let corpEmailIdx = headers.findIndex((h: string, idx: number) => idx === 3 || h.includes("corporate"));
      if (corpEmailIdx === -1) corpEmailIdx = 3;

      for (let i = 1; i < data.length; i++) {
        const name = String(data[i][nameIdx] || "").trim();
        const personalEmail = String(data[i][emailIdx] || "").trim();
        const corporateEmail = String(data[i][corpEmailIdx] || "").trim();
        if (name && !nameSet.has(name.toLowerCase())) {
          nameSet.add(name.toLowerCase());
          reps.push({ 
            name, 
            email: personalEmail || corporateEmail,
            personalEmail,
            corporateEmail
          });
        }
      }
    }
  } catch (err) {
    console.warn("Could not fetch Rep List tab from escalation sheet:", err);
  }

  // 2. Also fetch from REPS_LIST_SHEET_ID ("REPS!A1:B100") if present
  try {
    const values = await getSheetValues(REPS_LIST_SHEET_ID, "REPS!A1:B100", token);
    if (values && values.length > 1) {
      for (let i = 1; i < values.length; i++) {
        const name = String(values[i][0] || "").trim();
        const email = String(values[i][1] || "").trim();
        if (name && !nameSet.has(name.toLowerCase())) {
          nameSet.add(name.toLowerCase());
          reps.push({ name, email });
        }
      }
    }
  } catch (err) {
    console.warn("Could not fetch REPS list:", err);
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
    ["Name", "Email", "PasswordHash", "IsActive", "CreatedAt", "LastLogin", "PersonalEmail"],
    token
  );

  // 3. Look up user configuration
  const usersData = await getSheetValues(REFUND_ESCALATION_SHEET_ID, "REPS_USERS!A1:G200", token);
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
    // Write fresh row [Name, Email, PasswordHash, IsActive, CreatedAt, LastLogin, PersonalEmail]
    await appendSheetRow(REFUND_ESCALATION_SHEET_ID, "REPS_USERS", [repName, repEmail, hashed, "TRUE", timestamp, "", ""], token);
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
  const hardcoded: { name: string; email: string; password?: string; signature?: string }[] = [
    { name: "Carlos Garcia", email: "carlos@agmarketingflorida.com", password: "agm360", signature: "" },
    { name: "Gabriela Sequeira", email: "gabriela.sequeira@agmarketingflorida.com", password: "agm360", signature: "" },
    { name: "Jennifer Norris", email: "jen@agmarketingflorida.com", password: "agm360", signature: "" },
    { name: "Luis Centeno", email: "lcenteno@agmarketingflorida.com", password: "agm360", signature: "" },
    { name: "Maria Cano", email: "mcano@agmarketingflorida.com", password: "agm360", signature: "" },
    { name: "Mari Lacayo", email: "mari.lacayo@agmarketingflorida.com", password: "agm360", signature: "" },
    { name: "Sergio Larios", email: "slarios@agmarketingflorida.com", password: "agm360", signature: "" },
    { name: "Yenesome Samuel", email: "yenesome.samuel@agmarketingflorida.com", password: "agm360", signature: "" }
  ];

  try {
    await ensureSheetAndHeaders(
      REFUND_ESCALATION_SHEET_ID,
      "SUPERVISORS",
      ["Name", "Email", "Password", "Signature"],
      token
    );

    let data = await getSheetValues(REFUND_ESCALATION_SHEET_ID, "SUPERVISORS!A1:D100", token);
    
    // Seed the sheet if it's empty
    if (!data || data.length < 2) {
      const rows = hardcoded.map(h => [h.name, h.email, h.password || "agm360", h.signature || ""]);
      await updateSheetRange(REFUND_ESCALATION_SHEET_ID, `SUPERVISORS!A2:D${rows.length + 1}`, rows, token);
      // Fetch again to have correct indices
      data = await getSheetValues(REFUND_ESCALATION_SHEET_ID, "SUPERVISORS!A1:D100", token);
    }

    const supervisors: { name: string; email: string; signature?: string }[] = [];
    if (data && data.length > 1) {
      for (let i = 1; i < data.length; i++) {
        const rowName = data[i][0] ? String(data[i][0]).trim() : "";
        const rowEmail = data[i][1] ? String(data[i][1]).trim().toLowerCase() : "";
        const rowSignature = data[i][3] ? String(data[i][3]).trim() : "";

        if (rowName && rowEmail) {
          supervisors.push({
            name: rowName,
            email: rowEmail,
            signature: rowSignature
          });
        }
      }
    }
    return supervisors;
  } catch (err) {
    console.warn("Failed to retrieve supervisors sheet, using static whitelist fallback", err);
    return hardcoded.map(h => ({ name: h.name, email: h.email, signature: h.signature }));
  }
}

export interface SupervisorDetailed {
  name: string;
  email: string;
  password?: string;
  signature?: string;
  signatureImage?: string;
  canAccessPayslip?: boolean;
  isQCSupervisor?: boolean;
}

export async function getSupervisorsDetailed(token: string): Promise<SupervisorDetailed[]> {
  try {
    await ensureSheetAndHeaders(
      REFUND_ESCALATION_SHEET_ID,
      "SUPERVISORS",
      ["Name", "Email", "Password", "Signature", "SignatureImage", "CanAccessPayslip", "IsQCSupervisor"],
      token
    );

    const data = await getSheetValues(REFUND_ESCALATION_SHEET_ID, "SUPERVISORS!A1:G100", token);
    const defaultAllowed = [
      "mcano@agmarketingflorida.com",
      "diego@agmarketingflorida.com",
      "yenesome.samuel@agmarketingflorida.com"
    ];

    if (!data || data.length < 2) {
      // Return hardcoded standard list with initial password state and default payslip access
      const defaultList: SupervisorDetailed[] = [
        { name: "Carlos Garcia", email: "carlos@agmarketingflorida.com", password: "agm360", signature: "", canAccessPayslip: false, isQCSupervisor: false },
        { name: "Diego Abud", email: "diego@agmarketingflorida.com", password: "agm360", signature: "", canAccessPayslip: true, isQCSupervisor: true },
        { name: "Gabriela Sequeira", email: "gabriela.sequeira@agmarketingflorida.com", password: "agm360", signature: "", canAccessPayslip: false, isQCSupervisor: false },
        { name: "Jennifer Norris", email: "jen@agmarketingflorida.com", password: "agm360", signature: "", canAccessPayslip: false, isQCSupervisor: false },
        { name: "Luis Centeno", email: "lcenteno@agmarketingflorida.com", password: "agm360", signature: "", canAccessPayslip: false, isQCSupervisor: false },
        { name: "Maria Cano", email: "mcano@agmarketingflorida.com", password: "agm360", signature: "", canAccessPayslip: true, isQCSupervisor: true },
        { name: "Mari Lacayo", email: "mari.lacayo@agmarketingflorida.com", password: "agm360", signature: "", canAccessPayslip: false, isQCSupervisor: false },
        { name: "Sergio Larios", email: "slarios@agmarketingflorida.com", password: "agm360", signature: "", canAccessPayslip: false, isQCSupervisor: false },
        { name: "Yenesome Samuel", email: "yenesome.samuel@agmarketingflorida.com", password: "agm360", signature: "", canAccessPayslip: true, isQCSupervisor: true }
      ];
      localStorage.setItem("agm_supervisors_detailed", JSON.stringify(defaultList));
      localStorage.setItem("agm_payslip_access_list", JSON.stringify(defaultAllowed));
      return defaultList;
    }

    const supervisors: SupervisorDetailed[] = [];
    for (let i = 1; i < data.length; i++) {
      const rowName = data[i][0] ? String(data[i][0]).trim() : "";
      const rowEmail = data[i][1] ? String(data[i][1]).trim().toLowerCase() : "";
      const rowPassword = data[i][2] ? String(data[i][2]).trim() : "agm360";
      const rowSignature = data[i][3] ? String(data[i][3]).trim() : "";
      const rowSignatureImage = data[i][4] ? String(data[i][4]).trim() : "";
      const rawPayslipFlag = data[i][5] !== undefined && data[i][5] !== null ? String(data[i][5]).trim().toLowerCase() : "";
      const rawQcFlag = data[i][6] !== undefined && data[i][6] !== null ? String(data[i][6]).trim().toLowerCase() : "";

      let canAccessPayslip = false;
      if (rawPayslipFlag === "true" || rawPayslipFlag === "1" || rawPayslipFlag === "yes") {
        canAccessPayslip = true;
      } else if (rawPayslipFlag === "false" || rawPayslipFlag === "0" || rawPayslipFlag === "no") {
        canAccessPayslip = false;
      } else {
        canAccessPayslip = defaultAllowed.includes(rowEmail);
      }

      let isQCSupervisor = false;
      if (rawQcFlag === "true" || rawQcFlag === "1" || rawQcFlag === "yes") {
        isQCSupervisor = true;
      } else if (rawQcFlag === "false" || rawQcFlag === "0" || rawQcFlag === "no") {
        isQCSupervisor = false;
      } else {
        isQCSupervisor = (rowEmail === "yenesome.samuel@agmarketingflorida.com" || rowEmail === "mcano@agmarketingflorida.com" || rowEmail === "diego@agmarketingflorida.com");
      }

      if (rowName && rowEmail) {
        supervisors.push({
          name: rowName,
          email: rowEmail,
          password: rowPassword,
          signature: rowSignature,
          signatureImage: rowSignatureImage,
          canAccessPayslip,
          isQCSupervisor
        });
      }
    }

    localStorage.setItem("agm_supervisors_detailed", JSON.stringify(supervisors));
    const allowedList = supervisors.filter(s => s.canAccessPayslip).map(s => s.email.toLowerCase());
    localStorage.setItem("agm_payslip_access_list", JSON.stringify(Array.from(new Set([PRIMARY_ADMIN_EMAIL.toLowerCase(), ...allowedList]))));

    return supervisors;
  } catch (err: any) {
    console.error("Failed to load supervisors detailed: ", err);
    try {
      const cached = localStorage.getItem("agm_supervisors_detailed");
      if (cached) {
        return JSON.parse(cached);
      }
    } catch (_) {}
    throw err;
  }
}

export async function saveSupervisorsList(
  list: SupervisorDetailed[],
  token: string
): Promise<void> {
  // Always update local storage first so immediate UI updates & permissions apply instantly
  localStorage.setItem("agm_supervisors_detailed", JSON.stringify(list));
  const allowedList = list.filter(s => s.canAccessPayslip).map(s => s.email.toLowerCase());
  localStorage.setItem("agm_payslip_access_list", JSON.stringify(Array.from(new Set([PRIMARY_ADMIN_EMAIL.toLowerCase(), ...allowedList]))));

  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("agm_permissions_updated"));
  }

  try {
    await ensureSheetAndHeaders(
      REFUND_ESCALATION_SHEET_ID,
      "SUPERVISORS",
      ["Name", "Email", "Password", "Signature", "SignatureImage", "CanAccessPayslip", "IsQCSupervisor"],
      token
    );

    const blankRows = Array.from({ length: 110 }, () => ["", "", "", "", "", "", ""]);
    await updateSheetRange(REFUND_ESCALATION_SHEET_ID, "SUPERVISORS!A2:G111", blankRows, token);

    const rows = list.map(item => {
      let sigImg = item.signatureImage || "";
      if (sigImg.length > 45000) {
        console.warn(`Signature image for ${item.email} exceeds cell limit (${sigImg.length} chars). Truncating to 45k chars.`);
        sigImg = sigImg.slice(0, 45000);
      }
      return [
        item.name.trim(),
        item.email.toLowerCase().trim(),
        item.password ? item.password.trim() : "agm360",
        item.signature ? item.signature.trim() : "",
        sigImg,
        item.canAccessPayslip ? "true" : "false",
        item.isQCSupervisor ? "true" : "false"
      ];
    });

    if (rows.length > 0) {
      await updateSheetRange(REFUND_ESCALATION_SHEET_ID, `SUPERVISORS!A2:G${rows.length + 1}`, rows, token);
    }
  } catch (err: any) {
    console.error("Failed to sync supervisors list to Google Sheets: ", err);
    // If saving to Google Sheets failed, local state is still saved.
    // Rethrow only if not a missing sheet/permission issue so UI flow continues smoothly
    if (err?.message?.includes("Missing sheet ID") || err?.message?.includes("400") || err?.message?.includes("404")) {
      console.warn("Google Sheet sync issue, local permissions updated:", err.message);
    } else {
      throw err;
    }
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
    if (spreadsheetInfo && spreadsheetInfo.sheets && spreadsheetInfo.sheets.length > 0) {
      return spreadsheetInfo.sheets.map((s: any) => s.properties.title);
    }
  } catch (err) {
    console.error(`Failed to get spreadsheet tabs for ${spreadsheetId}:`, err);
  }

  // If primary refund sheet tab fetching fails, automatically fall back to backup refund sheet
  if (spreadsheetId === NEW_REFUND_SHEET_ID) {
    console.warn("Primary refund sheet failed to return tabs, trying backup refund sheet...");
    try {
      const backupInfo = await callGoogleAPI(
        `https://sheets.googleapis.com/v4/spreadsheets/${BACKUP_REFUND_SHEET_ID}`,
        { method: "GET" },
        token
      );
      if (backupInfo && backupInfo.sheets && backupInfo.sheets.length > 0) {
        return backupInfo.sheets.map((s: any) => s.properties.title);
      }
    } catch (backupErr) {
      console.error("Failed to get spreadsheet tabs for backup refund sheet as well:", backupErr);
    }
  }

  return [];
}

// === UNIFIED REFUND STATUS FINDER ===

export interface RefundSearchResponse {
  ok: boolean;
  message?: string;
  results?: any[];
  count?: number;
  fallbackMessage?: string;
  diagnostics?: any;
}

async function executeRefundSearchOnSheet(
  targetSheetId: string,
  orderNumber: string,
  name: string,
  token: string,
  targetSheetName?: string
): Promise<RefundSearchResponse> {
  let sheetName = "Sent Refund";
  let titles: string[] = [];
  
  try {
    // Dynamically retrieve spreadsheet info to find matching sheets
    const spreadsheetInfo = await callGoogleAPI(
      `https://sheets.googleapis.com/v4/spreadsheets/${targetSheetId}`,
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
  const defaultCol = {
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
    console.log(`Querying Sheet Tab '${tab}' in spreadsheet: ${targetSheetId}`);
    let values: any[] = [];
    let isSampled = false;
    let headerRowIndex = 0;
    let col = { ...defaultCol };
    let header: string[] = [];

    try {
      // 1. Fetch only the first 15 rows of columns A to AZ to detect schemas and map columns rapidly
      const sample = await getSheetValues(targetSheetId, `${tab}!A1:AZ15`, token);
      if (sample && sample.length > 0) {
        // Detect header row index from the sample
        let maxHeaderScore = -1;

        for (let i = 0; i < Math.min(sample.length, 15); i++) {
          const row = sample[i];
          if (!row || row.length === 0) continue;

          let score = 0;
          for (const cell of row) {
            if (!cell) continue;
            const cellVal = String(cell).trim().toLowerCase();

            // 1. Order Number Key Matching
            if (
              ["order#", "order #", "order number", "order number #", "order id", "order_id", "orderid"].includes(cellVal) ||
              (cellVal.includes("order") && !cellVal.includes("type") && !cellVal.includes("class") && !cellVal.includes("amount") && !cellVal.includes("status") && !cellVal.includes("date"))
            ) {
              score += 15;
            }
            // 2. Client Profile Name Key Matching
            else if (
              ["client profile", "customer name", "client", "customer", "customer_name"].includes(cellVal) ||
              (cellVal.includes("name") && !cellVal.includes("class") && !cellVal.includes("type") && !cellVal.includes("status") && !cellVal.includes("date") && !cellVal.includes("amount") && !cellVal.includes("order"))
            ) {
              score += 15;
            }
            // 3. Refund Class/Type Key Matching
            else if (
              ["refund class", "refund type", "refund class (col z)", "class", "type", "refund category", "refund_class"].includes(cellVal) ||
              (cellVal.includes("refund") && (cellVal.includes("class") || cellVal.includes("type") || cellVal.includes("category")))
            ) {
              score += 10;
            }
            // 4. Amount Refunded Key Matching
            else if (
              ["amount refunded", "amount refunded (col ab)", "refunded amount", "amount", "refund amount"].includes(cellVal) ||
              (cellVal.includes("amount") && !cellVal.includes("date") && !cellVal.includes("status"))
            ) {
              score += 10;
            }
            // 5. Stage Status Key Matching
            else if (
              ["stage status", "stage", "status", "refund status", "stage status (col ac)"].includes(cellVal) ||
              (cellVal.includes("status") && !cellVal.includes("date") && !cellVal.includes("amount"))
            ) {
              score += 10;
            }
            // 6. Request Date Key Matching
            else if (
              ["requested date", "request date", "date requested", "requested", "request date (col ad)"].includes(cellVal) ||
              ((cellVal.includes("request") || cellVal.includes("requested")) && cellVal.includes("date"))
            ) {
              score += 10;
            }
            // 7. Sent Date Key Matching
            else if (
              ["sent date", "date sent", "sent", "date processed", "sent date (col ae)"].includes(cellVal) ||
              ((cellVal.includes("sent") || cellVal.includes("process")) && cellVal.includes("date"))
            ) {
              score += 10;
            }
            // 8. ETA Key Matching
            else if (
              ["eta", "eta date", "estimated", "estimated arrival", "eta date (col ah)"].includes(cellVal) ||
              cellVal.includes("eta") || cellVal.includes("estimated")
            ) {
              score += 5;
            }
            // 9. Comment/Notes Key Matching
            else if (
              ["comments", "comment", "notes", "description", "comments (col q)", "comments/alternative numbers"].includes(cellVal) ||
              cellVal.includes("comment") || cellVal.includes("note")
            ) {
              score += 5;
            }
          }

          if (score > maxHeaderScore && score >= 20) {
            maxHeaderScore = score;
            headerRowIndex = i;
          }
        }

        if (maxHeaderScore === -1) {
          for (let i = 0; i < Math.min(sample.length, 5); i++) {
            if (sample[i] && sample[i].some(v => String(v).trim().length > 0)) {
              headerRowIndex = i;
              break;
            }
          }
        }

        header = (sample[headerRowIndex] || []).map(h => String(h).trim().toLowerCase());

        for (let j = 0; j < header.length; j++) {
          const cellVal = header[j];
          if (!cellVal) continue;
          if (
            ["order#", "order #", "order number", "order number #", "order id", "order_id", "orderid"].includes(cellVal) ||
            (cellVal.includes("order") && !cellVal.includes("type") && !cellVal.includes("class") && !cellVal.includes("amount") && !cellVal.includes("status") && !cellVal.includes("date") && !cellVal.includes("alternative"))
          ) {
            col.order = j;
          } else if (
            ["client profile", "customer name", "client", "customer"].includes(cellVal) ||
            (cellVal.includes("name") && !cellVal.includes("class") && !cellVal.includes("type") && !cellVal.includes("status") && !cellVal.includes("date") && !cellVal.includes("amount"))
          ) {
            col.name = j;
          } else if (
            ["refund class", "refund type", "refund class (col z)", "class", "type", "refund category", "refund_class"].includes(cellVal) ||
            (cellVal.includes("refund") && (cellVal.includes("class") || cellVal.includes("type") || cellVal.includes("category")))
          ) {
            col.refundType = j;
          } else if (
            ["amount refunded", "amount refunded (col ab)", "refunded amount", "amount", "refund amount"].includes(cellVal) ||
            (cellVal.includes("amount") && !cellVal.includes("date") && !cellVal.includes("status") && !cellVal.includes("order") && !cellVal.includes("name") && !cellVal.includes("type") && !cellVal.includes("class"))
          ) {
            col.amount = j;
          } else if (
            ["stage status", "stage", "status", "refund status", "stage status (col ac)"].includes(cellVal) ||
            (cellVal.includes("status") && !cellVal.includes("date"))
          ) {
            col.status = j;
          } else if (
            ["requested date", "request date", "date requested", "requested", "request date (col ad)"].includes(cellVal) ||
            (((cellVal.includes("request") || cellVal.includes("requested")) && cellVal.includes("date")) && !cellVal.includes("sent"))
          ) {
            col.requestedDate = j;
          } else if (
            ["sent date", "date sent", "sent", "date processed", "sent date (col ae)"].includes(cellVal) ||
            (((cellVal.includes("sent") || cellVal.includes("process")) && cellVal.includes("date")) && !cellVal.includes("request"))
          ) {
            col.sentDate = j;
          } else if (
            ["eta", "eta date", "estimated", "estimated arrival", "eta date (col ah)"].includes(cellVal) ||
            cellVal.includes("eta") || cellVal.includes("estimated")
          ) {
            col.eta = j;
          } else if (
            ["comments", "comment", "notes", "description", "comments (col q)", "comments/alternative numbers"].includes(cellVal) ||
            cellVal.includes("comment") || cellVal.includes("note")
          ) {
            col.comment = j;
          }
        }

        // Determine max required column index to build a highly tight bounding range
        const maxMappedColIndex = Math.max(
          col.name,
          col.order,
          col.refundType,
          col.amount,
          col.status,
          col.requestedDate,
          col.sentDate,
          col.eta,
          col.comment,
          35 // absolute fallback of AJ (index 35)
        );

        // Convert index to column letter (A to ZZ)
        const getColumnLetterLocal = (colIndex: number): string => {
          let temp = colIndex;
          let letter = "";
          while (temp >= 0) {
            letter = String.fromCharCode((temp % 26) + 65) + letter;
            temp = Math.floor(temp / 26) - 1;
          }
          return letter;
        };

        const targetLetter = getColumnLetterLocal(maxMappedColIndex);
        console.log(`Dynamic Column Mapping complete! Maximum column needed: ${targetLetter} (Index ${maxMappedColIndex}). Requesting range: A:${targetLetter}`);

        // Fetch just columns A to targetLetter! This saves massive memory & bandwidth on large sheets, perfectly scale support 100,500+ rows
        const responseData = await getSheetValues(targetSheetId, `${tab}!A:${targetLetter}`, token);
        if (responseData) {
          values = responseData;
          isSampled = true;
        }
      }
    } catch (sampleErr) {
      console.warn("Failed dynamic sampling fetch, falling back to full sheet fetch:", sampleErr);
    }

    if (!isSampled) {
      try {
        // Fallback to traditional full block fetch if dynamic sample fails (e.g. Empty sheet tabs)
        values = await getSheetValues(targetSheetId, `${tab}!A:AZ`, token) || [];
      } catch (e) {
        console.warn(`Failed to retrieve values for fallback tab '${tab}'`, e);
        return { matches: [], headerRowIndex: 0, header: [], valuesCount: 0, valuesRaw: [], col: defaultCol };
      }
    }

    if (!values || values.length < 1) {
      return { matches: [], headerRowIndex: 0, header: [], valuesCount: 0, valuesRaw: [], col: defaultCol };
    }

    // If we fell back to the full sheet range, run full range headers mapping
    if (!isSampled) {
      let maxHeaderScore = -1;
      for (let i = 0; i < Math.min(values.length, 15); i++) {
        const row = values[i];
        if (!row || row.length === 0) continue;

        let score = 0;
        for (const cell of row) {
          if (!cell) continue;
          const cellVal = String(cell).trim().toLowerCase();

          if (
            ["order#", "order #", "order number", "order number #", "order id", "order_id", "orderid"].includes(cellVal) ||
            (cellVal.includes("order") && !cellVal.includes("type") && !cellVal.includes("class") && !cellVal.includes("amount") && !cellVal.includes("status") && !cellVal.includes("date"))
          ) {
            score += 15;
          }
          else if (
            ["client profile", "customer name", "client", "customer", "customer_name"].includes(cellVal) ||
            (cellVal.includes("name") && !cellVal.includes("class") && !cellVal.includes("type") && !cellVal.includes("status") && !cellVal.includes("date") && !cellVal.includes("amount") && !cellVal.includes("order"))
          ) {
            score += 15;
          }
          else if (
            ["refund class", "refund type", "refund class (col z)", "class", "type", "refund category", "refund_class"].includes(cellVal) ||
            (cellVal.includes("refund") && (cellVal.includes("class") || cellVal.includes("type") || cellVal.includes("category")))
          ) {
            score += 10;
          }
          else if (
            ["amount refunded", "amount refunded (col ab)", "refunded amount", "amount", "refund amount"].includes(cellVal) ||
            (cellVal.includes("amount") && !cellVal.includes("date") && !cellVal.includes("status"))
          ) {
            score += 10;
          }
          else if (
            ["stage status", "stage", "status", "refund status", "stage status (col ac)"].includes(cellVal) ||
            (cellVal.includes("status") && !cellVal.includes("date") && !cellVal.includes("amount"))
          ) {
            score += 10;
          }
          else if (
            ["requested date", "request date", "date requested", "requested", "request date (col ad)"].includes(cellVal) ||
            ((cellVal.includes("request") || cellVal.includes("requested")) && cellVal.includes("date"))
          ) {
            score += 10;
          }
          else if (
            ["sent date", "date sent", "sent", "date processed", "sent date (col ae)"].includes(cellVal) ||
            ((cellVal.includes("sent") || cellVal.includes("process")) && cellVal.includes("date"))
          ) {
            score += 10;
          }
          else if (
            ["eta", "eta date", "estimated", "estimated arrival", "eta date (col ah)"].includes(cellVal) ||
            cellVal.includes("eta") || cellVal.includes("estimated")
          ) {
            score += 5;
          }
          else if (
            ["comments", "comment", "notes", "description", "comments (col q)", "comments/alternative numbers"].includes(cellVal) ||
            cellVal.includes("comment") || cellVal.includes("note")
          ) {
            score += 5;
          }
        }

        if (score > maxHeaderScore && score >= 20) {
          maxHeaderScore = score;
          headerRowIndex = i;
        }
      }

      if (maxHeaderScore === -1) {
        for (let i = 0; i < Math.min(values.length, 5); i++) {
          if (values[i] && values[i].some(v => String(v).trim().length > 0)) {
            headerRowIndex = i;
            break;
          }
        }
      }

      header = (values[headerRowIndex] || []).map(h => String(h).trim().toLowerCase());

      for (let j = 0; j < header.length; j++) {
        const cellVal = header[j];
        if (!cellVal) continue;
        
        if (
          ["order#", "order #", "order number", "order number #", "order id", "order_id", "orderid"].includes(cellVal) ||
          (cellVal.includes("order") && !cellVal.includes("type") && !cellVal.includes("class") && !cellVal.includes("amount") && !cellVal.includes("status") && !cellVal.includes("date") && !cellVal.includes("alternative"))
        ) {
          col.order = j;
        }
        else if (
          ["client profile", "customer name", "client", "customer"].includes(cellVal) ||
          (cellVal.includes("name") && !cellVal.includes("class") && !cellVal.includes("type") && !cellVal.includes("status") && !cellVal.includes("date") && !cellVal.includes("amount"))
        ) {
          col.name = j;
        }
        else if (
          ["refund class", "refund type", "refund class (col z)", "class", "type", "refund category", "refund_class"].includes(cellVal) ||
          (cellVal.includes("refund") && (cellVal.includes("class") || cellVal.includes("type") || cellVal.includes("category")))
        ) {
          col.refundType = j;
        }
        else if (
          ["amount refunded", "amount refunded (col ab)", "refunded amount", "amount", "refund amount"].includes(cellVal) ||
          (cellVal.includes("amount") && !cellVal.includes("date") && !cellVal.includes("status") && !cellVal.includes("order") && !cellVal.includes("name") && !cellVal.includes("type") && !cellVal.includes("class"))
        ) {
          col.amount = j;
        }
        else if (
          ["stage status", "stage", "status", "refund status", "stage status (col ac)"].includes(cellVal) ||
          (cellVal.includes("status") && !cellVal.includes("date"))
        ) {
          col.status = j;
        }
        else if (
          ["requested date", "request date", "date requested", "requested", "request date (col ad)"].includes(cellVal) ||
          (((cellVal.includes("request") || cellVal.includes("requested")) && cellVal.includes("date")) && !cellVal.includes("sent"))
        ) {
          col.requestedDate = j;
        }
        else if (
          ["sent date", "date sent", "sent", "date processed", "sent date (col ae)"].includes(cellVal) ||
          (((cellVal.includes("sent") || cellVal.includes("process")) && cellVal.includes("date")) && !cellVal.includes("request"))
        ) {
          col.sentDate = j;
        }
        else if (
          ["eta", "eta date", "estimated", "estimated arrival", "eta date (col ah)"].includes(cellVal) ||
          cellVal.includes("eta") || cellVal.includes("estimated")
        ) {
          col.eta = j;
        }
        else if (
          ["comments", "comment", "notes", "description", "comments (col q)", "comments/alternative numbers"].includes(cellVal) ||
          cellVal.includes("comment") || cellVal.includes("note")
        ) {
          col.comment = j;
        }
      }
    }
    
    console.log(`Resolved Column Mapping for Tab '${tab}':`, col);

    const tabMatches: any[] = [];

    for (let i = headerRowIndex + 1; i < values.length; i++) {
      const row = values[i];
      if (!row || row.length === 0) continue;

      // Extract values from BOTH dynamically mapped indices AND original hardcoded default indices
      const rowW_mapped = String(row[col.name] || "").trim();
      const rowW_default = String(row[defaultCol.name] || "").trim();

      const rowY_mapped = String(row[col.order] || "").trim();
      const rowY_default = String(row[defaultCol.order] || "").trim();

      const rowQ_mapped = String(row[col.comment] || "").trim();
      const rowQ_default = String(row[defaultCol.comment] || "").trim();

      // Skip actual headers or fully empty rows
      const isHeaderOrTitle = 
        ["order#", "order #", "order number", "order number #", "order id", "order_id", "orderid", "order"].includes(rowY_mapped.toLowerCase()) || 
        ["order#", "order #", "order number", "order number #", "order id", "order_id", "orderid", "order"].includes(rowY_default.toLowerCase()) ||
        ["name", "customer name", "client profile", "customer", "client"].includes(rowW_mapped.toLowerCase()) || 
        ["name", "customer name", "client profile", "customer", "client"].includes(rowW_default.toLowerCase()) || 
        (!rowW_mapped && !rowY_mapped && !rowQ_mapped && !rowW_default && !rowY_default && !rowQ_default);
      if (isHeaderOrTitle) continue;

      let orderMatched = false;
      let foundViaAlternative = false;
      let commentTextMatched = "";
      let displayOrderNumber = rowY_mapped || rowY_default;

      // 1. If searching by OrderNumber
      if (searchOrderVal) {
        const cleanSearchOrder = searchOrderVal.replace(/[^a-z0-9]/g, "");
        
        const rowYClean_mapped = rowY_mapped.replace(/\s+/g, "").toLowerCase();
        const cleanRowY_mapped = rowYClean_mapped.replace(/[^a-z0-9]/g, "");

        const rowYClean_default = rowY_default.replace(/\s+/g, "").toLowerCase();
        const cleanRowY_default = rowYClean_default.replace(/[^a-z0-9]/g, "");
        
        const checkOrderMatch = (cleanRow: string, rawRow: string) => {
          if (!cleanRow) return false;
          if (rawRow.toLowerCase() === searchOrderVal || cleanRow === cleanSearchOrder) {
            return true;
          }
          if (cleanRow.includes(cleanSearchOrder) && cleanSearchOrder.length >= 3) {
            return true;
          }
          if (cleanSearchOrder.includes(cleanRow) && cleanRow.length >= 4) {
            return true;
          }
          return false;
        };

        if (checkOrderMatch(cleanRowY_mapped, rowY_mapped)) {
          orderMatched = true;
          displayOrderNumber = rowY_mapped;
        } else if (checkOrderMatch(cleanRowY_default, rowY_default)) {
          orderMatched = true;
          displayOrderNumber = rowY_default;
        }
        
        // Comment matching (Alternative Order Fallback Engine)
        if (!orderMatched) {
          const checkCommentMatch = (rowQ: string) => {
            if (!rowQ) return false;
            const rowQClean = rowQ.toLowerCase();
            const tokens = rowQ.split(/[^a-zA-Z0-9]+/).filter(Boolean);
            for (const token of tokens) {
              const cleanToken = token.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
              if (cleanToken && cleanSearchOrder) {
                if (cleanToken === cleanSearchOrder) {
                  commentTextMatched = token;
                  return true;
                }
                else if (cleanToken.includes(cleanSearchOrder) && cleanSearchOrder.length >= 4) {
                  commentTextMatched = token;
                  return true;
                }
                else if (cleanSearchOrder.includes(cleanToken) && cleanToken.length >= 4) {
                  commentTextMatched = token;
                  return true;
                }
              }
            }
            if (cleanSearchOrder.length >= 4) {
              const cleanRowQ = rowQClean.replace(/[^a-z0-9]/g, "");
              if (cleanRowQ && cleanRowQ.includes(cleanSearchOrder)) {
                commentTextMatched = rowQ.length > 50 ? rowQ.substring(0, 50) + "..." : rowQ;
                return true;
              }
            }
            return false;
          };

          if (checkCommentMatch(rowQ_mapped)) {
            orderMatched = true;
            foundViaAlternative = true;
            displayOrderNumber = commentTextMatched;
          } else if (checkCommentMatch(rowQ_default)) {
            orderMatched = true;
            foundViaAlternative = true;
            displayOrderNumber = commentTextMatched;
          }
        }
      }

      // 2. If searching by Name
      let nameMatched = false;
      let displayName = rowW_mapped || rowW_default || "N/A";
      if (searchNameVal) {
        const checkNameMatch = (rowW: string) => {
          if (!rowW) return false;
          const rowWClean = rowW.toLowerCase().replace(/\s+/g, " ");
          const cleanRowW = rowWClean.replace(/[^a-z0-9]/g, "");
          const cleanSearchName = searchNameVal.replace(/[^a-z0-9]/g, "");
          const searchWords = searchNameVal.split(/\s+/).filter(w => w.length > 1);

          if (cleanRowW && cleanSearchName) {
            if (rowWClean.includes(searchNameVal) || cleanRowW.includes(cleanSearchName)) {
              return true;
            }
            if (cleanSearchName.includes(cleanRowW) && cleanRowW.length >= 4) {
              return true;
            }
            if (searchWords.length > 0 && searchWords.every(word => rowWClean.includes(word))) {
              return true;
            }
            const rowWords = rowWClean.split(/\s+/).filter(w => w.length > 1);
            if (rowWords.length > 0 && rowWords.some(rWord => searchNameVal.includes(rWord)) && cleanRowW.length >= 4) {
              return true;
            }
          }
          return false;
        };

        if (checkNameMatch(rowW_mapped)) {
          nameMatched = true;
          displayName = rowW_mapped;
        } else if (checkNameMatch(rowW_default)) {
          nameMatched = true;
          displayName = rowW_default;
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
        const getRowVal = (colId: number, defaultColId: number, fallbackStr: string = "") => {
          if (row[colId] !== undefined && String(row[colId]).trim() !== "") {
            return String(row[colId]).trim();
          }
          if (row[defaultColId] !== undefined && String(row[defaultColId]).trim() !== "") {
            return String(row[defaultColId]).trim();
          }
          return fallbackStr;
        };

        let amount = getRowVal(col.amount, defaultCol.amount, "");
        if (amount && !amount.startsWith("$")) {
          const rawNum = parseFloat(amount.replace(/[$,]/g, ""));
          if (!isNaN(rawNum)) {
            amount = "$" + rawNum.toFixed(2);
          } else {
            amount = "$" + amount;
          }
        }

        const refundType = getRowVal(col.refundType, defaultCol.refundType, "N/A");
        const status = getRowVal(col.status, defaultCol.status, "Pending");
        const requestedDate = getRowVal(col.requestedDate, defaultCol.requestedDate, "N/A");
        const sentDate = getRowVal(col.sentDate, defaultCol.sentDate, "N/A");
        const eta = getRowVal(col.eta, defaultCol.eta, "N/A");

        tabMatches.push({
          name: displayName || "N/A",
          orderNumber: displayOrderNumber || (rowY_mapped || rowY_default) || "N/A",
          originalOrderNumber: (rowY_mapped || rowY_default) || "N/A",
          refundType,
          amount: amount || "N/A",
          status,
          requestedDate,
          sentDate,
          eta,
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
      valuesRaw: values,
      col
    };
  }

  function filterBestMatches(matchesList: any[]) {
    if (searchOrderVal && searchNameVal && matchesList.length > 0) {
      const sorted = [...matchesList].sort((a, b) => {
        const tierVal = { perfect: 3, order_only: 2, name_only: 1, none: 0 };
        return tierVal[b.matchType as keyof typeof tierVal] - tierVal[a.matchType as keyof typeof tierVal];
      });
      return { list: sorted, msg: "" };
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
  const col = primaryResult.col || defaultCol;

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

export async function searchRefundStatus(
  orderNumber: string,
  name: string,
  token: string,
  targetSheetName?: string
): Promise<RefundSearchResponse> {
  // 1. First search on primary sheet (NEW_REFUND_SHEET_ID)
  try {
    const primaryRes = await executeRefundSearchOnSheet(
      NEW_REFUND_SHEET_ID,
      orderNumber,
      name,
      token,
      targetSheetName
    );
    if (primaryRes.ok && primaryRes.results && primaryRes.results.length > 0) {
      return primaryRes;
    }

    // 2. If primary sheet yielded no matches or failed to load, search backup sheet (BACKUP_REFUND_SHEET_ID)
    console.warn(
      "Primary refund sheet yielded no results or data issues. Trying backup refund sheet:",
      BACKUP_REFUND_SHEET_ID
    );
    const backupRes = await executeRefundSearchOnSheet(
      BACKUP_REFUND_SHEET_ID,
      orderNumber,
      name,
      token,
      targetSheetName
    );
    if (backupRes.ok && backupRes.results && backupRes.results.length > 0) {
      return {
        ...backupRes,
        fallbackMessage: primaryRes.ok 
          ? "No records found on main refund sheet; successfully located matching record(s) on backup sheet."
          : (backupRes.fallbackMessage || "Loaded results from backup refund sheet.")
      };
    }

    return primaryRes.ok ? primaryRes : backupRes;
  } catch (primaryErr) {
    console.warn("Primary refund sheet connection error. Trying backup refund sheet...", primaryErr);
    try {
      const backupRes = await executeRefundSearchOnSheet(
        BACKUP_REFUND_SHEET_ID,
        orderNumber,
        name,
        token,
        targetSheetName
      );
      if (backupRes.ok && backupRes.results && backupRes.results.length > 0) {
        return {
          ...backupRes,
          fallbackMessage: "Primary refund sheet was unavailable; retrieved results from backup refund sheet."
        };
      }
      return backupRes;
    } catch (backupErr: any) {
      return {
        ok: false,
        message: "Failed to load refund status from both primary and backup sheets."
      };
    }
  }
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
  try {
    if (!token) return { success: false, error: "Missing token" };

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
  } catch (err: any) {
    console.warn("Could not log admin action to ADMIN_LOGS sheet:", err?.message || err);
    return { success: false, error: err?.message || String(err) };
  }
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

// === CS SCHEDULE 2026 ===

export async function getScheduleCS2026Raw(token: string): Promise<any[][] | null> {
  return await getSheetValues(ROSTER_SHEET_ID, "'Schedule CS 2026'!A1:AD500", token);
}

export async function saveCSAttendanceLog(rowValues: any[], token: string): Promise<any> {
  const headers = ["Timestamp", "Report Name", "Total Scheduled", "Total Logged In", "Report Text", "Logged In Names", "Absent Names"];
  await ensureSheetAndHeaders(ROSTER_SHEET_ID, "CS Attendance Logs", headers, token);
  return await appendSheetRow(ROSTER_SHEET_ID, "CS Attendance Logs", rowValues, token);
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
 * Robustly encodes a UTF-8 string to standard Base64 regardless of character sets or length.
 */
function utf8ToBase64(str: string): string {
  try {
    return btoa(unescape(encodeURIComponent(str)));
  } catch (e) {
    const bytes = new TextEncoder().encode(str);
    let binary = "";
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
       binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }
}

/**
 * Encodes a string to RFC-4648 Base64URL safe format.
 */
function utf8ToBase64Url(str: string): string {
  return utf8ToBase64(str)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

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
  const base64UrlSafe = utf8ToBase64Url(rawMime);

  return await callGoogleAPI(
    "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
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
  const base64UrlSafe = utf8ToBase64Url(rawMime);

  return await callGoogleAPI(
    "https://gmail.googleapis.com/gmail/v1/users/me/drafts",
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
    fromName ? `From: =?utf-8?B?${utf8ToBase64(fromName)}?= <me>` : "",
    `To: ${to}`,
    cc ? `Cc: ${cc}` : "",
    `Subject: =?utf-8?B?${utf8ToBase64(subject)}?=`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/mixed; boundary="${boundaryMixed}"`
  ].filter(h => h !== "").join("\r\n");

  const mimeLines: string[] = [headers, ""];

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
    processedHtml = processedHtml.replace(/cid:signature/g, "cid:signature_emb");
  }

  const base64Html = utf8ToBase64(processedHtml);
  mimeLines.push(base64Html);

  // If there's an embedded signature image, add it in related boundary block
  if (signatureBase64) {
    let sigMime = "image/png";
    let sigExt = "png";
    if (signatureBase64.startsWith("data:")) {
      const match = signatureBase64.match(/^data:([^;]+);base64,/);
      if (match) {
        sigMime = match[1];
        sigExt = sigMime.split("/")[1] || "png";
      }
    }

    const rawData = signatureBase64.includes("base64,") ? signatureBase64.split("base64,")[1] : signatureBase64;
    mimeLines.push(`--${boundaryRelated}`);
    mimeLines.push(`Content-Type: ${sigMime}; name="signature.${sigExt}"`);
    mimeLines.push("Content-Transfer-Encoding: base64");
    mimeLines.push("Content-ID: <signature_emb>");
    mimeLines.push(`Content-Disposition: inline; filename="signature.${sigExt}"`);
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

function getColumnLetter(colIndex: number): string {
  let temp = colIndex;
  let letter = "";
  while (temp >= 0) {
    letter = String.fromCharCode((temp % 26) + 65) + letter;
    temp = Math.floor(temp / 26) - 1;
  }
  return letter;
}

async function getSheetIdByName(spreadsheetId: string, sheetName: string, token: string): Promise<number> {
  const meta = await callGoogleAPI(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets(properties(sheetId,title))`,
    { method: "GET" },
    token
  );
  if (meta && meta.sheets) {
    const s = meta.sheets.find((sh: any) => sh.properties.title.toLowerCase().trim() === sheetName.toLowerCase().trim());
    if (s) return s.properties.sheetId;
  }
  return 0; // Default fallback to first sheet
}

export async function saveSupervisorSignature(
  supervisorName: string,
  signatureBase64: string,
  token: string
): Promise<{ success: boolean; message?: string; error?: string }> {
  try {
    const data = await getSheetValues(REFUND_ESCALATION_SHEET_ID, "SUPERVISORS!A1:D100", token);
    if (!data || data.length < 2) {
      return { success: false, error: "Supervisors sheet is empty." };
    }
    const headers = data[0].map(h => String(h || "").trim().toLowerCase());
    const nameIdx = headers.indexOf("name");
    if (nameIdx === -1) {
      return { success: false, error: "Name column not found." };
    }
    let targetRow = -1;
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][nameIdx] || "").trim().toLowerCase() === supervisorName.toLowerCase()) {
        targetRow = i + 1;
        break;
      }
    }
    if (targetRow === -1) {
      return { success: false, error: "Supervisor not found." };
    }
    // Column D is Signature
    await updateSheetRange(REFUND_ESCALATION_SHEET_ID, `SUPERVISORS!D${targetRow}`, [[signatureBase64]], token);
    return { success: true, message: "Signature saved successfully" };
  } catch (err: any) {
    return { success: false, error: err.message || String(err) };
  }
}

export interface Rep {
  name: string;
  email: string;
  personalEmail: string;
  corporateEmail: string;
  username: string;
  firstName: string;
  fullName: string;
  rowIndex: number;
  month?: string;
  payslipData?: {
    basicSalary: string;
    allowances: string;
    deductions: string;
    netPay: string;
  };
}

export async function getRepsForSupervisor(supervisorName: string, token: string): Promise<{ success: boolean; reps?: Rep[]; error?: string }> {
  try {
    await ensureSheetAndHeaders(
      REFUND_ESCALATION_SHEET_ID,
      "REPS_USERS",
      ["Name", "Email", "PasswordHash", "IsActive", "CreatedAt", "LastLogin", "PersonalEmail"],
      token
    );

    const data = await getSheetValues(REFUND_ESCALATION_SHEET_ID, "REPS_USERS!A1:G500", token);
    if (!data || data.length < 2) {
      return { success: true, reps: [] };
    }

    const reps: Rep[] = [];
    for (let i = 1; i < data.length; i++) {
      const row = data[i];
      if (!row || row.length === 0 || !row[0]) continue;

      const repName = String(row[0]).trim();
      const corpEmail = String(row[1] || "").trim();
      const isActive = String(row[3] || "TRUE").trim().toUpperCase() !== "FALSE";
      const personalEmail = String(row[6] || "").trim();
      const username = corpEmail ? corpEmail.split("@")[0] : repName.toLowerCase().replace(/\s+/g, "");

      if (isActive) {
        const rep: Rep = {
          name: repName,
          email: personalEmail || corpEmail,
          personalEmail: personalEmail || corpEmail,
          corporateEmail: corpEmail,
          username,
          firstName: repName.split(" ")[0],
          fullName: repName,
          rowIndex: i + 1
        };
        reps.push(rep);
      }
    }

    return { success: true, reps };
  } catch (err: any) {
    return { success: false, error: err.message || String(err) };
  }
}

function formatCurrency(value: any): string {
  if (value === undefined || value === null) return "$0.00";
  const num = parseFloat(String(value).replace(/[^0-9.-]/g, ""));
  if (isNaN(num)) return "$0.00";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD"
  }).format(num);
}

export async function addNewRep(
  repName: string,
  repEmail: string,
  supervisorName: string,
  repCorporateEmail: string,
  repUsername: string,
  token: string
): Promise<{ success: boolean; message?: string; error?: string }> {
  try {
    await ensureSheetAndHeaders(
      REFUND_ESCALATION_SHEET_ID,
      "Rep List",
      ["Rep Name", "Supervisor", "Email", "Corporate Email", "Username", "Date Added"],
      token
    );

    // Read headers to align and add missing ones
    let data = await getSheetValues(REFUND_ESCALATION_SHEET_ID, "Rep List!A1:L500", token);
    if (!data) data = [];

    const headers = data[0].map(h => String(h || "").trim().toLowerCase());
    
    // Check if rep already exists
    const nameIdx = headers.indexOf("rep name");
    if (nameIdx !== -1) {
      for (let i = 1; i < data.length; i++) {
        if (data[i][nameIdx] && String(data[i][nameIdx]).trim().toLowerCase() === repName.trim().toLowerCase()) {
          return { success: false, error: "Rep already exists" };
        }
      }
    }

    const newRow: any[] = [];
    headers.forEach((h) => {
      if (h === "rep name") newRow.push(repName.trim());
      else if (h === "supervisor") newRow.push(supervisorName.trim());
      else if (h === "email") newRow.push(repEmail ? repEmail.trim() : "");
      else if (h === "corporate email") newRow.push(repCorporateEmail ? repCorporateEmail.trim() : "");
      else if (h === "username") newRow.push(repUsername ? repUsername.trim() : "");
      else if (h === "date added") newRow.push(new Date().toDateString());
      else newRow.push("");
    });

    await appendSheetRow(REFUND_ESCALATION_SHEET_ID, "Rep List", newRow, token);
    return { success: true, message: "Rep added successfully" };
  } catch (err: any) {
    return { success: false, error: err.message || String(err) };
  }
}

export async function editRep(
  oldName: string,
  newName: string,
  newEmail: string,
  supervisorName: string,
  newCorporateEmail: string,
  newUsername: string,
  token: string
): Promise<{ success: boolean; message?: string; error?: string }> {
  try {
    const data = await getSheetValues(REFUND_ESCALATION_SHEET_ID, "Rep List!A1:L500", token);
    if (!data || data.length < 2) {
      return { success: false, error: "Rep List is empty." };
    }

    const headers = data[0].map(h => String(h || "").trim().toLowerCase());
    const nameIdx = headers.indexOf("rep name");
    const emailIdx = headers.indexOf("email");
    const supIdx = headers.indexOf("supervisor");
    const corporateEmailIdx = headers.indexOf("corporate email");
    const usernameIdx = headers.indexOf("username");

    if (nameIdx === -1) {
      return { success: false, error: "Rep Name column not found" };
    }

    let targetRow = -1;
    for (let i = 1; i < data.length; i++) {
      const rowName = String(data[i][nameIdx] || "").trim().toLowerCase();
      const rowSup = (supIdx !== -1) ? String(data[i][supIdx] || "").trim().toLowerCase() : "";
      if (rowName === oldName.trim().toLowerCase() && rowSup === supervisorName.trim().toLowerCase()) {
        targetRow = i + 1;
        break;
      }
    }

    if (targetRow === -1) {
      return { success: false, error: "Rep not found or does not belong to this supervisor" };
    }

    // If name changed, make sure new name doesn't collide
    if (newName.trim().toLowerCase() !== oldName.trim().toLowerCase()) {
      for (let i = 1; i < data.length; i++) {
        const existingName = String(data[i][nameIdx] || "").trim().toLowerCase();
        if (existingName === newName.trim().toLowerCase()) {
          return { success: false, error: "A rep with this name already exists" };
        }
      }
    }

    // Now write the new values
    if (nameIdx !== -1) {
      await updateSheetRange(REFUND_ESCALATION_SHEET_ID, `Rep List!${getColumnLetter(nameIdx)}${targetRow}`, [[newName.trim()]], token);
    }
    if (emailIdx !== -1 && newEmail !== undefined) {
      await updateSheetRange(REFUND_ESCALATION_SHEET_ID, `Rep List!${getColumnLetter(emailIdx)}${targetRow}`, [[newEmail.trim()]], token);
    }
    if (corporateEmailIdx !== -1) {
      await updateSheetRange(REFUND_ESCALATION_SHEET_ID, `Rep List!${getColumnLetter(corporateEmailIdx)}${targetRow}`, [[newCorporateEmail.trim()]], token);
    }
    if (usernameIdx !== -1) {
      await updateSheetRange(REFUND_ESCALATION_SHEET_ID, `Rep List!${getColumnLetter(usernameIdx)}${targetRow}`, [[newUsername.trim()]], token);
    }

    return { success: true, message: "Rep updated successfully" };
  } catch (err: any) {
    return { success: false, error: err.message || String(err) };
  }
}

export async function deleteRep(
  repName: string,
  supervisorName: string,
  token: string
): Promise<{ success: boolean; message?: string; error?: string }> {
  try {
    const data = await getSheetValues(REFUND_ESCALATION_SHEET_ID, "Rep List!A1:L500", token);
    if (!data || data.length < 2) {
      return { success: false, error: "Rep List is empty." };
    }

    const headers = data[0].map(h => String(h || "").trim().toLowerCase());
    const nameIdx = headers.indexOf("rep name");
    const supIdx = headers.indexOf("supervisor");

    if (nameIdx === -1) return { success: false, error: "Rep Name column not found" };

    let targetRowIndexIndex = -1;
    for (let i = 1; i < data.length; i++) {
      const rowName = String(data[i][nameIdx] || "").trim().toLowerCase();
      const rowSup = (supIdx !== -1) ? String(data[i][supIdx] || "").trim().toLowerCase() : "";
      if (rowName === repName.trim().toLowerCase() && rowSup === supervisorName.trim().toLowerCase()) {
        targetRowIndexIndex = i; // 0-based row index in values array
        break;
      }
    }

    if (targetRowIndexIndex === -1) {
      return { success: false, error: "Rep not found" };
    }

    await callGoogleAPI(
      `https://sheets.googleapis.com/v4/spreadsheets/${REFUND_ESCALATION_SHEET_ID}:batchUpdate`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requests: [{
            deleteDimension: {
              range: {
                sheetId: await getSheetIdByName(REFUND_ESCALATION_SHEET_ID, "Rep List", token),
                dimension: "ROWS",
                startIndex: targetRowIndexIndex,
                endIndex: targetRowIndexIndex + 1
              }
            }
          }]
        })
      },
      token
    );

    return { success: true, message: "Rep deleted successfully" };
  } catch (err: any) {
    return { success: false, error: err.message || String(err) };
  }
}

export interface TerminationReason {
  reason: string;
  template: string;
  order: number;
}

export async function getTerminationReasons(token: string): Promise<{ success: boolean; reasons?: TerminationReason[]; error?: string }> {
  try {
    await ensureSheetAndHeaders(
      REFUND_ESCALATION_SHEET_ID,
      "Termination Reasons",
      ["Reason", "Template Text", "Order"],
      token
    );

    const data = await getSheetValues(REFUND_ESCALATION_SHEET_ID, "Termination Reasons!A1:C100", token);
    if (!data || data.length < 2) {
      const defaultReasons = [
        ["Company violations", "This decision was made following company violations.", 1],
        ["Unprofessionalism", "This decision was made following unprofessional conduct.", 2],
        ["Job Abandonment", "This decision was made following job abandonment.", 3],
        ["Performance", "This decision was made following performance issues.", 4],
        ["Resignation", "This decision was due to your resignation letter.", 5],
        ["Fraud", "This decision was made following fraud investigation.", 6]
      ];
      await updateSheetRange(REFUND_ESCALATION_SHEET_ID, "Termination Reasons!A2:C7", defaultReasons, token);
      
      return {
        success: true,
        reasons: defaultReasons.map(r => ({
          reason: String(r[0]),
          template: String(r[1]),
          order: Number(r[2])
        }))
      };
    }

    const reasons: TerminationReason[] = [];
    for (let i = 1; i < data.length; i++) {
      if (data[i][0]) {
        reasons.push({
          reason: String(data[i][0]).trim(),
          template: data[i][1] ? String(data[i][1]).trim() : `This decision was made following ${String(data[i][0]).toLowerCase()}.`,
          order: data[i][2] ? parseInt(String(data[i][2])) : i
        });
      }
    }

    reasons.sort((a, b) => a.order - b.order);
    return { success: true, reasons };
  } catch (err: any) {
    return { success: false, error: err.message || String(err) };
  }
}

export async function addTerminationReason(reason: string, template: string, order: number, token: string): Promise<{ success: boolean; message?: string; error?: string }> {
  try {
    await ensureSheetAndHeaders(
      REFUND_ESCALATION_SHEET_ID,
      "Termination Reasons",
      ["Reason", "Template Text", "Order"],
      token
    );

    const data = await getSheetValues(REFUND_ESCALATION_SHEET_ID, "Termination Reasons!A1:C100", token);
    if (data) {
      for (let i = 1; i < data.length; i++) {
        if (data[i][0] && String(data[i][0]).trim().toLowerCase() === reason.trim().toLowerCase()) {
          return { success: false, error: "Reason already exists" };
        }
      }
    }

    const finalTemplate = template.trim() || `This decision was made following ${reason.toLowerCase()}.`;
    await appendSheetRow(REFUND_ESCALATION_SHEET_ID, "Termination Reasons", [reason.trim(), finalTemplate, order], token);
    return { success: true, message: "Reason added successfully" };
  } catch (err: any) {
    return { success: false, error: err.message || String(err) };
  }
}

export async function deleteTerminationReason(reason: string, token: string): Promise<{ success: boolean; message?: string; error?: string }> {
  try {
    const data = await getSheetValues(REFUND_ESCALATION_SHEET_ID, "Termination Reasons!A1:C100", token);
    if (!data || data.length < 2) {
      return { success: false, error: "Termination Reasons sheet is empty." };
    }

    let targetIdx = -1;
    for (let i = 1; i < data.length; i++) {
      if (data[i][0] && String(data[i][0]).trim().toLowerCase() === reason.trim().toLowerCase()) {
        targetIdx = i;
        break;
      }
    }

    if (targetIdx === -1) {
      return { success: false, error: "Reason not found" };
    }

    await callGoogleAPI(
      `https://sheets.googleapis.com/v4/spreadsheets/${REFUND_ESCALATION_SHEET_ID}:batchUpdate`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requests: [{
            deleteDimension: {
              range: {
                sheetId: await getSheetIdByName(REFUND_ESCALATION_SHEET_ID, "Termination Reasons", token),
                dimension: "ROWS",
                startIndex: targetIdx,
                endIndex: targetIdx + 1
              }
            }
          }]
        })
      },
      token
    );

    return { success: true, message: "Reason deleted successfully" };
  } catch (err: any) {
    return { success: false, error: err.message || String(err) };
  }
}

export interface CcEmail {
  email: string;
  name: string;
  isDefault: boolean;
}

export async function getCcEmails(emailType: string, token: string): Promise<{ success: boolean; emails?: CcEmail[]; error?: string }> {
  try {
    let sheetName = "";
    if (emailType === "deactivation") {
      sheetName = "Deactivation CC Emails";
    } else if (emailType === "disciplinary") {
      sheetName = "Disciplinary CC Emails";
    } else if (emailType === "termination") {
      sheetName = "Termination CC Emails";
    } else if (emailType === "coaching") {
      sheetName = "Pre Coaching Notice CC Emails";
    } else {
      sheetName = `${emailType.charAt(0).toUpperCase()}${emailType.slice(1)} CC Emails`;
    }

    await ensureSheetAndHeaders(
      REFUND_ESCALATION_SHEET_ID,
      sheetName,
      ["Email", "Name", "Is Default"],
      token
    );

    const data = await getSheetValues(REFUND_ESCALATION_SHEET_ID, `${sheetName}!A1:C100`, token);
    if (!data || data.length < 2) {
      const defaultRows: any[][] = [];
      if (emailType === "deactivation") {
        defaultRows.push(["ops@agmarketingflorida.com", "Ops Distro", "Yes"]);
        defaultRows.push(["it@agmarketingflorida.com", "IT Department", "Yes"]);
      } else if (emailType === "coaching") {
        defaultRows.push(["ops@agmarketingflorida.com", "Ops Distro", "Yes"]);
      } else {
        defaultRows.push(["hr@agmarketingflorida.com", "HR Department", "Yes"]);
      }

      await updateSheetRange(REFUND_ESCALATION_SHEET_ID, `${sheetName}!A2:C${defaultRows.length + 1}`, defaultRows, token);

      return {
        success: true,
        emails: defaultRows.map(r => ({
          email: String(r[0]),
          name: String(r[1]),
          isDefault: String(r[2]) === "Yes"
        }))
      };
    }

    const emails: CcEmail[] = [];
    for (let i = 1; i < data.length; i++) {
      if (data[i][0]) {
        emails.push({
          email: String(data[i][0]).trim(),
          name: data[i][1] ? String(data[i][1]).trim() : "",
          isDefault: String(data[i][2]).toLowerCase() === "yes" || data[i][2] === true
        });
      }
    }

    return { success: true, emails };
  } catch (err: any) {
    return { success: false, error: err.message || String(err) };
  }
}

export async function addCcEmail(emailType: "deactivation" | "disciplinary" | "termination" | "coaching", email: string, name: string, isDefault: boolean, token: string): Promise<{ success: boolean; message?: string; error?: string }> {
  try {
    const sheetName = emailType === "deactivation" ? "Deactivation CC Emails" :
                      emailType === "disciplinary" ? "Disciplinary CC Emails" :
                      emailType === "termination" ? "Termination CC Emails" :
                      "Pre Coaching Notice CC Emails";

    await ensureSheetAndHeaders(
      REFUND_ESCALATION_SHEET_ID,
      sheetName,
      ["Email", "Name", "Is Default"],
      token
    );

    const data = await getSheetValues(REFUND_ESCALATION_SHEET_ID, `${sheetName}!A1:C100`, token);
    if (data) {
      for (let i = 1; i < data.length; i++) {
        if (data[i][0] && String(data[i][0]).trim().toLowerCase() === email.trim().toLowerCase()) {
          return { success: false, error: "Email already exists" };
        }
      }
    }

    await appendSheetRow(REFUND_ESCALATION_SHEET_ID, sheetName, [email.trim(), name.trim(), isDefault ? "Yes" : "No"], token);
    return { success: true, message: "Email added successfully" };
  } catch (err: any) {
    return { success: false, error: err.message || String(err) };
  }
}

export async function deleteCcEmail(emailType: "deactivation" | "disciplinary" | "termination" | "coaching", email: string, token: string): Promise<{ success: boolean; message?: string; error?: string }> {
  try {
    const sheetName = emailType === "deactivation" ? "Deactivation CC Emails" :
                      emailType === "disciplinary" ? "Disciplinary CC Emails" :
                      emailType === "termination" ? "Termination CC Emails" :
                      "Pre Coaching Notice CC Emails";

    const data = await getSheetValues(REFUND_ESCALATION_SHEET_ID, `${sheetName}!A1:C100`, token);
    if (!data || data.length < 2) {
      return { success: false, error: "Sheet is empty." };
    }

    let targetIdx = -1;
    for (let i = 1; i < data.length; i++) {
      if (data[i][0] && String(data[i][0]).trim().toLowerCase() === email.trim().toLowerCase()) {
        targetIdx = i;
        break;
      }
    }

    if (targetIdx === -1) {
      return { success: false, error: "Email not found" };
    }

    await callGoogleAPI(
      `https://sheets.googleapis.com/v4/spreadsheets/${REFUND_ESCALATION_SHEET_ID}:batchUpdate`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requests: [{
            deleteDimension: {
              range: {
                sheetId: await getSheetIdByName(REFUND_ESCALATION_SHEET_ID, sheetName, token),
                dimension: "ROWS",
                startIndex: targetIdx,
                endIndex: targetIdx + 1
              }
            }
          }]
        })
      },
      token
    );

    return { success: true, message: "Email deleted successfully" };
  } catch (err: any) {
    return { success: false, error: err.message || String(err) };
  }
}

export interface HistoryRecord {
  timestamp: string;
  supervisor: string;
  repName: string;
  repEmail: string;
  emailType: string;
  subject: string;
  warningType: string;
  terminationReason: string;
  cc: string;
  hasAttachment: string;
  status: string;
  details: string;
  manager?: string;
  sentTo?: string;
  offenses?: string;
  rawRow?: string[];
}

export async function logEmailHistory(data: Partial<HistoryRecord>, token: string) {
  try {
    let sheetName = "Disciplinary Log";
    if (data.emailType === "Disciplinary") {
      sheetName = "Disciplinary Log";
    } else if (data.emailType === "Termination") {
      sheetName = "Termination Log";
    } else if (data.emailType === "Payslip" || (data.emailType && data.emailType.startsWith("Payslip"))) {
      sheetName = "Payslip Log";
    } else if (data.emailType === "Coaching" || data.emailType === "Coaching Draft" || data.emailType === "Pre-Coaching Notice") {
      sheetName = "Coaching Log";
    } else if (
      data.emailType &&
      (data.emailType.startsWith("IT") ||
        data.emailType === "User Creation" ||
        data.emailType === "Script Modification")
    ) {
      sheetName = "IT Ticket Log";
    }

    const getDefaultsForSheet = (name: string): string[] => {
      if (name === "Disciplinary Log") {
        return [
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
      }
      if (name === "Termination Log") {
        return [
          "Timestamp",
          "Supervisor",
          "Employee Name",
          "Termination Reason",
          "Sent To",
          "CC",
          "Has Attachment",
          "Details"
        ];
      }
      if (name === "Payslip Log") {
        return [
          "Timestamp",
          "Supervisor",
          "Employee Name",
          "Sent To",
          "Subject",
          "Has Attachment",
          "Details"
        ];
      }
      if (name === "IT Ticket Log") {
        return [
          "Timestamp",
          "Supervisor",
          "Requester Name",
          "Sent To",
          "Ticket Type",
          "Subject",
          "CC",
          "Has Attachment",
          "Details"
        ];
      }
      if (name === "Coaching Log") {
        return [
          "Timestamp",
          "Supervisor",
          "Employee Name",
          "Coaching Topic",
          "Details",
          "Sent To",
          "CC",
          "Has Attachment"
        ];
      }
      return [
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
    };

    const defaultHeaders = getDefaultsForSheet(sheetName);

    await ensureSheetAndHeaders(
      REFUND_ESCALATION_SHEET_ID,
      sheetName,
      defaultHeaders,
      token
    );

    // Read current headers to support dynamic column matching if the sheet already exists
    let existingHeaders: string[] = [];
    try {
      const headerData = await getSheetValues(REFUND_ESCALATION_SHEET_ID, `${sheetName}!A1:Z1`, token);
      if (headerData && headerData.length > 0 && headerData[0].length > 0) {
        existingHeaders = headerData[0].map(h => String(h || "").trim());
      }
    } catch (e) {
      console.warn(`Could not fetch existing headers for ${sheetName}, using defaults`, e);
    }

    if (existingHeaders.length === 0) {
      existingHeaders = defaultHeaders;
    }

    // Create a row with matching length, filled with empty string initially
    const row = new Array(existingHeaders.length).fill("");

    // Populate the row cells at their proper indexes if those columns exist
    for (let i = 0; i < existingHeaders.length; i++) {
      const headerStr = existingHeaders[i].toLowerCase().trim();
      if (["timestamp", "date & time", "date", "time", "date/time", "log date"].includes(headerStr)) {
        row[i] = data.timestamp || new Date().toISOString();
      } else if (["supervisor", "supervisor name"].includes(headerStr)) {
        row[i] = data.supervisor || "";
      } else if (["employee name", "rep", "rep name", "representative", "employee", "name", "requester name", "requestor name"].includes(headerStr)) {
        row[i] = data.repName || "";
      } else if (["warning type", "type", "email type", "log type", "ticket type"].includes(headerStr)) {
        row[i] = data.warningType || data.emailType || "";
      } else if (["coaching topic"].includes(headerStr)) {
        row[i] = data.warningType || data.subject || "";
      } else if (["termination reason"].includes(headerStr)) {
        row[i] = data.terminationReason || "";
      } else if (["subject", "email subject"].includes(headerStr)) {
        row[i] = data.subject || "";
      } else if (["offenses", "details", "message", "body", "notes"].includes(headerStr)) {
        row[i] = data.details || data.subject || "";
      } else if (["manager", "supervisor manager"].includes(headerStr)) {
        row[i] = data.manager || "";
      } else if (["sent to", "rep email", "representative email", "email", "to"].includes(headerStr)) {
        row[i] = data.repEmail || data.sentTo || "";
      } else if (["cc", "cc emails"].includes(headerStr)) {
        row[i] = data.cc || "";
      } else if (["has attachment", "attachments", "attachment"].includes(headerStr)) {
        row[i] = data.hasAttachment || "No";
      } else if (["status"].includes(headerStr)) {
        row[i] = data.status || "Sent";
      }
    }

    await appendSheetRow(REFUND_ESCALATION_SHEET_ID, sheetName, row, token);
  } catch (err) {
    console.error("Error logging email history to sheets tab", err);
  }
}

export async function getEmailHistory(
  filters: any,
  token: string
): Promise<{ success: boolean; history: HistoryRecord[]; headers: string[]; summary?: any; error?: string }> {
  const getDefaultsForSheet = (name: string): string[] => {
    if (name === "Disciplinary Log") {
      return [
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
    }
    if (name === "Termination Log") {
      return [
        "Timestamp",
        "Supervisor",
        "Employee Name",
        "Termination Reason",
        "Sent To",
        "CC",
        "Has Attachment",
        "Details"
      ];
    }
    if (name === "Payslip Log") {
      return [
        "Timestamp",
        "Supervisor",
        "Employee Name",
        "Sent To",
        "Subject",
        "Has Attachment",
        "Details"
      ];
    }
    if (name === "IT Ticket Log") {
      return [
        "Timestamp",
        "Supervisor",
        "Requester Name",
        "Sent To",
        "Ticket Type",
        "Subject",
        "CC",
        "Has Attachment",
        "Details"
      ];
    }
    if (name === "Coaching Log") {
      return [
        "Timestamp",
        "Supervisor",
        "Employee Name",
        "Coaching Topic",
        "Details",
        "Sent To",
        "CC",
        "Has Attachment"
      ];
    }
    return [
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
  };

  try {
    const sheetName = filters.logSheet || "Disciplinary Log";

    const defaultHeaders = getDefaultsForSheet(sheetName);

    await ensureSheetAndHeaders(
      REFUND_ESCALATION_SHEET_ID,
      sheetName,
      defaultHeaders,
      token
    );

    const data = await getSheetValues(REFUND_ESCALATION_SHEET_ID, `${sheetName}!A1:AZ2000`, token);
    if (!data || data.length < 2) {
      return { success: true, history: [], headers: defaultHeaders, summary: { total: 0, byType: {}, bySupervisor: {}, byRep: {} } };
    }

    const rawHeaders = data[0].map(h => String(h || "").trim());
    const headersLower = rawHeaders.map(h => h.toLowerCase());

    const findHeaderIdx = (headersList: string[], aliases: string[]) => {
      for (const alias of aliases) {
        const idx = headersList.indexOf(alias.toLowerCase().trim());
        if (idx !== -1) return idx;
      }
      return -1;
    };

    const timestampIdx = findHeaderIdx(headersLower, ["timestamp", "date & time", "date", "time", "date/time", "log date"]);
    const supervisorIdx = findHeaderIdx(headersLower, ["supervisor", "supervisor name"]);
    const employeeNameIdx = findHeaderIdx(headersLower, ["employee name", "rep", "rep name", "representative", "employee", "name", "requester name", "requestor name"]);
    const warningTypeIdx = findHeaderIdx(headersLower, ["warning type", "type", "email type", "log type", "ticket type", "coaching topic"]);
    const offensesIdx = findHeaderIdx(headersLower, ["offenses", "subject", "email subject", "details", "message", "body", "notes"]);
    const managerIdx = findHeaderIdx(headersLower, ["manager", "supervisor manager"]);
    const sentToIdx = findHeaderIdx(headersLower, ["sent to", "rep email", "representative email", "email", "to"]);
    const ccIdx = findHeaderIdx(headersLower, ["cc", "cc emails"]);
    const hasAttachmentIdx = findHeaderIdx(headersLower, ["has attachment", "attachments", "attachment"]);
    const statusIdx = findHeaderIdx(headersLower, ["status"]);

    const records: HistoryRecord[] = [];

    for (let i = 1; i < data.length; i++) {
      const row = data[i];
      if (!row || row.length === 0 || !row[0]) continue;

      const rawTimestamp = timestampIdx !== -1 && row[timestampIdx] ? String(row[timestampIdx]).trim() : "";
      let formattedTimestamp = "";
      if (rawTimestamp) {
        try {
          const parsedDate = new Date(rawTimestamp);
          if (!isNaN(parsedDate.getTime())) {
            formattedTimestamp = parsedDate.toISOString();
          } else {
            formattedTimestamp = rawTimestamp;
          }
        } catch {
          formattedTimestamp = rawTimestamp;
        }
      }

      const rawEmployeeName = employeeNameIdx !== -1 && row[employeeNameIdx] ? String(row[employeeNameIdx]).trim() : "";
      const rawSentTo = sentToIdx !== -1 && row[sentToIdx] ? String(row[sentToIdx]).trim() : "";

      let parsedRepName = rawEmployeeName;
      let parsedRepEmail = rawSentTo;

      // Split or parse if Employee Name contains <email>
      const emailMatch = rawEmployeeName.match(/<([^>]+)>/) || rawEmployeeName.match(/\(([^)]+)\)/);
      if (emailMatch) {
         parsedRepEmail = emailMatch[1].trim();
         parsedRepName = rawEmployeeName.replace(emailMatch[0], "").trim();
      }

      const warningTypeVal = warningTypeIdx !== -1 && row[warningTypeIdx] ? String(row[warningTypeIdx]).trim() : "";
      const offensesVal = offensesIdx !== -1 && row[offensesIdx] ? String(row[offensesIdx]).trim() : "";
      const managerVal = managerIdx !== -1 && row[managerIdx] ? String(row[managerIdx]).trim() : "";
      const ccVal = ccIdx !== -1 && row[ccIdx] ? String(row[ccIdx]).trim() : "";
      const hasAttachmentVal = hasAttachmentIdx !== -1 && row[hasAttachmentIdx] ? String(row[hasAttachmentIdx]).trim() : "No";
      const statusVal = statusIdx !== -1 && row[statusIdx] ? String(row[statusIdx]).trim() : "Sent";

      const record: HistoryRecord = {
        timestamp: formattedTimestamp,
        supervisor: supervisorIdx !== -1 && row[supervisorIdx] ? String(row[supervisorIdx]).trim() : "",
        repName: parsedRepName || "N/A",
        repEmail: parsedRepEmail || "N/A",
        emailType: warningTypeVal,
        subject: offensesVal,
        warningType: warningTypeVal,
        terminationReason: "",
        cc: ccVal,
        hasAttachment: hasAttachmentVal,
        status: statusVal,
        details: offensesVal,
        manager: managerVal,
        sentTo: rawSentTo || parsedRepEmail,
        offenses: offensesVal,
        rawRow: row
      };

      records.push(record);
    }

    let filtered = records;
    if (filters) {
      if (filters.supervisor && filters.supervisor !== "all") {
        filtered = filtered.filter(r => r.supervisor.toLowerCase() === filters.supervisor.toLowerCase());
      }
      if (filters.repName && filters.repName !== "all") {
        filtered = filtered.filter(r => r.repName.toLowerCase().includes(filters.repName.toLowerCase()));
      }
      if (filters.emailType && filters.emailType !== "all") {
        filtered = filtered.filter(r => r.emailType.toLowerCase() === filters.emailType.toLowerCase());
      }
      if (filters.dateFrom) {
        const fromDate = new Date(filters.dateFrom);
        fromDate.setHours(0, 0, 0, 0);
        filtered = filtered.filter(r => r.timestamp && new Date(r.timestamp) >= fromDate);
      }
      if (filters.dateTo) {
        const toDate = new Date(filters.dateTo);
        toDate.setHours(23, 59, 59, 999);
        filtered = filtered.filter(r => r.timestamp && new Date(r.timestamp) <= toDate);
      }
      if (filters.search && filters.search.trim() !== "") {
        const query = filters.search.toLowerCase();
        filtered = filtered.filter(r => 
          r.repName.toLowerCase().includes(query) ||
          r.repEmail.toLowerCase().includes(query) ||
          r.subject.toLowerCase().includes(query) ||
          r.details.toLowerCase().includes(query) ||
          r.supervisor.toLowerCase().includes(query) ||
          (r.manager && r.manager.toLowerCase().includes(query)) ||
          (r.sentTo && r.sentTo.toLowerCase().includes(query)) ||
          (r.rawRow && r.rawRow.some(cell => String(cell || "").toLowerCase().includes(query)))
        );
      }
    }

    filtered.sort((a, b) => {
      const aTime = new Date(a.timestamp).getTime();
      const bTime = new Date(b.timestamp).getTime();
      if (isNaN(aTime) || isNaN(bTime)) {
        return b.timestamp.localeCompare(a.timestamp);
      }
      return bTime - aTime;
    });

    const summary = {
      total: filtered.length,
      byType: {} as { [key: string]: number },
      bySupervisor: {} as { [key: string]: number },
      byRep: {} as { [key: string]: number }
    };

    filtered.forEach(r => {
      summary.byType[r.emailType] = (summary.byType[r.emailType] || 0) + 1;
      if (r.supervisor) summary.bySupervisor[r.supervisor] = (summary.bySupervisor[r.supervisor] || 0) + 1;
      if (r.repName) summary.byRep[r.repName] = (summary.byRep[r.repName] || 0) + 1;
    });

    return { success: true, history: filtered, headers: rawHeaders, summary };

  } catch (err: any) {
    return { success: false, error: err.message || String(err), history: [], headers: getDefaultsForSheet(filters.logSheet || "Disciplinary Log") };
  }
}

export async function getEmailHistoryFilterOptions(logSheet: string, token: string): Promise<{ success: boolean; supervisors: string[]; reps: string[]; emailTypes: string[]; error?: string }> {
  try {
    const sheetName = logSheet || "Disciplinary Log";
    const data = await getSheetValues(REFUND_ESCALATION_SHEET_ID, `${sheetName}!A1:AZ2000`, token);
    if (!data || data.length < 2) {
      return { success: true, supervisors: [], reps: [], emailTypes: [] };
    }

    const headers = data[0].map(h => String(h || "").trim().toLowerCase());
    
    const findHeaderIdx = (headersList: string[], aliases: string[]) => {
      for (const alias of aliases) {
        const idx = headersList.indexOf(alias.toLowerCase().trim());
        if (idx !== -1) return idx;
      }
      return -1;
    };

    const supervisorIdx = findHeaderIdx(headers, ["supervisor", "supervisor name"]);
    const repNameIdx = findHeaderIdx(headers, ["employee name", "rep name", "representative", "employee", "rep", "name", "requester name", "requestor name"]);
    const emailTypeIdx = findHeaderIdx(headers, ["warning type", "email type", "type", "log type", "ticket type", "coaching topic"]);

    const supervisors = new Set<string>();
    const reps = new Set<string>();
    const emailTypes = new Set<string>();

    for (let i = 1; i < data.length; i++) {
      const row = data[i];
      if (!row || row.length === 0 || !row[0]) continue;
      
      if (supervisorIdx !== -1 && row[supervisorIdx]) {
        supervisors.add(String(row[supervisorIdx]).trim());
      }
      if (repNameIdx !== -1 && row[repNameIdx]) {
        reps.add(String(row[repNameIdx]).trim());
      }
      if (emailTypeIdx !== -1 && row[emailTypeIdx]) {
        emailTypes.add(String(row[emailTypeIdx]).trim());
      }
    }

    return {
      success: true,
      supervisors: Array.from(supervisors).sort(),
      reps: Array.from(reps).sort(),
      emailTypes: Array.from(emailTypes).sort()
    };
  } catch (err: any) {
    return { success: false, error: err.message || String(err), supervisors: [], reps: [], emailTypes: [] };
  }
}

// === COACHING QC SPREADSHEETS AND TEMPLATES CONFIGS ===

export interface QCConfig {
  supervisorEmail: string;
  department: string;
  sheetId: string;
  sheetName: string;
  isActive: boolean;
  tabsJson?: string;
}

export async function getQCSpreadsheetTabs(spreadsheetId: string, token: string): Promise<string[]> {
  try {
    const data = await callGoogleAPI(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties`,
      { method: "GET" },
      token
    );
    if (data && data.sheets) {
      return data.sheets.map((s: any) => s.properties.title);
    }
    return [];
  } catch (err) {
    console.error("Failed to fetch spreadsheet tabs:", err);
    return [];
  }
}

export async function getQCConfigurations(token: string): Promise<QCConfig[]> {
  try {
    await ensureSheetAndHeaders(
      REFUND_ESCALATION_SHEET_ID,
      "QC_SHEETS_CONFIG",
      ["SupervisorEmail", "Department", "SheetID", "SheetName", "IsActive", "TabsJSON"],
      token
    );

    const data = await getSheetValues(REFUND_ESCALATION_SHEET_ID, "QC_SHEETS_CONFIG!A1:F500", token);
    if (!data || data.length < 2) {
      return [];
    }

    const configs: QCConfig[] = [];
    for (let i = 1; i < data.length; i++) {
      const email = data[i][0] ? String(data[i][0]).trim().toLowerCase() : "";
      const dept = data[i][1] ? String(data[i][1]).trim() : "";
      const sheetId = data[i][2] ? String(data[i][2]).trim() : "";
      const sheetName = data[i][3] ? String(data[i][3]).trim() : "";
      const isActive = data[i][4] ? String(data[i][4]).trim() === "TRUE" : false;
      const tabsJson = data[i][5] ? String(data[i][5]).trim() : "";

      if (email && dept && sheetId) {
        configs.push({
          supervisorEmail: email,
          department: dept,
          sheetId,
          sheetName,
          isActive,
          tabsJson
        });
      }
    }
    return configs;
  } catch (err) {
    console.error("Failed to fetch QC configurations:", err);
    return [];
  }
}

export async function saveQCConfigurations(configs: QCConfig[], token: string): Promise<void> {
  try {
    await ensureSheetAndHeaders(
      REFUND_ESCALATION_SHEET_ID,
      "QC_SHEETS_CONFIG",
      ["SupervisorEmail", "Department", "SheetID", "SheetName", "IsActive", "TabsJSON"],
      token
    );

    // Fetch existing ones first to update or append row index accurately 
    const data = await getSheetValues(REFUND_ESCALATION_SHEET_ID, "QC_SHEETS_CONFIG!A1:F500", token);
    const existingRows = data || [["SupervisorEmail", "Department", "SheetID", "SheetName", "IsActive", "TabsJSON"]];
    
    // We rewrite the configurations to keep everything extremely consistent and clean
    const rows = [existingRows[0]];
    const addedKeys = new Set<string>();

    // Put new/updated configs first
    configs.forEach(c => {
      const key = `${c.supervisorEmail.toLowerCase().trim()}|${c.department.trim()}`;
      rows.push([
        c.supervisorEmail.toLowerCase().trim(),
        c.department.trim(),
        c.sheetId.trim(),
        c.sheetName.trim() || `${c.department} QC Sheet`,
        c.isActive ? "TRUE" : "FALSE",
        c.tabsJson || ""
      ]);
      addedKeys.add(key);
    });

    // Fill with previous configs of other supervisors that weren't edited in this batch
    for (let i = 1; i < existingRows.length; i++) {
      const email = String(existingRows[i][0]).toLowerCase().trim();
      const dept = String(existingRows[i][1]).trim();
      const key = `${email}|${dept}`;
      if (email && dept && !addedKeys.has(key)) {
        rows.push([
          existingRows[i][0] || "",
          existingRows[i][1] || "",
          existingRows[i][2] || "",
          existingRows[i][3] || "",
          existingRows[i][4] || "FALSE",
          existingRows[i][5] || ""
        ]);
      }
    }

    // Clear old values of a larger range first to avoid orphan rows, then update
    const blankRows = new Array(Math.max(100, existingRows.length + 5)).fill(new Array(6).fill(""));
    await updateSheetRange(REFUND_ESCALATION_SHEET_ID, "QC_SHEETS_CONFIG!A2:F111", blankRows, token);
    await updateSheetRange(REFUND_ESCALATION_SHEET_ID, `QC_SHEETS_CONFIG!A2:F${rows.length}`, rows.slice(1), token);
  } catch (err) {
    console.error("Failed to save QC configurations:", err);
  }
}

export async function getFeedbackDataForRep(
  repName: string,
  startDate: string,
  endDate: string,
  supervisorEmail: string,
  department: string,
  token: string
): Promise<{ success: boolean; feedbacks: any[]; activeSheetName: string; error?: string }> {
  try {
    const configs = await getQCConfigurations(token);
    const activeConfig = configs.find(
      c => c.supervisorEmail.toLowerCase().trim() === supervisorEmail.toLowerCase().trim() &&
           c.department.toLowerCase().replace(/\s+/g, "") === department.toLowerCase().replace(/\s+/g, "") &&
           c.isActive
    );

    if (!activeConfig || !activeConfig.sheetId) {
      return { 
        success: false, 
        feedbacks: [], 
        activeSheetName: "None", 
        error: `No active QC spreadsheet configured for ${department} in Rule Configs settings tab. Please configure one first.` 
      };
    }

    const { sheetId, sheetName } = activeConfig;
    
    // Support parsing multiple sheet IDs separated by commas, semicolons, pipes or spaces
    const extractSheetId = (input: string) => {
      const match = input.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
      return match ? match[1] : input.trim();
    };

    const sheetIds = sheetId
      .split(/[,;|]+/)
      .map(id => extractSheetId(id.trim()))
      .filter(id => id.length > 10);

    if (sheetIds.length === 0) {
      return {
        success: false,
        feedbacks: [],
        activeSheetName: sheetName,
        error: "Invalid spreadsheet mapping configured. Correct the Sheet ID in settings."
      };
    }

    const allFeedbacks: any[] = [];
    const isCX = ["clientexperience", "dataentry"].includes(department.toLowerCase().replace(/\s+/g, ""));

    const filterStart = startDate ? new Date(startDate) : null;
    if (filterStart) filterStart.setHours(0, 0, 0, 0);
    const filterEnd = endDate ? new Date(endDate) : null;
    if (filterEnd) filterEnd.setHours(23, 59, 59, 999);

    const repNameLower = repName.toLowerCase().trim();

    // Query across each mapped sheet
    for (const singleSheetId of sheetIds) {
      try {
        const tabs = await getQCSpreadsheetTabs(singleSheetId, token);
        if (!tabs || tabs.length === 0) continue;

        for (const tab of tabs) {
          const tabNameLower = tab.trim().toLowerCase();
          const isSaves = tabNameLower === "saves";
          const isCancelOther = tabNameLower === "cancel & other calls";
          if (!isSaves && !isCancelOther) continue;

          // Read the entire sheet by fetching A:AZ instead of limiting to A1:Z1000
          const data = await getSheetValues(singleSheetId, `${tab}!A:AZ`, token);
          if (!data || data.length < 2) continue;

          const headersRaw = data[0].map(h => String(h || "").trim());
          const headersLower = headersRaw.map(h => h.toLowerCase());

          const findColIdx = (aliases: string[]) => {
            for (const alias of aliases) {
              const idx = headersLower.indexOf(alias.toLowerCase().trim());
              if (idx !== -1) return idx;
            }
            // Fallback fuzzy match
            for (const alias of aliases) {
              const cleanAlias = alias.toLowerCase().trim();
              for (let col = 0; col < headersLower.length; col++) {
                if (headersLower[col].includes(cleanAlias) || cleanAlias.includes(headersLower[col])) {
                  return col;
                }
              }
            }
            return -1;
          };

          // Cancel & Other Calls tab: Rep is column B (Rep ID), Representative is column I (actual Rep Name)
          // Saves tab: Rep is column B (actual Rep Name)
          let repIdx = -1;
          if (isCancelOther) {
            repIdx = findColIdx(["representative"]);
            if (repIdx === -1) {
              repIdx = findColIdx(["rep", "rep name", "agent", "agent name", "name"]);
            }
          } else {
            repIdx = findColIdx(["rep", "rep name", "agent", "agent name", "name", "representative"]);
          }

          if (repIdx === -1) continue;

          // Header Index mappings tailored for Saves and Cancel & Other Calls
          let dateIdx = -1;
          let phoneIdx = -1;
          let leadIdIdx = -1;
          let orderIdx = -1;
          let evaluatorIdx = -1;
          let feedbackIdx = -1;
          let commentsIdx = -1;
          let scoreIdx = -1;
          let aooIdx = -1;
          let autofailIdx = -1;
          let riskIdx = -1;
          let dispositionIdx = -1;
          let callTypeIdx = -1;
          let callLengthIdx = -1;
          let recordingIdx = -1;
          let disputeIdx = -1;
          let reasonIdx = -1;

          if (isSaves) {
            dateIdx = findColIdx(["date", "eval date"]);
            phoneIdx = findColIdx(["phone"]);
            callTypeIdx = findColIdx(["call type"]);
            orderIdx = findColIdx(["orders"]);
            evaluatorIdx = findColIdx(["evaluator"]);
            callLengthIdx = findColIdx(["call length"]);
            feedbackIdx = findColIdx(["feedback"]);
            recordingIdx = findColIdx(["call link"]);
            leadIdIdx = findColIdx(["id", "leadid"]);
            riskIdx = findColIdx(["risk"]);
            aooIdx = findColIdx(["aoo"]);
            autofailIdx = findColIdx(["autofail"]);
            scoreIdx = findColIdx(["score"]);
            disputeIdx = findColIdx(["disputes", "dispute"]);
            commentsIdx = findColIdx(["comments"]);
          } else if (isCancelOther) {
            dateIdx = findColIdx(["date", "date and time"]);
            phoneIdx = findColIdx(["phone number", "phone"]);
            leadIdIdx = findColIdx(["leadid", "lead id"]);
            dispositionIdx = findColIdx(["disposition"]);
            callTypeIdx = findColIdx(["call type"]);
            evaluatorIdx = findColIdx(["evaluator"]);
            callLengthIdx = findColIdx(["call length"]);
            orderIdx = findColIdx(["order number", "order id"]);
            reasonIdx = findColIdx(["cancellation reason", "reason"]);
            feedbackIdx = findColIdx(["feedback"]);
            riskIdx = findColIdx(["risk"]);
            aooIdx = findColIdx(["aoo"]);
            autofailIdx = findColIdx(["autofail"]);
            scoreIdx = findColIdx(["score"]);
            disputeIdx = findColIdx(["dispute", "disputes"]);
            commentsIdx = findColIdx(["comments"]);
          } else {
            dateIdx = findColIdx(["date", "evaluation date", "call date", "timestamp", "reach out date", "created"]);
            scoreIdx = findColIdx(["score", "grade", "points", "qa score"]);
            leadIdIdx = findColIdx(["lead id", "leadid", "call id", "id"]);
            autofailIdx = findColIdx(["autofail", "auto fail", "critical error"]);
            aooIdx = findColIdx(["aoo", "agent order outcome", "order outcome", "outcome"]);
            phoneIdx = findColIdx(["phone", "phone number", "phonenumber"]);
            orderIdx = findColIdx(["order", "order number", "ordernumber", "order id"]);
            dispositionIdx = findColIdx(["disposition", "call disposition", "result"]);
            callTypeIdx = findColIdx(["call type", "calltype", "type"]);
            recordingIdx = findColIdx(["recording", "call recording", "mp3", "call link", "link"]);
            feedbackIdx = findColIdx(["feedback", "evaluation", "notes", "qc feedback", "qa feedback", "qa notes", "detailed feedback"]);
            commentsIdx = findColIdx(["comments"]);
            disputeIdx = findColIdx(["dispute", "disputes"]);
          }

          // SAVES Column Indices
          const savingsDiscountIdx = findColIdx(["savings discount", "savings", "discount"]);
          const idTheftIdx = findColIdx(["id theft", "identity theft", "id theft protection"]);
          const teleMedicineIdx = findColIdx(["telemedicine", "tele medicine", "telemed"]);
          const magazineIdx = findColIdx(["magazine", "magazines"]);
          const trueHomeIdx = findColIdx(["true home", "truehome"]);
          const homeProIdx = findColIdx(["home pro", "homepro"]);
          const petsIdx = findColIdx(["pets", "pet"]);

          // CX/DE Specific Columns
          const reachOutIdx = findColIdx(["reach out date", "reachout date"]);
          const nextFollowUpIdx = findColIdx(["next follow up date", "next followup date", "next follow up"]);
          const custNameIdx = findColIdx(["customer name", "customername", "customer", "client name"]);
          const resolutionIdx = findColIdx(["resolution", "resolved"]);
          const attemptIdx = findColIdx(["follow up attempt", "followup attempt", "attempts"]);
          const followUpDateIdx = findColIdx(["follow up date", "followup date"]);
          const qaPassedIdx = findColIdx(["qa passed", "qapassed", "passed", "qa status", "qa result"]);

          for (let r = 1; r < data.length; r++) {
            const row = data[r];
            if (!row || row.length === 0 || !row[repIdx]) continue;

            const rowRep = String(row[repIdx]).toLowerCase().trim();
            if (rowRep !== repNameLower && !rowRep.includes(repNameLower) && !repNameLower.includes(rowRep)) {
              continue;
            }

            // Parse Date & validate filters
            let rawDateStr = dateIdx !== -1 && row[dateIdx] ? String(row[dateIdx]).trim() : "";
            let rowDate: Date | null = null;
            if (rawDateStr) {
              rowDate = new Date(rawDateStr);
              if (isNaN(rowDate.getTime())) {
                // Excel Serial Date fallback
                const serialValue = parseFloat(rawDateStr);
                if (!isNaN(serialValue) && serialValue > 30000) {
                  rowDate = new Date((serialValue - 25569) * 86400 * 1000);
                } else {
                  rowDate = null;
                }
              }
            }

            if (rowDate) {
              if (filterStart && rowDate < filterStart) continue;
              if (filterEnd && rowDate > filterEnd) continue;
            }

            const dateFormatted = rowDate ? rowDate.toLocaleDateString("en-US", { year: "numeric", month: "2-digit", day: "2-digit" }) : rawDateStr || "N/A";

            // Read Comments & Feedback
            const feedbackText = feedbackIdx !== -1 && row[feedbackIdx] ? String(row[feedbackIdx]).trim() : "";
            const commentsText = commentsIdx !== -1 && row[commentsIdx] ? String(row[commentsIdx]).trim() : "";
            let combinedFeedback = feedbackText;
            if (commentsText && commentsText !== feedbackText) {
              combinedFeedback = combinedFeedback ? `${combinedFeedback}\nComments: ${commentsText}` : commentsText;
            }

            const disputeRaw = disputeIdx !== -1 && row[disputeIdx] ? String(row[disputeIdx]).trim() : "";
            const isDisputed = disputeRaw.length > 0 && !["no", "n/a", "none", "false", "0"].includes(disputeRaw.toLowerCase());

            // Extract call recording link from any standard columns or parse from Feedback column 
            let recordingUrl = recordingIdx !== -1 && row[recordingIdx] ? String(row[recordingIdx]).trim() : "";
            if (!recordingUrl || !recordingUrl.startsWith("http")) {
              // Check feedback for voipplus link
              const urlMatch = combinedFeedback.match(/(https?:\/\/[^\s]+\.voipplus\.net[^\s]*\.mp3)/i) || 
                               combinedFeedback.match(/(https?:\/\/[^\s]+\.(?:mp3|wav|ogg|m4a))/i);
              if (urlMatch) {
                recordingUrl = urlMatch[1].replace(/[.,;:!?)\]}"]+$/, "");
              }
            }

            if (isCX) {
              allFeedbacks.push({
                tabName: tab,
                date: dateFormatted,
                reachOutDate: reachOutIdx !== -1 && row[reachOutIdx] ? String(row[reachOutIdx]).trim() : "N/A",
                nextFollowUpDate: nextFollowUpIdx !== -1 && row[nextFollowUpIdx] ? String(row[nextFollowUpIdx]).trim() : "N/A",
                phoneNumber: phoneIdx !== -1 && row[phoneIdx] ? String(row[phoneIdx]).trim() : "N/A",
                customerName: custNameIdx !== -1 && row[custNameIdx] ? String(row[custNameIdx]).trim() : "N/A",
                leadId: leadIdIdx !== -1 && row[leadIdIdx] ? String(row[leadIdIdx]).trim() : "N/A",
                orderNumber: orderIdx !== -1 && row[orderIdx] ? String(row[orderIdx]).trim() : "N/A",
                reason: reasonIdx !== -1 && row[reasonIdx] ? String(row[reasonIdx]).trim() : "N/A",
                resolution: resolutionIdx !== -1 && row[resolutionIdx] ? String(row[resolutionIdx]).trim() : "N/A",
                followUpAttempt: attemptIdx !== -1 && row[attemptIdx] ? String(row[attemptIdx]).trim() : "N/A",
                followUpDate: followUpDateIdx !== -1 && row[followUpDateIdx] ? String(row[followUpDateIdx]).trim() : "N/A",
                comments: combinedFeedback,
                qaFeedback: combinedFeedback,
                qaPassed: qaPassedIdx !== -1 && row[qaPassedIdx] ? String(row[qaPassedIdx]).trim() : "N/A",
                evaluator: evaluatorIdx !== -1 && row[evaluatorIdx] ? String(row[evaluatorIdx]).trim() : "N/A",
                recording: recordingUrl,
                sheetName: tab,
                isDisputed: isDisputed,
                disputeStatus: disputeRaw || (isDisputed ? "Disputed" : "None")
              });
            } else {
              allFeedbacks.push({
                tabName: tab,
                date: dateFormatted,
                feedbackText: combinedFeedback,
                comments: commentsText || combinedFeedback,
                score: scoreIdx !== -1 && row[scoreIdx] ? String(row[scoreIdx]).trim() : "N/A",
                leadId: leadIdIdx !== -1 && row[leadIdIdx] ? String(row[leadIdIdx]).trim() : "N/A",
                autofail: autofailIdx !== -1 && row[autofailIdx] ? String(row[autofailIdx]).trim() : "No",
                aoo: aooIdx !== -1 && row[aooIdx] ? String(row[aooIdx]).trim() : "N/A",
                phoneNumber: phoneIdx !== -1 && row[phoneIdx] ? String(row[phoneIdx]).trim() : "N/A",
                orderNumber: orderIdx !== -1 && row[orderIdx] ? String(row[orderIdx]).trim() : "N/A",
                disposition: dispositionIdx !== -1 && row[dispositionIdx] ? String(row[dispositionIdx]).trim() : "N/A",
                callType: callTypeIdx !== -1 && row[callTypeIdx] ? String(row[callTypeIdx]).trim() : "N/A",
                evaluator: evaluatorIdx !== -1 && row[evaluatorIdx] ? String(row[evaluatorIdx]).trim() : "N/A",
                cancellationReason: reasonIdx !== -1 && row[reasonIdx] ? String(row[reasonIdx]).trim() : "N/A",
                recording: recordingUrl,
                sheetName: tab,
                isDisputed: isDisputed,
                disputeStatus: disputeRaw || (isDisputed ? "Disputed" : "None"),
                savingsDiscount: savingsDiscountIdx !== -1 && row[savingsDiscountIdx] ? String(row[savingsDiscountIdx]).trim() : "",
                idTheftProtection: idTheftIdx !== -1 && row[idTheftIdx] ? String(row[idTheftIdx]).trim() : "",
                teleMedicine: teleMedicineIdx !== -1 && row[teleMedicineIdx] ? String(row[teleMedicineIdx]).trim() : "",
                magazine: magazineIdx !== -1 && row[magazineIdx] ? String(row[magazineIdx]).trim() : "",
                trueHome: trueHomeIdx !== -1 && row[trueHomeIdx] ? String(row[trueHomeIdx]).trim() : "",
                homePro: homeProIdx !== -1 && row[homeProIdx] ? String(row[homeProIdx]).trim() : "",
                pets: petsIdx !== -1 && row[petsIdx] ? String(row[petsIdx]).trim() : ""
              });
            }
          }
        }
      } catch (sheetErr: any) {
        console.error(`Error querying a single sheetId (${singleSheetId}):`, sheetErr);
      }
    }

    return {
      success: true,
      feedbacks: allFeedbacks,
      activeSheetName: sheetIds.length > 1 ? `${sheetIds.length} Linked Sheets` : sheetName
    };
  } catch (err: any) {
    console.error("Error searching supervisor feedbacks:", err);
    return { success: false, feedbacks: [], activeSheetName: "Error", error: err.message || String(err) };
  }
}

export async function createCoachingReportDoc(
  repName: string,
  supervisorName: string,
  feedbacks: any[],
  department: string,
  token: string
): Promise<string> {
  // 1. Create document
  const createRes = await callGoogleAPI(
    "https://docs.googleapis.com/v1/documents",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: `Coaching Session Report - ${repName} - ${new Date().toLocaleDateString()}`
      })
    },
    token
  );
  
  const docId = createRes.documentId;
  const docUrl = `https://docs.google.com/document/d/${docId}/edit`;

  // 2. Build beautiful text body - Customer Phone & Order Numbers stripped for rep privacy
  let text = `======================================================================\n`;
  text += `                     COACHING SESSION REPORT\n`;
  text += `======================================================================\n\n`;
  text += `Representative: ${repName}\n`;
  text += `Supervisor:     ${supervisorName}\n`;
  text += `Department:     ${department}\n`;
  text += `Date Generated: ${new Date().toLocaleString()}\n`;
  text += `Total Feedback: ${feedbacks.length} entries\n\n`;
  text += `----------------------------------------------------------------------\n`;
  text += `EVALUATIONS DETAILS & COMMENTS\n`;
  text += `----------------------------------------------------------------------\n\n`;

  feedbacks.forEach((f, idx) => {
    text += `Entry #${idx + 1} (${f.tabName || f.sheetName || "QC Evaluation"})\n`;
    text += `Date:        ${f.date || "N/A"}\n`;
    const isCX = ["clientexperience", "dataentry"].includes(department.toLowerCase().replace(/\s+/g, ""));
    
    if (!isCX) {
      text += `Score:       ${f.score || "N/A"}\n`;
      text += `Call Type:   ${f.callType || "N/A"}\n`;
      if (f.disposition && f.disposition !== "N/A") {
        text += `Disposition: ${f.disposition}\n`;
      }
      text += `Autofail:    ${f.autofail || "No"}\n`;
      text += `AOO:         ${f.aoo || "N/A"}\n`;
      if (f.cancellationReason && f.cancellationReason !== "N/A") {
        text += `Reason:      ${f.cancellationReason}\n`;
      }
      
      const programRatings = [
        ["savingsDiscount", "Savings Discount"],
        ["idTheftProtection", "ID Theft Protection"],
        ["teleMedicine", "TeleMedicine"],
        ["magazine", "Magazine"],
        ["trueHome", "True Home"],
        ["homePro", "Home Pro"],
        ["pets", "Pets"]
      ].filter(p => f[p[0]] && f[p[0]].trim()).map(p => `  * ${p[1]}: ${f[p[0]]}`).join("\n");
      
      if (programRatings) {
        text += `SAVES Ratings:\n${programRatings}\n`;
      }
    } else {
      text += `Reason:            ${f.reason || "N/A"}\n`;
      text += `Resolution:        ${f.resolution || "N/A"}\n`;
      text += `QA Passed:         ${f.qaPassed || "N/A"}\n`;
    }
    
    const feedbackMsg = f.feedbackText || f.qaFeedback || f.comments || "No detailed coaching notes.";
    text += `\nComments / Feedback:\n${feedbackMsg}\n`;
    text += `======================================================================\n\n`;
  });

  // 3. Append text to Document
  await callGoogleAPI(
    `https://docs.googleapis.com/v1/documents/${docId}:batchUpdate`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        requests: [
          {
            insertText: {
              text: text,
              location: { index: 1 }
            }
          }
        ]
      })
    },
    token
  );

  // 4. Share Document to "anyone with link can view" via Drive API
  try {
    await callGoogleAPI(
      `https://www.googleapis.com/drive/v3/files/${docId}/permissions`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: "reader",
          type: "anyone"
        })
      },
      token
    );
  } catch (err) {
    console.error("Failed to share report document:", err);
  }

  return docUrl;
}

export async function getRepsFromRepList(supervisorName: string, token: string): Promise<{ success: boolean; reps?: Rep[]; error?: string }> {
  try {
    await ensureSheetAndHeaders(
      REFUND_ESCALATION_SHEET_ID,
      "Rep List",
      ["Rep Name", "Supervisor", "Email", "Corporate Email", "Username", "Date Added"],
      token
    );

    const data = await getSheetValues(REFUND_ESCALATION_SHEET_ID, "Rep List!A1:L500", token);
    if (!data || data.length < 2) {
      return { success: true, reps: [] };
    }

    const headers = data[0].map(h => String(h || "").trim().toLowerCase());
    let nameIdx = headers.indexOf("rep name");
    if (nameIdx === -1) nameIdx = 0;

    let supIdx = headers.indexOf("supervisor");
    if (supIdx === -1) supIdx = 1;

    // Column C (index 2) is Personal Email in 1BMrFqjehyon1-mDZe5hFZHSXdK6qnlRzkGu8Ecvr3pI Rep List tab
    let emailIdx = headers.findIndex((h, idx) => idx === 2 || h.includes("personal") || (h.includes("email") && !h.includes("corporate")));
    if (emailIdx === -1) emailIdx = 2;

    // Column D (index 3) is Corporate Email
    let corpEmailIdx = headers.findIndex((h, idx) => idx === 3 || h.includes("corporate"));
    if (corpEmailIdx === -1) corpEmailIdx = 3;

    // Column E (index 4) is Username
    let usernameIdx = headers.indexOf("username");
    if (usernameIdx === -1) usernameIdx = 4;

    const allReps: Rep[] = [];
    const filteredReps: Rep[] = [];

    for (let i = 1; i < data.length; i++) {
      const row = data[i];
      if (!row || row.length === 0 || !row[nameIdx]) continue;

      const repName = String(row[nameIdx]).trim();
      const sup = (supIdx !== -1 && row[supIdx]) ? String(row[supIdx]).trim() : "";

      const corpEmail = (corpEmailIdx !== -1 && row[corpEmailIdx] !== undefined) ? String(row[corpEmailIdx] || "").trim() : "";
      const personalEmail = (emailIdx !== -1 && row[emailIdx] !== undefined) ? String(row[emailIdx] || "").trim() : "";
      const username = (usernameIdx !== -1 && row[usernameIdx] !== undefined && row[usernameIdx])
        ? String(row[usernameIdx]).trim()
        : (corpEmail ? corpEmail.split("@")[0] : repName.toLowerCase().replace(/\s+/g, ""));

      const rep: Rep = {
        name: repName,
        email: personalEmail || corpEmail,
        personalEmail: personalEmail, // Column C Personal Email
        corporateEmail: corpEmail,
        username,
        firstName: repName.split(" ")[0],
        fullName: repName,
        rowIndex: i + 1
      };

      allReps.push(rep);

      if (!supervisorName || sup.toLowerCase() === supervisorName.toLowerCase()) {
        filteredReps.push(rep);
      }
    }

    // Return supervisor filtered reps if found, otherwise fall back to all reps to ensure complete availability
    const reps = filteredReps.length > 0 ? filteredReps : allReps;
    return { success: true, reps };
  } catch (err: any) {
    return { success: false, error: err.message || String(err) };
  }
}

export async function getItTicketsQueueAddresses(token: string): Promise<{ success: boolean; emails?: string[]; error?: string }> {
  try {
    await ensureSheetAndHeaders(
      REFUND_ESCALATION_SHEET_ID,
      "IT Tickets Queue Address",
      ["Email"],
      token
    );

    const data = await getSheetValues(REFUND_ESCALATION_SHEET_ID, "IT Tickets Queue Address!A1:B100", token);
    if (!data || data.length < 2) {
      return { success: true, emails: ["tickets-it@agmarketingflorida.com"] };
    }

    const emails: string[] = [];
    for (let i = 1; i < data.length; i++) {
      const row = data[i];
      if (row && row[0]) {
        emails.push(String(row[0]).trim());
      }
    }
    return { success: true, emails };
  } catch (err: any) {
    return { success: false, error: err.message || String(err) };
  }
}

export interface PayslipRepData {
  id: string;
  name: string;
  email: string;
  month: string;
  daysWorked: string | number;
  monthlyPay: string | number;
  commission: string | number;
  totalSpiffs: string | number;
  topPerformer: string | number;
  csatBonus: string | number;
  floorSupport: string | number;
  totalBonus: string | number;
  ot: string | number;
  deductions: string | number;
  otherBonus: string | number;
  total: string | number;
  bbbReviewAmount: string | number;
  includeBBBReview?: boolean;
  bbbCount?: number;
  rawData?: { [key: string]: any };
  emailMatchSource?: "Rep List (Exact)" | "Rep List (Fuzzy)" | "Rep Alias" | "Sheet Column" | "Generated Fallback" | "Custom Confirmed";
  emailMatchConfidence?: "exact" | "high" | "medium" | "low" | "none";
  matchedRepListName?: string;
}

export async function getPayslipSheetTabs(token: string, customSheetId?: string): Promise<{ success: boolean; tabs?: string[]; error?: string }> {
  try {
    const sheetId = customSheetId?.trim() || PAYSLIP_DETAILS_SHEET_ID;
    const spreadsheetInfo = await callGoogleAPI(
      `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}`,
      { method: "GET" },
      token
    );
    if (spreadsheetInfo && spreadsheetInfo.sheets && spreadsheetInfo.sheets.length > 0) {
      const tabs = spreadsheetInfo.sheets.map((s: any) => s.properties.title);
      return { success: true, tabs };
    }
    return { success: true, tabs: ["Sheet1"] };
  } catch (err: any) {
    return { success: false, error: err.message || String(err) };
  }
}

export async function getPayslipSheetReps(token: string, selectedTab?: string, customSheetId?: string): Promise<{ success: boolean; reps?: PayslipRepData[]; tabs?: string[]; activeTab?: string; error?: string }> {
  try {
    const sheetId = customSheetId?.trim() || PAYSLIP_DETAILS_SHEET_ID;
    let tab = selectedTab;
    let availableTabs: string[] = [];
    
    const tabsRes = await getPayslipSheetTabs(token, sheetId);
    if (tabsRes.success && tabsRes.tabs && tabsRes.tabs.length > 0) {
      availableTabs = tabsRes.tabs;
      if (!tab || !availableTabs.includes(tab)) {
        tab = availableTabs[0];
      }
    } else {
      tab = tab || "Sheet1";
    }

    const range = `'${tab}'!A1:AZ500`;
    const data = await getSheetValues(sheetId, range, token);
    
    if (!data || data.length < 2) {
      return { success: true, reps: [], tabs: availableTabs, activeTab: tab };
    }

    let headerRowIdx = 1; // Default to Row 2 (index 1) if headers are on Row 2
    let maxScore = -1;

    for (let r = 0; r < Math.min(5, data.length); r++) {
      const rowStr = (data[r] || []).map((c: any) => String(c || "").toLowerCase().replace(/[^a-z0-9]/g, "")).join(" ");
      let score = 0;
      if (rowStr.includes("legalname") || rowStr.includes("name")) score += 4;
      if (rowStr.includes("daysworked") || rowStr.includes("days")) score += 2;
      if (rowStr.includes("monthlypay") || rowStr.includes("salary")) score += 2;
      if (rowStr.includes("commission")) score += 2;
      if (rowStr.includes("spiffs")) score += 2;
      if (rowStr.includes("topperformer")) score += 1;
      if (rowStr.includes("csatbonus") || rowStr.includes("csat")) score += 1;
      if (rowStr.includes("floorsupport")) score += 1;
      if (rowStr.includes("totalbonus")) score += 1;
      if (rowStr.includes("deductions")) score += 2;
      if (rowStr.includes("total")) score += 1;

      if (score > maxScore) {
        maxScore = score;
        headerRowIdx = r;
      }
    }

    const headersRow = data[headerRowIdx] || data[0];
    const headers = headersRow.map((h: any) => String(h || "").trim());

    const findRawCol = (...targets: string[]): number => {
      for (const target of targets) {
        const cleanTarget = target.toLowerCase().trim();
        const idx = headers.findIndex(h => h.toLowerCase().trim() === cleanTarget);
        if (idx !== -1) return idx;
      }
      for (const target of targets) {
        const cleanTarget = target.toLowerCase().trim();
        const idx = headers.findIndex(h => h.toLowerCase().trim().includes(cleanTarget));
        if (idx !== -1) return idx;
      }
      return -1;
    };

    const nameIdx = findRawCol("legal name", "name", "employee name", "rep") !== -1 
      ? findRawCol("legal name", "name", "employee name", "rep") 
      : 0;

    const emailIdx = findRawCol("email", "mail", "personal email", "corporate email");
    const monthIdx = findRawCol("month", "period", "date");

    const daysWorkedIdx = findRawCol("days worked", "days") !== -1 
      ? findRawCol("days worked", "days") 
      : 1;

    const monthlyPayIdx = findRawCol("monthly pay", "base pay", "salary") !== -1 
      ? findRawCol("monthly pay", "base pay", "salary") 
      : 2;

    const commissionIdx = findRawCol("commission", "comm") !== -1 
      ? findRawCol("commission", "comm") 
      : 3;

    const totalSpiffsIdx = findRawCol("total spiffs", "spiffs", "spiff") !== -1 
      ? findRawCol("total spiffs", "spiffs", "spiff") 
      : 4;

    const topPerformerIdx = findRawCol("top performer", "performer") !== -1 
      ? findRawCol("top performer", "performer") 
      : 5;

    const csatBonusIdx = findRawCol("csat bonus", "csat") !== -1 
      ? findRawCol("csat bonus", "csat") 
      : 6;

    const floorSupportIdx = findRawCol("floor support", "floor support bonus", "floor support / bonus", "floor") !== -1 
      ? findRawCol("floor support", "floor support bonus", "floor support / bonus", "floor") 
      : (headers.length > 7 ? 7 : -1);

    const totalBonusIdx = findRawCol("total bonus", "bonus") !== -1 
      ? findRawCol("total bonus", "bonus") 
      : 8;

    // Column J (index 9) is OT (counts). Column K (index 10) is OT($) (dollar amount for PDF).
    let otIdx = findRawCol("ot($)", "ot ($)", "otdollar", "ot dollar", "overtime ($)");
    if (otIdx === -1) {
      if (headers.length > 10) otIdx = 10;
      else otIdx = findRawCol("ot", "overtime");
    }

    // Column L (index 11) is Deductions (counts). Column M (index 12) is Deductions ($) (dollar amount for PDF).
    let deductionsIdx = findRawCol("deductions ($)", "deductions($)", "deduction ($)", "deduction($)", "deductionsdollar");
    if (deductionsIdx === -1) {
      if (headers.length > 12) deductionsIdx = 12;
      else deductionsIdx = findRawCol("deductions", "deduction");
    }

    const otherBonusIdx = findRawCol("other bonus", "other");
    const totalIdx = findRawCol("total", "total pay", "net pay") !== -1 
      ? findRawCol("total", "total pay", "net pay") 
      : 13;

    const bbbIdx = findRawCol("bbb 5 star reviews", "bbb 5 star", "bbb star", "bbb reviews", "bbb");

    const reps: PayslipRepData[] = [];

    // Fetch corporate email mapping from Rep List tab in sheet 1BMrFqjehyon1-mDZe5hFZHSXdK6qnlRzkGu8Ecvr3pI
    const repListEntries: { rawName: string; cleanName: string; tokens: string[]; email: string }[] = [];
    try {
      const repListData = await getSheetValues(REFUND_ESCALATION_SHEET_ID, "Rep List!A1:L500", token);
      if (repListData && repListData.length > 1) {
        const repHeaders = repListData[0].map((h: any) => String(h || "").trim().toLowerCase());
        const repNameIdx = repHeaders.indexOf("rep name") !== -1 ? repHeaders.indexOf("rep name") : 0;
        let corpEmailIdx = repHeaders.indexOf("corporate email");
        if (corpEmailIdx === -1) corpEmailIdx = 3; // Column D (0-indexed as 3)

        for (let r = 1; r < repListData.length; r++) {
          const rRow = repListData[r];
          if (!rRow) continue;
          const rawName = String(rRow[repNameIdx] || "").trim();
          const cleanName = rawName.toLowerCase();
          const rCorpEmail = String(rRow[corpEmailIdx] || "").trim();
          if (cleanName && rCorpEmail && rCorpEmail.includes("@")) {
            const tokens = cleanName.split(/[^a-z0-9]/).filter(Boolean);
            repListEntries.push({ rawName, cleanName, tokens, email: rCorpEmail });
          }
        }
      }
    } catch (e) {
      console.warn("Could not fetch Rep List for corporate emails:", e);
    }

    // Fetch Rep Alias tab from sheet 1BMrFqjehyon1-mDZe5hFZHSXdK6qnlRzkGu8Ecvr3pI
    // Column A is Rep Name (official name in Rep List or email), Column B is Alias Name (variation in Payslip sheet)
    const repAliasEntries: { repName: string; cleanRepName: string; aliasName: string; cleanAliasName: string }[] = [];
    try {
      const aliasData = await getSheetValues(REFUND_ESCALATION_SHEET_ID, "Rep Alias!A1:Z500", token);
      if (aliasData && aliasData.length > 0) {
        const firstRowA = String(aliasData[0][0] || "").trim().toLowerCase();
        const firstRowB = String(aliasData[0][1] || "").trim().toLowerCase();
        const isHeaderRow = (aliasData.length > 1) && (firstRowA.includes("rep") || firstRowA.includes("name") || firstRowB.includes("alias") || firstRowB.includes("name"));
        const startRow = isHeaderRow ? 1 : 0;

        for (let a = startRow; a < aliasData.length; a++) {
          const aRow = aliasData[a];
          if (!aRow) continue;
          const repName = String(aRow[0] || "").trim();   // Column A: Rep Name
          const aliasName = String(aRow[1] || "").trim(); // Column B: Alias Name
          if (repName || aliasName) {
            repAliasEntries.push({
              repName: repName,
              cleanRepName: repName.toLowerCase(),
              aliasName: aliasName,
              cleanAliasName: aliasName.toLowerCase()
            });
          }
        }
      }
    } catch (e) {
      console.warn("Could not fetch Rep Alias tab for name matching:", e);
    }

    // Smart matching function for Rep List / Rep Alias corporate email resolution
    const findBestRepListMatch = (targetName: string) => {
      const cleanTarget = targetName.trim().toLowerCase();
      if (!cleanTarget) {
        return { email: "", matchedName: "", matchSource: "none" as const, confidence: "none" as const };
      }

      // 1. Direct Exact match in Rep List
      const exactInRepList = repListEntries.find(e => e.cleanName === cleanTarget);
      if (exactInRepList) {
        return {
          email: exactInRepList.email,
          matchedName: exactInRepList.rawName,
          matchSource: "Rep List (Exact)" as const,
          confidence: "exact" as const
        };
      }

      // 2. Exact match in Rep Alias tab (check Column B Alias Name or Column A Rep Name)
      // First check Column B (Alias Name) since targetName comes from Payslip (where aliases appear)
      let aliasMatch = repAliasEntries.find(a => a.cleanAliasName && a.cleanAliasName === cleanTarget);
      if (!aliasMatch) {
        // Fallback check Column A (Rep Name)
        aliasMatch = repAliasEntries.find(a => a.cleanRepName && a.cleanRepName === cleanTarget);
      }

      if (aliasMatch) {
        const officialRepName = aliasMatch.repName || aliasMatch.aliasName;
        const aliasRepName = aliasMatch.aliasName || aliasMatch.repName;

        // Check if officialRepName or aliasRepName is directly a corporate email
        if (officialRepName.includes("@")) {
          return {
            email: officialRepName,
            matchedName: officialRepName,
            matchSource: "Rep Alias" as const,
            confidence: "exact" as const
          };
        }
        if (aliasRepName.includes("@")) {
          return {
            email: aliasRepName,
            matchedName: aliasRepName,
            matchSource: "Rep Alias" as const,
            confidence: "exact" as const
          };
        }

        // Search Rep List for officialRepName (Column A from Rep Alias)
        const cleanOfficial = officialRepName.toLowerCase();
        const repListMatch = repListEntries.find(e => e.cleanName === cleanOfficial);
        if (repListMatch) {
          return {
            email: repListMatch.email,
            matchedName: repListMatch.rawName,
            matchSource: "Rep Alias" as const,
            confidence: "exact" as const
          };
        }

        // Also search Rep List for aliasRepName
        const cleanAlias = aliasRepName.toLowerCase();
        const repListMatchAlias = repListEntries.find(e => e.cleanName === cleanAlias);
        if (repListMatchAlias) {
          return {
            email: repListMatchAlias.email,
            matchedName: repListMatchAlias.rawName,
            matchSource: "Rep Alias" as const,
            confidence: "exact" as const
          };
        }

        // Fuzzy token match officialRepName against Rep List entries
        const officialTokens = cleanOfficial.split(/[^a-z0-9]/).filter(Boolean);
        if (officialTokens.length > 0) {
          for (const entry of repListEntries) {
            const entryTokens = entry.tokens;
            let matchCount = 0;
            for (const ot of officialTokens) {
              if (entryTokens.includes(ot)) matchCount++;
            }
            if (matchCount > 0 && (matchCount === officialTokens.length || matchCount === entryTokens.length)) {
              return {
                email: entry.email,
                matchedName: entry.rawName,
                matchSource: "Rep Alias" as const,
                confidence: "high" as const
              };
            }
          }
        }
      }

      // 3. Partial / Tokenized / Substring match in Rep Alias tab
      const targetTokens = cleanTarget.split(/[^a-z0-9]/).filter(Boolean);
      for (const aEntry of repAliasEntries) {
        const aliasTokens = aEntry.cleanAliasName.split(/[^a-z0-9]/).filter(Boolean);
        const repTokens = aEntry.cleanRepName.split(/[^a-z0-9]/).filter(Boolean);

        let matchAliasCount = 0;
        for (const tt of targetTokens) {
          if (aliasTokens.includes(tt)) matchAliasCount++;
        }
        let matchRepCount = 0;
        for (const tt of targetTokens) {
          if (repTokens.includes(tt)) matchRepCount++;
        }

        const isAliasSubMatch = (aliasTokens.length > 0 && (matchAliasCount === aliasTokens.length || matchAliasCount === targetTokens.length)) ||
                                (aEntry.cleanAliasName && (aEntry.cleanAliasName.includes(cleanTarget) || cleanTarget.includes(aEntry.cleanAliasName)));
        const isRepSubMatch = (repTokens.length > 0 && (matchRepCount === repTokens.length || matchRepCount === targetTokens.length)) ||
                              (aEntry.cleanRepName && (aEntry.cleanRepName.includes(cleanTarget) || cleanTarget.includes(aEntry.cleanRepName)));

        if (isAliasSubMatch || isRepSubMatch) {
          const officialRepName = aEntry.repName || aEntry.aliasName;
          if (officialRepName.includes("@")) {
            return {
              email: officialRepName,
              matchedName: officialRepName,
              matchSource: "Rep Alias" as const,
              confidence: "high" as const
            };
          }
          const cleanOfficial = officialRepName.toLowerCase();
          const repListMatch = repListEntries.find(e => e.cleanName === cleanOfficial || e.cleanName.includes(cleanOfficial) || cleanOfficial.includes(e.cleanName));
          if (repListMatch) {
            return {
              email: repListMatch.email,
              matchedName: repListMatch.rawName,
              matchSource: "Rep Alias" as const,
              confidence: "high" as const
            };
          }
        }
      }

      // 4. Tokenized fuzzy fallback on Rep List
      if (repListEntries.length === 0) {
        return { email: "", matchedName: "", matchSource: "none" as const, confidence: "none" as const };
      }

      if (targetTokens.length === 0) {
        return { email: "", matchedName: "", matchSource: "none" as const, confidence: "none" as const };
      }

      const targetFirst = targetTokens[0];
      const targetLast = targetTokens[targetTokens.length - 1];

      let bestEntry: { rawName: string; cleanName: string; tokens: string[]; email: string } | null = null;
      let bestScore = 0;

      for (const entry of repListEntries) {
        const entryTokens = entry.tokens;
        if (entryTokens.length === 0) continue;

        const entryFirst = entryTokens[0];
        const entryLast = entryTokens[entryTokens.length - 1];

        let matchingTokenCount = 0;
        for (const tt of targetTokens) {
          if (entryTokens.includes(tt)) {
            matchingTokenCount++;
          }
        }

        let score = 0;

        // First AND last name match
        if (targetTokens.length >= 2 && entryTokens.length >= 2 && targetFirst === entryFirst && targetLast === entryLast) {
          score = 95 + (matchingTokenCount / Math.max(targetTokens.length, entryTokens.length)) * 5;
        }
        // Token coverage: All tokens of entry in target or vice versa
        else if (matchingTokenCount === entryTokens.length || matchingTokenCount === targetTokens.length) {
          score = 88 + (matchingTokenCount / Math.max(targetTokens.length, entryTokens.length)) * 10;
        }
        // First name matches and last names share prefix/suffix
        else if (targetFirst === entryFirst && (targetLast.startsWith(entryLast) || entryLast.startsWith(targetLast))) {
          score = 78;
        }
        // Single word target (e.g., Katherine, Jovita, Flavio, Adrian, Aira)
        else if (targetTokens.length === 1 && targetFirst === entryFirst) {
          score = 72;
        }
        // General token overlap with first name match
        else if (matchingTokenCount > 0 && targetFirst === entryFirst) {
          const overlapRatio = matchingTokenCount / Math.max(targetTokens.length, entryTokens.length);
          score = 55 + overlapRatio * 30;
        }

        if (score > bestScore) {
          bestScore = score;
          bestEntry = entry;
        }
      }

      if (bestEntry && bestScore >= 50) {
        const confidence = bestScore >= 90 ? "exact" : bestScore >= 80 ? "high" : bestScore >= 65 ? "medium" : "low";
        const matchSource = bestScore >= 90 ? "Rep List (Exact)" : "Rep List (Fuzzy)";
        return { email: bestEntry.email, matchedName: bestEntry.rawName, matchSource: matchSource as any, confidence: confidence as any };
      }

      return { email: "", matchedName: "", matchSource: "none" as const, confidence: "none" as const };
    };

    for (let i = headerRowIdx + 1; i < data.length; i++) {
      const row = data[i];
      if (!row || row.length === 0) continue;
      
      const getVal = (idx: number, defaultVal: string = "-") => {
        if (idx !== -1 && row[idx] !== undefined && row[idx] !== null && String(row[idx]).trim() !== "") {
          return String(row[idx]).trim();
        }
        return defaultVal;
      };

      const name = nameIdx !== -1 ? getVal(nameIdx, "") : (row[0] || "");
      const cleanName = name.trim().toLowerCase();
      
      if (
        !cleanName || 
        cleanName === "legal name" || 
        cleanName === "name" || 
        cleanName === "legal name / rep" || 
        cleanName === "employee name" ||
        cleanName.includes("total") ||
        cleanName.includes("summary") ||
        cleanName.includes("average")
      ) {
        continue;
      }

      // Match corporate email using smart Rep List token resolution
      const matchRes = findBestRepListMatch(name);
      let email = matchRes.email;
      let emailMatchSource: PayslipRepData["emailMatchSource"] = matchRes.matchSource !== "none" ? matchRes.matchSource : undefined;
      let emailMatchConfidence = matchRes.confidence;
      let matchedRepListName = matchRes.matchedName;

      if (!email && emailIdx !== -1) {
        email = getVal(emailIdx, "");
        if (email && email.includes("@")) {
          emailMatchSource = "Sheet Column";
          emailMatchConfidence = "high";
        }
      }

      // Fallback to formatted corporate email address (@agmarketingflorida.com)
      if (!email || email === "-" || !email.includes("@")) {
        const cleanSlug = cleanName.replace(/[^a-z0-9]/g, "");
        if (cleanSlug) {
          const parts = cleanName.split(/\s+/).filter(Boolean);
          if (parts.length >= 2) {
            email = `${parts[0]}.${parts[parts.length - 1]}@agmarketingflorida.com`;
          } else {
            email = `${cleanSlug}@agmarketingflorida.com`;
          }
        }
        emailMatchSource = "Generated Fallback";
        emailMatchConfidence = "low";
      }
      const month = tab || (monthIdx !== -1 ? getVal(monthIdx, "June 2026") : "June 2026");

      const daysWorked = getVal(daysWorkedIdx, "30");
      const monthlyPay = getVal(monthlyPayIdx, "$0.00");
      const commission = getVal(commissionIdx, "$0.00");
      const totalSpiffs = getVal(totalSpiffsIdx, "$0.00");
      const topPerformer = getVal(topPerformerIdx, "$0.00");
      const csatBonus = getVal(csatBonusIdx, "$0.00");
      const floorSupport = getVal(floorSupportIdx, "-");
      const totalBonus = getVal(totalBonusIdx, "$0.00");
      const ot = getVal(otIdx, "$0.00");
      const deductions = getVal(deductionsIdx, "$0.00");
      const otherBonus = getVal(otherBonusIdx, "-");
      const total = getVal(totalIdx, "$0.00");
      const bbbValStr = getVal(bbbIdx, "");
      let bbbCount = 1;
      let includeBBB = false;
      let bbbReviewAmount = "$5.00";

      if (bbbValStr && bbbValStr !== "-" && bbbValStr !== "$0.00" && bbbValStr !== "0") {
        const num = parseFloat(bbbValStr.replace(/[^0-9.-]/g, ""));
        if (!isNaN(num) && num > 0) {
          includeBBB = true;
          if (num >= 5) {
            bbbCount = Math.round(num / 5);
            bbbReviewAmount = `$${num.toFixed(2)}`;
          } else {
            bbbCount = Math.round(num);
            bbbReviewAmount = `$${(bbbCount * 5).toFixed(2)}`;
          }
        }
      }

      reps.push({
        id: `payslip-rep-${i}`,
        name,
        email,
        month,
        daysWorked,
        monthlyPay,
        commission,
        totalSpiffs,
        topPerformer,
        csatBonus,
        floorSupport,
        totalBonus,
        ot,
        deductions,
        otherBonus,
        total,
        bbbReviewAmount,
        includeBBBReview: includeBBB,
        bbbCount: bbbCount || 1,
        emailMatchSource,
        emailMatchConfidence,
        matchedRepListName
      });
    }

    return { success: true, reps, tabs: availableTabs, activeTab: tab };
  } catch (err: any) {
    return { success: false, error: err.message || String(err) };
  }
}

/* ==========================================================================
   CALL QC EVALUATION DISPUTE CENTER API
   Spreadsheet ID: 1Q8fRKiYxVVDLOtGp70AwpQkchc7Uiow71dJPJWFDyf8
   Tabs: rawFileDispite1 & Dispute Items
   ========================================================================== */

export const QC_DISPUTE_SHEET_ID = "1Q8fRKiYxVVDLOtGp70AwpQkchc7Uiow71dJPJWFDyf8";

export interface QCDisputeItem {
  rowIndex?: number;
  timestamp: string;
  email: string;
  agentName: string;
  supervisor: string;
  callDate: string;
  callType: string;
  phoneNumber: string;
  orderId: string;
  leadId: string;
  disputeExplanation: string;
  status: "Under review" | "Approved" | "Reconsidered" | "Resolved" | "Denied";
  explanation?: string;
  sentNow?: string;
}

export async function submitQCDispute(
  dispute: {
    email: string;
    agentName: string;
    supervisor: string;
    callDate: string;
    callType: string;
    phoneNumber: string;
    orderId: string;
    leadId: string;
    disputeExplanation: string;
  },
  token: string
): Promise<{ success: boolean; dispute: QCDisputeItem; error?: string }> {
  try {
    const rawHeaders = [
      "Timestamp", "Email Address", "Agent Name", "Supervisor", "Call Date",
      "Call Type", "Phone Number", "Order ID", "Lead ID", "Dispute Explanation"
    ];
    const itemsHeaders = [
      "Timestamp", "Email Address", "Agent Name", "Supervisor", "Call Date",
      "Call Type", "Phone Number", "Order ID", "Lead ID", "Dispute Explanation",
      "Status", "Explanation", "Sent Email Flag", "Resolution Sent Timestamp"
    ];

    await ensureSheetAndHeaders(QC_DISPUTE_SHEET_ID, "rawFileDispute1", rawHeaders, token);
    await ensureSheetAndHeaders(QC_DISPUTE_SHEET_ID, "Dispute Items", itemsHeaders, token);

    const timestamp = new Date().toLocaleString("en-US", { timeZone: "America/New_York" }) + " EST";

    const rawRow = [
      timestamp,
      dispute.email,
      dispute.agentName,
      dispute.supervisor,
      dispute.callDate,
      dispute.callType,
      dispute.phoneNumber,
      dispute.orderId,
      dispute.leadId,
      dispute.disputeExplanation
    ];

    const itemsRow = [
      timestamp,
      dispute.email,
      dispute.agentName,
      dispute.supervisor,
      dispute.callDate,
      dispute.callType,
      dispute.phoneNumber,
      dispute.orderId,
      dispute.leadId,
      dispute.disputeExplanation,
      "Under review", // K: Status
      "",             // L: Explanation
      "No",           // M: Sent Email Flag (Yes/No)
      ""              // N: Resolution Sent Timestamp
    ];

    await appendSheetRow(QC_DISPUTE_SHEET_ID, "rawFileDispute1", rawRow, token);
    await appendSheetRow(QC_DISPUTE_SHEET_ID, "Dispute Items", itemsRow, token);

    const disputeObj: QCDisputeItem = {
      timestamp,
      email: dispute.email,
      agentName: dispute.agentName,
      supervisor: dispute.supervisor,
      callDate: dispute.callDate,
      callType: dispute.callType,
      phoneNumber: dispute.phoneNumber,
      orderId: dispute.orderId,
      leadId: dispute.leadId,
      disputeExplanation: dispute.disputeExplanation,
      status: "Under review",
      explanation: "",
      sentNow: ""
    };

    return { success: true, dispute: disputeObj };
  } catch (err: any) {
    console.error("Failed to submit QC Dispute:", err);
    return { success: false, dispute: null as any, error: err.message || String(err) };
  }
}

export async function getQCDisputes(token: string): Promise<QCDisputeItem[]> {
  try {
    const itemsHeaders = [
      "Timestamp", "Email Address", "Agent Name", "Supervisor", "Call Date",
      "Call Type", "Phone Number", "Order ID", "Lead ID", "Dispute Explanation",
      "Status", "Explanation", "Sent Email Flag", "Resolution Sent Timestamp"
    ];
    await ensureSheetAndHeaders(QC_DISPUTE_SHEET_ID, "Dispute Items", itemsHeaders, token);

    const data = await getSheetValues(QC_DISPUTE_SHEET_ID, "Dispute Items!A1:N1000", token);
    if (!data || data.length < 2) {
      let rawData = await getSheetValues(QC_DISPUTE_SHEET_ID, "rawFileDispute1!A1:J1000", token);
      if (!rawData || rawData.length < 2) {
        rawData = await getSheetValues(QC_DISPUTE_SHEET_ID, "rawFileDispite1!A1:J1000", token);
      }
      if (!rawData || rawData.length < 2) return [];

      const fallbackList: QCDisputeItem[] = [];
      for (let i = 1; i < rawData.length; i++) {
        const row = rawData[i];
        if (!row || row.length === 0) continue;
        fallbackList.push({
          rowIndex: i + 1,
          timestamp: String(row[0] || ""),
          email: String(row[1] || ""),
          agentName: String(row[2] || ""),
          supervisor: String(row[3] || ""),
          callDate: String(row[4] || ""),
          callType: String(row[5] || ""),
          phoneNumber: String(row[6] || ""),
          orderId: String(row[7] || ""),
          leadId: String(row[8] || ""),
          disputeExplanation: String(row[9] || ""),
          status: "Under review",
          explanation: "",
          sentNow: ""
        });
      }
      return fallbackList.reverse();
    }

    const disputes: QCDisputeItem[] = [];
    for (let i = 1; i < data.length; i++) {
      const row = data[i];
      if (!row || row.length === 0) continue;
      const ts = String(row[0] || "");
      if (!ts && !row[2]) continue;

      const rawStatus = String(row[10] || "Under review").trim();
      let status: "Under review" | "Approved" | "Reconsidered" | "Resolved" | "Denied" = "Under review";
      const lowerS = rawStatus.toLowerCase();
      if (lowerS.includes("approve")) status = "Approved";
      else if (lowerS.includes("reconsider")) status = "Reconsidered";
      else if (lowerS.includes("resolv")) status = "Resolved";
      else if (lowerS.includes("deni") || lowerS.includes("deny") || lowerS.includes("denied")) status = "Denied";
      else status = "Under review";

      disputes.push({
        rowIndex: i + 1,
        timestamp: ts,
        email: String(row[1] || ""),
        agentName: String(row[2] || ""),
        supervisor: String(row[3] || ""),
        callDate: String(row[4] || ""),
        callType: String(row[5] || ""),
        phoneNumber: String(row[6] || ""),
        orderId: String(row[7] || ""),
        leadId: String(row[8] || ""),
        disputeExplanation: String(row[9] || ""),
        status,
        explanation: String(row[11] || ""),
        sentNow: String(row[13] || row[14] || row[12] || "")
      });
    }

    return disputes.reverse();
  } catch (err) {
    console.error("Failed to fetch QC Disputes:", err);
    return [];
  }
}

export function getReviewEmailSentTimestamp(date: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const getPart = (type: string) => parts.find(p => p.type === type)?.value || "00";
  let hour = getPart("hour");
  if (hour === "24") hour = "00";
  const month = getPart("month");
  const day = getPart("day");
  const year = getPart("year");
  const minute = getPart("minute");
  const second = getPart("second");

  return `Review Email Sent - ${month}/${day}/${year} ${hour}:${minute}:${second}`;
}

export async function updateQCDisputeResolution(
  params: {
    rowIndex: number;
    status: "Approved" | "Reconsidered" | "Resolved" | "Denied" | "Under review";
    explanation: string;
    sentNow?: string;
  },
  token: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const sentTs = params.sentNow || getReviewEmailSentTimestamp();
    // Column K (Status), L (Explanation), M (Sent Email Flag - Yes), N (Resolution Email Sent Timestamp)
    await updateSheetRange(
      QC_DISPUTE_SHEET_ID,
      `Dispute Items!K${params.rowIndex}:N${params.rowIndex}`,
      [[params.status, params.explanation, "Yes", sentTs]],
      token
    );
    return { success: true };
  } catch (err: any) {
    console.error("Failed to update dispute resolution:", err);
    return { success: false, error: err.message || String(err) };
  }
}

/* ==========================================================================
   CALL DISPUTE CC LIST API
   Spreadsheet ID: 1BMrFqjehyon1-mDZe5hFZHSXdK6qnlRzkGu8Ecvr3pI
   Tab: Call Dispute CC
   Column A: Name | Column B: Email Address
   ========================================================================== */

export interface CallDisputeCCItem {
  name: string;
  email: string;
}

export async function getCallDisputeCCList(token: string): Promise<CallDisputeCCItem[]> {
  try {
    await ensureSheetAndHeaders(
      REFUND_ESCALATION_SHEET_ID,
      "Call Dispute CC",
      ["Name", "Email Address"],
      token
    );

    const data = await getSheetValues(REFUND_ESCALATION_SHEET_ID, "Call Dispute CC!A1:B100", token);
    const defaultList: CallDisputeCCItem[] = [
      { name: "Yenesome Samuel", email: "yenesome.samuel@agmarketingflorida.com" },
      { name: "Luis Centeno", email: "lcenteno@agmarketingflorida.com" },
      { name: "Fritz", email: "fritz@agmarketingflorida.com" },
      { name: "Gabriela Sequeira", email: "gabriela.sequeira@agmarketingflorida.com" },
      { name: "Lucia Kavana", email: "lucia.kavana@agmarketingflorida.com" },
      { name: "Maria Cano", email: "mcano@agmarketingflorida.com" },
      { name: "Sergio Larios", email: "slarios@agmarketingflorida.com" },
      { name: "Carlos Garcia", email: "carlos.garcia@agmarketingflorida.com" }
    ];

    if (!data || data.length < 2) {
      return defaultList;
    }

    const ccList: CallDisputeCCItem[] = [];
    for (let i = 1; i < data.length; i++) {
      const name = String(data[i][0] || "").trim();
      const email = String(data[i][1] || "").trim();
      if (name || email) {
        ccList.push({ name: name || email, email: email || name });
      }
    }
    return ccList.length > 0 ? ccList : defaultList;
  } catch (err) {
    console.warn("Could not fetch Call Dispute CC list:", err);
    return [];
  }
}

export async function saveCallDisputeCCList(
  list: CallDisputeCCItem[],
  token: string
): Promise<void> {
  try {
    await ensureSheetAndHeaders(
      REFUND_ESCALATION_SHEET_ID,
      "Call Dispute CC",
      ["Name", "Email Address"],
      token
    );

    const blankRows = Array.from({ length: 100 }, () => ["", ""]);
    await updateSheetRange(REFUND_ESCALATION_SHEET_ID, "Call Dispute CC!A2:B101", blankRows, token);

    const rows = list.map(item => [item.name.trim(), item.email.trim().toLowerCase()]);
    if (rows.length > 0) {
      await updateSheetRange(REFUND_ESCALATION_SHEET_ID, `Call Dispute CC!A2:B${rows.length + 1}`, rows, token);
    }
  } catch (err) {
    console.error("Failed to save Call Dispute CC list:", err);
    throw err;
  }
}





