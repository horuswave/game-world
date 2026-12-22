# Word Ladder

Turn one word into another by changing a single letter at a time. Every step has to be a real word.

- Choose the word length, difficulty, number of hints and a time limit
- Play with the on-screen keyboard or your own: pick a letter (or use the arrow keys), then type its replacement
- Play with friends in a room, by invite link or code. Take turns changing one letter each on a shared ladder, or race on separate ladders
- Light and dark themes, phone and desktop layouts

Built with Next.js (App Router) and TypeScript. Solo play needs no backend. Multiplayer uses Supabase Realtime (presence only, so there are no tables or SQL).

## Run it

```bash
npm install
npm run dev      # http://localhost:3000
npm run build && npm start
```

## Turn on multiplayer

1. Create a free project at [supabase.com](https://supabase.com).
2. In Project Settings > API, copy the Project URL and the publishable key (`sb_publishable_…`).
3. Set them as `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`: in `.env.local` for local dev (see `.env.example`), and in Vercel under Project Settings > Environment Variables.
4. Redeploy. Without these two variables the Play with friends button stays hidden and the game is solo only.

Players share their nickname and progress through the room. When taking turns, the ladder itself is shared too; in a race, words never leave the browser.

## Deploy

Import the repository on [Vercel](https://vercel.com/new), add the two environment variables above, and deploy.

## Layout

- `lib/ladder.ts`: game rules and shortest-route search (pure functions)
- `lib/options.ts`: the settings and their allowed values
- `lib/room.ts`: room codes, rounds and scoring. A code holds the room's settings, so every player builds the same puzzles without a server
- `lib/coop.ts`: taking turns on one ladder, and keeping every player's copy the same
- `hooks/useRoom.ts`: joins a Supabase Realtime channel and shares each player's progress
- `components/`: the interface
- `data/words.json`: about 19,500 accepted words, plus the everyday words used for puzzles, par and hints
