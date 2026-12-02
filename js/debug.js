// Debug page: live gesture values for both hands on a panel inside the session, for tuning the
// thresholds in gestures.js. Append ?name=value to the URL to try a threshold without redeploying.
import { TextPanel } from './fx.js'
import { FINGERS, THRESHOLDS } from './gestures.js'
import { startPage } from './shell.js'

const n = (x, digits = 2) => (Number.isFinite(x) ? x.toFixed(digits) : '--')
const vec = (v) => `${n(v.x, 1)} ${n(v.y, 1)} ${n(v.z, 1)}`
const on = (flag, label) => (flag.active ? `[${label} ${n(flag.heldFor, 1)}s]` : ` ${label} `)

const handLines = (hand) =>
  hand.tracked
    ? [
        { text: `${hand.handedness} hand`, title: true },
        `${on(hand.pinch, 'PINCH')} ${on(hand.fist, 'FIST')} ${on(hand.open, 'OPEN')} ${on(hand.thumbUp, 'THUMB')} ${on(hand.point, 'POINT')} ${on(hand.chop, 'CHOP')}`,
        `curl  ${FINGERS.map((f) => `${f[0].toUpperCase()} ${n(hand.curl[f])}`).join('  ')}`,
        `fist ${n(hand.fistAmount)}   thumb out ${n(hand.thumbOut)}   size ${n(hand.size * 100, 1)} cm`,
        `thumb to  I ${n(hand.touch.index * 100, 1)}  M ${n(hand.touch.middle * 100, 1)}  R ${n(hand.touch.ring * 100, 1)}  P ${n(hand.touch.pinky * 100, 1)} cm`,
        `palm normal ${vec(hand.palmNormal)}   speed ${n(hand.palm.velocity.length())} m/s`,
        `index tip speed ${n(hand.tips.index.velocity.length())} m/s`,
      ]
    : [{ text: `${hand.handedness} hand`, title: true }, 'not tracked']

startPage(
  {
    title: 'Gesture debug',
    instruction: 'Live values from the gesture library. Hold a pose and read the numbers.',
    showJoints: true,
  },
  ({ scene, hands }) => {
    const panel = new TextPanel({ width: 1.1, height: 1.0, fontSize: 0.022, font: 'ui-monospace, Menlo, monospace' })
    panel.position.set(0.3, 1.35, -1.3)
    scene.add(panel)
    const thresholds = Object.entries(THRESHOLDS).map(([key, value]) => `${key} ${value}`)
    let sinceDraw = 1

    return (dt) => {
      // Redrawing the canvas every frame is wasteful; ten times a second reads fine.
      sinceDraw += dt
      if (sinceDraw < 0.1) return
      sinceDraw = 0
      panel.draw([
        ...handLines(hands.left),
        ...handLines(hands.right),
        { text: 'two hands', title: true },
        hands.both
          ? `${on(hands.facing, 'FACING')}  apart ${n(hands.distance * 100, 1)} cm   closing ${n(hands.closingSpeed)} m/s`
          : 'need both hands',
        { text: 'thresholds', title: true },
        ...thresholds.flatMap((_, i) => (i % 4 ? [] : [thresholds.slice(i, i + 4).join('   ')])),
      ])
    }
  },
)
