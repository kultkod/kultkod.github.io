/*
  ============================================================
  НАСТРОЙКИ МОДЕЛИ
  ============================================================

  При одинаковом seed:
  - создаётся одинаковая популяция;
  - воспроизводится последовательность выборок;
  - воспроизводятся пять историй.

  «Взять выборку заново» создаёт новую выборку из той же
  популяции. «Начать заново» возвращает исходный сценарий.
*/

const CONFIG = {
  seed: 42,

  populationSize: 200,
  storiesCount: 5,

  water: {
    min: 0.5,
    max: 4.0,

    usualStdDev: 0.48,
    comfortCenterStdDev: 0.22,
    comfortHalfWidth: 0.35
  },

  quality: {
    mean: 76,
    stdDev: 10,
    min: 0,
    max: 100
  },

  risks: {
    belowMin: 3,
    belowMax: 7,

    aboveMin: 3,
    aboveMax: 7,

    highRiskProbabilityBelow: 0.12,
    highRiskProbabilityAbove: 0.12,

    highRiskMultiplier: 3
  },

  groups: [
    {
      id: "A",
      name: "Группа А",
      share: 0.5,

      comfortCenter: 1.5,
      usualWaterMean: 1.7
    },
    {
      id: "B",
      name: "Группа Б",
      share: 0.5,

      comfortCenter: 2.8,
      usualWaterMean: 2.6
    }
  ],

  demoPerson: {
    baseQuality: 82,

    comfortMin: 1.5,
    comfortMax: 2.1,

    penaltyBelow: 15,
    penaltyAbove: 10,

    initialWater: 1.0
  },

  study: {
    defaultSampleSize: 20,
    minSampleSize: 5,

    defaultMinComfort: 0,

    minBuckets: 2,
    maxBuckets: 5,
    defaultBuckets: 3,

    /*
      Для границ используется шаг 0,1 л.

      В этой версии диапазон воды должен делиться на шаг
      без остатка. Это проверяется при запуске.
    */
    boundaryStep: 0.1,

    /*
      Корзина может победить, если в ней не меньше этого
      количества участников.
    */
    minimumPeoplePerBucket: 2
  },

  unchangedThreshold: 0.05,

  graphs: {
    population: {
      width: 720,
      height: 380,
      left: 56,
      right: 20,
      top: 20,
      bottom: 55,

      personWidth: 10,
      personHeight: 20
    },

    study: {
      width: 600,
      height: 205,
      left: 42,
      right: 12,
      top: 10,
      bottom: 34,

      personWidth: 9,
      personHeight: 18
    },

    results: {
      width: 720,
      height: 380,
      left: 56,
      right: 20,
      top: 20,
      bottom: 55,

      personWidth: 10,
      personHeight: 20
    },

    demo: {
      width: 520,
      height: 230,
      left: 45,
      right: 15,
      top: 15,
      bottom: 38
    }
  }
};

/*
  ============================================================
  ОБЩИЕ ФУНКЦИИ
  ============================================================
*/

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

function standardNormal(random) {
  const u1 = Math.max(random(), Number.EPSILON);
  const u2 = random();

  return Math.sqrt(-2 * Math.log(u1)) *
    Math.cos(2 * Math.PI * u2);
}

