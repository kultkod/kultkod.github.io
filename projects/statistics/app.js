/* ============================================================
   НАСТРОЙКИ
   ============================================================ */

const CONFIG = {
  seed: Math.floor(Math.random() * 2 ** 32),
  populationSize: 300,
  yourPersonId: 42,

  generationDuration: 3500,
  dataCountDuration: 1200,
  winnerDelay: 450,

  water: {
    min: 0.5,
    max: 4,

    comfortCenterStdDev: 0.22,
    comfortHalfWidthMin: 0.22,
    comfortHalfWidthMax: 0.48,

    usualOffsetStdDev: 0.38
  },

  quality: {
    min: 0,
    max: 100,
    mean: 76,
    stdDev: 10
  },

  groups: [
    {
      id: "A",
      share: 0.5,
      comfortCenter: 1.5,
      usualOffset: 0.2
    },
    {
      id: "B",
      share: 0.5,
      comfortCenter: 2.8,
      usualOffset: -0.2
    }
  ],

  sensitivity: {
    min: 3,
    max: 7,

    highProbabilityBelow: 0.12,
    highProbabilityAbove: 0.12,
    highMultiplier: 3
  },

  study: {
    minimumPeoplePerBucket: 2,
    repetitions: 1000,
    optimumTolerance: 0.1
  },

  outcomes: {
    unchangedThreshold: 2,
    significantThreshold: 10
  },

  visual: {
    maximumColorChange: 15,
    simulationNeutralThreshold: 0.1,
    simulationMaximumColorChange: 5
  },

  demoPerson: {
    baseQuality: 82,
    comfortMin: 1.5,
    comfortMax: 2.1,
    penaltyBelow: 15,
    penaltyAbove: 10
  },

  demoGraph: {
    width: 520,
    height: 220,
    left: 42,
    right: 15,
    top: 15,
    bottom: 36
  }
};

/* ============================================================
   ОБЩИЕ ФУНКЦИИ
   ============================================================ */

function createRandom(seed) {
  let current = seed >>> 0;

  return function random() {
    current = (current * 1664525 + 1013904223) >>> 0;
    return current / 4294967296;
  };
}

function randomBetween(random, min, max) {
  return min + random() * (max - min);
}

function normal(random, mean, stdDev) {
  const u1 = Math.max(random(), Number.EPSILON);
  const u2 = random();

  return mean + (
    Math.sqrt(-2 * Math.log(u1)) *
    Math.cos(2 * Math.PI * u2) *
    stdDev
  );
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function average(values) {
  if (!values.length) return null;

  return values.reduce((sum, value) => sum + value, 0) /
    values.length;
}

function roundTo(value, digits = 2) {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function formatNumber(value, digits = 1) {
  if (value === null || !Number.isFinite(value)) {
    return "—";
  }

  return new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: digits
  }).format(value);
}

function formatSigned(value, digits = 1) {
  if (value === null || !Number.isFinite(value)) {
    return "—";
  }

  const rounded = roundTo(value, digits);

  if (rounded === 0 || Object.is(rounded, -0)) {
    return "0";
  }

  return rounded > 0
    ? `+${formatNumber(rounded, digits)}`
    : formatNumber(rounded, digits);
}

function pluralPeople(count) {
  const lastTwo = count % 100;
  const last = count % 10;

  if (lastTwo >= 11 && lastTwo <= 14) return "человек";
  if (last === 1) return "человек";
  if (last >= 2 && last <= 4) return "человека";

  return "человек";
}

function shuffle(items, random) {
  const result = [...items];

  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));

    [result[i], result[j]] = [result[j], result[i]];
  }

  return result;
}

function prefersReducedMotion() {
  return window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;
}

function scrollToElement(element, behavior = "smooth") {
  element.scrollIntoView({
    behavior: prefersReducedMotion() ? "auto" : behavior,
    block: "start"
  });
}

function revealAndScroll(element) {
  element.hidden = false;

  requestAnimationFrame(() => {
    scrollToElement(element);
  });
}

function personIcon() {
  return `
    <svg viewBox="0 0 24 48" aria-hidden="true">
      <use href="#person-symbol"></use>
    </svg>
  `;
}

function statMarkup(value, label) {
  return `
    <div class="stat">
      <span class="stat__value">${value}</span>
      <span class="stat__label">${label}</span>
    </div>
  `;
}

function mixColors(from, to, amount) {
  const t = clamp(amount, 0, 1);

  const channels = from.map((value, index) => {
    return Math.round(value + (to[index] - value) * t);
  });

  return `rgb(${channels.join(", ")})`;
}

/* ============================================================
   МОДЕЛЬ
   ============================================================ */

function qualityAtWater(person, water) {
  const below = Math.max(0, person.comfortMin - water);
  const above = Math.max(0, water - person.comfortMax);

  const penalty =
    below * person.penaltyBelow +
    above * person.penaltyAbove;

  return clamp(
    person.baseQuality - penalty,
    CONFIG.quality.min,
    CONFIG.quality.max
  );
}

function chooseGroup(random) {
  const value = random();
  let cumulative = 0;

  for (const group of CONFIG.groups) {
    cumulative += group.share;

    if (value < cumulative) {
      return group;
    }
  }

  return CONFIG.groups[CONFIG.groups.length - 1];
}

function createPerson(id, random) {
  const group = chooseGroup(random);

  const comfortCenter = clamp(
    normal(
      random,
      group.comfortCenter,
      CONFIG.water.comfortCenterStdDev
    ),
    CONFIG.water.min,
    CONFIG.water.max
  );

  const halfWidth = randomBetween(
    random,
    CONFIG.water.comfortHalfWidthMin,
    CONFIG.water.comfortHalfWidthMax
  );

  const comfortMin = clamp(
    comfortCenter - halfWidth,
    CONFIG.water.min,
    CONFIG.water.max
  );

  const comfortMax = clamp(
    comfortCenter + halfWidth,
    CONFIG.water.min,
    CONFIG.water.max
  );

  const usualWater = clamp(
    comfortCenter +
      group.usualOffset +
      normal(random, 0, CONFIG.water.usualOffsetStdDev),
    CONFIG.water.min,
    CONFIG.water.max
  );

  const baseQuality = clamp(
    normal(
      random,
      CONFIG.quality.mean,
      CONFIG.quality.stdDev
    ),
    CONFIG.quality.min,
    CONFIG.quality.max
  );

  const highBelow =
    random() < CONFIG.sensitivity.highProbabilityBelow;

  const highAbove =
    random() < CONFIG.sensitivity.highProbabilityAbove;

  let penaltyBelow = randomBetween(
    random,
    CONFIG.sensitivity.min,
    CONFIG.sensitivity.max
  );

  let penaltyAbove = randomBetween(
    random,
    CONFIG.sensitivity.min,
    CONFIG.sensitivity.max
  );

  if (highBelow) {
    penaltyBelow *= CONFIG.sensitivity.highMultiplier;
  }

  if (highAbove) {
    penaltyAbove *= CONFIG.sensitivity.highMultiplier;
  }

  const person = {
    id,
    groupId: group.id,

    comfortCenter,
    comfortMin,
    comfortMax,

    usualWater,
    baseQuality,

    penaltyBelow,
    penaltyAbove
  };

  person.qualityBefore = qualityAtWater(person, usualWater);

  return person;
}

function createPopulation(random) {
  return Array.from(
    { length: CONFIG.populationSize },
    (_, index) => createPerson(index + 1, random)
  );
}

/* ============================================================
   ИССЛЕДОВАНИЕ
   ============================================================ */

/*
  Корзины включают левую границу и исключают правую.
  Последняя корзина включает максимальное значение.
*/

function makeBuckets(people, boundaries) {
  const edges = [
    CONFIG.water.min,
    ...boundaries,
    CONFIG.water.max
  ];

  return edges.slice(0, -1).map((from, index) => {
    const to = edges[index + 1];
    const isLast = index === edges.length - 2;

    const members = people
      .filter(person => {
        const aboveLower = person.usualWater >= from;

        const belowUpper = isLast
          ? person.usualWater <= to
          : person.usualWater < to;

        return aboveLower && belowUpper;
      })
      .sort((a, b) => {
        return a.usualWater - b.usualWater || a.id - b.id;
      });

    return {
      index,
      from,
      to,
      isLast,

      members,
      count: members.length,

      meanWater: average(
        members.map(person => person.usualWater)
      ),

      meanQuality: average(
        members.map(person => person.qualityBefore)
      )
    };
  });
}

function analyzeSample(sample, boundaries) {
  const buckets = makeBuckets(sample, boundaries);

  const eligible = buckets.filter(bucket => {
    return bucket.count >= CONFIG.study.minimumPeoplePerBucket;
  });

  /*
    При точном равенстве средних выбирается первая группа.
  */

  const winner = eligible.reduce((best, bucket) => {
    if (!best || bucket.meanQuality > best.meanQuality) {
      return bucket;
    }

    return best;
  }, null);

  return {
    buckets,
    winner,

    recommendation: winner
      ? roundTo(winner.meanWater, 2)
      : null
  };
}

function bucketLabel(bucket) {
  const from = formatNumber(bucket.from, 3);
  const to = formatNumber(bucket.to, 3);

  return bucket.isLast
    ? `${from}–${to} л включительно`
    : `${from}–менее ${to} л`;
}

function equalCountBoundaries(sample) {
  const values = sample
    .map(person => person.usualWater)
    .sort((a, b) => a - b);

  const candidates = [];

  for (let i = 1; i < values.length; i++) {
    if (values[i - 1] < values[i]) {
      candidates.push({
        cut: i,
        value: (values[i - 1] + values[i]) / 2
      });
    }
  }

  const targetOne = values.length / 3;
  const targetTwo = (values.length * 2) / 3;

  let best = null;
  let bestScore = Infinity;

  for (let i = 0; i < candidates.length; i++) {
    for (let j = i + 1; j < candidates.length; j++) {
      const first = candidates[i];
      const second = candidates[j];

      if (
        first.value <= CONFIG.water.min ||
        second.value >= CONFIG.water.max ||
        first.value >= second.value
      ) {
        continue;
      }

      const score =
        Math.abs(first.cut - targetOne) +
        Math.abs(second.cut - targetTwo);

      if (score < bestScore) {
        bestScore = score;
        best = [first.value, second.value];
      }
    }
  }

  if (best) return best;

  const width = CONFIG.water.max - CONFIG.water.min;

  return [
    CONFIG.water.min + width / 3,
    CONFIG.water.min + (width * 2) / 3
  ];
}

/* ============================================================
   ПОСЛЕДСТВИЯ
   ============================================================ */

const STATUS_ORDER = [
  "much-worse",
  "worse",
  "same",
  "better",
  "much-better"
];

function outcomeStatus(change) {
  const unchanged = CONFIG.outcomes.unchangedThreshold;
  const significant = CONFIG.outcomes.significantThreshold;

  if (change < -significant) return "much-worse";
  if (change < -unchanged) return "worse";
  if (change <= unchanged) return "same";
  if (change <= significant) return "better";

  return "much-better";
}

function outcomeLabel(status) {
  const labels = {
    "much-worse": "Значительно хуже",
    "worse": "Немного хуже",
    "same": "Почти без изменений",
    "better": "Немного лучше",
    "much-better": "Значительно лучше"
  };

  return labels[status];
}

function outcomeGroup(person) {
  if (person.change > CONFIG.outcomes.unchangedThreshold) {
    return "better";
  }

  if (person.change < -CONFIG.outcomes.unchangedThreshold) {
    return "worse";
  }

  return "same";
}

function calculateOutcomes(population, recommendation) {
  return population.map(person => {
    const qualityAfter = qualityAtWater(person, recommendation);
    const change = qualityAfter - person.qualityBefore;

    return {
      ...person,
      qualityAfter,
      change,
      status: outcomeStatus(change)
    };
  });
}

function summarizeOutcomes(outcomes, recommendation) {
  const counts = Object.fromEntries(
    STATUS_ORDER.map(status => [status, 0])
  );

  for (const person of outcomes) {
    counts[person.status] += 1;
  }

  return {
    counts,

    meanWaterBefore: average(
      outcomes.map(person => person.usualWater)
    ),

    meanWaterAfter: recommendation,

    meanBefore: average(
      outcomes.map(person => person.qualityBefore)
    ),

    meanAfter: average(
      outcomes.map(person => person.qualityAfter)
    ),

    meanChange: average(
      outcomes.map(person => person.change)
    )
  };
}

/* ============================================================
   ОПТИМУМ
   ============================================================ */

