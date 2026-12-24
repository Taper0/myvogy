const n=`(function (global) {
  'use strict';

  const VogyNav = (global.VogyNav = global.VogyNav || {});

  const ROUND_SECONDS = 45;
  const MAX_LIVES = 3;
  const RULE_DURATION = 11.0;
  const RULE_GRACE = 1.3;
  const BASE_CATCH_POINTS = 15;
  const GOLD_POINTS = 50;
  const GOLD_TIME_BONUS = 3.0;

  // 6 verified discrete-math rule banks (zero overlap between catch and dodge).
  const RULES = [
    {
      id: 'bool_true',
      tag: 'Булева',
      title: 'Истина (= 1)',
      inverted: false,
      catch: ['1 ∧ 1', '1 ∨ 0', '0 ∨ 1', '¬0', '0 → 1', '0 → 0', '1 ↔ 1', '0 ↔ 0', '1 ⊕ 0', '0 ⊕ 1', '¬(1 ∧ 0)'],
      dodge: ['1 ∧ 0', '0 ∧ 1', '0 ∨ 0', '¬1', '1 → 0', '1 ↔ 0', '0 ↔ 1', '1 ⊕ 1', '0 ⊕ 0', '¬(1 ∨ 0)']
    },
    {
      id: 'sets_true',
      tag: 'Множества',
      title: 'Верно',
      inverted: false,
      catch: ['A ∩ ∅ = ∅', 'A ∪ ∅ = A', 'A ∩ A = A', 'A ∪ A = A', '∅ ⊆ A', '|∅| = 0', 'A \\\\ A = ∅', '|2^A| = 2^n'],
      dodge: ['A ∪ ∅ = ∅', 'A ∩ ∅ = A', '|∅| = 1', '|2^A| = n²', 'A \\\\ A = A', '|∅| = ∞', 'A ∩ U = ∅']
    },
    {
      id: 'comb_true',
      tag: 'Комбинаторика',
      title: 'Верно',
      inverted: false,
      catch: ['0! = 1', '1! = 1', '3! = 6', '4! = 24', 'C(n,0) = 1', 'C(n,n) = 1', 'C(4,2) = 6', 'C(5,1) = 5', '2⁴ = 16', '2⁵ = 32'],
      dodge: ['0! = 0', '3! = 9', '4! = 16', 'C(n,0) = 0', 'C(4,2) = 8', 'C(5,1) = 1', '2⁴ = 8', '2⁵ = 25']
    },
    {
      id: 'graphs_true',
      tag: 'Графы',
      title: 'Верно',
      inverted: false,
      catch: ['Дерево: E = V−1', '∑deg = 2E', 'Дерево: 0 циклов', 'K₃: 3 ребра', 'K₄: 6 рёбер', 'K₂: 1 ребро', 'Лес: 0 циклов'],
      dodge: ['Дерево: E = V+1', '∑deg = E', '∑deg — нечётна', 'K₃: 6 рёбер', 'K₄: 4 ребра', 'Дерево с циклом']
    },
    {
      id: 'taut_true',
      tag: 'Логика',
      title: 'Тавтология (≡ 1)',
      inverted: false,
      catch: ['A ∨ ¬A', 'A → A', 'A ↔ A', '¬(A ∧ ¬A)', '¬¬A ↔ A', '(A ∧ B) → A', 'A → (A ∨ B)'],
      dodge: ['A ∧ ¬A', 'A ⊕ A', 'A ↔ ¬A', '¬(A ∨ ¬A)', 'A ∧ B', 'A → ¬A']
    },
    {
      id: 'bool_false',
      tag: 'Инверсия',
      title: 'Ложь (= 0)',
      inverted: true,
      catch: ['1 ∧ 0', '0 ∨ 0', '¬1', '1 → 0', '1 ↔ 0', '1 ⊕ 1', 'A ∧ ¬A', '0 ∧ 1'],
      dodge: ['1 ∧ 1', '1 ∨ 0', '¬0', '0 → 1', '1 ↔ 1', '1 ⊕ 0', 'A ∨ ¬A']
    }
  ];

  const RANKS = [
    { min: 0, title: 'Первокурсник в 420-й' },
    { min: 150, title: 'Знаток таблиц истинности' },
    { min: 400, title: 'Укротитель графов' },
    { min: 800, title: 'Мастер тавтологий' },
    { min: 1400, title: 'Хранитель ауры 420' },
    { min: 2200, title: 'Абсолют дискретки (Q.E.D.)' }
  ];

  const CHALK_GLYPHS = ['∀', '∃', '⊕', '∩', '∪', '¬', '→', '∅', '∑', '≡', '∧', '∨'];

  function getRank(aura) {
    const val = Math.max(0, Number(aura) || 0);
    let best = RANKS[0];
    for (const rank of RANKS) {
      if (val >= rank.min) best = rank;
    }
    return best;
  }

  function getMultiplier(combo) {
    const c = Math.max(0, Math.floor(Number(combo) || 0));
    return Math.min(8, 1 + Math.floor(c / 3));
  }

  function getAuraColor(mult) {
    if (mult >= 6) return { hex: '#fff0ad', rgb: '255, 240, 173' };
    if (mult >= 4) return { hex: '#f6cf78', rgb: '246, 207, 120' };
    if (mult >= 2) return { hex: '#4fe0a0', rgb: '79, 224, 160' };
    return { hex: '#5ec8ff', rgb: '94, 200, 255' };
  }

  function evaluateCatch(kind, currentCombo) {
    const combo = Math.max(0, Math.floor(Number(currentCombo) || 0));
    if (kind === 'gold') {
      const nextCombo = combo + 1;
      const mult = getMultiplier(combo);
      return {
        correct: true,
        deltaAura: GOLD_POINTS * mult,
        deltaLives: 0,
        deltaTime: GOLD_TIME_BONUS,
        nextCombo,
        multiplier: mult
      };
    }
    if (kind === 'good') {
      const nextCombo = combo + 1;
      const mult = getMultiplier(combo);
      return {
        correct: true,
        deltaAura: BASE_CATCH_POINTS * mult,
        deltaLives: 0,
        deltaTime: 0,
        nextCombo,
        multiplier: mult
      };
    }
    return {
      correct: false,
      deltaAura: 0,
      deltaLives: -1,
      deltaTime: 0,
      nextCombo: 0,
      multiplier: 1
    };
  }

  function pickRandom(arr, exclude) {
    if (!arr.length) return '';
    if (arr.length === 1) return arr[0];
    let item = arr[Math.floor(Math.random() * arr.length)];
    let tries = 0;
    while (item === exclude && tries < 4) {
      item = arr[Math.floor(Math.random() * arr.length)];
      tries++;
    }
    return item;
  }

  function createAmbientGlyphs(count) {
    return Array.from({ length: count }, (_, i) => ({
      glyph: CHALK_GLYPHS[i % CHALK_GLYPHS.length],
      x: (i + 0.5) / count + (Math.random() - 0.5) * 0.08,
      y: Math.random(),
      vy: 0.012 + Math.random() * 0.018,
      size: 15 + (i % 4) * 5,
      alpha: 0.07 + (i % 3) * 0.028,
      phase: Math.random() * Math.PI * 2
    }));
  }

  function createChalkMotes(count) {
    return Array.from({ length: count }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 0.9 + Math.random() * 1.4,
      vy: 0.008 + Math.random() * 0.016,
      vx: (Math.random() - 0.5) * 0.008,
      alpha: 0.14 + Math.random() * 0.24
    }));
  }

  function init({ onStateChange } = {}) {
    const modal = document.getElementById('auraGameModal');
    const closeBtn = document.getElementById('auraGameCloseBtn');
    const auraValEl = document.getElementById('auraHudScore');
    const comboValEl = document.getElementById('auraHudCombo');
    const timerValEl = document.getElementById('auraHudTimer');
    const livesEl = document.getElementById('auraHudLives');
    const ruleBanner = document.getElementById('auraRuleBanner');
    const ruleTagEl = document.getElementById('auraRuleTag');
    const ruleTitleEl = document.getElementById('auraRuleTitle');
    const arenaWrap = document.getElementById('auraArenaWrap');
    const canvas = document.getElementById('auraGameCanvas');
    const vogyCanvas = document.getElementById('auraVogyCanvas');
    const overlay = document.getElementById('auraGameOverlay');

    if (!modal || !canvas || !arenaWrap || !overlay) {
      return { open() {}, close() {}, isOpen: () => false };
    }

    const ctx = canvas.getContext('2d');
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let vogyAnim = null;

    let openFlag = false;
    let phase = 'idle'; // 'idle' | 'playing' | 'gameover'
    let rafId = 0;
    let lastTs = 0;
    let w = 480;
    let h = 380;
    let dpr = 1;

    // Player state
    let playerX = 240;
    let targetX = 240;
    const keys = { left: false, right: false };

    // Round state
    let aura = 0;
    let combo = 0;
    let bestComboRound = 0;
    let lives = MAX_LIVES;
    let timeLeft = ROUND_SECONDS;
    let elapsed = 0;
    let caughtGood = 0;
    let caughtWrong = 0;
    let ruleIndex = 0;
    let ruleTimer = 0;
    let graceTimer = 0;
    let spawnTimer = 0.45;
    let lastFormula = '';
    let screenFlash = 0;
    let flashKind = 'good';
    let ruleSweep = 0;
    let shakeTime = 0;
    let tokens = [];
    let popups = [];
    let particles = [];
    let ripples = [];
    let rulePoolCount = 0;
    const glyphs = createAmbientGlyphs(11);
    const motes = createChalkMotes(28);

    function notifySaved() {
      if (typeof onStateChange === 'function') onStateChange(VogyNav.Storage.getAuraGameState());
    }

    function iconSvg(name, size) {
      return VogyNav.Icons?.svg ? VogyNav.Icons.svg(name, size) : '';
    }

    function resizeArena() {
      const rect = arenaWrap.getBoundingClientRect();
      w = Math.max(240, Math.round(rect.width || 480));
      h = Math.max(240, Math.round(rect.height || 380));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      playerX = Math.max(46, Math.min(w - 46, playerX));
      targetX = Math.max(46, Math.min(w - 46, targetX));
      syncVogyPosition();
    }

    function syncVogyPosition() {
      if (!vogyCanvas) return;
      const vw = vogyCanvas.offsetWidth || 84;
      const left = Math.round(playerX - vw / 2);
      vogyCanvas.style.transform = \`translate3d(\${left}px, 0, 0)\`;
    }

    function renderLives() {
      if (!livesEl) return;
      let html = '';
      for (let i = 0; i < MAX_LIVES; i++) {
        html += \`<span class="aura-heart \${i < lives ? 'is-full' : 'is-lost'}">\${iconSvg('heart', 14)}</span>\`;
      }
      livesEl.innerHTML = html;
    }

    function renderHud() {
      if (auraValEl) auraValEl.textContent = String(aura);
      if (comboValEl) {
        const mult = getMultiplier(combo);
        comboValEl.textContent = \`x\${mult}\`;
        comboValEl.classList.toggle('is-hot', mult >= 3);
      }
      if (timerValEl) {
        timerValEl.textContent = \`\${Math.max(0, Math.ceil(timeLeft))}с\`;
        timerValEl.classList.toggle('is-urgent', phase === 'playing' && timeLeft <= 10);
      }
      renderLives();
    }

    function applyRuleBanner(rule, flash) {
      if (ruleTagEl) ruleTagEl.textContent = rule.tag;
      if (ruleTitleEl) ruleTitleEl.textContent = rule.title;
      if (ruleBanner) {
        ruleBanner.classList.toggle('is-inverted', Boolean(rule.inverted));
        if (flash) {
          ruleBanner.classList.remove('is-switching');
          void ruleBanner.offsetWidth;
          ruleBanner.classList.add('is-switching');
        }
      }
    }

    function showIntroOverlay() {
      const saved = VogyNav.Storage.getAuraGameState();
      const rank = getRank(saved.bestAura);
      const recordLine = saved.gamesPlayed > 0
        ? \`<div class="aura-meta-line">Рекорд \${saved.bestAura}, \${rank.title}</div>\`
        : '';
      overlay.hidden = false;
      overlay.innerHTML = \`
        <div class="aura-overlay-card">
          <h3>420 - Дискретка</h3>
          <p class="aura-overlay-sub">Лови верные формулы, уворачивайся от ложных. Золотая <strong>Q.E.D.</strong> даёт бонус и +3 с.</p>
          \${recordLine}
          <button type="button" id="auraStartBtn" class="btn-primary aura-start-btn">Играть</button>
        </div>
      \`;
      document.getElementById('auraStartBtn')?.addEventListener('click', startRound);
    }

    function showGameOverOverlay(summary) {
      const rank = getRank(summary.aura);
      overlay.hidden = false;
      const totalTokens = summary.caughtGood + summary.caughtWrong;
      const acc = totalTokens > 0 ? Math.round((summary.caughtGood / totalTokens) * 100) : 0;
      const recordTag = summary.isRecord ? \`<span class="aura-record-tag">Новый рекорд</span>\` : '';
      overlay.innerHTML = \`
        <div class="aura-overlay-card">
          \${recordTag}
          <h3>+\${summary.aura}</h3>
          <div class="aura-meta-line">\${rank.title}, ×\${getMultiplier(summary.bestComboRound)}, точность \${acc}%</div>
          <div class="aura-overlay-actions">
            <button type="button" id="auraRetryBtn" class="btn-primary">Ещё раз</button>
            <button type="button" id="auraExitBtn" class="btn-secondary">Закрыть</button>
          </div>
        </div>
      \`;
      document.getElementById('auraRetryBtn')?.addEventListener('click', startRound);
      document.getElementById('auraExitBtn')?.addEventListener('click', close);
    }

    function switchRule(nextIdx) {
      ruleIndex = nextIdx;
      ruleTimer = 0;
      graceTimer = RULE_GRACE;
      ruleSweep = 1.0;
      rulePoolCount++;
      const rule = RULES[ruleIndex];
      for (const tok of tokens) {
        if (tok.kind !== 'gold') tok.fading = true;
      }
      applyRuleBanner(rule, true);
      popups.push({
        x: w / 2,
        y: Math.min(96, h * 0.25),
        text: rule.inverted ? 'Инверсия' : rule.tag,
        color: rule.inverted ? '#ff8b94' : '#f6cf78',
        life: 0,
        max: 1.25,
        large: true
      });
      VogyNav.Sound?.playTick?.();
    }

    function pickNextRuleIndex() {
      const pool = [];
      for (let i = 0; i < RULES.length; i++) {
        if (i === ruleIndex) continue;
        if (RULES[i].inverted && rulePoolCount < 1) continue;
        pool.push(i);
      }
      return pool[Math.floor(Math.random() * pool.length)];
    }

    function startRound() {
      VogyNav.Sound?.unlock?.();
      resizeArena();
      phase = 'playing';
      overlay.hidden = true;
      aura = 0;
      combo = 0;
      bestComboRound = 0;
      lives = MAX_LIVES;
      timeLeft = ROUND_SECONDS;
      elapsed = 0;
      caughtGood = 0;
      caughtWrong = 0;
      ruleIndex = 0;
      ruleTimer = 0;
      graceTimer = 0;
      rulePoolCount = 0;
      spawnTimer = 0.35;
      screenFlash = 0;
      ruleSweep = 0;
      shakeTime = 0;
      tokens = [];
      popups = [];
      particles = [];
      ripples = [];
      playerX = w / 2;
      targetX = w / 2;
      syncVogyPosition();
      applyRuleBanner(RULES[0], false);
      renderHud();
      vogyAnim?.setPose('wave');
      vogyAnim?.hop(0.5);
      VogyNav.Sound?.playStepOk?.();
      lastTs = performance.now();
    }

    function finishRound() {
      phase = 'gameover';
      const prev = VogyNav.Storage.getAuraGameState();
      const isRecord = aura > prev.bestAura;
      const saved = VogyNav.Storage.saveAuraGameState({
        unlocked: true,
        bestAura: Math.max(prev.bestAura, aura),
        totalAura: prev.totalAura + aura,
        bestCombo: Math.max(prev.bestCombo, bestComboRound),
        gamesPlayed: prev.gamesPlayed + 1
      });
      notifySaved();
      if (isRecord && aura > 0) {
        vogyAnim?.setPose('celebrate');
        vogyAnim?.hop(0.85);
        VogyNav.Sound?.playAuraGold?.();
      } else {
        vogyAnim?.setPose('calm');
        VogyNav.Sound?.playStepOk?.();
      }
      showGameOverOverlay({ aura, bestComboRound, caughtGood, caughtWrong, isRecord, saved });
    }

    function spawnToken() {
      const rule = RULES[ruleIndex];
      const roll = Math.random();
      let kind = 'good';
      let label = '';
      if (roll < 0.09 && elapsed > 4) {
        kind = 'gold';
        label = 'Q.E.D.';
      } else if (roll < 0.60) {
        kind = 'good';
        label = pickRandom(rule.catch, lastFormula);
      } else {
        kind = 'bad';
        label = pickRandom(rule.dodge, lastFormula);
      }
      lastFormula = label;

      ctx.save();
      ctx.font = '700 13.5px "Roboto Variable", Roboto, "Segoe UI", sans-serif';
      const textW = ctx.measureText(label).width;
      ctx.restore();

      const pillW = Math.max(68, Math.min(162, Math.ceil(textW + 26)));
      const pillH = 34;
      const padX = Math.max(12, pillW / 2 + 10);
      const x = padX + Math.random() * Math.max(10, w - padX * 2);

      const speedBoost = 1 + Math.min(0.65, elapsed / 55);
      const speed = (kind === 'gold' ? 98 : (82 + Math.random() * 28)) * speedBoost;

      tokens.push({
        x,
        y: -pillH,
        w: pillW,
        h: pillH,
        vy: speed,
        vx: (Math.random() - 0.5) * 14,
        label,
        kind,
        fading: false,
        alpha: 1,
        bobPhase: Math.random() * Math.PI * 2
      });
    }

    function spawnBurst(x, y, color, count = 12) {
      if (reduceMotion) return;
      for (let i = 0; i < count; i++) {
        const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const sp = 55 + Math.random() * 145;
        particles.push({
          x,
          y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 28,
          r: 2.2 + Math.random() * 2.8,
          color,
          life: 0,
          max: 0.42 + Math.random() * 0.28
        });
      }
    }

    function spawnRipple(x, y, color, maxR = 62) {
      if (reduceMotion) return;
      ripples.push({ x, y, r: 10, maxR, color, life: 0, max: 0.42 });
    }

    function step(dt) {
      // Ambient chalkboard motion runs gently even on intro overlay
      if (!reduceMotion) {
        for (const g of glyphs) {
          g.y -= g.vy * dt;
          if (g.y < -0.08) {
            g.y = 1.08;
            g.x = Math.random();
          }
        }
        for (const m of motes) {
          m.y -= m.vy * dt;
          m.x = (m.x + m.vx * dt + 1) % 1;
          if (m.y < -0.02) m.y = 1.02;
        }
      }

      if (phase === 'playing') {
        elapsed += dt;
        timeLeft -= dt;
        ruleTimer += dt;
        if (graceTimer > 0) graceTimer = Math.max(0, graceTimer - dt);

        if (timeLeft <= 0) {
          timeLeft = 0;
          renderHud();
          finishRound();
          return;
        }

        if (ruleTimer >= RULE_DURATION) {
          switchRule(pickNextRuleIndex());
        }

        const kbSpeed = 350;
        if (keys.left) targetX -= kbSpeed * dt;
        if (keys.right) targetX += kbSpeed * dt;
        targetX = Math.max(46, Math.min(w - 46, targetX));
        playerX += (targetX - playerX) * Math.min(1, dt * 16);
        syncVogyPosition();

        spawnTimer -= dt;
        const interval = Math.max(0.60, 1.15 - Math.min(0.45, elapsed / 65));
        if (spawnTimer <= 0 && graceTimer <= 0.4) {
          spawnToken();
          spawnTimer = interval;
        }

        const catchW = 76;
        const vogyH = vogyCanvas?.offsetHeight || 92;
        const catchTop = h - vogyH + 6;
        const catchBottom = h - 12;

        let lookTok = null;
        for (const tok of tokens) {
          if (!tok.fading && tok.kind !== 'bad' && (!lookTok || tok.y > lookTok.y)) {
            lookTok = tok;
          }
        }
        if (lookTok && vogyAnim?.lookAtPoint) {
          const aRect = arenaWrap.getBoundingClientRect();
          vogyAnim.lookAtPoint(aRect.left + lookTok.x, aRect.top + lookTok.y, { subtleHead: true });
        }

        const nextTokens = [];
        for (const tok of tokens) {
          tok.y += tok.vy * dt;
          tok.x += tok.vx * dt;
          if (tok.x < tok.w / 2 + 6 || tok.x > w - tok.w / 2 - 6) tok.vx *= -1;
          if (tok.fading) {
            tok.alpha -= dt * 2.8;
            if (tok.alpha > 0.05) nextTokens.push(tok);
            continue;
          }

          const hitX = Math.abs(tok.x - playerX) <= (tok.w * 0.42 + catchW * 0.42);
          const hitY = tok.y + tok.h * 0.5 >= catchTop && tok.y - tok.h * 0.5 <= catchBottom;
          if (hitX && hitY) {
            const res = evaluateCatch(tok.kind, combo);
            if (res.correct) {
              aura += res.deltaAura;
              combo = res.nextCombo;
              if (combo > bestComboRound) bestComboRound = combo;
              caughtGood++;
              timeLeft = Math.min(ROUND_SECONDS, timeLeft + res.deltaTime);
              flashKind = tok.kind === 'gold' ? 'gold' : 'good';
              screenFlash = tok.kind === 'gold' ? 0.55 : 0.28;
              const color = tok.kind === 'gold' ? '#ffd966' : '#4fe0a0';
              popups.push({
                x: tok.x,
                y: catchTop - 8,
                text: tok.kind === 'gold' ? \`+\${res.deltaAura}, +3 с\` : \`+\${res.deltaAura}\`,
                color,
                life: 0,
                max: 0.85,
                large: tok.kind === 'gold'
              });
              spawnRipple(tok.x, tok.y, color, tok.kind === 'gold' ? 88 : 58);
              if (tok.kind === 'gold') spawnRipple(tok.x, tok.y, '#fff3b0', 54);
              spawnBurst(tok.x, tok.y, color, tok.kind === 'gold' ? 18 : 11);
              if (tok.kind === 'gold') {
                vogyAnim?.setPose('celebrate');
                vogyAnim?.hop(0.78);
                VogyNav.Sound?.playAuraGold?.();
              } else {
                vogyAnim?.hop(0.32);
                VogyNav.Sound?.playAuraCatch?.(res.multiplier);
              }
            } else {
              lives = Math.max(0, lives + res.deltaLives);
              combo = 0;
              caughtWrong++;
              flashKind = 'bad';
              screenFlash = 0.6;
              shakeTime = 0.22;
              popups.push({
                x: tok.x,
                y: catchTop - 8,
                text: '−1',
                color: '#ff7a84',
                life: 0,
                max: 0.9,
                large: true
              });
              spawnRipple(tok.x, tok.y, '#ff6a79', 70);
              spawnBurst(tok.x, tok.y, '#ff6a79', 14);
              vogyAnim?.setPose('surprised');
              VogyNav.Sound?.playAuraMiss?.();
              if (lives <= 0) {
                renderHud();
                finishRound();
                return;
              }
            }
            renderHud();
            continue;
          }

          if (tok.y - tok.h / 2 > h + 8) {
            if (tok.kind === 'good') combo = 0;
            renderHud();
            continue;
          }

          nextTokens.push(tok);
        }
        tokens = nextTokens;
      }

      if (screenFlash > 0) screenFlash = Math.max(0, screenFlash - dt * 2.4);
      if (ruleSweep > 0) ruleSweep = Math.max(0, ruleSweep - dt * 1.4);
      if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);

      for (const p of popups) {
        p.life += dt;
        p.y -= 38 * dt;
      }
      popups = popups.filter((p) => p.life < p.max);

      for (const r of ripples) {
        r.life += dt;
        const k = r.life / r.max;
        r.r = 10 + (r.maxR - 10) * (1 - Math.pow(1 - k, 3));
      }
      ripples = ripples.filter((r) => r.life < r.max);

      for (const pt of particles) {
        pt.life += dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += 200 * dt;
      }
      particles = particles.filter((pt) => pt.life < pt.max);
    }

    function drawRoundRect(x, y, rw, rh, rad) {
      const r = Math.min(rad, rw / 2, rh / 2);
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + rw, y, x + rw, y + rh, r);
      ctx.arcTo(x + rw, y + rh, x, y + rh, r);
      ctx.arcTo(x, y + rh, x, y, r);
      ctx.arcTo(x, y, x + rw, y, r);
      ctx.closePath();
    }

    function drawChalkDecor(ts, mult) {
      const boost = Math.min(0.08, (mult - 1) * 0.012);
      const baseAlpha = 0.11 + boost;

      // Left chalk diagram: Complete graph K₄
      const gx = Math.max(58, w * 0.16);
      const gy = Math.max(92, h * 0.36);
      const gr = Math.min(48, w * 0.11);
      const verts = [
        { x: gx, y: gy - gr },
        { x: gx + gr * 0.94, y: gy - gr * 0.1 },
        { x: gx + gr * 0.56, y: gy + gr * 0.88 },
        { x: gx - gr * 0.78, y: gy + gr * 0.42 }
      ];
      ctx.save();
      ctx.strokeStyle = \`rgba(218, 240, 232, \${baseAlpha})\`;
      ctx.lineWidth = 1.25;
      for (let i = 0; i < verts.length; i++) {
        for (let j = i + 1; j < verts.length; j++) {
          ctx.beginPath();
          ctx.moveTo(verts[i].x, verts[i].y);
          ctx.lineTo(verts[j].x, verts[j].y);
          ctx.stroke();
        }
      }
      ctx.fillStyle = \`rgba(235, 248, 242, \${baseAlpha + 0.06})\`;
      for (const v of verts) {
        ctx.beginPath();
        ctx.arc(v.x, v.y, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.font = '600 11px "Roboto Variable", Roboto, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('K₄', gx, gy + gr + 16);

      // Right chalk diagram: Venn diagram (A ∩ B)
      const vx = w - Math.max(66, w * 0.17);
      const vy = Math.max(106, h * 0.40);
      const vr = Math.min(34, w * 0.085);
      ctx.beginPath(); ctx.arc(vx - vr * 0.48, vy, vr, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(vx + vr * 0.48, vy, vr, 0, Math.PI * 2); ctx.stroke();
      ctx.fillText('A ∩ B', vx, vy + vr + 16);
      ctx.restore();

      // Subtle drifting discrete-math chalk symbols
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const g of glyphs) {
        const sway = reduceMotion ? 0 : Math.sin(ts * 0.0008 + g.phase) * 7;
        ctx.font = \`500 \${g.size}px "Roboto Variable", Roboto, sans-serif\`;
        ctx.fillStyle = \`rgba(218, 242, 232, \${g.alpha + boost * 0.5})\`;
        ctx.fillText(g.glyph, g.x * w + sway, g.y * h);
      }
      ctx.restore();

      // Tiny chalk dust motes
      ctx.save();
      for (const m of motes) {
        ctx.fillStyle = \`rgba(240, 248, 244, \${m.alpha})\`;
        ctx.beginPath();
        ctx.arc(m.x * w, m.y * h, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    function drawVogyAura(ts, mult) {
      const auraCol = getAuraColor(mult);
      const vogyY = h - 38;
      const pulse = reduceMotion ? 0 : Math.sin(ts * 0.0042) * 5;
      const baseR = 40 + mult * 8 + pulse;

      // Soft multi-layered energy bloom behind Vogy
      const bloom = ctx.createRadialGradient(playerX, vogyY, 6, playerX, vogyY, baseR * 1.65);
      bloom.addColorStop(0, \`rgba(\${auraCol.rgb}, \${0.26 + Math.min(0.24, mult * 0.03)})\`);
      bloom.addColorStop(0.55, \`rgba(\${auraCol.rgb}, 0.08)\`);
      bloom.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = bloom;
      ctx.beginPath();
      ctx.arc(playerX, vogyY, baseR * 1.65, 0, Math.PI * 2);
      ctx.fill();

      // Elliptical floor aura ring + rotating dashed inner ring
      ctx.save();
      ctx.strokeStyle = \`rgba(\${auraCol.rgb}, 0.62)\`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(playerX, h - 18, 36 + mult * 3.5, 9.5, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = \`rgba(\${auraCol.rgb}, 0.34)\`;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([6, 6]);
      ctx.lineDashOffset = reduceMotion ? 0 : -ts * 0.028;
      ctx.beginPath();
      ctx.ellipse(playerX, h - 18, 48 + mult * 4.5, 13, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Orbiting sparks around Vogy (count scales with multiplier)
      if (!reduceMotion) {
        const sparkCount = 2 + mult;
        for (let i = 0; i < sparkCount; i++) {
          const ang = ts * (0.002 + mult * 0.0002) + (i * Math.PI * 2) / sparkCount;
          const ox = playerX + Math.cos(ang) * (38 + mult * 3.8);
          const oy = vogyY + Math.sin(ang) * 14 - 4;
          const depthA = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(ang));
          ctx.fillStyle = \`rgba(\${auraCol.rgb}, \${depthA})\`;
          ctx.beginPath();
          ctx.arc(ox, oy, 2.0 + Math.min(2.0, mult * 0.22), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    function draw(ts) {
      ctx.save();
      ctx.scale(dpr, dpr);

      if (shakeTime > 0 && !reduceMotion) {
        const mag = shakeTime * 18;
        ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag * 0.6);
      }

      // Deep slate-emerald Room 420 chalkboard backdrop
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#18302d');
      bg.addColorStop(0.55, '#122423');
      bg.addColorStop(1, '#0c1919');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Soft overhead lecture-lamp spotlight
      const spot = ctx.createRadialGradient(w * 0.5, h * 0.12, 16, w * 0.5, h * 0.35, Math.max(w, h) * 0.72);
      spot.addColorStop(0, 'rgba(130, 198, 178, 0.13)');
      spot.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = spot;
      ctx.fillRect(0, 0, w, h);

      const mult = getMultiplier(combo);
      drawChalkDecor(ts, mult);

      // Subtle chalkboard wooden chalk ledge at bottom
      const ledgeGrad = ctx.createLinearGradient(0, h - 8, 0, h);
      ledgeGrad.addColorStop(0, '#4f3a29');
      ledgeGrad.addColorStop(1, '#2f2116');
      ctx.fillStyle = ledgeGrad;
      ctx.fillRect(0, h - 8, w, 8);
      ctx.fillStyle = 'rgba(246, 207, 120, 0.18)';
      ctx.fillRect(0, h - 8, w, 1);

      // Rule progress bar across top of chalkboard
      if (phase === 'playing') {
        const frac = Math.max(0, Math.min(1, 1 - ruleTimer / RULE_DURATION));
        ctx.fillStyle = RULES[ruleIndex].inverted ? '#ff6a79' : getAuraColor(mult).hex;
        ctx.fillRect(0, 0, w * frac, 3);
      }

      // Expanding sweep wave on rule switch
      if (ruleSweep > 0 && !reduceMotion) {
        const sy = (1 - ruleSweep) * h;
        const swGrad = ctx.createLinearGradient(0, sy - 38, 0, sy + 12);
        const col = RULES[ruleIndex].inverted ? '255, 106, 121' : '246, 207, 120';
        swGrad.addColorStop(0, \`rgba(\${col}, 0)\`);
        swGrad.addColorStop(0.75, \`rgba(\${col}, \${0.28 * ruleSweep})\`);
        swGrad.addColorStop(1, \`rgba(\${col}, 0)\`);
        ctx.fillStyle = swGrad;
        ctx.fillRect(0, sy - 38, w, 50);
      }

      // Dynamic Vogy aura rings & sparks
      drawVogyAura(ts, mult);

      // Catch shockwave ripples
      for (const r of ripples) {
        const a = Math.max(0, 1 - r.life / r.max);
        ctx.save();
        ctx.globalAlpha = a * 0.8;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = 2.2 * a + 0.6;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Luminous beveled formula chips with falling light trails
      for (const tok of tokens) {
        const isGold = tok.kind === 'gold';
        const bob = reduceMotion ? 0 : Math.sin(ts * 0.0042 + tok.bobPhase) * 2;
        const cx = tok.x;
        const cy = tok.y + bob;
        const x = cx - tok.w / 2;
        const y = cy - tok.h / 2;

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, tok.alpha));

        // Falling luminous trail fading upward
        const trailLen = isGold ? 48 : 34;
        const trail = ctx.createLinearGradient(cx, y - trailLen, cx, y + 6);
        trail.addColorStop(0, 'rgba(0,0,0,0)');
        trail.addColorStop(1, isGold ? 'rgba(255, 217, 102, 0.36)' : 'rgba(138, 218, 200, 0.22)');
        ctx.fillStyle = trail;
        ctx.fillRect(x + 8, y - trailLen, tok.w - 16, trailLen + 6);

        // Rotating rays behind golden Q.E.D. orb
        if (isGold && !reduceMotion) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(ts * 0.0018);
          ctx.strokeStyle = 'rgba(255, 224, 130, 0.42)';
          ctx.lineWidth = 1.6;
          for (let k = 0; k < 8; k++) {
            const a = (k * Math.PI) / 4;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * 20, Math.sin(a) * 20);
            ctx.lineTo(Math.cos(a) * 29, Math.sin(a) * 29);
            ctx.stroke();
          }
          ctx.restore();
        }

        // Chip body gradient
        const bodyGrad = ctx.createLinearGradient(0, y, 0, y + tok.h);
        if (isGold) {
          bodyGrad.addColorStop(0, '#6c4d14');
          bodyGrad.addColorStop(1, '#442e09');
        } else {
          bodyGrad.addColorStop(0, '#264341');
          bodyGrad.addColorStop(1, '#192e2e');
        }
        ctx.shadowColor = isGold ? 'rgba(255, 217, 102, 0.58)' : 'rgba(110, 214, 192, 0.32)';
        ctx.shadowBlur = isGold ? 18 : 11;
        drawRoundRect(x, y, tok.w, tok.h, 17);
        ctx.fillStyle = bodyGrad;
        ctx.fill();
        ctx.shadowBlur = 0;

        // Top specular edge & outer rim
        ctx.lineWidth = isGold ? 2.1 : 1.5;
        ctx.strokeStyle = isGold ? '#ffd966' : 'rgba(196, 238, 226, 0.72)';
        ctx.stroke();

        ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
        drawRoundRect(x + 6, y + 3, tok.w - 12, 6, 3);
        ctx.fill();

        // Crisp chalk-white formula text
        ctx.fillStyle = isGold ? '#fff8db' : '#f4fbf8';
        ctx.font = '700 13.5px "Roboto Variable", Roboto, "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tok.label, cx, cy + 0.5);
        ctx.restore();
      }

      // Sparks
      for (const pt of particles) {
        const a = Math.max(0, 1 - pt.life / pt.max);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Short crisp score popups
      for (const p of popups) {
        const a = Math.max(0, 1 - p.life / p.max);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.font = (p.large ? '800 16px' : '700 14px') + ' "Roboto Variable", Roboto, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.text, p.x, p.y);
        ctx.restore();
      }

      // Subtle feedback flash vignette
      if (screenFlash > 0) {
        const col = flashKind === 'bad'
          ? 'rgba(220, 52, 68, 0.30)'
          : (flashKind === 'gold' ? 'rgba(255, 217, 102, 0.24)' : 'rgba(79, 224, 160, 0.16)');
        ctx.fillStyle = col;
        ctx.globalAlpha = screenFlash;
        ctx.fillRect(0, 0, w, h);
        ctx.globalAlpha = 1;
      }

      // Soft inner vignette
      const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.36, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(4, 10, 10, 0.38)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);

      ctx.restore();
    }

    function loop(ts) {
      if (!openFlag) {
        rafId = 0;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      step(dt);
      draw(ts);
      rafId = requestAnimationFrame(loop);
    }

    function updatePointerX(clientX) {
      const rect = arenaWrap.getBoundingClientRect();
      targetX = Math.max(46, Math.min(w - 46, clientX - rect.left));
    }

    let dragging = false;
    arenaWrap.addEventListener('pointerdown', (e) => {
      if (phase !== 'playing') return;
      dragging = true;
      updatePointerX(e.clientX);
      VogyNav.Sound?.unlock?.();
    });
    arenaWrap.addEventListener('pointermove', (e) => {
      if (phase !== 'playing') return;
      if (e.pointerType === 'mouse' || dragging) updatePointerX(e.clientX);
    });
    window.addEventListener('pointerup', () => { dragging = false; });

    window.addEventListener('keydown', (e) => {
      if (!openFlag) return;
      if (e.key === 'Escape') {
        close();
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A' || e.key === 'ф' || e.key === 'Ф') keys.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D' || e.key === 'в' || e.key === 'В') keys.right = true;
    });
    window.addEventListener('keyup', (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A' || e.key === 'ф' || e.key === 'Ф') keys.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D' || e.key === 'в' || e.key === 'В') keys.right = false;
    });

    closeBtn?.addEventListener('click', close);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) close();
    });

    function open() {
      openFlag = true;
      phase = 'idle';
      modal.hidden = false;
      const saved = VogyNav.Storage.getAuraGameState();
      if (!saved.unlocked) {
        VogyNav.Storage.saveAuraGameState({ unlocked: true });
        notifySaved();
      }
      keys.left = false;
      keys.right = false;
      tokens = [];
      popups = [];
      particles = [];
      ripples = [];
      aura = 0;
      combo = 0;
      lives = MAX_LIVES;
      timeLeft = ROUND_SECONDS;
      applyRuleBanner(RULES[0], false);
      renderHud();
      showIntroOverlay();

      if (vogyCanvas && VogyNav.MascotAnimator && !vogyAnim) {
        vogyAnim = VogyNav.MascotAnimator.create(vogyCanvas);
      }
      vogyAnim?.setPose('wave');

      requestAnimationFrame(() => {
        resizeArena();
        vogyAnim?.fit();
        lastTs = performance.now();
        if (!rafId) rafId = requestAnimationFrame(loop);
      });
    }

    function close() {
      openFlag = false;
      phase = 'idle';
      keys.left = false;
      keys.right = false;
      modal.hidden = true;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (vogyAnim) {
        vogyAnim.destroy();
        vogyAnim = null;
      }
    }

    window.addEventListener('resize', () => {
      if (openFlag) resizeArena();
    });

    return { open, close, isOpen: () => openFlag };
  }

  VogyNav.AuraGame = {
    ROUND_SECONDS,
    MAX_LIVES,
    RULES,
    RANKS,
    getRank,
    getMultiplier,
    evaluateCatch,
    init
  };
})(window);
`,t=`.aura-game-panel {
  width: min(560px, calc(100% - 16px));
  max-height: calc(100dvh - 20px);
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  overflow: hidden;
}

.aura-game-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.aura-title-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.aura-title-wrap h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: var(--heading-text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.aura-title-icon {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 9px;
  background: var(--selected-surface);
  color: var(--selected-text);
  flex-shrink: 0;
}

.aura-hud {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.aura-hud-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 10px;
  border-radius: 999px;
  background: var(--day-surface);
  border: 1px solid var(--line);
  font-size: 12.5px;
  color: var(--text);
  font-variant-numeric: tabular-nums;
}

.aura-combo-pill {
  font-weight: 700;
  color: var(--selected-text);
}

.aura-combo-pill.is-hot {
  background: var(--blue);
  border-color: var(--blue);
  color: var(--on-accent);
}

.aura-timer-pill {
  font-weight: 700;
}

.aura-timer-pill.is-urgent {
  background: #fee2e2;
  border-color: #ef4444;
  color: #991b1b;
}

:root:is([data-theme="telegram"], [data-theme="newyear"]) .aura-timer-pill.is-urgent {
  background: #471c22;
  border-color: #f26d70;
  color: #fecaca;
}

.aura-hud-lives {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.aura-heart {
  display: grid;
  place-items: center;
  color: var(--accent-red);
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.aura-heart.is-lost {
  opacity: 0.2;
  transform: scale(0.84);
}

.aura-rule-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 11px;
  border-radius: 12px;
  background: var(--selected-surface);
  border: 1px solid var(--control-border);
  font-size: 13px;
}

.aura-rule-banner.is-inverted {
  background: #fef2f2;
  border-color: #fca5a5;
}

:root:is([data-theme="telegram"], [data-theme="newyear"]) .aura-rule-banner.is-inverted {
  background: #3e1d24;
  border-color: #b84b58;
}

.aura-rule-banner.is-switching {
  animation: aura-rule-pop 0.45s cubic-bezier(0.22, 1, 0.36, 1);
}

@keyframes aura-rule-pop {
  0% { transform: scale(0.97); opacity: 0.72; }
  60% { transform: scale(1.015); opacity: 1; }
  100% { transform: scale(1); }
}

.aura-rule-tag {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--blue);
  color: var(--on-accent);
  font-size: 11px;
  font-weight: 700;
}

.aura-rule-banner.is-inverted .aura-rule-tag {
  background: var(--accent-red);
  color: #fff;
}

.aura-rule-banner strong {
  font-size: 13px;
  color: var(--heading-text);
}

.aura-arena-wrap {
  position: relative;
  width: 100%;
  height: clamp(300px, 52dvh, 420px);
  border-radius: 16px;
  overflow: hidden;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  background: #122423;
  box-shadow: inset 0 0 0 1px rgba(218, 240, 232, 0.14);
}

#auraGameCanvas {
  width: 100%;
  height: 100%;
  display: block;
  touch-action: none;
}

.aura-vogy-canvas {
  position: absolute;
  bottom: 7px;
  left: 0;
  width: 84px;
  height: 92px;
  pointer-events: none;
  will-change: transform;
  filter: drop-shadow(0 8px 14px rgba(0, 0, 0, 0.42));
}

.aura-overlay {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 16px;
  background: rgba(10, 22, 22, 0.56);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  z-index: 4;
}

.aura-overlay-card {
  width: min(320px, 100%);
  padding: 20px;
  border-radius: 16px;
  background: #162a28;
  border: 1px solid rgba(218, 240, 232, 0.2);
  box-shadow: 0 16px 36px rgba(0, 0, 0, 0.45);
  text-align: center;
  display: flex;
  flex-direction: column;
  gap: 12px;
  color: #f4fbf8;
}

.aura-overlay-card h3 {
  margin: 0;
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: #f4fbf8;
}

.aura-overlay-sub {
  margin: 0;
  font-size: 13px;
  line-height: 1.45;
  color: #c2ddd5;
}

.aura-overlay-sub strong {
  color: #ffd966;
}

.aura-meta-line {
  font-size: 12.5px;
  color: #b8d6cd;
  font-variant-numeric: tabular-nums;
}

.aura-record-tag {
  align-self: center;
  padding: 2px 10px;
  border-radius: 999px;
  background: rgba(246, 207, 120, 0.2);
  color: #ffd966;
  font-size: 11.5px;
  font-weight: 700;
}

.aura-start-btn {
  width: 100%;
  padding: 11px 16px;
  border: 0;
  background: #4fe0a0;
  color: #0b241d;
  font-size: 14px;
  font-weight: 700;
}

.aura-start-btn:hover {
  background: #67ebb1;
}

.aura-overlay-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.aura-overlay-actions .btn-primary {
  border: 0;
  background: #4fe0a0;
  color: #0b241d;
  font-weight: 700;
}

.aura-overlay-actions .btn-secondary {
  border: 1px solid rgba(218, 240, 232, 0.25);
  background: rgba(255, 255, 255, 0.08);
  color: #eef9f4;
}

.aura-overlay-actions button {
  padding: 10px 12px;
  font-weight: 600;
}

@media (max-width: 640px) {
  .aura-game-panel {
    width: calc(100% - 12px);
    padding: 11px;
    gap: 8px;
  }
  .aura-title-wrap h2 {
    font-size: 15px;
  }
  .aura-arena-wrap {
    height: clamp(280px, 54dvh, 370px);
  }
  .aura-vogy-canvas {
    width: 74px;
    height: 81px;
  }
}

`,e=`    <div class="modal-panel aura-game-panel" role="dialog" aria-modal="true" aria-labelledby="auraGameTitle">
      <div class="aura-game-head">
        <div class="aura-title-wrap">
          <span class="aura-title-icon" data-icon="aura"></span>
          <h2 id="auraGameTitle">Аура 420</h2>
        </div>
        <button type="button" id="auraGameCloseBtn" class="modal-close" aria-label="Закрыть игру" data-icon="close"></button>
      </div>
      <div class="aura-hud">
        <div class="aura-hud-pill"><span data-icon="aura"></span><span><strong id="auraHudScore">0</strong></span></div>
        <div class="aura-hud-pill aura-combo-pill" id="auraHudCombo">x1</div>
        <div class="aura-hud-pill aura-timer-pill" id="auraHudTimer">45с</div>
        <div class="aura-hud-lives" id="auraHudLives" aria-label="Жизни"></div>
      </div>
      <div id="auraRuleBanner" class="aura-rule-banner">
        <span id="auraRuleTag" class="aura-rule-tag">Булева</span>
        <strong id="auraRuleTitle">Истина (= 1)</strong>
      </div>
      <div id="auraArenaWrap" class="aura-arena-wrap">
        <canvas id="auraGameCanvas"></canvas>
        <canvas id="auraVogyCanvas" class="aura-vogy-canvas" width="120" height="132" aria-hidden="true"></canvas>
        <div id="auraGameOverlay" class="aura-overlay"></div>
      </div>
    </div>
`,a={source:n,css:t,contents:{auraGameModal:e}};export{a as feature};
