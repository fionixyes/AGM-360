import React, { useState } from "react";
import { Send, ShieldAlert, Layers, Calendar, MapPin, User, FileText, Lock } from "lucide-react";

interface EscalationsFormProps {
  currentRepName: string;
  onAlert: (msg: string, type: "success" | "error" | "info") => void;
}

type FormType = "locate_account" | "third_party";

const USA_STATES = [
  { code: "AL", name: "Alabama" },
  { code: "AK", name: "Alaska" },
  { code: "AZ", name: "Arizona" },
  { code: "AR", name: "Arkansas" },
  { code: "CA", name: "California" },
  { code: "CO", name: "Colorado" },
  { code: "CT", name: "Connecticut" },
  { code: "DE", name: "Delaware" },
  { code: "FL", name: "Florida" },
  { code: "GA", name: "Georgia" },
  { code: "HI", name: "Hawaii" },
  { code: "ID", name: "Idaho" },
  { code: "IL", name: "Illinois" },
  { code: "IN", name: "Indiana" },
  { code: "IA", name: "Iowa" },
  { code: "KS", name: "Kansas" },
  { code: "KY", name: "Kentucky" },
  { code: "LA", name: "Louisiana" },
  { code: "ME", name: "Maine" },
  { code: "MD", name: "Maryland" },
  { code: "MA", name: "Massachusetts" },
  { code: "MI", name: "Michigan" },
  { code: "MN", name: "Minnesota" },
  { code: "MS", name: "Mississippi" },
  { code: "MO", name: "Missouri" },
  { code: "MT", name: "Montana" },
  { code: "NE", name: "Nebraska" },
  { code: "NV", name: "Nevada" },
  { code: "NH", name: "New Hampshire" },
  { code: "NJ", name: "New Jersey" },
  { code: "NM", name: "New Mexico" },
  { code: "NY", name: "New York" },
  { code: "NC", name: "North Carolina" },
  { code: "ND", name: "North Dakota" },
  { code: "OH", name: "Ohio" },
  { code: "OK", name: "Oklahoma" },
  { code: "OR", name: "Oregon" },
  { code: "PA", name: "Pennsylvania" },
  { code: "RI", name: "Rhode Island" },
  { code: "SC", name: "South Carolina" },
  { code: "SD", name: "South Dakota" },
  { code: "TN", name: "Tennessee" },
  { code: "TX", name: "Texas" },
  { code: "UT", name: "Utah" },
  { code: "VT", name: "Vermont" },
  { code: "VA", name: "Virginia" },
  { code: "WA", name: "Washington" },
  { code: "WV", name: "West Virginia" },
  { code: "WI", name: "Wisconsin" },
  { code: "WY", name: "Wyoming" },
];