function optimumCandidates(people) {
  const values = new Set([
    CONFIG.water.min,
    CONFIG.water.max
  ]);

  for (const person of people) {
    values.add(person.comfortMin);
    values.add(person.comfortMax);

    if (person.penaltyBelow > 0) {
      const point =
        person.comfortMin -
        (person.baseQuality - CONFIG.quality.min) /
          person.penaltyBelow;

      if (
        point >= CONFIG.water.min &&
        point <= CONFIG.water.max
      ) {
        values.add(point);
      }
    }

    if (person.penaltyAbove > 0) {
      const point =
        person.comfortMax +
        (person.baseQuality - CONFIG.quality.min) /
          person.penaltyAbove;

      if (
        point >= CONFIG.water.min &&
        point <= CONFIG.water.max
      ) {
        values.add(point);
      }
    }
  }

  return [...values].sort((a, b) => a - b);
}

function findMeanComfortOptimum(people) {
  if (!people.length) return null;

  const candidates = optimumCandidates(people);

  let bestWater = candidates[0];
  let bestMean = -Infinity;

  for (const water of candidates) {
    let sum = 0;

    for (const person of people) {
      sum += qualityAtWater(person, water);
    }

    const mean = sum / people.length;

    if (mean > bestMean + 1e-10) {
      bestMean = mean;
      bestWater = water;
    }
  }

  return {
    water: bestWater,
    meanQuality: bestMean
  };
}

/* ============================================================
   ЭЛЕМЕНТЫ СТРАНИЦЫ
   ============================================================ */

const ui = {
  createButton: document.querySelector("#create-button"),
  meetResidentsButton: document.querySelector("#meet-residents-button"),
  generationStatus: document.querySelector("#generation-status"),

  populationSection: document.querySelector("#population-section"),
  populationScrolly: document.querySelector("#population-scrolly"),
  populationFollowup: document.querySelector("#population-followup"),
  populationVisual: document.querySelector("#population-visual"),
  populationCounter: document.querySelector("#population-counter"),
  populationSceneLabel: document.querySelector("#population-scene-label"),
  populationSceneHint: document.querySelector("#population-scene-hint"),
  populationSceneDescription: document.querySelector(
    "#population-scene-description"
  ),
  populationAxisX: document.querySelector("#population-axis-x"),
  populationAxisY: document.querySelector("#population-axis-y"),
  populationGrid: document.querySelector("#population-grid"),
  populationPeople: document.querySelector("#population-people"),
  populationTooltip: document.querySelector("#population-tooltip"),
  populationYouCallout: document.querySelector(
    "#population-you-callout"
  ),
  populationYouCalloutValue: document.querySelector(
    "#population-you-callout-value"
  ),
  populationSteps: document.querySelector("#population-steps"),
  populationMeanWater: document.querySelector("#population-mean-water"),
  populationMeanComfort: document.querySelector(
    "#population-mean-comfort"
  ),
  youIntro: document.querySelector("#you-intro"),
  studyButton: document.querySelector("#study-button"),
  adviceYes: document.querySelector("#advice-yes"),
  adviceNo: document.querySelector("#advice-no"),
  advicePrompt: document.querySelector("#advice-prompt"),
  adviceFollowup: document.querySelector("#advice-followup"),

  studySection: document.querySelector("#study-section"),
  studyVisualTitle: document.querySelector("#study-visual-title"),
  studyCaption: document.querySelector("#study-caption"),
  studySelectedCount: document.querySelector("#study-selected-count"),
  studyStage: document.querySelector("#study-stage"),
  studyPeople: document.querySelector("#study-people"),
  studyTooltip: document.querySelector("#study-tooltip"),
  studyGroupsVisual: document.querySelector("#study-groups-visual"),
  studyGroupZones: [
    document.querySelector("#study-group-zone-0"),
    document.querySelector("#study-group-zone-1"),
    document.querySelector("#study-group-zone-2")
  ],
  studyGroupLabels: [
    document.querySelector("#study-group-label-0"),
    document.querySelector("#study-group-label-1"),
    document.querySelector("#study-group-label-2")
  ],
  studyGroupStats: [
    document.querySelector("#study-group-stats-0"),
    document.querySelector("#study-group-stats-1"),
    document.querySelector("#study-group-stats-2")
  ],
  studyVisualDescription: document.querySelector(
    "#study-visual-description"
  ),
  studyPosition: document.querySelector("#study-position"),
  studySlides: document.querySelector("#study-slides"),
  studyPrev: document.querySelector("#study-prev"),
  studyNext: document.querySelector("#study-next"),
  studyNavigation: document.querySelector("#study-navigation"),
  studyNavigationHint: document.querySelector(
    "#study-navigation-hint"
  ),

  sampleSize: document.querySelector("#sample-size"),
  sampleSizeValue: document.querySelector("#sample-size-value"),
  sampleBudgetMessage: document.querySelector("#sample-budget-message"),

  groupButton: document.querySelector("#group-button"),
  bucketMethod: document.querySelector("#bucket-method"),

  calculateButton: document.querySelector("#calculate-button"),
  studyFinding: document.querySelector("#study-finding"),
  studyResultExplanation: document.querySelector(
    "#study-result-explanation"
  ),

  playBoundariesButton: document.querySelector(
    "#play-boundaries-button"
  ),
  publishDirectButton: document.querySelector(
    "#publish-direct-button"
  ),
  studyChoice: document.querySelector("#study-choice"),
  boundaryExperiment: document.querySelector("#boundary-experiment"),
  boundaryOne: document.querySelector("#boundary-one"),
  boundaryTwo: document.querySelector("#boundary-two"),
  boundaryOneValue: document.querySelector("#boundary-one-value"),
  boundaryTwoValue: document.querySelector("#boundary-two-value"),
  resetBoundariesButton: document.querySelector(
    "#reset-boundaries-button"
  ),
  boundaryStatus: document.querySelector("#boundary-status"),
  boundaryFinding: document.querySelector("#boundary-finding"),
  publicationButton: document.querySelector("#publication-button"),

  publicationSection: document.querySelector("#publication-section"),
  publicationCard: document.querySelector("#publication-card"),
  showPublicationButton: document.querySelector("#show-publication-button"),
  publicationLabel: document.querySelector("#publication-label"),
  publicationPosition: document.querySelector("#publication-position"),
  publicationDecoration: document.querySelector(
    "#publication-decoration"
  ),
  publicationSocialHeader: document.querySelector(
    "#publication-social-header"
  ),
  publicationSocialActions: document.querySelector(
    "#publication-social-actions"
  ),
  publicationTitle: document.querySelector("#publication-title"),
  publicationText: document.querySelector("#publication-text"),
  publicationNote: document.querySelector("#publication-note"),
  publicationPrev: document.querySelector("#publication-prev"),
  publicationNext: document.querySelector("#publication-next"),
  publicationNavigation: document.querySelector("#publication-navigation"),
  publicationInsight: document.querySelector("#publication-insight"),
  applyButton: document.querySelector("#apply-button"),

  resultsSection: document.querySelector("#results-section"),
  resultsVisual: document.querySelector("#results-visual"),
  resultsIntro: document.querySelector("#results-intro"),
  resultsSceneLabel: document.querySelector("#results-scene-label"),
  resultsSceneCounter: document.querySelector("#results-scene-counter"),
  resultsSceneHint: document.querySelector("#results-scene-hint"),
  resultsSceneDescription: document.querySelector(
    "#results-scene-description"
  ),
  resultsBubble: document.querySelector("#results-bubble"),
  resultsPeople: document.querySelector("#results-people"),
  resultsTooltip: document.querySelector("#results-tooltip"),
  resultsYouCallout: document.querySelector("#results-you-callout"),
  resultsYouCalloutValue: document.querySelector(
    "#results-you-callout-value"
  ),
  resultsSteps: document.querySelector("#results-steps"),

  betterYouNote: document.querySelector("#better-you-note"),
  worseYouNote: document.querySelector("#worse-you-note"),
  sameYouNote: document.querySelector("#same-you-note"),

  bestResult: document.querySelector("#best-result"),
  worstResult: document.querySelector("#worst-result"),
  highlightBestButton: document.querySelector(
    "#highlight-best-button"
  ),
  highlightWorstButton: document.querySelector(
    "#highlight-worst-button"
  ),

  resultsSummary: document.querySelector("#results-summary"),
  meanSummary: document.querySelector("#mean-summary"),
  categorySummary: document.querySelector("#category-summary"),

  simulationSection: document.querySelector("#simulation-section"),
  simulationButton: document.querySelector("#simulation-button"),
  simulationProgress: document.querySelector("#simulation-progress"),
  simulationProgressLabel: document.querySelector(
    "#simulation-progress-label"
  ),
  simulationProgressPercent: document.querySelector(
    "#simulation-progress-percent"
  ),
  simulationProgressBar: document.querySelector(
    "#simulation-progress-bar"
  ),
  simulationStatus: document.querySelector("#simulation-status"),
  simulationBoard: document.querySelector("#simulation-board"),
  simulationTiles: document.querySelector("#simulation-tiles"),
  simulationColorExplanation: document.querySelector(
    "#simulation-color-explanation"
  ),
  simulationResults: document.querySelector("#simulation-results"),
  simulationSummary: document.querySelector("#simulation-summary"),
  simulationExplanation: document.querySelector(
    "#simulation-explanation"
  ),
  revealButton: document.querySelector("#reveal-button"),

  modelSection: document.querySelector("#model-section"),
  demoWater: document.querySelector("#demo-water"),
  demoWaterValue: document.querySelector("#demo-water-value"),
  demoIcon: document.querySelector("#demo-icon"),
  demoStatus: document.querySelector("#demo-status"),
  demoStats: document.querySelector("#demo-stats"),
  demoGraph: document.querySelector("#demo-graph"),
  optimumSummary: document.querySelector("#optimum-summary"),
  optimumExplanation: document.querySelector("#optimum-explanation"),
  restartButton: document.querySelector("#restart-button")
};

/* ============================================================
   СОСТОЯНИЕ
   ============================================================ */

const STUDY_SLIDES = [
  "population",
  "sample",
  "groups",
  "results",
  "choice"
];

const state = {
  adviceChoice: null,
  population: [],
  populationById: new Map(),

  populationRandom: createRandom(CONFIG.seed),
  sampleRandom: createRandom(CONFIG.seed + 1000),

  populationMeanWater: null,
  populationMeanComfort: null,

  generationStarted: false,
  generationComplete: false,

  populationVisualNodes: new Map(),
  populationLayout: "population",

  studyVisualNodes: new Map(),
  studySlideIndex: 0,

  sample: [],
  grouped: false,
  calculated: false,
  collectingData: false,

  initialBoundaries: null,
  boundaries: null,
  analysis: null,

  dataAnimationProgress: 0,
  winnerVisible: false,

  publishedAnalysis: null,
  publicationIndex: 0,
  publicationMaxVisited: 0,

  outcomes: [],
  outcomesById: new Map(),
  outcomeSummary: null,

  bestOutcome: null,
  worstOutcome: null,

  resultsVisualNodes: new Map(),
  resultsLayout: "before",
  resultsPersonal: false,
  highlightedExtreme: null,

  populationOptimum: null,
  groupOptima: {},

  simulationComplete: false,
  simulationRunning: false,

  scrollFramePending: false
};

/* ============================================================
   ЦВЕТА И ПОЗИЦИИ
   ============================================================ */

function comfortColor(quality) {
  const intensity = clamp((quality - 50) / 50, 0, 1);

  return mixColors(
    [228, 241, 220],
    [22, 112, 71],
    intensity
  );
}

function outcomeColor(change) {
  if (Math.abs(change) <= CONFIG.outcomes.unchangedThreshold) {
    return "rgb(191, 196, 186)";
  }

  const magnitude = clamp(
    Math.abs(change) / CONFIG.visual.maximumColorChange,
    0,
    1
  );

  if (change > 0) {
    return mixColors(
      [65, 190, 90],
      [0, 120, 55],
      magnitude
    );
  }

  return mixColors(
    [240, 100, 85],
    [175, 35, 35],
    magnitude
  );
}

function gridPosition(index, total, options = {}) {
  const {
    columns = 20,
    left = 7,
    right = 93,
    top = 12,
    bottom = 88
  } = options;

  const rows = Math.ceil(total / columns);
  const row = Math.floor(index / columns);
  const column = index % columns;

  const x = columns === 1
    ? (left + right) / 2
    : left + (right - left) * column / (columns - 1);

  const y = rows === 1
    ? (top + bottom) / 2
    : top + (bottom - top) * row / (rows - 1);

  return { x, y };
}

function scatterX(water) {
  const ratio =
    (water - CONFIG.water.min) /
    (CONFIG.water.max - CONFIG.water.min);

  return 13 + ratio * 79;
}

function scatterY(quality) {
  const displayedQuality = clamp(quality, 50, 100);
  const ratio = (displayedQuality - 50) / 50;

  return 86 - ratio * 76;
}

