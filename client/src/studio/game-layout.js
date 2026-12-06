import { measureForPdf, wrapSentence } from './sentence-layout.js';

export const GAME_BODY_WIDTH = 524;
const QUIET = '#55515b';
const RULE = '#928c98';
const CELL = '#423f49';
const LIGHT = '#efedf1';

function crosswordBankLines(entries) {
  const words = entries.map(({ word }) => word)
    .sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line ? line + ' · ' + word : word;
    if (line && measureForPdf(next, 13) > GAME_BODY_WIDTH) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  lines.push(line);
  return lines;
}

export function measureCrossword(game, answerKey = false) {
  const groups = [];
  let clueHeight = 0;
  for (const direction of ['across', 'down']) {
    const entries = game.entries.filter((entry) => entry.direction === direction);
    if (!entries.length) continue;
    const clues = entries.map((entry) => ({
      number: entry.number,
      lines: wrapSentence(answerKey ? entry.word : entry.clue, (line) => measureForPdf(line, 12) <= GAME_BODY_WIDTH - 28),
    }));
    groups.push({ direction, clues });
    clueHeight += 21 + clues.reduce((height, clue) => height + 14 * clue.lines.length + 5, 0);
  }

  const bankLines = answerKey ? [] : crosswordBankLines(game.entries);
  const bankHeight = bankLines.length ? 33 + (bankLines.length - 1) * 16 + 12 : 0;
  const size = Math.min(34, GAME_BODY_WIDTH / game.width, Math.min(246, 491 - clueHeight - bankHeight) / game.height);
  return { groups, size, bankLines, bankHeight };
}

