const MODE_SETTINGS = {
   normal: {
      label: "Normal",
      pairs: 10,
      maxReveals: Infinity,
      help: "Turn over two rocks at a time and find the matching creatures.",
   },
   hard: {
      label: "Hard",
      pairs: 10,
      maxReveals: 2,
      help: "Each rock shows its creature only twice. After that it only lights up, so remember what was under it!",
   },
};

const MAX_SHRINK_FOR_SHARPNESS = 0.15;

const ROCK_FRAMES = [
   { src: "assets/rocks/rock_1.png", w: 90, h: 64 },
   { src: "assets/rocks/rock_2.png", w: 80, h: 67 },
   { src: "assets/rocks/rock_3.png", w: 57, h: 77 },
   { src: "assets/rocks/rock_4.png", w: 80, h: 68 },
   { src: "assets/rocks/rock_5.png", w: 90, h: 64 },
];
const LAST_FRAME = ROCK_FRAMES.length;
const CREATURE_FRAME = 4;
const FRAME_MS = 80;
const CREATURE_FADE_MS = 200;

const ROCK_ART_WIDTH = Math.max(...ROCK_FRAMES.map((frame) => frame.w));
const ROCK_ART_HEIGHT = Math.max(...ROCK_FRAMES.map((frame) => frame.h));

const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)");

const MATCH_DELAY_MS = 800;
const MISMATCH_DELAY_MS = 1000;

// Setup

const requestedMode = new URLSearchParams(window.location.search).get("mode");
const mode = GameStorage.isValidMode(requestedMode) ? requestedMode : "normal";
const settings = MODE_SETTINGS[mode];
const playerName = GameStorage.getPlayerName();

const board = document.getElementById("game-board");
const hudName = document.getElementById("hud-name");
const hudMode = document.getElementById("hud-mode");
const hudPairs = document.getElementById("hud-pairs");
const hudMoves = document.getElementById("hud-moves");
const hudTime = document.getElementById("hud-time");
const helpText = document.getElementById("game-help");
const quitButton = document.getElementById("quit-btn");
const quitDialog = document.getElementById("quit-dialog");
const winDialog = document.getElementById("win-dialog");
const winSummary = document.getElementById("win-summary");
const winRank = document.getElementById("win-rank");

// Round state

let cards = [];
let firstPick = null;
let locked = false;
let moves = 0;
let pairsFound = 0;
let roundOver = false;

// Timer: starts on the first flip, pauses while the quit dialog is open

let timerStart = null;
let timerElapsed = 0;
let timerId = null;

function elapsedMs() {
   return timerElapsed + (timerStart === null ? 0 : performance.now() - timerStart);
}

function startTimer() {
   if (timerStart !== null || roundOver) return;
   timerStart = performance.now();
   timerId = setInterval(updateTime, 100);
}

function pauseTimer() {
   if (timerStart === null) return;
   timerElapsed = elapsedMs();
   timerStart = null;
   clearInterval(timerId);
}

function updateTime() {
   hudTime.textContent = GameStorage.formatTime(elapsedMs());
}

function updateHud() {
   hudPairs.textContent = pairsFound + "/" + settings.pairs;
   hudMoves.textContent = String(moves);
}

// Building the board

function shuffle(list) {
   const result = list.slice();
   for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
   }
   return result;
}

function makeImage(className, src) {
   const img = document.createElement("img");
   img.className = className;
   img.src = src;
   img.alt = "";
   img.draggable = false;
   return img;
}

