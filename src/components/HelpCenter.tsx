import React, { useState } from "react";
import { translations, Language } from "../utils/translations";

interface HelpCenterProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
}

export default function HelpCenter({ isOpen, onClose, lang }: HelpCenterProps) {
  const [selectedSubTab, setSelectedSubTab] = useState<string>("refund");

  if (!isOpen) return null;

  // Bilingual strings for help guide
  const helpStrings = {
    en: {
      title: "AGM 360 Knowledge base & User Manual",
      subTitle: "Step-by-Step Interactive System Guides & Schematic Previews",
      close: "Close Guide",
      features: "Features",
      guide: "Step-by-Step Guide",
      screenshotPreview: "Visual Interface Schematic (Live Mockup)",
      selectFeature: "Select a tool below to view its manual:",
    },
    es: {
      title: "Base de Conocimientos y Manual de AGM 360",
      subTitle: "Guías de Sistema Interactivas Paso a Paso y Vistas Esquemáticas",
      close: "Cerrar Guía",
      features: "Funcionalidades",
      guide: "Guía Paso a Paso",
      screenshotPreview: "Esquema Visual de la Interfaz (Vista Previa)",
      selectFeature: "Seleccione una herramienta a continuación para ver su manual:",
    }
  };

  const currentStrings = helpStrings[lang];

  // Manual configuration
  const generalHelp = [
    {
      id: "refund",
      title: lang === "en" ? "Refund Calculator" : "Calculadora de Reembolsos",
      icon: "fas fa-calculator text-indigo-500",
      desc: lang === "en"
        ? "Calculate exact percentage-based or date-pro-rated customer refunds, partial discounts, and compile them into clean reports."
        : "Calcule reembolsos exactos basados en porcentajes o prorrateados por fecha, descuentos parciales y genere reportes limpios.",
      steps: lang === "en" ? [
        "Select the customer's purchase or bill date and enter the original invoice transaction amount.",
        "Choose a Refund Type: Pro-rated (automatic calculation of unused days), Percentage-based (e.g. 50% or 100%), or Custom Policy Exception.",
        "Click the 'Calculate Refund' button to generate a detailed breakdown.",
        "If the refund amount exceeds representative limits, enter supervisor approval details or escalate to the supervisor queue.",
        "Click the clipboard copy button to copy the professionally formatted summary to paste into Slack/Gmail."
      ] : [
        "Seleccione la fecha de compra o factura del cliente e ingrese el monto original de la transacción.",
        "Elija un Tipo de Reembolso: Prorrateado (cálculo automático de días no utilizados), Basado en Porcentaje (ej. 50% o 100%) o Excepción de Política Personalizada.",
        "Haga clic en el botón 'Calcular Reembolso' para generar un desglose detallado.",
        "Si el monto del reembolso supera los límites de su rol, ingrese los detalles de la aprobación del supervisor o escale la solicitud.",
        "Haga clic en el botón de copiar al portapapeles para copiar el resumen con formato profesional listo para pegar en Slack/Gmail."
      ],
      // HTML Mock representing a miniature version of the Refund Calculator
      mockup: (
        <div className="border border-slate-200 dark:border-slate-800 rounded-2xl p-4 bg-slate-50 dark:bg-slate-900 text-xs shadow-inner">
          <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-2 mb-3">
            <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1">
              <i className="fas fa-calculator text-indigo-500" />
              {lang === "en" ? "Refund Engine Pro" : "Motor de Reembolsos Pro"}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-indigo-150 text-indigo-700 text-[10px] font-bold">Step 1 & 2</span>
          </div>
          <div className="space-y-2 mb-3">
            <div>
              <label className="block text-[10px] text-slate-405 font-bold uppercase mb-1">Transaction Total ($)</label>
              <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-1.5 font-mono text-slate-700 dark:text-slate-305 flex justify-between items-center">
                <span>$299.00</span>
                <span className="text-[10px] text-indigo-505 font-bold">Input Amount</span>
              </div>
            </div>
            <div>
              <label className="block text-[10px] text-slate-405 font-bold uppercase mb-1">Refund Type</label>
              <div className="grid grid-cols-3 gap-1">
                <span className="bg-indigo-600 text-white rounded p-1 text-center font-bold text-[10px] cursor-pointer">Prorated</span>
                <span className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded p-1 text-center text-[10px] cursor-pointer">50% Half</span>
                <span className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded p-1 text-center text-[10px] cursor-pointer">100% Full</span>
              </div>
            </div>
          </div>
          <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 rounded-lg p-2 text-[11px] mb-2 font-mono">
            <div className="font-bold text-emerald-800 dark:text-emerald-400">⚡ Result Output:</div>
            <div className="text-slate-650 dark:text-slate-350">Approved Refund: $149.50 (50.00%)</div>
          </div>
          <div className="flex gap-2">
            <button className="flex-1 bg-indigo-600 text-white py-1.5 rounded-lg text-[10px] font-bold">Calculate</button>
            <button className="bg-slate-200 dark:bg-slate-800 px-2 rounded-lg text-slate-700 dark:text-slate-300"><i className="fas fa-copy" /></button>
          </div>
        </div>
      )
    },
    {
      id: "billing",
      title: lang === "en" ? "Billing Extension" : "Prórroga de Facturación",
      icon: "fas fa-calendar-plus text-sky-500",
      desc: lang === "en"
        ? "Calculate extended payment grace periods, promotional billing discounts, and customized scheduling for client renewals."
        : "Calcule períodos de gracia de pago extendidos, descuentos de facturación promocionales y programación personalizada para renovación de clientes.",
      steps: lang === "en" ? [
        "Set the client's current official invoice or charge date.",
        "Choose an Extension Duration: Select from standard pre-sets (7 Days, 14 Days, 21 Days) or pick a custom date.",
        "Add a percentage promotional discount to the extended invoice if needed.",
        "Examine the generated billing extension log highlighting the original vs. new billing schedule.",
        "Click the 'Copy Extension Statement' to document the updated log inside internal client notes."
      ] : [
        "Establezca la fecha actual de cobro o factura oficial del cliente.",
        "Elija una Duración de Prórroga: Seleccione entre pre-ajustes estándar (7 Días, 14 Días, 21 Días) o elija una fecha personalizada.",
        "Agregue un porcentaje de descuento promocional a la factura prorrogada si es necesario.",
        "Revise el registro de prórroga generado que resalta el calendario de pago original vs. el nuevo.",
        "Haga clic en 'Copiar Declaración de Prórroga' para registrar los cambios en las notas internas de la cuenta del cliente."
      ],
      mockup: (
        <div className="border border-slate-200 dark:border-slate-800 rounded-2xl p-4 bg-slate-50 dark:bg-slate-900 text-xs shadow-inner">
          <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-2 mb-3">
            <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1">
              <i className="fas fa-calendar-plus text-sky-500" />
              {lang === "en" ? "Grace Period Scheduler" : "Programador de Gracia"}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-sky-150 text-sky-700 text-[10px] font-bold">Step 1 & 2</span>
          </div>
          <div className="space-y-3 mb-3">
            <div>
              <label className="block text-[10px] text-slate-405 font-bold uppercase mb-1">Current Bill Date</label>
              <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-1.5 font-mono text-slate-700 dark:text-slate-305">
                2026-07-20
              </div>
            </div>
            <div>
              <label className="block text-[10px] text-slate-405 font-bold uppercase mb-1">Extension Term</label>
              <div className="grid grid-cols-4 gap-1">
                <span className="bg-sky-600 text-white rounded p-1 text-center font-bold text-[9px]">7 Days</span>
                <span className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded p-1 text-center text-[9px]">14 Days</span>
                <span className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded p-1 text-center text-[9px]">21 Days</span>
                <span className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded p-1 text-center text-[9px]">Custom</span>
              </div>
            </div>
          </div>
          <div className="bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900 rounded-lg p-2 text-[10px] mb-2 font-mono text-slate-650 dark:text-slate-350">
            <div>🚀 <strong>New Bill Date:</strong> 2026-07-27</div>
            <div>🗓️ <strong>Grace Extended:</strong> +7 calendar days</div>
          </div>
          <button className="w-full bg-sky-600 text-white py-1.5 rounded-lg text-[10px] font-bold">Copy Log Details</button>
        </div>
      )
    },
    {
      id: "tracker",
      title: lang === "en" ? "Status Tracker" : "Rastreador de Estado",
      icon: "fas fa-search-dollar text-emerald-500",
      desc: lang === "en"
        ? "Look up historical and live pending refund escalations, read Supervisor authorization feedback, and track corporate audit stamps."
        : "Consulte el historial y las solicitudes de reembolso pendientes en vivo, lea los comentarios de autorización de los Supervisores y rastree los sellos de auditoría corporativa.",
      steps: lang === "en" ? [
        "Go to the Status Tracker tab to view the searchable database of all logged refunds.",
        "Type in the search field: you can search by Customer Email, Representative Name, ID, or Transaction Code.",
        "Filter by Status tags: Pending Supervisor Approval, Approved, Denied, or Settled.",
        "Click on any record row to expand detailed logs, showcasing precise times and original request notes.",
        "Use the active search feedback to update customers regarding active ticket resolutions in real-time."
      ] : [
        "Vaya a la pestaña del Rastreador de Estado para ver la base de datos de todos los reembolsos registrados.",
        "Escriba en el campo de búsqueda: puede buscar por Correo del Cliente, Nombre del Representante, ID o Código de Transacción.",
        "Filtre por etiquetas de Estado: Pendiente de Aprobación del Supervisor, Aprobado, Denegado o Liquidado.",
        "Haga clic en cualquier fila para expandir los detalles del registro, mostrando marcas de tiempo y notas originales.",
        "Use la retroalimentación de búsqueda activa para actualizar a los clientes sobre el estado de sus solicitudes en tiempo real."
      ],
      mockup: (
        <div className="border border-slate-200 dark:border-slate-800 rounded-2xl p-4 bg-slate-50 dark:bg-slate-900 text-xs shadow-inner">
          <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-2 mb-3">
            <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1">
              <i className="fas fa-search-dollar text-emerald-500" />
              {lang === "en" ? "Escalation Database Lookup" : "Búsqueda en Base de Datos"}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-emerald-150 text-emerald-700 text-[10px] font-bold">Audit Live</span>
          </div>
          <div className="mb-2">
            <div className="relative">
              <input type="text" placeholder="Search customer email..." className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg p-1.5 pl-6 text-[10px]" readOnly value="john.doe@example.com" />
              <i className="fas fa-search absolute left-2 top-2.5 text-slate-400 text-[9px]" />
            </div>
          </div>
          <div className="space-y-1.5 max-h-[100px] overflow-hidden">
            <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-850 p-2 rounded-lg flex justify-between items-center text-[10px]">
              <div>
                <div className="font-bold text-slate-700 dark:text-slate-300">John Doe</div>
                <div className="text-[8px] text-slate-400">john.doe@example.com</div>
              </div>
              <span className="px-1.5 py-0.5 rounded-full bg-amber-500/10 text-amber-600 text-[8px] font-bold uppercase">Pending</span>
            </div>
            <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-850 p-2 rounded-lg flex justify-between items-center text-[10px] opacity-60">
              <div>
                <div className="font-bold text-slate-700 dark:text-slate-300">Jane Smith</div>
                <div className="text-[8px] text-slate-400">jane@example.com</div>
              </div>
              <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 text-[8px] font-bold uppercase">Approved</span>
            </div>
          </div>
        </div>
      )
    },
    {
      id: "formatter",
      title: lang === "en" ? "Phone Formatter" : "Formateador de Teléfono",
      icon: "fas fa-phone-alt text-violet-500",
      desc: lang === "en"
        ? "Clean and format messy user-inputted phone numbers instantly into standardized international telecom standard E.164 formats."
        : "Limpie y formatee instantáneamente números de teléfono desordenados introducidos por los usuarios en formatos estandarizados internacionales E.164.",
      steps: lang === "en" ? [
        "Access the Phone Formatter panel.",
        "Paste or type the raw numbers (with letters, dashes, spaces, or missing area codes) in the text box.",
        "The formatter dynamically strips non-numeric characters and verifies standard length.",
        "Check the output preview displaying clean standard outputs, such as +1 (XXX) XXX-XXXX.",
        "Click the row or the quick-copy button to paste the polished number straight into CRM database entry fields."
      ] : [
        "Acceda al panel Formateador de Teléfonos.",
        "Pegue o escriba los números sin formato (con letras, guiones, espacios o sin códigos de área) en el cuadro de texto.",
        "El formateador elimina dinámicamente caracteres no numéricos y verifica la longitud estándar.",
        "Revise la vista previa de salida que muestra formatos limpios como +1 (XXX) XXX-XXXX.",
        "Haga clic en la fila o en el botón de copia rápida para pegar el número pulido directamente en los campos de entrada de la base de datos CRM."
      ],
      mockup: (
        <div className="border border-slate-200 dark:border-slate-800 rounded-2xl p-4 bg-slate-50 dark:bg-slate-900 text-xs shadow-inner">
          <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-2 mb-3">
            <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1">
              <i className="fas fa-phone-alt text-violet-500" />
              {lang === "en" ? "Direct Telecom Formatter" : "Formateador de Telecomunicaciones"}
            </span>
          </div>
          <div className="space-y-2 mb-2">
            <div>
              <label className="block text-[9px] text-slate-405 font-bold uppercase mb-0.5">Raw Messy Paste</label>
              <input type="text" className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg p-1.5 text-[10px]" readOnly value="1-305- 555 - 0199  ext. 5" />
            </div>
            <div>
              <label className="block text-[9px] text-slate-405 font-bold uppercase mb-0.5">Output</label>
              <div className="bg-indigo-50 dark:bg-indigo-950/20 text-indigo-700 dark:text-indigo-305 p-1.5 rounded-lg font-mono text-[11px] font-bold flex justify-between items-center">
                <span>3055550199</span>
                <i className="fas fa-check-circle text-emerald-500" />
              </div>
            </div>
          </div>
        </div>
      )
    }
  ];

  const activeHelpList = generalHelp;
  const currentHelpItem = activeHelpList.find(h => h.id === selectedSubTab) || activeHelpList[0];

  return (
    <div className="fixed inset-0 bg-slate-950/70 dark:bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fadeIn" id="help-modal-container">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-805 rounded-3xl shadow-2xl max-w-5xl w-full h-[90vh] md:h-[80vh] flex flex-col overflow-hidden font-sans">
        
        {/* Help Center Header */}
        <div className="p-5 md:p-6 bg-gradient-to-r from-indigo-900 to-indigo-950 text-white flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-indigo-900">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-indigo-600 flex items-center justify-center text-sm shadow-md">
                <i className="fas fa-book-open" />
              </div>
              <h2 className="text-xl font-black font-display tracking-tight text-white">
                {currentStrings.title}
              </h2>
            </div>
            <p className="text-xs text-indigo-250 font-medium mt-1">
              {currentStrings.subTitle}
            </p>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-indigo-800 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-1.5 border border-indigo-700 self-stretch md:self-auto justify-center"
          >
            <i className="fas fa-times-circle" /> {currentStrings.close}
          </button>
        </div>

        {/* Inner Panel Content (Split View: Sidebar navigation + detailed manual block + Schematic mock preview) */}

        {/* Inner Panel Content (Split View: Sidebar navigation + detailed manual block + Schematic mock preview) */}
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden bg-white dark:bg-slate-900">
          
          {/* Left Navigation: Feature list */}
          <div className="w-full md:w-80 border-r border-slate-150 dark:border-slate-805 overflow-y-auto p-4 space-y-2 bg-slate-50/50 dark:bg-slate-950/30">
            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-widest block mb-3 px-1">
              {currentStrings.selectFeature}
            </span>
            {activeHelpList.map((item) => (
              <button
                key={item.id}
                onClick={() => setSelectedSubTab(item.id)}
                className={`w-full text-left p-3 rounded-xl transition-all border flex items-start gap-3 ${
                  selectedSubTab === item.id
                    ? "bg-indigo-50 dark:bg-indigo-950/30 border-indigo-250 dark:border-indigo-900/50 text-indigo-950 dark:text-indigo-100 shadow-xs"
                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-650 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-850"
                }`}
              >
                <div className={`w-8 h-8 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-center shrink-0`}>
                  <i className={item.icon} />
                </div>
                <div>
                  <span className="font-bold text-xs block text-slate-900 dark:text-white">{item.title}</span>
                  <span className="text-[10px] text-slate-450 dark:text-slate-400 block truncate mt-0.5 max-w-[180px]">{item.desc}</span>
                </div>
              </button>
            ))}
          </div>

          {/* Right Main Panel: Step by Step manual + schematic screenshot mockup preview */}
          <div className="flex-1 overflow-y-auto p-6 md:p-8 space-y-8 flex flex-col lg:flex-row gap-8">
            
            {/* Guide Steps */}
            <div className="flex-1 space-y-6">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <i className={`${currentHelpItem.icon} text-lg`} />
                  <h3 className="text-xl font-black text-slate-900 dark:text-white font-display">
                    {currentHelpItem.title}
                  </h3>
                </div>
                <p className="text-xs text-slate-500 leading-relaxed font-semibold">
                  {currentHelpItem.desc}
                </p>
              </div>

              <div className="border-t border-slate-100 dark:border-slate-800 pt-5 space-y-4">
                <h4 className="text-xs text-slate-400 font-bold uppercase tracking-wider flex items-center gap-2">
                  <i className="fas fa-list-ol text-indigo-505" /> {currentStrings.guide}
                </h4>
                
                <ol className="space-y-3.5">
                  {currentHelpItem.steps.map((step, idx) => (
                    <li key={idx} className="flex gap-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      <span className="w-5 h-5 rounded-full bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 font-bold text-[10px] flex items-center justify-center shrink-0 border border-indigo-200 dark:border-indigo-900">
                        {idx + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            {/* Visual Interface Mockup ("Screenshot") */}
            <div className="w-full lg:w-72 shrink-0 space-y-4">
              <h4 className="text-xs text-slate-400 font-bold uppercase tracking-wider flex items-center gap-2">
                <i className="fas fa-image text-indigo-505" /> {currentStrings.screenshotPreview}
              </h4>
              <div className="p-1 bg-white dark:bg-slate-950 border-2 border-slate-200 dark:border-slate-800 rounded-3xl shadow-md">
                {currentHelpItem.mockup}
              </div>
              <div className="bg-indigo-50 dark:bg-indigo-950/20 border border-indigo-100 dark:border-indigo-900 rounded-2xl p-4 text-[10px] leading-relaxed text-indigo-800/80 dark:text-indigo-300/85">
                <i className="fas fa-info-circle mr-1 text-indigo-500" />
                {lang === "en" 
                  ? "This interactive manual mimics actual real-time application layouts. Click options inside the left sidebar navigation anytime to switch between manuals."
                  : "Este manual interactivo imita los diseños reales de la aplicación en tiempo real. Haga clic en las opciones del panel izquierdo en cualquier momento para cambiar de manual."
                }
              </div>
            </div>

          </div>

        </div>

      </div>
    </div>
  );
}
