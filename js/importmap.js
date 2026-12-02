// The one place library versions are pinned. Loaded as a classic script before any module,
// so every page shares the same import map without repeating it.
{
  const THREE_VERSION = '0.187.0'
  const RAPIER_VERSION = '0.21.0'
  const npm = 'https://cdn.jsdelivr.net/npm'
  const map = {
    imports: {
      three: `${npm}/three@${THREE_VERSION}/build/three.module.js`,
      'three/addons/': `${npm}/three@${THREE_VERSION}/examples/jsm/`,
      rapier: `${npm}/@dimforge/rapier3d-compat@${RAPIER_VERSION}/dist/rapier.mjs`,
    },
  }
  document.write(`<script type="importmap">${JSON.stringify(map)}</script>`)
}
