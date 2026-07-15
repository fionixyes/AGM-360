import { initializeApp } from "firebase/app";
import { getAuth, signInWithPopup, signInWithRedirect, getRedirectResult, GoogleAuthProvider, onAuthStateChanged, User } from "firebase/auth";
import firebaseConfig from "../../firebase-applet-config.json";

// Initialize Firebase App
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
// Request required Google Workspace scopes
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

let isSigningIn = false;
let cachedAccessToken: string | null = typeof window !== "undefined" ? localStorage.getItem("google_oauth_token") : null;

// Initialize auth state listener
export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  let isCheckingRedirect = true;
  let pendingUser: User | null = null;
  let authStateTriggered = false;

  // Handle browser session check: if not active (brand new browser instance), log out to keep active until closed.
  if (typeof window !== "undefined") {
    const isSessionActive = sessionStorage.getItem("agm_session_active") === "true";
    if (!isSessionActive) {
      // New browser session: clear credentials
      localStorage.removeItem("google_oauth_token");
      cachedAccessToken = null;
      auth.signOut();
    }

    // Check for redirect login result first to capture token upon callback
    getRedirectResult(auth)
      .then((result) => {
        if (result) {
          const credential = GoogleAuthProvider.credentialFromResult(result);
          if (credential?.accessToken) {
            cachedAccessToken = credential.accessToken;
            localStorage.setItem("google_oauth_token", cachedAccessToken);
            sessionStorage.setItem("agm_session_active", "true");
          }
        }
        isCheckingRedirect = false;
        if (authStateTriggered) {
          handleAuthState(pendingUser);
        }
      })
      .catch((err) => {
        console.error("Redirect login result error:", err);
        isCheckingRedirect = false;
        if (authStateTriggered) {
          handleAuthState(pendingUser);
        }
      });
  } else {
    isCheckingRedirect = false;
  }

  const handleAuthState = async (user: User | null) => {
    if (user) {
      // Refresh local variable reference if not present but available in storage
      if (!cachedAccessToken && typeof window !== "undefined") {
        cachedAccessToken = localStorage.getItem("google_oauth_token");
      }

      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        // If logged in to Firebase but missing Google access token, try silent redirect to re-acquire token
        // CRITICAL: Avoid auto-redirecting if inside an iframe to prevent endless reloading loops!
        const isInIframe = typeof window !== "undefined" && window.self !== window.top;
        if (isInIframe) {
          console.warn("Iframe detected: skipping automatic signInWithRedirect to prevent endless reload loop.");
          if (onAuthFailure) onAuthFailure();
          return;
        }

        try {
          isSigningIn = true;
          sessionStorage.setItem("agm_session_active", "true");
          await signInWithRedirect(auth, provider);
        } catch (err) {
          console.error("Auto redirect sign-in failed:", err);
          cachedAccessToken = null;
          if (onAuthFailure) onAuthFailure();
        } finally {
          isSigningIn = false;
        }
      }
    } else {
      cachedAccessToken = null;
      if (typeof window !== "undefined") {
        localStorage.removeItem("google_oauth_token");
      }
      if (onAuthFailure) onAuthFailure();
    }
  };

  return onAuthStateChanged(auth, async (user: User | null) => {
    if (isCheckingRedirect) {
      pendingUser = user;
      authStateTriggered = true;
    } else {
      await handleAuthState(user);
    }
  });
};

// Initiate Google Sign-In popup
export const googleSignIn = async (): Promise<{ user: User; accessToken: string } | null> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error("Failed to retrieve Google OAuth Access Token from Firebase Auth.");
    }

    cachedAccessToken = credential.accessToken;
    if (typeof window !== "undefined") {
      localStorage.setItem("google_oauth_token", cachedAccessToken);
      sessionStorage.setItem("agm_session_active", "true");
    }
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (error: any) {
    console.error("Firebase Google Sign-In error:", error);
    throw error;
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = async (): Promise<string | null> => {
  if (!cachedAccessToken && typeof window !== "undefined") {
    cachedAccessToken = localStorage.getItem("google_oauth_token");
  }
  return cachedAccessToken;
};

export const logout = async () => {
  await auth.signOut();
  cachedAccessToken = null;
  if (typeof window !== "undefined") {
    localStorage.removeItem("google_oauth_token");
    sessionStorage.removeItem("agm_session_active");
  }
};
