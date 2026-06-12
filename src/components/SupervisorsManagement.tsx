import React, { useState, useEffect } from "react";
import { getSupervisorsDetailed, saveSupervisorsList } from "../services/googleService";

interface SupervisorsManagementProps {
  token: string;
  onAlert: (msg: string, type: "success" | "error" | "info") => void;
}

interface SupervisorDetailed {
  name: string;
  email: string;
  password?: string;
  signature?: string;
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
  const [regLoading, setRegLoading] = useState(false);

  // Edit state
  const [editingAdmin, setEditingAdmin] = useState<SupervisorDetailed | null>(null);
  const [editName, setEditName] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [editSignature, setEditSignature] = useState("");
  const [editLoading, setEditLoading] = useState(false);

  // The Primary Administrator who cannot be deleted or have their email edited
  const PRIMARY_ADMIN_EMAIL = "yenesome.samuel@agmarketingflorida.com";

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

      const updatedList = [...admins, { name, email, password, signature }];
      await saveSupervisorsList(updatedList, token);

      setNewName("");
      setNewEmail("");
      setNewPassword("agm360");
      setNewSignature("");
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
            signature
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
            Exclusive System Authority: Add, edit, or revoke Corporate Supervisor credentials.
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
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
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
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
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
                <th className="p-3.5">Signature Tag</th>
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
                      {admin.signature ? (
                        <span className="font-mono bg-indigo-50 dark:bg-indigo-950/40 text-indigo-650 dark:text-indigo-400 px-2 py-0.5 rounded border border-indigo-100 dark:border-indigo-900/40">
                          {admin.signature}
                        </span>
                      ) : (
                        <span className="text-slate-400 italic font-normal text-[11px]">No signature</span>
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
                      <div className="inline-flex gap-1.5 justify-end">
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
