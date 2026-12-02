// 05 Squeeze to charge: hold a fist to charge, open the hand to fire a blast along the palm.
// A longer hold gives a bigger, faster blast with a wider reach.
import * as THREE from 'three'
import { Particles, Projectile, Targets, glowSphere } from '../fx.js'
import { startPage } from '../shell.js'

const CHARGE_TIME = 2.5 // seconds of fist for a full charge
const DECAY = 1.2 // charge lost per second while the hand is neither a fist nor open
const MIN_CHARGE = 0.08 // below this an open hand does nothing, so a brief clench cannot fire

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

  // One charge state per hand: the orb that grows in the fist, and the charge level 0..1.
  const chargers = [...hands].map((hand) => {
    const orb = glowSphere(COOL)
    orb.visible = false
    scene.add(orb)
    return { hand, orb, charge: 0 }
  })
  let blasts = []

  function fire(hand, charge) {
    const color = COOL.clone().lerp(HOT, charge)
    const blast = new Projectile(v.copy(hand.palm.position).addScaledVector(hand.palmNormal, 0.1), hand.palmNormal, {
      radius: 0.03 + 0.15 * charge,
      speed: 4 + 9 * charge,
      trail: 0.25 + 0.5 * charge,
      color,
    })
    blast.charge = charge
    scene.add(blast)
    blasts.push(blast)
    particles.burst(blast.position, { count: 20 + 160 * charge, speed: 1 + 3 * charge, color, life: 0.5 })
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

    blasts = blasts.filter((blast) => {
      const flying = blast.update(dt, particles)
      // Reach grows with charge, so a full blast clears targets a weak one would pass between.
      targets.hit(blast.position, blast.radius + 0.25 * blast.charge)
      if (!flying) particles.burst(blast.position, { count: 30 + 120 * blast.charge, speed: 1.5 + 2.5 * blast.charge, color: blast.material.color })
      return flying
    })

    targets.update(dt, time)
    particles.update(dt)
  }
})