export function layoutGame(game, answerKey) {
  const marks = [];

  function text(value, x, y, size, { width = GAME_BODY_WIDTH - x, bold = false, center = false, color } = {}) {
    const font = Math.min(size, size * width / Math.max(1, measureForPdf(value, size) * (bold ? 1.06 : 1)));
    marks.push({ type: 'text', value, x, y, size: font, width, bold, center, color });
  }

  function box(x, y, width, height, { stroke = CELL, fill } = {}) {
    marks.push({ type: 'box', x, y, width, height, stroke, fill });
  }

  function rule(x, y, width, color = RULE) {
    marks.push({ type: 'rule', x, y, width, color });
  }

  function heading(value, y) {
    text(value, 0, y, 15, { bold: true });
  }

  function bingo() {
    for (const [index, card] of game.cards.entries()) {
      const y = index * 226;
      const size = Math.sqrt(card.cells.length);
      const width = 444 / size;
      const height = 54;
      const prefix = game.setCount > 1 ? 'Set ' + game.set + ' · ' : '';
      text(prefix + 'Card ' + card.number, 40, y + 21, 16, { bold: true });
      for (const [cell, word] of card.cells.entries()) {
        const x = 40 + (cell % size) * width;
        const top = y + 34 + Math.floor(cell / size) * height;
        box(x, top, width, height, word ? {} : { fill: LIGHT });
        text(word || 'FREE SPACE', x + 6, top + 33, word ? 16 : 13, { width: width - 12, bold: true, center: true });
      }
    }
    return 425;
  }

  function caller() {
    heading(game.setCount > 1 ? 'Caller sheet · Set ' + game.set : 'Caller sheet', 18);
    for (const [index, word] of game.words.entries()) {
      const y = 42 + index * 42;
      box(0, y, 19, 19);
      text(word, 31, y + 15, 17, { bold: true });
      rule(0, y + 30, GAME_BODY_WIDTH, '#c6c1cb');
    }
    return 52 + game.words.length * 42;
  }

  function roll() {
    const tasks = [
      ['Say it, cover it, spell it.', 'Write the word from memory.'],
      ['Write it twice.', 'Check that the two spellings match.'],
      ['Find the vowels.', 'Write the word. Circle a, e, i, o, and u.'],
      ['First and last.', 'Write the word. Underline its first and last letters.'],
      ['Split it up.', 'Write the word. Mark where you hear each syllable.'],
      ['Use it.', 'Write a sentence with the word.'],
    ];
    heading('Your die roll decides the task', 15);
    for (const [index, [name, note]] of tasks.entries()) {
      const x = (index % 2) * 263;
      const y = 25 + Math.floor(index / 2) * 42;
      box(x, y, 252, 36, { stroke: RULE });
      text(String(index + 1), x + 7, y + 17, 12, { width: 18, bold: true, center: true });
      text(name, x + 31, y + 14, 11, { width: 214, bold: true });
      text(note, x + 31, y + 28, 10, { width: 214, color: QUIET });
    }

    const rowsTop = 154;
    const rowHeight = 44;
    const rollBoxWidth = 29;
    const rollBoxX = GAME_BODY_WIDTH - rollBoxWidth;
    for (const [index, word] of game.words.entries()) {
      const rowTop = rowsTop + index * rowHeight;
      text(word, 0, rowTop + 18, 13, { width: 345, bold: true });
      text('Roll', rollBoxX - 30, rowTop + 18, 11, { color: QUIET });
      box(rollBoxX, rowTop + 6, rollBoxWidth, 16, { stroke: RULE });
      rule(0, rowTop + 28, GAME_BODY_WIDTH);
      rule(0, rowTop + rowHeight, GAME_BODY_WIDTH);
    }
    return rowsTop + game.words.length * rowHeight + 12;
  }

  function secret() {
    let y = 16;
    if (!answerKey) {
      heading('Code key', y);
      const step = GAME_BODY_WIDTH / 11;
      for (const [index, letter] of game.key.entries()) {
        const x = (index % 11) * step;
        const top = y + 8 + Math.floor(index / 11) * 27;
        box(x, top, step, 27, { stroke: RULE });
        text((index + 1) + ' = ' + letter, x + 2, top + 17, 11, { width: step - 4, center: true, bold: true });
      }
      y += Math.ceil(game.key.length / 11) * 27 + 28;
    }
    heading(answerKey ? 'Decoded words' : 'Decode the spelling words', y);
    y += 20;
    for (const item of game.list) {
      text(item.number + '.', 0, y, 12, { color: QUIET });
      text(answerKey ? item.word : item.code, 25, y, 13, { bold: answerKey });
      if (!answerKey) rule(25, y + 14, GAME_BODY_WIDTH - 25);
      y += answerKey ? 23 : 33;
    }
    heading('Secret message', y + 5);
    text(answerKey ? game.message : game.messageCode, 0, y + 27, 16, { bold: true });
    if (!answerKey) rule(0, y + 51, GAME_BODY_WIDTH);
    return y + (answerKey ? 38 : 54);
  }

  function crossword() {
    const { groups, size, bankLines, bankHeight } = measureCrossword(game, answerKey);
    if (bankLines.length) {
      heading('Word bank', 15);
      bankLines.forEach((line, index) => text(line, 0, 33 + index * 16, 13));
    }
    const left = (GAME_BODY_WIDTH - game.width * size) / 2;
    for (const cell of game.cells) {
      const x = left + cell.col * size;
      const y = bankHeight + 2 + cell.row * size;
      const numberSize = Math.min(9, size * 0.34);
      box(x, y, size, size);
      if (cell.number) text(String(cell.number), x + 1.5, y + numberSize, numberSize, { width: size - 2 });
      if (answerKey || !/\p{L}/u.test(cell.letter)) {
        text(cell.letter, x + 1, y + size * 0.77, size * 0.48, { width: size - 2, center: true, bold: true });
      }
    }
    let y = bankHeight + game.height * size + 22;
    for (const { direction, clues } of groups) {
      heading(direction === 'across' ? 'Across' : 'Down', y);
      y += 19;
      for (const { number, lines } of clues) {
        text(number + '.', 0, y, 12, { width: 24, bold: true });
        for (const line of lines) {
          text(line, 27, y, 12);
          y += 14;
        }
        y += 5;
      }
      y += 2;
    }
    return y;
  }

  const render = { bingo, bingoCaller: caller, rollSpell: roll, secretMessage: secret, crossword };
  return { marks, height: render[game.type]() };
}
