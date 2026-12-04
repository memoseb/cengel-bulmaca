(() => {
  'use strict';

  const STORAGE_KEY = 'cengel_usta_v1';
  const PUZZLES = window.PUZZLES || [];

  const VALID_TR_SET = new Set('ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ'.split(''));

  const TR_UPPER_MAP = {
    i: 'İ', 'ı': 'I', 'ç': 'Ç', 'ğ': 'Ğ', 'ö': 'Ö', 'ş': 'Ş', 'ü': 'Ü',
    'â': 'A', 'Â': 'A', 'î': 'İ', 'Î': 'İ', 'û': 'U', 'Û': 'U'
  };

  function toTrUpper(ch) {
    if (!ch) return '';
    const norm = ch.normalize ? ch.normalize('NFC') : ch;
    if (VALID_TR_SET.has(norm)) return norm;
    if (TR_UPPER_MAP[norm]) return TR_UPPER_MAP[norm];
    const up = norm.toUpperCase();
    return VALID_TR_SET.has(up) ? up : '';
  }

  const ARROW_GLYPHS = {
    R: '→',
    D: '↓',
    TR: '↳',
    LD: '↴',
    BR: '↱',
    RD: '↲'
  };

  const TR_MONTHS = ['OCA', 'ŞUB', 'MAR', 'NİS', 'MAY', 'HAZ', 'TEM', 'AĞU', 'EYL', 'EKİ', 'KAS', 'ARA'];

  const TIER_INFO = {
    1: { name: 'Kolay', size: '7×7', reward: 25, baseScore: 200 },
    2: { name: 'Orta', size: '13×13', reward: 45, baseScore: 450 },
    3: { name: 'Zor', size: '22×22', reward: 85, baseScore: 900 },
    4: { name: 'Uzman', size: '39×39', reward: 150, baseScore: 1600 }
  };

  const BADGE_DEFS = [
    { id: 'first_win', ico: '🌱', name: 'İlk Adım', desc: '1 bulmaca çöz' },
    { id: 'ten_wins', ico: '🔥', name: 'Hız Kazandın', desc: '10 bulmaca çöz' },
    { id: 'twentyfive_wins', ico: '🥉', name: 'Çeyrek Usta', desc: '25 bulmaca çöz' },
    { id: 'fifty_wins', ico: '🥈', name: 'Yarı Yol', desc: '50 bulmaca çöz' },
    { id: 'hundred_wins', ico: '👑', name: 'Büyük Usta', desc: '100 bulmacayı bitir' },
    { id: 'tier1_done', ico: '🌿', name: 'Kolay Şampiyonu', desc: '25 Kolay bölümü bitir' },
    { id: 'tier2_done', ico: '☀️', name: 'Orta Ustası', desc: '25 Orta bölümü bitir' },
    { id: 'tier3_done', ico: '⛰️', name: 'Zor Fatihi', desc: '25 Zor bölümü bitir' },
    { id: 'tier4_done', ico: '💎', name: 'Uzman Efsanesi', desc: '25 Uzman bölümü bitir' },
    { id: 'flawless', ico: '🎯', name: 'Kusursuz Çözüm', desc: 'Jokersiz 3 yıldız al' },
    { id: 'speedster', ico: '⚡', name: 'Hızlı Parmak', desc: '90 sn altında bitir' },
    { id: 'word_hunter', ico: '📚', name: 'Kelime Avcısı', desc: '100 kelime tamamla' }
  ];

  // ==================== AUDIO ENGINE (WEB AUDIO API) ====================
  const Sound = {
    ctx: null,
    init() {
      if (!this.ctx && (window.AudioContext || window.webkitAudioContext)) {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    },
    tone(freq, dur, type = 'sine', gainVal = 0.08, delay = 0) {
      if (!state.settings.sound) return;
      try {
        this.init();
        if (!this.ctx) return;
        const now = this.ctx.currentTime + delay;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + dur + 0.02);
      } catch (_) {}
    },
    tap() { this.tone(540, 0.045, 'triangle', 0.06); },
    del() { this.tone(310, 0.055, 'sine', 0.05); },
    joker() {
      this.tone(660, 0.09, 'sine', 0.08, 0);
      this.tone(880, 0.14, 'sine', 0.08, 0.07);
    },
    error() {
      this.tone(210, 0.12, 'sawtooth', 0.05, 0);
      this.tone(175, 0.16, 'sawtooth', 0.04, 0.09);
    },
    word() {
      this.tone(523.25, 0.11, 'triangle', 0.08, 0);
      this.tone(659.25, 0.11, 'triangle', 0.08, 0.07);
      this.tone(783.99, 0.18, 'triangle', 0.09, 0.14);
    },
    victory() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, idx) => this.tone(n, 0.24, 'triangle', 0.1, idx * 0.09));
    }
  };

  function vibrate(ms = 12) {
    if (!state.settings.haptic) return;
    const capHaptics = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Haptics;
    if (capHaptics) {
      try {
        if (Array.isArray(ms) || ms >= 25) capHaptics.impact({ style: 'MEDIUM' }).catch(() => {});
        else capHaptics.impact({ style: 'LIGHT' }).catch(() => {});
        return;
      } catch (_) {}
    }
    if (navigator.vibrate) {
      try { navigator.vibrate(ms); } catch (_) {}
    }
  }

  // ==================== PERSISTENT STATE ====================
  function todayKey() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function defaultState() {
    return {
      coins: 250,
      totalScore: 0,
      streak: 1,
      bestStreak: 1,
      lastPlayedDate: todayKey(),
      dailySolvedDates: {},
      currentLevelId: 1,
      settings: {
        darkMode: false,
        sound: true,
        haptic: true,
        skipFilled: true
      },
      puzzles: {},
      badges: {}
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      const def = defaultState();
      return {
        ...def,
        ...parsed,
        settings: { ...def.settings, ...(parsed.settings || {}) },
        puzzles: parsed.puzzles || {},
        badges: parsed.badges || {},
        dailySolvedDates: parsed.dailySolvedDates || {}
      };
    } catch (_) {
      return defaultState();
    }
  }

  let state = loadState();

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function updateDailyStreak() {
    const today = todayKey();
    if (state.lastPlayedDate === today) return;
    const prev = new Date(state.lastPlayedDate + 'T00:00:00');
    const now = new Date(today + 'T00:00:00');
    const diffDays = Math.round((now - prev) / 86400000);
    if (diffDays === 1) {
      state.streak = (state.streak || 0) + 1;
    } else if (diffDays > 1) {
      state.streak = 1;
    }
    if (state.streak > (state.bestStreak || 1)) {
      state.bestStreak = state.streak;
    }
    state.lastPlayedDate = today;
    saveState();
  }

  function getPuzzleSave(id) {
    const puzzle = PUZZLES.find((p) => p.id === id);
    const expectedSize = puzzle ? puzzle.size : 0;
    if (!state.puzzles[id] || (expectedSize && state.puzzles[id].size && state.puzzles[id].size !== expectedSize) || (expectedSize && !state.puzzles[id].size && expectedSize > 7)) {
      state.puzzles[id] = {
        size: expectedSize,
        grid: {},
        locked: {},
        elapsed: 0,
        jokersUsed: 0,
        solved: false,
        stars: 0,
        score: 0,
        solvedWords: {}
      };
    } else if (expectedSize && !state.puzzles[id].size) {
      state.puzzles[id].size = expectedSize;
    }
    return state.puzzles[id];
  }

  function getDailyPuzzleId() {
    const d = new Date();
    const seed = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
    return ((seed * 2654435761) >>> 0) % PUZZLES.length + 1;
  }

  // ==================== DOM REFERENCES ====================
  const $ = (id) => document.getElementById(id);

  const views = {
    home: $('view-home'),
    levels: $('view-levels'),
    stats: $('view-stats'),
    game: $('view-game')
  };

  let activeView = 'home';
  let currentFilterTier = 'all';

  // Active Game Runtime
  let currentPuzzle = null;
  let cellMap = {};       // "r,c" -> { type, solution, words:[], clues:[] }
  let letterEls = {};     // "r,c" -> DOM element (O(1) lookup for 39x39 performance)
  let cluePartEls = {};   // wordId -> DOM element
  let activeWord = null;
  let cursorR = -1;
  let cursorC = -1;
  let zoomLevel = 0;      // 0: default (auto-fit <=13, 40px >=22), 1: large, 2: compact/overview
  let isScrollableBoard = false;
  let timerHandle = null;
  let isDailySession = false;
  let toastTimer = null;
  let suppressClickAfterDrag = false;

  // ==================== HELPERS ====================
  function showToast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2100);
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function countPuzzleLetters(puzzle) {
    let total = 0;
    for (let r = 0; r < puzzle.size; r++) {
      for (let c = 0; c < puzzle.size; c++) {
        if (puzzle.grid[r][c] !== '.') total++;
      }
    }
    return total;
  }

  function getPuzzleCompletionPct(puzzle) {
    const save = state.puzzles[puzzle.id];
    if (!save) return 0;
    if (save.solved) return 100;
    const total = countPuzzleLetters(puzzle);
    if (!total) return 0;
    let filled = 0;
    for (let r = 0; r < puzzle.size; r++) {
      for (let c = 0; c < puzzle.size; c++) {
        if (puzzle.grid[r][c] !== '.' && save.grid[`${r},${c}`]) filled++;
      }
    }
    return Math.round((filled / total) * 100);
  }

  function getWordCells(word) {
    if (word._cells) return word._cells;
    const arr = [];
    const dr = word.d === 'V' ? 1 : 0;
    const dc = word.d === 'H' ? 1 : 0;
    for (let i = 0; i < word.w.length; i++) {
      arr.push({ r: word.r + i * dr, c: word.col + i * dc, ch: word.w[i] });
    }
    word._cells = arr;
    return arr;
  }

  function isWordCorrect(word, save) {
    const cells = getWordCells(word);
    return cells.every((cell) => save.grid[`${cell.r},${cell.c}`] === cell.ch);
  }

  function applyTheme() {
    const theme = state.settings.darkMode ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', theme);
    $('btnThemeToggle').textContent = state.settings.darkMode ? '☀️' : '🌙';
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', state.settings.darkMode ? '#141820' : '#B84A27');
    const capStatus = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.StatusBar;
    if (capStatus) {
      try {
        capStatus.setBackgroundColor({ color: state.settings.darkMode ? '#141820' : '#B84A27' }).catch(() => {});
        capStatus.setStyle({ style: 'DARK' }).catch(() => {});
      } catch (_) {}
    }
    $('setDarkMode').checked = !!state.settings.darkMode;
    $('setSound').checked = !!state.settings.sound;
    $('setHaptic').checked = !!state.settings.haptic;
    $('setSkipFilled').checked = !!state.settings.skipFilled;
    $('btnGameSound').textContent = state.settings.sound ? '🔊' : '🔇';
  }

  // ==================== NAVIGATION ====================
  function switchView(name) {
    if (activeView === 'game' && name !== 'game') {
      stopTimer();
    }
    activeView = name;
    Object.keys(views).forEach((k) => {
      views[k].classList.toggle('active', k === name);
    });

    const bottomNav = $('bottomNav');
    bottomNav.classList.toggle('hidden', name === 'game');
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === name);
    });

    if (name === 'home') renderHome();
    if (name === 'levels') renderLevels();
    if (name === 'stats') renderStats();
  }

  // ==================== HOME RENDERING ====================
  function findRecommendedLevel() {
    // Prefer current level if unsolved, else first unsolved
    const cur = PUZZLES.find((p) => p.id === state.currentLevelId);
    if (cur && !(state.puzzles[cur.id] && state.puzzles[cur.id].solved)) {
      return cur;
    }
    const nextUnsolved = PUZZLES.find((p) => !(state.puzzles[p.id] && state.puzzles[p.id].solved));
    return nextUnsolved || PUZZLES[PUZZLES.length - 1];
  }

  function renderHome() {
    $('homeCoins').textContent = state.coins;
    $('homeStreak').textContent = state.streak;

    const heroPuzzle = findRecommendedLevel();
    const heroPct = getPuzzleCompletionPct(heroPuzzle);
    const tierInfo = TIER_INFO[heroPuzzle.tier];

    $('heroEyebrow').textContent = heroPct > 0 && heroPct < 100 ? 'KALDIĞIN YERDEN DEVAM ET' : 'SIRADAKİ BULMACA';
    $('heroTierChip').textContent = `${tierInfo.name} • ${tierInfo.size}`;
    $('heroTitle').textContent = `#${heroPuzzle.id} ${heroPuzzle.title}`;
    $('heroMeta').textContent = `${heroPuzzle.theme} teması • ${heroPuzzle.words.length} kelime`;
    $('heroProgressFill').style.width = `${heroPct}%`;
    $('heroProgressLabel').textContent = `%${heroPct}`;
    $('heroPlayText').textContent = heroPct > 0 && heroPct < 100 ? 'Devam Et' : 'Bulmacaya Başla';
    $('btnHeroPlay').onclick = () => openPuzzle(heroPuzzle.id, false);

    // Daily Puzzle
    const now = new Date();
    const dailyId = getDailyPuzzleId();
    const dailyP = PUZZLES.find((p) => p.id === dailyId) || PUZZLES[0];
    const dailyDone = !!state.dailySolvedDates[todayKey()];
    $('dailyMonth').textContent = TR_MONTHS[now.getMonth()];
    $('dailyDay').textContent = String(now.getDate()).padStart(2, '0');
    $('dailySub').textContent = `#${dailyP.id} ${dailyP.title} (${dailyP.difficulty})`;
    $('dailyBonusTag').textContent = dailyDone ? '✓ Tamamlandı' : '+50 🪙';
    $('btnDailyPlay').textContent = dailyDone ? 'Tekrar' : 'Çöz';
    $('btnDailyPlay').onclick = () => openPuzzle(dailyP.id, true);

    // Overall stats
    let solvedCount = 0;
    let totalStars = 0;
    const tierCounts = { 1: 0, 2: 0, 3: 0, 4: 0 };

    PUZZLES.forEach((p) => {
      const sv = state.puzzles[p.id];
      if (sv && sv.solved) {
        solvedCount++;
        totalStars += sv.stars || 0;
        tierCounts[p.tier]++;
      }
    });

    $('statSolvedCount').textContent = `${solvedCount}/${PUZZLES.length}`;
    $('statStarsCount').textContent = `${totalStars}/${PUZZLES.length * 3}`;
    $('statTotalScore').textContent = state.totalScore.toLocaleString('tr-TR');

    for (let t = 1; t <= 4; t++) {
      const c = tierCounts[t];
      $(`tierCount${t}`).textContent = `${c} / 25`;
      $(`tierFill${t}`).style.width = `${(c / 25) * 100}%`;
    }
  }

  // ==================== LEVELS RENDERING ====================
  function renderLevels() {
    $('levelsCoins').textContent = state.coins;
    const grid = $('levelsGrid');
    grid.innerHTML = '';

    const filtered = currentFilterTier === 'all'
      ? PUZZLES
      : PUZZLES.filter((p) => String(p.tier) === String(currentFilterTier));

    const solvedInFilter = filtered.filter((p) => state.puzzles[p.id] && state.puzzles[p.id].solved).length;
    $('levelsSummaryText').textContent = `${solvedInFilter} / ${filtered.length} bulmaca tamamlandı`;

    const frag = document.createDocumentFragment();
    filtered.forEach((p) => {
      const sv = state.puzzles[p.id];
      const solved = !!(sv && sv.solved);
      const pct = getPuzzleCompletionPct(p);
      const stars = sv ? sv.stars || 0 : 0;

      const btn = document.createElement('button');
      btn.className = 'level-tile' + (solved ? ' is-solved' : '') + (p.id === state.currentLevelId ? ' is-current' : '');
      btn.onclick = () => openPuzzle(p.id, false);

      let rightMeta = '';
      if (solved) {
        rightMeta = `<span class="lt-stars">${'★'.repeat(stars)}<span class="star-off">${'★'.repeat(3 - stars)}</span></span>`;
      } else if (pct > 0) {
        rightMeta = `<span class="lt-pct">%${pct}</span>`;
      } else {
        rightMeta = `<span class="lt-theme">${p.size}×${p.size}</span>`;
      }

      btn.innerHTML = `
        <div class="lt-top">
          <span class="lt-num">#${p.id}</span>
          <span class="lt-tier">${p.difficulty}</span>
        </div>
        <div class="lt-title">${p.title}</div>
        <div class="lt-bottom">
          <span class="lt-theme">${p.theme}</span>
          ${rightMeta}
        </div>
      `;
      frag.appendChild(btn);
    });
    grid.appendChild(frag);
  }

  // ==================== STATS & BADGES RENDERING ====================
  function getAggregateStats() {
    let solved = 0;
    let totalStars = 0;
    let solvedWordsCount = 0;
    const byTier = { 1: 0, 2: 0, 3: 0, 4: 0 };

    PUZZLES.forEach((p) => {
      const sv = state.puzzles[p.id];
      if (!sv) return;
      if (sv.solved) {
        solved++;
        totalStars += sv.stars || 0;
        byTier[p.tier]++;
        solvedWordsCount += p.words.length;
      } else if (sv.solvedWords) {
        solvedWordsCount += Object.keys(sv.solvedWords).length;
      }
    });
    return { solved, totalStars, solvedWordsCount, byTier };
  }

  function evaluateBadges(justSolvedContext = null) {
    const agg = getAggregateStats();
    const newlyUnlocked = [];

    function unlock(id) {
      if (!state.badges[id]) {
        state.badges[id] = true;
        const def = BADGE_DEFS.find((b) => b.id === id);
        if (def) newlyUnlocked.push(def);
      }
    }

    if (agg.solved >= 1) unlock('first_win');
    if (agg.solved >= 10) unlock('ten_wins');
    if (agg.solved >= 25) unlock('twentyfive_wins');
    if (agg.solved >= 50) unlock('fifty_wins');
    if (agg.solved >= 100) unlock('hundred_wins');
    if (agg.byTier[1] >= 25) unlock('tier1_done');
    if (agg.byTier[2] >= 25) unlock('tier2_done');
    if (agg.byTier[3] >= 25) unlock('tier3_done');
    if (agg.byTier[4] >= 25) unlock('tier4_done');
    if (agg.solvedWordsCount >= 100) unlock('word_hunter');

    if (justSolvedContext) {
      if (justSolvedContext.jokersUsed === 0 && justSolvedContext.stars === 3) unlock('flawless');
      if (justSolvedContext.elapsed > 0 && justSolvedContext.elapsed <= 90) unlock('speedster');
    }

    return newlyUnlocked;
  }

  function renderStats() {
    evaluateBadges();
    const agg = getAggregateStats();
    $('stSolved').textContent = `${agg.solved} / 100`;
    $('stWords').textContent = agg.solvedWordsCount;
    $('stStars').textContent = `${agg.totalStars} / 300`;
    $('stStreak').textContent = `${state.bestStreak || 1} gün`;

    const bars = $('statsTierBars');
    bars.innerHTML = '';
    for (let t = 1; t <= 4; t++) {
      const info = TIER_INFO[t];
      const cnt = agg.byTier[t];
      const pct = Math.round((cnt / 25) * 100);
      const row = document.createElement('div');
      row.className = `tier-${t}`;
      row.innerHTML = `
        <div class="tp-row-head">
          <span>${info.name} (${info.size})</span>
          <span>${cnt} / 25 (%${pct})</span>
        </div>
        <div class="tier-bar"><div class="tier-bar-fill" style="width:${pct}%"></div></div>
      `;
      bars.appendChild(row);
    }

    const bGrid = $('badgesGrid');
    bGrid.innerHTML = '';
    let unlockedCount = 0;
    BADGE_DEFS.forEach((b) => {
      const ok = !!state.badges[b.id];
      if (ok) unlockedCount++;
      const el = document.createElement('div');
      el.className = 'badge-card' + (ok ? ' unlocked' : '');
      el.innerHTML = `
        <span class="badge-ico">${b.ico}</span>
        <span class="badge-name">${b.name}</span>
        <span class="badge-desc">${b.desc}</span>
      `;
      bGrid.appendChild(el);
    });
    $('badgeCounter').textContent = `${unlockedCount} / ${BADGE_DEFS.length}`;
  }

  // ==================== GAME ENGINE ====================
  function openPuzzle(levelId, daily = false) {
    const puzzle = PUZZLES.find((p) => p.id === levelId) || PUZZLES[0];
    currentPuzzle = puzzle;
    isDailySession = daily;
    state.currentLevelId = puzzle.id;
    zoomLevel = 0;

    getPuzzleSave(puzzle.id);
    saveState();

    // Build cell lookup map
    cellMap = {};
    for (let r = 0; r < puzzle.size; r++) {
      for (let c = 0; c < puzzle.size; c++) {
        const ch = puzzle.grid[r][c];
        cellMap[`${r},${c}`] = {
          type: ch !== '.' ? 'L' : 'B',
          solution: ch !== '.' ? ch : '',
          words: [],
          clues: []
        };
      }
    }

    puzzle.words.forEach((w) => {
      const cells = getWordCells(w);
      cells.forEach((cell) => {
        const meta = cellMap[`${cell.r},${cell.c}`];
        if (meta) meta.words.push(w);
      });
      const clueMeta = cellMap[`${w.cr},${w.cc}`];
      if (clueMeta) {
        clueMeta.type = 'C';
        clueMeta.clues.push(w);
      }
    });

    // Update header
    $('gameLevelNum').textContent = `#${puzzle.id}`;
    $('gameLevelTitle').textContent = puzzle.title;
    $('gameTierBadge').textContent = `${puzzle.difficulty} • ${puzzle.size}×${puzzle.size}`;
    $('gameCoins').textContent = state.coins;
    $('btnGameSound').textContent = state.settings.sound ? '🔊' : '🔇';

    switchView('game');
    renderBoard();

    // Focus first unsolved word
    const save = getPuzzleSave(puzzle.id);
    const firstUnsolved = puzzle.words.find((w) => !isWordCorrect(w, save)) || puzzle.words[0];
    selectWord(firstUnsolved, true, false);

    startTimer();
  }

  function startTimer() {
    stopTimer();
    const save = getPuzzleSave(currentPuzzle.id);
    $('gameTimer').textContent = formatTime(save.elapsed || 0);
    if (save.solved) return;
    timerHandle = setInterval(() => {
      if (activeView !== 'game' || !currentPuzzle) return;
      const sv = getPuzzleSave(currentPuzzle.id);
      if (sv.solved) { stopTimer(); return; }
      sv.elapsed = (sv.elapsed || 0) + 1;
      $('gameTimer').textContent = formatTime(sv.elapsed);
      if (sv.elapsed % 10 === 0) saveState();
    }, 1000);
  }

  function stopTimer() {
    if (timerHandle) {
      clearInterval(timerHandle);
      timerHandle = null;
    }
  }

  function computeBoardCellSize() {
    const vp = $('boardViewport');
    const size = currentPuzzle.size;
    const availW = Math.max(260, vp.clientWidth - 20);
    const availH = Math.max(220, vp.clientHeight - 16);
    const fitMax = Math.floor((Math.min(availW, availH) - (size + 2) * 1.5 - 4) / size);

    let cellPx;
    if (size >= 22) {
      // Giant boards (22x22, 39x39): start at crisp scrollable 38px, cycle 38 -> 52 -> 26
      const presets = [38, 52, 26];
      cellPx = presets[zoomLevel % 3];
    } else if (size >= 13) {
      // Medium board (13x13): fit -> 42 -> 54
      const presets = [Math.max(24, Math.min(46, fitMax)), 42, 54];
      cellPx = presets[zoomLevel % 3];
    } else {
      // Small board (7x7): fit -> 56
      const presets = [Math.max(28, Math.min(54, fitMax)), Math.max(fitMax + 8, 56)];
      cellPx = presets[zoomLevel % 2];
    }

    const totalBoardPx = size * cellPx + (size + 2) * 1.5 + 4;
    isScrollableBoard = totalBoardPx > availW || totalBoardPx > availH;
    vp.classList.toggle('zoomed', isScrollableBoard);

    // Update zoom button icon
    if (size >= 22) {
      $('btnZoomToggle').textContent = zoomLevel === 0 ? '🔍' : (zoomLevel === 1 ? '🔎' : '⊞');
    } else {
      $('btnZoomToggle').textContent = zoomLevel === 0 ? '🔍' : '⊟';
    }
    return cellPx;
  }

  function centerOnCursor(smooth = true) {
    if (!isScrollableBoard || cursorR < 0) return;
    const vp = $('boardViewport');
    const el = letterEls[`${cursorR},${cursorC}`];
    if (!el || !vp) return;
    const targetLeft = el.offsetLeft + el.offsetWidth / 2 - vp.clientWidth / 2;
    const targetTop = el.offsetTop + el.offsetHeight / 2 - vp.clientHeight / 2;
    vp.scrollTo({
      left: Math.max(0, targetLeft),
      top: Math.max(0, targetTop),
      behavior: smooth ? 'smooth' : 'auto'
    });
  }

  function applyBoardZoomSize() {
    const gridEl = $('crosswordGrid');
    const cellPx = computeBoardCellSize();
    const clueFont = Math.max(5.5, Math.min(9.5, cellPx * 0.19));
    gridEl.style.setProperty('--cell-size', `${cellPx}px`);
    gridEl.style.setProperty('--clue-font', `${clueFont}px`);
    requestAnimationFrame(() => centerOnCursor(false));
  }

  function renderBoard() {
    const gridEl = $('crosswordGrid');
    const size = currentPuzzle.size;
    const save = getPuzzleSave(currentPuzzle.id);
    const cellPx = computeBoardCellSize();
    const clueFont = Math.max(5.5, Math.min(9.5, cellPx * 0.19));

    gridEl.style.setProperty('--cell-size', `${cellPx}px`);
    gridEl.style.setProperty('--clue-font', `${clueFont}px`);
    gridEl.style.gridTemplateColumns = `repeat(${size}, var(--cell-size))`;
    gridEl.innerHTML = '';

    letterEls = {};
    cluePartEls = {};

    const frag = document.createDocumentFragment();
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const key = `${r},${c}`;
        const meta = cellMap[key];
        const cellEl = document.createElement('div');
        cellEl.dataset.r = r;
        cellEl.dataset.c = c;

        if (meta.type === 'B') {
          cellEl.className = 'cw-cell cw-block';
        } else if (meta.type === 'C') {
          const isSplit = meta.clues.length > 1;
          cellEl.className = 'cw-cell cw-clue' + (isSplit ? ' is-split' : '');
          meta.clues.forEach((w) => {
            const part = document.createElement('div');
            part.className = 'cw-clue-part';
            part.dataset.wordId = w.id;
            const shortText = w.c.length > 26 ? w.c.slice(0, 24) + '…' : w.c;
            part.innerHTML = `
              <span class="cw-clue-txt">${shortText}</span>
              <span class="cw-arrow arr-${w.a}">${ARROW_GLYPHS[w.a] || '→'}</span>
            `;
            part.addEventListener('click', (e) => {
              e.stopPropagation();
              if (suppressClickAfterDrag) return;
              selectWord(w, true);
              vibrate(8);
            });
            cluePartEls[w.id] = part;
            cellEl.appendChild(part);
          });
        } else {
          cellEl.className = 'cw-cell cw-letter';
          cellEl.id = `cell-${r}-${c}`;
          cellEl.textContent = save.grid[key] || '';
          cellEl.addEventListener('click', () => {
            if (suppressClickAfterDrag) return;
            handleLetterCellTap(r, c);
          });
          letterEls[key] = cellEl;
        }

        frag.appendChild(cellEl);
      }
    }

    gridEl.appendChild(frag);
    refreshBoardHighlights();
    updateProgressBar();
  }

  function handleLetterCellTap(r, c) {
    const meta = cellMap[`${r},${c}`];
    if (!meta || meta.type !== 'L' || meta.words.length === 0) return;
    vibrate(8);

    // If tapping already focused cell, toggle between H and V if both exist
    if (r === cursorR && c === cursorC && meta.words.length > 1) {
      const other = meta.words.find((w) => !activeWord || w.id !== activeWord.id);
      if (other) {
        activeWord = other;
        refreshBoardHighlights();
        updateClueBanner();
        return;
      }
    }

    // Prefer keeping current direction if valid on tapped cell
    let targetWord = null;
    if (activeWord) {
      targetWord = meta.words.find((w) => w.d === activeWord.d);
    }
    if (!targetWord) targetWord = meta.words[0];

    activeWord = targetWord;
    cursorR = r;
    cursorC = c;
    refreshBoardHighlights();
    updateClueBanner();
    centerOnCursor(true);
  }

  function selectWord(word, jumpToFirstEmpty = false, smoothCenter = true) {
    if (!word) return;
    activeWord = word;
    const save = getPuzzleSave(currentPuzzle.id);
    const cells = getWordCells(word);

    let chosen = cells[0];
    if (jumpToFirstEmpty) {
      const empty = cells.find((cell) => !save.grid[`${cell.r},${cell.c}`]);
      if (empty) chosen = empty;
    }
    cursorR = chosen.r;
    cursorC = chosen.c;

    refreshBoardHighlights();
    updateClueBanner();
    centerOnCursor(smoothCenter);
  }

  function refreshBoardHighlights() {
    if (!currentPuzzle) return;
    const save = getPuzzleSave(currentPuzzle.id);

    const solvedCellKeys = new Set();
    const solvedWordIds = new Set();
    for (let i = 0; i < currentPuzzle.words.length; i++) {
      const w = currentPuzzle.words[i];
      if (isWordCorrect(w, save)) {
        solvedWordIds.add(w.id);
        const cells = getWordCells(w);
        for (let j = 0; j < cells.length; j++) {
          solvedCellKeys.add(`${cells[j].r},${cells[j].c}`);
        }
      }
    }

    const activeCellKeys = new Set();
    if (activeWord) {
      const aCells = getWordCells(activeWord);
      for (let j = 0; j < aCells.length; j++) {
        activeCellKeys.add(`${aCells[j].r},${aCells[j].c}`);
      }
    }

    const curKey = `${cursorR},${cursorC}`;
    for (const key in letterEls) {
      const el = letterEls[key];
      const val = save.grid[key] || '';
      if (el.textContent !== val) el.textContent = val;
      el.classList.toggle('in-word', activeCellKeys.has(key));
      el.classList.toggle('is-cursor', key === curKey);
      el.classList.toggle('is-solved', solvedCellKeys.has(key));
      el.classList.toggle('is-locked', !!save.locked[key]);
      if (val === cellMap[key].solution) {
        el.classList.remove('is-error');
      }
    }

    const activeWid = activeWord ? activeWord.id : -1;
    for (const widStr in cluePartEls) {
      const wid = Number(widStr);
      const el = cluePartEls[widStr];
      el.classList.toggle('active-clue', wid === activeWid);
      el.classList.toggle('solved-clue', solvedWordIds.has(wid));
    }
  }

  function updateClueBanner() {
    if (!activeWord) return;
    const save = getPuzzleSave(currentPuzzle.id);
    const solved = isWordCorrect(activeWord, save);

    $('clueDirPill').textContent = activeWord.d === 'H' ? '→ YATAY' : '↓ DİKEY';
    $('clueLenPill').textContent = `${activeWord.w.length} harf`;
    $('clueSolvedPill').classList.toggle('hidden', !solved);
    $('clueBannerText').textContent = activeWord.c;
  }

  function updateProgressBar() {
    if (!currentPuzzle) return;
    const pct = getPuzzleCompletionPct(currentPuzzle);
    $('gameProgressFill').style.width = `${pct}%`;
  }

  // ==================== INPUT HANDLING ====================
  function inputLetter(rawKey) {
    if (!currentPuzzle || !activeWord || cursorR < 0) return;
    const save = getPuzzleSave(currentPuzzle.id);
    if (save.solved) return;

    const ch = toTrUpper(rawKey);
    if (!VALID_TR_SET.has(ch)) return;

    const key = `${cursorR},${cursorC}`;
    if (save.locked[key]) {
      // Cell is locked (revealed/verified), just advance!
      advanceCursor();
      return;
    }

    // Only inspect words passing through (cursorR, cursorC) for instant O(1) response on 39x39
    const crossingWords = (cellMap[key] && cellMap[key].words) || [];
    const prevSolved = new Set(crossingWords.filter((w) => isWordCorrect(w, save)).map((w) => w.id));

    save.grid[key] = ch;
    const cellEl = letterEls[key];
    if (cellEl) {
      cellEl.classList.remove('is-error', 'pop');
      void cellEl.offsetWidth;
      cellEl.classList.add('pop');
    }

    Sound.tap();
    vibrate(10);

    // Check newly solved words crossing this cell
    let newlySolvedWord = false;
    crossingWords.forEach((w) => {
      if (!prevSolved.has(w.id) && isWordCorrect(w, save)) {
        newlySolvedWord = true;
        save.solvedWords = save.solvedWords || {};
        save.solvedWords[w.id] = true;
      }
    });

    if (newlySolvedWord) {
      Sound.word();
      vibrate(25);
    }

    saveState();

    // Check full puzzle victory!
    if (checkPuzzleVictory()) return;

    advanceCursor();
    refreshBoardHighlights();
    updateClueBanner();
    updateProgressBar();
    centerOnCursor(true);
  }

  function advanceCursor() {
    if (!activeWord) return;
    const save = getPuzzleSave(currentPuzzle.id);
    const cells = getWordCells(activeWord);
    const idx = cells.findIndex((cell) => cell.r === cursorR && cell.c === cursorC);

    // Look forward in current word
    for (let i = idx + 1; i < cells.length; i++) {
      const k = `${cells[i].r},${cells[i].c}`;
      if (!state.settings.skipFilled || (!save.grid[k] && !save.locked[k])) {
        cursorR = cells[i].r;
        cursorC = cells[i].c;
        return;
      }
    }

    // Look for any remaining empty cell inside current word
    const anyEmpty = cells.find((cell) => !save.grid[`${cell.r},${cell.c}`]);
    if (anyEmpty) {
      cursorR = anyEmpty.r;
      cursorC = anyEmpty.c;
      return;
    }

    // If word is full & solved, automatically hop to next unsolved word!
    if (isWordCorrect(activeWord, save)) {
      const words = currentPuzzle.words;
      const curIdx = words.findIndex((w) => w.id === activeWord.id);
      for (let step = 1; step <= words.length; step++) {
        const nextW = words[(curIdx + step) % words.length];
        if (!isWordCorrect(nextW, save)) {
          selectWord(nextW, true);
          return;
        }
      }
    }
  }

  function handleBackspace() {
    if (!currentPuzzle || !activeWord || cursorR < 0) return;
    const save = getPuzzleSave(currentPuzzle.id);
    if (save.solved) return;

    const key = `${cursorR},${cursorC}`;
    if (save.grid[key] && !save.locked[key]) {
      delete save.grid[key];
      const cellEl = $(`cell-${cursorR}-${cursorC}`);
      if (cellEl) cellEl.classList.remove('is-error');
      Sound.del();
      vibrate(8);
    } else {
      const cells = getWordCells(activeWord);
      const idx = cells.findIndex((cell) => cell.r === cursorR && cell.c === cursorC);
      for (let i = idx - 1; i >= 0; i--) {
        const prev = cells[i];
        const pk = `${prev.r},${prev.c}`;
        cursorR = prev.r;
        cursorC = prev.c;
        if (!save.locked[pk]) {
          delete save.grid[pk];
          const el = $(`cell-${prev.r}-${prev.c}`);
          if (el) el.classList.remove('is-error');
          Sound.del();
          vibrate(8);
          break;
        }
      }
    }

    saveState();
    refreshBoardHighlights();
    updateClueBanner();
    updateProgressBar();
  }

  function navigateClue(delta) {
    if (!currentPuzzle || !activeWord) return;
    const words = currentPuzzle.words;
    const idx = words.findIndex((w) => w.id === activeWord.id);
    const next = words[(idx + delta + words.length) % words.length];
    selectWord(next, true);
    vibrate(8);
  }

  function toggleDirection() {
    if (!currentPuzzle || cursorR < 0) return;
    const meta = cellMap[`${cursorR},${cursorC}`];
    if (meta && meta.words.length > 1) {
      const other = meta.words.find((w) => !activeWord || w.id !== activeWord.id);
      if (other) {
        activeWord = other;
        refreshBoardHighlights();
        updateClueBanner();
        vibrate(8);
        return;
      }
    }
    // Otherwise jump to first word of opposite direction
    const oppDir = activeWord && activeWord.d === 'H' ? 'V' : 'H';
    const save = getPuzzleSave(currentPuzzle.id);
    const cand = currentPuzzle.words.find((w) => w.d === oppDir && !isWordCorrect(w, save))
      || currentPuzzle.words.find((w) => w.d === oppDir);
    if (cand) selectWord(cand, true);
  }

  // ==================== JOKERS & HINTS ====================
  function spendCoins(cost) {
    if (state.coins < cost) {
      Sound.error();
      showToast(`Yetersiz jeton! (${cost} 🪙 gerekli)`);
      return false;
    }
    state.coins -= cost;
    $('gameCoins').textContent = state.coins;
    saveState();
    return true;
  }

  function revealActiveLetter() {
    if (!currentPuzzle || cursorR < 0) return;
    const save = getPuzzleSave(currentPuzzle.id);
    if (save.solved) return;

    const key = `${cursorR},${cursorC}`;
    const meta = cellMap[key];
    if (!meta || meta.type !== 'L') return;
    if (save.grid[key] === meta.solution && save.locked[key]) {
      showToast('Bu harf zaten doğru ve kilitli!');
      return;
    }
    if (!spendCoins(15)) return;

    save.grid[key] = meta.solution;
    save.locked[key] = true;
    save.jokersUsed = (save.jokersUsed || 0) + 1;
    Sound.joker();
    vibrate(20);
    saveState();

    if (checkPuzzleVictory()) return;
    advanceCursor();
    refreshBoardHighlights();
    updateClueBanner();
    updateProgressBar();
  }

  function revealActiveWord() {
    if (!currentPuzzle || !activeWord) return;
    const save = getPuzzleSave(currentPuzzle.id);
    if (save.solved) return;

    if (isWordCorrect(activeWord, save)) {
      showToast('Bu kelime zaten tamamlandı!');
      return;
    }
    if (!spendCoins(45)) return;

    const cells = getWordCells(activeWord);
    cells.forEach((cell) => {
      const k = `${cell.r},${cell.c}`;
      save.grid[k] = cell.ch;
      save.locked[k] = true;
    });
    save.solvedWords = save.solvedWords || {};
    save.solvedWords[activeWord.id] = true;
    save.jokersUsed = (save.jokersUsed || 0) + 2;
    Sound.word();
    vibrate(30);
    saveState();

    if (checkPuzzleVictory()) return;
    advanceCursor();
    refreshBoardHighlights();
    updateClueBanner();
    updateProgressBar();
  }

  function checkBoardErrors() {
    if (!currentPuzzle) return;
    const save = getPuzzleSave(currentPuzzle.id);
    if (save.solved) return;

    // Count unlocked filled cells
    let filledCount = 0;
    for (let r = 0; r < currentPuzzle.size; r++) {
      for (let c = 0; c < currentPuzzle.size; c++) {
        const k = `${r},${c}`;
        if (cellMap[k].type === 'L' && save.grid[k] && !save.locked[k]) filledCount++;
      }
    }
    if (filledCount === 0) {
      showToast('Kontrol edilecek yeni harf yok.');
      return;
    }
    if (!spendCoins(10)) return;

    let wrongCount = 0;
    let lockedNow = 0;
    for (let r = 0; r < currentPuzzle.size; r++) {
      for (let c = 0; c < currentPuzzle.size; c++) {
        const k = `${r},${c}`;
        const meta = cellMap[k];
        if (meta.type !== 'L' || !save.grid[k]) continue;
        const el = $(`cell-${r}-${c}`);
        if (save.grid[k] === meta.solution) {
          if (!save.locked[k]) {
            save.locked[k] = true;
            lockedNow++;
          }
          if (el) el.classList.remove('is-error');
        } else {
          wrongCount++;
          if (el) {
            el.classList.remove('is-error');
            void el.offsetWidth;
            el.classList.add('is-error');
          }
        }
      }
    }

    save.jokersUsed = (save.jokersUsed || 0) + 1;
    saveState();
    refreshBoardHighlights();

    if (wrongCount > 0) {
      Sound.error();
      vibrate([20, 40, 20]);
      showToast(`${wrongCount} hatalı harf işaretlendi, ${lockedNow} doğru kilitlendi.`);
    } else {
      Sound.joker();
      showToast(`Harika! Yazdığın tüm harfler doğru (${lockedNow} kilitlendi).`);
    }
  }

  // ==================== VICTORY & CONFETTI ====================
  function checkPuzzleVictory() {
    const save = getPuzzleSave(currentPuzzle.id);
    for (let r = 0; r < currentPuzzle.size; r++) {
      for (let c = 0; c < currentPuzzle.size; c++) {
        const k = `${r},${c}`;
        if (cellMap[k].type === 'L' && save.grid[k] !== cellMap[k].solution) {
          return false;
        }
      }
    }

    // PUZZLE SOLVED!
    stopTimer();
    const alreadySolved = !!save.solved;
    const tierInfo = TIER_INFO[currentPuzzle.tier];

    // Calculate stars: 3 stars if <= 1 joker, 2 stars if <= 3 jokers, else 1 star
    const jokers = save.jokersUsed || 0;
    const stars = jokers === 0 ? 3 : (jokers <= 2 ? 2 : 1);
    const speedBonus = Math.max(0, Math.round((currentPuzzle.size * 22 - (save.elapsed || 0)) * 2));
    const score = tierInfo.baseScore + stars * 60 + speedBonus;

    let coinsEarned = 0;
    if (!alreadySolved) {
      coinsEarned += tierInfo.reward + stars * 5;
      state.totalScore += score;
    } else {
      coinsEarned += 5; // replay token
    }

    let dailyBonusApplied = false;
    if (isDailySession && !state.dailySolvedDates[todayKey()]) {
      state.dailySolvedDates[todayKey()] = true;
      coinsEarned += 50;
      dailyBonusApplied = true;
    }

    state.coins += coinsEarned;
    save.solved = true;
    save.stars = Math.max(save.stars || 0, stars);
    save.score = Math.max(save.score || 0, score);
    currentPuzzle.words.forEach((w) => {
      save.solvedWords = save.solvedWords || {};
      save.solvedWords[w.id] = true;
    });

    // Lock all cells cleanly
    for (let r = 0; r < currentPuzzle.size; r++) {
      for (let c = 0; c < currentPuzzle.size; c++) {
        const k = `${r},${c}`;
        if (cellMap[k].type === 'L') save.locked[k] = true;
      }
    }

    const newBadges = evaluateBadges({
      jokersUsed: jokers,
      stars,
      elapsed: save.elapsed || 0
    });

    if (currentPuzzle.id < PUZZLES.length) {
      state.currentLevelId = currentPuzzle.id + 1;
    }

    saveState();
    refreshBoardHighlights();
    updateClueBanner();
    updateProgressBar();
    $('gameCoins').textContent = state.coins;

    Sound.victory();
    vibrate([30, 40, 30, 40, 60]);

    // Populate victory modal
    $('victoryStars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    $('victorySub').textContent = `#${currentPuzzle.id} ${currentPuzzle.title} tamamlandı` + (dailyBonusApplied ? ' (Günün Bonusu +50 🪙!)' : '');
    $('vicTime').textContent = formatTime(save.elapsed || 0);
    $('vicScore').textContent = `+${score}`;
    $('vicCoins').textContent = `+${coinsEarned} 🪙`;

    const badgeBox = $('victoryNewBadges');
    if (newBadges.length > 0) {
      badgeBox.classList.remove('hidden');
      badgeBox.textContent = '🏅 Yeni Rozet: ' + newBadges.map((b) => `${b.ico} ${b.name}`).join(', ');
    } else {
      badgeBox.classList.add('hidden');
    }

    const nextBtn = $('btnNextLevel');
    if (currentPuzzle.id < PUZZLES.length) {
      nextBtn.classList.remove('hidden');
      nextBtn.onclick = () => {
        closeModal('modalVictory');
        openPuzzle(currentPuzzle.id + 1, false);
      };
    } else {
      nextBtn.classList.add('hidden');
    }

    openModal('modalVictory');
    launchConfetti();
    return true;
  }

  function launchConfetti() {
    const canvas = $('confettiCanvas');
    const ctx = canvas.getContext('2d');
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width || 360;
    canvas.height = rect.height || 340;
    const colors = ['#B84A27', '#F5B942', '#1F5C4D', '#E06840', '#4A90E2', '#9B59B6'];
    const parts = Array.from({ length: 55 }, () => ({
      x: Math.random() * canvas.width,
      y: -10 - Math.random() * 120,
      w: 5 + Math.random() * 5,
      h: 8 + Math.random() * 6,
      vx: (Math.random() - 0.5) * 2.2,
      vy: 2.2 + Math.random() * 3.2,
      rot: Math.random() * 6.28,
      vr: (Math.random() - 0.5) * 0.2,
      color: colors[Math.floor(Math.random() * colors.length)]
    }));

    let frames = 0;
    function tick() {
      frames++;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      parts.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      });
      if (frames < 110) requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    requestAnimationFrame(tick);
  }

  // ==================== MODALS ====================
  function openModal(id) {
    $(id).classList.remove('hidden');
  }

  function closeModal(id) {
    $(id).classList.add('hidden');
  }

  function openClueListModal() {
    if (!currentPuzzle) return;
    const body = $('clueListBody');
    const save = getPuzzleSave(currentPuzzle.id);
    body.innerHTML = '';

    const groups = [
      { title: '→ YATAY İPUÇLARI', list: currentPuzzle.words.filter((w) => w.d === 'H') },
      { title: '↓ DİKEY İPUÇLARI', list: currentPuzzle.words.filter((w) => w.d === 'V') }
    ];

    groups.forEach((g) => {
      const h = document.createElement('div');
      h.className = 'clue-group-title';
      h.textContent = `${g.title} (${g.list.length})`;
      body.appendChild(h);

      g.list.forEach((w) => {
        const done = isWordCorrect(w, save);
        const btn = document.createElement('button');
        btn.className = 'clue-list-item' + (done ? ' is-done' : '');
        btn.innerHTML = `
          <span>${done ? '✓ ' : ''}${w.c}</span>
          <span class="clue-list-len">${w.w.length} harf</span>
        `;
        btn.onclick = () => {
          closeModal('modalClues');
          selectWord(w, true);
        };
        body.appendChild(btn);
      });
    });

    openModal('modalClues');
  }

  // ==================== EVENT BINDINGS ====================
  function bindEvents() {
    // Bottom nav
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });

    // Home shortcuts
    $('btnViewAllLevels').addEventListener('click', () => {
      currentFilterTier = 'all';
      syncFilterTabs();
      switchView('levels');
    });

    document.querySelectorAll('[data-open-tier]').forEach((card) => {
      card.addEventListener('click', () => {
        currentFilterTier = card.dataset.openTier;
        syncFilterTabs();
        switchView('levels');
      });
    });

    // Theme toggle
    $('btnThemeToggle').addEventListener('click', () => {
      state.settings.darkMode = !state.settings.darkMode;
      saveState();
      applyTheme();
    });

    // Level filter tabs
    document.querySelectorAll('.filter-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        currentFilterTier = tab.dataset.tier;
        syncFilterTabs();
        renderLevels();
      });
    });

    // Game top controls
    $('btnGameBack').addEventListener('click', () => switchView('levels'));
    $('btnZoomToggle').addEventListener('click', () => {
      if (!currentPuzzle) return;
      const steps = currentPuzzle.size >= 13 ? 3 : 2;
      zoomLevel = (zoomLevel + 1) % steps;
      applyBoardZoomSize();
      const labels = currentPuzzle.size >= 22
        ? ['Orta görünüm', 'Büyük görünüm', 'Genel görünüm']
        : (currentPuzzle.size >= 13 ? ['Ekrana sığdır', 'Orta yakın', 'Büyük yakın'] : ['Ekrana sığdır', 'Yakınlaştır']);
      showToast(labels[zoomLevel] || 'Yakınlaştırma');
    });

    // Smooth mouse drag-to-pan for 22x22 and 39x39 boards on desktop
    const vp = $('boardViewport');
    let dragActive = false;
    let dragMoved = false;
    let dragStartX = 0, dragStartY = 0, dragScrollL = 0, dragScrollT = 0;

    vp.addEventListener('mousedown', (e) => {
      if (!isScrollableBoard || e.button !== 0) return;
      dragActive = true;
      dragMoved = false;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      dragScrollL = vp.scrollLeft;
      dragScrollT = vp.scrollTop;
      vp.classList.add('is-dragging');
    });

    window.addEventListener('mousemove', (e) => {
      if (!dragActive) return;
      const dx = e.clientX - dragStartX;
      const dy = e.clientY - dragStartY;
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) dragMoved = true;
      if (dragMoved) {
        vp.scrollLeft = dragScrollL - dx;
        vp.scrollTop = dragScrollT - dy;
      }
    });

    window.addEventListener('mouseup', () => {
      if (!dragActive) return;
      dragActive = false;
      vp.classList.remove('is-dragging');
      if (dragMoved) {
        suppressClickAfterDrag = true;
        setTimeout(() => { suppressClickAfterDrag = false; }, 60);
      }
    });

    $('btnGameSound').addEventListener('click', () => {
      state.settings.sound = !state.settings.sound;
      saveState();
      applyTheme();
      showToast(state.settings.sound ? 'Ses açıldı' : 'Ses kapatıldı');
    });

    // Clue banner nav
    $('btnPrevClue').addEventListener('click', () => navigateClue(-1));
    $('btnNextClue').addEventListener('click', () => navigateClue(1));
    $('clueBannerBody').addEventListener('click', () => toggleDirection());

    // Jokers
    $('btnRevealLetter').addEventListener('click', revealActiveLetter);
    $('btnRevealWord').addEventListener('click', revealActiveWord);
    $('btnCheckErrors').addEventListener('click', checkBoardErrors);
    $('btnClueList').addEventListener('click', openClueListModal);

    // Virtual Keyboard
    $('virtualKeyboard').addEventListener('click', (e) => {
      const btn = e.target.closest('.kb-key');
      if (!btn) return;
      if (btn.id === 'btnKbToggleDir') {
        toggleDirection();
        return;
      }
      const key = btn.dataset.key;
      if (key === 'BACKSPACE') handleBackspace();
      else if (key) inputLetter(key);
    });

    // Physical keyboard support (great on desktop / tablets!)
    document.addEventListener('keydown', (e) => {
      if (activeView !== 'game') return;
      if (!$('modalVictory').classList.contains('hidden')) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Tab' || e.key === ' ') {
        e.preventDefault();
        toggleDirection();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        navigateClue(1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        moveByArrow(0, 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        moveByArrow(0, -1);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        moveByArrow(1, 0);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        moveByArrow(-1, 0);
      } else if (e.key.length === 1) {
        const up = toTrUpper(e.key);
        if (VALID_TR_SET.has(up)) {
          e.preventDefault();
          inputLetter(up);
        }
      }
    });

    // Modals close buttons & backdrop tap
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
    });

    document.querySelectorAll('.modal-backdrop').forEach((bd) => {
      bd.addEventListener('click', (e) => {
        if (e.target === bd && bd.id !== 'modalVictory') {
          closeModal(bd.id);
        }
      });
    });

    $('btnVictoryHome').addEventListener('click', () => {
      closeModal('modalVictory');
      switchView('levels');
    });

    // Settings
    $('btnOpenSettings').addEventListener('click', () => openModal('modalSettings'));
    $('setDarkMode').addEventListener('change', (e) => {
      state.settings.darkMode = e.target.checked;
      saveState();
      applyTheme();
    });
    $('setSound').addEventListener('change', (e) => {
      state.settings.sound = e.target.checked;
      saveState();
      applyTheme();
    });
    $('setHaptic').addEventListener('change', (e) => {
      state.settings.haptic = e.target.checked;
      saveState();
    });
    $('setSkipFilled').addEventListener('change', (e) => {
      state.settings.skipFilled = e.target.checked;
      saveState();
    });
    $('btnResetProgress').addEventListener('click', () => {
      if (confirm('Tüm 100 bulmaca ilerlemen, puanların ve rozetlerin sıfırlansın mı?')) {
        state = defaultState();
        saveState();
        applyTheme();
        closeModal('modalSettings');
        switchView('home');
        showToast('İlerleme sıfırlandı.');
      }
    });

    // Resize recalculation for responsive board (fast CSS var update, no DOM rebuild!)
    window.addEventListener('resize', () => {
      if (activeView === 'game' && currentPuzzle) {
        applyBoardZoomSize();
      }
    });
  }

  function moveByArrow(dr, dc) {
    if (!currentPuzzle || cursorR < 0) return;
    let nr = cursorR + dr;
    let nc = cursorC + dc;
    while (nr >= 0 && nr < currentPuzzle.size && nc >= 0 && nc < currentPuzzle.size) {
      const m = cellMap[`${nr},${nc}`];
      if (m && m.type === 'L') {
        handleLetterCellTap(nr, nc);
        return;
      }
      nr += dr;
      nc += dc;
    }
  }

  function syncFilterTabs() {
    document.querySelectorAll('.filter-tab').forEach((t) => {
      t.classList.toggle('active', t.dataset.tier === String(currentFilterTier));
    });
  }

  // ==================== BOOT ====================
  function init() {
    if (!PUZZLES.length) {
      showToast('Bulmaca verisi yüklenemedi!');
      return;
    }
    updateDailyStreak();
    applyTheme();
    bindEvents();
    renderHome();

    // Android Capacitor hardware Back button support
    const capApp = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
    if (capApp && capApp.addListener) {
      capApp.addListener('backButton', () => {
        if (!$('modalClues').classList.contains('hidden')) { closeModal('modalClues'); return; }
        if (!$('modalSettings').classList.contains('hidden')) { closeModal('modalSettings'); return; }
        if (!$('modalVictory').classList.contains('hidden')) { closeModal('modalVictory'); switchView('levels'); return; }
        if (activeView === 'game') { switchView('levels'); return; }
        if (activeView !== 'home') { switchView('home'); return; }
        capApp.minimizeApp ? capApp.minimizeApp() : capApp.exitApp();
      });
    }

    // Register Service Worker when on HTTP/HTTPS (skip inside Capacitor native wrapper)
    const isNative = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
    if (!isNative && 'serviceWorker' in navigator && (location.protocol === 'http:' || location.protocol === 'https:')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
