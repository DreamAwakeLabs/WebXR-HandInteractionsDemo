// The one place the Three.js version is pinned. Loaded as a classic script before any module,
// so every page shares the same import map without repeating it.
{
  const THREE_VERSION = '0.187.0'
  const cdn = `https://cdn.jsdelivr.net/npm/three@${THREE_VERSION}`
  const map = { imports: { three: `${cdn}/build/three.module.js`, 'three/addons/': `${cdn}/examples/jsm/` } }
  document.write(`<script type="importmap">${JSON.stringify(map)}</script>`)
}
