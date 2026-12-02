// 06 Two-hand shaping: hold both palms facing each other and a snowball forms between them. Press the
// hands closer to pack it smaller and brighter. Take the hands apart and it stays in one of them;
// throw it, and a tighter ball flies faster.
import * as THREE from 'three'
import { THRESHOLDS } from '../gestures.js'
import { Particles, Targets } from '../fx.js'
import { Physics } from '../physics.js'
import { startPage } from '../shell.js'

const FORM_RANGE = 0.3 // metres between palms within which a ball forms
const FORM_TIME = 0.8 // seconds until the ball holds together
const GAP = { loose: 0.24, tight: 0.09 } // palm distance for an unpacked and a fully packed ball
const RADIUS = { loose: 0.1, tight: 0.045 }
const SPEED_BOOST = 1.5 // a fully packed ball leaves this much faster than the hand
const BALL_LIFE = 6

const SNOW = new THREE.Color(0xdff3ff)
const v = new THREE.Vector3()

startPage({ id: '06' }, ({ scene, hands }) => {
  const physics = new Physics()
  const floor = new THREE.Mesh(new THREE.BoxGeometry(30, 0.2, 30))
  floor.position.y = -0.1
  physics.add(floor, { mass: 0 })

  const particles = new Particles()
  const targets = new Targets(particles, {
    color: 0xff8a5c,
    radius: 0.16,
    positions: [
      [-1, 1.4, -3],
      [0, 1.7, -3.6],
      [1, 1.3, -3.1],
      [-0.4, 1.1, -2.4],
    ].map((p) => new THREE.Vector3(...p)),
  })
  scene.add(particles, targets)

  const geometry = new THREE.IcosahedronGeometry(1, 2)
  const snowball = () => new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: SNOW, emissive: 0x9fd8ff, roughness: 1 }))

  /** The ball being made or carried: { mesh, formed 0..1, packed 0..1, holder: Hand | null, wound: boolean }. */
  let ball = null
  const thrown = []

  const radiusOf = (packed) => THREE.MathUtils.lerp(RADIUS.loose, RADIUS.tight, packed)

  function release(velocity) {
    const { mesh, packed } = ball
    // Physics needs the real radius on the geometry, so the thrown ball gets its own sphere.
    const flying = new THREE.Mesh(new THREE.SphereGeometry(radiusOf(packed), 16, 12), mesh.material)
    flying.position.copy(mesh.position)
    flying.userData.age = 0
    physics.add(flying, { mass: 0.2, restitution: 0.3, fast: true }).setLinvel(v.copy(velocity).multiplyScalar(1 + SPEED_BOOST * packed), true)
    scene.remove(mesh)
    scene.add(flying)
    thrown.push(flying)
    ball = null
  }

  return (dt, time) => {
    const shaping = hands.both && hands.facing.active && hands.distance < FORM_RANGE

    if (shaping) {
      if (!ball) {
        ball = { mesh: snowball(), formed: 0, packed: 0, holder: null, wound: false }
        scene.add(ball.mesh)
      }
      ball.holder = null
      ball.formed = Math.min(1, ball.formed + dt / FORM_TIME)
      // Packing only ever goes up: easing off does not loosen the ball again.
      ball.packed = Math.max(ball.packed, THREE.MathUtils.clamp((GAP.loose - hands.distance) / (GAP.loose - GAP.tight), 0, 1))
      ball.mesh.position.copy(hands.center)
      // Flakes drift in while it forms.
      if (Math.random() < 0.6) {
        v.randomDirection().multiplyScalar(0.2)
        particles.emit(v.clone().add(hands.center), v.multiplyScalar(-2.5), SNOW, 0.35)
      }
    } else if (ball && !ball.holder) {
      // Hands came apart. A formed ball stays with the nearer hand; an unformed one falls to flakes.
      const nearest = [...hands].filter((h) => h.tracked).sort((a, b) => a.palm.position.distanceTo(ball.mesh.position) - b.palm.position.distanceTo(ball.mesh.position))[0]
      if (ball.formed >= 1 && nearest) ball.holder = nearest
      else {
        particles.burst(ball.mesh.position, { count: 40, speed: 0.6, color: SNOW })
        scene.remove(ball.mesh)
        ball = null
      }
    }

    if (ball) {
      const radius = radiusOf(ball.packed) * ball.formed
      ball.mesh.scale.setScalar(Math.max(radius, 0.001))
      ball.mesh.material.emissiveIntensity = 0.15 + 0.85 * ball.packed
    }

    if (ball?.holder) {
      const { holder } = ball
      if (!holder.tracked) release(v.set(0, 0, 0)) // lost the hand: the ball just drops
      else {
        ball.mesh.position.copy(holder.palm.position).addScaledVector(holder.palmNormal, radiusOf(ball.packed) + 0.02)
        // A throw is a fast swing; the ball leaves as the hand starts to slow, at the swing's top speed.
        const speed = holder.palm.velocity.length()
        if (speed > THRESHOLDS.throwSpeed) ball.wound = true
        else if (ball.wound && speed < 0.75 * holder.peakVelocity.length()) release(holder.peakVelocity)
      }
    }

    for (let i = thrown.length - 1; i >= 0; i--) {
      const flying = thrown[i]
      const hit = targets.hit(flying.position, flying.geometry.parameters.radius)
      if (!hit && (flying.userData.age += dt) < BALL_LIFE) continue
      particles.burst(flying.position, { count: 50, speed: 1.2, color: SNOW })
      physics.remove(flying)
      scene.remove(flying)
      flying.geometry.dispose()
      thrown.splice(i, 1)
    }

    physics.step(dt)
    targets.update(dt, time)
    particles.update(dt)
  }
})
