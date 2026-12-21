const GameStorage = (() => {
   const MODES = ["normal", "hard"];
   const NAME_MAX_LENGTH = 16;
   const BOARD_SIZE = 10;
   const DEFAULT_NAME = "Anonymous";

   const KEY_PLAYER = "rrf-player";
   const KEY_SCORES = "rrf-scores";
   const KEY_BOARD_VIEW = "rrf-board-view";

   const NOT_ALLOWED = /[^\p{L}\p{M}\p{N} '._-]/gu;

   function sanitizeName(raw) {
      let name = String(raw ?? "").normalize("NFC");
      name = name.replace(/\s+/g, " ");
      name = name.replace(NOT_ALLOWED, "");
      name = name.replace(/(\p{M}{2})\p{M}+/gu, "$1");
      name = name.trim();
      name = Array.from(name).slice(0, NAME_MAX_LENGTH).join("").trim();
      return name;
   }

   function isValidMode(mode) {
      return MODES.includes(mode);
   }

   function readJson(key, fallback) {
      try {
         const value = sessionStorage.getItem(key);
         return value === null ? fallback : JSON.parse(value);
      } catch {
         return fallback;
      }
   }

   function writeJson(key, value) {
      try {
         sessionStorage.setItem(key, JSON.stringify(value));
      } catch {
         // Storage full or blocked (private mode): the game still works, just without saving
      }
   }

   // Player name

   function setPlayerName(raw) {
      const name = sanitizeName(raw) || DEFAULT_NAME;
      writeJson(KEY_PLAYER, name);
      return name;
   }

   function getPlayerName() {
      return sanitizeName(readJson(KEY_PLAYER, "")) || DEFAULT_NAME;
   }

   // Scores

   function isValidEntry(entry) {
      return (
         entry !== null &&
         typeof entry === "object" &&
         typeof entry.name === "string" &&
         Number.isInteger(entry.moves) &&
         entry.moves > 0 &&
         Number.isFinite(entry.timeMs) &&
         entry.timeMs >= 0 &&
         Number.isFinite(entry.date)
      );
   }

   // Fewer moves wins, then the faster time, then whoever got there first
   function compareEntries(a, b) {
      return a.moves - b.moves || a.timeMs - b.timeMs || a.date - b.date;
   }

   // Same player (case-insensitive) with the same moves and time counts as one result
   function entryKey(entry) {
      return [entry.name.toLocaleLowerCase(), entry.moves, entry.timeMs].join("|");
   }

   function cleanBoard(list) {
      if (!Array.isArray(list)) return [];

      const seen = new Set();
      return list
         .filter(isValidEntry)
         .map((entry) => ({
            name: sanitizeName(entry.name) || DEFAULT_NAME,
            moves: entry.moves,
            timeMs: Math.round(entry.timeMs),
            date: entry.date,
         }))
         .sort(compareEntries)
         .filter((entry) => !seen.has(entryKey(entry)) && seen.add(entryKey(entry)))
         .slice(0, BOARD_SIZE);
   }

   function readAllScores() {
      const stored = readJson(KEY_SCORES, {});
      const scores = {};
      MODES.forEach((mode) => {
         scores[mode] = cleanBoard(stored && stored[mode]);
      });
      return scores;
   }

   function getTopScores(mode) {
      if (!isValidMode(mode)) return [];
      return readAllScores()[mode];
   }

   function addScore(mode, name, moves, timeMs) {
      if (!isValidMode(mode)) return 0;
      const entry = { name: sanitizeName(name) || DEFAULT_NAME, moves, timeMs, date: Date.now() };
      const scores = readAllScores();
      scores[mode] = cleanBoard([...scores[mode], entry]);
      writeJson(KEY_SCORES, scores);
      return scores[mode].findIndex((other) => entryKey(other) === entryKey(entry)) + 1;
   }

   // 83400 ms -> "1:23.4"
   function formatTime(ms) {
      const seconds = Math.floor(ms / 1000);
      const tenths = Math.floor((ms % 1000) / 100);
      return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0") + "." + tenths;
   }

   function getBoardView() {
      const view = readJson(KEY_BOARD_VIEW, "normal");
      return isValidMode(view) ? view : "normal";
   }

   function setBoardView(mode) {
      if (isValidMode(mode)) writeJson(KEY_BOARD_VIEW, mode);
   }

   return {
      DEFAULT_NAME,
      sanitizeName,
      isValidMode,
      setPlayerName,
      getPlayerName,
      getTopScores,
      addScore,
      formatTime,
      getBoardView,
      setBoardView,
   };
})();
