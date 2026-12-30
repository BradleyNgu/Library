import { backCoverCanvas, coverCanvas, motifCanvas } from './books.js';

// Upright sheet sizes in millimetres.
const PAPER = { letter: [215.9, 279.4], a4: [210, 297] };
const DPI = 240;

function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

/** Page and paper counts: cover, blank inside, title, pictures, padding, blank inside, back. */
function plan(layout, pictures) {
  const multiple = layout === 'booklet' ? 4 : 2; // a folded sheet carries four pages
  const pages = Math.ceil((pictures + 5) / multiple) * multiple;
  return { pages, sheets: pages / multiple };
}

function buildPages(country, photos, total, pw, ph) {
  const size = { ratio: pw / ph, height: Math.round((ph / 25.4) * DPI), print: true };
  const full = (canvas) => {
    const img = el('img', 'full');
    img.src = canvas.toDataURL('image/jpeg', 0.92);
    return img;
  };
  const picture = (photo) => {
    const img = el('img');
    img.src = photo.url;
    const figure = el('figure', '', img);
    if (photo.caption) figure.append(el('figcaption', '', photo.caption));
    return figure;
  };

  const contents = [
    full(coverCanvas(country, size)),
    null,
    el('div', 'print-title', motifCanvas(country), el('h2', '', country.name)),
    ...photos.map(picture),
  ];
  while (contents.length < total - 1) contents.push(null);
  contents.push(full(backCoverCanvas(country, size)));

  // Right-hand pages have the binding on their left, left-hand pages on their right.
  return contents.map((content, i) => {
    const page = el('div', `print-page ${i % 2 ? 'left' : 'right'}`);
    if (content) page.append(content);
    return page;
  });
}

/** Sheet sides in printing order. Folding a booklet puts the pages back in sequence. */
function arrange(pages, layout) {
  if (layout === 'single') return pages.map((p) => [p]);
  const n = pages.length;
  const sides = [];
  for (let s = 0; s < n / 2; s += 2) {
    sides.push([pages[n - 1 - s], pages[s]]);
    sides.push([pages[s + 1], pages[n - 2 - s]]);
  }
  return sides;
}

export function createPrinter() {
  const dialog = document.getElementById('print-dialog');
  const form = dialog.querySelector('form');
  const go = dialog.querySelector('.go');
  const area = document.getElementById('print');
  const pageRule = document.head.appendChild(el('style'));
  let book = null;

  const region = navigator.language.split('-')[1];
  form.elements.paper.value = !region || ['US', 'CA', 'MX', 'PH'].includes(region) ? 'letter' : 'a4';

  function summarise() {
    const layout = form.elements.layout.value;
    const { pages, sheets } = plan(layout, book.photos.length);
    const paper = `${pages} pages on ${sheets} ${sheets === 1 ? 'sheet' : 'sheets'} of paper.`;
    dialog.querySelector('.summary').textContent = layout === 'booklet'
      ? `${paper} In the printer window choose double-sided, flipped on the short edge.`
      : `${paper} In the printer window choose double-sided, flipped on the long edge.`;
  }

  async function print() {
    const layout = form.elements.layout.value;
    const [w, h] = PAPER[form.elements.paper.value];
    const booklet = layout === 'booklet';
    const [sw, sh] = booklet ? [h, w] : [w, h];
    const pw = booklet ? sw / 2 : sw;

    pageRule.textContent = `@page { size: ${sw}mm ${sh}mm; margin: 0; }`;
    area.style.cssText = `--sw: ${sw}mm; --sh: ${sh}mm; --pw: ${pw}mm;`;
    const pages = buildPages(book.country, book.photos, plan(layout, book.photos.length).pages, pw, sh);
    area.replaceChildren(...arrange(pages, layout).map((side) => el('div', 'print-side', ...side)));

    // The browser prints whatever has loaded, so wait for every picture.
    await Promise.allSettled([...area.querySelectorAll('img')].map((img) => img.decode()));

    // The page title becomes the suggested file name when saving as PDF.
    const title = document.title;
    document.title = `${book.country.name} album`;
    addEventListener('afterprint', () => (document.title = title), { once: true });
    window.print();
  }

  form.addEventListener('change', summarise);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (go.disabled) return;
    go.disabled = true;
    go.textContent = 'Preparing pages';
    try {
      await print();
      dialog.close();
    } finally {
      go.disabled = false;
      go.textContent = 'Print';
    }
  });
  dialog.querySelector('.cancel').addEventListener('click', () => dialog.close());

  return {
    open(country, photos) {
      book = { country, photos };
      dialog.querySelector('h2').textContent = `Print ${country.name}`;
      dialog.querySelector('.placeholder-note').hidden = !photos[0].placeholder;
      summarise();
      dialog.showModal();
    },
  };
}