function setVisualPosition(node, x, y, scale = 1) {
  node.style.left = `${x}%`;
  node.style.top = `${y}%`;
  node.style.setProperty("--person-scale", scale);
}

/* ============================================================
   ПОДСКАЗКИ
   ============================================================ */

function positionFloatingElement(element, stage, node) {
  if (!element || !stage || !node || element.hidden) return;

  const stageRect = stage.getBoundingClientRect();
  const nodeRect = node.getBoundingClientRect();

  const centerX =
    nodeRect.left - stageRect.left + nodeRect.width / 2;

  const nodeTop = nodeRect.top - stageRect.top;
  const nodeBottom = nodeRect.bottom - stageRect.top;

  const width = element.offsetWidth;
  const height = element.offsetHeight;
  const margin = 8;

  const left = clamp(
    centerX - width / 2,
    margin,
    Math.max(margin, stageRect.width - width - margin)
  );

  let top = nodeTop - height - 10;

  if (top < margin) {
    top = nodeBottom + 10;
  }

  top = clamp(
    top,
    margin,
    Math.max(margin, stageRect.height - height - margin)
  );

  element.style.left = `${left}px`;
  element.style.top = `${top}px`;
}

function tooltipElements(mode) {
  if (mode === "population") {
    return {
      tooltip: ui.populationTooltip,
      stage: ui.populationVisual
    };
  }

  if (mode === "study") {
    return {
      tooltip: ui.studyTooltip,
      stage: ui.studyStage
    };
  }

  return {
    tooltip: ui.resultsTooltip,
    stage: ui.resultsVisual
  };
}

function resultHasAppeared(person) {
  const layout = state.resultsLayout;
  const group = outcomeGroup(person);

  if (layout === "before") return false;
  if (layout === "better") return group === "better";

  if (layout === "worse") {
    return group === "better" || group === "worse";
  }

  return true;
}

function tooltipMarkup(person, mode) {
  const isYou = person.id === CONFIG.yourPersonId;

  const heading = isYou
    ? `Житель №${person.id} — это вы`
    : `Житель №${person.id}`;

  if (mode === "results" && resultHasAppeared(person)) {
    return `
      <strong>${heading}</strong>

      <span>
        Вода: ${formatNumber(person.usualWater, 2)}
        → ${formatNumber(
          state.publishedAnalysis.recommendation,
          2
        )} л/день
      </span>

      <span>
        Комфорт: ${formatNumber(person.qualityBefore)}
        → ${formatNumber(person.qualityAfter)}
      </span>

      <span>
        Изменение: ${formatSigned(person.change)} ·
        ${outcomeLabel(person.status)}
      </span>
    `;
  }

  return `
    <strong>${heading}</strong>

    <span>
      Обычно пьёт:
      ${formatNumber(person.usualWater, 2)} л/день
    </span>

    <span>
      Текущий комфорт:
      ${formatNumber(person.qualityBefore)} из 100
    </span>
  `;
}

function showPersonTooltip(node, person, mode) {
  const { tooltip, stage } = tooltipElements(mode);

  tooltip.innerHTML = tooltipMarkup(person, mode);
  tooltip.hidden = false;

  positionFloatingElement(tooltip, stage, node);
}

function hidePersonTooltip(mode) {
  const { tooltip } = tooltipElements(mode);
  tooltip.hidden = true;
}

function createVisualPerson(person, mode, options = {}) {
  const node = document.createElement("button");

  node.type = "button";
  node.className = "visual-person";
  node.dataset.personId = String(person.id);
  node.innerHTML = personIcon();

  const isYou = person.id === CONFIG.yourPersonId;

  node.setAttribute(
    "aria-label",
    isYou
      ? `Житель ${person.id}, это вы`
      : `Житель ${person.id}`
  );

  const tooltipId = {
    population: "population-tooltip",
    study: "study-tooltip",
    results: "results-tooltip"
  }[mode];

  node.setAttribute("aria-describedby", tooltipId);

  node.addEventListener("mouseenter", () => {
    showPersonTooltip(node, person, mode);
  });

  node.addEventListener("mouseleave", () => {
    if (document.activeElement !== node) {
      hidePersonTooltip(mode);
    }
  });

  node.addEventListener("focus", () => {
    showPersonTooltip(node, person, mode);
  });

  node.addEventListener("blur", () => {
    hidePersonTooltip(mode);
  });

  node.addEventListener("click", () => {
    showPersonTooltip(node, person, mode);
  });

  node.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      hidePersonTooltip(mode);
      node.blur();
    }
  });

  if (options.entering) {
    node.classList.add("is-entering");

    node.addEventListener(
      "animationend",
      () => {
        node.classList.remove("is-entering");
      },
      { once: true }
    );
  }

  return node;
}

function positionYouCallout(mode) {
  const isPopulation = mode === "population";

  const callout = isPopulation
    ? ui.populationYouCallout
    : ui.resultsYouCallout;

  const stage = isPopulation
    ? ui.populationVisual
    : ui.resultsVisual;

  const nodes = isPopulation
    ? state.populationVisualNodes
    : state.resultsVisualNodes;

  const node = nodes.get(CONFIG.yourPersonId);

  if (!node || callout.hidden) return;

  positionFloatingElement(callout, stage, node);
}

function scheduleYouCalloutPosition(mode) {
  requestAnimationFrame(() => {
    positionYouCallout(mode);
  });

  if (!prefersReducedMotion()) {
    window.setTimeout(() => {
      positionYouCallout(mode);
    }, 900);
  }
}

/* ============================================================
   ГЕНЕРАЦИЯ СТРАНЫ
   ============================================================ */

function renderPopulationMeans() {
  state.populationMeanWater = average(
    state.population.map(person => person.usualWater)
  );

  state.populationMeanComfort = average(
    state.population.map(person => person.qualityBefore)
  );

  ui.populationMeanWater.textContent =
    `${formatNumber(state.populationMeanWater, 2)} л`;

  ui.populationMeanComfort.textContent =
    `${formatNumber(state.populationMeanComfort, 1)}%`;
}

function renderYourIntro() {
  const person = state.populationById.get(CONFIG.yourPersonId);

  ui.youIntro.innerHTML = `
    Именно так. <strong>Счастливый житель Тиктокистана №${person.id}</strong> — это вы.</p><p>

    Обычно вы пьёте около
    <strong>${formatNumber(person.usualWater, 2)} л воды в день</strong>.

    Сейчас ваше значение комфорта —
    <strong>${formatNumber(person.qualityBefore)}%</strong>.
  `;

  ui.populationYouCalloutValue.textContent =
    `${formatNumber(person.usualWater, 2)} л/день · ` +
    `комфорт ${formatNumber(person.qualityBefore)} из 100`;
}

function addPopulationVisualPerson(person, index, entering) {
  const node = createVisualPerson(
    person,
    "population",
    { entering }
  );

  const position = gridPosition(
    index,
    state.population.length,
    {
      columns: 20,
      left: 7,
      right: 93,
      top: 10,
      bottom: 90
    }
  );

  setVisualPosition(node, position.x, position.y);
  node.style.color = comfortColor(person.qualityBefore);

  state.populationVisualNodes.set(person.id, node);
  ui.populationPeople.appendChild(node);
}

function completeGeneration() {
  state.generationComplete = true;

  ui.populationCounter.textContent =
    `${state.population.length} / ${state.population.length}`;

  ui.generationStatus.textContent =
    `Страна создана: ${state.population.length} жителей.`;

  ui.populationSceneHint.textContent =
    "Прокрутите вниз, чтобы познакомиться с жителями";

  scheduleScrollUpdate();
}

function animatePopulationGeneration() {
  const total = state.population.length;
  let rendered = 0;

  if (prefersReducedMotion()) {
    state.population.forEach((person, index) => {
      addPopulationVisualPerson(person, index, false);
    });

    completeGeneration();
    return;
  }

  const startedAt = performance.now();

  function frame(now) {
    const progress = clamp(
      (now - startedAt) / CONFIG.generationDuration,
      0,
      1
    );

    const target = Math.min(
      total,
      Math.floor(progress * total)
    );

    while (rendered < target) {
      addPopulationVisualPerson(
        state.population[rendered],
        rendered,
        true
      );

      rendered += 1;
    }

    ui.populationCounter.textContent =
      `${rendered} / ${total}`;

    ui.generationStatus.textContent =
      `Появились ${rendered} из ${total} жителей.`;

    if (progress < 1) {
      requestAnimationFrame(frame);
      return;
    }

    completeGeneration();
  }

  requestAnimationFrame(frame);
}

function revealCountry() {
  if (!ui.populationSection.hidden) return;

  ui.createButton.disabled = true;
  revealAndScroll(ui.populationSection);
}

function startPopulation() {
  if (state.generationStarted) return;

  state.generationStarted = true;
  ui.meetResidentsButton.disabled = true;

  state.population = createPopulation(state.populationRandom);
  state.populationById = new Map(
    state.population.map(person => [person.id, person])
  );

  renderPopulationMeans();
  renderYourIntro();

  ui.populationScrolly.hidden = false;
  ui.populationFollowup.hidden = false;
  ui.generationStatus.textContent = "Создаём жителей…";

  requestAnimationFrame(() => {
    scrollToElement(ui.populationScrolly, "auto");

    requestAnimationFrame(() => {
      animatePopulationGeneration();
    });
  });
}

/* ============================================================
   SCROLL-СЦЕНА НАСЕЛЕНИЯ
   ============================================================ */

function setPopulationLayout(layout) {
  if (!state.generationComplete) return;
  if (state.populationLayout === layout) return;

  state.populationLayout = layout;

  const showGraph = layout === "graph" || layout === "you";
  const showYou = layout === "you";

  ui.populationAxisX.classList.toggle("is-visible", showGraph);
  ui.populationAxisY.classList.toggle("is-visible", showGraph);
  ui.populationGrid.classList.toggle("is-visible", showGraph);

  ui.populationYouCallout.hidden = !showYou;

  hidePersonTooltip("population");

  state.population.forEach((person, index) => {
    const node = state.populationVisualNodes.get(person.id);
    if (!node) return;

    const isYou = person.id === CONFIG.yourPersonId;

    node.classList.toggle("is-you", showYou && isYou);
    node.classList.toggle("is-highlighted", showYou && isYou);
    node.classList.toggle("is-dimmed", showYou && !isYou);

    if (!showGraph) {
      const position = gridPosition(
        index,
        state.population.length,
        {
          columns: 20,
          left: 7,
          right: 93,
          top: 10,
          bottom: 90
        }
      );

      setVisualPosition(node, position.x, position.y);
      return;
    }

    setVisualPosition(
      node,
      scatterX(person.usualWater),
      scatterY(person.qualityBefore)
    );
  });

  const text = {
    population: {
      label: "Жители страны",
      hint: "Наведите на человечка или выберите его, чтобы узнать подробности",
      description:
        "Насыщенность зелёного показывает текущий комфорт."
    },

    graph: {
      label: "Потребление воды и комфорт: результаты наблюдения",
      hint: "",
      description: ""
    },

    you: {
      label: "Ваш персонаж",
      hint: "Фигурка в рамке — это вы",
      description: ""
    }
  };

  const current = text[layout] || text.population;

  ui.populationSceneLabel.textContent = current.label;
  ui.populationSceneHint.textContent = current.hint;
  ui.populationSceneDescription.textContent = current.description;

  if (showYou) {
    scheduleYouCalloutPosition("population");
  }
}

function activeScrollStep(container, attribute) {
  const steps = [...container.querySelectorAll(`[${attribute}]`)]
    .filter(step => !step.hidden);
  if (!steps.length) return null;

  const activationLine = window.innerWidth <= 700
    ? window.innerHeight * 0.82
    : window.innerHeight * 0.5;

  let active = steps[0];

  for (const step of steps) {
    if (step.getBoundingClientRect().top <= activationLine) {
      active = step;
    } else {
      break;
    }
  }

  return active;
}

function updatePopulationScroll() {
  if (
    ui.populationSection.hidden ||
    !state.generationComplete
  ) {
    return;
  }

  const step = activeScrollStep(
    ui.populationSteps,
    "data-population-step"
  );

  if (!step) return;

  setPopulationLayout(step.dataset.populationStep);
}

/* ============================================================
   СЦЕНА ИССЛЕДОВАНИЯ
   ============================================================ */

function createStudyVisual() {
  ui.studyPeople.innerHTML = "";
  state.studyVisualNodes.clear();

  const fragment = document.createDocumentFragment();

  state.population.forEach((person, index) => {
    const node = createVisualPerson(person, "study");

    const position = gridPosition(
      index,
      state.population.length,
      {
        columns: 20,
        left: 7,
        right: 93,
        top: 9,
        bottom: 89
      }
    );

    setVisualPosition(node, position.x, position.y);
    node.style.color = comfortColor(person.qualityBefore);

    state.studyVisualNodes.set(person.id, node);
    fragment.appendChild(node);
  });

  ui.studyPeople.appendChild(fragment);
}

