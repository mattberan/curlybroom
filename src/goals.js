// What counts as making the shot. One place for the rule, the words shown to the player, and
// the error the AI skip tries to minimise, so the three can't disagree.
//   (none)    your stone stops in the green
//   clean     ... without touching another stone
//   freeze    your stone stops within FREEZE_GAP of theirs
//   tapback   you tap your own stone back behind the tee line, still in the rings, and the one
//             you threw stays in the green: two counting stones
//   raise     the stone you bump (aimAt) stops in the green
//   off       nothing can save it: don't drag it any further (Sweep drills only)
//   takeout   (kind 'hit') their stone is removed
import { SHEET } from './physics.js';

const R = SHEET.stoneR, T = SHEET.teeY;
export const TARGET_R = 0.25;      // the green zone, unless the shot sets its own targetR
export const FREEZE_GAP = 0.15;
export const OFF_SLACK = 0.1;      // m of extra distance forgiven on an "off" drill
const IN_RINGS = SHEET.rings[0] + R; // centre distance at which a stone still touches the house

export const greenR = sc => sc.targetR || TARGET_R;
export function goalType(sc, mode) {
  if (sc.kind === 'hit') return 'takeout';
  if (sc.win === 'off' && mode === 'skip') return 'green'; // you choose the weight, so it can be made
  return sc.win || (sc.aimAt ? 'raise' : 'green');
}
export function goalText(sc, mode) {
  return {
    green: 'Your stone stops in the green.',
    clean: 'Your stone stops in the green without touching another stone.',
    freeze: `Your stone stops within ${FREEZE_GAP * 100} cm of the yellow stone. Touching is perfect.`,
    tapback: 'Tap your red stone back behind the tee line but keep it in the rings, and leave the stone you threw in the green.',
    raise: 'The red guard you bump stops in the green, around the button. The stone you threw doesn\'t count.',
    off: 'It is too heavy to reach the green. Keep the brooms off so it slides no further.',
    takeout: 'Knock the yellow stone out of play.',
  }[goalType(sc, mode)];
}

const dTo = (s, t) => Math.hypot(s.x - t.x, s.y - t.y);
const cm = m => `${Math.round(m * 100)} cm`;
const fromButton = s => Math.hypot(s.x, s.y - T);

// the stone whose finish is measured against the green
export function scoredStone(sc, stones) {
  return goalType(sc) === 'raise' ? stones.find(s => s.id === sc.aimAt) : stones.find(s => s.shooter);
}

// -> { success, head } for a finished shot. gainY: how much further than unswept it went.
export function judge(sc, mode, stones, gainY) {
  const sh = stones.find(s => s.shooter), type = goalType(sc, mode), r = greenR(sc);
  const inGreen = s => !!s?.active && dTo(s, sc.target) < r;
  const off = s => (s?.active ? `${cm(dTo(s, sc.target))} from the target` : 'Out of play');
  const res = (ok, good, bad, success = !!ok) => ({ success, head: success ? good : bad });
  switch (type) {
    case 'takeout': {
      const left = stones.filter(s => !s.shooter && s.active);
      return res(!left.length, 'Takeout made', 'Missed the takeout');
    }
    case 'raise': {
      const a = scoredStone(sc, stones);
      return res(inGreen(a), 'Raised into the green', !a.touched ? 'You missed the guard' : a.active ? `The guard stopped ${off(a)}` : 'The guard went out of play');
    }
    case 'tapback': {
      const a = stones.find(s => s.id === sc.aimAt), kept = a.active && fromButton(a) < IN_RINGS, back = a.y > T;
      return res(a.touched && kept && back && inGreen(sh), 'Tapped back, two in the house',
        !a.touched ? 'You missed your stone' : !kept ? 'Too hard: you tapped it out of the rings' : !back ? 'Too soft: it didn\'t get behind the tee line' : 'Good tap, but the stone you threw rolled out of the green');
    }
    case 'freeze': {
      const y = stones.filter(s => !s.shooter && s.active).sort((a, b) => dTo(sh, a) - dTo(sh, b))[0];
      const gap = sh?.active && y ? Math.max(0, dTo(sh, y) - 2 * R) : null;
      return res(gap != null && gap <= FREEZE_GAP, gap < 0.01 ? 'Frozen, touching' : `Frozen, ${cm(gap || 0)} away`, gap == null ? 'Out of play' : `${cm(gap)} from the yellow stone`);
    }
    case 'off':
      return res(!!sh?.active && gainY <= OFF_SLACK, 'Good call, brooms off', `Sweeping dragged it ${cm(Math.max(0, gainY || 0))} further`);
    case 'clean':
      return res(inGreen(sh) && !sh.touched, 'In the green', inGreen(sh) ? 'In the green, but you touched a stone' : off(sh));
    default:
      return res(inGreen(sh), 'In the green', off(sh));
  }
}

// Shots that depend on where a struck stone goes: how far a simulated finish is from the goal.
export const needsContact = sc => ['raise', 'tapback'].includes(goalType(sc));
export function contactError(sc, stones) {
  const sh = stones.find(s => s.shooter), a = stones.find(s => s.id === sc.aimAt);
  if (!a.touched) return 3 + dTo(sh, a);
  if (goalType(sc) === 'raise') return a.active ? dTo(a, sc.target) : 3;
  // aim to leave the tapped stone comfortably between the tee line and the back of the rings
  const depth = a.active ? Math.max(0, 0.4 - (a.y - T), fromButton(a) - (IN_RINGS - 0.5)) : 3;
  return (sh.active ? dTo(sh, sc.target) : 3) + depth;
}
