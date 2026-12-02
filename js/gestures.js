// Gesture library: reads the 25 hand joints each frame (WebXR Hand Input) and turns them into
// named values and flags. Every demo and the debug page read hands through this module.
//
// Joint data comes from Three's renderer.xr.getHand(i), which fills hand.joints[name] with
// groups posed in the session's reference space. All positions and directions here are in
// that space, in metres.
import * as THREE from 'three'

/**
 * Every threshold in one place. Distances in metres, speeds in metres per second, curl 0..1.
 * Each gesture has an "on" and an "off" value so it does not flicker at the edge.
 * Any value can be overridden from the URL for tuning in the headset, e.g. ?fistOn=0.7&pinchOn=0.02
 */
export const THRESHOLDS = {
  // Thumb tip to fingertip distance.
  pinchOn: 0.018,
  pinchOff: 0.035,
  // Finger curl (0 straight, 1 fully curled). A finger is extended below curlExtended, curled above curlCurled.
  curlExtended: 0.3,
  curlCurled: 0.6,
  // Sum of the bend at the three finger knuckles (two for the thumb) that counts as fully curled, in radians.
  fullCurl: 3.4,
  fullCurlThumb: 1.3,
  // Fist: the curl of the least curled of the four fingers, so a pointing hand is not a fist.
  fistOn: 0.55,
  fistOff: 0.4,
  // Open palm: the highest curl among the four fingers.
  openOn: 0.25,
  openOff: 0.4,
  // Thumb out to the side (thumb tip to the index knuckle, as a fraction of hand size).
  thumbOutOn: 0.85,
  thumbOutOff: 0.65,
  // Chop: the hand moving down edge-first at this speed, with little sideways motion.
  chopOn: 1.4,
  chopOff: 0.6,
  // Sweep: an open hand pushing palm-first counts as a sweep above this speed.
  sweepSpeed: 0.6,
  // Snap: thumb and middle fingertip pressed together, then apart by snapRelease within snapWindow seconds.
  snapContact: 0.02,
  snapRelease: 0.04,
  snapWindow: 0.12,
  // Flick: index curled with its tip within flickLoad of the thumb tip, then beyond flickRelease
  // within flickWindow seconds of leaving. Timed rather than measured as a speed, because the whole
  // motion lasts only a few frames.
  flickLoad: 0.04,
  flickRelease: 0.08,
  flickWindow: 0.12,
  // Throw: palm speed that counts as a throwing motion.
  throwSpeed: 1.2,
  // Clap: palms closer than clapDistance after closing faster than clapSpeed. Re-arms beyond clapRearm.
  clapDistance: 0.09,
  clapSpeed: 0.7,
  clapRearm: 0.18,
  // Two hands: palms count as facing each other when both face the other hand at least this much (cosine).
  facingOn: 0.6,
  facingOff: 0.4,
  // Smoothing time for velocities, in seconds.
  velocitySmoothing: 0.06,
}

for (const [key, value] of new URLSearchParams(globalThis.location?.search ?? '')) {
  if (key in THRESHOLDS && value !== '' && Number.isFinite(Number(value))) THRESHOLDS[key] = Number(value)
}

export const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky']
const LONG_FINGERS = FINGERS.slice(1)

/** Joint names per finger, base to tip (WebXR Hand Input, XRHandJoint). */
const CHAIN = {
  thumb: ['thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip'],
  ...Object.fromEntries(
    LONG_FINGERS.map((f) => [
      f,
      ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'].map((part) => `${f}-finger-${part}`),
    ]),
  ),
}

const clamp01 = (x) => Math.min(1, Math.max(0, x))
const a = new THREE.Vector3()
const b = new THREE.Vector3()
const delta = new THREE.Vector3() // Tracked only: callers pass `a` or `b` in as `next`

/** on/off threshold pair → boolean that keeps its last state inside the band. */
const hysteresis = (was, value, on, off) => (on > off ? (was ? value > off : value > on) : was ? value < off : value < on)

/** Exponentially smoothed velocity of a point. */
class Tracked {
  position = new THREE.Vector3()
  velocity = new THREE.Vector3()
  #seen = false

