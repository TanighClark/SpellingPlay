import { ACTIVITIES, CLUE_LIMIT, EXAMPLE_TITLE, EXAMPLE_WORDS, LIMIT, blankSentence, builtInSentenceClue, createWorksheet, parseWords } from './worksheets.js';
import { downloadPdf } from './pdf.js';

const byId = (id) => document.getElementById(id);
const wordInput = byId('word-list');
const titleInput = byId('list-title');
const settings = byId('activity-settings');
const activityOptions = byId('activity-options');
const answerInput = byId('answer-key');
const downloadButton = byId('download');
const printButton = byId('print');
const exportStatus = byId('export-status');
const sentencePath = document.querySelector('meta[name="sentence-clues-endpoint"]')?.content;
const sentenceEndpoint = sentencePath && new URLSearchParams(location.search).get('clue-prompt') === 'context'
  ? `${sentencePath}?prompt=context`
  : sentencePath;
const storageKey = 'spell-and-play.builder.v2';
const clues = new Map();
let activity = ACTIVITIES[0].id;
let seed = 0;
let busy = false;
let current;
let readerIndex = -1;
let readerSource = '';
let clueRequest;
let clueEditor;
let attemptedClueList;
let clueMessage = '';

function element(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== undefined) node.textContent = value;
  return node;
}

try {
  const saved = JSON.parse(sessionStorage.getItem(storageKey) || '{}');
  wordInput.value = typeof saved.words === 'string' ? saved.words.slice(0, 1500) : '';
  titleInput.value = typeof saved.title === 'string' ? saved.title.slice(0, 60) : '';
  if (ACTIVITIES.some(({ id }) => id === saved.activity)) activity = saved.activity;
  answerInput.checked = saved.answerKey === true;
  if (Number.isSafeInteger(saved.seed)) seed = saved.seed;
  if (typeof saved.attemptedClueList === 'string') attemptedClueList = saved.attemptedClueList;
  if (Array.isArray(saved.clues)) {
    for (const pair of saved.clues.slice(0, LIMIT)) {
      if (Array.isArray(pair) && typeof pair[0] === 'string' && typeof pair[1] === 'string') clues.set(pair[0], pair[1].slice(0, CLUE_LIMIT));
    }
  }
} catch {
  // The builder also works with session storage disabled.
}
if (location.pathname.endsWith('/activities') || location.pathname.endsWith('/preview')) {
  requestAnimationFrame(() => byId(location.pathname.endsWith('/preview') ? 'preview' : 'builder').scrollIntoView());
}

for (const entry of ACTIVITIES) {
  const label = element('label', 'choice');
  const radio = element('input', 'sr-only');
  radio.type = 'radio';
  radio.name = 'activity';
  radio.value = entry.id;
  radio.checked = entry.id === activity;
  const icon = element('span', `choice-icon ${entry.color}`, entry.icon);
  icon.setAttribute('aria-hidden', 'true');
  const copy = element('span');
  const detail = entry.id === 'fillblank' && sentenceEndpoint ? 'AI drafts editable clues' : entry.detail;
  copy.append(element('span', 'choice-title', entry.name), element('span', 'choice-detail', detail));
  label.append(radio, icon, copy);
  activityOptions.append(label);
}

