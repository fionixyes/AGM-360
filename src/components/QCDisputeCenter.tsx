import React, { useEffect, useMemo, useState } from "react";
import {
  getQCDisputes,
  getRefundEscalationEmails,
  getRepsFromRepList,
  getSupervisorsDetailed,
  QCDispute,
  QCDisputeInput,
  QCDisputeStatus,
  Rep,
  resolveQCDispute,
  sendGmailHTML,
  submitQCDispute
} from "../services/googleService";

interface QCDisputeCenterProps {
  token: string;
  supervisorName: string;
  supervisorEmail: string;
  onAlert: (msg: string, type: "success" | "error" | "info") => void;
}

type ResolutionStatus = Exclude<QCDisputeStatus, "Under Review">;

const emptyForm = (email: string, supervisor: string): QCDisputeInput => ({
  emailAddress: email,
  agentName: "",
  supervisor,
  callDate: "",
  callType: "Save",
  phoneNumber: "",
  orderId: "",
  leadId: "",
  disputeExplanation: ""
});

const escapeHtml = (value: string) => String(value || "")
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;")
  .replace(/'/g, "&#039;");

const displayDate = (value: string) => {
  if (!value) return "N/A";
  const dateOnlyMatch = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const date = dateOnlyMatch
    ? new Date(Number(dateOnlyMatch[1]), Number(dateOnlyMatch[2]) - 1, Number(dateOnlyMatch[3]))
    : new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("en-US", {
    year: "numeric", month: "short", day: "2-digit"
  });
};

const statusClasses = (status: QCDisputeStatus) => {
  if (status === "Approved") return "bg-emerald-100 text-emerald-800 border-emerald-300";
  if (status === "Reconsidered") return "bg-sky-100 text-sky-800 border-sky-300";
  if (status === "Denied") return "bg-rose-100 text-rose-800 border-rose-300";
  return "bg-amber-100 text-amber-900 border-amber-300";
};

function emailShell(title: string, eyebrow: string, body: string, accent = "#4f46e5") {
  return `
    <div style="margin:0;padding:28px;background:#e2e8f0;font-family:Arial,sans-serif;color:#0f172a">
      <div style="max-width:680px;margin:0 auto;background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #cbd5e1;box-shadow:0 12px 30px rgba(15,23,42,.14)">
        <div style="background:#0f172a;padding:26px 30px;border-top:5px solid ${accent}">
          <div style="font-size:11px;letter-spacing:1.8px;text-transform:uppercase;color:#94a3b8;font-weight:700">${escapeHtml(eyebrow)}</div>
          <h1 style="margin:8px 0 0;color:#ffffff;font-size:23px;line-height:1.25">${escapeHtml(title)}</h1>
        </div>
        <div style="padding:28px 30px">${body}</div>
        <div style="padding:16px 30px;background:#f8fafc;border-top:1px solid #e2e8f0;color:#64748b;font-size:12px">
          AGM 360 - Quality Control Dispute Center
        </div>
      </div>
    </div>`;
}

function detailsTable(dispute: QCDisputeInput) {
  const rows = [
    ["Agent", dispute.agentName],
    ["Call Date", displayDate(dispute.callDate)],
    ["Call Type", dispute.callType],
    ["Phone Number", dispute.phoneNumber],
    ["Order ID", dispute.orderId],
    ["Lead ID", dispute.leadId]
  ];
  return `<table role="presentation" style="width:100%;border-collapse:collapse;margin:18px 0">${rows.map(([label, value]) => `
    <tr><td style="padding:10px 12px;background:#f8fafc;border:1px solid #e2e8f0;width:34%;font-size:12px;color:#64748b;font-weight:700;text-transform:uppercase">${escapeHtml(label)}</td>
    <td style="padding:10px 12px;border:1px solid #e2e8f0;font-size:14px;font-weight:700">${escapeHtml(value)}</td></tr>`).join("")}</table>`;
}

function buildSubmissionEmail(dispute: QCDisputeInput) {
  return emailShell(
    `New dispute submitted for ${dispute.agentName}`,
    "New QC evaluation dispute",
    `<p style="margin:0 0 14px;font-size:15px;line-height:1.65">A new QC evaluation dispute was submitted with the following information:</p>
     ${detailsTable(dispute)}
     <div style="padding:16px;border-radius:12px;background:#eef2ff;border-left:4px solid #4f46e5">
       <div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#4338ca;font-weight:800;margin-bottom:7px">Dispute Explanation</div>
       <div style="font-size:14px;line-height:1.65;white-space:pre-wrap">${escapeHtml(dispute.disputeExplanation)}</div>
     </div>
     <p style="margin:20px 0 0;color:#475569;font-size:13px;line-height:1.6">This dispute will be reviewed within 24 to 48 business hours.</p>`,
    "#4f46e5"
  );
}

function buildResolutionEmail(dispute: QCDispute, status: ResolutionStatus, remark: string, editableSummary: string) {
  const accent = status === "Approved" ? "#059669" : status === "Denied" ? "#e11d48" : "#0284c7";
  return emailShell(
    `QC dispute resolution: ${status}`,
    "Final review decision",
    `<div style="padding:16px;border-radius:12px;background:#f8fafc;border:1px solid #e2e8f0;margin-bottom:18px">
       <div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#64748b;font-weight:800;margin-bottom:7px">Original Dispute Explanation</div>
       <div style="font-size:14px;line-height:1.65;white-space:pre-wrap">${escapeHtml(dispute.disputeExplanation)}</div>
     </div>
     <div style="padding:16px;border-radius:12px;background:#f1f5f9;border-left:4px solid ${accent};margin-bottom:18px">
       <div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#475569;font-weight:800;margin-bottom:7px">Summary of Resolution</div>
       <div style="font-size:14px;line-height:1.65;white-space:pre-wrap">${escapeHtml(editableSummary)}</div>
     </div>
     ${detailsTable(dispute)}
     <div style="display:inline-block;padding:8px 14px;border-radius:999px;background:${accent};color:#fff;font-size:12px;font-weight:800;text-transform:uppercase">Status: ${escapeHtml(status)}</div>
     <div style="margin-top:18px;padding:16px;border-radius:12px;background:#fff;border:1px solid #cbd5e1">
       <div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#64748b;font-weight:800;margin-bottom:7px">QC Remark</div>
       <div style="font-size:14px;line-height:1.65;white-space:pre-wrap">${escapeHtml(remark)}</div>
     </div>`,
    accent
  );
}

export default function QCDisputeCenter({ token, supervisorName, supervisorEmail, onAlert }: QCDisputeCenterProps) {
  const [view, setView] = useState<"submit" | "dashboard">("dashboard");
  const [form, setForm] = useState<QCDisputeInput>(() => emptyForm(supervisorEmail, supervisorName));
  const [reps, setReps] = useState<Rep[]>([]);
  const [disputes, setDisputes] = useState<QCDispute[]>([]);
  const [isQCResolver, setIsQCResolver] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selected, setSelected] = useState<QCDispute | null>(null);
  const [search, setSearch] = useState("");
  const [resolutionStatus, setResolutionStatus] = useState<ResolutionStatus>("Approved");
  const [resolutionRemark, setResolutionRemark] = useState("");
  const [resolutionSummary, setResolutionSummary] = useState("");
  const [resolving, setResolving] = useState(false);
  const loadData = async (showLoader = true) => {
    if (!token) return;
    if (showLoader) setLoading(true);
    try {
      const [repResult, supervisors] = await Promise.all([
        getRepsFromRepList(supervisorName, token),
        getSupervisorsDetailed(token)
      ]);
      setReps(repResult.reps || []);
      const current = supervisors.find(item => item.email.toLowerCase().trim() === supervisorEmail.toLowerCase().trim());
      const hasQCPrivilege = !!current?.canResolveQCDisputes;
      setIsQCResolver(hasQCPrivilege);
      // All supervisors should see the dashboard, but only resolvers can act.
      setDisputes(await getQCDisputes(token));
      setView("dashboard");
    } catch (error: any) {
      console.error("QC Dispute Center load failed", error);
      if (showLoader) onAlert(`Unable to load QC disputes: ${error.message || String(error)}`, "error");
    } finally {
      if (showLoader) setLoading(false);
    }
  };

  const refreshDisputes = async (showLoader = true) => {
    setDisputes(await getQCDisputes(token));
  };

  useEffect(() => {
    setForm(previous => ({ ...previous, emailAddress: supervisorEmail, supervisor: supervisorName }));
    loadData();
  }, [token, supervisorEmail, supervisorName]);

  useEffect(() => {
    if (!token || view !== "dashboard") return;
    const interval = window.setInterval(() => {
      refreshDisputes(false);
    }, 20000);
    return () => window.clearInterval(interval);
  }, [token, view]);

  const metrics = useMemo(() => ({
    total: disputes.length,
    approved: disputes.filter(item => item.status === "Approved").length,
    reconsidered: disputes.filter(item => item.status === "Reconsidered").length,
    denied: disputes.filter(item => item.status === "Denied").length,
    pending: disputes.filter(item => item.status === "Under Review").length
  }), [disputes]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return disputes;
    return disputes.filter(item => [item.agentName, item.supervisor, item.orderId, item.leadId, item.phoneNumber, item.status]
      .some(value => String(value).toLowerCase().includes(term)));
  }, [disputes, search]);

  const clearForm = () => setForm(emptyForm(supervisorEmail, supervisorName));

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const required = [form.emailAddress, form.agentName, form.callDate, form.callType, form.phoneNumber, form.orderId, form.leadId, form.disputeExplanation];
    if (required.some(value => !String(value).trim())) {
      onAlert("Complete every required dispute field before submitting.", "info");
      return;
    }

    setSubmitting(true);
    let saved = false;
    try {
      await submitQCDispute(form, token);
      saved = true;
      const refundEscalationEmails = await getRefundEscalationEmails(token);
      await sendGmailHTML(
        supervisorName,
        form.emailAddress,
        `New QC Evaluation Dispute - ${form.agentName}`,
        buildSubmissionEmail(form),
        token,
        refundEscalationEmails.join(", ") || undefined
      );
      onAlert("Dispute submitted and notification email sent successfully.", "success");
      clearForm();
      if (isQCResolver) setView("dashboard");
      await loadData(false);
    } catch (error: any) {
      onAlert(saved
        ? `The dispute was saved, but its notification email failed: ${error.message || String(error)}`
        : `Dispute submission failed: ${error.message || String(error)}`, "error");
      if (saved) await loadData(false);
    } finally {
      setSubmitting(false);
    }
  };

  const openDispute = (dispute: QCDispute, status?: ResolutionStatus) => {
    const nextStatus = status || (dispute.status === "Under Review" ? "Approved" : dispute.status);
    setSelected(dispute);
    setResolutionStatus(nextStatus as ResolutionStatus);
    setResolutionRemark(dispute.resolutionExplanation || "");
    setResolutionSummary(dispute.resolutionEmailContent || `Your QC evaluation dispute has been ${String(nextStatus).toLowerCase()} after review by the Quality Control team.`);
  };

  const handleResolve = async () => {
    if (!selected || !isQCResolver) {
      onAlert("Only supervisors with QC privileges can resolve disputes.", "error");
      return;
    }
    if (!resolutionRemark.trim() || !resolutionSummary.trim()) {
      onAlert("A QC remark and resolution summary are required.", "info");
      return;
    }
    setResolving(true);
    let resolutionSaved = false;
    try {
      const supervisors = await getSupervisorsDetailed(token);
      const stillAuthorized = supervisors.some(item =>
        item.email.toLowerCase().trim() === supervisorEmail.toLowerCase().trim() && item.canResolveQCDisputes
      );
      if (!stillAuthorized) {
        setIsQCResolver(false);
        setView("submit");
        setSelected(null);
        throw new Error("Your QC Dispute resolution privilege is no longer active.");
      }

      await resolveQCDispute(selected.rowIndex, resolutionStatus, resolutionRemark, resolutionSummary, false, supervisorEmail, token);
      resolutionSaved = true;
      const refundEscalationEmails = await getRefundEscalationEmails(token);
      const configuredCc = refundEscalationEmails
        .filter(email => email.toLowerCase() !== selected.emailAddress.toLowerCase());
      await sendGmailHTML(
        supervisorName,
        selected.emailAddress,
        `QC Evaluation Dispute Resolution - ${selected.agentName} - ${resolutionStatus}`,
        buildResolutionEmail(selected, resolutionStatus, resolutionRemark, resolutionSummary),
        token,
        Array.from(new Set(configuredCc)).join(", ") || undefined
      );
      await resolveQCDispute(selected.rowIndex, resolutionStatus, resolutionRemark, resolutionSummary, true, supervisorEmail, token);
      onAlert(`Dispute marked ${resolutionStatus} and resolution email sent.`, "success");
      setSelected(null);
      await loadData(false);
    } catch (error: any) {
      onAlert(resolutionSaved
        ? `Resolution was saved, but the email was not marked as sent: ${error.message || String(error)}`
        : `Unable to resolve dispute: ${error.message || String(error)}`, "error");
      await loadData(false);
    } finally {
      setResolving(false);
    }
  };

  return (
    <div className="rounded-3xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl overflow-hidden animate-fadeIn">
      <div className="p-6 bg-slate-950 border-b border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="text-[10px] uppercase tracking-[0.22em] font-black text-indigo-400">Quality Control Operations</div>
          <h3 className="text-xl font-black mt-1 flex items-center gap-2"><i className="fas fa-balance-scale text-indigo-400" /> QC Evaluation Dispute Center</h3>
          <p className="text-xs text-slate-400 mt-1">Submit evaluation disputes, track decisions in real time, and manage review resolutions.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setView("submit")} className={`px-4 py-2 rounded-xl text-xs font-black ${view === "submit" ? "bg-indigo-600 text-white" : "bg-slate-800 text-slate-300"}`}><i className="fas fa-plus-circle mr-1" /> Submit Dispute</button>
          <button onClick={() => setView("dashboard")} className={`px-4 py-2 rounded-xl text-xs font-black ${view === "dashboard" ? "bg-indigo-600 text-white" : "bg-slate-800 text-slate-300"}`}><i className="fas fa-chart-bar mr-1" /> Dispute Dashboard</button>
          <button onClick={() => loadData()} disabled={loading} className="px-3 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs"><i className={`fas fa-sync ${loading ? "fa-spin" : ""}`} /></button>
        </div>
      </div>

      {loading ? (
        <div className="p-20 text-center text-slate-400"><i className="fas fa-circle-notch fa-spin text-3xl text-indigo-400" /><p className="text-xs font-bold uppercase tracking-wider mt-3">Loading Dispute Registry...</p></div>
      ) : view === "submit" ? (
        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <Field label="Email *"><input type="email" required readOnly value={form.emailAddress} className="qc-input opacity-75" /></Field>
            <Field label="Agent Name *"><select required value={form.agentName} onChange={e => setForm({ ...form, agentName: e.target.value })} className="qc-input"><option value="">-- Choose from Rep List --</option>{reps.map(rep => <option key={`${rep.name}-${rep.rowIndex}`} value={rep.name}>{rep.name}</option>)}</select></Field>
            <Field label="Supervisor"><input readOnly value={form.supervisor} className="qc-input opacity-75" /></Field>
            <Field label="Call Date *"><input type="date" required value={form.callDate} onChange={e => setForm({ ...form, callDate: e.target.value })} className="qc-input" /></Field>
            <Field label="Call Type *"><select required value={form.callType} onChange={e => setForm({ ...form, callType: e.target.value })} className="qc-input"><option>Save</option><option>Cancel/Cancel &amp; Refund</option><option>Refund</option><option>Others</option></select></Field>
            <Field label="Phone Number *"><input required value={form.phoneNumber} onChange={e => setForm({ ...form, phoneNumber: e.target.value })} className="qc-input" /></Field>
            <Field label="Order ID *"><input required value={form.orderId} onChange={e => setForm({ ...form, orderId: e.target.value })} className="qc-input" /></Field>
            <Field label="Lead ID *"><input required value={form.leadId} onChange={e => setForm({ ...form, leadId: e.target.value })} className="qc-input" /></Field>
          </div>
          <Field label="Dispute Explanation *"><textarea required rows={6} value={form.disputeExplanation} onChange={e => setForm({ ...form, disputeExplanation: e.target.value })} placeholder="Include timestamps and the exact reason the evaluation should be reviewed..." className="qc-input resize-y" /></Field>
          {reps.length === 0 && <div className="rounded-xl border border-amber-700 bg-amber-950/40 p-3 text-xs text-amber-200"><i className="fas fa-exclamation-triangle mr-1" /> No agents were found in the Rep List for {supervisorName}.</div>}
          <div className="flex justify-end gap-3 border-t border-slate-800 pt-5">
            <button type="button" onClick={clearForm} className="px-5 py-2.5 rounded-xl border border-slate-700 bg-slate-800 text-xs font-bold">Clear Form</button>
            <button type="submit" disabled={submitting} className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-black"><i className={`fas ${submitting ? "fa-spinner fa-spin" : "fa-paper-plane"} mr-1`} /> Submit Dispute</button>
          </div>
        </form>
      ) : view === "dashboard" ? (
        <div className="p-6 space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <Metric label="Total Submitted" value={metrics.total} color="text-white" />
            <Metric label="Approved" value={metrics.approved} color="text-emerald-400" />
            <Metric label="Reconsidered" value={metrics.reconsidered} color="text-sky-400" />
            <Metric label="Denied" value={metrics.denied} color="text-rose-400" />
            <Metric label="Pending" value={metrics.pending} color="text-amber-400" />
          </div>

          <div className="flex flex-col sm:flex-row gap-3 justify-between">
            <div className="relative flex-1 max-w-xl"><i className="fas fa-search absolute left-3 top-3 text-slate-500 text-xs" /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search agent, supervisor, order, lead or status..." className="qc-input pl-9" /></div>
            <div className={`px-3 py-2 rounded-xl border text-[10px] font-black uppercase tracking-wider ${isQCResolver ? "border-emerald-700 bg-emerald-950/40 text-emerald-300" : "border-slate-700 bg-slate-800 text-slate-400"}`}><i className={`fas ${isQCResolver ? "fa-user-check" : "fa-eye"} mr-1`} /> {isQCResolver ? "QC Resolution Access" : "View-Only Access"}</div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-700">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] tracking-wider"><tr><th className="p-3">Agent</th><th className="p-3">Call</th><th className="p-3">Order / Lead</th><th className="p-3">Submitted By</th><th className="p-3">Status</th><th className="p-3 text-right">Action</th></tr></thead>
              <tbody className="divide-y divide-slate-800">{filtered.map(dispute => (
                <tr key={`${dispute.timestamp}-${dispute.rowIndex}`} onClick={() => openDispute(dispute)} className="bg-slate-900 hover:bg-slate-800/70 cursor-pointer transition-colors">
                  <td className="p-3"><button type="button" className="font-black text-indigo-400 hover:underline">{dispute.agentName}</button><div className="text-[10px] text-slate-500 mt-0.5">{dispute.phoneNumber}</div></td>
                  <td className="p-3"><div className="font-bold">{dispute.callType}</div><div className="text-[10px] text-slate-500">{displayDate(dispute.callDate)}</div></td>
                  <td className="p-3"><div>Order: <b>{dispute.orderId}</b></div><div className="text-slate-500">Lead: {dispute.leadId}</div></td>
                  <td className="p-3"><div>{dispute.supervisor}</div><div className="text-[10px] text-slate-500">{displayDate(dispute.timestamp)}</div></td>
                  <td className="p-3"><span className={`inline-block px-2.5 py-1 rounded-full border text-[9px] font-black uppercase ${statusClasses(dispute.status)}`}>{dispute.status}</span></td>
                  <td className="p-3 text-right">{isQCResolver ? <div className="inline-flex flex-wrap justify-end gap-1"><button type="button" onClick={event => { event.stopPropagation(); openDispute(dispute, "Approved"); }} className="px-2 py-1.5 bg-emerald-800 hover:bg-emerald-700 rounded-lg font-bold">Approve</button><button type="button" onClick={event => { event.stopPropagation(); openDispute(dispute, "Reconsidered"); }} className="px-2 py-1.5 bg-sky-800 hover:bg-sky-700 rounded-lg font-bold">Reconsider</button><button type="button" onClick={event => { event.stopPropagation(); openDispute(dispute, "Denied"); }} className="px-2 py-1.5 bg-rose-900 hover:bg-rose-800 rounded-lg font-bold">Deny</button></div> : <button type="button" onClick={event => { event.stopPropagation(); openDispute(dispute); }} className="px-3 py-1.5 bg-slate-700 hover:bg-indigo-600 rounded-lg font-bold">View Details</button>}</td>
                </tr>
              ))}</tbody>
            </table>
            {filtered.length === 0 && <div className="p-14 text-center text-slate-500 text-xs">No disputes match the current search.</div>}
          </div>

        </div>
      ) : (
        <div className="p-12 text-center text-slate-400 text-xs">QC Dispute Dashboard access is restricted to supervisors with QC resolution privileges.</div>
      )}

      {selected && (
        <div className="fixed inset-0 z-[80] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4" onMouseDown={event => { if (event.target === event.currentTarget && !resolving) setSelected(null); }}>
          <div className="w-full max-w-3xl h-[min(92vh,760px)] max-h-[calc(100vh-2rem)] flex flex-col rounded-3xl bg-slate-900 border border-slate-600 shadow-2xl">
            <div className="flex-shrink-0 p-5 bg-slate-950 border-b border-slate-700 flex justify-between items-start"><div><div className="text-[10px] text-indigo-400 font-black uppercase tracking-widest">Dispute #{selected.rowIndex - 1}</div><h4 className="text-xl font-black mt-1">{selected.agentName}</h4></div><button onClick={() => setSelected(null)} disabled={resolving} className="w-9 h-9 rounded-full bg-slate-800 hover:bg-slate-700"><i className="fas fa-times" /></button></div>
            <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-5">
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">{[["Supervisor", selected.supervisor], ["Call Date", displayDate(selected.callDate)], ["Call Type", selected.callType], ["Phone", selected.phoneNumber], ["Order ID", selected.orderId], ["Lead ID", selected.leadId]].map(([label, value]) => <div key={label} className="rounded-xl bg-slate-950 border border-slate-800 p-3"><div className="text-[9px] uppercase font-black text-slate-500">{label}</div><div className="text-xs font-bold mt-1 break-words">{value}</div></div>)}</div>
              <div className="rounded-xl bg-slate-950 border border-slate-800 p-4"><div className="text-[9px] uppercase font-black text-slate-500 mb-2">Original Dispute Explanation</div><p className="text-sm whitespace-pre-wrap leading-relaxed">{selected.disputeExplanation}</p></div>
              <div className="flex flex-wrap justify-between gap-2"><span className={`px-3 py-1 rounded-full border text-[10px] font-black uppercase ${statusClasses(selected.status)}`}>{selected.status}</span>{selected.resolutionEmailSentTimestamp && <span className="text-[10px] font-bold text-emerald-400">{selected.resolutionEmailSentTimestamp}</span>}</div>
              {selected.resolutionExplanation && <div className="rounded-xl border border-sky-800 bg-sky-950/30 p-4"><div className="text-[9px] uppercase font-black text-sky-400 mb-2">Current QC Remark</div><p className="text-sm whitespace-pre-wrap">{selected.resolutionExplanation}</p></div>}

              {isQCResolver ? <div className="border-t border-slate-700 pt-5 space-y-4"><h5 className="font-black text-sm"><i className="fas fa-gavel text-indigo-400 mr-1" /> Resolve Dispute</h5><div className="grid grid-cols-3 gap-2">{(["Approved", "Reconsidered", "Denied"] as ResolutionStatus[]).map(status => <button key={status} onClick={() => { setResolutionStatus(status); setResolutionSummary(`Your QC evaluation dispute has been ${status.toLowerCase()} after review by the Quality Control team.`); }} className={`py-2 rounded-xl border text-xs font-black ${resolutionStatus === status ? statusClasses(status) : "bg-slate-800 border-slate-700 text-slate-400"}`}>{status}</button>)}</div><Field label="QC Remark *"><textarea rows={3} value={resolutionRemark} onChange={e => setResolutionRemark(e.target.value)} className="qc-input" placeholder="Explain the review findings and final decision..." /></Field><Field label="Editable Resolution Email Summary *"><textarea rows={3} value={resolutionSummary} onChange={e => setResolutionSummary(e.target.value)} className="qc-input" /><span className="text-[10px] text-slate-500">This editable text is inserted into the styled resolution email before sending.</span></Field><div className="sticky bottom-0 flex justify-end gap-2 border-t border-slate-700 bg-slate-900 pt-4 pb-1"><button onClick={() => setSelected(null)} disabled={resolving} className="px-4 py-2 rounded-xl bg-slate-800 text-xs font-bold">Close</button><button onClick={handleResolve} disabled={resolving} className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-black"><i className={`fas ${resolving ? "fa-spinner fa-spin" : "fa-paper-plane"} mr-1`} /> Save &amp; Send Resolution</button></div></div> : <div className="flex justify-end"><button onClick={() => setSelected(null)} className="px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-black">Close</button></div>}
            </div>
          </div>
        </div>
      )}

      <style>{`.qc-input{width:100%;border:1px solid #475569;background:#020617;color:#f8fafc;border-radius:.75rem;padding:.65rem .8rem;font-size:.75rem;outline:none}.qc-input:focus{border-color:#6366f1;box-shadow:0 0 0 2px rgba(99,102,241,.2)}.qc-input option{background:#0f172a}`}</style>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="flex flex-col gap-1.5"><span className="text-[10px] uppercase font-black tracking-wide text-slate-400">{label}</span>{children}</label>;
}

function Metric({ label, value, color }: { label: string; value: number; color: string }) {
  return <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4"><div className={`text-2xl font-black ${color}`}>{value}</div><div className="text-[9px] uppercase tracking-wider font-black text-slate-500 mt-1">{label}</div></div>;
}
