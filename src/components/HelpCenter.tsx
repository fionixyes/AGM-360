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
        ? "Calculate multi-order customer refunds, percentage-based or trial-fee amounts, copy formatted notes, or send requests directly to Google Chat."
        : "Calcule reembolsos de clientes con múltiples pedidos, montos basados en porcentajes o tarifas de prueba, copie notas e introduzca solicitudes en Google Chat.",
      steps: lang === "en" ? [
        "Select your Representative Name from the registry drop-down, and pick the account type: CC (Credit Card) or PAC (Pre-Authorized Checking).",
        "Enter the customer's 5+ digit Order Number for each line item being refunded.",
        "If refunding a trial fee only, check 'Is Trial Fee Only' and enter the trial amount ($3.49, $3.99, or $7.95 for PAC). Otherwise, enter the Monthly Charge ($) and Months Billed.",
        "Click '+ Add Order Row' if the customer has multiple order transactions needing calculation.",
        "Click 'Copy to Clipboard' to save formatted calculation details for notes/Slack, OR click 'Send Request to Chat' to dispatch directly to the team room. If total exceeds $500, a High-Value Refund Alert is automatically sent to supervisors."
      ] : [
        "Seleccione su Nombre de Representante en el menú desplegable y elija el tipo de cuenta: CC (Tarjeta de Crédito) o PAC (Cheque Preautorizado).",
        "Ingrese el Número de Pedido de 5+ dígitos del cliente para cada línea de artículo que se va a reembolsar.",
        "Si solo reembolsa una tarifa de prueba, marque 'Solo Tarifa de Prueba' e ingrese el monto ($3.49, $3.99 o $7.95 para PAC). De lo contrario, ingrese el Cargo Mensual ($) y los Meses Facturados.",
        "Haga clic en '+ Agregar Fila de Pedido' si el cliente tiene múltiples transacciones para calcular.",
        "Haga clic en 'Copiar al Portapapeles' para guardar los detalles, O haga clic en 'Enviar Solicitud al Chat' para enviarlo a la sala del equipo. Si el total supera los $500, se enviará una Alerta de Reembolso Alto a los supervisores."
      ],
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
              <label className="block text-[10px] text-slate-405 font-bold uppercase mb-1">Order # & Monthly Charge</label>
              <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-1.5 font-mono text-slate-700 dark:text-slate-305 flex justify-between items-center">
                <span>94821 - $29.95 x 3 mos</span>
                <span className="text-[10px] text-indigo-505 font-bold">$89.85</span>
              </div>
            </div>
            <div>
              <label className="block text-[10px] text-slate-405 font-bold uppercase mb-1">Account Type</label>
              <div className="grid grid-cols-2 gap-1">
                <span className="bg-indigo-600 text-white rounded p-1 text-center font-bold text-[10px] cursor-pointer">Credit Card (CC)</span>
                <span className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded p-1 text-center text-[10px] cursor-pointer">PAC / ACH</span>
              </div>
            </div>
          </div>
          <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 rounded-lg p-2 text-[11px] mb-2 font-mono">
            <div className="font-bold text-emerald-800 dark:text-emerald-400">⚡ Calculated Refund Total:</div>
            <div className="text-slate-650 dark:text-slate-350">Grand Total: $89.85 (1 Order)</div>
          </div>
          <div className="flex gap-2">
            <button className="flex-1 bg-indigo-600 text-white py-1.5 rounded-lg text-[10px] font-bold">Send to Chat</button>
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
        "Select your Representative Name and choose the Extension Type: 'Days Extension' or 'Billing Discount Only'.",
        "For a Days Extension, enter the customer's current official bill date and select the grace period term (7 Days, 14 Days, 21 Days, or custom date).",
        "Optionally enter a promotional discount percentage (e.g. 10%, 20%, 50%) to reduce the invoice total.",
        "Click 'Calculate Extension / Discount' to view the updated charge date, grace days added, and new bill amount.",
        "Click 'Copy Extension Log / Statement' to paste the summary into client account notes, and click 'Submit Extension Log' to register it officially in the Google Sheet database."
      ] : [
        "Seleccione su Nombre de Representante y elija el Tipo de Prórroga: 'Prórroga de Días' o 'Solo Descuento de Facturación'.",
        "Para una Prórroga de Días, ingrese la fecha actual de cobro del cliente y seleccione el plazo de gracia (7 Días, 14 Días, 21 Días o fecha personalizada).",
        "Opcionalmente ingrese un porcentaje de descuento promocional (ej. 10%, 20%, 50%) para reducir el total de la factura.",
        "Haga clic en 'Calcular Prórroga / Descuento' para ver la nueva fecha de cobro, los días de gracia agregados y el nuevo monto.",
        "Haga clic en 'Copiar Declaración de Prórroga' para pegarla en las notas del cliente y haga clic en 'Registrar Prórroga' para guardarla en la base de datos de Google Sheets."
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
                2026-08-10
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
            <div>🚀 <strong>New Bill Date:</strong> 2026-08-17</div>
            <div>🗓️ <strong>Grace Extended:</strong> +7 calendar days</div>
          </div>
          <button className="w-full bg-sky-600 text-white py-1.5 rounded-lg text-[10px] font-bold">Submit Extension Log</button>
        </div>
      )
    },
    {
      id: "tracker",
      title: lang === "en" ? "Refund Status Tracker" : "Rastreador de Estado de Reembolsos",
      icon: "fas fa-search-dollar text-emerald-500",
      desc: lang === "en"
        ? "Look up historical and live pending refund escalations, read Supervisor authorization feedback, and track corporate audit stamps."
        : "Consulte el historial y las solicitudes de reembolso pendientes en vivo, lea los comentarios de autorización de los Supervisores y rastree los sellos de auditoría corporativa.",
      steps: lang === "en" ? [
        "Go to the Refund Status Tracker tab to view the searchable corporate refund database.",
        "Type in the search bar: search by Customer Email, Order Number, Representative Name, Lead ID, or Refund Request ID.",
        "Filter by status tags: Pending Supervisor Review, Approved, Denied, or Settled.",
        "Click on any record row to expand detailed logs, showing precise submission timestamps, supervisor feedback, approval stamps, and original notes.",
        "Use active search status updates to give calling customers immediate live resolution feedback on their pending refunds."
      ] : [
        "Vaya a la pestaña del Rastreador de Estado de Reembolsos para ver la base de datos de reembolsos corporativos.",
        "Escriba en la barra de búsqueda: busque por Correo del Cliente, Número de Pedido, Nombre del Representante, ID de Lead o ID de Solicitud de Reembolso.",
        "Filtre por etiquetas de estado: Pendiente de Revisión del Supervisor, Aprobado, Denegado o Liquidado.",
        "Haga clic en cualquier fila de registro para ver detalles completos, marcas de tiempo precisas, comentarios del supervisor y notas originales.",
        "Utilice las actualizaciones de estado en tiempo real para informar a los clientes sobre el progreso de sus solicitudes de reembolso pendientes."
      ],
      mockup: (
        <div className="border border-slate-200 dark:border-slate-800 rounded-2xl p-4 bg-slate-50 dark:bg-slate-900 text-xs shadow-inner">
          <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-2 mb-3">
            <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1">
              <i className="fas fa-search-dollar text-emerald-500" />
              {lang === "en" ? "Refund Database Search" : "Búsqueda en Base de Datos"}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-emerald-150 text-emerald-700 text-[10px] font-bold">Audit Live</span>
          </div>
          <div className="mb-2">
            <div className="relative">
              <input type="text" className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg p-1.5 pl-6 text-[10px]" readOnly value="john.doe@example.com" />
              <i className="fas fa-search absolute left-2 top-2.5 text-slate-400 text-[9px]" />
            </div>
          </div>
          <div className="space-y-1.5 max-h-[100px] overflow-hidden">
            <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-850 p-2 rounded-lg flex justify-between items-center text-[10px]">
              <div>
                <div className="font-bold text-slate-700 dark:text-slate-300">Order #94821 - John Doe</div>
                <div className="text-[8px] text-slate-400">john.doe@example.com - $89.85</div>
              </div>
              <span className="px-1.5 py-0.5 rounded-full bg-amber-500/10 text-amber-600 text-[8px] font-bold uppercase">Pending</span>
            </div>
            <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-850 p-2 rounded-lg flex justify-between items-center text-[10px] opacity-60">
              <div>
                <div className="font-bold text-slate-700 dark:text-slate-300">Order #91204 - Jane Smith</div>
                <div className="text-[8px] text-slate-400">jane@example.com - $29.95</div>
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
        "Paste or type messy raw numbers (with letters, dashes, spaces, extensions, or missing area codes) in the input text area.",
        "Select your preferred output style: 'Clean Digits Only' (e.g. 3055550199) or 'Standard Telecom Format' (e.g. +1 (305) 555-0199).",
        "The formatter dynamically strips non-numeric characters and verifies standard digit length.",
        "Click the quick-copy icon next to any number or click 'Copy All' to paste polished phone numbers directly into CRM database entry fields."
      ] : [
        "Acceda al panel Formateador de Teléfonos.",
        "Pegue o escriba los números sin formato (con letras, guiones, espacios, extensiones o sin códigos de área) en el cuadro de texto.",
        "Seleccione su estilo de salida preferido: 'Solo Dígitos Limpios' (ej. 3055550199) o 'Formato Estándar de Telecom' (ej. +1 (305) 555-0199).",
        "El formateador elimina dinámicamente caracteres no numéricos y verifica la longitud de dígitos.",
        "Haga clic en el icono de copia rápida junto a cualquier número o haga clic en 'Copiar Todos' para pegar los números pulidos directamente en los campos del CRM."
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
              <label className="block text-[9px] text-slate-405 font-bold uppercase mb-0.5">Clean Standard Output</label>
              <div className="bg-indigo-50 dark:bg-indigo-950/20 text-indigo-700 dark:text-indigo-305 p-1.5 rounded-lg font-mono text-[11px] font-bold flex justify-between items-center">
                <span>+1 (305) 555-0199</span>
                <i className="fas fa-check-circle text-emerald-500" />
              </div>
            </div>
          </div>
        </div>
      )
    },
    {
      id: "survey",
      title: lang === "en" ? "Survey Form" : "Formulario de Encuesta",
      icon: "fas fa-clipboard-list text-amber-500",
      desc: lang === "en"
        ? "Access embedded corporate Google Forms to log customer refund tickets and record retention saves made by representatives."
        : "Acceda a los formularios de Google integrados para registrar tickets de reembolso y retenciones logradas por representantes.",
      steps: lang === "en" ? [
        "Click the Survey Form tab to open the corporate survey dashboard.",
        "Use the top pill buttons to choose between the two official survey modes: 'Refund Survey' (AGM Refund Request Survey) or 'Save Survey' (Saves Made Tracker Form).",
        "Complete all mandatory questionnaire fields directly inside the embedded frame (such as Lead ID, Rep Name, Save Details, and Customer Feedback).",
        "Click Submit inside the form frame to register your survey response officially.",
        "If browser security restricts iframe interaction or you prefer full-screen viewing, click 'Open Survey Form in New Window / External Tab' at the top right."
      ] : [
        "Haga clic en la pestaña Formulario de Encuesta para abrir el panel de encuestas corporativas.",
        "Utilice los botones superiores para elegir entre los dos modos de encuesta: 'Encuesta de Reembolso' o 'Encuesta de Retención'.",
        "Complete todos los campos obligatorios dentro del marco integrado (como ID de Lead, Nombre de Rep, Detalle de Retención y Comentarios).",
        "Haga clic en Enviar dentro del marco para registrar su respuesta oficialmente.",
        "Si la seguridad del navegador restringe el marco o prefiere vista completa, haga clic en 'Abrir Formulario de Encuesta en Nueva Ventana' arriba a la derecha."
      ],
      mockup: (
        <div className="border border-slate-200 dark:border-slate-800 rounded-2xl p-4 bg-slate-50 dark:bg-slate-900 text-xs shadow-inner">
          <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-2 mb-3">
            <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1">
              <i className="fas fa-clipboard-list text-amber-500" />
              {lang === "en" ? "Corporate Survey Portal" : "Portal de Encuestas"}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 text-[10px] font-bold">Google Forms</span>
          </div>
          <div className="flex gap-1 mb-3">
            <span className="flex-1 bg-indigo-600 text-white rounded p-1 text-center font-bold text-[9px]">Refund Survey</span>
            <span className="flex-1 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded p-1 text-center text-[9px] text-slate-600 dark:text-slate-400">Save Survey</span>
          </div>
          <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 space-y-1.5 text-[10px] mb-2">
            <div className="text-slate-400 font-mono text-[9px]">AGM Refund Request Survey</div>
            <div className="font-bold text-slate-700 dark:text-slate-200">1. Customer Lead ID *</div>
            <div className="p-1 bg-slate-100 dark:bg-slate-900 border rounded text-slate-400">e.g. 849201</div>
          </div>
          <button className="w-full bg-amber-500 text-white py-1 rounded-lg text-[10px] font-bold">Open External Window</button>
        </div>
      )
    },
    {
      id: "schedule",
      title: lang === "en" ? "CS Schedule 2026" : "Horario de CS 2026",
      icon: "fas fa-calendar-alt text-teal-500",
      desc: lang === "en"
        ? "View real-time Customer Support agent work shift schedules, meal break times, floor support leads on duty, and team rosters for 2026."
        : "Consulte los horarios de turno de los agentes de soporte, horas de descanso, supervisores de piso de turno y listas de equipo para 2026.",
      steps: lang === "en" ? [
        "Click the CS Schedule 2026 tab to load live shift data synchronized from the corporate schedule Google Sheet.",
        "Use the agent search bar to quickly locate a representative by name.",
        "Filter schedules by Shift Category (Morning, Evening, Overnight, Weekend) or Department/Team.",
        "Toggle between Weekly Matrix Grid and Daily Roster view to examine shift start/end times and break windows.",
        "Check the Floor Support On-Duty panel to identify active floor leads and supervisors available for live call assistance."
      ] : [
        "Haga clic en la pestaña Horario de CS 2026 para cargar los datos de turnos sincronizados desde la hoja oficial.",
        "Utilice la barra de búsqueda para encontrar rápidamente a un representante por su nombre.",
        "Filtre los horarios por Categoría de Turno (Mañana, Tarde, Noche, Fin de Semana) o Departamento.",
        "Alterne entre la Vista Semanal y la Lista Diaria para examinar horas de inicio/fin y ventanas de descanso.",
        "Consulte el panel de Soporte de Piso para identificar supervisores activos disponibles para asistencia en llamadas."
      ],
      mockup: (
        <div className="border border-slate-200 dark:border-slate-800 rounded-2xl p-4 bg-slate-50 dark:bg-slate-900 text-xs shadow-inner">
          <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-2 mb-3">
            <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1">
              <i className="fas fa-calendar-alt text-teal-500" />
              {lang === "en" ? "Roster & Shift Matrix" : "Matriz de Horarios"}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-teal-500/10 text-teal-600 text-[10px] font-bold">2026 Live</span>
          </div>
          <div className="space-y-1.5 mb-2 text-[10px]">
            <div className="bg-white dark:bg-slate-950 p-2 rounded-lg border border-slate-200 dark:border-slate-800 flex justify-between items-center">
              <div>
                <div className="font-bold text-slate-800 dark:text-slate-200">Morning Shift</div>
                <div className="text-[9px] text-slate-400">08:00 AM - 04:30 PM EST</div>
              </div>
              <span className="px-1.5 py-0.5 bg-emerald-500/10 text-emerald-600 text-[8px] font-bold rounded">12 Reps On Duty</span>
            </div>
            <div className="bg-white dark:bg-slate-950 p-2 rounded-lg border border-slate-200 dark:border-slate-800 flex justify-between items-center">
              <div>
                <div className="font-bold text-slate-800 dark:text-slate-200">Floor Support Lead</div>
                <div className="text-[9px] text-teal-600 dark:text-teal-400 font-semibold">Active Duty</div>
              </div>
              <span className="px-1.5 py-0.5 bg-sky-500/10 text-sky-600 text-[8px] font-bold rounded">Coverage Active</span>
            </div>
          </div>
        </div>
      )
    },
    {
      id: "escalations",
      title: lang === "en" ? "CS REP Escalations" : "Escalaciones de Rep de CS",
      icon: "fas fa-layer-group text-rose-500",
      desc: lang === "en"
        ? "Submit urgent account escalations, supervisor call-backs, third-party transfers, and complex retention tickets directly to the group chat queue."
        : "Envíe escalaciones urgentes de cuenta, solicitudes de llamada de supervisor, transferencias de terceros y tickets de retención al chat grupal.",
      steps: lang === "en" ? [
        "Open the CS REP Escalations tab.",
        "Select the Escalation Category: Third Party Escalation, Supervisor Call-Back Request, High-Value Billing Dispute, or Account Retention Overrides.",
        "Fill in required customer details: Customer Name, Phone Number, Order Number / Lead ID, Customer Email, and Detailed Reason for Escalation.",
        "Review submission guidelines to ensure all mandatory call context is included.",
        "Click 'Submit Escalation to Retention Group Chat'. The system instantly transmits the structured alert payload to the live Retention Google Chat space and logs the ticket for supervisor review."
      ] : [
        "Abra la pestaña Escalaciones de Rep de CS.",
        "Seleccione la Categoría de Escalación: Escalación de Terceros, Solicitud de Llamada de Supervisor, Disputa de Facturación Alta o Retención Especial.",
        "Complete los detalles requeridos del cliente: Nombre del Cliente, Teléfono, Número de Pedido / Lead ID, Correo y Razón Detallada.",
        "Revise las directrices de envío para asegurarse de incluir todo el contexto obligatorio de la llamada.",
        "Haga clic en 'Enviar Escalación al Chat de Retención'. El sistema transmite la alerta instantáneamente a la sala de chat de Google Chat y registra el ticket."
      ],
      mockup: (
        <div className="border border-slate-200 dark:border-slate-800 rounded-2xl p-4 bg-slate-50 dark:bg-slate-900 text-xs shadow-inner">
          <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-2 mb-3">
            <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1">
              <i className="fas fa-layer-group text-rose-500" />
              {lang === "en" ? "Retention Escalation Portal" : "Portal de Escalaciones"}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-600 text-[10px] font-bold">Chat Dispatch</span>
          </div>
          <div className="space-y-1.5 text-[10px] mb-2">
            <div>
              <label className="block text-[9px] text-slate-400 font-bold uppercase mb-0.5">Escalation Type</label>
              <div className="bg-white dark:bg-slate-950 p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 font-semibold text-slate-700 dark:text-slate-300">
                Third Party Escalation
              </div>
            </div>
            <div>
              <label className="block text-[9px] text-slate-400 font-bold uppercase mb-0.5">Reason for Escalation</label>
              <div className="bg-white dark:bg-slate-950 p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 text-[9px] italic">
                Customer requesting manager retention override...
              </div>
            </div>
          </div>
          <button className="w-full bg-rose-600 text-white py-1 rounded-lg text-[10px] font-bold flex items-center justify-center gap-1">
            <i className="fas fa-paper-plane" /> Send to Retention Chat
          </button>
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
