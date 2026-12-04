import type { ActiveView, AppLanguage } from "../types";

export interface LanguageOption {
  code: AppLanguage;
  shortCode: string;
  label: string;
  nativeName: string;
  locale: string;
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  {
    code: "en-GB",
    shortCode: "EN-GB",
    label: "English (UK)",
    nativeName: "English (UK)",
    locale: "en-GB",
  },
  {
    code: "ru",
    shortCode: "RU",
    label: "Russian",
    nativeName: "Русский",
    locale: "ru-RU",
  },
  {
    code: "es",
    shortCode: "ES",
    label: "Spanish",
    nativeName: "Español",
    locale: "es-ES",
  },
];

export interface OnelessMessages {
  tagline: string;
  nav: Record<ActiveView, string>;
  mobileNav: {
    today: string;
    tasks: string;
    habits: string;
    clarity: string;
    more: string;
  };
  header: {
    searchJump: string;
    askClarity: string;
    quickCapture: string;
    add: string;
    claimAdmin: string;
    signIn: string;
    languageLabel: string;
  };
  today: {
    morning: string;
    afternoon: string;
    evening: string;
    intentionPrompt: string;
    intentionPlaceholder: string;
    quickStarters: string;
    windDown: string;
    dailyBrief: string;
    refreshBrief: string;
    preparingBrief: string;
    clarityIndex: string;
    dailyFocusCap: string;
    slots: string;
    plannedFocusTime: string;
    openMargin: string;
    completedToday: string;
    intentionallyDropped: string;
    inboxTriage: string;
    waiting: string;
    triageAction: string;
    essentialFocus: string;
    essentialSub: string;
    allCommitments: string;
    focusPlaceholder: string;
    focusFullPlaceholder: string;
    addBtn: string;
    focusTimer: string;
    breathe: string;
    zenMode: string;
    dayRhythm: string;
    addBlock: string;
    todayRoutines: string;
    grid7d: string;
    onYourRadar: string;
    quickProtect: string;
    noBlocks: string;
    noRoutines: string;
    noFocusTitle: string;
  };
  tasks: {
    heading: string;
    subheading: string;
    placeholder: string;
    addCommitment: string;
    focus: string;
    inbox: string;
    scheduled: string;
    completed: string;
    dropped: string;
  };
  notes: {
    heading: string;
    subheading: string;
    newNote: string;
    searchPlaceholder: string;
    distill: string;
    distilling: string;
    pin: string;
    pinned: string;
    edit: string;
    preview: string;
  };
  habits: {
    heading: string;
    subheading: string;
    placeholder: string;
    addRoutine: string;
    target: string;
    perWeek: string;
  };
  subscriptions: {
    monthlyRunRate: string;
    whatIfTrim: string;
    reclaimedMonthly: string;
    addBill: string;
    billPlaceholder: string;
    all: string;
    active: string;
    review: string;
    cancelled: string;
  };
  review: {
    heading: string;
    subheading: string;
    logReflection: string;
    weeklySynthesis: string;
    refreshSynthesis: string;
    timeReclaimed: string;
    weeklySteps: string;
    routineRhythm: string;
    overheadSplit: string;
    stepDistribution: string;
    eveningReflections: string;
  };
  clarity: {
    heading: string;
    subheading: string;
    chatTab: string;
    triageTab: string;
    askPlaceholder: string;
    send: string;
    stop: string;
    saveAsNote: string;
    savedNote: string;
  };
  settings: {
    preferencesTitle: string;
    preferencesSub: string;
    languageTitle: string;
    languageHint: string;
    workspaceLabel: string;
    focusLimit: string;
    timezone: string;
    weekStarts: string;
    stepGoal: string;
    householdOwners: string;
    distanceUnit: string;
    focusChime: string;
    appearance: string;
    system: string;
    light: string;
    dark: string;
    remindersTitle: string;
    dataOwnershipTitle: string;
    cleanSlateTitle: string;
  };
}

