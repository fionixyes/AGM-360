import React, { useState } from "react";
import { fetchInboundSavesRawData } from "../services/googleService";
import { calculateInboundSaves, InboundSavesResult } from "../services/inboundSavesHelper";
import html2canvas from "html2canvas";

export const TEAM_COLORS_MAP: { [key: string]: { lightBg: string; darkBg: string; textLight: string; textDark: string; borderLight: string; borderDark: string; dotColor: string; hexColor: string; textColor: string } } = {
  InternalCSSV: { // Sharks - Luis (Sky Blue)
    lightBg: "bg-sky-100",
    darkBg: "dark:bg-sky-950/70",
    textLight: "text-sky-800 font-semibold",
    textDark: "dark:text-sky-300",
    borderLight: "border-sky-200",
    borderDark: "dark:border-sky-900/60",
    dotColor: "bg-[#0ea5e9]",
    hexColor: "#0ea5e9",
    textColor: "text-slate-950"
  },
  InternalCS: { // Savengers - Sergio (Burgundy)
    lightBg: "bg-red-100",
    darkBg: "dark:bg-red-950/75",
    textLight: "text-red-800 font-semibold",
    textDark: "dark:text-red-300",
    borderLight: "border-red-200",
    borderDark: "dark:border-red-900/60",
    dotColor: "bg-[#450011]",
    hexColor: "#450011",
    textColor: "text-white"
  },
  InternalCSGR: { // Elite - Sam (Amber/Gold)
    lightBg: "bg-amber-100",
    darkBg: "dark:bg-amber-950/70",
    textLight: "text-amber-850 font-semibold",
    textDark: "dark:text-amber-300",
    borderLight: "border-amber-200",
    borderDark: "dark:border-amber-900/60",
    dotColor: "bg-[#FFD700]",
    hexColor: "#FFD700",
    textColor: "text-slate-950"
  },
  InternalCSFA: { // AGM Stars - Gabriela (Purple)
    lightBg: "bg-purple-100",
    darkBg: "dark:bg-purple-950/70",
    textLight: "text-purple-800 font-semibold",
    textDark: "dark:text-purple-300",
    borderLight: "border-purple-200",
    borderDark: "dark:border-purple-900/60",
    dotColor: "bg-[#800080]",
    hexColor: "#800080",
    textColor: "text-white"
  }
};

interface InboundSavesPanelProps {
  token: string;
  onAlert: (msg: string, type: "success" | "error" | "info") => void;
}

