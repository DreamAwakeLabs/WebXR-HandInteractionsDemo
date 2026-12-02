// Physics shared by the demos that need it (3, 4, 6, 7): a thin layer over Rapier that pairs
// Three meshes with rigid bodies and steps the world from the session's frame loop.
// (Three's own RapierPhysics addon steps on a timer, which drifts from the headset's frames.)
import * as THREE from 'three'
import * as RAPIER from 'rapier'

await RAPIER.init()

const ZERO = { x: 0, y: 0, z: 0 }

function shapeOf({ type, parameters: p }) {
  if (type === 'BoxGeometry') return RAPIER.ColliderDesc.cuboid(p.width / 2, p.height / 2, p.depth / 2)
  if (type === 'SphereGeometry' || type === 'IcosahedronGeometry') return RAPIER.ColliderDesc.ball(p.radius)
  if (type === 'CylinderGeometry') return RAPIER.ColliderDesc.cylinder(p.height / 2, p.radiusBottom)
  throw new Error(`physics.js has no collider for ${type}`)
}

export class Physics {
  world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
  #moving = new Set()

  /**
   * Give a mesh a rigid body at its current position and rotation. The collider comes from the
   * mesh's geometry (box, sphere or cylinder). Returns the Rapier body, also at mesh.userData.body.
   *
   * @param {THREE.Mesh} mesh
   * @param {{ mass?: number, restitution?: number, friction?: number, fast?: boolean }} [options]
   *   mass 0 makes a fixed body; `fast` turns on continuous collision for thrown or launched objects
   */
  add(mesh, { mass = 1, restitution = 0.2, friction = 0.7, fast = false } = {}) {
    const desc = (mass > 0 ? RAPIER.RigidBodyDesc.dynamic() : RAPIER.RigidBodyDesc.fixed())
      .setTranslation(mesh.position.x, mesh.position.y, mesh.position.z)
      .setRotation(mesh.quaternion)
      .setCcdEnabled(fast)
    const body = this.world.createRigidBody(desc)
    this.world.createCollider(shapeOf(mesh.geometry).setMass(mass).setRestitution(restitution).setFriction(friction), body)
    mesh.userData.body = body
    if (mass > 0) this.#moving.add(mesh)
    return body
  }

  remove(mesh) {
    this.world.removeRigidBody(mesh.userData.body) // also removes its collider
    this.#moving.delete(mesh)
    delete mesh.userData.body
  }

  /** Put a body somewhere at rest. */
  place(mesh, position, quaternion = new THREE.Quaternion()) {
    const { body } = mesh.userData
    body.setTranslation(position, true)
    body.setRotation(quaternion, true)
    body.setLinvel(ZERO, true)
    body.setAngvel(ZERO, true)
  }

  /** Advance the world by one frame and move the meshes to match. */
  step(dt) {
    if (dt <= 0) return
    this.world.timestep = Math.min(dt, 1 / 30)
    this.world.step()
    for (const mesh of this.#moving) {
      mesh.position.copy(mesh.userData.body.translation())
      mesh.quaternion.copy(mesh.userData.body.rotation())
    }
  }
}
