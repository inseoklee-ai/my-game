(() => {
  const WIDTH = 360;
  const HEIGHT = 640;
  const COLUMNS = 6;
  const GRID_ROWS = 8;
  const MAX_ROW_INDEX = GRID_ROWS - 1;
  const TOTAL_ROWS = 10;
  const ROW_INTERVAL_MS = 15000;

  const MARGIN_X = 10;
  const GAP = 6;
  const TOP_PADDING = 16;
  const BRICK_W = (WIDTH - MARGIN_X * 2 - GAP * (COLUMNS - 1)) / COLUMNS;
  const BRICK_H = 26;

  const LAUNCHER_X = WIDTH / 2;
  const LAUNCHER_Y = HEIGHT - 70;
  const LAUNCHER_R = 14;
  const BALL_R = 7;
  const BALL_SPEED = 6.2; // px per 16.67ms frame
  const AIM_MIN = -70;
  const AIM_MAX = 70;
  const AIM_SPEED = 2.4; // degrees per frame

  const canvasWrap = document.getElementById('canvas-wrap');
  const stage = document.getElementById('stage');
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const statusBar = document.getElementById('status-bar');
  const statusText = document.getElementById('status-text');
  const rowCounter = document.getElementById('row-counter');
  const overlay = document.getElementById('overlay');
  const overlayTitle = document.getElementById('overlay-title');
  const overlayDesc = document.getElementById('overlay-desc');
  const restartBtn = document.getElementById('restart-btn');
  const btnLeft = document.getElementById('btn-left');
  const btnRight = document.getElementById('btn-right');
  const btnFire = document.getElementById('btn-fire');

  function setupCanvasResolution() {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = WIDTH * dpr;
    canvas.height = HEIGHT * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  setupCanvasResolution();

  const RATIO = WIDTH / HEIGHT;
  function layoutStage() {
    const availW = canvasWrap.clientWidth;
    const availH = canvasWrap.clientHeight;
    if (availW <= 0 || availH <= 0) return;
    let w = availW;
    let h = w / RATIO;
    if (h > availH) {
      h = availH;
      w = h * RATIO;
    }
    stage.style.width = `${w}px`;
    stage.style.height = `${h}px`;
  }
  layoutStage();
  window.addEventListener('resize', layoutStage);
  window.addEventListener('orientationchange', layoutStage);

  let bricks = [];
  let spawnedRows = 0;
  let gameState = 'playing'; // playing | success | fail
  let aimAngle = 0;
  let ball = null; // {x,y,vx,vy} while flying; null = idle at launcher
  let rowTimer = null;
  const keys = { left: false, right: false };
  let lastTime = null;

  function brickRect(b) {
    return {
      x: MARGIN_X + b.col * (BRICK_W + GAP),
      y: TOP_PADDING + b.row * (BRICK_H + GAP),
      w: BRICK_W,
      h: BRICK_H
    };
  }

  function spawnRow(rowIndex) {
    const fillCount = Math.random() < 0.5 ? 4 : 5;
    const cols = [0, 1, 2, 3, 4, 5];
    for (let i = cols.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [cols[i], cols[j]] = [cols[j], cols[i]];
    }
    const chosen = cols.slice(0, fillCount);
    chosen.forEach(col => bricks.push({ col, row: rowIndex, alive: true }));
  }

  function updateStatus() {
    rowCounter.textContent = `${spawnedRows} / ${TOTAL_ROWS}줄`;
    if (gameState === 'success') {
      statusBar.className = 'success';
      statusText.textContent = '성공!';
      return;
    }
    if (gameState === 'fail') {
      statusBar.className = 'fail';
      statusText.textContent = '실패...';
      return;
    }
    const danger = bricks.some(b => b.row >= MAX_ROW_INDEX - 1);
    if (danger) {
      statusBar.className = 'warning';
      statusText.textContent = '위험! 벽돌이 코앞까지!';
    } else {
      statusBar.className = 'playing';
      statusText.textContent = '진행 중';
    }
  }

  function tickRowSpawn() {
    if (gameState !== 'playing') return;
    bricks.forEach(b => { b.row += 1; });
    const overflowed = bricks.some(b => b.row > MAX_ROW_INDEX);
    if (overflowed) {
      triggerFail();
      return;
    }
    if (spawnedRows < TOTAL_ROWS) {
      spawnRow(0);
      spawnedRows++;
    }
    updateStatus();
  }

  function showOverlay(cls, title, desc) {
    overlay.classList.remove('hidden', 'success', 'fail');
    overlay.classList.add(cls);
    overlayTitle.textContent = title;
    overlayDesc.textContent = desc;
  }

  function triggerFail() {
    gameState = 'fail';
    if (rowTimer) clearInterval(rowTimer);
    updateStatus();
    showOverlay('fail', '실패', '벽돌이 발사대까지 내려왔습니다...');
  }

  function triggerSuccess() {
    gameState = 'success';
    if (rowTimer) clearInterval(rowTimer);
    updateStatus();
    showOverlay('success', '성공!', '지하실의 벽돌 10줄을 모두 깨뜨렸습니다!');
  }

  function fire() {
    if (gameState !== 'playing' || ball) return;
    const rad = (aimAngle * Math.PI) / 180;
    ball = {
      x: LAUNCHER_X,
      y: LAUNCHER_Y - LAUNCHER_R,
      vx: BALL_SPEED * Math.sin(rad),
      vy: -BALL_SPEED * Math.cos(rad)
    };
  }

  function initGame() {
    bricks = [];
    spawnedRows = 0;
    gameState = 'playing';
    aimAngle = 0;
    ball = null;
    overlay.classList.add('hidden');
    overlay.classList.remove('success', 'fail');
    spawnRow(0);
    spawnedRows = 1;
    updateStatus();
    if (rowTimer) clearInterval(rowTimer);
    rowTimer = setInterval(tickRowSpawn, ROW_INTERVAL_MS);
  }

  function updatePhysics(dtFactor) {
    if (keys.left) aimAngle -= AIM_SPEED * dtFactor;
    if (keys.right) aimAngle += AIM_SPEED * dtFactor;
    aimAngle = Math.max(AIM_MIN, Math.min(AIM_MAX, aimAngle));

    if (!ball) return;

    ball.x += ball.vx * dtFactor;
    ball.y += ball.vy * dtFactor;

    if (ball.x - BALL_R < 0) {
      ball.x = BALL_R;
      ball.vx *= -1;
    } else if (ball.x + BALL_R > WIDTH) {
      ball.x = WIDTH - BALL_R;
      ball.vx *= -1;
    }
    if (ball.y - BALL_R < 0) {
      ball.y = BALL_R;
      ball.vy *= -1;
    }

    for (let i = 0; i < bricks.length; i++) {
      const b = bricks[i];
      if (b.row < 0 || b.row > MAX_ROW_INDEX) continue;
      const r = brickRect(b);
      const closestX = Math.max(r.x, Math.min(ball.x, r.x + r.w));
      const closestY = Math.max(r.y, Math.min(ball.y, r.y + r.h));
      const dx = ball.x - closestX;
      const dy = ball.y - closestY;
      if (dx * dx + dy * dy < BALL_R * BALL_R) {
        bricks.splice(i, 1);
        const overlapX = Math.min(Math.abs(ball.x - r.x), Math.abs(ball.x - (r.x + r.w)));
        const overlapY = Math.min(Math.abs(ball.y - r.y), Math.abs(ball.y - (r.y + r.h)));
        if (overlapY <= overlapX) {
          ball.vy *= -1;
        } else {
          ball.vx *= -1;
        }
        updateStatus();
        break;
      }
    }

    if (ball.y - BALL_R > HEIGHT) {
      ball = null;
    }

    if (bricks.length === 0 && spawnedRows >= TOTAL_ROWS) {
      triggerSuccess();
    }
  }

  function drawRoundedRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function render() {
    ctx.clearRect(0, 0, WIDTH, HEIGHT);

    const bg = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    bg.addColorStop(0, '#1c1108');
    bg.addColorStop(1, '#0c0705');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    ctx.strokeStyle = 'rgba(255,255,255,0.03)';
    ctx.lineWidth = 1;
    for (let gx = 0; gx <= WIDTH; gx += 20) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, HEIGHT);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(180,40,30,0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(4, LAUNCHER_Y + LAUNCHER_R + 6);
    ctx.lineTo(WIDTH - 4, LAUNCHER_Y + LAUNCHER_R + 6);
    ctx.stroke();

    bricks.forEach(b => {
      if (b.row < 0 || b.row > MAX_ROW_INDEX) return;
      const r = brickRect(b);
      const grad = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
      grad.addColorStop(0, '#c0392b');
      grad.addColorStop(1, '#7b1e14');
      ctx.fillStyle = grad;
      drawRoundedRect(r.x, r.y, r.w, r.h, 5);
      ctx.fill();
      ctx.strokeStyle = '#3a0d08';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,180,150,0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(r.x + 3, r.y + 3);
      ctx.lineTo(r.x + r.w - 3, r.y + 3);
      ctx.stroke();
    });

    const rad = (aimAngle * Math.PI) / 180;
    const tipX = LAUNCHER_X + Math.sin(rad) * LAUNCHER_R;
    const tipY = LAUNCHER_Y - Math.cos(rad) * LAUNCHER_R;
    ctx.strokeStyle = 'rgba(120,200,255,0.35)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(LAUNCHER_X + Math.sin(rad) * 260, LAUNCHER_Y - Math.cos(rad) * 260);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.save();
    ctx.translate(LAUNCHER_X, LAUNCHER_Y);
    ctx.rotate(rad);
    ctx.fillStyle = '#5a3a20';
    ctx.strokeStyle = '#2a1a0e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -LAUNCHER_R - 6);
    ctx.lineTo(LAUNCHER_R * 0.7, LAUNCHER_R);
    ctx.lineTo(-LAUNCHER_R * 0.7, LAUNCHER_R);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    const bx = ball ? ball.x : LAUNCHER_X;
    const by = ball ? ball.y : LAUNCHER_Y - LAUNCHER_R;
    const ballGrad = ctx.createRadialGradient(bx - 2, by - 2, 1, bx, by, BALL_R);
    ballGrad.addColorStop(0, '#bfe9ff');
    ballGrad.addColorStop(1, '#2a8fd8');
    ctx.fillStyle = ballGrad;
    ctx.beginPath();
    ctx.arc(bx, by, BALL_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#134a70';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function loop(timestamp) {
    if (lastTime === null) lastTime = timestamp;
    const dt = Math.min(timestamp - lastTime, 50);
    lastTime = timestamp;
    const dtFactor = dt / 16.67;

    if (gameState === 'playing') {
      updatePhysics(dtFactor);
    }
    render();
    requestAnimationFrame(loop);
  }

  window.addEventListener('keydown', e => {
    if (e.code === 'ArrowLeft') { keys.left = true; e.preventDefault(); }
    else if (e.code === 'ArrowRight') { keys.right = true; e.preventDefault(); }
    else if (e.code === 'ArrowUp' || e.code === 'Space') { fire(); e.preventDefault(); }
  });
  window.addEventListener('keyup', e => {
    if (e.code === 'ArrowLeft') keys.left = false;
    else if (e.code === 'ArrowRight') keys.right = false;
  });

  function bindHold(btn, onDown, onUp) {
    btn.addEventListener('pointerdown', e => { e.preventDefault(); onDown(); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev =>
      btn.addEventListener(ev, () => onUp())
    );
  }
  bindHold(btnLeft, () => (keys.left = true), () => (keys.left = false));
  bindHold(btnRight, () => (keys.right = true), () => (keys.right = false));
  btnFire.addEventListener('pointerdown', e => { e.preventDefault(); fire(); });

  restartBtn.addEventListener('click', initGame);

  initGame();
  requestAnimationFrame(loop);
})();
