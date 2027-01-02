import { useEffect, useMemo, useRef, useState } from 'react'
import { downloadText, exportA4, exportPng, makeSvg } from './engine/exporters'

const initialPalette = ['#d83c4c', '#78a51d', '#e58a9c', '#e6b64c', '#333333', '#ffffff']
const clamp = (n, min, max) => Math.min(max, Math.max(min, n))

export default function App() {
  const [width, setWidth] = useState(80)
  const [height, setHeight] = useState(100)
  const [spacing, setSpacing] = useState(1.3)
  const [diameter, setDiameter] = useState(1)
  const [obstacles, setObstacles] = useState([])
  const [selectedObstacleId, setSelectedObstacleId] = useState(null)
  const [obstacleShape, setObstacleShape] = useState('rect')
  const [obstacleX, setObstacleX] = useState(10)
  const [obstacleY, setObstacleY] = useState(10)
  const [obstacleW, setObstacleW] = useState(20)
  const [obstacleH, setObstacleH] = useState(15)
  const [obstacleD, setObstacleD] = useState(15)
  const [background, setBackground] = useState('transparent')
  const [backgroundColor, setBackgroundColor] = useState('#f3eee5')
  const [palette, setPalette] = useState(initialPalette)
  const [color, setColor] = useState(initialPalette[0])
  const [dots, setDots] = useState([])
  const [mode, setMode] = useState('create')
  const [history, setHistory] = useState([])
  const [future, setFuture] = useState([])
  const [copies, setCopies] = useState(4)
  const [gap, setGap] = useState(5)
  const [printItems, setPrintItems] = useState([])
  const [projectName, setProjectName] = useState('Untitled pattern')
  const [showGrid, setShowGrid] = useState(true)
  const [savedPatterns, setSavedPatterns] = useState(() => { try { return JSON.parse(localStorage.getItem('dotcraft-saved-patterns') || '[]').filter(Boolean) } catch { return [] } })
  const [selectionMode, setSelectionMode] = useState(false)
  const [selectedDots, setSelectedDots] = useState([])
  const [selectionBox, setSelectionBox] = useState(null)
  const selectionBoxRef = useRef(null)
  const selectedDrag = useRef(null)
  const fileInput = useRef(null)
  const obstacleDrag = useRef(null)

  const cols = Math.max(1, Math.floor(width / spacing))
  const rows = Math.max(1, Math.floor(height / spacing))
  const project = useMemo(() => ({ projectName, width, height, spacing, dotDiameter: diameter, background, backgroundColor, dots, obstacles }), [projectName, width, height, spacing, diameter, background, backgroundColor, dots, obstacles])

  useEffect(() => { localStorage.setItem('dotcraft-saved-patterns', JSON.stringify(savedPatterns)) }, [savedPatterns])
  function savePattern(slot) {
    const snapshot = JSON.parse(JSON.stringify(project))
    setSavedPatterns(list => { const next = [...list]; next[slot] = snapshot; return next })
  }
  function addSavedPattern() { setSavedPatterns(list => [...list, JSON.parse(JSON.stringify(project))]) }
  function loadPattern(slot) {
    const p = savedPatterns[slot]
    if (!p) return
    setProjectName(p.projectName || 'Untitled pattern'); setWidth(p.width || 150); setHeight(p.height || 120)
    setSpacing(p.spacing || 5); setDiameter(p.dotDiameter || 1); setBackground(p.background || 'transparent')
    setBackgroundColor(p.backgroundColor || '#f3eee5'); setDots(p.dots || []); setObstacles(p.obstacles || [])
    setHistory([]); setFuture([]); setSelectedObstacleId(null); setMode('create')
  }
  function deletePattern(slot) { if (!window.confirm('Delete this saved pattern? This cannot be undone.')) return; setSavedPatterns(list => list.filter((p,i) => i !== slot)) }
  function selectedDotAction(action) {
    if (!selectedDots.length) return
    const keys = new Set(selectedDots)
    const chosen = dots.filter(d => keys.has(`${d.row},${d.col}`))
    const others = dots.filter(d => !keys.has(`${d.row},${d.col}`))
    if (action === 'delete') { commit(others); setSelectedDots([]); return }
    if (action === 'recolor') { if (color !== 'eraser') commit([...others,...chosen.map(d=>({...d,color}))]); return }
    if (action === 'copy') {
      const occupied = new Set(dots.map(d=>`${d.row},${d.col}`))
      const copied = chosen.map(d=>({...d,col:d.col+1})).filter(d=>d.col<cols&&d.row<rows&&!occupied.has(`${d.row},${d.col}`)&&!isBlocked(d.row,d.col))
      if (!copied.length) return
      commit([...dots,...copied]); setSelectedDots(copied.map(d=>`${d.row},${d.col}`)); return
    }
    const dc=action==='left'?-1:action==='right'?1:0, dr=action==='up'?-1:action==='down'?1:0
    const moved=chosen.map(d=>({...d,col:d.col+dc,row:d.row+dr}))
    const moving=new Set(chosen.map(d=>`${d.row},${d.col}`))
    if(moved.some(d=>d.col<0||d.col>=cols||d.row<0||d.row>=rows||isBlocked(d.row,d.col)||dots.some(o=>!moving.has(`${o.row},${o.col}`)&&o.row===d.row&&o.col===d.col))) return
    commit([...others,...moved]); setSelectedDots(moved.map(d=>`${d.row},${d.col}`))
  }
  function commit(next) {
    setHistory(h => [...h.slice(-49), dots])
    setFuture([])
    setDots(next)
  }
  function isBlocked(row, col) { const cx = (col + 0.5) * spacing, cy = (row + 0.5) * spacing; return obstacles.some(o => o.shape === 'circle' ? Math.hypot(cx-o.x, cy-o.y) <= o.diameter/2 : cx>=o.x && cx<=o.x+o.width && cy>=o.y && cy<=o.y+o.height) }
  function addObstacle() { const item = obstacleShape === 'circle' ? {id:Date.now(),shape:'circle',x:obstacleX,y:obstacleY,diameter:obstacleD} : {id:Date.now(),shape:'rect',x:obstacleX,y:obstacleY,width:obstacleW,height:obstacleH}; setObstacles(list => [...list,item]); setSelectedObstacleId(item.id) }
  function deleteSelectedObstacle() { if (selectedObstacleId == null) return; setObstacles(list => list.filter(o => o.id !== selectedObstacleId)); setSelectedObstacleId(null) }
  useEffect(() => {
    function handleKeyDown(e) {
      if (mode !== 'layout' || selectedObstacleId == null || (e.key !== 'Delete' && e.key !== 'Backspace')) return
      const target = e.target
      if (target instanceof HTMLElement && (target.isContentEditable || ['INPUT','TEXTAREA','SELECT'].includes(target.tagName))) return
      e.preventDefault()
      deleteSelectedObstacle()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [mode, selectedObstacleId])
  function paint(row, col, fromDrag = false) {
    if (mode !== 'create' || row < 0 || col < 0 || row >= rows || col >= cols) return
    if (isBlocked(row, col)) return
    const key = `${row},${col}`
    const exists = dots.some(d => `${d.row},${d.col}` === key)
    if (exists && fromDrag && color !== 'eraser') return
    if (exists && color !== 'eraser' && !fromDrag) { commit(dots.filter(d => `${d.row},${d.col}` !== key)); return }
    const next = dots.filter(d => `${d.row},${d.col}` !== key)
    if (color !== 'eraser') next.push({ row, col, color })
    commit(next)
  }
  function undo() {
    if (!history.length) return
    setFuture(f => [dots, ...f])
    setDots(history[history.length - 1])
    setHistory(h => h.slice(0, -1))
  }
  function redo() {
    if (!future.length) return
    setHistory(h => [...h, dots])
    setDots(future[0])
    setFuture(f => f.slice(1))
  }
  function addToPrintSheet() {
    const snapshot = JSON.parse(JSON.stringify(project))
    setPrintItems(items => [...items, { id: Date.now() + Math.random(), project: snapshot, copies: 1 }])
  }
  function saveProject() {
    downloadText('dotcraft-project.json', JSON.stringify(project, null, 2), 'application/json')
  }
  function loadProject(file) {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const p = JSON.parse(reader.result)
        if (!p.canvas && !Number.isFinite(p.width)) throw new Error('Invalid project')
        setWidth(p.width || p.canvas.width)
        setHeight(p.height || p.canvas.height)
        setSpacing(p.spacing || p.grid.spacing)
        setDiameter(p.dotDiameter || p.grid.dotDiameter)
        setBackground(p.background || p.canvas.background || 'transparent')
        setBackgroundColor(p.backgroundColor || '#f3eee5')
        setDots(p.dots || [])
        setObstacles(p.obstacles || [])
        if (p.projectName) setProjectName(p.projectName)
        setHistory([]); setFuture([])
      } catch { alert('This project file could not be opened.') }
    }
    reader.readAsText(file)
  }

  const dotMap = new Map(dots.map(d => [`${d.row},${d.col}`, d.color]))
  function canvasPoint(e) {
    const svg = e.currentTarget
    const rect = svg.getBoundingClientRect()
    const style = window.getComputedStyle(svg)
    const borderLeft = parseFloat(style.borderLeftWidth) || 0
    const borderRight = parseFloat(style.borderRightWidth) || 0
    const borderTop = parseFloat(style.borderTopWidth) || 0
    const borderBottom = parseFloat(style.borderBottomWidth) || 0
    const contentWidth = rect.width - borderLeft - borderRight
    const contentHeight = rect.height - borderTop - borderBottom
    if (contentWidth <= 0 || contentHeight <= 0) return null
    // Re-read the rendered bounds for every event so browser zoom and responsive resizing
    // are reflected immediately. Keep out-of-bounds values while dragging obstacles.
    return {
      x: (e.clientX - rect.left - borderLeft) * width / contentWidth,
      y: (e.clientY - rect.top - borderTop) * height / contentHeight
    }
  }
  function startObstacleDrag(e) {
    const target = e.target.closest('[data-obstacle-id]')
    if (!target) { setSelectedObstacleId(null); return }
    const id = Number(target.getAttribute('data-obstacle-id'))
    const item = obstacles.find(o => o.id === id)
    if (!item) return
    setSelectedObstacleId(id)
    const p = canvasPoint(e)
    if (!p) return
    obstacleDrag.current = { id, offsetX: p.x - item.x, offsetY: p.y - item.y }
    e.currentTarget.setPointerCapture(e.pointerId)
    e.preventDefault()
  }
  function moveObstacle(e) {
    if (!obstacleDrag.current) return
    const p = canvasPoint(e)
    if (!p) return
    const { id, offsetX, offsetY } = obstacleDrag.current
    setObstacles(list => list.map(o => {
      if (o.id !== id) return o
      const minX = o.shape === 'circle' ? o.diameter / 2 : 0
      const minY = o.shape === 'circle' ? o.diameter / 2 : 0
      const maxX = o.shape === 'circle' ? width - o.diameter / 2 : width - o.width
      const maxY = o.shape === 'circle' ? height - o.diameter / 2 : height - o.height
      return { ...o, x: clamp(p.x - offsetX, minX, Math.max(minX, maxX)), y: clamp(p.y - offsetY, minY, Math.max(minY, maxY)) }
    }))
  }
  return <div className="app-shell">
    <header className="topbar">
      <a className="brand" href="#"><span className="brand-mark">●</span> DOTCRAFT <i>STUDIO</i></a>
      <div className="top-actions"><div className="mode-switch"><button className={mode === "create" ? "active" : ""} onClick={() => setMode("create")}>Create</button><button className={mode === "layout" ? "active" : ""} onClick={() => setMode("layout")}>Layout</button></div>
        <button className="quiet" onClick={undo} disabled={!history.length}>Undo</button>
        <button className="quiet" onClick={redo} disabled={!future.length}>Redo</button>
        <button className="quiet" onClick={saveProject}>Save project</button>
        <button className="primary" onClick={() => exportPng(project)}>Download PNG ↓</button>
      </div>
    </header>
    <main>
      <section className="intro">
        <div><div className="eyebrow">A LITTLE DOT, A LOT OF POSSIBILITY</div><h1>Make something <em>by hand.</em></h1><p>Design a dot pattern, set its real-world dimensions, then print a guide for your glass or acrylic project.</p></div>
        <div className="project-name"><label>PROJECT NAME</label><input value={projectName} onChange={e => setProjectName(e.target.value)} /></div>
      </section>
      <div className="workspace">
        <aside className="panel settings">
          <div className="panel-heading"><span>01 / CANVAS</span><b>Dimensions</b></div>
          <div className="two-fields"><label>Width <small>mm</small><input type="number" min="10" max="500" value={width} onChange={e => setWidth(clamp(+e.target.value || 10, 10, 500))}/></label><label>Height <small>mm</small><input type="number" min="10" max="500" value={height} onChange={e => setHeight(clamp(+e.target.value || 10, 10, 500))}/></label></div>
          <label className="field-label spacing-field">Dot spacing<div className="spacing-input-wrap"><input type="number" aria-label="Dot spacing in millimetres" min="1" max="10.5" step="0.1" value={spacing} onChange={e => { if (e.target.value === "") return; const value = clamp(Math.round(Number(e.target.value) * 10) / 10, 1, 10.5); setSpacing(value) }}/><span>mm</span></div></label>
          <label className="field-label">Dot diameter <b>{diameter} mm</b><input type="range" min="0.5" max={Math.max(1, spacing)} step="0.1" value={Math.min(diameter, spacing)} onChange={e => setDiameter(+e.target.value)}/></label>
          <div className="field-label">Surface preview</div>
          <div className="segmented"><button className={background === 'transparent' ? 'selected' : ''} onClick={() => setBackground('transparent')}>Transparent</button><button className={background === 'white' ? 'selected' : ''} onClick={() => setBackground('white')}>White</button><button className={background === 'custom' ? 'selected' : ''} onClick={() => setBackground('custom')}>Custom</button></div>
          {background === 'custom' && <label className="color-picker-row">Background colour <input type="color" value={backgroundColor} onChange={e => setBackgroundColor(e.target.value)}/><span>{backgroundColor.toUpperCase()}</span></label>}
          <label className="checkline"><input type="checkbox" checked={showGrid} onChange={e => setShowGrid(e.target.checked)}/> Show alignment grid</label>
          <div className="stats"><span>{cols} columns</span><span>{rows} rows</span><span>{dots.length} dots</span></div>
          {mode === "layout" && <><div className="panel-heading palette-heading"><span>02 / LAYOUT</span><b>Blocked areas</b></div>
          <p className="obstacle-help">Mark magnets, clips or fittings. Click a blocked area to select it, then drag to move. Press Delete or Backspace to remove the selected area. Dots cannot be painted inside these areas.</p>
          <div className="segmented"><button className={obstacleShape === 'rect' ? 'selected' : ''} onClick={() => setObstacleShape('rect')}>Rectangle</button><button className={obstacleShape === 'circle' ? 'selected' : ''} onClick={() => setObstacleShape('circle')}>Circle</button></div>
          <div className="obstacle-fields"><label>X position (mm)<input type="number" value={obstacleX} onChange={e => setObstacleX(+e.target.value)}/></label><label>Y position (mm)<input type="number" value={obstacleY} onChange={e => setObstacleY(+e.target.value)}/></label>
          {obstacleShape === 'rect' ? <><label>Width (mm)<input type="number" min="1" value={obstacleW} onChange={e => setObstacleW(+e.target.value)}/></label><label>Height (mm)<input type="number" min="1" value={obstacleH} onChange={e => setObstacleH(+e.target.value)}/></label></> : <label>Diameter (mm)<input type="number" min="1" value={obstacleD} onChange={e => setObstacleD(+e.target.value)}/></label>}</div>
          <button className="add-obstacle" onClick={addObstacle}>Add blocked area</button>
          {obstacles.length > 0 && <div className="obstacle-list">{obstacles.map((o,i) => <div key={o.id} className={selectedObstacleId === o.id ? 'selected-obstacle' : ''} onClick={() => setSelectedObstacleId(o.id)}><span>{i + 1}. {o.shape === 'circle' ? 'Circle Ø' + o.diameter : 'Rectangle ' + o.width + ' × ' + o.height} mm · ({o.x}, {o.y})</span><button onClick={e => { e.stopPropagation(); setObstacles(list => list.filter(x => x.id !== o.id)); if (selectedObstacleId === o.id) setSelectedObstacleId(null) }}>×</button></div>)}</div>}
          </>}{mode === "create" && <><div className="panel-heading palette-heading"><span>02 / CREATE</span><b>Paint palette</b></div>
          <div className="palette">{palette.map(c => <button key={c} title={c} className={color === c ? 'swatch active' : 'swatch'} style={{ background: c }} onClick={() => setColor(c)}/>)}
            <label className="add-swatch custom-swatch" title="Choose a custom dot colour">+<input type="color" value={/^#[0-9a-f]{6}$/i.test(color) ? color : '#6f8caa'} onChange={e => { const c=e.target.value; setPalette(p => p.includes(c) ? p : [...p,c]); setColor(c) }}/></label>
          </div>
          <div className="palette-tools"><button onClick={() => setColor('eraser')} className={color === 'eraser' ? 'selected-tool' : ''}>⌫ Delete dots</button><button onClick={() => commit([])}>Clear canvas</button></div>
          </>}{mode === "layout" && <div className="import-row"><button onClick={() => fileInput.current?.click()}>Import project JSON</button><input ref={fileInput} type="file" accept=".json,application/json" hidden onChange={e => loadProject(e.target.files?.[0])}/></div>}
        </aside>
        <section className="editor-area">
          <div className="editor-toolbar"><div><span className="live-dot"/> {mode === "create" ? "CREATE MODE · DOT PATTERN" : "LAYOUT MODE · BLOCKED AREAS"}</div><span>{width} × {height} mm · 100% proportions</span></div>{mode === "create" && <div className="selection-tools"><button className={selectionMode ? "selected-tool" : ""} onClick={() => { setSelectionMode(v => !v); setSelectionBox(null); setSelectedDots([]) }}>{selectionMode ? "Cancel selection" : "Select area"}</button>{selectedDots.length > 0 && <><span>{selectedDots.length} dots selected</span><button onClick={() => selectedDotAction("copy")}>Copy beside</button><button disabled={color === "eraser"} onClick={() => selectedDotAction("recolor")}>Apply colour</button><button onClick={() => selectedDotAction("left")}>←</button><button onClick={() => selectedDotAction("right")}>→</button><button onClick={() => selectedDotAction("up")}>↑</button><button onClick={() => selectedDotAction("down")}>↓</button><button onClick={() => selectedDotAction("delete")}>Delete</button></>}</div>}
          <div className="canvas-stage">
            <svg className={mode === "layout" ? "dot-canvas layout-mode" : "dot-canvas"} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid meet" style={{ width: 'min(100%, 760px)', height: 'auto', aspectRatio: `${width} / ${height}`, display: 'block', pointerEvents: 'all', background: background === 'white' ? '#fff' : background === 'custom' ? backgroundColor : 'transparent' }} onContextMenu={e => e.preventDefault()} onPointerDown={e=>{
              if(mode==='layout'){startObstacleDrag(e);return}
              const p=canvasPoint(e);if(!p)return
              const col=Math.floor(p.x/spacing),row=Math.floor(p.y/spacing)
              if(selectionMode){const box={x1:p.x,y1:p.y,x2:p.x,y2:p.y};selectionBoxRef.current=box;setSelectionBox(box);e.currentTarget.setPointerCapture(e.pointerId);return}
              if(selectedDots.includes(`${row},${col}`)){
                selectedDrag.current={x:p.x,y:p.y,base:dots.map(d=>({...d})),keys:[...selectedDots],changed:false}
                e.currentTarget.setPointerCapture(e.pointerId);e.preventDefault();return
              }
              paint(row,col);e.currentTarget.setPointerCapture(e.pointerId)
            }} onPointerMove={e=>{
              if(mode==='layout'){moveObstacle(e);return}
              if(e.buttons!==1)return
              const p=canvasPoint(e);if(!p)return
              if(selectionMode&&selectionBoxRef.current){const box={...selectionBoxRef.current,x2:p.x,y2:p.y};selectionBoxRef.current=box;setSelectionBox(box);return}
              if(selectedDrag.current){
                const drag=selectedDrag.current,dc=Math.round((p.x-drag.x)/spacing),dr=Math.round((p.y-drag.y)/spacing),keys=new Set(drag.keys)
                const chosen=drag.base.filter(d=>keys.has(`${d.row},${d.col}`)),others=drag.base.filter(d=>!keys.has(`${d.row},${d.col}`))
                const moved=chosen.map(d=>({...d,col:d.col+dc,row:d.row+dr}))
                if(moved.every(d=>d.col>=0&&d.col<cols&&d.row>=0&&d.row<rows&&!isBlocked(d.row,d.col))&&!moved.some(d=>others.some(o=>o.row===d.row&&o.col===d.col))){
                  setDots([...others,...moved]);setSelectedDots(moved.map(d=>`${d.row},${d.col}`));drag.changed=dc!==0||dr!==0
                }return
              }
              paint(Math.floor(p.y/spacing),Math.floor(p.x/spacing),true)
            }} onPointerUp={()=>{
              obstacleDrag.current=null
              if(selectedDrag.current?.changed){setHistory(h=>[...h.slice(-49),dots]);setFuture([])}
              selectedDrag.current=null
              const box=selectionBoxRef.current
              if(box){const minX=Math.min(box.x1,box.x2),maxX=Math.max(box.x1,box.x2),minY=Math.min(box.y1,box.y2),maxY=Math.max(box.y1,box.y2)
                setSelectedDots(dots.filter(d=>{const x=(d.col+.5)*spacing,y=(d.row+.5)*spacing;return x>=minX&&x<=maxX&&y>=minY&&y<=maxY}).map(d=>`${d.row},${d.col}`))
                selectionBoxRef.current=null;setSelectionBox(null)
              }
            }} onPointerCancel={()=>{obstacleDrag.current=null;selectedDrag.current=null;selectionBoxRef.current=null;setSelectionBox(null)}}>
              <rect x="0" y="0" width={width} height={height} fill="transparent" pointerEvents="all"/>
              {showGrid && <g stroke="#aaa" strokeWidth=".18" opacity=".38">{Array.from({length: cols + 1}, (_,i) => <line key={'v'+i} x1={i*spacing} y1="0" x2={i*spacing} y2={height}/>)}{Array.from({length: rows + 1}, (_,i) => <line key={'h'+i} x1="0" y1={i*spacing} x2={width} y2={i*spacing}/>)}</g>}
              {obstacles.map(o => o.shape === 'circle' ? <circle key={'ob-'+o.id} data-obstacle-id={o.id} cx={o.x} cy={o.y} r={o.diameter/2} className={selectedObstacleId === o.id ? 'obstacle-shape selected' : 'obstacle-shape'}/> : <rect key={'ob-'+o.id} data-obstacle-id={o.id} x={o.x} y={o.y} width={o.width} height={o.height} className={selectedObstacleId === o.id ? 'obstacle-shape selected' : 'obstacle-shape'}/>)}{dots.map(d => <circle key={d.row+'-'+d.col} cx={(d.col+.5)*spacing} cy={(d.row+.5)*spacing} r={diameter/2} fill={d.color} stroke={selectedDots.includes(`${d.row},${d.col}`) ? '#222' : 'none'} strokeWidth={selectedDots.includes(`${d.row},${d.col}`) ? '.35' : 0} pointerEvents="none"/>)}{selectionBox && <rect x={Math.min(selectionBox.x1,selectionBox.x2)} y={Math.min(selectionBox.y1,selectionBox.y2)} width={Math.abs(selectionBox.x2-selectionBox.x1)} height={Math.abs(selectionBox.y2-selectionBox.y1)} fill="#78936b" fillOpacity=".12" stroke="#78936b" strokeDasharray="1 1" pointerEvents="none"/>}
            </svg>
          </div>
          <div className="canvas-foot"><span>{mode === "create" ? "Click an empty cell to add a dot · Click an existing dot to delete it" : selectedObstacleId != null ? "Block selected · Press Delete to remove" : "Click a block to select · Drag to move · Delete to remove"}</span><span>DOT PITCH {spacing} MM</span></div>
          <div className="export-strip"><div><b>Ready to make it real?</b><span>Export your design or prepare an A4 print sheet.</span></div><button onClick={() => downloadText('dotcraft-design.svg', makeSvg(project), 'image/svg+xml')}>Download SVG ↓</button><button className="primary" onClick={() => exportPng(project)}>Download PNG ↓</button></div>
        </section>
        <aside className="panel saved-sidebar"><div className="panel-heading"><span>03 / PATTERN LIBRARY</span><b>Saved patterns</b></div><p className="saved-help">Save as many designs as you need in this browser.</p><button className="add-saved-pattern" onClick={addSavedPattern}>＋ Save current pattern</button><div className="saved-sidebar-list">{savedPatterns.map((p,i)=><div className="saved-sidebar-item" key={i}><b>{p.projectName || "Untitled pattern"}</b><small>{p.width} × {p.height} mm · {(p.dots||[]).length} dots</small><div><button onClick={()=>loadPattern(i)}>Load</button><button onClick={()=>savePattern(i)}>Update</button><button className="remove-print" onClick={()=>deletePattern(i)}>Delete</button></div></div>)}</div></aside>
      </div>
      <section className="print-panel">
        <div className="print-title"><div><div className="eyebrow">04 / PRINT WORKSHOP</div><h2>Arrange on A4</h2><p>Add different saved designs, choose how many copies you need, and arrange them together on A4 at their real-world sizes.</p></div><div className="a4-tag">A4 · 210 × 297 mm</div></div>
        <div className="print-add-row"><button onClick={addToPrintSheet}>＋ Add current design to sheet</button><span>Tip: open another JSON project, then add it too.</span></div>
        {printItems.length > 0 && <div className="print-list">{printItems.map((item, index) => <div className="print-item" key={item.id}><div><b>{index + 1}. {item.project.projectName || 'Untitled design'}</b><small>{item.project.width} × {item.project.height} mm · {item.project.dots.length} dots</small></div><label>Copies<input type="number" min="1" max="100" value={item.copies} onChange={e => setPrintItems(items => items.map(x => x.id === item.id ? { ...x, copies: clamp(+e.target.value || 1, 1, 100) } : x))}/></label><button className="remove-print" onClick={() => setPrintItems(items => items.filter(x => x.id !== item.id))}>Remove</button></div>)}</div>}
        <div className="print-controls"><label>Gap between designs (mm)<input type="number" min="0" max="30" value={gap} onChange={e => setGap(clamp(+e.target.value || 0, 0, 30))}/></label><div className="print-summary">A4 portrait · 10 mm margins · 100% scale · {printItems.reduce((n, item) => n + item.copies, 0)} copies queued</div><button className="primary" onClick={() => exportA4(printItems, gap)}>Download A4 PDF ↓</button></div>
        <p className="note">Designs keep their physical dimensions. If the sheet fills up, more A4 pages are added automatically. Print using “Actual size” or “100%”, not “Fit to page”.</p>
      </section>
    </main>
    <footer>DOTCRAFT STUDIO <span>Made for the joy of making.</span></footer>
  </div>
}  useEffect(() => {
    function handleKeyDown(e) {
      const t=e.target
      if(t instanceof HTMLElement&&(t.isContentEditable||['INPUT','TEXTAREA','SELECT'].includes(t.tagName))) return
      if(mode==='layout'&&selectedObstacleId!=null&&(e.key==='Delete'||e.key==='Backspace')){e.preventDefault();deleteSelectedObstacle();return}
      if(mode!=='create'||!selectedDots.length)return
      const map={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down'}
      if(map[e.key]){e.preventDefault();selectedDotAction(map[e.key])}
      if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();selectedDotAction('delete')}
    }
    window.addEventListener('keydown',handleKeyDown)
    return()=>window.removeEventListener('keydown',handleKeyDown)
  },[mode,selectedObstacleId,selectedDots,dots,color,cols,rows,obstacles,spacing])
  function paint(row, col, fromDrag = false) {
    if (mode !== 'create' || row < 0 || col < 0 || row >= rows || col >= cols) return
    if (isBlocked(row, col)) return
    const key = `${row},${col}`
    const exists = dots.some(d => `${d.row},${d.col}` === key)
    if (exists && fromDrag && color !== 'eraser') return
    if (exists && color !== 'eraser' && !fromDrag) { commit(dots.filter(d => `${d.row},${d.col}` !== key)); return }
    const next = dots.filter(d => `${d.row},${d.col}` !== key)
    if (color !== 'eraser') next.push({ row, col, color })
    commit(next)
  }
  function undo() {
    if (!history.length) return
    setFuture(f => [dots, ...f])
    setDots(history[history.length - 1])
    setHistory(h => h.slice(0, -1))
  }
  function redo() {
    if (!future.length) return
    setHistory(h => [...h, dots])
    setDots(future[0])
    setFuture(f => f.slice(1))
  }
  function addToPrintSheet() {
    const snapshot = JSON.parse(JSON.stringify(project))
    setPrintItems(items => [...items, { id: Date.now() + Math.random(), project: snapshot, copies: 1 }])
  }
  function saveProject() {
    downloadText('dotcraft-project.json', JSON.stringify(project, null, 2), 'application/json')
  }
  function loadProject(file) {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const p = JSON.parse(reader.result)
        if (!p.canvas && !Number.isFinite(p.width)) throw new Error('Invalid project')
        setWidth(p.width || p.canvas.width)
        setHeight(p.height || p.canvas.height)
        setSpacing(p.spacing || p.grid.spacing)
        setDiameter(p.dotDiameter || p.grid.dotDiameter)
        setBackground(p.background || p.canvas.background || 'transparent')
        setBackgroundColor(p.backgroundColor || '#f3eee5')
        setDots(p.dots || [])
        setObstacles(p.obstacles || [])
        if (p.projectName) setProjectName(p.projectName)
        setHistory([]); setFuture([])
      } catch { alert('This project file could not be opened.') }
    }
    reader.readAsText(file)
  }

  const dotMap = new Map(dots.map(d => [`${d.row},${d.col}`, d.color]))
  function canvasPoint(e) {
    const svg = e.currentTarget
    const rect = svg.getBoundingClientRect()
    const style = window.getComputedStyle(svg)
    const borderLeft = parseFloat(style.borderLeftWidth) || 0
    const borderRight = parseFloat(style.borderRightWidth) || 0
    const borderTop = parseFloat(style.borderTopWidth) || 0
    const borderBottom = parseFloat(style.borderBottomWidth) || 0
    const contentWidth = rect.width - borderLeft - borderRight
    const contentHeight = rect.height - borderTop - borderBottom
    if (contentWidth <= 0 || contentHeight <= 0) return null
    // Re-read the rendered bounds for every event so browser zoom and responsive resizing
    // are reflected immediately. Keep out-of-bounds values while dragging obstacles.
    return {
      x: (e.clientX - rect.left - borderLeft) * width / contentWidth,
      y: (e.clientY - rect.top - borderTop) * height / contentHeight
    }
  }
  function startObstacleDrag(e) {
    const target = e.target.closest('[data-obstacle-id]')
    if (!target) { setSelectedObstacleId(null); return }
    const id = Number(target.getAttribute('data-obstacle-id'))
    const item = obstacles.find(o => o.id === id)
    if (!item) return
    setSelectedObstacleId(id)
    const p = canvasPoint(e)
    if (!p) return
    obstacleDrag.current = { id, offsetX: p.x - item.x, offsetY: p.y - item.y }
    e.currentTarget.setPointerCapture(e.pointerId)
    e.preventDefault()
  }
  function moveObstacle(e) {
    if (!obstacleDrag.current) return
    const p = canvasPoint(e)
    if (!p) return
    const { id, offsetX, offsetY } = obstacleDrag.current
    setObstacles(list => list.map(o => {
      if (o.id !== id) return o
      const minX = o.shape === 'circle' ? o.diameter / 2 : 0
      const minY = o.shape === 'circle' ? o.diameter / 2 : 0
      const maxX = o.shape === 'circle' ? width - o.diameter / 2 : width - o.width
      const maxY = o.shape === 'circle' ? height - o.diameter / 2 : height - o.height
      return { ...o, x: clamp(p.x - offsetX, minX, Math.max(minX, maxX)), y: clamp(p.y - offsetY, minY, Math.max(minY, maxY)) }
    }))
  }
  return <div className="app-shell">
    <header className="topbar">
      <a className="brand" href="#"><span className="brand-mark">●</span> DOTCRAFT <i>STUDIO</i></a>
      <div className="top-actions"><div className="mode-switch"><button className={mode === "create" ? "active" : ""} onClick={() => setMode("create")}>Create</button><button className={mode === "layout" ? "active" : ""} onClick={() => setMode("layout")}>Layout</button></div>
        <button className="quiet" onClick={undo} disabled={!history.length}>Undo</button>
        <button className="quiet" onClick={redo} disabled={!future.length}>Redo</button>
        <button className="quiet" onClick={saveProject}>Save project</button>
        <button className="primary" onClick={() => exportPng(project)}>Download PNG ↓</button>
      </div>
    </header>
    <main>
      <section className="intro">
        <div><div className="eyebrow">A LITTLE DOT, A LOT OF POSSIBILITY</div><h1>Make something <em>by hand.</em></h1><p>Design a dot pattern, set its real-world dimensions, then print a guide for your glass or acrylic project.</p></div>
        <div className="project-name"><label>PROJECT NAME</label><input value={projectName} onChange={e => setProjectName(e.target.value)} /></div>
      </section>
      <div className="workspace">
        <aside className="panel settings">
          <div className="panel-heading"><span>01 / CANVAS</span><b>Dimensions</b></div>
          <div className="two-fields"><label>Width <small>mm</small><input type="number" min="10" max="500" value={width} onChange={e => setWidth(clamp(+e.target.value || 10, 10, 500))}/></label><label>Height <small>mm</small><input type="number" min="10" max="500" value={height} onChange={e => setHeight(clamp(+e.target.value || 10, 10, 500))}/></label></div>
          <label className="field-label spacing-field">Dot spacing<div className="spacing-input-wrap"><input type="number" aria-label="Dot spacing in millimetres" min="1" max="10.5" step="0.1" value={spacing} onChange={e => { if (e.target.value === "") return; const value = clamp(Math.round(Number(e.target.value) * 10) / 10, 1, 10.5); setSpacing(value) }}/><span>mm</span></div></label>
          <label className="field-label">Dot diameter <b>{diameter} mm</b><input type="range" min="0.5" max={Math.max(1, spacing)} step="0.1" value={Math.min(diameter, spacing)} onChange={e => setDiameter(+e.target.value)}/></label>
          <div className="field-label">Surface preview</div>
          <div className="segmented"><button className={background === 'transparent' ? 'selected' : ''} onClick={() => setBackground('transparent')}>Transparent</button><button className={background === 'white' ? 'selected' : ''} onClick={() => setBackground('white')}>White</button><button className={background === 'custom' ? 'selected' : ''} onClick={() => setBackground('custom')}>Custom</button></div>
          {background === 'custom' && <label className="color-picker-row">Background colour <input type="color" value={backgroundColor} onChange={e => setBackgroundColor(e.target.value)}/><span>{backgroundColor.toUpperCase()}</span></label>}
          <label className="checkline"><input type="checkbox" checked={showGrid} onChange={e => setShowGrid(e.target.checked)}/> Show alignment grid</label>
          <div className="stats"><span>{cols} columns</span><span>{rows} rows</span><span>{dots.length} dots</span></div>
          {mode === "layout" && <><div className="panel-heading palette-heading"><span>02 / LAYOUT</span><b>Blocked areas</b></div>
          <p className="obstacle-help">Mark magnets, clips or fittings. Click a blocked area to select it, then drag to move. Press Delete or Backspace to remove the selected area. Dots cannot be painted inside these areas.</p>
          <div className="segmented"><button className={obstacleShape === 'rect' ? 'selected' : ''} onClick={() => setObstacleShape('rect')}>Rectangle</button><button className={obstacleShape === 'circle' ? 'selected' : ''} onClick={() => setObstacleShape('circle')}>Circle</button></div>
          <div className="obstacle-fields"><label>X position (mm)<input type="number" value={obstacleX} onChange={e => setObstacleX(+e.target.value)}/></label><label>Y position (mm)<input type="number" value={obstacleY} onChange={e => setObstacleY(+e.target.value)}/></label>
          {obstacleShape === 'rect' ? <><label>Width (mm)<input type="number" min="1" value={obstacleW} onChange={e => setObstacleW(+e.target.value)}/></label><label>Height (mm)<input type="number" min="1" value={obstacleH} onChange={e => setObstacleH(+e.target.value)}/></label></> : <label>Diameter (mm)<input type="number" min="1" value={obstacleD} onChange={e => setObstacleD(+e.target.value)}/></label>}</div>
          <button className="add-obstacle" onClick={addObstacle}>Add blocked area</button>
          {obstacles.length > 0 && <div className="obstacle-list">{obstacles.map((o,i) => <div key={o.id} className={selectedObstacleId === o.id ? 'selected-obstacle' : ''} onClick={() => setSelectedObstacleId(o.id)}><span>{i + 1}. {o.shape === 'circle' ? 'Circle Ø' + o.diameter : 'Rectangle ' + o.width + ' × ' + o.height} mm · ({o.x}, {o.y})</span><button onClick={e => { e.stopPropagation(); setObstacles(list => list.filter(x => x.id !== o.id)); if (selectedObstacleId === o.id) setSelectedObstacleId(null) }}>×</button></div>)}</div>}
          </>}{mode === "create" && <><div className="panel-heading palette-heading"><span>02 / CREATE</span><b>Paint palette</b></div>
          <div className="palette">{palette.map(c => <button key={c} title={c} className={color === c ? 'swatch active' : 'swatch'} style={{ background: c }} onClick={() => setColor(c)}/>)}
            <label className="add-swatch custom-swatch" title="Choose a custom dot colour">+<input type="color" value={/^#[0-9a-f]{6}$/i.test(color) ? color : '#6f8caa'} onChange={e => { const c=e.target.value; setPalette(p => p.includes(c) ? p : [...p,c]); setColor(c) }}/></label>
          </div>
          <div className="palette-tools"><button onClick={() => setColor('eraser')} className={color === 'eraser' ? 'selected-tool' : ''}>⌫ Delete dots</button><button onClick={() => commit([])}>Clear canvas</button></div>
          </>}{mode === "layout" && <div className="import-row"><button onClick={() => fileInput.current?.click()}>Import project JSON</button><input ref={fileInput} type="file" accept=".json,application/json" hidden onChange={e => loadProject(e.target.files?.[0])}/></div>}
        </aside>
        <section className="editor-area">
          <div className="editor-toolbar"><div><span className="live-dot"/> {mode === "create" ? "CREATE MODE · DOT PATTERN" : "LAYOUT MODE · BLOCKED AREAS"}</div><span>{width} × {height} mm · 100% proportions</span></div>{mode === "create" && <div className="selection-tools"><button className={selectionMode ? "selected-tool" : ""} onClick={() => { setSelectionMode(v => !v); setSelectionBox(null); setSelectedDots([]) }}>{selectionMode ? "Cancel selection" : "Select area"}</button>{selectedDots.length > 0 && <><span>{selectedDots.length} dots selected</span><button onClick={() => selectedDotAction("copy")}>Copy + offset</button><button onClick={() => selectedDotAction("recolor")}>Apply colour</button><button onClick={() => selectedDotAction("left")}>←</button><button onClick={() => selectedDotAction("right")}>→</button><button onClick={() => selectedDotAction("up")}>↑</button><button onClick={() => selectedDotAction("down")}>↓</button><button onClick={() => selectedDotAction("delete")}>Delete</button></>}</div>}
          <div className="canvas-stage">
            <svg className={mode === "layout" ? "dot-canvas layout-mode" : "dot-canvas"} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid meet" style={{ width: 'min(100%, 760px)', height: 'auto', aspectRatio: `${width} / ${height}`, display: 'block', pointerEvents: 'all', background: background === 'white' ? '#fff' : background === 'custom' ? backgroundColor : 'transparent' }} onContextMenu={e => e.preventDefault()} onPointerDown={e => { if (mode === 'layout') { startObstacleDrag(e); return } const p = canvasPoint(e); if (!p) return; if (selectionMode) { setSelectionBox({ x1:p.x, y1:p.y, x2:p.x, y2:p.y }); e.currentTarget.setPointerCapture(e.pointerId); return } paint(Math.floor(p.y / spacing), Math.floor(p.x / spacing)); e.currentTarget.setPointerCapture(e.pointerId) }} onPointerMove={e => { if (mode === 'layout') { moveObstacle(e); return } if (e.buttons !== 1) return; const p = canvasPoint(e); if (!p) return; if (selectionMode && selectionBox) { setSelectionBox(box => box ? { ...box, x2:p.x, y2:p.y } : null); return } paint(Math.floor(p.y / spacing), Math.floor(p.x / spacing), true) }} onPointerUp={() => { obstacleDrag.current = null; if (selectionBox) { const minX=Math.min(selectionBox.x1,selectionBox.x2), maxX=Math.max(selectionBox.x1,selectionBox.x2), minY=Math.min(selectionBox.y1,selectionBox.y2), maxY=Math.max(selectionBox.y1,selectionBox.y2); setSelectedDots(dots.filter(d => { const x=(d.col+.5)*spacing,y=(d.row+.5)*spacing; return x>=minX && x<=maxX && y>=minY && y<=maxY }).map(d => `${d.row},${d.col}`)); setSelectionBox(null) } }} onPointerCancel={() => { obstacleDrag.current = null }}>
              <rect x="0" y="0" width={width} height={height} fill="transparent" pointerEvents="all"/>
              {showGrid && <g stroke="#aaa" strokeWidth=".18" opacity=".38">{Array.from({length: cols + 1}, (_,i) => <line key={'v'+i} x1={i*spacing} y1="0" x2={i*spacing} y2={height}/>)}{Array.from({length: rows + 1}, (_,i) => <line key={'h'+i} x1="0" y1={i*spacing} x2={width} y2={i*spacing}/>)}</g>}
              {obstacles.map(o => o.shape === 'circle' ? <circle key={'ob-'+o.id} data-obstacle-id={o.id} cx={o.x} cy={o.y} r={o.diameter/2} className={selectedObstacleId === o.id ? 'obstacle-shape selected' : 'obstacle-shape'}/> : <rect key={'ob-'+o.id} data-obstacle-id={o.id} x={o.x} y={o.y} width={o.width} height={o.height} className={selectedObstacleId === o.id ? 'obstacle-shape selected' : 'obstacle-shape'}/>)}{dots.map(d => <circle key={d.row+'-'+d.col} cx={(d.col+.5)*spacing} cy={(d.row+.5)*spacing} r={diameter/2} fill={d.color} stroke={selectedDots.includes(`${d.row},${d.col}`) ? '#222' : 'none'} strokeWidth={selectedDots.includes(`${d.row},${d.col}`) ? '.35' : 0} pointerEvents="none"/>)}{selectionBox && <rect x={Math.min(selectionBox.x1,selectionBox.x2)} y={Math.min(selectionBox.y1,selectionBox.y2)} width={Math.abs(selectionBox.x2-selectionBox.x1)} height={Math.abs(selectionBox.y2-selectionBox.y1)} fill="#78936b" fillOpacity=".12" stroke="#78936b" strokeDasharray="1 1" pointerEvents="none"/>}
            </svg>
          </div>
          <div className="canvas-foot"><span>{mode === "create" ? "Click an empty cell to add a dot · Click an existing dot to delete it" : selectedObstacleId != null ? "Block selected · Press Delete to remove" : "Click a block to select · Drag to move · Delete to remove"}</span><span>DOT PITCH {spacing} MM</span></div>
          <div className="export-strip"><div><b>Ready to make it real?</b><span>Export your design or prepare an A4 print sheet.</span></div><button onClick={() => downloadText('dotcraft-design.svg', makeSvg(project), 'image/svg+xml')}>Download SVG ↓</button><button className="primary" onClick={() => exportPng(project)}>Download PNG ↓</button></div>
        </section>
        <aside className="panel saved-sidebar"><div className="panel-heading"><span>03 / PATTERN LIBRARY</span><b>Saved patterns</b></div><p className="saved-help">Save as many designs as you need in this browser.</p><button className="add-saved-pattern" onClick={addSavedPattern}>＋ Save current pattern</button><div className="saved-sidebar-list">{savedPatterns.map((p,i)=><div className="saved-sidebar-item" key={i}><b>{p.projectName || "Untitled pattern"}</b><small>{p.width} × {p.height} mm · {(p.dots||[]).length} dots</small><div><button onClick={()=>loadPattern(i)}>Load</button><button onClick={()=>savePattern(i)}>Update</button><button className="remove-print" onClick={()=>deletePattern(i)}>Delete</button></div></div>)}</div></aside>
      </div>
      <section className="print-panel">
        <div className="print-title"><div><div className="eyebrow">04 / PRINT WORKSHOP</div><h2>Arrange on A4</h2><p>Add different saved designs, choose how many copies you need, and arrange them together on A4 at their real-world sizes.</p></div><div className="a4-tag">A4 · 210 × 297 mm</div></div>
        <div className="print-add-row"><button onClick={addToPrintSheet}>＋ Add current design to sheet</button><span>Tip: open another JSON project, then add it too.</span></div>
        {printItems.length > 0 && <div className="print-list">{printItems.map((item, index) => <div className="print-item" key={item.id}><div><b>{index + 1}. {item.project.projectName || 'Untitled design'}</b><small>{item.project.width} × {item.project.height} mm · {item.project.dots.length} dots</small></div><label>Copies<input type="number" min="1" max="100" value={item.copies} onChange={e => setPrintItems(items => items.map(x => x.id === item.id ? { ...x, copies: clamp(+e.target.value || 1, 1, 100) } : x))}/></label><button className="remove-print" onClick={() => setPrintItems(items => items.filter(x => x.id !== item.id))}>Remove</button></div>)}</div>}
        <div className="print-controls"><label>Gap between designs (mm)<input type="number" min="0" max="30" value={gap} onChange={e => setGap(clamp(+e.target.value || 0, 0, 30))}/></label><div className="print-summary">A4 portrait · 10 mm margins · 100% scale · {printItems.reduce((n, item) => n + item.copies, 0)} copies queued</div><button className="primary" onClick={() => exportA4(printItems, gap)}>Download A4 PDF ↓</button></div>
        <p className="note">Designs keep their physical dimensions. If the sheet fills up, more A4 pages are added automatically. Print using “Actual size” or “100%”, not “Fit to page”.</p>
      </section>
    </main>
    <footer>DOTCRAFT STUDIO <span>Made for the joy of making.</span></footer>
  </div>
}
