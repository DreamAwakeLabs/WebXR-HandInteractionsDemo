// 03 Slingshot: hold one hand forward as the fork, pinch next to it with the other, pull back and let go.
// Pull distance sets the launch speed. The shot knocks over a block tower; touch Reset to rebuild it.
import * as THREE from 'three'
import { Beam, TouchButton } from '../fx.js'
import { Physics } from '../physics.js'
import { startPage } from '../shell.js'

const GRAB_RADIUS = 0.14 // metres from the fork a pinch must be to load a shot
const MIN_PULL = 0.06 // shorter pulls are dropped, not fired
const MAX_PULL = 0.6
const SPEED_PER_METRE = 24 // launch speed per metre of pull: a full pull leaves at about 14 m/s
const BALL_LIFE = 8 // seconds before a shot is cleared
const BLOCK = 0.1
const TOWER = { position: new THREE.Vector3(0, 0.9, -2.5), levels: 6 }

const SLACK = new THREE.Color(0xffffff)
const TAUT = new THREE.Color(0xff5a3c)
const fork = new THREE.Vector3()
const pull = new THREE.Vector3()

startPage({ id: '03' }, ({ scene, hands }) => {
  const physics = new Physics()

  // The floor is real, so its collider is not drawn. The tower stands on a floating plinth.
  const floor = new THREE.Mesh(new THREE.BoxGeometry(30, 0.2, 30))
  floor.position.y = -0.1
  physics.add(floor, { mass: 0 })
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.05, 0.7), new THREE.MeshStandardMaterial({ color: 0xddb485, emissive: 0xddb485, emissiveIntensity: 0.25 }))
  plinth.position.copy(TOWER.position)
  physics.add(plinth, { mass: 0 })
  scene.add(plinth)

  // Two blocks per level, turned a quarter each level like a log cabin.
  const blockGeometry = new THREE.BoxGeometry(BLOCK * 2.2, BLOCK, BLOCK)
  const blocks = []
  for (let level = 0; level < TOWER.levels; level++) {
    for (const side of [-1, 1]) {
      const color = new THREE.Color().setHSL(0.55 + level * 0.06, 0.8, 0.6)
      const block = new THREE.Mesh(blockGeometry, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.3 }))
      const offset = side * BLOCK * 0.6
      block.position.set(level % 2 ? offset : 0, 0.025 + BLOCK * (level + 0.5), level % 2 ? 0 : offset).add(TOWER.position)
      if (level % 2) block.rotation.y = Math.PI / 2
      block.userData.home = { position: block.position.clone(), quaternion: block.quaternion.clone() }
      physics.add(block, { mass: 0.15 })
      scene.add(block)
      blocks.push(block)
    }
  }

  const reset = new TouchButton('Reset')
  reset.position.set(0.45, 1.0, -0.4)
  scene.add(reset)

  const ballGeometry = new THREE.SphereGeometry(0.04, 20, 14)
  const ballMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xff8a3c, emissiveIntensity: 0.8 })
  const loaded = new THREE.Mesh(ballGeometry, ballMaterial) // the shot sitting in the pouch while drawing
  loaded.visible = false
  const bands = [new Beam(SLACK, 0.004), new Beam(SLACK, 0.004)]
  scene.add(loaded, ...bands)
  const balls = []

  /** The hands while a shot is drawn: { puller, holder }. */
  let draw = null

  return (dt) => {
    if (!draw) {
      for (const [puller, holder] of [[hands.left, hands.right], [hands.right, hands.left]]) {
        if (!puller.pinch.active || !holder.tracked || holder.pinch.active) continue
        // The fork is the gap between the holder's thumb and index finger.
        if (puller.pinchPoint.distanceTo(holder.pinchPoint) < GRAB_RADIUS) draw = { puller, holder }
      }
    }

    if (draw) {
      const { puller, holder } = draw
      const released = !puller.pinch.active
      // The pouch is where the pinch was on the last frame it held: the fingertips move as they let go.
      if (!released && puller.tracked) loaded.position.copy(puller.pinchPoint)
      if (holder.tracked) fork.copy(holder.pinchPoint)
      pull.subVectors(fork, loaded.position)
      const length = Math.min(pull.length(), MAX_PULL)

      if (released || !puller.tracked || !holder.tracked) {
        if (released && puller.tracked && holder.tracked && length > MIN_PULL) {
          const ball = new THREE.Mesh(ballGeometry, ballMaterial)
          ball.position.copy(loaded.position)
          ball.userData.age = 0
          physics.add(ball, { mass: 0.3, restitution: 0.4, fast: true }).setLinvel(pull.setLength(length * SPEED_PER_METRE), true)
          scene.add(ball)
          balls.push(ball)
        }
        draw = null
      } else {
        const tension = length / MAX_PULL
        bands[0].set(holder.tips.thumb.position, loaded.position)
        bands[1].set(holder.tips.index.position, loaded.position)
        for (const band of bands) band.material.color.copy(SLACK).lerp(TAUT, tension)
        loaded.scale.setScalar(1 + 0.3 * tension)
      }
    }
    loaded.visible = bands[0].visible = bands[1].visible = Boolean(draw)

    if (reset.update(hands)) for (const block of blocks) physics.place(block, block.userData.home.position, block.userData.home.quaternion)

    for (let i = balls.length - 1; i >= 0; i--) {
      if ((balls[i].userData.age += dt) < BALL_LIFE) continue
      physics.remove(balls[i])
      scene.remove(balls[i])
      balls.splice(i, 1)
    }
    physics.step(dt)
  }
})
