// Home screen: name input, mode buttons, leaderboard.

const MODE_LABELS = { normal: "Normal", hard: "Hard" };

const nameInput = document.getElementById("player-name");
const nameHint = document.getElementById("name-hint");
const startForm = document.getElementById("start-form");
const boardTitle = document.getElementById("board-title");
const boardToggle = document.getElementById("board-toggle");
const boardBody = document.getElementById("board-body");

const DEFAULT_HINT = nameHint.textContent.trim();

// Name input

const storedName = GameStorage.getPlayerName();
if (storedName !== GameStorage.DEFAULT_NAME) nameInput.value = storedName;

nameInput.addEventListener("input", () => {
   const raw = nameInput.value.replace(/\s+/g, " ").trim();
   const warn = raw !== GameStorage.sanitizeName(raw);
   nameHint.textContent = warn
      ? "Some characters are not allowed and will be removed."
      : DEFAULT_HINT;
   nameHint.classList.toggle("is-warning", warn);
});

startForm.addEventListener("submit", (event) => {
   event.preventDefault();

   const requested = event.submitter ? event.submitter.value : "normal";
   const mode = GameStorage.isValidMode(requested) ? requested : "normal";

   GameStorage.setPlayerName(nameInput.value);
   window.location.href = "game.html?mode=" + encodeURIComponent(mode);
});

// Leaderboard

let boardMode = GameStorage.getBoardView();

function makeCell(text, tag = "td") {
   const cell = document.createElement(tag);
   cell.textContent = text;
   return cell;
}

function renderBoard() {
   const otherMode = boardMode === "normal" ? "hard" : "normal";
   const scores = GameStorage.getTopScores(boardMode);

   boardTitle.textContent = "Top 10: " + MODE_LABELS[boardMode];
   boardToggle.textContent = "Show " + MODE_LABELS[otherMode].toLowerCase();
   boardTitle.closest(".board-panel").dataset.mode = boardMode;

   boardBody.replaceChildren();

   if (scores.length === 0) {
      const row = document.createElement("tr");
      const cell = makeCell("No scores yet. Be the first!");
      cell.colSpan = 4;
      cell.className = "board-empty";
      row.appendChild(cell);
      boardBody.appendChild(row);
      return;
   }

   scores.forEach((entry, index) => {
      const row = document.createElement("tr");
      row.append(
         makeCell(String(index + 1)),
         makeCell(entry.name),
         makeCell(String(entry.moves)),
         makeCell(GameStorage.formatTime(entry.timeMs)),
      );
      boardBody.appendChild(row);
   });
}

boardToggle.addEventListener("click", () => {
   boardMode = boardMode === "normal" ? "hard" : "normal";
   GameStorage.setBoardView(boardMode);
   renderBoard();
});

renderBoard();
