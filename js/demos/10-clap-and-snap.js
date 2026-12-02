// 10 Clap and snap: a clap sends out a shockwave that pops the targets it reaches; a snap lights a
// flame on the thumb.
//
// A real snap is too fast and too hidden for joint tracking, so the snap here is its visible part:
// thumb and middle fingertip pressed together, then the middle finger slipping off fast into the palm.
// The microphone can be turned on so the sound of the snap confirms it.
import * as THREE from 'three'
import { GLOW, Particles, Targets } from '../fx.js'
import { startPage } from '../shell.js'

const WAVE = { speed: 3.5, reach: 4 } // metres per second, metres
const FLAME_TIME = 6 // seconds a flame burns
const SNAP_COOLDOWN = 0.5
const MIC = { level: 0.2, jump: 4, contactWindow: 0.4 } // a snap sound: a peak this loud, this many times the room level, this soon after the fingers touched

const FIRE = [new THREE.Color(0xffe27a), new THREE.Color(0xff8a2a), new THREE.Color(0xff3b1f)]
const v = new THREE.Vector3()
const up = new THREE.Vector3()

/** Listens for sharp sounds. `heard()` is true on a frame where the level jumps well above the room. */
async function listen() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
  const context = new AudioContext()
  const analyser = context.createAnalyser()
  analyser.fftSize = 512
  context.createMediaStreamSource(stream).connect(analyser)
  const samples = new Float32Array(analyser.fftSize)
  let room = 0.02
  return () => {
    analyser.getFloatTimeDomainData(samples)
    const peak = samples.reduce((max, s) => Math.max(max, Math.abs(s)), 0)
    const sharp = peak > MIC.level && peak > room * MIC.jump
    room += (peak - room) * 0.05
    return sharp
  }
}

startPage(
  {
    id: '10',
    note: 'The snap is tracked as its visible part: press thumb and middle finger together, then let the middle finger slip off fast. Turn on the microphone and the sound confirms it.',
  },
  ({ scene, hands, controls }) => {
    const particles = new Particles()
    const targets = new Targets(particles, {
      color: 0x9b7bff,
      positions: [-60, -30, 0, 30, 60].map((deg, i) => {
        const angle = THREE.MathUtils.degToRad(deg)
        const distance = 2 + (i % 2) * 0.9
        return new THREE.Vector3(Math.sin(angle) * distance, 1.3 + (i % 3) * 0.25, -Math.cos(angle) * distance)
      }),
    })
    scene.add(particles, targets)

    // The microphone is opt-in and has to be granted before entering the session.
    let heard = null
    const mic = Object.assign(document.createElement('button'), { className: 'btn btn--quiet', type: 'button', textContent: 'Use the microphone for snaps' })
    mic.addEventListener('click', async () => {
      try {
        heard = await listen()
        mic.textContent = 'Microphone on: snaps need the sound'
        mic.disabled = true
      } catch {
        mic.textContent = 'Microphone not available: snaps use tracking only'
      }
    })
    controls.append(mic)

    const waves = []
    function shockwave(center) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 64), new THREE.MeshBasicMaterial({ color: 0x8fd3ff, side: THREE.DoubleSide, ...GLOW }))
      ring.position.copy(center)
      ring.rotation.x = -Math.PI / 2
      scene.add(ring)
      waves.push({ ring, radius: 0.05 })
      particles.burst(center, { count: 120, speed: 3, color: ring.material.color, life: 0.5 })
    }

    const flames = [...hands].map((hand) => ({ hand, burning: 0, cooldown: 0 }))

    return (dt, time) => {
      if (hands.clap.started) shockwave(hands.center)

      for (let i = waves.length - 1; i >= 0; i--) {
        const wave = waves[i]
        wave.radius += WAVE.speed * dt
        wave.ring.scale.setScalar(wave.radius)
        wave.ring.material.opacity = 1 - wave.radius / WAVE.reach
        // The wave is a growing sphere: it pops each target as its front passes.
        for (const target of targets.children) if (target.position.distanceTo(wave.ring.position) < wave.radius) targets.hit(target.position)
        if (wave.radius < WAVE.reach) continue
        scene.remove(wave.ring)
        wave.ring.geometry.dispose()
        wave.ring.material.dispose()
        waves.splice(i, 1)
      }

      const sound = heard?.() ?? false
      for (const flame of flames) {
        const { hand } = flame
        flame.cooldown -= dt
        flame.burning -= dt
        // Clapping hands also bring fingertips together, so no snaps while the hands are that close.
        const snapped = heard ? sound && hand.sinceMiddleContact < MIC.contactWindow : hand.snap.started
        if (snapped && flame.cooldown <= 0 && hands.distance > 0.15) {
          flame.burning = flame.burning > 0 ? 0 : FLAME_TIME // a second snap puts it out
          flame.cooldown = SNAP_COOLDOWN
          particles.burst(hand.tips.thumb.position, { count: 30, speed: 0.8, color: FIRE[0], life: 0.3 })
        }
        if (flame.burning <= 0 || !hand.tracked) continue
        // The flame: a stream of sparks rising from the thumb tip, yellow at the base and red at the top.
        for (let n = 0; n < 4; n++) {
          v.randomDirection().multiplyScalar(0.012).add(hand.tips.thumb.position)
          up.set((Math.random() - 0.5) * 0.08, 0.35 + Math.random() * 0.3, (Math.random() - 0.5) * 0.08)
          particles.emit(v, up, FIRE[Math.floor(Math.random() * FIRE.length)], 0.25 + Math.random() * 0.2)
        }
      }

      targets.update(dt, time)
      particles.update(dt)
    }
  },
)
