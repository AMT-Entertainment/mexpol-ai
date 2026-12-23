const fs = require('fs'),
  { createCanvas } = require('@napi-rs/canvas')
const dir = 'dist/work/mexpol.iconset'
fs.mkdirSync(dir, { recursive: true })
function render(size) {
  const c = createCanvas(size, size),
    ctx = c.getContext('2d')
  ctx.scale(size / 1024, size / 1024)
  const g = ctx.createLinearGradient(0, 0, 500, 900)
  g.addColorStop(0, '#4681ff')
  g.addColorStop(1, '#1645c9')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.roundRect(50, 50, 924, 924, 218)
  ctx.fill()
  ctx.fillStyle = 'white'
  ctx.translate(142, 216)
  ctx.scale(16, 16)
  ctx.beginPath()
  for (const point of [
    [0, 32],
    [10, 4],
    [19, 4],
    [23, 19],
    [33, 4],
    [43, 4],
    [45, 32],
    [35, 32],
    [34, 18],
    [25, 32],
    [18, 32],
    [14, 18],
    [9, 32],
  ])
    ctx.lineTo(...point)
  ctx.closePath()
  ctx.fill()
  return c.toBuffer('image/png')
}
for (const size of [16, 32, 128, 256, 512])
  for (const scale of [1, 2])
    fs.writeFileSync(
      dir + '/icon_' + size + 'x' + size + (scale === 2 ? '@2x' : '') + '.png',
      render(size * scale),
    )
fs.writeFileSync('packaging/icon.png', render(512))
const sizes = [16, 24, 32, 48, 64, 128, 256],
  header = Buffer.alloc(6 + 16 * sizes.length)
header.writeUInt16LE(1, 2)
header.writeUInt16LE(sizes.length, 4)
let pos = header.length
const pngs = sizes.map((size, i) => {
  const b = render(size),
    o = 6 + i * 16
  header[o] = header[o + 1] = size % 256
  header.writeUInt16LE(1, o + 4)
  header.writeUInt16LE(32, o + 6)
  header.writeUInt32LE(b.length, o + 8)
  header.writeUInt32LE(pos, o + 12)
  pos += b.length
  return b
})
fs.writeFileSync('packaging/icon.ico', Buffer.concat([header, ...pngs]))
