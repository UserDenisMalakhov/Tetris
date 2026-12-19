(() => {
  "use strict";

  const COLS = 10;
  const ROWS = 20;
  const NEXT_COUNT = 3;
  const DAS = 150;
  const ARR = 35;
  const SOFT_MS = 45;
  const BEST_KEY = "tetris-best";

  const COLORS = {
    I: "#3ee0d2",
    O: "#f5c542",
    T: "#b06cff",
    S: "#5dce6a",
    Z: "#ff5d73",
    J: "#4c8dff",
    L: "#ff9a3c",
  };

  const SHAPES = {
    I: [
      [0, 0, 0, 0],
      [1, 1, 1, 1],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ],
    O: [
      [1, 1],
      [1, 1],
    ],
    T: [
      [0, 1, 0],
      [1, 1, 1],
      [0, 0, 0],
    ],
    S: [
      [0, 1, 1],
      [1, 1, 0],
      [0, 0, 0],
    ],
    Z: [
      [1, 1, 0],
      [0, 1, 1],
      [0, 0, 0],
    ],
    J: [
      [1, 0, 0],
      [1, 1, 1],
      [0, 0, 0],
    ],
    L: [
      [0, 0, 1],
      [1, 1, 1],
      [0, 0, 0],
    ],
  };

  const TYPES = Object.keys(SHAPES);
  const LINE_SCORES = [0, 100, 300, 500, 800];
  const LINE_NAMES = ["", "Одна линия", "Две линии", "Три линии", "Тетрис!"];

  // Wall kicks in screen space (y grows downward), from the SRS tables.
  const JLSTZ_KICKS = {
    "0>1": [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
    "1>2": [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
    "2>3": [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
    "3>0": [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
    "0>3": [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
    "3>2": [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
    "2>1": [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
    "1>0": [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  };

  const I_KICKS = {
    "0>1": [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
    "1>2": [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
    "2>3": [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
    "3>0": [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
    "0>3": [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
    "3>2": [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
    "2>1": [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
    "1>0": [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  };

  const EXTRA_KICKS = [[-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1], [0, 1]];

  const boardCanvas = document.getElementById("board");
  const nextCanvas = document.getElementById("next");
  const holdCanvas = document.getElementById("hold");
  const boardCtx = boardCanvas.getContext("2d");
  const nextCtx = nextCanvas.getContext("2d");
  const holdCtx = holdCanvas.getContext("2d");

  const scoreEl = document.getElementById("score");
  const linesEl = document.getElementById("lines");
  const levelEl = document.getElementById("level");
  const toNextEl = document.getElementById("tonext");
  const bestEl = document.getElementById("best");
  const overlay = document.getElementById("overlay");
  const ovKicker = document.getElementById("ov-kicker");
  const ovTitle = document.getElementById("ov-title");
  const ovText = document.getElementById("ov-text");
  const ovPrimary = document.getElementById("ov-primary");
  const ovSecondary = document.getElementById("ov-secondary");
  const toastEl = document.getElementById("toast");
  const soundBtn = document.getElementById("sound");
  const restartBtn = document.getElementById("restart");
  const pad = document.getElementById("pad");

  let board = emptyBoard();
  let bag = [];
  let queue = [];
  let piece = null;
  let held = null;
  let holdUsed = false;
  let score = 0;
  let lines = 0;
  let level = 1;
  let dropInterval = speedFor(1);
  let dropCounter = 0;
  let state = "ready";
  let best = loadBest();
  let bestAtStart = best;
  let soundOn = true;
  let audioCtx = null;
  let cell = 30;
  let last = 0;
  let toastTimer = 0;

  let keyLeft = false;
  let keyRight = false;
  let keyDown = false;
  let ptrLeft = false;
  let ptrRight = false;
  let ptrDown = false;
  let prefer = null;
  let dasDir = null;
  let dasTime = 0;
  let dasCharged = false;
  let dasAcc = 0;
  let suppressClick = false;
  const pointers = new Map();

  function emptyBoard() {
    return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  }

  function loadBest() {
    try {
      return Number(localStorage.getItem(BEST_KEY) || 0) || 0;
    } catch (err) {
      return 0;
    }
  }

  function saveBest() {
    try {
      localStorage.setItem(BEST_KEY, String(best));
    } catch (err) {
      /* private mode or file restrictions */
    }
  }

  function fmt(n) {
    return n.toLocaleString("ru-RU");
  }

  function speedFor(nextLevel) {
    return Math.max(70, Math.floor(900 * Math.pow(0.82, nextLevel - 1)));
  }

  function rotate(matrix, dir) {
    const n = matrix.length;
    const next = [];
    for (let y = 0; y < n; y++) {
      next[y] = [];
      for (let x = 0; x < n; x++) {
        next[y][x] = dir > 0 ? matrix[n - 1 - x][y] : matrix[x][n - 1 - y];
      }
    }
    return next;
  }

  function takeFromBag() {
    if (bag.length === 0) {
      bag = TYPES.slice();
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
    }
    return bag.pop();
  }

  function firstFilledRow(matrix) {
    for (let y = 0; y < matrix.length; y++) {
      if (matrix[y].some(Boolean)) return y;
    }
    return 0;
  }

  function makePiece(type) {
    const matrix = SHAPES[type].map((row) => row.slice());
    return {
      type,
      matrix,
      rotation: 0,
      x: Math.floor((COLS - matrix[0].length) / 2),
      y: -firstFilledRow(matrix),
    };
  }

  function collides(x, y, matrix) {
    for (let row = 0; row < matrix.length; row++) {
      for (let col = 0; col < matrix[row].length; col++) {
        if (!matrix[row][col]) continue;
        const nx = x + col;
        const ny = y + row;
        if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
        if (ny >= 0 && board[ny][nx]) return true;
      }
    }
    return false;
  }

  function playing() {
    return state === "playing" && piece;
  }

  function spawn(fromHold) {
    const type = queue.shift();
    queue.push(takeFromBag());
    piece = makePiece(type);
    holdUsed = Boolean(fromHold);
    dropCounter = 0;
    if (collides(piece.x, piece.y, piece.matrix)) gameOver();
  }

  function merge() {
    piece.matrix.forEach((row, y) => {
      row.forEach((filled, x) => {
        if (!filled) return;
        const ny = piece.y + y;
        const nx = piece.x + x;
        if (ny >= 0 && ny < ROWS && nx >= 0 && nx < COLS) board[ny][nx] = piece.type;
      });
    });
  }

  function clearLines() {
    let cleared = 0;
    for (let y = ROWS - 1; y >= 0; ) {
      if (board[y].every(Boolean)) {
        board.splice(y, 1);
        board.unshift(Array(COLS).fill(null));
        cleared++;
      } else {
        y--;
      }
    }
    return cleared;
  }

  function lock() {
    merge();
    const cleared = clearLines();
    if (cleared) {
      score += LINE_SCORES[cleared] * level;
      lines += cleared;
      const nextLevel = Math.floor(lines / 10) + 1;
      let message = LINE_NAMES[cleared];
      if (nextLevel !== level) {
        level = nextLevel;
        dropInterval = speedFor(level);
        message += ` · уровень ${level}`;
      }
      toast(message);
      if (cleared === 4) chime([523, 659, 784, 1046]);
      else chime([440, 440 + cleared * 80]);
    } else {
      tone(150, 0.05, 0.025);
    }
    rememberBest();
    spawn(false);
  }

  function stepDown(scoring) {
    if (!playing()) return false;
    if (!collides(piece.x, piece.y + 1, piece.matrix)) {
      piece.y += 1;
      if (scoring) score += 1;
      rememberBest();
      return true;
    }
    lock();
    return false;
  }

  function shift(dir) {
    if (!playing()) return false;
    const dx = dir === "left" ? -1 : 1;
    if (collides(piece.x + dx, piece.y, piece.matrix)) return false;
    piece.x += dx;
    return true;
  }

  function tryRotate(dir) {
    if (!playing() || piece.type === "O") return;
    const from = piece.rotation;
    const to = (from + (dir > 0 ? 1 : 3)) % 4;
    const matrix = rotate(piece.matrix, dir > 0 ? 1 : -1);
    const table = piece.type === "I" ? I_KICKS : JLSTZ_KICKS;
    const kicks = (table[`${from}>${to}`] || [[0, 0]]).concat(EXTRA_KICKS);
    for (let i = 0; i < kicks.length; i++) {
      const dx = kicks[i][0];
      const dy = kicks[i][1];
      if (!collides(piece.x + dx, piece.y + dy, matrix)) {
        piece.x += dx;
        piece.y += dy;
        piece.matrix = matrix;
        piece.rotation = to;
        tone(460, 0.06, 0.03);
        return;
      }
    }
  }

  function hardDrop() {
    if (!playing()) return;
    let dist = 0;
    while (!collides(piece.x, piece.y + 1, piece.matrix)) {
      piece.y += 1;
      dist++;
    }
    if (dist) score += dist * 2;
    tone(96, 0.06, 0.04);
    lock();
  }

  function holdPiece() {
    if (!playing() || holdUsed) return;
    if (!held) {
      held = piece.type;
      tone(320, 0.07, 0.03);
      spawn(true);
      return;
    }
    const swapped = makePiece(held);
    if (collides(swapped.x, swapped.y, swapped.matrix)) return;
    const previous = piece.type;
    held = previous;
    piece = swapped;
    holdUsed = true;
    dropCounter = 0;
    tone(320, 0.07, 0.03);
  }

  function ghostY() {
    let y = piece.y;
    while (!collides(piece.x, y + 1, piece.matrix)) y++;
    return y;
  }

  function rememberBest() {
    if (score > best) {
      best = score;
      saveBest();
    }
  }

  function startGame() {
    ensureAudio();
    board = emptyBoard();
    bag = [];
    queue = [];
    held = null;
    holdUsed = false;
    score = 0;
    lines = 0;
    level = 1;
    dropInterval = speedFor(1);
    dropCounter = 0;
    bestAtStart = best;
    for (let i = 0; i < NEXT_COUNT; i++) queue.push(takeFromBag());
    clearInputs();
    setState("playing");
    spawn(false);
  }

  function gameOver() {
    if (state === "over") return;
    rememberBest();
    tone(220, 0.18, 0.04);
    setState("over");
    setTimeout(() => {
      if (state === "over") tone(140, 0.28, 0.04);
    }, 90);
  }

  function togglePause() {
    if (state === "playing") setState("paused");
    else if (state === "paused") {
      ensureAudio();
      setState("playing");
    } else {
      startGame();
    }
  }

  function setState(next) {
    state = next;
    last = 0;
    if (next !== "playing") {
      clearInputs();
      toastEl.classList.remove("show");
    }
    renderOverlay();
  }

  function clearInputs() {
    keyLeft = keyRight = keyDown = false;
    ptrLeft = ptrRight = ptrDown = false;
    pointers.clear();
    prefer = null;
    dasDir = null;
    dasTime = 0;
    dasCharged = false;
    dasAcc = 0;
  }

  function renderOverlay() {
    overlay.hidden = state === "playing";
    if (state === "playing") return;
    ovSecondary.hidden = state !== "paused";
    if (state === "ready") {
      ovKicker.textContent = "классика";
      ovTitle.textContent = "Тетрис";
      ovText.textContent = "Соберите горизонтальные линии. Скорость растёт каждые 10 линий.";
      ovPrimary.textContent = "Играть";
    } else if (state === "paused") {
      ovKicker.textContent = "пауза";
      ovTitle.textContent = "Пауза";
      ovText.textContent = "Поле замерло. Продолжайте с того же места или начните заново.";
      ovPrimary.textContent = "Продолжить";
      ovSecondary.textContent = "Заново";
    } else {
      ovKicker.textContent = score > bestAtStart ? "новый рекорд" : "игра окончена";
      ovTitle.textContent = score > bestAtStart ? fmt(score) : "Конец";
      ovText.textContent = score > bestAtStart
        ? "Эта партия лучше предыдущего рекорда."
        : `Счёт ${fmt(score)}. Рекорд ${fmt(best)}.`;
      ovPrimary.textContent = "Ещё раз";
    }
  }

  function renderHUD() {
    scoreEl.textContent = fmt(score);
    linesEl.textContent = fmt(lines);
    levelEl.textContent = String(level);
    toNextEl.textContent = String(10 - (lines % 10));
    bestEl.textContent = fmt(best);
    holdCanvas.classList.toggle("is-used", holdUsed && Boolean(held));
    const pauseLabel = state === "paused" ? "Дальше" : state === "playing" ? "Пауза" : "Играть";
    document.querySelectorAll("[data-action='pause']").forEach((btn) => {
      btn.textContent = pauseLabel;
    });
    soundBtn.textContent = soundOn ? "Звук: вкл" : "Звук: выкл";
    soundBtn.setAttribute("aria-pressed", String(soundOn));
  }

  function toast(text) {
    toastEl.textContent = text;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 900);
  }

  function ensureAudio() {
    if (!soundOn) return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === "suspended") audioCtx.resume();
      return audioCtx;
    } catch (err) {
      return null;
    }
  }

  function tone(freq, dur, gain) {
    const ctx = audioCtx;
    if (!ctx || !soundOn) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, t);
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur);
  }

  function chime(freqs) {
    freqs.forEach((freq) => tone(freq, 0.14, 0.028));
  }

  function horizDir() {
    const left = ptrLeft || keyLeft;
    const right = ptrRight || keyRight;
    if (left && right) return prefer;
    if (left) return "left";
    if (right) return "right";
    return null;
  }

  function noteHorizChange(moveNow) {
    const dir = horizDir();
    if (dir === dasDir) return;
    dasDir = dir;
    dasTime = 0;
    dasCharged = false;
    dasAcc = 0;
    if (moveNow && dir) shift(dir);
  }

  function runDas(dt) {
    if (!dasDir) return;
    dasTime += dt;
    if (!dasCharged && dasTime >= DAS) {
      dasCharged = true;
      dasAcc = 0;
      shift(dasDir);
    }
    if (!dasCharged) return;
    dasAcc += dt;
    while (dasAcc >= ARR) {
      dasAcc -= ARR;
      if (!shift(dasDir)) break;
    }
  }

  function runGravity(dt) {
    const soft = ptrDown || keyDown;
    const interval = soft ? Math.min(SOFT_MS, dropInterval) : dropInterval;
    dropCounter += dt;
    let steps = 0;
    while (state === "playing" && dropCounter >= interval && steps < 3) {
      dropCounter -= interval;
      steps++;
      if (!stepDown(soft)) {
        dropCounter = 0;
        break;
      }
    }
  }

  function roundRect(ctx, x, y, w, h, r) {
    const radius = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function drawBlock(ctx, px, py, size, color, ghost) {
    const gap = Math.max(1, Math.round(size * 0.07));
    const x = px + gap;
    const y = py + gap;
    const s = size - gap * 2;
    if (s <= 1) return;
    const radius = Math.max(2, s * 0.18);
    roundRect(ctx, x, y, s, s, radius);
    if (ghost) {
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = Math.max(1.5, size * 0.06);
      ctx.stroke();
      ctx.globalAlpha = 1;
      return;
    }
    ctx.fillStyle = color;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = "rgba(255,255,255,.32)";
    ctx.fillRect(x, y, s, s * 0.22);
    ctx.fillStyle = "rgba(0,0,0,.2)";
    ctx.fillRect(x, y + s * 0.74, s, s * 0.26);
    ctx.restore();
  }

  function drawMatrix(ctx, matrix, type, originX, originY, size, ghost) {
    matrix.forEach((row, y) => {
      row.forEach((filled, x) => {
        if (!filled) return;
        drawBlock(ctx, originX + x * size, originY + y * size, size, COLORS[type], ghost);
      });
    });
  }

  function bounds(matrix) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -1;
    let maxY = -1;
    matrix.forEach((row, y) => {
      row.forEach((filled, x) => {
        if (!filled) return;
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      });
    });
    return { minX, minY, w: maxX - minX + 1, h: maxY - minY + 1 };
  }

  function drawPieceInBox(ctx, type, x, y, w, h) {
    const matrix = SHAPES[type];
    const box = bounds(matrix);
    const size = Math.min(28, Math.floor(Math.min(w / (box.w + 0.4), h / (box.h + 0.4))));
    const ox = x + (w - box.w * size) / 2 - box.minX * size;
    const oy = y + (h - box.h * size) / 2 - box.minY * size;
    drawMatrix(ctx, matrix, type, ox, oy, size, false);
  }

  function drawBoard() {
    const w = cell * COLS;
    const h = cell * ROWS;
    boardCtx.clearRect(0, 0, w, h);
    boardCtx.fillStyle = "#090d14";
    boardCtx.fillRect(0, 0, w, h);
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const gap = Math.max(1, Math.round(cell * 0.06));
        boardCtx.fillStyle = board[y][x] ? COLORS[board[y][x]] : "#121826";
        if (!board[y][x]) {
          boardCtx.fillRect(x * cell + gap, y * cell + gap, cell - gap * 2, cell - gap * 2);
        } else {
          drawBlock(boardCtx, x * cell, y * cell, cell, COLORS[board[y][x]], false);
        }
      }
    }
    if (!piece || state === "ready") return;
    const gy = ghostY();
    if (gy !== piece.y) {
      drawMatrix(boardCtx, piece.matrix, piece.type, piece.x * cell, gy * cell, cell, true);
    }
    piece.matrix.forEach((row, y) => {
      row.forEach((filled, x) => {
        if (!filled) return;
        const py = piece.y + y;
        if (py < 0) return;
        drawBlock(boardCtx, (piece.x + x) * cell, py * cell, cell, COLORS[piece.type], false);
      });
    });
  }

  function drawNext() {
    const w = nextCanvas.clientWidth || 132;
    const h = nextCanvas.clientHeight || 288;
    nextCtx.clearRect(0, 0, w, h);
    nextCtx.fillStyle = "#0c111a";
    nextCtx.fillRect(0, 0, w, h);
    const slot = h / NEXT_COUNT;
    for (let i = 0; i < NEXT_COUNT; i++) {
      if (!queue[i]) continue;
      drawPieceInBox(nextCtx, queue[i], 0, i * slot, w, slot);
    }
  }

  function drawHold() {
    const w = holdCanvas.clientWidth || 132;
    const h = holdCanvas.clientHeight || 96;
    holdCtx.clearRect(0, 0, w, h);
    holdCtx.fillStyle = "#0c111a";
    holdCtx.fillRect(0, 0, w, h);
    if (!held) {
      holdCtx.fillStyle = "#8b95a8";
      holdCtx.font = "600 13px Avenir Next, Segoe UI, sans-serif";
      holdCtx.textAlign = "center";
      holdCtx.textBaseline = "middle";
      holdCtx.fillText("пусто", w / 2, h / 2);
      return;
    }
    drawPieceInBox(holdCtx, held, 0, 0, w, h);
  }

  function draw() {
    drawBoard();
    drawNext();
    drawHold();
  }

  function fit(canvas, ctx, w, h) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function resize() {
    const maxH = Math.min(680, Math.max(360, window.innerHeight - 230));
    cell = Math.max(16, Math.floor(maxH / ROWS));
    fit(boardCanvas, boardCtx, cell * COLS, cell * ROWS);
    fit(nextCanvas, nextCtx, 132, 288);
    fit(holdCanvas, holdCtx, 132, 96);
    draw();
  }

  function onPrimary() {
    if (state === "paused") togglePause();
    else startGame();
  }

  function doInstant(action) {
    ensureAudio();
    if (action === "pause") togglePause();
    else if (action === "rotate") tryRotate(1);
    else if (action === "ccw") tryRotate(-1);
    else if (action === "drop") hardDrop();
    else if (action === "hold") holdPiece();
  }

  function setHeld(action, down, fromPointer) {
    if (action === "left") {
      if (fromPointer) ptrLeft = down;
      else keyLeft = down;
      if (down) prefer = "left";
      noteHorizChange(true);
    } else if (action === "right") {
      if (fromPointer) ptrRight = down;
      else keyRight = down;
      if (down) prefer = "right";
      noteHorizChange(true);
    } else if (action === "down") {
      if (fromPointer) ptrDown = down;
      else keyDown = down;
      if (down && playing()) {
        stepDown(true);
        dropCounter = 0;
      }
    }
  }

  function onKeyDown(event) {
    const code = event.code;
    const handled = [
      "ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp",
      "KeyX", "KeyZ", "Space", "KeyC", "KeyP", "Escape", "KeyM", "Enter",
    ];
    if (!handled.includes(code)) return;
    const onButton = event.target.closest && event.target.closest("button");
    if (onButton && code === "Enter") return;
    event.preventDefault();
    if (onButton && document.activeElement === event.target) event.target.blur();
    if (event.repeat) return;

    if (code === "KeyM") {
      soundOn = !soundOn;
      if (soundOn) ensureAudio();
      renderHUD();
      return;
    }
    if (code === "Enter" && state !== "playing") {
      onPrimary();
      return;
    }
    if (code === "KeyP" || code === "Escape") {
      if (state === "ready") startGame();
      else togglePause();
      return;
    }
    if (state !== "playing" && code === "Space") {
      onPrimary();
      return;
    }
    ensureAudio();
    if (code === "ArrowLeft") setHeld("left", true, false);
    else if (code === "ArrowRight") setHeld("right", true, false);
    else if (code === "ArrowDown") setHeld("down", true, false);
    else if (code === "ArrowUp" || code === "KeyX") tryRotate(1);
    else if (code === "KeyZ") tryRotate(-1);
    else if (code === "Space") hardDrop();
    else if (code === "KeyC") holdPiece();
  }

  function onKeyUp(event) {
    if (event.code === "ArrowLeft") setHeld("left", false, false);
    else if (event.code === "ArrowRight") setHeld("right", false, false);
    else if (event.code === "ArrowDown") setHeld("down", false, false);
  }

  function applyPointers(moveNow) {
    ptrLeft = ptrRight = ptrDown = false;
    pointers.forEach((action) => {
      if (action === "left") ptrLeft = true;
      else if (action === "right") ptrRight = true;
      else if (action === "down") ptrDown = true;
    });
    noteHorizChange(moveNow);
  }

  function endPointer(id) {
    if (!pointers.has(id)) return;
    pointers.delete(id);
    applyPointers(false);
  }

  pad.addEventListener("pointerdown", (event) => {
    const btn = event.target.closest("button");
    if (!btn) return;
    event.preventDefault();
    suppressClick = true;
    const action = btn.dataset.action;
    if (action === "left" || action === "right" || action === "down") {
      pointers.set(event.pointerId, action);
      if (action !== "down") prefer = action;
      applyPointers(true);
      if (action === "down" && playing()) {
        stepDown(true);
        dropCounter = 0;
      }
    } else {
      doInstant(action);
    }
  });

  window.addEventListener("pointerup", (event) => endPointer(event.pointerId));
  window.addEventListener("pointercancel", (event) => endPointer(event.pointerId));

  pad.addEventListener("click", (event) => {
    const btn = event.target.closest("button");
    if (!btn) return;
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    const action = btn.dataset.action;
    if (action === "left" || action === "right" || action === "down") {
      setHeld(action, true, true);
      setHeld(action, false, true);
    } else {
      doInstant(action);
    }
  });

  ovPrimary.addEventListener("click", onPrimary);
  ovSecondary.addEventListener("click", startGame);
  restartBtn.addEventListener("click", startGame);
  document.getElementById("pause").addEventListener("click", () => doInstant("pause"));
  soundBtn.addEventListener("click", () => {
    soundOn = !soundOn;
    if (soundOn) ensureAudio();
    renderHUD();
  });

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && state === "playing") setState("paused");
    last = 0;
  });

  function loop(now) {
    const dt = Math.min(48, last ? now - last : 0);
    last = now;
    if (state === "playing") {
      runDas(dt);
      runGravity(dt);
    }
    draw();
    renderHUD();
    requestAnimationFrame(loop);
  }

  renderOverlay();
  renderHUD();
  resize();
  requestAnimationFrame(loop);
})();
