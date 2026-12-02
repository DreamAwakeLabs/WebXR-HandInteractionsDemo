# XR Hand Interactions

Ten small WebXR hand-tracking demos, one per move from the "10 things you can do in mixed reality" video. Open the site in a headset browser, pick a demo, and try the move with your own hands.

Plain Three.js with ES modules. Static files, no build step.

## Layout

- `index.html`: the ten demos as a grid
- `js/config.js`: the video link and the demo registry (name, instruction, and whether it is built)
- `css/site.css`: shared styles
- `media/NN.mp4`: fallback clip per demo, shown when the browser has no mixed reality support

## Deploy

Any static host works. On Vercel, import the repository with the framework preset "Other" and no build command; the repository root is the site.