function currentSampleSize() {
  return clamp(
    Number(ui.sampleSize.value),
    1,
    state.population.length
  );
}

/*
  Каждый input ползунка создаёт новую случайную выборку.
  После перехода дальше выбранная в этот момент выборка
  сохраняется для исследования.
*/

function updateSamplePreview() {
  if (state.grouped) return;

  const size = currentSampleSize();

  state.sample = shuffle(
    state.population,
    state.sampleRandom
  ).slice(0, size);

  ui.sampleSizeValue.textContent =
    `${size} ${pluralPeople(size)}`;

  ui.sampleBudgetMessage.hidden =
    size !== Number(ui.sampleSize.max);

  renderStudyScene();
}

function startStudy() {
  if (!state.generationComplete || !ui.studySection.hidden) {
    return;
  }

  ui.studyButton.disabled = true;

  state.studySlideIndex = 0;

  createStudyVisual();
  updateSamplePreview();
  renderStudyCarousel();

  revealAndScroll(ui.studySection);
}

function samplePositionMap() {
  const sorted = [...state.sample].sort((a, b) => a.id - b.id);
  const map = new Map();

  const columns = Math.min(
    15,
    Math.max(1, Math.ceil(Math.sqrt(sorted.length * 1.5)))
  );

  sorted.forEach((person, index) => {
    map.set(
      person.id,
      gridPosition(index, sorted.length, {
        columns,
        left: 10,
        right: 90,
        top: 12,
        bottom: 82
      })
    );
  });

  return map;
}

function bucketPositionMap() {
  const map = new Map();

  if (!state.analysis) return map;

  state.analysis.buckets.forEach((bucket, bucketIndex) => {
    const count = bucket.members.length;

    const columns = Math.min(
      8,
      Math.max(1, Math.ceil(Math.sqrt(count * 0.9)))
    );

    /*
      Фигурки занимают верхнюю часть группы.
      Нижняя часть отведена под средние значения.
    */

    const zoneLeft = 4 + bucketIndex * 31;
    const zoneRight = zoneLeft + 27;

    bucket.members.forEach((person, index) => {
      map.set(
        person.id,
        gridPosition(index, count, {
          columns,
          left: zoneLeft + 3,
          right: zoneRight - 3,
          top: window.innerWidth <= 700 ? 6 : 9,
          bottom: window.innerWidth <= 700 ? 48 : 64
        })
      );
    });
  });

  return map;
}

function groupStatsMarkup(bucket, progress, winnerVisible) {
  if (!state.calculated && !state.collectingData) {
    return "";
  }

  const water = bucket.meanWater === null
    ? "—"
    : formatNumber(bucket.meanWater * progress, 2);

  const quality = bucket.meanQuality === null
    ? "—"
    : formatNumber(bucket.meanQuality * progress, 1);

  const isWinner =
    winnerVisible &&
    state.analysis.winner &&
    state.analysis.winner.index === bucket.index;

  const eligibility =
    bucket.count < CONFIG.study.minimumPeoplePerBucket
      ? `<span class="study-group-stats__note">
           Недостаточно участников
         </span>`
      : "";

  return `
    <span class="study-group-stats__count">
      ${bucket.count} ${pluralPeople(bucket.count)}
    </span>

    <span>
      Вода: <strong>${water}</strong> л/день
    </span>

    <span>
      Комфорт: <strong>${quality}</strong> / 100
    </span>

    ${eligibility}

    ${
      isWinner
        ? `<span class="study-group-stats__winner">
             🏅 Самый высокий средний комфорт
           </span>`
        : ""
    }
  `;
}

function renderStudyGroupStats() {
  if (!state.analysis) return;

  state.analysis.buckets.forEach((bucket, index) => {
    ui.studyGroupStats[index].innerHTML = groupStatsMarkup(
      bucket,
      state.dataAnimationProgress,
      state.winnerVisible
    );

    const isWinner =
      state.winnerVisible &&
      state.analysis.winner &&
      state.analysis.winner.index === index;

    ui.studyGroupZones[index].classList.toggle(
      "is-winner",
      Boolean(isWinner)
    );
  });
}

function renderStudyScene() {
  if (!state.studyVisualNodes.size) return;

  const slide = STUDY_SLIDES[state.studySlideIndex];

  const isPopulation = slide === "population";

  const showGroups =
    state.grouped &&
    (
      slide === "results" ||
      slide === "choice"
    );

  const selectedIds = new Set(
    state.sample.map(person => person.id)
  );

  const samplePositions = samplePositionMap();

  const bucketPositions = showGroups
    ? bucketPositionMap()
    : new Map();

  ui.studyGroupsVisual.hidden = !showGroups;

  if (showGroups && state.analysis) {
    state.analysis.buckets.forEach((bucket, index) => {
      ui.studyGroupLabels[index].textContent =
        bucketLabel(bucket);
    });

    renderStudyGroupStats();
  }

  state.population.forEach((person, index) => {
    const node = state.studyVisualNodes.get(person.id);
    if (!node) return;

    const selected = selectedIds.has(person.id);
    const visible = isPopulation || selected;

    node.style.opacity = visible ? "1" : "0";
    node.style.pointerEvents = visible ? "auto" : "none";
    node.tabIndex = visible ? 0 : -1;

    node.classList.remove(
      "is-you",
      "is-dimmed",
      "is-highlighted"
    );

    if (isPopulation) {
      const position = gridPosition(
        index,
        state.population.length,
        {
          columns: 20,
          left: 7,
          right: 93,
          top: 9,
          bottom: 89
        }
      );

      setVisualPosition(node, position.x, position.y);
      return;
    }

    if (!selected) return;

    const position = showGroups
      ? bucketPositions.get(person.id)
      : samplePositions.get(person.id);

    if (position) {
      setVisualPosition(node, position.x, position.y);
    }
  });

  if (isPopulation) {
    ui.studyVisualTitle.textContent = "Вся страна";

    ui.studyCaption.textContent =
      "Запутавшиеся тиктокистанцы.";

    ui.studySelectedCount.textContent =
      `${state.population.length} жителей`;

    ui.studyVisualDescription.textContent =
      "";

    return;
  }

  if (!showGroups) {
    ui.studyVisualTitle.textContent = "Участники исследования";

    ui.studyCaption.textContent = state.grouped
      ? "Это выборка, с которой проводится исследование."
      : "При каждом изменении размера состав выборки меняется.";

    ui.studySelectedCount.textContent =
      `Выбрано: ${state.sample.length}`;

    ui.studyVisualDescription.textContent =
      "Перед вами жители, которые попадут в исследование.";

    return;
  }

  ui.studyVisualTitle.textContent = "Участники по группам";

  ui.studyCaption.textContent = state.calculated
    ? "Сравниваем средний комфорт в группах."
    : "Участники разделены по привычному потреблению воды.";

  ui.studySelectedCount.textContent =
    `Участников: ${state.sample.length}`;

  ui.studyVisualDescription.textContent =
    "Участники разбиты на группы с разным потреблением воды";
}

/* ============================================================
   КАРУСЕЛЬ ИССЛЕДОВАНИЯ
   ============================================================ */

function canMoveToNextStudySlide() {
  const slide = STUDY_SLIDES[state.studySlideIndex];

  if (state.collectingData) return false;

  if (slide === "groups") return state.grouped;
  if (slide === "results") return state.calculated;

  return slide !== "choice";
}

function studyNavigationMessage() {
  const slide = STUDY_SLIDES[state.studySlideIndex];

  if (state.collectingData) {
    return "Собираем данные и сравниваем группы…";
  }

  if (slide === "groups" && !state.grouped) {
    return "Разбейте участников на группы.";
  }

  if (slide === "results" && !state.calculated) {
    return "Сначала соберите данные.";
  }

  return "";
}

function renderStudyCarousel() {
  const activeName = STUDY_SLIDES[state.studySlideIndex];
  ui.studyNavigation.hidden = activeName === "choice";


  const slides = [
    ...ui.studySlides.querySelectorAll("[data-study-slide]")
  ];

  slides.forEach(slide => {
    slide.hidden = slide.dataset.studySlide !== activeName;
  });

  ui.studyPosition.textContent =
    `${state.studySlideIndex + 1} / ${STUDY_SLIDES.length}`;

  ui.studyPrev.disabled =
    state.studySlideIndex === 0 ||
    state.collectingData ||
    Boolean(state.publishedAnalysis);

  const showGroupButton =
    activeName === "groups" && !state.grouped;

  const showCalculateButton =
    activeName === "results" && !state.calculated;

  ui.groupButton.hidden = !showGroupButton;
  ui.calculateButton.hidden = !showCalculateButton;
  ui.studyNext.hidden = showGroupButton || showCalculateButton;

  ui.studyNext.disabled = !canMoveToNextStudySlide();
  ui.studyNavigationHint.textContent =
    studyNavigationMessage();

  /*
    Когда группы уже созданы, возвращаться к ползунку можно
    для просмотра, но изменять выборку нельзя: иначе результаты
    перестанут соответствовать участникам.
  */

  ui.sampleSize.disabled =
    state.grouped || Boolean(state.publishedAnalysis);

  hidePersonTooltip("study");
  renderStudyScene();
}

function moveStudySlide(direction) {
  const next = state.studySlideIndex + direction;

  if (next < 0 || next >= STUDY_SLIDES.length) return;
  if (direction > 0 && !canMoveToNextStudySlide()) return;

  state.studySlideIndex = next;
  renderStudyCarousel();
}

function groupSample() {
  if (state.grouped || !state.sample.length) return;

  state.grouped = true;

  state.initialBoundaries = equalCountBoundaries(state.sample);
  state.boundaries = [...state.initialBoundaries];

  state.analysis = analyzeSample(
    state.sample,
    state.boundaries
  );

  ui.groupButton.disabled = true;

  ui.bucketMethod.textContent =
    "Первоначальное разделение: примерно равное число " +
    "участников в каждой группе.";

  updateBoundaryInputs();

  /*
    Сразу переходим к экрану сбора данных.
  */

  state.studySlideIndex = STUDY_SLIDES.indexOf("results");
  renderStudyCarousel();
}

function comparisonWithPopulation(recommendation) {
  const difference = recommendation - state.populationMeanWater;
  const displayedDifference = roundTo(difference, 2);

  if (displayedDifference === 0) {
    return (
      "После округления это совпадает со средним потреблением " +
      "воды в стране."
    );
  }

  const direction = displayedDifference > 0 ? "больше" : "меньше";

  return (
    `Кстати, это на ${formatNumber(Math.abs(displayedDifference), 2)} л ` +
    `${direction}, чем в среднем в стране ` +
    `(${formatNumber(state.populationMeanWater, 2)} л в день).`
  );
}

function findingMarkup(analysis) {
  if (!analysis || !analysis.winner) {
    return (
      "Ни в одной группе нет хотя бы " +
      `${CONFIG.study.minimumPeoplePerBucket} участников. ` +
      "Измените границы групп."
    );
  }

  const winner = analysis.winner;

  return `
    Самый высокий средний комфорт —
    <strong>${formatNumber(winner.meanQuality)}%</strong> —
    оказался у группы, участники которой обычно пили
    <strong>${bucketLabel(winner)}</strong>.

    В группе было
    ${winner.count} ${pluralPeople(winner.count)}.

    </p><p>

    Среднее потребление воды в этой группе —
    <strong>${formatNumber(analysis.recommendation, 2)} л в день</strong>.
    ${comparisonWithPopulation(analysis.recommendation)}
    <br><br>

    <strong>Отсюда начинает свой путь то самое «Золотое число».</strong> Правда, пока что это всего лишь средний результат 
    потребления воды в одной из сформированных групп. Так получилось, что именно в этой группе средний 
    уровень комфорта оказался выше, чем в других.
  `;
}

function renderStudyFinding() {
  if (!state.analysis) return;

  const markup = findingMarkup(state.analysis);

  ui.studyFinding.innerHTML = markup;
  ui.boundaryFinding.innerHTML = markup;

  const hasWinner = Boolean(state.analysis.winner);

  ui.publicationButton.disabled = !hasWinner;
  ui.publishDirectButton.disabled = !hasWinner;

  ui.boundaryStatus.textContent = hasWinner
    ? `Сейчас побеждает диапазон ${bucketLabel(
        state.analysis.winner
      )}.`
    : "Пока невозможно получить результат для публикации.";
}

