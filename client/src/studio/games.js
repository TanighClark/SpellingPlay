import { measureCrossword } from './game-layout.js';

export const GAME_ACTIVITIES = [
  { id: 'bingo', name: 'Spelling Bingo', detail: 'Print cards and caller sheet', icon: 'B', color: 'mint', random: true },
  { id: 'rollSpell', name: 'Roll & Spell', detail: 'Roll a die and write', icon: '⚄', color: 'yellow' },
  { id: 'secretMessage', name: 'Secret Message', detail: 'Decode words and a message', icon: '#', color: 'peach', key: true, random: true },
  { id: 'crossword', name: 'Crossword', detail: 'Solve clues in a letter grid', icon: '⊞', color: 'blue', key: true, sentenceClues: true },
];

const MESSAGES = ['KEEP GOING', 'NICE WORK', 'WORD POWER', 'YOU DID IT'];
const CROSSWORD_WIDTH = 22;
const CROSSWORD_HEIGHT = 15;

function lowercaseCharacters(value) {
  return value.toLowerCase().normalize('NFC').match(/\p{L}\p{M}*|./gu) ?? [];
}

function bingoPages(words, random, shuffled, page) {
  if (words.length < 4) return { pages: [], problem: 'Add at least 4 different spelling words to make Bingo cards.' };

  const setCount = Math.ceil(words.length / 8);
  const pages = [];
  const callers = [];
  let offset = 0;
  for (let set = 1; set <= setCount; set += 1) {
    const size = Math.ceil((words.length - offset) / (setCount - set + 1));
    const group = words.slice(offset, offset + size);
    offset += size;
    const center = size === 8;
    const cards = [];
    const seen = new Set();
    const base = shuffled(group, random);
    const squares = center ? 8 : 4;
    for (let number = 1; number <= 4; number += 1) {
      const start = number - 1;
      const order = [...base.slice(start), ...base.slice(0, start)];
      let card = shuffled(order.slice(0, squares), random);
      if (seen.has(card.join('|'))) {
        // Four rotations of the same distinct words guarantee a spare card.
        card = base.map((_, turn) => [...base.slice(turn), ...base.slice(0, turn)])
          .find((rotation) => !seen.has(rotation.join('|')));
      }
      seen.add(card.join('|'));
      if (center) card.splice(4, 0, '');
      cards.push({ number, cells: card });
    }
    for (let first = 0; first < cards.length; first += 2) {
      pages.push(page({
        directions: (center ? 'Mark the free space first. ' : '') + 'Mark each word as the caller reads it. Get a full row, column, or diagonal to win.',
        game: { type: 'bingo', set, setCount, cards: cards.slice(first, first + 2) },
      }));
    }
    callers.push(page({
      reference: true,
      directions: 'Give each player a card from this set. Read the words one at a time and check them off as you call them.',
      game: { type: 'bingoCaller', set, setCount, words: shuffled(group, random) },
    }));
  }
  return { pages: [...pages, ...callers] };
}

function secretPages(words, random, shuffled, page, answerKey) {
  const pages = [];
  const answers = [];
  let offset = 0;
  while (offset < words.length) {
    const message = MESSAGES[Math.floor(random() * MESSAGES.length)];
    const symbols = new Set(message.replaceAll(' ', '').toLowerCase());
    const start = offset;
    while (offset < words.length && offset - start < 8) {
      const letters = lowercaseCharacters(words[offset]).filter((letter) => /\p{L}/u.test(letter));
      if (new Set([...symbols, ...letters]).size > 44) break;
      for (const letter of letters) symbols.add(letter);
      offset += 1;
    }
    const key = shuffled([...symbols], random);
    const codes = new Map(key.map((letter, index) => [letter, index + 1]));
    const encode = (value) => lowercaseCharacters(value).map((letter) => codes.get(letter) ?? (letter === ' ' ? '/' : letter)).join(' ');
    const list = words.slice(start, offset).map((word, index) => ({ number: start + index + 1, word, code: encode(word) }));
    const game = { type: 'secretMessage', key, list, message, messageCode: encode(message) };
    pages.push(page({
      directions: 'Use the code key to turn each number into a letter. A slash separates words in the secret message.',
      game,
    }));
    if (answerKey) answers.push(page({ game }, true));
  }
  return { pages: [...pages, ...answers] };
}

