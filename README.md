# Library
Where all the memories go

A living room with a fire, a French bulldog, a Christmas tree, a computer and a shelf of travel albums. Each book is a country. Three ornaments on the tree can be taken down and looked at up close. The computer has our other websites open in its browser.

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

A country's book stays in storage until its folder has a picture in it, then it appears on the shelf by itself. Canada and Mexico are marked `shelved: true` in `src/countries.js`, so they are out already, with ten placeholders each until their first picture goes in.

## Print a book

Open a book and choose **Print book**. Set the printer to double-sided, 100% scale, with no added headers or margins.

- **Folded booklet:** flip on the short edge, fold the stack in half and staple the fold.
- **One page per side:** flip on the long edge, then bind along the left. For a print shop, choose "Save as PDF" as the printer and send them the file.

## Add or change a country

Edit the list in `src/countries.js`, then make a matching folder in `photos/` (lowercase, dashes for spaces: `photos/new-zealand/`).

## Add a website to the computer

Each entry in `src/sites.js` is a browser tab. Give it a title, the site's published address, an icon and a picture of the site (about 1120 x 568) in `src/previews/`. The tabs show the live sites, so they need an internet connection and pick up changes when you deploy them.

## Publish

`npm run build` puts the finished site in `dist/`, pictures included. Any static host can serve that folder.
