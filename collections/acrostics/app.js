/* =========================================================
   ACROSTICS MUSEUM — LOGIC, MODES & 5-STEP QUIZ CAROUSEL
   ========================================================= */

const STATUS_ICONS = {
  verified: "✓",
  coincidence: "🎲",
  probable: "?"
};

const ALIASES = {
  type: {
    verified: "Подтверждён",
    probable: "Возможен",
    coincidence: "Случайное совпадение"
  },
  level: {
    word: "Каждое слово",
    sentence: "Первые буквы предложений",
    paragraph: "Первые буквы абзацев / строк"
  },
  genre: {
    fiction: "Художественная литература",
    journalism: "Журналистика и медиа",
    poetry: "Поэзия",
    other: "Другое"
  },
  medium: {
    paper: "Печатное издание",
    online: "Интернет-публикация"
  },
  language: {
    ru: "Русский",
    en: "Английский",
    fr: "Французский",
    de: "Немецкий",
    other: "Другой"
  },
  labels: {
    acrostic: "Акростих",
    type: "Замысел автора",
    level: "Уровень шифра",
    title: "Источник",
    author: "Автор текста",
    year: "Год",
    url: "Ссылка",
    found_by: "Кем найдено",
    genre: "Жанр",
    medium: "Носитель",
    language: "Язык",
    comment: "Примечание"
  },
  defaults: {
    author: "Автор не указан",
    year: "Год не указан",
    urlText: "Источник не указан",
    found_by: "acrofinder",
    language: "ru"
  }
};

let exhibits = [];
let currentDisplayList = [];
let currentView = "table"; // "table" | "cards" | "quiz"
let activeFilter = "all";
let searchQuery = "";

// Табличная сортировка
let currentSort = {
  col: "acrostic",
  direction: "asc"
};
let openDetailRowId = null;

// Квиз: состояние
const QUIZ_LENGTH = 5;
let quizState = {
  items: [],
  currentIndex: 0,
  score: 0,
  results: [] // [{ solved: true/false }]
};

// DOM ELEMENTS
const registryView = document.getElementById("registry-view");
const registryBody = document.getElementById("registry-body");
const cardsContainer = document.getElementById("exhibition-view");
const quizView = document.getElementById("quiz-view");
const quizCardSlot = document.getElementById("quiz-card-slot");
const quizProgressLabel = document.getElementById("quiz-progress-label");
const quizProgressDots = document.getElementById("quiz-progress-dots");
const quizFooterActions = document.getElementById("quiz-footer-actions");
const quizNextBtn = document.getElementById("quiz-next-btn");

const viewTableBtn = document.getElementById("view-table-btn");
const viewCardsBtn = document.getElementById("view-cards-btn");
const viewQuizBtn = document.getElementById("view-quiz-btn");
const introQuizLink = document.getElementById("intro-quiz-link");

const toolbarFilters = document.getElementById("toolbar-filters");
const filterChips = document.querySelectorAll(".filter-chips .chip");
const searchInput = document.getElementById("search-input");
const statusCounter = document.getElementById("status-counter");

// Modal Elements
const allSolvedModal = document.getElementById("all-solved-modal");
const modalIcon = document.getElementById("modal-icon");
const modalTitle = document.getElementById("modal-title");
const modalText = document.getElementById("modal-text");
const modalRetryBtn = document.getElementById("modal-retry-btn");
const modalCardsBtn = document.getElementById("modal-cards-btn");
const modalTableBtn = document.getElementById("modal-table-btn");

/* =========================================================
   PARSER & SLUGIFY
   ========================================================= */

const TRANSLIT = {
  а: "a", б: "b", в: "v", г: "g", д: "d",
  е: "e", ё: "e", ж: "zh", з: "z", и: "i",
  й: "y", к: "k", л: "l", м: "m", н: "n",
  о: "o", п: "p", р: "r", с: "s", т: "t",
  у: "u", ф: "f", х: "h", ц: "ts", ч: "ch",
  ш: "sh", щ: "sch", ъ: "", ы: "y", ь: "",
  э: "e", ю: "yu", я: "ya"
};

