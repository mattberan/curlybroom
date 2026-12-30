# CurlyBroom — curling sweeping simulator

**Play online:** https://mattberan.github.io/curlybroom/ (phones and tablets get Skip mode by touch; Sweep drills need a keyboard and mouse). Every push to `main` republishes it automatically.

**Play:** double-click `Play.command`, or run `npm run dev` and open http://localhost:5179

**New players:** click **🎓 New here? Try the training** on the menu for a five-minute guided tour.

**Tests:** `npm test` checks the physics against real-world benchmarks (draw time, curl, sweep distance, directional effect, determinism) and runs every drill with the AI crew.

See `DESIGN.md` for the design and build stages. Physics lives in `src/physics.js` (pure, tunable); drills live in `src/scenarios.js`.

## Versions
Each version is tagged in git. To play an older one:
- `git checkout v0.1` (then `Play.command`) — the first version
- `git checkout v0.2` — jointed (IK) curlers, Call the shot with named weights
- `git checkout v0.3` — simple curlers again, weight-spot band, Traffic drills, random Busy End
- `git checkout v0.4` — shot builder menu (click target + broom, turn/weight/spin, challenges, presets)
- `git checkout v0.5` — renamed CurlyBroom (no more "Hurry Hard" / "Whoa"), quieter menu
- `git checkout main` — return to the latest
- `git tag` lists all versions
