/**
 * Cuts Clara out of her light-blue studio background so whatever is behind her (the hero
 * video) shows through. Square crop from the top of the portrait; she fades out at the collar.
 */
export function cutout(img: HTMLImageElement, size: number): HTMLCanvasElement {
  const S = size
  const c = document.createElement('canvas')
  c.width = c.height = S
  const x = c.getContext('2d', { willReadFrequently: true })!
  const side = Math.min(img.naturalWidth, img.naturalHeight)
  x.drawImage(img, (img.naturalWidth - side) / 2, 0, side, side, 0, 0, S, S)
  const d = x.getImageData(0, 0, S, S)
  const p = d.data
  if (p[3] < 250) return c // already transparent art: nothing to cut

  // background colour from the two top corners
  const patch = (x0: number, y0: number) => {
    let r = 0, g = 0, b = 0, n = 0
    for (let y = y0; y < y0 + 12; y++)
      for (let xx = x0; xx < x0 + 12; xx++) {
        const i = (y * S + xx) * 4
        r += p[i]; g += p[i + 1]; b += p[i + 2]; n++
      }
    return [r / n, g / n, b / n]
  }
  const A = patch(2, 2), B = patch(S - 14, 2)
  const bg = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2]
  const dbg = (k: number) => { const i = k * 4; return Math.hypot(p[i] - bg[0], p[i + 1] - bg[1], p[i + 2] - bg[2]) }
  const step = (a: number, b: number) => { const i = a * 4, j = b * 4; return Math.hypot(p[i] - p[j], p[i + 1] - p[j + 1], p[i + 2] - p[j + 2]) }

  // flood-fill the background in from the top and sides
  const mask = new Uint8Array(S * S), q = new Int32Array(S * S)
  let h = 0, t = 0
  const seed = (k: number) => { if (!mask[k] && dbg(k) < 34) { mask[k] = 1; q[t++] = k } }
  for (let i = 0; i < S; i++) seed(i)
  for (let y = 0; y < S * 0.8; y++) { seed(y * S); seed(y * S + S - 1) }
  while (h < t) {
    const k = q[h++], xx = k % S, y = (k / S) | 0
    const nb = [xx > 0 ? k - 1 : -1, xx < S - 1 ? k + 1 : -1, y > 0 ? k - S : -1, y < S - 1 ? k + S : -1]
    for (const n of nb) if (n >= 0 && !mask[n] && dbg(n) < 58 && step(n, k) < 7) { mask[n] = 1; q[t++] = n }
  }

  // distance (px, up to 3) from the background, for a soft, de-fringed edge
  const near = new Uint8Array(S * S).fill(9)
  for (let k = 0; k < S * S; k++) if (mask[k]) near[k] = 0
  for (let pass = 1; pass <= 3; pass++)
    for (let k = 0; k < S * S; k++) {
      if (near[k] !== 9) continue
      const xx = k % S, y = (k / S) | 0
      if ((xx > 0 && near[k - 1] === pass - 1) || (xx < S - 1 && near[k + 1] === pass - 1) ||
          (y > 0 && near[k - S] === pass - 1) || (y < S - 1 && near[k + S] === pass - 1)) near[k] = pass
    }
  for (let k = 0; k < S * S; k++) {
    const i = k * 4, v = ((k / S) | 0) / S
    let a = near[k] === 0 ? 0 : near[k] > 2 ? 1 : Math.min(1, Math.max(0.15, (dbg(k) - 10) / 55))
    if (a > 0 && a < 1) for (let ch = 0; ch < 3; ch++) p[i + ch] = Math.max(0, Math.min(255, (p[i + ch] - (1 - a) * bg[ch]) / a))
    if (v > 0.8) { const f = Math.min(1, (v - 0.8) / 0.17); a *= 1 - f * f * (3 - 2 * f) } // fade out at the collar
    p[i + 3] = a * 255
  }
  x.putImageData(d, 0, 0)
  return c
}
