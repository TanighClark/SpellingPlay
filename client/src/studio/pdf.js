import { sentenceLayout } from './sentence-layout.js';
import { layoutGame } from './game-layout.js';

const WIDTH = 612;
const HEIGHT = 792;
const SCALE = 2;
const INK = '#262333';
const GRAY = '#6c6875';
const LINE = '#9b97a2';

function drawPage(page, index, total) {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH * SCALE;
  canvas.height = HEIGHT * SCALE;
  const context = canvas.getContext('2d', { alpha: false });
  context.scale(SCALE, SCALE);
  context.fillStyle = 'white';
  context.fillRect(0, 0, WIDTH, HEIGHT);

  function text(value, x, y, size = 13, options = {}) {
    const { weight = 400, color = INK, align = 'left', maxWidth = 524 } = options;
    context.font = `${weight} ${size}px Arial, sans-serif`;
    context.textAlign = align;
    context.fillStyle = color;
    context.fillText(value, x, y, maxWidth);
  }

  function line(x, y, end, color = LINE) {
    context.beginPath();
    context.strokeStyle = color;
    context.lineWidth = 0.7;
    context.moveTo(x, y);
    context.lineTo(end, y);
    context.stroke();
  }

  function paintLines(lines, x, y, size, gap, width) {
    lines.forEach((item, i) => text(item, x, y + i * (size + gap), size, { maxWidth: width }));
  }

  function wrapped(value, x, y, size, width) {
    context.font = `400 ${size}px Arial, sans-serif`;
    const lines = [];
    let current = '';
    for (const word of value.split(/\s+/)) {
      const candidate = `${current} ${word}`.trim();
      if (current && context.measureText(candidate).width > width) {
        lines.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    lines.push(current);
    paintLines(lines, x, y, size, 4, width);
    return y + lines.length * (size + 4);
  }

  function drawSentences({ directionLines, bankLines, bankY }) {
    const { left, right, rowLeft, directionsY, smallSize, rowSize, lineGap, bankLabelOffset } = sentenceLayout;
    paintLines(directionLines, left, directionsY, smallSize, lineGap, right - left);
    text('Word bank', left, bankY, smallSize, { weight: 700 });
    paintLines(bankLines, left, bankY + bankLabelOffset, smallSize, lineGap, right - left);
    for (const row of page.rows) {
      text(`${row.number}.`, left, row.baseline, smallSize, { color: GRAY });
      paintLines(row.wrappedLines, rowLeft, row.baseline, rowSize, lineGap, right - rowLeft);
    }
  }

  text(page.key ? `${page.activity} · Answer key` : 'Spell & Play', 44, 55, 13, { weight: 700, color: GRAY });
  text(page.title, 44, 92, 28, { weight: 700 });
  text(page.activity, 44, 118, 16, { weight: 700 });
  let y = page.reference ? 115 : 143;
  if (!page.key && !page.reference) {
    text('Name', 44, y);
    line(82, y + 3, 312);
    text('Date', 344, y);
    line(376, y + 3, 568);
  }
  if (!page.key && !page.sentencePage) y = wrapped(page.directions, 44, y + 29, 12, 524) + 11;

  if (page.game) {
    const { marks } = layoutGame(page.game, page.key);
    for (const mark of marks) {
      const x = 44 + mark.x;
      const top = y + mark.y;
      if (mark.type === 'text') {
        text(mark.value, mark.center ? x + mark.width / 2 : x, top, mark.size, {
          align: mark.center ? 'center' : 'left', weight: mark.bold ? 700 : 400, color: mark.color, maxWidth: mark.width,
        });
      } else if (mark.type === 'rule') {
        line(x, top, x + mark.width, mark.color);
      } else {
        if (mark.fill) {
          context.fillStyle = mark.fill;
          context.fillRect(x, top, mark.width, mark.height);
        }
        context.lineWidth = 0.7;
        context.strokeStyle = mark.stroke;
        context.strokeRect(x, top, mark.width, mark.height);
      }
    }
  }

  if (page.grid) {
    const cell = Math.min(27, 405 / page.grid.length);
    const size = cell * page.grid.length;
    const left = (WIDTH - size) / 2;
    context.strokeStyle = LINE;
    context.strokeRect(left - 7, y - 7, size + 14, size + 14);
    page.grid.forEach((row, r) => row.forEach((char, c) => {
      const x = left + c * cell;
      const top = y + r * cell;
      if (page.marked?.has(`${r},${c}`)) {
        context.fillStyle = '#d8d2ec';
        context.fillRect(x + 1, top + 1, cell - 2, cell - 2);
      }
      text(char, x + cell / 2, top + cell * 0.69, Math.min(15, cell * 0.62), { weight: 700, align: 'center' });
    }));
    y += size + 33;
  }

  if (page.bank?.length && !page.sentencePage) {
    text('Word bank', 44, y, 12, { weight: 700 });
    y = wrapped(page.bank.join('   ·   '), 44, y + 20, 12, 524) + 11;
    // The alphabetical worksheet can include a full 40-word bank on each page.
    // Keep its answer lines within the page even with a long bank.
    y = Math.min(y, 485);
  }

  if (page.sentencePage) {
    drawSentences(page.sentencePage);
  } else if (page.rows) {
    const spacing = Math.min(page.key ? 24 : 37, (740 - y) / page.rows.length);
    for (const row of page.rows) {
      text(`${row.number}.`, 44, y, 12, { color: GRAY });
      if (row.lines === 2) {
        text(row.text, 73, y, 13, { weight: 700 });
        line(73, y + 17, 568);
        line(73, y + 36, 568);
        y += 65;
      } else if (row.lines === 4) {
        text(row.text, 73, y, 12, { weight: 700, maxWidth: 142 });
        for (let repeat = 0; repeat < 4; repeat += 1) line(224 + repeat * 88, y + 3, 297 + repeat * 88);
        y += spacing;
      } else if (row.lines === 1) {
        text(row.text, 73, y, 13, { weight: 700, maxWidth: 228 });
        line(row.text ? 316 : 73, y + 3, 568);
        y += spacing;
      } else {
        text(row.text, 73, y, 13, { weight: 700 });
        y += spacing;
      }
    }
  }

  line(44, 750, 568, '#d2d0d8');
  text('Spell & Play', 44, 768, 10, { color: GRAY });
  text(`${index + 1} / ${total}`, 568, 768, 10, { color: GRAY, align: 'right' });
  return new Promise((resolve, reject) => {
    canvas.toBlob(async (blob) => {
      if (!blob) { reject(new Error('Unable to render the page.')); return; }
      try { resolve(new Uint8Array(await blob.arrayBuffer())); }
      catch (error) { reject(error); }
    }, 'image/jpeg', 0.94);
  });
}

export function packPdf(images) {
  const encoder = new TextEncoder();
  const chunks = [];
  const offsets = [0];
  let length = 0;
  const add = (value) => {
    const bytes = typeof value === 'string' ? encoder.encode(value) : value;
    chunks.push(bytes);
    length += bytes.length;
  };
  const object = (id, ...parts) => {
    offsets[id] = length;
    add(`${id} 0 obj\n`);
    parts.forEach(add);
    add('\nendobj\n');
  };

  add('%PDF-1.4\n');
  add(Uint8Array.of(37, 226, 227, 207, 211, 10));
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, `<< /Type /Pages /Count ${images.length} /Kids [${images.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`);
  images.forEach((image, i) => {
    const id = 3 + i * 3;
    object(id, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${WIDTH} ${HEIGHT}] /Resources << /XObject << /Sheet ${id + 1} 0 R >> >> /Contents ${id + 2} 0 R >>`);
    object(id + 1, `<< /Type /XObject /Subtype /Image /Width ${WIDTH * SCALE} /Height ${HEIGHT * SCALE} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.length} >>\nstream\n`, image, '\nendstream');
    const command = `q ${WIDTH} 0 0 ${HEIGHT} 0 0 cm /Sheet Do Q\n`;
    object(id + 2, `<< /Length ${command.length} >>\nstream\n${command}endstream`);
  });
  const xref = length;
  add(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (const offset of offsets.slice(1)) add(`${String(offset).padStart(10, '0')} 00000 n \n`);
  add(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks, { type: 'application/pdf' });
}

export async function downloadPdf(pages, title) {
  const images = [];
  for (const [index, page] of pages.entries()) images.push(await drawPage(page, index, pages.length));
  const url = URL.createObjectURL(packPdf(images));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${title.replace(/[<>:"/\\|?*\u0000-\u001F]/g, '-').replace(/[. ]+$/, '') || 'spelling-worksheet'}.pdf`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
