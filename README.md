# Word Ladder

Turn one word into another by changing a single letter at a time. Every step has to be a real word.

- 3, 4 and 5 letter modes, easy / medium / hard puzzles
- Par score (the shortest possible ladder), hints, undo and restart
- Play with the on-screen keyboard or your own: tap a tile (or use the arrow keys), then type a letter

- Online multiplayer rooms: share a room code, everyone gets the same puzzle and races, with a live scoreboard

Built with Next.js (App Router) and TypeScript. Solo play needs no backend. Multiplayer uses Supabase Realtime (presence only, so there are no tables or SQL).

## Run it

```bash
npm install
npm run dev      # http://localhost:3000
npm run build && npm start
```

## Turn on multiplayer

1. Create a free project at [supabase.com](https://supabase.com).
2. In Project Settings > API, copy the Project URL and the `anon` public key.
3. Set them as `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`: in `.env.local` for local dev (see `.env.example`), and in Vercel under Project Settings > Environment Variables.
4. Redeploy. Without these two variables the multiplayer panel stays hidden and the game is solo only.

Players send only their nickname, round, step count and score. The words themselves never leave the browser.

## Deploy

Import the repository on [Vercel](https://vercel.com/new), add the two environment variables above, and deploy.

## Layout

- `lib/ladder.ts` holds the game rules and the shortest-path search (pure functions)
- `components/Game.tsx` holds the UI, with `Lobby.tsx` and `RoomPanel.tsx` for rooms
- `hooks/useRoom.ts` joins a Supabase Realtime channel and shares each player's progress
- Room puzzles are derived from the room code and round number, so every player gets the same one
- `data/words.json` holds the validation dictionary (about 3,700 common words) and precomputed puzzles with their par
