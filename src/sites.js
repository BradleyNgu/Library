import anniversary from './previews/anniversary.jpg';
import stuff from './previews/stuff.jpg';

// Every entry here is a tab in the browser on the desk, in this order.
//
//   title    what the tab says
//   url      the live site; it has to allow being shown inside another page
//   icon     the drawing in the tab: heart, cake, globe
//   preview  a picture of the site, for the monitor seen from the chair and while the site loads

export const sites = [
  { title: 'Happy Anniversary', url: 'https://www.bradleynicole.love', icon: 'heart', preview: anniversary },
  { title: 'Happy birthday, Nicole', url: 'https://happy-birthday-nicole-zeta.vercel.app', icon: 'cake', preview: stuff },
];

/** Tab icons on a 16 x 16 grid, as [colour, path] with the even-odd fill rule. */
export const icons = {
  heart: [['#f06a86', 'M8 14C3.5 10.6 1.5 8.4 1.5 5.7A3.4 3.4 0 0 1 8 4.2a3.4 3.4 0 0 1 6.5 1.5C14.5 8.4 12.5 10.6 8 14z']],
  cake: [
    ['#ffc93c', 'M7.2 4.2h1.6v3H7.2zM8 .8c1 1.1 1.2 1.6 1.2 2a1.2 1.2 0 0 1-2.4 0c0-.4.2-.9 1.2-2z'],
    ['#ff9fb2', 'M3.5 7h9A1.5 1.5 0 0 1 14 8.5V10H2V8.5A1.5 1.5 0 0 1 3.5 7z'],
    ['#fff1d6', 'M2 10h12v4.5H2z'],
  ],
  globe: [['#9aa0a6', 'M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zm0 1.6c1 0 2 2 2 4.9s-1 4.9-2 4.9-2-2-2-4.9 1-4.9 2-4.9z']],
};

export const address = (site) => site.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
