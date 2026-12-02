const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const TILE = 32;
const TREE_SCALE = 2;
const COLS = canvas.width / TILE;
const ROWS = canvas.height / TILE;

const battleEl = document.getElementById("battle");
const messageEl = document.getElementById("message");
const battleLog = document.getElementById("battle-log");
const playerHpEl = document.getElementById("player-hp");
const enemyHpEl = document.getElementById("enemy-hp");
const enemyNameEl = document.getElementById("enemy-name");
const enemySpriteEl = document.getElementById("enemy-sprite");
const headerHpEl = document.getElementById("header-hp");
const actionButtons = [
  document.getElementById("attack"),
  document.getElementById("heal"),
  document.getElementById("run"),
];
const fightersEl = document.getElementById("fighters");
const dodgingEl = document.getElementById("dodging");
const dodgeTimeEl = document.getElementById("dodge-time");
const bulletCanvas = document.getElementById("bullet-arena");
const bulletCtx = bulletCanvas.getContext("2d");
const playerSprite = new Image();
playerSprite.src = "player_dot.PNG";

const player = {
  x: 2.5 * TILE,
  y: 11.5 * TILE,
  speed: 120,
  hp: 30,
  maxHp: 30,
  facing: "down",
};

const enemies = [
  {
    name: "森スライム",
    sprite: "slime-battle",
    pattern: "slime",
    hp: 18,
    maxHp: 18,
    eventPoint: { x: 18.5 * TILE, y: 7.5 * TILE },
  },
  {
    name: "森オオカミ",
    sprite: "wolf-battle",
    pattern: "wolf",
    hp: 24,
    maxHp: 24,
    eventPoint: { x: 22 * TILE, y: 10 * TILE },
  },
];
let enemyIndex = 0;
let enemy = enemies[enemyIndex];
let eventPoint = enemy.eventPoint;
let pathOpen = false;
let target = null;
let keys = {};
let battleMode = false;
let battleLocked = false;
let fought = false;
let defeated = false;
let bulletMode = false;
let bulletElapsed = 0;
let bulletSpawnTimer = 0;
let bulletInvulnerable = 0;
let bulletTarget = null;
const bullets = [];
const dodgeHeart = { x: bulletCanvas.width / 2, y: bulletCanvas.height / 2 };
const musicTracks = {
  exploration: {
    bpm: 112,
    melody: [67, null, 74, 79, null, 76, 74, null, 71, null, 74, 79, null, 76, 74, null],
    bass: [43, null, null, null, 50, null, null, null, 40, null, null, null, 48, null, null, null],
    chords: { 0: [55, 59, 62], 8: [48, 52, 55] },
  },
  battle: {
    bpm: 150,
    melody: [76, 76, 83, null, 81, 79, 76, null, 74, 74, 81, null, 79, 76, 74, null],
    bass: [40, null, 40, null, 47, null, 47, null, 36, null, 36, null, 43, null, 43, null],
    chords: { 0: [52, 55, 59], 8: [48, 52, 55] },
  },
};
let musicContext = null;
let musicMaster = null;
let musicTimer = null;
let musicMode = "exploration";
let musicStep = 0;
let nextMusicStepTime = 0;

const trees = [
  [0, 0, 4, 3], [7, 0, 5, 3], [17, 0, 7, 3],
  [0, 4, 3, 3], [21, 4, 3, 4], [0, 13, 5, 3],
  [8, 13, 16, 3], [4, 7, 2, 2], [12, 4, 2, 2],
];

function rectContainsTree(px, py) {
  return trees.some(([tx, ty, tw, th]) =>
    px >= tx * TILE && px < (tx + tw) * TILE &&
    py >= ty * TILE && py < (ty + th) * TILE
  );
}

