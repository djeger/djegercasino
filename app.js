const startingCredits = 2500;
const ranks = [
  { label: "2", value: 2 },
  { label: "3", value: 3 },
  { label: "4", value: 4 },
  { label: "5", value: 5 },
  { label: "6", value: 6 },
  { label: "7", value: 7 },
  { label: "8", value: 8 },
  { label: "9", value: 9 },
  { label: "10", value: 10 },
  { label: "J", value: 11 },
  { label: "Q", value: 12 },
  { label: "K", value: 13 },
  { label: "A", value: 14 }
];
const suits = ["♠", "♥", "♦", "♣"];

let credits = startingCredits;
let plinkoBet = 100;
let wheelRotation = 0;
let selectedColor = "red";
let currentSlotMode = "classic";
let currentUser = null;
let authMode = "register";

const creditsEl = document.querySelector("#credits");
const feedEl = document.querySelector("#feed");
const plinkoBetEl = document.querySelector("#plinko-bet");
const slotStatus = document.querySelector("#slot-status");
const rouletteStatus = document.querySelector("#roulette-status");
const cardsStatus = document.querySelector("#cards-status");
const plinkoStatus = document.querySelector("#plinko-status");
const plinkoBoard = document.querySelector("#plinko-board");
const plinkoCanvas = document.querySelector("#plinko-canvas");
const plinkoCtx = plinkoCanvas.getContext("2d");
const bonusMeterEl = document.querySelector("#bonus-meter");
const bonusModal = document.querySelector("#bonus-modal");
const bonusResult = document.querySelector("#bonus-result");
const authOpen = document.querySelector("#auth-open");
const authModal = document.querySelector("#auth-modal");
const authClose = document.querySelector("#auth-close");
const authForm = document.querySelector("#auth-form");
const authTitle = document.querySelector("#auth-title");
const authSubmit = document.querySelector("#auth-submit");
const authToggle = document.querySelector("#auth-toggle");
const authMessage = document.querySelector("#auth-message");
const authUsername = document.querySelector("#auth-username");
const authPassword = document.querySelector("#auth-password");

const format = new Intl.NumberFormat("ru-RU");
let audioContext;
let plinkoRunning = false;
let pendingBonus = 0;

const slotModes = {
  classic: {
    title: "Hot Seven Bonus",
    bet: 100,
    multiplier: 10,
    symbols: ["7", "7", "7", "◆", "★", "♣", "♥", "🍒", "🍋", "BAR", "BONUS"],
    preview: ["7", "◆", "★", "🍒", "BONUS", "🍋", "7", "BAR", "♥", "♣", "★", "🍒", "◆", "7", "🍋"]
  },
  fruit: {
    title: "Fruit Fever",
    bet: 75,
    multiplier: 9,
    symbols: ["🍒", "🍒", "🍋", "🍇", "🍉", "⭐", "7", "BONUS"],
    preview: ["🍒", "🍋", "🍇", "🍉", "BONUS", "⭐", "🍒", "7", "🍋", "🍇", "🍉", "⭐", "🍒", "🍋", "BONUS"]
  },
  neon: {
    title: "Neon Vault",
    bet: 125,
    multiplier: 12,
    symbols: ["⚡", "⚡", "◆", "◎", "7", "★", "VIP", "BONUS"],
    preview: ["⚡", "◆", "◎", "7", "BONUS", "VIP", "⚡", "★", "◆", "◎", "7", "⚡", "VIP", "◆", "BONUS"]
  },
  royal: {
    title: "Royal Bonus",
    bet: 150,
    multiplier: 16,
    symbols: ["7", "7", "♛", "💎", "★", "BAR", "VIP", "BONUS"],
    preview: ["7", "♛", "💎", "BAR", "BONUS", "VIP", "7", "★", "♛", "💎", "BAR", "7", "VIP", "♛", "BONUS"]
  }
};

function updateCredits() {
  creditsEl.textContent = format.format(credits);
}

function persistCredits() {
  if (!currentUser) return;

  fetch("/api/balance", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: currentUser.username, balance: credits })
  }).catch(() => {
    addFeed("Баланс не сохранился: сервер недоступен.");
  });
}

function addFeed(message) {
  const item = document.createElement("span");
  item.textContent = message;
  feedEl.prepend(item);

  while (feedEl.children.length > 5) {
    feedEl.lastElementChild.remove();
  }
}

function spend(amount) {
  if (credits < amount) {
    addFeed("Недостаточно демо-кредитов. Пополни баланс.");
    return false;
  }

  credits -= amount;
  updateCredits();
  persistCredits();
  return true;
}

