// Genera los PNG de la PWA a partir de public/icon.svg (solo hace falta al cambiar el icono).
import sharp from 'sharp'
import { fileURLToPath } from 'node:url'
const p = (n) => fileURLToPath(new URL(`../public/${n}`, import.meta.url))
const src = p('icon.svg')
await sharp(src).resize(192, 192).png().toFile(p('icon-192.png'))
await sharp(src).resize(512, 512).png().toFile(p('icon-512.png'))
await sharp(src).resize(400, 400).extend({ top: 56, bottom: 56, left: 56, right: 56, background: '#050607' }).png().toFile(p('icon-512-maskable.png'))
await sharp(src).resize(180, 180).png().toFile(p('apple-touch-icon.png'))
console.log('Iconos generados')