function isTreeAt(px, py) {
  return trees.some(([tx, ty, tw, th]) => {
    for (let y = ty; y < ty + th; y++) {
      for (let x = tx; x < tx + tw; x++) {
        const centerX = x * TILE + TILE / 2;
        const baseY = y * TILE + TILE - 2;
        if (px >= centerX - 12 * TREE_SCALE &&
            px <= centerX + 12 * TREE_SCALE &&
            py >= baseY - 30 * TREE_SCALE &&
            py <= baseY) {
          return true;
        }
      }
    }
    return false;
  });
}

function canMove(x, y) {
  const radius = 11;
  return x - radius >= 0 && x + radius < canvas.width &&
    y - radius >= 0 && y + radius < canvas.height &&
    !rectContainsTree(x - radius, y - radius) &&
    !rectContainsTree(x + radius, y - radius) &&
    !rectContainsTree(x - radius, y + radius) &&
    !rectContainsTree(x + radius, y + radius);
}

function setMessage(text, duration = 1600) {
  messageEl.textContent = text;
  messageEl.classList.remove("hidden");
  clearTimeout(setMessage.timer);
  setMessage.timer = setTimeout(() => messageEl.classList.add("hidden"), duration);
}

function startMusic() {
  const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextConstructor) {
    console.warn("Background music requires Web Audio API support.");
    return;
  }

  if (!musicContext) {
    musicContext = new AudioContextConstructor();
    musicMaster = musicContext.createGain();
    musicMaster.gain.value = 0.28;
    musicMaster.connect(musicContext.destination);
  }

  if (musicContext.state === "suspended") {
    musicContext.resume().catch((error) => {
      console.error("Could not start background music:", error);
    });
  }

  if (musicTimer === null) {
    nextMusicStepTime = musicContext.currentTime + 0.05;
    musicTimer = window.setInterval(scheduleMusic, 25);
  }
}

function setMusicMode(mode) {
  if (musicMode === mode) return;
  musicMode = mode;
  musicStep = 0;
  if (musicContext) nextMusicStepTime = musicContext.currentTime + 0.08;
}

function playMusicTone(note, startTime, duration, type, volume) {
  const oscillator = musicContext.createOscillator();
  const envelope = musicContext.createGain();
  oscillator.type = type;
  oscillator.frequency.value = 440 * 2 ** ((note - 69) / 12);
  envelope.gain.setValueAtTime(0.0001, startTime);
  envelope.gain.exponentialRampToValueAtTime(volume, startTime + 0.012);
  envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
  oscillator.connect(envelope);
  envelope.connect(musicMaster);
  oscillator.start(startTime);
  oscillator.stop(startTime + duration + 0.02);
}

function scheduleMusic() {
  const track = musicTracks[musicMode];
  const stepDuration = 60 / track.bpm / 2;
  const lookahead = musicContext.currentTime + 0.1;

  while (nextMusicStepTime < lookahead) {
    const melody = track.melody[musicStep];
    if (melody !== null) {
      playMusicTone(
        melody,
        nextMusicStepTime,
        stepDuration * 0.82,
        musicMode === "battle" ? "square" : "triangle",
        musicMode === "battle" ? 0.12 : 0.2
      );
    }

    const bass = track.bass[musicStep];
    if (bass !== null) {
      playMusicTone(bass, nextMusicStepTime, stepDuration * 1.7, "triangle", 0.16);
    }

    const chord = track.chords[musicStep];
    if (chord) {
      chord.forEach((note) => {
        playMusicTone(note, nextMusicStepTime, stepDuration * 6, "triangle", 0.045);
      });
    }

    musicStep = (musicStep + 1) % track.melody.length;
    nextMusicStepTime += stepDuration;
  }
}

