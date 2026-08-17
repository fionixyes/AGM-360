import React, { useState, useEffect } from "react";
import { getSupervisorsDetailed, saveSupervisorsList, SupervisorDetailed } from "../services/googleService";

interface SupervisorsManagementProps {
  token: string;
  onAlert: (msg: string, type: "success" | "error" | "info") => void;
}

export default function SupervisorsManagement({ token, onAlert }: SupervisorsManagementProps) {
  const [loading, setLoading] = useState(false);
  const [admins, setAdmins] = useState<SupervisorDetailed[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  
  // Create state
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("agm360");
  const [newSignature, setNewSignature] = useState("");
  const [newSignatureImage, setNewSignatureImage] = useState<string>("");
  const [newCanAccessPayslip, setNewCanAccessPayslip] = useState<boolean>(false);
  const [newCanResolveQCDisputes, setNewCanResolveQCDisputes] = useState<boolean>(false);
  const [regLoading, setRegLoading] = useState(false);

  // Edit state
  const [editingAdmin, setEditingAdmin] = useState<SupervisorDetailed | null>(null);
  const [editName, setEditName] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [editSignature, setEditSignature] = useState("");
  const [editSignatureImage, setEditSignatureImage] = useState<string>("");
  const [editCanAccessPayslip, setEditCanAccessPayslip] = useState<boolean>(false);
  const [editCanResolveQCDisputes, setEditCanResolveQCDisputes] = useState<boolean>(false);
  const [editLoading, setEditLoading] = useState(false);

  // The Primary Administrator who cannot be deleted or have their email edited
  const PRIMARY_ADMIN_EMAIL = "yenesome.samuel@agmarketingflorida.com";

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = error => reject(error);
    });
  };

  const fetchAdmins = async () => {
    setLoading(true);
    try {
      const list = await getSupervisorsDetailed(token);
      setAdmins(list);
    } catch (err: any) {
      console.error(err);
      onAlert("Failed to load administrators list: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdmins();
  }, [token]);

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newName.trim();
    const email = newEmail.trim().toLowerCase();
    const password = newPassword.trim() || "agm360";
    const signature = newSignature.trim();

    if (!name || !email) {
      onAlert("Name and corporate email are required to register an administrator.", "info");
      return;
    }

    if (!email.endsWith("@agmarketingflorida.com")) {
      onAlert("Administrators must use corporate @agmarketingflorida.com emails.", "error");
      return;
    }

    setRegLoading(true);
    try {
      if (admins.some(a => a.email.toLowerCase() === email)) {
        throw new Error(`An administrator with the email "${email}" is already registered.`);
      }

      // Default access for Maria Cano, Diego Abud, and System Owner
      const isDefaultPayslip = 
        email === "mcano@agmarketingflorida.com" || 
        email === "diego@agmarketingflorida.com" || 
        email === PRIMARY_ADMIN_EMAIL.toLowerCase();

      const canAccessPayslip = newCanAccessPayslip || isDefaultPayslip;

      const updatedList: SupervisorDetailed[] = [
        ...admins, 
        { name, email, password, signature, signatureImage: newSignatureImage, canAccessPayslip, canResolveQCDisputes: newCanResolveQCDisputes }
      ];
      await saveSupervisorsList(updatedList, token);

      setNewName("");
      setNewEmail("");
      setNewPassword("agm360");
      setNewSignature("");
      setNewSignatureImage("");
      setNewCanAccessPayslip(false);
      setNewCanResolveQCDisputes(false);
      onAlert(`Administrator "${name}" registered successfully!`, "success");
      await fetchAdmins();
    } catch (err: any) {
      onAlert(err.message, "error");
    } finally {
      setRegLoading(false);
    }
  };

  const handleEditClick = (admin: SupervisorDetailed) => {
    setEditingAdmin(admin);
    setEditName(admin.name);
    setEditPassword(admin.password || "");
    setEditSignature(admin.signature || "");
    setEditSignatureImage(admin.signatureImage || "");
    setEditCanAccessPayslip(admin.canAccessPayslip || false);
    setEditCanResolveQCDisputes(admin.canResolveQCDisputes || false);
  };

  const handleUpdateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAdmin) return;

    const name = editName.trim();
    const password = editPassword.trim();
    const signature = editSignature.trim();

    if (!name) {
      onAlert("Admin name cannot be blank.", "info");
      return;
    }

    setEditLoading(true);
    try {
      const updatedList = admins.map(admin => {
        if (admin.email.toLowerCase() === editingAdmin.email.toLowerCase()) {
          return {
            ...admin,
            name,
            password: password || "agm360",
            signature,
            signatureImage: editSignatureImage,
            canAccessPayslip: editCanAccessPayslip,
            canResolveQCDisputes: editCanResolveQCDisputes
          };
        }
        return admin;
      });

      await saveSupervisorsList(updatedList, token);
      onAlert(`Administrator "${editingAdmin.email}" updated successfully.`, "success");
      setEditingAdmin(null);
      await fetchAdmins();
    } catch (err: any) {
      onAlert("Failed to update: " + err.message, "error");
    } finally {
      setEditLoading(false);
    }
  };

  const handleTogglePayslipAccess = async (targetAdmin: SupervisorDetailed) => {
    const nextAccess = !targetAdmin.canAccessPayslip;
    setLoading(true);
    try {
      const updatedList = admins.map(admin => {
        if (admin.email.toLowerCase() === targetAdmin.email.toLowerCase()) {
          return { ...admin, canAccessPayslip: nextAccess };
        }
        return admin;
      });
      await saveSupervisorsList(updatedList, token);
      onAlert(
        `Payslip Generator access for "${targetAdmin.name}" (${targetAdmin.email}) has been ${nextAccess ? "GRANTED" : "REVOKED"}.`,
        nextAccess ? "success" : "info"
      );
      await fetchAdmins();
    } catch (err: any) {
      onAlert("Failed to update payslip access: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const handleToggleQCDisputeAccess = async (targetAdmin: SupervisorDetailed) => {
    const nextAccess = !targetAdmin.canResolveQCDisputes;
    setLoading(true);
    try {
      const updatedList = admins.map(admin => admin.email.toLowerCase() === targetAdmin.email.toLowerCase()
        ? { ...admin, canResolveQCDisputes: nextAccess }
        : admin
      );
      await saveSupervisorsList(updatedList, token);
      onAlert(
        `QC Dispute resolution access for "${targetAdmin.name}" has been ${nextAccess ? "GRANTED" : "REVOKED"}.`,
        nextAccess ? "success" : "info"
      );
      await fetchAdmins();
    } catch (err: any) {
      onAlert("Failed to update QC Dispute access: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteAdmin = async (adminToDelete: SupervisorDetailed) => {
    if (adminToDelete.email.toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase()) {
      onAlert("Lock Protection: The Primary System Administrator account cannot be removed.", "error");
      return;
    }

    if (!confirm(`Are you sure you want to permanently revoke administrator privileges for "${adminToDelete.name}" (${adminToDelete.email})?`)) {
      return;
    }

    setLoading(true);
    try {
      const updatedList = admins.filter(admin => admin.email.toLowerCase() !== adminToDelete.email.toLowerCase());
      await saveSupervisorsList(updatedList, token);
      onAlert(`Administrator "${adminToDelete.name}" revoked successfully.`, "success");
      await fetchAdmins();
    } catch (err: any) {
      onAlert("Failed to revoke privileges: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const filteredAdmins = admins.filter(admin => {
    const term = searchTerm.toLowerCase();
    return (
      admin.name.toLowerCase().includes(term) ||
      admin.email.toLowerCase().includes(term) ||
      (admin.signature && admin.signature.toLowerCase().includes(term))
    );
  });

  return (
    <div id="supervisors-management" className="bg-white dark:bg-slate-900 border-2 border-rose-600 rounded-3xl p-6 shadow-xl font-sans text-slate-800 dark:text-slate-100">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b-3 border-rose-600 pb-4 mb-6 gap-4">
        <div>
          <h2 className="text-2xl font-black font-display text-rose-600 flex items-center gap-2">
            <i className="fas fa-user-shield text-rose-600" /> Admin & Supervisor Registry
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Exclusive System Authority: Manage credentials, signatures, Payslip access, and QC Dispute resolution privileges.
          </p>
        </div>
        <button
          onClick={fetchAdmins}
          disabled={loading}
          className="bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-650 dark:text-rose-400 font-bold text-xs py-2 px-4 rounded-xl border border-rose-250 dark:border-rose-900 transition-colors cursor-pointer self-stretch sm:self-auto flex items-center justify-center gap-1.5"
        >
          {loading ? <i className="fas fa-spinner fa-spin" /> : <i className="fas fa-sync" />}{" "}
          Reload Admins
        </button>
      </div>

      {/* BLOCK 1: REGISTER NEW ADMIN */}
      {!editingAdmin ? (
        <form onSubmit={handleAddAdmin} className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 mb-8 text-left">
          <h3 className="font-extrabold text-slate-700 dark:text-slate-300 text-sm mb-4 uppercase tracking-wide flex items-center gap-1.5">
            <i className="fas fa-plus text-rose-500" /> Add Corporate Administrator
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-4">
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-bold uppercase text-slate-400">Admin Name *</label>
              <input
                type="text"
                value={newName}
                onChange={e => setNewName(e.target.value)}
                placeholder="e.g. Samuel Yenesome"
                required
                className="p-3 border-2 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl text-xs font-semibold focus:border-rose-500 outline-none"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-bold uppercase text-slate-400">Corporate Email *</label>
              <input
                type="email"
                value={newEmail}
                onChange={e => setNewEmail(e.target.value)}
                placeholder="samuel@agmarketingflorida.com"
                required
                className="p-3 border-2 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl text-xs font-semibold focus:border-rose-500 outline-none"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-bold uppercase text-slate-400">Console Key/Password *</label>
              <input
                type="password"
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                placeholder="Default is agm360"
                className="p-3 border-2 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl text-xs font-semibold focus:border-rose-500 outline-none"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-bold uppercase text-slate-400">Signature Text (Optional)</label>
              <input
                type="text"
                value={newSignature}
                onChange={e => setNewSignature(e.target.value)}
                placeholder="e.g. /S/ Samuel Y."
                className="p-3 border-2 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl text-xs font-semibold focus:border-rose-500 outline-none"
              />
            </div>
            
            {/* Image Signature File Upload */}
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-bold uppercase text-slate-400">Image Signature (Optional)</label>
              <div className="flex items-center gap-2 border-2 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-1.5">
                <input
                  type="file"
                  accept="image/*"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file) setNewSignatureImage(await fileToBase64(file));
                  }}
                  className="text-xs text-slate-500 file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:text-[11px] file:font-extrabold file:bg-rose-50 file:text-rose-700 dark:file:bg-rose-950 dark:file:text-rose-300 hover:file:bg-rose-100 cursor-pointer w-full"
                />
                {newSignatureImage && (
                  <img src={newSignatureImage} alt="Signature Preview" className="h-7 max-w-[80px] object-contain border rounded p-0.5 bg-white shrink-0" />
                )}
              </div>
            </div>

            {/* Payslip Access Checkbox */}
            <div className="flex flex-col justify-center gap-1 bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 rounded-xl p-3">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newCanAccessPayslip}
                  onChange={e => setNewCanAccessPayslip(e.target.checked)}
                  className="w-4 h-4 text-rose-600 rounded focus:ring-rose-500"
                />
                <span className="text-xs font-extrabold text-slate-800 dark:text-slate-200">
                  <i className="fas fa-file-invoice-dollar text-indigo-600 mr-1" /> Grant Payslip Generator Access
                </span>
              </label>
              <span className="text-[10px] text-slate-400">Allows generating & sending employee payslips</span>
            </div>

            <div className="flex flex-col justify-center gap-1 bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 rounded-xl p-3">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newCanResolveQCDisputes}
                  onChange={e => setNewCanResolveQCDisputes(e.target.checked)}
                  className="w-4 h-4 text-rose-600 rounded focus:ring-rose-500"
                />
                <span className="text-xs font-extrabold text-slate-800 dark:text-slate-200">
                  <i className="fas fa-gavel text-violet-600 mr-1" /> Grant QC Dispute Resolution Access
                </span>
              </label>
              <span className="text-[10px] text-slate-400">Allows approving, reconsidering, or denying disputes</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={regLoading}
            className="bg-rose-600 hover:bg-rose-700 text-white font-bold py-3 px-6 rounded-xl text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-sm disabled:opacity-50"
          >
            {regLoading ? <i className="fas fa-spinner fa-spin" /> : <i className="fas fa-user-plus" />}{" "}
            Authorize Administrator Access
          </button>
        </form>
      ) : (
        /* BLOCK 2: EDIT EXISTING ADMIN */
        <form onSubmit={handleUpdateAdmin} className="bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/60 rounded-2xl p-6 mb-8 text-left">
          <h3 className="font-extrabold text-rose-700 dark:text-rose-400 text-sm mb-4 uppercase tracking-wide flex items-center gap-1.5">
            <i className="fas fa-edit" /> Edit Administrator Profile: {editingAdmin.email}
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-4">
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-bold uppercase text-rose-600 dark:text-rose-400">Admin Name *</label>
              <input
                type="text"
                value={editName}
                onChange={e => setEditName(e.target.value)}
                required
                className="p-3 border-2 border-rose-200 dark:border-rose-900 bg-white dark:bg-slate-900 rounded-xl text-xs font-semibold focus:border-rose-500 outline-none"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-bold uppercase text-rose-600 dark:text-rose-400">Console Key/Password</label>
              <input
                type="password"
                value={editPassword}
                onChange={e => setEditPassword(e.target.value)}
                placeholder="Leave blank or change"
                className="p-3 border-2 border-rose-200 dark:border-rose-900 bg-white dark:bg-slate-900 rounded-xl text-xs font-semibold focus:border-rose-500 outline-none"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-bold uppercase text-rose-600 dark:text-rose-400">Signature Text</label>
              <input
                type="text"
                value={editSignature}
                onChange={e => setEditSignature(e.target.value)}
                placeholder="e.g. /S/ Admin"
                className="p-3 border-2 border-rose-200 dark:border-rose-900 bg-white dark:bg-slate-900 rounded-xl text-xs font-semibold focus:border-rose-500 outline-none"
              />
            </div>

            {/* Image Signature Edit */}
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-bold uppercase text-rose-600 dark:text-rose-400">Image Signature (Optional)</label>
              <div className="flex items-center gap-2 border-2 border-rose-200 dark:border-rose-900 bg-white dark:bg-slate-900 rounded-xl p-1.5">
                <input
                  type="file"
                  accept="image/*"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file) setEditSignatureImage(await fileToBase64(file));
                  }}
                  className="text-xs text-slate-500 file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:text-[11px] file:font-extrabold file:bg-rose-100 file:text-rose-800 dark:file:bg-rose-900 dark:file:text-rose-200 hover:file:bg-rose-200 cursor-pointer w-full"
                />
                {editSignatureImage && (
                  <div className="flex items-center gap-1 shrink-0">
                    <img src={editSignatureImage} alt="Sig" className="h-7 max-w-[80px] object-contain border rounded p-0.5 bg-white" />
                    <button 
                      type="button" 
                      onClick={() => setEditSignatureImage("")}
                      className="text-red-500 hover:text-red-700 text-xs px-1"
                      title="Clear Image Signature"
                    >
                      <i className="fas fa-times" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Payslip Access Toggle */}
            <div className="flex flex-col justify-center gap-1 bg-white dark:bg-slate-900 border-2 border-rose-200 dark:border-rose-900 rounded-xl p-3">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editCanAccessPayslip}
                  onChange={e => setEditCanAccessPayslip(e.target.checked)}
                  className="w-4 h-4 text-rose-600 rounded focus:ring-rose-500"
                />
                <span className="text-xs font-extrabold text-slate-800 dark:text-slate-200">
                  <i className="fas fa-file-invoice-dollar text-indigo-600 mr-1" /> Grant Payslip Generator Access
                </span>
              </label>
              <span className="text-[10px] text-slate-400">Controls access to Payslip Generator tools</span>
            </div>

            <div className="flex flex-col justify-center gap-1 bg-white dark:bg-slate-900 border-2 border-rose-200 dark:border-rose-900 rounded-xl p-3">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editCanResolveQCDisputes}
                  onChange={e => setEditCanResolveQCDisputes(e.target.checked)}
                  className="w-4 h-4 text-rose-600 rounded focus:ring-rose-500"
                />
                <span className="text-xs font-extrabold text-slate-800 dark:text-slate-200">
                  <i className="fas fa-gavel text-violet-600 mr-1" /> Grant QC Dispute Resolution Access
                </span>
              </label>
              <span className="text-[10px] text-slate-400">Controls approve, reconsider, and deny actions</span>
            </div>
          </div>

          <div className="flex gap-3">
            <button
              type="submit"
              disabled={editLoading}
              className="bg-rose-600 hover:bg-rose-700 text-white font-bold py-2.5 px-5 rounded-xl text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              {editLoading ? <i className="fas fa-spinner fa-spin" /> : <i className="fas fa-save" />}{" "}
              Save Changes
            </button>
            <button
              type="button"
              onClick={() => setEditingAdmin(null)}
              className="bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold py-2.5 px-5 rounded-xl text-xs transition-colors cursor-pointer"
            >
              Cancel Edit
            </button>
          </div>
        </form>
      )}

      {/* FILTER SEARCH FIELD */}
      <div className="mb-4">
        <div className="relative">
          <input
            type="text"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder="Search admins by name, email, or credentials..."
            className="w-full p-3 pl-10 border-2 border-slate-200 dark:border-slate-850 bg-slate-50 dark:bg-slate-950 rounded-xl text-xs font-semibold focus:border-rose-500 outline-none placeholder-slate-400"
          />
          <i className="fas fa-search absolute left-3.5 top-3.5 text-slate-400 text-xs" />
        </div>
      </div>

      {/* LIST TABLE ELEMENT */}
      {loading ? (
        <div className="py-12 text-center text-slate-400 space-y-2">
          <i className="fas fa-spinner fa-spin text-2xl text-rose-500" />
          <p className="text-xs font-bold uppercase tracking-wider">Synchronizing secure credentials registry...</p>
        </div>
      ) : filteredAdmins.length === 0 ? (
        <div className="py-12 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl text-center text-slate-400 text-xs font-semibold">
          <i className="fas fa-user-slash text-2xl mb-2 text-slate-300 block" />
          No administrators match your query.
        </div>
      ) : (
        <div className="overflow-x-auto border-2 border-slate-200 dark:border-slate-800 rounded-2xl bg-slate-50 dark:bg-slate-950">
          <table className="w-full text-xs font-semibold text-slate-700 dark:text-slate-300 text-left border-collapse">
            <thead>
              <tr className="bg-rose-600 text-white font-extrabold uppercase text-[10px] tracking-wider">
                <th className="p-3.5 pl-4">Administrator</th>
                <th className="p-3.5">Email Address</th>
                <th className="p-3.5">Signature Tag / Image</th>
                <th className="p-3.5">Payslip Access</th>
                <th className="p-3.5">QC Disputes</th>
                <th className="p-3.5">Privilege Tag</th>
                <th className="p-3.5 text-right pr-4">Commands</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-850">
              {filteredAdmins.map((admin) => {
                const isPrimary = admin.email.toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase();

                return (
                  <tr key={admin.email} className="hover:bg-slate-100 dark:hover:bg-slate-900/60 transition-colors">
                    <td className="p-3.5 pl-4 flex items-center gap-2">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold uppercase shadow-sm ${
                        isPrimary 
                          ? "bg-rose-500 text-white" 
                          : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                      }`}>
                        {admin.name.charAt(0)}
                      </div>
                      <div>
                        <span className="font-extrabold text-slate-900 dark:text-slate-100 block">{admin.name}</span>
                        {isPrimary && (
                          <span className="text-[9px] font-black text-rose-600 dark:text-rose-400 tracking-wider uppercase block">
                            System Owner
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="p-3.5 text-slate-600 dark:text-slate-400 font-mono">
                      {admin.email}
                    </td>
                    <td className="p-3.5">
                      <div className="flex flex-col gap-1">
                        {admin.signature ? (
                          <span className="font-mono bg-indigo-50 dark:bg-indigo-950/40 text-indigo-650 dark:text-indigo-400 px-2 py-0.5 rounded border border-indigo-100 dark:border-indigo-900/40 w-max text-[11px]">
                            {admin.signature}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic font-normal text-[11px]">No signature text</span>
                        )}
                        {admin.signatureImage && (
                          <img 
                            src={admin.signatureImage} 
                            alt="Signature Image" 
                            className="h-6 max-w-[90px] object-contain border rounded p-0.5 bg-white mt-0.5 shadow-2xs" 
                          />
                        )}
                      </div>
                    </td>
                    <td className="p-3.5">
                      {admin.canAccessPayslip ? (
                        <span className="bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 px-2.5 py-1 rounded-full text-[9px] tracking-wider uppercase border border-emerald-200 dark:border-emerald-900 font-black flex items-center gap-1 w-max shadow-2xs">
                          <i className="fas fa-check-circle text-emerald-600 text-[10px]" /> AUTHORIZED
                        </span>
                      ) : (
                        <span className="bg-slate-100 dark:bg-slate-900 text-slate-500 dark:text-slate-400 px-2.5 py-1 rounded-full text-[9px] tracking-wider uppercase border border-slate-200 dark:border-slate-800 font-bold flex items-center gap-1 w-max">
                          <i className="fas fa-lock text-[10px]" /> RESTRICTED
                        </span>
                      )}
                    </td>
                    <td className="p-3.5">
                      {admin.canResolveQCDisputes ? (
                        <span className="bg-violet-100 dark:bg-violet-950/80 text-violet-800 dark:text-violet-300 px-2.5 py-1 rounded-full text-[9px] tracking-wider uppercase border border-violet-200 dark:border-violet-900 font-black flex items-center gap-1 w-max">
                          <i className="fas fa-gavel text-[10px]" /> QC RESOLVER
                        </span>
                      ) : (
                        <span className="bg-slate-100 dark:bg-slate-900 text-slate-500 dark:text-slate-400 px-2.5 py-1 rounded-full text-[9px] tracking-wider uppercase border border-slate-200 dark:border-slate-800 font-bold flex items-center gap-1 w-max">
                          <i className="fas fa-eye text-[10px]" /> VIEW ONLY
                        </span>
                      )}
                    </td>
                    <td className="p-3.5">
                      {isPrimary ? (
                        <span className="bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 px-2.5 py-1 rounded-full text-[9px] tracking-wider uppercase border border-rose-200 dark:border-rose-900 font-black flex items-center gap-1 w-max shadow-xs">
                          <i className="fas fa-crown text-[10px]" /> FULL OWNER CONTROL
                        </span>
                      ) : (
                        <span className="bg-amber-105 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 px-2.5 py-1 rounded-full text-[9px] tracking-wider uppercase border border-amber-200 dark:border-amber-900/40 font-bold flex items-center gap-1 w-max">
                          <i className="fas fa-user-shield text-[10px]" /> SUPERVISOR ACCESS
                        </span>
                      )}
                    </td>
                    <td className="p-3.5 text-right pr-4">
                      <div className="inline-flex gap-1.5 justify-end items-center">
                        <button
                          onClick={() => handleTogglePayslipAccess(admin)}
                          title={admin.canAccessPayslip ? "Revoke Payslip Access" : "Grant Payslip Access"}
                          className={`p-1 px-2.5 border rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1 ${
                            admin.canAccessPayslip
                              ? "bg-amber-50 dark:bg-amber-950/30 border-amber-200 text-amber-800 hover:bg-amber-100 dark:text-amber-300"
                              : "bg-indigo-50 dark:bg-indigo-950/30 border-indigo-200 text-indigo-700 hover:bg-indigo-100 dark:text-indigo-300"
                          }`}
                        >
                          <i className={`fas ${admin.canAccessPayslip ? "fa-user-lock" : "fa-key"} text-[10px]`} />
                          {admin.canAccessPayslip ? "Revoke Payslip" : "Grant Payslip"}
                        </button>

                        <button
                          onClick={() => handleToggleQCDisputeAccess(admin)}
                          title={admin.canResolveQCDisputes ? "Revoke QC Dispute Resolution" : "Grant QC Dispute Resolution"}
                          className={`p-1 px-2.5 border rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1 ${
                            admin.canResolveQCDisputes
                              ? "bg-amber-50 dark:bg-amber-950/30 border-amber-200 text-amber-800 dark:text-amber-300"
                              : "bg-violet-50 dark:bg-violet-950/30 border-violet-200 text-violet-700 dark:text-violet-300"
                          }`}
                        >
                          <i className={`fas ${admin.canResolveQCDisputes ? "fa-user-lock" : "fa-gavel"} text-[10px]`} />
                          {admin.canResolveQCDisputes ? "Revoke QC" : "Grant QC"}
                        </button>

                        <button
                          onClick={() => handleEditClick(admin)}
                          title="Edit admin properties"
                          className="p-1 px-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400 text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-lg text-xs transition-colors cursor-pointer"
                        >
                          <i className="fas fa-edit text-[10px]" /> Edit
                        </button>
                        {!isPrimary && (
                          <button
                            onClick={() => handleDeleteAdmin(admin)}
                            title="Revoke Admin Access"
                            className="p-1 px-2.5 bg-rose-50 dark:bg-rose-950/20 hover:bg-rose-100 dark:hover:bg-rose-955 border border-rose-100 dark:border-rose-900/40 text-rose-600 dark:text-rose-400 rounded-lg text-xs transition-colors cursor-pointer"
                          >
                            <i className="fas fa-user-times text-[10px]" /> Revoke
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
  );
}
