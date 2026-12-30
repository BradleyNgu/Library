# Library
Where all the memories go

A living room with a fire, a French bulldog and a shelf of travel albums. Each book is a country.

## Run it

```
npm install
npm run dev
```

Then open http://localhost:5173

## Add pictures

Copy them into the country's folder, for example `photos/japan/`. They show up in the book straight away.

- Formats: jpg, png, webp, gif, avif. iPhone HEIC files need converting to jpg first.
- Order follows the file name, so `01-...`, `02-...` puts them in sequence.
- The file name becomes the caption: `01-kyoto-at-dusk.jpg` shows "Kyoto at dusk". Camera names like `IMG_4821.jpg` get no caption.

## Add or change a country

Edit the list in `src/countries.js`, then make a matching folder in `photos/` (lowercase, dashes for spaces: `photos/new-zealand/`).

## Publish

`npm run build` puts the finished site in `dist/`, pictures included. Any static host can serve that folder.
