// QV-131 A chart as a PNG image: the chart's SVG with every colour, line and font of the app's light theme written into
// it (the CSS tokens and classes do not travel with a file), the panel's title and the legend drawn above it, on a white
// background, at twice the size shown. Runs in the browser only (canvas); nothing leaves the machine.

const kept = ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin', 'opacity', 'fill-opacity', 'stroke-opacity', 'font-size', 'font-family', 'font-weight', 'font-variant-numeric', 'text-anchor', 'dominant-baseline', 'letter-spacing']
// Parts of the chart that only the pointer shows (the hover band) are left out of the image.
const leftOut = '.viz-selected-band, .viz-crosshair'

export interface LegendEntry { label: string; color: string }

// The light theme's values, read in one go: the page switches to light, the styles are read, the page switches back —
// in the same task, so nothing is painted in between.
function lightStyles<T>(read: () => T): T {
  const root = document.documentElement, before = root.getAttribute('data-theme')
  root.setAttribute('data-theme', 'light')
  try { return read() } finally { if (before == null) root.removeAttribute('data-theme'); else root.setAttribute('data-theme', before) }
}

const escapeXml = (text: string) => text.replace(/[<>&"']/g, (char) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[char] ?? char)

// The SVG markup of the image: title, legend, then the chart, all with their light-theme styles written in.
export function chartSvg(svg: SVGSVGElement, title: string, legend: LegendEntry[]): { markup: string; width: number; height: number } {
  return lightStyles(() => {
    const clone = svg.cloneNode(true) as SVGSVGElement
    const source = [svg, ...svg.querySelectorAll('*')], target = [clone, ...clone.querySelectorAll('*')]
    source.forEach((element, index) => {
      const copy = target[index] as SVGElement, style = getComputedStyle(element)
      copy.removeAttribute('class')
      copy.setAttribute('style', kept.map((name) => `${name}:${style.getPropertyValue(name)}`).join(';'))
    })
    clone.querySelectorAll('title').forEach((node) => node.remove())
    svg.querySelectorAll(leftOut).forEach((node) => { const at = source.indexOf(node); (target[at] as Element | undefined)?.remove() })
    const probe = document.createElement('span')
    document.body.append(probe)
    const resolve = (color: string) => { probe.style.color = color; return getComputedStyle(probe).color }
    const colors = legend.map((entry) => resolve(entry.color)), text = resolve('var(--text)'), muted = resolve('var(--text-2)')
    probe.remove()
    const width = Number(svg.getAttribute('width')) || svg.getBoundingClientRect().width
    const chartHeight = Number(svg.getAttribute('height')) || svg.getBoundingClientRect().height
    const font = "font-family:system-ui,-apple-system,'Segoe UI',sans-serif"
    let x = 16
    const keys = legend.map((entry, index) => {
      const item = `<line x1="${x}" x2="${x + 18}" y1="52" y2="52" stroke="${colors[index]}" stroke-width="3" stroke-linecap="round"/><text x="${x + 24}" y="56" style="${font};font-size:12px;fill:${muted}">${escapeXml(entry.label)}</text>`
      x += 24 + entry.label.length * 7 + 20
      return item
    }).join('')
    clone.setAttribute('x', '0'); clone.setAttribute('y', '72')
    const height = chartHeight + 72
    const markup = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#ffffff"/><text x="16" y="26" style="${font};font-size:15px;font-weight:600;fill:${text}">${escapeXml(title)}</text>${keys}${new XMLSerializer().serializeToString(clone)}</svg>`
    return { markup, width, height }
  })
}

// The PNG itself, at scale times the size (2: sharp on a slide or in a document).
export async function chartPng(svg: SVGSVGElement, title: string, legend: LegendEntry[], scale = 2): Promise<Blob> {
  const { markup, width, height } = chartSvg(svg, title, legend)
  const image = new Image()
  image.decoding = 'sync'
  await new Promise<void>((resolve, reject) => { image.onload = () => resolve(); image.onerror = () => reject(new Error('The chart could not be drawn as an image.')); image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}` })
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale); canvas.height = Math.round(height * scale)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('This browser cannot draw images.')
  context.scale(scale, scale)
  context.drawImage(image, 0, 0, width, height)
  return await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('The image could not be made.')), 'image/png'))
}