function makeCrossword(words, start = 0) {
  const cells = new Map();
  const entries = [];
  const directions = { across: [0, 1], down: [1, 0] };
  const at = (row, col) => cells.get([row, col].join(','));
  const sorted = words.map((word) => ({ word, letters: lowercaseCharacters(word) }))
    .sort((a, b) => b.letters.length - a.letters.length);

  function fit(letters, row, col, direction) {
    const [dr, dc] = directions[direction];
    if (row < 0 || col < 0 || row + dr * (letters.length - 1) >= CROSSWORD_HEIGHT ||
      col + dc * (letters.length - 1) >= CROSSWORD_WIDTH) return 0;
    if (at(row - dr, col - dc) || at(row + dr * letters.length, col + dc * letters.length)) return 0;
    let crosses = 0;
    for (const [index, letter] of letters.entries()) {
      const r = row + dr * index;
      const c = col + dc * index;
      const cell = at(r, c);
      if (cell) {
        if (cell.letter !== letter || cell[direction] || !/\p{L}/u.test(letter)) return 0;
        crosses += 1;
      } else if (at(r + dc, c + dr) || at(r - dc, c - dr)) {
        return 0;
      }
    }
    return crosses;
  }

  function add(entry, row, col, direction) {
    const [dr, dc] = directions[direction];
    entry.letters.forEach((letter, index) => {
      const r = row + dr * index;
      const c = col + dc * index;
      const cell = at(r, c) ?? { row: r, col: c, letter };
      cell[direction] = true;
      cells.set([r, c].join(','), cell);
    });
    entries.push({ word: entry.word, row, col, direction });
  }

  const first = sorted.splice(start, 1)[0];
  add(first, 4, Math.floor((CROSSWORD_WIDTH - first.letters.length) / 2), 'across');
  const unplaced = sorted;
  // Revisit words after each placement. A word that cannot cross yet may fit later.
  let index = 0;
  while (index < unplaced.length) {
    const entry = unplaced[index];
    let best;
    for (const cell of entry.letters.length === 1 ? [] : cells.values()) {
      entry.letters.forEach((letter, position) => {
        if (letter !== cell.letter) return;
        const direction = cell.across ? 'down' : 'across';
        const [dr, dc] = directions[direction];
        const row = cell.row - dr * position;
        const col = cell.col - dc * position;
        const crosses = fit(entry.letters, row, col, direction);
        if (crosses && (!best || crosses > best.crosses || (crosses === best.crosses && row < best.row))) {
          best = { row, col, direction, crosses };
        }
      });
    }
    if (best) {
      add(entry, best.row, best.col, best.direction);
      unplaced.splice(index, 1);
      index = 0;
    } else {
      index += 1;
    }
  }

  const minRow = Math.min(...Array.from(cells.values(), ({ row }) => row));
  const minCol = Math.min(...Array.from(cells.values(), ({ col }) => col));
  const maxCol = Math.max(...Array.from(cells.values(), ({ col }) => col));
  const height = Math.max(...Array.from(cells.values(), ({ row }) => row)) + 1;
  const starts = [...cells.values()].filter((cell) => entries.some(({ row, col }) => cell.row === row && cell.col === col))
    .sort((a, b) => a.row - b.row || a.col - b.col);
  starts.forEach((cell, number) => { cell.number = number + 1; });
  for (const entry of entries) entry.number = at(entry.row, entry.col).number;
  entries.sort((a, b) => a.number - b.number);
  return {
    cells: [...cells.values()].map((cell) => ({ ...cell, row: cell.row - minRow, col: cell.col - minCol })),
    width: maxCol - minCol + 1,
    height: height - minRow,
    entries,
    unplaced: unplaced.map(({ word }) => word),
  };
}

function crosswordPages(words, crosswordClues, page, answerKey) {
  const pages = [];
  const answers = [];
  function crosswordGame(candidate) {
    let puzzle = makeCrossword(candidate);
    // Try another starting word when the first grid could not cross every answer.
    for (let start = 1; puzzle.unplaced.length && start < candidate.length; start += 1) {
      const alternative = makeCrossword(candidate, start);
      if (alternative.unplaced.length < puzzle.unplaced.length) puzzle = alternative;
    }
    // Words with no compatible crossings still appear, in separate rows.
    for (const [index, word] of puzzle.unplaced.entries()) {
      const row = puzzle.height + index * 2 + 1;
      const number = puzzle.entries.at(-1).number + 1;
      puzzle.entries.push({ word, number, direction: 'across' });
      const letters = lowercaseCharacters(word);
      puzzle.cells.push(...letters.map((letter, col) => ({ row, col, letter, number: col === 0 ? number : undefined })));
      puzzle.width = Math.max(puzzle.width, letters.length);
    }
    return {
      type: 'crossword',
      cells: puzzle.cells,
      height: puzzle.height + puzzle.unplaced.length * 2,
      width: puzzle.width,
      entries: puzzle.entries.map(({ word, number, direction }) => ({
        word, number, direction, clue: crosswordClues.get(word) || 'Add a sentence clue for this word.',
      })),
    };
  }

  let offset = 0;
  while (offset < words.length) {
    let count = Math.min(8, words.length - offset);
    let game = crosswordGame(words.slice(offset, offset + count));
    // Shrink the word group when the clues leave too little room to write in the boxes.
    while (count > 1 && measureCrossword(game).size < 16) {
      count -= 1;
      game = crosswordGame(words.slice(offset, offset + count));
    }
    offset += count;
    pages.push(page({ directions: 'Use the word bank and numbered clues to fill the grid. Leave any printed hyphens and apostrophes in place.', game }));
    if (answerKey) answers.push(page({ game }, true));
  }
  return { pages: [...pages, ...answers] };
}

export function createGame({ activity, words, random, shuffled, groups, page, answerKey, crosswordClues }) {
  if (activity === 'bingo') return bingoPages(words, random, shuffled, page);
  if (activity === 'secretMessage') return secretPages(words, random, shuffled, page, answerKey);
  if (activity === 'crossword') return crosswordPages(words, crosswordClues, page, answerKey);
  return {
    pages: groups(words, 8).map((items) => page({
      directions: 'Roll a die for each word. Do the matching task and write your work on the lines.',
      game: { type: 'rollSpell', words: items },
    })),
  };
}