function sheetNode(page, index, total) {
  const sheet = element('article', page.sentencePage ? 'sheet sheet-sentences' : 'sheet');
  sheet.setAttribute('aria-label', `${page.key ? 'Answer key' : page.activity}, page ${index + 1} of ${total}`);
  sheet.append(
    element('div', 'sheet-brand', page.key ? 'Spell & Play · Answer key' : 'Spell & Play'),
    element('h3', 'sheet-title', page.title),
    element('div', 'sheet-activity', page.activity),
  );
  if (!page.key) {
    const fields = element('div', 'sheet-fields');
    for (const name of ['Name', 'Date']) {
      const field = element('span', '', name);
      field.append(element('i'));
      fields.append(field);
    }
    sheet.append(fields, element('p', 'sheet-instructions', page.directions));
  }
  if (page.grid) {
    const grid = element('div', 'sheet-grid');
    grid.setAttribute('role', 'table');
    grid.setAttribute('aria-label', page.key ? 'Word search with answers marked' : 'Word search letter grid');
    grid.style.setProperty('--columns', page.grid.length);
    page.grid.forEach((row, r) => {
      const rowNode = element('div', 'grid-row');
      rowNode.setAttribute('role', 'row');
      row.forEach((char, c) => {
        const marked = page.marked?.has(`${r},${c}`);
        const cell = element('span', marked ? 'marked' : '', char);
        cell.setAttribute('role', 'cell');
        if (marked) cell.setAttribute('aria-label', `${char}, part of an answer`);
        rowNode.append(cell);
      });
      grid.append(rowNode);
    });
    sheet.append(grid);
  }
  if (page.bank?.length) {
    const bank = element('div', 'sheet-bank');
    const list = element('ul');
    list.setAttribute('role', 'list');
    list.append(...page.bank.map((word) => element('li', '', word)));
    bank.append(element('strong', '', 'Word bank'), list);
    sheet.append(bank);
  }
  if (page.rows?.length) {
    const list = element('ol', 'sheet-rows');
    list.start = page.rows[0].number;
    for (const row of page.rows) {
      const item = element('li');
      const content = element('div', row.lines === 2 ? 'row-content row-wide' : 'row-content');
      if (row.wrappedLines) {
        const sentence = element('span');
        row.wrappedLines.forEach((line, index) => {
          if (index) sentence.append(' ');
          sentence.append(element('span', 'sentence-line', line));
        });
        content.append(sentence);
      } else if (row.text) {
        content.append(element('span', '', row.text));
      }
      for (let i = 0; i < row.lines; i += 1) {
        const line = element('span', 'writing-line');
        line.setAttribute('aria-hidden', 'true');
        content.append(line);
      }
      if (!row.text) content.append(element('span', 'sr-only', 'Write your answer here'));
      item.append(content);
      list.append(item);
    }
    sheet.append(list);
  }
  const footer = element('div', 'page-foot');
  footer.append(element('span', '', 'Spell & Play'), element('span', '', `${index + 1} / ${total}`));
  sheet.append(footer);
  return sheet;
}

function wordsWithoutClues() {
  return current.error ? [] : current.missingClues.filter((word) => !clues.has(word.toLowerCase()));
}

async function generateSentenceClues() {
  const words = wordsWithoutClues();
  if (!clueEditor || !words.length || clueRequest || attemptedClueList === current.listKey) return;
  const request = { controller: new AbortController() };
  clueRequest = request;
  attemptedClueList = current.listKey;
  clueMessage = 'Generating sentences…';
  refresh();
  const timeout = window.setTimeout(() => request.controller.abort(), 24_000);
  let message = 'Couldn’t generate sentences. Open Edit sentence clues to write your own.';

  try {
    const response = await fetch(sentenceEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ words }),
      signal: request.controller.signal,
    });
    const data = await response.json().catch(() => null);
    if (clueRequest !== request) return;
    if (!data) {
      message = `The sentence service returned an unexpected response (${response.status}). You can write your own clues in the editor.`;
    } else if (data.error === 'not_configured') {
      message = 'Automatic sentence generation is unavailable. You can write your own clues in the editor.';
    } else if (data.error === 'generation_limit') {
      message = 'Sentence generation has reached its usage limit. You can write your own clues in the editor.';
    } else if (data.diagnostic) {
      const { stage, status, codes } = data.diagnostic;
      const reference = [stage, status, ...(Array.isArray(codes) ? codes : [])].filter(Boolean).join('-');
      message = `Couldn’t generate sentences (${reference}). Open Edit sentence clues to write your own.`;
    } else if (response.ok && Array.isArray(data.clues)) {
      const requested = new Map(words.map((word) => [word.toLowerCase(), word]));
      let added = 0;
      for (const entry of data.clues) {
        const name = typeof entry?.word === 'string' ? entry.word.toLowerCase() : '';
        const word = requested.get(name);
        const sentence = entry?.sentence;
        if (!word || clues.has(name) || typeof sentence !== 'string' || sentence.length > CLUE_LIMIT || !blankSentence(sentence, word)) continue;
        clues.set(name, sentence);
        const input = clueEditor?.inputs.get(name);
        if (input) input.value = sentence;
        added += 1;
      }
      if (added) {
        const remaining = words.some((word) => !clues.has(word.toLowerCase()));
        message = `${added} ${added === 1 ? 'clue added' : 'clues added'}. ${remaining ? 'Open Edit sentence clues to complete the rest.' : 'Open Edit sentence clues to make changes.'}`;
      } else {
        message = 'No usable clues came back. Open Edit sentence clues to write your own.';
      }
    }
  } catch {
    // Manual clues stay available if the request fails or times out.
  } finally {
    window.clearTimeout(timeout);
    if (clueRequest === request) {
      clueRequest = undefined;
      clueMessage = message;
      refresh();
    }
  }
}