function drawGround() {
  ctx.fillStyle = "#91c788";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "#7bb36f";
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if ((x * 7 + y * 3) % 11 === 0) {
        ctx.fillRect(x * TILE + 12, y * TILE + 12, 3, 3);
        ctx.fillRect(x * TILE + 18, y * TILE + 18, 3, 3);
      }
    }
  }

  ctx.fillStyle = "#c7b785";
  ctx.fillRect(0, 8 * TILE, 12 * TILE, TILE);
  ctx.fillRect(12 * TILE, 7 * TILE, TILE, 3 * TILE);
  ctx.fillRect(13 * TILE, 9 * TILE, 5 * TILE, TILE);
  if (pathOpen) {
    ctx.fillRect(18 * TILE, 7 * TILE, 2 * TILE, 4 * TILE);
    ctx.fillRect(18 * TILE, 9 * TILE, 5 * TILE, 2 * TILE);
  }
}

function drawTrees() {
  trees.forEach(([tx, ty, tw, th]) => {
    for (let y = ty; y < ty + th; y++) {
      for (let x = tx; x < tx + tw; x++) {
        drawTree(x * TILE, y * TILE);
      }
    }
  });
}

function drawTree(x, y) {
  ctx.save();
  ctx.translate(x + TILE / 2, y + TILE - 2);
  ctx.scale(TREE_SCALE, TREE_SCALE);

  ctx.fillStyle = "#6d4c41";
  ctx.fillRect(-3, -12, 6, 12);
  ctx.fillStyle = "#355e3b";
  ctx.fillRect(-9, -26, 18, 18);
  ctx.fillRect(-5, -30, 10, 26);
  ctx.fillStyle = "#4f8256";
  ctx.fillRect(-12, -20, 24, 10);
  ctx.fillStyle = "#79a95a";
  ctx.fillRect(-6, -25, 5, 5);
  ctx.restore();
}

function drawEventPoint(time) {
  const pulse = Math.floor(time / 260) % 2;
  ctx.fillStyle = "#d8c8ff";
  ctx.fillRect(eventPoint.x - 14, eventPoint.y - 20, 28, 40);
  ctx.fillStyle = pulse ? "#fff" : "#a98bd9";
  ctx.fillRect(eventPoint.x - 8, eventPoint.y - 14, 16, 28);
  ctx.fillStyle = "#fff4d6";
  ctx.fillRect(eventPoint.x - 3, eventPoint.y - 9, 6, 18);
  ctx.strokeStyle = "#25213a";
  ctx.lineWidth = 3;
  ctx.strokeRect(eventPoint.x - 14, eventPoint.y - 20, 28, 40);
}

function drawPlayer() {
  const x = Math.round(player.x);
  const y = Math.round(player.y);

  ctx.fillStyle = "rgba(37, 33, 58, 0.25)";
  ctx.fillRect(x - 10, y + 10, 20, 5);
  if (playerSprite.complete && playerSprite.naturalWidth > 0) {
    ctx.drawImage(playerSprite, 135, 105, 230, 370, x - 28, y - 76, 56, 90);
  }
}

function update(dt) {
  if (battleMode) return;

  let dx = 0;
  let dy = 0;
  if (keys.ArrowLeft || keys.a) dx -= 1;
  if (keys.ArrowRight || keys.d) dx += 1;
  if (keys.ArrowUp || keys.w) dy -= 1;
  if (keys.ArrowDown || keys.s) dy += 1;

  if (dx || dy) {
    target = null;
  } else if (target) {
    dx = target.x - player.x;
    dy = target.y - player.y;
    if (Math.hypot(dx, dy) < 4) {
      target = null;
      dx = 0;
      dy = 0;
    }
  }

  if (dx || dy) {
    const length = Math.hypot(dx, dy);
    dx /= length;
    dy /= length;
    if (Math.abs(dx) > Math.abs(dy)) player.facing = dx > 0 ? "right" : "left";
    else player.facing = dy > 0 ? "down" : "up";

    const newX = player.x + dx * player.speed * dt;
    const newY = player.y + dy * player.speed * dt;
    if (canMove(newX, player.y)) player.x = newX;
    if (canMove(player.x, newY)) player.y = newY;
  }

  if (!fought && defeated === false &&
      Math.hypot(player.x - eventPoint.x, player.y - eventPoint.y) < 28) {
    startBattle();
  }
}

