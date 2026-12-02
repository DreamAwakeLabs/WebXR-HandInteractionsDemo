// 05 Squeeze to charge: hold a fist to charge, open the hand to fire a blast along the palm.
// A longer hold gives a bigger, faster blast with a wider reach.
import * as THREE from 'three'
import { GLOW, Particles, Targets } from '../fx.js'
import { startPage } from '../shell.js'

const CHARGE_TIME = 2.5 // seconds of fist for a full charge
const DECAY = 1.2 // charge lost per second while the hand is neither a fist nor open
const MIN_CHARGE = 0.08 // below this an open hand does nothing, so a brief clench cannot fire
const RANGE = 8 // metres a blast travels

const COOL = new THREE.Color(0x49b6ff)
const HOT = new THREE.Color(0xffc46b)
const v = new THREE.Vector3()

startPage({ id: '05' }, ({ scene, hands }) => {
  const particles = new Particles()
  const targets = new Targets(particles, {
    positions: [
      [-0.9, 1.5, -2.6],
      [-0.3, 1.9, -3.2],
      [0.35, 1.4, -2.8],
      [0.9, 1.75, -3.4],
      [0.1, 1.15, -2.2],
    ].map((p) => new THREE.Vector3(...p)),
  })
  scene.add(particles, targets)

  const glow = () =>
    new THREE.Mesh(
      new THREE.SphereGeometry(1, 24, 16),
      new THREE.MeshBasicMaterial({ color: COOL, opacity: 0.85, ...GLOW }),
    )

  // One charge state per hand: the orb that grows in the fist, and the charge level 0..1.
  const chargers = [...hands].map((hand) => {
    const orb = glow()
    orb.visible = false
    scene.add(orb)
    return { hand, orb, charge: 0 }
  })
  const blasts = []

  function fire(hand, charge) {
    const mesh = glow()
    const color = COOL.clone().lerp(HOT, charge)
    mesh.material.color.copy(color)
    mesh.scale.setScalar(0.03 + 0.15 * charge)
    mesh.position.copy(hand.palm.position).addScaledVector(hand.palmNormal, 0.1)
    scene.add(mesh)
    blasts.push({ mesh, color, charge, direction: hand.palmNormal.clone(), speed: 4 + 9 * charge, travelled: 0 })
    particles.burst(mesh.position, { count: 20 + 160 * charge, speed: 1 + 3 * charge, color, life: 0.5 })
  }

  return (dt, time) => {
    for (const charger of chargers) {
      const { hand, orb } = charger
      if (hand.fist.active) charger.charge = Math.min(1, charger.charge + dt / CHARGE_TIME)
      else if (hand.open.active && charger.charge > MIN_CHARGE) {
        fire(hand, charger.charge)
        charger.charge = 0
      } else charger.charge = Math.max(0, charger.charge - dt * DECAY)

      orb.visible = hand.tracked && charger.charge > 0
      if (!orb.visible) continue
      const color = orb.material.color.copy(COOL).lerp(HOT, charger.charge)
      orb.position.copy(hand.palm.position)
      orb.scale.setScalar(0.025 + 0.05 * charger.charge + Math.random() * 0.005 * charger.charge)
      // Sparks pulled into the fist, more of them as the charge grows.
      if (hand.fist.active && Math.random() < 0.3 + charger.charge) {
        v.randomDirection().multiplyScalar(0.18)
        particles.emit(v.clone().add(orb.position), v.multiplyScalar(-3.2), color, 0.3)
      }
    }

    for (let i = blasts.length - 1; i >= 0; i--) {
      const blast = blasts[i]
      const step = blast.speed * dt
      blast.mesh.position.addScaledVector(blast.direction, step)
      blast.travelled += step
      particles.emit(blast.mesh.position, v.randomDirection().multiplyScalar(0.4), blast.color, 0.25 + 0.5 * blast.charge)
      // Reach grows with charge, so a full blast clears targets a weak one would pass between.
      targets.hit(blast.mesh.position, blast.mesh.scale.x + 0.25 * blast.charge)
      if (blast.travelled < RANGE) continue
      particles.burst(blast.mesh.position, { count: 30 + 120 * blast.charge, speed: 1.5 + 2.5 * blast.charge, color: blast.color })
      scene.remove(blast.mesh)
      blast.mesh.geometry.dispose()
      blast.mesh.material.dispose()
      blasts.splice(i, 1)
    }

    targets.update(dt, time)
    particles.update(dt)
  }
})
