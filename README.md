# XR Hand Interactions

Ten small WebXR hand-tracking demos, one per move from the "10 things you can do in mixed reality" video. Open the site in a headset browser, pick a demo, and try the move with your own hands.

Live: https://webxrhandinteractionsdemo.vercel.app

Plain Three.js with ES modules. Static files, no build step, no dependencies to install.

| # | Demo | Move |
|---|---|---|
| 01 | Finger-gun | Point, thumb up, drop the thumb to fire along the finger |
| 02 | Spell casting | Three hand shapes in a row. Fire: fist, point, open hand. Frost: open hand, peace sign, fist |
| 03 | Slingshot | Pinch next to the other hand, pull back, let go |
| 04 | Catch and throw back | Close a fist on an incoming ball, throw, open the hand |
| 05 | Squeeze to charge | Hold a fist to charge, open the hand to blast along the palm |
| 06 | Two-hand shaping | Palms facing to form a snowball, press closer to pack it, throw it |
| 07 | Flick | Curl the index finger behind the thumb next to the puck and flick |
| 08 | Puppeteering | Walk the index and middle fingertips; lift both to hop |
| 09 | Conducting | Push an open palm to march the army, chop down to halt it |
| 10 | Clap and snap | Clap for a shockwave, snap for a flame |

Two moves differ from the video because joint tracking cannot see them, and each page says so:

- **Spell casting** uses fist, open hand, point, and peace sign. Crossed fingers look the same to the tracker as two fingers held together.
- **Snap** is detected as its visible part (thumb and middle fingertip together, then the middle finger slipping off fast into the palm). The page has a button to add the microphone, so the sound has to confirm it.

Demos 7 and 8 play on a virtual table. It starts at desk height in front of you; lay both hands flat on a real desk for a second and it moves there.

## Layout

- `index.html`: the ten demos as a grid
- `demos/NN-name.html` and `js/demos/NN-name.js`: one page and one script per demo
- `debug.html`: live gesture values on a panel inside the session
- `js/config.js`: `VIDEO_URL` and the demo registry (name and instruction for each demo)
- `js/importmap.js`: the pinned versions of Three.js and Rapier, shared by every page
- `js/shell.js`: page chrome, the session (passthrough with hand tracking), lighting, the frame loop, and the no-XR fallback
- `js/gestures.js`: the gesture library, with every threshold in `THRESHOLDS`
- `js/physics.js`: Rapier wrapper used by demos 3, 4, 6 and 7
- `js/table.js`: the virtual table for demos 7 and 8
- `js/fx.js`: particles, targets, beams, projectiles, shockwaves, text panels, touch buttons
- `media/NN.mp4`: fallback clip per demo, shown when the browser has no WebXR. A missing clip leaves only the prompt to open the page in a headset.

## Tuning gestures

Open `debug.html` in the headset to read curl per finger, fingertip distances, speeds, and which gestures are firing. Any value in `THRESHOLDS` can be tried from the URL without a deploy, on the debug page or on a demo:

```
https://webxrhandinteractionsdemo.vercel.app/demos/05-squeeze-to-charge.html?fistOn=0.6&openOn=0.3
```

When a value works, change it in `js/gestures.js`.

On a running page, `xrDemo` in the browser console holds the scene, camera, renderer and hands (`chrome://inspect` reaches the Quest browser over USB).

## Run locally

WebXR needs a secure context: HTTPS, or `http://localhost`.

Serve the folder with any static server:

```bash
npx serve .
```

To reach it from a Quest over USB, forward the port so the headset sees it as localhost:

```bash
adb reverse tcp:3000 tcp:3000
```

Then open `http://localhost:3000` in the Quest browser. For a headset on Wi-Fi only, put the server behind an HTTPS tunnel instead:

```bash
npx cloudflared tunnel --url http://localhost:3000
```

On a desktop without a headset, the [Immersive Web Emulator](https://github.com/meta-quest/immersive-web-emulator) extension for Chrome provides a session with hand poses.

## Deploy

Any static host works. This repository is connected to Vercel with the framework preset "Other" and no build command; the repository root is the site and every push to `main` deploys.

## Browser support

Checked against the vendors' documentation in December 2026, and run end to end with scripted hand poses in Chromium with Meta's [IWER](https://github.com/meta-quest/immersive-web-emulation-runtime) Quest 3 emulation. Hand detection thresholds were set in emulation and still need a pass on real hands.

| Browser | Passthrough with hands | Notes |
|---|---|---|
| Meta Quest Browser 157 | Yes | `immersive-ar` and `hand-tracking` without flags. Put the controllers down so hands are tracked. |
| Chrome on Android XR (Galaxy XR, XREAL Aura) | Yes | Hands are the default input; the site asks for hand-tracking permission once. Aura's display is see-through, so black is invisible and the demos use bright, additive colours. |
| Safari on Apple Vision Pro | No passthrough | visionOS does not support `immersive-ar`. The demos run in `immersive-vr` with a floor grid and a sphere on each joint. |
| Browsers without WebXR | Fallback | The demo's clip from `media/`, and a prompt to open the page in a headset. |

Versions: Three.js 0.187.0, Rapier (`@dimforge/rapier3d-compat`) 0.21.0, both loaded from jsDelivr. Specifications: WebXR Device API (Candidate Recommendation Draft, November 2026) and WebXR Hand Input Module Level 1 (Working Draft, October 2026).

## License

See [LICENSE](LICENSE).