function randomItem(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function getAudioContext() {
  if (!audioContext) {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
  }

  if (audioContext.state === "suspended") {
    audioContext.resume();
  }

  return audioContext;
}

function playTone(frequency, duration = 0.08, type = "sine", volume = 0.045, delay = 0) {
  const context = getAudioContext();
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const start = context.currentTime + delay;

  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
}

function playSlotSound(win) {
  for (let index = 0; index < 18; index += 1) {
    playTone(240 + index * 18, 0.045, "square", 0.018, index * 0.045);
  }

  const finale = win ? [523, 659, 784, 1046] : [360, 280, 220];
  finale.forEach((note, index) => {
    playTone(note, 0.12, win ? "triangle" : "sawtooth", win ? 0.06 : 0.035, 0.95 + index * 0.12);
  });
}

function playPlinkoTap(speed) {
  playTone(420 + Math.min(speed * 18, 260), 0.035, "triangle", 0.025);
}

function playHypeLine(mode, win = 0) {
  if (!("speechSynthesis" in window)) return;

  const phrase = mode === "spin"
    ? "Крутим! Сейчас будет занос!"
    : win >= 500 ? "Занос! Вот это спин!" : "Есть попадание!";
  const utterance = new SpeechSynthesisUtterance(phrase);
  utterance.lang = "ru-RU";
  utterance.rate = 1.08;
  utterance.pitch = 0.82;
  utterance.volume = 0.8;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
}

function setPlinkoBet(nextBet) {
  plinkoBet = Math.min(500, Math.max(50, nextBet));
  plinkoBetEl.textContent = plinkoBet;
  plinkoStatus.textContent = `Ставка ${plinkoBet}`;
}

async function spinSlot(button) {
  const slot = button.closest("[data-slot]");
  const mode = slotModes[currentSlotMode];
  const bet = mode.bet;
  const multiplier = mode.multiplier;
  const symbols = mode.symbols;

  if (!spend(bet)) return;

  button.disabled = true;
  slotStatus.textContent = `${mode.title}: барабаны крутятся`;
  playSlotSound(false);
  playHypeLine("spin");

  const reels = [...slot.querySelectorAll(".reel")];
  const result = buildSlotResult(mode, reels.length);

  await Promise.all(reels.map((reel, index) => animateReel(reel, symbols, result[index], index)));

  const win = calculateSlotWin(result, bet, multiplier);
  const bonusCount = result.filter((symbol) => symbol === "BONUS").length;

  credits += win;
  updateCredits();

  slotStatus.textContent = win ? `${mode.title}: выигрыш ${win}` : `${mode.title}: почти`;
  addFeed(win ? `${mode.title} выплатил ${win}.` : `${mode.title} забрал ставку ${bet}.`);
  playSlotSound(win);
  if (win) playHypeLine("win", win);
  updateBonusMeter(bonusCount);

  if (bonusCount >= 3) {
    window.setTimeout(() => openBonusGame(bet), 450);
  }

  button.disabled = false;
}

function animateReel(reel, symbols, finalSymbol, index) {
  return new Promise((resolve) => {
    const strip = document.createElement("div");
    const cycle = Array.from({ length: 18 + index * 3 }, () => randomItem(symbols)).concat(finalSymbol);
    const duration = 1500 + index * 420;

    strip.className = "reel-strip";
    strip.style.animationDuration = `${duration}ms`;
    strip.style.setProperty("--reel-items", cycle.length);
    strip.innerHTML = cycle.map((symbol) => `<span>${displaySlotSymbol(symbol)}</span>`).join("");

    reel.classList.remove("spin", "landing");
    reel.textContent = "";
    reel.append(strip);

    window.setTimeout(() => {
      reel.textContent = displaySlotSymbol(finalSymbol);
      reel.classList.add("landing", "spin");
      resolve();
    }, duration + 40);
  });
}

function displaySlotSymbol(symbol) {
  return symbol === "BONUS" ? "🎁" : symbol;
}

function buildSlotResult(mode, count) {
  const result = Array.from({ length: count }, () => randomItem(mode.symbols));
  const bonusRoll = Math.random();

  if (bonusRoll < 0.16) {
    const positions = shuffle([...Array(count).keys()]).slice(0, bonusRoll < 0.045 ? 4 : 3);
    positions.forEach((position) => {
      result[position] = "BONUS";
    });
  }

  if (Math.random() < 0.2) {
    const symbol = randomItem(mode.symbols.filter((item) => item !== "BONUS"));
    const row = Math.floor(Math.random() * 3);
    const positions = [0, 1, 2, 3, 4].map((column) => row * 5 + column);
    positions.forEach((position) => {
      result[position] = symbol;
    });
  }

  return result;
}

function calculateSlotWin(result, bet, multiplier) {
  const lines = [
    [0, 1, 2, 3, 4],
    [5, 6, 7, 8, 9],
    [10, 11, 12, 13, 14],
    [0, 6, 12, 8, 4],
    [10, 6, 2, 8, 14]
  ];
  let best = 0;

  lines.forEach((line) => {
    const counts = line.reduce((acc, index) => {
      const symbol = result[index];
      if (symbol !== "BONUS") acc[symbol] = (acc[symbol] || 0) + 1;
      return acc;
    }, {});
    best = Math.max(best, ...Object.values(counts), 0);
  });

  const bonusCount = result.filter((symbol) => symbol === "BONUS").length;

  if (best >= 5) return bet * multiplier;
  if (best === 4) return bet * Math.floor(multiplier / 2);
  if (best === 3) return bet * 3;
  if (bonusCount === 2) return bet;
  return 0;
}

function shuffle(items) {
  return [...items].sort(() => Math.random() - 0.5);
}

function updateBonusMeter(count) {
  pendingBonus = count;
  bonusMeterEl.textContent = `${Math.min(count, 3)} / 3`;
}

function applySlotMode(modeName) {
  currentSlotMode = modeName;
  const mode = slotModes[modeName];
  const slot = document.querySelector("[data-slot]");
  const reels = [...slot.querySelectorAll(".reel")];

  slot.dataset.bet = mode.bet;
  slot.dataset.multiplier = mode.multiplier;
  slot.dataset.symbols = mode.symbols.join(",");
  slot.querySelector("h3").textContent = mode.title;
  slot.querySelector(".mini-badge").textContent = mode.bet;
  slot.querySelector("[data-spin-slot]").textContent = `Spin · ${mode.bet}`;
  reels.forEach((reel, index) => {
    reel.textContent = displaySlotSymbol(mode.preview[index] || randomItem(mode.symbols));
  });
  slotStatus.textContent = `${mode.title}: готово`;
  updateBonusMeter(0);
}

function openBonusGame(bet) {
  bonusModal.classList.add("active");
  bonusModal.setAttribute("aria-hidden", "false");
  bonusResult.textContent = "Выбери сундук и забери множитель.";

  document.querySelectorAll("[data-bonus-pick]").forEach((button) => {
    button.disabled = false;
    button.textContent = "?";
    button.dataset.prize = randomItem([bet * 3, bet * 5, bet * 8, bet * 10, bet * 15]);
  });
}

function claimBonus(button) {
  const prize = Number(button.dataset.prize);
  credits += prize;
  updateCredits();
  bonusResult.textContent = `Бонус выплатил ${format.format(prize)} кредитов.`;
  addFeed(`Бонуска дала ${format.format(prize)}.`);
  playSlotSound(prize);
  playHypeLine("win", prize);

  document.querySelectorAll("[data-bonus-pick]").forEach((item) => {
    item.disabled = true;
    item.textContent = item === button ? format.format(prize) : "×";
  });

  updateBonusMeter(0);
  window.setTimeout(() => {
    bonusModal.classList.remove("active");
    bonusModal.setAttribute("aria-hidden", "true");
  }, 1800);
}

function spinWheel() {
  const bet = 100;
  if (!spend(bet)) return;

  const colors = ["red", "black", "red", "black", "green", "red", "black"];
  const result = randomItem(colors);
  const number = Math.floor(Math.random() * 37);
  const wheel = document.querySelector("#wheel");
  wheelRotation += 900 + Math.floor(Math.random() * 540);
  wheel.style.transform = `rotate(${wheelRotation}deg)`;
  wheel.querySelector("span").textContent = number;

  const multiplier = result === "green" ? 8 : 2;
  const win = result === selectedColor ? bet * multiplier : 0;

  setTimeout(() => {
    credits += win;
    updateCredits();
    rouletteStatus.textContent = win ? `${number} · выигрыш ${win}` : `${number} · мимо`;
    addFeed(win ? `Rouge Wheel дал ${win}.` : `Rouge Wheel выпал ${number}.`);
  }, 900);
}

function drawCard() {
  const bet = 75;
  if (!spend(bet)) return;

  const player = randomCard();
  const dealer = randomCard();
  const playerEl = document.querySelector("#player-card");
  const dealerEl = document.querySelector("#dealer-card");

  playerEl.textContent = player.label;
  dealerEl.textContent = dealer.label;

  let win = 0;
  if (player.value > dealer.value) win = bet * 2;
  if (player.value === dealer.value) win = bet;

  credits += win;
  updateCredits();

  cardsStatus.textContent = win ? `Возврат ${win}` : "Дом выше";
  addFeed(win ? `High Card вернул ${win}.` : "High Card: победил дом.");
}

function randomCard() {
  const rank = randomItem(ranks);
  const suit = randomItem(suits);
  return {
    label: `${rank.label}${suit}`,
    value: rank.value
  };
}

function dropPlinko() {
  if (plinkoRunning) return;
  if (!spend(plinkoBet)) return;

  plinkoRunning = true;
  plinkoStatus.textContent = "Шарик падает";
  runPlinkoPhysics();
}

function deposit(amount) {
  credits += amount;
  updateCredits();
  addFeed(`Баланс пополнен на ${format.format(amount)}.`);
}

function scrollToSection(id) {
  document.querySelector(`#${id}`).scrollIntoView({ behavior: "smooth", block: "start" });
}

function activateGame(id, shouldScroll = true) {
  const panel = document.querySelector(`[data-game-panel="${id}"]`);
  if (!panel) return;

  document.querySelectorAll("[data-game-panel]").forEach((item) => {
    item.classList.toggle("active", item.dataset.gamePanel === id);
  });

  document.querySelectorAll("[data-game-tab]").forEach((item) => {
    item.classList.toggle("active", item.dataset.gameTab === id);
  });

  document.querySelectorAll("[data-section]").forEach((item) => {
    item.classList.toggle("active", item.dataset.section === id);
  });

  if (id === "plinko") {
    window.requestAnimationFrame(resizePlinkoCanvas);
  }

  if (shouldScroll) {
    scrollToSection("games");
  }
}

document.querySelectorAll("[data-spin-slot]").forEach((button) => {
  button.addEventListener("click", () => {
    spinSlot(button);
  });
});

document.querySelectorAll("[data-slot-mode]").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll("[data-slot-mode]").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    applySlotMode(button.dataset.slotMode);
  });
});

