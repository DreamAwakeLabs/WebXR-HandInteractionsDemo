// 09 Conducting: an open hand pushed palm-first sends the army marching that way, faster for a faster
// sweep. A downward chop with the edge of the hand halts it.
import * as THREE from 'three'
import { THRESHOLDS } from '../gestures.js'
import { startPage } from '../shell.js'

const COUNT = 140
const FIELD = { center: new THREE.Vector3(0, 0, -2.6), radius: 1.8 } // the army stays inside this circle on the floor
const RESPONSE = 0.12 // seconds for the army to take up a new order
const SPEED_GAIN = 0.9 // army speed per unit of hand speed
const MAX_SPEED = 2.5
const CHOP_LOCKOUT = 0.5 // seconds after a chop during which sweeps are ignored (the hand is still recovering)

const MARCH = new THREE.Color(0xffd27a)
const HALT = new THREE.Color(0xff5a5a)
const sweep = new THREE.Vector3()
const dummy = new THREE.Object3D()
const tint = new THREE.Color()

startPage({ id: '09' }, ({ scene, hands }) => {
  // Each soldier is a small cone that leans the way it marches.
  const army = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.035, 0.12, 6).translate(0, 0.06, 0),
    new THREE.MeshStandardMaterial({ emissive: 0xffffff, emissiveIntensity: 0.1 }),
    COUNT,
  )
  army.frustumCulled = false
  scene.add(army)

  // Soldiers keep their place in the formation; only the formation's centre moves.
  const soldiers = Array.from({ length: COUNT }, () => {
    const angle = Math.random() * Math.PI * 2
    const distance = Math.sqrt(Math.random()) * 0.7
    return { offset: new THREE.Vector3(Math.cos(angle) * distance, 0, Math.sin(angle) * distance), phase: Math.random() * Math.PI * 2 }
  })
  const center = FIELD.center.clone()
  const order = new THREE.Vector3() // the velocity the army was last told to take
  const velocity = new THREE.Vector3() // the velocity it has now
  let heading = 0
  let lockout = 0
  let flash = 0 // 1 right after a chop, fading to 0

  return (dt, time) => {
    lockout -= dt
    flash = Math.max(0, flash - dt * 2)

    for (const hand of hands) {
      if (hand.chop.started) {
        order.set(0, 0, 0)
        lockout = CHOP_LOCKOUT
        flash = 1
      } else if (lockout <= 0 && hand.open.active) {
        // Only the push counts: the palm has to lead, so the return stroke does not reverse the order.
        sweep.copy(hand.palm.velocity).setY(0)
        const speed = sweep.length()
        if (speed > THRESHOLDS.sweepSpeed && hand.palmNormal.dot(sweep) / speed > 0.3) order.copy(sweep).setLength(Math.min(speed * SPEED_GAIN, MAX_SPEED))
      }
    }

    velocity.lerp(order, 1 - Math.exp(-dt / RESPONSE))
    center.addScaledVector(velocity, dt)
    // At the edge of the field the army stops advancing outward and the order is cleared.
    const fromCenter = sweep.subVectors(center, FIELD.center)
    if (fromCenter.length() > FIELD.radius) {
      center.copy(FIELD.center).add(fromCenter.setLength(FIELD.radius))
      order.set(0, 0, 0)
    }

    const speed = velocity.length()
    if (speed > 0.05) heading = Math.atan2(velocity.x, velocity.z)
    tint.copy(MARCH).lerp(HALT, flash)
    soldiers.forEach((soldier, i) => {
      dummy.position.copy(center).add(soldier.offset)
      dummy.position.y = Math.abs(Math.sin(time * 9 + soldier.phase)) * 0.03 * Math.min(1, speed) // marching hop
      dummy.rotation.set(Math.min(0.5, speed * 0.25), heading, 0, 'YXZ') // lean into the march
      dummy.updateMatrix()
      army.setMatrixAt(i, dummy.matrix)
      army.setColorAt(i, tint)
    })
    army.instanceMatrix.needsUpdate = true
    army.instanceColor.needsUpdate = true
  }
})
