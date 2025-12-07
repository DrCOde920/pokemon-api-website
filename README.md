# Poke Web — Local Run & Deploy

This is a small static site that fetches Pokémon data from the public PokéAPI and provides a slideshow, browsable grid, favorites (localStorage), keyboard navigation and lazy-loaded images.

Quick local test

```bash
cd /home/dr-code/Desktop/poke-web
python3 -m http.server 8000
# open http://localhost:8000 in your browser
```

Notes & features

- Favorites are stored in `localStorage` under the key `poke_favs_v1`.
- Images in the grid are lazy-loaded with `loading="lazy"`.
- Keyboard: Left/Right arrows control slideshow, Enter opens the focused card, Esc closes modals.

Deploy

Any static site host will work (Netlify, Vercel, GitHub Pages). For a quick deploy using Netlify CLI:

```bash
npm i -g netlify-cli
netlify deploy --prod --dir=.
```

Or push to a GitHub repo and enable GitHub Pages.
