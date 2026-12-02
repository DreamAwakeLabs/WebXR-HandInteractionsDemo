// 02 Spell casting: hold three hand shapes in a row and each locks in a rune; the third casts.
// Fire: fist, point, open hand. Frost: open hand, peace sign, fist.
//
// The video uses crossed fingers, which joint tracking cannot tell from two fingers held together.
// The shapes here are the ones that track cleanly: fist, open hand, point, and peace sign.
import * as THREE from 'three'
import { GLOW, Particles, Projectile, Shockwave, Targets } from '../fx.js'
import { startPage } from '../shell.js'

const HOLD = 0.35 // seconds a shape must be held to lock its rune
const WINDOW = 4 // seconds allowed between runes before the sequence fades
const RAISED = 0.5 // a hand casts only when its palm is less than this far below the eyes, so a hand resting at your side adds nothing
const SLOTS = [-0.16, 0, 0.16].map((x) => new THREE.Vector3(x, 1.5, -0.85))

const SPELLS = [
  { name: 'fire', sequence: ['fist', 'point', 'open'], color: new THREE.Color(0xff7a2a) },
  { name: 'frost', sequence: ['open', 'peace', 'fist'], color: new THREE.Color(0x9fe6ff) },
]
const PLAIN = new THREE.Color(0xddb485)
const FIZZLE = new THREE.Color(0x8a8f9c)
const v = new THREE.Vector3()

/** One glyph per shape, drawn as strokes: a ring, a fan of five rays, an arrow, a V. */
const GLYPHS = {
  fist: (c) => c.arc(64, 64, 34, 0, Math.PI * 2),
  open: (c) => [-60, -30, 0, 30, 60].forEach((deg) => (c.moveTo(64, 104), c.lineTo(64 + Math.sin((deg * Math.PI) / 180) * 76, 104 - Math.cos((deg * Math.PI) / 180) * 76))),
  point: (c) => (c.moveTo(64, 108), c.lineTo(64, 20), c.moveTo(40, 46), c.lineTo(64, 20), c.lineTo(88, 46)),
  peace: (c) => (c.moveTo(34, 22), c.lineTo(64, 106), c.lineTo(94, 22)),
}

const SHAPES = Object.keys(GLYPHS)

function glyphTexture(shape) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 128, height: 128 })
  const c = canvas.getContext('2d')
  Object.assign(c, { strokeStyle: '#fff', lineWidth: 11, lineCap: 'round', lineJoin: 'round' })
  c.beginPath()
  GLYPHS[shape](c)
  c.stroke()
  return new THREE.CanvasTexture(canvas)
}

startPage(
  {
    id: '02',
    note: 'Raise a hand to cast. Fire: fist, point, open hand. Frost: open hand, peace sign, fist. Hold each shape until its rune lights. (Crossed fingers do not track reliably, so these four shapes stand in.)',
  },
  ({ scene, hands, camera }) => {
    const particles = new Particles()
    const targets = new Targets(particles, {
      color: 0xb16cff,
      positions: [
        [-1.2, 1.4, -2.6],
        [-0.5, 1.9, -3.2],
        [0.4, 1.3, -2.4],
        [1.1, 1.7, -3],
        [0, 2.2, -3.6],
      ].map((p) => new THREE.Vector3(...p)),
    })
    scene.add(particles, targets)

    const textures = Object.fromEntries(SHAPES.map((shape) => [shape, glyphTexture(shape)]))
    const runes = SLOTS.map((position) => {
      const rune = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.13), new THREE.MeshBasicMaterial({ ...GLOW }))
      rune.position.copy(position)
      rune.visible = false
      scene.add(rune)
      return rune
    })

    const holds = [...hands].map((hand) => ({ hand, shape: undefined, time: 0 }))
    let sequence = [] // shapes locked so far
    let sinceLock = 0
    let spent = null // the last shape used; it has to be let go before it can count again
    let projectiles = []
    let waves = []

    function clear(color) {
      for (const rune of runes) {
        if (rune.visible) particles.burst(rune.position, { count: 40, speed: 0.8, color, life: 0.5 })
        rune.visible = false
      }
      sequence = []
    }

    function cast(spell, hand) {
      if (spell.name === 'fire') {
        // A fireball along the open palm.
        const ball = new Projectile(v.copy(hand.palm.position).addScaledVector(hand.palmNormal, 0.1), hand.palmNormal, { radius: 0.12, speed: 7, color: spell.color, trail: 0.7 })
        scene.add(ball)
        projectiles.push(ball)
      } else {
        // A ring of frost outward from the closed fist, with a flurry of flakes.
        const wave = new Shockwave(hand.palm.position, { color: spell.color, speed: 2.5 })
        scene.add(wave)
        waves.push(wave)
        particles.burst(hand.palm.position, { count: 260, speed: 2.2, color: spell.color, life: 1.4 })
      }
    }

    return (dt, time) => {
      // The shape being held: the longest-held one on either raised hand that is not the one just used.
      // Each hand's hold is timed here, from when the shape is made with the hand up.
      let held = null
      let stillSpent = false
      for (const hold of holds) {
        const { hand } = hold
        const raised = hand.tracked && hand.palm.position.y > camera.position.y - RAISED
        const shape = raised ? SHAPES.find((name) => hand[name].active) : undefined
        hold.time = shape && shape === hold.shape ? hold.time + dt : 0
        hold.shape = shape
        if (!shape) continue
        if (shape === spent) stillSpent = true
        else if (!held || hold.time > held.time) held = hold
      }
      if (!stillSpent) spent = null

      sinceLock += dt
      if (sequence.length && sinceLock > WINDOW) clear(FIZZLE)

      const next = runes[sequence.length]
      if (held && held.time >= HOLD) {
        sequence.push(held.shape)
        spent = held.shape
        sinceLock = 0
        next.material.map = textures[held.shape]
        next.material.color.copy(PLAIN)
        next.material.opacity = 1
        next.scale.setScalar(1.5) // pops, then settles
        next.visible = true
        if (sequence.length === runes.length) {
          const spell = SPELLS.find((s) => s.sequence.every((shape, i) => shape === sequence[i]))
          if (spell) cast(spell, held.hand)
          clear(spell?.color ?? FIZZLE)
        }
      } else if (held) {
        // The coming rune fades in while its shape is held, so the user sees it registering.
        next.material.map = textures[held.shape]
        next.material.color.copy(PLAIN)
        next.material.opacity = 0.6 * (held.time / HOLD)
        next.scale.setScalar(1)
        next.visible = true
      } else next.visible = false
      for (const rune of runes) rune.scale.lerp(v.set(1, 1, 1), 1 - Math.exp(-dt * 10))

      projectiles = projectiles.filter((ball) => {
        const flying = ball.update(dt, particles)
        const hit = targets.hit(ball.position, ball.radius + 0.1)
        if (hit || !flying) particles.burst(ball.position, { count: 120, speed: 2.5, color: ball.material.color })
        return flying
      })
      waves = waves.filter((wave) => {
        for (const target of targets.children) if (target.position.distanceTo(wave.position) < wave.radius) targets.hit(target.position)
        return wave.update(dt)
      })

      targets.update(dt, time)
      particles.update(dt)
    }
  },
)
