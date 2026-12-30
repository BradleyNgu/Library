import { COVER_RATIO } from './books.js';

const FLIP_MS = 850;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

/** The open book: a stack of leaves that turn, each with a front and a back. */
export class Album {
  constructor() {
    this.root = document.getElementById('album');
    this.bookEl = this.root.querySelector('.book');
    this.prev = this.root.querySelector('.prev');
    this.next = this.root.querySelector('.next');
    this.close = this.root.querySelector('.close');
    this.count = this.root.querySelector('.count');
    this.zoom = document.getElementById('zoom');
    this.isOpen = false;
    this.leaves = [];

    this.prev.addEventListener('click', () => this.turn(-1));
    this.next.addEventListener('click', () => this.turn(1));
    this.zoom.addEventListener('click', () => this.zoom.close());
    addEventListener('resize', () => this.layout());
  }

  /** Height in pixels of the book on screen; the 3D book flies to exactly this size. */
  static pageHeight() {
    return Math.min(innerHeight * 0.76, (innerWidth * 0.9) / (2 * COVER_RATIO));
  }

  layout() {
    const h = Album.pageHeight();
    this.bookEl.style.height = `${h}px`;
    this.bookEl.style.width = `${h * COVER_RATIO}px`;
    this.bookEl.style.fontSize = `${h / 34}px`;
  }

  async open(country, cover, photos) {
    this.build(country, cover, photos);
    this.layout();
    this.root.setAttribute('aria-label', `${country.name} album`);
    this.root.hidden = false;
    this.root.getBoundingClientRect();
    this.root.classList.add('shown');
    await wait(220);
    this.isOpen = true;
    this.go(1);
    this.close.focus({ preventScroll: true });
    await wait(FLIP_MS);
  }

  async shut() {
    this.isOpen = false;
    this.go(0);
    await wait(FLIP_MS);
  }

  hide() {
    this.root.classList.remove('shown');
    this.root.hidden = true;
    this.bookEl.replaceChildren();
    this.leaves = [];
  }

  build(country, cover, photos) {
    this.photos = photos;
    this.bookEl.style.setProperty('--cloth', country.cloth);

    const pages = [this.titlePage(country, photos), ...photos.map((p, i) => this.photoPage(p, i))];
    const face = (side, content) => {
      const f = el('div', `face ${side}`);
      if (content) f.append(content);
      return f;
    };
    cover.className = 'cover-art';
    const leaves = [el('div', 'leaf board', face('front', cover), face('back'))];
    for (let i = 0; i < pages.length; i += 2)
      leaves.push(el('div', 'leaf', face('front', pages[i]), face('back', pages[i + 1])));

    this.leaves = leaves;
    // The last leaf only turns if there is a picture on the back of it.
    this.max = pages.length % 2 ? leaves.length - 1 : leaves.length;
    this.bookEl.replaceChildren(el('div', 'rear'), ...leaves);
    this.prev.hidden = this.next.hidden = this.max < 2;
    this.go(0);
  }

  titlePage(country, photos) {
    const page = el('div', 'title-page', el('h2', '', country.name));
    if (!photos[0].placeholder) {
      page.append(el('p', '', photos.length === 1 ? '1 picture' : `${photos.length} pictures`));
    } else if (import.meta.env.DEV) {
      page.append(el('p', '', 'Placeholders for now. Copy your pictures into', el('code', '', `photos/${country.slug}`), 'and they will take over.'));
    } else {
      page.append(el('p', '', 'Pictures to come.'));
    }
    return page;
  }

  photoPage(photo, i) {
    const img = el('img');
    img.alt = photo.caption || `Picture ${i + 1}`;
    img.dataset.src = photo.url;
    const button = el('button', 'print', img);
    button.type = 'button';
    button.setAttribute('aria-label', `Enlarge: ${img.alt}`);
    button.addEventListener('click', () => {
      const big = this.zoom.querySelector('img');
      big.src = photo.url;
      big.alt = img.alt;
      this.zoom.showModal();
    });
    const page = el('figure', 'photo-page', button);
    page.style.setProperty('--tilt', `${[-1.1, 0.8, 1.3, -0.6][i % 4]}deg`);
    if (photo.caption) page.append(el('figcaption', '', photo.caption));
    return page;
  }

  turn(step) {
    if (!this.isOpen) return;
    const to = Math.max(1, Math.min(this.max, this.turned + step));
    if (to !== this.turned) this.go(to);
  }

  /** Show the book with `n` leaves turned to the left; 0 is closed. */
  go(n) {
    this.turned = n;
    const total = this.leaves.length;
    this.bookEl.classList.toggle('opened', n > 0);
    this.leaves.forEach((leaf, i) => {
      const left = i < n;
      // Stacking height keeps the pages in order while they swing past each other.
      const z = left ? i + 1 : total - i;
      leaf.style.transform = `translateZ(${z * 0.6}px) rotateY(${left ? -180 : 0}deg)`;
      leaf.firstElementChild.inert = i !== n;
      leaf.lastElementChild.inert = i !== n - 1;
      // Big photo collections load a few pages ahead, not all at once.
      if (Math.abs(i - n) <= 2)
        for (const img of leaf.querySelectorAll('img[data-src]')) {
          img.src = img.dataset.src;
          img.removeAttribute('data-src');
        }
    });
    this.prev.disabled = n <= 1;
    this.next.disabled = n >= this.max;

    // Picture k sits on page k, because the title takes page 0 on the first right-hand side.
    const pictures = this.photos.length;
    const first = n * 2 - 3;
    const last = Math.min(pictures, first + 1);
    const shown = first === last ? first : `${first} and ${last}`;
    this.count.textContent = n < 2 ? '' : `${shown} of ${pictures}`;
  }
}
