// A virtual tabletop for the demos played on a surface (7 and 8). The browser cannot be relied on to
// find a real desk (plane detection is missing on Android XR and needs room setup on Quest), so the
// table starts at desk height in front of the user and moves to wherever both hands are laid flat.
//
// Everything on the table is a child of this group and works in its local space: the surface is
// y = 0, +x is right, -z is away from the user. The group only ever translates.
import * as THREE from 'three'

const SETTLE_TIME = 1.2 // seconds both hands must rest flat before the table moves to them
const DESK = { min: 0.4, max: 1.15 } // heights a desk can be at; flat hands outside this are not a request to move

export class Table extends THREE.Group {
  #slabs
  #still = 0
  #edges = []

  /**
   * @param {{ slabs: { x: number, z: number, width: number, depth: number }[], reach?: number }} options
   *   slabs are the solid pieces of the top, centred at (x, z); `reach` is how far beyond the hands the centre sits when the table is moved
   */
  constructor({ slabs, reach = 0.35 }) {
    super()
    this.#slabs = slabs
    this.reach = reach
    this.position.set(0, 0.72, -0.55)
    for (const slab of slabs) {
      const geometry = new THREE.BoxGeometry(slab.width, 0.02, slab.depth)
      const top = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: 0x1b2a55, transparent: true, opacity: 0.55 }))
      top.position.set(slab.x, -0.01, slab.z)
      // Bright edges keep the table readable on see-through displays, where the dark top vanishes.
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry), new THREE.LineBasicMaterial({ color: 0x6fb7ff }))
      top.add(edges)
      this.#edges.push(edges)
      this.add(top)
      slab.mesh = top
    }
  }

  /** The slab meshes, for giving them physics bodies. */
  get tops() {
    return this.#slabs.map((slab) => slab.mesh)
  }

  /** Is there tabletop under this local point? */
  over(x, z) {
    return this.#slabs.some((s) => Math.abs(x - s.x) <= s.width / 2 && Math.abs(z - s.z) <= s.depth / 2)
  }

  /** A world position (a fingertip, say) in table space. Writes into `target`. */
  toLocal(world, target) {
    return target.subVectors(world, this.position)
  }

  /** Call every frame: moves the table under both hands once they have rested flat, palms down. */
  update(hands, dt) {
    const flat = (hand) => hand.tracked && hand.palmNormal.y < -0.75 && hand.palm.velocity.length() < 0.06
    const height = Math.min(hands.left.palm.position.y, hands.right.palm.position.y) - 0.025 // the palm centre floats a little above what the hand rests on
    const level = Math.abs(hands.left.palm.position.y - hands.right.palm.position.y) < 0.05 && height > DESK.min && height < DESK.max
    this.#still = flat(hands.left) && flat(hands.right) && level && hands.distance < 0.6 ? this.#still + dt : 0
    if (this.#still > SETTLE_TIME) {
      this.position.set(hands.center.x, height, hands.center.z - this.reach)
      this.#still = 0
    }
    // The edges brighten as the hands settle, so the user sees the move coming.
    for (const edges of this.#edges) edges.material.color.setHex(0x6fb7ff).lerp(WHITE, this.#still / SETTLE_TIME)
  }
}

const WHITE = new THREE.Color(0xffffff)

/** The line every table demo shows so people know they can move it. */
export const TABLE_NOTE = 'Lay both hands flat on your desk for a second to move the table there.'
