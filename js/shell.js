// Page shell shared by every demo and the debug page: builds the page (title, instruction, links,
// enter button), starts a passthrough session with hand tracking, sets up lighting and the gesture
// library, and runs the frame loop. Without XR support it shows the demo's clip and a prompt.
import * as THREE from 'three'
import { XRHandModelFactory } from 'three/addons/webxr/XRHandModelFactory.js'
import { SITE, VIDEO_URL, demoById, demoClip } from './config.js'
import { TextPanel } from './fx.js'
import { Hands } from './gestures.js'

const ROOT = new URL('../', import.meta.url).href

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props)
  node.append(...children.filter(Boolean))
  return node
}

/** Passthrough where the browser has it, otherwise a fully virtual session (Safari on Vision Pro). */
async function supportedMode() {
  if (!navigator.xr) return null
  for (const mode of ['immersive-ar', 'immersive-vr']) {
    if (await navigator.xr.isSessionSupported(mode).catch(() => false)) return mode
  }
  return null
}

/**
 * Start a page.
 *
 * @param {object} page
 * @param {string} [page.id] demo number from config.js ('05'); gives the title, instruction and clip
 * @param {string} [page.title] title when the page is not a demo
 * @param {string} [page.instruction] instruction when the page is not a demo
 * @param {string} [page.note] extra line under the instruction (for example what was swapped and why)
 * @param {boolean} [page.showJoints] draw a sphere on every joint even in passthrough
 * @param {(ctx: { scene: THREE.Scene, camera: THREE.Camera, renderer: THREE.WebGLRenderer, hands: Hands, mode: string, controls: HTMLElement }) => (dt: number, time: number) => void} setup
 *   builds the scene once and returns the per-frame update (seconds since last frame, seconds since start).
 *   `controls` is the row holding the Enter button, for a demo's own page controls.
 */
export async function startPage({ id, title, instruction, note, showJoints = false }, setup) {
  const demo = id ? demoById(id) : null
  title ??= demo.name
  instruction ??= demo.instruction

  const status = el('p', { className: 'status', role: 'status' })
  const stage = el('div', { className: 'row' })
  document.body.append(
    el(
      'main',
      { className: 'wrap' },
      el('a', { className: 'eyebrow', href: `${ROOT}index.html` }, '← All demos'),
      el('h1', {}, title),
      el('p', { className: 'lead' }, instruction),
      note && el('p', { className: 'note' }, note),
      status,
      stage,
      el(
        'footer',
        { className: 'foot' },
        VIDEO_URL && el('a', { href: VIDEO_URL }, 'Watch the video'),
        el('a', { href: SITE.workshop.href }, SITE.workshop.label),
      ),
    ),
  )

  const mode = await supportedMode()
  if (!mode) return showFallback(demo, status, stage)

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.xr.enabled = true
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(70, 1, 0.01, 50)
  scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 2.2))
  const sun = new THREE.DirectionalLight(0xffffff, 1.6)
  sun.position.set(1, 3, 2)
  scene.add(sun)

  const hands = new Hands(renderer, scene)
  if (mode === 'immersive-vr') {
    // No view of the room, so give the user a floor and their hands.
    scene.background = new THREE.Color(0x0b0d16)
    scene.add(new THREE.GridHelper(10, 20, 0xddb485, 0x2a2e44))
  }
  if (mode === 'immersive-vr' || showJoints) {
    const factory = new XRHandModelFactory()
    for (const index of [0, 1]) renderer.xr.getHand(index).add(factory.createHandModel(renderer.xr.getHand(index), 'spheres'))
  }

  // The instruction stays readable inside the session, off to the left so it does not cover the action.
  const lines = [...wrap(instruction, 40), ...(note ? wrap(note, 40) : [])]
  const panel = new TextPanel({ width: 0.62, height: TextPanel.heightFor(1, lines.length) })
  panel.draw([{ text: title, title: true }, ...lines])
  panel.position.set(-0.75, 1.35, -1.1)
  panel.rotation.y = 0.55
  scene.add(panel)

  const update = setup({ scene, camera, renderer, hands, mode, controls: stage })
  // For poking at a running demo from the browser console (remote devtools on the headset).
  globalThis.xrDemo = { scene, camera, renderer, hands }

  const enter = el('button', { className: 'btn btn--big', type: 'button' }, mode === 'immersive-ar' ? 'Enter mixed reality' : 'Enter VR')
  stage.append(enter)
  status.textContent =
    mode === 'immersive-ar'
      ? 'Put your controllers down so the headset tracks your hands, then press Enter.'
      : 'This browser has no passthrough for web pages, so the demo runs in a virtual room. Put your controllers down, then press Enter.'

  enter.addEventListener('click', async () => {
    try {
      const session = await navigator.xr.requestSession(mode, { requiredFeatures: ['local-floor'], optionalFeatures: ['hand-tracking'] })
      renderer.xr.setReferenceSpaceType('local-floor')
      await renderer.xr.setSession(session)
      const handsGranted = session.enabledFeatures?.includes('hand-tracking') ?? true
      let recentred = false
      let last = 0
      let start = 0
      renderer.setAnimationLoop((now, frame) => {
        if (!frame) return
        // Put the origin on the floor under the user, facing the way they look, whatever the runtime's own origin is.
        if (!recentred) recentred = recentre(renderer, frame)
        start ||= now
        const dt = Math.min(0.05, last ? (now - last) / 1000 : 0)
        last = now
        hands.update(dt)
        update(dt, (now - start) / 1000)
        renderer.render(scene, camera)
      })
      session.addEventListener('end', () => {
        renderer.setAnimationLoop(null)
        status.textContent = 'Session ended. Press Enter to go again.'
      })
      if (!handsGranted) status.textContent = 'This session has no hand tracking. Allow hand tracking for this site and enter again.'
    } catch (error) {
      status.textContent = `Could not start the session: ${error.message}`
    }
  })
}

/** Replace the reference space with one centred on the viewer's floor position and heading. False until a pose exists. */
function recentre(renderer, frame) {
  const space = renderer.xr.getReferenceSpace()
  const pose = frame.getViewerPose(space)
  if (!pose) return false
  const { position, orientation } = pose.transform
  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(new THREE.Quaternion(orientation.x, orientation.y, orientation.z, orientation.w))
  const yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-forward.x, -forward.z))
  renderer.xr.setReferenceSpace(space.getOffsetReferenceSpace(new XRRigidTransform({ x: position.x, y: 0, z: position.z }, yaw)))
  return true
}

/** No XR: the demo's looping clip if it exists, and a prompt to open the page in a headset. */
function showFallback(demo, status, stage) {
  status.textContent = window.isSecureContext
    ? 'This browser has no WebXR. Open this page in a headset browser (Meta Quest or Android XR) to try it with your hands.'
    : 'WebXR needs HTTPS. Open this page over https:// in a headset browser.'
  if (!demo) return
  const clip = el('video', { className: 'clip', src: demoClip(demo, ROOT), autoplay: true, loop: true, muted: true, playsInline: true })
  clip.addEventListener('error', () => clip.remove())
  stage.append(clip)
}

/** Break text into lines of at most `max` characters at word boundaries. */
function wrap(text, max) {
  const lines = ['']
  for (const word of text.split(' ')) {
    if ((lines.at(-1) + ' ' + word).trim().length > max) lines.push('')
    lines[lines.length - 1] = (lines.at(-1) + ' ' + word).trim()
  }
  return lines
}