function recalculateStudy() {
  if (!state.boundaries) return;

  state.analysis = analyzeSample(
    state.sample,
    state.boundaries
  );

  if (state.calculated) {
    state.dataAnimationProgress = 1;
    state.winnerVisible = true;
    renderStudyFinding();
  }

  renderStudyScene();
}

function conductStudy() {
  if (
    !state.grouped ||
    state.calculated ||
    state.collectingData
  ) {
    return;
  }

  state.collectingData = true;
  state.dataAnimationProgress = 0;
  state.winnerVisible = false;

  ui.calculateButton.disabled = true;
  ui.studyFinding.hidden = true;
  ui.studyResultExplanation.hidden = true;

  renderStudyCarousel();
  renderStudyGroupStats();

  const duration = prefersReducedMotion()
    ? 0
    : CONFIG.dataCountDuration;

  const startedAt = performance.now();

  function frame(now) {
    const progress = duration === 0
      ? 1
      : clamp((now - startedAt) / duration, 0, 1);

    state.dataAnimationProgress = progress;
    renderStudyGroupStats();

    if (progress < 1) {
      requestAnimationFrame(frame);
      return;
    }

    const delay = prefersReducedMotion()
      ? 0
      : CONFIG.winnerDelay;

    window.setTimeout(() => {
      state.collectingData = false;
      state.calculated = true;
      state.winnerVisible = true;

      ui.studyFinding.hidden = false;
      ui.studyResultExplanation.hidden = false;

      renderStudyFinding();
      renderStudyCarousel();
    }, delay);
  }

  requestAnimationFrame(frame);
}

/* ============================================================
   ГРАНИЦЫ ГРУПП
   ============================================================ */

function updateBoundaryInputs() {
  if (!state.boundaries) return;

  const [first, second] = state.boundaries;
  const gap = 0.000001;

  ui.boundaryOne.min = CONFIG.water.min;
  ui.boundaryOne.max = second - gap;
  ui.boundaryOne.step = "any";
  ui.boundaryOne.value = first;

  ui.boundaryTwo.min = first + gap;
  ui.boundaryTwo.max = CONFIG.water.max;
  ui.boundaryTwo.step = "any";
  ui.boundaryTwo.value = second;

  ui.boundaryOneValue.textContent =
    `${formatNumber(first, 3)} л`;

  ui.boundaryTwoValue.textContent =
    `${formatNumber(second, 3)} л`;

  ui.boundaryOne.setAttribute(
    "aria-valuetext",
    `${formatNumber(first, 3)} литра`
  );

  ui.boundaryTwo.setAttribute(
    "aria-valuetext",
    `${formatNumber(second, 3)} литра`
  );
}

function setBoundary(index, value) {
  if (
    !state.calculated ||
    state.publishedAnalysis ||
    !Number.isFinite(value)
  ) {
    return;
  }

  const gap = 0.000001;

  if (index === 0) {
    state.boundaries[0] = clamp(
      value,
      CONFIG.water.min,
      state.boundaries[1] - gap
    );
  } else {
    state.boundaries[1] = clamp(
      value,
      state.boundaries[0] + gap,
      CONFIG.water.max
    );
  }

  ui.bucketMethod.textContent =
    "Границы изменены вручную; число участников " +
    "в группах может различаться.";

  updateBoundaryInputs();
  recalculateStudy();
}

function resetBoundaries() {
  if (state.publishedAnalysis || !state.initialBoundaries) return;

  state.boundaries = [...state.initialBoundaries];

  ui.bucketMethod.textContent =
    "Восстановлено первоначальное разделение: примерно " +
    "равное число участников в группах.";

  updateBoundaryInputs();
  recalculateStudy();
}

function openBoundaryExperiment() {
  if (!state.calculated || state.publishedAnalysis) return;

  ui.studyChoice.hidden = true;
  ui.boundaryExperiment.hidden = false;

  updateBoundaryInputs();
  renderStudyFinding();
  renderStudyScene();

  requestAnimationFrame(() => {
    ui.boundaryOne.focus({ preventScroll: true });
  });
}

/* ============================================================
   ПУБЛИКАЦИЯ
   ============================================================ */

function publicationStages() {
  const published = state.publishedAnalysis;
  const winner = published.winner;

  const range = bucketLabel(winner);
  const mean = formatNumber(winner.meanQuality);
  const amount = formatNumber(published.recommendation, 2);

  const comparison = comparisonWithPopulation(
    published.recommendation
  );

  return [
    {
      className: "publication--research",
      label: "01 / Исследовательская статья",
      decoration: "",

      title:
        "Потребление воды и комфорт: результаты наблюдения",

      text:
        `В выборке из ${published.sampleSize} человек ` +
        `в диапазоне ${range} средний комфорт составил ${mean}. ` +
        `Это наибольшее значение среди групп, в которых ` +
        `было достаточно участников. ` +
        `В выбранной группе было ${winner.count} ${pluralPeople(winner.count)}.` +
        ` Исследование не проверяло последствия изменения привычки.`
        ,

      note:
        `Учёные честно рассказывают о результатах своего исследования.`
    },

    {
      className: "publication--science",
      label: "02 / Научпоп",
      decoration: "✳",

      title:
        "Вода и комфорт: связь есть!",

      text:
        `В недавнем научном исследовании было выявлено, что люди из группы, пьющей в среднем ${amount} л в день, ` +
        `уровень комфорта выше, чем в каких-либо других группах. ` +
        `${comparison} Заставляет задуматься.`,

      note:
        "Здесь ещё нет полной неправды, но для усиления впечатления опущены одни детали и усилены другие."
    },

    {
      className: "publication--magazine",
      label: "03 / Популярный журнал",
      decoration: "✦",
      title:
        `Золотое число найдено: ${amount} л воды в день и всё будет прекрасно!`,
      text:
        `${
          roundTo(published.recommendation - state.populationMeanWater, 2) > 0
            ? "Оказывается, пить надо больше!"
            : roundTo(published.recommendation - state.populationMeanWater, 2) < 0
              ? "Оказывается, пить надо меньше!"
              : "Похоже, в среднем мы пьём ровно столько, сколько нужно, просто всем нужно перейти на Золотое число!"
        } ` +
        "Новое исследование подсказывает простой способ " +
        "почувствовать себя лучше.",
      note:
        "Связь с исследованием потеряна. Одно из измерений исследования вырвано из оригинального контекста и помещено в новый. Обещания, данные журналом, не имеют ничего общего с реальностью."
    },
    
    {
      className: "publication--social",
      label: "04 / Социальные сети",
      decoration: "",

      title:
        "Наконец-то простой ответ! 💚",

      text:
        `Проблема питья воды решена! Нужно всего лишь каждый день выпивать ${amount} литров! ` +
        `💪💧💧💧`,

      note:
        `Если вы хотите сделать успешный пост в соцсетях, там должно быть: золотое число + сильная эмоция. Ссылка на исследование или информация об ограничениях туда не поместится.`
    }
  ];
}

function renderPublication() {
  const stages = publicationStages();
  const stage = stages[state.publicationIndex];

  ui.publicationCard.className =
    `publication ${stage.className}`;

  ui.publicationLabel.textContent = stage.label;

  ui.publicationPosition.textContent =
    `${state.publicationIndex + 1} / ${stages.length}`;

  ui.publicationDecoration.textContent = stage.decoration;
  ui.publicationTitle.textContent = stage.title;

  if (stage.className === "publication--social") {
    const amount = formatNumber(
      state.publishedAnalysis.recommendation,
      2
    );

    const tweets = [
      {
        name: "Популярный блогер",
        handle: "@tiktokistan95",
        text:
          `Проблема питья воды решена! Нужно всего лишь каждый день выпивать ${amount} л! ` +
          `💪💧💧💧`
      },
      {
        name: "Марина",
        handle: "@marina_daily",
        text:
          `Начала пить ${amount} л по новому совету. ` +
          `Никогда не чувствовала себя так хорошо!`
      },
      {
        name: "Жизнь в балансе",
        handle: "@balance_today",
        text:
          `Золотое число — ${amount} литров. ` +
          `Наконец-то всё просто, спасибо нашим учёным! 👨‍🔬💚`
      }
    ];

    ui.publicationText.replaceChildren();

    tweets.forEach((tweet, index) => {
      const card = document.createElement("article");
      card.className = "tweet-card";

      const header = document.createElement("div");
      header.className = "tweet-card__header";

      const avatar = document.createElement(index === 0 ? "img" : "span");
      avatar.className = "tweet-card__avatar";

      if (index === 0) {
        avatar.src = "gigachad.jpg";
        avatar.alt = "";
      } else {
        avatar.setAttribute("aria-hidden", "true");
        avatar.textContent = "✳";
      }


      const account = document.createElement("div");
      account.className = "tweet-card__account";

      const name = document.createElement("strong");
      name.textContent = tweet.name;

      const handle = document.createElement("span");
      handle.textContent = `${tweet.handle} · сейчас`;

      const text = document.createElement("p");
      text.className = "tweet-card__text";
      text.textContent = tweet.text;

      const actions = document.createElement("div");
      actions.className = "tweet-card__actions";
      actions.setAttribute("aria-hidden", "true");
      actions.textContent = "♡        ↻        ◌        ↗";

      account.append(name, handle);
      header.append(avatar, account);
      card.append(header, text, actions);
      ui.publicationText.appendChild(card);
    });
  } else {
    ui.publicationText.textContent = stage.text;
  }


  ui.publicationNote.textContent = stage.note;

  const isSocial = stage.className === "publication--social";
  ui.publicationNavigation.hidden =
    ui.publicationCard.hidden || isSocial;
  // У каждого твита теперь собственные шапка и значки.
  ui.publicationSocialHeader.hidden = true;
  ui.publicationSocialActions.hidden = true;

  ui.publicationPrev.disabled = state.publicationIndex === 0;

  ui.publicationNext.disabled =
    state.publicationIndex === stages.length - 1;

  const reachedEnd =
    state.publicationMaxVisited >= stages.length - 1;

  ui.applyButton.hidden = !reachedEnd;
}

function publishStudy() {
  if (
    !state.calculated ||
    !state.analysis?.winner ||
    state.publishedAnalysis
  ) {
    return;
  }

  const winner = state.analysis.winner;

  state.publishedAnalysis = {
    boundaries: [...state.boundaries],
    sampleSize: state.sample.length,
    recommendation: state.analysis.recommendation,

    winner: {
      index: winner.index,
      from: winner.from,
      to: winner.to,
      isLast: winner.isLast,
      count: winner.count,
      meanWater: winner.meanWater,
      meanQuality: winner.meanQuality
    }
  };

  ui.boundaryOne.disabled = true;
  ui.boundaryTwo.disabled = true;
  ui.resetBoundariesButton.disabled = true;
  ui.publicationButton.disabled = true;
  ui.publishDirectButton.disabled = true;
  ui.playBoundariesButton.disabled = true;
  ui.studyPrev.disabled = true;
  ui.studyNext.disabled = true;

  ui.boundaryStatus.textContent =
    "Результат и границы зафиксированы для публикации.";

  state.publicationIndex = 0;
  state.publicationMaxVisited = 0;

  renderPublication();
  revealAndScroll(ui.publicationSection);
}

/* ============================================================
   РЕЗУЛЬТАТЫ: ТЕКСТ
   ============================================================ */

