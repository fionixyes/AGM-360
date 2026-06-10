import React, { useState, useEffect } from "react";
import { User } from "firebase/auth";
import { initAuth, googleSignIn, logout } from "./services/firebaseAuth";
import { getRepsList, getSupervisors, checkUserActiveState } from "./services/googleService";
import { Supervisor, StoredCalculation } from "./types";
import agmLogo from "./assets/images/agm_single_logo_1781113194799.png";

// Modular Tools Elements Components Imports
import RefundCalculator from "./components/RefundCalculator";
import ExtAndDiscountCalculator from "./components/ExtAndDiscountCalculator";
import StatusChecker from "./components/StatusChecker";
import PhoneFormatter from "./components/PhoneFormatter";
import AdminDashboard from "./components/AdminDashboard";
import RecentCalculationsDrawer from "./components/RecentCalculationsDrawer";
import ScrollingAnnouncements from "./components/ScrollingAnnouncements";

export default function App() {
  const [loadingApp, setLoadingApp] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [roleMode, setRoleMode] = useState<"rep" | "admin">("rep");

  // Loadable calculations state from matching storage inputs
  const [loadedRefund, setLoadedRefund] = useState<StoredCalculation | null>(null);
  const [loadedExtension, setLoadedExtension] = useState<StoredCalculation | null>(null);

  // System Configurations
  const [reps, setReps] = useState<{ name: string; email: string }[]>([]);
  const [supervisors, setSupervisors] = useState<Supervisor[]>([]);
  const [currentUserRepName, setCurrentUserRepName] = useState("");
  const [isSupervisorUser, setIsSupervisorUser] = useState(false);
  const [popupBlocked, setPopupBlocked] = useState(false);

  // App Layout States
  const [currentSection, setCurrentSection] = useState<"calculator" | "extensions" | "status" | "formatter" | "admin" | "survey">("calculator");
  const [darkMode, setDarkMode] = useState(() => {
    return localStorage.getItem("darkMode") === "true";
  });

  // UI Toast Alerts Handler State
  const [alert, setAlert] = useState<{ msg: string; type: "success" | "error" | "info" } | null>(null);

  const triggerAlert = (msg: string, type: "success" | "error" | "info") => {
    setAlert({ msg, type });
    setTimeout(() => setAlert(null), 5000);
  };

  const handleLoadCalculation = (calc: StoredCalculation) => {
    if (calc.type === "refund") {
      setRoleMode("rep");
      setCurrentSection("calculator");
      setLoadedRefund(calc);
      triggerAlert(`Loaded refund calculation: ${calc.label}`, "success");
    } else if (calc.type === "extension" || calc.type === "discount") {
      setRoleMode("rep");
      setCurrentSection("extensions");
      setLoadedExtension(calc);
      triggerAlert(`Loaded ${calc.type} calculation values!`, "success");
    }
  };

  // Run initial state and dark-mode setup
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    localStorage.setItem("darkMode", String(darkMode));
  }, [darkMode]);

  // Handle Google Workspace Session Expiration Events (401 errors)
  useEffect(() => {
    const handleExpired = () => {
      localStorage.removeItem("google_oauth_token");
      setUser(null);
      setToken(null);
      triggerAlert("Workspace credentials expired. Please reconnect your Google Account.", "error");
    };
    window.addEventListener("google_session_expired", handleExpired);
    return () => {
      window.removeEventListener("google_session_expired", handleExpired);
    };
  }, []);

  // Handle Firebase Auth Session Restorations
  useEffect(() => {
    const unsubscribe = initAuth(
      async (firebaseUser, cachedToken) => {
        setUser(firebaseUser);
        setToken(cachedToken);
        await handleLoadWorkspaceMetadata(firebaseUser, cachedToken);
        setLoadingApp(false);
      },
      () => {
        setLoadingApp(false);
      }
    );
    return () => unsubscribe();
  }, []);

  const handleLoadWorkspaceMetadata = async (currentUser: User, accessToken: string) => {
    try {
      const loggedEmail = currentUser.email?.toLowerCase().trim() || "";
      if (!loggedEmail || !loggedEmail.endsWith("@agmarketingflorida.com")) {
        await logout();
        setUser(null);
        setToken(null);
        triggerAlert(`Access Denied: Only corporate emails ending with @agmarketingflorida.com are authorized to log in. (Your email: ${loggedEmail || "Not Provided"})`, "error");
        return;
      }

      // 1. Fetch supervisor database privileges list first to optimize verify and bypass states
      const supervisorsList = await getSupervisors(accessToken);
      setSupervisors(supervisorsList);

      const matchSup = supervisorsList.find(s => s.email.toLowerCase().trim() === loggedEmail);
      const isSupervisor = !!matchSup;

      // If they are not a supervisor, check their active status in the reps database
      if (!isSupervisor) {
        // Check if user is active/deactivated
        const isActive = await checkUserActiveState(loggedEmail, accessToken);
        if (!isActive) {
          await logout();
          setUser(null);
          setToken(null);
          triggerAlert(`Access Denied: Your representative account (${loggedEmail}) has been deactivated. Please contact an administrator.`, "error");
          return;
        }
      }

      // 2. Fetch active representatives databases
      const repsList = await getRepsList(accessToken);

      // Check if logged-in user name/email correlates to registered rep profile
      let updatedReps = [...repsList];
      const matchRep = repsList.find(r => r.email.toLowerCase().trim() === loggedEmail);
      if (matchRep) {
        setCurrentUserRepName(matchRep.name);
        triggerAlert(`Welcome back, ${matchRep.name}! Profile locked of record logs.`, "success");
      } else {
        const userDisplayName = currentUser.displayName || "Representative";
        setCurrentUserRepName(userDisplayName);
        if (loggedEmail) {
          updatedReps.push({ name: userDisplayName, email: loggedEmail });
        }
      }
      setReps(updatedReps);

      if (isSupervisor && matchSup) {
        setIsSupervisorUser(true);
        setRoleMode("admin");
        setCurrentSection("admin");
        triggerAlert(`Manager credentials matched: ${matchSup.name}. Workspace console unlocked.`, "success");
      } else {
        setIsSupervisorUser(false);
        setRoleMode("rep");
        setCurrentSection("calculator");
      }
    } catch (err: any) {
      console.error("Load Workspace Metadata error:", err);
    }
  };

  const handleSignInGoogle = async () => {
    setLoadingApp(true);
    setPopupBlocked(false);
    try {
      const res = await googleSignIn();
      if (res) {
        setUser(res.user);
        setToken(res.accessToken);
        await handleLoadWorkspaceMetadata(res.user, res.accessToken);
        triggerAlert("Successfully signed with Google Workspace SSO!", "success");
      }
    } catch (err: any) {
      console.error("Sign-in error details:", err);
      const isPopupBlockedErr = err.code === "auth/popup-blocked" || 
                                String(err.message || "").includes("popup-blocked") || 
                                String(err).includes("popup-blocked");
      const isPopupClosedErr = err.code === "auth/popup-closed-by-user" || 
                               String(err.message || "").includes("popup-closed-by-user") || 
                               String(err).includes("popup-closed-by-user");

      if (isPopupBlockedErr) {
        setPopupBlocked(true);
        triggerAlert("Workspace SSO redirection popup blocked. Please open this app in a New Tab to authenticate safely.", "error");
      } else if (isPopupClosedErr) {
        triggerAlert("Handshake cancelled. If you are using the AI Studio preview, please click the 'Open in New tab' button in the top right header to log in safely.", "error");
      } else {
        triggerAlert("Authentication cancelled or aborted: " + err.message, "error");
      }
    } finally {
      setLoadingApp(false);
    }
  };

  const handleLogout = async () => {
    if (!confirm("Are you sure you want to sign out from workspace credentials?")) return;
    setLoadingApp(true);
    try {
      await logout();
      setUser(null);
      setToken(null);
      setIsSupervisorUser(false);
      setCurrentUserRepName("");
      setRoleMode("rep");
      setCurrentSection("calculator");
      triggerAlert("Workspace session terminated.", "info");
    } catch (err: any) {
      triggerAlert("Sign-out error: " + err.message, "error");
    } finally {
      setLoadingApp(false);
    }
  };

  if (loadingApp) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center font-sans">
        <div className="text-center space-y-4">
          <div className="relative w-16 h-16 border-4 border-indigo-200 border-t-indigo-650 rounded-full animate-spin mx-auto" />
          <h2 className="text-sm uppercase tracking-widest font-black text-slate-500 dark:text-slate-400">
            Initializing AGM 360 Suite...
          </h2>
          <p className="text-xs text-slate-400 italic">Authenticating system credentials secure handshake...</p>
        </div>
      </div>
    );
  }

  // Gateway Screen Layout when session is not initialized
  if (!user || !token) {
    return (
      <div className="min-h-screen bg-gradient-to-tr from-slate-50 to-indigo-50/50 dark:from-slate-950 dark:to-slate-900 flex items-center justify-center p-4 font-sans text-slate-850 dark:text-slate-100">
        <div className="max-w-md w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-805 rounded-3xl p-8 shadow-2xl relative overflow-hidden text-center flex flex-col items-center">
          <div className="absolute top-2 right-2">
            <button
              onClick={() => setDarkMode(!darkMode)}
              className="p-2.5 rounded-full hover:bg-slate-50 dark:hover:bg-slate-900 text-slate-500 dark:text-slate-300 transition-all font-bold"
            >
              <i className={darkMode ? "fas fa-sun text-yellow-500" : "fas fa-moon"} />
            </button>
          </div>

          {/* Logo badge */}
          <img 
            src={agmLogo} 
            alt="AGM Logo" 
            className="w-20 h-20 rounded-2xl object-cover shadow-xl mb-6 border-2 border-indigo-200 dark:border-indigo-950" 
            referrerPolicy="no-referrer"
          />

          <h1 className="text-3xl font-black font-display tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-indigo-600 to-indigo-850">
            AGM 360 Suite
          </h1>
          <p className="text-xs text-slate-400 font-bold uppercase tracking-widest mt-2">
            Account Management & Operations Hub
          </p>

          <p className="text-sm opacity-80 mt-4 leading-relaxed max-w-xs text-slate-500">
            Easily Calculate Discounts, Extensions & Refunds, Check Refund Status
          </p>

          {/* Core Gateway SSO Sign on triggers */}
          <div className="w-full mt-8 space-y-4">
            <button
              onClick={handleSignInGoogle}
              className="w-full bg-gradient-to-r from-indigo-600 to-indigo-850 hover:from-indigo-700 hover:to-indigo-900 text-white font-bold py-4 px-6 rounded-2xl transition-all shadow-md flex items-center justify-center gap-3 border border-indigo-650 cursor-pointer"
            >
              <i className="fab fa-google text-lg" /> Connect with Google Account
            </button>
            
            {popupBlocked && (
              <div className="p-4 bg-amber-50 dark:bg-amber-950/40 border-2 border-amber-400 dark:border-amber-900 text-amber-900 dark:text-amber-250 rounded-2xl text-xs text-left leading-relaxed space-y-2 animate-pulse shadow-sm">
                <div className="font-extrabold flex items-center gap-1.5 text-amber-950 dark:text-amber-100">
                  <i className="fas fa-exclamation-triangle text-amber-500 text-sm" /> Sign-In Popup Blocked!
                </div>
                <p className="opacity-90">
                  Due to sandbox restrictions on the **Google AI Studio Preview iframe**, the Google Auth window was blocked.
                </p>
                <div className="bg-amber-100/80 dark:bg-amber-950/65 p-2 rounded-xl border border-amber-200/50 dark:border-amber-900 font-bold block text-center">
                  👉 Click <strong className="underline text-indigo-700 dark:text-indigo-300">"Open in New Tab"</strong> in the top-right of your editor header, then click sign-in there!
                </div>
              </div>
            )}



            <div className="text-[10px] text-slate-400 font-semibold uppercase flex justify-center items-center gap-1.5 pt-2">
              <i className="fas fa-shield-alt text-emerald-500" /> Authorized OAuth scopes applied
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Active User session board interface Layout
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col font-sans transition-all">
      {/* Scrolling Announcements Marquee Bar */}
      <ScrollingAnnouncements />

      {/* Visual notification toasts alerts toast banner */}
      {alert && (
        <div className="fixed top-4 right-4 z-50 animate-fade-in shadow-2xl">
          <div className={`p-4 rounded-2xl border-2 font-bold text-xs flex items-center gap-2 max-w-sm ${alert.type === "success" ? "bg-green-50 text-green-800 border-green-500" : alert.type === "error" ? "bg-red-50 text-red-800 border-red-500" : "bg-blue-50 text-blue-800 border-blue-500"}`}>
            <i className={`fas ${alert.type === "success" ? "fa-check-circle" : alert.type === "error" ? "fa-exclamation-triangle" : "fa-info-circle"}`} />
            <span>{alert.msg}</span>
          </div>
        </div>
      )}

      {/* CORE HEADER PANEL WRAPPER */}
      <header className="bg-white dark:bg-slate-905 border-b border-gray-200 dark:border-slate-850 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-col md:flex-row justify-between items-center gap-4">
          <div className="flex items-center gap-3">
            <img 
              src={agmLogo} 
              alt="AGM Logo" 
              className="w-10 h-10 rounded-xl object-cover shadow border border-indigo-200 dark:border-indigo-950" 
              referrerPolicy="no-referrer"
            />
            <div>
              <h1 className="text-xl font-black font-display tracking-tight text-slate-950 dark:text-white">
                AGM 360 Suite
              </h1>
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-widest block mt-0.5">
                Authorized Cloud Console
              </span>
            </div>
          </div>

          {/* Sidebar / tab selects indicators */}
          <nav className="flex flex-wrap gap-1 bg-slate-100 dark:bg-slate-950 p-1.5 rounded-2xl font-bold border border-gray-200 dark:border-slate-805">
            <button
              onClick={() => {
                setRoleMode("rep");
                setCurrentSection("calculator");
              }}
              className={`p-2 px-4 rounded-xl text-xs transition-all ${roleMode === "rep" && currentSection === "calculator" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-900"}`}
            >
              Refund Calculator
            </button>
            <button
              onClick={() => {
                setRoleMode("rep");
                setCurrentSection("extensions");
              }}
              className={`p-2 px-4 rounded-xl text-xs transition-all ${roleMode === "rep" && currentSection === "extensions" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-900"}`}
            >
              Billing Extension
            </button>
            <button
              onClick={() => {
                setRoleMode("rep");
                setCurrentSection("status");
              }}
              className={`p-2 px-4 rounded-xl text-xs transition-all ${roleMode === "rep" && currentSection === "status" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-900"}`}
            >
              Status Tracker
            </button>
            <button
              onClick={() => {
                setRoleMode("rep");
                setCurrentSection("formatter");
              }}
              className={`p-2 px-4 rounded-xl text-xs transition-all ${roleMode === "rep" && currentSection === "formatter" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-900"}`}
            >
              Phone Formatter
            </button>
            <button
              onClick={() => {
                setRoleMode("rep");
                setCurrentSection("survey");
              }}
              className={`p-2 px-4 rounded-xl text-xs transition-all ${roleMode === "rep" && currentSection === "survey" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-900"}`}
            >
              Survey Form
            </button>

            {isSupervisorUser && (
              <button
                onClick={() => {
                  setRoleMode("admin");
                  setCurrentSection("admin");
                }}
                className={`p-2 px-4 rounded-xl text-xs transition-all ${roleMode === "admin" ? "bg-gradient-to-r from-indigo-700 to-indigo-900 text-white shadow-sm" : "text-amber-650 hover:bg-amber-100"}`}
              >
                🚨 Supervisor Panel
              </button>
            )}
          </nav>

          {/* User profile actions button */}
          <div className="flex items-center gap-3 font-semibold text-xs border-l-2 dark:border-slate-800 pl-4 w-full md:w-auto justify-end">
            <button
              onClick={() => setDarkMode(!darkMode)}
              className="p-2.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-900 text-slate-500 dark:text-slate-300"
            >
              <i className={darkMode ? "fas fa-sun text-yellow-500" : "fas fa-moon"} />
            </button>
            <div className="flex items-center gap-2">
              <img src={user.photoURL || undefined} alt="Google avatar" className="w-8 h-8 rounded-full border border-gray-200 shadow" />
              <div className="text-right hidden sm:block">
                <strong className="block leading-tight text-slate-800 dark:text-slate-100">{user.displayName}</strong>
                <span className="text-[10px] text-slate-400 block truncate max-w-[120px]">{user.email}</span>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="bg-red-50 hover:bg-red-100 dark:bg-slate-900 border border-red-200 text-red-700 font-bold px-3 py-1.5 rounded-xl transition-all"
            >
              <i className="fas fa-sign-out-alt" />
            </button>
          </div>
        </div>
      </header>

      {/* CORE WORKSPACE SUB CHASSIS SLIDER SCREENS */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 md:p-6 pb-20">
        {roleMode === "admin" && isSupervisorUser ? (
          <AdminDashboard
            token={token}
            supervisorName={user.displayName || "Admin Supervisor"}
            supervisorEmail={user.email || ""}
            onAlert={triggerAlert}
          />
        ) : roleMode === "admin" ? (
          <div className="bg-white dark:bg-slate-900 border-2 border-red-500 rounded-3xl p-8 shadow-xl max-w-lg mx-auto text-center font-sans mt-10">
            <div className="w-20 h-20 bg-gradient-to-tr from-red-500 to-red-650 text-white rounded-full flex items-center justify-center text-4xl mx-auto mb-6 shadow-md animate-bounce">
              <i className="fas fa-lock" />
            </div>
            <h3 className="font-bold text-slate-800 dark:text-slate-100 text-xl mb-3">
              Access Restricted
            </h3>
            <p className="text-sm text-slate-500 mb-8 max-w-xs mx-auto">
              Your logged-in account (<strong>{user.email}</strong>) does not have Supervisor permissions in the corporate registry.
            </p>
            <button
              onClick={() => {
                setRoleMode("rep");
                setCurrentSection("calculator");
              }}
              className="bg-indigo-650 hover:bg-indigo-705 text-white font-bold py-3 px-6 rounded-2xl text-xs tracking-wider uppercase transition-all"
            >
              Return to Representative Tools
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {/* REFUND CALCULATOR PANEL SCREEN */}
            {currentSection === "calculator" && (
              <RefundCalculator
                token={token}
                reps={reps}
                currentRepName={currentUserRepName}
                onAlert={triggerAlert}
                loadedRefund={loadedRefund}
                onClearLoadedRefund={() => setLoadedRefund(null)}
              />
            )}

            {/* BILLING EXTENSION PANEL SCREEN */}
            {currentSection === "extensions" && (
              <ExtAndDiscountCalculator
                onAlert={triggerAlert}
                loadedExtension={loadedExtension}
                onClearLoadedExtension={() => setLoadedExtension(null)}
              />
            )}

            {/* REFUND STATUS DB TRACKER PANEL SCREEN */}
            {currentSection === "status" && (
              <StatusChecker token={token} onAlert={triggerAlert} />
            )}

            {/* PHONE FORMATTER PANEL SCREEN */}
            {currentSection === "formatter" && (
              <PhoneFormatter onAlert={triggerAlert} />
            )}

            {/* SURVEY GOOGLE FORM REDIRECT SCREEN PANEL */}
            {currentSection === "survey" && (
              <div className="bg-white dark:bg-slate-900 border-2 border-indigo-500 rounded-3xl p-8 shadow-xl max-w-lg mx-auto text-center font-sans">
                <div className="w-20 h-20 bg-gradient-to-tr from-amber-400 to-amber-600 text-white rounded-full flex items-center justify-center text-4xl mx-auto mb-6 shadow-md">
                  <i className="fas fa-clipboard-list" />
                </div>
                <h3 className="font-bold text-slate-800 dark:text-slate-100 text-xl mb-3">
                  AGM Refund Request Survey
                </h3>
                <p className="text-sm text-slate-500 mb-8 max-w-xs mx-auto">
                  Click below to open the official, secure Google Forms survey relative to the program quality tracking metrics.
                </p>
                <a
                  href="https://docs.google.com/forms/d/e/1FAIpQLSejU0WHBI5dgSiBehxyss5eX2-MhLu1CrL6RFQP01eu8Dh6Nw/viewform"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex w-full bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white font-bold py-4 rounded-2xl tracking-wide shadow-md items-center justify-center gap-2 border border-amber-600"
                >
                  <i className="fas fa-external-link-alt" /> Open Survey Form
                </a>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Recent Calculations Drawer Component */}
      <RecentCalculationsDrawer
        onLoadCalculation={handleLoadCalculation}
        onAlert={triggerAlert}
      />

      {/* FOOTER COGNITIVE ANCHORS PANEL BRANDING */}
      <footer className="bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-900 py-6 text-center text-[11px] text-slate-400 font-bold uppercase tracking-wider">
        <span>AGM 360 v5.0 • Powered by AGM Internal OPS $ WFM Team</span>
      </footer>
    </div>
  );
}