  update(next, dt) {
    if (this.#seen && dt > 0) {
      delta.subVectors(next, this.position).divideScalar(dt)
      this.velocity.lerp(delta, 1 - Math.exp(-dt / THRESHOLDS.velocitySmoothing))
    }
    this.position.copy(next)
    this.#seen = true
  }

  reset() {
    this.velocity.set(0, 0, 0)
    this.#seen = false
  }
}

/**
 * A boolean gesture with its timing. `active` is the state this frame, `started` and `ended` are true
 * for the one frame it changed, `heldFor` is seconds in the current state.
 */
class Flag {
  active = false
  started = false
  ended = false
  heldFor = 0

  set(next, dt) {
    this.started = next && !this.active
    this.ended = !next && this.active
    this.heldFor = next === this.active ? this.heldFor + dt : 0
    this.active = next
  }
}

export class Hand {
  /** 'left' or 'right' */
  handedness
  /** True when the runtime gave a full set of joint poses this frame. */
  tracked = false
  /** Three's hand group for this hand, set while an input source is connected. */
  source = null

  /** Centre of the palm, with smoothed velocity. */
  palm = new Tracked()
  /** Unit vector pointing out of the palm. */
  palmNormal = new THREE.Vector3(0, -1, 0)
  /** Unit vector from the wrist toward the knuckles. */
  forward = new THREE.Vector3(0, 0, -1)
  /** Fingertips with smoothed velocity: tips.index.position, tips.index.velocity. */
  tips = Object.fromEntries(FINGERS.map((f) => [f, new Tracked()]))
  /** Curl per finger, 0 straight to 1 fully curled. */
  curl = Object.fromEntries(FINGERS.map((f) => [f, 0]))
  /** Per finger: curl below THRESHOLDS.curlExtended. */
  extended = Object.fromEntries(FINGERS.map((f) => [f, false]))
  /** Per finger: curl above THRESHOLDS.curlCurled. */
  curled = Object.fromEntries(FINGERS.map((f) => [f, false]))
  /** Thumb tip to each fingertip, in metres. touch.index is the pinch distance. */
  touch = Object.fromEntries(LONG_FINGERS.map((f) => [f, Infinity]))
  /** Mean curl of the four fingers. */
  fistAmount = 0
  /** Wrist to middle knuckle, in metres. Used to scale thresholds to the hand. */
  size = 0.09
  /** Thumb tip to index knuckle as a fraction of hand size: large when the thumb sticks out. */
  thumbOut = 0

  /** Thumb and index tips together. */
  pinch = new Flag()
  /** All four fingers curled (judged by the straightest one). */
  fist = new Flag()
  /** All four fingers straight. */
  open = new Flag()
  /** Thumb held away from the index finger. */
  thumbUp = new Flag()
  /** Index finger straight with the other three fingers curled. */
  point = new Flag()
  /** Index and middle fingers straight, ring and pinky curled. */
  peace = new Flag()
  /** The hand moving down fast, edge first. */
  chop = new Flag()
  /** Midpoint of the thumb and index tips: where a pinch holds something. */
  pinchPoint = new THREE.Vector3()
  /** True for one frame when the middle finger slips off the thumb fast. */
  snap = new Flag()
  /** Seconds since the thumb and middle fingertips last touched. */
  sinceMiddleContact = Infinity
  /** True for one frame when the index finger whips out from behind the thumb. */
  flick = new Flag()
  /** Set at a flick: the way the index finger points, scaled by how fast it left the thumb (metres per second). */
  flickVelocity = new THREE.Vector3()
  /** The fastest palm velocity of the last moments, for releasing a throw. */
  peakVelocity = new THREE.Vector3()

  #contactHeld = 0
  #sinceLoaded = Infinity
  #loaded = false
  #peakAge = 0

  constructor(handedness) {
    this.handedness = handedness
  }

  /** Position of a joint by its WebXR name, or null when the hand is not tracked. */
  joint(name) {
    const joint = this.source?.joints[name]
    return joint?.visible ? joint.position : null
  }

  /** Unit direction a finger points: knuckle to tip. Writes into `target`. */
  fingerDirection(finger, target) {
    const chain = CHAIN[finger]
    return target.subVectors(this.joint(chain.at(-1)), this.joint(chain[1])).normalize()
  }

