// Site-wide constants and the demo registry. The index grid, every demo page, and the
// no-XR fallback read from here.

/** Link to the "10 things you can do in mixed reality" video. Leave empty to hide the link. */
export const VIDEO_URL = ''

export const SITE = {
  title: 'XR Hand Interactions',
  tagline: 'Ten hand-tracking moves you can try in your headset browser.',
  home: { label: 'Dream Awake Labs', href: 'https://dreamawakelabs.com' },
  workshop: { label: 'Bring this to your team as a workshop', href: 'https://dreamawakelabs.com/workshops#xr-hand-interactions' },
  repo: 'https://github.com/DreamAwakeLabs/WebXR-HandInteractionsDemo',
}

/**
 * The ten demos in video order. `ready` marks the ones that are built; the index links only to those.
 * A demo's page is demos/<id>-<slug>.html, its script js/demos/<id>-<slug>.js, its clip media/<id>.mp4.
 */
export const DEMOS = [
  { id: '01', slug: 'finger-gun', name: 'Finger-gun', instruction: 'Point your finger, drop your thumb, and zap.', ready: false },
  { id: '02', slug: 'spell-casting', name: 'Spell casting', instruction: 'Make three hand shapes in a row to cast a spell.', ready: false },
  { id: '03', slug: 'slingshot', name: 'Slingshot', instruction: 'Pinch, pull back, and let go. Farther means faster.', ready: false },
  { id: '04', slug: 'catch-and-throw', name: 'Catch and throw back', instruction: 'A portal opens in your wall. Catch the ball and throw it back.', ready: false },
  { id: '05', slug: 'squeeze-to-charge', name: 'Squeeze to charge', instruction: 'Squeeze your fist to charge up. Open your hand to blast.', ready: false },
  { id: '06', slug: 'two-hand-shaping', name: 'Two-hand shaping', instruction: 'Pack a snowball with both hands. Tighter means faster.', ready: false },
  { id: '07', slug: 'flick', name: 'Flick', instruction: 'Flick it like a paper football, right across your desk.', ready: false },
  { id: '08', slug: 'puppeteering', name: 'Puppeteering', instruction: 'Walk your fingers, and a tiny hero walks with you.', ready: false },
  { id: '09', slug: 'conducting', name: 'Conducting', instruction: 'Wave your hands like a conductor to lead your army.', ready: false },
  { id: '10', slug: 'clap-and-snap', name: 'Clap and snap', instruction: 'Clap for a shockwave. Snap for a flame.', ready: false },
]

export const demoById = (id) => DEMOS.find((d) => d.id === id)
/** Paths are relative to the site root; pages in demos/ pass '../' as the base. */
export const demoPage = (demo, base = '') => `${base}demos/${demo.id}-${demo.slug}.html`
export const demoClip = (demo, base = '') => `${base}media/${demo.id}.mp4`