document.querySelectorAll("[data-bonus-pick]").forEach((button) => {
  button.addEventListener("click", () => {
    claimBonus(button);
  });
});

document.querySelectorAll("[data-plinko-bet]").forEach((button) => {
  button.addEventListener("click", () => {
    setPlinkoBet(plinkoBet + Number(button.dataset.plinkoBet));
  });
});

document.querySelectorAll("[data-deposit]").forEach((button) => {
  button.addEventListener("click", () => {
    deposit(Number(button.dataset.deposit));
  });
});

document.querySelectorAll("[data-section]").forEach((button) => {
  button.addEventListener("click", () => {
    const section = button.dataset.section;
    const gameIds = ["slots", "roulette", "cards", "plinko"];

    document.querySelectorAll("[data-section]").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");

    if (gameIds.includes(section)) {
      activateGame(section);
      return;
    }

    scrollToSection(section);
  });
});

document.querySelectorAll("[data-game-tab]").forEach((button) => {
  button.addEventListener("click", () => {
    activateGame(button.dataset.gameTab, false);
  });
});

document.querySelectorAll(".choice").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".choice").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    selectedColor = button.dataset.color;
    rouletteStatus.textContent = `Цвет: ${button.textContent}`;
  });
});

document.querySelector("#spin-wheel").addEventListener("click", spinWheel);
document.querySelector("#draw-card").addEventListener("click", drawCard);
document.querySelector("#drop-plinko").addEventListener("click", dropPlinko);
document.querySelector("#reset").addEventListener("click", () => {
  credits = startingCredits;
  setPlinkoBet(100);
  updateBonusMeter(0);
  bonusModal.classList.remove("active");
  bonusModal.setAttribute("aria-hidden", "true");
  updateCredits();
  addFeed("Баланс демо-кредитов обновлен.");
});