function resultPersonMarkup(person) {
  const isYou = person.id === CONFIG.yourPersonId;
  const rec = state.publishedAnalysis.recommendation;
  const waterDiff = rec - person.usualWater;
  const comfortClass = person.change > CONFIG.outcomes.unchangedThreshold
    ? "metric--better"
    : person.change < -CONFIG.outcomes.unchangedThreshold
      ? "metric--worse"
      : "metric--same";

  return `
    <div class="result-person-card">
      <div class="result-person-card__header">
        <strong>Житель №${person.id}${isYou ? " — это вы" : ""}</strong>
        <span class="result-person-card__status ${comfortClass}">
          ${outcomeLabel(person.status)}
        </span>
      </div>

      <div class="metric-pair-grid">
        <div class="metric-pair">
          <span class="metric-pair__label">Вода</span>
          <div class="metric-pair__values">
            <span>${formatNumber(person.usualWater, 2)} л</span>
            <span class="metric-pair__arrow" aria-hidden="true">→</span>
            <strong>${formatNumber(rec, 2)} л</strong>
            <span class="metric-pair__badge">${formatSigned(waterDiff, 2)} л</span>
          </div>
        </div>

        <div class="metric-pair ${comfortClass}">
          <span class="metric-pair__label">Комфорт</span>
          <div class="metric-pair__values">
            <span>${formatNumber(person.qualityBefore)}</span>
            <span class="metric-pair__arrow" aria-hidden="true">→</span>
            <strong>${formatNumber(person.qualityAfter)}</strong>
            <span class="metric-pair__badge">${formatSigned(person.change)}</span>
          </div>
        </div>
      </div>
    </div>
  `;
}
function renderOutcomeStories() {
  const yourPerson = state.outcomesById.get(CONFIG.yourPersonId);
  const yourGroup = outcomeGroup(yourPerson);

  // Оставляем личный шаг только у той группы, в которой вы оказались.
  ui.resultsSteps
    .querySelectorAll('[data-results-personal="true"]')
    .forEach(step => {
      step.hidden = step.dataset.resultsStep !== yourGroup;
    });

  ui.betterYouNote.hidden = yourGroup !== "better";


  ui.worseYouNote.hidden = yourGroup !== "worse";
  ui.sameYouNote.hidden = yourGroup !== "same";

  const personalMarkup = resultPersonMarkup(yourPerson);
  const followedAdvice = state.adviceChoice === "yes";

  if (yourGroup === "better") {
    const choiceMessage = followedAdvice
      ? "Хорошо, что вы решили следовать совету: в этом сценарии вам стало бы лучше."
      : "Вы решили не следовать совету, хотя в этом сценарии вам стало бы лучше.";

    ui.betterYouNote.innerHTML = `
      <strong>Вы тоже в этой группе: вам стало бы лучше.</strong>
      ${personalMarkup}
      <p>${choiceMessage}</p>
    `;
  } else if (yourGroup === "worse") {
    const choiceMessage = followedAdvice
      ? "Жаль, что вы решили следовать совету: в этом сценарии вам стало бы хуже."
      : "Хорошо, что вы решили не следовать совету: в этом сценарии вам стало бы хуже.";

    ui.worseYouNote.innerHTML = `
      <strong>Вы тоже в этой группе: вам стало бы хуже.</strong>
      ${personalMarkup}
      <p>${choiceMessage}</p>
    `;
  } else {
    ui.sameYouNote.innerHTML = `
      <strong>Вы тоже в этой группе: существенных изменений нет.</strong>
      ${personalMarkup}
      <p>
        В этом сценарии следование совету почти не повлияло бы
        на ваше состояние. Можно сказать, вам повезло.
      </p>
    `;
  }

  state.bestOutcome = state.outcomes.reduce((best, person) => {
    return person.change > best.change ? person : best;
  });

  state.worstOutcome = state.outcomes.reduce((worst, person) => {
    return person.change < worst.change ? person : worst;
  });

  if (state.bestOutcome.change > 0) {
    ui.bestResult.innerHTML = `
      <h4>Самое большое улучшение</h4>
      ${resultPersonMarkup(state.bestOutcome)}
      <p class="caption">
        
      </p>
    `;

    ui.highlightBestButton.hidden = false;
  } else {
    ui.bestResult.innerHTML = `
      <p>
        В этом сценарии ни у одного жителя комфорт не вырос.
      </p>
    `;

    ui.highlightBestButton.hidden = true;
  }

  if (state.worstOutcome.change < 0) {
    ui.worstResult.innerHTML = `
      <h4>Самое большое ухудшение</h4>
      ${resultPersonMarkup(state.worstOutcome)}
      <p class="caption">
      </p>
    `;

    ui.highlightWorstButton.hidden = false;
  } else {
    ui.worstResult.innerHTML = `
      <p>
        В этом сценарии ни у одного жителя комфорт не снизился.
      </p>
    `;

    ui.highlightWorstButton.hidden = true;
  }

  ui.resultsYouCalloutValue.textContent =
    `Комфорт ${formatNumber(yourPerson.qualityBefore)} → ` +
    `${formatNumber(yourPerson.qualityAfter)} ` +
    `(${formatSigned(yourPerson.change)})`;
}

function renderOutcomeSummary() {
  const summary = state.outcomeSummary;
  const counts = summary.counts;
  const waterDiff = summary.meanWaterAfter - summary.meanWaterBefore;
  const comfortClass = summary.meanChange > 0.1
    ? "metric--better"
    : summary.meanChange < -0.1
      ? "metric--worse"
      : "metric--same";

  ui.meanSummary.innerHTML = `
    <div class="metric-card">
      <span class="metric-card__label">Среднее потребление воды</span>
      <div class="metric-card__body">
        <div class="metric-card__step">
          <span class="metric-card__sub">До совета</span>
          <strong class="metric-card__val">${formatNumber(summary.meanWaterBefore, 2)} л</strong>
        </div>
        <span class="metric-card__arrow" aria-hidden="true">→</span>
        <div class="metric-card__step">
          <span class="metric-card__sub">После совета</span>
          <strong class="metric-card__val">${formatNumber(summary.meanWaterAfter, 2)} л</strong>
        </div>
        <span class="metric-card__badge">${formatSigned(waterDiff, 2)} л/день</span>
      </div>
    </div>

    <div class="metric-card ${comfortClass}">
      <span class="metric-card__label">Средний комфорт в стране</span>
      <div class="metric-card__body">
        <div class="metric-card__step">
          <span class="metric-card__sub">До совета</span>
          <strong class="metric-card__val">${formatNumber(summary.meanBefore, 2)}</strong>
        </div>
        <span class="metric-card__arrow" aria-hidden="true">→</span>
        <div class="metric-card__step">
          <span class="metric-card__sub">После совета</span>
          <strong class="metric-card__val">${formatNumber(summary.meanAfter, 2)}</strong>
        </div>
        <span class="metric-card__badge">${formatSigned(summary.meanChange, 2)}%</span>
      </div>
    </div>
  `;
  
  ui.categorySummary.innerHTML = [
    statMarkup(
      counts["much-worse"],
      "значительно хуже: комфорт снизился больше, чем на 10%"
    ),

    statMarkup(
      counts["worse"],
      "немного хуже: снижение комфорта на 2—10%"
    ),

    statMarkup(
      counts["same"],
      "почти без изменений: колебания комфорта от −2% до +2%"
    ),

    statMarkup(
      counts["better"],
      "немного лучше: повышение комфортана 2—10%"
    ),

    statMarkup(
      counts["much-better"],
      "значительно лучше: комфорт повысился больше, чем на 10%"
    )
  ].join("");
}

/* ============================================================
   РЕЗУЛЬТАТЫ: SCROLL-СЦЕНА
   ============================================================ */

function createResultsVisual() {
  ui.resultsPeople.innerHTML = "";
  state.resultsVisualNodes.clear();

  const fragment = document.createDocumentFragment();

  state.outcomes.forEach((person, index) => {
    const node = createVisualPerson(person, "results");

    const position = gridPosition(
      index,
      state.outcomes.length,
      {
        columns: 20,
        left: 7,
        right: 93,
        top: 11,
        bottom: 90
      }
    );

    setVisualPosition(node, position.x, position.y);
    node.style.color = "rgb(205, 209, 201)";

    state.resultsVisualNodes.set(person.id, node);
    fragment.appendChild(node);
  });

  ui.resultsPeople.appendChild(fragment);
}

function resultsStageText(layout) {
  const amount = formatNumber(
    state.publishedAnalysis.recommendation,
    2
  );

  return {
    before: {
      label: "Та же страна",
      hint: "До применения совета",
      description:
        "Пока последствия ещё не показаны."
    },

    better: {
      label: "Кому стало лучше",
      hint: `${amount} л воды в день`,
      description:
        "Зелёным показаны жители, чей комфорт вырос более чем на 2%."
    },

    worse: {
      label: "Кому стало хуже",
      hint: "Появляются результаты остальных жителей",
      description:
        "Красным показаны жители, чей комфорт снизился более чем на 2%."
    },

    same: {
      label: "Почти без изменений",
      hint: "Есть и третий результат",
      description:
        "Здесь выделены жители, у которых изменение составило " +
        "от −2% до +2% включительно."
    }
  }[layout];
}

function setResultsLayout(layout) {
  if (!state.outcomes.length) return;

  const previousLayout = state.resultsLayout;
  const layoutChanged = previousLayout !== layout;

  state.resultsLayout = layout;

  const yourPerson = state.outcomesById.get(CONFIG.yourPersonId);
  const yourGroup = outcomeGroup(yourPerson);

  const showYou =
    state.resultsPersonal &&
    layout === yourGroup &&
    !state.highlightedExtreme;

  const highlightedPerson =
    state.highlightedExtreme === "best"
      ? state.bestOutcome
      : state.highlightedExtreme === "worst"
        ? state.worstOutcome
        : null;

  state.outcomes.forEach((person, index) => {
    const node = state.resultsVisualNodes.get(person.id);
    if (!node) return;

    const group = outcomeGroup(person);
    const isYou = person.id === CONFIG.yourPersonId;

    const isExtreme =
      highlightedPerson &&
      person.id === highlightedPerson.id;

    const position = gridPosition(
      index,
      state.outcomes.length,
      {
        columns: 20,
        left: 7,
        right: 93,
        top: 11,
        bottom: 90
      }
    );

    /*
      Фигурки всегда остаются на своих местах.

      better: окрашены только улучшения.
      worse: улучшения и ухудшения окрашены, улучшения бледнеют.
      same: показаны все результаты, группа без существенных
      изменений выделена за счёт затемнения остальных.
    */

    if (layout === "before") {
      node.style.color = "rgb(205, 209, 201)";
    } else if (layout === "better") {
      node.style.color = group === "better"
        ? outcomeColor(person.change)
        : "rgb(205, 209, 201)";
    } else {
      node.style.color = outcomeColor(person.change);
    }

    let dimmed = false;

    if (layout === "worse") {
      dimmed = group === "better";
    } else if (layout === "same") {
      dimmed = group !== "same";
    }

    if (showYou) {
      dimmed = !isYou;
    }

    if (highlightedPerson) {
      dimmed = !isExtreme;
    }

    node.classList.toggle("is-you", showYou && isYou);

    node.classList.toggle(
      "is-highlighted",
      (showYou && isYou) || Boolean(isExtreme)
    );

    node.classList.toggle("is-dimmed", dimmed);

    setVisualPosition(node, position.x, position.y);
  });

  const text = resultsStageText(layout);

  ui.resultsSceneLabel.textContent = text.label;
  ui.resultsSceneHint.textContent = text.hint;
  ui.resultsSceneDescription.textContent = text.description;

  ui.resultsYouCallout.hidden = !showYou;

  if (layout === "better") {
    ui.resultsBubble.hidden = false;

    const count = state.outcomes.filter(person => {
      return outcomeGroup(person) === "better";
    }).length;

    ui.resultsBubble.textContent = count
      ? "«Мне стало лучше! Похоже, золотое число действительно найдено... Какие же молодцы эти учёные!»"
      : "В этом сценарии никому не стало лучше более чем на 2%.";
  } else if (layout === "worse") {
    ui.resultsBubble.hidden = false;

    const count = state.outcomes.filter(person => {
      return outcomeGroup(person) === "worse";
    }).length;

    ui.resultsBubble.textContent = count
      ? "«Странно, мне как будто стало хуже. Может, я пью неправильными порциями? Подожду ещё немного, учёные не могут ошибаться...»"
      : "В этом сценарии никому не стало хуже более чем на 2%.";
  } else if (layout === "same") {
    ui.resultsBubble.hidden = false;

    ui.resultsBubble.textContent =
      "«Особой разницы нет. Или мне стало немного лучше? Да, наверное, немного лучше стало. К тому же Золотое число снимает тревогу.";
  } else {
    ui.resultsBubble.hidden = true;
  }

  if (layoutChanged) {
    hidePersonTooltip("results");
  }

  if (showYou) {
    scheduleYouCalloutPosition("results");
  }
}

function updateResultsScroll() {
  if (
    ui.resultsSection.hidden ||
    !state.outcomes.length
  ) {
    return;
  }

  const step = activeScrollStep(
    ui.resultsSteps,
    "data-results-step"
  );

  if (!step) return;

  const nextLayout = step.dataset.resultsStep;
  const nextPersonal = step.dataset.resultsPersonal === "true";

  if (
    nextLayout !== state.resultsLayout ||
    nextPersonal !== state.resultsPersonal
  ) {
    state.highlightedExtreme = null;
    ui.highlightBestButton.setAttribute("aria-pressed", "false");
    ui.highlightWorstButton.setAttribute("aria-pressed", "false");
  }

  state.resultsPersonal = nextPersonal;
  setResultsLayout(nextLayout);
}

function toggleExtreme(kind) {
  const person = kind === "best"
    ? state.bestOutcome
    : state.worstOutcome;

  if (!person) return;

  state.highlightedExtreme =
    state.highlightedExtreme === kind ? null : kind;

  ui.highlightBestButton.setAttribute(
    "aria-pressed",
    String(state.highlightedExtreme === "best")
  );

  ui.highlightWorstButton.setAttribute(
    "aria-pressed",
    String(state.highlightedExtreme === "worst")
  );

  setResultsLayout(state.resultsLayout);
}