export default function InboundSavesPanel({ token, onAlert }: InboundSavesPanelProps) {
  const [loading, setLoading] = useState(false);
  const [savesResult, setSavesResult] = useState<InboundSavesResult | null>(null);
  const [savesFilter, setSavesFilter] = useState("ALL");
  const [activeTab, setActiveTab] = useState<"v1" | "v2" | "v3">("v1");
  const [capturedBlobUrl, setCapturedBlobUrl] = useState<string | null>(null);
  const [editorKey, setEditorKey] = useState(0);

  // States to preserve rich text editor state and avoid React's virtual DOM overwriting it on parent polls
  const [editorSavedHtml, setEditorSavedHtml] = useState<string | null>(null);
  const editorRef = React.useRef<HTMLDivElement>(null);

  const handleGenerateReport = async () => {
    setLoading(true);
    try {
      const rawData = await fetchInboundSavesRawData(token);
      const metrics = calculateInboundSaves(rawData.sales, rawData.cs, rawData.teams);
      setSavesResult(metrics);
      setEditorSavedHtml(null); // Clear saved edits to start fresh on new report compilation
      setEditorKey(prev => prev + 1);
      onAlert("Inbound Saves report generated and computed successfully!", "success");
    } catch (err: any) {
      console.error(err);
      onAlert("Failed to compile saves report: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const handleCopyReportText = () => {
    if (!savesResult) return;
    navigator.clipboard.writeText(savesResult.view3.textReport).then(
      () => onAlert("Full saves text report copied to clipboard!", "success")
    );
  };

  const getInitialHtml = () => {
    if (!savesResult) return "";
    return (savesResult.view3.textReport || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\n/g, "<br />");
  };

  // Populate or restore editor on mount, compiling a new report, or tab changes
  React.useEffect(() => {
    if (editorRef.current && activeTab === "v3" && savesResult) {
      editorRef.current.innerHTML = editorSavedHtml !== null ? editorSavedHtml : getInitialHtml();
    }
  }, [activeTab, savesResult, editorKey]);

  const handleEditorInput = (e: React.FormEvent<HTMLDivElement>) => {
    setEditorSavedHtml(e.currentTarget.innerHTML);
  };

  const applyStyle = (command: string, value: string = "") => {
    // Enable browser standard styling with CSS to generate inline style rules rather than legacy HTML <font> tags
    document.execCommand("styleWithCSS", false, "true");
    document.execCommand(command, false, value);
    
    // Sync DOM directly to saved memory so it survives re-renders triggered by parent polling
    const editor = editorRef.current || document.getElementById("saves-rich-editor");
    if (editor) {
      setEditorSavedHtml(editor.innerHTML);
    }
  };

  // Normalizes rich text so that colors and styles are kept fully standard (hex decimal instead of rgb)
  // for premium pasting accuracy inside Google Chat, Slack, or Docs layouts.
  const cleanHtmlForClipboard = (html: string): string => {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, "text/html");

    // Convert legacy <font color="..."> to standardized <span style="color: ...">
    const fonts = doc.querySelectorAll("font");
    fonts.forEach(font => {
      const span = doc.createElement("span");
      const color = font.getAttribute("color");
      if (color) {
        span.style.color = color;
      }
      span.innerHTML = font.innerHTML;
      font.replaceWith(span);
    });

    // Replace rgb(r, g, b) values with explicit Google Chat compliant hex format
    const styledElements = doc.querySelectorAll("[style]");
    styledElements.forEach(el => {
      let styleAttr = el.getAttribute("style") || "";
      const rgbRegex = /rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/ig;
      let match;
      while ((match = rgbRegex.exec(styleAttr)) !== null) {
        const r = parseInt(match[1]);
        const g = parseInt(match[2]);
        const b = parseInt(match[3]);
        const hex = "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
        styleAttr = styleAttr.replace(match[0], hex);
      }
      // Set the cleaned style attribute
      el.setAttribute("style", styleAttr);
    });

    return doc.body.innerHTML;
  };

  const handleCopyFormattedText = async () => {
    const editor = editorRef.current || document.getElementById("saves-rich-editor");
    if (!editor) {
      onAlert("Rich text editor element not found.", "error");
      return;
    }

    const htmlContent = editor.innerHTML;
    const plainText = editor.innerText || editor.textContent || "";
    
    // Normalize and clean HTML for Google Chat compatibility
    const cleanHtml = cleanHtmlForClipboard(htmlContent);

    try {
      const htmlBlob = new Blob([cleanHtml], { type: "text/html" });
      const textBlob = new Blob([plainText], { type: "text/plain" });

      const data = [
        new ClipboardItem({
          "text/html": htmlBlob,
          "text/plain": textBlob,
        })
      ];

      await navigator.clipboard.write(data);
      onAlert("Rich text report successfully copied with colors maintained! Ready to paste into Google Chat.", "success");
    } catch (err: any) {
      console.warn("Clipboard rich text write failed:", err);
      try {
        await navigator.clipboard.writeText(plainText);
        onAlert("Copied plain text report to clipboard (rich styling fell back).", "info");
      } catch (fallbackErr: any) {
        onAlert("Failed to copy text report: " + fallbackErr.message, "error");
      }
    }
  };

  const handleResetEditor = () => {
    const editor = editorRef.current || document.getElementById("saves-rich-editor");
    if (editor && savesResult) {
      const initial = getInitialHtml();
      editor.innerHTML = initial;
      setEditorSavedHtml(initial);
      onAlert("Editor reset to original text format successfully.", "success");
    }
  };

  const handleCaptureScreenshot = async () => {
    if (!savesResult) {
      onAlert("Please generate the report first before taking a screenshot.", "info");
      return;
    }

    // Pure JavaScript OKLCH to sRGB math converter.
    // This resolves OKLCH values directly into accurate standard compatible RGB colors.
    const parseOklchAndConvertToRgb = (oklchStr: string): string => {
      try {
        const regex = /oklch\(\s*([\d.]+%?)\s+([\d.]+%?)\s+([\d.]+(?:deg|rad|turn)?)(?:\s*[\/]\s*([\d.]+%?))?\s*\)/i;
        const match = oklchStr.match(regex);
        if (!match) return oklchStr;

        const L_val = match[1];
        const C_val = match[2];
        const H_val = match[3];
        const A_val = match[4] !== undefined ? match[4] : "1";

        const L = L_val.endsWith("%") ? parseFloat(L_val) / 100 : parseFloat(L_val);
        const C = C_val.endsWith("%") ? (parseFloat(C_val) / 100) * 0.4 : parseFloat(C_val);
        
        let H = 0;
        if (H_val.endsWith("deg")) {
          H = parseFloat(H_val);
        } else if (H_val.endsWith("rad")) {
          H = parseFloat(H_val) * (180 / Math.PI);
        } else if (H_val.endsWith("turn")) {
          H = parseFloat(H_val) * 360;
        } else {
          H = parseFloat(H_val);
        }
        
        const A = A_val.endsWith("%") ? parseFloat(A_val) / 100 : parseFloat(A_val);

        const hRad = (H * Math.PI) / 180;
        const aCoord = C * Math.cos(hRad);
        const bCoord = C * Math.sin(hRad);

        const l_lms = L + 0.3963377774 * aCoord + 0.2158037573 * bCoord;
        const m_lms = L - 0.1055613458 * aCoord - 0.0638541728 * bCoord;
        const s_lms = L - 0.0894841775 * aCoord - 1.2914855414 * bCoord;

        const l_linear = Math.pow(Math.max(0, l_lms), 3);
        const m_linear = Math.pow(Math.max(0, m_lms), 3);
        const s_linear = Math.pow(Math.max(0, s_lms), 3);

        const r_linear = 4.0767416621 * l_linear - 3.3077115913 * m_linear + 0.2309699292 * s_linear;
        const g_linear = -1.2684380046 * l_linear + 2.6097574011 * m_linear - 0.3413193965 * s_linear;
        const b_linear = -0.0041960863 * l_linear - 0.7034186147 * m_linear + 1.7076147010 * s_linear;

        const gamma = (coeff: number) => {
          if (coeff > 0.0031308) {
            return 1.055 * Math.pow(coeff, 1 / 2.4) - 0.055;
          }
          return 12.92 * coeff;
        };

        const r = Math.min(255, Math.max(0, Math.round(gamma(r_linear) * 255)));
        const g = Math.min(255, Math.max(0, Math.round(gamma(g_linear) * 255)));
        const b = Math.min(255, Math.max(0, Math.round(gamma(b_linear) * 255)));

        if (A === 1) {
          return `rgb(${r}, ${g}, ${b})`;
        } else {
          return `rgba(${r}, ${g}, ${b}, ${A})`;
        }
      } catch (err) {
        return "rgb(79, 70, 229)"; // Indigo fallback
      }
    };

    const convertOklchStringToRgb = (cssString: string): string => {
      if (!cssString || typeof cssString !== "string" || !cssString.includes("oklch")) {
        return cssString;
      }
      return cssString.replace(/oklch\([^)]+\)/gi, (match) => parseOklchAndConvertToRgb(match));
    };

    // Keep backups of the main window overrides
    const ruleDescriptor = Object.getOwnPropertyDescriptor(CSSRule.prototype, "cssText");
    const styleDescriptor = Object.getOwnPropertyDescriptor(CSSStyleDeclaration.prototype, "cssText");
    const originalGetPropertyValue = CSSStyleDeclaration.prototype.getPropertyValue;
    const originalGetComputedStyle = window.getComputedStyle;
    const originalStyleSheetsDescriptor = Object.getOwnPropertyDescriptor(Document.prototype, "styleSheets");

    const styleElements = Array.from(document.querySelectorAll("style"));
    const originalStyleTexts = styleElements.map(el => el.textContent || "");

    const element = document.getElementById("isv1-table");
    if (!element) {
      onAlert("Element table container was not found.", "error");
      return;
    }

    onAlert("Rendering high-quality image preview via html2canvas...", "info");

    // Dynamic style elements replacement (non-destructive fallback)
    try {
      styleElements.forEach(styleEl => {
        if (styleEl.textContent && styleEl.textContent.includes("oklch")) {
          styleEl.textContent = convertOklchStringToRgb(styleEl.textContent);
        }
      });
    } catch (_) {}

    // A system to proxy stylesheets and block oklch values from leaking to html2canvas parser
    const setupStyleSheetsProxyOnDoc = (targetDoc: any) => {
      try {
        const proxyStyleDecl = (styleDecl: CSSStyleDeclaration) => {
          return new Proxy(styleDecl, {
            get(target, prop, receiver) {
              if (prop === "getPropertyValue") {
                return function(this: any, name: string) {
                  const originalVal = target.getPropertyValue(name);
                  return convertOklchStringToRgb(originalVal);
                };
              }
              if (prop === "cssText") {
                return convertOklchStringToRgb(target.cssText);
              }
              const val = Reflect.get(target, prop, receiver);
              if (typeof val === "string" && val.includes("oklch")) {
                return convertOklchStringToRgb(val);
              }
              return val;
            }
          });
        };

        const proxyRule = (rule: CSSRule): CSSRule => {
          return new Proxy(rule, {
            get(target, prop, receiver) {
              if (prop === "cssText") {
                return convertOklchStringToRgb(target.cssText);
              }
              if (prop === "style" && "style" in target) {
                return proxyStyleDecl((target as any).style);
              }
              return Reflect.get(target, prop, receiver);
            }
          });
        };

        const proxyRuleList = (ruleList: CSSRuleList): CSSRuleList => {
          return new Proxy(ruleList, {
            get(target, prop, receiver) {
              if (prop === "length") {
                return target.length;
              }
              if (prop === "item") {
                return function(index: number) {
                  const rule = target.item(index);
                  return rule ? proxyRule(rule) : null;
                };
              }
              const index = Number(prop);
              if (!isNaN(index)) {
                const rule = target[index];
                return rule ? proxyRule(rule) : undefined;
              }
              return Reflect.get(target, prop, receiver);
            }
          });
        };

        const proxyStyleSheet = (sheet: CSSStyleSheet): CSSStyleSheet => {
          return new Proxy(sheet, {
            get(target, prop, receiver) {
              if (prop === "cssRules" || prop === "rules") {
                try {
                  const rules = target.cssRules;
                  return proxyRuleList(rules);
                } catch (e) {
                  // CORS fallback
                }
              }
              return Reflect.get(target, prop, receiver);
            }
          });
        };

        // Cache the original getter descriptor on Document prototype if not already done
        const origDesc = Object.getOwnPropertyDescriptor(Document.prototype, "styleSheets");
        Object.defineProperty(targetDoc, "styleSheets", {
          get() {
            const originalList = origDesc?.get?.call(this) || (this as any).__originalStyleSheets;
            if (!originalList) return originalList;

            return new Proxy(originalList, {
              get(target, prop, receiver) {
                if (prop === "length") {
                  return target.length;
                }
                if (prop === "item") {
                  return function(index: number) {
                    const sheet = target.item(index);
                    return sheet ? proxyStyleSheet(sheet as CSSStyleSheet) : null;
                  };
                }
                const index = Number(prop);
                if (!isNaN(index)) {
                  const sheet = target[index];
                  return sheet ? proxyStyleSheet(sheet as CSSStyleSheet) : undefined;
                }
                return Reflect.get(target, prop, receiver);
              }
            });
          },
          configurable: true,
          enumerable: true
        });
      } catch (err) {
        console.warn("Failed styleSheets proxy setup on doc:", err);
      }
    };

    // Apply the proxies and prototypes to a Window and Document context
    const patchContext = (winContext: any, docContext: any) => {
      try {
        // 1. Patch getPropertyValue
        if (winContext.CSSStyleDeclaration && winContext.CSSStyleDeclaration.prototype) {
          const originalGetPropertyValue = winContext.CSSStyleDeclaration.prototype.getPropertyValue;
          if (originalGetPropertyValue && !originalGetPropertyValue.__patched) {
            const patched = function(this: any, prop: string) {
              const val = originalGetPropertyValue.call(this, prop);
              return convertOklchStringToRgb(val);
            };
            (patched as any).__patched = true;
            winContext.CSSStyleDeclaration.prototype.getPropertyValue = patched;
          }
        }

        // 2. Patch cssText on CSSStyleDeclaration prototype
        if (winContext.CSSStyleDeclaration && winContext.CSSStyleDeclaration.prototype) {
          const styleDesc = Object.getOwnPropertyDescriptor(winContext.CSSStyleDeclaration.prototype, "cssText");
          if (styleDesc && styleDesc.get) {
            Object.defineProperty(winContext.CSSStyleDeclaration.prototype, "cssText", {
              get() {
                const val = styleDesc.get!.call(this);
                return convertOklchStringToRgb(val);
              },
              set(val) {
                if (styleDesc.set) {
                  styleDesc.set.call(this, convertOklchStringToRgb(val));
                }
              },
              configurable: true,
              enumerable: true
            });
          }
        }

        // 3. Patch cssText on CSSRule prototype
        if (winContext.CSSRule && winContext.CSSRule.prototype) {
          const ruleDesc = Object.getOwnPropertyDescriptor(winContext.CSSRule.prototype, "cssText");
          if (ruleDesc && ruleDesc.get) {
            Object.defineProperty(winContext.CSSRule.prototype, "cssText", {
              get() {
                const val = ruleDesc.get!.call(this);
                return convertOklchStringToRgb(val);
              },
              set(val) {
                if (ruleDesc.set) {
                  ruleDesc.set.call(this, convertOklchStringToRgb(val));
                }
              },
              configurable: true,
              enumerable: true
            });
          }
        }

        // 4. Patch getComputedStyle
        if (winContext.getComputedStyle) {
          const origGetComp = winContext.getComputedStyle;
          if (!origGetComp.__patched) {
            const patchedGetComputedStyle = function(el: Element, pseudoElt?: string | null) {
              const style = origGetComp(el, pseudoElt);
              return new Proxy(style, {
                get(target, prop, receiver) {
                  if (prop === "getPropertyValue") {
                    return function(this: any, name: string) {
                      const originalVal = target.getPropertyValue(name);
                      return convertOklchStringToRgb(originalVal);
                    };
                  }
                  if (prop === "cssText") {
                    return convertOklchStringToRgb(target.cssText);
                  }
                  const val = Reflect.get(target, prop, receiver);
                  if (typeof val === "function") {
                    return function(...args: any[]) {
                      const result = val.apply(target, args);
                      if (typeof result === "string" && result.includes("oklch")) {
                        return convertOklchStringToRgb(result);
                      }
                      return result;
                    };
                  }
                  if (typeof val === "string" && val.includes("oklch")) {
                    return convertOklchStringToRgb(val);
                  }
                  return val;
                }
              });
            };
            (patchedGetComputedStyle as any).__patched = true;
            winContext.getComputedStyle = patchedGetComputedStyle;
          }
        }

        // 5. Setup styleSheets proxy on document
        setupStyleSheetsProxyOnDoc(docContext);
      } catch (err) {
        console.warn("Failed patching context:", err);
      }
    };

    // Apply patches to the master parent window/document
    patchContext(window, document);

    try {
      const isDark = document.documentElement.classList.contains("dark");
      
      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        backgroundColor: isDark ? "#0f172a" : "#f8fafc",
        onclone: (clonedDoc) => {
          const win = clonedDoc.defaultView;
          if (win) {
            // Apply equal comprehensive patches inside the dynamic iframe execution scope
            patchContext(win, clonedDoc);

            // Directly clean style tag text content in the iframe
            const clonedStyles = clonedDoc.querySelectorAll("style");
            clonedStyles.forEach(styleEl => {
              if (styleEl.textContent && styleEl.textContent.includes("oklch")) {
                styleEl.textContent = convertOklchStringToRgb(styleEl.textContent);
              }
            });
          }
        },
      });

      const url = canvas.toDataURL("image/png");
      setCapturedBlobUrl(url);
    } catch (err: any) {
      console.error("Screenshot error:", err);
      onAlert("Failed to capture image: " + err.message, "error");
    } finally {
      // Restore styles elements text content
      styleElements.forEach((styleEl, index) => {
        styleEl.textContent = originalStyleTexts[index];
      });

      // Restore window.getComputedStyle
      window.getComputedStyle = originalGetComputedStyle;

      // Safely restore global prototype getters
      if (ruleDescriptor) {
        Object.defineProperty(CSSRule.prototype, "cssText", ruleDescriptor);
      }
      if (styleDescriptor) {
        Object.defineProperty(CSSStyleDeclaration.prototype, "cssText", styleDescriptor);
      }
      CSSStyleDeclaration.prototype.getPropertyValue = originalGetPropertyValue;

      // Restore original styleSheets descriptor on main document object
      try {
        if (originalStyleSheetsDescriptor) {
          Object.defineProperty(document, "styleSheets", originalStyleSheetsDescriptor);
        } else {
          delete (document as any).styleSheets;
        }
      } catch (_) {}
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border-2 border-indigo-600 rounded-3xl p-6 shadow-xl font-sans text-slate-800 dark:text-slate-100">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center border-b-3 border-indigo-650 pb-4 mb-6 gap-4">
        <div>
          <h2 className="text-2xl font-black font-display text-indigo-600 flex items-center gap-2">
            <i className="fas fa-chart-line" /> AGM Inbound Saves Reports
          </h2>
          <p className="text-xs text-slate-400 mt-1 font-bold">
            Compiles RAW_SALES, CALL_STATUS_RAW, and AGENTS_TEAMS values.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handleGenerateReport}
            disabled={loading}
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 px-5 rounded-xl text-xs flex items-center gap-1.5 shadow"
          >
            {loading ? (
              <>
                <i className="fas fa-spinner fa-spin" /> Fetching Sheets...
              </>
            ) : (
              <>
                <i className="fas fa-sync" /> Compile Report
              </>
            )}
          </button>
          {savesResult && (
            <button
              onClick={handleCaptureScreenshot}
              className="bg-sky-50 dark:bg-slate-800 hover:bg-sky-100 text-sky-600 dark:text-sky-400 font-bold py-2.5 px-4 rounded-xl text-xs border border-sky-200 dark:border-slate-700 flex items-center gap-1.5"
            >
              <i className="fas fa-camera" /> Screenshot
            </button>
          )}
        </div>
      </div>

      {savesResult && (
        <div className="flex gap-2 border-2 border-slate-200 dark:border-slate-800 p-1 rounded-xl max-w-sm mb-6 bg-white dark:bg-slate-950 font-bold">
          <button
            onClick={() => setActiveTab("v1")}
            className={`flex-1 py-1.5 rounded-lg text-xs transition-all ${activeTab === "v1" ? "bg-indigo-600 text-white" : "text-slate-500"}`}
          >
            Overview
          </button>
          <button
            onClick={() => setActiveTab("v2")}
            className={`flex-1 py-1.5 rounded-lg text-xs transition-all ${activeTab === "v2" ? "bg-indigo-600 text-white" : "text-slate-500"}`}
          >
            Breakdown
          </button>
          <button
            onClick={() => setActiveTab("v3")}
            className={`flex-1 py-1.5 rounded-lg text-xs transition-all ${activeTab === "v3" ? "bg-indigo-600 text-white" : "text-slate-500"}`}
          >
            Text Report
          </button>
        </div>
      )}

      {loading && (
        <div className="text-center py-16">
          <div className="animate-spin inline-block w-10 h-10 border-4 border-slate-200 border-t-indigo-600 rounded-full" />
          <p className="text-xs text-slate-400 mt-2 font-bold uppercase">Downloading metrics tables...</p>
        </div>
      )}

      {!loading && savesResult === null && (
        <div className="border border-dashed border-gray-300 dark:border-slate-800 rounded-2xl p-12 text-center text-gray-500 bg-gray-50/50 dark:bg-slate-950">
          <i className="fas fa-chart-pie text-4xl text-gray-300 mb-3" />
          <p className="font-bold text-sm">No report compiled yet for today.</p>
          <p className="text-xs text-gray-400 mt-1">Click "Compile Report" above to aggregate and compute values.</p>
        </div>
      )}

      {!loading && savesResult !== null && (
        <>
          {/* TAB 1: OVERVIEW */}
          {activeTab === "v1" && (
            <div className="space-y-6 bg-slate-50 dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800" id="isv1-table">
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-slate-100 dark:bg-slate-950 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
                <div>
                  <h3 className="font-bold text-slate-700 dark:text-slate-300 text-sm">Saves Overview Metrics</h3>
                  <span className="text-[10px] text-slate-400">Values calculated against active CALL_STATUS_RAW totals</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-500 uppercase">Team Filter:</span>
                  <select
                    value={savesFilter}
                    onChange={e => setSavesFilter(e.target.value)}
                    className="p-1 px-3 border border-slate-350 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 text-xs font-semibold"
                  >
                    <option value="ALL">All Support Teams</option>
                    <option value="InternalCSSV">Luis sharks team</option>
                    <option value="InternalCS">Sergio savengers team</option>
                    <option value="InternalCSGR">Sam elite team</option>
                    <option value="InternalCSFA">Gabriela stars team</option>
                  </select>
                </div>
              </div>

              <div className="overflow-x-auto border-2 border-slate-200 dark:border-slate-850 rounded-2xl bg-white dark:bg-slate-900">
                <table className="w-full text-xs border-collapse text-left">
                  <thead>
                    <tr className="bg-slate-150 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 font-bold text-slate-700 dark:text-slate-300 uppercase tracking-widest text-[10px]">
                      <th className="p-3">Agent Profile Name</th>
                      <th className="p-3 text-center">Total calls</th>
                      <th className="p-3 text-center">PAC Saves</th>
                      <th className="p-3 text-center">CC Saves</th>
                      <th className="p-3 text-center">Upsell</th>
                      <th className="p-3 text-center">TR2</th>
                      <th className="p-3 text-center">Saves</th>
                      <th className="p-3 text-center">PAC %</th>
                      <th className="p-3 text-center">CC %</th>
                      <th className="p-3 text-center">Upsell %</th>
                      <th className="p-3 text-center">TR2 %</th>
                      <th className="p-3 text-center text-blue-600 dark:text-blue-400">Total Saves %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-850">
                    {savesResult.view1.rows
                      .filter(r => savesFilter === "ALL" || r.teamKey === savesFilter)
                      .map((r, i) => {
                        const m = TEAM_COLORS_MAP[r.teamKey];
                        return (
                          <tr key={i} className="hover:bg-slate-50 dark:hover:bg-slate-850/60 transition-colors">
                            <td className="p-3 font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                              {m && <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ backgroundColor: m.hexColor }} title={r.teamKey} />}
                              {r.name}
                            </td>
                            <td className="p-3 text-center font-mono">{r.totalCalls}</td>
                            <td className="p-3 text-center font-mono">{r.pac}</td>
                            <td className="p-3 text-center font-mono">{r.cc}</td>
                            <td className="p-3 text-center font-mono">{r.upsell}</td>
                            <td className="p-3 text-center font-mono">{r.tr2}</td>
                            <td className="p-3 text-center font-bold text-emerald-600 dark:text-emerald-450 font-mono">{r.total}</td>
                            <td className="p-3 text-center font-bold text-slate-500 font-mono">{r.pacPct}%</td>
                            <td className="p-3 text-center font-bold text-slate-500 font-mono">{r.ccPct}%</td>
                            <td className="p-3 text-center font-bold text-slate-500 font-mono">{r.upsellPct}%</td>
                            <td className="p-3 text-center font-bold text-slate-500 font-mono">{r.tr2Pct}%</td>
                            <td className="p-3 text-center font-extrabold text-blue-600 dark:text-blue-400 font-mono">
                              {r.totalPct}%
                            </td>
                          </tr>
                        );
                      })}

                    {/* Floor Totals Row */}
                    <tr className="bg-emerald-600 text-white font-extrabold border-t-2 border-slate-350 dark:border-slate-700">
                      <td className="p-3">{savesResult.view1.floor.label}</td>
                      <td className="p-3 text-center font-mono">{savesResult.view1.floor.totalCalls}</td>
                      <td className="p-3 text-center font-mono">{savesResult.view1.floor.pac}</td>
                      <td className="p-3 text-center font-mono">{savesResult.view1.floor.cc}</td>
                      <td className="p-3 text-center font-mono">{savesResult.view1.floor.upsell}</td>
                      <td className="p-3 text-center font-mono">{savesResult.view1.floor.tr2}</td>
                      <td className="p-3 text-center font-mono">{savesResult.view1.floor.total}</td>
                      <td className="p-3 text-center font-mono">{savesResult.view1.floor.pacPct}%</td>
                      <td className="p-3 text-center font-mono">{savesResult.view1.floor.ccPct}%</td>
                      <td className="p-3 text-center font-mono">{savesResult.view1.floor.upsellPct}%</td>
                      <td className="p-3 text-center font-mono">{savesResult.view1.floor.tr2Pct}%</td>
                      <td className="p-3 text-center font-mono">{savesResult.view1.floor.totalPct}%</td>
                    </tr>

                    {/* Team Summaries Rows */}
                    {savesResult.view1.teamSummary
                      .filter(r => savesFilter === "ALL" || r.teamKey === savesFilter)
                      .map((r, i) => {
                        const m = TEAM_COLORS_MAP[r.teamKey] || {
                          lightBg: "bg-slate-100",
                          darkBg: "dark:bg-slate-950",
                          textLight: "text-indigo-600",
                          textDark: "dark:text-indigo-400",
                          borderLight: "border-slate-200",
                          borderDark: "dark:border-slate-800",
                          hexColor: "#4f46e5",
                          textColor: "text-white"
                        };
                        return (
                          <tr key={i} style={{ backgroundColor: m.hexColor }} className={`${m.textColor} font-bold border-t border-slate-300 dark:border-slate-800/80 transition-colors`}>
                            <td className="p-3 italic">{r.label}</td>
                            <td className="p-3 text-center font-mono">{r.totalCalls}</td>
                            <td className="p-3 text-center font-mono">{r.pac}</td>
                            <td className="p-3 text-center font-mono">{r.cc}</td>
                            <td className="p-3 text-center font-mono">{r.upsell}</td>
                            <td className="p-3 text-center font-mono">{r.tr2}</td>
                            <td className="p-3 text-center font-mono font-extrabold">{r.total}</td>
                            <td className="p-3 text-center font-mono">{r.pacPct}%</td>
                            <td className="p-3 text-center font-mono">{r.ccPct}%</td>
                            <td className="p-3 text-center font-mono">{r.upsellPct}%</td>
                            <td className="p-3 text-center font-mono">{r.tr2Pct}%</td>
                            <td className="p-3 text-center font-mono font-extrabold">{r.totalPct}%</td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 2: BREAKDOWN */}
          {activeTab === "v2" && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {Object.keys(savesResult.view2.teams).map(key => {
                  const t = savesResult.view2.teams[key];
                  if (!t) return null;
                  const calls = t.metrics.calls || 0;
                  const saves = t.metrics.saves || 0;
                  const pct = calls ? Math.round((saves / calls) * 100) : 0;

                  return (
                    <div
                      key={key}
                      className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-5"
                    >
                      <div className="flex justify-between items-center mb-4 pb-2 border-b border-slate-200 dark:border-slate-850">
                        <strong className="font-bold text-slate-800 dark:text-slate-100">{t.name}</strong>
                        <span className="bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-400 px-3 py-1 rounded-full text-xs font-bold">
                          {pct}% Saves
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {/* Agent performance values list */}
                        <div className="border border-slate-200 dark:border-slate-850 rounded-xl p-3 max-h-44 overflow-y-auto bg-white dark:bg-slate-900 divide-y divide-slate-100">
                          {t.agents.length === 0 ? (
                            <p className="text-slate-400 text-xs text-center py-6">No mapped agents in spreadsheet.</p>
                          ) : (
                            t.agents.map((a: any, i: number) => (
                              <div key={i} className="py-2 flex justify-between text-xs font-semibold">
                                <span className="text-slate-700 dark:text-slate-300">{a.name}</span>
                                <span className="text-slate-500 font-mono">
                                  {a.total} (PAC {a.pac} | CC {a.cc})
                                </span>
                              </div>
                            ))
                          )}
                        </div>

                        {/* Team key performance indicators */}
                        <div className="space-y-1.5 text-xs text-slate-500 font-bold">
                          <div className="flex justify-between border-b pb-1 dark:border-slate-800">
                            <span>Total Calls Received</span>
                            <span className="text-slate-900 dark:text-slate-100">{t.metrics.calls}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Standard cancels</span>
                            <span>{t.metrics.cancel}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>⚡ Same-day cancel</span>
                            <span>{t.metrics.sameDayCancel}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>💸 Refund/Void cancels</span>
                            <span>{t.metrics.refundCancel}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>🚫 Invalid Leads GI/NP</span>
                            <span>{t.metrics.giNp}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>📱 Dialer Saves</span>
                            <span>{t.metrics.dialerSaves}</span>
                          </div>
                          <div className="flex justify-between text-indigo-500 border-t pt-1.5 dark:border-slate-800">
                            <span>Net Retains Saves</span>
                            <span>{t.metrics.saves}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* General Global performance logs footer cards */}
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                {[
                  { label: "Saves Index Total", val: savesResult.view2.global.totalSaves, bg: "bg-indigo-500" },
                  { label: "Phone Calls Total", val: savesResult.view2.global.totalCalls, bg: "bg-emerald-500" },
                  { label: "Saves Efficiency", val: savesResult.view2.global.savePct + "%", bg: "bg-teal-500" },
                  { label: "Drop Index Rate", val: savesResult.view2.global.droppedPct + "%", bg: "bg-red-500" },
                  { label: "CC Payments Log", val: savesResult.view2.global.cc, bg: "bg-amber-500" },
                  { label: "PAC Check Logs", val: savesResult.view2.global.pac, bg: "bg-violet-500" }
                ].map((item, idx) => (
                  <div key={idx} className="border border-slate-200 dark:border-slate-850 p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 flex flex-col justify-between">
                    <span className="text-[10px] uppercase font-bold text-slate-400">{item.label}</span>
                    <strong className="text-xl font-bold dark:text-white mt-1">{item.val}</strong>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: TEXT REPORT */}
          {activeTab === "v3" && (
            <div className="space-y-4">
              <div className="bg-slate-100 dark:bg-slate-950 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3 text-xs shadow-sm">
                {/* Formatting controls */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      applyStyle("bold");
                    }}
                    className="p-1.5 px-3 bg-white dark:bg-slate-900 border border-slate-350 dark:border-slate-800 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg font-extrabold flex items-center gap-1 cursor-pointer transition"
                    title="Bold Selection (Ctrl+B)"
                  >
                    <i className="fas fa-bold text-indigo-500" /> Bold
                  </button>

                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      applyStyle("italic");
                    }}
                    className="p-1.5 px-3 bg-white dark:bg-slate-900 border border-slate-350 dark:border-slate-800 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg italic flex items-center gap-1 cursor-pointer transition"
                    title="Italic Selection (Ctrl+I)"
                  >
                    <i className="fas fa-italic text-indigo-500" /> Italic
                  </button>

                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      applyStyle("underline");
                    }}
                    className="p-1.5 px-3 bg-white dark:bg-slate-900 border border-slate-350 dark:border-slate-800 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg underline flex items-center gap-1 cursor-pointer transition"
                    title="Underline Selection (Ctrl+U)"
                  >
                    <i className="fas fa-underline text-indigo-500" /> Underline
                  </button>

                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      applyStyle("removeFormat");
                    }}
                    className="p-1.5 px-3 bg-white dark:bg-slate-900 border border-slate-350 dark:border-slate-800 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-lg flex items-center gap-1 text-red-500 cursor-pointer transition"
                    title="Clear selected formatting"
                  >
                    <i className="fas fa-eraser" /> Clear
                  </button>
                </div>

                {/* Color pickers */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-extrabold text-slate-500 dark:text-slate-400 mr-1 uppercase text-[10px] tracking-wider">Google Chat Colors:</span>
                  {[
                    { name: "Dull White", hex: "#f8f9fa", bg: "bg-[#f8f9fa]", text: "text-[#f8f9fa]" },
                    { name: "Light Red", hex: "#ef5350", bg: "bg-[#ef5350]", text: "text-[#ef5350]" },
                    { name: "Azure", hex: "#2196f3", bg: "bg-[#2196f3]", text: "text-[#2196f3]" },
                    { name: "Pale Green", hex: "#4caf50", bg: "bg-[#4caf50]", text: "text-[#4caf50]" },
                    { name: "Yellow", hex: "#ffc107", bg: "bg-[#ffc107]", text: "text-[#ffc107]" },
                    { name: "Grey", hex: "#9e9e9e", bg: "bg-[#9e9e9e]", text: "text-[#9e9e9e]" },
                  ].map((color) => (
                    <button
                      key={color.name}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        applyStyle("foreColor", color.hex);
                      }}
                      className="p-1 px-2.5 rounded-lg border hover:scale-105 active:scale-95 flex items-center gap-1.5 cursor-pointer font-bold text-[11px] transition bg-slate-900 border-slate-700 shadow-sm"
                      style={{ color: color.hex }}
                      title={`Style text with ${color.name}`}
                    >
                      <span className={`w-2.5 h-2.5 rounded-full ${color.bg}`} />
                      {color.name}
                    </button>
                  ))}
                </div>

                {/* Reset helper */}
                <div>
                  <button
                    type="button"
                    onClick={handleResetEditor}
                    className="p-1.5 px-3 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 text-amber-700 dark:text-amber-400 font-extrabold hover:bg-amber-100 dark:hover:bg-amber-950/40 rounded-lg flex items-center gap-1 cursor-pointer shadow-xs transition"
                    title="Reset back to compiled original report"
                  >
                    <i className="fas fa-undo" /> Reset Original
                  </button>
                </div>
              </div>

              {/* Rich editor area */}
              <div className="relative border-2 border-slate-800 rounded-2xl overflow-hidden bg-slate-950 shadow-inner">
                <div
                  id="saves-rich-editor"
                  ref={editorRef}
                  contentEditable
                  suppressContentEditableWarning
                  onInput={handleEditorInput}
                  className="w-full text-slate-100 font-mono text-xs p-6 h-[420px] overflow-y-auto focus:outline-hidden leading-relaxed whitespace-pre-wrap select-text selection:bg-indigo-900/40"
                  style={{ whiteSpace: "pre-wrap" }}
                />
                <div className="absolute bottom-3 right-3 text-[10px] text-slate-500 font-bold font-mono pointer-events-none select-none uppercase tracking-widest bg-slate-900/80 p-1 px-2.5 rounded border border-slate-850">
                  Editable Text Canvas
                </div>
              </div>

              {/* Copy CTA */}
              <div className="flex flex-col md:flex-row gap-4 items-stretch md:items-center bg-slate-50 dark:bg-slate-950 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
                <button
                  onClick={handleCopyFormattedText}
                  className="bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white font-extrabold py-3 px-6 rounded-xl transition shadow-md flex items-center justify-center gap-2 md:w-64 cursor-pointer select-none"
                >
                  <i className="fas fa-copy" /> Copy Chat-Formatted Report
                </button>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 font-bold leading-relaxed flex items-start gap-2">
                  <i className="fas fa-info-circle text-indigo-500 mt-0.5 text-sm shrink-0" />
                  <span>
                    Highlight text inside the editor and choose any of the specified Google Chat-allowed colors. Spacing, styles, and colors are copied fully to HTML and plain clipboard buffers, maintaining visual formatting when pasted directly into Google Chat rooms.
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* SCREENSHOT DRAWER PREVIEW */}
          {capturedBlobUrl && (
            <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-fadeIn">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 max-w-2xl w-full rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh] scale-95 md:scale-100 transition-all">
                <div className="bg-slate-100 dark:bg-slate-950 p-4 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center text-sm font-bold uppercase tracking-wide">
                  <span>📸 Screenshot Image Preview</span>
                  <button
                    onClick={() => setCapturedBlobUrl(null)}
                    className="text-slate-500 hover:text-slate-800 dark:hover:text-white font-black text-lg cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
                <div className="p-4 bg-slate-950 flex justify-center items-center overflow-auto max-h-[55vh]">
                  <img src={capturedBlobUrl} alt="Captured Roster table" className="rounded shadow max-w-full max-h-full object-contain mx-auto" />
                </div>
                <div className="p-4 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-3 text-xs">
                  <a
                    href={capturedBlobUrl}
                    download="AGM_Inbound_Saves.png"
                    className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2 px-5 rounded-lg text-center"
                  >
                    Save Image (Download PNG)
                  </a>
                  <button
                    onClick={() => setCapturedBlobUrl(null)}
                    className="bg-gray-250 dark:bg-slate-800 text-gray-700 dark:text-gray-300 font-bold py-2 px-4 rounded-lg cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
