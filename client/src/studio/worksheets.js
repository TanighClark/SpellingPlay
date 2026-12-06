import { paginateSentences } from './sentence-layout.js';
import { GAME_ACTIVITIES, createGame } from './games.js';

export const LIMIT = 40;
export const WORD_LIMIT = 22;
export const CLUE_LIMIT = 150;
export const EXAMPLE_TITLE = 'Around the pond';
export const EXAMPLE_WORDS = ['frog', 'pond', 'splash', 'green', 'reed', 'jump', 'lily', 'swim'];
const EXAMPLE_SENTENCES = [
  'A frog hopped onto the wet rock.', 'We saw ducks swimming in the pond.',
  'The pebble made a tiny splash.', 'The leaves turned green in spring.',
  'A tall reed grew beside the water.', 'Can you jump over the puddle?',
  'A white lily floated on the water.', 'Fish use their tails to swim.',
];
const builtInClues = new Map(EXAMPLE_WORDS.map((word, i) => [word, EXAMPLE_SENTENCES[i]]));
builtInClues.set('the', 'I saw the moon rise.');

export function builtInSentenceClue(word) {
  return builtInClues.get(word.toLowerCase());
}

export const ACTIVITIES = [
  { id: 'wordsearch', name: 'Word search', detail: 'Find words in a grid', icon: '▦', color: 'mint', directions: 'Find and circle each word in the grid. Look across, down, and diagonally.', key: true, random: true },
  { id: 'scrambleWords', name: 'Word scramble', detail: 'Put letters back in order', icon: '⇄', color: 'lilac', directions: 'Unscramble the letters to make a spelling word. Write it on the line.', key: true, random: true },
  { id: 'fillingInLetters', name: 'Missing letters', detail: 'Fill in the letters', icon: 'A_', color: 'peach', directions: 'Write the missing letters to complete each spelling word.', key: true, random: true },
  { id: 'fillblank', name: 'Fill in the blank', detail: 'Complete each sentence', sentenceClues: true, icon: '…', color: 'yellow', directions: 'Use the word bank to complete each sentence.', key: true },
  { id: 'writeSentence', name: 'Write a sentence', detail: 'Use each word in context', icon: '✎', color: 'pink', directions: 'Write a sentence using each spelling word.' },
  { id: 'writingFourTimes', name: 'Write it four times', detail: 'Practice writing each word', icon: '4×', color: 'blue', directions: 'Write each spelling word four times.' },
  { id: 'spellingTest', name: 'Spelling test', detail: 'Listen and spell', icon: '✓', color: 'mint', directions: 'Listen to each word as it is read aloud. Write it on the matching line.', key: true },
  { id: 'alphabeticalOrder', name: 'Alphabetical order', detail: 'Sort words from A to Z', icon: 'Az', color: 'lilac', directions: 'Write the words in alphabetical order, starting with the word that comes first.', key: true },
  ...GAME_ACTIVITIES,
];