function startBattle() {
  fought = true;
  battleMode = true;
  setMusicMode("battle");
  battleLocked = false;
  enemy.hp = enemy.maxHp;
  enemyNameEl.textContent = enemy.name;
  enemySpriteEl.className = `pixel-sprite ${enemy.sprite}`;
  enemySpriteEl.setAttribute("aria-label", enemy.name);
  playerHpEl.textContent = `${player.hp}/${player.maxHp}`;
  enemyHpEl.textContent = `${enemy.hp}/${enemy.maxHp}`;
  headerHpEl.textContent = player.hp;
  battleLog.textContent = `${enemy.name}が現れた！`;
  battleEl.classList.remove("hidden");
  actionButtons.forEach((button) => { button.disabled = false; });
  actionButtons[0].focus();
}

function updateBattleStatus() {
  playerHpEl.textContent = `${player.hp}/${player.maxHp}`;
  enemyHpEl.textContent = `${enemy.hp}/${enemy.maxHp}`;
  headerHpEl.textContent = player.hp;
}

function startBulletHell() {
  battleLocked = true;
  bulletMode = true;
  bulletElapsed = 0;
  bulletSpawnTimer = 0;
  bulletInvulnerable = 0;
  bulletTarget = null;
  bullets.length = 0;
  dodgeHeart.x = bulletCanvas.width / 2;
  dodgeHeart.y = bulletCanvas.height / 2;
  fightersEl.classList.add("hidden");
  dodgingEl.classList.remove("hidden");
  battleLog.textContent = "第1拍：うごく安全レーンをみきわめろ！";
  actionButtons.forEach((button) => { button.disabled = true; });
}

function endBulletHell() {
  bulletMode = false;
  bullets.length = 0;
  dodgingEl.classList.add("hidden");
  fightersEl.classList.remove("hidden");
  battleLocked = false;
  battleLog.textContent = `${enemy.name}は様子をうかがっている`;
  actionButtons.forEach((button) => { button.disabled = false; });
  actionButtons[0].focus();

  if (player.hp <= 0) {
    defeated = true;
    battleLog.textContent = "勇者はたおれてしまった……";
    actionButtons.forEach((button) => { button.disabled = true; });
    setTimeout(() => {
      battleEl.classList.add("hidden");
      battleMode = false;
      setMusicMode("exploration");
      player.hp = player.maxHp;
      player.x = 2.5 * TILE;
      player.y = 11.5 * TILE;
      fought = false;
      defeated = false;
      updateBattleStatus();
      setMessage("拠点にもどった");
    }, 1400);
  }
}

function spawnBullet() {
  if (enemy.pattern === "wolf") {
    spawnWolfBullets();
    return;
  }

  const beat = Math.floor(bulletElapsed / 450);

  // 0-1.5s: four fixed falling lanes. One lane stays open and moves every beat.
  if (bulletElapsed < 1500) {
    const openLane = beat % 4;
    const laneWidth = bulletCanvas.width / 4;
    for (let lane = 0; lane < 4; lane++) {
      if (lane === openLane) continue;
      bullets.push({
        x: lane * laneWidth + laneWidth / 2,
        y: -10,
        vx: 0,
        vy: 210,
        r: 9,
      });
    }
  // 1.5-3s: alternating side waves. The gaps follow the same two-beat rhythm.
  } else if (bulletElapsed < 3000) {
    const fromLeft = beat % 2 === 0;
    const laneGap = beat % 4 < 2 ? 1 : 2;
    for (let lane = 0; lane < 4; lane++) {
      if (lane === laneGap) continue;
      bullets.push({
        x: fromLeft ? -10 : bulletCanvas.width + 10,
        y: 28 + lane * 55,
        vx: (fromLeft ? 1 : -1) * 210,
        vy: 0,
        r: 9,
      });
    }
  // 3-4.5s: a sweeping fan. Its angle advances in a constant 5-step pattern.
  } else {
    const sweepBeat = beat % 6;
    const offsetSteps = [-2, -1, 0, 1, 2, 1];
    const baseAngle = Math.PI / 2 + offsetSteps[sweepBeat] * 0.22;
    for (let ray = -2; ray <= 2; ray++) {
      const angle = baseAngle + ray * 0.12;
      bullets.push({
        x: bulletCanvas.width / 2,
        y: -10,
        vx: Math.cos(angle) * 190,
        vy: Math.sin(angle) * 190,
        r: 9,
      });
    }
  }
}

