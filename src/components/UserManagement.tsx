import React, { useState, useEffect } from "react";
import { RepUser } from "../types";
import { getSheetValues, updateSheetRange, appendSheetRow } from "../services/googleService";

interface UserManagementProps {
  token: string;
  onAlert: (msg: string, type: "success" | "error" | "info") => void;
}

export default function UserManagement({ token, onAlert }: UserManagementProps) {
  const [loading, setLoading] = useState(false);
  const [users, setUsers] = useState<RepUser[]>([]);
  const [newRepName, setNewRepName] = useState("");
  const [newRepEmail, setNewRepEmail] = useState("");
  const [newRepPersonalEmail, setNewRepPersonalEmail] = useState("");
  const [regLoading, setRegLoading] = useState(false);

  const ESCALATION_SPREADSHEET_ID = "1BMrFqjehyon1-mDZe5hFZHSXdK6qnlRzkGu8Ecvr3pI";

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const data = await getSheetValues(ESCALATION_SPREADSHEET_ID, "REPS_USERS!A1:G200", token);
      if (!data || data.length < 2) {
        setUsers([]);
        return;
      }

      const parsed: RepUser[] = [];
      for (let i = 1; i < data.length; i++) {
        if (!data[i][0]) continue;
        parsed.push({
          name: String(data[i][0]).trim(),
          email: String(data[i][1] || "").trim(),
          isActive: String(data[i][3]).trim().toUpperCase() !== "FALSE",
          createdAt: data[i][4] ? String(data[i][4]) : "—",
          lastLogin: data[i][5] ? String(data[i][5]) : "Never",
          personalEmail: data[i][6] ? String(data[i][6]).trim() : ""
        });
      }
      setUsers(parsed);
    } catch (err: any) {
      console.error(err);
      onAlert("Failed to load representatives list: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, [token]);

  const handleRegisterRep = async () => {
    const name = newRepName.trim();
    const email = newRepEmail.trim().toLowerCase();
    const personalEmail = newRepPersonalEmail.trim().toLowerCase();

    if (!name || !email) {
      onAlert("Name and email are required to register a representative.", "info");
      return;
    }

    setRegLoading(true);
    try {
      // Check if already registered
      if (users.some(u => u.name.toLowerCase() === name.toLowerCase())) {
        throw new Error(`Rep "${name}" is already registered.`);
      }

      const timestamp = new Date().toLocaleString("en-US", { timeZone: "America/New_York" });
      // Headers: ["Name","Email","PasswordHash","IsActive","CreatedAt","LastLogin","PersonalEmail"]
      await appendSheetRow(ESCALATION_SPREADSHEET_ID, "REPS_USERS", [name, email, "", "TRUE", timestamp, "", personalEmail], token);

      setNewRepName("");
      setNewRepEmail("");
      setNewRepPersonalEmail("");
      onAlert(`Representative "${name}" registered successfully!`, "success");
      fetchUsers();
    } catch (err: any) {
      onAlert(err.message, "error");
    } finally {
      setRegLoading(false);
    }
  };

  const toggleUserStatus = async (user: RepUser, targetActive: boolean) => {
    if (!confirm(`Are you sure you want to ${targetActive ? "activate" : "deactivate"} "${user.name}"?`)) return;

    try {
      const data = await getSheetValues(ESCALATION_SPREADSHEET_ID, "REPS_USERS!A1:F200", token);
      if (!data) return;

      let rowIdx = -1;
      for (let i = 1; i < data.length; i++) {
        if (String(data[i][0]).toLowerCase().trim() === user.name.toLowerCase().trim()) {
          rowIdx = i + 1;
          break;
        }
      }

      if (rowIdx === -1) throw new Error("Rep row was not found on Sheet.");

      await updateSheetRange(ESCALATION_SPREADSHEET_ID, `REPS_USERS!D${rowIdx}`, [[targetActive ? "TRUE" : "FALSE"]], token);
      onAlert(`Updated status for "${user.name}"`, "success");
      fetchUsers();
    } catch (err: any) {
      onAlert("Operation failed: " + err.message, "error");
    }
  };

  const resetPassword = async (user: RepUser) => {
    if (!confirm(`Clear PasswordHash for "${user.name}"? They will need to verify with OTP next login.`)) return;

    try {
      const data = await getSheetValues(ESCALATION_SPREADSHEET_ID, "REPS_USERS!A1:F200", token);
      if (!data) return;

      let rowIdx = -1;
      for (let i = 1; i < data.length; i++) {
        if (String(data[i][0]).toLowerCase().trim() === user.name.toLowerCase().trim()) {
          rowIdx = i + 1;
          break;
        }
      }

      if (rowIdx === -1) throw new Error("Rep row was not found on Sheet.");

      // Clear password column value (index 2 / Column C)
      await updateSheetRange(ESCALATION_SPREADSHEET_ID, `REPS_USERS!C${rowIdx}`, [[""]], token);
      onAlert(`Hashed password cleared for "${user.name}". Setup required on first login.`, "success");
      fetchUsers();
    } catch (err: any) {
      onAlert("Reset failed: " + err.message, "error");
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border-2 border-indigo-600 rounded-3xl p-6 shadow-xl font-sans text-slate-800 dark:text-slate-100">
      <div className="flex justify-between items-center border-b-3 border-indigo-600 pb-4 mb-6">
        <h2 className="text-2xl font-black font-display text-indigo-600 flex items-center gap-2">
          <i className="fas fa-users-cog" /> Rep User Management Database
        </h2>
        <button
          onClick={fetchUsers}
          className="bg-indigo-50 dark:bg-slate-800 hover:bg-indigo-100 text-indigo-600 dark:text-indigo-400 font-bold text-xs py-2 px-4 rounded-xl border border-indigo-250 dark:border-slate-700"
        >
          <i className="fas fa-sync" /> Refresh Register
        </button>
      </div>

      {/* BLOCK 1: CREATE REPRESETENTIVE PROFILE */}
      <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 mb-8 text-left">
        <h3 className="font-bold text-slate-700 dark:text-slate-300 text-sm mb-4 uppercase tracking-wide flex items-center gap-1.5">
          <i className="fas fa-user-plus text-indigo-500" /> Pre-register corporate rep
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-bold uppercase text-slate-400">Rep Full Name *</label>
            <input
              type="text"
              value={newRepName}
              onChange={e => setNewRepName(e.target.value)}
              placeholder="e.g. John Doe"
              className="p-3 border-2 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-bold uppercase text-slate-400">Corporate Email Address *</label>
            <input
              type="email"
              value={newRepEmail}
              onChange={e => setNewRepEmail(e.target.value)}
              placeholder="john@agmarketingflorida.com"
              className="p-3 border-2 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-bold uppercase text-slate-400">Personal Email Address</label>
            <input
              type="email"
              value={newRepPersonalEmail}
              onChange={e => setNewRepPersonalEmail(e.target.value)}
              placeholder="john.doe@gmail.com"
              className="p-3 border-2 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl"
            />
          </div>
        </div>
        <button
          onClick={handleRegisterRep}
          disabled={regLoading}
          className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 px-6 rounded-xl text-xs flex items-center gap-1.5 text-center min-w-[200px]"
        >
          {regLoading ? <i className="fas fa-spinner fa-spin" /> : <i className="fas fa-plus" />}{" "}
          Create Rep Record Profile
        </button>
      </div>

      {/* CLASSIFIED REPRES LIST VALUES ELEMENTS TABLE */}
      {loading ? (
        <div className="text-center py-12">
          <div className="animate-spin inline-block w-8 h-8 border-4 border-slate-200 border-t-indigo-500 rounded-full" />
          <p className="text-xs text-slate-400 mt-2">Connecting representatives range...</p>
        </div>
      ) : (
        <div className="overflow-x-auto border-2 border-slate-200 dark:border-slate-850 rounded-2xl">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-slate-100 dark:bg-slate-950 font-bold border-b border-gray-200 dark:border-slate-800 text-slate-700 dark:text-slate-300">
                <th className="p-3">Profile Name</th>
                <th className="p-3">Corporate Email</th>
                <th className="p-3">Personal Email</th>
                <th className="p-3 text-center">Platform Status</th>
                <th className="p-3">Registry Created At</th>
                <th className="p-3">Last Active Login</th>
                <th className="p-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-150 dark:divide-slate-850 bg-white dark:bg-slate-900">
              {users.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center p-8 text-slate-400 font-bold uppercase">
                    No representatives entries detected.
                  </td>
                </tr>
              ) : (
                users.map(u => (
                  <tr key={u.email} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="p-3 font-semibold text-slate-900 dark:text-slate-100">{u.name}</td>
                    <td className="p-3 font-mono">{u.email}</td>
                    <td className="p-3 font-mono">{u.personalEmail || "—"}</td>
                    <td className="p-3 text-center">
                      <span className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest ${u.isActive ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}`}>
                        {u.isActive ? "Active" : "Deactivated"}
                      </span>
                    </td>
                    <td className="p-3 text-slate-500">{u.createdAt}</td>
                    <td className="p-3 text-slate-500 font-semibold">{u.lastLogin}</td>
                    <td className="p-3 text-center">
                      <div className="inline-flex gap-2">
                        <button
                          onClick={() => toggleUserStatus(u, !u.isActive)}
                          className={`text-white font-bold p-1 px-3 rounded-lg text-[10px] uppercase ${u.isActive ? "bg-amber-600 hover:bg-amber-700" : "bg-green-600 hover:bg-green-700"}`}
                        >
                          {u.isActive ? "Disable" : "Enable"}
                        </button>
                        <button
                          onClick={() => resetPassword(u)}
                          className="bg-slate-100 dark:bg-slate-800 hover:bg-indigo-150 border border-slate-350 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold p-1 px-3 rounded-lg text-[10px] uppercase"
                        >
                          Reset PW
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
