# Word Ladder

Turn one word into another by changing a single letter at a time. Every step has to be a real word.

- 3, 4 and 5 letter modes, easy / medium / hard puzzles
- Par score (the shortest possible ladder), hints, undo and restart
- Play with the on-screen keyboard or your own: tap a tile (or use the arrow keys), then type a letter

Built with Next.js (App Router) and TypeScript. No backend and no environment variables.

## Run it

```bash
npm install
npm run dev      # http://localhost:3000
npm run build && npm start
```

## Deploy

Import the repository on [Vercel](https://vercel.com/new). The defaults work.

## Layout

- `lib/ladder.ts` holds the game rules and the shortest-path search (pure functions)
- `components/Game.tsx` holds the UI
- `data/words.json` holds the validation dictionary (about 3,700 common words) and precomputed puzzles with their par