function setupClues(words, key) {
  const details = element('details');
  details.open = settings.querySelector('details')?.open ?? !sentenceEndpoint;
  const summary = element('summary', '', 'Edit sentence clues');
  const note = element('p', 'settings-note', 'Write a sentence that uses each spelling word exactly once. The worksheet replaces the word with a blank.');
  const status = element('p', 'settings-note');
  status.id = 'clue-status';
  status.setAttribute('role', 'status');
  details.append(summary, note, status);
  const progress = element('p', 'settings-note');
  progress.setAttribute('role', 'status');
  const inputs = new Map();
  for (const word of words) {
    const name = word.toLowerCase();
    const label = element('label', 'clue-label', word);
    const input = element('input', 'clue-input');
    input.maxLength = CLUE_LIMIT;
    input.value = clues.get(name) ?? builtInSentenceClue(word) ?? '';
    input.placeholder = 'Enter a sentence';
    input.addEventListener('input', () => {
      if (input.value.trim()) clues.set(name, input.value);
      else clues.delete(name);
      if (!clueRequest) clueMessage = '';
      refresh();
    });
    inputs.set(name, input);
    label.append(input);
    details.append(label);
  }
  if (sentenceEndpoint) {
    clueEditor = { inputs, status: progress };
    settings.replaceChildren(progress, details);
  } else {
    settings.replaceChildren(details);
  }
  settings.dataset.key = key;
}

function setupReader(words, key) {
  const note = element('p', 'settings-note', 'Read the words aloud yourself or play them one at a time.');
  settings.replaceChildren(note);
  if ('speechSynthesis' in window && 'SpeechSynthesisUtterance' in window) {
    const actions = element('div', 'settings-actions');
    const next = element('button', 'button secondary', 'Read first word');
    const replay = element('button', 'button secondary', 'Repeat word');
    next.type = replay.type = 'button';
    replay.disabled = true;
    const progress = element('span', 'settings-note');
    progress.setAttribute('role', 'status');
    const speak = () => {
      speechSynthesis.cancel();
      const word = new SpeechSynthesisUtterance(words[readerIndex]);
      word.lang = 'en-US';
      word.rate = 0.8;
      word.onerror = (event) => {
        if (!['canceled', 'interrupted'].includes(event.error)) progress.textContent = 'Audio is unavailable in this browser.';
      };
      speechSynthesis.speak(word);
      progress.textContent = `Word ${readerIndex + 1} of ${words.length}`;
    };
    next.addEventListener('click', () => {
      readerIndex = (readerIndex + 1) % words.length;
      next.textContent = readerIndex === words.length - 1 ? 'Start over' : 'Read next word';
      replay.disabled = false;
      speak();
    });
    replay.addEventListener('click', speak);
    actions.append(next, replay, progress);
    settings.append(actions);
  }
  settings.dataset.key = key;
}