function normal(random, mean, stdDev) {
  return mean + standardNormal(random) * stdDev;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function average(values) {
  if (values.length === 0) return null;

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

  return value > 0
    ? `+${formatNumber(value, digits)}`
    : formatNumber(value, digits);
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

function revealAndScroll(element) {
  element.hidden = false;

  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;

  requestAnimationFrame(() => {
    element.scrollIntoView({
      behavior: reducedMotion ? "auto" : "smooth",
      block: "start"
    });
  });
}

function statMarkup(value, label) {
  return `
    <div class="stat">
      <span class="stat__value">${value}</span>
      <span class="stat__label">${label}</span>
    </div>
  `;
}

function studyStatMarkup(value, label) {
  return `
    <div class="study-stat">
      <strong>${value}</strong>
      <span>${label}</span>
    </div>
  `;
}

function personIcon(className = "legend-person") {
  return `
    <svg class="${className}" viewBox="0 0 24 48" aria-hidden="true">
      <use href="#person-symbol"></use>
    </svg>
  `;
}

/*
  ============================================================
  МОДЕЛЬ ЧЕЛОВЕКА
  ============================================================

  Внутри личного диапазона штраф за воду равен нулю.
  Вне диапазона штраф растёт линейно.

  Базовый комфорт генерируется нормально.
  Итоговый комфорт после штрафов и ограничения шкалой
  не обязан быть нормально распределённым.
*/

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

  const comfortMin = clamp(
    comfortCenter - CONFIG.water.comfortHalfWidth,
    CONFIG.water.min,
    CONFIG.water.max
  );

  const comfortMax = clamp(
    comfortCenter + CONFIG.water.comfortHalfWidth,
    CONFIG.water.min,
    CONFIG.water.max
  );

  const usualWater = clamp(
    normal(
      random,
      group.usualWaterMean,
      CONFIG.water.usualStdDev
    ),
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

  const highRiskBelow =
    random() < CONFIG.risks.highRiskProbabilityBelow;

  const highRiskAbove =
    random() < CONFIG.risks.highRiskProbabilityAbove;

  let penaltyBelow = randomBetween(
    random,
    CONFIG.risks.belowMin,
    CONFIG.risks.belowMax
  );

  let penaltyAbove = randomBetween(
    random,
    CONFIG.risks.aboveMin,
    CONFIG.risks.aboveMax
  );

  if (highRiskBelow) {
    penaltyBelow *= CONFIG.risks.highRiskMultiplier;
  }

  if (highRiskAbove) {
    penaltyAbove *= CONFIG.risks.highRiskMultiplier;
  }

  const person = {
    id,

    groupId: group.id,
    groupName: group.name,

    usualWater,
    baseQuality,

    comfortMin,
    comfortMax,

    penaltyBelow,
    penaltyAbove,

    highRiskBelow,
    highRiskAbove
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

/*
  ============================================================
  ИССЛЕДОВАНИЕ
  ============================================================
*/

function pearsonCorrelation(people) {
  if (people.length < 2) return null;

  const meanX = average(
    people.map(person => person.usualWater)
  );

  const meanY = average(
    people.map(person => person.qualityBefore)
  );

  let numerator = 0;
  let sumX = 0;
  let sumY = 0;

  for (const person of people) {
    const dx = person.usualWater - meanX;
    const dy = person.qualityBefore - meanY;

    numerator += dx * dy;
    sumX += dx * dx;
    sumY += dy * dy;
  }

  const denominator = Math.sqrt(sumX * sumY);

  if (denominator < 1e-12) return null;

  return numerator / denominator;
}

/*
  Работаем с целочисленными шагами границ, чтобы не получить
  ошибки сравнения вроде 2.3000000000000003.
*/

function boundaryStepCount() {
  return Math.round(
    (CONFIG.water.max - CONFIG.water.min) /
    CONFIG.study.boundaryStep
  );
}

function boundaryIndexToWater(index) {
  return roundTo(
    CONFIG.water.min + index * CONFIG.study.boundaryStep,
    6
  );
}

function evenlySpacedBoundaryIndices(bucketCount) {
  const totalSteps = boundaryStepCount();
  const result = [];

  for (let i = 1; i < bucketCount; i++) {
    result.push(Math.round(totalSteps * i / bucketCount));
  }

  return result;
}

function filterSample(sample, settings) {
  return sample.filter(person => {
    const matchesGroup =
      settings.group === "all" ||
      person.groupId === settings.group;

    return (
      matchesGroup &&
      person.qualityBefore >= settings.minComfort
    );
  });
}

/*
  Корзины:
  - включают левую границу;
  - не включают правую;
  - последняя включает и максимальное значение.

  Поэтому каждый участник попадает ровно в одну корзину.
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

    const members = people.filter(person => {
      const aboveLower = person.usualWater >= from;

      const belowUpper = isLast
        ? person.usualWater <= to
        : person.usualWater < to;

      return aboveLower && belowUpper;
    });

    return {
      index,
      from,
      to,
      isLast,
      count: members.length,

      meanQuality: average(
        members.map(person => person.qualityBefore)
      ),

      meanWater: average(
        members.map(person => person.usualWater)
      )
    };
  });
}

function analyze(sample, settings) {
  const people = filterSample(sample, settings);
  const buckets = makeBuckets(people, settings.boundaries);

  const eligible = buckets.filter(bucket => {
    return bucket.count >= CONFIG.study.minimumPeoplePerBucket;
  });

  /*
    При точном равенстве средних выбирается первая корзина.
  */
  const winner = eligible.reduce((best, bucket) => {
    if (!best || bucket.meanQuality > best.meanQuality) {
      return bucket;
    }

    return best;
  }, null);

  /*
    Совет для истории — середина победившего диапазона.
    Округляем до публикации, чтобы опубликованное и применённое
    значения совпадали.
  */
  const recommendation = winner
    ? roundTo((winner.from + winner.to) / 2, 2)
    : null;

  return {
    people,
    buckets,
    winner,
    recommendation,

    meanWater: average(
      people.map(person => person.usualWater)
    ),

    meanQuality: average(
      people.map(person => person.qualityBefore)
    ),

    correlation: pearsonCorrelation(people)
  };
}

/*
  ============================================================
  ПОСЛЕДСТВИЯ
  ============================================================
*/

function calculateOutcomes(population, recommendation) {
  return population.map(person => {
    const qualityAfter = qualityAtWater(person, recommendation);
    const change = qualityAfter - person.qualityBefore;

    let status = "unchanged";

    if (change > CONFIG.unchangedThreshold) {
      status = "better";
    } else if (change < -CONFIG.unchangedThreshold) {
      status = "worse";
    }

    return {
      ...person,
      qualityAfter,
      change,
      status
    };
  });
}

/*
  ============================================================
  ЭЛЕМЕНТЫ И СОСТОЯНИЕ
  ============================================================
*/

const ui = {
  demoWater: document.querySelector("#demo-water"),
  demoWaterValue: document.querySelector("#demo-water-value"),
  demoPerson: document.querySelector("#demo-person"),
  demoStatus: document.querySelector("#demo-status"),
  demoStats: document.querySelector("#demo-stats"),
  demoGraph: document.querySelector("#demo-graph"),
  demoExplanation: document.querySelector("#demo-explanation"),

  generateButton: document.querySelector("#generate-button"),
  populationSection: document.querySelector("#population-section"),
  populationSummary: document.querySelector("#population-summary"),
  populationVisualization: document.querySelector("#population-visualization"),
  populationDetail: document.querySelector("#population-detail"),
  populationGraphButton: document.querySelector("#population-graph-button"),
  populationTilesButton: document.querySelector("#population-tiles-button"),
  showRisksToggle: document.querySelector("#show-risks-toggle"),

  startStudyButton: document.querySelector("#start-study-button"),
  studySection: document.querySelector("#study-section"),

  sampleStep: document.querySelector("#sample-step"),
  bucketStep: document.querySelector("#bucket-step"),
  boundaryStep: document.querySelector("#boundary-step"),

  sampleSize: document.querySelector("#sample-size"),
  sampleSizeValue: document.querySelector("#sample-size-value"),
  resampleButton: document.querySelector("#resample-button"),
  confirmSampleButton: document.querySelector("#confirm-sample-button"),
  sampleNumber: document.querySelector("#sample-number"),

  bucketCount: document.querySelector("#bucket-count"),
  bucketCountValue: document.querySelector("#bucket-count-value"),
  confirmBucketsButton: document.querySelector("#confirm-buckets-button"),

  boundaryControls: document.querySelector("#boundary-controls"),
  resetBucketsButton: document.querySelector("#reset-buckets-button"),
  confirmBoundariesButton: document.querySelector("#confirm-boundaries-button"),

  extraControls: document.querySelector("#extra-controls"),
  groupFilter: document.querySelector("#group-filter"),
  minComfort: document.querySelector("#min-comfort"),
  minComfortValue: document.querySelector("#min-comfort-value"),
  resetFiltersButton: document.querySelector("#reset-filters-button"),

  analysisSummary: document.querySelector("#analysis-summary"),
  studyVisualization: document.querySelector("#study-visualization"),
  studyPersonDetail: document.querySelector("#study-person-detail"),
  studyCalculation: document.querySelector("#study-calculation"),
  bucketTable: document.querySelector("#bucket-table"),
  studyConclusion: document.querySelector("#study-conclusion"),
  publishButton: document.querySelector("#publish-button"),
  publishHint: document.querySelector("#publish-hint"),

  publicationSection: document.querySelector("#publication-section"),
  carouselTrack: document.querySelector("#carousel-track"),
  carouselPrev: document.querySelector("#carousel-prev"),
  carouselNext: document.querySelector("#carousel-next"),
  carouselPosition: document.querySelector("#carousel-position"),
  celebration: document.querySelector("#celebration"),

  researchHeadline: document.querySelector("#research-headline"),
  researchText: document.querySelector("#research-text"),
  scienceHeadline: document.querySelector("#science-headline"),
  scienceText: document.querySelector("#science-text"),
  magazineHeadline: document.querySelector("#magazine-headline"),
  magazineText: document.querySelector("#magazine-text"),
  socialText: document.querySelector("#social-text"),
  trendButton: document.querySelector("#trend-button"),

  resultsSection: document.querySelector("#results-section"),
  resultsDescription: document.querySelector("#results-description"),
  resultsSummary: document.querySelector("#results-summary"),
  commentCard: document.querySelector("#comment-card"),
  resultsBeforeButton: document.querySelector("#results-before-button"),
  resultsAfterButton: document.querySelector("#results-after-button"),
  resultsVisualization: document.querySelector("#results-visualization"),
  resultPersonDetail: document.querySelector("#result-person-detail"),

  storiesButton: document.querySelector("#stories-button"),
  storiesSection: document.querySelector("#stories-section"),
  stories: document.querySelector("#stories"),
  modelExplanation: document.querySelector("#model-explanation"),
  restartButton: document.querySelector("#restart-button")
};

let state;

function createState() {
  return {
    random: createRandom(CONFIG.seed),

    population: [],

    /*
      Случайная перестановка всей популяции.
      Выборка — первые N человек этой последовательности.
      Изменение размера добавляет или убирает людей.
    */
    sampleOrder: [],
    sample: [],
    sampleNumber: 0,

    boundaryIndices: evenlySpacedBoundaryIndices(
      CONFIG.study.defaultBuckets
    ),

    /*
      1 — выборка;
      2 — число корзин;
      3 — границы;
      4 — расчёт показан.
    */
    studyStage: 1,

    populationView: "graph",
    selectedPopulationPersonId: null,

    analysis: null,
    publishedAnalysis: null,

    carouselIndex: 0,
    carouselMaxVisited: 0,

    outcomes: [],
    resultsView: "before",
    selectedResultPersonId: null,

    storyIds: null
  };
}

function validateConfig() {
  if (
    !Number.isInteger(CONFIG.populationSize) ||
    CONFIG.populationSize < 2
  ) {
    throw new Error(
      "populationSize должен быть целым числом не меньше 2."
    );
  }

  if (CONFIG.water.min >= CONFIG.water.max) {
    throw new Error("water.min должен быть меньше water.max.");
  }

  if (CONFIG.quality.min >= CONFIG.quality.max) {
    throw new Error("quality.min должен быть меньше quality.max.");
  }

  if (CONFIG.groups.length !== 2) {
    throw new Error("Интерфейс рассчитан на две группы.");
  }

  const shareSum = CONFIG.groups.reduce(
    (sum, group) => sum + group.share,
    0
  );

  if (Math.abs(shareSum - 1) > 0.000001) {
    throw new Error("Сумма долей групп должна быть равна 1.");
  }

  if (
    CONFIG.groups.some(group => {
      return group.share < 0 || group.share > 1;
    })
  ) {
    throw new Error("Доли групп должны находиться между 0 и 1.");
  }

  if (
    CONFIG.study.minSampleSize < 1 ||
    CONFIG.study.minSampleSize > CONFIG.populationSize
  ) {
    throw new Error("Проверьте минимальный размер выборки.");
  }

  if (
    CONFIG.study.defaultBuckets < CONFIG.study.minBuckets ||
    CONFIG.study.defaultBuckets > CONFIG.study.maxBuckets
  ) {
    throw new Error("Проверьте число корзин по умолчанию.");
  }

  const steps =
    (CONFIG.water.max - CONFIG.water.min) /
    CONFIG.study.boundaryStep;

  if (
    CONFIG.study.boundaryStep <= 0 ||
    Math.abs(steps - Math.round(steps)) > 1e-8 ||
    steps < CONFIG.study.maxBuckets
  ) {
    throw new Error(
      "Диапазон воды должен делиться на boundaryStep " +
      "и содержать достаточно шагов для всех корзин."
    );
  }

  if (
    CONFIG.demoPerson.comfortMin < CONFIG.water.min ||
    CONFIG.demoPerson.comfortMax > CONFIG.water.max ||
    CONFIG.demoPerson.comfortMin > CONFIG.demoPerson.comfortMax
  ) {
    throw new Error("Проверьте диапазон демонстрационного человека.");
  }
}

function configureInputs() {
  ui.demoWater.min = CONFIG.water.min;
  ui.demoWater.max = CONFIG.water.max;
  ui.demoWater.step = 0.01;

  ui.demoWater.value = clamp(
    CONFIG.demoPerson.initialWater,
    CONFIG.water.min,
    CONFIG.water.max
  );

  ui.sampleSize.min = CONFIG.study.minSampleSize;
  ui.sampleSize.max = CONFIG.populationSize;
  ui.sampleSize.step = 1;

  ui.sampleSize.value = clamp(
    CONFIG.study.defaultSampleSize,
    CONFIG.study.minSampleSize,
    CONFIG.populationSize
  );

  ui.minComfort.min = CONFIG.quality.min;
  ui.minComfort.max = CONFIG.quality.max;
  ui.minComfort.step = 1;
  ui.minComfort.value = CONFIG.study.defaultMinComfort;

  ui.bucketCount.min = CONFIG.study.minBuckets;
  ui.bucketCount.max = CONFIG.study.maxBuckets;
  ui.bucketCount.step = 1;
  ui.bucketCount.value = CONFIG.study.defaultBuckets;

  ui.groupFilter.value = "all";

  updateInputLabels();
}

function updateInputLabels() {
  const sampleCount = Number(ui.sampleSize.value);

  ui.sampleSizeValue.textContent =
    `${sampleCount} ${pluralPeople(sampleCount)}`;

  ui.minComfortValue.textContent =
    formatNumber(Number(ui.minComfort.value));

  ui.bucketCountValue.textContent =
    ui.bucketCount.value;
}

function readAnalysisSettings() {
  return {
    group: ui.groupFilter.value,
    minComfort: Number(ui.minComfort.value),

    boundaries: state.boundaryIndices.map(
      boundaryIndexToWater
    )
  };
}

/*
  ============================================================
  ОБЩИЙ SVG-ГРАФИК
  ============================================================
*/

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

function graphAxesMarkup(graph, coordinates, compact = false) {
  const yTicks = compact
    ? [0, 50, 100]
    : [0, 25, 50, 75, 100];

  const xTicks = [
    CONFIG.water.min,
    1,
    2,
    3,
    CONFIG.water.max
  ]
    .filter((value, index, items) => {
      return (
        value >= CONFIG.water.min &&
        value <= CONFIG.water.max &&
        items.indexOf(value) === index
      );
    })
    .sort((a, b) => a - b);

  const horizontal = yTicks
    .filter(value => {
      return (
        value >= CONFIG.quality.min &&
        value <= CONFIG.quality.max
      );
    })
    .map(value => {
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
    })
    .join("");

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

    ${
      compact
        ? `
          <text
            class="graph-axis-title"
            x="${graph.width - 4}"
            y="${graph.height - 2}"
            text-anchor="end"
          >Вода, л</text>

          <text
            class="graph-axis-title"
            x="${graph.left + 4}"
            y="${graph.top + 12}"
          >Комфорт</text>
        `
        : `
          <text
            class="graph-axis-title"
            x="${graph.left + coordinates.plotWidth / 2}"
            y="${graph.height - 5}"
            text-anchor="middle"
          >Вода, л/день</text>

          <text
            class="graph-axis-title"
            transform="translate(
              15
              ${graph.top + coordinates.plotHeight / 2}
            ) rotate(-90)"
            text-anchor="middle"
          >Комфорт жизни</text>
        `
    }
  `;
}

/*
  Координата человека — центр фигурки.
  После применения совета несколько фигурок могут наложиться:
  это настоящие одинаковые или близкие координаты, без jitter.
*/

function graphPersonMarkup({
  person,
  graph,
  coordinates,
  water,
  quality,
  colorClass,
  dataAttribute,
  selected = false,
  extraLabel = ""
}) {
  const x = coordinates.x(water) - graph.personWidth / 2;
  const y = coordinates.y(quality) - graph.personHeight / 2;

  const selectedClass = selected
    ? "graph-person--selected"
    : "";

  return `
    <use
      href="#person-symbol"
      class="graph-person ${colorClass} ${selectedClass}"
      ${dataAttribute}="${person.id}"
      x="${x}"
      y="${y}"
      width="${graph.personWidth}"
      height="${graph.personHeight}"
      tabindex="0"
      role="button"
      aria-label="Человек ${person.id}: ${
        formatNumber(water, 2)
      } литра, комфорт ${
        formatNumber(quality)
      }. ${extraLabel}"
    >
      <title>
        Человек №${person.id}:
        ${formatNumber(water, 2)} л,
        комфорт ${formatNumber(quality)}
      </title>
    </use>
  `;
}

function bindSvgPersonEvents(container, attribute, onShow, onSelect) {
  container.querySelectorAll(`[${attribute}]`).forEach(item => {
    const personId = Number(item.getAttribute(attribute));

    item.addEventListener("mouseenter", () => {
      onShow(personId);
    });

    item.addEventListener("focus", () => {
      onShow(personId);
    });

    item.addEventListener("click", () => {
      onSelect(personId);
    });

    item.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        onSelect(personId);
      }
    });
  });
}

/*
  ============================================================
  ПРИМЕР ОДНОГО ЧЕЛОВЕКА
  ============================================================
*/

function renderDemo() {
  const person = CONFIG.demoPerson;
  const water = Number(ui.demoWater.value);
  const quality = qualityAtWater(person, water);

  const graph = CONFIG.graphs.demo;
  const coordinates = graphCoordinates(graph);

  ui.demoWaterValue.textContent =
    `${formatNumber(water, 2)} л/день`;

  ui.demoStats.innerHTML = `
    <div class="demo-stat">
      <strong>${formatNumber(quality)}</strong>
      <span>комфорт из 100</span>
    </div>

    <div class="demo-stat">
      <strong>
        ${formatNumber(person.comfortMin, 2)}–${formatNumber(person.comfortMax, 2)}
      </strong>
      <span>личный диапазон, л</span>
    </div>
  `;

  ui.demoPerson.classList.remove(
    "demo-person--low",
    "demo-person--comfort",
    "demo-person--high"
  );

  if (water < person.comfortMin) {
    ui.demoPerson.classList.add("demo-person--low");
    ui.demoStatus.textContent = "Ниже диапазона";

    ui.demoExplanation.textContent =
      `Потребление ниже диапазона. ` +
      `Коэффициент снижения: ${formatNumber(person.penaltyBelow)}.`;
  } else if (water > person.comfortMax) {
    ui.demoPerson.classList.add("demo-person--high");
    ui.demoStatus.textContent = "Выше диапазона";

    ui.demoExplanation.textContent =
      `Потребление выше диапазона. ` +
      `Коэффициент снижения: ${formatNumber(person.penaltyAbove)}.`;
  } else {
    ui.demoPerson.classList.add("demo-person--comfort");
    ui.demoStatus.textContent = "В диапазоне";

    ui.demoExplanation.textContent =
      "Потребление внутри диапазона: штраф за воду равен нулю.";
  }

  ui.demoPerson.setAttribute(
    "aria-label",
    `${ui.demoStatus.textContent}. Комфорт ${formatNumber(quality)} из 100.`
  );

  const curvePoints = [];
  const steps = 100;

  for (let i = 0; i <= steps; i++) {
    const value =
      CONFIG.water.min +
      (CONFIG.water.max - CONFIG.water.min) * i / steps;

    curvePoints.push(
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
      aria-label="Зависимость комфорта от потребления воды"
    >
      <rect
        class="graph-comfort-zone"
        x="${zoneX}"
        y="${graph.top}"
        width="${zoneWidth}"
        height="${coordinates.plotHeight}"
      />

      ${graphAxesMarkup(graph, coordinates, true)}

      <polyline
        class="graph-curve"
        points="${curvePoints.join(" ")}"
      />

      <circle
        class="graph-demo-point"
        cx="${coordinates.x(water)}"
        cy="${coordinates.y(quality)}"
        r="6"
      />
    </svg>
  `;
}

/*
  ============================================================
  ПОПУЛЯЦИЯ
  ============================================================
*/

function riskDescription(person) {
  const risks = [];

  if (person.highRiskBelow) {
    risks.push("ниже диапазона");
  }

  if (person.highRiskAbove) {
    risks.push("выше диапазона");
  }

  return risks.length > 0
    ? `Высокая чувствительность: ${risks.join(" и ")}`
    : "Высокой чувствительности нет";
}

function personDetailMarkup(person) {
  return `
    <strong>Человек №${person.id} · ${person.groupName}</strong>

    <p>
      Обычно пьёт:
      <strong>${formatNumber(person.usualWater, 2)} л/день</strong>.
      Комфорт:
      <strong>${formatNumber(person.qualityBefore)} / 100</strong>.
    </p>

    <p>
      Личный диапазон:
      ${formatNumber(person.comfortMin, 2)}–${formatNumber(person.comfortMax, 2)} л.
    </p>

    <p>
      Коэффициент ниже диапазона:
      ${formatNumber(person.penaltyBelow, 2)};
      выше диапазона:
      ${formatNumber(person.penaltyAbove, 2)}.
      ${riskDescription(person)}.
    </p>
  `;
}

function renderPopulationSummary() {
  const people = state.population;

  const highRiskCount = people.filter(person => {
    return person.highRiskBelow || person.highRiskAbove;
  }).length;

  ui.populationSummary.innerHTML = [
    statMarkup(
      people.length,
      "человек в популяции"
    ),

    statMarkup(
      `${formatNumber(
        average(people.map(person => person.usualWater)),
        2
      )} л`,
      "среднее привычное потребление"
    ),

    statMarkup(
      highRiskCount,
      "человек с высокой чувствительностью"
    )
  ].join("");
}

function populationColorClass(person) {
  if (
    ui.showRisksToggle.checked &&
    (person.highRiskBelow || person.highRiskAbove)
  ) {
    return "high-risk";
  }

  return person.groupId === CONFIG.groups[0].id
    ? "group-a"
    : "group-b";
}

function populationLegendMarkup() {
  return `
    <div class="visual-legend">
      <span class="group-a">
        ${personIcon()} ${CONFIG.groups[0].name}
      </span>

      <span class="group-b">
        ${personIcon()} ${CONFIG.groups[1].name}
      </span>

      ${
        ui.showRisksToggle.checked
          ? `
            <span class="high-risk">
              ${personIcon()} Высокая чувствительность
            </span>
          `
          : ""
      }
    </div>
  `;
}

function renderPopulationGraph() {
  const graph = CONFIG.graphs.population;
  const coordinates = graphCoordinates(graph);

  const people = state.population.map(person => {
    return graphPersonMarkup({
      person,
      graph,
      coordinates,
      water: person.usualWater,
      quality: person.qualityBefore,
      colorClass: populationColorClass(person),
      dataAttribute: "data-population-person-id",
      selected: person.id === state.selectedPopulationPersonId
    });
  }).join("");

  ui.populationVisualization.innerHTML = `
    <div class="graph-wrap">
      <svg
        class="population-graph"
        viewBox="0 0 ${graph.width} ${graph.height}"
        role="group"
        aria-label="График популяции"
      >
        ${graphAxesMarkup(graph, coordinates)}
        ${people}
      </svg>
    </div>

    ${populationLegendMarkup()}
  `;

  bindSvgPersonEvents(
    ui.populationVisualization,
    "data-population-person-id",
    showPopulationPerson,
    selectPopulationPerson
  );
}

function renderPopulationTiles() {
  ui.populationVisualization.innerHTML = `
    <div class="people-grid" id="population-tiles"></div>
    ${populationLegendMarkup()}
  `;

  const grid = document.querySelector("#population-tiles");

  for (const person of state.population) {
    const button = document.createElement("button");

    button.type = "button";
    button.className =
      `person-button ${populationColorClass(person)}`;

    button.dataset.personId = person.id;
    button.innerHTML = personIcon();

    if (person.id === state.selectedPopulationPersonId) {
      button.classList.add("person-button--selected");
    }

    button.setAttribute(
      "aria-label",
      `Человек ${person.id}, ` +
      `${formatNumber(person.usualWater, 2)} литра, ` +
      `комфорт ${formatNumber(person.qualityBefore)}`
    );

    button.addEventListener("mouseenter", () => {
      showPopulationPerson(person.id);
    });

    button.addEventListener("focus", () => {
      showPopulationPerson(person.id);
    });

    button.addEventListener("click", () => {
      selectPopulationPerson(person.id);
    });

    grid.appendChild(button);
  }
}

function showPopulationPerson(personId) {
  const person = state.population.find(
    item => item.id === personId
  );

  if (!person) return;

  ui.populationDetail.innerHTML = personDetailMarkup(person);
}

function selectPopulationPerson(personId) {
  state.selectedPopulationPersonId = personId;
  showPopulationPerson(personId);

  ui.populationVisualization
    .querySelectorAll("[data-population-person-id]")
    .forEach(item => {
      item.classList.toggle(
        "graph-person--selected",
        Number(item.getAttribute("data-population-person-id")) === personId
      );
    });

  ui.populationVisualization
    .querySelectorAll("[data-person-id]")
    .forEach(item => {
      item.classList.toggle(
        "person-button--selected",
        Number(item.dataset.personId) === personId
      );
    });
}

function renderPopulationVisualization() {
  const isGraph = state.populationView === "graph";

  ui.populationGraphButton.setAttribute(
    "aria-pressed",
    String(isGraph)
  );

  ui.populationTilesButton.setAttribute(
    "aria-pressed",
    String(!isGraph)
  );

  if (isGraph) {
    renderPopulationGraph();
  } else {
    renderPopulationTiles();
  }
}

/*
  ============================================================
  ВЫБОРКА И ГРАНИЦЫ
  ============================================================
*/

function takeNewSample() {
  state.sampleOrder = shuffle(
    state.population,
    state.random
  );

  state.sampleNumber += 1;
  updateSampleSize();
}

function updateSampleSize() {
  const size = Number(ui.sampleSize.value);

  state.sample = state.sampleOrder.slice(0, size);

  ui.studyPersonDetail.textContent =
    "Наведите на фигурку, чтобы увидеть участника.";

  renderAnalysis();
}

function resetBoundaries() {
  state.boundaryIndices = evenlySpacedBoundaryIndices(
    Number(ui.bucketCount.value)
  );

  renderBoundaryControls();
  updateStudyStage();
}

function boundaryLimits(index) {
  const previous = index === 0
    ? 0
    : state.boundaryIndices[index - 1];

  const next = index === state.boundaryIndices.length - 1
    ? boundaryStepCount()
    : state.boundaryIndices[index + 1];

  return {
    min: previous + 1,
    max: next - 1
  };
}

/*
  Важно: min и max каждого ползунка пересчитываются после
  движения любой границы. Браузер не даст перетащить границу
  на соседнюю или за неё.
*/

function syncBoundaryControls() {
  const inputs = ui.boundaryControls.querySelectorAll(
    "[data-boundary-index]"
  );

  inputs.forEach(input => {
    const index = Number(input.dataset.boundaryIndex);
    const limits = boundaryLimits(index);

    input.min = limits.min;
    input.max = limits.max;
    input.value = state.boundaryIndices[index];

    input.disabled =
      state.studyStage < 3 ||
      Boolean(state.publishedAnalysis);

    const valueLabel = ui.boundaryControls.querySelector(
      `[data-boundary-value="${index}"]`
    );

    valueLabel.textContent =
      `${formatNumber(
        boundaryIndexToWater(state.boundaryIndices[index]),
        2
      )} л`;

    input.setAttribute(
      "aria-valuetext",
      `${formatNumber(
        boundaryIndexToWater(state.boundaryIndices[index]),
        2
      )} литра`
    );
  });
}

function renderBoundaryControls() {
  ui.boundaryControls.innerHTML = "";

  state.boundaryIndices.forEach((boundaryIndex, index) => {
    const label = document.createElement("label");
    label.className = "range-field";

    const header = document.createElement("span");
    header.className = "range-label";

    const name = document.createElement("span");
    name.textContent = `Граница ${index + 1}`;

    const value = document.createElement("strong");
    value.dataset.boundaryValue = index;

    header.append(name, value);

    const input = document.createElement("input");
    input.type = "range";
    input.step = 1;
    input.dataset.boundaryIndex = index;

    input.setAttribute(
      "aria-label",
      `Граница корзин ${index + 1}`
    );

    input.addEventListener("input", () => {
      const limits = boundaryLimits(index);

      state.boundaryIndices[index] = clamp(
        Number(input.value),
        limits.min,
        limits.max
      );

      syncBoundaryControls();
      renderAnalysis();
    });

    label.append(header, input);
    ui.boundaryControls.appendChild(label);
  });

  syncBoundaryControls();
}

function updateStudyStage() {
  const locked = Boolean(state.publishedAnalysis);
  const stage = state.studyStage;

  const stepElements = [
    ui.sampleStep,
    ui.bucketStep,
    ui.boundaryStep
  ];

  stepElements.forEach((element, index) => {
    const step = index + 1;

    element.classList.toggle(
      "is-active",
      !locked && stage === step
    );

    element.classList.toggle(
      "is-locked",
      stage < step
    );
  });

  ui.sampleSize.disabled = locked;
  ui.resampleButton.disabled = locked;
  ui.confirmSampleButton.disabled = locked || stage > 1;

  ui.bucketCount.disabled = locked || stage < 2;
  ui.confirmBucketsButton.disabled = locked || stage < 2 || stage > 2;

  ui.resetBucketsButton.disabled = locked || stage < 3;
  ui.confirmBoundariesButton.disabled = locked || stage < 3 || stage > 3;

  ui.groupFilter.disabled = locked;
  ui.minComfort.disabled = locked;
  ui.resetFiltersButton.disabled = locked;

  syncBoundaryControls();

  ui.studyCalculation.hidden = stage < 4;
  ui.publishButton.hidden = stage < 4;
}

/*
  ============================================================
  ИССЛЕДОВАНИЕ: ГРАФИК И РЕЗУЛЬТАТЫ
  ============================================================
*/

function bucketLabel(bucket) {
  const from = formatNumber(bucket.from, 2);
  const to = formatNumber(bucket.to, 2);

  return bucket.isLast
    ? `${from}–${to} л включительно`
    : `${from}–менее ${to} л`;
}

function renderStudyGraph(analysis, settings) {
  const graph = CONFIG.graphs.study;
  const coordinates = graphCoordinates(graph);

  const includedIds = new Set(
    analysis.people.map(person => person.id)
  );

  /*
    Границы видны начиная со второго шага, когда выбрано
    число корзин. Двигать их можно с третьего шага.
  */
  const boundaries = state.studyStage >= 2
    ? settings.boundaries.map(value => {
        const x = coordinates.x(value);

        return `
          <line
            class="graph-boundary"
            x1="${x}"
            y1="${graph.top}"
            x2="${x}"
            y2="${graph.top + coordinates.plotHeight}"
          />
        `;
      }).join("")
    : "";

  const people = state.sample.map(person => {
    const included = includedIds.has(person.id);

    const groupClass =
      person.groupId === CONFIG.groups[0].id
        ? "group-a"
        : "group-b";

    return graphPersonMarkup({
      person,
      graph,
      coordinates,
      water: person.usualWater,
      quality: person.qualityBefore,

      colorClass: included
        ? groupClass
        : `${groupClass} graph-person--excluded`,

      dataAttribute: "data-study-person-id",

      extraLabel: included
        ? "Включён в анализ."
        : "Исключён отбором."
    });
  }).join("");

  ui.studyVisualization.innerHTML = `
    <svg
      class="study-graph"
      viewBox="0 0 ${graph.width} ${graph.height}"
      role="group"
      aria-label="Выборка и границы корзин"
    >
      ${graphAxesMarkup(graph, coordinates, true)}
      ${boundaries}
      ${people}
    </svg>

    <div class="visual-legend">
      <span class="group-a">
        ${personIcon()} Группа А
      </span>

      <span class="group-b">
        ${personIcon()} Группа Б
      </span>

      <span class="outcome-unchanged">
        ${personIcon()} Исключены отбором
      </span>
    </div>
  `;

  function show(personId) {
    const person = state.sample.find(
      item => item.id === personId
    );

    if (!person) return;

    const included = includedIds.has(person.id);

    ui.studyPersonDetail.textContent =
      `№${person.id} · ${person.groupName} · ` +
      `${formatNumber(person.usualWater, 2)} л · ` +
      `комфорт ${formatNumber(person.qualityBefore)} · ` +
      `${included ? "в анализе" : "исключён отбором"}`;
  }

  bindSvgPersonEvents(
    ui.studyVisualization,
    "data-study-person-id",
    show,
    show
  );
}

function renderBucketTable(analysis) {
  ui.bucketTable.innerHTML = analysis.buckets.map(bucket => {
    const isWinner =
      analysis.winner &&
      bucket.index === analysis.winner.index;

    const winnerClass = isWinner
      ? "bucket-row--winner"
      : "";

    const eligibility =
      bucket.count < CONFIG.study.minimumPeoplePerBucket
        ? " · мало людей"
        : "";

    return `
      <div class="bucket-row ${winnerClass}">
        <span>${bucketLabel(bucket)}</span>
        <span>${bucket.count} чел.${eligibility}</span>
        <strong>комфорт ${formatNumber(bucket.meanQuality)}</strong>
      </div>
    `;
  }).join("");
}

function renderAnalysis() {
  updateInputLabels();

  const settings = readAnalysisSettings();
  const analysis = analyze(state.sample, settings);

  state.analysis = analysis;

  ui.sampleNumber.textContent =
    `Выборка №${state.sampleNumber}`;

  ui.analysisSummary.innerHTML = [
    studyStatMarkup(
      `${analysis.people.length} / ${state.sample.length}`,
      "в анализе / в выборке"
    ),

    studyStatMarkup(
      analysis.meanWater === null
        ? "—"
        : `${formatNumber(analysis.meanWater, 2)} л`,
      "средняя вода"
    ),

    studyStatMarkup(
      formatNumber(analysis.meanQuality),
      "средний комфорт"
    ),

    studyStatMarkup(
      formatNumber(analysis.correlation, 2),
      "корреляция Пирсона"
    )
  ].join("");

  renderStudyGraph(analysis, settings);
  renderBucketTable(analysis);

  if (!analysis.winner) {
    ui.studyConclusion.textContent =
      `Ни в одной корзине нет хотя бы ` +
      `${CONFIG.study.minimumPeoplePerBucket} участников. ` +
      `Измените выборку, отбор или границы.`;

    ui.publishButton.disabled = true;

    ui.publishHint.textContent = state.studyStage >= 4
      ? "Для публикации нужна хотя бы одна подходящая корзина."
      : "";

    return;
  }

  ui.studyConclusion.innerHTML = `
    Самый высокий средний комфорт среди подходящих корзин —
    <strong>${formatNumber(analysis.winner.meanQuality)}</strong>
    в диапазоне <strong>${bucketLabel(analysis.winner)}</strong>.
    В нём ${analysis.winner.count}
    ${pluralPeople(analysis.winner.count)}.
    Середина диапазона —
    <strong>${formatNumber(analysis.recommendation, 2)} л</strong>.
  `;

  ui.publishButton.disabled =
    state.studyStage < 4 ||
    Boolean(state.publishedAnalysis);

  if (state.publishedAnalysis) {
    ui.publishHint.textContent = "Результат исследования опубликован.";
  } else if (state.studyStage >= 4) {
    ui.publishHint.textContent =
      "При публикации текущие выборка и настройки фиксируются.";
  } else {
    ui.publishHint.textContent = "";
  }
}

/*
  ============================================================
  ПУБЛИКАЦИЯ И КАРУСЕЛЬ
  ============================================================
*/

function renderPublication() {
  const published = state.publishedAnalysis;
  const winner = published.winner;

  const range = bucketLabel(winner);
  const mean = formatNumber(winner.meanQuality);
  const amount = formatNumber(published.recommendation, 2);

  ui.researchHeadline.textContent =
    "Потребление воды и комфорт жизни: результаты наблюдения";

  ui.researchText.textContent =
    `В анализ вошли ${published.peopleCount} ` +
    `${pluralPeople(published.peopleCount)}. ` +
    `Среди корзин с достаточным числом участников ` +
    `наибольший средний комфорт — ${mean} — наблюдался ` +
    `в диапазоне ${range}. В корзине было ${winner.count} ` +
    `${pluralPeople(winner.count)}. Исследование не проверяло ` +
    `последствия изменения потребления.`;

  /*
    Научпоп-ступень намеренно немного сокращает исходную
    формулировку, но не утверждает неподтверждённого направления.
  */
  ui.scienceHeadline.textContent =
    `В исследовании самый высокий средний комфорт ` +
    `оказался у группы ${range}`;

  ui.scienceText.textContent =
    `Исследователи сравнили группы с разным потреблением воды. ` +
    `Группа ${range} показала наиболее высокий средний комфорт ` +
    `среди корзин с достаточным числом участников.`;

  ui.magazineHeadline.textContent =
    `Золотое число найдено: ${amount} л воды в день!`;

  ui.magazineText.textContent =
    `Новое исследование подсказывает простой способ ` +
    `почувствовать себя лучше.`;

  ui.socialText.textContent =
    `«Раньше я всё время чувствовал себя не в своей тарелке. ` +
    `А теперь пью ${amount} л каждый день — и будто ожил! ` +
    `Всем советую попробовать».`;
}

function renderCarousel() {
  const slides = ui.carouselTrack.children;
  const total = slides.length;

  ui.carouselTrack.style.transform =
    `translateX(-${state.carouselIndex * 100}%)`;

  ui.carouselPrev.disabled = state.carouselIndex === 0;
  ui.carouselNext.disabled = state.carouselIndex === total - 1;

  ui.carouselPosition.textContent =
    `${state.carouselIndex + 1} / ${total}`;

  /*
    Скрытые слайды не попадают в дерево доступности.
  */
  Array.from(slides).forEach((slide, index) => {
    slide.setAttribute(
      "aria-hidden",
      String(index !== state.carouselIndex)
    );
  });

  ui.celebration.hidden =
    state.carouselMaxVisited < total - 1;
}

/*
  ============================================================
  ПОСЛЕДСТВИЯ И ИСТОРИИ
  ============================================================
*/

function outcomeLabel(status) {
  if (status === "better") return "Стало лучше";
  if (status === "worse") return "Стало хуже";
  return "Почти без изменений";
}

function outcomeMarkup(person) {
  return `
    <strong>Человек №${person.id} · ${person.groupName}</strong>

    <p>
      Вода:
      ${formatNumber(person.usualWater, 2)}
      → ${formatNumber(
        state.publishedAnalysis.recommendation,
        2
      )} л.
    </p>

    <p>
      Комфорт:
      ${formatNumber(person.qualityBefore)}
      → ${formatNumber(person.qualityAfter)}
      (${formatSigned(person.change)}).
      <strong>${outcomeLabel(person.status)}.</strong>
    </p>

    <p class="caption">
      Личный диапазон:
      ${formatNumber(person.comfortMin, 2)}–${formatNumber(person.comfortMax, 2)} л.
      ${riskDescription(person)}.
    </p>
  `;
}

function renderResults() {
  const outcomes = state.outcomes;

  const better = outcomes.filter(
    person => person.status === "better"
  ).length;

  const worse = outcomes.filter(
    person => person.status === "worse"
  ).length;

  const unchanged = outcomes.length - better - worse;

  const meanBefore = average(
    outcomes.map(person => person.qualityBefore)
  );

  const meanAfter = average(
    outcomes.map(person => person.qualityAfter)
  );

  ui.resultsDescription.textContent =
    `Все ${outcomes.length} ${pluralPeople(outcomes.length)} ` +
    `перешли на ${formatNumber(
      state.publishedAnalysis.recommendation,
      2
    )} л воды в день. Сравним их с теми же людьми до совета.`;

  ui.resultsSummary.innerHTML = [
    statMarkup(
      formatSigned(meanAfter - meanBefore),
      "среднее изменение комфорта"
    ),

    statMarkup(better, "стало лучше"),
    statMarkup(worse, "стало хуже"),
    statMarkup(unchanged, "почти без изменений")
  ].join("");

  /*
    Это нарративная иллюстрация, а не отдельная модель поведения
    комментаторов. Если выигравших нет, не утверждаем обратное.
  */
  if (better > 0) {
    ui.commentCard.innerHTML = `
      <strong>
        ${better} ${pluralPeople(better)} стали чувствовать себя лучше.
      </strong>

      <p>
        В нашей истории они бросились в комментарии к инфлюенсерам:
        «Да, это работает!»
      </p>
    `;
  } else {
    ui.commentCard.innerHTML = `
      <strong>В этот раз заметно лучше не стало никому.</strong>
      <p>Но совет уже разошёлся по социальным сетям.</p>
    `;
  }

  ui.modelExplanation.innerHTML = `
    <p>
      У каждого человека заранее заданы базовый комфорт,
      личный диапазон потребления и отдельные коэффициенты
      снижения комфорта ниже и выше него.
    </p>

    <p>
      Исходный комфорт рассчитывается по привычному потреблению.
      После совета мы используем ту же формулу, подставляя
      опубликованное количество воды.
    </p>

    <p>
      Исследование показывает наблюдаемую связь. Последствия
      рассчитываются по заранее заданным правилам вымышленного мира:
      само исследование их не установило.
    </p>
  `;

  renderResultsGraph();
}

function renderResultsGraph() {
  const graph = CONFIG.graphs.results;
  const coordinates = graphCoordinates(graph);

  const isAfter = state.resultsView === "after";
  const recommendation = state.publishedAnalysis.recommendation;

  const people = state.outcomes.map(person => {
    const water = isAfter
      ? recommendation
      : person.usualWater;

    const quality = isAfter
      ? person.qualityAfter
      : person.qualityBefore;

    const colorClass = isAfter
      ? `outcome-${person.status}`
      : person.groupId === CONFIG.groups[0].id
        ? "group-a"
        : "group-b";

    return graphPersonMarkup({
      person,
      graph,
      coordinates,
      water,
      quality,
      colorClass,
      dataAttribute: "data-result-person-id",
      selected: person.id === state.selectedResultPersonId,
      extraLabel: isAfter
        ? `${outcomeLabel(person.status)}.`
        : "До совета."
    });
  }).join("");

  const legend = isAfter
    ? `
      <div class="visual-legend">
        <span class="outcome-better">
          ${personIcon()} Стало лучше
        </span>

        <span class="outcome-worse">
          ${personIcon()} Стало хуже
        </span>

        <span class="outcome-unchanged">
          ${personIcon()} Почти без изменений
        </span>
      </div>
    `
    : `
      <div class="visual-legend">
        <span class="group-a">
          ${personIcon()} Группа А
        </span>

        <span class="group-b">
          ${personIcon()} Группа Б
        </span>
      </div>
    `;

  ui.resultsVisualization.innerHTML = `
    <div class="graph-wrap">
      <svg
        class="population-graph"
        viewBox="0 0 ${graph.width} ${graph.height}"
        role="group"
        aria-label="${
          isAfter
            ? "Популяция после совета"
            : "Популяция до совета"
        }"
      >
        ${graphAxesMarkup(graph, coordinates)}
        ${people}
      </svg>
    </div>

    ${legend}

    ${
      isAfter
        ? `
          <p class="caption compact">
            Все фигурки находятся на одной вертикали:
            в модели все перешли на одинаковое количество воды.
            Некоторые фигурки перекрывают друг друга.
          </p>
        `
        : ""
    }
  `;

  ui.resultsBeforeButton.setAttribute(
    "aria-pressed",
    String(!isAfter)
  );

  ui.resultsAfterButton.setAttribute(
    "aria-pressed",
    String(isAfter)
  );

  bindSvgPersonEvents(
    ui.resultsVisualization,
    "data-result-person-id",
    showResultPerson,
    selectResultPerson
  );
}

function showResultPerson(personId) {
  const person = state.outcomes.find(
    item => item.id === personId
  );

  if (!person) return;

  ui.resultPersonDetail.innerHTML = outcomeMarkup(person);
}

function selectResultPerson(personId) {
  state.selectedResultPersonId = personId;
  showResultPerson(personId);

  ui.resultsVisualization
    .querySelectorAll("[data-result-person-id]")
    .forEach(item => {
      item.classList.toggle(
        "graph-person--selected",
        Number(item.getAttribute("data-result-person-id")) === personId
      );
    });
}

function renderStories() {
  /*
    Истории выбираются только при первом нажатии на кнопку.
    При повторном отображении набор остаётся тем же.
  */
  if (!state.storyIds) {
    state.storyIds = shuffle(
      state.outcomes,
      state.random
    )
      .slice(0, Math.min(CONFIG.storiesCount, state.outcomes.length))
      .map(person => person.id);
  }

  ui.stories.innerHTML = state.storyIds.map(personId => {
    const person = state.outcomes.find(
      item => item.id === personId
    );

    return `
      <article class="profile-card">
        <div class="profile-card__header outcome-${person.status}">
          ${personIcon("profile-card__person")}
          <strong>Человек №${person.id}</strong>
        </div>

        ${outcomeMarkup(person)}
      </article>
    `;
  }).join("");
}

/*
  ============================================================
  СБРОС
  ============================================================
*/

function resetApp() {
  validateConfig();

  state = createState();
  configureInputs();

  ui.populationSection.hidden = true;
  ui.studySection.hidden = true;
  ui.publicationSection.hidden = true;
  ui.resultsSection.hidden = true;
  ui.storiesSection.hidden = true;

  ui.generateButton.disabled = false;
  ui.startStudyButton.disabled = false;
  ui.trendButton.disabled = false;
  ui.storiesButton.disabled = false;

  ui.showRisksToggle.checked = false;
  ui.extraControls.open = false;

  ui.populationDetail.textContent =
    "Выберите человека.";

  ui.studyPersonDetail.textContent =
    "Наведите на фигурку, чтобы увидеть участника.";

  ui.resultPersonDetail.textContent =
    "Выберите человека на графике.";

  ui.publishHint.textContent = "";

  renderDemo();
  renderBoundaryControls();
  updateStudyStage();
  renderCarousel();
}

/*
  ============================================================
  СОБЫТИЯ: ДЕМОНСТРАЦИЯ И ПОПУЛЯЦИЯ
  ============================================================
*/

ui.demoWater.addEventListener("input", renderDemo);

ui.generateButton.addEventListener("click", () => {
  state.population = createPopulation(state.random);

  renderPopulationSummary();
  renderPopulationVisualization();

  ui.generateButton.disabled = true;
  revealAndScroll(ui.populationSection);
});

ui.populationGraphButton.addEventListener("click", () => {
  state.populationView = "graph";
  renderPopulationVisualization();
});

ui.populationTilesButton.addEventListener("click", () => {
  state.populationView = "tiles";
  renderPopulationVisualization();
});

ui.showRisksToggle.addEventListener("change", () => {
  renderPopulationVisualization();
});

/*
  ============================================================
  СОБЫТИЯ: ИССЛЕДОВАНИЕ
  ============================================================
*/

ui.startStudyButton.addEventListener("click", () => {
  takeNewSample();

  ui.startStudyButton.disabled = true;
  updateStudyStage();
  revealAndScroll(ui.studySection);
});

ui.sampleSize.addEventListener("input", () => {
  updateInputLabels();

  if (state.sampleOrder.length > 0) {
    updateSampleSize();
  }
});

ui.resampleButton.addEventListener("click", takeNewSample);

ui.confirmSampleButton.addEventListener("click", () => {
  state.studyStage = 2;
  updateStudyStage();
  renderAnalysis();
});

ui.bucketCount.addEventListener("input", () => {
  resetBoundaries();
  renderAnalysis();
});

ui.confirmBucketsButton.addEventListener("click", () => {
  state.studyStage = 3;
  updateStudyStage();
  renderAnalysis();
});

ui.resetBucketsButton.addEventListener("click", () => {
  resetBoundaries();
  renderAnalysis();
});

ui.confirmBoundariesButton.addEventListener("click", () => {
  state.studyStage = 4;
  updateStudyStage();
  renderAnalysis();
});

ui.groupFilter.addEventListener("change", renderAnalysis);
ui.minComfort.addEventListener("input", renderAnalysis);

ui.resetFiltersButton.addEventListener("click", () => {
  ui.groupFilter.value = "all";
  ui.minComfort.value = CONFIG.study.defaultMinComfort;
  renderAnalysis();
});

ui.publishButton.addEventListener("click", () => {
  const settings = readAnalysisSettings();
  const analysis = analyze(state.sample, settings);

  if (!analysis.winner || state.studyStage < 4) {
    renderAnalysis();
    return;
  }

  state.publishedAnalysis = {
    settings: {
      ...settings,
      boundaries: [...settings.boundaries]
    },

    recommendation: analysis.recommendation,
    peopleCount: analysis.people.length,

    winner: {
      index: analysis.winner.index,
      from: analysis.winner.from,
      to: analysis.winner.to,
      isLast: analysis.winner.isLast,
      count: analysis.winner.count,
      meanQuality: analysis.winner.meanQuality,
      meanWater: analysis.winner.meanWater
    },

    sampleNumber: state.sampleNumber,
    sampleSize: state.sample.length
  };

  updateStudyStage();
  renderAnalysis();
  renderPublication();

  state.carouselIndex = 0;
  state.carouselMaxVisited = 0;
  renderCarousel();

  revealAndScroll(ui.publicationSection);
});

/*
  ============================================================
  СОБЫТИЯ: КАРУСЕЛЬ И ПОСЛЕДСТВИЯ
  ============================================================
*/

ui.carouselPrev.addEventListener("click", () => {
  state.carouselIndex = Math.max(
    0,
    state.carouselIndex - 1
  );

  renderCarousel();
});

ui.carouselNext.addEventListener("click", () => {
  const lastIndex = ui.carouselTrack.children.length - 1;

  state.carouselIndex = Math.min(
    lastIndex,
    state.carouselIndex + 1
  );

  state.carouselMaxVisited = Math.max(
    state.carouselMaxVisited,
    state.carouselIndex
  );

  renderCarousel();
});

ui.trendButton.addEventListener("click", () => {
  state.outcomes = calculateOutcomes(
    state.population,
    state.publishedAnalysis.recommendation
  );

  state.resultsView = "before";
  state.selectedResultPersonId = null;

  renderResults();

  ui.trendButton.disabled = true;
  revealAndScroll(ui.resultsSection);
});

ui.resultsBeforeButton.addEventListener("click", () => {
  state.resultsView = "before";
  renderResultsGraph();
});

ui.resultsAfterButton.addEventListener("click", () => {
  state.resultsView = "after";
  renderResultsGraph();
});

ui.storiesButton.addEventListener("click", () => {
  renderStories();

  ui.storiesButton.disabled = true;
  revealAndScroll(ui.storiesSection);
});

ui.restartButton.addEventListener("click", () => {
  resetApp();

  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;

  window.scrollTo({
    top: 0,
    behavior: reducedMotion ? "auto" : "smooth"
  });
});

resetApp();
