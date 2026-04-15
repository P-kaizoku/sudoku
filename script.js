// ============================================================
//  SUDOKU ENGINE — Generation, Solving, Validation
// ============================================================

const SudokuEngine = (() => {

  /** Shuffle an array in-place (Fisher-Yates) */
  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  /** Check if placing `num` at (row, col) is valid */
  function isValid(board, row, col, num) {
    for (let i = 0; i < 9; i++) {
      if (board[row][i] === num) return false;
      if (board[i][col] === num) return false;
    }
    const rb = Math.floor(row / 3) * 3;
    const cb = Math.floor(col / 3) * 3;
    for (let r = rb; r < rb + 3; r++)
      for (let c = cb; c < cb + 3; c++)
        if (board[r][c] === num) return false;
    return true;
  }

  /** Solve/fill the board using backtracking */
  function solve(board) {
    for (let row = 0; row < 9; row++) {
      for (let col = 0; col < 9; col++) {
        if (board[row][col] === 0) {
          const nums = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
          for (const num of nums) {
            if (isValid(board, row, col, num)) {
              board[row][col] = num;
              if (solve(board)) return true;
              board[row][col] = 0;
            }
          }
          return false;
        }
      }
    }
    return true;
  }

  /** Count solutions (stop at 2 to check uniqueness) */
  function countSolutions(board, limit = 2) {
    for (let row = 0; row < 9; row++) {
      for (let col = 0; col < 9; col++) {
        if (board[row][col] === 0) {
          let count = 0;
          for (let num = 1; num <= 9; num++) {
            if (isValid(board, row, col, num)) {
              board[row][col] = num;
              count += countSolutions(board, limit);
              board[row][col] = 0;
              if (count >= limit) return count;
            }
          }
          return count;
        }
      }
    }
    return 1;
  }

  /** Deep copy a 9x9 board */
  function copy(board) {
    return board.map(r => [...r]);
  }

  /** Generate a fully solved board */
  function generateSolved() {
    const board = Array.from({ length: 9 }, () => Array(9).fill(0));
    solve(board);
    return board;
  }

  /** Remove `clues` cells, ensuring unique solution */
  function generatePuzzle(difficulty = 'medium') {
    const cellsToRemove = { easy: 35, medium: 45, hard: 52, expert: 58 }[difficulty] || 45;
    const solution = generateSolved();
    const puzzle = copy(solution);

    const positions = shuffle(
      Array.from({ length: 81 }, (_, i) => [Math.floor(i / 9), i % 9])
    );

    let removed = 0;
    for (const [r, c] of positions) {
      if (removed >= cellsToRemove) break;
      const backup = puzzle[r][c];
      puzzle[r][c] = 0;
      const test = copy(puzzle);
      if (countSolutions(test) !== 1) {
        puzzle[r][c] = backup; // restore if uniqueness breaks
      } else {
        removed++;
      }
    }

    return { puzzle, solution };
  }

  /** Validate a single cell against the solution */
  function validateCell(board, solution, row, col) {
    const val = board[row][col];
    if (val === 0) return 'empty';
    return val === solution[row][col] ? 'correct' : 'wrong';
  }

  /** Get a hint: one empty or wrong cell's correct value */
  function getHint(board, solution) {
    const empties = [];
    for (let r = 0; r < 9; r++)
      for (let c = 0; c < 9; c++)
        if (board[r][c] !== solution[r][c]) empties.push([r, c]);
    if (!empties.length) return null;
    const [r, c] = empties[Math.floor(Math.random() * empties.length)];
    return { row: r, col: c, value: solution[r][c] };
  }

  return { generatePuzzle, validateCell, getHint, copy };
})();


// ============================================================
//  UI & GAME STATE
// ============================================================