function createCard(creature, index) {
   const button = document.createElement("button");
   button.type = "button";
   button.className = "card";

   const inner = document.createElement("span");
   inner.className = "card-inner";
   const frames = ROCK_FRAMES.map((frame) => {
      const img = makeImage("card-frame", frame.src);
      img.style.setProperty("--w", frame.w);
      img.style.setProperty("--h", frame.h);
      return img;
   });
   inner.append(...frames, makeImage("card-creature", CREATURE_FOLDER + creature.file));
   button.appendChild(inner);

   const card = {
      element: button,
      creature,
      number: index + 1,
      reveals: 0,
      matched: false,
      pips: [],
      frames,
      frame: 1,
      animation: 0, // bumped to cancel a running animation
   };
   setFrame(card, 1);

   // Hard mode: one dot per flip left, under the rock
   if (Number.isFinite(settings.maxReveals)) {
      const pips = document.createElement("span");
      pips.className = "card-pips";
      pips.setAttribute("aria-hidden", "true");
      card.pips = Array.from({ length: settings.maxReveals }, () => document.createElement("i"));
      pips.append(...card.pips);
      button.appendChild(pips);
   }

   button.addEventListener("click", () => onCardClick(card));
   setCardLabel(card);
   return card;
}

// Screen reader name, e.g. "Rock 7: Snow crab"
function setCardLabel(card, extra = "") {
   card.element.setAttribute("aria-label", "Rock " + card.number + extra);
}

function buildBoard() {
   const chosen = shuffle(CREATURES).slice(0, settings.pairs);
   const deck = shuffle([...chosen, ...chosen]);
   cards = deck.map(createCard);
   board.replaceChildren(...cards.map((card) => card.element));
   layoutBoard();
}

const CARD_BOTTOM_SPACE = 14;

function layoutBoard() {
   if (cards.length === 0) return;

   const style = getComputedStyle(board);
   const gap = parseFloat(style.columnGap) || 0;
   const maxRockWidth = parseFloat(style.getPropertyValue("--card-max")) || Infinity;

   const page = getComputedStyle(board.parentElement);
   const availWidth =
      board.parentElement.clientWidth -
      parseFloat(page.paddingLeft) -
      parseFloat(page.paddingRight);
   const boardTop = board.getBoundingClientRect().top + window.scrollY;
   const availHeight = window.innerHeight - boardTop - parseFloat(page.paddingBottom);

   let best = { cols: cards.length, px: 0 };
   for (let cols = 2; cols <= cards.length; cols++) {
      if (cards.length % cols !== 0) continue; // only full rows
      const rows = cards.length / cols;
      const cardWidth = Math.min((availWidth - (cols - 1) * gap) / cols, maxRockWidth);
      const cardHeight = (availHeight - (rows - 1) * gap) / rows - CARD_BOTTOM_SPACE;
      const px = Math.min(cardWidth / ROCK_ART_WIDTH, cardHeight / ROCK_ART_HEIGHT);
      if (px > best.px) best = { cols, px };
   }

   let px = Math.max(best.px, 0.1);
   const sharpPx = PixelArt.pixelSize(px * ROCK_ART_WIDTH, ROCK_ART_WIDTH);
   if (sharpPx <= px && sharpPx >= px * (1 - MAX_SHRINK_FOR_SHARPNESS)) px = sharpPx;

   board.style.setProperty("--cols", best.cols);
   board.style.setProperty("--px", px + "px");
}
board.style.setProperty("--art-w", ROCK_ART_WIDTH);
board.style.setProperty("--art-h", ROCK_ART_HEIGHT);

window.addEventListener("resize", layoutBoard);
const layoutObserver = new ResizeObserver(layoutBoard);
layoutObserver.observe(document.querySelector(".game-hud"));
layoutObserver.observe(helpText);
document.fonts.ready.then(layoutBoard);

// Flip animation

function setFrame(card, number) {
   card.frame = number;
   card.frames.forEach((img, i) => img.classList.toggle("is-current", i === number - 1));
}

function playFrames(card, target, onFrame = () => {}, startDelay = 0) {
   const id = ++card.animation;
   const speed = REDUCED_MOTION.matches ? 0 : 1;
   const step = target > card.frame ? 1 : -1;
   for (let number = card.frame + step, i = 0; number !== target + step; number += step, i++) {
      const frame = number;
      setTimeout(
         () => {
            if (card.animation !== id) return;
            setFrame(card, frame);
            onFrame(frame);
         },
         (startDelay + i * FRAME_MS) * speed,
      );
   }
}

