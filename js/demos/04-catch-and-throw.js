// 04 Catch and throw back: creatures in a portal lob balls at you. Close your fist around one to
// catch it, throw, and open your hand to let go. A ball sent back through the portal scatters them.
import * as THREE from 'three'
import { GLOW, Particles } from '../fx.js'
import { Physics } from '../physics.js'
import { startPage } from '../shell.js'

const PORTAL = { position: new THREE.Vector3(0, 1.45, -2.5), radius: 0.55 }
const BALL_RADIUS = 0.05
const THROW_EVERY = 2.6 // seconds between lobs
const FLIGHT_TIME = 1.3 // seconds a lob takes to reach you: slow enough to catch
const CATCH_RADIUS = 0.14 // metres from the palm a ball can be when the fist closes
const CATCH_WINDOW = 0.15 // seconds after the fist closes during which it still catches
const THROW_BOOST = 1.3 // tracked hands read slower than a real throw feels
const AIM_ASSIST = 0.5 // how far a throw already heading for the portal is bent toward it
const SCATTER_TIME = 3.5
const BALL_LIFE = 7
const GRAVITY = 4 // gentler than real gravity, so lobs float in slowly and stay below the ceiling

const BALL_COLOR = new THREE.Color(0xfff06a)
const v = new THREE.Vector3()
const aim = new THREE.Vector3()
const grip = new THREE.Vector3()