function spawnWolfBullets() {
  if (bulletElapsed < 2000) {
    const originX = bulletCanvas.width / 2;
    const originY = -10;
    const aimAngle = Math.atan2(dodgeHeart.y - originY, dodgeHeart.x - originX);
    for (const spread of [-0.2, 0, 0.2]) {
      const angle = aimAngle + spread;
      spawnAimedBullet(
        originX,
        originY,
        originX + Math.cos(angle),
        originY + Math.sin(angle),
        205
      );
    }
  } else if (bulletElapsed < 4000) {
    const volley = Math.floor((bulletElapsed - 2000) / 700);
    const fromLeft = volley % 2 === 0;
    spawnAimedBullet(
      fromLeft ? -10 : bulletCanvas.width + 10,
      bulletCanvas.height / 2,
      dodgeHeart.x,
      dodgeHeart.y,
      215
    );
  } else {
    spawnAimedBullet(-10, -10, dodgeHeart.x, dodgeHeart.y, 205);
    spawnAimedBullet(bulletCanvas.width + 10, -10, dodgeHeart.x, dodgeHeart.y, 205);
  }
}

function spawnAimedBullet(x, y, targetX, targetY, speed) {
  const angle = Math.atan2(targetY - y, targetX - x);
  bullets.push({
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    r: 8,
    color: "#f28482",
  });
}

function updateBulletHell(dt) {
  if (!bulletMode) return;

  bulletElapsed += dt * 1000;
  bulletSpawnTimer -= dt;
  bulletInvulnerable = Math.max(0, bulletInvulnerable - dt);
  const isWolf = enemy.pattern === "wolf";
  const dodgeDuration = isWolf ? 6000 : 4500;
  dodgeTimeEl.textContent = `${Math.ceil((dodgeDuration - bulletElapsed) / 1000)}秒`;

  if (isWolf && bulletElapsed < 2000) {
    battleLog.textContent = "狙い撃ち！弾道を見て横にかわそう！";
  } else if (isWolf && bulletElapsed < 4000) {
    battleLog.textContent = "左右から狙ってくる！縦に動いてかわそう！";
  } else if (isWolf) {
    battleLog.textContent = "両端から挟み撃ち！狙いを見て位置を変えよう！";
  } else if (bulletElapsed < 1500) {
    battleLog.textContent = "第1拍：うごく安全レーンをみきわめろ！";
  } else if (bulletElapsed < 3000) {
    battleLog.textContent = "第2拍：左右交互の波に合わせて避けろ！";
  } else {
    battleLog.textContent = "第3拍：扇の動きをよんで素早くよけろ！";
  }

  let dx = 0;
  let dy = 0;
  if (keys.ArrowLeft || keys.a) dx -= 1;
  if (keys.ArrowRight || keys.d) dx += 1;
  if (keys.ArrowUp || keys.w) dy -= 1;
  if (keys.ArrowDown || keys.s) dy += 1;

  if (dx || dy) {
    bulletTarget = null;
  } else if (bulletTarget) {
    dx = bulletTarget.x - dodgeHeart.x;
    dy = bulletTarget.y - dodgeHeart.y;
  }

  if (dx || dy) {
    const length = Math.hypot(dx, dy);
    if (length > 1) {
      dodgeHeart.x += (dx / length) * 190 * dt;
      dodgeHeart.y += (dy / length) * 190 * dt;
    }
  }

  dodgeHeart.x = Math.max(12, Math.min(bulletCanvas.width - 12, dodgeHeart.x));
  dodgeHeart.y = Math.max(12, Math.min(bulletCanvas.height - 12, dodgeHeart.y));

  if (bulletSpawnTimer <= 0) {
    spawnBullet();
    bulletSpawnTimer = isWolf
      ? (bulletElapsed < 4000 ? 0.7 : 0.9)
      : (bulletElapsed < 1500 ? 0.45 : 0.55);
  }

  for (const bullet of bullets) {
    bullet.x += bullet.vx * dt;
    bullet.y += bullet.vy * dt;

    if (bulletInvulnerable <= 0 &&
        Math.hypot(bullet.x - dodgeHeart.x, bullet.y - dodgeHeart.y) < bullet.r + 7) {
      bulletInvulnerable = 0.75;
      player.hp = Math.max(0, player.hp - 5);
      updateBattleStatus();
      battleLog.textContent = `弾に当たった！ 残りHP ${player.hp}`;
    }
  }

  for (let i = bullets.length - 1; i >= 0; i--) {
    const bullet = bullets[i];
    if (bullet.x < -20 || bullet.x > bulletCanvas.width + 20 ||
        bullet.y < -20 || bullet.y > bulletCanvas.height + 20) {
      bullets.splice(i, 1);
    }
  }

  drawBulletHell();
  if (bulletElapsed >= dodgeDuration) endBulletHell();
}