function startResults() {
  if (!state.publishedAnalysis || !ui.resultsSection.hidden) return;

  const recommendation =
    state.publishedAnalysis.recommendation;

  state.outcomes = calculateOutcomes(
    state.population,
    recommendation
  );

  state.outcomesById = new Map(
    state.outcomes.map(person => [person.id, person])
  );

  state.outcomeSummary = summarizeOutcomes(
    state.outcomes,
    recommendation
  );

  const choiceIntro = state.adviceChoice === "yes"
    ? "Вы решили попробовать совет. "
    : "Вы решили не следовать совету. ";

  ui.resultsIntro.textContent =
    choiceIntro +
    `Посмотрим, что произошло бы, если бы все ` +
    `${state.population.length} жителей прислушались к рекомендации ` +
    `и перешли на ${formatNumber(recommendation, 2)} л воды в день.`;


  ui.resultsSceneCounter.textContent =
    `${state.population.length} жителей`;

  renderOutcomeStories();
  renderOutcomeSummary();
  createResultsVisual();

  state.resultsLayout = "before";
  state.resultsPersonal = false;
  state.highlightedExtreme = null;

  setResultsLayout("before");

  ui.applyButton.disabled = true;

  /*
    Блоки метрик и повторов открываются одновременно с историей.
    Они находятся после scrolly-сцены в документе и не создают
    повторную визуализацию населения.
  */

  ui.resultsSummary.hidden = false;
  ui.simulationSection.hidden = false;

  revealAndScroll(ui.resultsSection);
}

/* ============================================================
   ОПТИМУМЫ
   ============================================================ */

function calculateOptima() {
  if (state.populationOptimum) return;

  state.populationOptimum =
    findMeanComfortOptimum(state.population);

  for (const group of CONFIG.groups) {
    const members = state.population.filter(person => {
      return person.groupId === group.id;
    });

    state.groupOptima[group.id] =
      findMeanComfortOptimum(members);
  }
}

/* ============================================================
   1000 ПОВТОРЕНИЙ
   ============================================================ */

function simulationColor(change) {
  const neutral = CONFIG.visual.simulationNeutralThreshold;
  const maximum = CONFIG.visual.simulationMaximumColorChange;

  if (Math.abs(change) <= neutral) {
    return "rgb(191, 196, 186)";
  }

  const intensity = clamp(
    (Math.abs(change) - neutral) / (maximum - neutral),
    0,
    1
  );

  if (change < 0) {
    return mixColors(
      [239, 197, 189],
      [173, 75, 63],
      intensity
    );
  }

  return mixColors(
    [188, 218, 192],
    [63, 125, 85],
    intensity
  );
}

function createSimulationTile(index, analysis, summary) {
  const tile = document.createElement("span");
  tile.className = "simulation-tile";

  const lines = [
    `Исследование №${index}`,
    `Выборка: ${state.sample.length} ${pluralPeople(state.sample.length)}`
  ];

  if (!analysis.winner || !summary) {
    tile.classList.add("simulation-tile--invalid");
    lines.push("Нет подходящей группы");
  } else {
    const winner = analysis.winner;

    tile.style.setProperty(
      "--simulation-tile-color",
      simulationColor(summary.meanChange)
    );

    lines.push(
      `Победивший диапазон: ${bucketLabel(winner)}`,
      `В группе: ${winner.count} ${pluralPeople(winner.count)}`,
      `Средняя вода в группе: ${formatNumber(winner.meanWater, 2)} л/день`,
      `Средний комфорт группы: ${formatNumber(winner.meanQuality, 1)} / 100`,
      `Совет: ${formatNumber(analysis.recommendation, 2)} л/день`,
      `Изменение среднего комфорта страны: ${formatSigned(summary.meanChange, 2)}%`
    );
  }

  // Данные хранятся на плитке; отдельные обработчики на 1000 плиток не нужны.
  tile.dataset.tooltip = lines.join("\n");

  return tile;
}


function updateSimulationProgress(done, total) {
  ui.simulationProgressLabel.textContent =
    `Проведено исследований: ${done} / ${total}`;

  ui.simulationProgressPercent.textContent =
    `${Math.round((done / total) * 100)}%`;

  ui.simulationProgressBar.max = total;
  ui.simulationProgressBar.value = done;
  ui.simulationProgressBar.textContent = `${done} / ${total}`;

  ui.simulationTiles.setAttribute(
    "aria-label",
    `Плитки с результатами повторных исследований: ` +
    `${done} из ${total} выполнено`
  );
}

function renderSimulationResults(result) {
  ui.simulationSummary.innerHTML = [
    statMarkup(
      formatSigned(result.averageMeanChange, 2),
      "среднее изменение комфорта по повторам"
    ),

    statMarkup(
      formatNumber(result.averageMuchWorse, 1),
      "в среднем жителей со значительным ухудшением"
    ),

    statMarkup(
      `${result.negativeMeanCount} / ${result.validCount}`,
      "повторов, где средний комфорт снизился"
    ),

    statMarkup(
      `${result.worseThanOriginal} / ${result.validCount}`,
      "повторов со средним результатом хуже первого исследования"
    ),

    statMarkup(
      `${result.nearOptimumCount} / ${result.validCount}`,
      "повторов близко к максимуму среднего комфорта"
    )
  ].join("");

  ui.simulationExplanation.innerHTML = `
    <p>
      «Хуже первого исследования» означает меньшее
      <strong>среднее изменение комфорта всей популяции</strong>.

      В первом исследовании оно составило
      <strong>
        ${formatSigned(state.outcomeSummary.meanChange, 2)}
      </strong>.
    </p>

    <p>
      «Близко к максимуму» означает, что средний комфорт после
      совета отличается от максимального не более чем на
      <strong>
        ${formatNumber(CONFIG.study.optimumTolerance, 2)}%
      </strong>.
    </p>

    <p>
      Из ${result.repetitions} повторений
      <strong>${result.invalidCount}</strong>
      не дали подходящей группы и исключены из остальных
      показателей.

      Во всех повторах использовались те же границы групп,
      которые были зафиксированы перед публикацией.
    </p>
  `;

  ui.simulationResults.hidden = false;
}

function startSimulation() {
  if (state.simulationComplete || state.simulationRunning) return;
  if (!state.publishedAnalysis || !state.outcomeSummary) return;

  state.simulationRunning = true;

  ui.simulationButton.disabled = true;
  ui.simulationResults.hidden = true;

  ui.simulationProgress.hidden = false;
  ui.simulationBoard.hidden = false;
  ui.simulationTiles.innerHTML = "";

  ui.simulationColorExplanation.textContent =
    "Цвет отражает среднее изменение комфорта всей страны. " +
    "Серый означает изменение от −0,1 до +0,1% включительно. " +
    "Максимальная насыщенность соответствует изменению " +
    "на 5% и больше по модулю.";

  const repetitions = CONFIG.study.repetitions;
  const sampleSize = state.sample.length;
  const boundaries = [...state.publishedAnalysis.boundaries];

  const random = createRandom(CONFIG.seed + 2000);
  const outcomeCache = new Map();

  const result = {
    repetitions,
    validCount: 0,
    invalidCount: 0,
    worseThanOriginal: 0,
    negativeMeanCount: 0,
    nearOptimumCount: 0,
    averageMeanChange: null,
    averageMuchWorse: null,
    minRecommendation: null,
    maxRecommendation: null
  };

  let completed = 0;
  let sumMeanChange = 0;
  let sumMuchWorse = 0;
  let minRecommendation = Infinity;
  let maxRecommendation = -Infinity;

  const batchSize = prefersReducedMotion() ? 100 : 10;

  updateSimulationProgress(0, repetitions);

  ui.simulationStatus.textContent =
    "Подготавливаем расчёт и проводим исследования…";

  function fail(error) {
    console.error(error);

    state.simulationRunning = false;
    ui.simulationButton.disabled = false;

    ui.simulationStatus.textContent =
      "Не удалось завершить расчёт. Попробуйте ещё раз.";
  }

  function processBatch() {
    try {
      const fragment = document.createDocumentFragment();

      const batchEnd = Math.min(
        completed + batchSize,
        repetitions
      );

      while (completed < batchEnd) {
        const sample = shuffle(
          state.population,
          random
        ).slice(0, sampleSize);

        const analysis = analyzeSample(sample, boundaries);

        let summary = null;

        if (!analysis.winner) {
          result.invalidCount += 1;
        } else {
          result.validCount += 1;

          const recommendation = analysis.recommendation;

          minRecommendation = Math.min(
            minRecommendation,
            recommendation
          );

          maxRecommendation = Math.max(
            maxRecommendation,
            recommendation
          );

          /*
            Рекомендация зависит от среднего потребления
            в победившей группе. Последствия каждого
            округлённого значения вычисляются один раз.
          */

          if (!outcomeCache.has(recommendation)) {
            const outcomes = calculateOutcomes(
              state.population,
              recommendation
            );

            outcomeCache.set(
              recommendation,
              summarizeOutcomes(outcomes, recommendation)
            );
          }

          summary = outcomeCache.get(recommendation);

          sumMeanChange += summary.meanChange;
          sumMuchWorse += summary.counts["much-worse"];

          if (
            summary.meanChange <
            state.outcomeSummary.meanChange - 1e-10
          ) {
            result.worseThanOriginal += 1;
          }

          if (summary.meanChange < -1e-10) {
            result.negativeMeanCount += 1;
          }

          if (
            state.populationOptimum.meanQuality -
              summary.meanAfter <=
            CONFIG.study.optimumTolerance + 1e-10
          ) {
            result.nearOptimumCount += 1;
          }
        }

        completed += 1;

        fragment.appendChild(
          createSimulationTile(completed, analysis, summary)
        );
      }

      ui.simulationTiles.appendChild(fragment);
      updateSimulationProgress(completed, repetitions);

      if (completed < repetitions) {
        requestAnimationFrame(processBatch);
        return;
      }

      if (result.validCount > 0) {
        result.averageMeanChange =
          sumMeanChange / result.validCount;

        result.averageMuchWorse =
          sumMuchWorse / result.validCount;

        result.minRecommendation = minRecommendation;
        result.maxRecommendation = maxRecommendation;
      }

      renderSimulationResults(result);

      state.simulationRunning = false;
      state.simulationComplete = true;

      ui.simulationStatus.textContent =
        `Расчёт завершён: ${repetitions} исследований.`;

      ui.simulationTiles.setAttribute(
        "aria-label",
        `Результаты ${repetitions} повторных исследований. ` +
        `Подходящую группу дали ${result.validCount}; ` +
        `без подходящей группы — ${result.invalidCount}. ` +
        `Среднее изменение комфорта по подходящим повторам: ` +
        `${formatSigned(result.averageMeanChange, 2)}%.`
      );
    } catch (error) {
      fail(error);
    }
  }

  /*
    Сначала показываем доску и переводим экран к ней,
    затем начинаем расчёт.
  */

  requestAnimationFrame(() => {
    scrollToElement(ui.simulationProgress);

    window.setTimeout(() => {
      try {
        calculateOptima();
        requestAnimationFrame(processBatch);
      } catch (error) {
        fail(error);
      }
    }, prefersReducedMotion() ? 0 : 500);
  });
}

/* ============================================================
   ДЕМОНСТРАЦИОННЫЙ ЧЕЛОВЕК
   ============================================================ */

function graphCoordinates(graph) {
  const plotWidth =
    graph.width - graph.left - graph.right;

  const plotHeight =
    graph.height - graph.top - graph.bottom;

  return {
    plotWidth,
    plotHeight,

    x(water) {
      const ratio =
        (water - CONFIG.water.min) /
        (CONFIG.water.max - CONFIG.water.min);

      return graph.left + ratio * plotWidth;
    },

    y(quality) {
      const ratio =
        (quality - CONFIG.quality.min) /
        (CONFIG.quality.max - CONFIG.quality.min);

      return graph.top + (1 - ratio) * plotHeight;
    }
  };
}

