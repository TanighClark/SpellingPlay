export const sentenceLayout = {
  left: 44,
  right: 568,
  rowLeft: 73,
  directionsY: 172,
  smallSize: 12,
  rowSize: 13,
  lineGap: 4,
  blockGap: 11,
  bankLabelOffset: 20,
  rowGap: 25,
  lastBaseline: 732,
};

let measurementContext;
export function measureForPdf(text, size) {
  if (typeof document === 'undefined') return Array.from(text).length * size;
  measurementContext ??= document.createElement('canvas').getContext('2d');
  if (!measurementContext) return Array.from(text).length * size;
  measurementContext.font = `400 ${size}px Arial, sans-serif`;
  return measurementContext.measureText(text).width;
}

export function wrapSentence(text, fits) {
  const lines = [];
  let line = '';
  for (const word of text.trim().split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (fits(next)) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    line = '';
    for (const letter of word) {
      if (line && !fits(line + letter)) {
        lines.push(line);
        line = '';
      }
      line += letter;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function paginateSentences(rows, bankOrder, directions, measure = measureForPdf) {
  const { left, right, rowLeft, directionsY, smallSize, rowSize, lineGap, blockGap, bankLabelOffset, rowGap, lastBaseline } = sentenceLayout;
  const fitsSmall = (text) => measure(text, smallSize) <= right - left;
  const fitsRow = (text) => measure(text, rowSize) <= right - rowLeft;
  const rowLeading = rowSize + lineGap;
  const smallLeading = smallSize + lineGap;
  const directionLines = wrapSentence(directions, fitsSmall);
  const bankY = directionsY + directionLines.length * smallLeading + blockGap;

  function makePage(items) {
    const answers = new Set(items.map((row) => row.answer));
    const bank = bankOrder.filter((word) => answers.has(word));
    const bankLines = [];
    let line = '';
    for (const word of bank) {
      const next = line ? `${line} · ${word}` : word;
      if (line && !fitsSmall(next)) {
        bankLines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    if (line) bankLines.push(line);

    let baseline = bankY + bankLabelOffset + bankLines.length * smallLeading + blockGap;
    const positioned = items.map((row) => {
      const positionedRow = { ...row, baseline };
      baseline += row.wrappedLines.length * rowLeading + rowGap;
      return positionedRow;
    });
    return { bank, rows: positioned, sentencePage: { directionLines, bankLines, bankY } };
  }

  const pages = [];
  let activePage;
  for (const row of rows) {
    const measuredRow = { ...row, wrappedLines: wrapSentence(row.text, fitsRow) };
    const candidate = makePage([...(activePage?.rows ?? []), measuredRow]);
    const last = candidate.rows.at(-1);
    if (activePage && last.baseline + (last.wrappedLines.length - 1) * rowLeading > lastBaseline) {
      pages.push(activePage);
      activePage = makePage([measuredRow]);
    } else {
      activePage = candidate;
    }
  }
  if (activePage) pages.push(activePage);
  return pages;
}
