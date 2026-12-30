import { address, icons, sites } from './sites.js';

/** The browser window that lies over the monitor once you sit down, with the real sites in its tabs. */
export function createDesktop({ onTab, onClose }) {
  const root = document.getElementById('desktop');
  const $ = (selector) => root.querySelector(selector);
  const strip = $('[role=tablist]');
  const link = $('.address');
  let active = 0;
  let running = false;

  const tabs = sites.map((site, i) => {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.id = `tab-${i}`;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', `page-${i}`);
    const shapes = (icons[site.icon] ?? icons.globe).map(([color, d]) => `<path fill="${color}" fill-rule="evenodd" d="${d}"/>`);
    tab.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true">${shapes.join('')}</svg><span></span>`;
    tab.querySelector('span').textContent = site.title;
    tab.addEventListener('click', () => select(i));
    strip.append(tab);

    const page = document.createElement('div');
    page.id = `page-${i}`;
    page.className = 'page';
    page.setAttribute('role', 'tabpanel');
    page.setAttribute('aria-labelledby', tab.id);
    page.style.backgroundImage = `url("${site.preview}")`;
    $('.pages').append(page);
    return { site, tab, page, frame: null };
  });

  /** Sites load the first time their tab is opened, then keep running in the background. */
  function load(entry) {
    entry.frame?.remove();
    const frame = document.createElement('iframe');
    frame.title = entry.site.title;
    frame.allow = 'autoplay; fullscreen; encrypted-media; picture-in-picture';
    frame.addEventListener('load', () => frame.classList.add('loaded'));
    frame.src = entry.site.url;
    entry.frame = frame;
    entry.page.append(frame);
  }

  function select(index) {
    active = index;
    tabs.forEach(({ tab, page }, i) => {
      tab.setAttribute('aria-selected', i === index);
      tab.tabIndex = i === index ? 0 : -1;
      page.classList.toggle('on', i === index);
    });
    const { site } = tabs[index];
    link.href = site.url;
    link.querySelector('span').textContent = address(site);
    link.setAttribute('aria-label', `Open ${address(site)} in a new browser tab`);
    if (running && !tabs[index].frame) load(tabs[index]);
    onTab(index);
  }

  function fill(on) {
    document.body.classList.toggle('screen-filled', on);
    $('.fill').setAttribute('aria-label', on ? 'Back to the size of the monitor' : 'Fill the whole window');
  }

  strip.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    select((active + step + tabs.length) % tabs.length);
    tabs[active].tab.focus();
  });
  $('.reload').addEventListener('click', () => load(tabs[active]));
  $('.fill').addEventListener('click', () => fill(!document.body.classList.contains('screen-filled')));
  $('.shut').addEventListener('click', onClose);
  select(0);

  return {
    /** `rect` is where the monitor's screen is in the window, in CSS pixels. */
    place(rect) {
      for (const side of ['left', 'top', 'width', 'height']) root.style.setProperty(`--${side}`, `${rect[side]}px`);
      root.style.setProperty('--bar', `${Math.max(34, (rect.width * 46) / 1600)}px`);
    },
    open(rect) {
      this.place(rect);
      fill(rect.width < 620);
      running = true;
      select(active);
      tabs[active].tab.focus({ preventScroll: true });
    },
    /** Taking the sites out of the page is the only way to be sure their music stops. */
    close() {
      running = false;
      for (const entry of tabs) {
        entry.frame?.remove();
        entry.frame = null;
      }
    },
  };
}