function drawBulletHell() {
  bulletCtx.fillStyle = "#18152d";
  bulletCtx.fillRect(0, 0, bulletCanvas.width, bulletCanvas.height);

  const isWolf = enemy.pattern === "wolf";
  const beatLength = isWolf ? 700 : 450;
  const beatProgress = (bulletElapsed % beatLength) / beatLength;
  bulletCtx.fillStyle = "#f6bd60";
  bulletCtx.fillRect(0, 0, bulletCanvas.width * beatProgress, 5);

  const phase = isWolf
    ? Math.min(2, Math.floor(bulletElapsed / 2000))
    : bulletElapsed < 1500 ? 0 : bulletElapsed < 3000 ? 1 : 2;
  for (let i = 0; i < 3; i++) {
    bulletCtx.fillStyle = i === phase ? "#fff4d6" : "#4b4569";
    bulletCtx.fillRect(12 + i * 20, bulletCanvas.height - 12, 12, 5);
  }

  bulletCtx.fillStyle = bulletInvulnerable > 0 && Math.floor(bulletInvulnerable * 12) % 2
    ? "#ff9eb5"
    : "#fff";
  bulletCtx.fillRect(dodgeHeart.x - 7, dodgeHeart.y - 7, 14, 14);
  bulletCtx.fillRect(dodgeHeart.x - 10, dodgeHeart.y - 3, 20, 6);
  bulletCtx.fillStyle = "#d94f70";
  bulletCtx.fillRect(dodgeHeart.x - 4, dodgeHeart.y - 4, 8, 8);

  for (const bullet of bullets) {
    bulletCtx.fillStyle = bullet.color || "#f6bd60";
    bulletCtx.beginPath();
    bulletCtx.arc(bullet.x, bullet.y, bullet.r, 0, Math.PI * 2);
    bulletCtx.fill();
    bulletCtx.strokeStyle = "#fff4d6";
    bulletCtx.lineWidth = 2;
    bulletCtx.stroke();
  }
}