function slugify(value) {
  return [...String(value).toLowerCase()]
    .map(c => TRANSLIT[c] !== undefined ? TRANSLIT[c] : c)
    .join("")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function parseAcrostics(content) {
  const blocks = content.replace(/\r\n?/g, "\n").split(/^\s*===\s*$/m).filter(Boolean);
  const parsed = [];
  const authorCounts = new Map();

  blocks.forEach(block => {
    const match = block.trim().match(/^---[ \t]*\n([\s\S]*?)\n---[ \t]*\n([\s\S]*)$/);
    if (!match) return;

    const meta = {};
    match[1].split("\n").forEach(line => {
      const sep = line.indexOf(":");
      if (sep !== -1) {
        const k = line.slice(0, sep).trim();
        const v = line.slice(sep + 1).trim();
        if (k) meta[k] = v;
      }
    });

    const text = match[2].trim();
    if (!meta.acrostic || !meta.type || !meta.level || !meta.title || !text) return;

    const authorKey = (meta.author || meta.source || "anon").trim().toLowerCase();
    const authorNumber = (authorCounts.get(authorKey) || 0) + 1;
    authorCounts.set(authorKey, authorNumber);

    const authorSlug = slugify(meta.author || meta.source || "") || "author";
    const wordSlug = slugify(meta.acrostic) || "acrostic";
    const id = meta.id || `${authorSlug}-${wordSlug}-${authorNumber}`;

    parsed.push({
      id,
      acrostic: meta.acrostic.trim(),
      length: meta.acrostic.trim().replace(/\s+/g, '').length,
      type: meta.type || "coincidence",
      level: meta.level || "sentence",
      title: meta.title || "Без названия",
      author: meta.author || ALIASES.defaults.author,
      year: meta.year || ALIASES.defaults.year,
      url: meta.url || "",
      url_note: meta.url_note || "",
      found_by: meta.found_by || ALIASES.defaults.found_by,
      genre: meta.genre || "other",
      medium: meta.medium || "online",
      comment: meta.comment || "",
      text
    });
  });

  const ids = new Set();
  return parsed.filter(item => {
    if (ids.has(item.id)) return false;
    ids.add(item.id);
    return true;
  });
}

function alias(field, value) {
  return ALIASES[field]?.[value] || value || "";
}

function safeUrl(value) {
  if (!value) return null;
  try {
    const url = new URL(value, window.location.href);
    return ["http:", "https:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function shuffle(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/* =========================================================
   РЕЖИМ 1: ТАБЛИЦА (REGISTRY TABLE)
   ========================================================= */

function sortTableData(items) {
  const { col, direction } = currentSort;
  const modifier = direction === "asc" ? 1 : -1;

  return [...items].sort((a, b) => {
    if (col === "length") {
      return (a.length - b.length) * modifier;
    }
    if (col === "year") {
      const yA = parseInt(a.year, 10) || 0;
      const yB = parseInt(b.year, 10) || 0;
      return (yA - yB) * modifier;
    }
    const valA = String(a[col] || "");
    const valB = String(b[col] || "");
    return valA.localeCompare(valB, "ru") * modifier;
  });
}

function renderRegistry(items) {
  const sorted = sortTableData(items);
  registryBody.innerHTML = "";

  sorted.forEach(item => {
    const icon = STATUS_ICONS[item.type] || "";
    const isExpanded = openDetailRowId === item.id;

    // Основная строка таблицы
    const tr = document.createElement("tr");
    tr.className = `reg-row ${isExpanded ? "is-expanded" : ""}`;
    tr.dataset.id = item.id;
    tr.innerHTML = `
      <td class="reg-word">${item.acrostic}</td>
      <td class="mono">${item.length}</td>
      <td style="text-align: center;">
        <span class="table-status-icon status--${item.type}" title="${alias("type", item.type)}">${icon}</span>
      </td>
      <td>${alias("level", item.level)}</td>
      <td><strong>${item.title}</strong>${item.author !== ALIASES.defaults.author ? `<br><small style="color:var(--muted)">${item.author}</small>` : ""}</td>
      <td class="mono">${item.year}</td>
    `;

    // Выкатывающаяся мини-карточка под строкой
    const detailTr = document.createElement("tr");
    detailTr.className = "reg-detail-row";
    detailTr.id = `detail-${item.id}`;
    detailTr.hidden = !isExpanded;

    const formattedText = item.text.replace(/\[\[(.*?)\]\]/g, '<mark class="acro-letter">$1</mark>');
    const url = safeUrl(item.url);
    const linkHtml = url 
      ? `<a href="${url}" target="_blank" rel="noopener noreferrer">Открыть источник ↗</a>` 
      : ALIASES.defaults.urlText;
    const urlNote = item.url_note ? ` (${item.url_note})` : "";

    detailTr.innerHTML = `
      <td colspan="6">
        <div class="reg-detail-card">
          <div class="reg-detail-text">${formattedText}</div>
          
          <div class="reg-detail-grid">
            <div class="reg-detail-col">
              <span class="reg-detail-label">1. Источник</span>
              <span class="reg-detail-val"><strong>${item.title}</strong> (${item.year})</span>
            </div>
            <div class="reg-detail-col">
              <span class="reg-detail-label">2. Ссылка</span>
              <span class="reg-detail-val">${linkHtml}${urlNote}</span>
            </div>
            <div class="reg-detail-col">
              <span class="reg-detail-label">3. Кем найдено</span>
              <span class="reg-detail-val">${item.found_by}</span>
            </div>
          </div>

        </div>
      </td>
    `;

    tr.addEventListener("click", () => {
      const willOpen = detailTr.hidden;
      registryBody.querySelectorAll(".reg-detail-row").forEach(el => el.hidden = true);
      registryBody.querySelectorAll(".reg-row").forEach(el => el.classList.remove("is-expanded"));

      if (willOpen) {
        detailTr.hidden = false;
        tr.classList.add("is-expanded");
        openDetailRowId = item.id;
      } else {
        openDetailRowId = null;
      }
    });

    registryBody.appendChild(tr);
    registryBody.appendChild(detailTr);
  });
}

document.querySelectorAll(".registry-table th.sortable").forEach(th => {
  th.addEventListener("click", () => {
    const col = th.dataset.sort;
    if (currentSort.col === col) {
      currentSort.direction = currentSort.direction === "asc" ? "desc" : "asc";
    } else {
      currentSort.col = col;
      currentSort.direction = "asc";
    }

    document.querySelectorAll(".registry-table th.sortable").forEach(h => {
      h.classList.remove("is-sorted-asc", "is-sorted-desc");
      h.querySelector(".sort-arrow").textContent = "";
    });

    th.classList.add(currentSort.direction === "asc" ? "is-sorted-asc" : "is-sorted-desc");
    th.querySelector(".sort-arrow").textContent = currentSort.direction === "asc" ? "▲" : "▼";

    renderRegistry(currentDisplayList);
  });
});

/* =========================================================
   РЕЖИМ 2: КАРТОЧКИ (СПОКОЙНОЕ ЧТЕНИЕ ВСЕХ НАХОДОК)
   ========================================================= */

function buildMetaHtml(item) {
  const url = safeUrl(item.url);
  const linkHtml = url
    ? `<a href="${url}" target="_blank" rel="noopener noreferrer">Открыть источник ↗</a>`
    : ALIASES.defaults.urlText;
  const urlNoteHtml = item.url_note ? ` (${item.url_note})` : "";

  return `
    <dl class="acro-card__meta">
      <dt>${ALIASES.labels.level}</dt><dd>${alias("level", item.level)}</dd>
      <dt>${ALIASES.labels.title}</dt><dd>${item.title}</dd>
      <dt>${ALIASES.labels.author}</dt><dd>${item.author}</dd>
      <dt>${ALIASES.labels.year}</dt><dd>${item.year}</dd>
      <dt>${ALIASES.labels.url}</dt><dd>${linkHtml}${urlNoteHtml}</dd>
      <dt>${ALIASES.labels.found_by}</dt><dd>${item.found_by}</dd>
      <dt>${ALIASES.labels.genre}</dt><dd>${alias("genre", item.genre)}</dd>
      <dt>${ALIASES.labels.medium}</dt><dd>${alias("medium", item.medium)}</dd>
      <dt>${ALIASES.labels.language}</dt><dd>${alias("language", item.language || ALIASES.defaults.language)}</dd>
      ${item.comment ? `<dt>${ALIASES.labels.comment}</dt><dd>${item.comment}</dd>` : ""}
    </dl>
  `;
}

function renderCards(items) {
  cardsContainer.innerHTML = "";

  items.forEach(item => {
    const card = document.createElement("article");
    card.className = "acro-card";
    card.id = item.id;

    const icon = STATUS_ICONS[item.type] || "";
    const formatted = item.text.replace(/\[\[(.*?)\]\]/g, '<mark class="acro-letter">$1</mark>');

    card.innerHTML = `
      <span class="acro-card__corner-icon status--${item.type}" title="${alias("type", item.type)}">${icon}</span>

      <header class="acro-card__header">
        <h2 class="acro-card__word">${item.acrostic}</h2>
        <p class="acro-card__subhead">
          <strong>${item.title}</strong> — ${item.author} 
          <span class="status-desc">(${alias("type", item.type)})</span>
        </p>
      </header>

      <div class="acro-card__text">${formatted}</div>

      <div class="acro-card__meta-wrap">
        ${buildMetaHtml(item)}
      </div>
    `;

    cardsContainer.appendChild(card);
  });
}

/* =========================================================
   РЕЖИМ 3: КВИЗ (КАРУСЕЛЬ ИЗ 5 СЛУЧАЙНЫХ ШИФРОВ)
   ========================================================= */

function startQuiz() {
  const pool = exhibits.length > 0 ? exhibits : currentDisplayList;
  quizState.items = shuffle(pool).slice(0, QUIZ_LENGTH);
  quizState.currentIndex = 0;
  quizState.score = 0;
  quizState.results = [];

  renderQuizStep();
}

function renderQuizStep() {
  const item = quizState.items[quizState.currentIndex];
  if (!item) return;

  quizProgressLabel.textContent = `Загадка ${quizState.currentIndex + 1} из ${QUIZ_LENGTH}`;

  // Обновляем точки прогресса
  quizProgressDots.innerHTML = quizState.items.map((_, i) => {
    let stateClass = "";
    if (i === quizState.currentIndex) stateClass = "is-current";
    else if (quizState.results[i] !== undefined) {
      stateClass = quizState.results[i].solved ? "is-solved" : "is-failed";
    }
    return `<span class="quiz-dot ${stateClass}"></span>`;
  }).join("");

  const icon = STATUS_ICONS[item.type] || "";
  const targetCount = item.acrostic.replace(/\s+/g, '').length;
  const isLastStep = quizState.currentIndex === QUIZ_LENGTH - 1;

  quizCardSlot.innerHTML = `
    <article class="acro-card">
      <span class="acro-card__corner-icon status--${item.type}" title="${alias("type", item.type)}">${icon}</span>

      <div class="card-quiz-panel">
        <div class="card-quiz-panel__header">
          <span>Квиз: <strong>${targetCount} букв</strong></span>
          <span class="card-quiz-counter">0 / ${targetCount}</span>
        </div>
        <div class="card-quiz-word-preview" aria-live="polite">Слово: —</div>
        <div class="card-quiz-panel__actions">
          <button class="quiz-btn quiz-btn--check" type="button">Проверить</button>
          <button class="quiz-btn quiz-btn--reset" type="button">Сбросить</button>
          <button class="quiz-btn quiz-btn--giveup" type="button">Сдаться</button>
        </div>
        <div class="card-quiz-panel__msg" role="alert"></div>
      </div>

      <header class="acro-card__header is-obscured">
        <h2 class="acro-card__word">${item.acrostic}</h2>
        <p class="acro-card__subhead">
          <strong>${item.title}</strong> — ${item.author} 
          <span class="status-desc">(${alias("type", item.type)})</span>
        </p>

        <!-- Блок статуса и кнопки перехода -->
        <div class="acro-card__outcome" id="quiz-card-outcome" hidden>
          <div class="acro-solved-banner" id="quiz-solved-banner" hidden>✓ Дело раскрыто</div>
          <div class="acro-failed-banner" id="quiz-failed-banner" hidden>¯\\_(ツ)_/¯ Не разгадано</div>
          <button class="quiz-next-inline-btn" id="quiz-next-inline-btn" type="button">
            ${isLastStep ? "Посмотреть результаты 🎉" : "Следующая загадка →"}
          </button>
        </div>
      </header>

      <div class="acro-card__text"></div>

      <div class="acro-card__meta-wrap is-obscured">
        ${buildMetaHtml(item)}
      </div>
    </article>
  `;

  const card = quizCardSlot.querySelector(".acro-card");
  const textArea = card.querySelector(".acro-card__text");
  setupQuizCardInteraction(card, item, textArea);
}

function setupQuizCardInteraction(card, item, textArea) {
  const selectedIndices = new Set();
  const correctTargetIndices = new Set();
  const charMap = new Map();

  const counterEl = card.querySelector(".card-quiz-counter");
  const wordPreviewEl = card.querySelector(".card-quiz-word-preview");
  const msgEl = card.querySelector(".card-quiz-panel__msg");
  const checkBtn = card.querySelector(".quiz-btn--check");
  const resetBtn = card.querySelector(".quiz-btn--reset");
  const giveupBtn = card.querySelector(".quiz-btn--giveup");

  const headerEl = card.querySelector(".acro-card__header");
  const metaWrapEl = card.querySelector(".acro-card__meta-wrap");
  const quizPanel = card.querySelector(".card-quiz-panel");

  const outcomeBlock = card.querySelector("#quiz-card-outcome");
  const solvedBanner = card.querySelector("#quiz-solved-banner");
  const failedBanner = card.querySelector("#quiz-failed-banner");
  const nextBtn = card.querySelector("#quiz-next-inline-btn");

  // Разбиваем текст строго inline
  const fragment = document.createDocumentFragment();
  let charIndex = 0;
  const parts = item.text.split(/(\[\[[^\]]+\]\])/g);

  parts.forEach(part => {
    if (part.startsWith("[[") && part.endsWith("]]")) {
      const letters = part.slice(2, -2);
      for (const char of letters) {
        const span = createLetterSpan(char, charIndex, true);
        correctTargetIndices.add(charIndex);
        charMap.set(charIndex, char);
        fragment.append(span);
        charIndex++;
      }
    } else {
      for (const char of part) {
        if (/\p{L}/u.test(char)) {
          const span = createLetterSpan(char, charIndex, false);
          charMap.set(charIndex, char);
          fragment.append(span);
          charIndex++;
        } else {
          fragment.append(document.createTextNode(char));
        }
      }
    }
  });

  textArea.replaceChildren(fragment);

  function createLetterSpan(char, index, isTarget) {
    const span = document.createElement("span");
    span.className = "quiz-char";
    span.textContent = char;
    span.dataset.index = String(index);
    if (isTarget) span.dataset.target = "true";

    span.addEventListener("click", () => {
      if (selectedIndices.has(index)) {
        selectedIndices.delete(index);
        span.classList.remove("is-selected", "is-wrong");
      } else {
        selectedIndices.add(index);
        span.classList.add("is-selected");
        span.classList.remove("is-wrong");
      }

      msgEl.textContent = "";
      updatePreview();
      checkAutoWin();
    });

    return span;
  }

  function updatePreview() {
    counterEl.textContent = `${selectedIndices.size} / ${correctTargetIndices.size}`;
    if (selectedIndices.size === 0) {
      wordPreviewEl.textContent = "Слово: —";
      return;
    }
    const currentWord = [...selectedIndices]
      .sort((a, b) => a - b)
      .map(i => charMap.get(i))
      .join("");
    wordPreviewEl.textContent = `Слово: ${currentWord}`;
  }

  function finishStep(solved) {
    quizState.results[quizState.currentIndex] = { solved, item };
    if (solved) quizState.score++;

    headerEl.classList.remove("is-obscured");
    metaWrapEl.classList.remove("is-obscured");
    quizPanel.remove();

    outcomeBlock.hidden = false;
    if (solved) {
      solvedBanner.hidden = false;
    } else {
      failedBanner.hidden = false;
    }

    // Обработчик кнопки перехода (защита от 6-й карточки)
    nextBtn.onclick = () => {
      if (quizState.currentIndex < QUIZ_LENGTH - 1) {
        quizState.currentIndex++;
        renderQuizStep();
        window.scrollTo({ top: quizView.offsetTop - 80, behavior: "smooth" });
      } else {
        showQuizResults();
      }
    };
  }

  function markWrongs() {
    card.querySelectorAll(".quiz-char.is-selected").forEach(span => {
      const idx = Number(span.dataset.index);
      if (!correctTargetIndices.has(idx)) {
        span.classList.add("is-wrong");
      }
    });
  }

  function checkAutoWin() {
    let correctCount = 0;
    let wrongCount = 0;

    selectedIndices.forEach(idx => {
      if (correctTargetIndices.has(idx)) correctCount++;
      else wrongCount++;
    });

    if (correctCount === correctTargetIndices.size && wrongCount === 0) {
      card.querySelectorAll(".quiz-char.is-selected").forEach(span => {
        span.classList.remove("is-selected");
        span.classList.add("is-revealed");
      });
      finishStep(true);
    } else if (correctCount === correctTargetIndices.size && wrongCount > 0) {
      msgEl.textContent = "Все нужные буквы на месте, но есть лишние!";
      msgEl.className = "card-quiz-panel__msg is-warning";
      markWrongs();
    }
  }

  checkBtn.addEventListener("click", () => {
    let correctCount = 0;
    selectedIndices.forEach(idx => {
      if (correctTargetIndices.has(idx)) correctCount++;
    });

    markWrongs();

    if (selectedIndices.size === 0) {
      msgEl.textContent = "Нажимайте на буквы в тексте, чтобы выделить скрытое слово.";
      msgEl.className = "card-quiz-panel__msg is-warning";
      return;
    }

    if (correctCount === correctTargetIndices.size && selectedIndices.size === correctTargetIndices.size) {
      card.querySelectorAll(".quiz-char.is-selected").forEach(span => {
        span.classList.remove("is-selected");
        span.classList.add("is-revealed");
      });
      finishStep(true);
    } else {
      msgEl.textContent = `Найдено ${correctCount} из ${correctTargetIndices.size} нужных букв.`;
      msgEl.className = "card-quiz-panel__msg is-warning";
    }
  });

  resetBtn.addEventListener("click", () => {
    selectedIndices.clear();
    card.querySelectorAll(".quiz-char").forEach(span => {
      span.classList.remove("is-selected", "is-wrong", "is-revealed");
    });
    msgEl.textContent = "";
    updatePreview();
  });

  giveupBtn.addEventListener("click", () => {
    card.querySelectorAll(".quiz-char").forEach(span => {
      const idx = Number(span.dataset.index);
      span.classList.remove("is-selected", "is-wrong");
      if (correctTargetIndices.has(idx)) {
        span.classList.add("is-revealed");
      }
    });

    finishStep(false);
  });
}

// ВЫВОД ИТОГОВ КВИЗА НА МЕСТЕ КАРТОЧКИ
function showQuizResults() {
  const score = quizState.score;
  let icon = "🏆";
  let title = "Квиз завершен!";
  let text = "";

  if (score === 5) {
    icon = "🏆";
    title = "У меня нет слов...";
    text = "Вы разгадали все 5 шифров! Вы гениальный сыщик.";
  } else if (score === 3 || score === 4) {
    icon = "🎉";
    title = "Отличная работа!";
    text = `Вы угадали ${score} из 5 шифров. Прекрасный результат!`;
  } else if (score === 1 || score === 2) {
    icon = "🔍";
    title = "Неплохо!";
    text = `Вы угадали ${score} из 5 шифров. Скрытые послания даются не сразу!`;
  } else {
    icon = "🧐";
    title = "Ни одного шифра...";
    text = "Вы не разгадали ни одного шифра, а кто сказал, что будет легко?.. Попробуйте еще раз!";
  }

  // Список слов с галочками и крестиками
  const summaryListHtml = quizState.results.map(res => `
    <li class="quiz-result-item ${res.solved ? 'is-win' : 'is-fail'}">
      <span class="res-icon">${res.solved ? '✓' : '✗'}</span>
      <div>
        <strong>${res.item.acrostic}</strong> — 
        <span>${res.item.title}</span> 
        <small style="color:var(--muted)">(${res.item.author})</small>
      </div>
    </li>
  `).join("");

  quizCardSlot.innerHTML = `
    <div class="quiz-result-card">
      <div class="quiz-result-card__icon">${icon}</div>
      <h2 class="quiz-result-card__title">${title}</h2>
      <p class="quiz-result-card__text">${text}</p>
      
      <ul class="quiz-result-summary">
        ${summaryListHtml}
      </ul>

      <div class="quiz-result-actions">
        <button class="museum-button" id="quiz-retry-btn" type="button">Пройти еще раз с другими акростихами</button>
        <button class="museum-button" id="quiz-to-cards-btn" type="button">К карточкам</button>
        <button class="museum-button" id="quiz-to-table-btn" type="button">К таблице акростихов</button>
      </div>
    </div>
  `;

  document.getElementById("quiz-retry-btn").onclick = () => startQuiz();
  document.getElementById("quiz-to-cards-btn").onclick = () => {
    setView("cards");
    window.scrollTo({ top: cardsContainer.offsetTop - 80, behavior: "smooth" });
  };
  document.getElementById("quiz-to-table-btn").onclick = () => setView("table");
}

/* =========================================================
   VIEW SWITCH & FILTERS
   ========================================================= */

function setView(view) {
  currentView = view;

  viewTableBtn.classList.toggle("is-active", view === "table");
  viewCardsBtn.classList.toggle("is-active", view === "cards");
  viewQuizBtn.classList.toggle("is-active", view === "quiz");

  registryView.hidden = view !== "table";
  cardsContainer.hidden = view !== "cards";
  quizView.hidden = view !== "quiz";

  // Панель фильтров и поиска не нужна в режиме квиза
  toolbarFilters.hidden = view === "quiz";

  if (view === "table") {
    renderRegistry(currentDisplayList);
  } else if (view === "cards") {
    renderCards(currentDisplayList);
  } else if (view === "quiz") {
    startQuiz();
  }
}

viewTableBtn.addEventListener("click", () => setView("table"));
viewCardsBtn.addEventListener("click", () => setView("cards"));
viewQuizBtn.addEventListener("click", () => setView("quiz"));
introQuizLink.addEventListener("click", (e) => {
  e.preventDefault();
  setView("quiz");
  quizView.scrollIntoView({ behavior: "smooth" });
});

function applyFilters() {
  currentDisplayList = exhibits.filter(item => {
    let matchesStatus = true;
    if (activeFilter === "verified") {
      matchesStatus = item.type === "verified";
    } else if (activeFilter === "unverified") {
      matchesStatus = item.type === "coincidence" || item.type === "probable";
    }

    const q = searchQuery.toLowerCase();
    const matchesSearch = !q ||
      item.acrostic.toLowerCase().includes(q) ||
      item.title.toLowerCase().includes(q) ||
      item.author.toLowerCase().includes(q);

    return matchesStatus && matchesSearch;
  });

  statusCounter.textContent = `Экспонатов: ${currentDisplayList.length} из ${exhibits.length}`;

  if (currentView === "table") renderRegistry(currentDisplayList);
  else if (currentView === "cards") renderCards(currentDisplayList);
}

function updateCounters() {
  document.getElementById("count-all").textContent = exhibits.length;
  document.getElementById("count-verified").textContent = exhibits.filter(e => e.type === "verified").length;
  document.getElementById("count-unverified").textContent = exhibits.filter(e => e.type !== "verified").length;
}

filterChips.forEach(chip => {
  chip.addEventListener("click", () => {
    filterChips.forEach(c => c.classList.remove("is-active"));
    chip.classList.add("is-active");
    activeFilter = chip.dataset.filter;
    applyFilters();
  });
});

searchInput.addEventListener("input", (e) => {
  searchQuery = e.target.value.trim();
  applyFilters();
});


/* =========================================================
   INIT
   ========================================================= */

async function init() {
  try {
    const res = await fetch("./acrostics.md");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    exhibits = parseAcrostics(await res.text());
    updateCounters();
    
    currentDisplayList = [...exhibits];
    setView("table");
  } catch (err) {
    console.error("Ошибка загрузки acrostics.md:", err);
    statusCounter.textContent = "Ошибка загрузки";
  }
}

init();
