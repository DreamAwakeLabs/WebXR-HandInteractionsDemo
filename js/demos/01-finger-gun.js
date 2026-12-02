// 01 Finger-gun: point the index finger with the thumb up, drop the thumb to fire a bolt along the finger.
import * as THREE from 'three'
import { Beam, Particles, Targets } from '../fx.js'
import { startPage } from '../shell.js'

const COOLDOWN = 0.35 // seconds between shots from one hand
const POSE_GRACE = 0.15 // seconds the pointing pose may flicker while the thumb drops
const RANGE = 8 // metres
const AIM_ASSIST = 0.07 // metres added to a target's radius
const BOLT_TIME = 0.14 // seconds a bolt stays visible

const BOLT = new THREE.Color(0xfff06a)
const origin = new THREE.Vector3()
const direction = new THREE.Vector3()
const end = new THREE.Vector3()

startPage({ id: '01' }, ({ scene, hands }) => {
  const particles = new Particles()
  const targets = new Targets(particles, {
    color: 0xff5ea8,
    positions: [
      [-1.1, 1.3, -2.8],
      [-0.5, 1.8, -3.4],
      [0, 1.35, -2.4],
      [0.5, 1.9, -3.6],
      [1.1, 1.45, -2.9],
      [0.2, 2.2, -4],
    ].map((p) => new THREE.Vector3(...p)),
  })
  scene.add(particles, targets)

  const guns = [...hands].map((hand) => {
    const aim = new Beam(0x6a8cff, 0.0015)
    const bolt = new Beam(BOLT, 0.012)
    scene.add(aim, bolt)
    return { hand, aim, bolt, armed: false, cooldown: 0, sincePose: Infinity, boltAge: Infinity }
  })

  return (dt, time) => {
    for (const gun of guns) {
      const { hand, aim, bolt } = gun
      gun.cooldown -= dt
      gun.boltAge += dt
      gun.sincePose = hand.point.active ? 0 : gun.sincePose + dt
      const posed = hand.tracked && gun.sincePose < POSE_GRACE

      if (!posed) gun.armed = false
      else if (hand.thumbUp.active) gun.armed = true

      if (posed) {
        origin.copy(hand.tips.index.position)
        hand.fingerDirection('index', direction)
      }
      // A faint line shows where the finger points while the thumb is cocked.
      aim.visible = gun.armed
      if (gun.armed) aim.set(origin, end.copy(origin).addScaledVector(direction, RANGE))

      if (gun.armed && !hand.thumbUp.active && gun.cooldown <= 0) {
        const reach = targets.hitRay(origin, direction, AIM_ASSIST) ?? RANGE
        bolt.set(origin, end.copy(origin).addScaledVector(direction, reach))
        particles.burst(origin, { count: 14, speed: 0.8, color: BOLT, life: 0.25 })
        gun.armed = false
        gun.cooldown = COOLDOWN
        gun.boltAge = 0
      }
      bolt.visible = gun.boltAge < BOLT_TIME
      bolt.material.opacity = 1 - gun.boltAge / BOLT_TIME
    }
    targets.update(dt, time)
    particles.update(dt)
  }
})