function showSettings(words, selected, missingClues, example) {
  const key = JSON.stringify([selected.id, words, example]);
  if (readerSource && readerSource !== key) {
    window.speechSynthesis?.cancel();
    readerSource = '';
    readerIndex = -1;
  }
  if (selected.id !== 'fillblank' || example) clueEditor = undefined;
  settings.hidden = !selected.random && selected.id !== 'spellingTest' && (selected.id !== 'fillblank' || example);
  if (settings.hidden) {
    settings.replaceChildren();
    settings.dataset.key = '';
    return;
  }
  if (selected.id === 'fillblank') {
    if (settings.dataset.key !== key) setupClues(words, key);
    if (clueEditor) {
      const hint = attemptedClueList === current.listKey
        ? 'Open Edit sentence clues to complete the remaining clues.'
        : 'Select the Fill in the blank tile to draft missing clues.';
      clueEditor.status.textContent = clueMessage || (wordsWithoutClues().length ? hint : '');
    }
    const status = byId('clue-status');
    status.textContent = missingClues.length
      ? `${missingClues.length} ${missingClues.length === 1 ? 'sentence needs' : 'sentences need'} a clue before exporting.`
      : 'All sentence clues are ready.';
  } else if (selected.id === 'spellingTest') {
    if (settings.dataset.key !== key) setupReader(words, key);
    readerSource = key;
  } else if (settings.dataset.key !== key) {
    const shuffle = element('button', 'text-button', 'Shuffle worksheet');
    shuffle.type = 'button';
    shuffle.addEventListener('click', () => { seed += 1; refresh(); });
    settings.replaceChildren(shuffle);
    settings.dataset.key = key;
  }
}

function refresh() {
  const { words, error } = parseWords(wordInput.value);
  const listKey = JSON.stringify(words.map((word) => word.toLowerCase()));
  if (current && current.listKey !== listKey) {
    clueRequest?.controller.abort();
    clueRequest = undefined;
    attemptedClueList = undefined;
    clueMessage = '';
  }
  const selected = ACTIVITIES.find(({ id }) => id === activity);
  const example = words.length === 0;
  const list = example ? EXAMPLE_WORDS : words;
  const title = titleInput.value.trim() || (example ? EXAMPLE_TITLE : 'My spelling words');
  const { pages, missingClues } = createWorksheet({ words: list, title, activity, seed, clues: example ? new Map() : clues, answerKey: answerInput.checked });
  current = { pages, title, error, missingClues, listKey };
  const problem = error || (missingClues.length ? 'Complete the sentence clues to print or download this worksheet.' : '');
  wordInput.setAttribute('aria-invalid', String(Boolean(error)));
  byId('word-error').textContent = error;
  byId('word-error').hidden = !error;
  byId('word-count').textContent = `${words.length} ${words.length === 1 ? 'word' : 'words'}`;
  byId('preview-label').textContent = example ? 'Example' : 'Live preview';
  byId('preview-meta').textContent = `US Letter · ${pages.length} ${pages.length === 1 ? 'page' : 'pages'}`;
  byId('paper-pages').replaceChildren(...pages.map((page, index) => sheetNode(page, index, pages.length)));
  answerInput.disabled = !selected.key;
  answerInput.closest('label').hidden = !selected.key;
  printButton.disabled = downloadButton.disabled = busy || Boolean(problem);
  exportStatus.textContent = busy ? 'Preparing PDF…' : problem;
  exportStatus.hidden = !exportStatus.textContent;
  showSettings(list, selected, missingClues, example);
  try {
    const applicable = new Set(words.map((word) => word.toLowerCase()));
    sessionStorage.setItem(storageKey, JSON.stringify({
      words: wordInput.value, title: titleInput.value, activity, answerKey: answerInput.checked, seed,
      attemptedClueList,
      clues: [...clues].filter(([key]) => applicable.has(key)),
    }));
  } catch {
    // The current worksheet stays available in memory.
  }
}