startPage(
  { id: '04', note: 'The portal hangs 2.5 m in front of you. Face a wall about that far away and it sits in the wall.' },
  ({ scene, hands }) => {
    const physics = new Physics()
    physics.world.gravity.y = -GRAVITY
    const floor = new THREE.Mesh(new THREE.BoxGeometry(30, 0.2, 30))
    floor.position.y = -0.1
    physics.add(floor, { mass: 0 })
    const particles = new Particles()
    scene.add(particles)

    // The portal: a bright rim around a dark opening.
    const portal = new THREE.Group()
    portal.position.copy(PORTAL.position)
    portal.add(
      new THREE.Mesh(new THREE.CircleGeometry(PORTAL.radius, 48), new THREE.MeshBasicMaterial({ color: 0x1a0b33, transparent: true, opacity: 0.9 })),
      new THREE.Mesh(new THREE.TorusGeometry(PORTAL.radius, 0.03, 12, 64), new THREE.MeshBasicMaterial({ color: 0xb16cff, ...GLOW })),
    )
    scene.add(portal)

    // Three creatures peer out of it: a body and two eyes each.
    const eyeGeometry = new THREE.SphereGeometry(0.022, 10, 8)
    const eyeMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff })
    const creatures = [-0.28, 0, 0.28].map((x, i) => {
      const color = new THREE.Color().setHSL(0.3 + i * 0.12, 0.8, 0.55)
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 14), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.5 }))
      for (const side of [-1, 1]) {
        const eye = new THREE.Mesh(eyeGeometry, eyeMaterial)
        eye.position.set(side * 0.04, 0.03, 0.095)
        mesh.add(eye)
      }
      const home = new THREE.Vector3(x, i === 1 ? -0.05 : -0.2, 0.08)
      mesh.position.copy(home)
      portal.add(mesh)
      return { mesh, home, velocity: new THREE.Vector3(), phase: i * 2.1 }
    })
    let scattered = 0 // seconds until the creatures come back

    const ballGeometry = new THREE.SphereGeometry(BALL_RADIUS, 20, 14)
    const ballMaterial = new THREE.MeshStandardMaterial({ color: BALL_COLOR, emissive: BALL_COLOR, emissiveIntensity: 0.7 })
    /** Each ball: { mesh, age, holder: Hand | null, returned: boolean } */
    let balls = []
    let sinceThrow = THROW_EVERY - 1.2

    function lob() {
      const { mesh: creature } = creatures[Math.floor(Math.random() * creatures.length)]
      const mesh = new THREE.Mesh(ballGeometry, ballMaterial)
      creature.getWorldPosition(mesh.position).z += 0.15
      // Aim for a spot in front of the user's chest and solve for the arc that gets there in FLIGHT_TIME.
      aim.set((Math.random() - 0.5) * 0.5, 1.15 + Math.random() * 0.2, -0.35)
      v.subVectors(aim, mesh.position).divideScalar(FLIGHT_TIME)
      v.y += 0.5 * GRAVITY * FLIGHT_TIME
      physics.add(mesh, { mass: 0.15, restitution: 0.5, fast: true }).setLinvel(v, true)
      scene.add(mesh)
      balls.push({ mesh, age: 0, holder: null, returned: false })
      creature.scale.setScalar(1.25) // a little hop as it throws
    }

    function release(ball) {
      const { holder, mesh } = ball
      v.copy(holder.tracked ? holder.peakVelocity : v.set(0, 0, 0)).multiplyScalar(THROW_BOOST)
      const speed = v.length()
      if (speed > 1.5) {
        // Where to aim to arrive at the portal at this speed, allowing for the drop on the way.
        aim.subVectors(PORTAL.position, mesh.position)
        const time = aim.length() / speed
        aim.y += 0.5 * GRAVITY * time * time
        aim.normalize()
        if (aim.dot(v) / speed > 0.8) v.normalize().lerp(aim, AIM_ASSIST).setLength(speed)
      }
      physics.add(mesh, { mass: 0.15, restitution: 0.5, fast: true }).setLinvel(v, true)
      ball.holder = null
      ball.returned = true
      ball.age = 0
    }

    return (dt, time) => {
      // Creatures bob in the portal, or tumble away after a hit and drift back.
      scattered -= dt
      for (const creature of creatures) {
        const { mesh, home, velocity } = creature
        mesh.scale.lerp(v.set(1, 1, 1), 1 - Math.exp(-dt * 8))
        if (scattered > 1) {
          mesh.position.addScaledVector(velocity, dt)
          mesh.rotation.z += dt * 9
        } else {
          aim.copy(home).setY(home.y + Math.sin(time * 2 + creature.phase) * 0.04)
          mesh.position.lerp(aim, 1 - Math.exp(-dt * 4))
          mesh.rotation.z *= Math.exp(-dt * 6)
        }
      }

      sinceThrow += dt
      if (scattered <= 0 && sinceThrow > THROW_EVERY) {
        lob()
        sinceThrow = 0
      }

      for (const hand of hands) {
        const held = balls.find((ball) => ball.holder === hand)
        if (held) {
          // Let go when the fist opens, or when tracking is lost.
          if (!hand.fist.active) release(held)
          else held.mesh.position.copy(hand.palm.position).addScaledVector(hand.palmNormal, BALL_RADIUS)
          continue
        }
        if (!hand.fist.active || hand.fist.heldFor > CATCH_WINDOW) continue
        grip.copy(hand.palm.position).addScaledVector(hand.palmNormal, 0.04)
        const caught = balls
          .filter((ball) => !ball.holder && ball.mesh.position.distanceTo(grip) < CATCH_RADIUS)
          .sort((p, q) => p.mesh.position.distanceTo(grip) - q.mesh.position.distanceTo(grip))[0]
        if (!caught) continue
        physics.remove(caught.mesh)
        caught.holder = hand
        particles.burst(caught.mesh.position, { count: 20, speed: 0.6, color: BALL_COLOR, life: 0.3 })
      }

      physics.step(dt)

      balls = balls.filter((ball) => {
        if (ball.holder) return true
        ball.age += dt
        const { mesh } = ball
        const through = ball.returned && Math.abs(mesh.position.z - PORTAL.position.z) < 0.2 && Math.hypot(mesh.position.x - PORTAL.position.x, mesh.position.y - PORTAL.position.y) < PORTAL.radius
        if (through && scattered <= 0) {
          scattered = SCATTER_TIME
          for (const creature of creatures) {
            creature.velocity.set((Math.random() - 0.5) * 3, Math.random() * 2, -1 - Math.random())
            particles.burst(creature.mesh.getWorldPosition(v), { count: 60, speed: 2, color: creature.mesh.material.color })
          }
        }
        if (!through && ball.age < BALL_LIFE) return true
        physics.remove(mesh)
        scene.remove(mesh)
        return false
      })

      particles.update(dt)
    }
  },
)
