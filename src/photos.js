// Vite finds every picture in photos/<country>/ by itself, so adding one is just a file copy.
const files = import.meta.glob(
  '/photos/*/*.{jpg,jpeg,png,webp,gif,avif,JPG,JPEG,PNG,WEBP,GIF,AVIF}',
  { eager: true, query: '?url', import: 'default' },
);

const byCountry = {};
for (const [path, url] of Object.entries(files)) {
  const [, , slug, file] = path.split('/');
  (byCountry[slug] ??= []).push({ file, url, caption: captionFrom(file) });
}
for (const list of Object.values(byCountry)) {
  list.sort((a, b) => a.file.localeCompare(b.file, undefined, { numeric: true }));
}

export const photosFor = (slug) => byCountry[slug] ?? [];

// "02-kyoto_at-dusk.jpg" -> "Kyoto at dusk". Camera names such as IMG_4821 get no caption.
function captionFrom(file) {
  const stem = file.replace(/\.[^.]+$/, '');
  if (/^(img|dsc|dscn|dscf|pxl|mvimg|photo|image|screenshot|p)?[\s_-]*\d[\d\s_.()~-]*$/i.test(stem)) return '';
  const words = stem.replace(/^\d+[\s_.-]+/, '').replace(/[_-]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