document.querySelectorAll("[data-jump]").forEach((button) => {
  button.addEventListener("click", () => {
    const id = button.dataset.jump;
    const gameIds = ["slots", "roulette", "cards", "plinko"];

    if (gameIds.includes(id)) {
      activateGame(id);
      return;
    }

    scrollToSection(id);
  });
});

updateCredits();
resizePlinkoCanvas();

window.addEventListener("resize", resizePlinkoCanvas);

function resizePlinkoCanvas() {
  const rect = plinkoBoard.getBoundingClientRect();
  const scale = window.devicePixelRatio || 1;
  plinkoCanvas.width = rect.width * scale;
  plinkoCanvas.height = rect.height * scale;
  plinkoCanvas.style.width = `${rect.width}px`;
  plinkoCanvas.style.height = `${rect.height}px`;
  plinkoCtx.setTransform(scale, 0, 0, scale, 0, 0);
  plinkoCtx.clearRect(0, 0, rect.width, rect.height);
}

function getPegPositions() {
  const boardRect = plinkoBoard.getBoundingClientRect();
  return [...plinkoBoard.querySelectorAll(".peg")].map((peg) => {
    const rect = peg.getBoundingClientRect();
    return {
      x: rect.left - boardRect.left + rect.width / 2,
      y: rect.top - boardRect.top + rect.height / 2,
      radius: Math.max(rect.width, rect.height) / 2 + 3
    };
  });
}

