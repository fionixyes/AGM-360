import html2canvas, { Options } from "html2canvas";

export function parseOklchAndConvertToRgb(oklchStr: string): string {
  try {
    const regex = /oklch\(\s*([\d.]+%?)\s+([\d.]+%?)\s+([\d.]+(?:deg|rad|turn)?)(?:\s*\/\s*([\d.]+%?))?\s*\)/i;
    const match = oklchStr.match(regex);
    if (!match) return "rgb(15, 23, 42)";

    const rawL = match[1];
    const rawC = match[2];
    const rawH = match[3];
    const rawA = match[4];

    const L = rawL.endsWith("%") ? parseFloat(rawL) / 100 : parseFloat(rawL);
    const C = rawC.endsWith("%") ? (parseFloat(rawC) / 100) * 0.4 : parseFloat(rawC);

    let H = 0;
    if (rawH.endsWith("deg")) H = parseFloat(rawH);
    else if (rawH.endsWith("rad")) H = parseFloat(rawH) * (180 / Math.PI);
    else if (rawH.endsWith("turn")) H = parseFloat(rawH) * 360;
    else H = parseFloat(rawH) || 0;

    let A = 1;
    if (rawA !== undefined) {
      A = rawA.endsWith("%") ? parseFloat(rawA) / 100 : parseFloat(rawA);
    }

    if (isNaN(L) || isNaN(C) || isNaN(H)) {
      return "rgb(15, 23, 42)";
    }

    const hRad = (H * Math.PI) / 180;
    const a = C * Math.cos(hRad);
    const b = C * Math.sin(hRad);

    const l_lms = L + 0.3963377774 * a + 0.2158037573 * b;
    const m_lms = L - 0.1055613458 * a - 0.0638541728 * b;
    const s_lms = L - 0.0894841775 * a - 1.2914855480 * b;

    const l_linear = Math.pow(Math.max(0, l_lms), 3);
    const m_linear = Math.pow(Math.max(0, m_lms), 3);
    const s_linear = Math.pow(Math.max(0, s_lms), 3);

    const r_linear = 4.0767416621 * l_linear - 3.3077115913 * m_linear + 0.2309699292 * s_linear;
    const g_linear = -1.2684380046 * l_linear + 2.6097574011 * m_linear - 0.3413193951 * s_linear;
    const b_linear = -0.0041960863 * l_linear - 0.7034186147 * m_linear + 1.7076147010 * s_linear;

    const gamma = (coeff: number) => {
      if (coeff > 0.0031308) {
        return 1.055 * Math.pow(coeff, 1 / 2.4) - 0.055;
      }
      return 12.92 * coeff;
    };

    const r = Math.min(255, Math.max(0, Math.round(gamma(r_linear) * 255)));
    const g = Math.min(255, Math.max(0, Math.round(gamma(g_linear) * 255)));
    const blueVal = Math.min(255, Math.max(0, Math.round(gamma(b_linear) * 255)));

    if (isNaN(A) || A === 1) {
      return `rgb(${r}, ${g}, ${blueVal})`;
    } else {
      return `rgba(${r}, ${g}, ${blueVal}, ${A})`;
    }
  } catch (err) {
    return "rgb(15, 23, 42)";
  }
}

export function convertOklchStringToRgb(cssString: string): string {
  if (!cssString || typeof cssString !== "string" || !cssString.includes("oklch")) {
    return cssString;
  }
  return cssString.replace(/oklch\([^)]+\)/gi, (match) => parseOklchAndConvertToRgb(match));
}

export function patchWindowContextForCanvas(win: any) {
  try {
    if (!win) return;

    if (win.getComputedStyle) {
      const origGetComp = win.getComputedStyle;
      win.getComputedStyle = function (el: Element, pseudoElt?: string | null) {
        const style = origGetComp(el, pseudoElt);
        if (!style) return style;

        return new Proxy(style, {
          get(target, prop) {
            if (prop === "getPropertyValue") {
              return function (this: any, name: string) {
                const originalVal = target.getPropertyValue(name);
                return convertOklchStringToRgb(originalVal);
              };
            }
            if (prop === "cssText") {
              return convertOklchStringToRgb(target.cssText);
            }
            const val = target[prop as any];
            if (typeof val === "function") {
              return val.bind(target);
            }
            if (typeof val === "string" && val.includes("oklch")) {
              return convertOklchStringToRgb(val);
            }
            return val;
          }
        });
      };
    }

    if (win.CSSStyleDeclaration && win.CSSStyleDeclaration.prototype) {
      const proto = win.CSSStyleDeclaration.prototype;
      const origGetProp = proto.getPropertyValue;
      if (origGetProp) {
        proto.getPropertyValue = function (this: any, name: string) {
          const val = origGetProp.call(this, name);
          return convertOklchStringToRgb(val);
        };
      }
    }
  } catch (err) {
    console.warn("Failed to patch window context for canvas:", err);
  }
}

export async function html2canvasSafe(element: HTMLElement, options: Partial<Options> = {}) {
  const originalGetComputedStyle = window.getComputedStyle;
  patchWindowContextForCanvas(window);

  const mergedOptions: Partial<Options> = {
    scale: 2.5,
    useCORS: true,
    logging: false,
    backgroundColor: "#ffffff",
    ...options,
    onclone: (clonedDoc, clonedEl) => {
      const win = clonedDoc.defaultView;
      if (win) {
        patchWindowContextForCanvas(win);
      }

      const clonedStyles = clonedDoc.querySelectorAll("style");
      clonedStyles.forEach(styleEl => {
        if (styleEl.textContent && styleEl.textContent.includes("oklch")) {
          styleEl.textContent = convertOklchStringToRgb(styleEl.textContent);
        }
      });

      const colorProps = [
        "color",
        "background-color",
        "border-color",
        "border-top-color",
        "border-right-color",
        "border-bottom-color",
        "border-left-color",
        "outline-color",
        "box-shadow",
        "text-decoration-color",
        "fill",
        "stroke"
      ];

      const clonedElements = clonedDoc.querySelectorAll("*");
      clonedElements.forEach(item => {
        const htmlEl = item as HTMLElement;
        const inlineStyle = htmlEl.getAttribute("style");
        if (inlineStyle && inlineStyle.includes("oklch")) {
          htmlEl.setAttribute("style", convertOklchStringToRgb(inlineStyle));
        }

        if (htmlEl && htmlEl.style && win) {
          try {
            const computed = win.getComputedStyle(htmlEl);
            colorProps.forEach((prop) => {
              const val = computed.getPropertyValue(prop);
              if (val && val.includes("oklch")) {
                const rgbVal = convertOklchStringToRgb(val);
                htmlEl.style.setProperty(prop, rgbVal, "important");
              }
            });
          } catch (_) {}
        }
      });

      if (clonedEl) {
        let curr: HTMLElement | null = clonedEl;
        while (curr && curr !== clonedDoc.body) {
          curr.style.opacity = "1";
          curr.style.position = "static";
          curr.style.left = "0";
          curr.style.top = "0";
          curr.style.visibility = "visible";
          curr = curr.parentElement;
        }
      }

      if (options.onclone) {
        options.onclone(clonedDoc, clonedEl);
      }
    }
  };

  try {
    return await html2canvas(element, mergedOptions);
  } finally {
    window.getComputedStyle = originalGetComputedStyle;
    try {
      const containers = document.querySelectorAll(".html2canvas-container");
      containers.forEach(c => c.remove());
    } catch (e) {
      // ignore
    }
  }
}