export function parseWords(text) {
  const words = [];
  const seen = new Set();
  for (const raw of text.normalize('NFC').trim().split(/[\s,;]+/u).filter(Boolean)) {
    const word = raw.replaceAll('’', "'");
    const normalized = word.toLowerCase();
    if (seen.has(normalized)) continue;
    if (!/^\p{L}+(?:['-]\p{L}+)*$/u.test(word)) return { words, error: `“${word}” contains a character this worksheet can’t use. Enter words with letters, apostrophes, or hyphens.` };
    if (Array.from(word).length > WORD_LIMIT) return { words, error: `“${word}” is longer than ${WORD_LIMIT} characters.` };
    if (words.length === LIMIT) return { words, error: `A list can contain up to ${LIMIT} unique words.` };
    seen.add(normalized);
    words.push(word);
  }
  return { words, error: '' };
}

function randomFrom(words, seed) {
  let state = seed >>> 0;
  for (const char of words.join('|')) state = Math.imul(state ^ char.codePointAt(0), 16777619);
  return () => {
    state = (state + 0x6D2B79F5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(items, random) {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const target = Math.floor(random() * (index + 1));
    [copy[index], copy[target]] = [copy[target], copy[index]];
  }
  return copy;
}

function remixWord(word, random, hide) {
  const chars = Array.from(word);
  const positions = chars.map((char, index) => /\p{L}/u.test(char) ? index : -1).filter((index) => index >= 0);
  if (hide) {
    const missing = shuffle(positions, random).slice(0, Math.max(1, Math.min(3, Math.floor(positions.length / 2))));
    for (const index of missing) chars[index] = '_';
    return chars.join(' ');
  }
  const letters = positions.map((index) => chars[index]);
  const shuffled = shuffle(letters, random);
  if (shuffled.every((char, index) => char.toLowerCase() === letters[index].toLowerCase())) {
    const different = shuffled.findIndex((char) => char.toLowerCase() !== shuffled[0].toLowerCase());
    if (different > 0) [shuffled[0], shuffled[different]] = [shuffled[different], shuffled[0]];
  }
  positions.forEach((index, i) => { chars[index] = shuffled[i]; });
  return chars.join('');
}

function makeSearch(words, random) {
  const entries = words.map((word) => Array.from(word.toUpperCase().replace(/['-]/g, ''))).sort((a, b) => b.length - a.length);
  const size = Math.max(10, entries[0].length + 1, words.length);
  const blank = () => Array.from({ length: size }, () => Array(size).fill(''));
  let grid = blank();
  let marked = new Set();

  for (const letters of entries) {
    const choices = [];
    for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
      for (let row = 0; row < size; row += 1) {
        for (let col = 0; col < size; col += 1) {
          const lastRow = row + dr * (letters.length - 1);
          const lastCol = col + dc * (letters.length - 1);
          if (lastRow >= size || lastCol < 0 || lastCol >= size) continue;
          const path = letters.map((_, i) => [row + dr * i, col + dc * i]);
          if (path.every(([r, c], i) => !grid[r][c] || grid[r][c] === letters[i])) choices.push(path);
        }
      }
    }
    if (!choices.length) {
      grid = blank();
      marked = new Set();
      const rows = shuffle(Array.from({ length: size }, (_, index) => index), random);
      entries.forEach((entry, i) => {
        const start = Math.floor(random() * (size - entry.length + 1));
        entry.forEach((char, j) => {
          grid[rows[i]][start + j] = char;
          marked.add(`${rows[i]},${start + j}`);
        });
      });
      break;
    }
    choices[Math.floor(random() * choices.length)].forEach(([r, c], i) => {
      grid[r][c] = letters[i];
      marked.add(`${r},${c}`);
    });
  }
  const alphabet = Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
  return { marked, grid: grid.map((row) => row.map((char) => char || alphabet[Math.floor(random() * alphabet.length)])) };
}

function groups(items, size) {
  const result = [];
  for (let i = 0; i < items.length; i += size) result.push(items.slice(i, i + size));
  return result;
}

export function blankSentence(sentence, word) {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`(?<![\\p{L}'-])${escaped}(?![\\p{L}'-])`, 'giu');
  const normalized = sentence.normalize('NFC').replaceAll('’', "'").trim();
  if ([...normalized.matchAll(pattern)].length !== 1) return '';
  return normalized.replace(pattern, '__________');
}

export function createWorksheet({ words, title, activity, seed = 0, clues = new Map(), answerKey = false }) {
  const settings = ACTIVITIES.find(({ id }) => id === activity);
  const random = randomFrom(words, seed);
  const pages = [];
  const answers = [];
  const page = (body, key = false) => ({ title, activity: settings.name, directions: key ? '' : settings.directions, key, ...body });

  if (GAME_ACTIVITIES.includes(settings)) {
    const crosswordClues = new Map();
    if (activity === 'crossword') {
      for (const word of words) {
        const sentence = clues.get(word.toLowerCase()) ?? builtInSentenceClue(word) ?? '';
        crosswordClues.set(word, blankSentence(sentence, word));
      }
    }
    const missingClues = [...crosswordClues].filter(([, clue]) => !clue).map(([word]) => word);
    return { missingClues, ...createGame({ activity, words, random, shuffled: shuffle, groups, page, answerKey, crosswordClues }) };
  }

  if (activity === 'wordsearch') {
    for (const bank of groups(words, 12)) {
      const { grid, marked } = makeSearch(bank, random);
      const directions = bank.some((word) => /['-]/.test(word))
        ? `${settings.directions} Skip apostrophes and hyphens.`
        : settings.directions;
      pages.push(page({ bank, grid, directions }));
      answers.push(page({ bank, grid, marked }, true));
    }
    return { pages: answerKey ? [...pages, ...answers] : pages, missingClues: [] };
  }

  const sorted = [...words].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
  const missingClues = [];
  const rows = words.map((word, index) => {
    const row = { number: index + 1, text: '', answer: word, lines: 1 };
    switch (activity) {
      case 'scrambleWords': return { ...row, text: remixWord(word, random, false) };
      case 'fillingInLetters': return { ...row, text: remixWord(word, random, true) };
      case 'writeSentence': return { ...row, text: word, lines: 2 };
      case 'writingFourTimes': return { ...row, text: word, lines: 4 };
      case 'alphabeticalOrder': return { ...row, answer: sorted[index] };
      case 'fillblank': {
        const name = word.toLowerCase();
        const clue = blankSentence(clues.get(name) ?? builtInSentenceClue(word) ?? '', word);
        if (!clue) missingClues.push(word);
        return { ...row, text: clue || 'Add a sentence for this word.', lines: 0 };
      }
      default: return row;
    }
  });
  if (activity === 'fillblank') {
    for (const section of paginateSentences(rows, shuffle(words, random), settings.directions)) pages.push(page(section));
  } else {
    const perPage = { writeSentence: 7, writingFourTimes: 10, alphabeticalOrder: 12 }[activity] ?? 15;
    const bank = activity === 'alphabeticalOrder' ? shuffle(words, random) : [];
    for (const section of groups(rows, perPage)) pages.push(page({ rows: section, bank }));
  }
  if (answerKey && settings.key) {
    for (const section of groups(rows, 22)) {
      answers.push(page({ rows: section.map((row) => ({ number: row.number, text: row.answer, lines: 0 })) }, true));
    }
  }
  return { pages: [...pages, ...answers], missingClues };
}
