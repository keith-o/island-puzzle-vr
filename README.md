# Island Puzzle

Big wooden puzzles, standing upright on a platform in a Fijian meadow. Made for Meta Quest headsets, in the browser
(WebXR). Three.js, Rapier physics, Vite, TypeScript.

1. **Turtle:** 20 pieces, 1.6 m wide.
2. **Canoe:** 32 pieces, 2.6 m wide.
3. **Whale:** 36 pieces, no two alike, for a whale-shaped hole in a wall.

Choose one on the web page (or add `?puzzle=2` to the address), or on the notice board beside the frame.

## Playing

- **Pick up** a piece with grip or trigger, or by closing your bare hand. Use both hands to turn it more steadily.
- **Line it up** square in front of its place. The opening catches it with a tick, and it can then only slide in and out.
- **Push it straight in** until it thunks. Let go once it's well started and it glides the rest of the way.
- Pieces need something to hang on: the edge of the opening below, or a neighbor already in.
- The clock starts at your first touch and stops when the last piece seats. It runs on real time, headset on or off.
- Left stick walks and right stick turns. If you play sitting down you're raised to reach the top row, and dropped pieces
  come back to the table.

Everyone gets the same cut, so times compare, and each puzzle has its own leaderboard. The heap on the tables is shuffled each game.

## Running it

    npm install
    npm run dev

Open the `Network` address it prints in the headset's browser (same Wi-Fi), and accept the certificate warning: WebXR
needs https, and the dev server signs its own. `npm test` runs the checks, `npm run build` makes `dist/`.

## The shared leaderboard

Without setup, times stay on each headset. To share them:

1. In a [Supabase](https://supabase.com) project, open the SQL editor and run `supabase/schema.sql`.
2. Copy `.env.example` to `.env` and fill in the project's URL and its public (anon or publishable) key.
3. For GitHub Pages, set the same two names under Settings > Secrets and variables > Actions > **Variables**.

The key is public by design. The rules in the SQL let anyone with it read times and add one, and nothing else. There's no
check that a time is honest: this is for friends. The board shows each name's best time.

## Finding your way round

| | |
|---|---|
| `src/levels.ts` | the puzzles: size, piece count, and the platform round each |
| `src/tuning.ts` | the feel: weight, how forgiving the slots are |
| `src/cut.ts`, `src/cut-free.ts` | sawing a board into a grid, or any outline into odd shapes |
| `src/whale.ts` | the whale's outline |
| `src/puzzle.ts` | physics, holding, sliding in, seating (no drawing, so the tests run it) |
| `src/art/` | the pictures |
| `src/world/` | platform, land and sea, sky, wildlife |
| `src/turner.ts`, `src/boards.ts` | the hourglass timer; the notice, results and keyboard |
| `src/leaderboard.ts` | shared and on-headset scores |

If you change a puzzle's cut or picture, change its `id` in `src/levels.ts` too (and in `src/art/index.ts`), so old times
aren't compared with new ones.

`tools/shot.mjs` takes screenshots in headless Chrome, and with `tools/play.js` it plays a whole game in an emulated
Quest 3 through real WebXR input (dev server running):

    node tools/shot.mjs "/?emulate&puzzle=1" out.png tools/play.js

## Credits

Hands: WebXR Input Profiles generic hand, MIT (`public/models/hands/LICENSE.md`). Physics: Rapier, Apache 2.0. Sounds:
field recordings, many from Fiji, credited in `public/sounds/CREDITS.md`; the lory calls are for non-commercial use only. The
picture, models and textures are made in code here.