function flipUp(card) {
   const reveal = (frame) => {
      if (frame >= CREATURE_FRAME) card.element.classList.add("is-revealed");
   };
   reveal(card.frame);
   playFrames(card, LAST_FRAME, reveal);
}

function flipDown(card) {
   const wasRevealed = card.element.classList.contains("is-revealed");
   card.element.classList.remove("is-revealed");
   playFrames(card, 1, undefined, wasRevealed ? CREATURE_FADE_MS : 0);
}

// Playing

function showCard(card) {
   const canReveal = card.reveals < settings.maxReveals;
   if (canReveal) {
      card.reveals++;
      if (card.pips[card.reveals - 1]) card.pips[card.reveals - 1].classList.add("is-used");
      flipUp(card);
      setCardLabel(card, ": " + card.creature.name);
   } else {
      card.element.classList.add("is-highlighted");
      setCardLabel(card, ": out of flips");
   }
}

function hideCard(card) {
   card.element.classList.remove("is-highlighted");
   flipDown(card);
   setCardLabel(card);
}

// Time for a full flip plus the creature fading in
const FLIP_TOTAL_MS = (LAST_FRAME - 2) * FRAME_MS + CREATURE_FADE_MS;

function removeCard(card) {
   card.matched = true;
   card.element.disabled = true;
   setCardLabel(card, ": found");

   // A rock matched while out of flips (hard mode) still turns over before it goes
   if (card.element.classList.contains("is-highlighted")) {
      card.element.classList.remove("is-highlighted");
      flipUp(card);
      setTimeout(() => card.element.classList.add("is-matched"), FLIP_TOTAL_MS + 300);
   } else {
      card.element.classList.add("is-matched");
   }
}

function onCardClick(card) {
   if (locked || roundOver || card.matched || card === firstPick) return;

   startTimer();
   showCard(card);

   if (firstPick === null) {
      firstPick = card;
      return;
   }

   const secondPick = card;
   const pair = [firstPick, secondPick];
   firstPick = null;
   locked = true;
   moves++;
   updateHud();

   if (pair[0].creature === pair[1].creature) {
      setTimeout(() => {
         pair.forEach(removeCard);
         pairsFound++;
         updateHud();
         locked = false;
         if (pairsFound === settings.pairs) winRound();
      }, MATCH_DELAY_MS);
   } else {
      setTimeout(() => {
         pair.forEach(hideCard);
         locked = false;
      }, MISMATCH_DELAY_MS);
   }
}

// End of round

function winRound() {
   roundOver = true;
   pauseTimer();
   const timeMs = Math.round(elapsedMs());
   hudTime.textContent = GameStorage.formatTime(timeMs);

   const rank = GameStorage.addScore(mode, playerName, moves, timeMs);
   const time = GameStorage.formatTime(timeMs);
   winSummary.textContent = `${playerName}, you found all ${settings.pairs} pairs in ${moves} moves and ${time}.`;
   winRank.textContent = rank > 0 ? `That puts you #${rank} on the ${mode} leaderboard!` : "";

   setTimeout(() => winDialog.showModal(), 400);
}

winDialog.addEventListener("close", () => {
   if (winDialog.returnValue === "again") window.location.reload();
   else if (winDialog.returnValue === "home") window.location.href = "index.html";
});

let wasRunning = false;

quitButton.addEventListener("click", () => {
   wasRunning = timerStart !== null;
   pauseTimer();
   quitDialog.returnValue = "";
   quitDialog.showModal();
});

quitDialog.addEventListener("close", () => {
   if (quitDialog.returnValue === "quit") {
      roundOver = true;
      window.location.href = "index.html";
   } else if (wasRunning) {
      startTimer();
   }
});

window.addEventListener("pageshow", (event) => {
   if (event.persisted) window.location.reload();
});

// Start

document.body.dataset.mode = mode;
hudName.textContent = playerName;
hudName.title = playerName;
hudMode.textContent = settings.label;
helpText.textContent = settings.help;
updateHud();
updateTime();
buildBoard();
