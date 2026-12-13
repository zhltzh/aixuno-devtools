// Generate public/og.png (1200x630) for Aixuno Devtools social cards
import { createCanvas } from '@napi-rs/canvas'
import { writeFileSync } from 'node:fs'

const W = 1200
const H = 630
const canvas = createCanvas(W, H)
const ctx = canvas.getContext('2d')

// Deep navy gradient background (matches theme-color #070b16)
const grad = ctx.createLinearGradient(0, 0, W, H)
grad.addColorStop(0, '#070b16')
grad.addColorStop(0.55, '#0d1730')
grad.addColorStop(1, '#12244d')
ctx.fillStyle = grad
ctx.fillRect(0, 0, W, H)

// Subtle grid dots
ctx.fillStyle = 'rgba(47,107,255,0.18)'
for (let x = 40; x < W; x += 48) {
  for (let y = 40; y < H; y += 48) {
    ctx.fillRect(x, y, 3, 3)
  }
}

// Brand block: rounded square with white "V" (matches favicon)
const bx = 80
const by = 88
const bs = 96
ctx.fillStyle = '#2f6bff'
ctx.beginPath()
ctx.roundRect(bx, by, bs, bs, 20)
ctx.fill()
ctx.fillStyle = '#ffffff'
ctx.font = '700 64px Arial'
ctx.textBaseline = 'middle'
ctx.textAlign = 'center'
ctx.fillText('V', bx + bs / 2, by + bs / 2 + 4)

// Brand wordmark
ctx.textAlign = 'left'
ctx.fillStyle = '#9db8ff'
ctx.font = '600 30px Arial'
ctx.fillText('AIXUNO', bx + bs + 24, by + 34)
ctx.fillStyle = '#ffffff'
ctx.font = '700 34px Arial'
ctx.fillText('Devtools', bx + bs + 24, by + 72)

// Headline
ctx.fillStyle = '#ffffff'
ctx.font = '700 72px Arial'
ctx.fillText('Free Local Utilities', 84, 360)

// Subline
ctx.fillStyle = '#b7c6e8'
ctx.font = '400 38px Arial'
ctx.fillText('40+ browser tools · files never leave your device', 84, 428)

// Feature chips
const chips = ['No upload', 'No sign-up', 'Free forever']
let cx = 84
ctx.font = '600 26px Arial'
for (const c of chips) {
  const w = ctx.measureText(c).width + 44
  ctx.fillStyle = 'rgba(47,107,255,0.22)'
  ctx.beginPath()
  ctx.roundRect(cx, 480, w, 52, 26)
  ctx.fill()
  ctx.strokeStyle = 'rgba(47,107,255,0.55)'
  ctx.lineWidth = 1.5
  ctx.stroke()
  ctx.fillStyle = '#dce7ff'
  ctx.fillText(c, cx + 22, 512)
  cx += w + 18
}

// Corner mark
ctx.textAlign = 'right'
ctx.fillStyle = '#6f83b5'
ctx.font = '400 26px Arial'
ctx.fillText('aixuno.com', W - 60, H - 52)

writeFileSync(new URL('../public/og.png', import.meta.url), canvas.toBuffer('image/png'))
console.log('public/og.png generated (1200x630)')
