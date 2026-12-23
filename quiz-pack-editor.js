(function quizPackEditor() {
  const DAILY_QUIZ_API_BASE_URL =
    "https://www.speedquizzing.com/utils/dailyquiz/daily_quiz_get_questions";
  const DAILY_QUIZ_SINGLE_QUESTION_URL =
    "https://www.speedquizzing.com/utils/dailyquiz/daily_quiz_get_single_question";
  const DAILY_QUIZ_REPLACE_QUESTION_URL =
    "https://www.speedquizzing.com/utils/dailyquiz/daily_quiz_replace_question";
  const DAILY_QUIZ_UPLOAD_BASE_URL =
    "https://www.speedquizzing.com/utils/dailyquiz/daily_quiz_upload_question_pack";
  const DAILY_QUIZ_PATH_SUFFIX = "d/o";
  const UPLOAD_API_KEY_STORAGE_KEY = "quiz-pack-editor.upload-api-key";
  const OPENAI_API_KEY_STORAGE_KEY = "quiz-pack-editor.openai-api-key";
  const OPENAI_CHAT_COMPLETIONS_URL = "https://api.openai.com/v1/chat/completions";
  const OPENAI_MODEL = "gpt-5.6-luna";
  const QUIZ_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
  const TYPE_CODES = ["L", "M", "N", "S"];
  const ANSWER_CODES = ["A", "B", "C", "D", "E", "F"];
  const MAX_CHOICE_OPTIONS = ANSWER_CODES.length;
  const REGIONS = ["gb", "us"];
  const DEFAULT_REGION = "gb";
  const CATEGORY_NAMES = {
    "1": "Film 2020 to now",
    "2": "Geography Rest of world",
    "3": "Retail",
    "5": "Universe/Planet Earth",
    "6": "Technology/Gaming",
    "7": "Film 1990 to 2019",
    "8": "Trivia Female",
    "11": "Sequence Music",
    "12": "Religion and Mythology",
    "13": "TV 1990 - 2004",
    "15": "Language",
    "17": "Science Chemistry",
    "20": "Sport Solo and Athletic",
    "21": "History1",
    "22": "Year multiple categories",
    "23": "Youtubers / TikTok famous etc",
    "24": "People",
    "26": "Geography Cities Islands Flags",
    "27": "Sport football",
    "28": "Trivia No Gender",
    "31": "Sequence Film and TV",
    "32": "Animals",
    "33": "Science Physics",
    "35": "Sport-Team",
    "36": "Film Pre 1990",
    "37": "Politics",
    "38": "Sequence History Art Literature",
    "40": "Music 2020 to now",
    "41": "Geography Europe",
    "42": "TV Pre 1990",
    "43": "Food",
    "45": "Biology",
    "46": "History2",
    "47": "Music Pre 1990",
    "51": "Sequence Sport",
    "52": "TV 2005 to now",
    "53": "Trivia Male",
    "55": "Music 1990 to 2019",
    "56": "Drink",
    "57": "Literature",
    "58": "Sequence Other",
    "60": "Words"
  };
  const CATEGORY_OPTIONS = Object.entries(CATEGORY_NAMES)
    .sort(([firstId], [secondId]) => Number(firstId) - Number(secondId));

  function createEmptyAltQuestions() {
    return REGIONS.reduce((acc, region) => {
      if (region !== DEFAULT_REGION) {
        acc[region] = {};
      }
      return acc;
    }, {});
  }

  const elements = {
    quizDateInput: document.getElementById("quizDateInput"),
    regionTabs: document.getElementById("regionTabs"),
    uploadApiKeyInput: document.getElementById("uploadApiKeyInput"),
    loadButton: document.getElementById("loadButton"),
    generateUsAiButton: document.getElementById("generateUsAiButton"),
    uploadPackButton: document.getElementById("uploadPackButton"),
    statusMessage: document.getElementById("statusMessage"),
    packMeta: document.getElementById("packMeta"),
    packDateValue: document.getElementById("packDateValue"),
    questionCountValue: document.getElementById("questionCountValue"),
    totalPlayersValue: document.getElementById("totalPlayersValue"),
    averageScoreValue: document.getElementById("averageScoreValue"),
    questionsContainer: document.getElementById("questionsContainer"),
    questionModal: document.getElementById("questionModal"),
    modalQIndex: document.getElementById("modalQIndex"),
    modalBody: document.getElementById("modalBody"),
    alternativeSearchModal: document.getElementById("alternativeSearchModal"),
    alternativeSearchModalBody: document.getElementById("alternativeSearchModalBody"),
    closeAlternativeSearchButton: document.getElementById("closeAlternativeSearchButton"),
    closeModalButton: document.getElementById("closeModalButton"),
    closeModalFooterButton: document.getElementById("closeModalFooterButton"),
    prevQuestionButton: document.getElementById("prevQuestionButton"),
    nextQuestionButton: document.getElementById("nextQuestionButton"),
    deleteModalButton: document.getElementById("deleteModalButton")
  };

  const state = {
    packDate: "",
    questions: [],
    altQuestions: createEmptyAltQuestions(),
    results: null,
    uploadApiKey: "",
    region: DEFAULT_REGION,
    hasLoadedPack: false,
    isGeneratingUsAlts: false,
    dragIndex: -1,
    lastDragEndedAt: 0,
    dropIndicator: null,
    openAiApiKey: "",
    alternativeSearch: {
      result: null,
      resultIndex: -1,
      filters: null,
      isSearching: false,
      isSwapping: false
    }
  };

  function setUploadApiKey(nextApiKey) {
    const safeApiKey = String(nextApiKey || "");
    state.uploadApiKey = safeApiKey;

    try {
      localStorage.setItem(UPLOAD_API_KEY_STORAGE_KEY, safeApiKey);
    } catch {
      // Ignore storage failures (private mode, storage limits, etc.).
    }
  }

  function hydrateUploadApiKey() {
    let savedApiKey = "";

    try {
      savedApiKey = String(localStorage.getItem(UPLOAD_API_KEY_STORAGE_KEY) || "");
    } catch {
      savedApiKey = "";
    }

    state.uploadApiKey = savedApiKey;
    if (elements.uploadApiKeyInput) {
      elements.uploadApiKeyInput.value = savedApiKey;
    }
  }

  function setOpenAiApiKey(nextApiKey) {
    const safeApiKey = String(nextApiKey || "").trim();
    state.openAiApiKey = safeApiKey;

    try {
      localStorage.setItem(OPENAI_API_KEY_STORAGE_KEY, safeApiKey);
    } catch {
      // Ignore storage failures (private mode, storage limits, etc.).
    }
  }

  function hydrateOpenAiApiKey() {
    let savedApiKey = "";

    try {
      savedApiKey = String(localStorage.getItem(OPENAI_API_KEY_STORAGE_KEY) || "").trim();
    } catch {
      savedApiKey = "";
    }

    state.openAiApiKey = savedApiKey;
  }

  function isLikelyOpenAiKey(value) {
    const key = String(value || "").trim();
    return /^sk-[A-Za-z0-9._\-]{20,}$/.test(key);
  }

  function requestOpenAiApiKeyFromUser() {
    const entered = prompt("Paste a valid OpenAI API key (starts with sk-)", state.openAiApiKey || "");
    if (entered === null) {
      return "";
    }

    const key = String(entered || "").trim();
    if (!isLikelyOpenAiKey(key)) {
      setStatus("AI generation cancelled: please provide a valid OpenAI API key.", true);
      return "";
    }

    setOpenAiApiKey(key);
    return key;
  }

  function ensureOpenAiApiKey() {
    const existingKey = String(state.openAiApiKey || "").trim();
    if (isLikelyOpenAiKey(existingKey)) {
      return existingKey;
    }

    return requestOpenAiApiKeyFromUser();
  }

  function getTodayDateString() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function getTomorrowDateString() {
    const next = new Date();
    next.setDate(next.getDate() + 1);
    const year = next.getFullYear();
    const month = String(next.getMonth() + 1).padStart(2, "0");
    const day = String(next.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function normalizeQuestion(question, index) {
    const options = Array.isArray(question?.options)
      ? question.options.map((item) => String(item ?? ""))
      : [];
    const hasCategory = Object.prototype.hasOwnProperty.call(question || {}, "category");
    const hasUkOnly =
      Object.prototype.hasOwnProperty.call(question || {}, "uk_only") ||
      Object.prototype.hasOwnProperty.call(question || {}, "ukOnly");
    const ukOnlyValue = hasUkOnly ? question?.uk_only ?? question?.ukOnly : undefined;

    return sanitizeQuestionByType({
      id: String(question?.id || question?.question_id || `question${index + 1}`),
      q: String(question?.q || question?.question || ""),
      short_answer: String(question?.short_answer || question?.answer || ""),
      long_answer: String(question?.long_answer || question?.longAnswer || ""),
      type_code: String(question?.type_code || question?.typeCode || "L").toUpperCase(),
      difficulty: String(question?.difficulty || "normal"),
      ...(hasCategory && { category: String(question?.category || "") }),
      ...(hasUkOnly && { uk_only: ukOnlyValue }),
      ...(options?.length > 0 && { options })
    });
  }

  function normalizeTypeCode(typeCode) {
    const normalized = String(typeCode || "").trim().toUpperCase();
    return TYPE_CODES.includes(normalized) ? normalized : "L";
  }

  function getCategoryName(categoryId) {
    const normalizedId = String(categoryId || "").trim();
    return normalizedId ? CATEGORY_NAMES[normalizedId] || "Other category" : "-";
  }

  function trimTrailingEmptyOptions(options) {
    const next = Array.isArray(options) ? options.map((item) => String(item || "")) : [];
    while (next.length > 0 && !next[next.length - 1].trim()) {
      next.pop();
    }

    return next.slice(0, MAX_CHOICE_OPTIONS);
  }

  function sanitizeLetterShortAnswer(value) {
    const upper = String(value || "").toUpperCase();
    const lettersOnly = upper.replace(/[^A-Z]/g, "");
    return lettersOnly.slice(0, 1);
  }

  function sanitizeNumberShortAnswer(value) {
    const raw = String(value || "").trim();
    if (!raw) {
      return "";
    }

    const chars = raw.replace(/[^0-9.-]/g, "");
    let result = "";
    let hasDot = false;

    for (let i = 0; i < chars.length; i += 1) {
      const char = chars[i];

      if (/\d/.test(char)) {
        result += char;
        continue;
      }

      if (char === "-" && result.length === 0) {
        result += char;
        continue;
      }

      if (char === "." && !hasDot) {
        if (result.length === 0 || result === "-") {
          result += "0";
        }
        result += ".";
        hasDot = true;
      }
    }

    return result;
  }

  function sanitizeMultipleChoiceShortAnswer(question) {
    const normalized = sanitizeLetterShortAnswer(question.short_answer);
    const optionCount = Array.isArray(question.options) ? question.options.length : 0;
    if (!normalized || optionCount === 0) {
      return "";
    }

    const selectedIndex = normalized.charCodeAt(0) - 65;
    return selectedIndex >= 0 && selectedIndex < optionCount ? normalized : "";
  }

  function buildSequentialAnswerCode(optionCount) {
    return ANSWER_CODES.slice(0, Math.max(0, optionCount)).join("");
  }

  function sanitizeSequenceShortAnswer(question) {
    const optionCount = Array.isArray(question.options) ? question.options.length : 0;
    if (optionCount === 0) {
      return "";
    }

    const raw = String(question.short_answer || "")
      .toUpperCase()
      .replace(/[^A-F]/g, "");

    if (!raw) {
      return buildSequentialAnswerCode(optionCount);
    }

    const used = new Set();
    const sanitized = [];
    for (const code of raw) {
      const idx = code.charCodeAt(0) - 65;
      if (idx < 0 || idx >= optionCount || used.has(code)) {
        continue;
      }

      used.add(code);
      sanitized.push(code);
    }

    if (sanitized.length !== optionCount) {
      return buildSequentialAnswerCode(optionCount);
    }

    return sanitized.join("");
  }

  function sanitizeQuestionByType(question) {
    const sanitized = {
      ...question,
      type_code: normalizeTypeCode(question?.type_code)
    };

    if (sanitized.type_code === "L") {
      sanitized.short_answer = sanitizeLetterShortAnswer(sanitized.short_answer);
      return sanitized;
    }

    if (sanitized.type_code === "N") {
      sanitized.short_answer = sanitizeNumberShortAnswer(sanitized.short_answer);
      delete sanitized.options;
      return sanitized;
    }

    if (sanitized.type_code === "M") {
      sanitized.options = trimTrailingEmptyOptions(sanitized.options).filter((item) => item.trim().length > 0);
      sanitized.short_answer = sanitizeMultipleChoiceShortAnswer(sanitized);
      return sanitized;
    }

    if (sanitized.type_code === "S") {
      sanitized.options = trimTrailingEmptyOptions(sanitized.options).filter((item) => item.trim().length > 0);
      sanitized.short_answer = sanitizeSequenceShortAnswer(sanitized);
      return sanitized;
    }

    return sanitized;
  }

  function normalizeAltQuestions(altQuestionsPayload) {
    const normalizedByRegion = createEmptyAltQuestions();

    if (!altQuestionsPayload || typeof altQuestionsPayload !== "object") {
      return normalizedByRegion;
    }

    Object.entries(altQuestionsPayload).forEach(([regionKey, entries]) => {
      const normalizedRegion = String(regionKey || "").trim().toLowerCase();
      if (!REGIONS.includes(normalizedRegion) || normalizedRegion === DEFAULT_REGION) {
        return;
      }

      if (!Array.isArray(entries)) {
        return;
      }

      entries.forEach((entry) => {
        if (!entry || typeof entry !== "object") {
          return;
        }

        const altId = String(entry.alt_id || "").trim();
        if (!altId) {
          return;
        }

        const normalized = normalizeQuestion({ ...entry, id: altId }, 0);
        const { id: _ignoredId, ...withoutId } = normalized;
        normalizedByRegion[normalizedRegion][altId] = withoutId;
      });
    });

    return normalizedByRegion;
  }

  function serializeAltQuestions(altQuestionsByRegion) {
    if (!altQuestionsByRegion || typeof altQuestionsByRegion !== "object") {
      return {};
    }

    return Object.entries(altQuestionsByRegion).reduce((acc, [region, questionsById]) => {
      const normalizedRegion = String(region || "").trim().toLowerCase();
      if (!REGIONS.includes(normalizedRegion) || normalizedRegion === DEFAULT_REGION) {
        return acc;
      }

      const entries = Object.entries(questionsById || {}).reduce((items, [altId, question]) => {
        if (!altId || !question || typeof question !== "object") {
          return items;
        }

        items.push({
          alt_id: String(altId),
          ...sanitizeQuestionByType({ ...question })
        });
        return items;
      }, []);

      if (entries.length > 0) {
        acc[normalizedRegion.toUpperCase()] = entries;
      }

      return acc;
    }, {});
  }

  function normalizePack(payload) {
    const questions = Array.isArray(payload?.questions) ? payload.questions : [];
    const results = payload?.results && typeof payload.results === "object" ? payload.results : null;
    const altQuestions = normalizeAltQuestions(payload?.alt_questions);

    return {
      pack_date: String(payload?.pack_date || payload?.packDate || elements.quizDateInput.value || ""),
      questions: questions.map((question, index) => normalizeQuestion(question, index)),
      results,
      alt_questions: altQuestions
    };
  }

  function formatResultMetric(value) {
    if (value === null || value === undefined || value === "") {
      return "-";
    }

    return String(value);
  }

  function formatAdjustedTotalPlayers(value) {
    if (value === null || value === undefined || value === "") {
      return "-";
    }

    const numericValue = Number(value);
    if (!Number.isFinite(numericValue)) {
      return String(value);
    }

    return String(numericValue);
  }

  function cloneQuestionForAlt(question) {
    const alt = {
      q: String(question?.q || ""),
      short_answer: String(question?.short_answer || ""),
      long_answer: String(question?.long_answer || ""),
      type_code: String(question?.type_code || "L").toUpperCase(),
      difficulty: String(question?.difficulty || "normal")
    };

    if (Object.prototype.hasOwnProperty.call(question || {}, "category")) {
      alt.category = String(question?.category || "");
    }

    if (Object.prototype.hasOwnProperty.call(question || {}, "uk_only")) {
      alt.uk_only = question.uk_only;
    }

    if (Array.isArray(question?.options) && question.options.length > 0) {
      alt.options = question.options.map((item) => String(item ?? ""));
    }

    return alt;
  }

  function getQuestionIdByIndex(index) {
    const baseQuestion = state.questions[index];
    if (!baseQuestion) {
      return "";
    }

    return String(baseQuestion.id || "");
  }

  function getRegionDisplayLabel(region) {
    const normalizedRegion = String(region || "").trim().toLowerCase();
    if (normalizedRegion === "gb") {
      return "UK";
    }

    if (normalizedRegion === "us") {
      return "US";
    }

    return normalizedRegion.toUpperCase();
  }

  function getQuestionForRegion(index, region = state.region) {
    const baseQuestion = state.questions[index];
    if (!baseQuestion) {
      return null;
    }

    if (region === DEFAULT_REGION) {
      return baseQuestion;
    }

    const id = String(baseQuestion.id || "");
    const altRegion = state.altQuestions[region] || {};
    const altQuestion = id ? altRegion[id] : null;
    if (!altQuestion) {
      return baseQuestion;
    }

    return {
      ...baseQuestion,
      ...altQuestion,
      id
    };
  }

  function buildRegionTabsMarkup(selectedRegion, { field, index, className = "", includeLabel = true } = {}) {
    const normalizedRegion = REGIONS.includes(String(selectedRegion || "").toLowerCase())
      ? String(selectedRegion || "").toLowerCase()
      : DEFAULT_REGION;
    const classes = ["region-tabs", className].filter(Boolean).join(" ");

    return `
      <div class="${classes}" role="tablist" ${includeLabel ? 'aria-label="Region"' : ""}>
        ${REGIONS.map((code) => {
          const isSelected = normalizedRegion === code;
          const fieldAttr = field ? ` data-field="${field}"` : "";
          const indexAttr = Number.isInteger(index) ? ` data-index="${index}"` : "";

          return `
            <button
              type="button"
              class="region-tab ${isSelected ? "is-active" : ""}"
              data-region-tab="${code}"
              ${fieldAttr}
              ${indexAttr}
              role="tab"
              aria-selected="${isSelected ? "true" : "false"}"
            >
              ${escapeHtml(getRegionDisplayLabel(code))}
            </button>
          `;
        }).join("")}
      </div>
    `;
  }

  function updateTopRegionTabs(activeRegion) {
    if (!elements.regionTabs) {
      return;
    }

    const normalizedRegion = REGIONS.includes(String(activeRegion || "").toLowerCase())
      ? String(activeRegion || "").toLowerCase()
      : DEFAULT_REGION;

    const tabs = elements.regionTabs.querySelectorAll("[data-region-tab]");
    tabs.forEach((tab) => {
      if (!(tab instanceof HTMLButtonElement)) {
        return;
      }

      const isActive = tab.dataset.regionTab === normalizedRegion;
      tab.classList.toggle("is-active", isActive);
      tab.setAttribute("aria-selected", isActive ? "true" : "false");
    });
  }

  function ensureAltQuestionByIndex(index, region) {
    const baseQuestion = state.questions[index];
    if (!baseQuestion) {
      return null;
    }

    const normalizedRegion = String(region || "").trim().toLowerCase();
    if (!REGIONS.includes(normalizedRegion) || normalizedRegion === DEFAULT_REGION) {
      return null;
    }

    const id = String(baseQuestion.id || "");
    if (!id) {
      return null;
    }

    if (!state.altQuestions[normalizedRegion]) {
      state.altQuestions[normalizedRegion] = {};
    }

    if (!state.altQuestions[normalizedRegion][id]) {
      state.altQuestions[normalizedRegion][id] = cloneQuestionForAlt(baseQuestion);
    }

    return state.altQuestions[normalizedRegion][id];
  }

  function moveAltQuestionKey(previousId, nextId) {
    const oldId = String(previousId || "").trim();
    const newId = String(nextId || "").trim();

    if (!oldId || !newId || oldId === newId) {
      return;
    }

    REGIONS.forEach((region) => {
      if (region === DEFAULT_REGION) {
        return;
      }

      const regionQuestions = state.altQuestions[region];
      if (!regionQuestions || !regionQuestions[oldId]) {
        return;
      }

      regionQuestions[newId] = regionQuestions[oldId];
      delete regionQuestions[oldId];
    });
  }

  function removeAltQuestionByIndex(index, region) {
    const id = getQuestionIdByIndex(index);
    if (!id) {
      return;
    }

    const normalizedRegion = String(region || "").trim().toLowerCase();
    if (normalizedRegion && normalizedRegion !== DEFAULT_REGION) {
      if (state.altQuestions[normalizedRegion]) {
        delete state.altQuestions[normalizedRegion][id];
      }
      return;
    }

    REGIONS.forEach((region) => {
      if (region === DEFAULT_REGION) {
        return;
      }

      if (state.altQuestions[region]) {
        delete state.altQuestions[region][id];
      }
    });
  }

  function buildEndpointUrl() {
    const dateStamp = String(elements.quizDateInput.value || "").trim();

    if (!QUIZ_DATE_REGEX.test(dateStamp)) {
      return "";
    }

    return `${DAILY_QUIZ_API_BASE_URL}/${dateStamp}/${DAILY_QUIZ_PATH_SUFFIX}`;
  }

  function buildUploadEndpointUrl(packDate, apiKey) {
    const safeDate = String(packDate || "").trim();
    const safeApiKey = String(apiKey || "").trim();
    if (!QUIZ_DATE_REGEX.test(safeDate)) {
      return "";
    }

    if (!safeApiKey) {
      return "";
    }

    return `${DAILY_QUIZ_UPLOAD_BASE_URL}/${safeDate}?api_key=${encodeURIComponent(safeApiKey)}`;
  }

  function setStatus(message, isWarning) {
    elements.statusMessage.textContent = message;
    elements.statusMessage.classList.toggle("warn", Boolean(isWarning));
  }

  let currentModalIndex = -1;
  let currentModalRegion = DEFAULT_REGION;

  function renderQuestionCard(question, index) {
    const card = document.createElement("div");
    card.className = "question-card";
    card.dataset.index = String(index);
    card.draggable = true;

    const previewText = String(question.q || "").trim();

    const answerText = String(question.short_answer || "").trim();
    const typeCodeText = String(question.type_code || "").trim().toUpperCase();
    const difficultyCode = String(question.difficulty || "").trim();
    const hasUkOnly = Object.prototype.hasOwnProperty.call(question || {}, "uk_only");
    const ukOnlyValue = hasUkOnly ? question.uk_only : undefined;
    const showUkOnlyAsterisk = hasUkOnly && ukOnlyValue === true;
    const questionId = getQuestionIdByIndex(index);
    const hasAlternativeQuestion =
      Boolean(questionId) &&
      REGIONS.some((region) => {
        if (region === DEFAULT_REGION) {
          return false;
        }

        return Boolean(state.altQuestions[region]?.[questionId]);
      });

    card.innerHTML = `
      <div class="card-header">
        <div class="card-meta">
          <span class="question-meta">${escapeHtml(typeCodeText)}</span>
          ${difficultyCode ? `<span class="question-meta difficulty-meta">${escapeHtml(difficultyCode)}</span>` : ""}
          ${hasAlternativeQuestion ? `<span class="question-meta alt-question-asterisk" title="Alternative region question exists">*</span>` : ""}
          ${showUkOnlyAsterisk ? `<span class="question-meta uk-only-asterisk" title="uk_only is true">*</span>` : ""}
        </div>
      </div>
      <p class="card-question">${escapeHtml(previewText || "No question text")}</p>
      <p class="card-answer">${escapeHtml(answerText || "\u2014")}</p>
    `;

    card.addEventListener("click", () => {
      // Ignore the synthetic click that can fire right after a drag action ends.
      if (Date.now() - state.lastDragEndedAt < 220) {
        return;
      }

      openQuestionModal(index);
    });

    card.addEventListener("dragstart", (event) => {
      state.dragIndex = index;

      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", String(index));
      }

      // Defer so the browser captures the drag image before we hide the element.
      requestAnimationFrame(() => card.classList.add("dragging"));
    });

    card.addEventListener("dragend", () => {
      state.dragIndex = -1;
      state.lastDragEndedAt = Date.now();
      card.classList.remove("dragging");
      removeDropIndicator();
    });

    return card;
  }

  function getDragSourceIndex(event) {
    if (state.dragIndex >= 0) {
      return state.dragIndex;
    }

    if (!event?.dataTransfer) {
      return -1;
    }

    const sourceText = event.dataTransfer.getData("text/plain");
    const parsed = Number(sourceText);
    return Number.isInteger(parsed) ? parsed : -1;
  }

  function removeDropIndicator() {
    if (state.dropIndicator && state.dropIndicator.parentNode) {
      state.dropIndicator.parentNode.removeChild(state.dropIndicator);
    }
  }

  function getDropBeforeElement(clientX, clientY) {
    const cards = [
      ...elements.questionsContainer.querySelectorAll(".question-card:not(.dragging):not(.add-card)")
    ];

    // Reading-order detection: a cursor is "before" a card if it is above the card's
    // top edge (i.e. in a previous row), or within the card's row but left of its centre.
    return (
      cards.find((card) => {
        const rect = card.getBoundingClientRect();
        if (clientY < rect.top) return true;
        if (clientY < rect.bottom && clientX < rect.left + rect.width / 2) return true;
        return false;
      }) ?? null
    );
  }

  function getDropIndicatorTargetIndex() {
    let next = state.dropIndicator ? state.dropIndicator.nextElementSibling : null;
    while (next) {
      if (next.classList.contains("question-card") && !next.classList.contains("add-card")) {
        return parseInt(next.dataset.index, 10);
      }
      next = next.nextElementSibling;
    }
    // Indicator is after the last card — append at end.
    return state.questions.length;
  }

  function moveQuestion(fromIndex, toIndex) {
    if (!Number.isInteger(fromIndex) || !Number.isInteger(toIndex)) {
      return;
    }

    if (fromIndex < 0 || toIndex < 0) {
      return;
    }

    if (fromIndex === toIndex) {
      return;
    }

    // toIndex === state.questions.length means "append at end", which is valid.
    if (fromIndex >= state.questions.length || toIndex > state.questions.length) {
      return;
    }

    const [moved] = state.questions.splice(fromIndex, 1);
    const adjustedTargetIndex = fromIndex < toIndex ? toIndex - 1 : toIndex;
    state.questions.splice(adjustedTargetIndex, 0, moved);
    renderQuestions();
  }

  function refreshCard(index) {
    const question = getQuestionForRegion(index, state.region);
    if (!question) {
      return;
    }

    const old = elements.questionsContainer.querySelector(`[data-index="${index}"]`);
    if (!old) {
      return;
    }

    old.replaceWith(renderQuestionCard(question, index));
  }

  function getEditableQuestionForRegion(index, region = currentModalRegion) {
    if (!state.questions[index]) {
      return null;
    }

    if (region !== DEFAULT_REGION) {
      return ensureAltQuestionByIndex(index, region);
    }

    return state.questions[index];
  }

  function getSequenceAnswerList(question) {
    const options = Array.isArray(question?.options)
      ? question.options.map((item) => String(item || "").trim()).filter(Boolean)
      : [];
    const answerCodes = String(question?.short_answer || "")
      .toUpperCase()
      .replace(/[^A-F]/g, "");

    if (answerCodes && options.length > 0) {
      const labels = answerCodes
        .split("")
        .map((code) => {
          const idx = code.charCodeAt(0) - 65;
          return options[idx] || "";
        })
        .filter(Boolean);

      if (labels.length > 0) {
        return labels.slice(0, MAX_CHOICE_OPTIONS);
      }
    }

    return options.slice(0, MAX_CHOICE_OPTIONS);
  }

  function getSequenceAnswerListFromModal(index) {
    const inputs = Array.from(
      elements.modalBody.querySelectorAll(
        `input[data-field="sequence_answer_label"][data-index="${index}"]`
      )
    );

    return inputs
      .sort((a, b) => Number(a.dataset.optionIndex) - Number(b.dataset.optionIndex))
      .map((input) => String(input.value || "").trim())
      .filter(Boolean)
      .slice(0, MAX_CHOICE_OPTIONS);
  }

  function syncSequenceFromAnswerList(index, region) {
    const editableQuestion = getEditableQuestionForRegion(index, region);
    if (!editableQuestion) {
      return;
    }

    const answerList = getSequenceAnswerListFromModal(index);
    editableQuestion.options = answerList;
    editableQuestion.short_answer = buildSequentialAnswerCode(answerList.length);
    sanitizeQuestionByType(editableQuestion);
    updateSequencePreviewInModal(index, editableQuestion);
  }

  function scrambleSequenceOptionsSilent(index, region) {
    const editableQuestion = getEditableQuestionForRegion(index, region);
    if (!editableQuestion) {
      return;
    }

    const answerList = getSequenceAnswerListFromModal(index);
    if (answerList.length < 2) {
      return;
    }

    const entries = answerList.map((label, position) => ({ label, position }));
    const shuffled = [...entries];

    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    editableQuestion.options = shuffled.map((item) => item.label);
    editableQuestion.short_answer = entries
      .map((item) => {
        const shuffledIndex = shuffled.findIndex((candidate) => candidate.position === item.position);
        return ANSWER_CODES[shuffledIndex] || "";
      })
      .join("");

    sanitizeQuestionByType(editableQuestion);
    refreshCard(index);
  }

  function getSequencePreviewText(question) {
    const codes = String(question?.short_answer || "")
      .toUpperCase()
      .replace(/[^A-F]/g, "");

    if (!codes) {
      return "-";
    }

    return codes.split("").join(" - ");
  }

  function getSequencePreviewLabels(question) {
    const options = Array.isArray(question?.options)
      ? question.options.map((item) => String(item || "").trim())
      : [];
    const codes = String(question?.short_answer || "")
      .toUpperCase()
      .replace(/[^A-F]/g, "");

    if (!codes) {
      return "";
    }

    return codes
      .split("")
      .map((code) => {
        const idx = code.charCodeAt(0) - 65;
        const label = options[idx] || "";
        return label ? `${code}: ${label}` : code;
      })
      .join(" | ");
  }

  function updateSequencePreviewInModal(index, question) {
    const codePreviewInput = elements.modalBody.querySelector(
      `input[data-field="sequence_code_preview"][data-index="${index}"]`
    );
    const labelPreview = elements.modalBody.querySelector(
      `[data-field="sequence_label_preview"][data-index="${index}"]`
    );

    if (codePreviewInput instanceof HTMLInputElement) {
      codePreviewInput.value = getSequencePreviewText(question);
    }

    if (labelPreview instanceof HTMLElement) {
      const labelText = getSequencePreviewLabels(question);
      labelPreview.textContent = labelText || "";
      labelPreview.hidden = !labelText;
    }
  }

  function scrambleSequenceOptions(index, region) {
    const editableQuestion = getEditableQuestionForRegion(index, region);
    if (!editableQuestion) {
      return;
    }

    const answerList = getSequenceAnswerListFromModal(index);
    if (answerList.length < 2) {
      setStatus("Add at least two sequence answers before scrambling.", true);
      return;
    }

    const entries = answerList.map((label, position) => ({
      label,
      position
    }));
    const shuffled = [...entries];

    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    editableQuestion.options = shuffled.map((item) => item.label);
    editableQuestion.short_answer = entries
      .map((item) => {
        const shuffledIndex = shuffled.findIndex((candidate) => candidate.position === item.position);
        return ANSWER_CODES[shuffledIndex] || "";
      })
      .join("");

    sanitizeQuestionByType(editableQuestion);
    refreshCard(index);
    setStatus("Sequence options scrambled.", false);
    openQuestionModal(index, region);
  }

  function buildAnswerEditorMarkup(question, index, region) {
    const typeCode = normalizeTypeCode(question?.type_code);

    if (typeCode === "L") {
      return `
        <div class="card-field">
          <label>Short Answer (single capital letter)</label>
          <input
            data-field="short_answer"
            data-index="${index}"
            data-region="${region}"
            type="text"
            maxlength="1"
            inputmode="text"
            value="${escapeAttr(sanitizeLetterShortAnswer(question.short_answer))}"
          />
        </div>
      `;
    }

    if (typeCode === "N") {
      return `
        <div class="card-field">
          <label>Short Answer (number only)</label>
          <input
            data-field="short_answer"
            data-index="${index}"
            data-region="${region}"
            type="text"
            inputmode="decimal"
            value="${escapeAttr(sanitizeNumberShortAnswer(question.short_answer))}"
          />
        </div>
      `;
    }

    if (typeCode === "M") {
      const options = Array.isArray(question.options) ? question.options.slice(0, MAX_CHOICE_OPTIONS) : [];
      const selectedCode = sanitizeLetterShortAnswer(question.short_answer);
      const radioName = `choice-correct-${index}-${region}`;

      return `
        <div class="card-field">
          <label>Multiple Choice Options</label>
          <div class="choice-editor-list">
            ${ANSWER_CODES.map((code, optionIndex) => {
              const value = options[optionIndex] || "";
              const isChecked = selectedCode === code;
              return `
                <label class="choice-editor-row">
                  <span class="choice-editor-code">${code}</span>
                  <input
                    data-field="choice_option"
                    data-index="${index}"
                    data-region="${region}"
                    data-option-index="${optionIndex}"
                    type="text"
                    value="${escapeAttr(value)}"
                  />
                  <input
                    data-field="choice_correct"
                    data-index="${index}"
                    data-region="${region}"
                    data-option-index="${optionIndex}"
                    data-answer-code="${code}"
                    type="radio"
                    name="${radioName}"
                    ${isChecked ? "checked" : ""}
                    ${value.trim() ? "" : "disabled"}
                  />
                </label>
              `;
            }).join("")}
          </div>
        </div>
      `;
    }

    const sequenceAnswers = getSequenceAnswerList(question);
    const sequenceCodePreview = getSequencePreviewText(question);
    const sequenceLabelPreview = getSequencePreviewLabels(question);

    return `
      <div class="card-field">
        <label>Sequence Answer List (A-F in correct order)</label>
        <div class="choice-editor-list">
          ${ANSWER_CODES.map((code, optionIndex) => {
            const value = sequenceAnswers[optionIndex] || "";
            return `
              <label class="choice-editor-row">
                <span class="choice-editor-code">${code}</span>
                <input
                  data-field="sequence_answer_label"
                  data-index="${index}"
                  data-region="${region}"
                  data-option-index="${optionIndex}"
                  type="text"
                  value="${escapeAttr(value)}"
                />
              </label>
            `;
          }).join("")}
        </div>
        <label>Scramble Sequence</label>
        <input
          data-field="sequence_code_preview"
          data-index="${index}"
          type="text"
          value="${escapeAttr(sequenceCodePreview)}"
          readonly
        />
        <p class="sequence-preview-labels" data-field="sequence_label_preview" data-index="${index}" ${sequenceLabelPreview ? "" : "hidden"}>${escapeHtml(sequenceLabelPreview)}</p>
        <button
          type="button"
          class="secondary"
          data-action="scramble_sequence"
          data-index="${index}"
          data-region="${region}"
        >
          Scramble Sequence
        </button>
      </div>
    `;
  }

  function openQuestionModal(index, region = state.region) {
    const question = getQuestionForRegion(index, region);
    if (!question) {
      return;
    }

    currentModalIndex = index;
    currentModalRegion = region;
    const baseQuestionId = getQuestionIdByIndex(index);
    const baseQuestion = state.questions[index];
    const canGenerateUsAlt = baseQuestion?.uk_only === true;
    const aiButtonMarkup = canGenerateUsAlt
      ? `
        <button type="button" class="secondary" data-action="generate_us_alt_ai" data-index="${index}">
          Generate US Alt 
        </button>
      `
      : "";
    const alternativeButtonMarkup = buildAlternativeSearchButtonMarkup(index, currentModalRegion);
    const modalTopActionsMarkup = aiButtonMarkup || alternativeButtonMarkup
      ? `<div class="modal-top-actions">${aiButtonMarkup}${alternativeButtonMarkup}</div>`
      : "";

    elements.modalQIndex.textContent = `Q${index + 1} - ${getRegionDisplayLabel(currentModalRegion)}`;
    elements.modalBody.innerHTML = `
      ${buildRegionTabsMarkup(currentModalRegion, {
        field: "region",
        index,
        className: "modal-region-tabs"
      })}
      ${modalTopActionsMarkup}
      <div class="card-field">
        <label>ID</label>
        <input
          data-field="id"
          data-index="${index}"
          type="text"
          value="${escapeAttr(baseQuestionId)}"
          ${currentModalRegion !== DEFAULT_REGION ? "readonly" : ""}
        />
      </div>
      <div class="grid-two">
        <div class="card-field">
          <label>Type Code</label>
          <select data-field="type_code" data-index="${index}" data-region="${currentModalRegion}">
            ${TYPE_CODES.map((code) => `<option value="${code}" ${question.type_code === code ? "selected" : ""}>${code}</option>`).join("")}
          </select>
        </div>
        <div class="card-field">
          <label>UK Only</label>
          <select data-field="uk_only" data-index="${index}" data-region="${currentModalRegion}">
            <option value="true" ${question.uk_only === true ? "selected" : ""}>true</option>
            <option value="false" ${question.uk_only !== true ? "selected" : ""}>false</option>
          </select>
        </div>
      </div>
      <div class="card-field">
        <label>Question Text</label>
        <textarea data-field="q" data-index="${index}" data-region="${currentModalRegion}">${escapeHtml(question.q)}</textarea>
      </div>
      <div class="card-field">
        <label>Long Answer</label>
        <input data-field="long_answer" data-index="${index}" data-region="${currentModalRegion}" type="text" value="${escapeAttr(question.long_answer)}" />
      </div>
      ${buildAnswerEditorMarkup(question, index, currentModalRegion)}
      <div class="card-field">
        <label>Difficulty</label>
        <input data-field="difficulty" data-index="${index}" data-region="${currentModalRegion}" type="text" value="${escapeAttr(question.difficulty)}" />
      </div>
    `;

    elements.questionModal.hidden = false;
    setAiGenerationBusyState(state.isGeneratingUsAlts);
    updateModalActionButtonLabels(currentModalRegion);
    updateModalNavigationButtons();
  }

  function updateModalNavigationButtons() {
    const hasCurrent = currentModalIndex >= 0 && currentModalIndex < state.questions.length;
    const canGoPrev = hasCurrent && currentModalIndex > 0;
    const canGoNext = hasCurrent && currentModalIndex < state.questions.length - 1;

    if (elements.prevQuestionButton) {
      elements.prevQuestionButton.disabled = !canGoPrev;
    }

    if (elements.nextQuestionButton) {
      elements.nextQuestionButton.disabled = !canGoNext;
    }
  }

  function getAlternativeSearchFilters(index, region) {
    const question = getQuestionForRegion(index, region);
    if (!question) {
      return { category: "", difficulty: "", question_type: "" };
    }

    return {
      category: String(question.category || "").trim(),
      difficulty: String(question.difficulty || "").trim().toLowerCase(),
      question_type: normalizeTypeCode(question.type_code)
    };
  }

  function buildAlternativeSearchButtonMarkup(index, region) {
    if (region !== DEFAULT_REGION) {
      return "";
    }

    return `
      <button type="button" class="secondary" data-action="open_alternative_search" data-index="${index}">
        Find alternative question
      </button>
    `;
  }

  function renderAlternativeSearchModal(index) {
    const search = state.alternativeSearch;
    const filters = search.filters || getAlternativeSearchFilters(index, DEFAULT_REGION);
    const result = search.resultIndex === index ? search.result : null;
    const optionsMarkup = Array.isArray(result?.options) && result.options.length > 0
      ? `<div><strong>Options:</strong> ${result.options.map((option) => escapeHtml(option)).join(" | ")}</div>`
      : "";
    const resultMarkup = result
      ? `
        <div class="alternative-result">
          <div class="alternative-result-meta">Candidate ID: ${escapeHtml(result.id || "-")}</div>
          <p>${escapeHtml(result.q || "No question text")}</p>
          <div class="alternative-result-facts">
            <div><strong>Category:</strong> ${escapeHtml(getCategoryName(result.category))}</div>
            <div><strong>Difficulty:</strong> ${escapeHtml(result.difficulty || "-")}</div>
            <div><strong>Question type:</strong> ${escapeHtml(result.type_code || "-")}</div>
          </div>
          <div><strong>Short answer:</strong> ${escapeHtml(result.short_answer || "-")}</div>
          <div><strong>Long answer:</strong> ${escapeHtml(result.long_answer || "-")}</div>
          ${optionsMarkup}
          <button type="button" data-action="confirm_question_swap" data-index="${index}" ${search.isSwapping ? "disabled" : ""}>
            ${search.isSwapping ? "Confirming..." : "Confirm replacement"}
          </button>
        </div>
      `
      : "";

    elements.alternativeSearchModalBody.innerHTML = `
      <p class="muted">Search with any combination of filters. The current question stays unchanged until you confirm.</p>
      <div class="alternative-filter-row">
        <div class="card-field">
          <label for="alternativeCategory">Category</label>
          <select data-search-field="category" id="alternativeCategory">
            <option value="">Any category</option>
            ${filters.category && !CATEGORY_NAMES[filters.category] ? `<option value="${escapeAttr(filters.category)}" selected>Other category</option>` : ""}
            ${CATEGORY_OPTIONS.map(([categoryId, name]) => `<option value="${categoryId}" ${filters.category === categoryId ? "selected" : ""}>${escapeHtml(name)}</option>`).join("")}
          </select>
        </div>
        <div class="card-field">
          <label for="alternativeDifficulty">Difficulty</label>
          <select data-search-field="difficulty" id="alternativeDifficulty">
            <option value="" ${filters.difficulty === "" ? "selected" : ""}>Any difficulty</option>
            <option value="easy" ${filters.difficulty === "easy" || filters.difficulty === "-1" ? "selected" : ""}>Easy</option>
            <option value="normal" ${filters.difficulty === "normal" || filters.difficulty === "0" ? "selected" : ""}>Normal</option>
          </select>
        </div>
        <div class="card-field">
          <label for="alternativeType">Question type</label>
          <select data-search-field="question_type" id="alternativeType">
            <option value="">Any type</option>
            ${TYPE_CODES.map((code) => `<option value="${code}" ${filters.question_type === code ? "selected" : ""}>${code}</option>`).join("")}
          </select>
        </div>
      </div>
      <button type="button" class="secondary" data-action="search_alternative" data-index="${index}" ${search.isSearching ? "disabled" : ""}>
        ${search.isSearching ? "Searching..." : "Search for alternative"}
      </button>
      ${resultMarkup}
    `;
    elements.alternativeSearchModal.hidden = false;
  }

  function closeAlternativeSearchModal() {
    elements.alternativeSearchModal.hidden = true;
  }

  function getAlternativeSearchUrl() {
    const filters = {
      category: "",
      difficulty: "",
      question_type: ""
    };
    const fields = elements.alternativeSearchModalBody.querySelectorAll("[data-search-field]");
    fields.forEach((field) => {
      const key = field.dataset.searchField;
      const value = String(field.value || "").trim();
      if (key && value) {
        filters[key] = value;
      }
    });

    state.alternativeSearch.filters = filters;

    const category = filters.category || "null";
    const difficulty = filters.difficulty || "null";
    const questionType = (filters.question_type || "null").toLowerCase();
    return `${DAILY_QUIZ_SINGLE_QUESTION_URL}/${encodeURIComponent(category)}/${encodeURIComponent(difficulty)}/${encodeURIComponent(questionType)}`;
  }

  async function searchForAlternativeQuestion(index) {
    if (currentModalRegion !== DEFAULT_REGION || !state.questions[index]) {
      return;
    }

    const endpoint = getAlternativeSearchUrl();
    state.alternativeSearch.result = null;
    state.alternativeSearch.resultIndex = index;
    state.alternativeSearch.isSearching = true;
    renderAlternativeSearchModal(index);

    try {
      const apiKey = String(state.uploadApiKey || elements.uploadApiKeyInput?.value || "").trim();
      const requestUrl = new URL(endpoint);
      if (apiKey) {
        requestUrl.searchParams.set("api_key", apiKey);
      }

      const response = await fetch(requestUrl.toString());
      let payload = {};
      try {
        payload = await response.json();
      } catch {
        payload = {};
      }

      if (!response.ok) {
        throw new Error(payload?.error || `HTTP ${response.status}`);
      }

      const candidate = payload?.question && typeof payload.question === "object" ? payload.question : null;
      if (!candidate) {
        throw new Error("The search returned no question.");
      }

      state.alternativeSearch.result = normalizeQuestion(candidate, 0);
      setStatus("Alternative found. Review it, then confirm the replacement if it is suitable.", false);
    } catch (error) {
      setStatus(`Alternative search failed: ${error?.message || "Unknown error"}`, true);
    } finally {
      state.alternativeSearch.isSearching = false;
      if (!elements.alternativeSearchModal.hidden && currentModalIndex === index) {
        renderAlternativeSearchModal(index);
      }
    }
  }

  async function confirmQuestionSwap(index) {
    const oldId = getQuestionIdByIndex(index);
    const replacement = state.alternativeSearch.resultIndex === index
      ? state.alternativeSearch.result
      : null;
    const newId = String(replacement?.id || "").trim();
    if (!oldId || !newId || oldId === newId || state.alternativeSearch.isSwapping) {
      return;
    }

    const shouldSwap = confirm(`Replace question ${oldId} with ${newId} in the database? This cannot be undone.`);
    if (!shouldSwap) {
      return;
    }

    state.alternativeSearch.isSwapping = true;
    renderAlternativeSearchModal(index);

    try {
      const apiKey = String(state.uploadApiKey || elements.uploadApiKeyInput?.value || "").trim();
      const requestUrl = new URL(DAILY_QUIZ_REPLACE_QUESTION_URL);
      if (apiKey) {
        requestUrl.searchParams.set("api_key", apiKey);
      }

      const response = await fetch(requestUrl.toString(), {
        method: "POST",
        headers: {
          "Content-Type": "text/plain"
        },
        body: JSON.stringify({
          old_id: oldId,
          new_id: newId,
        })
      });

      let payload = {};
      try {
        payload = await response.json();
      } catch {
        payload = {};
      }

      if (!response.ok || payload?.success === false) {
        throw new Error(payload?.error || `HTTP ${response.status}`);
      }

      state.questions[index] = normalizeQuestion(replacement, index);
      state.alternativeSearch.result = null;
      state.alternativeSearch.resultIndex = -1;
      setStatus(`Question ${oldId} replaced with ${newId}.`, false);
      renderQuestions();
      closeAlternativeSearchModal();
      openQuestionModal(index, DEFAULT_REGION);
    } catch (error) {
      setStatus(`Question replacement failed: ${error?.message || "Unknown error"}`, true);
    } finally {
      state.alternativeSearch.isSwapping = false;
      if (!elements.alternativeSearchModal.hidden && currentModalIndex === index) {
        renderAlternativeSearchModal(index);
      }
    }
  }

  function navigateModalQuestion(delta) {
    if (!Number.isInteger(delta) || currentModalIndex < 0) {
      return;
    }

    const targetIndex = currentModalIndex + delta;
    if (targetIndex < 0 || targetIndex >= state.questions.length) {
      return;
    }

    openQuestionModal(targetIndex, currentModalRegion);
  }

  function closeQuestionModal() {
    // If editing a sequence question and its short_answer remains sequential (A..),
    // scramble it silently before closing so users who hit Done get a scrambled order.
    if (currentModalIndex >= 0) {
      const editableQuestion = getEditableQuestionForRegion(currentModalIndex, currentModalRegion);
      if (editableQuestion && normalizeTypeCode(editableQuestion.type_code) === "S") {
        const optionCount = Array.isArray(editableQuestion.options) ? editableQuestion.options.length : 0;
        const currentShort = String(editableQuestion.short_answer || "").toUpperCase().replace(/[^A-F]/g, "");
        if (currentShort === buildSequentialAnswerCode(optionCount)) {
          scrambleSequenceOptionsSilent(currentModalIndex, currentModalRegion);
        }
      }
    }

    elements.questionModal.hidden = true;
    if (currentModalIndex >= 0) {
      refreshCard(currentModalIndex);
    }
    currentModalIndex = -1;
    updateModalNavigationButtons();
  }

  function updateModalActionButtonLabels(region = currentModalRegion) {
    const normalizedRegion = String(region || "").trim().toLowerCase();
    const isAltRegion = normalizedRegion !== DEFAULT_REGION;

    if (elements.deleteModalButton) {
      elements.deleteModalButton.textContent = isAltRegion ? "Delete Alt" : "Delete Question";
    }

    if (elements.closeModalFooterButton) {
      elements.closeModalFooterButton.textContent = isAltRegion ? "Save Alt" : "Done";
    }
  }

  function renderAddCard() {
    const card = document.createElement("div");
    card.className = "question-card add-card";
    card.innerHTML = `<span class="add-icon">+</span><span>Add Question</span>`;
    card.addEventListener("click", addQuestion);
    return card;
  }

  function addQuestion() {
    if (!state.hasLoadedPack) {
      return;
    }

    const newIndex = state.questions.length;
    state.questions.push(normalizeQuestion({}, newIndex));
    renderQuestions();
    openQuestionModal(newIndex);
  }

  function deleteCurrentQuestion() {
    if (currentModalIndex < 0) return;

    const isAltRegion = currentModalRegion !== DEFAULT_REGION;
    const questionLabel = `Q${currentModalIndex + 1} (${getRegionDisplayLabel(currentModalRegion)})`;
    const confirmMessage = isAltRegion
      ? `Delete alt question for ${questionLabel}? This cannot be undone.`
      : `Delete ${questionLabel}? This cannot be undone.`;
    if (!confirm(confirmMessage)) return;

    const idx = currentModalIndex;

    if (isAltRegion) {
      removeAltQuestionByIndex(idx, currentModalRegion);
      currentModalIndex = -1;
      elements.questionModal.hidden = true;
      renderQuestions();
      updateModalNavigationButtons();
      return;
    }

    removeAltQuestionByIndex(idx);
    currentModalIndex = -1;
    elements.questionModal.hidden = true;
    state.questions.splice(idx, 1);
    renderQuestions();
  }

  function renderQuestions() {
    elements.questionsContainer.innerHTML = "";

    if (!state.hasLoadedPack) {
      elements.packMeta.hidden = true;
      return;
    }

    const fragment = document.createDocumentFragment();
    state.questions.forEach((question, index) => {
      fragment.appendChild(renderQuestionCard(getQuestionForRegion(index, state.region), index));
    });
    fragment.appendChild(renderAddCard());
    elements.questionsContainer.appendChild(fragment);

    if (state.questions.length) {
      elements.packDateValue.textContent = state.packDate;
      elements.questionCountValue.textContent = String(state.questions.length);
      elements.totalPlayersValue.textContent = formatAdjustedTotalPlayers(state.results?.total_players);
      elements.averageScoreValue.textContent = formatResultMetric(state.results?.average_score);
      elements.packMeta.hidden = false;
    } else {
      elements.packMeta.hidden = true;
    }
  }

  function syncQuestionFromInput(target) {
    const field = target.dataset.field;
    const index = Number(target.dataset.index);
    const region = target.dataset.region || currentModalRegion;

    if (!field || Number.isNaN(index) || !state.questions[index]) {
      return;
    }

    if (field === "region") {
      const selectedRegion = String(
        target instanceof HTMLButtonElement ? target.dataset.regionTab : target.value || ""
      ).toLowerCase();
      const nextRegion = REGIONS.includes(selectedRegion) ? selectedRegion : DEFAULT_REGION;
      currentModalRegion = nextRegion;
      openQuestionModal(index, nextRegion);
      return;
    }

    if (field === "uk_only") {
      const nextValue = target.value === "true";
      const editableQuestion = getEditableQuestionForRegion(index, region);
      if (!editableQuestion) {
        return;
      }

      editableQuestion.uk_only = nextValue;

      refreshCard(index);
      return;
    }

    if (field === "id") {
      const previousId = String(state.questions[index].id || "");
      state.questions[index].id = target.value;
      moveAltQuestionKey(previousId, target.value);
      refreshCard(index);
      return;
    }

    const editableQuestion = getEditableQuestionForRegion(index, region);
    if (!editableQuestion) {
      return;
    }

    if (field === "type_code") {
      editableQuestion.type_code = normalizeTypeCode(target.value);
      sanitizeQuestionByType(editableQuestion);
      refreshCard(index);
      openQuestionModal(index, region);
      return;
    }

    if (field === "short_answer") {
      if (editableQuestion.type_code === "L") {
        editableQuestion.short_answer = sanitizeLetterShortAnswer(target.value);
      } else if (editableQuestion.type_code === "N") {
        editableQuestion.short_answer = sanitizeNumberShortAnswer(target.value);
      } else {
        editableQuestion.short_answer = String(target.value || "");
      }

      target.value = editableQuestion.short_answer;
      refreshCard(index);
      return;
    }

    if (field === "choice_option") {
      const optionIndex = Number(target.dataset.optionIndex);
      if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex >= MAX_CHOICE_OPTIONS) {
        return;
      }

      // Preserve empty slots while editing so inputs don't shift positions.
      const nextOptions = Array(MAX_CHOICE_OPTIONS).fill("");
      if (Array.isArray(editableQuestion.options)) {
        for (let i = 0; i < Math.min(editableQuestion.options.length, MAX_CHOICE_OPTIONS); i += 1) {
          nextOptions[i] = String(editableQuestion.options[i] || "");
        }
      }
      nextOptions[optionIndex] = String(target.value || "");
      // Keep blank entries here; trailing-empty trimming happens during full sanitization/serialize.
      editableQuestion.options = nextOptions.map((item) => String(item || "").trim()).slice(0, MAX_CHOICE_OPTIONS);
      editableQuestion.short_answer = sanitizeMultipleChoiceShortAnswer(editableQuestion);

      refreshCard(index);
      return;
    }

    if (field === "choice_correct") {
      if (target instanceof HTMLInputElement && target.checked) {
        editableQuestion.short_answer = sanitizeLetterShortAnswer(target.dataset.answerCode);
      }

      editableQuestion.short_answer = sanitizeMultipleChoiceShortAnswer(editableQuestion);
      refreshCard(index);
      return;
    }

    if (field === "sequence_answer_label") {
      syncSequenceFromAnswerList(index, region);
      refreshCard(index);
      return;
    }

    editableQuestion[field] = target.value;
    sanitizeQuestionByType(editableQuestion);
    refreshCard(index);
  }

  function getUkOnlyQuestionIndices() {
    return state.questions.reduce((indices, question, index) => {
      if (question && question.uk_only === true) {
        indices.push(index);
      }
      return indices;
    }, []);
  }

  function buildQuestionPayloadForAi(index) {
    const question = state.questions[index];
    if (!question) {
      return null;
    }

    const payload = {
      id: String(question.id || ""),
      index,
      type_code: normalizeTypeCode(question.type_code),
      difficulty: String(question.difficulty || "normal"),
      q: String(question.q || ""),
      long_answer: String(question.long_answer || ""),
      short_answer: String(question.short_answer || ""),
      uk_only: question.uk_only === true
    };

    if (Object.prototype.hasOwnProperty.call(question, "category")) {
      payload.category = String(question.category || "");
    }

    if (Array.isArray(question.options)) {
      payload.options = question.options.map((item) => String(item || ""));
    }

    return payload;
  }

  function stripMarkdownJsonFences(raw) {
    const text = String(raw || "").trim();
    const fencedMatch = text.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
    if (fencedMatch) {
      return fencedMatch[1].trim();
    }

    return text;
  }

  function normalizeGeneratedUsAlt(baseQuestion, candidateAlt) {
    const base = normalizeQuestion(baseQuestion, 0);
    const candidate = candidateAlt && typeof candidateAlt === "object" ? candidateAlt : {};

    const hasGeneratedQuestionText =
      Object.prototype.hasOwnProperty.call(candidate, "q") ||
      Object.prototype.hasOwnProperty.call(candidate, "question");
    const hasGeneratedShortAnswer =
      Object.prototype.hasOwnProperty.call(candidate, "short_answer") ||
      Object.prototype.hasOwnProperty.call(candidate, "answer");
    const hasGeneratedLongAnswer =
      Object.prototype.hasOwnProperty.call(candidate, "long_answer") ||
      Object.prototype.hasOwnProperty.call(candidate, "longAnswer");

    const generatedQuestionText = Object.prototype.hasOwnProperty.call(candidate, "q")
      ? candidate.q
      : candidate.question;
    const generatedShortAnswer = Object.prototype.hasOwnProperty.call(candidate, "short_answer")
      ? candidate.short_answer
      : candidate.answer;
    const generatedLongAnswer = Object.prototype.hasOwnProperty.call(candidate, "long_answer")
      ? candidate.long_answer
      : candidate.longAnswer;

    const mergedInput = {
      ...base,
      ...candidate,
      id: String(base.id || ""),
      q: hasGeneratedQuestionText ? String(generatedQuestionText ?? "") : String(base.q || ""),
      short_answer: hasGeneratedShortAnswer
        ? String(generatedShortAnswer ?? "")
        : String(base.short_answer || ""),
      long_answer: hasGeneratedLongAnswer
        ? String(generatedLongAnswer ?? "")
        : String(base.long_answer || ""),
      difficulty: String(
        candidate && candidate.difficulty
          ? candidate.difficulty
          : base.difficulty
      ),
      uk_only: false
    };

    if (Object.prototype.hasOwnProperty.call(base, "category")) {
      mergedInput.category = String(base.category || "");
    }

    let normalized = normalizeQuestion(mergedInput, 0);
    normalized.uk_only = false;

    if (Object.prototype.hasOwnProperty.call(base, "category")) {
      normalized.category = String(base.category || "");
    }

    normalized = reconcileGeneratedAnswerFields(normalized);
    normalized = sanitizeQuestionByType(normalized);

    const { id: _ignoredId, ...withoutId } = normalized;
    return withoutId;
  }

  function reconcileGeneratedAnswerFields(question) {
    const next = {
      ...question,
      q: String(question?.q || ""),
      short_answer: String(question?.short_answer || ""),
      long_answer: String(question?.long_answer || "")
    };
    const typeCode = normalizeTypeCode(next.type_code);

    if (typeCode === "M") {
      const options = Array.isArray(next.options)
        ? next.options.map((item) => String(item || "").trim()).filter(Boolean)
        : [];
      const answerCode = sanitizeLetterShortAnswer(next.short_answer);
      const answerIndex = answerCode ? answerCode.charCodeAt(0) - 65 : -1;

      if (next.long_answer.length === 0){
        if (answerIndex >= 0 && answerIndex < options.length) {
          next.long_answer = options[answerIndex];
        } else if (options.length > 0) {
          next.short_answer = "A";
          next.long_answer = options[0];
        }
      }
    }

    if (typeCode === "S") {
      const options = Array.isArray(next.options)
        ? next.options.map((item) => String(item || "").trim()).filter(Boolean)
        : [];
      const sequenceCode = String(next.short_answer || "")
        .toUpperCase()
        .replace(/[^A-F]/g, "");

      if (sequenceCode.length === options.length && options.length > 0) {
        const ordered = sequenceCode
          .split("")
          .map((code) => {
            const idx = code.charCodeAt(0) - 65;
            return options[idx] || "";
          })
          .filter(Boolean);

        if (ordered.length === options.length) {
          next.long_answer = ordered.join(", ");
        }
      }
    }

    if (typeCode === "N") {
      const numeric = sanitizeNumberShortAnswer(next.short_answer);
      next.short_answer = numeric;
      if (!String(next.long_answer || "").trim()) {
        next.long_answer = numeric;
      }
    }

    if (typeCode === "L") {
      const longAnswer = String(next.long_answer || "").trim();
      if (longAnswer) {
        next.short_answer = sanitizeLetterShortAnswer(longAnswer.charAt(0));
      }
    }

    return next;
  }

 function buildOpenAiMessages(items) {
  const system = [
    "You are generating American English versions of quiz questions.",

    "For each input question, FIRST decide whether it can simply be localized.",

    "If localization is sufficient:",
    "- Preserve the original question's subject, structure, clue pattern, level of specificity, tone, and answer style.",
    "- Make only the minimum changes needed for American English.",
    "- Convert UK spelling and wording (colour→color, centre→center, petrol→gas, lift→elevator, motorway→highway/interstate, etc.).",
    "- Preserve the original answer whenever possible.",
    "- For input questions with uk_only false, do not invent a new topic: return the same question or a minimally localized version.",

    "If localization is NOT sufficient because the question depends on UK-specific culture, TV, politics, geography, brands, sport, celebrities, products, advertising or institutions:",
    "- Create an American alternative, but preserve the original question's format, sentence shape, clue pattern, specificity, tone, and answer style.",
    "- Replace the UK-specific subject or entity with the closest relevant American subject or entity, while preserving the original intent whenever practical.",
    "- Keep the same subject whenever possible. Only change the subject when no natural American equivalent exists; if that happens, choose the closest American topic in the same category and at a similar difficulty.",
    "- Preserve the question mechanism: a linked-song clue stays a linked-song clue, a title-completion clue stays a title-completion clue, a comparison stays a comparison, and a multiple-choice or ordering task keeps the same form.",

    "Priority order:",
    "1. Every question and answer must be factually correct.",
    "2. The question must make sense to an average American.",
    "3. The answer must be unambiguous.",
    "4. Preserve the original subject and question structure.",
    "5. Preserve category.",
    "6. Preserve approximate difficulty.",
    "7. Preserve type_code whenever practical.",
    "8. Only rewrite when localization cannot produce a natural US question, and keep the original subject whenever possible.",
    "9. Preserve the original question's writing style for question, short_answer and long_answer, including punctuation, capitalization, formatting, clue density, and level of detail.",

    "Requirements:",
    "- Every question must have exactly one correct answer.",
    "- Every clue must be true.",
    "- Never guess.",
    "- If you are uncertain about ANY fact, replace only the uncertain reference with an equally specific fact from the same subject; never fall back to generic trivia.",
    "- Prefer objective, stable facts over recent events or opinions.",
    "- Avoid questions whose answer depends on popularity, reputation, trends or public opinion.",
    "- Avoid vague wording such as 'popular', 'famous for', 'well-known', or 'known for' unless the clue uniquely identifies one answer.",
    "- Avoid inaccessible niche trivia, but do not remove distinctive subject-specific detail from the original question.",
    "- Avoid advertising campaigns, slogans, mascots or jingles unless they are extremely well-known across the United States and identify only one answer.",
    "- Prefer recognizable American references within the original subject.",
    "- Keep wording concise while retaining the original question's distinctive detail and style.",
    "- Ensure short_answer exactly matches the correct answer.",
    "- Never invent facts in the long_answer. Every statement must be true.",
    "- For multiple choice (M) questions, use the long_answer for extra information about the question. (example - 'How many U.S. states begin with the letter 'M'?' short_answer: '8', long_answer: 'Maine, Maryland, Massachusetts, Michigan, Minnesota, Mississippi, Missouri, Montana'), do not use this to repeat the question exactly, it should be adding extra info.",
    "- Use the supplied style examples as a reference for concise wording, answer encoding, metadata, and question variety. Do not copy their facts or topics.",

    "Type rules:",
    "- M: options must be plausible; short_answer must be the correct option letter.",
    "- S: options are the answer items; short_answer must represent the correct order.",
    "- N: short_answer must be a valid numeric string.",
    "- L answers: short_answer must be the first letter of the answer, ignoring a leading standalone 'The'.",
    "- Other text answers: short_answer must exactly match the intended answer.",

    "Before producing each question, validate that:",
    "- every fact is true",
    "- only one answer fits",
    "- short_answer is correct",
    "- the question would be understandable to an average American",
    "- the question is recognizably an alternative version of the input, not a generic question from the same category",
    "- the subject, structure, clue pattern, and specificity were preserved unless a US substitution required changing them",
    "- if any check fails, replace the entire question",

    "Return ONLY valid JSON in this exact format:",
    "{\"items\":[{\"id\":\"string\",\"us_alt\":object}]}"
  ].join(" ");

  const user = {
    task: "Generate accurate American English quiz questions.",

    workflow: [
      "Step 1: Determine whether the original question already works in the United States.",
      "Step 2: If yes, localize only spelling or wording.",
      "Step 3: If no, make the smallest American substitution that preserves the subject and question format.",
      "Step 4: Compare the draft with the input and restore any lost structure, detail, tone, or specificity.",
      "Step 5: Match the style of the examples without copying their content.",
      "Step 6: Verify factual accuracy before returning."
    ],

    constraints: {
      locale_target: "en-US",

      preserve_category: true,
      preserve_difficulty: "approximate_easy_to_medium",

      preserve_type_code: "prefer",

      prioritize_localization_over_rewrite: true,
      rewrite_only_if_necessary: true,
      preserve_question_structure: true,
      preserve_clue_pattern: true,
      preserve_specificity: true,
      reject_generic_rewrites: true,

      prioritize_wide_american_appeal: true,
      avoid_uk_specific_entities: true,
      preserve_original_subject: true,
      prefer_closest_american_topic: true,

      allow_non_1_to_1_rewrites: false,

      require_unambiguous_answers: true,
      require_specific_unique_clues: true,

      avoid_vague_popularity_wording: true,
      avoid_subjective_questions: true,
      avoid_niche_trivia: true,

      prefer_objective_facts: true,
      prefer_stable_facts: true,

      keep_answer_correct: true,
      require_high_factual_confidence: true,
      never_guess: true,

      output_json_only: true
    },

    style_examples: [
      { q: "In UK supermarkets, before milk bottle tops started becoming clear or white for recycling purposes, traditionally what colour were the bottle tops of 1% fat milk?", short_answer: "O", long_answer: "Orange", type_code: "L", difficulty: "normal", category: "56", uk_only: true },
      { q: "If the time was 13:00 as written on a 24-hour digital clock, what number would the big hand be pointing to on a standard clock?", short_answer: "12", long_answer: "12 (the small hand would be pointing to 1)", type_code: "N", difficulty: "easy", category: "28", uk_only: false },
      { q: "Roald Dahl's 'Esio Trot' is based around what type of animal?", short_answer: "T", long_answer: "Tortoise", type_code: "L", difficulty: "normal", category: "57", uk_only: false },
      { q: "Royston Vasey, the setting for the comedy 'The League of Gentlemen', was originally based on a real town in what part of the UK?", short_answer: "D", long_answer: "Originally based on Bacup, Lancashire", type_code: "M", difficulty: "easy", category: "13", uk_only: true, options: ["Wales", "Scottish Highlands", "East Anglia", "Northern England"] },
      { q: "Which season of the year links songs by ABBA, Kid Rock, Bryan Adams and Don Henley?", short_answer: "S", long_answer: "Summer (Our Last Summer, All Summer Long, Summer of '69, The Boys of Summer)", type_code: "L", difficulty: "easy", category: "55", uk_only: false },
      { q: "Which of these countries does NOT border Belarus?", short_answer: "A", long_answer: "Finland", type_code: "M", difficulty: "normal", category: "41", uk_only: false, options: ["Finland", "Poland", "Ukraine", "Russia"] },
      { q: "Put the answers to these sums in order, starting with smallest.", short_answer: "ACDB", long_answer: "0, 99, 100, 101", type_code: "S", difficulty: "normal", category: "58", uk_only: false, options: ["100 - 100", "100 + 1", "100 - 1", "100 x 1"] },
      { q: "What is the pH number of a substance that is neither acid nor alkali?", short_answer: "7", long_answer: "7", type_code: "N", difficulty: "normal", category: "17", uk_only: false },
      { q: "What is Eminem's real name?", short_answer: "M", long_answer: "Marshall Mathers III", type_code: "L", difficulty: "normal", category: "55", uk_only: false },
      { q: "Who plays the title character in the hit 2023 film 'Oppenheimer'?", short_answer: "C", long_answer: "Cillian Murphy", type_code: "L", difficulty: "easy", category: "1", uk_only: false },
      { q: "By what first name did the famous escapologist Houdini commonly go by?", short_answer: "H", long_answer: "Harry (born Erik Weisz)", type_code: "L", difficulty: "easy", category: "24", uk_only: false },
      { q: "In which of these countries is German NOT an official language?", short_answer: "D", long_answer: "Croatia", type_code: "M", difficulty: "normal", category: "41", uk_only: false, options: ["Germany", "Belgium", "Switzerland", "Croatia", "Austria"] },
      { q: "What was the name of the bear in 'The Muppet Show'?", short_answer: "F", long_answer: "Fozzie", type_code: "L", difficulty: "easy", category: "42", uk_only: false },
      { q: "Which Oasis song was pipped at the post by Blur's 'Country House' in the legendary battle for the number one spot in the UK singles chart in the '90s?", short_answer: "C", long_answer: "Roll With It", type_code: "M", difficulty: "normal", category: "55", uk_only: true, options: ["Wonderwall", "Live Forever", "Roll With It"] },
      { q: "As used by the military, 'zero hundred hours' is an alternative term for what eight-letter word?", short_answer: "M", long_answer: "Midnight", type_code: "L", difficulty: "easy", category: "53", uk_only: false },
      { q: "Rearrange these groups of letters to spell out the name of an English football club.", short_answer: "ECBDA", long_answer: "Blackburn Rovers", type_code: "S", difficulty: "normal", category: "51", uk_only: true, options: ["ERS", "URN", "CKB", "ROV", "BLA"] },
      { q: "In biology, with which part of the body do we associate the term 'gastro'?", short_answer: "S", long_answer: "Stomach", type_code: "L", difficulty: "easy", category: "45", uk_only: false },
      { q: "What type of blood vessel lends its name to the seams of mould running through certain blue cheeses?", short_answer: "V", long_answer: "Veins", type_code: "L", difficulty: "normal", category: "43", uk_only: false },
      { q: "Complete the title of the 1981 British sports drama film: 'Chariots of...' what?", short_answer: "F", long_answer: "Fire", type_code: "L", difficulty: "easy", category: "36", uk_only: true }
    ],
    questions: items
  };

  return [
    {
      role: "system",
      content: system
    },
    {
      role: "user",
      content: JSON.stringify(user)
    }
  ];
}


  async function requestUsAltsFromOpenAi(items, apiKey) {
    const messages = buildOpenAiMessages(items);
    const requestBody = {
      model: OPENAI_MODEL,
      temperature: 1,
      response_format: { type: "json_object" },
      messages
    };

    console.log("OpenAI prompt payload:", {
      model: requestBody.model,
      temperature: requestBody.temperature,
      response_format: requestBody.response_format,
      messages: requestBody.messages
    });

    let response;
    try {
      response = await fetch(OPENAI_CHAT_COMPLETIONS_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify(requestBody)
      });
    } catch (error) {
      const message = String(error?.message || "");
      if (message === "Failed to fetch") {
        try {
          localStorage.removeItem(OPENAI_API_KEY_STORAGE_KEY);
        } catch {}

        // Clear in-memory key and notify the user
        setOpenAiApiKey("");
        setStatus(
          "OpenAI request blocked in browser (CORS/network). Paste a valid OpenAI API key to retry.",
          true
        );

        // Prompt the user to paste a key and retry once if they provide one
        const retriedKey = requestOpenAiApiKeyFromUser();
        if (retriedKey) {
          return await requestUsAltsFromOpenAi(items, retriedKey);
        }

        throw new Error(
          "OpenAI request blocked in browser (CORS/network). Direct client-side calls to api.openai.com from this page origin are blocked. Use a server-side proxy endpoint and call that endpoint from the editor."
        );
      }

      throw error;
    }

    let payload = {};
    try {
      payload = await response.json();
    } catch {
      payload = {};
    }

    console.log(JSON.stringify(payload, null, 2));

    if (!response.ok) {
      const errorCode = String(payload?.error?.code || "");
      const errorMessage = String(payload?.error?.message || `HTTP ${response.status}`);
      const err = new Error(errorMessage || `HTTP ${response.status}`);
      err.code = errorCode;
      err.status = response.status;
      throw err;
    }

    const content = stripMarkdownJsonFences(payload?.choices?.[0]?.message?.content || "");
    if (!content) {
      throw new Error("OpenAI returned an empty response.");
    }

    let parsed = null;
    try {
      parsed = JSON.parse(content);
    } catch {
      throw new Error("OpenAI returned invalid JSON.");
    }

    console.log("OpenAI parsed response:", parsed);

    const itemsArray = Array.isArray(parsed?.items) ? parsed.items : [];
    if (itemsArray.length === 0) {
      throw new Error("OpenAI did not return any generated questions.");
    }

    return itemsArray;
  }

  function setAiGenerationBusyState(isBusy) {
    state.isGeneratingUsAlts = Boolean(isBusy);

    if (elements.generateUsAiButton) {
      elements.generateUsAiButton.disabled = state.isGeneratingUsAlts;
      elements.generateUsAiButton.textContent = state.isGeneratingUsAlts
        ? "Generating US ..."
        : "Generate US ";
    }

    const modalAiButton = elements.modalBody.querySelector('[data-action="generate_us_alt_ai"]');
    if (modalAiButton instanceof HTMLButtonElement) {
      modalAiButton.disabled = state.isGeneratingUsAlts;
      modalAiButton.textContent = state.isGeneratingUsAlts
        ? "Generating US Alt..."
        : "Generate US Alt ";
    }
  }

  function applyGeneratedUsAlt(index, generatedAlt) {
    const baseQuestion = state.questions[index];
    if (!baseQuestion) {
      return false;
    }

    const id = String(baseQuestion.id || "").trim();
    if (!id) {
      return false;
    }

    const normalizedAlt = normalizeGeneratedUsAlt(baseQuestion, generatedAlt);

    if (!state.altQuestions.us) {
      state.altQuestions.us = {};
    }

    state.altQuestions.us[id] = normalizedAlt;
    return true;
  }

  async function generateUsAlternatives(questionIndices) {
    if (!Array.isArray(questionIndices) || questionIndices.length === 0) {
      setStatus("No UK-only questions found to generate US alternatives.", true);
      return;
    }

    if (state.isGeneratingUsAlts) {
      return;
    }

    const apiKey = ensureOpenAiApiKey();
    if (!apiKey) {
      return;
    }

    const uniqueIndices = Array.from(new Set(questionIndices))
      .filter((index) => Number.isInteger(index) && index >= 0 && index < state.questions.length)
      .filter((index) => state.questions[index]?.uk_only === true);

    if (uniqueIndices.length === 0) {
      setStatus("No UK-only questions found to generate US alternatives.", true);
      return;
    }

    const items = uniqueIndices
      .map((index) => buildQuestionPayloadForAi(index))
      .filter((item) => item && item.id);

    if (items.length === 0) {
      setStatus("AI generation failed: missing question IDs for UK-only questions.", true);
      return;
    }

    const idToIndex = new Map(items.map((item) => [String(item.id), item.index]));

    try {
      setAiGenerationBusyState(true);
      setStatus(`Generating US alternatives for ${items.length} UK-only question(s)...`, false);

      const generatedItems = await requestUsAltsFromOpenAi(items, apiKey);
      let appliedCount = 0;

      console.log("OpenAI generated US alternatives (raw):", generatedItems);

      generatedItems.forEach((entry) => {
        const id = String(entry?.id || "").trim();
        if (!id || !idToIndex.has(id)) {
          return;
        }

        const index = idToIndex.get(id);
        const generatedAlt = entry?.us_alt && typeof entry.us_alt === "object" ? entry.us_alt : null;
        if (!generatedAlt) {
          return;
        }

        const applied = applyGeneratedUsAlt(index, generatedAlt);
        if (applied) {
          appliedCount += 1;
        }
      });

      if (appliedCount === 0) {
        setStatus(
          "AI generation completed, but no usable US alternatives were returned.",
          true
        );
      } else {
        renderQuestions();

        if (!elements.questionModal.hidden && currentModalIndex >= 0) {
          openQuestionModal(currentModalIndex, currentModalRegion);
        }

        setStatus(`Generated ${appliedCount} US alternative question(s).`, false);
      }
    } catch (error) {
      const errorCode = String(error?.code || "");
      const statusCode = Number(error?.status || 0);
      if (statusCode === 401 || errorCode === "invalid_api_key") {
        setAiGenerationBusyState(false);
        setOpenAiApiKey("");
        setStatus("OpenAI key is invalid. Paste a valid key to continue.", true);
        const retriedKey = requestOpenAiApiKeyFromUser();
        if (retriedKey) {
          await generateUsAlternatives(uniqueIndices);
        }
        return;
      }

      setStatus(`AI generation failed: ${error?.message || "Unknown error"}`, true);
    } finally {
      setAiGenerationBusyState(false);
    }
  }

  async function generateAllUkOnlyUsAlternatives() {
    const indices = getUkOnlyQuestionIndices();
    await generateUsAlternatives(indices);
  }

  async function generateSingleUsAlternative(index) {
    if (!Number.isInteger(index) || index < 0 || index >= state.questions.length) {
      return;
    }

    await generateUsAlternatives([index]);
  }

  async function loadPack() {
    const endpoint = buildEndpointUrl();
    if (!endpoint) {
      setStatus("Please provide a valid date stamp.", true);
      return;
    }

    setStatus("Loading quiz pack...", false);

    try {
      const response = await fetch(endpoint);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const json = await response.json();
      const payload = json?.data && typeof json.data === "object" ? json.data : json;
      const normalized = normalizePack(payload);

      state.packDate = normalized.pack_date;
      state.questions = normalized.questions;
      state.altQuestions = normalized.alt_questions;
      state.results = normalized.results;
      state.region = DEFAULT_REGION;
      updateTopRegionTabs(DEFAULT_REGION);
      state.hasLoadedPack = true;
      renderQuestions();

      console.log("Daily quiz results:", {
        total_players: normalized.results?.total_players,
        average_score: normalized.results?.average_score
      });

      setStatus("", false);
    } catch (error) {
      setStatus(`Failed to load pack: ${error.message}`, true);
    }
  }

  function getCurrentPack() {
    return {
      pack_date: state.packDate || elements.quizDateInput.value || "",
      questions: state.questions.map((question) => sanitizeQuestionByType({ ...question })),
      alt_questions: serializeAltQuestions(state.altQuestions)
    };
  }

  async function uploadPack() {
    const pack = getCurrentPack();
    console.log("Quiz pack upload preview:", pack);
    const dateToken = (pack.pack_date || elements.quizDateInput.value || "").trim();
    const uploadApiKey = String(state.uploadApiKey || elements.uploadApiKeyInput?.value || "").trim();

    if (!uploadApiKey) {
      setStatus("Upload failed: please enter the upload API key.", true);
      elements.uploadApiKeyInput?.focus();
      return;
    }

    if (!QUIZ_DATE_REGEX.test(dateToken)) {
      setStatus("Upload failed: pack date must be a valid YYYY-MM-DD value.", true);
      return;
    }

    const uploadUrl = buildUploadEndpointUrl(dateToken, uploadApiKey);
    if (!uploadUrl) {
      setStatus("Upload failed: could not build upload URL.", true);
      return;
    }

    const shouldUpload = confirm(
      `Upload pack for ${dateToken}? This action cannot be reversed.\n\nSelect OK to continue or Cancel to abort.`
    );
    if (!shouldUpload) {
      setStatus("Upload cancelled.", false);
      return;
    }

    try {
      setStatus("Uploading pack...", false);

      const payload = {
        ...pack,
        pack_date: dateToken
      };
      const jsonContent = JSON.stringify(payload, null, 2);
      const filename = `daily-quiz-${dateToken}.json`;
      const file = new File([jsonContent], filename, { type: "application/json" });
      const formData = new FormData();

      formData.append("api_key", uploadApiKey);
      formData.append("file", file, filename);

      const response = await fetch(uploadUrl, {
        method: "POST",
        body: formData
      });

      let result = {};
      try {
        result = await response.json();
      } catch {
        result = {};
      }

      if (!response.ok || !result?.success) {
        const reason = result?.error || `HTTP ${response.status}`;
        if (reason === "invalid_api_key") {
          throw new Error("invalid_api_key (backend currently validates x-api-key header only)");
        }
        throw new Error(reason);
      }

      setStatus(
        `Upload complete: ${result.filename || filename} (${result.question_count || payload.questions.length} questions).`,
        false
      );
    } catch (error) {
      const message = String(error?.message || "");
      if (message === "Failed to fetch") {
        setStatus(
          "Upload failed: blocked by CORS preflight. Allow OPTIONS for this route and return CORS headers.",
          true
        );
        return;
      }

      setStatus(`Upload failed: ${message}`, true);
    }
  }

  function escapeHtml(value) {
    return String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
  }

  function escapeAttr(value) {
    return escapeHtml(value).replaceAll('"', "&quot;");
  }

  function initialize() {
    elements.quizDateInput.value = getTomorrowDateString();
    hydrateUploadApiKey();
    hydrateOpenAiApiKey();

    const openDatePicker = () => {
      if (typeof elements.quizDateInput.showPicker === "function") {
        try {
          elements.quizDateInput.showPicker();
        } catch {
          // Some browsers enforce strict gesture rules for showPicker.
        }
      }
    };

    state.dropIndicator = document.createElement("div");
    state.dropIndicator.className = "drop-indicator";
    state.dropIndicator.setAttribute("aria-hidden", "true");

    elements.questionsContainer.addEventListener("dragover", (event) => {
      if (state.dragIndex < 0) return;
      event.preventDefault();

      const beforeElement = getDropBeforeElement(event.clientX, event.clientY);
      if (beforeElement === null) {
        const addCard = elements.questionsContainer.querySelector(".add-card");
        if (addCard) {
          elements.questionsContainer.insertBefore(state.dropIndicator, addCard);
        } else {
          elements.questionsContainer.appendChild(state.dropIndicator);
        }
      } else {
        elements.questionsContainer.insertBefore(state.dropIndicator, beforeElement);
      }
    });

    elements.questionsContainer.addEventListener("dragleave", (event) => {
      if (!elements.questionsContainer.contains(event.relatedTarget)) {
        removeDropIndicator();
      }
    });

    elements.questionsContainer.addEventListener("drop", (event) => {
      event.preventDefault();
      const fromIndex = getDragSourceIndex(event);
      const toIndex = getDropIndicatorTargetIndex();
      removeDropIndicator();
      moveQuestion(fromIndex, toIndex);
    });

    elements.loadButton.addEventListener("click", loadPack);
    elements.generateUsAiButton?.addEventListener("click", generateAllUkOnlyUsAlternatives);
    elements.uploadPackButton.addEventListener("click", uploadPack);
    elements.quizDateInput.addEventListener("pointerdown", openDatePicker);
    elements.quizDateInput.addEventListener("click", openDatePicker);
    elements.quizDateInput.addEventListener("change", loadPack);
    elements.regionTabs?.addEventListener("click", (event) => {
      const button = event.target instanceof HTMLElement ? event.target.closest("[data-region-tab]") : null;
      if (!(button instanceof HTMLButtonElement)) {
        return;
      }

      const selectedRegion = String(button.dataset.regionTab || "").toLowerCase();
      state.region = REGIONS.includes(selectedRegion) ? selectedRegion : DEFAULT_REGION;
      updateTopRegionTabs(state.region);
      renderQuestions();
    });
    elements.uploadApiKeyInput?.addEventListener("input", (event) => {
      if (!(event.target instanceof HTMLInputElement)) {
        return;
      }

      setUploadApiKey(event.target.value);
    });
    elements.closeModalButton.addEventListener("click", closeQuestionModal);
    elements.closeModalFooterButton.addEventListener("click", closeQuestionModal);
    elements.prevQuestionButton?.addEventListener("click", () => navigateModalQuestion(-1));
    elements.nextQuestionButton?.addEventListener("click", () => navigateModalQuestion(1));
    elements.deleteModalButton.addEventListener("click", deleteCurrentQuestion);

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !elements.alternativeSearchModal.hidden) {
        closeAlternativeSearchModal();
        return;
      }

      if (event.key === "Escape" && !elements.questionModal.hidden) {
        closeQuestionModal();
      }
    });

    elements.modalBody.addEventListener("input", (event) => {
      if (!(event.target instanceof HTMLElement)) {
        return;
      }

      syncQuestionFromInput(event.target);
    });

    elements.modalBody.addEventListener("click", (event) => {
      if (!(event.target instanceof HTMLElement)) {
        return;
      }

      const actionElement = event.target.closest("[data-action]");
      if (!(actionElement instanceof HTMLElement)) {
        return;
      }

      const action = actionElement.dataset.action;
      if (action === "open_alternative_search") {
        const index = Number(actionElement.dataset.index);
        if (Number.isInteger(index)) {
          if (state.alternativeSearch.resultIndex !== index) {
            state.alternativeSearch.result = null;
            state.alternativeSearch.resultIndex = index;
            state.alternativeSearch.filters = getAlternativeSearchFilters(index, DEFAULT_REGION);
          }
          renderAlternativeSearchModal(index);
        }
        return;
      }

      if (action === "search_alternative") {
        const index = Number(actionElement.dataset.index);
        if (Number.isInteger(index)) {
          searchForAlternativeQuestion(index);
        }
        return;
      }

      if (action === "confirm_question_swap") {
        const index = Number(actionElement.dataset.index);
        if (Number.isInteger(index)) {
          confirmQuestionSwap(index);
        }
        return;
      }

      if (action === "generate_us_alt_ai") {
        const index = Number(actionElement.dataset.index);
        if (Number.isNaN(index)) {
          return;
        }

        generateSingleUsAlternative(index);
        return;
      }

      if (action !== "scramble_sequence") {
        return;
      }

      const index = Number(actionElement.dataset.index);
      const region = actionElement.dataset.region || currentModalRegion;
      if (Number.isNaN(index)) {
        return;
      }

      scrambleSequenceOptions(index, region);
    });

    elements.modalBody.addEventListener("click", (event) => {
      const regionTab = event.target instanceof HTMLElement ? event.target.closest('[data-field="region"][data-region-tab]') : null;
      if (!(regionTab instanceof HTMLButtonElement)) {
        return;
      }

      syncQuestionFromInput(regionTab);
    });

    elements.alternativeSearchModalBody.addEventListener("click", (event) => {
      if (!(event.target instanceof HTMLElement)) {
        return;
      }

      const actionElement = event.target.closest("[data-action]");
      if (!(actionElement instanceof HTMLElement)) {
        return;
      }

      const index = Number(actionElement.dataset.index);
      if (!Number.isInteger(index)) {
        return;
      }

      if (actionElement.dataset.action === "search_alternative") {
        searchForAlternativeQuestion(index);
      } else if (actionElement.dataset.action === "confirm_question_swap") {
        confirmQuestionSwap(index);
      }
    });

    elements.closeAlternativeSearchButton.addEventListener("click", closeAlternativeSearchModal);

    renderQuestions();
    updateTopRegionTabs(state.region);
    updateModalActionButtonLabels(DEFAULT_REGION);
    updateModalNavigationButtons();
    loadPack();
  }

  initialize();
})();