wordInput.addEventListener('input', refresh);
titleInput.addEventListener('input', refresh);
answerInput.addEventListener('change', refresh);
byId('back-to-top').addEventListener('click', () => window.scrollTo(0, 0));
activityOptions.addEventListener('change', (event) => {
  activity = event.target.value;
  byId('paper-stage').scrollTop = 0;
  refresh();
  if (activity === 'fillblank') generateSentenceClues();
});
activityOptions.addEventListener('click', (event) => {
  // A checked radio can be selected again without firing a change event.
  if (activity === 'fillblank' && event.target.matches('input[name="activity"]:checked') && event.target.value === activity) {
    generateSentenceClues();
  }
});
byId('sample').addEventListener('click', () => {
  if (wordInput.value.trim() && wordInput.value !== EXAMPLE_WORDS.join('\n')) {
    const example = parseWords(wordInput.value).words.map((word) => word.toLowerCase()).join('|');
    if (example !== EXAMPLE_WORDS.join('|') && !window.confirm('Replace the current word list with the example?')) return;
  }
  titleInput.value = EXAMPLE_TITLE;
  wordInput.value = EXAMPLE_WORDS.join('\n');
  refresh();
  wordInput.focus();
});
printButton.addEventListener('click', () => window.print());
downloadButton.addEventListener('click', async () => {
  const { pages, title } = current;
  busy = true;
  refresh();
  let message = '';
  try {
    await downloadPdf(pages, title);
    message = 'PDF download started.';
  } catch {
    message = 'The PDF could not be downloaded. Use Print to save a PDF from your browser.';
  } finally {
    busy = false;
    refresh();
    exportStatus.textContent = message;
    exportStatus.hidden = false;
  }
});

const dialog = byId('info');
const info = {
  help: `<p>Enter your spelling words, choose an activity, and check the preview. You can print the worksheet or download it as a US Letter PDF.</p>
    <details><summary>How do I make a new puzzle?</summary><p>Select Shuffle worksheet below Word search, Word scramble, or Missing letters. Your word list stays in place.</p></details>
    <details><summary>How do sentence clues work?</summary><p>In Fill in the blank, each clue uses its spelling word once. The activity replaces it with a blank and adds a word bank. Sample words have ready-made clues.${sentenceEndpoint ? ' Select the Fill in the blank tile to draft missing clues. Open Edit sentence clues to revise them or write your own.' : ' Write your own sentence clues in the editor.'}</p></details>
    <details><summary>How do I give a spelling test?</summary><p>Print the student page and read the words from your list or the answer key. On supported browsers, select Read first word to play the list one word at a time.</p></details>
    <details><summary>Contact support</summary><form class="contact" action="https://formsubmit.co/b95316bed3a9cb060204f8b64e259d13" method="POST">
      <input name="_subject" type="hidden" value="Spell &amp; Play support message">
      <label>Your name<input name="name" autocomplete="name" required></label><label>Email<input name="email" type="email" autocomplete="email" required></label>
      <label>Message<textarea name="message" rows="3" required></textarea></label><button class="button primary" type="submit">Send message</button></form></details>`,
  privacy: `<p>Your worksheet is built in your browser. The app keeps your draft in this tab’s session storage so it can survive a refresh. Downloads stay on your device.</p>
    ${sentenceEndpoint ? '<p>When you select Fill in the blank, spelling words that need automatic clues are sent through Spell &amp; Play’s server to Cloudflare Workers AI.</p>' : ''}
    <p>If you use the contact form, your message goes through FormSubmit to the site owner. The site requests fonts from Google. A spelling test uses your browser’s speech service when you choose to play a word aloud.</p>`,
};

function openInfo(topic) {
  byId('info-title').textContent = topic === 'help' ? 'Help & support' : 'Privacy';
  byId('info-body').innerHTML = info[topic];
  if (!dialog.open) dialog.showModal();
}
for (const link of document.querySelectorAll('[data-info]')) {
  link.addEventListener('click', (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openInfo(link.dataset.info);
  });
}
function openLinkedInfo() {
  const topic = location.hash.slice(1) || location.pathname.split('/').at(-1);
  if (Object.hasOwn(info, topic)) openInfo(topic);
}
window.addEventListener('hashchange', openLinkedInfo);

refresh();
openLinkedInfo();
