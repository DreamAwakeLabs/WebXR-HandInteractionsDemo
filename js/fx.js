// Shared visuals: a particle pool, floating targets, and a text panel for use inside a session.
// Colours are bright, and glows are additive, so they also read on see-through (additive) displays.
import * as THREE from 'three'

const v = new THREE.Vector3()

/**
 * Material settings for glows: adds light to whatever is behind it and leaves the canvas alpha alone.
 * Three's AdditiveBlending also adds to alpha, which shows up as dark marks over passthrough.
 */
export const GLOW = {
  transparent: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.SrcAlphaFactor,
  blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneFactor,
}

/** A fixed pool of additive point sprites. Particles fade out over their life. */
export class Particles extends THREE.Points {
  #max
  #velocity
  #life
  #span
  #base
  #next = 0

  constructor(max = 3000, size = 0.018) {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(max * 3), 3))
    geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(max * 3), 3))
    super(
      geometry,
      new THREE.PointsMaterial({ size, vertexColors: true, ...GLOW }),
    )
    this.frustumCulled = false
    this.#max = max
    this.#velocity = new Float32Array(max * 3)
    this.#base = new Float32Array(max * 3)
    this.#life = new Float32Array(max)
    this.#span = new Float32Array(max)
  }

  /** Add one particle. */
  emit(position, velocity, color, life = 0.6) {
    const i = this.#next
    this.#next = (i + 1) % this.#max
    this.geometry.attributes.position.setXYZ(i, position.x, position.y, position.z)
    this.#velocity.set([velocity.x, velocity.y, velocity.z], i * 3)
    this.#base.set([color.r, color.g, color.b], i * 3)
    this.#life[i] = this.#span[i] = life
  }

  /** A sphere of particles flying outward from a point. */
  burst(position, { count = 60, speed = 2, color, life = 0.7 }) {
    for (let n = 0; n < count; n++) {
      this.emit(position, v.randomDirection().multiplyScalar(speed * (0.3 + Math.random() * 0.7)), color, life * (0.5 + Math.random() * 0.5))
    }
  }

  update(dt) {
    const position = this.geometry.attributes.position
    const color = this.geometry.attributes.color
    for (let i = 0; i < this.#max; i++) {
      if (this.#life[i] <= 0) continue
      this.#life[i] -= dt
      const fade = Math.max(0, this.#life[i] / this.#span[i])
      const k = i * 3
      position.array[k] += this.#velocity[k] * dt
      position.array[k + 1] += this.#velocity[k + 1] * dt
      position.array[k + 2] += this.#velocity[k + 2] * dt
      color.array[k] = this.#base[k] * fade
      color.array[k + 1] = this.#base[k + 1] * fade
      color.array[k + 2] = this.#base[k + 2] * fade
    }
    position.needsUpdate = true
    color.needsUpdate = true
  }
}

/** Floating targets that burst into particles when hit and come back after a pause. */
export class Targets extends THREE.Group {
  #particles
  #respawn

  /**
   * @param {Particles} particles pool used for the burst
   * @param {{ positions: THREE.Vector3[], radius?: number, color?: number, respawn?: number }} options
   */
  constructor(particles, { positions, radius = 0.12, color = 0x66e0ff, respawn = 2.5 }) {
    super()
    this.#particles = particles
    this.#respawn = respawn
    this.radius = radius
    const geometry = new THREE.IcosahedronGeometry(radius, 0)
    const material = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6, flatShading: true })
    for (const position of positions) {
      const mesh = new THREE.Mesh(geometry, material)
      mesh.position.copy(position)
      mesh.userData = { home: position.clone(), phase: Math.random() * Math.PI * 2, hiddenFor: 0 }
      this.add(mesh)
    }
  }

  /** Burst every visible target within `reach` of `point`. Returns how many were hit. */
  hit(point, reach = 0) {
    let hits = 0
    for (const mesh of this.children) {
      if (!mesh.visible || mesh.position.distanceTo(point) > this.radius + reach) continue
      this.#particles.burst(mesh.position, { count: 90, speed: 2.5, color: mesh.material.color })
      mesh.visible = false
      mesh.userData.hiddenFor = 0
      hits++
    }
    return hits
  }

  update(dt, time) {
    for (const mesh of this.children) {
      const data = mesh.userData
      if (!mesh.visible) {
        data.hiddenFor += dt
        mesh.visible = data.hiddenFor > this.#respawn
        continue
      }
      mesh.position.y = data.home.y + Math.sin(time * 1.3 + data.phase) * 0.05
      mesh.rotation.y += dt * 0.6
      mesh.rotation.x += dt * 0.25
    }
  }
}

/** A flat panel of text drawn to a canvas, for instructions and live values inside a session. */
export class TextPanel extends THREE.Mesh {
  #canvas = document.createElement('canvas')
  #ctx = this.#canvas.getContext('2d')
  #lineHeight

  /** @param {{ width?: number, height?: number, fontSize?: number, font?: string }} options sizes in metres; fontSize is the body text height */
  constructor({ width = 0.7, height = 0.25, fontSize = 0.03, font = 'system-ui, sans-serif' } = {}) {
    super(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }))
    const scale = 32 / fontSize // pixels per metre, so body text is 32px tall on the canvas
    this.#canvas.width = Math.round(width * scale)
    this.#canvas.height = Math.round(height * scale)
    this.#lineHeight = 44
    this.font = font
    this.material.map = new THREE.CanvasTexture(this.#canvas)
    this.material.map.colorSpace = THREE.SRGBColorSpace
  }

  /** Draw lines of text. A line may be a string or { text, title: true } for a heading in the accent colour. */
  draw(lines) {
    const ctx = this.#ctx
    const { width, height } = this.#canvas
    ctx.clearRect(0, 0, width, height)
    ctx.fillStyle = 'rgba(11, 13, 22, 0.82)'
    ctx.beginPath()
    ctx.roundRect(0, 0, width, height, 28)
    ctx.fill()
    ctx.textBaseline = 'top'
    let y = 28
    for (const line of lines) {
      const { text, title = false } = typeof line === 'string' ? { text: line } : line
      ctx.font = `${title ? '600 40px' : '32px'} ${this.font}`
      ctx.fillStyle = title ? '#ddb485' : '#f4ece3'
      ctx.fillText(text, 32, y, width - 64)
      y += title ? 58 : this.#lineHeight
    }
    this.material.map.needsUpdate = true
  }
}
