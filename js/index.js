// Index page: the ten demos as a grid, from the registry in config.js.
import { DEMOS, SITE, VIDEO_URL, demoPage } from './config.js'

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props)
  node.append(...children)
  return node
}

document.querySelector('#tagline').textContent = SITE.tagline

const links = document.querySelector('#links')
if (VIDEO_URL) links.append(el('a', { className: 'btn', href: VIDEO_URL }, 'Watch the video'))
links.append(el('a', { className: 'btn btn--quiet', href: SITE.workshop.href }, SITE.workshop.label))

document.querySelector('#grid').append(
  ...DEMOS.map((demo) => {
    const body = [
      el('span', { className: 'card__num' }, demo.id),
      el('h2', { className: 'card__name' }, demo.name),
      el('p', { className: 'card__text' }, demo.instruction),
    ]
    return el(
      'li',
      {},
      demo.ready
        ? el('a', { className: 'card', href: demoPage(demo) }, ...body)
        : el('div', { className: 'card card--pending' }, ...body, el('span', { className: 'card__state' }, 'In the works')),
    )
  }),
)

document.querySelector('#foot').append(
  el('a', { href: SITE.home.href }, SITE.home.label),
  el('a', { href: SITE.repo }, 'Source on GitHub'),
  el('a', { href: 'debug.html' }, 'Gesture debug'),
)

// Tell visitors up front whether this browser can run the demos.
const status = document.querySelector('#xr-status')
const supported = navigator.xr ? await navigator.xr.isSessionSupported('immersive-ar').catch(() => false) : false
status.textContent = supported
  ? 'This browser supports mixed reality. Pick a demo and press Enter.'
  : 'Open this page in a headset browser (Meta Quest, Android XR) to try the demos with your hands.'
status.dataset.ok = String(supported)
