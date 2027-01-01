import { jsPDF } from 'jspdf'

export function makeSvg(project, options = {}) {
  const { width, height, background, spacing, dotDiameter, dots } = project
  const bg = background === 'white' ? '<rect width="100%" height="100%" fill="#fff"/>' : ''
  const circles = dots.map(dot => {
    const cx = (dot.col + 0.5) * spacing
    const cy = (dot.row + 0.5) * spacing
    return `<circle cx="${cx}" cy="${cy}" r="${dotDiameter / 2}" fill="${dot.color}"/>`
  }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}">${bg}${circles}</svg>`
}

export function downloadText(filename, text, type) {
  const blob = new Blob([text], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function exportPng(project) {
  const svg = makeSvg(project)
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const img = new Image()
  img.onload = () => {
    const scale = 4
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(project.width * scale)
    canvas.height = Math.round(project.height * scale)
    const ctx = canvas.getContext('2d')
    if (project.background === 'white') {
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    canvas.toBlob(png => {
      const link = document.createElement('a')
      const pngUrl = URL.createObjectURL(png)
      link.href = pngUrl
      link.download = 'dotcraft-design.png'
      link.click()
      URL.revokeObjectURL(pngUrl)
      URL.revokeObjectURL(url)
    }, 'image/png')
  }
  img.src = url
}

export function exportA4(project, copies = 1, gap = 5) {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const pageW = 210, pageH = 297, margin = 10
  const usableW = pageW - margin * 2, usableH = pageH - margin * 2
  const cols = Math.max(1, Math.floor((usableW + gap) / (project.width + gap)))
  const rows = Math.max(1, Math.floor((usableH + gap) / (project.height + gap)))
  const perPage = cols * rows
  const totalPages = Math.ceil(copies / perPage)
  let placed = 0
  for (let page = 0; page < totalPages; page++) {
    if (page) pdf.addPage('a4', 'portrait')
    for (let i = 0; i < perPage && placed < copies; i++, placed++) {
      const col = i % cols
      const row = Math.floor(i / cols)
      const x = margin + col * (project.width + gap)
      const y = margin + row * (project.height + gap)
      if (x + project.width > pageW - margin || y + project.height > pageH - margin) continue
      if (project.background === 'white') {
        pdf.setFillColor(255, 255, 255)
        pdf.rect(x, y, project.width, project.height, 'F')
      }
      project.dots.forEach(dot => {
        const cx = x + (dot.col + 0.5) * project.spacing
        const cy = y + (dot.row + 0.5) * project.spacing
        pdf.setFillColor(dot.color)
        pdf.circle(cx, cy, project.dotDiameter / 2, 'F')
      })
      pdf.setDrawColor(120)
      pdf.setLineWidth(0.2)
      pdf.rect(x, y, project.width, project.height)
    }
    pdf.setFontSize(7)
    pdf.setTextColor(100)
    pdf.text('DOTCRAFT STUDIO · Print at 100% / Actual size', margin, pageH - 4)
    pdf.setDrawColor(0)
    pdf.setLineWidth(0.25)
    pdf.line(margin, pageH - 8, margin + 50, pageH - 8)
    pdf.text('50 mm calibration line', margin, pageH - 1)
  }
  pdf.save('dotcraft-a4-print.pdf')
}