export default function EscalationsForm({ currentRepName, onAlert }: EscalationsFormProps) {
  const [activeForm, setActiveForm] = useState<FormType>("locate_account");
  const [submitting, setSubmitting] = useState(false);

  // Help Locate Account Request State
  const [locateState, setLocateState] = useState({
    name: "",
    phone: "",
    altPhone: "",
    zipCode: "",
    stateCode: "",
    amountCharged: "",
    dateOfCharge: "",
    notes: ""
  });
  const [bypassDate, setBypassDate] = useState(false);

  // Third Party Escalation State
  const [thirdPartyState, setThirdPartyState] = useState({
    orderNumber: "",
    callerPhone: "",
    crmPhone: "",
    ownerName: "",
    callerName: "",
    email: "",
    reason: "",
    notes: ""
  });

  // Helper to validate and convert field value
  const validateAndGetField = (val: string, fieldName: string, isOptional = false): string => {
    const trimmed = val.trim();
    if (!trimmed && !isOptional) {
      throw new Error(`The field "${fieldName}" is required. Please fill it or enter "NA" to bypass.`);
    }
    return trimmed || "N/A";
  };

  // Format YYYY-MM-DD to MM/DD/YYYY
  const formatChargeDate = (rawDate: string): string => {
    if (bypassDate) return "N/A";
    if (!rawDate) return "N/A";
    const parts = rawDate.split("-");
    if (parts.length === 3) {
      const [year, month, day] = parts;
      return `${month}/${day}/${year}`;
    }
    return rawDate;
  };

  const handleLocateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      // Fetch submittedBy from currentRepName directly
      const submittedBy = currentRepName || "Anonymous Representative";
      
      // Validate all mandatory fields
      const name = validateAndGetField(locateState.name, "Name");
      const phone = validateAndGetField(locateState.phone, "Phone Number");
      const altPhone = validateAndGetField(locateState.altPhone, "Alt Phone Number");
      const zipCode = validateAndGetField(locateState.zipCode, "Zip Code");
      const stateCode = validateAndGetField(locateState.stateCode, "State");
      
      const matchedState = USA_STATES.find(s => s.code === stateCode);
      const stateDisplayStr = matchedState ? `${matchedState.name} (${matchedState.code})` : stateCode;
      
      let finalDateStr = "N/A";
      if (!bypassDate) {
        if (!locateState.dateOfCharge) {
          throw new Error('Please select a "Date of the Charge" or click "Bypass Date (N/A)" to bypass.');
        }
        finalDateStr = formatChargeDate(locateState.dateOfCharge);
      }

      const amountCharged = validateAndGetField(locateState.amountCharged, "Amount Charged");
      const notes = locateState.notes.trim() || "N/A";

      // Build text message
      const text = `🚨 *HELP LOCATE ACCOUNT REQUEST* 🚨
━━━━━━━━━━━━━━━━━━━━━
✍️ *Submitted By:* ${submittedBy}
👤 *Name:* ${name}
📞 *Phone Number:* ${phone}
📱 *Alt Phone:* ${altPhone}
📍 *Zip Code:* ${zipCode}
🇺🇸 *State:* ${stateDisplayStr}
💳 *Amount Charged:* ${amountCharged}
📅 *Date of the Charge:* ${finalDateStr}
📝 *Notes:* ${notes}
━━━━━━━━━━━━━━━━━━━━━
_Submitted via AGM 360 Workspace_`;

      const response = await fetch("/api/cs-escalation-webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });

      if (response.ok) {
        onAlert("Help Locate Account Request sent to retention chat successfully!", "success");
        // Reset form
        setLocateState({
          name: "",
          phone: "",
          altPhone: "",
          zipCode: "",
          stateCode: "",
          amountCharged: "",
          dateOfCharge: "",
          notes: ""
        });
        setBypassDate(false);
      } else {
        const errText = await response.text();
        throw new Error(`Failed to deliver: ${response.status} - ${errText}`);
      }
    } catch (err: any) {
      console.error(err);
      onAlert(err.message, "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleThirdPartySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      // Fetch submittedBy from currentRepName directly
      const submittedBy = currentRepName || "Anonymous Representative";

      // Validate all mandatory fields
      const orderNumber = validateAndGetField(thirdPartyState.orderNumber, "Order Number");
      const callerPhone = validateAndGetField(thirdPartyState.callerPhone, "Caller's Phone Number");
      const crmPhone = validateAndGetField(thirdPartyState.crmPhone, "CRM Phone Number");
      const ownerName = validateAndGetField(thirdPartyState.ownerName, "Account Owner’s Name");
      const callerName = validateAndGetField(thirdPartyState.callerName, "Name of Caller");
      const email = validateAndGetField(thirdPartyState.email, "Email Address");
      const reason = validateAndGetField(thirdPartyState.reason, "Reason");
      const notes = thirdPartyState.notes.trim() || "N/A";

      // Build text message
      const text = `⚠️ *THIRD PARTY ESCALATION* ⚠️
━━━━━━━━━━━━━━━━━━━━━
✍️ *Submitted By:* ${submittedBy}
📦 *Order Number:* ${orderNumber}
📞 *Caller's Phone Number:* ${callerPhone}
📱 *CRM Phone Number:* ${crmPhone}
👤 *Account Owner:* ${ownerName}
🗣️ *Name of Caller:* ${callerName}
📧 *Email Address:* ${email}
❗ *Reason:* ${reason}
📝 *Notes:* ${notes}
━━━━━━━━━━━━━━━━━━━━━
_Submitted via AGM 360 Workspace_`;

      const response = await fetch("/api/cs-escalation-webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });

      if (response.ok) {
        onAlert("Third Party Escalation sent to retention chat successfully!", "success");
        // Reset form
        setThirdPartyState({
          orderNumber: "",
          callerPhone: "",
          crmPhone: "",
          ownerName: "",
          callerName: "",
          email: "",
          reason: "",
          notes: ""
        });
      } else {
        const errText = await response.text();
        throw new Error(`Failed to deliver: ${response.status} - ${errText}`);
      }
    } catch (err: any) {
      console.error(err);
      onAlert(err.message, "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div id="cs-escalations-panel" className="bg-slate-950 text-slate-100 border-2 border-indigo-500 rounded-3xl p-6 shadow-2xl shadow-indigo-500/10 w-full mx-auto font-sans flex flex-col gap-6 animate-fadeIn">
      
      {/* Header Info */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center border-b border-indigo-950/60 pb-4 gap-4">
        <div>
          <h3 className="text-xl font-extrabold text-indigo-400 tracking-tight flex items-center gap-2.5">
            <Layers className="w-5 h-5 text-indigo-500 animate-pulse" /> CS Rep Escalations Portal
          </h3>
          <p className="text-xs text-slate-400 mt-1 font-bold">
            Fill quick escalation forms to forward requests directly to the Retention Group Chat.
          </p>
        </div>
        
        {/* Sub-form tab swappers */}
        <div className="flex bg-slate-900 p-1 rounded-2xl border border-slate-850 self-stretch md:self-auto justify-stretch">
          <button
            onClick={() => setActiveForm("locate_account")}
            className={`flex-1 md:flex-initial py-2 px-4 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              activeForm === "locate_account"
                ? "bg-slate-950 text-indigo-400 shadow-sm border border-indigo-900/40"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            🔍 Locate Account
          </button>
          <button
            onClick={() => setActiveForm("third_party")}
            className={`flex-1 md:flex-initial py-2 px-4 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              activeForm === "third_party"
                ? "bg-slate-950 text-indigo-400 shadow-sm border border-indigo-900/40"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            ⚠️ Third Party
          </button>
        </div>
      </div>

      {/* Info notice about bypassing */}
      <div className="bg-slate-900 p-4 rounded-2xl border border-slate-850 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-indigo-500 shrink-0 mt-0.5" />
        <div className="text-xs leading-normal">
          <strong className="block text-slate-200">Guidelines for Escalation Submissions:</strong>
          <p className="text-slate-400 mt-0.5">
            All fields marked with an asterisk (<span className="text-rose-500">*</span>) are mandatory. 
            If certain mandatory information is unavailable, you can bypass by entering <strong className="text-indigo-500 dark:text-indigo-400">"NA"</strong> or <strong className="text-indigo-500 dark:text-indigo-400">"N/A"</strong> in those fields.
          </p>
        </div>
      </div>

      {/* Form content */}
      <div className="bg-slate-900 border border-slate-850 rounded-2xl p-6">
        
        {activeForm === "locate_account" ? (
          <form onSubmit={handleLocateSubmit} className="space-y-4">
            <h4 className="text-sm font-extrabold text-sky-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <span>🔍 Help Locate Account Request</span>
            </h4>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              
              {/* Rep Name Locked Field */}
              <div className="md:col-span-2 animate-fadeIn">
                <label className="block text-xs font-black text-slate-400 uppercase mb-1.5 flex items-center gap-1">
                  <User className="w-3.5 h-3.5 text-indigo-500" /> Submitted By (CS Rep)
                </label>
                <div className="flex items-center gap-3 bg-indigo-955/40 p-3.5 rounded-xl border border-indigo-900/60">
                  <span className="p-2.5 bg-indigo-900/60 rounded-xl text-indigo-400">
                    <Lock className="w-4 h-4" />
                  </span>
                  <div>
                    <span className="block text-[10px] uppercase font-black tracking-wider text-indigo-500">Authorized Profile</span>
                    <strong className="font-extrabold text-slate-100 text-sm">
                      {currentRepName || "Pending Authorization..."}
                    </strong>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-black text-slate-400 uppercase mb-1.5">
                  Account Owner Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={locateState.name}
                  onChange={(e) => setLocateState({ ...locateState, name: e.target.value })}
                  placeholder="Enter Account Name"
                  className="w-full p-3 bg-slate-950 border border-slate-850 rounded-xl text-xs font-bold text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-slate-400 uppercase mb-1.5">
                  Phone Number <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={locateState.phone}
                  onChange={(e) => setLocateState({ ...locateState, phone: e.target.value })}
                  placeholder="Enter Phone Number"
                  className="w-full p-3 bg-slate-950 border border-slate-850 rounded-xl text-xs font-bold text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-slate-400 uppercase mb-1.5">
                  Alt Phone Number <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={locateState.altPhone}
                  onChange={(e) => setLocateState({ ...locateState, altPhone: e.target.value })}
                  placeholder="Enter Alt Phone Number"
                  className="w-full p-3 bg-slate-950 border border-slate-850 rounded-xl text-xs font-bold text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-slate-400 uppercase mb-1.5">
                  Zip Code <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={locateState.zipCode}
                  onChange={(e) => setLocateState({ ...locateState, zipCode: e.target.value })}
                  placeholder="Enter Zip Code"
                  className="w-full p-3 bg-slate-950 border border-slate-850 rounded-xl text-xs font-bold text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>

              {/* USA State Dropdown Field with Code in Front */}
              <div>
                <label className="block text-xs font-black text-slate-400 uppercase mb-1.5 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-indigo-500" /> State <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={locateState.stateCode}
                  onChange={(e) => setLocateState({ ...locateState, stateCode: e.target.value })}
                  className="w-full p-3 bg-slate-950 border border-slate-850 rounded-xl text-xs font-bold text-white focus:outline-none focus:border-indigo-500"
                >
                  <option value="">-- Select State --</option>
                  <option value="NA">NA - Bypass State</option>
                  {USA_STATES.map((state) => (
                    <option key={state.code} value={state.code} className="bg-slate-950">
                      {state.code} - {state.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-black text-slate-400 uppercase mb-1.5">
                  Amount Charged <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={locateState.amountCharged}
                  onChange={(e) => setLocateState({ ...locateState, amountCharged: e.target.value })}
                  placeholder="Enter Amount Charged"
                  className="w-full p-3 bg-slate-950 border border-slate-850 rounded-xl text-xs font-bold text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>

              {/* Date of the Charge Calendar picker/date field */}
              <div className="md:col-span-2">
                <div className="flex justify-between items-center mb-1.5">
                  <label className="text-xs font-black text-slate-400 uppercase flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-indigo-500" /> Date of the Charge <span className="text-rose-500">*</span>
                  </label>
                  <label className="flex items-center gap-1 text-xs font-bold text-indigo-450 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={bypassDate}
                      onChange={(e) => setBypassDate(e.target.checked)}
                      className="rounded border-slate-800 text-indigo-500 focus:ring-indigo-500 cursor-pointer bg-slate-950"
                    />
                    <span>Bypass Date (N/A)</span>
                  </label>
                </div>
                
                {!bypassDate ? (
                  <input
                    type="date"
                    required
                    value={locateState.dateOfCharge}
                    onChange={(e) => setLocateState({ ...locateState, dateOfCharge: e.target.value })}
                    className="w-full p-3 bg-slate-950 border border-slate-850 rounded-xl text-xs font-bold text-white focus:outline-none focus:border-indigo-500"
                    style={{ colorScheme: "dark" }}
                  />
                ) : (
                  <div className="p-3 bg-slate-950 border border-dashed border-slate-850 rounded-xl text-xs font-bold text-slate-500 italic">
                    Date Bypassed (will submit as N/A)
                  </div>
                )}
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-black text-slate-400 uppercase mb-1.5">
                  Notes <span className="text-slate-500 font-medium lowercase">(Optional)</span>
                </label>
                <textarea
                  value={locateState.notes}
                  onChange={(e) => setLocateState({ ...locateState, notes: e.target.value })}
                  placeholder="Provide additional details or context..."
                  rows={3}
                  className="w-full p-3 bg-slate-950 border border-slate-850 rounded-xl text-xs font-bold text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            {/* High Visibility Submit to Retention Group Button */}
            <div className="pt-4 border-t border-slate-850">
              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white text-sm font-black py-4 px-6 rounded-2xl transition-all shadow-lg hover:shadow-indigo-500/20 active:scale-[0.99] flex items-center justify-center gap-2.5 cursor-pointer border-2 border-indigo-400 dark:border-indigo-600"
              >
                <Send className="w-5 h-5 animate-bounce" />
                {submitting ? "Sending Escalation..." : "Submit Escalation to Retention Group Chat"}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleThirdPartySubmit} className="space-y-4">
            <h4 className="text-sm font-extrabold text-amber-450 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <span>⚠️ Third Party Escalation</span>
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              
              {/* Rep Name Locked Field */}
              <div className="md:col-span-2 animate-fadeIn">
                <label className="block text-xs font-black text-slate-400 uppercase mb-1.5 flex items-center gap-1">
                  <User className="w-3.5 h-3.5 text-amber-500" /> Submitted By (CS Rep)
                </label>
                <div className="flex items-center gap-3 bg-amber-950/40 p-3.5 rounded-xl border border-amber-900/50">
                  <span className="p-2.5 bg-amber-900/50 rounded-xl text-amber-400">
                    <Lock className="w-4 h-4" />
                  </span>
                  <div>
                    <span className="block text-[10px] uppercase font-black tracking-wider text-amber-450">Authorized Profile</span>
                    <strong className="font-extrabold text-slate-100 text-sm">
                      {currentRepName || "Pending Authorization..."}
                    </strong>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-black text-slate-400 uppercase mb-1.5">
                  Order Number <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={thirdPartyState.orderNumber}
                  onChange={(e) => setThirdPartyState({ ...thirdPartyState, orderNumber: e.target.value })}
                  placeholder="Enter Order Number"
                  className="w-full p-3 bg-slate-950 border border-slate-850 rounded-xl text-xs font-bold text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-slate-400 uppercase mb-1.5">
                  Caller's Phone Number <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={thirdPartyState.callerPhone}
                  onChange={(e) => setThirdPartyState({ ...thirdPartyState, callerPhone: e.target.value })}
                  placeholder="Enter Caller's Phone Number"
                  className="w-full p-3 bg-slate-950 border border-slate-850 rounded-xl text-xs font-bold text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-slate-400 uppercase mb-1.5">
                  CRM Phone Number <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={thirdPartyState.crmPhone}
                  onChange={(e) => setThirdPartyState({ ...thirdPartyState, crmPhone: e.target.value })}
                  placeholder="Enter CRM Phone Number"
                  className="w-full p-3 bg-slate-950 border border-slate-850 rounded-xl text-xs font-bold text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-slate-400 uppercase mb-1.5 flex items-center gap-1">
                  <User className="w-3.5 h-3.5 text-amber-500" /> Account Owner’s Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={thirdPartyState.ownerName}
                  onChange={(e) => setThirdPartyState({ ...thirdPartyState, ownerName: e.target.value })}
                  placeholder="Enter Account Owner Name"
                  className="w-full p-3 bg-slate-950 border border-slate-850 rounded-xl text-xs font-bold text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-slate-400 uppercase mb-1.5 flex items-center gap-1">
                  <User className="w-3.5 h-3.5 text-amber-500" /> Name of Caller <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={thirdPartyState.callerName}
                  onChange={(e) => setThirdPartyState({ ...thirdPartyState, callerName: e.target.value })}
                  placeholder="Enter Name of Caller"
                  className="w-full p-3 bg-slate-950 border border-slate-850 rounded-xl text-xs font-bold text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-slate-400 uppercase mb-1.5">
                  Email Address <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={thirdPartyState.email}
                  onChange={(e) => setThirdPartyState({ ...thirdPartyState, email: e.target.value })}
                  placeholder="Enter Email Address"
                  className="w-full p-3 bg-slate-950 border border-slate-850 rounded-xl text-xs font-bold text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-black text-slate-400 uppercase mb-1.5 flex items-center gap-1">
                  <FileText className="w-3.5 h-3.5 text-amber-500" /> Reason <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={thirdPartyState.reason}
                  onChange={(e) => setThirdPartyState({ ...thirdPartyState, reason: e.target.value })}
                  placeholder="Enter Reason for Escalation"
                  className="w-full p-3 bg-slate-950 border border-slate-850 rounded-xl text-xs font-bold text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-black text-slate-400 uppercase mb-1.5">
                  Notes <span className="text-slate-500 font-medium lowercase">(Optional)</span>
                </label>
                <textarea
                  value={thirdPartyState.notes}
                  onChange={(e) => setThirdPartyState({ ...thirdPartyState, notes: e.target.value })}
                  placeholder="Provide additional details or context..."
                  rows={3}
                  className="w-full p-3 bg-slate-950 border border-slate-850 rounded-xl text-xs font-bold text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            {/* High Visibility Submit to Retention Group Button */}
            <div className="pt-4 border-t border-slate-850">
              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-white text-sm font-black py-4 px-6 rounded-2xl transition-all shadow-lg hover:shadow-amber-500/20 active:scale-[0.99] flex items-center justify-center gap-2.5 cursor-pointer border-2 border-amber-400 dark:border-amber-500"
              >
                <Send className="w-5 h-5 animate-bounce" />
                {submitting ? "Sending Escalation..." : "Submit Escalation to Retention Group Chat"}
              </button>
            </div>
          </form>
        )}

      </div>
    </div>
  );
}