const Game = (() => {
  // State
  let board = [];           // current player board (9x9 of 0 or 1-9)
  let solution = [];        // correct solution
  let givenCells = [];      // boolean 9x9
  let notes = [];           // 9x9 of Set<number>
  let selectedCell = null;  // {row, col} or null
  let notesMode = false;
  let mistakes = 0;
  let maxMistakes = 3;
  let hintsLeft = 3;
  let timerInterval = null;
  let elapsedSeconds = 0;
  let history = [];         // for undo
  let difficulty = 'medium';
  let isGameOver = false;

  // DOM references
  const gridEl        = document.getElementById('sudoku-grid');
  const timerEl       = document.getElementById('timer-display');
  const mistakesEl    = document.getElementById('mistakes-display');
  const difficultyEl  = document.getElementById('difficulty-display');
  const notesBtnEl    = document.getElementById('notes-btn');
  const modalEl       = document.getElementById('game-over-modal');
  const modalTitleEl  = document.getElementById('modal-title');
  const modalMsgEl    = document.getElementById('modal-message');
  const numpadBtns    = document.querySelectorAll('.numpad-btn');

  // ── Initialise ──────────────────────────────────────────
  function init() {
    buildGrid();
    newGame(difficulty);
    attachListeners();
  }

  // ── Build the 81-cell grid ──────────────────────────────
  function buildGrid() {
    gridEl.innerHTML = '';
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const cell = document.createElement('div');
        cell.className = 'cell';
        cell.dataset.row = r;
        cell.dataset.col = c;
        cell.addEventListener('click', () => selectCell(r, c));
        gridEl.appendChild(cell);
      }
    }
  }

  // ── Start a new game ────────────────────────────────────
  function newGame(diff = difficulty) {
    difficulty = diff;
    difficultyEl.textContent = diff.toUpperCase();

    const { puzzle, solution: sol } = SudokuEngine.generatePuzzle(diff);
    board    = puzzle;
    solution = sol;
    givenCells = puzzle.map(row => row.map(v => v !== 0));
    notes    = Array.from({ length: 9 }, () => Array.from({ length: 9 }, () => new Set()));
    history  = [];
    mistakes  = 0;
    hintsLeft = 3;
    isGameOver = false;
    selectedCell = null;
    notesMode = false;
    notesBtnEl.classList.remove('active');
    document.getElementById('hint-btn').textContent;

    document.getElementById('hint-btn').querySelector('span').textContent = `Hint (${hintsLeft})`;
    updateMistakesDisplay();
    resetTimer();
    startTimer();
    renderAll();
    closeModal();
  }

  // ── Render ──────────────────────────────────────────────
  function renderAll() {
    const cells = gridEl.querySelectorAll('.cell');
    cells.forEach(cellEl => {
      const r = +cellEl.dataset.row;
      const c = +cellEl.dataset.col;
      renderCell(cellEl, r, c);
    });
    updateNumpadCompletion();
  }

  function renderCell(cellEl, r, c) {
    const val   = board[r][c];
    const given = givenCells[r][c];
    const note  = notes[r][c];
    const sel   = selectedCell;

    // Reset classes
    cellEl.className = 'cell';
    if (given) cellEl.classList.add('given');

    // Highlight logic
    if (sel) {
      const sr = sel.row, sc = sel.col;
      if (r === sr && c === sc) {
        cellEl.classList.add('selected');
      } else if (r === sr || c === sc ||
                 (Math.floor(r/3) === Math.floor(sr/3) && Math.floor(c/3) === Math.floor(sc/3))) {
        cellEl.classList.add('highlighted');
      }
      // Same value highlight
      const selVal = board[sr][sc];
      if (selVal && val && val === selVal && !(r === sr && c === sc)) {
        cellEl.classList.add('same-value');
      }
    }

    // Error class if value is wrong
    if (val && !given && val !== solution[r][c]) {
      cellEl.classList.add('error');
    }

    // Content
    if (val !== 0) {
      cellEl.textContent = val;
    } else if (note.size > 0) {
      cellEl.textContent = '';
      const grid = document.createElement('div');
      grid.className = 'notes-grid';
      for (let n = 1; n <= 9; n++) {
        const span = document.createElement('span');
        span.className = 'note-num';
        span.textContent = note.has(n) ? n : '';
        grid.appendChild(span);
      }
      cellEl.appendChild(grid);
    } else {
      cellEl.textContent = '';
    }
  }

  function updateNumpadCompletion() {
    numpadBtns.forEach(btn => {
      const n = +btn.dataset.value;
      let count = 0;
      for (let r = 0; r < 9; r++)
        for (let c = 0; c < 9; c++)
          if (board[r][c] === n) count++;
      btn.classList.toggle('completed', count === 9);
    });
  }

  // ── Cell Selection ──────────────────────────────────────
  function selectCell(r, c) {
    if (isGameOver) return;
    if (selectedCell && selectedCell.row === r && selectedCell.col === c) {
      selectedCell = null;
    } else {
      selectedCell = { row: r, col: c };
    }
    renderAll();
  }

  // ── Input a number ──────────────────────────────────────
  function inputNumber(num) {
    if (!selectedCell || isGameOver) return;
    const { row, col } = selectedCell;
    if (givenCells[row][col]) return; // can't change clues

    pushHistory();

    if (notesMode) {
      if (board[row][col] !== 0) return; // notes only on empty cells
      const note = notes[row][col];
      if (note.has(num)) note.delete(num);
      else               note.add(num);
      reRenderCell(row, col);
      return;
    }

    // Place the number
    const wasEmpty = board[row][col] === 0;
    board[row][col] = num;
    notes[row][col].clear(); // clear notes when placing

    if (num !== solution[row][col]) {
      mistakes++;
      updateMistakesDisplay();
      const cellEl = getCellEl(row, col);
      cellEl.classList.add('error');
      setTimeout(() => cellEl.classList.remove('error'), 600);
      if (mistakes >= maxMistakes) {
        triggerGameOver(false);
        return;
      }
    } else {
      animatePop(row, col);
      checkWin();
    }

    renderAll();
  }

  function eraseCell() {
    if (!selectedCell || isGameOver) return;
    const { row, col } = selectedCell;
    if (givenCells[row][col]) return;
    pushHistory();
    board[row][col] = 0;
    notes[row][col].clear();
    renderAll();
  }

  // ── Hint ────────────────────────────────────────────────
  function useHint() {
    if (isGameOver || hintsLeft <= 0) return;
    const hint = SudokuEngine.getHint(board, solution);
    if (!hint) return;
    hintsLeft--;
    document.getElementById('hint-btn').querySelector('span').textContent = `Hint (${hintsLeft})`;
    pushHistory();
    selectedCell = { row: hint.row, col: hint.col };
    board[hint.row][hint.col] = hint.value;
    notes[hint.row][hint.col].clear();
    animatePop(hint.row, hint.col);
    renderAll();
    checkWin();
  }

  // ── Undo ────────────────────────────────────────────────
  function pushHistory() {
    history.push({
      board:    board.map(r => [...r]),
      notes:    notes.map(r => r.map(s => new Set(s))),
      mistakes,
    });
    if (history.length > 100) history.shift();
  }

  function undo() {
    if (!history.length || isGameOver) return;
    const prev = history.pop();
    board     = prev.board;
    notes     = prev.notes;
    mistakes  = prev.mistakes;
    updateMistakesDisplay();
    renderAll();
  }

  // ── Timer ───────────────────────────────────────────────
  function startTimer() {
    elapsedSeconds = 0;
    timerEl.textContent = '00:00';
    clearInterval(timerInterval);
    timerInterval = setInterval(() => {
      elapsedSeconds++;
      const m = String(Math.floor(elapsedSeconds / 60)).padStart(2, '0');
      const s = String(elapsedSeconds % 60).padStart(2, '0');
      timerEl.textContent = `${m}:${s}`;
    }, 1000);
  }

  function resetTimer() {
    clearInterval(timerInterval);
    elapsedSeconds = 0;
    timerEl.textContent = '00:00';
  }

  // ── Win/Lose ─────────────────────────────────────────────
  function checkWin() {
    for (let r = 0; r < 9; r++)
      for (let c = 0; c < 9; c++)
        if (board[r][c] !== solution[r][c]) return;
    triggerGameOver(true);
  }

  function triggerGameOver(won) {
    isGameOver = true;
    clearInterval(timerInterval);
    const m = String(Math.floor(elapsedSeconds / 60)).padStart(2, '0');
    const s = String(elapsedSeconds % 60).padStart(2, '0');
    if (won) {
      modalTitleEl.textContent = '🎉 Solved!';
      modalMsgEl.textContent   = `You completed the ${difficulty} puzzle in ${m}:${s} with ${mistakes} mistake${mistakes !== 1 ? 's' : ''}.`;
    } else {
      modalTitleEl.textContent = 'Game Over';
      modalMsgEl.textContent   = `You made ${maxMistakes} mistakes. Better luck next time!`;
    }
    setTimeout(() => modalEl.classList.remove('hidden'), won ? 800 : 300);
  }

  function closeModal() {
    modalEl.classList.add('hidden');
  }

  // ── Helper Rendering ────────────────────────────────────
  function getCellEl(r, c) {
    return gridEl.querySelector(`.cell[data-row="${r}"][data-col="${c}"]`);
  }

  function reRenderCell(r, c) {
    renderCell(getCellEl(r, c), r, c);
  }

  function animatePop(r, c) {
    const el = getCellEl(r, c);
    el.classList.remove('pop');
    void el.offsetWidth; // reflow
    el.classList.add('pop');
    setTimeout(() => el.classList.remove('pop'), 250);
  }

  function updateMistakesDisplay() {
    mistakesEl.textContent = `${mistakes}/${maxMistakes}`;
  }

  // ── Keyboard ─────────────────────────────────────────────
  function handleKeyboard(e) {
    if (isGameOver) return;
    if (e.key >= '1' && e.key <= '9') {
      inputNumber(+e.key);
    } else if (e.key === '0' || e.key === 'Backspace' || e.key === 'Delete') {
      eraseCell();
    } else if (e.key === 'n' || e.key === 'N') {
      toggleNotes();
    } else if (e.key === 'ArrowUp'    && selectedCell) moveSelection(-1,  0);
    else if   (e.key === 'ArrowDown'  && selectedCell) moveSelection( 1,  0);
    else if   (e.key === 'ArrowLeft'  && selectedCell) moveSelection( 0, -1);
    else if   (e.key === 'ArrowRight' && selectedCell) moveSelection( 0,  1);
    else if   ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); undo(); }
  }

  function moveSelection(dr, dc) {
    const r = Math.max(0, Math.min(8, selectedCell.row + dr));
    const c = Math.max(0, Math.min(8, selectedCell.col + dc));
    selectedCell = { row: r, col: c };
    renderAll();
  }

  function toggleNotes() {
    notesMode = !notesMode;
    notesBtnEl.classList.toggle('active', notesMode);
  }

  // ── Attach Event Listeners ───────────────────────────────
  function attachListeners() {
    document.addEventListener('keydown', handleKeyboard);

    // Number pad
    numpadBtns.forEach(btn => {
      btn.addEventListener('click', () => inputNumber(+btn.dataset.value));
    });

    // Action buttons
    document.getElementById('undo-btn').addEventListener('click', undo);
    document.getElementById('erase-btn').addEventListener('click', eraseCell);
    document.getElementById('notes-btn').addEventListener('click', toggleNotes);
    document.getElementById('hint-btn').addEventListener('click', useHint);

    // New game → show difficulty picker
    document.getElementById('new-game-btn').addEventListener('click', showDifficultyPicker);

    // Restart button in modal
    document.getElementById('restart-btn').addEventListener('click', () => {
      showDifficultyPicker();
    });
  }

  // ── Difficulty Picker ────────────────────────────────────
  function showDifficultyPicker() {
    const existing = document.getElementById('diff-picker-modal');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.id = 'diff-picker-modal';
    overlay.className = 'modal';
    overlay.innerHTML = `
      <div class="modal-content">
        <h2>New Game</h2>
        <p>Choose your difficulty level</p>
        <div class="difficulty-selector" style="margin-bottom:28px">
          <button class="diff-btn ${difficulty==='easy'?'active':''}" data-diff="easy">Easy</button>
          <button class="diff-btn ${difficulty==='medium'?'active':''}" data-diff="medium">Medium</button>
          <button class="diff-btn ${difficulty==='hard'?'active':''}" data-diff="hard">Hard</button>
          <button class="diff-btn ${difficulty==='expert'?'active':''}" data-diff="expert">Expert</button>
        </div>
        <button id="start-diff-btn" class="primary-btn">START</button>
      </div>
    `;

    let chosenDiff = difficulty;

    overlay.querySelectorAll('.diff-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        overlay.querySelectorAll('.diff-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        chosenDiff = btn.dataset.diff;
      });
    });

    overlay.querySelector('#start-diff-btn').addEventListener('click', () => {
      overlay.remove();
      closeModal();
      newGame(chosenDiff);
    });

    overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });
    document.body.appendChild(overlay);
  }

  return { init };
})();


// ── Bootstrap ───────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => Game.init());
