// Every entry here is a book, in shelf order. A book stays in storage until its photos folder
// has a picture in it. `shelved: true` puts it on the shelf even without pictures.
//
//   name    what is printed on the spine and cover
//   cloth   the colour of the book
//   foil    the colour of the lettering
//   motif   the drawing on the cover: peaks, waves, sun, arches, pines, palms, dunes, blossom
//
// Pictures come from photos/<name in lowercase, spaces as dashes>/, e.g. photos/new-zealand/

const GOLD = '#e0bd72';
const CREAM = '#f1e6cf';
const INK = '#2a211b';

export const countries = [
  { name: 'Japan', cloth: '#a63a32', foil: CREAM, motif: 'blossom' },
  { name: 'Italy', cloth: '#4d5b34', foil: GOLD, motif: 'arches' },
  { name: 'Iceland', cloth: '#7f9aa6', foil: INK, motif: 'peaks' },
  { name: 'Morocco', cloth: '#b9652f', foil: CREAM, motif: 'arches' },
  { name: 'France', cloth: '#2c3e63', foil: GOLD, motif: 'sun' },
  { name: 'Peru', cloth: '#7a2f45', foil: GOLD, motif: 'peaks' },
  { name: 'Greece', cloth: '#e3d8c0', foil: '#2b5487', motif: 'waves' },
  { name: 'Norway', cloth: '#24474a', foil: CREAM, motif: 'pines' },

  { name: 'Thailand', cloth: '#d09a3a', foil: INK, motif: 'palms' },
  { name: 'Mexico', cloth: '#1f6a62', foil: CREAM, motif: 'sun', shelved: true },
  { name: 'Egypt', cloth: '#c7a873', foil: INK, motif: 'dunes' },
  { name: 'Ireland', cloth: '#2f5a3c', foil: GOLD, motif: 'waves' },
  { name: 'India', cloth: '#a8452a', foil: GOLD, motif: 'blossom' },
  { name: 'Switzerland', cloth: '#5c6470', foil: CREAM, motif: 'peaks' },
  { name: 'Portugal', cloth: '#2f5f8f', foil: CREAM, motif: 'waves' },
  { name: 'Kenya', cloth: '#6b4a2c', foil: GOLD, motif: 'sun' },

  { name: 'New Zealand', cloth: '#39464f', foil: GOLD, motif: 'pines' },
  { name: 'Spain', cloth: '#8e2b2b', foil: GOLD, motif: 'arches' },
  { name: 'Vietnam', cloth: '#6f7f4a', foil: CREAM, motif: 'palms' },
  { name: 'Canada', cloth: '#d9c9a8', foil: '#8b2a22', motif: 'pines', shelved: true },
  { name: 'Turkey', cloth: '#1f5866', foil: GOLD, motif: 'arches' },
  { name: 'Brazil', cloth: '#c4803a', foil: INK, motif: 'palms' },
  { name: 'Argentina', cloth: '#4f3a56', foil: GOLD, motif: 'peaks' },
  { name: 'Indonesia', cloth: '#3f6b57', foil: CREAM, motif: 'waves' },
].map((c) => ({ ...c, slug: slugify(c.name) }));

export function slugify(name) {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}