  update(dt) {
    const wrist = this.joint('wrist')
    const indexKnuckle = this.joint('index-finger-phalanx-proximal')
    const middleKnuckle = this.joint('middle-finger-phalanx-proximal')
    const pinkyKnuckle = this.joint('pinky-finger-phalanx-proximal')
    this.tracked = Boolean(wrist && indexKnuckle && middleKnuckle && pinkyKnuckle && FINGERS.every((f) => this.joint(CHAIN[f].at(-1))))

    if (!this.tracked) {
      this.palm.reset()
      for (const f of FINGERS) this.tips[f].reset()
      for (const flag of [this.pinch, this.fist, this.open, this.thumbUp, this.point, this.peace, this.chop, this.snap, this.flick]) flag.set(false, dt)
      this.peakVelocity.set(0, 0, 0)
      this.sinceMiddleContact = this.#sinceLoaded = Infinity
      this.#contactHeld = 0
      this.#loaded = false
      return
    }

    // Palm frame. The normal comes from the knuckle positions, so it does not depend on how a
    // runtime orients its joint axes. The cross product flips with handedness.
    this.size = wrist.distanceTo(middleKnuckle)
    this.forward.subVectors(middleKnuckle, wrist).normalize()
    this.palmNormal.crossVectors(a.subVectors(indexKnuckle, wrist), b.subVectors(pinkyKnuckle, wrist)).normalize()
    if (this.handedness === 'left') this.palmNormal.negate()
    this.palm.update(a.addVectors(wrist, middleKnuckle).multiplyScalar(0.5), dt)

    for (const f of FINGERS) {
      this.tips[f].update(this.joint(CHAIN[f].at(-1)), dt)
      this.curl[f] = this.#curlOf(f)
      this.extended[f] = this.curl[f] < THRESHOLDS.curlExtended
      this.curled[f] = this.curl[f] > THRESHOLDS.curlCurled
    }
    for (const f of LONG_FINGERS) this.touch[f] = this.tips.thumb.position.distanceTo(this.tips[f].position)

    const curls = LONG_FINGERS.map((f) => this.curl[f])
    this.fistAmount = curls.reduce((sum, c) => sum + c, 0) / curls.length
    this.thumbOut = this.tips.thumb.position.distanceTo(indexKnuckle) / this.size

    const T = THRESHOLDS
    this.pinch.set(hysteresis(this.pinch.active, this.touch.index, T.pinchOn, T.pinchOff), dt)
    this.fist.set(hysteresis(this.fist.active, Math.min(...curls), T.fistOn, T.fistOff), dt)
    this.open.set(hysteresis(this.open.active, Math.max(...curls), T.openOn, T.openOff), dt)
    this.thumbUp.set(hysteresis(this.thumbUp.active, this.thumbOut, T.thumbOutOn, T.thumbOutOff), dt)
    this.point.set(this.extended.index && this.curled.middle && this.curled.ring && this.curled.pinky, dt)
    this.peace.set(this.extended.index && this.extended.middle && this.curled.ring && this.curled.pinky, dt)
    this.pinchPoint.addVectors(this.tips.thumb.position, this.tips.index.position).multiplyScalar(0.5)

    // Chop: mostly vertical, downward, with the palm facing sideways rather than at the floor.
    const { x, y, z } = this.palm.velocity
    const edgeFirst = Math.abs(this.palmNormal.y) < 0.6 && -y > 1.5 * Math.hypot(x, z)
    this.chop.set(edgeFirst && hysteresis(this.chop.active, -y, T.chopOn, T.chopOff), dt)

    // Snap: contact, then a fast release that leaves the middle finger curled into the palm
    // (opening the hand also separates the fingertips, but leaves the finger straight).
    if (this.touch.middle < T.snapContact) {
      this.#contactHeld += dt
      this.sinceMiddleContact = 0
    } else this.sinceMiddleContact += dt
    const apart = this.touch.middle > T.snapRelease
    this.snap.set(apart && this.#contactHeld > 0.03 && this.sinceMiddleContact < T.snapWindow && !this.extended.middle, dt)
    if (apart) this.#contactHeld = 0

    // Flick: loaded while the curled index tip sits against the thumb, fired when it gets clear fast.
    if (this.touch.index < T.flickLoad && this.curled.index) {
      this.#loaded = true
      this.#sinceLoaded = 0
    } else this.#sinceLoaded += dt
    const clear = this.touch.index > T.flickRelease
    const flicked = clear && this.#loaded && this.#sinceLoaded < T.flickWindow && !this.curled.index
    if (flicked) this.fingerDirection('index', this.flickVelocity).multiplyScalar((T.flickRelease - T.flickLoad) / this.#sinceLoaded)
    if (clear) this.#loaded = false
    this.flick.set(flicked, dt)

    this.#peakAge += dt
    if (this.palm.velocity.lengthSq() >= this.peakVelocity.lengthSq() || this.#peakAge > 0.12) {
      this.peakVelocity.copy(this.palm.velocity)
      this.#peakAge = 0
    }
  }

  /** Total bend along a finger's knuckles, as a fraction of a full curl. */
  #curlOf(finger) {
    const points = CHAIN[finger].map((name) => this.joint(name))
    let bend = 0
    for (let i = 1; i < points.length - 1; i++) {
      bend += a.subVectors(points[i], points[i - 1]).angleTo(b.subVectors(points[i + 1], points[i]))
    }
    return clamp01(bend / (finger === 'thumb' ? THRESHOLDS.fullCurlThumb : THRESHOLDS.fullCurl))
  }
}

/** Both hands plus the values that need two of them. */
export class Hands {
  left = new Hand('left')
  right = new Hand('right')
  /** True when both hands are tracked; the two-hand values below are only meaningful then. */
  both = false
  /** Distance between the palm centres, in metres. */
  distance = Infinity
  /** How fast the palms approach each other, in metres per second. Negative when moving apart. */
  closingSpeed = 0
  /** Midpoint between the palms. */
  center = new THREE.Vector3()
  /** Palms turned toward each other. */
  facing = new Flag()
  /** True for one frame when the palms come together fast. */
  clap = new Flag()

