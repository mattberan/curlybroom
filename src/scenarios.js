// Preset throws. Every attempt of a scenario is identical — only your sweeping changes.
// Throws are described relative to a perfect shot so they stay valid when the ice is re-tuned:
//   weightErr: metres past (+) / short of (−) the intended rest point, unswept.
//              Good teams throw draws INTENTIONALLY short (~1–1.5 m) so the sweepers have
//              distance in hand to steer with — so most drills are short on purpose.
//   lineErr:   metres the skip's broom is off; + = toward the curl (stone over-curls),
//              − = away from the curl (stone stays wide / doesn't curl enough)
//   rot:       rotations over a draw (2.5 normal). curlSign +1 = curls to the thrower's right.
import { SHEET } from './physics.js';

const T = SHEET.teeY, R = SHEET.stoneR;

export const SCENARIOS = [
  {
    id: 'perfect', group: 'Weight', title: 'Just Right',
    lesson: 'A well-thrown draw: on line and short on purpose (~1.3 m), so the sweepers carry it the rest of the way. Judge the weight and sweep only when called.',
    kind: 'draw', target: { x: 0, y: T }, weightErr: -1.3, lineErr: 0, rot: 2.5, curlSign: 1, stones: [],
  },
  {
    id: 'light', group: 'Weight', title: 'Light Draw',
    lesson: 'Thrown nearly 3 m light — more than the usual intentional short. Sweep hard and EARLY — sweeping a fast stone buys distance cheaply.',
    kind: 'draw', target: { x: 0, y: T }, weightErr: -2.7, lineErr: 0, rot: 2.5, curlSign: 1, stones: [],
  },
  {
    id: 'heavy', group: 'Weight', title: 'Heavy Draw',
    lesson: 'Thrown 0.8 m heavy. Sweeping can never slow a stone. Stay off, and learn to recognise it early.',
    kind: 'draw', target: { x: 0, y: T }, weightErr: 0.8, lineErr: 0, rot: 2.5, curlSign: 1, stones: [],
  },
  {
    id: 'overcurl', group: 'Line', title: 'Too Much Curl',
    lesson: 'The broom was set too narrow, so it will over-curl. The sweeper who pushes AWAY from the curl ("Straight!") holds it out.',
    kind: 'draw', target: { x: -0.3, y: T - 0.3 }, weightErr: -1.6, lineErr: 0.35, rot: 2.5, curlSign: 1, stones: [],
  },
  {
    id: 'undercurl', group: 'Line', title: 'Not Enough Curl',
    lesson: 'Thrown wide. The sweeper who pushes TOWARD the curl ("Curl!") drags it in earlier. Directional sweeping at 45° is the tool here.',
    kind: 'draw', target: { x: 0.3, y: T - 0.3 }, weightErr: -1.6, lineErr: -0.35, rot: 2.5, curlSign: 1, stones: [],
  },
  {
    id: 'spinfast', group: 'Spin', title: 'Too Much Spin',
    lesson: 'Released with ~5 rotations. It runs straight for a long time and curls late and little. Help it curl.',
    kind: 'draw', target: { x: 0.2, y: T }, weightErr: -1.6, lineErr: 0, rot: 5, curlSign: -1, stones: [], spinThrowAs: 2.5,
  },
  {
    id: 'spinslow', group: 'Spin', title: 'Not Enough Spin',
    lesson: 'Barely turning (~1 rotation). It will "dump" — curl hard as it dies. Keep it straight.',
    kind: 'draw', target: { x: -0.2, y: T }, weightErr: -1.6, lineErr: 0, rot: 1, curlSign: -1, stones: [], spinThrowAs: 2.5,
  },
  {
    id: 'guard', group: 'Guards', title: 'Come Around',
    lesson: 'Draw behind the centre guard. The line is a hair narrow — if it curls early it clips the guard. Keep it straight past the guard, then let it curl in.',
    kind: 'draw', target: { x: 0.05, y: T - 0.9 }, weightErr: -1.4, lineErr: 0.12, rot: 2.5, curlSign: 1,
    stones: [{ id: 'g1', team: 'yellow', x: -0.05, y: T - 5.0 }],
  },
  {
    id: 'freeze', group: 'Contact', title: 'Freeze',
    lesson: 'Stop touching the yellow stone. A freeze is all weight — judge it, and stop sweeping the instant it\'s there.',
    kind: 'draw', target: { x: 0.25, y: T + 0.25 - 2 * R }, weightErr: -1.5, lineErr: 0, rot: 2.5, curlSign: 1,
    stones: [{ id: 'y1', team: 'yellow', x: 0.25, y: T + 0.25 }],
  },
  {
    id: 'tapback', group: 'Contact', title: 'Tap-Back',
    lesson: 'Gently tap the yellow stone back out of the 4-foot. Too much and you roll out; too little and it stays.',
    kind: 'draw', target: { x: -0.35, y: T + 0.4 }, weightErr: -1.8, lineErr: 0, rot: 2.5, curlSign: -1,
    stones: [{ id: 'y1', team: 'yellow', x: -0.35, y: T - 0.4 }], aimAt: 'y1',
  },
  {
    id: 'nose', group: 'Contact', title: 'Nose Hit',
    lesson: 'A takeout, hit dead-centre. At takeout speed sweeping barely changes the line — you only keep it clean. Watch how little moves.',
    kind: 'hit', target: { x: 0.3, y: T + 0.3 }, weightErr: 22, lineErr: 0.04, rot: 2.5, curlSign: 1,
    stones: [{ id: 'y1', team: 'yellow', x: 0.3, y: T + 0.3 }],
  },
  {
    id: 'raise', group: 'Contact', title: 'Raise',
    lesson: 'Bump your own red guard up into the house. Weight decides where it ends up.',
    kind: 'draw', target: { x: 0.1, y: T - 0.5 }, weightErr: -2.2, lineErr: 0, rot: 2.5, curlSign: 1,
    stones: [{ id: 'r1', team: 'red', x: 0.1, y: T - 4.2 }], aimAt: 'r1',
  },
];

// Throw Lab: a throw is only weight, line and spin.
//   weight: m past (+) / short of (−) the button, unswept
//   line:   m the throw is narrow (+, toward the curl) or wide (−) of the normal line to the button
export function sandboxScenario({ weight = -1.2, line = 0, rot = 2.5, curlSign = 1 } = {}) {
  return {
    id: 'sandbox', group: 'Throw Lab', title: 'Your Throw',
    lesson: `Weight ${weight >= 0 ? '+' : ''}${weight.toFixed(1)} m · line ${line >= 0 ? '+' : ''}${(line * 100).toFixed(0)} cm · ${rot.toFixed(1)} rotations. Same throw every attempt — experiment with sweeping.`,
    kind: 'draw', target: { x: 0, y: T }, weightErr: weight, lineErr: line, rot, curlSign, spinThrowAs: 2.5, stones: [],
  };
}