function runPlinkoPhysics() {
  resizePlinkoCanvas();

  const rect = plinkoBoard.getBoundingClientRect();
  const pegs = getPegPositions();
  const ball = {
    x: rect.width / 2 + (Math.random() - 0.5) * 24,
    y: 22,
    vx: (Math.random() - 0.5) * 1.9,
    vy: 0,
    radius: 11
  };
  const gravity = 0.26;
  const damping = 0.72;
  const wallBounce = 0.62;
  const buckets = [3, 1.5, 0.5, 1.5, 3];
  let lastTime = performance.now();
  let lastTap = 0;

  function draw() {
    plinkoCtx.clearRect(0, 0, rect.width, rect.height);
    plinkoCtx.save();
    plinkoCtx.shadowColor = "rgba(243, 201, 105, .65)";
    plinkoCtx.shadowBlur = 18;
    plinkoCtx.fillStyle = "#f2c84e";
    plinkoCtx.beginPath();
    plinkoCtx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
    plinkoCtx.fill();
    plinkoCtx.restore();

    plinkoCtx.fillStyle = "rgba(255, 245, 190, .9)";
    plinkoCtx.beginPath();
    plinkoCtx.arc(ball.x - 3.5, ball.y - 4, 3.2, 0, Math.PI * 2);
    plinkoCtx.fill();
  }

  function finish() {
    const bucketIndex = Math.max(0, Math.min(4, Math.floor(ball.x / (rect.width / 5))));
    const multiplier = buckets[bucketIndex];
    const win = Math.floor(plinkoBet * multiplier);

    credits += win;
    updateCredits();
    plinkoStatus.textContent = `${multiplier}x · ${win}`;
    addFeed(`Gold Drop выплатил ${win}.`);
    playTone(win >= plinkoBet ? 784 : 260, 0.16, "triangle", 0.05);
    if (win >= plinkoBet * 2) playHypeLine("win", win);
    plinkoRunning = false;
  }

  function step(now) {
    const delta = Math.min(2.2, (now - lastTime) / 16.67);
    lastTime = now;

    ball.vy += gravity * delta;
    ball.x += ball.vx * delta;
    ball.y += ball.vy * delta;

    if (ball.x < ball.radius + 8) {
      ball.x = ball.radius + 8;
      ball.vx = Math.abs(ball.vx) * wallBounce;
    }

    if (ball.x > rect.width - ball.radius - 8) {
      ball.x = rect.width - ball.radius - 8;
      ball.vx = -Math.abs(ball.vx) * wallBounce;
    }

    pegs.forEach((peg) => {
      const dx = ball.x - peg.x;
      const dy = ball.y - peg.y;
      const distance = Math.hypot(dx, dy);
      const minDistance = ball.radius + peg.radius;

      if (distance > 0 && distance < minDistance) {
        const nx = dx / distance;
        const ny = dy / distance;
        const overlap = minDistance - distance;
        const velocityAlongNormal = ball.vx * nx + ball.vy * ny;

        ball.x += nx * overlap;
        ball.y += ny * overlap;

        if (velocityAlongNormal < 0) {
          ball.vx -= (1 + damping) * velocityAlongNormal * nx;
          ball.vy -= (1 + damping) * velocityAlongNormal * ny;
          ball.vx += (Math.random() - 0.5) * 0.55;
        }

        if (now - lastTap > 70) {
          playPlinkoTap(Math.hypot(ball.vx, ball.vy));
          lastTap = now;
        }
      }
    });

    ball.vx *= 0.998;
    draw();

    if (ball.y > rect.height - 42) {
      ball.y = rect.height - 42;
      draw();
      finish();
      return;
    }

    window.requestAnimationFrame(step);
  }

  window.requestAnimationFrame(step);
}