  #peakClosing = 0
  #clapArmed = true

  /** @param {THREE.WebGLRenderer} renderer @param {THREE.Object3D} parent where the hand groups are added */
  constructor(renderer, parent) {
    for (const index of [0, 1]) {
      const source = renderer.xr.getHand(index)
      parent.add(source)
      source.addEventListener('connected', ({ data }) => {
        if (data.hand && this[data.handedness]) this[data.handedness].source = source
      })
      source.addEventListener('disconnected', () => {
        for (const hand of this) if (hand.source === source) hand.source = null
      })
    }
  }

  *[Symbol.iterator]() {
    yield this.left
    yield this.right
  }

  update(dt) {
    for (const hand of this) hand.update(dt)
    const { left, right } = this
    this.both = left.tracked && right.tracked
    if (!this.both) {
      this.distance = Infinity
      this.closingSpeed = this.#peakClosing = 0
      this.facing.set(false, dt)
      this.clap.set(false, dt)
      return
    }
    const between = a.subVectors(right.palm.position, left.palm.position)
    this.distance = between.length()
    between.normalize()
    this.closingSpeed = b.subVectors(left.palm.velocity, right.palm.velocity).dot(between)
    this.center.addVectors(left.palm.position, right.palm.position).multiplyScalar(0.5)
    const facing = Math.min(left.palmNormal.dot(between), -right.palmNormal.dot(between))
    this.facing.set(hysteresis(this.facing.active, facing, THRESHOLDS.facingOn, THRESHOLDS.facingOff), dt)

    // Clap: the closing speed is remembered briefly, because the hands have slowed by the time they meet.
    this.#peakClosing = Math.max(this.closingSpeed, this.#peakClosing - dt * 5)
    if (this.distance > THRESHOLDS.clapRearm) this.#clapArmed = true
    const clapped = this.#clapArmed && this.distance < THRESHOLDS.clapDistance && this.#peakClosing > THRESHOLDS.clapSpeed
    if (clapped) this.#clapArmed = false
    this.clap.set(clapped, dt)
  }
}
