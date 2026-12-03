# Hurry Hard — curling sweeping simulator

**Play:** double-click `Play.command`, or run `npm run dev` and open http://localhost:5179

**Tests:** `npm test` checks the physics against real-world benchmarks (draw time, curl, sweep distance, directional effect, determinism) and runs every drill with the AI crew.

See `DESIGN.md` for the design and build stages. Physics lives in `src/physics.js` (pure, tunable); drills live in `src/scenarios.js`.

## Versions
Each version is tagged in git. To play an older one:
- `git checkout v0.1` (then `Play.command`) — go back to the first version
- `git checkout main` — return to the latest
- `git tag` lists all versions