function winBattle() {
  battleLocked = true;
  const defeatedEnemy = enemy;
  battleLog.textContent = `${defeatedEnemy.name}をたおした！ 勝利！`;
  actionButtons.forEach((button) => { button.disabled = true; });
  setTimeout(() => {
    battleLog.textContent = defeatedEnemy === enemies[0]
      ? "スライム「水が分離した、、、」"
      : "選抜育種されちゃうよー；；";
    setTimeout(() => {
      battleEl.classList.add("hidden");
      battleMode = false;
      setMusicMode("exploration");
      if (enemyIndex + 1 < enemies.length) {
        pathOpen = true;
        enemyIndex++;
        enemy = enemies[enemyIndex];
        eventPoint = enemy.eventPoint;
        fought = false;
        setMessage("森の奥へ続く道がひらいた！", 2600);
      } else {
        fought = true;
        setMessage("森の結界がひらいた！");
      }
    }, 1400);
  }, 1400);
}

actionButtons[0].addEventListener("click", () => {
  if (battleLocked) return;
  battleLocked = true;
  const damage = 5 + Math.floor(Math.random() * 5);
  enemy.hp = Math.max(0, enemy.hp - damage);
  updateBattleStatus();
  if (enemy.hp <= 0) {
    winBattle();
  } else {
    battleLog.textContent = `勇者のこうげき！ ${damage}ダメージ！`;
    setTimeout(startBulletHell, 700);
  }
});

actionButtons[1].addEventListener("click", () => {
  if (battleLocked) return;
  battleLocked = true;
  const heal = 7 + Math.floor(Math.random() * 5);
  const before = player.hp;
  player.hp = Math.min(player.maxHp, player.hp + heal);
  battleLog.textContent = `勇者はかいふくした！ ${player.hp - before}回復！`;
  updateBattleStatus();
  setTimeout(startBulletHell, 700);
});

actionButtons[2].addEventListener("click", () => {
  if (battleLocked) return;
  battleLocked = true;
  battleLog.textContent = "勇者は逃げ出した！";
  actionButtons.forEach((button) => { button.disabled = true; });
  setTimeout(() => {
    battleEl.classList.add("hidden");
    battleMode = false;
    setMusicMode("exploration");
    fought = false;
    battleLocked = false;
    player.x = Math.max(player.x - 48, 40);
  }, 700);
});

window.addEventListener("keydown", (event) => {
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "w", "a", "s", "d"].includes(event.key)) {
    event.preventDefault();
  }
  keys[event.key] = true;
  startMusic();
});

window.addEventListener("keyup", (event) => {
  keys[event.key] = false;
});

canvas.addEventListener("pointerdown", (event) => {
  if (battleMode) return;
  const rect = canvas.getBoundingClientRect();
  const x = (event.clientX - rect.left) * (canvas.width / rect.width);
  const y = (event.clientY - rect.top) * (canvas.height / rect.height);
  if (isTreeAt(x, y)) {
    setMessage("外来種の針葉樹だ。加工しやすいから人間によってこの木ばかり植えられている", 4000);
  } else if (canMove(x, y)) target = { x, y };
  else setMessage("そこには移動できない");
  startMusic();
});

bulletCanvas.addEventListener("pointerdown", (event) => {
  if (!bulletMode) return;
  const rect = bulletCanvas.getBoundingClientRect();
  bulletTarget = {
    x: (event.clientX - rect.left) * (bulletCanvas.width / rect.width),
    y: (event.clientY - rect.top) * (bulletCanvas.height / rect.height),
  };
});

bulletCanvas.addEventListener("pointermove", (event) => {
  if (!bulletMode || event.buttons !== 1) return;
  const rect = bulletCanvas.getBoundingClientRect();
  bulletTarget = {
    x: (event.clientX - rect.left) * (bulletCanvas.width / rect.width),
    y: (event.clientY - rect.top) * (bulletCanvas.height / rect.height),
  };
});

let lastTime = performance.now();
function loop(time) {
  const dt = Math.min((time - lastTime) / 1000, 0.033);
  lastTime = time;
  update(dt);
  updateBulletHell(dt);
  drawGround();
  drawEventPoint(time);
  drawTrees();
  drawPlayer();
  requestAnimationFrame(loop);
}

updateBattleStatus();
requestAnimationFrame(loop);