function graphAxesMarkup(graph, coordinates) {
  const yTicks = [0, 50, 100];
  const xTicks = [0.5, 1, 2, 3, 4];

  const horizontal = yTicks.map(value => {
    const y = coordinates.y(value);

    return `
      <line
        class="graph-grid"
        x1="${graph.left}"
        y1="${y}"
        x2="${graph.left + coordinates.plotWidth}"
        y2="${y}"
      />

      <text
        class="graph-label"
        x="${graph.left - 8}"
        y="${y + 4}"
        text-anchor="end"
      >${formatNumber(value)}</text>
    `;
  }).join("");

  const vertical = xTicks.map(value => {
    const x = coordinates.x(value);

    return `
      <line
        class="graph-grid"
        x1="${x}"
        y1="${graph.top}"
        x2="${x}"
        y2="${graph.top + coordinates.plotHeight}"
      />

      <text
        class="graph-label"
        x="${x}"
        y="${graph.top + coordinates.plotHeight + 17}"
        text-anchor="middle"
      >${formatNumber(value)}</text>
    `;
  }).join("");

  return `
    ${horizontal}
    ${vertical}

    <line
      class="graph-axis"
      x1="${graph.left}"
      y1="${graph.top + coordinates.plotHeight}"
      x2="${graph.left + coordinates.plotWidth}"
      y2="${graph.top + coordinates.plotHeight}"
    />

    <line
      class="graph-axis"
      x1="${graph.left}"
      y1="${graph.top}"
      x2="${graph.left}"
      y2="${graph.top + coordinates.plotHeight}"
    />

    <text
      class="graph-title"
      x="${graph.width - 5}"
      y="${graph.height - 3}"
      text-anchor="end"
    >Вода, л/день</text>

    <text
      class="graph-title"
      x="${graph.left + 4}"
      y="${graph.top + 12}"
    >Комфорт</text>
  `;
}

function renderDemo() {
  const person = state.populationById.get(CONFIG.yourPersonId);
  const water = Number(ui.demoWater.value);
  const quality = qualityAtWater(person, water);

  ui.demoWaterValue.textContent =
    `${formatNumber(water, 2)} л/день`;

  ui.demoStats.innerHTML = `
    <div class="demo-stat">
      <strong>${formatNumber(quality)}</strong>
      <span>комфорт из 100</span>
    </div>

    <div class="demo-stat">
      <strong>
        ${formatNumber(person.comfortMin, 2)}–${
          formatNumber(person.comfortMax, 2)
        } л
      </strong>

      <span>личный диапазон</span>
    </div>
  `;

  if (water < person.comfortMin) {
    ui.demoStatus.textContent = "Ниже диапазона";
    ui.demoIcon.style.color = "#c98472";
  } else if (water > person.comfortMax) {
    ui.demoStatus.textContent = "Выше диапазона";
    ui.demoIcon.style.color = "#b58c68";
  } else {
    ui.demoStatus.textContent = "В диапазоне";
    ui.demoIcon.style.color = "#6c9d79";
  }

  const graph = CONFIG.demoGraph;
  const coordinates = graphCoordinates(graph);
  const points = [];

  for (let i = 0; i <= 100; i++) {
    const value =
      CONFIG.water.min +
      (CONFIG.water.max - CONFIG.water.min) * i / 100;

    points.push(
      `${coordinates.x(value)},${coordinates.y(
        qualityAtWater(person, value)
      )}`
    );
  }

  const zoneX = coordinates.x(person.comfortMin);

  const zoneWidth =
    coordinates.x(person.comfortMax) - zoneX;

  ui.demoGraph.innerHTML = `
    <svg
      class="demo-graph"
      viewBox="0 0 ${graph.width} ${graph.height}"
      role="img"
      aria-label="Зависимость комфорта от воды для демонстрационного человека"
    >
      <rect
        x="${zoneX}"
        y="${graph.top}"
        width="${zoneWidth}"
        height="${coordinates.plotHeight}"
        fill="#e8f0e8"
      />

      ${graphAxesMarkup(graph, coordinates)}

      <polyline
        points="${points.join(" ")}"
        fill="none"
        stroke="#345344"
        stroke-width="3"
      />

      <circle
        cx="${coordinates.x(water)}"
        cy="${coordinates.y(quality)}"
        r="6"
        fill="#345344"
        stroke="white"
        stroke-width="2"
      />
    </svg>
  `;
}

/* ============================================================
   ОПТИМУМЫ: ОТОБРАЖЕНИЕ
   ============================================================ */

function renderOptima() {
  const overall = state.populationOptimum;
  const groupA = state.groupOptima.A;
  const groupB = state.groupOptima.B;

  const optimumOutcomes = calculateOutcomes(
    state.population,
    overall.water
  );

  const optimumSummary = summarizeOutcomes(
    optimumOutcomes,
    overall.water
  );

  ui.optimumSummary.innerHTML = [
    statMarkup(
      `${formatNumber(overall.water, 3)} л`,
      "оптимум по среднему комфорту всей популяции"
    ),

    statMarkup(
      groupA
        ? `${formatNumber(groupA.water, 3)} л`
        : "—",
      "оптимум по среднему комфорту группы А"
    ),

    statMarkup(
      groupB
        ? `${formatNumber(groupB.water, 3)} л`
        : "—",
      "оптимум по среднему комфорту группы Б"
    )
  ].join("");

  ui.optimumExplanation.innerHTML = `
    <p>
      При общем совете
      <strong>${formatNumber(overall.water, 3)} л</strong>
      средний комфорт составил бы
      <strong>${formatNumber(overall.meanQuality, 2)}</strong>.
    </p>

    <p>
      По сравнению с исходными привычками значительно хуже
      стало бы
      <strong>${optimumSummary.counts["much-worse"]}</strong>
      ${pluralPeople(optimumSummary.counts["much-worse"])},

      а немного хуже —
      <strong>${optimumSummary.counts["worse"]}</strong>
      ${pluralPeople(optimumSummary.counts["worse"])}.
    </p>

    <p>
      Группы А и Б — внутренние группы вымышленной модели
      с разными распределениями потребностей.

      Это расчёт внутри модели, а не рекомендация.
    </p>
  `;
}

/* ============================================================
   ОБНОВЛЕНИЕ SCROLL-СЦЕН
   ============================================================ */

function updateScrollScenes() {
  state.scrollFramePending = false;

  updatePopulationScroll();
  updateResultsScroll();
}

function scheduleScrollUpdate() {
  if (state.scrollFramePending) return;

  state.scrollFramePending = true;

  requestAnimationFrame(updateScrollScenes);
}

/* ============================================================
   СОБЫТИЯ
   ============================================================ */

ui.createButton.addEventListener("click", revealCountry);
ui.meetResidentsButton.addEventListener("click", startPopulation);
function chooseAdvice(choice) {
  state.adviceChoice = choice;

  ui.adviceYes.setAttribute("aria-pressed", String(choice === "yes"));
  ui.adviceNo.setAttribute("aria-pressed", String(choice === "no"));

  const wasHidden = ui.adviceFollowup.hidden;
  ui.advicePrompt.hidden = true;
  ui.adviceFollowup.hidden = false;

  if (wasHidden) {
    requestAnimationFrame(() => {
      ui.studyButton.scrollIntoView({
        behavior: prefersReducedMotion() ? "auto" : "smooth",
        block: "nearest"
      });
    });
  }
}


ui.adviceYes.addEventListener("click", () => {
  chooseAdvice("yes");
});

ui.adviceNo.addEventListener("click", () => {
  chooseAdvice("no");
});

ui.studyButton.addEventListener("click", startStudy);

ui.sampleSize.addEventListener("input", updateSamplePreview);
ui.groupButton.addEventListener("click", groupSample);
ui.calculateButton.addEventListener("click", conductStudy);

ui.studyPrev.addEventListener("click", () => {
  moveStudySlide(-1);
});

ui.studyNext.addEventListener("click", () => {
  moveStudySlide(1);
});

ui.playBoundariesButton.addEventListener(
  "click",
  openBoundaryExperiment
);

ui.boundaryOne.addEventListener("input", () => {
  setBoundary(0, Number(ui.boundaryOne.value));
});

ui.boundaryTwo.addEventListener("input", () => {
  setBoundary(1, Number(ui.boundaryTwo.value));
});

ui.resetBoundariesButton.addEventListener(
  "click",
  resetBoundaries
);



ui.showPublicationButton.addEventListener("click", () => {
  ui.showPublicationButton.hidden = true;
  ui.publicationCard.hidden = false;
  ui.publicationNavigation.hidden = false;

  requestAnimationFrame(() => {
    scrollToElement(ui.publicationCard);
  });
});


ui.publishDirectButton.addEventListener("click", publishStudy);
ui.publicationButton.addEventListener("click", publishStudy);

ui.publicationPrev.addEventListener("click", () => {
  state.publicationIndex = Math.max(
    0,
    state.publicationIndex - 1
  );

  renderPublication();
});

ui.publicationNext.addEventListener("click", () => {
  const last = publicationStages().length - 1;

  state.publicationIndex = Math.min(
    last,
    state.publicationIndex + 1
  );

  state.publicationMaxVisited = Math.max(
    state.publicationMaxVisited,
    state.publicationIndex
  );

  renderPublication();
});

ui.applyButton.addEventListener("click", startResults);

ui.highlightBestButton.addEventListener("click", () => {
  toggleExtreme("best");
});

ui.highlightWorstButton.addEventListener("click", () => {
  toggleExtreme("worst");
});

ui.simulationButton.addEventListener("click", startSimulation);
// Подсказка для плиток повторных исследований.
const simulationTooltip = document.createElement("div");
simulationTooltip.className = "simulation-tooltip";
simulationTooltip.hidden = true;
document.body.appendChild(simulationTooltip);

function moveSimulationTooltip(event) {
  const margin = 12;
  const offset = 16;

  const rect = simulationTooltip.getBoundingClientRect();

  const left = clamp(
    event.clientX + offset,
    margin,
    Math.max(margin, window.innerWidth - rect.width - margin)
  );

  const top = clamp(
    event.clientY + offset,
    margin,
    Math.max(margin, window.innerHeight - rect.height - margin)
  );

  simulationTooltip.style.left = `${left}px`;
  simulationTooltip.style.top = `${top}px`;
}

let tappedSimulationTile = null;

function hideSimulationTooltip() {
  simulationTooltip.hidden = true;
  tappedSimulationTile = null;
}

// Подсказка при наведении мышью.
ui.simulationTiles.addEventListener("pointermove", event => {
  if (event.pointerType !== "mouse") return;

  const tile = event.target.closest(".simulation-tile");

  if (!tile || !ui.simulationTiles.contains(tile)) {
    hideSimulationTooltip();
    return;
  }

  simulationTooltip.textContent = tile.dataset.tooltip;
  simulationTooltip.hidden = false;
  moveSimulationTooltip(event);
});

ui.simulationTiles.addEventListener("pointerleave", event => {
  if (event.pointerType === "mouse") {
    hideSimulationTooltip();
  }
});

// Подсказка по тапу. Для мыши работает наведение выше.
ui.simulationTiles.addEventListener("click", event => {
  if (event.detail === 0) return;

  // Мышь распознаём по последнему типу указателя.
  if (lastSimulationPointerType === "mouse") return;

  const tile = event.target.closest(".simulation-tile");
  if (!tile || !ui.simulationTiles.contains(tile)) return;

  if (tappedSimulationTile === tile && !simulationTooltip.hidden) {
    hideSimulationTooltip();
    return;
  }

  tappedSimulationTile = tile;
  simulationTooltip.textContent = tile.dataset.tooltip;
  simulationTooltip.hidden = false;
  moveSimulationTooltip(event);
});

let lastSimulationPointerType = "mouse";

ui.simulationTiles.addEventListener("pointerdown", event => {
  lastSimulationPointerType = event.pointerType;
});

// Тап или щелчок вне плиток закрывает подсказку.
document.addEventListener("pointerdown", event => {
  if (!ui.simulationTiles.contains(event.target)) {
    hideSimulationTooltip();
  }
});

// При прокрутке подсказка закрывается.
window.addEventListener("scroll", hideSimulationTooltip, {
  passive: true
});



ui.revealButton.addEventListener("click", () => {
  calculateOptima();
  renderDemo();
  renderOptima();

  ui.revealButton.disabled = true;
  revealAndScroll(ui.modelSection);
});

ui.demoWater.addEventListener("input", renderDemo);

ui.restartButton.addEventListener("click", () => {
  window.location.reload();
});

window.addEventListener(
  "scroll",
  scheduleScrollUpdate,
  { passive: true }
);

window.addEventListener("resize", () => {
  scheduleScrollUpdate();

  hidePersonTooltip("population");
  hidePersonTooltip("study");
  hidePersonTooltip("results");

  positionYouCallout("population");
  positionYouCallout("results");
  renderStudyScene();

});

/* ============================================================
   ИНИЦИАЛИЗАЦИЯ
   ============================================================ */

ui.sampleSizeValue.textContent =
  `${ui.sampleSize.value} ` +
  `${pluralPeople(Number(ui.sampleSize.value))}`;

ui.populationCounter.textContent =
  `0 / ${CONFIG.populationSize}`;

ui.resultsSceneCounter.textContent =
  `${CONFIG.populationSize} жителей`;

ui.sampleBudgetMessage.hidden =
  Number(ui.sampleSize.value) !== Number(ui.sampleSize.max);
