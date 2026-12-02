// 07 Flick: curl the index finger behind the thumb next to the puck and flick. The puck slides across
// the table; get it through the gap at the far end to score.
import * as THREE from 'three'
import { Particles, TextPanel } from '../fx.js'
import { Physics } from '../physics.js'
import { startPage } from '../shell.js'
import { TABLE_NOTE, Table } from '../table.js'

const BOARD = { width: 0.7, depth: 1.1 }
const GOAL_WIDTH = 0.24
const RAIL = { thickness: 0.02, height: 0.03 }
const PUCK = { radius: 0.025, height: 0.012 }
const SPAWN = new THREE.Vector3(0, PUCK.height / 2, BOARD.depth / 2 - 0.14)
const REACH = 0.09 // metres from the thumb tip to the puck's centre for a flick to connect
const SPEED = { gain: 1.5, min: 1.2, max: 5 } // puck speed from how fast the finger left the thumb, metres per second
const IDLE_RESET = 2.5 // seconds the puck may sit still away from the start before it comes back

const tip = new THREE.Vector3()
const push = new THREE.Vector3()

startPage({ id: '07', note: TABLE_NOTE }, ({ scene, hands }) => {
  // Physics runs in table space, so moving the table moves the whole game.
  const physics = new Physics()
  const table = new Table({ slabs: [{ x: 0, z: 0, ...BOARD }], reach: BOARD.depth / 2 - 0.2 })
  scene.add(table)
  physics.add(table.tops[0], { mass: 0, friction: 0.15 })

  const railMaterial = new THREE.MeshStandardMaterial({ color: 0x6fb7ff, emissive: 0x6fb7ff, emissiveIntensity: 0.5 })
  const rail = (width, depth, x, z) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, RAIL.height, depth), railMaterial)
    mesh.position.set(x, RAIL.height / 2, z)
    table.add(mesh)
    physics.add(mesh, { mass: 0, restitution: 0.6 })
  }
  const side = BOARD.width / 2 - RAIL.thickness / 2
  const far = -BOARD.depth / 2 + RAIL.thickness / 2
  const wing = (BOARD.width - GOAL_WIDTH) / 2 // far rail on each side of the goal
  rail(RAIL.thickness, BOARD.depth, -side, 0)
  rail(RAIL.thickness, BOARD.depth, side, 0)
  rail(wing, RAIL.thickness, -(GOAL_WIDTH + wing) / 2, far)
  rail(wing, RAIL.thickness, (GOAL_WIDTH + wing) / 2, far)
  rail(BOARD.width, RAIL.thickness, 0, BOARD.depth / 2 - RAIL.thickness / 2)

  // Goal posts mark the gap.
  const postMaterial = new THREE.MeshStandardMaterial({ color: 0xffd27a, emissive: 0xffd27a, emissiveIntensity: 0.8 })
  for (const x of [-GOAL_WIDTH / 2, GOAL_WIDTH / 2]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.12), postMaterial)
    post.position.set(x, 0.06, far)
    table.add(post)
  }

  const puck = new THREE.Mesh(
    new THREE.CylinderGeometry(PUCK.radius, PUCK.radius, PUCK.height, 24),
    new THREE.MeshStandardMaterial({ color: 0xff7a59, emissive: 0xff7a59 }),
  )
  puck.position.copy(SPAWN)
  table.add(puck)
  const body = physics.add(puck, { mass: 0.05, friction: 0.15, restitution: 0.5, fast: true })
  body.setLinearDamping(0.5)
  body.setAngularDamping(2)

  const particles = new Particles(600)
  table.add(particles)

  let goals = 0
  const score = new TextPanel({ width: 0.3, height: TextPanel.heightFor(1, 0) })
  score.position.set(0, 0.25, far - 0.1)
  score.draw([{ text: 'Goals: 0', title: true }])
  table.add(score)

  let idle = 0

  return (dt) => {
    table.update(hands, dt)

    let inReach = false
    for (const hand of hands) {
      if (!hand.tracked) continue
      // The thumb is the anchor: it stays next to the puck while the index finger whips past.
      table.toLocal(hand.tips.thumb.position, tip)
      const near = Math.hypot(tip.x - puck.position.x, tip.z - puck.position.z) < REACH && Math.abs(tip.y) < 0.1
      inReach ||= near
      if (!near || !hand.flick.started) continue
      // The puck goes the way the finger ends up pointing, along the table.
      push.copy(hand.flickVelocity).setY(0)
      body.setLinvel(push.setLength(THREE.MathUtils.clamp(push.length() * SPEED.gain, SPEED.min, SPEED.max)), true)
    }
    // The puck lights up when a thumb is close enough for a flick to connect.
    puck.material.emissiveIntensity = inReach ? 1 : 0.35

    physics.step(dt)

    const { x, y, z } = puck.position
    const scored = z < far - PUCK.radius && Math.abs(x) < GOAL_WIDTH / 2
    if (scored) {
      goals++
      score.draw([{ text: `Goals: ${goals}`, title: true }])
      particles.burst(puck.position, { count: 80, speed: 1.2, color: postMaterial.color })
    }
    const speed = body.linvel()
    idle = Math.hypot(speed.x, speed.z) < 0.02 && puck.position.distanceTo(SPAWN) > 0.05 ? idle + dt : 0
    if (scored || y < -0.2 || idle > IDLE_RESET) {
      physics.place(puck, SPAWN)
      idle = 0
    }
    particles.update(dt)
  }
})
