import React, { useState, useEffect } from "react";
import { User } from "firebase/auth";
import { initAuth, googleSignIn, logout } from "./services/firebaseAuth";
import { getRepsList, getSupervisors, checkUserActiveState } from "./services/googleService";
import { Supervisor, StoredCalculation } from "./types";
import agmLogo from "./assets/images/agm_single_logo_1781113194799.png";
import { translations, Language } from "./utils/translations";

// Modular Tools Elements Components Imports
import RefundCalculator from "./components/RefundCalculator";
import ExtAndDiscountCalculator from "./components/ExtAndDiscountCalculator";
import StatusChecker from "./components/StatusChecker";
import PhoneFormatter from "./components/PhoneFormatter";
import AdminDashboard from "./components/AdminDashboard";
import RecentCalculationsDrawer from "./components/RecentCalculationsDrawer";
import ScrollingAnnouncements from "./components/ScrollingAnnouncements";
import CSSchedule2026 from "./components/CSSchedule2026";
import EscalationsForm from "./components/EscalationsForm";
import HelpCenter from "./components/HelpCenter";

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
  const [currentSection, setCurrentSection] = useState<"calculator" | "extensions" | "status" | "formatter" | "admin" | "survey" | "schedule" | "escalations">("calculator");
  const [selectedSurvey, setSelectedSurvey] = useState<"refund" | "save">("refund");
  const [darkMode, setDarkMode] = useState(() => {
    return localStorage.getItem("darkMode") === "true";
  });
  const [lang, setLang] = useState<Language>(() => {
    return (localStorage.getItem("agm_lang") as Language) || "en";
  });
  const [showHelpCenter, setShowHelpCenter] = useState(false);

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
    const handleExpired = async () => {
      localStorage.removeItem("google_oauth_token");
      localStorage.removeItem("agm_logged_email");
      setToken(null);
      
      const isInIframe = typeof window !== "undefined" && window.self !== window.top;
      if (isInIframe) {
        console.warn("Iframe detected on session expiration: signing out instead of redirecting.");
        try {
          await logout();
        } catch (e) {
          console.error("Logout failed during session expiration handling:", e);
        }
        setUser(null);
        triggerAlert("Workspace credentials expired. Please click 'Open in New Tab' in the top right to log in safely.", "error");
        return;
      }

      triggerAlert("Workspace session expired. Automatically renewing credentials...", "info");
      
      try {
        const { getAuth, GoogleAuthProvider, signInWithRedirect } = await import("firebase/auth");
        const auth = getAuth();
        const provider = new GoogleAuthProvider();
        provider.addScope("https://www.googleapis.com/auth/spreadsheets");
        provider.addScope("https://www.googleapis.com/auth/gmail.send");
        provider.addScope("https://www.googleapis.com/auth/gmail.modify");
        provider.addScope("https://www.googleapis.com/auth/gmail.compose");
        provider.addScope("https://www.googleapis.com/auth/userinfo.email");
        provider.addScope("https://www.googleapis.com/auth/userinfo.profile");
        provider.addScope("https://www.googleapis.com/auth/script.external_request");
        provider.addScope("https://www.googleapis.com/auth/script.scriptapp");
        provider.addScope("https://www.googleapis.com/auth/drive");
        provider.addScope("https://www.googleapis.com/auth/documents");
        
        sessionStorage.setItem("agm_session_active", "true");
        await signInWithRedirect(auth, provider);
      } catch (err) {
        console.error("Auto token renewal failed:", err);
        setUser(null);
        triggerAlert("Workspace credentials expired. Please reconnect your Google Account.", "error");
      }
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
        if (typeof window !== "undefined") {
          localStorage.removeItem("agm_logged_email");
          window.dispatchEvent(new Event("agm_recent_calcs_changed"));
        }
        setUser(null);
        setToken(null);
        triggerAlert(`Access Denied: Only corporate emails ending with @agmarketingflorida.com are authorized to log in. (Your email: ${loggedEmail || "Not Provided"})`, "error");
        return;
      }

      if (typeof window !== "undefined") {
        localStorage.setItem("agm_logged_email", loggedEmail);
        window.dispatchEvent(new Event("agm_recent_calcs_changed"));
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
          if (typeof window !== "undefined") {
            localStorage.removeItem("agm_logged_email");
            window.dispatchEvent(new Event("agm_recent_calcs_changed"));
          }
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
      const errMsg = String(err?.message || err);
      if (
        errMsg.includes("401") ||
        errMsg.includes("UNAUTHENTICATED") ||
        errMsg.includes("auth credentials") ||
        errMsg.includes("authentication credentials")
      ) {
        try {
          await logout();
        } catch (_) {}
        if (typeof window !== "undefined") {
          localStorage.removeItem("agm_logged_email");
          localStorage.removeItem("google_oauth_token");
          window.dispatchEvent(new Event("agm_recent_calcs_changed"));
        }
        setUser(null);
        setToken(null);
        setIsSupervisorUser(false);
        setCurrentUserRepName("");
        triggerAlert("Workspace session expired or authentication credentials are invalid. Please click the Google Sign-In button to re-authorize.", "error");
      } else {
        triggerAlert("Failed to load workspace metadata: " + errMsg, "error");
      }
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
    if (!confirm(translations[lang].sign_out_confirm)) return;
    setLoadingApp(true);
    try {
      await logout();
      if (typeof window !== "undefined") {
        localStorage.removeItem("agm_logged_email");
        window.dispatchEvent(new Event("agm_recent_calcs_changed"));
      }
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
          <div className="absolute top-2 left-2 flex items-center gap-1 bg-slate-100 dark:bg-slate-900 p-0.5 rounded-xl border border-slate-200 dark:border-slate-800">
            <button
              onClick={() => { setLang("en"); localStorage.setItem("agm_lang", "en"); }}
              className={`px-1.5 py-1 rounded-lg text-[9px] font-bold uppercase transition-all ${lang === "en" ? "bg-white dark:bg-slate-850 text-indigo-600 shadow-sm" : "text-slate-400 hover:text-slate-600"}`}
            >
              EN
            </button>
            <button
              onClick={() => { setLang("es"); localStorage.setItem("agm_lang", "es"); }}
              className={`px-1.5 py-1 rounded-lg text-[9px] font-bold uppercase transition-all ${lang === "es" ? "bg-white dark:bg-slate-850 text-indigo-600 shadow-sm" : "text-slate-400 hover:text-slate-600"}`}
            >
              ES
            </button>
          </div>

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
            {translations[lang].agm_suite}
          </h1>
          <p className="text-xs text-slate-400 font-bold uppercase tracking-widest mt-2">
            {translations[lang].ops_hub}
          </p>

          <p className="text-sm opacity-80 mt-4 leading-relaxed max-w-xs text-slate-500">
            {translations[lang].intro_desc}
          </p>

          {/* Core Gateway SSO Sign on triggers */}
          <div className="w-full mt-8 space-y-4">
            <button
              onClick={handleSignInGoogle}
              className="w-full bg-gradient-to-r from-indigo-600 to-indigo-850 hover:from-indigo-700 hover:to-indigo-900 text-white font-bold py-4 px-6 rounded-2xl transition-all shadow-md flex items-center justify-center gap-3 border border-indigo-650 cursor-pointer"
            >
              <i className="fab fa-google text-lg" /> {translations[lang].connect_google}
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
              <i className="fas fa-shield-alt text-emerald-500" /> {translations[lang].oauth_applied}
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
      <header className="bg-white dark:bg-slate-905 border-b border-gray-200 dark:border-slate-850 sticky top-9 z-40 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 space-y-4">
          {/* TOP ROW: Left Branding | Center Welcome | Right User Controls */}
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            {/* Left Branding */}
            <div className="flex items-center gap-3">
              <img 
                src={agmLogo} 
                alt="AGM Logo" 
                className="w-10 h-10 rounded-xl object-cover shadow border border-indigo-200 dark:border-indigo-950" 
                referrerPolicy="no-referrer"
              />
            </div>

            {/* Center Welcome Hero */}
            <div className="text-center">
              <h1 className="text-2xl md:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                Welcome to <span className="text-blue-600 dark:text-blue-400 animate-supervisor-glow font-black">AGM 360</span>
              </h1>
            </div>

            {/* Right User Profile & Controls */}
            <div className="flex items-center gap-2.5 font-semibold text-xs border-l-0 md:border-l border-slate-200 dark:border-slate-800 md:pl-4">
              {/* Help Guide */}
              <button
                onClick={() => setShowHelpCenter(true)}
                className="p-2 bg-indigo-50 hover:bg-indigo-100 dark:bg-slate-900 border border-indigo-200 dark:border-slate-800 text-indigo-700 dark:text-indigo-400 rounded-xl transition-all font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                title={lang === "en" ? "Open System Guides & Manual" : "Abrir Manual del Sistema"}
              >
                <i className="fas fa-question-circle text-sm" />
                <span className="hidden xl:inline text-[10px] uppercase tracking-wide font-sans">{lang === "en" ? "Help Guide" : "Ayuda"}</span>
              </button>

              {/* Language Switch */}
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900 p-0.5 rounded-xl border border-slate-200 dark:border-slate-800">
                <button
                  onClick={() => { setLang("en"); localStorage.setItem("agm_lang", "en"); }}
                  className={`px-1.5 py-1 rounded-lg text-[9px] font-bold uppercase transition-all ${lang === "en" ? "bg-white dark:bg-slate-850 text-indigo-600 shadow-sm" : "text-slate-400 hover:text-slate-600"}`}
                >
                  EN
                </button>
                <button
                  onClick={() => { setLang("es"); localStorage.setItem("agm_lang", "es"); }}
                  className={`px-1.5 py-1 rounded-lg text-[9px] font-bold uppercase transition-all ${lang === "es" ? "bg-white dark:bg-slate-850 text-indigo-600 shadow-sm" : "text-slate-400 hover:text-slate-600"}`}
                >
                  ES
                </button>
              </div>

              {/* Dark mode */}
              <button
                onClick={() => setDarkMode(!darkMode)}
                className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-900 text-slate-500 dark:text-slate-300"
              >
                <i className={darkMode ? "fas fa-sun text-yellow-500" : "fas fa-moon"} />
              </button>

              {/* User Avatar & Name */}
              <div className="flex items-center gap-2">
                <img src={user.photoURL || undefined} alt="Google avatar" className="w-8 h-8 rounded-full border border-gray-200 shadow" />
                <div className="text-right hidden sm:block">
                  <strong className="block leading-tight text-slate-800 dark:text-slate-100 text-xs">{user.displayName}</strong>
                  <span className="text-[10px] text-slate-400 block truncate max-w-[130px]">{user.email}</span>
                </div>
              </div>

              {/* Logout */}
              <button
                onClick={handleLogout}
                className="bg-red-50 hover:bg-red-100 dark:bg-slate-900 border border-red-200 text-red-700 font-bold p-2 rounded-xl transition-all cursor-pointer"
                title="Sign out"
              >
                <i className="fas fa-sign-out-alt" />
              </button>
            </div>
          </div>

          {/* BOTTOM ROW: Navigation tabs & Action Search */}
          <div className="flex flex-col md:flex-row items-center justify-between gap-3 pt-1 border-t border-slate-100 dark:border-slate-800/80">
            {/* Navigation Tabs Pill Bar */}
            <nav className="flex flex-wrap items-center gap-1 bg-slate-100 dark:bg-slate-950 p-1.5 rounded-2xl font-bold border border-gray-200 dark:border-slate-805">
              <button
                onClick={() => { setRoleMode("rep"); setCurrentSection("calculator"); }}
                className={`p-2 px-3.5 rounded-xl text-xs transition-all cursor-pointer ${roleMode === "rep" && currentSection === "calculator" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-900"}`}
              >
                {translations[lang].refund_calc}
              </button>
              <button
                onClick={() => { setRoleMode("rep"); setCurrentSection("extensions"); }}
                className={`p-2 px-3.5 rounded-xl text-xs transition-all cursor-pointer ${roleMode === "rep" && currentSection === "extensions" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-900"}`}
              >
                {translations[lang].billing_ext}
              </button>
              <button
                onClick={() => { setRoleMode("rep"); setCurrentSection("status"); }}
                className={`p-2 px-3.5 rounded-xl text-xs transition-all cursor-pointer ${roleMode === "rep" && currentSection === "status" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-900"}`}
              >
                {translations[lang].status_tracker}
              </button>
              <button
                onClick={() => { setRoleMode("rep"); setCurrentSection("formatter"); }}
                className={`p-2 px-3.5 rounded-xl text-xs transition-all cursor-pointer ${roleMode === "rep" && currentSection === "formatter" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-900"}`}
              >
                {translations[lang].phone_formatter}
              </button>
              <button
                onClick={() => { setRoleMode("rep"); setCurrentSection("survey"); }}
                className={`p-2 px-3.5 rounded-xl text-xs transition-all cursor-pointer ${roleMode === "rep" && currentSection === "survey" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-900"}`}
              >
                {translations[lang].survey_form}
              </button>
              <button
                onClick={() => { setRoleMode("rep"); setCurrentSection("schedule"); }}
                className={`p-2 px-3.5 rounded-xl text-xs transition-all cursor-pointer ${roleMode === "rep" && currentSection === "schedule" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-900"}`}
              >
                {translations[lang].cs_schedule}
              </button>
              <button
                onClick={() => { setRoleMode("rep"); setCurrentSection("escalations"); }}
                className={`p-2 px-3.5 rounded-xl text-xs transition-all cursor-pointer ${roleMode === "rep" && currentSection === "escalations" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-900"}`}
              >
                {translations[lang].cs_escalations}
              </button>

              <button
                onClick={() => { setRoleMode("admin"); setCurrentSection("admin"); }}
                className={`p-2 px-3.5 rounded-xl text-xs transition-all cursor-pointer ${roleMode === "admin" ? "bg-gradient-to-r from-indigo-700 to-indigo-900 text-white shadow-sm font-bold" : "text-amber-650 hover:bg-amber-100"}`}
              >
                🚨 {translations[lang].supervisor_panel}
              </button>
            </nav>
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
            lang={lang}
          />
        ) : roleMode === "admin" ? (
          <div className="bg-white dark:bg-slate-900 border-2 border-red-500 rounded-3xl p-8 shadow-xl max-w-lg mx-auto text-center font-sans mt-10">
            <div className="w-20 h-20 bg-gradient-to-tr from-red-500 to-red-650 text-white rounded-full flex items-center justify-center text-4xl mx-auto mb-6 shadow-md animate-bounce">
              <i className="fas fa-lock" />
            </div>
            <h3 className="font-bold text-slate-800 dark:text-slate-100 text-xl mb-3">
              {translations[lang].access_restricted}
            </h3>
            <p className="text-sm text-slate-500 mb-8 max-w-xs mx-auto">
              {translations[lang].no_permission.replace("{email}", user.email || "")}
            </p>
            <button
              onClick={() => {
                setRoleMode("rep");
                setCurrentSection("calculator");
              }}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 px-6 rounded-2xl text-xs tracking-wider uppercase transition-all"
            >
              {translations[lang].return_rep_tools}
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

            {/* SURVEY GOOGLE FORM EMBEDDED DASHBOARD SCREEN PANEL */}
            {currentSection === "survey" && (
              <div id="survey-embedded-panel" className="bg-violet-50/95 dark:bg-slate-900 border-2 border-indigo-500 rounded-3xl p-6 shadow-xl w-full mx-auto font-sans flex flex-col gap-6 animate-fadeIn text-slate-900 dark:text-slate-100">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center border-b dark:border-slate-800 pb-4 gap-4">
                  <div>
                    <h3 className="text-xl font-bold text-slate-850 dark:text-slate-150 flex items-center gap-2">
                      <i className="fas fa-clipboard-list text-indigo-505" /> Corporate Survey Dashboard
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5 font-bold">
                      Complete corporate tracking questionnaires directly within the workspace.
                    </p>
                  </div>
                  
                  {/* Tab Swappers */}
                  <div className="flex bg-slate-100 dark:bg-slate-950 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 self-stretch md:self-auto justify-stretch">
                    <button
                      onClick={() => setSelectedSurvey("refund")}
                      className={`flex-1 md:flex-initial py-2 px-4 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                        selectedSurvey === "refund"
                          ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm"
                          : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-300"
                      }`}
                    >
                      <i className="fas fa-undo-alt text-amber-500" /> Refund Survey
                    </button>
                    <button
                      onClick={() => setSelectedSurvey("save")}
                      className={`flex-1 md:flex-initial py-2 px-4 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                        selectedSurvey === "save"
                          ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm"
                          : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-300"
                      }`}
                    >
                      <i className="fas fa-piggy-bank text-emerald-500" /> Save Survey
                    </button>
                  </div>
                </div>

                {/* Info section with external link fallback */}
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-slate-50 dark:bg-slate-950 p-4 rounded-2xl border border-slate-150 dark:border-slate-850 gap-4">
                  <div>
                    <h4 className="text-sm font-extrabold text-slate-800 dark:text-slate-200">
                      {selectedSurvey === "refund" ? "AGM Refund Request Survey" : "Saves Made Tracker Form"}
                    </h4>
                    <p className="text-xs text-slate-400 mt-1">
                      {selectedSurvey === "refund"
                        ? "Enter refund values and quality program metrics."
                        : "Log every inbound Save made to update floor totals."}
                    </p>
                  </div>
                  <a
                    href={
                      selectedSurvey === "refund"
                        ? "https://docs.google.com/forms/d/e/1FAIpQLSejU0WHBI5dgSiBehxyss5eX2-MhLu1CrL6RFQP01eu8Dh6Nw/viewform"
                        : "https://docs.google.com/forms/d/e/1FAIpQLScfF6hbKV1t74tzV_-zIaLDKAsn7qtBXBkgY4ErDHeJzmKFEQ/viewform"
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="bg-indigo-50 dark:bg-slate-900 hover:bg-indigo-100 dark:hover:bg-slate-800 text-indigo-600 dark:text-indigo-400 font-extrabold text-xs px-4 py-2.5 rounded-xl border border-indigo-150 dark:border-slate-800 flex items-center gap-1.5 self-stretch sm:self-auto justify-center cursor-pointer transition-all"
                  >
                    <i className="fas fa-external-link-alt text-[10px]" /> Open in New Tab
                  </a>
                </div>

                {/* Embedded Frame Panel Container */}
                <div className="w-full bg-slate-50 dark:bg-slate-950 border-2 border-indigo-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-inner relative flex justify-center items-center min-h-[500px]">
                  <iframe
                    src={
                      selectedSurvey === "refund"
                        ? "https://docs.google.com/forms/d/e/1FAIpQLSejU0WHBI5dgSiBehxyss5eX2-MhLu1CrL6RFQP01eu8Dh6Nw/viewform?embedded=true"
                        : "https://docs.google.com/forms/d/e/1FAIpQLScfF6hbKV1t74tzV_-zIaLDKAsn7qtBXBkgY4ErDHeJzmKFEQ/viewform?embedded=true"
                    }
                    className="w-full h-[750px] border-none bg-slate-100 dark:bg-slate-900"
                    title={selectedSurvey === "refund" ? "Refund Request Survey" : "Save Survey"}
                  />
                </div>
              </div>
            )}

            {/* CS SCHEDULE 2026 CARD VIEW */}
            {currentSection === "schedule" && (
              <CSSchedule2026 token={token} onAlert={triggerAlert} />
            )}

            {/* CS REP ESCALATIONS PANEL */}
            {currentSection === "escalations" && (
              <EscalationsForm currentRepName={currentUserRepName} onAlert={triggerAlert} />
            )}
          </div>
        )}
      </main>

      {/* Recent Calculations Drawer Component */}
      <RecentCalculationsDrawer
        onLoadCalculation={handleLoadCalculation}
        onAlert={triggerAlert}
      />

      {/* Help Manual Center Component */}
      <HelpCenter
        isOpen={showHelpCenter}
        onClose={() => setShowHelpCenter(false)}
        lang={lang}
      />

      {/* FOOTER COGNITIVE ANCHORS PANEL BRANDING */}
      <footer className="bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-900 py-6 text-center text-[11px] text-slate-400 font-bold uppercase tracking-wider">
        <span>AGM 360 v5.1 • Powered by AGM Internal OPS $ WFM Team</span>
      </footer>
    </div>
  );
}
