import { jsPDF } from 'jspdf'

export function makeSvg(project) {
  const { width, height, background, spacing, dotDiameter, dots, obstacles = [] } = project
  const bg = background === 'white' ? '<rect width="100%" height="100%" fill="#fff"/>' : ''
  const blocked = obstacles.map(o => o.shape === 'circle' ? `<circle cx="${o.x}" cy="${o.y}" r="${o.diameter/2}" fill="#d9d6ce" fill-opacity=".55" stroke="#777" stroke-dasharray="1 1"/>` : `<rect x="${o.x}" y="${o.y}" width="${o.width}" height="${o.height}" fill="#d9d6ce" fill-opacity=".55" stroke="#777" stroke-dasharray="1 1"/>`).join('')
  const circles = dots.map(dot => {
    const cx = (dot.col + 0.5) * spacing
    const cy = (dot.row + 0.5) * spacing
    return `<circle cx="${cx}" cy="${cy}" r="${dotDiameter / 2}" fill="${dot.color}"/>`
  }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}">${bg}${blocked}${circles}</svg>`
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

export function exportA4(items, gap = 5) {
  const pageW = 210, pageH = 297, margin = 10
  const usableW = pageW - margin * 2, usableH = pageH - margin - 20
  const copies = items.flatMap(item => Array.from({ length: item.copies }, () => item.project))
  if (!copies.length) { alert('Add at least one design to the print sheet.'); return }
  const oversized = copies.find(p => p.width > usableW || p.height > usableH)
  if (oversized) {
    alert(`“${oversized.projectName || 'This design'}” is larger than the printable A4 area. Reduce its physical dimensions or use a larger sheet.`)
    return
  }
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  let x = margin, y = margin, rowHeight = 0, pageHasDesign = false
  const newPage = () => {
    if (pageHasDesign) pdf.addPage('a4', 'portrait')
    x = margin; y = margin; rowHeight = 0; pageHasDesign = false
  }
  for (const project of copies) {
    if (x + project.width > pageW - margin) {
      x = margin
      y += rowHeight + gap
      rowHeight = 0
    }
    if (y + project.height > pageH - margin) newPage()
    if (project.background === 'white' || project.background === 'custom') {
      const hex = project.background === 'white' ? '#ffffff' : (project.backgroundColor || '#f3eee5')
      pdf.setFillColor(parseInt(hex.slice(1,3),16), parseInt(hex.slice(3,5),16), parseInt(hex.slice(5,7),16))
      pdf.rect(x, y, project.width, project.height, 'F')
    }
    ;(project.obstacles || []).forEach(o => { pdf.setFillColor(220, 218, 210); pdf.setDrawColor(100); if (o.shape === 'circle') pdf.circle(x + o.x, y + o.y, o.diameter / 2, 'FD'); else pdf.rect(x + o.x, y + o.y, o.width, o.height, 'FD') })
    project.dots.forEach(dot => {
      const cx = x + (dot.col + 0.5) * project.spacing
      const cy = y + (dot.row + 0.5) * project.spacing
      pdf.setFillColor(dot.color)
      pdf.circle(cx, cy, project.dotDiameter / 2, 'F')
    })
    pdf.setDrawColor(150)
    pdf.setLineWidth(0.2)
    pdf.rect(x, y, project.width, project.height)
    x += project.width + gap
    rowHeight = Math.max(rowHeight, project.height)
    pageHasDesign = true
  }
  const pages = pdf.getNumberOfPages()
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page)
    pdf.setFontSize(7)
    pdf.setTextColor(100)
    pdf.text('DOTCRAFT STUDIO · Print at 100% / Actual size', margin, pageH - 4)
    pdf.setDrawColor(0)
    pdf.setLineWidth(0.25)
    pdf.line(margin, pageH - 10, margin + 50, pageH - 10)
    pdf.text('50 mm calibration line', margin, pageH - 2)
  }
  pdf.save('dotcraft-a4-print.pdf')
}