const MESSAGES: Record<AppLanguage, OnelessMessages> = {
  "en-GB": {
    tagline: "Less to manage. More life to live.",
    nav: {
      today: "Today",
      tasks: "Commitments",
      notes: "Notes",
      habits: "Routines & Steps",
      subscriptions: "Recurring Bills",
      review: "Weekly Review",
      clarity: "Clarity Studio",
      platform: "ONELESS Cloud",
      settings: "Settings",
    },
    mobileNav: {
      today: "Today",
      tasks: "Tasks",
      habits: "Routines",
      clarity: "Clarity",
      more: "More",
    },
    header: {
      searchJump: "Search / Jump...",
      askClarity: "Ask Clarity",
      quickCapture: "Quick Capture",
      add: "Add",
      claimAdmin: "Claim Admin",
      signIn: "Sign In",
      languageLabel: "Language",
    },
    today: {
      morning: "Good morning",
      afternoon: "Good afternoon",
      evening: "Good evening",
      intentionPrompt: "Today's Guiding Intention",
      intentionPlaceholder: "What would make today feel calm and complete?",
      quickStarters: "Quick starters:",
      windDown: "Wind-Down",
      dailyBrief: "Daily AI Brief",
      refreshBrief: "Refresh Brief",
      preparingBrief: "Preparing Brief...",
      clarityIndex: "ONELESS Clarity Index",
      dailyFocusCap: "Daily Focus Cap",
      slots: "slots",
      plannedFocusTime: "Planned Focus Time",
      openMargin: "open day margin",
      completedToday: "Completed Today",
      intentionallyDropped: "intentionally dropped",
      inboxTriage: "Inbox Triage",
      waiting: "waiting",
      triageAction: "Triage with Clarity AI",
      essentialFocus: "Essential Focus",
      essentialSub: "Order what matters most. Cap at",
      allCommitments: "All commitments",
      focusPlaceholder: "Add an essential commitment for today...",
      focusFullPlaceholder: "Focus slots full — new item will enter Inbox...",
      addBtn: "Add",
      focusTimer: "Focus Timer",
      breathe: "Breathe (60s)",
      zenMode: "Zen Mode",
      dayRhythm: "Day Rhythm",
      addBlock: "Add Block",
      todayRoutines: "Today's Routines",
      grid7d: "7-day grid",
      onYourRadar: "On Your Radar",
      quickProtect: "Quick protect:",
      noBlocks: "No time blocks scheduled today. Keep your calendar spacious or tap a quick protect preset above.",
      noRoutines: "No active routines tracked yet.",
      noFocusTitle: "Your focus slots are open.",
    },
    tasks: {
      heading: "Commitments Queue",
      subheading: "Organise essentials cleanly across Today's Focus, Inbox, and Scheduled queues.",
      placeholder: "Capture a new commitment...",
      addCommitment: "Add Commitment",
      focus: "Today's Focus",
      inbox: "Inbox",
      scheduled: "Scheduled",
      completed: "Completed",
      dropped: "Dropped",
    },
    notes: {
      heading: "Notes & Reference",
      subheading: "Write Markdown thoughts cleanly, preview them, or extract up to 3 actionable commitments.",
      newNote: "New Note",
      searchPlaceholder: "Search notes...",
      distill: "Distill to Tasks",
      distilling: "Extracting...",
      pin: "Pin",
      pinned: "Pinned",
      edit: "Edit",
      preview: "Preview",
    },
    habits: {
      heading: "Weekly Routine Rhythm",
      subheading: "Track a small number of sustainable anchors rather than an exhausting checklist.",
      placeholder: "Add a simple daily or weekly routine...",
      addRoutine: "Add Routine",
      target: "Target:",
      perWeek: "/ wk",
    },
    subscriptions: {
      monthlyRunRate: "Active Monthly Run-Rate",
      whatIfTrim: "What-If Trim Savings",
      reclaimedMonthly: "Reclaimed Monthly",
      addBill: "Add Bill",
      billPlaceholder: "Subscription or recurring bill name...",
      all: "all",
      active: "active",
      review: "review",
      cancelled: "cancelled",
    },
    review: {
      heading: "Weekly Review & Simplification Ledger",
      subheading: "Real figures from your commitments, steps, routines, and trimmed overhead.",
      logReflection: "Log Evening Reflection",
      weeklySynthesis: "Weekly AI Synthesis",
      refreshSynthesis: "Refresh AI Synthesis",
      timeReclaimed: "Time Reclaimed",
      weeklySteps: "Weekly Steps",
      routineRhythm: "Routine Rhythm",
      overheadSplit: "Overhead Split",
      stepDistribution: "7-Day Step Distribution",
      eveningReflections: "Evening Reflections",
    },
    clarity: {
      heading: "Clarity Studio",
      subheading: "Chat smoothly with your workspace or distill scattered thoughts into calm daily priorities.",
      chatTab: "Clarity Chat",
      triageTab: "Brain-Dump Triage",
      askPlaceholder: "Ask Clarity Studio to simplify your day or audit bills...",
      send: "Send",
      stop: "Stop",
      saveAsNote: "Save as Note",
      savedNote: "Saved Note",
    },
    settings: {
      preferencesTitle: "Workspace Preferences",
      preferencesSub: "Tailor your daily focus cap, language, and visual environment.",
      languageTitle: "Interface & AI Language",
      languageHint: "Applies to navigation, headings, dates, and Clarity AI responses.",
      workspaceLabel: "Workspace Label",
      focusLimit: "Daily Focus Limit (1–5 slots)",
      timezone: "Time Zone",
      weekStarts: "Week Starts On",
      stepGoal: "Daily Step Goal (1,000–50,000)",
      householdOwners: "Household Owners (comma-separated)",
      distanceUnit: "Step Distance Unit",
      focusChime: "Focus Completion Chime",
      appearance: "Appearance",
      system: "System",
      light: "Light",
      dark: "Dark",
      remindersTitle: "Reminders & Quiet Hours",
      dataOwnershipTitle: "Data Ownership & Backup",
      cleanSlateTitle: "Clean Slate",
    },
  },
  ru: {
    tagline: "Меньше лишнего. Больше жизни.",
    nav: {
      today: "Сегодня",
      tasks: "Задачи и фокус",
      notes: "Заметки",
      habits: "Привычки и шаги",
      subscriptions: "Подписки и счета",
      review: "Итоги недели",
      clarity: "Студия Ясности",
      platform: "ONELESS Cloud",
      settings: "Настройки",
    },
    mobileNav: {
      today: "Сегодня",
      tasks: "Задачи",
      habits: "Ритм",
      clarity: "Ясность",
      more: "Ещё",
    },
    header: {
      searchJump: "Поиск / Переход...",
      askClarity: "Спросить Clarity",
      quickCapture: "Быстрая запись",
      add: "Добавить",
      claimAdmin: "Создать админа",
      signIn: "Войти",
      languageLabel: "Язык",
    },
    today: {
      morning: "Доброе утро",
      afternoon: "Добрый день",
      evening: "Добрый вечер",
      intentionPrompt: "Главный фокус на сегодня",
      intentionPlaceholder: "Что сделает сегодняшний день спокойным и завершённым?",
      quickStarters: "Идеи:",
      windDown: "Итоги дня",
      dailyBrief: "Сводка дня AI",
      refreshBrief: "Обновить сводку",
      preparingBrief: "Готовим сводку...",
      clarityIndex: "Индекс ясности ONELESS",
      dailyFocusCap: "Лимит фокуса",
      slots: "слотов",
      plannedFocusTime: "План по времени",
      openMargin: "свободного запаса",
      completedToday: "Сделано сегодня",
      intentionallyDropped: "осознанно убрано",
      inboxTriage: "Разбор входящих",
      waiting: "ожидает",
      triageAction: "Разобрать с Clarity AI",
      essentialFocus: "Главный фокус дня",
      essentialSub: "Расставьте главное. Максимум",
      allCommitments: "Все задачи",
      focusPlaceholder: "Добавить ключевую задачу на сегодня...",
      focusFullPlaceholder: "Лимит фокуса заполнен — задача пойдёт во Входящие...",
      addBtn: "Добавить",
      focusTimer: "Таймер фокуса",
      breathe: "Дыхание (60с)",
      zenMode: "Дзен-режим",
      dayRhythm: "Ритм дня",
      addBlock: "Добавить блок",
      todayRoutines: "Привычки сегодня",
      grid7d: "Сетка 7 дней",
      onYourRadar: "На радаре",
      quickProtect: "Быстрая защита:",
      noBlocks: "На сегодня нет блоков времени. Сохраняйте пространство или выберите шаблон выше.",
      noRoutines: "Активных привычек пока нет.",
      noFocusTitle: "Слоты фокуса свободны.",
    },
    tasks: {
      heading: "Очередь задач",
      subheading: "Спокойно распределяйте важное между Фокусом дня, Входящими и Планом.",
      placeholder: "Записать новую задачу...",
      addCommitment: "Добавить задачу",
      focus: "Фокус дня",
      inbox: "Входящие",
      scheduled: "Запланировано",
      completed: "Завершено",
      dropped: "Отменено",
    },
    notes: {
      heading: "Заметки и база знаний",
      subheading: "Пишите в Markdown, просматривайте и извлекайте до 3 ключевых действий.",
      newNote: "Новая заметка",
      searchPlaceholder: "Поиск по заметкам...",
      distill: "Извлечь задачи",
      distilling: "Анализ...",
      pin: "Закрепить",
      pinned: "Закреплено",
      edit: "Редактор",
      preview: "Просмотр",
    },
    habits: {
      heading: "Еженедельный ритм привычек",
      subheading: "Отслеживайте лишь главные опоры дня без перегрузки.",
      placeholder: "Добавить простую привычку...",
      addRoutine: "Добавить привычку",
      target: "Цель:",
      perWeek: "/ нед",
    },
    subscriptions: {
      monthlyRunRate: "Ежемесячные расходы",
      whatIfTrim: "Потенциал экономии",
      reclaimedMonthly: "Сэкономлено в месяц",
      addBill: "Добавить счёт",
      billPlaceholder: "Название подписки или регулярного платежа...",
      all: "все",
      active: "активные",
      review: "проверить",
      cancelled: "отменённые",
    },
    review: {
      heading: "Итоги недели и баланс",
      subheading: "Реальные цифры по задачам, шагам, привычкам и сокращённым расходам.",
      logReflection: "Записать вечерний итог",
      weeklySynthesis: "Итог недели AI",
      refreshSynthesis: "Обновить итог AI",
      timeReclaimed: "Освобождено времени",
      weeklySteps: "Шаги за неделю",
      routineRhythm: "Ритм привычек",
      overheadSplit: "Структура счетов",
      stepDistribution: "Шаги за 7 дней",
      eveningReflections: "Вечерние размышления",
    },
    clarity: {
      heading: "Студия Ясности",
      subheading: "Общайтесь с вашим пространством или превращайте поток мыслей в ясный план.",
      chatTab: "Чат Clarity",
      triageTab: "Разбор мыслей",
      askPlaceholder: "Спросите Clarity, как упростить день или проверить подписки...",
      send: "Отправить",
      stop: "Стоп",
      saveAsNote: "В заметки",
      savedNote: "Сохранено",
    },
    settings: {
      preferencesTitle: "Настройки пространства",
      preferencesSub: "Настройте дневной лимит фокуса, язык и внешний вид.",
      languageTitle: "Язык интерфейса и AI",
      languageHint: "Применяется к меню, заголовкам, датам и ответам Clarity AI.",
      workspaceLabel: "Название пространства",
      focusLimit: "Лимит фокуса на день (1–5)",
      timezone: "Часовой пояс",
      weekStarts: "Начало недели",
      stepGoal: "Цель шагов в день (1 000–50 000)",
      householdOwners: "Участники семьи (через запятую)",
      distanceUnit: "Единица дистанции",
      focusChime: "Звук завершения таймера",
      appearance: "Оформление",
      system: "Системная",
      light: "Светлая",
      dark: "Тёмная",
      remindersTitle: "Напоминания и тихие часы",
      dataOwnershipTitle: "Данные и резервные копии",
      cleanSlateTitle: "Чистый лист",
    },
  },
  es: {
    tagline: "Menos que gestionar. Más vida que vivir.",
    nav: {
      today: "Hoy",
      tasks: "Compromisos",
      notes: "Notas",
      habits: "Rutinas y Pasos",
      subscriptions: "Pagos Recurrentes",
      review: "Resumen Semanal",
      clarity: "Estudio Clarity",
      platform: "ONELESS Cloud",
      settings: "Ajustes",
    },
    mobileNav: {
      today: "Hoy",
      tasks: "Tareas",
      habits: "Rutinas",
      clarity: "Clarity",
      more: "Más",
    },
    header: {
      searchJump: "Buscar / Ir...",
      askClarity: "Preguntar a Clarity",
      quickCapture: "Captura Rápida",
      add: "Añadir",
      claimAdmin: "Crear Admin",
      signIn: "Iniciar Sesión",
      languageLabel: "Idioma",
    },
    today: {
      morning: "Buenos días",
      afternoon: "Buenas tardes",
      evening: "Buenas noches",
      intentionPrompt: "Intención Principal de Hoy",
      intentionPlaceholder: "¿Qué haría que hoy se sienta tranquilo y completo?",
      quickStarters: "Ideas rápidas:",
      windDown: "Cierre del Día",
      dailyBrief: "Resumen Diario AI",
      refreshBrief: "Actualizar Resumen",
      preparingBrief: "Preparando resumen...",
      clarityIndex: "Índice de Claridad ONELESS",
      dailyFocusCap: "Límite de Enfoque",
      slots: "espacios",
      plannedFocusTime: "Tiempo Planificado",
      openMargin: "de margen libre",
      completedToday: "Completado Hoy",
      intentionallyDropped: "descartado adrede",
      inboxTriage: "Bandeja de Entrada",
      waiting: "pendientes",
      triageAction: "Priorizar con Clarity AI",
      essentialFocus: "Enfoque Esencial",
      essentialSub: "Ordena lo más importante. Límite de",
      allCommitments: "Todos los compromisos",
      focusPlaceholder: "Añadir un compromiso esencial para hoy...",
      focusFullPlaceholder: "Espacios llenos — pasará a la Bandeja...",
      addBtn: "Añadir",
      focusTimer: "Temporizador",
      breathe: "Respirar (60s)",
      zenMode: "Modo Zen",
      dayRhythm: "Ritmo del Día",
      addBlock: "Añadir Bloque",
      todayRoutines: "Rutinas de Hoy",
      grid7d: "Tabla 7 días",
      onYourRadar: "En Tu Radar",
      quickProtect: "Protección rápida:",
      noBlocks: "Sin bloques hoy. Mantén tu agenda libre o elige un bloque rápido arriba.",
      noRoutines: "Aún no hay rutinas activas.",
      noFocusTitle: "Tus espacios de enfoque están libres.",
    },
    tasks: {
      heading: "Lista de Compromisos",
      subheading: "Organiza lo esencial entre Enfoque de Hoy, Bandeja y Programado.",
      placeholder: "Capturar un nuevo compromiso...",
      addCommitment: "Añadir Compromiso",
      focus: "Enfoque de Hoy",
      inbox: "Bandeja",
      scheduled: "Programado",
      completed: "Completado",
      dropped: "Descartado",
    },
    notes: {
      heading: "Notas y Referencia",
      subheading: "Escribe en Markdown con calma, previsualiza o extrae hasta 3 acciones.",
      newNote: "Nueva Nota",
      searchPlaceholder: "Buscar notas...",
      distill: "Extraer Tareas",
      distilling: "Extrayendo...",
      pin: "Fijar",
      pinned: "Fijada",
      edit: "Editar",
      preview: "Vista previa",
    },
    habits: {
      heading: "Ritmo Semanal de Rutinas",
      subheading: "Sigue pocos hábitos sostenibles en lugar de una lista agotadora.",
      placeholder: "Añadir una rutina diaria o semanal...",
      addRoutine: "Añadir Rutina",
      target: "Meta:",
      perWeek: "/ sem",
    },
    subscriptions: {
      monthlyRunRate: "Gasto Mensual Activo",
      whatIfTrim: "Ahorro Potencial",
      reclaimedMonthly: "Recuperado al Mes",
      addBill: "Añadir Pago",
      billPlaceholder: "Nombre de suscripción o factura recurrente...",
      all: "todos",
      active: "activos",
      review: "revisar",
      cancelled: "cancelados",
    },
    review: {
      heading: "Resumen Semanal y Balance",
      subheading: "Datos reales de tus compromisos, pasos, rutinas y gastos recortados.",
      logReflection: "Registrar Reflexión",
      weeklySynthesis: "Síntesis Semanal AI",
      refreshSynthesis: "Actualizar Síntesis",
      timeReclaimed: "Tiempo Recuperado",
      weeklySteps: "Pasos Semanales",
      routineRhythm: "Ritmo de Rutinas",
      overheadSplit: "Reparto de Gastos",
      stepDistribution: "Pasos en 7 Días",
      eveningReflections: "Reflexiones Nocturnas",
    },
    clarity: {
      heading: "Estudio Clarity",
      subheading: "Conversa con tu espacio de trabajo o transforma ideas dispersas en calma.",
      chatTab: "Chat Clarity",
      triageTab: "Triaje Mental",
      askPlaceholder: "Pide a Clarity simplificar tu día o revisar pagos...",
      send: "Enviar",
      stop: "Detener",
      saveAsNote: "Guardar Nota",
      savedNote: "Nota Guardada",
    },
    settings: {
      preferencesTitle: "Preferencias del Espacio",
      preferencesSub: "Personaliza tu límite de enfoque, idioma y apariencia.",
      languageTitle: "Idioma de Interfaz y AI",
      languageHint: "Se aplica al menú, títulos, fechas y respuestas de Clarity AI.",
      workspaceLabel: "Nombre del Espacio",
      focusLimit: "Límite Diario de Enfoque (1–5)",
      timezone: "Zona Horaria",
      weekStarts: "La Semana Empieza en",
      stepGoal: "Meta Diaria de Pasos (1.000–50.000)",
      householdOwners: "Miembros del Hogar (separados por coma)",
      distanceUnit: "Unidad de Distancia",
      focusChime: "Sonido al Terminar Enfoque",
      appearance: "Apariencia",
      system: "Sistema",
      light: "Claro",
      dark: "Oscuro",
      remindersTitle: "Recordatorios y Horas de Calma",
      dataOwnershipTitle: "Propiedad de Datos y Copias",
      cleanSlateTitle: "Empezar de Cero",
    },
  },
};

export function getMessages(lang?: AppLanguage): OnelessMessages {
  if (lang === "ru") return MESSAGES.ru;
  if (lang === "es") return MESSAGES.es;
  return MESSAGES["en-GB"];
}

export function getLanguageMeta(lang?: AppLanguage): LanguageOption {
  return LANGUAGE_OPTIONS.find((o) => o.code === lang) ?? LANGUAGE_OPTIONS[0];
}
