// Renders the launcher icon layers from one drawing. Run: node scripts/icons.mjs
import sharp from 'sharp'

const layer = (back, card, lines, tick) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><g transform="translate(256 256) scale(.86) translate(-254 -252)">
  ${back}
  <mask id="m"><rect width="512" height="512" fill="#fff"/>${lines}${tick}</mask>
  ${card}</g></svg>`
const card = (fill, extra = '') => `<rect x="122" y="132" width="252" height="262" rx="42" fill="${fill}" ${extra}/>`
const lines = (c) => `<rect x="160" y="180" width="176" height="26" rx="13" fill="${c}"/><rect x="160" y="226" width="84" height="26" rx="13" fill="${c}"/>`
const tick = (c) => `<path d="M172 324l38 38 82-88" fill="none" stroke="${c}" stroke-width="34" stroke-linecap="round" stroke-linejoin="round"/>`
const back = (c) => `<rect x="150" y="112" width="236" height="250" rx="40" fill="${c}" transform="rotate(9 268 237)"/>`

const out = 'android/app/src/main/res/drawable-nodpi/'
const png = (svg, name) => sharp(Buffer.from(svg)).resize(432, 432).png().toFile(out + name)
await Promise.all([
  png(layer(back('#0f7f94'), card('#e9fbff') + lines('#0a2f38') + tick('#06a9c4'), '', ''), 'ic_foreground.png'),
  png(layer('', card('#fff', 'mask="url(#m)"'), lines('#000'), tick('#000')), 'ic_monochrome.png'),
])
