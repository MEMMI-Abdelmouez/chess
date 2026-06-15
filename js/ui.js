(function () {
  'use strict';

  const E = window.Engine;
  const GLYPH = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
  const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const INITIAL_COUNT = { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 };
  const DEFAULT_MIN = 10;

  // ---- mutable game model -------------------------------------------------
  let states, moves, keys;        // history stacks
  let selected = null;            // [r,c] currently selected
  let candidates = [];            // legal moves from selected square
  let flipped = false;            // manual flip
  let gameOver = false;
  let lastMove = null;            // { from:[r,c], to:[r,c] }
  let audioCtx = null;

  let clocks = { w: DEFAULT_MIN * 60000, b: DEFAULT_MIN * 60000 };
  let clockTimer = null;
  let lastTick = 0;

  const settings = {
    sound: true, coordinates: true, highlights: true, autoflip: false,
    timer: false, timerMinutes: 10
  };

  // ---- DOM refs (filled in init) -----------------------------------------
  const el = {};

  function $(id) { return document.getElementById(id); }
  function current() { return states[states.length - 1]; }

  function init() {
    [
      'board', 'boardWrap', 'status', 'moveList', 'overlay',
      'nameTop', 'nameBottom', 'capTop', 'capBottom', 'clockTop', 'clockBottom',
      'promoModal', 'promoChoices'
    ].forEach(id => { el[id] = $(id); });

    loadSettings();
    buildBoard();
    el.board.addEventListener('click', onBoardClick);
    newGame();
  }

  // ---- settings -----------------------------------------------------------
  function loadSettings() {
    try {
      const raw = localStorage.getItem('chess_settings');
      if (raw) Object.assign(settings, JSON.parse(raw));
    } catch (e) { /* ignore */ }
  }
  function saveSettings() {
    try { localStorage.setItem('chess_settings', JSON.stringify(settings)); } catch (e) { /* ignore */ }
  }
  function getSettings() { return Object.assign({}, settings); }
  function setSetting(key, value) {
    settings[key] = value;
    saveSettings();
    if (key === 'timer' || key === 'timerMinutes') resetClocks();
    applyBodyClasses();
    render();
  }
  function applyBodyClasses() {
    document.body.classList.toggle('show-coords', settings.coordinates);
    document.body.classList.toggle('show-hints', settings.highlights);
    document.body.classList.toggle('timer-on', settings.timer);
  }

  // ---- board construction -------------------------------------------------
  function buildBoard() {
    el.board.innerHTML = '';
    for (let i = 0; i < 64; i++) {
      const sq = document.createElement('div');
      sq.className = 'square';
      const lbl = document.createElement('span');
      lbl.className = 'coord';
      sq.appendChild(lbl);
      const pc = document.createElement('span');
      pc.className = 'piece';
      sq.appendChild(pc);
      el.board.appendChild(sq);
    }
  }

  function orientation() {
    if (settings.autoflip && !gameOver) return current().turn === 'b';
    return flipped;
  }

  // ---- new game / history -------------------------------------------------
  function newGame() {
    states = [E.initialState()];
    moves = [];
    keys = [E.positionKey(states[0])];
    selected = null; candidates = []; lastMove = null; gameOver = false;
    resetClocks();
    applyBodyClasses();
    hideOverlay();
    render();
  }

  function undo() {
    if (states.length <= 1 || gameOver) {
      // allow undo even when game over (take back the finishing move)
      if (!(gameOver && states.length > 1)) return;
    }
    states.pop(); moves.pop(); keys.pop();
    selected = null; candidates = [];
    gameOver = false;
    hideOverlay();
    const last = moves[moves.length - 1];
    lastMove = last ? { from: last.move.from, to: last.move.to } : null;
    resetClocks();
    render();
  }

  function flip() { flipped = !flipped; render(); }

  // ---- interaction --------------------------------------------------------
  function onBoardClick(ev) {
    if (gameOver) return;
    const sqEl = ev.target.closest('.square');
    if (!sqEl) return;
    const r = +sqEl.dataset.r, c = +sqEl.dataset.c;
    const s = current();
    const piece = s.board[r][c];

    // clicking a destination of the selected piece
    if (selected) {
      const targets = candidates.filter(m => m.to[0] === r && m.to[1] === c);
      if (targets.length > 0) {
        if (targets.length > 1 && targets[0].flags.promotion) {
          askPromotion(s.turn).then(choice => {
            const chosen = targets.find(m => (m.flags.promotion || 'Q') === choice) || targets[0];
            doMove(chosen);
          });
        } else {
          doMove(targets[0]);
        }
        return;
      }
    }

    // (re)select own piece
    if (piece && E.pieceColor(piece) === s.turn) {
      selected = [r, c];
      candidates = E.legalMovesFrom(s, r, c);
    } else {
      selected = null; candidates = [];
    }
    render();
  }

  function doMove(move) {
    const s = current();
    const san = E.moveToSAN(s, move);
    const ns = E.makeMove(s, move);
    states.push(ns);
    moves.push({ move, san });
    keys.push(E.positionKey(ns));
    lastMove = { from: move.from, to: move.to };
    selected = null; candidates = [];

    const captured = s.board[move.to[0]][move.to[1]] !== null || move.flags.enPassant;
    switchClock();
    render();

    const st = E.status(ns);
    if (st.over) {
      endGame(st.result, st.reason);
    } else {
      playSound(st.reason === 'check' ? 'check' : (captured ? 'capture' : 'move'));
      // threefold repetition
      const k = keys[keys.length - 1];
      if (keys.filter(x => x === k).length >= 3) endGame('draw', 'repetition');
    }
  }

  // ---- promotion modal ----------------------------------------------------
  function askPromotion(color) {
    return new Promise(resolve => {
      el.promoChoices.innerHTML = '';
      [['Q', 'queen'], ['R', 'rook'], ['B', 'bishop'], ['N', 'knight']].forEach(([letter, key]) => {
        const b = document.createElement('button');
        b.className = 'promo-choice ' + (color === 'w' ? 'white' : 'black');
        b.innerHTML = '<span class="piece">' + GLYPH[letter.toLowerCase()] + '</span>';
        b.title = window.I18N.t(key);
        b.setAttribute('aria-label', window.I18N.t(key));
        b.addEventListener('click', () => { closePromo(); resolve(letter); });
        el.promoChoices.appendChild(b);
      });
      el.promoModal.classList.add('open');
    });
  }
  function closePromo() { el.promoModal.classList.remove('open'); }

  // ---- end game -----------------------------------------------------------
  function endGame(result, reason, vars) {
    gameOver = true;
    stopClock();
    playSound('end');
    render();
    showOverlay(result, reason, vars);
  }

  function resign() {
    if (gameOver) return;
    const side = current().turn;
    const winner = side === 'w' ? 'black' : 'white';
    endGame(winner, 'resign', { side: sideName(side) });
  }
  function agreeDraw() {
    if (gameOver) return;
    endGame('draw', 'agreement');
  }

  function resultText(result, reason, vars) {
    const T = window.I18N.t;
    let head;
    if (result === 'draw') head = T('result_draw');
    else if (result === 'white') head = T('result_white_wins');
    else head = T('result_black_wins');
    const reasonText = T('reason_' + reason, vars);
    return { head, sub: reasonText };
  }

  function showOverlay(result, reason, vars) {
    const { head, sub } = resultText(result, reason, vars);
    el.overlay.innerHTML =
      '<div class="overlay-card">' +
      '<div class="overlay-result ' + result + '">' + escapeHtml(head) + '</div>' +
      '<div class="overlay-reason">' + escapeHtml(sub) + '</div>' +
      '<button id="overlayNew" class="btn btn-primary">' + escapeHtml(window.I18N.t('new_game')) + '</button>' +
      '</div>';
    el.overlay.classList.add('open');
    const b = $('overlayNew');
    if (b) b.addEventListener('click', newGame);
  }
  function hideOverlay() { el.overlay.classList.remove('open'); el.overlay.innerHTML = ''; }

  // ---- clocks -------------------------------------------------------------
  function resetClocks() {
    stopClock();
    const ms = (settings.timerMinutes || DEFAULT_MIN) * 60000;
    clocks = { w: ms, b: ms };
    if (settings.timer && !gameOver && states && states.length > 1) startClock();
  }
  function switchClock() {
    if (!settings.timer || gameOver) return;
    startClock();
  }
  function startClock() {
    stopClock();
    lastTick = performance.now();
    clockTimer = setInterval(tickClock, 200);
  }
  function stopClock() { if (clockTimer) { clearInterval(clockTimer); clockTimer = null; } }
  function tickClock() {
    const now = performance.now();
    const dt = now - lastTick; lastTick = now;
    const side = current().turn;
    clocks[side] = Math.max(0, clocks[side] - dt);
    if (clocks[side] <= 0) {
      stopClock();
      endGame(side === 'w' ? 'black' : 'white', 'timeout', { side: sideName(side) });
      return;
    }
    renderClocks();
  }
  function fmtClock(ms) {
    const total = Math.ceil(ms / 1000);
    const m = Math.floor(total / 60), s = total % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  // ---- sound (WebAudio, no assets) ---------------------------------------
  function playSound(type) {
    if (!settings.sound) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const map = {
        move: [[330, 0.05]], capture: [[180, 0.08]],
        check: [[660, 0.06], [880, 0.06]], end: [[440, 0.1], [294, 0.16]]
      };
      const seq = map[type] || map.move;
      let when = audioCtx.currentTime;
      seq.forEach(([freq, dur]) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine'; osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, when);
        gain.gain.exponentialRampToValueAtTime(0.25, when + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);
        osc.connect(gain); gain.connect(audioCtx.destination);
        osc.start(when); osc.stop(when + dur + 0.02);
        when += dur;
      });
    } catch (e) { /* audio not available */ }
  }

  // ---- rendering ----------------------------------------------------------
  function sideName(color) { return color === 'w' ? window.I18N.t('white') : window.I18N.t('black'); }

  function render() {
    const s = current();
    const flip = orientation();
    const squares = el.board.children;
    const checkColor = E.inCheck(s, s.turn) ? s.turn : null;
    const kingSq = checkColor ? E.findKing(s, checkColor) : null;

    const destSet = {};
    candidates.forEach(m => { destSet[m.to[0] + ',' + m.to[1]] = true; });

    for (let i = 0; i < 64; i++) {
      const dr = Math.floor(i / 8), dc = i % 8;
      const r = flip ? 7 - dr : dr;
      const c = flip ? 7 - dc : dc;
      const sqEl = squares[i];
      sqEl.dataset.r = r; sqEl.dataset.c = c;

      const dark = (r + c) % 2 === 1;
      sqEl.classList.toggle('dark', dark);
      sqEl.classList.toggle('light', !dark);

      const piece = s.board[r][c];
      const pieceEl = sqEl.querySelector('.piece');
      if (piece) {
        pieceEl.textContent = GLYPH[piece.toLowerCase()];
        pieceEl.className = 'piece ' + (E.pieceColor(piece) === 'w' ? 'white' : 'black');
      } else {
        pieceEl.textContent = '';
        pieceEl.className = 'piece';
      }

      // highlight states
      const isSel = selected && selected[0] === r && selected[1] === c;
      const isDest = !!destSet[r + ',' + c];
      const isLast = lastMove && ((lastMove.from[0] === r && lastMove.from[1] === c) ||
        (lastMove.to[0] === r && lastMove.to[1] === c));
      const isCheck = kingSq && kingSq[0] === r && kingSq[1] === c;
      sqEl.classList.toggle('selected', !!isSel);
      sqEl.classList.toggle('dest', isDest && !piece);
      sqEl.classList.toggle('dest-capture', isDest && !!piece);
      sqEl.classList.toggle('last', !!isLast);
      sqEl.classList.toggle('in-check', !!isCheck);

      // coordinate labels (file on bottom row, rank on left column of display)
      const lbl = sqEl.querySelector('.coord');
      let txt = '';
      if (dc === 0) txt += (8 - r);
      if (dr === 7) txt += (txt ? ' ' : '') + E.FILES[c];
      lbl.textContent = '';
      lbl.dataset.rank = (dc === 0) ? (8 - r) : '';
      lbl.dataset.file = (dr === 7) ? E.FILES[c] : '';
    }

    renderSidebar();
    renderStatus();
    renderClocks();
    updateNames(flip);
  }

  function updateNames(flip) {
    // bottom side is whatever color sits at the bottom of the board
    const bottomColor = flip ? 'b' : 'w';
    el.nameBottom.textContent = sideName(bottomColor);
    el.nameTop.textContent = sideName(bottomColor === 'w' ? 'b' : 'w');
    el.nameBottom.className = 'player-name ' + (bottomColor === 'w' ? 'white' : 'black');
    el.nameTop.className = 'player-name ' + (bottomColor === 'w' ? 'black' : 'white');
  }

  function countCaptured() {
    const s = current();
    const cnt = { w: {}, b: {} };
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const p = s.board[r][c];
      if (!p) continue;
      const col = E.pieceColor(p), t = p.toLowerCase();
      cnt[col][t] = (cnt[col][t] || 0) + 1;
    }
    const lost = { w: [], b: [] };
    ['w', 'b'].forEach(col => {
      for (const t in INITIAL_COUNT) {
        const missing = INITIAL_COUNT[t] - (cnt[col][t] || 0);
        for (let i = 0; i < missing; i++) lost[col].push(t);
      }
    });
    return lost; // lost.w = white pieces captured (by black), lost.b = black pieces captured (by white)
  }

  function materialScore(lost) {
    let w = 0, b = 0;
    lost.b.forEach(t => { w += VALUE[t]; }); // white captured black material
    lost.w.forEach(t => { b += VALUE[t]; });
    return w - b; // >0 white ahead
  }

  function capturedHtml(list, colorClass, advantage) {
    const order = { q: 0, r: 1, b: 2, n: 3, p: 4 };
    const sorted = list.slice().sort((a, b) => (order[a] - order[b]));
    let html = sorted.map(t => '<span class="cap ' + colorClass + '">' + GLYPH[t] + '</span>').join('');
    if (advantage > 0) html += '<span class="adv">+' + advantage + '</span>';
    return html;
  }

  function renderSidebar() {
    const flip = orientation();
    const bottomColor = flip ? 'b' : 'w';
    const lost = countCaptured();
    const score = materialScore(lost);

    // pieces captured BY bottom player = pieces of the opposite color that were lost
    const capturedByBottom = bottomColor === 'w' ? lost.b : lost.w;
    const capturedByTop = bottomColor === 'w' ? lost.w : lost.b;
    const bottomAdv = bottomColor === 'w' ? Math.max(0, score) : Math.max(0, -score);
    const topAdv = bottomColor === 'w' ? Math.max(0, -score) : Math.max(0, score);

    el.capBottom.innerHTML = capturedHtml(capturedByBottom, bottomColor === 'w' ? 'black' : 'white', bottomAdv);
    el.capTop.innerHTML = capturedHtml(capturedByTop, bottomColor === 'w' ? 'white' : 'black', topAdv);

    // move list
    let html = '';
    for (let i = 0; i < moves.length; i += 2) {
      const n = (i / 2) + 1;
      const w = moves[i] ? moves[i].san : '';
      const b = moves[i + 1] ? moves[i + 1].san : '';
      html += '<div class="move-row"><span class="move-num">' + n + '.</span>' +
        '<span class="move-w">' + escapeHtml(w) + '</span>' +
        '<span class="move-b">' + escapeHtml(b) + '</span></div>';
    }
    if (!html) html = '<div class="move-empty">' + escapeHtml(window.I18N.t('no_moves')) + '</div>';
    el.moveList.innerHTML = html;
    el.moveList.scrollTop = el.moveList.scrollHeight;
  }

  function renderStatus() {
    const s = current();
    const T = window.I18N.t;
    if (gameOver) {
      el.status.classList.add('over');
      return; // overlay shows the result; keep last status text under it
    }
    el.status.classList.remove('over');
    let txt = s.turn === 'w' ? T('turn_white') : T('turn_black');
    const check = E.inCheck(s, s.turn);
    el.status.innerHTML = '<span class="turn-dot ' + (s.turn === 'w' ? 'white' : 'black') + '"></span>' +
      '<span>' + escapeHtml(txt) + '</span>' +
      (check ? '<span class="check-flag">' + escapeHtml(T('check')) + '</span>' : '');
  }

  function renderClocks() {
    if (!settings.timer) { el.clockTop.textContent = ''; el.clockBottom.textContent = ''; return; }
    const flip = orientation();
    const bottomColor = flip ? 'b' : 'w';
    el.clockBottom.textContent = fmtClock(clocks[bottomColor]);
    el.clockTop.textContent = fmtClock(clocks[bottomColor === 'w' ? 'b' : 'w']);
    const s = current();
    el.clockBottom.classList.toggle('active', !gameOver && s.turn === bottomColor);
    el.clockTop.classList.toggle('active', !gameOver && s.turn !== bottomColor);
  }

  // re-render after a language change
  function applyLang() { render(); if (el.overlay.classList.contains('open')) { /* overlay text static; leave */ } }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, ch => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
    ));
  }

  window.UI = {
    init, newGame, undo, flip, resign, agreeDraw, applyLang,
    getSettings, setSetting,
    isOver: () => gameOver,
    canUndo: () => states && states.length > 1,
    turn: () => current().turn,
    sideName: () => sideName(current().turn)
  };
})();
