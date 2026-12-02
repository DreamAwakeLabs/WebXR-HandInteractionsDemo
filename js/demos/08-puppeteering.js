// 08 Puppeteering: the index and middle fingertips are the feet of a tiny hero. Walk the fingers and
// the hero walks; lift both and it hops. Two platforms with a gap between them: hop across to the star.
import * as THREE from 'three'
import { Beam, Particles } from '../fx.js'
import { startPage } from '../shell.js'
import { TABLE_NOTE, Table } from '../table.js'

const PLATFORM = { width: 0.4, depth: 0.36 }
const GAP = 0.1
const HERO = { hip: 0.055, body: 0.02, head: 0.014, foot: 0.008 }
const REACH = 0.14 // metres above the table within which the fingers drive the hero
const AIR = 0.02 // both fingertips this far above the table means the hero is in the air
const FOLLOW = 0.04 // seconds of lag between the fingers and the body
const STARS = [-1, 1].map((side) => new THREE.Vector3(side * (GAP / 2 + PLATFORM.width - 0.08), 0.05, 0))

const GOLD = new THREE.Color(0xffd27a)
const DUST = new THREE.Color(0x9fc4ff)
const a = new THREE.Vector3()
const b = new THREE.Vector3()
const mid = new THREE.Vector3()

startPage({ id: '08', note: TABLE_NOTE }, ({ scene, hands }) => {
  const offset = GAP / 2 + PLATFORM.width / 2
  const table = new Table({ slabs: [-offset, offset].map((x) => ({ x, z: 0, ...PLATFORM })), reach: 0.12 })
  scene.add(table)
  const particles = new Particles(800, 0.01)
  table.add(particles)

  const skin = new THREE.MeshStandardMaterial({ color: 0xff7a59, emissive: 0xff7a59, emissiveIntensity: 0.6 })
  const hero = new THREE.Group()
  const body = new THREE.Mesh(new THREE.SphereGeometry(HERO.body, 16, 12), skin)
  const head = new THREE.Mesh(new THREE.SphereGeometry(HERO.head, 16, 12), new THREE.MeshStandardMaterial({ color: 0xffe2c4, emissive: 0xffe2c4, emissiveIntensity: 0.6 }))
  head.position.y = HERO.body + HERO.head * 0.8
  hero.add(body, head)
  hero.position.set(-offset, HERO.hip, 0)
  const feet = [0, 1].map(() => new THREE.Mesh(new THREE.SphereGeometry(HERO.foot, 10, 8), skin))
  const legs = [0, 1].map(() => new Beam(0xff7a59, 0.003))
  table.add(hero, ...feet, ...legs)

  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.02), new THREE.MeshStandardMaterial({ color: GOLD, emissive: GOLD }))
  let starAt = 1
  star.position.copy(STARS[starAt])
  table.add(star)

  // Feet start side by side under the hero and stay where they were whenever no hand is driving.
  const stance = [-0.015, 0.015].map((z) => new THREE.Vector3(-offset, 0, z))
  let airborne = false
  let falling = 0 // seconds left of a fall into the gap

  return (dt, time) => {
    table.update(hands, dt)

    // The driving hand is the one whose two fingertips are lowest over the table.
    let driver = null
    let lowest = REACH
    for (const hand of hands) {
      if (!hand.tracked) continue
      const height = Math.min(table.toLocal(hand.tips.index.position, a).y, table.toLocal(hand.tips.middle.position, b).y)
      if (height < lowest) [driver, lowest] = [hand, height]
    }

    if (falling > 0) {
      falling -= dt
      hero.position.y -= dt * 0.9
      for (const foot of feet) foot.position.y -= dt * 0.9
    } else if (driver) {
      table.toLocal(driver.tips.index.position, a)
      table.toLocal(driver.tips.middle.position, b)
      const wasAirborne = airborne
      airborne = a.y > AIR && b.y > AIR
      mid.addVectors(a, b).multiplyScalar(0.5)
      const ground = table.over(mid.x, mid.z)

      if (!ground && !airborne) {
        // Stepped into the gap: the hero drops, then comes back where it last stood.
        falling = 0.7
        particles.burst(mid.setY(0), { count: 30, speed: 0.4, color: DUST, life: 0.5 })
      } else {
        // Feet rest on the table; they cannot go through it.
        for (const [i, tip] of [a, b].entries()) stance[i].copy(tip).setY(Math.max(tip.y, 0))
        if (wasAirborne && !airborne) particles.burst(mid.setY(0), { count: 16, speed: 0.25, color: DUST, life: 0.35 })
      }
    }

    if (falling <= 0) {
      for (const [i, foot] of feet.entries()) foot.position.copy(stance[i]).y += HERO.foot
      mid.addVectors(stance[0], stance[1]).multiplyScalar(0.5)
      mid.y += HERO.hip
      if (hero.position.y < 0) hero.position.copy(mid) // back from a fall
      a.copy(hero.position)
      hero.position.lerp(mid, 1 - Math.exp(-dt / FOLLOW))
      // Face the way it is going, and stretch a little in the air.
      a.subVectors(hero.position, a).setY(0)
      if (a.length() > 0.0005) hero.rotation.y = Math.atan2(a.x, a.z)
      hero.scale.set(1, airborne ? 1.25 : 1, 1)
    }
    for (const [i, leg] of legs.entries()) leg.set(hero.position, feet[i].position)

    star.rotation.y = time * 2
    star.position.y = STARS[starAt].y + Math.sin(time * 3) * 0.008
    if (falling <= 0 && hero.position.distanceTo(star.position) < 0.06) {
      particles.burst(star.position, { count: 70, speed: 0.6, color: GOLD })
      starAt = 1 - starAt
      star.position.copy(STARS[starAt])
    }
    particles.update(dt)
  }
})
