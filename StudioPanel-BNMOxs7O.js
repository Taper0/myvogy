const n=`(function (global) {\r
  'use strict';\r
\r
  const VogyNav = (global.VogyNav = global.VogyNav || {});\r
\r
  const BLUEPRINT_PRESETS = {\r
    '1e': { file: 'assets/blueprints/1э.jpg', label: '1 этаж (разметка)', strip: 'auto' },\r
    '2e': { file: 'assets/blueprints/2э.jpg', label: '2 этаж (разметка)', strip: 'auto' },\r
    '3e': { file: 'assets/blueprints/3ээ.jpg', label: '3 этаж (разметка)', strip: 'auto' },\r
    '4e': { file: 'assets/blueprints/4э.jpg', label: '4 этаж (разметка)', strip: 'auto' },\r
    '0e': { file: 'assets/blueprints/0э.jpg', label: 'Подвал (разметка)', strip: 'auto' },\r
    'full_sheet': { file: 'assets/blueprints/galkinskaya-3-bti.jpg', label: 'Общий лист БТИ (1 эт. полоса)', strip: 'floor1' }\r
  };\r
\r
  const BTI_STRIP_PRESETS = {\r
    auto: { y0: 0, y1: 1 },\r
    floor4: { y0: 0.01, y1: 0.165 },\r
    floor3: { y0: 0.165, y1: 0.335 },\r
    floor2: { y0: 0.335, y1: 0.505 },\r
    floor1: { y0: 0.505, y1: 0.745 },\r
    floor0: { y0: 0.745, y1: 0.94 }\r
  };\r
\r
  function pointInPoly(px, py, poly) {\r
    let inside = false;\r
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {\r
      const xi = poly[i].x, yi = poly[i].y;\r
      const xj = poly[j].x, yj = poly[j].y;\r
      const intersect = (yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / ((yj - yi) || 1e-9) + xi;\r
      if (intersect) inside = !inside;\r
    }\r
    return inside;\r
  }\r
\r
  function parseSVGBlueprint(svgText) {\r
    const parser = new DOMParser();\r
    const doc = parser.parseFromString(svgText, 'image/svg+xml');\r
    const svg = doc.querySelector('svg');\r
    if (!svg) throw new Error('Некорректный SVG файл');\r
\r
    const vb = (svg.getAttribute('viewBox') || '0 0 1000 320').trim().split(/[\\s,]+/).map(Number);\r
    const minX = vb[0] || 0;\r
    const minY = vb[1] || 0;\r
    const vw = vb[2] || 1000;\r
    const vh = vb[3] || 320;\r
\r
    const worldW = 1000;\r
    const worldH = Math.max(240, Math.min(820, Math.round(1000 * (vh / vw))));\r
    const sx = worldW / vw;\r
    const sy = worldH / vh;\r
\r
    const texts = [...svg.querySelectorAll('text')].map((t) => ({\r
      x: (parseFloat(t.getAttribute('x') || 0) - minX) * sx,\r
      y: (parseFloat(t.getAttribute('y') || 0) - minY) * sy,\r
      text: t.textContent.trim()\r
    }));\r
\r
    const rooms = [];\r
    const corridors = [];\r
    let roomIdx = 1;\r
\r
    svg.querySelectorAll('rect').forEach((rect) => {\r
      const x = (parseFloat(rect.getAttribute('x') || 0) - minX) * sx;\r
      const y = (parseFloat(rect.getAttribute('y') || 0) - minY) * sy;\r
      const w = parseFloat(rect.getAttribute('width') || 0) * sx;\r
      const h = parseFloat(rect.getAttribute('height') || 0) * sy;\r
      if (w < 14 || h < 14 || (w > worldW * 0.92 && h > worldH * 0.88)) return;\r
\r
      const cls = (rect.getAttribute('class') || rect.getAttribute('data-type') || '').toLowerCase();\r
      if (cls.includes('corridor') || (w / h > 4.5 && h < 70)) {\r
        corridors.push({ id: \`svg-cor-\${corridors.length + 1}\`, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) });\r
        return;\r
      }\r
\r
      const nearbyText = texts.find((t) => t.x >= x && t.x <= x + w && t.y >= y && t.y <= y + h);\r
      const code = rect.getAttribute('data-code') || nearbyText?.text || \`К-\${roomIdx++}\`;\r
      let category = 'room';\r
      if (cls.includes('stair') || /лестн|ол|вл/i.test(code)) category = 'stairs';\r
      else if (/туалет\\s*ж|^ж$/i.test(code)) category = 'restroom_f';\r
      else if (/туалет\\s*м|^м$/i.test(code)) category = 'restroom_m';\r
      else if (cls.includes('entr') || /вход/i.test(code)) category = 'entrance';\r
\r
      rooms.push({\r
        id: \`svg-r-\${rooms.length + 1}\`,\r
        code: code.slice(0, 12),\r
        name: category === 'room' ? \`Помещение \${code}\` : code,\r
        category,\r
        x: Math.round(x),\r
        y: Math.round(y),\r
        w: Math.round(w),\r
        h: Math.round(h)\r
      });\r
    });\r
\r
    if (!corridors.length) {\r
      corridors.push({ id: 'svg-cor-auto', x: 30, y: Math.round(worldH / 2 - 18), w: worldW - 60, h: 36 });\r
    }\r
    return { width: worldW, height: worldH, customPlan: true, buildingShell: null, corridors, rooms, sourceFormat: 'SVG' };\r
  }\r
\r
  function parseDXFBlueprint(dxfText) {\r
    const lines = dxfText.split(/\\r?\\n/).map((s) => s.trim());\r
    const entities = [];\r
    for (let i = 0; i < lines.length - 1; i++) {\r
      if (lines[i] === '0' && (lines[i + 1] === 'LWPOLYLINE' || lines[i + 1] === 'LINE' || lines[i + 1] === 'TEXT' || lines[i + 1] === 'MTEXT')) {\r
        const type = lines[i + 1];\r
        const ent = { type, xs: [], ys: [], text: '' };\r
        i += 2;\r
        while (i < lines.length - 1 && lines[i] !== '0') {\r
          const code = lines[i];\r
          const val = lines[i + 1];\r
          if (code === '10' || code === '11') ent.xs.push(parseFloat(val));\r
          if (code === '20' || code === '21') ent.ys.push(parseFloat(val));\r
          if (code === '1') ent.text = val;\r
          i += 2;\r
        }\r
        i -= 1;\r
        entities.push(ent);\r
      }\r
    }\r
\r
    const allX = entities.flatMap((e) => e.xs).filter(Number.isFinite);\r
    const allY = entities.flatMap((e) => e.ys).filter(Number.isFinite);\r
    if (!allX.length || !allY.length) throw new Error('В DXF-файле не найдена геометрия');\r
\r
    const minX = Math.min(...allX);\r
    const maxX = Math.max(...allX);\r
    const minY = Math.min(...allY);\r
    const maxY = Math.max(...allY);\r
    const spanX = Math.max(1, maxX - minX);\r
    const spanY = Math.max(1, maxY - minY);\r
\r
    const worldW = 1000;\r
    const worldH = Math.max(240, Math.min(820, Math.round(1000 * (spanY / spanX))));\r
\r
    const mapX = (x) => ((x - minX) / spanX) * (worldW - 60) + 30;\r
    const mapY = (y) => worldH - 20 - ((y - minY) / spanY) * (worldH - 40);\r
\r
    const texts = entities\r
      .filter((e) => (e.type === 'TEXT' || e.type === 'MTEXT') && e.xs.length && e.ys.length)\r
      .map((e) => ({ x: mapX(e.xs[0]), y: mapY(e.ys[0]), text: e.text.replace(/\\\\[A-Za-z0-9]+;/g, '').trim() }));\r
\r
    const rooms = [];\r
    const corridors = [];\r
    let idx = 1;\r
\r
    for (const e of entities) {\r
      if (e.type === 'LWPOLYLINE' && e.xs.length >= 3) {\r
        const pts = [];\r
        const len = Math.min(e.xs.length, e.ys.length);\r
        for (let k = 0; k < len; k++) {\r
          pts.push({ x: Math.round(mapX(e.xs[k])), y: Math.round(mapY(e.ys[k])) });\r
        }\r
        const x0 = Math.min(...pts.map((p) => p.x));\r
        const x1 = Math.max(...pts.map((p) => p.x));\r
        const y0 = Math.min(...pts.map((p) => p.y));\r
        const y1 = Math.max(...pts.map((p) => p.y));\r
        const w = x1 - x0;\r
        const h = y1 - y0;\r
        if (w < 16 || h < 16 || (w > worldW * 0.9 && h > worldH * 0.85)) continue;\r
        if (w / h > 4.2 && h < 70) {\r
          corridors.push({ id: \`dxf-cor-\${corridors.length + 1}\`, x: Math.round(x0), y: Math.round(y0), w: Math.round(w), h: Math.round(h), poly: pts });\r
        } else {\r
          const lbl = texts.find((t) => pointInPoly(t.x, t.y, pts))?.text || \`К-\${idx++}\`;\r
          const cat = /лест|stair|ол|вл/i.test(lbl) ? 'stairs' : /туалет\\s*ж|^ж$/i.test(lbl) ? 'restroom_f' : /туалет\\s*м|^м$/i.test(lbl) ? 'restroom_m' : 'room';\r
          rooms.push({\r
            id: \`dxf-r-\${rooms.length + 1}\`,\r
            code: lbl.slice(0, 12),\r
            name: cat === 'room' ? \`Помещение \${lbl}\` : lbl,\r
            category: cat,\r
            x: Math.round(x0),\r
            y: Math.round(y0),\r
            w: Math.round(w),\r
            h: Math.round(h),\r
            poly: pts\r
          });\r
        }\r
      }\r
    }\r
\r
    return { width: worldW, height: worldH, customPlan: true, buildingShell: null, corridors, rooms, sourceFormat: 'DXF' };\r
  }\r
\r
  function parseJSONBlueprint(jsonText) {\r
    const data = JSON.parse(jsonText);\r
    if (data.type === 'FeatureCollection' && Array.isArray(data.features)) {\r
      const rooms = [];\r
      const corridors = [];\r
      for (const f of data.features) {\r
        const ring = f.geometry?.coordinates?.[0];\r
        if (!Array.isArray(ring) || ring.length < 4) continue;\r
        const poly = ring.slice(0, -1).map((p) => ({ x: Math.round(p[0]), y: Math.round(p[1]) }));\r
        const xs = poly.map((p) => p.x);\r
        const ys = poly.map((p) => p.y);\r
        const x = Math.min(...xs);\r
        const y = Math.min(...ys);\r
        const w = Math.max(...xs) - x;\r
        const h = Math.max(...ys) - y;\r
        const props = f.properties || {};\r
        if (props.category === 'corridor') {\r
          corridors.push({ id: props.id || \`geo-cor-\${corridors.length + 1}\`, x, y, w, h, poly });\r
        } else {\r
          rooms.push({\r
            id: props.id || \`geo-r-\${rooms.length + 1}\`,\r
            code: props.code || \`К-\${rooms.length + 1}\`,\r
            name: props.name || \`Помещение \${props.code || rooms.length + 1}\`,\r
            category: props.category || 'room',\r
            x, y, w, h, poly\r
          });\r
        }\r
      }\r
      return { width: 1000, height: 500, customPlan: true, buildingShell: null, corridors, rooms, sourceFormat: 'GeoJSON' };\r
    }\r
\r
    if (Array.isArray(data.rooms)) {\r
      const cleanRoom = (rm, idx) => {\r
        const out = {\r
          id: rm.id || \`json-r-\${idx + 1}\`,\r
          code: rm.code != null ? String(rm.code) : \`К-\${idx + 1}\`,\r
          name: rm.name != null ? String(rm.name) : \`Помещение \${rm.code || idx + 1}\`,\r
          category: rm.category || 'room',\r
          x: Math.round(Number(rm.x) || 0),\r
          y: Math.round(Number(rm.y) || 0),\r
          w: Math.round(Number(rm.w) || 0),\r
          h: Math.round(Number(rm.h) || 0)\r
        };\r
        if (rm.shortLabel != null) out.shortLabel = String(rm.shortLabel);\r
        if (Array.isArray(rm.poly) && rm.poly.length >= 3) out.poly = rm.poly.map((p) => ({ x: Number(p.x) || 0, y: Number(p.y) || 0 }));\r
        if (rm.labelPos && Number.isFinite(rm.labelPos.x) && Number.isFinite(rm.labelPos.y)) out.labelPos = { x: Number(rm.labelPos.x), y: Number(rm.labelPos.y) };\r
        if (Number.isFinite(rm.labelW)) out.labelW = Number(rm.labelW);\r
        if (rm.door === null) out.door = null;\r
        else if (rm.door && Number.isFinite(rm.door.x) && Number.isFinite(rm.door.y)) out.door = { x: Number(rm.door.x), y: Number(rm.door.y) };\r
        if (rm.noDoor) out.noDoor = true;\r
        if (Array.isArray(rm.extraDoors)) out.extraDoors = rm.extraDoors.filter((d) => d && Number.isFinite(d.x) && Number.isFinite(d.y)).map((d) => ({ x: Number(d.x), y: Number(d.y) }));\r
        if (Array.isArray(rm.connectFloors)) out.connectFloors = rm.connectFloors.filter((n) => Number.isInteger(n));\r
        if (Number.isInteger(rm.passageToFloor)) out.passageToFloor = rm.passageToFloor;\r
        if (typeof rm.passageTarget === 'string') out.passageTarget = rm.passageTarget;\r
        if (typeof rm.doorSide === 'string') out.doorSide = rm.doorSide;\r
        if (Array.isArray(rm.openEdges)) out.openEdges = rm.openEdges.map(String);\r
        if (rm.noWalls) out.noWalls = true;\r
        if (rm.openFloor) out.openFloor = true;\r
        if (rm.glassBooth) out.glassBooth = true;\r
        if (rm.atmKiosk) out.atmKiosk = true;\r
        if (Number.isFinite(rm.turnstileCount)) out.turnstileCount = Math.max(0, Math.round(Number(rm.turnstileCount)));\r
        if (typeof rm.stairLayout === 'string') out.stairLayout = rm.stairLayout;\r
        if (typeof rm.shaftId === 'string') out.shaftId = rm.shaftId;\r
        if (typeof rm.clipCorner === 'string') out.clipCorner = rm.clipCorner;\r
        if (rm.exterior) out.exterior = true;\r
        if (typeof rm.photo === 'string') out.photo = rm.photo;\r
        if (typeof rm.landmark === 'string') out.landmark = rm.landmark;\r
        if (Array.isArray(rm.aliases)) out.aliases = rm.aliases.map(String);\r
        if (typeof rm.doorColor === 'string') out.doorColor = rm.doorColor;\r
        return out;\r
      };\r
      return {\r
        number: Number.isInteger(data.number) ? data.number : undefined,\r
        label: typeof data.label === 'string' ? data.label : undefined,\r
        title: typeof data.title === 'string' ? data.title : undefined,\r
        width: Number.isFinite(data.width) && data.width > 0 ? data.width : 1000,\r
        height: Number.isFinite(data.height) && data.height > 0 ? data.height : 260,\r
        customPlan: Boolean(data.customPlan ?? true),\r
        customWindowsOnly: Boolean(data.customWindowsOnly),\r
        buildingShell: data.buildingShell === undefined ? null : JSON.parse(JSON.stringify(data.buildingShell)),\r
        corridors: Array.isArray(data.corridors) ? JSON.parse(JSON.stringify(data.corridors)) : [],\r
        manualCorridors: Array.isArray(data.manualCorridors) ? JSON.parse(JSON.stringify(data.manualCorridors)) : [],\r
        autoCorridors: data.autoCorridors !== undefined ? Boolean(data.autoCorridors) : undefined,\r
        zones: Array.isArray(data.zones) ? JSON.parse(JSON.stringify(data.zones)) : [],\r
        columns: Array.isArray(data.columns) ? JSON.parse(JSON.stringify(data.columns)) : [],\r
        furniture: Array.isArray(data.furniture) ? JSON.parse(JSON.stringify(data.furniture)) : [],\r
        windows: Array.isArray(data.windows) ? JSON.parse(JSON.stringify(data.windows)) : [],\r
        extraWalls: Array.isArray(data.extraWalls) ? JSON.parse(JSON.stringify(data.extraWalls)) : [],\r
        rooms: data.rooms.map(cleanRoom),\r
        sourceFormat: 'JSON'\r
      };\r
    }\r
    throw new Error('Формат JSON не распознан');\r
  }\r
\r
  // Perpendicular distance from point P to segment AB\r
  function perpDist(p, a, b) {\r
    const dx = b.x - a.x;\r
    const dy = b.y - a.y;\r
    const lenSq = dx * dx + dy * dy;\r
    if (lenSq < 1e-6) return Math.hypot(p.x - a.x, p.y - a.y);\r
    return Math.abs(dy * p.x - dx * p.y + b.x * a.y - b.y * a.x) / Math.sqrt(lenSq);\r
  }\r
\r
  function simplifyClosedPolyRDP(pts, eps = 1.65) {\r
    if (pts.length <= 4) return pts;\r
    // Step 1: drop strictly collinear midpoints\r
    const col = [];\r
    for (let i = 0; i < pts.length; i++) {\r
      const prev = pts[(i - 1 + pts.length) % pts.length];\r
      const curr = pts[i];\r
      const next = pts[(i + 1) % pts.length];\r
      if (Math.abs((curr.x - prev.x) * (next.y - curr.y) - (curr.y - prev.y) * (next.x - curr.x)) > 1e-3) {\r
        col.push(curr);\r
      }\r
    }\r
    if (col.length <= 4) return col.length >= 3 ? col : pts.slice(0, 4);\r
\r
    // Find two farthest vertices along axis to split closed loop into two open polylines\r
    let idxA = 0, idxB = Math.floor(col.length / 2);\r
    let maxD = -1;\r
    for (let i = 0; i < col.length; i++) {\r
      for (let j = i + 1; j < col.length; j += Math.max(1, Math.floor(col.length / 24))) {\r
        const d = (col[i].x - col[j].x) ** 2 + (col[i].y - col[j].y) ** 2;\r
        if (d > maxD) { maxD = d; idxA = i; idxB = j; }\r
      }\r
    }\r
\r
    const rdp = (arr) => {\r
      if (arr.length <= 2) return arr;\r
      let dMax = 0, idx = 0;\r
      const a = arr[0], b = arr[arr.length - 1];\r
      for (let i = 1; i < arr.length - 1; i++) {\r
        const d = perpDist(arr[i], a, b);\r
        if (d > dMax) { dMax = d; idx = i; }\r
      }\r
      if (dMax > eps) {\r
        const left = rdp(arr.slice(0, idx + 1));\r
        const right = rdp(arr.slice(idx));\r
        return left.slice(0, -1).concat(right);\r
      }\r
      return [a, b];\r
    };\r
\r
    const seg1 = col.slice(idxA, idxB + 1);\r
    const seg2 = col.slice(idxB).concat(col.slice(0, idxA + 1));\r
    const r1 = rdp(seg1);\r
    const r2 = rdp(seg2);\r
    let merged = r1.slice(0, -1).concat(r2.slice(0, -1));\r
    if (merged.length < 3) return col.slice(0, 4);\r
\r
    // Re-filter nearly collinear vertices cleanly\r
    const cleaned = [];\r
    for (let i = 0; i < merged.length; i++) {\r
      const a = merged[(i - 1 + merged.length) % merged.length];\r
      const b = merged[i];\r
      const c = merged[(i + 1) % merged.length];\r
      if (Math.hypot(b.x - a.x, b.y - a.y) < 1.5) continue;\r
      if (perpDist(b, a, c) < 0.75) continue;\r
      cleaned.push(b);\r
    }\r
    return cleaned.length >= 3 ? cleaned : merged;\r
  }\r
\r
  // Clean narrow interior dead-end spurs (handwritten labels/door-arcs poking inside a room) before tracing outer contour\r
  function cleanComponentLocalMask(compMap, compId, minX, minY, maxX, maxY, gw) {\r
    const bw = maxX - minX + 1;\r
    const bh = maxY - minY + 1;\r
    const mw = bw + 2;\r
    const mh = bh + 2;\r
    const mask = new Uint8Array(mw * mh);\r
    const otherRoom = new Uint8Array(mw * mh);\r
    for (let ly = 0; ly < bh; ly++) {\r
      const y = minY + ly;\r
      for (let lx = 0; lx < bw; lx++) {\r
        const v = compMap[y * gw + (minX + lx)];\r
        const mi = (ly + 1) * mw + (lx + 1);\r
        if (v === compId) mask[mi] = 1;\r
        else if (v > 0) otherRoom[mi] = 1;\r
      }\r
    }\r
\r
    // Fill narrow horizontal/vertical slots (<= 7px) carved by text/furniture spurs inside the room (never crossing into another room)\r
    const fillSlot = (maxGap) => {\r
      for (let y = 1; y < mh - 1; y++) {\r
        let lastOn = -1;\r
        for (let x = 1; x < mw - 1; x++) {\r
          const i = y * mw + x;\r
          if (mask[i]) {\r
            if (lastOn >= 0 && x - lastOn > 1 && x - lastOn <= maxGap + 1) {\r
              let hitsOther = false;\r
              for (let k = lastOn + 1; k < x; k++) {\r
                if (otherRoom[y * mw + k]) { hitsOther = true; break; }\r
              }\r
              if (!hitsOther) {\r
                for (let k = lastOn + 1; k < x; k++) mask[y * mw + k] = 1;\r
              }\r
            }\r
            lastOn = x;\r
          }\r
        }\r
      }\r
      for (let x = 1; x < mw - 1; x++) {\r
        let lastOn = -1;\r
        for (let y = 1; y < mh - 1; y++) {\r
          const i = y * mw + x;\r
          if (mask[i]) {\r
            if (lastOn >= 0 && y - lastOn > 1 && y - lastOn <= maxGap + 1) {\r
              let hitsOther = false;\r
              for (let k = lastOn + 1; k < y; k++) {\r
                if (otherRoom[k * mw + x]) { hitsOther = true; break; }\r
              }\r
              if (!hitsOther) {\r
                for (let k = lastOn + 1; k < y; k++) mask[k * mw + x] = 1;\r
              }\r
            }\r
            lastOn = y;\r
          }\r
        }\r
      }\r
    };\r
    fillSlot(7);\r
    return { mask, mw, mh };\r
  }\r
\r
  // Trace outer boundary polygon of component cId in compMap (gw x gh) using right-hand edge rule\r
  function traceComponentOuterPolygon(compMap, compId, minX, minY, maxX, maxY, gw) {\r
    const { mask, mw, mh } = cleanComponentLocalMask(compMap, compId, minX, minY, maxX, maxY, gw);\r
    const startMap = new Map();\r
    const key = (vx, vy) => (vx << 12) | vy;\r
\r
    for (let ly = 1; ly < mh - 1; ly++) {\r
      for (let lx = 1; lx < mw - 1; lx++) {\r
        if (!mask[ly * mw + lx]) continue;\r
        const x = minX + lx - 1;\r
        const y = minY + ly - 1;\r
        // Clockwise in Y-down keeps inside pixel on the right of each directed edge\r
        const addEdge = (x0, y0, x1, y1, dir) => {\r
          const k = key(x0, y0);\r
          if (!startMap.has(k)) startMap.set(k, []);\r
          startMap.get(k).push({ x0, y0, x1, y1, dir, used: false });\r
        };\r
        if (!mask[(ly - 1) * mw + lx]) addEdge(x, y, x + 1, y, 0);         // E\r
        if (!mask[ly * mw + (lx + 1)]) addEdge(x + 1, y, x + 1, y + 1, 1); // S\r
        if (!mask[(ly + 1) * mw + lx]) addEdge(x + 1, y + 1, x, y + 1, 2); // W\r
        if (!mask[ly * mw + (lx - 1)]) addEdge(x, y + 1, x, y, 3);         // N\r
      }\r
    }\r
\r
    let bestLoop = null;\r
    for (const edges of startMap.values()) {\r
      for (const e of edges) {\r
        if (e.used) continue;\r
        const loop = [{ x: e.x0, y: e.y0 }];\r
        e.used = true;\r
        let cur = e;\r
        let guard = 0;\r
        while (guard++ < 16000) {\r
          const candidates = startMap.get(key(cur.x1, cur.y1));\r
          if (!candidates) break;\r
          // Choose unused outgoing edge turning most clockwise (right -> straight -> left) relative to incoming dir\r
          let chosen = null;\r
          let bestTurn = 99;\r
          for (const cand of candidates) {\r
            if (cand.used) continue;\r
            const turn = (cand.dir - cur.dir + 4) % 4;\r
            // Clockwise inside-on-right priority: right turn (1), straight (0), left (3), u-turn (2)\r
            const prio = turn === 1 ? 0 : turn === 0 ? 1 : turn === 3 ? 2 : 3;\r
            if (prio < bestTurn) {\r
              bestTurn = prio;\r
              chosen = cand;\r
            }\r
          }\r
          if (!chosen) break;\r
          loop.push({ x: chosen.x0, y: chosen.y0 });\r
          chosen.used = true;\r
          cur = chosen;\r
          if (cur.x1 === e.x0 && cur.y1 === e.y0) break;\r
        }\r
        if (loop.length >= 4 && (!bestLoop || loop.length > bestLoop.length)) {\r
          bestLoop = loop;\r
        }\r
      }\r
    }\r
\r
    if (!bestLoop || bestLoop.length < 4) {\r
      return [\r
        { x: minX, y: minY },\r
        { x: maxX + 1, y: minY },\r
        { x: maxX + 1, y: maxY + 1 },\r
        { x: minX, y: maxY + 1 }\r
      ];\r
    }\r
    return simplifyClosedPolyRDP(bestLoop, 1.7);\r
  }\r
\r
  // Find deepest interior pixel for crisp label centering inside concave/L/T/U shapes\r
  function findInscribedLabelPoint(compMap, compId, minX, minY, maxX, maxY, gw, gh) {\r
    const bw = maxX - minX + 1;\r
    const bh = maxY - minY + 1;\r
    const distGrid = new Int16Array(bw * bh);\r
    distGrid.fill(-1);\r
    const q = new Int32Array(bw * bh);\r
    let head = 0, tail = 0;\r
\r
    for (let ly = 0; ly < bh; ly++) {\r
      const y = minY + ly;\r
      for (let lx = 0; lx < bw; lx++) {\r
        const x = minX + lx;\r
        if (compMap[y * gw + x] !== compId) continue;\r
        const onEdge =\r
          x === 0 || x === gw - 1 || y === 0 || y === gh - 1 ||\r
          compMap[y * gw + (x - 1)] !== compId ||\r
          compMap[y * gw + (x + 1)] !== compId ||\r
          compMap[(y - 1) * gw + x] !== compId ||\r
          compMap[(y + 1) * gw + x] !== compId;\r
        if (onEdge) {\r
          distGrid[ly * bw + lx] = 1;\r
          q[tail++] = ly * bw + lx;\r
        }\r
      }\r
    }\r
\r
    let bestIdx = -1;\r
    let maxDist = 0;\r
    while (head < tail) {\r
      const cur = q[head++];\r
      const d = distGrid[cur];\r
      const lx = cur % bw;\r
      const ly = (cur / bw) | 0;\r
      if (d > maxDist) {\r
        maxDist = d;\r
        bestIdx = cur;\r
      }\r
      const nbs = [\r
        lx > 0 ? cur - 1 : -1,\r
        lx < bw - 1 ? cur + 1 : -1,\r
        ly > 0 ? cur - bw : -1,\r
        ly < bh - 1 ? cur + bw : -1\r
      ];\r
      for (const n of nbs) {\r
        if (n < 0 || distGrid[n] !== -1) continue;\r
        const nx = minX + (n % bw);\r
        const ny = minY + ((n / bw) | 0);\r
        if (compMap[ny * gw + nx] !== compId) continue;\r
        distGrid[n] = d + 1;\r
        q[tail++] = n;\r
      }\r
    }\r
\r
    if (bestIdx < 0) {\r
      return { gx: (minX + maxX + 1) / 2, gy: (minY + maxY + 1) / 2, chordW: bw };\r
    }\r
    const blx = bestIdx % bw;\r
    const bly = (bestIdx / bw) | 0;\r
    const gy = minY + bly + 0.5;\r
    // Measure contiguous horizontal chord through deepest point for label fit width\r
    let leftX = blx;\r
    while (leftX > 0 && compMap[(minY + bly) * gw + (minX + leftX - 1)] === compId) leftX--;\r
    let rightX = blx;\r
    while (rightX < bw - 1 && compMap[(minY + bly) * gw + (minX + rightX + 1)] === compId) rightX++;\r
\r
    return {\r
      gx: minX + (leftX + rightX + 1) / 2,\r
      gy,\r
      chordW: Math.max(8, rightX - leftX + 1)\r
    };\r
  }\r
\r
  // Upgrade 2.5D Raster Analyzer:\r
  // Handles colored/furnished residential plans, L/T/angled polygons, staircases, & true corridor topology\r
  function analyzeRasterBlueprint(image, stripKey = 'auto', threshold = 180) {\r
    const preset = BTI_STRIP_PRESETS[stripKey] || BTI_STRIP_PRESETS.auto;\r
    const sx = 0;\r
    const sy = Math.floor(image.height * preset.y0);\r
    const sw = image.width;\r
    const sh = Math.max(40, Math.floor(image.height * (preset.y1 - preset.y0)));\r
\r
    const gw = Math.min(820, Math.max(500, Math.round(sw * 0.45)));\r
    const gh = Math.max(160, Math.min(560, Math.round(gw * (sh / sw))));\r
\r
    const off = document.createElement('canvas');\r
    off.width = gw;\r
    off.height = gh;\r
    const ctx = off.getContext('2d');\r
    ctx.fillStyle = '#ffffff';\r
    ctx.fillRect(0, 0, gw, gh);\r
    ctx.drawImage(image, sx, sy, sw, sh, 0, 0, gw, gh);\r
\r
    const imgData = ctx.getImageData(0, 0, gw, gh);\r
    const px = imgData.data;\r
    const total = gw * gh;\r
\r
    // 1. Sample background & distinguish thick-wall colored plans from thin high-res B&W CAD/BTI scans\r
    let brightSamples = 0;\r
    let totalSamples = 0;\r
    for (let i = 0; i < total; i += 4) {\r
      const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2];\r
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;\r
      const sat = Math.max(r, g, b) - Math.min(r, g, b);\r
      if (lum > 225 && sat < 24) brightSamples++;\r
      totalSamples++;\r
    }\r
    const isLightPaper = brightSamples / Math.max(1, totalSamples) >= 0.42;\r
\r
    const rawDark = new Uint8Array(total);\r
    let rawDarkCount = 0;\r
    const veryDarkCut = Math.min(92, Math.round(threshold * 0.58));\r
    for (let i = 0; i < total; i++) {\r
      const r = px[i * 4];\r
      const g = px[i * 4 + 1];\r
      const b = px[i * 4 + 2];\r
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;\r
      const sat = Math.max(r, g, b) - Math.min(r, g, b);\r
      const isWallInk = (lum < threshold && sat <= 30) || lum < veryDarkCut;\r
      if (isWallInk) {\r
        rawDark[i] = 1;\r
        rawDarkCount++;\r
      }\r
    }\r
\r
    // 2. Measure 4-neighbor solid core ratio to distinguish thick-wall furnished plans vs thin CAD plans\r
    const core = new Uint8Array(total);\r
    let coreCount = 0;\r
    for (let y = 1; y < gh - 1; y++) {\r
      for (let x = 1; x < gw - 1; x++) {\r
        const i = y * gw + x;\r
        if (rawDark[i] && rawDark[i - 1] && rawDark[i + 1] && rawDark[i - gw] && rawDark[i + gw]) {\r
          core[i] = 1;\r
          coreCount++;\r
        }\r
      }\r
    }\r
    const solidRatio = coreCount / Math.max(1, rawDarkCount);\r
    const isThickWallPlan = solidRatio >= 0.19;\r
\r
    // For downsampled thin B&W line plans (!isThickWallPlan on bright white paper), lift achromatic threshold slightly so thin anti-aliased 1px walls never vanish\r
    if (!isThickWallPlan && isLightPaper) {\r
      const thinInkCut = Math.max(threshold, 214);\r
      for (let i = 0; i < total; i++) {\r
        if (rawDark[i]) continue;\r
        const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2];\r
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;\r
        const sat = Math.max(r, g, b) - Math.min(r, g, b);\r
        if (lum < thinInkCut && sat <= 16) {\r
          rawDark[i] = 1;\r
          rawDarkCount++;\r
        }\r
      }\r
    }\r
\r
    // 3. Pre-gap-closing Staircase Hatch Detector (strictly requires continuous long parallel tread strokes, never text or facade window ticks!)\r
    const stairMasks = [];\r
    if (!isThickWallPlan) {\r
      const isVStroke = new Uint8Array(total);\r
      const isHStroke = new Uint8Array(total);\r
      const minTreadLen = 8;\r
\r
      for (let x = 1; x < gw - 1; x++) {\r
        let run = 0;\r
        for (let y = 0; y <= gh; y++) {\r
          if (y < gh && rawDark[y * gw + x]) run++;\r
          else {\r
            if (run >= minTreadLen) {\r
              for (let k = y - run; k < y; k++) isVStroke[k * gw + x] = 1;\r
            }\r
            run = 0;\r
          }\r
        }\r
      }\r
      for (let y = 1; y < gh - 1; y++) {\r
        let run = 0;\r
        for (let x = 0; x <= gw; x++) {\r
          if (x < gw && rawDark[y * gw + x]) run++;\r
          else {\r
            if (run >= minTreadLen) {\r
              for (let k = x - run; k < x; k++) isHStroke[y * gw + k] = 1;\r
            }\r
            run = 0;\r
          }\r
        }\r
      }\r
\r
      const visitStair = new Uint8Array(total);\r
      const candidates = new Uint8Array(total);\r
      const vRunMap = new Uint8Array(total);\r
      const hRunMap = new Uint8Array(total);\r
\r
      // Vertical parallel treads (horizontal scan across vertical strokes)\r
      for (let y = 2; y < gh - 2; y++) {\r
        let lastX = -99, streak = 0, lastGap = 0, firstX = -1;\r
        for (let x = 2; x < gw - 2; x++) {\r
          const i = y * gw + x;\r
          if (isVStroke[i] && !isVStroke[i - 1]) {\r
            const gap = x - lastX;\r
            if (gap >= 2 && gap <= 8 && (!lastGap || Math.abs(gap - lastGap) <= 2)) {\r
              if (streak === 0) firstX = lastX;\r
              streak++;\r
              lastGap = gap;\r
            } else {\r
              if (streak >= 4) {\r
                for (let k = Math.max(1, firstX); k <= lastX; k++) vRunMap[y * gw + k] = 1;\r
              }\r
              streak = 0;\r
              lastGap = 0;\r
            }\r
            lastX = x;\r
          }\r
        }\r
        if (streak >= 4) {\r
          for (let k = Math.max(1, firstX); k <= lastX; k++) vRunMap[y * gw + k] = 1;\r
        }\r
      }\r
\r
      // Horizontal parallel treads (vertical scan across horizontal strokes)\r
      for (let x = 2; x < gw - 2; x++) {\r
        let lastY = -99, streak = 0, lastGap = 0, firstY = -1;\r
        for (let y = 2; y < gh - 2; y++) {\r
          const i = y * gw + x;\r
          if (isHStroke[i] && !isHStroke[i - gw]) {\r
            const gap = y - lastY;\r
            if (gap >= 2 && gap <= 8 && (!lastGap || Math.abs(gap - lastGap) <= 2)) {\r
              if (streak === 0) firstY = lastY;\r
              streak++;\r
              lastGap = gap;\r
            } else {\r
              if (streak >= 4) {\r
                for (let k = Math.max(1, firstY); k <= lastY; k++) hRunMap[k * gw + x] = 1;\r
              }\r
              streak = 0;\r
              lastGap = 0;\r
            }\r
            lastY = y;\r
          }\r
        }\r
        if (streak >= 4) {\r
          for (let k = Math.max(1, firstY); k <= lastY; k++) hRunMap[k * gw + x] = 1;\r
        }\r
      }\r
\r
      for (let i = 0; i < total; i++) {\r
        if (vRunMap[i] || hRunMap[i]) candidates[i] = 1;\r
      }\r
\r
      const q = new Int32Array(total);\r
      for (let i = 0; i < total; i++) {\r
        if (!candidates[i] || visitStair[i]) continue;\r
        let h = 0, t = 0;\r
        q[t++] = i;\r
        visitStair[i] = 1;\r
        let minX = i % gw, maxX = minX, minY = (i / gw) | 0, maxY = minY, cnt = 0;\r
        while (h < t) {\r
          const cur = q[h++];\r
          const cx = cur % gw, cy = (cur / gw) | 0;\r
          cnt++;\r
          if (cx < minX) minX = cx;\r
          if (cx > maxX) maxX = cx;\r
          if (cy < minY) minY = cy;\r
          if (cy > maxY) maxY = cy;\r
          const nbs = [\r
            cx > 0 ? cur - 1 : -1,\r
            cx < gw - 1 ? cur + 1 : -1,\r
            cy > 0 ? cur - gw : -1,\r
            cy < gh - 1 ? cur + gw : -1\r
          ];\r
          for (const n of nbs) {\r
            if (n >= 0 && candidates[n] && !visitStair[n]) {\r
              visitStair[n] = 1;\r
              q[t++] = n;\r
            }\r
          }\r
        }\r
        const bw = maxX - minX + 1;\r
        const bh = maxY - minY + 1;\r
        const aspect = Math.max(bw / bh, bh / bw);\r
        const maxStairW = Math.min(92, Math.round(gw * 0.14));\r
        const maxStairH = Math.min(92, Math.round(gh * 0.28));\r
        if (bw >= 12 && bh >= 10 && cnt >= 70 && bw <= maxStairW && bh <= maxStairH && aspect <= 3.2) {\r
          stairMasks.push({ minX, minY, maxX, maxY, bw, bh });\r
        }\r
      }\r
    }\r
\r
    const inStairInterior = (x, y) => {\r
      for (const s of stairMasks) {\r
        if (x > s.minX + 4 && x < s.maxX - 4 && y > s.minY + 4 && y < s.maxY - 4) return true;\r
      }\r
      return false;\r
    };\r
\r
    // 4. Isolate structural architectural walls\r
    const walls = new Uint8Array(total);\r
    if (isThickWallPlan) {\r
      // Morphological opening (core + 3x3 dilation) strips 1px furniture, wood grain, text, tables, bathtubs!\r
      for (let y = 1; y < gh - 1; y++) {\r
        for (let x = 1; x < gw - 1; x++) {\r
          const i = y * gw + x;\r
          if (!core[i]) continue;\r
          walls[i] = 1;\r
          walls[i - 1] = 1;\r
          walls[i + 1] = 1;\r
          walls[i - gw] = 1;\r
          walls[i + gw] = 1;\r
        }\r
      }\r
    } else {\r
      // Line-drawing CAD/BTI: first prune tiny isolated text/dimension islands, keep H/V AND 45-degree diagonal walls!\r
      const filteredDark = new Uint8Array(rawDark);\r
      const seenInk = new Uint8Array(total);\r
      const q = new Int32Array(total);\r
      for (let i = 0; i < total; i++) {\r
        if (!filteredDark[i] || seenInk[i]) continue;\r
        let h = 0, t = 0;\r
        q[t++] = i;\r
        seenInk[i] = 1;\r
        let minX = i % gw, maxX = minX, minY = (i / gw) | 0, maxY = minY;\r
        const pixels = [];\r
        while (h < t) {\r
          const cur = q[h++];\r
          pixels.push(cur);\r
          const cx = cur % gw;\r
          const cy = (cur / gw) | 0;\r
          if (cx < minX) minX = cx;\r
          if (cx > maxX) maxX = cx;\r
          if (cy < minY) minY = cy;\r
          if (cy > maxY) maxY = cy;\r
          for (let dy = -1; dy <= 1; dy++) {\r
            const ny = cy + dy;\r
            if (ny < 0 || ny >= gh) continue;\r
            for (let dx = -1; dx <= 1; dx++) {\r
              const nx = cx + dx;\r
              if (nx < 0 || nx >= gw) continue;\r
              const ni = ny * gw + nx;\r
              if (filteredDark[ni] && !seenInk[ni]) {\r
                seenInk[ni] = 1;\r
                q[t++] = ni;\r
              }\r
            }\r
          }\r
        }\r
        const bw = maxX - minX + 1;\r
        const bh = maxY - minY + 1;\r
        // Drop small detached labels, dimension digits & furniture symbols\r
        if (Math.max(bw, bh) < 16 && pixels.length < 70) {\r
          for (const p of pixels) filteredDark[p] = 0;\r
        }\r
      }\r
\r
      // Scan structural runs in H, V, +45 deg, -45 deg (length >= 10) to keep angled & orthogonal walls\r
      const minRun = 10;\r
      for (let y = 0; y < gh; y++) {\r
        let run = 0;\r
        for (let x = 0; x <= gw; x++) {\r
          if (x < gw && filteredDark[y * gw + x]) run++;\r
          else {\r
            if (run >= minRun) for (let k = x - run; k < x; k++) walls[y * gw + k] = 1;\r
            run = 0;\r
          }\r
        }\r
      }\r
      for (let x = 0; x < gw; x++) {\r
        let run = 0;\r
        for (let y = 0; y <= gh; y++) {\r
          if (y < gh && filteredDark[y * gw + x]) run++;\r
          else {\r
            if (run >= minRun) for (let k = y - run; k < y; k++) walls[k * gw + x] = 1;\r
            run = 0;\r
          }\r
        }\r
      }\r
      // Diagonal runs (+45 and -45) with 4-connected elbow pixels so flood-fill never leaks through angled walls\r
      for (const dStep of [1, -1]) {\r
        for (let startY = 0; startY < gh; startY++) {\r
          for (let startX = 0; startX < gw; startX++) {\r
            if (startY > 0 && startX - dStep >= 0 && startX - dStep < gw) continue;\r
            let x = startX, y = startY;\r
            const runPts = [];\r
            while (x >= 0 && x < gw && y < gh) {\r
              const idx = y * gw + x;\r
              const hit = filteredDark[idx] || (x + 1 < gw && filteredDark[idx + 1]) || (x > 0 && filteredDark[idx - 1]);\r
              if (hit) {\r
                runPts.push(idx);\r
                if (x + dStep >= 0 && x + dStep < gw) runPts.push(y * gw + x + dStep);\r
              } else {\r
                if (runPts.length >= 16) {\r
                  for (const p of runPts) walls[p] = 1;\r
                }\r
                runPts.length = 0;\r
              }\r
              x += dStep;\r
              y += 1;\r
            }\r
            if (runPts.length >= 16) {\r
              for (const p of runPts) walls[p] = 1;\r
            }\r
          }\r
        }\r
      }\r
    }\r
\r
    // Clear interior hatch strokes from detected stairwells while preserving their perimeter frame\r
    for (const s of stairMasks) {\r
      for (let y = s.minY + 3; y <= s.maxY - 3; y++) {\r
        for (let x = s.minX + 3; x <= s.maxX - 3; x++) {\r
          walls[y * gw + x] = 0;\r
        }\r
      }\r
    }\r
\r
    // Estimate structural wall bbox for facade window bridging & open-crop edge sealing\r
    let wMinX = gw, wMaxX = 0, wMinY = gh, wMaxY = 0;\r
    for (let y = 1; y < gh - 1; y++) {\r
      for (let x = 1; x < gw - 1; x++) {\r
        if (walls[y * gw + x]) {\r
          if (x < wMinX) wMinX = x;\r
          if (x > wMaxX) wMaxX = x;\r
          if (y < wMinY) wMinY = y;\r
          if (y > wMaxY) wMaxY = y;\r
        }\r
      }\r
    }\r
    const wSpanX = Math.max(40, wMaxX - wMinX + 1);\r
    const wSpanY = Math.max(40, wMaxY - wMinY + 1);\r
\r
    // 5. Collinear structural doorway/window bridging (ONLY bridges anchored in-line walls, NEVER crosses stairwells!)\r
    const closedWalls = new Uint8Array(walls);\r
    const baseGap = isThickWallPlan\r
      ? Math.min(48, Math.max(24, Math.round(gw * 0.10)))\r
      : Math.min(26, Math.max(14, Math.round(gw * 0.052)));\r
    const minLeftAnchor = isThickWallPlan ? 8 : 5;\r
    const minRightAnchor = isThickWallPlan ? 6 : 4;\r
    const rowJitter = isThickWallPlan ? 2 : 1;\r
\r
    // Horizontal in-line wall gap closing\r
    for (let y = 2; y < gh - 2; y++) {\r
      const onOuterHoriz = y <= wMinY + wSpanY * 0.14 || y >= wMaxY - wSpanY * 0.14;\r
      let x = 0;\r
      while (x < gw) {\r
        while (x < gw && !walls[y * gw + x]) x++;\r
        const runStart = x;\r
        while (x < gw && walls[y * gw + x]) x++;\r
        const runEnd = x - 1;\r
        const leftLen = runEnd - runStart + 1;\r
        if (leftLen < minLeftAnchor) continue;\r
\r
        const maxAllowedGap = !isThickWallPlan && onOuterHoriz && leftLen >= 10\r
          ? Math.max(baseGap, 40)\r
          : baseGap;\r
\r
        let nextX = x;\r
        while (nextX < Math.min(gw, x + maxAllowedGap)) {\r
          let hitMid = false;\r
          for (let dy = -rowJitter; dy <= rowJitter; dy++) {\r
            const ry = y + dy;\r
            if (ry >= 0 && ry < gh && walls[ry * gw + nextX]) { hitMid = true; break; }\r
          }\r
          if (hitMid) {\r
            let r2 = nextX;\r
            while (r2 < gw) {\r
              let h2 = false;\r
              for (let dy = -rowJitter; dy <= rowJitter; dy++) {\r
                const ry = y + dy;\r
                if (ry >= 0 && ry < gh && walls[ry * gw + r2]) { h2 = true; break; }\r
              }\r
              if (!h2) break;\r
              r2++;\r
            }\r
            const rightLen = r2 - nextX;\r
            const reqRight = (!isThickWallPlan && nextX - runEnd > baseGap) ? 10 : minRightAnchor;\r
            if (rightLen >= reqRight) {\r
              let touchesStair = false;\r
              for (let k = runEnd + 1; k < nextX; k++) {\r
                if (inStairInterior(k, y)) { touchesStair = true; break; }\r
              }\r
              if (!touchesStair) {\r
                for (let k = runEnd + 1; k < nextX; k++) closedWalls[y * gw + k] = 1;\r
              }\r
            }\r
            break;\r
          }\r
          nextX++;\r
        }\r
      }\r
    }\r
\r
    // Vertical in-line wall gap closing\r
    for (let x = 2; x < gw - 2; x++) {\r
      const onOuterVert = x <= wMinX + wSpanX * 0.14 || x >= wMaxX - wSpanX * 0.14;\r
      let y = 0;\r
      while (y < gh) {\r
        while (y < gh && !walls[y * gw + x]) y++;\r
        const runStart = y;\r
        while (y < gh && walls[y * gw + x]) y++;\r
        const runEnd = y - 1;\r
        const topLen = runEnd - runStart + 1;\r
        if (topLen < minLeftAnchor) continue;\r
\r
        const maxAllowedGap = !isThickWallPlan && onOuterVert && topLen >= 10\r
          ? Math.max(baseGap, 40)\r
          : baseGap;\r
\r
        let nextY = y;\r
        while (nextY < Math.min(gh, y + maxAllowedGap)) {\r
          let hitMid = false;\r
          for (let dx = -rowJitter; dx <= rowJitter; dx++) {\r
            const rx = x + dx;\r
            if (rx >= 0 && rx < gw && walls[nextY * gw + rx]) { hitMid = true; break; }\r
          }\r
          if (hitMid) {\r
            let r2 = nextY;\r
            while (r2 < gh) {\r
              let h2 = false;\r
              for (let dx = -rowJitter; dx <= rowJitter; dx++) {\r
                const rx = x + dx;\r
                if (rx >= 0 && rx < gw && walls[r2 * gw + rx]) { h2 = true; break; }\r
              }\r
              if (!h2) break;\r
              r2++;\r
            }\r
            const botLen = r2 - nextY;\r
            const reqBot = (!isThickWallPlan && nextY - runEnd > baseGap) ? 10 : minRightAnchor;\r
            if (botLen >= reqBot) {\r
              let touchesStair = false;\r
              for (let k = runEnd + 1; k < nextY; k++) {\r
                if (inStairInterior(x, k)) { touchesStair = true; break; }\r
              }\r
              if (!touchesStair) {\r
                for (let k = runEnd + 1; k < nextY; k++) closedWalls[k * gw + x] = 1;\r
              }\r
            }\r
            break;\r
          }\r
          nextY++;\r
        }\r
      }\r
    }\r
\r
    // 5b. Always-on Open-Crop Edge Seal: if multiple structural walls terminate directly on a cropped border, seal that border gap BEFORE flood-fill\r
    {\r
      const sealBorderBand = (isRow, bandCoords, sealCoord, maxLen) => {\r
        const hits = [];\r
        for (let c = 0; c < maxLen; c++) {\r
          let hasWall = false;\r
          for (const b of bandCoords) {\r
            const idx = isRow ? b * gw + c : c * gw + b;\r
            if (closedWalls[idx]) { hasWall = true; break; }\r
          }\r
          if (hasWall) hits.push(c);\r
        }\r
        if (hits.length < 2) return;\r
        let clusters = 1;\r
        for (let k = 1; k < hits.length; k++) {\r
          if (hits[k] - hits[k - 1] >= 14) clusters++;\r
        }\r
        if (clusters >= 2 && hits[hits.length - 1] - hits[0] > 30) {\r
          for (let c = hits[0]; c <= hits[hits.length - 1]; c++) {\r
            const idx = isRow ? sealCoord * gw + c : c * gw + sealCoord;\r
            closedWalls[idx] = 1;\r
          }\r
        }\r
      };\r
      sealBorderBand(true, [0, 1, 2, 3, 4, 5], 1, gw);\r
      sealBorderBand(true, [gh - 6, gh - 5, gh - 4, gh - 3, gh - 2, gh - 1], gh - 2, gw);\r
      sealBorderBand(false, [0, 1, 2, 3, 4, 5], 1, gh);\r
      sealBorderBand(false, [gw - 6, gw - 5, gw - 4, gw - 3, gw - 2, gw - 1], gw - 2, gh);\r
    }\r
\r
    // 6. Exterior flood-fill + open-crop perimeter seal fallback\r
    const outside = new Uint8Array(total);\r
    const queue = new Int32Array(total);\r
    function runOutsideFlood() {\r
      outside.fill(0);\r
      let qHead = 0, qTail = 0;\r
      const pushOutside = (idx) => {\r
        if (!closedWalls[idx] && !outside[idx]) {\r
          outside[idx] = 1;\r
          queue[qTail++] = idx;\r
        }\r
      };\r
      for (let x = 0; x < gw; x++) {\r
        pushOutside(x);\r
        pushOutside((gh - 1) * gw + x);\r
      }\r
      for (let y = 0; y < gh; y++) {\r
        pushOutside(y * gw);\r
        pushOutside(y * gw + (gw - 1));\r
      }\r
      while (qHead < qTail) {\r
        const cur = queue[qHead++];\r
        const cx = cur % gw, cy = (cur / gw) | 0;\r
        if (cx > 0) pushOutside(cur - 1);\r
        if (cx < gw - 1) pushOutside(cur + 1);\r
        if (cy > 0) pushOutside(cur - gw);\r
        if (cy < gh - 1) pushOutside(cur + gw);\r
      }\r
    }\r
\r
    const compMap = new Int32Array(total);\r
    const components = [];\r
    let nextCompId = 1;\r
\r
    function extractInteriorComponents() {\r
      compMap.fill(0);\r
      components.length = 0;\r
      nextCompId = 1;\r
      for (let y = 2; y < gh - 2; y++) {\r
        for (let x = 2; x < gw - 2; x++) {\r
          const start = y * gw + x;\r
          if (closedWalls[start] || outside[start] || compMap[start]) continue;\r
\r
          const cid = nextCompId++;\r
          let head = 0, tail = 0;\r
          queue[tail++] = start;\r
          compMap[start] = cid;\r
\r
          let minX = x, maxX = x, minY = y, maxY = y;\r
          let area = 0, stairHits = 0;\r
\r
          while (head < tail) {\r
            const cur = queue[head++];\r
            const cx = cur % gw, cy = (cur / gw) | 0;\r
            area++;\r
            if (cx < minX) minX = cx;\r
            if (cx > maxX) maxX = cx;\r
            if (cy < minY) minY = cy;\r
            if (cy > maxY) maxY = cy;\r
            if (inStairInterior(cx, cy)) stairHits++;\r
\r
            if (cx > 1 && !closedWalls[cur - 1] && !outside[cur - 1] && !compMap[cur - 1]) {\r
              compMap[cur - 1] = cid; queue[tail++] = cur - 1;\r
            }\r
            if (cx < gw - 2 && !closedWalls[cur + 1] && !outside[cur + 1] && !compMap[cur + 1]) {\r
              compMap[cur + 1] = cid; queue[tail++] = cur + 1;\r
            }\r
            if (cy > 1 && !closedWalls[cur - gw] && !outside[cur - gw] && !compMap[cur - gw]) {\r
              compMap[cur - gw] = cid; queue[tail++] = cur - gw;\r
            }\r
            if (cy < gh - 2 && !closedWalls[cur + gw] && !outside[cur + gw] && !compMap[cur + gw]) {\r
              compMap[cur + gw] = cid; queue[tail++] = cur + gw;\r
            }\r
          }\r
\r
          const bw = maxX - minX + 1;\r
          const bh = maxY - minY + 1;\r
          const fillRatio = area / (bw * bh);\r
          const isHollowSliver = Math.min(bw, bh) <= 9 && Math.max(bw / bh, bh / bw) >= 6;\r
          if (bw < 12 || bh < 12 || area < 220 || isHollowSliver) continue;\r
\r
          components.push({\r
            cid, minX, minY, maxX, maxY, bw, bh, area, fillRatio,\r
            isStair: stairHits > area * 0.35,\r
            neighbors: new Set()\r
          });\r
        }\r
      }\r
    }\r
\r
    runOutsideFlood();\r
    extractInteriorComponents();\r
\r
    // If a plan was partially cropped along an outer margin (e.g., bottom wall cut off), seal the structural rim and retry!\r
    if (components.length < 2) {\r
      let wx0 = gw, wx1 = 0, wy0 = gh, wy1 = 0;\r
      for (let y = 4; y < gh - 4; y++) {\r
        for (let x = 4; x < gw - 4; x++) {\r
          if (closedWalls[y * gw + x]) {\r
            if (x < wx0) wx0 = x;\r
            if (x > wx1) wx1 = x;\r
            if (y < wy0) wy0 = y;\r
            if (y > wy1) wy1 = y;\r
          }\r
        }\r
      }\r
      if (wx1 - wx0 > 40 && wy1 - wy0 > 40) {\r
        // Seal crop-border edge segments where walls touch the cropped sides/bottom/top\r
        const sealMargin = 10;\r
        const sealRow = (ry, xStart, xEnd) => {\r
          for (let x = xStart; x <= xEnd; x++) closedWalls[ry * gw + x] = 1;\r
        };\r
        const sealCol = (rx, yStart, yEnd) => {\r
          for (let y = yStart; y <= yEnd; y++) closedWalls[y * gw + rx] = 1;\r
        };\r
        if (wy1 >= gh - sealMargin) sealRow(gh - 3, wx0, wx1);\r
        if (wy0 <= sealMargin) sealRow(2, wx0, wx1);\r
        if (wx0 <= sealMargin) sealCol(2, wy0, wy1);\r
        if (wx1 >= gw - sealMargin) sealCol(gw - 3, wy0, wy1);\r
        runOutsideFlood();\r
        extractInteriorComponents();\r
      }\r
    }\r
\r
    // Drop thin dimension pockets on the outer rim\r
    const activeById = new Map();\r
    let outerMinY = gh, outerMaxX = 0;\r
    for (const c of components) {\r
      if (c.minY < outerMinY) outerMinY = c.minY;\r
      if (c.maxX > outerMaxX) outerMaxX = c.maxX;\r
    }\r
    const activeComps = components.filter((c) => {\r
      const thin = Math.min(c.bw, c.bh) <= 18;\r
      const onDimRim = c.minY <= outerMinY + 6 || c.maxX >= outerMaxX - 6;\r
      if (thin && onDimRim && c.area < 1800 && !c.isStair) return false;\r
      activeById.set(c.cid, c);\r
      return true;\r
    });\r
\r
    // 8. Build component adjacency graph across thin separating walls (up to 9px) to find true central hallways/corridors\r
    for (let y = 2; y < gh - 2; y += 2) {\r
      let prevId = 0, prevDist = 99;\r
      for (let x = 2; x < gw - 2; x++) {\r
        const cid = compMap[y * gw + x];\r
        if (cid && activeById.has(cid)) {\r
          if (prevId && prevId !== cid && prevDist <= 9) {\r
            activeById.get(prevId).neighbors.add(cid);\r
            activeById.get(cid).neighbors.add(prevId);\r
          }\r
          prevId = cid;\r
          prevDist = 0;\r
        } else {\r
          prevDist++;\r
        }\r
      }\r
    }\r
    for (let x = 2; x < gw - 2; x += 2) {\r
      let prevId = 0, prevDist = 99;\r
      for (let y = 2; y < gh - 2; y++) {\r
        const cid = compMap[y * gw + x];\r
        if (cid && activeById.has(cid)) {\r
          if (prevId && prevId !== cid && prevDist <= 9) {\r
            activeById.get(prevId).neighbors.add(cid);\r
            activeById.get(cid).neighbors.add(prevId);\r
          }\r
          prevId = cid;\r
          prevDist = 0;\r
        } else {\r
          prevDist++;\r
        }\r
      }\r
    }\r
\r
    // Carve detected stairwell gratings ONLY if genuinely inside the enclosed building (never floating exterior text!)\r
    for (const sm of stairMasks) {\r
      if (sm.bw < 14 || sm.bh < 12) continue;\r
      let outCnt = 0;\r
      const smArea = sm.bw * sm.bh;\r
      for (let y = sm.minY; y <= sm.maxY; y++) {\r
        for (let x = sm.minX; x <= sm.maxX; x++) {\r
          if (outside[y * gw + x]) outCnt++;\r
        }\r
      }\r
      if (outCnt > smArea * 0.42) continue; // Detached exterior note/annotation: skip!\r
\r
      const alreadyStair = activeComps.some((c) => c.isStair && !(sm.maxX < c.minX || sm.minX > c.maxX || sm.maxY < c.minY || sm.minY > c.maxY));\r
      if (alreadyStair) continue;\r
\r
      const touchingSmall = activeComps.find((c) => {\r
        if (c.isStair || c.area > smArea * 2.2) return false;\r
        const ox = Math.max(0, Math.min(sm.maxX, c.maxX) - Math.max(sm.minX, c.minX));\r
        const oy = Math.max(0, Math.min(sm.maxY, c.maxY) - Math.max(sm.minY, c.minY));\r
        return ox * oy >= smArea * 0.45;\r
      });\r
      if (touchingSmall) {\r
        touchingSmall.isStair = true;\r
        continue;\r
      }\r
\r
      const scid = nextCompId++;\r
      for (let y = sm.minY; y <= sm.maxY; y++) {\r
        for (let x = sm.minX; x <= sm.maxX; x++) {\r
          const idx = y * gw + x;\r
          const prev = compMap[idx];\r
          if (!prev || activeById.get(prev)?.area > smArea * 2.2) {\r
            compMap[idx] = scid;\r
          }\r
        }\r
      }\r
      const stairComp = {\r
        cid: scid,\r
        minX: sm.minX, minY: sm.minY, maxX: sm.maxX, maxY: sm.maxY,\r
        bw: sm.bw, bh: sm.bh, area: smArea, fillRatio: 1,\r
        isStair: true,\r
        neighbors: new Set()\r
      };\r
      activeComps.push(stairComp);\r
      activeById.set(scid, stairComp);\r
    }\r
\r
    // 8b. Spatial Cluster Filter: drop detached exterior stamps, legend boxes, or floating annotation blocks outside the main building\r
    let finalComps = activeComps;\r
    if (activeComps.length >= 3) {\r
      const n = activeComps.length;\r
      const visited = new Uint8Array(n);\r
      const clusters = [];\r
      const padNear = 28;\r
      for (let i = 0; i < n; i++) {\r
        if (visited[i]) continue;\r
        const cl = [];\r
        let clArea = 0;\r
        const stack = [i];\r
        visited[i] = 1;\r
        while (stack.length) {\r
          const idx = stack.pop();\r
          const a = activeComps[idx];\r
          cl.push(a);\r
          clArea += a.area;\r
          for (let j = 0; j < n; j++) {\r
            if (visited[j]) continue;\r
            const b = activeComps[j];\r
            if (a.maxX + padNear >= b.minX && b.maxX + padNear >= a.minX && a.maxY + padNear >= b.minY && b.maxY + padNear >= a.minY) {\r
              visited[j] = 1;\r
              stack.push(j);\r
            }\r
          }\r
        }\r
        clusters.push({ comps: cl, area: clArea });\r
      }\r
      clusters.sort((a, b) => b.area - a.area);\r
      const mainArea = clusters[0]?.area || 1;\r
      finalComps = clusters\r
        .filter((cl, idx) => idx === 0 || (cl.comps.length >= 2 && cl.area >= mainArea * 0.22))\r
        .flatMap((cl) => cl.comps);\r
    }\r
\r
    // 9. Compute tight building crop & world transform\r
    let bMinX = gw, bMinY = gh, bMaxX = 0, bMaxY = 0;\r
    for (const c of finalComps) {\r
      if (c.minX < bMinX) bMinX = c.minX;\r
      if (c.minY < bMinY) bMinY = c.minY;\r
      if (c.maxX > bMaxX) bMaxX = c.maxX;\r
      if (c.maxY > bMaxY) bMaxY = c.maxY;\r
    }\r
\r
    const spanX = Math.max(40, bMaxX - bMinX + 1);\r
    const spanY = Math.max(40, bMaxY - bMinY + 1);\r
    const worldW = 1000;\r
    const worldH = Math.max(240, Math.min(820, Math.round(1000 * (spanY / spanX))));\r
\r
    const padPx = 8;\r
    const cropX = Math.max(0, bMinX - padPx);\r
    const cropY = Math.max(0, bMinY - padPx);\r
    const cropW = Math.min(gw - cropX, spanX + padPx * 2);\r
    const cropH = Math.min(gh - cropY, spanY + padPx * 2);\r
\r
    const preview = document.createElement('canvas');\r
    preview.width = worldW;\r
    preview.height = worldH;\r
    const pCtx = preview.getContext('2d');\r
    pCtx.fillStyle = '#ffffff';\r
    pCtx.fillRect(0, 0, worldW, worldH);\r
    pCtx.drawImage(off, cropX, cropY, cropW, cropH, 20, 20, worldW - 40, worldH - 40);\r
\r
    const mapX = (pxVal) => Math.round(20 + ((pxVal - cropX) / cropW) * (worldW - 40));\r
    const mapY = (pyVal) => Math.round(20 + ((pyVal - cropY) / cropH) * (worldH - 40));\r
\r
    // Sub-band stair detector (scans rawDark treads directly even inside walled stairwells!)\r
    function isStaircaseComponent(c) {\r
      if (c.isStair) return true;\r
      if (isThickWallPlan) return false;\r
      const innerX0 = c.minX + 2, innerX1 = c.maxX - 2, innerY0 = c.minY + 2, innerY1 = c.maxY - 2;\r
      const iw = innerX1 - innerX0, ih = innerY1 - innerY0;\r
      if (iw < 12 || ih < 10) return false;\r
      for (const vertical of [true, false]) {\r
        const lines = [];\r
        const outerEnd = vertical ? innerX1 : innerY1;\r
        const innerLen = vertical ? ih : iw;\r
        for (let a = vertical ? innerX0 : innerY0; a <= outerEnd; a++) {\r
          let maxRun = 0, run = 0;\r
          const b0 = vertical ? innerY0 : innerX0;\r
          const b1 = vertical ? innerY1 : innerX1;\r
          for (let b = b0; b <= b1; b++) {\r
            const idx = vertical ? b * gw + a : a * gw + b;\r
            if (rawDark[idx]) {\r
              run++;\r
              if (run > maxRun) maxRun = run;\r
            } else {\r
              run = 0;\r
            }\r
          }\r
          if (maxRun >= Math.max(9, innerLen * 0.25) && (!lines.length || a - lines[lines.length - 1] > 1)) {\r
            lines.push(a);\r
          }\r
        }\r
        if (lines.length >= 5) {\r
          let goodGaps = 0;\r
          const gaps = [];\r
          for (let i = 1; i < lines.length; i++) {\r
            const g = lines[i] - lines[i - 1];\r
            if (g >= 2 && g <= 10) { goodGaps++; gaps.push(g); }\r
          }\r
          if (goodGaps >= 4) {\r
            const mean = gaps.reduce((s, g) => s + g, 0) / gaps.length;\r
            const steady = gaps.filter((g) => Math.abs(g - mean) <= mean * 0.6).length;\r
            if (steady >= 4) return true;\r
          }\r
        }\r
      }\r
      return false;\r
    }\r
\r
    const totalInteriorArea = finalComps.reduce((s, c) => s + c.area, 0) || 1;\r
    const rooms = [];\r
    const corridors = [];\r
    let roomCounter = 1;\r
\r
    finalComps.sort((a, b) => a.minX - b.minX || a.minY - b.minY);\r
\r
    // 10. Trace real polygon contours + classify corridors by topology & shape\r
    for (const c of finalComps) {\r
      const stair = isStaircaseComponent(c);\r
      const polyGrid = traceComponentOuterPolygon(compMap, c.cid, c.minX, c.minY, c.maxX, c.maxY, gw);\r
      const poly = polyGrid.map((pt) => ({ x: mapX(pt.x), y: mapY(pt.y) }));\r
      const xs = poly.map((p) => p.x);\r
      const ys = poly.map((p) => p.y);\r
      const wx = Math.min(...xs);\r
      const wy = Math.min(...ys);\r
      const ww = Math.max(14, Math.max(...xs) - wx);\r
      const wh = Math.max(14, Math.max(...ys) - wy);\r
      const elongation = Math.max(ww / wh, wh / ww);\r
\r
      const isCorridor = !stair && (\r
        c.neighbors.size >= 6 ||\r
        (c.neighbors.size >= 4 && (elongation >= 3.1 || c.fillRatio < 0.68)) ||\r
        (isThickWallPlan && c.neighbors.size >= 4 && (elongation >= 2.1 || c.fillRatio < 0.72)) ||\r
        ((ww > 190 || wh > 190) && Math.min(ww, wh) < 90 && elongation >= 3.8 && c.neighbors.size >= 3)\r
      );\r
\r
      if (isCorridor) {\r
        corridors.push({\r
          id: \`bti-cor-\${corridors.length + 1}\`,\r
          x: wx,\r
          y: wy,\r
          w: ww,\r
          h: wh,\r
          poly\r
        });\r
        continue;\r
      }\r
\r
      const anchor = findInscribedLabelPoint(compMap, c.cid, c.minX, c.minY, c.maxX, c.maxY, gw, gh);\r
      const labelPos = { x: mapX(anchor.gx), y: mapY(anchor.gy) };\r
      const labelW = Math.max(20, Math.round((anchor.chordW / cropW) * (worldW - 40)));\r
\r
      let category = 'room';\r
      let code = \`К-\${roomCounter++}\`;\r
      let name = \`Помещение \${code}\`;\r
\r
      if (stair) {\r
        category = 'stairs';\r
        code = \`Л-\${rooms.filter((r) => r.category === 'stairs').length + 1}\`;\r
        name = 'Лестница (распознано)';\r
      }\r
\r
      rooms.push({\r
        id: \`bti-r-\${rooms.length + 1}\`,\r
        code,\r
        name,\r
        category,\r
        x: wx,\r
        y: wy,\r
        w: ww,\r
        h: wh,\r
        poly,\r
        labelPos,\r
        labelW,\r
        landmark: 'Оцифровано со схемы'\r
      });\r
    }\r
\r
    // Snap room doors to closest edge midpoint facing a corridor (or nearest other room)\r
    const corCenters = corridors.map((c) => ({\r
      x: c.x + c.w / 2,\r
      y: c.y + c.h / 2,\r
      poly: c.poly\r
    }));\r
    for (const rm of rooms) {\r
      if (!rm.poly || rm.poly.length < 3) continue;\r
      let bestDoor = null;\r
      let bestScore = Infinity;\r
      const targets = corCenters.length ? corCenters : rooms.filter((o) => o.id !== rm.id).map((o) => ({ x: o.x + o.w / 2, y: o.y + o.h / 2 }));\r
      for (let i = 0; i < rm.poly.length; i++) {\r
        const a = rm.poly[i];\r
        const b = rm.poly[(i + 1) % rm.poly.length];\r
        if (Math.hypot(b.x - a.x, b.y - a.y) < 8) continue;\r
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };\r
        for (const t of targets) {\r
          const d = Math.hypot(mid.x - t.x, mid.y - t.y);\r
          if (d < bestScore) {\r
            bestScore = d;\r
            bestDoor = { x: Math.round(mid.x), y: Math.round(mid.y) };\r
          }\r
        }\r
      }\r
      if (bestDoor) rm.door = bestDoor;\r
    }\r
\r
    return {\r
      width: worldW,\r
      height: worldH,\r
      customPlan: true,\r
      buildingShell: null,\r
      corridors,\r
      rooms,\r
      previewImage: preview,\r
      sourceFormat: 'BTI-Scan'\r
    };\r
  }\r
\r
  function exportAsGeoJSON(floorData) {\r
    const features = [];\r
    if (floorData.buildingShell) {\r
      const sh = floorData.buildingShell;\r
      const ring = Array.isArray(sh.poly) && sh.poly.length >= 3\r
        ? [...sh.poly.map((p) => [p.x, p.y]), [sh.poly[0].x, sh.poly[0].y]]\r
        : [[sh.x, sh.y], [sh.x + sh.w, sh.y], [sh.x + sh.w, sh.y + sh.h], [sh.x, sh.y + sh.h], [sh.x, sh.y]];\r
      features.push({\r
        type: 'Feature',\r
        properties: { id: 'shell', category: 'buildingShell', shape: sh.shape || 'rect' },\r
        geometry: { type: 'Polygon', coordinates: [ring] }\r
      });\r
    }\r
    for (const z of floorData.zones || []) {\r
      const ring = [[z.x, z.y], [z.x + z.w, z.y], [z.x + z.w, z.y + z.h], [z.x, z.y + z.h], [z.x, z.y]];\r
      features.push({\r
        type: 'Feature',\r
        properties: { id: z.id, category: 'zone' },\r
        geometry: { type: 'Polygon', coordinates: [ring] }\r
      });\r
    }\r
    for (const c of floorData.corridors || []) {\r
      const ring = Array.isArray(c.poly) && c.poly.length >= 3\r
        ? [...c.poly.map((p) => [p.x, p.y]), [c.poly[0].x, c.poly[0].y]]\r
        : [[c.x, c.y], [c.x + c.w, c.y], [c.x + c.w, c.y + c.h], [c.x, c.y + c.h], [c.x, c.y]];\r
      features.push({\r
        type: 'Feature',\r
        properties: { id: c.id, category: 'corridor' },\r
        geometry: { type: 'Polygon', coordinates: [ring] }\r
      });\r
    }\r
    for (const r of floorData.rooms || []) {\r
      const ring = Array.isArray(r.poly) && r.poly.length >= 3\r
        ? [...r.poly.map((p) => [p.x, p.y]), [r.poly[0].x, r.poly[0].y]]\r
        : [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h], [r.x, r.y]];\r
      const props = { id: r.id, code: r.code, name: r.name, category: r.category };\r
      if (r.photo) props.photo = r.photo;\r
      if (r.landmark) props.landmark = r.landmark;\r
      if (r.shaftId) props.shaftId = r.shaftId;\r
      if (r.noDoor) props.noDoor = true;\r
      if (Array.isArray(r.connectFloors)) props.connectFloors = r.connectFloors;\r
      if (Number.isInteger(r.passageToFloor)) props.passageToFloor = r.passageToFloor;\r
      if (r.passageTarget) props.passageTarget = r.passageTarget;\r
      features.push({\r
        type: 'Feature',\r
        properties: props,\r
        geometry: { type: 'Polygon', coordinates: [ring] }\r
      });\r
    }\r
    const collection = { type: 'FeatureCollection', features };\r
    if (floorData.buildingShell) collection.buildingShell = floorData.buildingShell;\r
    return JSON.stringify(collection, null, 2);\r
  }\r
\r
  VogyNav.BlueprintParser = {\r
    BLUEPRINT_PRESETS,\r
    BTI_STRIP_PRESETS,\r
    pointInPoly,\r
    parseSVGBlueprint,\r
    parseDXFBlueprint,\r
    parseJSONBlueprint,\r
    analyzeRasterBlueprint,\r
    exportAsGeoJSON\r
  };\r
})(window);\r
`,t=`(function (global) {
  'use strict';

  const VogyNav = (global.VogyNav = global.VogyNav || {});

  const UNITS_PER_METER = 10;
  const PAD = 40;
  const CELL = 5; // 0.5 m auto-corridor grid cell
  const SNAP_DIST = 6;
  const MAX_HISTORY = 60;
  const { POI_ILLUSTRATIONS, getPoiIllustrationByKey, resolveIllustration, verifyStudioPassword } = VogyNav.mapShared;

  const CATEGORY_META = {
    room: { label: 'Аудитория', fill: 'rgba(56, 157, 245, 0.24)', stroke: '#1d4ed8', icon: 'room', defaultW: 60, defaultH: 45 },
    stairs: { label: 'Лестница', fill: 'rgba(217, 119, 6, 0.30)', stroke: '#b45309', icon: 'stairs', defaultW: 50, defaultH: 45 },
    restroom_f: { label: 'Туалет Ж', fill: 'rgba(190, 91, 133, 0.28)', stroke: '#9d174d', icon: 'wcFemale', defaultW: 45, defaultH: 40 },
    restroom_m: { label: 'Туалет М', fill: 'rgba(45, 116, 184, 0.28)', stroke: '#1e40af', icon: 'wcMale', defaultW: 45, defaultH: 40 },
    cloakroom: { label: 'Гардероб', fill: 'rgba(100, 116, 139, 0.26)', stroke: '#475569', icon: 'cloakroom', defaultW: 70, defaultH: 45 },
    dining: { label: 'Столовая', fill: 'rgba(234, 88, 12, 0.24)', stroke: '#c2410c', icon: 'dining', defaultW: 90, defaultH: 60 },
    security: { label: 'Охрана / Вахта', fill: 'rgba(71, 85, 105, 0.28)', stroke: '#334155', icon: 'security', defaultW: 35, defaultH: 30 },
    entrance: { label: 'Вход / Выход', fill: 'rgba(47, 133, 90, 0.30)', stroke: '#047857', icon: 'entrance', defaultW: 55, defaultH: 35 },
    passage: { label: 'Переход', fill: 'rgba(16, 185, 129, 0.26)', stroke: '#059669', icon: 'passage', defaultW: 45, defaultH: 35 }
  };

  const SHELL_DEFAULTS = {
    rect: { w: 40, h: 16, wingW: 16, wingH: 10 },
    corpus1: { w: 120.4, h: 15, wingW: 16, wingH: 10 },
    L: { w: 45, h: 30, wingW: 16, wingH: 15 },
    U: { w: 50, h: 28, wingW: 14, wingH: 14 },
    T: { w: 50, h: 28, wingW: 16, wingH: 14 }
  };

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function uid(prefix) {
    return \`\${prefix}-\${Date.now().toString(36)}-\${Math.random().toString(36).slice(2, 6)}\`;
  }

  function pointInPoly(px, py, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i].x, yi = poly[i].y;
      const xj = poly[j].x, yj = poly[j].y;
      const intersect = (yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / ((yj - yi) || 1e-9) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function pointInRect(px, py, r) {
    return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
  }

  function pointInShell(px, py, shell) {
    if (!shell) return false;
    if (Array.isArray(shell.poly) && shell.poly.length >= 3) {
      return pointInPoly(px, py, shell.poly);
    }
    return pointInRect(px, py, shell);
  }

  function buildShellGeometry(shape, rawDims) {
    const key = shape === 'corpus1' ? 'corpus1' : (['rect', 'L', 'U', 'T'].includes(shape) ? shape : 'rect');
    const def = SHELL_DEFAULTS[key];
    const normShape = key === 'corpus1' ? 'rect' : key;
    const wM = Math.max(8, Math.min(200, Number(rawDims?.w) || def.w));
    const hM = Math.max(6, Math.min(120, Number(rawDims?.h) || def.h));
    const W = Math.round(wM * UNITS_PER_METER);
    const H = Math.round(hM * UNITS_PER_METER);

    if (normShape === 'rect') {
      return {
        width: W + PAD * 2,
        height: H + PAD * 2,
        buildingShell: {
          shape: 'rect',
          dims: { w: wM, h: hM },
          x: PAD,
          y: PAD,
          w: W,
          h: H
        }
      };
    }

    const maxWingW = normShape === 'U' ? Math.max(4, (wM - 4) / 2) : Math.max(4, wM - 4);
    const wingWM = Math.max(4, Math.min(maxWingW, Number(rawDims?.wingW) || Math.min(def.wingW, maxWingW)));
    const wingHM = Math.max(4, Math.min(Math.max(4, hM - 4), Number(rawDims?.wingH) || Math.min(def.wingH, Math.max(4, hM - 4))));
    const WW = Math.round(wingWM * UNITS_PER_METER);
    const WH = Math.round(wingHM * UNITS_PER_METER);
    const barH = Math.max(CELL * 2, H - WH);
    let poly;

    if (normShape === 'L') {
      poly = [
        { x: PAD, y: PAD },
        { x: PAD + W, y: PAD },
        { x: PAD + W, y: PAD + barH },
        { x: PAD + WW, y: PAD + barH },
        { x: PAD + WW, y: PAD + H },
        { x: PAD, y: PAD + H }
      ];
    } else if (normShape === 'U') {
      poly = [
        { x: PAD, y: PAD },
        { x: PAD + W, y: PAD },
        { x: PAD + W, y: PAD + H },
        { x: PAD + W - WW, y: PAD + H },
        { x: PAD + W - WW, y: PAD + barH },
        { x: PAD + WW, y: PAD + barH },
        { x: PAD + WW, y: PAD + H },
        { x: PAD, y: PAD + H }
      ];
    } else {
      const sx0 = PAD + Math.round((W - WW) / 2);
      const sx1 = sx0 + WW;
      poly = [
        { x: PAD, y: PAD },
        { x: PAD + W, y: PAD },
        { x: PAD + W, y: PAD + barH },
        { x: sx1, y: PAD + barH },
        { x: sx1, y: PAD + H },
        { x: sx0, y: PAD + H },
        { x: sx0, y: PAD + barH },
        { x: PAD, y: PAD + barH }
      ];
    }

    return {
      width: W + PAD * 2,
      height: H + PAD * 2,
      buildingShell: {
        shape: normShape,
        dims: { w: wM, h: hM, wingW: wingWM, wingH: wingHM },
        x: PAD,
        y: PAD,
        w: W,
        h: H,
        poly
      }
    };
  }

  function computeAutoCorridors(draft) {
    const manual = Array.isArray(draft.manualCorridors)
      ? draft.manualCorridors.map((c, idx) => ({ ...deepClone(c), id: c.id || \`man-cor-\${idx + 1}\`, auto: false }))
      : [];
    const sh = draft.buildingShell;
    if (!sh || draft.autoCorridors === false) {
      return manual.length ? manual : (Array.isArray(draft.corridors) ? deepClone(draft.corridors) : []);
    }

    const cols = Math.max(1, Math.floor(sh.w / CELL));
    const rows = Math.max(1, Math.floor(sh.h / CELL));
    const solidRooms = (draft.rooms || []).filter((r) => !r.exterior && !r.noWalls);
    const zones = Array.isArray(draft.zones) ? draft.zones : [];

    // 0 = blocked, 1 = free corridor cell, 2 = visited
    const grid = new Uint8Array(rows * cols);
    for (let iy = 0; iy < rows; iy++) {
      const cy = sh.y + (iy + 0.5) * CELL;
      for (let ix = 0; ix < cols; ix++) {
        const cx = sh.x + (ix + 0.5) * CELL;
        if (!pointInShell(cx, cy, sh)) continue;
        let blocked = false;
        for (let r = 0; r < solidRooms.length; r++) {
          const rm = solidRooms[r];
          if (cx < rm.x || cx > rm.x + rm.w || cy < rm.y || cy > rm.y + rm.h) continue;
          if (Array.isArray(rm.poly) && rm.poly.length >= 3) {
            if (pointInPoly(cx, cy, rm.poly)) { blocked = true; break; }
          } else {
            blocked = true; break;
          }
        }
        if (blocked) continue;
        for (let z = 0; z < zones.length; z++) {
          const zn = zones[z];
          if (cx >= zn.x && cx <= zn.x + zn.w && cy >= zn.y && cy <= zn.y + zn.h) {
            blocked = true;
            break;
          }
        }
        if (!blocked) grid[iy * cols + ix] = 1;
      }
    }

    const out = [];
    for (let iy = 0; iy < rows; iy++) {
      for (let ix = 0; ix < cols; ix++) {
        if (grid[iy * cols + ix] !== 1) continue;
        let runW = 0;
        while (ix + runW < cols && grid[iy * cols + ix + runW] === 1) runW++;
        let runH = 1;
        while (iy + runH < rows) {
          let ok = true;
          for (let dx = 0; dx < runW; dx++) {
            if (grid[(iy + runH) * cols + ix + dx] !== 1) { ok = false; break; }
          }
          if (!ok) break;
          runH++;
        }
        for (let dy = 0; dy < runH; dy++) {
          for (let dx = 0; dx < runW; dx++) {
            grid[(iy + dy) * cols + ix + dx] = 2;
          }
        }
        out.push({
          id: \`auto-cor-\${out.length + 1}\`,
          x: sh.x + ix * CELL,
          y: sh.y + iy * CELL,
          w: runW * CELL,
          h: runH * CELL,
          auto: true
        });
      }
    }
    return [...out, ...manual];
  }

  function ensureDefaultDoor(rm, flHeight) {
    if (rm.noDoor || rm.door === null) return null;
    if (rm.door && Number.isFinite(rm.door.x) && Number.isFinite(rm.door.y)) return rm.door;
    const midY = (flHeight || 260) / 2;
    const cy = rm.y + rm.h / 2;
    return { x: Math.round(rm.x + rm.w / 2), y: Math.round(cy < midY ? rm.y + rm.h : rm.y) };
  }

  function checkConnectivity(draft, campusData) {
    const flNum = Number.isInteger(draft.number) ? draft.number : 99;
    const corridors = computeAutoCorridors(draft);
    const rooms = (draft.rooms || []).map((rm, i) => ({
      ...deepClone(rm),
      id: rm.id || \`draft-r-\${i + 1}\`,
      buildingId: '1',
      floor: flNum,
      door: rm.noDoor ? null : ensureDefaultDoor(rm, draft.height)
    }));

    const baseCampus = campusData && Array.isArray(campusData.buildings) && campusData.buildings.length
      ? deepClone(campusData)
      : { buildings: [{ id: '1', name: 'Корпус № 1', floors: [] }] };
    const b = baseCampus.buildings[0];
    const testFloor = {
      number: flNum,
      label: flNum === 0 ? 'П' : String(flNum),
      title: draft.title || \`\${flNum} этаж\`,
      width: draft.width || 480,
      height: draft.height || 240,
      customPlan: true,
      buildingShell: draft.buildingShell ? deepClone(draft.buildingShell) : null,
      corridors,
      rooms
    };
    const existingIdx = b.floors.findIndex((f) => f.number === flNum);
    if (existingIdx >= 0) b.floors[existingIdx] = testFloor;
    else b.floors.push(testFloor);

    const routing = VogyNav.Routing;
    if (!routing || typeof routing.buildGraph !== 'function') {
      return { reachableIds: rooms.map((r) => r.id), unreachableIds: [], noDoorCount: 0, corridorCount: corridors.length, roomCount: rooms.length, shaftLinks: [], passageLinks: [] };
    }

    const graph = routing.buildGraph(baseCampus);
    const startRoom = rooms.find((r) => (r.category === 'entrance' || r.category === 'stairs') && !(r.noDoor && !r.door && !(r.extraDoors?.length)));
    let seedId = startRoom ? \`room:\${startRoom.id}\` : null;
    if (!seedId || !graph.nodes.has(seedId)) {
      for (const [id, node] of graph.nodes.entries()) {
        if (node.floor === flNum && node.kind === 'corridor') { seedId = id; break; }
      }
    }
    if (!seedId && rooms.length) seedId = \`room:\${rooms[0].id}\`;

    const visited = new Set();
    if (seedId && graph.nodes.has(seedId)) {
      const queue = [seedId];
      visited.add(seedId);
      while (queue.length) {
        const cur = queue.shift();
        const edges = graph.adj.get(cur) || [];
        for (const e of edges) {
          if (!visited.has(e.to)) {
            visited.add(e.to);
            queue.push(e.to);
          }
        }
      }
    }

    const reachableIds = [];
    const unreachableIds = [];
    const shaftLinks = [];
    const passageLinks = [];
    let noDoorCount = 0;
    for (const rm of rooms) {
      const hasAnyDoor = Boolean(rm.door) || (Array.isArray(rm.extraDoors) && rm.extraDoors.length > 0);
      const isOpen = Boolean(rm.noWalls || rm.exterior || (Array.isArray(rm.openEdges) && rm.openEdges.length > 0));
      if (rm.noDoor && !hasAnyDoor && !isOpen) noDoorCount++;
      if (visited.has(\`room:\${rm.id}\`)) reachableIds.push(rm.id);
      else unreachableIds.push(rm.id);
      if (rm.category === 'stairs' && (rm.shaftId || Array.isArray(rm.connectFloors))) {
        const otherFloors = Array.isArray(rm.connectFloors)
          ? [...new Set(rm.connectFloors)].filter((n) => Number.isInteger(n) && n !== flNum).sort((a, z) => a - z).map((n) => (n === 0 ? 'П' : String(n)))
          : b.floors
              .filter((f) => f.number !== flNum && (f.rooms || []).some((o) => o.shaftId === rm.shaftId))
              .map((f) => (f.number === 0 ? 'П' : String(f.number)));
        shaftLinks.push({ roomId: rm.id, code: rm.code, shaftId: rm.shaftId || '—', linkedFloors: otherFloors });
      }
      if (rm.category === 'passage' && (Number.isInteger(rm.passageToFloor) || rm.passageTarget)) {
        passageLinks.push({
          roomId: rm.id,
          code: rm.code,
          toFloor: Number.isInteger(rm.passageToFloor) ? (rm.passageToFloor === 0 ? 'П' : String(rm.passageToFloor)) : null,
          target: rm.passageTarget || null
        });
      }
    }
    return { reachableIds, unreachableIds, noDoorCount, corridorCount: corridors.length, roomCount: rooms.length, shaftLinks, passageLinks };
  }

  function createBlankDraft(shape = 'rect', dims) {
    const geo = buildShellGeometry(shape, dims);
    return {
      number: 5,
      label: '5',
      title: '5 этаж (новый)',
      width: geo.width,
      height: geo.height,
      customPlan: true,
      customWindowsOnly: true,
      autoCorridors: true,
      buildingShell: geo.buildingShell,
      corridors: [],
      manualCorridors: [],
      zones: [],
      columns: [],
      furniture: [],
      windows: [],
      extraWalls: [],
      rooms: []
    };
  }

  function roomPoly(rm) {
    if (Array.isArray(rm.poly) && rm.poly.length >= 3) return rm.poly;
    return [
      { x: rm.x, y: rm.y },
      { x: rm.x + rm.w, y: rm.y },
      { x: rm.x + rm.w, y: rm.y + rm.h },
      { x: rm.x, y: rm.y + rm.h }
    ];
  }

  function shellPoly(sh) {
    if (!sh) return [];
    if (Array.isArray(sh.poly) && sh.poly.length >= 3) return sh.poly;
    return [
      { x: sh.x, y: sh.y },
      { x: sh.x + sh.w, y: sh.y },
      { x: sh.x + sh.w, y: sh.y + sh.h },
      { x: sh.x, y: sh.y + sh.h }
    ];
  }

  function classifyEdgeSide(a, b, rm) {
    if (Math.abs(a.y - b.y) < 1.5) {
      if (Math.abs(a.y - rm.y) < 2) return 'north';
      if (Math.abs(a.y - (rm.y + rm.h)) < 2) return 'south';
    }
    if (Math.abs(a.x - b.x) < 1.5) {
      if (Math.abs(a.x - rm.x) < 2) return 'west';
      if (Math.abs(a.x - (rm.x + rm.w)) < 2) return 'east';
    }
    return null;
  }

  function getWallSegments(draft) {
    const segs = [];
    const shPoly = shellPoly(draft.buildingShell);
    for (let i = 0; i < shPoly.length; i++) {
      const a = shPoly[i];
      const b = shPoly[(i + 1) % shPoly.length];
      segs.push({ a, b, kind: 'shell', roomIdx: -1, side: null });
    }
    (draft.rooms || []).forEach((rm, idx) => {
      if (rm.noWalls || rm.exterior) return;
      const poly = roomPoly(rm);
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        const side = classifyEdgeSide(a, b, rm);
        segs.push({ a, b, kind: 'room', roomIdx: idx, side });
      }
    });
    (draft.extraWalls || []).forEach((ew, idx) => {
      if (ew && ew.a && ew.b) segs.push({ a: ew.a, b: ew.b, kind: 'wall', wallIdx: idx, side: null });
    });
    return segs;
  }

  function nearestWallProjection(pt, segs, maxDist = 14) {
    let best = null;
    for (const seg of segs) {
      const dx = seg.b.x - seg.a.x;
      const dy = seg.b.y - seg.a.y;
      const lenSq = dx * dx + dy * dy;
      if (lenSq < 1e-4) continue;
      let t = ((pt.x - seg.a.x) * dx + (pt.y - seg.a.y) * dy) / lenSq;
      t = Math.max(0.02, Math.min(0.98, t));
      const px = seg.a.x + t * dx;
      const py = seg.a.y + t * dy;
      const d = Math.hypot(pt.x - px, pt.y - py);
      if (d <= maxDist && (!best || d < best.dist - 0.1 || (Math.abs(d - best.dist) <= 0.1 && seg.kind === 'room' && best.seg.kind !== 'room'))) {
        best = { x: px, y: py, seg, t, dist: d, dx, dy, len: Math.sqrt(lenSq) };
      }
    }
    return best;
  }

  function fmtM(units) {
    const val = units / UNITS_PER_METER;
    return Number.isInteger(val) ? String(val) : val.toFixed(1).replace(/\\.0$/, '');
  }

  function compressImageFile(file, maxW = 480, maxH = 320, quality = 0.72) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          const scale = Math.min(1, maxW / img.width, maxH / img.height);
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(c.toDataURL('image/jpeg', quality));
        } catch (err) {
          reject(err);
        } finally {
          URL.revokeObjectURL(url);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Не удалось прочитать изображение'));
      };
      img.src = url;
    });
  }

  function init(options) {
    const getCampusData = options.getCampusData || (() => VogyNav.CAMPUS_DATA);
    const onPublish = options.onPublish || (() => {});
    const onReset = options.onReset || (() => {});
    const onDeleteFloor = options.onDeleteFloor || (() => {});
    const onOpenFloor = options.onOpenFloor || (() => {});
    const onBack = options.onBack || (() => {});
    const notify = options.notify || (() => {});

    const builtInNumbers = new Set(
      (VogyNav.CAMPUS_DATA?.buildings?.[0]?.floors || []).map((f) => f.number)
    );

    const $ = (id) => document.getElementById(id);
    const viewStudio = $('viewStudio');
    if (!viewStudio) return null;

    // Builder elements
    const builderCanvas = $('builderCanvas');
    const bCtx = builderCanvas.getContext('2d');
    const studioModeBuilderBtn = $('studioModeBuilderBtn');
    const studioModeBtiBtn = $('studioModeBtiBtn');
    const studioBuilderPane = $('studioBuilderPane');
    const studioBtiPane = $('studioBtiPane');
    const btiCanvas = $('studioCanvas');
    const btiCtx = btiCanvas.getContext('2d');

    const newFloorBtn = $('newFloorBtn');
    const saveTemplateBtn = $('saveTemplateBtn');
    const saveTemplateInlineBtn = $('saveTemplateInlineBtn');
    const templateNameInput = $('templateNameInput');
    const templatesListEl = $('studioTemplatesList');
    const customFloorsListEl = $('studioCustomFloorsList');
    const builtinTemplatesEl = $('studioBuiltinTemplates');
    const builderSplit = $('builderSplit');
    const shellShapeBtns = [...viewStudio.querySelectorAll('[data-shell-shape]')];
    const shellWInput = $('shellWidthM');
    const shellDInput = $('shellDepthM');
    const shellWingWInput = $('shellWingWM');
    const shellWingDInput = $('shellWingDM');
    const shellWingFields = $('shellWingFields');
    const applyShellBtn = $('applyShellBtn');

    const gridStepSelect = $('builderGridStep');
    const snapToggleBtn = $('builderSnapBtn');
    const dimsToggleBtn = $('builderDimsBtn');
    const autoCorToggleBtn = $('builderAutoCorBtn');
    const undoBtn = $('builderUndoBtn');
    const redoBtn = $('builderRedoBtn');
    const zoomInBtn = $('builderZoomInBtn');
    const zoomOutBtn = $('builderZoomOutBtn');
    const fitBtn = $('builderFitBtn');
    const checkConnBtn = $('builderCheckConnBtn');
    const previewToggleBtn = $('builderPreviewBtn');
    const underlayBar = $('builderUnderlayBar');
    const underlayOpacityInput = $('builderUnderlayOpacity');
    const underlayClearBtn = $('builderUnderlayClearBtn');

    const paletteButtons = [...viewStudio.querySelectorAll('[data-editor-tool]')];
    const statusStats = $('builderStats');
    const connReport = $('builderConnReport');
    const quickBar = $('builderQuickBar');
    const previewWrap = $('builderPreviewWrap');
    const previewCanvas = $('builderPreviewCanvas');
    const preview2DBtn = $('builderPreview2DBtn');
    const preview3DBtn = $('builderPreview3DBtn');
    const previewResetBtn = $('builderPreviewResetBtn');

    const floorNumInput = $('targetFloorNum');
    const floorTitleInput = $('targetFloorTitle');
    const publishBtn = $('publishFloorBtn');
    const exportJsonBtn = $('exportJsonBtn');
    const exportGeoJsonBtn = $('exportGeoJsonBtn');
    const resetFloorsBtn = $('resetCustomFloorsBtn');
    const studioBackBtn = $('studioBackBtn');
    const builderFileInput = $('builderImportFileInput');

    const ctxMenu = $('studioContextMenu');
    const editModal = $('studioEditModal');
    const editModalTitle = $('studioEditModalTitle');
    const editModalBody = $('studioEditModalBody');
    const editModalClose = $('studioEditModalClose');
    const editModalSave = $('studioEditModalSave');
    const editModalCancel = $('studioEditModalCancel');
    const editModalDelete = $('studioEditModalDelete');

    // Hydrate studio icons inside new markup
    viewStudio.querySelectorAll('[data-studio-icon]').forEach((el) => {
      el.innerHTML = VogyNav.Icons.svg(el.getAttribute('data-studio-icon'), Number(el.getAttribute('data-size')) || 15);
    });

    const state = {
      active: false,
      mode: 'builder',
      tool: 'select',
      draft: createBlankDraft('rect', SHELL_DEFAULTS.rect),
      history: [],
      future: [],
      selection: null, // { kind: 'room'|'zone'|'corridor'|'column'|'sofa'|'wall'|'window', idx }
      gridM: 0.5,
      snap: true,
      showDims: true,
      cam: { x: 240, y: 120, zoom: 1.5 },
      viewW: 800,
      viewH: 420,
      dpr: 1,
      underlayImg: null,
      underlayOpacity: 0.42,
      unreachableIds: new Set(),
      lastConn: null,
      hoverPt: null,
      hoverWall: null,
      snapGuides: [],
      drag: null,
      wallStart: null,
      touchPointers: new Map(),
      pinch: null,
      longPressTimer: null,
      spaceDown: false,
      previewOpen: true,
      previewRenderer: null,
      _previewFitted: false,
      _lastPreviewTs: 0,
      previewMode: '2.5d',
      btiSourceImage: null,
      btiStrip: 'auto',
      btiDraft: { width: 1000, height: 260, corridors: [{ id: 'cor-1', x: 24, y: 112, w: 952, h: 36 }], rooms: [] },
      btiSelectedIdx: -1,
      btiDrawMode: false,
      btiDragStart: null,
      btiDragCurrent: null,
      editDraftPhoto: undefined,
      editingTarget: null
    };

    function syncDraftCorridors() {
      if (state.draft.autoCorridors !== false) {
        state.draft.corridors = computeAutoCorridors(state.draft);
      } else if (!Array.isArray(state.draft.corridors)) {
        state.draft.corridors = [];
      }
    }

    function pushHistory() {
      state.history.push(deepClone(state.draft));
      if (state.history.length > MAX_HISTORY) state.history.shift();
      state.future.length = 0;
      updateUndoRedo();
    }

    function updateUndoRedo() {
      if (undoBtn) undoBtn.disabled = state.history.length === 0;
      if (redoBtn) redoBtn.disabled = state.future.length === 0;
    }

    function undo() {
      if (!state.history.length) return;
      state.future.push(deepClone(state.draft));
      state.draft = state.history.pop();
      state.selection = null;
      state.unreachableIds.clear();
      syncControlsFromDraft();
      renderBuilder();
      syncPreview();
      updateUndoRedo();
    }

    function redo() {
      if (!state.future.length) return;
      state.history.push(deepClone(state.draft));
      state.draft = state.future.pop();
      state.selection = null;
      state.unreachableIds.clear();
      syncControlsFromDraft();
      renderBuilder();
      syncPreview();
      updateUndoRedo();
    }

    function worldToScreen(wx, wy) {
      return {
        x: state.viewW / 2 + (wx - state.cam.x) * state.cam.zoom,
        y: state.viewH / 2 + (wy - state.cam.y) * state.cam.zoom
      };
    }

    function screenToWorld(sx, sy) {
      return {
        x: state.cam.x + (sx - state.viewW / 2) / state.cam.zoom,
        y: state.cam.y + (sy - state.viewH / 2) / state.cam.zoom
      };
    }

    function fitView() {
      const sh = state.draft.buildingShell;
      const minX = sh ? sh.x : 0;
      const minY = sh ? sh.y : 0;
      const w = sh ? sh.w : (state.draft.width || 1000);
      const h = sh ? sh.h : (state.draft.height || 260);
      const pad = 70;
      const zx = (state.viewW - pad) / Math.max(80, w);
      const zy = (state.viewH - pad) / Math.max(80, h);
      state.cam.zoom = Math.max(0.45, Math.min(3.5, Math.min(zx, zy)));
      state.cam.x = minX + w / 2;
      state.cam.y = minY + h / 2;
      renderBuilder();
    }

    function resizeBuilder() {
      if (!builderCanvas) return;
      const rect = builderCanvas.getBoundingClientRect();
      if (rect.width < 40 || rect.height < 40) return;
      state.viewW = rect.width;
      state.viewH = rect.height;
      state.dpr = Math.min(window.devicePixelRatio || 1, 2);
      builderCanvas.width = Math.round(state.viewW * state.dpr);
      builderCanvas.height = Math.round(state.viewH * state.dpr);
      renderBuilder();
    }

    const ro = new ResizeObserver(() => {
      if (state.active && state.mode === 'builder') resizeBuilder();
      if (state.previewOpen && state.previewRenderer) state.previewRenderer.resize();
    });
    ro.observe(builderCanvas);

    function gridUnits() {
      return Math.max(1, state.gridM * UNITS_PER_METER);
    }

    function snapVal(v) {
      const g = gridUnits();
      return Math.round(v / g) * g;
    }

    function collectSnapTargets(excludeKind, excludeIdx) {
      const xs = [];
      const ys = [];
      const sh = state.draft.buildingShell;
      if (sh) {
        for (const p of shellPoly(sh)) { xs.push(p.x); ys.push(p.y); }
      }
      (state.draft.rooms || []).forEach((rm, i) => {
        if (excludeKind === 'room' && excludeIdx === i) return;
        xs.push(rm.x, rm.x + rm.w);
        ys.push(rm.y, rm.y + rm.h);
      });
      (state.draft.zones || []).forEach((z, i) => {
        if (excludeKind === 'zone' && excludeIdx === i) return;
        xs.push(z.x, z.x + z.w);
        ys.push(z.y, z.y + z.h);
      });
      (state.draft.manualCorridors || []).forEach((c, i) => {
        if (excludeKind === 'corridor' && excludeIdx === i) return;
        xs.push(c.x, c.x + c.w);
        ys.push(c.y, c.y + c.h);
      });
      return { xs, ys };
    }

    function snapPoint(wx, wy, excludeKind, excludeIdx) {
      const guides = [];
      let sx = snapVal(wx);
      let sy = snapVal(wy);
      if (state.snap) {
        const tol = SNAP_DIST / Math.max(0.7, Math.min(2, state.cam.zoom));
        const targets = collectSnapTargets(excludeKind, excludeIdx);
        let bestX = null;
        let bestDX = tol;
        for (const tx of targets.xs) {
          const d = Math.abs(wx - tx);
          if (d < bestDX) { bestDX = d; bestX = tx; }
        }
        let bestY = null;
        let bestDY = tol;
        for (const ty of targets.ys) {
          const d = Math.abs(wy - ty);
          if (d < bestDY) { bestDY = d; bestY = ty; }
        }
        if (bestX !== null) { sx = bestX; guides.push({ axis: 'x', val: bestX }); }
        if (bestY !== null) { sy = bestY; guides.push({ axis: 'y', val: bestY }); }
      }
      return { x: sx, y: sy, guides };
    }

    function setTool(tool) {
      state.tool = tool;
      state.wallStart = null;
      state.hoverWall = null;
      paletteButtons.forEach((btn) => {
        btn.setAttribute('aria-pressed', String(btn.dataset.editorTool === tool));
      });
      builderCanvas.dataset.tool = tool;
      renderBuilder();
    }

    function syncControlsFromDraft() {
      const sh = state.draft.buildingShell;
      const shape = sh?.shape || 'rect';
      shellShapeBtns.forEach((btn) => {
        const match = btn.dataset.shellShape === shape;
        btn.setAttribute('aria-pressed', String(match));
      });
      if (sh) {
        const d = sh.dims || { w: sh.w / UNITS_PER_METER, h: sh.h / UNITS_PER_METER };
        if (shellWInput) shellWInput.value = fmtM(Math.round((d.w || sh.w / 10) * 10));
        if (shellDInput) shellDInput.value = fmtM(Math.round((d.h || sh.h / 10) * 10));
        if (shellWingWInput) shellWingWInput.value = fmtM(Math.round((d.wingW || 16) * 10));
        if (shellWingDInput) shellWingDInput.value = fmtM(Math.round((d.wingH || 14) * 10));
      }
      if (shellWingFields) shellWingFields.hidden = shape === 'rect';
      if (autoCorToggleBtn) autoCorToggleBtn.setAttribute('aria-pressed', String(state.draft.autoCorridors !== false));
      if (floorNumInput && Number.isInteger(state.draft.number)) floorNumInput.value = String(state.draft.number);
      if (floorTitleInput && state.draft.title) floorTitleInput.value = state.draft.title;
      syncDraftCorridors();
      updateQuickBar();
      updateStats();
    }

    function updateStats() {
      if (!statusStats) return;
      const rooms = state.draft.rooms || [];
      const stairs = rooms.filter((r) => r.category === 'stairs').length;
      const doors = rooms.reduce((acc, r) => acc + (r.door ? 1 : 0) + (r.extraDoors?.length || 0), 0);
      const chips = [
        \`Помещений: \${rooms.length - stairs}\`,
        \`Лестниц: \${stairs}\`,
        \`Коридоров: \${(state.draft.corridors || []).length}\`,
        \`Дверей: \${doors}\`,
        \`Окон: \${(state.draft.windows || []).length}\`,
        \`Колонн: \${(state.draft.columns || []).length}\`,
        \`Диванов: \${(state.draft.furniture || []).length}\`
      ];
      statusStats.innerHTML = chips.map((c) => \`<span class="stat-chip">\${esc(c)}</span>\`).join('');
    }

    function isSameSelection(a, b) {
      if (!a || !b || a.kind !== b.kind) return false;
      if (a.kind === 'door') {
        return a.owner === b.owner && a.roomIdx === b.roomIdx && a.doorType === b.doorType && a.doorIdx === b.doorIdx && a.wallIdx === b.wallIdx;
      }
      return a.idx === b.idx;
    }

    function getDoorPoint(sel) {
      if (!sel || sel.kind !== 'door') return null;
      if (sel.owner === 'room') {
        const rm = state.draft.rooms[sel.roomIdx];
        if (!rm) return null;
        return sel.doorType === 'main' ? rm.door : rm.extraDoors?.[sel.doorIdx] || null;
      }
      if (sel.owner === 'wall') {
        return state.draft.extraWalls[sel.wallIdx]?.door || null;
      }
      return null;
    }

    function findRoomAdjacentSubElements(rm) {
      const doors = [];
      if (rm.door && Number.isFinite(rm.door.x) && Number.isFinite(rm.door.y)) {
        doors.push({ doorType: 'main', pt: rm.door });
      }
      (rm.extraDoors || []).forEach((d, j) => {
        if (d && Number.isFinite(d.x) && Number.isFinite(d.y)) doors.push({ doorType: 'extra', doorIdx: j, pt: d });
      });
      const windows = [];
      (state.draft.windows || []).forEach((w, idx) => {
        const mx = (w.x1 + w.x2) / 2;
        const my = (w.y1 + w.y2) / 2;
        const onH = (Math.abs(my - rm.y) <= 5 || Math.abs(my - (rm.y + rm.h)) <= 5) && mx >= rm.x - 5 && mx <= rm.x + rm.w + 5;
        const onV = (Math.abs(mx - rm.x) <= 5 || Math.abs(mx - (rm.x + rm.w)) <= 5) && my >= rm.y - 5 && my <= rm.y + rm.h + 5;
        if (onH || onV) windows.push({ idx, w, len: Math.hypot(w.x2 - w.x1, w.y2 - w.y1) });
      });
      const walls = [];
      (state.draft.extraWalls || []).forEach((ew, idx) => {
        if (!ew?.a || !ew?.b) return;
        const inBox = (p) => p.x >= rm.x - 5 && p.x <= rm.x + rm.w + 5 && p.y >= rm.y - 5 && p.y <= rm.y + rm.h + 5;
        const mid = { x: (ew.a.x + ew.b.x) / 2, y: (ew.a.y + ew.b.y) / 2 };
        if (inBox(ew.a) || inBox(ew.b) || inBox(mid)) {
          walls.push({ idx, ew, len: Math.hypot(ew.b.x - ew.a.x, ew.b.y - ew.a.y) });
        }
      });
      return { doors, windows, walls };
    }

    function updateQuickBar() {
      if (!quickBar) return;
      const sel = state.selection;
      if (!sel) {
        quickBar.hidden = true;
        return;
      }
      quickBar.hidden = false;
      let btns = '';
      if (sel.kind === 'door') {
        if (sel.owner === 'room') {
          btns += \`<button type="button" data-qact="gotoRoom">\${VogyNav.Icons.svg('room', 14)}<span>К кабинету</span></button>\`;
        }
        btns += \`<button type="button" data-qact="del" class="is-danger">\${VogyNav.Icons.svg('trash', 14)}<span>Удалить дверь</span></button>\`;
      } else if (sel.kind === 'window') {
        btns += \`<button type="button" data-qact="edit">\${VogyNav.Icons.svg('edit', 14)}<span>Изменить</span></button>\`;
        btns += \`<button type="button" data-qact="del" class="is-danger">\${VogyNav.Icons.svg('trash', 14)}<span>Удалить окно</span></button>\`;
      } else if (sel.kind === 'wall') {
        btns += \`<button type="button" data-qact="addDoorWall">\${VogyNav.Icons.svg('door', 14)}<span>+ Дверь</span></button>\`;
        btns += \`<button type="button" data-qact="del" class="is-danger">\${VogyNav.Icons.svg('trash', 14)}<span>Удалить стену</span></button>\`;
      } else {
        const canAddDoor = sel.kind === 'room';
        btns += \`<button type="button" data-qact="edit">\${VogyNav.Icons.svg('edit', 14)}<span>Изменить</span></button>\`;
        if (canAddDoor) btns += \`<button type="button" data-qact="addDoor">\${VogyNav.Icons.svg('door', 14)}<span>+ Дверь</span></button>\`;
        btns += \`<button type="button" data-qact="dup">\${VogyNav.Icons.svg('copy', 14)}<span>Дубль</span></button>\`;
        btns += \`<button type="button" data-qact="del" class="is-danger">\${VogyNav.Icons.svg('trash', 14)}<span>Удалить</span></button>\`;
      }
      quickBar.innerHTML = btns;
      quickBar.querySelectorAll('[data-qact]').forEach((btn) => {
        btn.addEventListener('click', () => runContextAction(btn.dataset.qact, sel));
      });
    }

    const roomForms = { one: 'помещение', few: 'помещения', many: 'помещений' };
    const roomPlural = new Intl.PluralRules('ru');

    function renderLibrary() {
      const builtIn = VogyNav.CAMPUS_DATA?.buildings?.[0]?.floors || [];
      if (templatesListEl) {
        const templates = VogyNav.Storage.getStudioTemplates();
        if (!templates.length) {
          templatesListEl.innerHTML = '<span class="studio-empty-note">Пока нет сохранённых шаблонов.</span>';
        } else {
          templatesListEl.innerHTML = templates.map((tpl) => {
            const sh = tpl.draft?.buildingShell;
            const sizeTxt = sh ? \`\${fmtM(sh.w)}×\${fmtM(sh.h)} м\` : \`\${fmtM(tpl.draft?.width || 400)}×\${fmtM(tpl.draft?.height || 160)} м\`;
            const roomCnt = (tpl.draft?.rooms || []).length;
            return \`
              <div class="studio-list-item">
                <div class="studio-list-meta">
                  <div class="studio-list-text">
                    <strong>\${esc(tpl.name)}</strong>
                    <span>\${esc(sizeTxt)}, \${roomCnt} \${roomForms[roomPlural.select(roomCnt)]}</span>
                  </div>
                </div>
                <div class="studio-list-actions">
                  <button type="button" data-tpl-load="\${esc(tpl.id)}">Загрузить</button>
                  <button type="button" data-tpl-del="\${esc(tpl.id)}" class="is-danger-btn">Удалить</button>
                </div>
              </div>
            \`;
          }).join('');
          templatesListEl.querySelectorAll('[data-tpl-load]').forEach((btn) => {
            btn.addEventListener('click', () => {
              const tpl = VogyNav.Storage.getStudioTemplates().find((t) => t.id === btn.dataset.tplLoad);
              if (!tpl) return;
              loadDraftObject(tpl.draft, { forceFreeNumber: true });
              if (floorTitleInput) floorTitleInput.value = \`\${state.draft.number} этаж (\${tpl.name})\`;
              state.draft.title = floorTitleInput?.value || state.draft.title;
              setStudioMode('builder');
              notify(\`Шаблон «\${tpl.name}» загружен.\`);
            });
          });
          templatesListEl.querySelectorAll('[data-tpl-del]').forEach((btn) => {
            btn.addEventListener('click', () => {
              VogyNav.Storage.deleteStudioTemplate(btn.dataset.tplDel);
              renderLibrary();
              notify('Шаблон удалён.');
            });
          });
        }
      }

      if (customFloorsListEl) {
        const custom = VogyNav.Storage.getCustomFloors().filter((e) => !builtInNumbers.has(e.floor.number));
        if (!custom.length) {
          customFloorsListEl.innerHTML = '<span class="studio-empty-note">Новые этажи пока не добавлены.</span>';
        } else {
          customFloorsListEl.innerHTML = custom.map((entry) => {
            const fl = entry.floor;
            const roomCnt = (fl.rooms || []).length;
            return \`
              <div class="studio-list-item">
                <div class="studio-list-meta">
                  <span class="studio-floor-badge">\${esc(fl.label || fl.number)}</span>
                  <div class="studio-list-text">
                    <strong>\${esc(fl.title || \`\${fl.number} этаж\`)}</strong>
                    <span>Помещений: \${roomCnt}</span>
                  </div>
                </div>
                <div class="studio-list-actions">
                  <button type="button" data-cfl-edit="\${fl.number}">Редактировать</button>
                  <button type="button" data-cfl-open="\${fl.number}">На карту</button>
                  <button type="button" data-cfl-del="\${fl.number}" class="is-danger-btn">Удалить</button>
                </div>
              </div>
            \`;
          }).join('');
          customFloorsListEl.querySelectorAll('[data-cfl-edit]').forEach((btn) => {
            btn.addEventListener('click', () => {
              const n = Number(btn.dataset.cflEdit);
              const entry = VogyNav.Storage.getCustomFloors().find((e) => e.floor.number === n);
              if (!entry) return;
              loadDraftObject(entry.floor);
              setStudioMode('builder');
              notify(\`Открыт этаж «\${entry.floor.title || n}».\`);
            });
          });
          customFloorsListEl.querySelectorAll('[data-cfl-open]').forEach((btn) => {
            btn.addEventListener('click', () => {
              onOpenFloor(Number(btn.dataset.cflOpen));
            });
          });
          customFloorsListEl.querySelectorAll('[data-cfl-del]').forEach((btn) => {
            btn.addEventListener('click', () => {
              const n = Number(btn.dataset.cflDel);
              if (builtInNumbers.has(n)) return;
              VogyNav.Storage.removeCustomFloor('1', n);
              renderLibrary();
              onDeleteFloor(n);
            });
          });
        }
      }

      if (builtinTemplatesEl) {
        builtinTemplatesEl.innerHTML = builtIn.map((fl) => \`
          <button type="button" data-btpl-num="\${fl.number}">\${esc(fl.label === 'П' ? 'П (подвал)' : \`\${fl.label} эт.\`)}</button>
        \`).join('');
        builtinTemplatesEl.querySelectorAll('[data-btpl-num]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const n = Number(btn.dataset.btplNum);
            const fl = builtIn.find((f) => f.number === n);
            if (!fl) return;
            loadDraftObject(fl, { forceFreeNumber: true });
            setStudioMode('builder');
            notify(\`Скопирован эталонный этаж «\${fl.title}».\`);
          });
        });
      }
    }

    function saveCurrentAsTemplate(explicitName) {
      const name = String(
        explicitName || templateNameInput?.value.trim() || floorTitleInput?.value.trim() || 'Шаблон этажа'
      ).trim();
      if (!name) return;
      syncDraftCorridors();
      const draftCopy = deepClone(state.draft);
      delete draftCopy.previewImage;
      const entry = { id: uid('tpl'), name, updatedAt: Date.now(), draft: draftCopy };
      if (JSON.stringify(entry).length > 3500000) {
        alert('Шаблон с загруженными фото слишком большой (> 3.5 МБ). Уберите часть фото или выберите встроенные иллюстрации Воги.');
        return;
      }
      VogyNav.Storage.saveStudioTemplate(entry);
      const saved = VogyNav.Storage.getStudioTemplates().some((t) => String(t.name || '').trim().toLowerCase() === name.toLowerCase());
      if (!saved) {
        alert('Не удалось сохранить шаблон: память браузера переполнена.');
        return;
      }
      if (templateNameInput) templateNameInput.value = '';
      renderLibrary();
      notify(\`Шаблон «\${name}» сохранён.\`);
    }

    function populateTemplateSelect() {
      renderLibrary();
    }

    function suggestNextFreeFloorNum() {
      const used = new Set(builtInNumbers);
      VogyNav.Storage.getCustomFloors().forEach((e) => used.add(e.floor.number));
      for (let n = 5; n <= 15; n++) {
        if (!used.has(n)) return n;
      }
      return 5;
    }

    function loadDraftObject(obj, opts = {}) {
      pushHistory();
      state.draft = {
        number: Number.isInteger(obj.number) ? obj.number : suggestNextFreeFloorNum(),
        label: obj.label || String(Number.isInteger(obj.number) ? obj.number : 5),
        title: obj.title || 'Новый этаж',
        width: obj.width || 480,
        height: obj.height || 240,
        customPlan: obj.customPlan !== undefined ? Boolean(obj.customPlan) : true,
        customWindowsOnly: Boolean(obj.customWindowsOnly),
        autoCorridors: obj.autoCorridors !== undefined ? Boolean(obj.autoCorridors) : false,
        buildingShell: obj.buildingShell === undefined ? null : deepClone(obj.buildingShell),
        corridors: Array.isArray(obj.corridors) ? deepClone(obj.corridors) : [],
        manualCorridors: Array.isArray(obj.manualCorridors) ? deepClone(obj.manualCorridors) : [],
        zones: Array.isArray(obj.zones) ? deepClone(obj.zones) : [],
        columns: Array.isArray(obj.columns) ? deepClone(obj.columns) : [],
        furniture: Array.isArray(obj.furniture) ? deepClone(obj.furniture) : [],
        windows: Array.isArray(obj.windows) ? deepClone(obj.windows) : [],
        extraWalls: Array.isArray(obj.extraWalls) ? deepClone(obj.extraWalls) : [],
        rooms: Array.isArray(obj.rooms) ? deepClone(obj.rooms) : []
      };
      if (opts.forceFreeNumber) {
        const freeN = suggestNextFreeFloorNum();
        state.draft.number = freeN;
        state.draft.label = String(freeN);
        state.draft.title = \`\${freeN} этаж (копия \${obj.title || ''})\`.trim();
      }
      state.selection = null;
      state.unreachableIds.clear();
      state.lastConn = null;
      if (connReport) connReport.hidden = true;
      syncControlsFromDraft();
      fitView();
      syncPreview(true);
    }

    function getSelectionRect(sel) {
      if (!sel) return null;
      if (sel.kind === 'room') return state.draft.rooms[sel.idx] || null;
      if (sel.kind === 'zone') return state.draft.zones[sel.idx] || null;
      if (sel.kind === 'corridor') return state.draft.manualCorridors[sel.idx] || null;
      if (sel.kind === 'sofa') return state.draft.furniture[sel.idx] || null;
      return null;
    }

    function getResizeHandles(r) {
      return [
        { id: 'nw', x: r.x, y: r.y, cursor: 'nwse-resize' },
        { id: 'n', x: r.x + r.w / 2, y: r.y, cursor: 'ns-resize' },
        { id: 'ne', x: r.x + r.w, y: r.y, cursor: 'nesw-resize' },
        { id: 'e', x: r.x + r.w, y: r.y + r.h / 2, cursor: 'ew-resize' },
        { id: 'se', x: r.x + r.w, y: r.y + r.h, cursor: 'nwse-resize' },
        { id: 's', x: r.x + r.w / 2, y: r.y + r.h, cursor: 'ns-resize' },
        { id: 'sw', x: r.x, y: r.y + r.h, cursor: 'nesw-resize' },
        { id: 'w', x: r.x, y: r.y + r.h / 2, cursor: 'ew-resize' }
      ];
    }

    function hitTestHandle(sx, sy) {
      const sel = state.selection;
      if (!sel) return null;
      if (sel.kind === 'window') {
        const w = state.draft.windows[sel.idx];
        if (!w) return null;
        const pa = worldToScreen(w.x1, w.y1);
        const pb = worldToScreen(w.x2, w.y2);
        if (Math.hypot(sx - pa.x, sy - pa.y) <= 10) return 'wa';
        if (Math.hypot(sx - pb.x, sy - pb.y) <= 10) return 'wb';
        return null;
      }
      if (sel.kind === 'wall') {
        const ew = state.draft.extraWalls[sel.idx];
        if (!ew?.a || !ew?.b) return null;
        const pa = worldToScreen(ew.a.x, ew.a.y);
        const pb = worldToScreen(ew.b.x, ew.b.y);
        if (Math.hypot(sx - pa.x, sy - pa.y) <= 10) return 'ea';
        if (Math.hypot(sx - pb.x, sy - pb.y) <= 10) return 'eb';
        return null;
      }
      const r = getSelectionRect(sel);
      if (!r || !Number.isFinite(r.w)) return null;
      for (const h of getResizeHandles(r)) {
        const sp = worldToScreen(h.x, h.y);
        if (Math.hypot(sx - sp.x, sy - sp.y) <= 10) return h.id;
      }
      return null;
    }

    function hitTestObject(wx, wy) {
      const doorTol = Math.max(6, 10 / state.cam.zoom);
      const winTol = Math.max(5, 9 / state.cam.zoom);
      const tol = Math.max(5, 8 / state.cam.zoom);

      // 1. Doors (highest priority so perimeter doors are always selectable independently)
      for (let i = state.draft.rooms.length - 1; i >= 0; i--) {
        const rm = state.draft.rooms[i];
        if (Array.isArray(rm.extraDoors)) {
          for (let j = rm.extraDoors.length - 1; j >= 0; j--) {
            const d = rm.extraDoors[j];
            if (d && Math.hypot(wx - d.x, wy - d.y) <= doorTol) {
              return { kind: 'door', owner: 'room', roomIdx: i, doorType: 'extra', doorIdx: j };
            }
          }
        }
        if (rm.door && Math.hypot(wx - rm.door.x, wy - rm.door.y) <= doorTol) {
          return { kind: 'door', owner: 'room', roomIdx: i, doorType: 'main' };
        }
      }
      for (let i = state.draft.extraWalls.length - 1; i >= 0; i--) {
        const d = state.draft.extraWalls[i]?.door;
        if (d && Math.hypot(wx - d.x, wy - d.y) <= doorTol) {
          return { kind: 'door', owner: 'wall', wallIdx: i };
        }
      }

      // 2. Windows (above rooms so wall-mounted windows can be picked directly)
      for (let i = state.draft.windows.length - 1; i >= 0; i--) {
        const w = state.draft.windows[i];
        if (distToSeg(wx, wy, w.x1, w.y1, w.x2, w.y2) <= winTol) return { kind: 'window', idx: i };
      }

      // 3. Columns
      for (let i = state.draft.columns.length - 1; i >= 0; i--) {
        const c = state.draft.columns[i];
        if (Math.hypot(wx - c.x, wy - c.y) <= Math.max(5, tol)) return { kind: 'column', idx: i };
      }

      // 4. Extra walls / partitions
      for (let i = state.draft.extraWalls.length - 1; i >= 0; i--) {
        const ew = state.draft.extraWalls[i];
        if (ew.a && ew.b && distToSeg(wx, wy, ew.a.x, ew.a.y, ew.b.x, ew.b.y) <= tol) return { kind: 'wall', idx: i };
      }

      // 5. Furniture (sofas)
      for (let i = state.draft.furniture.length - 1; i >= 0; i--) {
        const f = state.draft.furniture[i];
        if (f.orient === 'angled') continue;
        if (pointInRect(wx, wy, f)) return { kind: 'sofa', idx: i };
      }

      // 6. Rooms
      for (let i = state.draft.rooms.length - 1; i >= 0; i--) {
        const rm = state.draft.rooms[i];
        if (Array.isArray(rm.poly) && rm.poly.length >= 3) {
          if (pointInPoly(wx, wy, rm.poly)) return { kind: 'room', idx: i };
        } else if (pointInRect(wx, wy, rm)) {
          return { kind: 'room', idx: i };
        }
      }

      // 7. Manual corridors & unexcavated zones
      for (let i = state.draft.manualCorridors.length - 1; i >= 0; i--) {
        if (pointInRect(wx, wy, state.draft.manualCorridors[i])) return { kind: 'corridor', idx: i };
      }
      for (let i = state.draft.zones.length - 1; i >= 0; i--) {
        if (pointInRect(wx, wy, state.draft.zones[i])) return { kind: 'zone', idx: i };
      }
      return null;
    }

    function distToSeg(px, py, x1, y1, x2, y2) {
      const dx = x2 - x1, dy = y2 - y1;
      const lsq = dx * dx + dy * dy;
      if (lsq < 1e-4) return Math.hypot(px - x1, py - y1);
      const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lsq));
      return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
    }

    function drawDimLabel(ctx, x, y, text, color = '#0f172a', bg = 'rgba(255,255,255,0.88)') {
      ctx.save();
      ctx.font = '600 10.5px sans-serif';
      const tw = ctx.measureText(text).width + 8;
      const th = 16;
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect(x - tw / 2, y - th / 2, tw, th, 4);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x, y + 0.5);
      ctx.restore();
    }

    function renderBuilder() {
      if (!builderCanvas || !bCtx) return;
      const ctx = bCtx;
      const themeName = document.documentElement.dataset.theme;
      const isDark = themeName === 'telegram' || themeName === 'newyear';
      const isLightNy = themeName === 'newyear-light';
      ctx.save();
      ctx.scale(state.dpr, state.dpr);

      // Background
      ctx.fillStyle = isDark ? '#182235' : (isLightNy ? '#e7eff4' : '#f1f5fb');
      ctx.fillRect(0, 0, state.viewW, state.viewH);

      // Grid lines
      const tl = screenToWorld(0, 0);
      const br = screenToWorld(state.viewW, state.viewH);
      const minor = gridUnits();
      const major = 10; // 1 m
      const step = state.cam.zoom * minor >= 10 ? minor : major;
      const startX = Math.floor(tl.x / step) * step;
      const startY = Math.floor(tl.y / step) * step;

      for (let gx = startX; gx <= br.x; gx += step) {
        const isMajor = Math.abs(gx % major) < 0.01;
        const sx = worldToScreen(gx, 0).x;
        ctx.strokeStyle = isMajor
          ? (isDark ? 'rgba(148,163,184,0.22)' : (isLightNy ? 'rgba(94,118,138,0.18)' : 'rgba(51,65,85,0.16)'))
          : (isDark ? 'rgba(148,163,184,0.09)' : (isLightNy ? 'rgba(94,118,138,0.08)' : 'rgba(51,65,85,0.07)'));
        ctx.lineWidth = isMajor ? 1 : 0.7;
        ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, state.viewH); ctx.stroke();
      }
      for (let gy = startY; gy <= br.y; gy += step) {
        const isMajor = Math.abs(gy % major) < 0.01;
        const sy = worldToScreen(0, gy).y;
        ctx.strokeStyle = isMajor
          ? (isDark ? 'rgba(148,163,184,0.22)' : (isLightNy ? 'rgba(94,118,138,0.18)' : 'rgba(51,65,85,0.16)'))
          : (isDark ? 'rgba(148,163,184,0.09)' : (isLightNy ? 'rgba(94,118,138,0.08)' : 'rgba(51,65,85,0.07)'));
        ctx.lineWidth = isMajor ? 1 : 0.7;
        ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(state.viewW, sy); ctx.stroke();
      }

      // Optional BTI raster underlay
      if (state.underlayImg) {
        const sh = state.draft.buildingShell;
        const rx = sh ? sh.x : 0;
        const ry = sh ? sh.y : 0;
        const rw = sh ? sh.w : state.draft.width;
        const rh = sh ? sh.h : state.draft.height;
        const p0 = worldToScreen(rx, ry);
        const p1 = worldToScreen(rx + rw, ry + rh);
        ctx.save();
        ctx.globalAlpha = state.underlayOpacity;
        ctx.drawImage(state.underlayImg, p0.x, p0.y, p1.x - p0.x, p1.y - p0.y);
        ctx.restore();
      }

      // Shell polygon
      const sh = state.draft.buildingShell;
      if (sh) {
        const pts = shellPoly(sh).map((p) => worldToScreen(p.x, p.y));
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.closePath();
        ctx.fillStyle = isDark ? 'rgba(51,65,85,0.48)' : 'rgba(214,227,240,0.62)';
        ctx.fill();
        ctx.strokeStyle = isDark ? '#93c5fd' : '#1e3a8a';
        ctx.lineWidth = 2.4;
        ctx.stroke();

        if (state.showDims) {
          for (let i = 0; i < pts.length; i++) {
            const wp0 = shellPoly(sh)[i];
            const wp1 = shellPoly(sh)[(i + 1) % pts.length];
            const lenU = Math.hypot(wp1.x - wp0.x, wp1.y - wp0.y);
            if (lenU < 10) continue;
            const mx = (pts[i].x + pts[(i + 1) % pts.length].x) / 2;
            const my = (pts[i].y + pts[(i + 1) % pts.length].y) / 2;
            drawDimLabel(ctx, mx, my + (i === 0 ? -12 : (wp1.y === wp0.y ? 12 : 0)), \`\${fmtM(lenU)} м\`, isDark ? '#e2e8f0' : '#1e3a8a', isDark ? 'rgba(15,23,42,0.82)' : 'rgba(255,255,255,0.86)');
          }
        }
      }

      // Auto + manual corridors
      for (const c of state.draft.corridors || []) {
        const p0 = worldToScreen(c.x, c.y);
        const p1 = worldToScreen(c.x + c.w, c.y + c.h);
        ctx.fillStyle = c.auto ? 'rgba(34, 158, 237, 0.14)' : 'rgba(34, 158, 237, 0.28)';
        ctx.fillRect(p0.x, p0.y, p1.x - p0.x, p1.y - p0.y);
        if (!c.auto) {
          ctx.strokeStyle = '#0284c7';
          ctx.lineWidth = 1.2;
          ctx.setLineDash([4, 3]);
          ctx.strokeRect(p0.x, p0.y, p1.x - p0.x, p1.y - p0.y);
          ctx.setLineDash([]);
        }
      }

      // Zones (unexcavated / tech)
      (state.draft.zones || []).forEach((z, idx) => {
        const p0 = worldToScreen(z.x, z.y);
        const p1 = worldToScreen(z.x + z.w, z.y + z.h);
        const zw = p1.x - p0.x, zh = p1.y - p0.y;
        ctx.fillStyle = isDark ? 'rgba(30,41,59,0.75)' : 'rgba(148,163,184,0.38)';
        ctx.fillRect(p0.x, p0.y, zw, zh);
        ctx.save();
        ctx.beginPath(); ctx.rect(p0.x, p0.y, zw, zh); ctx.clip();
        ctx.strokeStyle = isDark ? 'rgba(148,163,184,0.35)' : 'rgba(71,85,105,0.35)';
        ctx.lineWidth = 1;
        for (let sx = p0.x - zh; sx < p1.x + zh; sx += 10) {
          ctx.beginPath(); ctx.moveTo(sx, p0.y); ctx.lineTo(sx + zh, p1.y); ctx.stroke();
        }
        ctx.restore();
        const isSel = state.selection?.kind === 'zone' && state.selection.idx === idx;
        ctx.strokeStyle = isSel ? '#229eed' : '#64748b';
        ctx.lineWidth = isSel ? 2.4 : 1.2;
        ctx.strokeRect(p0.x, p0.y, zw, zh);
      });

      // Rooms
      (state.draft.rooms || []).forEach((rm, idx) => {
        const meta = CATEGORY_META[rm.category] || CATEGORY_META.room;
        const isSel = state.selection?.kind === 'room' && state.selection.idx === idx;
        const isUnreach = state.unreachableIds.has(rm.id);
        const poly = roomPoly(rm);
        const pts = poly.map((p) => worldToScreen(p.x, p.y));

        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.closePath();
        ctx.fillStyle = rm.exterior ? 'rgba(47,133,90,0.18)' : meta.fill;
        ctx.fill();

        // Walls (skipping openEdges)
        const open = new Set(rm.openEdges || []);
        for (let i = 0; i < poly.length; i++) {
          const a = poly[i], b = poly[(i + 1) % poly.length];
          const side = classifyEdgeSide(a, b, rm);
          const sa = pts[i], sb = pts[(i + 1) % pts.length];
          ctx.beginPath(); ctx.moveTo(sa.x, sa.y); ctx.lineTo(sb.x, sb.y);
          if (isUnreach) {
            ctx.strokeStyle = '#dc2626';
            ctx.lineWidth = 2.6;
            ctx.setLineDash([5, 3]);
          } else if (side && open.has(side)) {
            ctx.strokeStyle = '#229eed';
            ctx.lineWidth = 1.4;
            ctx.setLineDash([4, 4]);
          } else if (rm.noWalls) {
            ctx.strokeStyle = meta.stroke;
            ctx.lineWidth = 1.1;
            ctx.setLineDash([3, 3]);
          } else {
            ctx.strokeStyle = isSel ? '#229eed' : meta.stroke;
            ctx.lineWidth = isSel ? 2.6 : 1.7;
            ctx.setLineDash([]);
          }
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Doors on room (with independent selection ring)
        const roomDoors = [];
        if (rm.door) roomDoors.push({ sel: { kind: 'door', owner: 'room', roomIdx: idx, doorType: 'main' }, pt: rm.door });
        (rm.extraDoors || []).forEach((d, j) => {
          if (d) roomDoors.push({ sel: { kind: 'door', owner: 'room', roomIdx: idx, doorType: 'extra', doorIdx: j }, pt: d });
        });
        for (const entry of roomDoors) {
          const sp = worldToScreen(entry.pt.x, entry.pt.y);
          const dSel = isSameSelection(state.selection, entry.sel);
          if (dSel) {
            ctx.strokeStyle = '#f59e0b';
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, Math.max(7.5, 8 * Math.min(1.4, state.cam.zoom)), 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.fillStyle = dSel ? '#fef3c7' : '#ffffff';
          ctx.strokeStyle = dSel ? '#d97706' : '#0f172a';
          ctx.lineWidth = dSel ? 2.2 : 1.5;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, Math.max(4.5, 5 * Math.min(1.4, state.cam.zoom)), 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = dSel ? '#d97706' : '#229eed';
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }

        // Label + size
        const center = worldToScreen(rm.labelPos ? rm.labelPos.x : rm.x + rm.w / 2, rm.labelPos ? rm.labelPos.y : rm.y + rm.h / 2);
        const rwPx = rm.w * state.cam.zoom;
        const rhPx = rm.h * state.cam.zoom;
        ctx.fillStyle = isDark ? '#f1f5f9' : '#0f172a';
        ctx.font = \`700 \${Math.max(10, Math.min(13, rwPx / 4.5))}px sans-serif\`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(rm.code || meta.label, center.x, center.y - (state.showDims && rhPx > 32 ? 6 : 0));

        if (state.showDims && rwPx > 36 && rhPx > 28) {
          ctx.font = '500 9.5px sans-serif';
          ctx.fillStyle = isDark ? '#cbd5e1' : '#475569';
          ctx.fillText(\`\${fmtM(rm.w)}×\${fmtM(rm.h)} м\`, center.x, center.y + 8);
        }

        // Small custom illustration indicator dot
        if (rm.photo && resolveIllustration(rm.photo)) {
          ctx.fillStyle = '#229eed';
          ctx.beginPath();
          ctx.arc(pts[0].x + 7, pts[0].y + 7, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }

        // Unreachable badge
        if (isUnreach) {
          const bx = pts[1] ? pts[1].x - 8 : center.x;
          const by = pts[1] ? pts[1].y + 8 : center.y;
          ctx.fillStyle = '#dc2626';
          ctx.beginPath(); ctx.arc(bx, by, 8, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 11px sans-serif';
          ctx.fillText('!', bx, by + 0.5);
        }
      });

      // Extra walls
      (state.draft.extraWalls || []).forEach((ew, idx) => {
        if (!ew.a || !ew.b) return;
        const a = worldToScreen(ew.a.x, ew.a.y);
        const b = worldToScreen(ew.b.x, ew.b.y);
        const isSel = state.selection?.kind === 'wall' && state.selection.idx === idx;
        ctx.strokeStyle = isSel ? '#229eed' : (isDark ? '#e2e8f0' : '#334155');
        ctx.lineWidth = isSel ? 4.8 : 3.2;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        if (isSel) {
          for (const pt of [a, b]) {
            ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#229eed'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(pt.x, pt.y, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          }
        }
        if (ew.door) {
          const sp = worldToScreen(ew.door.x, ew.door.y);
          const dSel = isSameSelection(state.selection, { kind: 'door', owner: 'wall', wallIdx: idx });
          if (dSel) {
            ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 2.6;
            ctx.beginPath(); ctx.arc(sp.x, sp.y, 8, 0, Math.PI * 2); ctx.stroke();
          }
          ctx.fillStyle = dSel ? '#fef3c7' : '#ffffff';
          ctx.strokeStyle = dSel ? '#d97706' : '#0f172a';
          ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.arc(sp.x, sp.y, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = dSel ? '#d97706' : '#229eed';
          ctx.beginPath(); ctx.arc(sp.x, sp.y, 2, 0, Math.PI * 2); ctx.fill();
        }
      });

      // Windows
      (state.draft.windows || []).forEach((w, idx) => {
        const a = worldToScreen(w.x1, w.y1);
        const b = worldToScreen(w.x2, w.y2);
        const isSel = state.selection?.kind === 'window' && state.selection.idx === idx;
        ctx.strokeStyle = isSel ? '#f59e0b' : '#0ea5e9';
        ctx.lineWidth = isSel ? 6.2 : 4.2;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        ctx.strokeStyle = isSel ? '#fef3c7' : '#e0f2fe';
        ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        if (isSel) {
          for (const pt of [a, b]) {
            ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#d97706'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(pt.x, pt.y, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          }
        }
      });

      // Columns
      (state.draft.columns || []).forEach((c, idx) => {
        const p0 = worldToScreen(c.x - 2.5, c.y - 2.5);
        const p1 = worldToScreen(c.x + 2.5, c.y + 2.5);
        const isSel = state.selection?.kind === 'column' && state.selection.idx === idx;
        ctx.fillStyle = isSel ? '#229eed' : '#475569';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.2;
        ctx.fillRect(p0.x, p0.y, p1.x - p0.x, p1.y - p0.y);
        ctx.strokeRect(p0.x, p0.y, p1.x - p0.x, p1.y - p0.y);
      });

      // Furniture (sofas)
      (state.draft.furniture || []).forEach((f, idx) => {
        if (f.type !== 'sofa' || f.orient === 'angled') return;
        const p0 = worldToScreen(f.x, f.y);
        const p1 = worldToScreen(f.x + f.w, f.y + f.h);
        const isSel = state.selection?.kind === 'sofa' && state.selection.idx === idx;
        ctx.fillStyle = '#3b82f6';
        ctx.strokeStyle = isSel ? '#f59e0b' : '#1e3a8a';
        ctx.lineWidth = isSel ? 2.4 : 1.2;
        ctx.fillRect(p0.x, p0.y, p1.x - p0.x, p1.y - p0.y);
        ctx.strokeRect(p0.x, p0.y, p1.x - p0.x, p1.y - p0.y);
        const side = f.backSide || (f.orient === 'v' ? 'left' : 'top');
        ctx.fillStyle = '#1e3a8a';
        const bw = Math.max(3, (p1.x - p0.x) * 0.25);
        const bh = Math.max(3, (p1.y - p0.y) * 0.25);
        if (side === 'left') ctx.fillRect(p0.x, p0.y, bw, p1.y - p0.y);
        else if (side === 'right') ctx.fillRect(p1.x - bw, p0.y, bw, p1.y - p0.y);
        else if (side === 'bottom') ctx.fillRect(p0.x, p1.y - bh, p1.x - p0.x, bh);
        else ctx.fillRect(p0.x, p0.y, p1.x - p0.x, bh);
      });

      // Selection handles + offset lines to shell edges
      const selRect = getSelectionRect(state.selection);
      if (selRect && Number.isFinite(selRect.w)) {
        const sp0 = worldToScreen(selRect.x, selRect.y);
        const sp1 = worldToScreen(selRect.x + selRect.w, selRect.y + selRect.h);
        ctx.strokeStyle = '#229eed';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 2]);
        ctx.strokeRect(sp0.x - 1, sp0.y - 1, sp1.x - sp0.x + 2, sp1.y - sp0.y + 2);
        ctx.setLineDash([]);

        for (const h of getResizeHandles(selRect)) {
          const hp = worldToScreen(h.x, h.y);
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#229eed';
          ctx.lineWidth = 1.8;
          ctx.fillRect(hp.x - 4, hp.y - 4, 8, 8);
          ctx.strokeRect(hp.x - 4, hp.y - 4, 8, 8);
        }

        if (state.showDims && sh) {
          const offL = selRect.x - sh.x;
          const offT = selRect.y - sh.y;
          ctx.strokeStyle = 'rgba(34, 158, 237, 0.75)';
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 3]);
          if (offL > 4) {
            const ya = worldToScreen(sh.x, selRect.y + selRect.h / 2);
            const yb = worldToScreen(selRect.x, selRect.y + selRect.h / 2);
            ctx.beginPath(); ctx.moveTo(ya.x, ya.y); ctx.lineTo(yb.x, yb.y); ctx.stroke();
            drawDimLabel(ctx, (ya.x + yb.x) / 2, ya.y - 9, \`\${fmtM(offL)} м\`, '#0369a1');
          }
          if (offT > 4) {
            const xa = worldToScreen(selRect.x + selRect.w / 2, sh.y);
            const xb = worldToScreen(selRect.x + selRect.w / 2, selRect.y);
            ctx.beginPath(); ctx.moveTo(xa.x, xa.y); ctx.lineTo(xb.x, xb.y); ctx.stroke();
            drawDimLabel(ctx, xa.x + 18, (xa.y + xb.y) / 2, \`\${fmtM(offT)} м\`, '#0369a1');
          }
          ctx.setLineDash([]);
        }
      }

      // Snap guides
      if (state.snapGuides.length) {
        ctx.strokeStyle = '#229eed';
        ctx.lineWidth = 1.1;
        ctx.setLineDash([4, 3]);
        for (const g of state.snapGuides) {
          if (g.axis === 'x') {
            const sx = worldToScreen(g.val, 0).x;
            ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, state.viewH); ctx.stroke();
          } else {
            const sy = worldToScreen(0, g.val).y;
            ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(state.viewW, sy); ctx.stroke();
          }
        }
        ctx.setLineDash([]);
      }

      // Active drag-to-draw preview rectangle
      if (state.drag?.kind === 'draw' && state.drag.current) {
        const x = Math.min(state.drag.start.x, state.drag.current.x);
        const y = Math.min(state.drag.start.y, state.drag.current.y);
        const w = Math.abs(state.drag.current.x - state.drag.start.x);
        const h = Math.abs(state.drag.current.y - state.drag.start.y);
        const p0 = worldToScreen(x, y);
        const p1 = worldToScreen(x + w, y + h);
        ctx.fillStyle = 'rgba(34, 158, 237, 0.22)';
        ctx.strokeStyle = '#229eed';
        ctx.lineWidth = 2;
        ctx.fillRect(p0.x, p0.y, p1.x - p0.x, p1.y - p0.y);
        ctx.strokeRect(p0.x, p0.y, p1.x - p0.x, p1.y - p0.y);
        drawDimLabel(ctx, (p0.x + p1.x) / 2, (p0.y + p1.y) / 2, \`\${fmtM(w)} × \${fmtM(h)} м\`, '#0369a1');
      }

      // Wall drawing preview
      if (state.tool === 'wall' && state.wallStart && state.hoverPt) {
        const a = worldToScreen(state.wallStart.x, state.wallStart.y);
        const b = worldToScreen(state.hoverPt.x, state.hoverPt.y);
        ctx.strokeStyle = '#229eed';
        ctx.lineWidth = 3;
        ctx.setLineDash([5, 3]);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        ctx.setLineDash([]);
        const len = Math.hypot(state.hoverPt.x - state.wallStart.x, state.hoverPt.y - state.wallStart.y);
        drawDimLabel(ctx, (a.x + b.x) / 2, (a.y + b.y) / 2 - 12, \`\${fmtM(len)} м\`, '#0369a1');
      }

      // Hover wall highlight for door / window / openWall
      if (['door', 'window', 'openWall'].includes(state.tool) && state.hoverWall) {
        const hw = state.hoverWall;
        const hp = worldToScreen(hw.x, hw.y);
        if (state.tool === 'openWall') {
          const sa = worldToScreen(hw.seg.a.x, hw.seg.a.y);
          const sb = worldToScreen(hw.seg.b.x, hw.seg.b.y);
          ctx.strokeStyle = '#f59e0b';
          ctx.lineWidth = 4;
          ctx.beginPath(); ctx.moveTo(sa.x, sa.y); ctx.lineTo(sb.x, sb.y); ctx.stroke();
        } else if (state.tool === 'window') {
          const ux = hw.dx / hw.len, uy = hw.dy / hw.len;
          const half = Math.min(7, hw.len * 0.4);
          const pa = worldToScreen(hw.x - ux * half, hw.y - uy * half);
          const pb = worldToScreen(hw.x + ux * half, hw.y + uy * half);
          ctx.strokeStyle = '#0ea5e9';
          ctx.lineWidth = 5;
          ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
        } else {
          ctx.fillStyle = '#229eed';
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(hp.x, hp.y, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
      }

      ctx.restore();
    }

    function syncPreview(refit = false) {
      if (!state.active || state.mode !== 'builder' || !state.previewOpen || !previewCanvas) return;
      if (!state.previewRenderer) {
        state.previewRenderer = new VogyNav.Renderer25D(previewCanvas, {
          onRoomSelect(room) {
            if (!room || !room.id || room.id === 'tmp-room') return;
            const idx = (state.draft.rooms || []).findIndex((r) => r.id === room.id);
            if (idx >= 0) {
              state.selection = { kind: 'room', idx };
              updateQuickBar();
              renderBuilder();
              syncPreview(false);
            }
          }
        });
        state._previewFitted = false;
      }
      state.previewRenderer.setActive(true);
      const flNum = Number.isInteger(state.draft.number) ? state.draft.number : 5;
      const rooms = (state.draft.rooms || []).map((rm, i) => ({
        ...deepClone(rm),
        id: rm.id || \`prev-\${i}\`,
        buildingId: '1',
        floor: flNum
      }));
      const zones = deepClone(state.draft.zones || []);
      const furniture = deepClone(state.draft.furniture || []);
      const corridors = deepClone(state.draft.corridors || []);

      if (state.drag?.kind === 'draw' && state.drag.current) {
        const x = Math.min(state.drag.start.x, state.drag.current.x);
        const y = Math.min(state.drag.start.y, state.drag.current.y);
        const w = Math.abs(state.drag.current.x - state.drag.start.x);
        const h = Math.abs(state.drag.current.y - state.drag.start.y);
        if (w >= 5 && h >= 5) {
          if (state.drag.tool === 'zone') zones.push({ id: 'tmp-zone', x, y, w, h });
          else if (state.drag.tool === 'sofa') furniture.push({ id: 'tmp-sofa', type: 'sofa', x, y, w, h, orient: w >= h ? 'h' : 'v', backSide: w >= h ? 'top' : 'left' });
          else if (state.drag.tool === 'corridor') corridors.push({ id: 'tmp-cor', x, y, w, h });
          else {
            const cat = CATEGORY_META[state.drag.tool] ? state.drag.tool : 'room';
            rooms.push({
              id: 'tmp-room',
              code: CATEGORY_META[cat]?.label?.slice(0, 3) || '...',
              name: CATEGORY_META[cat]?.label || 'Помещение',
              category: cat,
              x, y, w, h,
              buildingId: '1',
              floor: flNum
            });
          }
        }
      }

      const previewFloor = {
        number: flNum,
        label: flNum === 0 ? 'П' : String(flNum),
        title: state.draft.title || \`\${flNum} этаж\`,
        width: state.draft.width || 480,
        height: state.draft.height || 240,
        customPlan: true,
        customWindowsOnly: Boolean(state.draft.customWindowsOnly || state.draft.windows?.length),
        buildingShell: state.draft.buildingShell ? deepClone(state.draft.buildingShell) : null,
        corridors,
        zones,
        columns: deepClone(state.draft.columns || []),
        furniture,
        windows: deepClone(state.draft.windows || []),
        extraWalls: deepClone(state.draft.extraWalls || []),
        rooms
      };
      state.previewRenderer.setData({
        building: { id: '1', name: 'Корпус № 1' },
        floor: previewFloor,
        selectedRoomId: state.selection?.kind === 'room' ? state.draft.rooms[state.selection.idx]?.id : null
      });
      if (refit || !state._previewFitted) {
        state.previewRenderer.fitToFloor(true);
        state._previewFitted = true;
      }
    }

    function scheduleLivePreview() {
      const now = performance.now();
      if (now - state._lastPreviewTs < 50) return;
      state._lastPreviewTs = now;
      syncPreview(false);
    }

    function runConnCheck() {
      const res = checkConnectivity(state.draft, getCampusData());
      state.lastConn = res;
      state.unreachableIds = new Set(res.unreachableIds);
      if (connReport) {
        connReport.hidden = false;
        const ok = res.unreachableIds.length === 0 && res.roomCount > 0;
        const shaftTxt = res.shaftLinks.length
          ? res.shaftLinks.map((s) => \`\${esc(s.code || 'Лестн.')} (\${esc(s.shaftId)}): этажи \${esc(s.linkedFloors.join(', ') || 'нет связей')}\`).join('; ')
          : 'лестничные шахты не заданы';
        const passTxt = res.passageLinks?.length
          ? ' Переходы: ' + res.passageLinks.map((p) => \`\${esc(p.code || 'Перех.')} -> \${esc([p.toFloor ? p.toFloor + ' эт.' : '', p.target || ''].filter(Boolean).join(' '))}\`).join('; ') + '.'
          : '';
        const noDoorTxt = res.noDoorCount > 0 ? \` Без двери: \${res.noDoorCount}.\` : '';
        connReport.className = \`builder-conn-report \${ok ? 'is-ok' : 'is-warn'}\`;
        connReport.innerHTML = ok
          ? \`Все \${res.roomCount} пом. связаны через \${res.corridorCount} корид. Шахты: \${shaftTxt}.\${passTxt}\`
          : \`Недостижимых помещений: \${res.unreachableIds.length} из \${res.roomCount} (выделены красным).\${noDoorTxt} Коридоров: \${res.corridorCount}. Шахты: \${shaftTxt}.\${passTxt}\`;
      }
      renderBuilder();
    }

    function closeContextMenu() {
      if (ctxMenu) ctxMenu.hidden = true;
    }

    function openContextMenu(clientX, clientY, target) {
      if (!ctxMenu) return;
      state.selection = target;
      updateQuickBar();
      renderBuilder();

      const items = [];
      if (!target) {
        items.push({ act: 'insRoom', icon: 'room', label: 'Вставить кабинет здесь' });
        items.push({ act: 'insColumn', icon: 'column', label: 'Вставить колонну' });
        items.push({ act: 'insSofa', icon: 'sofa', label: 'Вставить диван' });
        items.push({ act: 'insAtm', icon: 'atm', label: 'Вставить банкомат' });
      } else if (target.kind === 'door') {
        if (target.owner === 'room') {
          items.push({ act: 'gotoRoom', icon: 'room', label: 'Выбрать кабинет' });
        }
        items.push({ act: 'del', icon: 'trash', label: 'Удалить дверь', danger: true });
      } else if (target.kind === 'window') {
        items.push({ act: 'edit', icon: 'edit', label: 'Редактировать' });
        items.push({ act: 'del', icon: 'trash', label: 'Удалить окно', danger: true });
      } else if (target.kind === 'wall') {
        items.push({ act: 'addDoorWall', icon: 'door', label: 'Добавить дверь' });
        items.push({ act: 'del', icon: 'trash', label: 'Удалить стену', danger: true });
      } else if (target.kind === 'room') {
        items.push({ act: 'edit', icon: 'edit', label: 'Редактировать' });
        items.push({ act: 'addDoor', icon: 'door', label: 'Добавить дверь' });
        items.push({ act: 'dup', icon: 'copy', label: 'Дублировать' });
        items.push({ act: 'del', icon: 'trash', label: 'Удалить', danger: true });
      } else {
        items.push({ act: 'edit', icon: 'edit', label: 'Редактировать' });
        items.push({ act: 'dup', icon: 'copy', label: 'Дублировать' });
        items.push({ act: 'del', icon: 'trash', label: 'Удалить', danger: true });
      }

      ctxMenu.innerHTML = items.map((it) => \`
        <button type="button" data-ctx-act="\${it.act}" class="\${it.danger ? 'is-danger' : ''}">
          \${VogyNav.Icons.svg(it.icon, 14)}<span>\${esc(it.label)}</span>
        </button>
      \`).join('');
      ctxMenu.hidden = false;
      ctxMenu.style.left = '0px';
      ctxMenu.style.top = '0px';
      const mw = ctxMenu.offsetWidth || 180;
      const mh = ctxMenu.offsetHeight || 140;
      const x = Math.min(window.innerWidth - mw - 8, Math.max(8, clientX));
      const y = Math.min(window.innerHeight - mh - 8, Math.max(8, clientY));
      ctxMenu.style.left = \`\${x}px\`;
      ctxMenu.style.top = \`\${y}px\`;

      const rect = builderCanvas.getBoundingClientRect();
      const worldClick = screenToWorld(clientX - rect.left, clientY - rect.top);
      ctxMenu.querySelectorAll('[data-ctx-act]').forEach((btn) => {
        btn.addEventListener('click', () => {
          closeContextMenu();
          runContextAction(btn.dataset.ctxAct, target, worldClick);
        });
      });
    }

    function runContextAction(act, target, worldClick) {
      if (act === 'insRoom' || act === 'insColumn' || act === 'insSofa' || act === 'insAtm') {
        const sp = worldClick ? snapPoint(worldClick.x, worldClick.y) : { x: state.cam.x, y: state.cam.y };
        pushHistory();
        if (act === 'insRoom') {
          const nextCode = \`К-\${state.draft.rooms.length + 1}\`;
          state.draft.rooms.push({
            id: uid('room'), code: nextCode, name: \`Помещение \${nextCode}\`, category: 'room',
            x: sp.x - 30, y: sp.y - 20, w: 60, h: 40, door: { x: sp.x, y: sp.y + 20 }
          });
          state.selection = { kind: 'room', idx: state.draft.rooms.length - 1 };
        } else if (act === 'insColumn') {
          state.draft.columns.push({ id: uid('col'), x: sp.x, y: sp.y });
          state.selection = { kind: 'column', idx: state.draft.columns.length - 1 };
        } else if (act === 'insSofa') {
          state.draft.furniture.push({ id: uid('sofa'), type: 'sofa', x: sp.x - 15, y: sp.y - 5, w: 30, h: 10, orient: 'h', backSide: 'top' });
          state.selection = { kind: 'sofa', idx: state.draft.furniture.length - 1 };
        } else {
          state.draft.rooms.push({
            id: uid('atm'), code: 'Б', name: 'Банкомат', category: 'security', atmKiosk: true,
            x: sp.x - 6, y: sp.y - 5, w: 12, h: 10, door: { x: sp.x, y: sp.y + 5 }
          });
          state.selection = { kind: 'room', idx: state.draft.rooms.length - 1 };
        }
        syncDraftCorridors(); updateQuickBar(); updateStats(); renderBuilder(); syncPreview();
        return;
      }

      if (!target) return;
      if (act === 'edit') { openEditModal(target); return; }
      if (act === 'gotoRoom' && target.kind === 'door' && target.owner === 'room') {
        state.selection = { kind: 'room', idx: target.roomIdx };
        updateQuickBar(); renderBuilder(); syncPreview(false);
        return;
      }
      if (act === 'addDoor' && target.kind === 'room') {
        setTool('door');
        notify('Нажмите на стену кабинета, чтобы поставить дверь.');
        return;
      }
      if (act === 'addDoorWall' && target.kind === 'wall') {
        setTool('door');
        notify('Нажмите на перегородку, чтобы поставить дверь.');
        return;
      }
      if (act === 'dup') {
        pushHistory();
        const off = 15;
        if (target.kind === 'room') {
          const cp = deepClone(state.draft.rooms[target.idx]);
          cp.id = uid('room');
          cp.x += off; cp.y += off;
          if (cp.door) { cp.door.x += off; cp.door.y += off; }
          if (Array.isArray(cp.extraDoors)) cp.extraDoors = cp.extraDoors.map((d) => ({ x: d.x + off, y: d.y + off }));
          cp.poly = undefined;
          state.draft.rooms.push(cp);
          state.selection = { kind: 'room', idx: state.draft.rooms.length - 1 };
        } else if (target.kind === 'zone') {
          const cp = deepClone(state.draft.zones[target.idx]);
          cp.id = uid('zone'); cp.x += off; cp.y += off;
          state.draft.zones.push(cp);
          state.selection = { kind: 'zone', idx: state.draft.zones.length - 1 };
        } else if (target.kind === 'corridor') {
          const cp = deepClone(state.draft.manualCorridors[target.idx]);
          cp.id = uid('cor'); cp.x += off; cp.y += off;
          state.draft.manualCorridors.push(cp);
          state.selection = { kind: 'corridor', idx: state.draft.manualCorridors.length - 1 };
        } else if (target.kind === 'column') {
          const cp = deepClone(state.draft.columns[target.idx]);
          cp.id = uid('col'); cp.x += off; cp.y += off;
          state.draft.columns.push(cp);
          state.selection = { kind: 'column', idx: state.draft.columns.length - 1 };
        } else if (target.kind === 'sofa') {
          const cp = deepClone(state.draft.furniture[target.idx]);
          cp.id = uid('sofa'); cp.x += off; cp.y += off;
          state.draft.furniture.push(cp);
          state.selection = { kind: 'sofa', idx: state.draft.furniture.length - 1 };
        }
        syncDraftCorridors(); updateQuickBar(); updateStats(); renderBuilder(); syncPreview();
        return;
      }
      if (act === 'del') {
        deleteSelection(target);
      }
    }

    function deleteSelection(target = state.selection) {
      if (!target) return;
      pushHistory();
      if (target.kind === 'door') {
        if (target.owner === 'room') {
          const rm = state.draft.rooms[target.roomIdx];
          if (rm) {
            if (target.doorType === 'extra' && Array.isArray(rm.extraDoors)) {
              rm.extraDoors.splice(target.doorIdx, 1);
            } else if (target.doorType === 'main') {
              if (Array.isArray(rm.extraDoors) && rm.extraDoors.length > 0) {
                rm.door = rm.extraDoors.shift();
                delete rm.noDoor;
              } else {
                rm.door = null;
                rm.noDoor = true;
              }
            }
          }
        } else if (target.owner === 'wall') {
          const ew = state.draft.extraWalls[target.wallIdx];
          if (ew) delete ew.door;
        }
      } else if (target.kind === 'room') state.draft.rooms.splice(target.idx, 1);
      else if (target.kind === 'zone') state.draft.zones.splice(target.idx, 1);
      else if (target.kind === 'corridor') state.draft.manualCorridors.splice(target.idx, 1);
      else if (target.kind === 'column') state.draft.columns.splice(target.idx, 1);
      else if (target.kind === 'sofa') state.draft.furniture.splice(target.idx, 1);
      else if (target.kind === 'window') state.draft.windows.splice(target.idx, 1);
      else if (target.kind === 'wall') state.draft.extraWalls.splice(target.idx, 1);
      state.selection = null;
      syncDraftCorridors(); updateQuickBar(); updateStats(); renderBuilder(); syncPreview(false);
    }

    function closeEditModal() {
      if (editModal) editModal.hidden = true;
      state.editingTarget = null;
      state.editDraftPhoto = undefined;
    }

    function openEditModal(target) {
      if (!editModal || !editModalBody || !target) return;
      state.editingTarget = target;

      if (target.kind === 'room') {
        const rm = state.draft.rooms[target.idx];
        if (!rm) return;
        state.editDraftPhoto = rm.photo || '';
        editModalTitle.textContent = \`Редактировать помещение «\${rm.code || ''}»\`;
        const open = new Set(rm.openEdges || []);
        const cats = Object.entries(CATEGORY_META).map(([k, v]) => \`<option value="\${k}" \${rm.category === k ? 'selected' : ''}>\${esc(v.label)}</option>\`).join('');
        const illustHtml = [
          \`<button type="button" class="illust-tile \${!state.editDraftPhoto ? 'is-selected' : ''}" data-illust-key=""><span class="illust-auto">Авто</span></button>\`,
          ...POI_ILLUSTRATIONS.map((it) => \`
            <button type="button" class="illust-tile \${state.editDraftPhoto === it.key ? 'is-selected' : ''}" data-illust-key="\${esc(it.key)}" title="\${esc(it.label)}">
              <img src="\${it.src}" alt="\${esc(it.label)}" loading="lazy" />
              <span>\${esc(it.label)}</span>
            </button>
          \`)
        ].join('');

        const customImgNote = state.editDraftPhoto && state.editDraftPhoto.startsWith('data:image/')
          ? \`<div class="illust-custom-preview"><img src="\${state.editDraftPhoto}" alt="Своё фото" /><button type="button" id="edClearPhotoBtn" class="btn-secondary" style="padding:5px 10px;font-size:12px;">Сбросить</button></div>\`
          : '';

        const currentFlNum = Number(floorNumInput?.value ?? state.draft.number);
        const allCampusFloors = (getCampusData()?.buildings?.[0]?.floors || [])
          .filter((f) => f.number !== currentFlNum)
          .sort((a, z) => a.number - z.number);
        const shaftPresetVal = !rm.shaftId ? '' : (rm.shaftId === 'ol' || rm.shaftId === 'vl' ? rm.shaftId : 'custom');
        const customShaftVal = shaftPresetVal === 'custom' ? rm.shaftId : '';
        const preCheckedFloors = new Set(
          Array.isArray(rm.connectFloors)
            ? rm.connectFloors
            : (rm.shaftId
                ? allCampusFloors.filter((f) => (f.rooms || []).some((o) => o.shaftId === rm.shaftId)).map((f) => f.number)
                : [])
        );
        const floorCheckboxesHtml = allCampusFloors.length
          ? allCampusFloors.map((f) => {
              const lbl = f.number === 0 ? 'П' : String(f.number);
              return \`<label class="ed-floor-chip"><input type="checkbox" data-connect-floor="\${f.number}" \${preCheckedFloors.has(f.number) ? 'checked' : ''} /><span>\${esc(lbl)} эт.</span></label>\`;
            }).join('')
          : '<span class="ed-note">Других этажей пока нет.</span>';
        const passageFloorOpts = [
          \`<option value="" \${!Number.isInteger(rm.passageToFloor) ? 'selected' : ''}>Не указан (внешний корпус / улица)</option>\`,
          ...allCampusFloors.map((f) => \`<option value="\${f.number}" \${rm.passageToFloor === f.number ? 'selected' : ''}>\${esc(f.label || f.number)} — \${esc(f.title || \`\${f.number} этаж\`)}</option>\`)
        ].join('');

        editModalBody.innerHTML = \`
          <div class="form-row">
            <label class="form-field">Номер / Код<input type="text" id="edMCode" value="\${esc(rm.code || '')}" /></label>
            <label class="form-field">Тип помещения<select id="edMCat">\${cats}</select></label>
          </div>
          <div class="form-row">
            <label class="form-field">Название<input type="text" id="edMName" value="\${esc(rm.name || '')}" /></label>
            <label class="form-field">Короткая подпись<input type="text" id="edMShort" value="\${esc(rm.shortLabel || '')}" placeholder="на схеме" /></label>
          </div>
          <div class="form-row form-row-4">
            <label class="form-field">X (м)<input type="number" step="0.1" id="edMX" value="\${fmtM(rm.x)}" /></label>
            <label class="form-field">Y (м)<input type="number" step="0.1" id="edMY" value="\${fmtM(rm.y)}" /></label>
            <label class="form-field">Ш (м)<input type="number" step="0.1" min="0.5" id="edMW" value="\${fmtM(rm.w)}" /></label>
            <label class="form-field">Гл (м)<input type="number" step="0.1" min="0.5" id="edMH" value="\${fmtM(rm.h)}" /></label>
          </div>
          <label class="form-field">Ориентир рядом<input type="text" id="edMLandmark" value="\${esc(rm.landmark || '')}" placeholder="Например: у главной лестницы слева" /></label>
          <label class="form-field">Синонимы для поиска (через запятую)<input type="text" id="edMAliases" value="\${esc((rm.aliases || []).join(', '))}" placeholder="деканат, справки, 204" /></label>
          <div id="edStairsGroup" class="ed-sub-box" \${rm.category === 'stairs' ? '' : 'hidden'}>
            <span class="ed-sub-title">Настройки лестницы (откуда и куда ведёт)</span>
            <div class="form-row">
              <label class="form-field">Шахта лестницы
                <select id="edMShaft">
                  <option value="ol" \${shaftPresetVal === 'ol' ? 'selected' : ''}>ol (Основная)</option>
                  <option value="vl" \${shaftPresetVal === 'vl' ? 'selected' : ''}>vl (Вторая)</option>
                  <option value="custom" \${shaftPresetVal === 'custom' ? 'selected' : ''}>Своя шахта...</option>
                  <option value="" \${shaftPresetVal === '' ? 'selected' : ''}>Нет связки</option>
                </select>
              </label>
              <label class="form-field">Тип 3D модели
                <select id="edMLayout">
                  <option value="vl" \${(rm.stairLayout || 'vl') === 'vl' ? 'selected' : ''}>Стандартная (vl)</option>
                  <option value="ol-f1" \${rm.stairLayout === 'ol-f1' ? 'selected' : ''}>Основная 1 эт. (ol-f1)</option>
                  <option value="ol-upper" \${rm.stairLayout === 'ol-upper' ? 'selected' : ''}>Основная эт. (ol-upper)</option>
                  <option value="ol-top" \${rm.stairLayout === 'ol-top' ? 'selected' : ''}>Верхняя (ol-top)</option>
                </select>
              </label>
            </div>
            <label id="edMCustomShaftWrap" class="form-field" \${shaftPresetVal === 'custom' ? '' : 'hidden'}>Код своей шахты<input type="text" id="edMCustomShaft" value="\${esc(customShaftVal)}" placeholder="Например: Л3" /></label>
            <div class="form-field">Соединяет этажи (двусторонняя связь)
              <div class="ed-floor-checks" id="edMConnectFloors">\${floorCheckboxesHtml}</div>
              <span class="ed-note">Отметьте этажи, откуда можно прийти и куда ведёт эта лестница.</span>
            </div>
          </div>
          <div id="edPassageGroup" class="ed-sub-box" \${rm.category === 'passage' ? '' : 'hidden'}>
            <span class="ed-sub-title">Настройки перехода (куда ведёт)</span>
            <div class="form-row">
              <label class="form-field">Этаж назначения
                <select id="edMPassageFloor">\${passageFloorOpts}</select>
              </label>
              <label class="form-field">Куда ведёт (подпись)
                <input type="text" id="edMPassageTarget" value="\${esc(rm.passageTarget || '')}" placeholder="Например: Корпус № 2" />
              </label>
            </div>
          </div>
          <div class="editor-checks-row">
            <label><input type="checkbox" id="edMExt" \${rm.exterior ? 'checked' : ''} /> Улица / площадка</label>
            <label><input type="checkbox" id="edMNoWalls" \${rm.noWalls ? 'checked' : ''} /> Без стен</label>
            <label><input type="checkbox" id="edMGlass" \${rm.glassBooth ? 'checked' : ''} /> Стеклянная будка</label>
            <label><input type="checkbox" id="edMAtm" \${rm.atmKiosk ? 'checked' : ''} /> Банкомат</label>
          </div>
          <div class="form-row">
            <label class="form-field">Турникетов (0–8)<input type="number" min="0" max="8" id="edMTurn" value="\${rm.turnstileCount || 0}" /></label>
            <div class="form-field">Открытые стороны
              <div class="editor-checks-row" style="margin-top:4px;">
                <label><input type="checkbox" data-open-edge="north" \${open.has('north') ? 'checked' : ''} />С</label>
                <label><input type="checkbox" data-open-edge="east" \${open.has('east') ? 'checked' : ''} />В</label>
                <label><input type="checkbox" data-open-edge="south" \${open.has('south') ? 'checked' : ''} />Ю</label>
                <label><input type="checkbox" data-open-edge="west" \${open.has('west') ? 'checked' : ''} />З</label>
              </div>
            </div>
          </div>
          <div class="ed-sub-box">
            <span class="ed-sub-title">Элементы на стенах кабинета</span>
            <div id="edSubElementsList" class="ed-sub-list"></div>
          </div>
          <div class="form-field">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <span>Иллюстрация карточки Воги</span>
              <label class="btn-secondary" style="padding:4px 10px;font-size:11.5px;cursor:pointer;">
                <span>Своё фото (сжатие)</span>
                <input type="file" id="edCustomPhotoInput" accept="image/png,image/jpeg,image/webp" hidden />
              </label>
            </div>
            \${customImgNote}
            <div class="illust-grid" id="edIllustGrid">\${illustHtml}</div>
          </div>
        \`;

        const renderSubElements = () => {
          const listEl = editModalBody.querySelector('#edSubElementsList');
          if (!listEl) return;
          const adj = findRoomAdjacentSubElements(rm);
          const rows = [];
          adj.doors.forEach((d, k) => {
            rows.push(\`<div class="ed-sub-item"><span>Дверь \${k + 1} (\${fmtM(d.pt.x)}, \${fmtM(d.pt.y)} м)</span><button type="button" class="is-danger-btn" data-sub-del-door="\${d.doorType}:\${d.doorIdx ?? -1}">Удалить</button></div>\`);
          });
          adj.windows.forEach((win, k) => {
            rows.push(\`<div class="ed-sub-item"><span>Окно \${k + 1} (\${fmtM(win.len)} м)</span><button type="button" class="is-danger-btn" data-sub-del-win="\${win.idx}">Удалить</button></div>\`);
          });
          adj.walls.forEach((wl, k) => {
            rows.push(\`<div class="ed-sub-item"><span>Перегородка \${k + 1} (\${fmtM(wl.len)} м)</span><button type="button" class="is-danger-btn" data-sub-del-wall="\${wl.idx}">Удалить</button></div>\`);
          });
          listEl.innerHTML = rows.length ? rows.join('') : '<span class="ed-note">На стенах нет дверей, окон или перегородок.</span>';
          listEl.querySelectorAll('[data-sub-del-door]').forEach((btn) => {
            btn.addEventListener('click', () => {
              const [dType, dIdxStr] = btn.dataset.subDelDoor.split(':');
              pushHistory();
              if (dType === 'extra') rm.extraDoors.splice(Number(dIdxStr), 1);
              else if (Array.isArray(rm.extraDoors) && rm.extraDoors.length > 0) {
                rm.door = rm.extraDoors.shift();
                delete rm.noDoor;
              } else {
                rm.door = null;
                rm.noDoor = true;
              }
              renderSubElements(); updateStats(); renderBuilder(); syncPreview(false);
            });
          });
          listEl.querySelectorAll('[data-sub-del-win]').forEach((btn) => {
            btn.addEventListener('click', () => {
              pushHistory();
              state.draft.windows.splice(Number(btn.dataset.subDelWin), 1);
              renderSubElements(); updateStats(); renderBuilder(); syncPreview(false);
            });
          });
          listEl.querySelectorAll('[data-sub-del-wall]').forEach((btn) => {
            btn.addEventListener('click', () => {
              pushHistory();
              state.draft.extraWalls.splice(Number(btn.dataset.subDelWall), 1);
              renderSubElements(); updateStats(); renderBuilder(); syncPreview(false);
            });
          });
        };
        renderSubElements();

        editModalBody.querySelector('#edMCat').addEventListener('change', (e) => {
          editModalBody.querySelector('#edStairsGroup').hidden = e.target.value !== 'stairs';
          editModalBody.querySelector('#edPassageGroup').hidden = e.target.value !== 'passage';
        });
        editModalBody.querySelector('#edMShaft').addEventListener('change', (e) => {
          editModalBody.querySelector('#edMCustomShaftWrap').hidden = e.target.value !== 'custom';
        });
        editModalBody.querySelectorAll('[data-illust-key]').forEach((tile) => {
          tile.addEventListener('click', () => {
            state.editDraftPhoto = tile.dataset.illustKey;
            editModalBody.querySelectorAll('.illust-tile').forEach((t) => t.classList.remove('is-selected'));
            tile.classList.add('is-selected');
          });
        });
        editModalBody.querySelector('#edClearPhotoBtn')?.addEventListener('click', () => {
          state.editDraftPhoto = '';
          editModalBody.querySelector('.illust-custom-preview')?.remove();
          editModalBody.querySelector('[data-illust-key=""]')?.classList.add('is-selected');
        });
        editModalBody.querySelector('#edCustomPhotoInput')?.addEventListener('change', async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          try {
            state.editDraftPhoto = await compressImageFile(f);
            editModalBody.querySelectorAll('.illust-tile').forEach((t) => t.classList.remove('is-selected'));
            notify('Фото сжато и выбрано для карточки.');
          } catch (err) {
            alert(err.message || 'Не удалось загрузить фото');
          }
        });
      } else if (target.kind === 'sofa') {
        const item = state.draft.furniture[target.idx];
        editModalTitle.textContent = 'Редактировать диван';
        editModalBody.innerHTML = \`
          <div class="form-row form-row-4">
            <label class="form-field">X (м)<input type="number" step="0.1" id="edMX" value="\${fmtM(item.x)}" /></label>
            <label class="form-field">Y (м)<input type="number" step="0.1" id="edMY" value="\${fmtM(item.y)}" /></label>
            <label class="form-field">Ш (м)<input type="number" step="0.1" min="0.5" id="edMW" value="\${fmtM(item.w)}" /></label>
            <label class="form-field">Гл (м)<input type="number" step="0.1" min="0.5" id="edMH" value="\${fmtM(item.h)}" /></label>
          </div>
          <label class="form-field">Спинка дивана
            <select id="edMBackSide">
              <option value="top" \${(item.backSide || 'top') === 'top' ? 'selected' : ''}>Сверху (север)</option>
              <option value="bottom" \${item.backSide === 'bottom' ? 'selected' : ''}>Снизу (юг)</option>
              <option value="left" \${item.backSide === 'left' ? 'selected' : ''}>Слева (запад)</option>
              <option value="right" \${item.backSide === 'right' ? 'selected' : ''}>Справа (восток)</option>
            </select>
          </label>
        \`;
      } else if (target.kind === 'zone' || target.kind === 'corridor') {
        const item = target.kind === 'zone' ? state.draft.zones[target.idx] : state.draft.manualCorridors[target.idx];
        editModalTitle.textContent = target.kind === 'zone' ? 'Редактировать недоступную зону' : 'Редактировать ручной коридор';
        editModalBody.innerHTML = \`
          <div class="form-row form-row-4">
            <label class="form-field">X (м)<input type="number" step="0.1" id="edMX" value="\${fmtM(item.x)}" /></label>
            <label class="form-field">Y (м)<input type="number" step="0.1" id="edMY" value="\${fmtM(item.y)}" /></label>
            <label class="form-field">Ш (м)<input type="number" step="0.1" min="0.5" id="edMW" value="\${fmtM(item.w)}" /></label>
            <label class="form-field">Гл (м)<input type="number" step="0.1" min="0.5" id="edMH" value="\${fmtM(item.h)}" /></label>
          </div>
        \`;
      } else if (target.kind === 'column') {
        const c = state.draft.columns[target.idx];
        editModalTitle.textContent = 'Редактировать колонну';
        editModalBody.innerHTML = \`
          <div class="form-row">
            <label class="form-field">X (м)<input type="number" step="0.1" id="edMX" value="\${fmtM(c.x)}" /></label>
            <label class="form-field">Y (м)<input type="number" step="0.1" id="edMY" value="\${fmtM(c.y)}" /></label>
          </div>
        \`;
      } else if (target.kind === 'window') {
        const w = state.draft.windows[target.idx];
        const lenU = w ? Math.hypot(w.x2 - w.x1, w.y2 - w.y1) : 14;
        editModalTitle.textContent = 'Редактировать окно';
        editModalBody.innerHTML = \`
          <label class="form-field">Длина окна (м)<input type="number" step="0.1" min="0.4" max="10" id="edMWinLen" value="\${fmtM(lenU)}" /></label>
          <p class="section-sub">Окно можно двигать по стене или менять длину за крайние маркеры прямо на схеме.</p>
        \`;
      } else {
        editModalTitle.textContent = 'Перегородка';
        editModalBody.innerHTML = '<p class="section-sub">Перегородку можно двигать за тело или крайние маркеры, либо удалить кнопкой ниже.</p>';
      }

      editModal.hidden = false;
    }

    function saveEditModal() {
      const target = state.editingTarget;
      if (!target) return;
      pushHistory();
      if (target.kind === 'room') {
        const rm = state.draft.rooms[target.idx];
        if (rm) {
          rm.code = editModalBody.querySelector('#edMCode').value.trim() || rm.code;
          rm.name = editModalBody.querySelector('#edMName').value.trim() || rm.name;
          rm.shortLabel = editModalBody.querySelector('#edMShort').value.trim() || undefined;
          rm.category = editModalBody.querySelector('#edMCat').value;
          const nx = Math.round(Number(editModalBody.querySelector('#edMX').value) * UNITS_PER_METER);
          const ny = Math.round(Number(editModalBody.querySelector('#edMY').value) * UNITS_PER_METER);
          const nw = Math.max(5, Math.round(Number(editModalBody.querySelector('#edMW').value) * UNITS_PER_METER));
          const nh = Math.max(5, Math.round(Number(editModalBody.querySelector('#edMH').value) * UNITS_PER_METER));
          if (nx !== rm.x || ny !== rm.y || nw !== rm.w || nh !== rm.h) {
            const dx = nx - rm.x, dy = ny - rm.y;
            rm.x = nx; rm.y = ny; rm.w = nw; rm.h = nh;
            rm.poly = undefined;
            if (rm.door) { rm.door.x += dx; rm.door.y += dy; }
          }
          rm.landmark = editModalBody.querySelector('#edMLandmark').value.trim() || undefined;
          const aliasRaw = editModalBody.querySelector('#edMAliases').value.trim();
          rm.aliases = aliasRaw ? aliasRaw.split(',').map((s) => s.trim()).filter(Boolean) : undefined;
          if (rm.category === 'stairs') {
            const shChoice = editModalBody.querySelector('#edMShaft').value;
            const customSh = editModalBody.querySelector('#edMCustomShaft')?.value.trim();
            rm.shaftId = shChoice === 'custom' ? (customSh || 'custom-stair') : (shChoice || undefined);
            rm.stairLayout = editModalBody.querySelector('#edMLayout').value || 'vl';
            rm.connectFloors = [...editModalBody.querySelectorAll('[data-connect-floor]:checked')].map((el) => Number(el.dataset.connectFloor)).filter(Number.isInteger).sort((a, z) => a - z);
            delete rm.passageToFloor;
            delete rm.passageTarget;
          } else if (rm.category === 'passage') {
            const pFlRaw = editModalBody.querySelector('#edMPassageFloor')?.value;
            rm.passageToFloor = pFlRaw !== '' && pFlRaw !== undefined ? Number(pFlRaw) : undefined;
            rm.passageTarget = editModalBody.querySelector('#edMPassageTarget')?.value.trim() || undefined;
            delete rm.shaftId;
            delete rm.stairLayout;
            delete rm.connectFloors;
          } else {
            delete rm.shaftId;
            delete rm.stairLayout;
            delete rm.connectFloors;
            delete rm.passageToFloor;
            delete rm.passageTarget;
          }
          rm.exterior = editModalBody.querySelector('#edMExt').checked || undefined;
          rm.noWalls = editModalBody.querySelector('#edMNoWalls').checked || undefined;
          rm.glassBooth = editModalBody.querySelector('#edMGlass').checked || undefined;
          rm.atmKiosk = editModalBody.querySelector('#edMAtm').checked || undefined;
          const tc = Math.max(0, Math.min(8, Math.round(Number(editModalBody.querySelector('#edMTurn').value) || 0)));
          rm.turnstileCount = tc > 0 ? tc : undefined;
          const openEdges = [...editModalBody.querySelectorAll('[data-open-edge]:checked')].map((el) => el.dataset.openEdge);
          rm.openEdges = openEdges.length ? openEdges : undefined;
          rm.photo = state.editDraftPhoto ? state.editDraftPhoto : undefined;
        }
      } else if (target.kind === 'sofa') {
        const item = state.draft.furniture[target.idx];
        if (item) {
          item.x = Math.round(Number(editModalBody.querySelector('#edMX').value) * UNITS_PER_METER);
          item.y = Math.round(Number(editModalBody.querySelector('#edMY').value) * UNITS_PER_METER);
          item.w = Math.max(5, Math.round(Number(editModalBody.querySelector('#edMW').value) * UNITS_PER_METER));
          item.h = Math.max(5, Math.round(Number(editModalBody.querySelector('#edMH').value) * UNITS_PER_METER));
          item.backSide = editModalBody.querySelector('#edMBackSide').value;
          item.orient = (item.backSide === 'left' || item.backSide === 'right') ? 'v' : 'h';
        }
      } else if (target.kind === 'zone' || target.kind === 'corridor') {
        const item = target.kind === 'zone' ? state.draft.zones[target.idx] : state.draft.manualCorridors[target.idx];
        if (item) {
          item.x = Math.round(Number(editModalBody.querySelector('#edMX').value) * UNITS_PER_METER);
          item.y = Math.round(Number(editModalBody.querySelector('#edMY').value) * UNITS_PER_METER);
          item.w = Math.max(5, Math.round(Number(editModalBody.querySelector('#edMW').value) * UNITS_PER_METER));
          item.h = Math.max(5, Math.round(Number(editModalBody.querySelector('#edMH').value) * UNITS_PER_METER));
        }
      } else if (target.kind === 'column') {
        const c = state.draft.columns[target.idx];
        if (c) {
          c.x = Math.round(Number(editModalBody.querySelector('#edMX').value) * UNITS_PER_METER);
          c.y = Math.round(Number(editModalBody.querySelector('#edMY').value) * UNITS_PER_METER);
        }
      } else if (target.kind === 'window') {
        const w = state.draft.windows[target.idx];
        const newLenU = Math.max(4, Math.min(100, (Number(editModalBody.querySelector('#edMWinLen')?.value) || 1.4) * UNITS_PER_METER));
        if (w) {
          const mx = (w.x1 + w.x2) / 2, my = (w.y1 + w.y2) / 2;
          const dx = w.x2 - w.x1, dy = w.y2 - w.y1;
          const oldLen = Math.hypot(dx, dy) || 1;
          const ux = dx / oldLen, uy = dy / oldLen;
          w.x1 = Math.round(mx - ux * newLenU / 2);
          w.y1 = Math.round(my - uy * newLenU / 2);
          w.x2 = Math.round(mx + ux * newLenU / 2);
          w.y2 = Math.round(my + uy * newLenU / 2);
        }
      }

      closeEditModal();
      syncDraftCorridors();
      updateQuickBar();
      updateStats();
      renderBuilder();
      syncPreview();
    }

    // ==================== BUILDER POINTER / TOUCH / KEYBOARD ====================
    function canvasCoords(e) {
      const rect = builderCanvas.getBoundingClientRect();
      return { sx: e.clientX - rect.left, sy: e.clientY - rect.top };
    }

    function clearLongPress() {
      if (state.longPressTimer) { clearTimeout(state.longPressTimer); state.longPressTimer = null; }
    }

    builderCanvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const { sx, sy } = canvasCoords(e);
      const wp = screenToWorld(sx, sy);
      const hit = hitTestObject(wp.x, wp.y);
      openContextMenu(e.clientX, e.clientY, hit);
    });

    builderCanvas.addEventListener('dblclick', (e) => {
      const { sx, sy } = canvasCoords(e);
      const wp = screenToWorld(sx, sy);
      const hit = hitTestObject(wp.x, wp.y);
      if (hit) {
        state.selection = hit;
        openEditModal(hit);
      }
    });

    builderCanvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const { sx, sy } = canvasCoords(e);
      const before = screenToWorld(sx, sy);
      state.cam.zoom = Math.max(0.35, Math.min(5, state.cam.zoom * Math.exp(-e.deltaY * 0.0014)));
      const after = screenToWorld(sx, sy);
      state.cam.x += before.x - after.x;
      state.cam.y += before.y - after.y;
      renderBuilder();
    }, { passive: false });

    builderCanvas.addEventListener('pointerdown', (e) => {
      closeContextMenu();
      if (e.button === 2) return;
      try { builderCanvas.setPointerCapture(e.pointerId); } catch (_) {}
      const { sx, sy } = canvasCoords(e);
      const wp = screenToWorld(sx, sy);

      if (e.pointerType === 'touch') {
        state.touchPointers.set(e.pointerId, { x: sx, y: sy });
        if (state.touchPointers.size === 2) {
          clearLongPress();
          const pts = [...state.touchPointers.values()];
          state.pinch = {
            dist: Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y),
            midX: (pts[0].x + pts[1].x) / 2,
            midY: (pts[0].y + pts[1].y) / 2
          };
          state.drag = null;
          return;
        }
        const hitForLP = hitTestObject(wp.x, wp.y);
        const cx = e.clientX, cy = e.clientY;
        clearLongPress();
        state.longPressTimer = setTimeout(() => {
          state.drag = null;
          openContextMenu(cx, cy, hitForLP);
        }, 450);
      }

      if (state.tool === 'pan' || e.button === 1 || state.spaceDown) {
        state.drag = { kind: 'pan', startSX: sx, startSY: sy, origX: state.cam.x, origY: state.cam.y };
        return;
      }

      if (['door', 'window', 'openWall'].includes(state.tool)) {
        const hw = nearestWallProjection(wp, getWallSegments(state.draft), 18);
        if (!hw) return;
        pushHistory();
        if (state.tool === 'door') {
          const rx = Math.round(hw.x), ry = Math.round(hw.y);
          if (hw.seg.kind === 'room' && hw.seg.roomIdx >= 0) {
            const rm = state.draft.rooms[hw.seg.roomIdx];
            if (!rm.door) rm.door = { x: rx, y: ry };
            else {
              rm.extraDoors = Array.isArray(rm.extraDoors) ? rm.extraDoors : [];
              rm.extraDoors.push({ x: rx, y: ry });
            }
            delete rm.noDoor;
          } else if (hw.seg.kind === 'wall' && hw.seg.wallIdx >= 0) {
            state.draft.extraWalls[hw.seg.wallIdx].door = { x: rx, y: ry };
          }
        } else if (state.tool === 'window') {
          const ux = hw.dx / hw.len, uy = hw.dy / hw.len;
          const half = Math.min(7, hw.len * 0.4);
          state.draft.windows.push({
            id: uid('win'),
            x1: Math.round(hw.x - ux * half),
            y1: Math.round(hw.y - uy * half),
            x2: Math.round(hw.x + ux * half),
            y2: Math.round(hw.y + uy * half)
          });
          state.draft.customWindowsOnly = true;
        } else if (state.tool === 'openWall' && hw.seg.kind === 'room' && hw.seg.side) {
          const rm = state.draft.rooms[hw.seg.roomIdx];
          rm.openEdges = Array.isArray(rm.openEdges) ? rm.openEdges : [];
          const i = rm.openEdges.indexOf(hw.seg.side);
          if (i >= 0) rm.openEdges.splice(i, 1);
          else rm.openEdges.push(hw.seg.side);
        }
        updateStats(); renderBuilder(); syncPreview();
        return;
      }

      if (state.tool === 'wall') {
        const sp = snapPoint(wp.x, wp.y);
        if (!state.wallStart) {
          state.wallStart = { x: sp.x, y: sp.y };
        } else if (Math.hypot(sp.x - state.wallStart.x, sp.y - state.wallStart.y) >= 4) {
          pushHistory();
          state.draft.extraWalls.push({ id: uid('wall'), a: state.wallStart, b: { x: sp.x, y: sp.y } });
          state.wallStart = null;
          updateStats(); syncPreview();
        }
        renderBuilder();
        scheduleLivePreview();
        return;
      }

      if (state.tool === 'column') {
        const sp = snapPoint(wp.x, wp.y);
        pushHistory();
        state.draft.columns.push({ id: uid('col'), x: sp.x, y: sp.y });
        state.selection = { kind: 'column', idx: state.draft.columns.length - 1 };
        updateQuickBar(); updateStats(); renderBuilder(); syncPreview();
        return;
      }

      if (state.tool === 'atm') {
        const sp = snapPoint(wp.x, wp.y);
        pushHistory();
        state.draft.rooms.push({
          id: uid('atm'), code: 'Б', name: 'Банкомат', category: 'security', atmKiosk: true,
          x: sp.x - 6, y: sp.y - 5, w: 12, h: 10, door: { x: sp.x, y: sp.y + 5 }
        });
        state.selection = { kind: 'room', idx: state.draft.rooms.length - 1 };
        syncDraftCorridors(); updateQuickBar(); updateStats(); renderBuilder(); syncPreview();
        return;
      }

      if (state.tool === 'turnstile') {
        const sp = snapPoint(wp.x, wp.y);
        pushHistory();
        state.draft.rooms.push({
          id: uid('turn'), code: 'Т', name: 'Турникеты', category: 'security', noWalls: true, turnstileCount: 4,
          x: sp.x - 30, y: sp.y - 12, w: 60, h: 24, door: { x: sp.x, y: sp.y + 12 }
        });
        state.selection = { kind: 'room', idx: state.draft.rooms.length - 1 };
        syncDraftCorridors(); updateQuickBar(); updateStats(); renderBuilder(); syncPreview();
        return;
      }

      if (state.tool === 'select') {
        const handle = hitTestHandle(sx, sy);
        if (handle) {
          if (handle === 'wa' || handle === 'wb') {
            state.drag = { kind: 'winEnd', end: handle, orig: deepClone(state.draft.windows[state.selection.idx]), pushed: false };
          } else if (handle === 'ea' || handle === 'eb') {
            state.drag = { kind: 'wallEnd', end: handle, orig: deepClone(state.draft.extraWalls[state.selection.idx]), pushed: false };
          } else {
            const r = getSelectionRect(state.selection);
            state.drag = { kind: 'resize', handle, orig: { x: r.x, y: r.y, w: r.w, h: r.h }, pushed: false };
          }
          return;
        }
        const hit = hitTestObject(wp.x, wp.y);
        state.selection = hit;
        updateQuickBar();
        if (hit && hit.kind === 'door') {
          state.drag = { kind: 'moveDoor', target: hit, startWP: wp, pushed: false };
        } else if (hit && hit.kind === 'window') {
          state.drag = { kind: 'moveWindow', target: hit, startWP: wp, orig: deepClone(state.draft.windows[hit.idx]), pushed: false };
        } else if (hit && hit.kind === 'wall') {
          state.drag = { kind: 'moveWall', target: hit, startWP: wp, orig: deepClone(state.draft.extraWalls[hit.idx]), pushed: false };
        } else if (hit && ['room', 'zone', 'corridor', 'sofa', 'column'].includes(hit.kind)) {
          const origItem = hit.kind === 'column'
            ? deepClone(state.draft.columns[hit.idx])
            : deepClone(getSelectionRect(hit));
          state.drag = { kind: 'move', target: hit, startWP: wp, orig: origItem, pushed: false };
        }
        renderBuilder();
        scheduleLivePreview();
        return;
      }

      // Draw tools (room categories, zone, corridor, sofa)
      const sp = snapPoint(wp.x, wp.y);
      state.drag = { kind: 'draw', tool: state.tool, start: { x: sp.x, y: sp.y }, current: { x: sp.x, y: sp.y } };
      state.snapGuides = sp.guides;
      renderBuilder();
    });

    builderCanvas.addEventListener('pointermove', (e) => {
      const { sx, sy } = canvasCoords(e);
      const wp = screenToWorld(sx, sy);
      state.hoverPt = snapPoint(wp.x, wp.y);

      if (e.pointerType === 'touch' && state.touchPointers.has(e.pointerId)) {
        state.touchPointers.set(e.pointerId, { x: sx, y: sy });
        if (state.pinch && state.touchPointers.size === 2) {
          const pts = [...state.touchPointers.values()];
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          const midX = (pts[0].x + pts[1].x) / 2;
          const midY = (pts[0].y + pts[1].y) / 2;
          const before = screenToWorld(state.pinch.midX, state.pinch.midY);
          if (state.pinch.dist > 8) {
            state.cam.zoom = Math.max(0.35, Math.min(5, state.cam.zoom * (dist / state.pinch.dist)));
          }
          const after = screenToWorld(midX, midY);
          state.cam.x += before.x - after.x;
          state.cam.y += before.y - after.y;
          state.pinch = { dist, midX, midY };
          renderBuilder();
          return;
        }
      }

      if (state.drag) {
        clearLongPress();
        if (state.drag.kind === 'pan') {
          state.cam.x = state.drag.origX - (sx - state.drag.startSX) / state.cam.zoom;
          state.cam.y = state.drag.origY - (sy - state.drag.startSY) / state.cam.zoom;
        } else if (state.drag.kind === 'draw') {
          const sp = snapPoint(wp.x, wp.y);
          state.drag.current = { x: sp.x, y: sp.y };
          state.snapGuides = sp.guides;
        } else if (state.drag.kind === 'move') {
          const dx = wp.x - state.drag.startWP.x;
          const dy = wp.y - state.drag.startWP.y;
          if (!state.drag.pushed && Math.hypot(dx, dy) > 2) {
            pushHistory();
            state.drag.pushed = true;
          }
          if (state.drag.pushed) {
            const t = state.drag.target;
            if (t.kind === 'column') {
              const sp = snapPoint(state.drag.orig.x + dx, state.drag.orig.y + dy, 'column', t.idx);
              state.draft.columns[t.idx].x = sp.x;
              state.draft.columns[t.idx].y = sp.y;
              state.snapGuides = sp.guides;
            } else {
              const r = getSelectionRect(t);
              const sp = snapPoint(state.drag.orig.x + dx, state.drag.orig.y + dy, t.kind, t.idx);
              const moveX = sp.x - r.x;
              const moveY = sp.y - r.y;
              r.x = sp.x; r.y = sp.y;
              if (t.kind === 'room') {
                if (Array.isArray(r.poly)) r.poly = r.poly.map((p) => ({ x: p.x + moveX, y: p.y + moveY }));
                if (r.door) { r.door.x += moveX; r.door.y += moveY; }
                if (Array.isArray(r.extraDoors)) r.extraDoors = r.extraDoors.map((d) => ({ x: d.x + moveX, y: d.y + moveY }));
              }
              state.snapGuides = sp.guides;
            }
            syncDraftCorridors();
          }
        } else if (state.drag.kind === 'moveDoor') {
          if (!state.drag.pushed && Math.hypot(wp.x - state.drag.startWP.x, wp.y - state.drag.startWP.y) > 2) {
            pushHistory();
            state.drag.pushed = true;
          }
          if (state.drag.pushed) {
            const t = state.drag.target;
            let ownerSegs = [];
            if (t.owner === 'room') {
              const rm = state.draft.rooms[t.roomIdx];
              if (rm) {
                const poly = roomPoly(rm);
                for (let i = 0; i < poly.length; i++) ownerSegs.push({ a: poly[i], b: poly[(i + 1) % poly.length], kind: 'room', roomIdx: t.roomIdx });
              }
            } else if (t.owner === 'wall') {
              const ew = state.draft.extraWalls[t.wallIdx];
              if (ew?.a && ew?.b) ownerSegs.push({ a: ew.a, b: ew.b, kind: 'wall', wallIdx: t.wallIdx });
            }
            const proj = nearestWallProjection(wp, ownerSegs, 9999);
            if (proj) {
              const pt = getDoorPoint(t);
              if (pt) { pt.x = Math.round(proj.x); pt.y = Math.round(proj.y); }
            }
          }
        } else if (state.drag.kind === 'winEnd') {
          if (!state.drag.pushed) { pushHistory(); state.drag.pushed = true; }
          const w = state.draft.windows[state.selection.idx];
          const o = state.drag.orig;
          if (w && o) {
            const dx = o.x2 - o.x1, dy = o.y2 - o.y1;
            const len = Math.hypot(dx, dy) || 1;
            const ux = dx / len, uy = dy / len;
            if (state.drag.end === 'wa') {
              const distFromB = ((o.x2 - wp.x) * ux + (o.y2 - wp.y) * uy);
              const clamped = Math.max(6, Math.min(120, distFromB));
              w.x1 = Math.round(o.x2 - ux * clamped);
              w.y1 = Math.round(o.y2 - uy * clamped);
            } else {
              const distFromA = ((wp.x - o.x1) * ux + (wp.y - o.y1) * uy);
              const clamped = Math.max(6, Math.min(120, distFromA));
              w.x2 = Math.round(o.x1 + ux * clamped);
              w.y2 = Math.round(o.y1 + uy * clamped);
            }
          }
        } else if (state.drag.kind === 'moveWindow') {
          const dx = wp.x - state.drag.startWP.x;
          const dy = wp.y - state.drag.startWP.y;
          if (!state.drag.pushed && Math.hypot(dx, dy) > 2) { pushHistory(); state.drag.pushed = true; }
          if (state.drag.pushed) {
            const w = state.draft.windows[state.drag.target.idx];
            const o = state.drag.orig;
            if (w && o) {
              const len = Math.hypot(o.x2 - o.x1, o.y2 - o.y1) || 14;
              const omx = (o.x1 + o.x2) / 2 + dx;
              const omy = (o.y1 + o.y2) / 2 + dy;
              const proj = nearestWallProjection({ x: omx, y: omy }, getWallSegments(state.draft), 20);
              if (proj) {
                const ux = proj.dx / proj.len, uy = proj.dy / proj.len;
                const half = Math.min(len / 2, proj.len * 0.48);
                w.x1 = Math.round(proj.x - ux * half);
                w.y1 = Math.round(proj.y - uy * half);
                w.x2 = Math.round(proj.x + ux * half);
                w.y2 = Math.round(proj.y + uy * half);
              } else {
                const sp = snapPoint(omx, omy);
                const sdx = sp.x - (o.x1 + o.x2) / 2;
                const sdy = sp.y - (o.y1 + o.y2) / 2;
                w.x1 = Math.round(o.x1 + sdx); w.y1 = Math.round(o.y1 + sdy);
                w.x2 = Math.round(o.x2 + sdx); w.y2 = Math.round(o.y2 + sdy);
              }
            }
          }
        } else if (state.drag.kind === 'wallEnd') {
          if (!state.drag.pushed) { pushHistory(); state.drag.pushed = true; }
          const ew = state.draft.extraWalls[state.selection.idx];
          if (ew) {
            const sp = snapPoint(wp.x, wp.y);
            state.snapGuides = sp.guides;
            if (state.drag.end === 'ea') ew.a = { x: sp.x, y: sp.y };
            else ew.b = { x: sp.x, y: sp.y };
          }
        } else if (state.drag.kind === 'moveWall') {
          const dx = wp.x - state.drag.startWP.x;
          const dy = wp.y - state.drag.startWP.y;
          if (!state.drag.pushed && Math.hypot(dx, dy) > 2) { pushHistory(); state.drag.pushed = true; }
          if (state.drag.pushed) {
            const ew = state.draft.extraWalls[state.drag.target.idx];
            const o = state.drag.orig;
            if (ew && o) {
              const sp = snapPoint(o.a.x + dx, o.a.y + dy);
              const mdx = sp.x - o.a.x, mdy = sp.y - o.a.y;
              ew.a = { x: o.a.x + mdx, y: o.a.y + mdy };
              ew.b = { x: o.b.x + mdx, y: o.b.y + mdy };
              if (o.door) ew.door = { x: o.door.x + mdx, y: o.door.y + mdy };
              state.snapGuides = sp.guides;
            }
          }
        } else if (state.drag.kind === 'resize') {
          if (!state.drag.pushed) { pushHistory(); state.drag.pushed = true; }
          const r = getSelectionRect(state.selection);
          const o = state.drag.orig;
          const sp = snapPoint(wp.x, wp.y, state.selection.kind, state.selection.idx);
          state.snapGuides = sp.guides;
          const h = state.drag.handle;
          let x1 = o.x, y1 = o.y, x2 = o.x + o.w, y2 = o.y + o.h;
          if (h.includes('w')) x1 = Math.min(x2 - 5, sp.x);
          if (h.includes('e')) x2 = Math.max(x1 + 5, sp.x);
          if (h.includes('n')) y1 = Math.min(y2 - 5, sp.y);
          if (h.includes('s')) y2 = Math.max(y1 + 5, sp.y);
          r.x = x1; r.y = y1; r.w = x2 - x1; r.h = y2 - y1;
          if (state.selection.kind === 'room') {
            r.poly = undefined;
            if (r.door) {
              r.door.x = Math.max(r.x, Math.min(r.x + r.w, r.door.x));
              r.door.y = Math.max(r.y, Math.min(r.y + r.h, r.door.y));
            }
          }
          syncDraftCorridors();
        }
        renderBuilder();
        scheduleLivePreview();
        return;
      }

      if (['door', 'window', 'openWall'].includes(state.tool)) {
        state.hoverWall = nearestWallProjection(wp, getWallSegments(state.draft), 18);
        renderBuilder();
      } else if (state.tool === 'wall' && state.wallStart) {
        renderBuilder();
      } else if (state.tool === 'select') {
        const handle = hitTestHandle(sx, sy);
        if (handle) {
          const mapC = { nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize', n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize', wa: 'grab', wb: 'grab', ea: 'grab', eb: 'grab' };
          builderCanvas.style.cursor = mapC[handle];
        } else {
          builderCanvas.style.cursor = hitTestObject(wp.x, wp.y) ? 'move' : 'default';
        }
      } else {
        builderCanvas.style.cursor = state.tool === 'pan' ? 'grab' : 'crosshair';
      }
    });

    function finishPointer(e) {
      clearLongPress();
      state.touchPointers.delete(e.pointerId);
      if (state.touchPointers.size < 2) state.pinch = null;
      if (!state.drag) return;
      const d = state.drag;
      state.drag = null;
      state.snapGuides = [];

      if (d.kind === 'draw' && d.current) {
        const x = Math.min(d.start.x, d.current.x);
        const y = Math.min(d.start.y, d.current.y);
        const w = Math.abs(d.current.x - d.start.x);
        const h = Math.abs(d.current.y - d.start.y);
        if (w >= 5 && h >= 5) {
          pushHistory();
          if (d.tool === 'zone') {
            state.draft.zones.push({ id: uid('zone'), x, y, w, h });
            state.selection = { kind: 'zone', idx: state.draft.zones.length - 1 };
          } else if (d.tool === 'corridor') {
            state.draft.manualCorridors.push({ id: uid('cor'), x, y, w, h, auto: false });
            state.selection = { kind: 'corridor', idx: state.draft.manualCorridors.length - 1 };
          } else if (d.tool === 'sofa') {
            const backSide = w >= h ? 'top' : 'left';
            state.draft.furniture.push({ id: uid('sofa'), type: 'sofa', x, y, w, h, orient: w >= h ? 'h' : 'v', backSide });
            state.selection = { kind: 'sofa', idx: state.draft.furniture.length - 1 };
          } else {
            const cat = CATEGORY_META[d.tool] ? d.tool : 'room';
            const meta = CATEGORY_META[cat];
            const idxNum = state.draft.rooms.length + 1;
            const defaultCode = cat === 'stairs' ? 'ОЛ' : cat === 'restroom_f' ? 'Ж' : cat === 'restroom_m' ? 'М' : cat === 'dining' ? 'Ст' : cat === 'cloakroom' ? 'Г' : cat === 'security' ? 'В' : cat === 'entrance' ? 'Вх' : cat === 'passage' ? 'Пр' : \`К-\${idxNum}\`;
            const rm = {
              id: uid('room'),
              code: defaultCode,
              name: cat === 'room' ? \`Аудитория \${defaultCode}\` : meta.label,
              category: cat,
              x, y, w, h,
              door: ensureDefaultDoor({ x, y, w, h }, state.draft.height)
            };
            if (cat === 'stairs') {
              rm.shaftId = x < (state.draft.width || 500) / 2 ? 'ol' : 'vl';
              rm.stairLayout = 'vl';
            }
            state.draft.rooms.push(rm);
            state.selection = { kind: 'room', idx: state.draft.rooms.length - 1 };
          }
          syncDraftCorridors();
          updateQuickBar();
          updateStats();
          syncPreview();
        }
      } else if (['move', 'resize', 'moveDoor', 'moveWindow', 'winEnd', 'moveWall', 'wallEnd'].includes(d.kind) && d.pushed) {
        updateStats();
        syncPreview(false);
      }
      renderBuilder();
    }

    builderCanvas.addEventListener('pointerup', finishPointer);
    builderCanvas.addEventListener('pointercancel', finishPointer);

    window.addEventListener('keydown', (e) => {
      if (!state.active || state.mode !== 'builder') return;
      const inInput = e.target instanceof Element && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
      if (e.key === 'Escape') {
        if (editModal && !editModal.hidden) { closeEditModal(); return; }
        closeContextMenu();
        state.wallStart = null;
        setTool('select');
        return;
      }
      if (editModal && !editModal.hidden) return;
      if (inInput) return;
      if (e.code === 'Space') { state.spaceDown = true; builderCanvas.style.cursor = 'grab'; return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo(); else undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && state.selection) {
        e.preventDefault();
        deleteSelection();
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space') { state.spaceDown = false; }
    });

    document.addEventListener('pointerdown', (e) => {
      if (ctxMenu && !ctxMenu.hidden && !ctxMenu.contains(e.target)) closeContextMenu();
    });

    // ==================== SHELL & CONTROLS WIRING ====================
    studioModeBuilderBtn?.addEventListener('click', () => setStudioMode('builder'));
    studioModeBtiBtn?.addEventListener('click', () => setStudioMode('bti'));

    function setStudioMode(mode) {
      state.mode = mode;
      if (studioModeBuilderBtn) studioModeBuilderBtn.setAttribute('aria-pressed', String(mode === 'builder'));
      if (studioModeBtiBtn) studioModeBtiBtn.setAttribute('aria-pressed', String(mode === 'bti'));
      if (studioBuilderPane) studioBuilderPane.hidden = mode !== 'builder';
      if (studioBtiPane) studioBtiPane.hidden = mode !== 'bti';
      if (mode === 'builder') {
        requestAnimationFrame(() => {
          resizeBuilder();
          renderBuilder();
          if (state.previewOpen) syncPreview(false);
        });
      } else {
        state.previewRenderer?.setActive(false);
        renderBtiCanvas();
      }
    }

    shellShapeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = btn.dataset.shellShape;
        const def = SHELL_DEFAULTS[s] || SHELL_DEFAULTS.rect;
        if (shellWInput) shellWInput.value = String(def.w);
        if (shellDInput) shellDInput.value = String(def.h);
        if (shellWingWInput) shellWingWInput.value = String(def.wingW);
        if (shellWingDInput) shellWingDInput.value = String(def.wingH);
        shellShapeBtns.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
        if (shellWingFields) shellWingFields.hidden = s === 'rect' || s === 'corpus1';
        applyShellFromInputs(s);
      });
    });

    function applyShellFromInputs(explicitShape) {
      const pressedBtn = shellShapeBtns.find((b) => b.getAttribute('aria-pressed') === 'true');
      const shape = explicitShape || pressedBtn?.dataset.shellShape || 'rect';
      const geo = buildShellGeometry(shape, {
        w: Number(shellWInput?.value),
        h: Number(shellDInput?.value),
        wingW: Number(shellWingWInput?.value),
        wingH: Number(shellWingDInput?.value)
      });
      pushHistory();
      state.draft.width = geo.width;
      state.draft.height = geo.height;
      state.draft.buildingShell = geo.buildingShell;
      state.draft.autoCorridors = true;
      syncControlsFromDraft();
      fitView();
      syncPreview(true);
    }

    applyShellBtn?.addEventListener('click', () => applyShellFromInputs());

    newFloorBtn?.addEventListener('click', () => {
      loadDraftObject(createBlankDraft('rect', SHELL_DEFAULTS.rect), { forceFreeNumber: true });
      state.draft.title = \`\${state.draft.number} этаж (новый)\`;
      if (floorTitleInput) floorTitleInput.value = state.draft.title;
      setStudioMode('builder');
      notify('Создан пустой шаблон этажа.');
    });

    saveTemplateBtn?.addEventListener('click', () => {
      saveCurrentAsTemplate();
    });

    saveTemplateInlineBtn?.addEventListener('click', () => {
      saveCurrentAsTemplate(templateNameInput?.value.trim());
    });

    paletteButtons.forEach((btn) => {
      btn.addEventListener('click', () => setTool(btn.dataset.editorTool));
    });

    gridStepSelect?.addEventListener('change', (e) => {
      state.gridM = Number(e.target.value) || 0.5;
      renderBuilder();
    });
    snapToggleBtn?.addEventListener('click', (e) => {
      state.snap = !state.snap;
      e.currentTarget.setAttribute('aria-pressed', String(state.snap));
    });
    dimsToggleBtn?.addEventListener('click', (e) => {
      state.showDims = !state.showDims;
      e.currentTarget.setAttribute('aria-pressed', String(state.showDims));
      renderBuilder();
    });
    autoCorToggleBtn?.addEventListener('click', (e) => {
      pushHistory();
      state.draft.autoCorridors = state.draft.autoCorridors === false;
      e.currentTarget.setAttribute('aria-pressed', String(state.draft.autoCorridors));
      syncDraftCorridors();
      updateStats();
      renderBuilder();
      syncPreview();
    });

    undoBtn?.addEventListener('click', undo);
    redoBtn?.addEventListener('click', redo);
    zoomInBtn?.addEventListener('click', () => { state.cam.zoom = Math.min(5, state.cam.zoom * 1.2); renderBuilder(); });
    zoomOutBtn?.addEventListener('click', () => { state.cam.zoom = Math.max(0.35, state.cam.zoom / 1.2); renderBuilder(); });
    fitBtn?.addEventListener('click', fitView);
    checkConnBtn?.addEventListener('click', runConnCheck);

    previewToggleBtn?.addEventListener('click', (e) => {
      state.previewOpen = !state.previewOpen;
      e.currentTarget.setAttribute('aria-pressed', String(state.previewOpen));
      if (previewWrap) previewWrap.hidden = !state.previewOpen;
      if (builderSplit) builderSplit.classList.toggle('is-preview-hidden', !state.previewOpen);
      requestAnimationFrame(() => {
        resizeBuilder();
        if (state.previewOpen) {
          syncPreview(false);
          state.previewRenderer?.resize();
        } else {
          state.previewRenderer?.setActive(false);
        }
      });
    });
    preview2DBtn?.addEventListener('click', () => { state.previewMode = '2d'; state.previewRenderer?.setMode('2d'); });
    preview3DBtn?.addEventListener('click', () => { state.previewMode = '2.5d'; state.previewRenderer?.setMode('2.5d'); });
    previewResetBtn?.addEventListener('click', () => state.previewRenderer?.resetOrientation());

    underlayOpacityInput?.addEventListener('input', (e) => {
      state.underlayOpacity = Number(e.target.value) / 100;
      renderBuilder();
    });
    underlayClearBtn?.addEventListener('click', () => {
      state.underlayImg = null;
      if (underlayBar) underlayBar.hidden = true;
      renderBuilder();
    });

    editModalClose?.addEventListener('click', closeEditModal);
    editModalCancel?.addEventListener('click', closeEditModal);
    editModalSave?.addEventListener('click', saveEditModal);
    editModalDelete?.addEventListener('click', () => {
      const t = state.editingTarget;
      closeEditModal();
      deleteSelection(t);
    });

    builderFileInput?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const ext = file.name.split('.').pop().toLowerCase();
      try {
        const text = await file.text();
        let parsed;
        if (ext === 'svg') parsed = VogyNav.BlueprintParser.parseSVGBlueprint(text);
        else if (ext === 'dxf') parsed = VogyNav.BlueprintParser.parseDXFBlueprint(text);
        else parsed = VogyNav.BlueprintParser.parseJSONBlueprint(text);
        loadDraftObject(parsed);
        notify(\`Импортирован \${parsed.sourceFormat || ext.toUpperCase()}: \${parsed.rooms.length} помещений.\`);
      } catch (err) {
        alert(err.message || 'Не удалось загрузить файл');
      } finally {
        e.target.value = '';
      }
    });

    // ==================== PUBLISH & EXPORT ====================
    function buildPublishedFloor() {
      const flNum = Number(floorNumInput?.value);
      if (!Number.isInteger(flNum) || flNum < -1 || flNum > 15) {
        alert('Проверьте номер этажа (от -1 до 15).');
        return null;
      }
      if (builtInNumbers.has(flNum)) {
        alert('Встроенные этажи Корпуса № 1 (П, 1–4) защищены от перезаписи. Выберите другой номер (например, 5).');
        return null;
      }
      if (!state.draft.rooms.length) {
        alert('Сначала добавьте хотя бы одно помещение на схему.');
        return null;
      }
      syncDraftCorridors();
      const flTitle = floorTitleInput?.value.trim() || \`\${flNum} этаж\`;
      return {
        number: flNum,
        label: flNum === 0 ? 'П' : String(flNum),
        title: flTitle,
        width: state.draft.width || 480,
        height: state.draft.height || 240,
        customPlan: true,
        customWindowsOnly: Boolean(state.draft.customWindowsOnly || state.draft.windows?.length),
        autoCorridors: state.draft.autoCorridors !== false,
        buildingShell: state.draft.buildingShell ? deepClone(state.draft.buildingShell) : null,
        corridors: deepClone(state.draft.corridors || []),
        manualCorridors: deepClone(state.draft.manualCorridors || []),
        zones: deepClone(state.draft.zones || []),
        columns: deepClone(state.draft.columns || []),
        furniture: deepClone(state.draft.furniture || []),
        windows: deepClone(state.draft.windows || []),
        extraWalls: deepClone(state.draft.extraWalls || []),
        rooms: state.draft.rooms.map((rm, idx) => ({
          ...deepClone(rm),
          id: \`b2-f\${flNum}-c\${idx}-\${String(rm.code || idx).replace(/[^\\wа-яА-Я-]/g, '')}\`,
          buildingId: '1',
          floor: flNum,
          door: rm.noDoor ? null : ensureDefaultDoor(rm, state.draft.height)
        }))
      };
    }

    publishBtn?.addEventListener('click', () => {
      const floorObj = buildPublishedFloor();
      if (!floorObj) return;
      state.draft.number = floorObj.number;
      state.draft.title = floorObj.title;
      const serialized = JSON.stringify(floorObj);
      if (serialized.length > 3500000) {
        alert('Схема с фото слишком большая для локального хранилища (> 3.5 МБ). Уберите часть загруженных фото или используйте встроенные иллюстрации Воги.');
        return;
      }
      VogyNav.Storage.addCustomFloor({ buildingId: '1', floor: floorObj });
      const checkSaved = VogyNav.Storage.getCustomFloors().some((e) => e.floor.number === floorObj.number);
      if (!checkSaved) {
        alert('Не удалось сохранить этаж: память браузера переполнена. Удалите загруженные фото или лишние этажи.');
        return;
      }
      populateTemplateSelect();
      onPublish(floorObj);
    });

    function downloadText(filename, content) {
      const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      a.click();
      URL.revokeObjectURL(a.href);
    }

    exportJsonBtn?.addEventListener('click', () => {
      syncDraftCorridors();
      const payload = {
        ...deepClone(state.draft),
        number: Number(floorNumInput?.value) || state.draft.number,
        title: floorTitleInput?.value.trim() || state.draft.title
      };
      downloadText('vogy-floor.json', JSON.stringify(payload, null, 2));
    });

    exportGeoJsonBtn?.addEventListener('click', () => {
      syncDraftCorridors();
      downloadText('vogy-floor.geojson', VogyNav.BlueprintParser.exportAsGeoJSON(state.draft));
    });

    studioBackBtn?.addEventListener('click', () => onBack());
    resetFloorsBtn?.addEventListener('click', () => {
      const existing = VogyNav.Storage.getCustomFloors().filter((e) => !builtInNumbers.has(e.floor.number));
      if (!existing.length) { notify('Добавленных этажей нет.'); return; }
      if (!confirm('Удалить все добавленные этажи? Эталонные этажи П и 1–4 останутся нетронутыми.')) return;
      VogyNav.Storage.clearCustomFloors();
      populateTemplateSelect();
      onReset();
    });

    // ==================== BTI IMPORT TAB (preserved + bridge to builder) ====================
    function renderBtiCanvas() {
      if (!btiCanvas || !btiCtx) return;
      const dw = state.btiDraft.width || 1000;
      const dh = state.btiDraft.height || 260;
      if (btiCanvas.width !== dw || btiCanvas.height !== dh) {
        btiCanvas.width = dw;
        btiCanvas.height = dh;
      }
      const ctx = btiCtx;
      ctx.clearRect(0, 0, dw, dh);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, dw, dh);
      if (state.btiDraft.previewImage) {
        ctx.save(); ctx.globalAlpha = 0.55;
        ctx.drawImage(state.btiDraft.previewImage, 0, 0, dw, dh);
        ctx.restore();
      }
      ctx.fillStyle = 'rgba(34, 158, 237, 0.22)';
      for (const c of state.btiDraft.corridors || []) {
        if (Array.isArray(c.poly) && c.poly.length >= 3) {
          ctx.beginPath(); ctx.moveTo(c.poly[0].x, c.poly[0].y);
          for (let i = 1; i < c.poly.length; i++) ctx.lineTo(c.poly[i].x, c.poly[i].y);
          ctx.closePath(); ctx.fill();
        } else ctx.fillRect(c.x, c.y, c.w, c.h);
      }
      (state.btiDraft.rooms || []).forEach((rm, idx) => {
        const isSel = idx === state.btiSelectedIdx;
        ctx.fillStyle = (CATEGORY_META[rm.category] || CATEGORY_META.room).fill;
        ctx.strokeStyle = isSel ? '#dc2626' : '#1d4ed8';
        ctx.lineWidth = isSel ? 3 : 1.4;
        if (Array.isArray(rm.poly) && rm.poly.length >= 3) {
          ctx.beginPath(); ctx.moveTo(rm.poly[0].x, rm.poly[0].y);
          for (let i = 1; i < rm.poly.length; i++) ctx.lineTo(rm.poly[i].x, rm.poly[i].y);
          ctx.closePath(); ctx.fill(); ctx.stroke();
        } else {
          ctx.fillRect(rm.x, rm.y, rm.w, rm.h);
          ctx.strokeRect(rm.x, rm.y, rm.w, rm.h);
        }
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(rm.code || '', rm.labelPos ? rm.labelPos.x : rm.x + rm.w / 2, rm.labelPos ? rm.labelPos.y : rm.y + rm.h / 2);
      });
      if (state.btiDragStart && state.btiDragCurrent) {
        ctx.strokeStyle = '#229eed'; ctx.lineWidth = 2;
        ctx.strokeRect(
          Math.min(state.btiDragStart.x, state.btiDragCurrent.x),
          Math.min(state.btiDragStart.y, state.btiDragCurrent.y),
          Math.abs(state.btiDragCurrent.x - state.btiDragStart.x),
          Math.abs(state.btiDragCurrent.y - state.btiDragStart.y)
        );
      }
      const stats = $('studioStats');
      if (stats) {
        const rms = state.btiDraft.rooms || [];
        stats.innerHTML = \`<span class="stat-chip">Помещений: \${rms.filter((r) => r.category !== 'stairs').length}</span><span class="stat-chip">Лестниц: \${rms.filter((r) => r.category === 'stairs').length}</span><span class="stat-chip">Коридоров: \${(state.btiDraft.corridors || []).length}</span>\`;
      }
    }

    function renderBtiRoomEditor() {
      const host = $('studioRoomEditor');
      if (!host) return;
      const rm = state.btiDraft.rooms[state.btiSelectedIdx];
      if (!rm) {
        host.innerHTML = '<p class="section-sub">Нажмите на распознанное помещение на схеме, чтобы изменить код, тип или удалить его.</p>';
        return;
      }
      host.innerHTML = \`
        <div class="form-row">
          <label class="form-field">Номер / Код<input type="text" id="edRoomCode" value="\${esc(rm.code)}" /></label>
          <label class="form-field">Тип
            <select id="edRoomCat">
              \${Object.entries(CATEGORY_META).map(([k, v]) => \`<option value="\${k}" \${rm.category === k ? 'selected' : ''}>\${esc(v.label)}</option>\`).join('')}
            </select>
          </label>
        </div>
        <label class="form-field">Название объекта<input type="text" id="edRoomName" value="\${esc(rm.name)}" /></label>
        <button type="button" id="edDeleteRoomBtn" class="btn-secondary" style="color:var(--accent-red);">Удалить элемент</button>
      \`;
      host.querySelector('#edRoomCode').addEventListener('input', (e) => { rm.code = e.target.value; renderBtiCanvas(); });
      host.querySelector('#edRoomName').addEventListener('input', (e) => { rm.name = e.target.value; });
      host.querySelector('#edRoomCat').addEventListener('change', (e) => { rm.category = e.target.value; renderBtiCanvas(); });
      host.querySelector('#edDeleteRoomBtn').addEventListener('click', () => {
        state.btiDraft.rooms.splice(state.btiSelectedIdx, 1);
        state.btiSelectedIdx = -1;
        renderBtiRoomEditor();
        renderBtiCanvas();
      });
    }

    function runBtiAnalysis() {
      if (!state.btiSourceImage) return;
      const thresh = Number($('btiThresholdRange')?.value) || 180;
      state.btiDraft = VogyNav.BlueprintParser.analyzeRasterBlueprint(state.btiSourceImage, state.btiStrip, thresh);
      state.btiSelectedIdx = -1;
      renderBtiRoomEditor();
      renderBtiCanvas();
    }

    $('loadSampleBtiBtn')?.addEventListener('click', () => {
      const key = $('btiPresetSelect')?.value;
      const preset = VogyNav.BlueprintParser.BLUEPRINT_PRESETS[key];
      if (!preset) return;
      state.btiStrip = preset.strip;
      const img = new Image();
      img.onload = () => {
        state.btiSourceImage = img;
        runBtiAnalysis();
        notify(\`Чертёж «\${preset.label}» распознан.\`);
      };
      img.src = preset.file;
    });
    $('reanalyzeBtn')?.addEventListener('click', runBtiAnalysis);

    const drawModeBtn = $('drawModeBtn');
    if (drawModeBtn) {
      drawModeBtn.innerHTML = \`\${VogyNav.Icons.svg('draw', 14)}<span>Нарисовать помещение</span>\`;
      drawModeBtn.addEventListener('click', (e) => {
        state.btiDrawMode = !state.btiDrawMode;
        e.currentTarget.setAttribute('aria-pressed', String(state.btiDrawMode));
      });
    }

    function btiCoords(e) {
      const rect = btiCanvas.getBoundingClientRect();
      return {
        x: Math.round(((e.clientX - rect.left) / rect.width) * btiCanvas.width),
        y: Math.round(((e.clientY - rect.top) / rect.height) * btiCanvas.height)
      };
    }

    btiCanvas?.addEventListener('pointerdown', (e) => {
      const pt = btiCoords(e);
      if (state.btiDrawMode) { state.btiDragStart = pt; state.btiDragCurrent = pt; return; }
      const hitIdx = state.btiDraft.rooms.findIndex((r) => {
        if (!pointInRect(pt.x, pt.y, r)) return false;
        if (Array.isArray(r.poly) && r.poly.length >= 3) return pointInPoly(pt.x, pt.y, r.poly);
        return true;
      });
      state.btiSelectedIdx = hitIdx;
      renderBtiRoomEditor();
      renderBtiCanvas();
    });
    btiCanvas?.addEventListener('pointermove', (e) => {
      if (!state.btiDragStart) return;
      state.btiDragCurrent = btiCoords(e);
      renderBtiCanvas();
    });
    btiCanvas?.addEventListener('pointerup', () => {
      if (!state.btiDragStart || !state.btiDragCurrent) return;
      const x = Math.min(state.btiDragStart.x, state.btiDragCurrent.x);
      const y = Math.min(state.btiDragStart.y, state.btiDragCurrent.y);
      const w = Math.abs(state.btiDragCurrent.x - state.btiDragStart.x);
      const h = Math.abs(state.btiDragCurrent.y - state.btiDragStart.y);
      state.btiDragStart = null; state.btiDragCurrent = null;
      if (w >= 16 && h >= 14) {
        const nextCode = \`К-\${state.btiDraft.rooms.length + 1}\`;
        state.btiDraft.rooms.push({ id: uid('bti-r'), code: nextCode, name: \`Помещение \${nextCode}\`, category: 'room', x, y, w, h });
        state.btiSelectedIdx = state.btiDraft.rooms.length - 1;
        renderBtiRoomEditor();
      }
      renderBtiCanvas();
    });

    $('blueprintFileInput')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const ext = file.name.split('.').pop().toLowerCase();
      try {
        if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
          const url = URL.createObjectURL(file);
          const img = new Image();
          img.onload = () => {
            state.btiSourceImage = img;
            state.btiStrip = 'auto';
            runBtiAnalysis();
            URL.revokeObjectURL(url);
          };
          img.src = url;
        } else {
          const text = await file.text();
          state.btiSourceImage = null;
          if (ext === 'svg') state.btiDraft = VogyNav.BlueprintParser.parseSVGBlueprint(text);
          else if (ext === 'dxf') state.btiDraft = VogyNav.BlueprintParser.parseDXFBlueprint(text);
          else state.btiDraft = VogyNav.BlueprintParser.parseJSONBlueprint(text);
          state.btiSelectedIdx = -1;
          renderBtiRoomEditor();
          renderBtiCanvas();
        }
      } catch (err) {
        alert(err.message || 'Не удалось обработать файл схемы');
      } finally {
        e.target.value = '';
      }
    });

    $('btiSendToBuilderBtn')?.addEventListener('click', () => {
      loadDraftObject(state.btiDraft);
      setStudioMode('builder');
      notify('Распознанная схема открыта в Конструкторе.');
    });

    $('btiUseUnderlayBtn')?.addEventListener('click', () => {
      const img = state.btiDraft.previewImage || state.btiSourceImage;
      if (!img) { alert('Сначала откройте изображение схемы (PNG/JPG или пресет БТИ).'); return; }
      state.underlayImg = img;
      if (underlayBar) underlayBar.hidden = false;
      setStudioMode('builder');
      fitView();
      notify('Чертёж добавлен как полупрозрачная подложка под Конструктор.');
    });

    // Initial state
    populateTemplateSelect();
    syncControlsFromDraft();
    setTool('select');
    updateUndoRedo();

    return {
      setActive(active) {
        state.active = Boolean(active);
        if (!active) {
          closeContextMenu();
          closeEditModal();
          state.previewRenderer?.setActive(false);
        } else if (state.mode === 'builder') {
          populateTemplateSelect();
          requestAnimationFrame(() => {
            resizeBuilder();
            fitView();
            syncPreview(!state._previewFitted);
          });
        } else {
          state.previewRenderer?.setActive(false);
          renderBtiCanvas();
        }
      },
      onOpen() {
        populateTemplateSelect();
        setStudioMode(state.mode || 'builder');
        if (state.mode === 'builder') {
          requestAnimationFrame(() => {
            resizeBuilder();
            fitView();
            syncPreview(!state._previewFitted);
          });
        } else {
          state.previewRenderer?.setActive(false);
          renderBtiCanvas();
        }
      },
      render() {
        if (state.mode === 'builder') renderBuilder();
        else renderBtiCanvas();
      }
    };
  }

  VogyNav.FloorEditor = {
    UNITS_PER_METER,
    POI_ILLUSTRATIONS,
    CATEGORY_META,
    SHELL_DEFAULTS,
    verifyStudioPassword,
    resolveIllustration,
    getPoiIllustrationByKey,
    buildShellGeometry,
    computeAutoCorridors,
    checkConnectivity,
    pointInShell,
    init
  };
})(window);
`,e=`/* ==================== BLUEPRINT STUDIO ==================== */
.studio-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.studio-canvas-wrap {
  position: relative;
  width: 100%;
  background: #ffffff;
  border: 1px solid var(--line);
  border-radius: 12px;
  overflow: hidden;
  display: grid;
  place-items: center;
}

.studio-canvas-wrap canvas {
  display: block;
  width: 100%;
  height: auto;
  max-height: 400px;
  object-fit: contain;
  cursor: crosshair;
}

.studio-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 12px;
}

@media (min-width: 720px) {
  .studio-grid {
    grid-template-columns: 1.3fr 0.7fr;
  }
}

.form-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.form-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--muted);
}

.form-field input,
.form-field select {
  padding: 9px 10px;
  border-radius: 11px;
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--text);
  font-size: 13.5px;
}

.symbol-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.stat-chip {
  padding: 5px 9px;
  border-radius: 9px;
  background: var(--surface);
  border: 1px solid var(--line);
  font-size: 11.5px;
  font-weight: 600;
}

/* ==================== FLOOR CONSTRUCTOR STUDIO ==================== */
#viewStudio .studio-container {
  max-width: 1280px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-bottom: 32px;
}

.studio-head-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.studio-head-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.studio-mode-tabs {
  display: inline-flex;
  gap: 6px;
}

.studio-source-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 10px;
}

.studio-select {
  padding: 8px 11px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--text);
  font-size: 13px;
  min-width: 210px;
}

.studio-file-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  padding: 8px 12px;
  font-size: 12.5px;
}

.builder-shell-row {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.builder-shell-shapes {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.builder-shell-dims {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 8px;
}

.builder-wing-fields {
  display: inline-flex;
  gap: 8px;
}

.mini-field {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 11px;
  color: var(--muted);
}

.mini-field input {
  width: 72px;
  padding: 6px 8px;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--text);
  font-size: 13px;
}

.builder-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  margin-bottom: 10px;
}

.builder-toolbar .hud-pill {
  padding: 5px 9px;
  font-size: 12px;
}

.mini-select-wrap {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--muted);
}

.mini-select-wrap select {
  padding: 5px 8px;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--text);
  font-size: 12px;
}

.toolbar-sep {
  width: 1px;
  height: 22px;
  background: var(--line);
  margin: 0 2px;
}

.builder-underlay-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 10px;
  margin-bottom: 10px;
  border-radius: 10px;
  background: var(--day-surface);
  font-size: 12px;
}

.builder-layout {
  display: grid;
  grid-template-columns: 1fr;
  gap: 10px;
}

@media (min-width: 900px) {
  .builder-layout {
    grid-template-columns: 228px 1fr;
    align-items: start;
  }
}

.builder-palette {
  display: flex;
  flex-direction: column;
  gap: 8px;
  background: var(--day-surface);
  padding: 8px;
  border-radius: 14px;
  border: 1px solid var(--line);
}

.palette-group {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.palette-group-title {
  font-size: 10.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--muted);
  padding: 0 2px;
}

.palette-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(92px, 1fr));
  gap: 5px;
}

@media (min-width: 900px) {
  .palette-grid {
    grid-template-columns: 1fr 1fr;
  }
}

.tool-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 6px 7px;
  border-radius: 10px;
  font-size: 11.5px;
  font-weight: 600;
  background: var(--surface);
  color: var(--text);
  border: 1px solid var(--line);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tool-btn[aria-pressed="true"] {
  background: var(--selected-surface);
  color: var(--selected-text);
  border-color: var(--selected-text);
  box-shadow: inset 0 0 0 1px var(--selected-text);
}

.builder-canvas-col {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.builder-split {
  display: grid;
  grid-template-columns: 1fr;
  gap: 10px;
}

@media (min-width: 1120px) {
  .builder-split {
    grid-template-columns: 1.12fr 0.88fr;
    align-items: stretch;
  }
  .builder-split.is-preview-hidden {
    grid-template-columns: 1fr;
  }
}

.builder-canvas-wrap {
  position: relative;
  width: 100%;
  height: 360px;
  border-radius: 14px;
  border: 1px solid var(--line);
  overflow: hidden;
  background: var(--nav-map);
}

@media (min-width: 900px) {
  .builder-canvas-wrap {
    height: 460px;
  }
}

#builderCanvas {
  width: 100%;
  height: 100%;
  display: block;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}

.builder-quick-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.builder-quick-bar button {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 6px 11px;
  font-size: 12px;
  font-weight: 600;
}

.builder-quick-bar button.is-danger,
.is-danger-btn {
  color: var(--accent-red);
  border-color: rgba(220, 38, 38, 0.35);
}

.builder-hint-line {
  font-size: 11.5px;
  color: var(--muted);
}

.builder-conn-report {
  padding: 8px 11px;
  border-radius: 11px;
  font-size: 12.5px;
  line-height: 1.38;
  border: 1px solid var(--line);
}

.builder-conn-report.is-ok {
  background: rgba(47, 133, 90, 0.12);
  border-color: rgba(47, 133, 90, 0.42);
  color: var(--text);
}

.builder-conn-report.is-warn {
  background: rgba(220, 38, 38, 0.12);
  border-color: rgba(220, 38, 38, 0.42);
  color: var(--text);
}

.builder-preview-wrap {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--line);
  border-radius: 14px;
  overflow: hidden;
  background: var(--nav-map);
  min-height: 340px;
}

@media (min-width: 1120px) {
  .builder-preview-wrap {
    height: 460px;
  }
}

.builder-preview-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: var(--day-surface);
  border-bottom: 1px solid var(--line);
  font-size: 13px;
  flex-shrink: 0;
}

.builder-preview-actions {
  display: flex;
  gap: 5px;
}

.builder-preview-canvas {
  width: 100%;
  flex: 1;
  min-height: 300px;
  display: block;
  touch-action: none;
}

/* Templates & Saved Floors Library */
.studio-library-title {
  margin: 0 0 10px;
  font-size: 15px;
  color: var(--heading-text);
}

.studio-library-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 12px;
}

@media (min-width: 900px) {
  .studio-library-grid {
    grid-template-columns: 1.15fr 1.15fr 0.7fr;
    align-items: start;
  }
}

.studio-lib-section {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 10px;
  border-radius: 13px;
  background: var(--day-surface);
  border: 1px solid var(--line);
  min-width: 0;
}

.studio-tpl-save-row {
  display: flex;
  gap: 6px;
}

.studio-input {
  flex: 1;
  min-width: 0;
  padding: 7px 10px;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--text);
  font-size: 12.5px;
}

.studio-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.studio-list-item {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 7px;
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--surface);
  border: 1px solid var(--line);
}

.studio-list-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  width: 100%;
}

.studio-list-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.studio-list-text strong {
  font-size: 13px;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.studio-list-text span {
  font-size: 11px;
  color: var(--muted);
}

.studio-floor-badge {
  width: 28px;
  height: 28px;
  border-radius: 9px;
  background: var(--selected-surface);
  color: var(--selected-text);
  font-size: 12.5px;
  font-weight: 700;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}

.studio-list-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.studio-list-actions button {
  padding: 5px 9px;
  font-size: 11.5px;
  border-radius: 9px;
}

.studio-builtin-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.studio-builtin-chips button {
  padding: 6px 11px;
  font-size: 12px;
  font-weight: 600;
  border-radius: 10px;
}

.studio-empty-note {
  font-size: 11.5px;
  color: var(--muted);
  line-height: 1.35;
}

.studio-publish-row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 10px;
}

.studio-fl-num {
  width: 110px;
}

.studio-fl-title {
  flex: 1;
  min-width: 180px;
}

.studio-export-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
}

.studio-export-row button {
  padding: 7px 12px;
  font-size: 12.5px;
}

/* Context Menu */
.studio-context-menu {
  position: fixed;
  z-index: 95;
  min-width: 176px;
  padding: 5px;
  border-radius: 13px;
  background: var(--surface);
  border: 1px solid var(--line);
  box-shadow: 0 10px 28px var(--modal-shadow);
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.studio-context-menu button {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: var(--text);
  font-size: 13px;
  text-align: left;
  width: 100%;
}

.studio-context-menu button:hover {
  background: var(--selected-surface);
  color: var(--selected-text);
}

.studio-context-menu button.is-danger {
  color: var(--accent-red);
}

/* Full Edit Modal */
.studio-edit-panel {
  width: min(640px, calc(100vw - 24px));
  max-height: calc(100dvh - 36px);
  display: flex;
  flex-direction: column;
}

.studio-edit-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  overflow-y: auto;
  overflow-x: hidden;
  padding-right: 4px;
  max-height: calc(100dvh - 180px);
}

.studio-edit-body .form-row > *,
.studio-publish-row > * {
  min-width: 0;
}

.studio-edit-body .form-field input,
.studio-edit-body .form-field select,
.studio-publish-row .form-field input {
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
}

.form-row-4 {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

@media (max-width: 520px) {
  .form-row-4 {
    grid-template-columns: 1fr 1fr;
  }
}

.editor-checks-row {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  font-size: 12.5px;
  color: var(--text);
}

.editor-checks-row label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  cursor: pointer;
}

.studio-edit-foot {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px solid var(--line);
}

.illust-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
  gap: 6px;
  margin-top: 6px;
}

.illust-tile {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  padding: 4px;
  border-radius: 10px;
  background: var(--day-surface);
  border: 2px solid transparent;
  color: var(--text);
  font-size: 9.5px;
  line-height: 1.15;
  text-align: center;
}

.illust-tile img {
  width: 100%;
  aspect-ratio: 4 / 3;
  object-fit: cover;
  border-radius: 6px;
}

.illust-tile span {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.illust-tile[data-illust-key=""] {
  justify-content: center;
}

.illust-tile .illust-auto {
  display: grid;
  place-items: center;
  font-size: 12px;
  font-weight: 700;
  color: var(--muted);
}

.illust-tile.is-selected {
  border-color: var(--blue);
  background: var(--selected-surface);
}

.illust-custom-preview {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 6px 0;
}

.illust-custom-preview img {
  width: 96px;
  height: 64px;
  object-fit: cover;
  border-radius: 8px;
  border: 1px solid var(--line);
}

/* Sub-elements & floor connections inside edit modal */
.ed-sub-box {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 9px 10px;
  border-radius: 11px;
  background: var(--day-surface);
  border: 1px solid var(--line);
}

.ed-sub-title {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--muted);
}

.ed-sub-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.ed-sub-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 5px 8px;
  border-radius: 8px;
  background: var(--surface);
  border: 1px solid var(--line);
  font-size: 12px;
  color: var(--text);
}

.ed-sub-item button {
  padding: 3px 8px;
  font-size: 11px;
  border-radius: 7px;
  flex-shrink: 0;
}

.ed-floor-checks {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 4px;
}

.ed-floor-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 10px;
  border-radius: 9px;
  background: var(--surface);
  border: 1px solid var(--line);
  font-size: 12px;
  font-weight: 600;
  color: var(--text);
  white-space: nowrap;
  cursor: pointer;
}

.studio-edit-body .ed-floor-chip input[type="checkbox"] {
  width: auto;
  min-width: 0;
  margin: 0;
  flex-shrink: 0;
}

.ed-floor-chip:has(input:checked) {
  background: var(--selected-surface);
  border-color: var(--selected-text);
  color: var(--selected-text);
}

.ed-note {
  font-size: 11px;
  color: var(--muted);
  line-height: 1.35;
}

`,r=`        <div class="screen-container studio-container">
          <div class="vogy-card studio-header-card">
            <div class="studio-head-row">
              <div>
                <h2 class="section-title" style="margin:0;">Студия этажей 2.5D</h2>
                <p class="section-sub" style="margin:3px 0 0;">Соберите этаж вручную в метрах или импортируйте чертёж БТИ как подложку и основу.</p>
              </div>
              <div class="studio-head-actions">
                <div class="studio-mode-tabs" role="tablist" aria-label="Режим студии">
                  <button type="button" id="studioModeBuilderBtn" role="tab" aria-pressed="true" class="hud-pill">
                    <span data-studio-icon="layers" data-size="14"></span>
                    <span>Конструктор</span>
                  </button>
                  <button type="button" id="studioModeBtiBtn" role="tab" aria-pressed="false" class="hud-pill">
                    <span data-studio-icon="blueprint" data-size="14"></span>
                    <span>Импорт / БТИ</span>
                  </button>
                </div>
                <button type="button" id="studioBackBtn" class="btn-secondary" style="padding:7px 12px;font-size:12.5px;">
                  <span data-icon="arrowBack"></span>
                  <span>На карту</span>
                </button>
              </div>
            </div>

            <div class="studio-source-row">
              <button type="button" id="newFloorBtn" class="btn-secondary studio-file-btn">
                <span data-studio-icon="layers" data-size="14"></span>
                <span>Новый этаж</span>
              </button>
              <button type="button" id="saveTemplateBtn" class="btn-secondary studio-file-btn">
                <span data-studio-icon="save" data-size="14"></span>
                <span>Сохранить шаблон</span>
              </button>
              <label class="btn-secondary studio-file-btn">
                <span data-studio-icon="blueprint" data-size="14"></span>
                <span>Импорт JSON/SVG/DXF</span>
                <input type="file" id="builderImportFileInput" accept=".json,.geojson,.svg,.dxf" hidden />
              </label>
            </div>
          </div>

          <!-- PRIMARY MODE: VISUAL FLOOR CONSTRUCTOR -->
          <div id="studioBuilderPane" class="studio-builder-pane">
            <div class="vogy-card builder-shell-card">
              <div class="builder-shell-row">
                <div class="builder-shell-shapes" role="group" aria-label="Форма корпуса">
                  <button type="button" class="hud-pill" data-shell-shape="rect" aria-pressed="true">Прямоуг.</button>
                  <button type="button" class="hud-pill" data-shell-shape="L" aria-pressed="false">Г-обр.</button>
                  <button type="button" class="hud-pill" data-shell-shape="U" aria-pressed="false">П-обр.</button>
                  <button type="button" class="hud-pill" data-shell-shape="T" aria-pressed="false">Т-обр.</button>
                  <button type="button" class="hud-pill" data-shell-shape="corpus1" aria-pressed="false">Как Корпус № 1 (120.4×15 м)</button>
                </div>
                <div class="builder-shell-dims">
                  <label class="mini-field">Ш (м)<input type="number" id="shellWidthM" min="8" max="200" step="0.5" value="40" /></label>
                  <label class="mini-field">Гл (м)<input type="number" id="shellDepthM" min="6" max="120" step="0.5" value="16" /></label>
                  <span id="shellWingFields" class="builder-wing-fields" hidden>
                    <label class="mini-field">Крыло Ш<input type="number" id="shellWingWM" min="4" max="100" step="0.5" value="16" /></label>
                    <label class="mini-field">Крыло Гл<input type="number" id="shellWingDM" min="4" max="100" step="0.5" value="14" /></label>
                  </span>
                  <button type="button" id="applyShellBtn" class="btn-secondary" style="padding:7px 11px;font-size:12px;">Применить блок</button>
                </div>
              </div>
            </div>

            <div class="vogy-card builder-workspace-card">
              <div class="builder-toolbar">
                <label class="mini-select-wrap">Сетка:
                  <select id="builderGridStep" aria-label="Шаг сетки">
                    <option value="0.1">0.1 м</option>
                    <option value="0.5" selected>0.5 м</option>
                    <option value="1">1 м</option>
                  </select>
                </label>
                <button type="button" id="builderSnapBtn" class="hud-pill" aria-pressed="true" title="Магнитная привязка к стенам">
                  <span data-studio-icon="magnet" data-size="14"></span><span>Привязка</span>
                </button>
                <button type="button" id="builderDimsBtn" class="hud-pill" aria-pressed="true" title="Показать размеры и отступы">
                  <span data-studio-icon="ruler" data-size="14"></span><span>Размеры</span>
                </button>
                <button type="button" id="builderAutoCorBtn" class="hud-pill" aria-pressed="true" title="Автоматические коридоры">
                  <span data-studio-icon="layers" data-size="14"></span><span>Авто-коридор</span>
                </button>
                <span class="toolbar-sep" aria-hidden="true"></span>
                <button type="button" id="builderUndoBtn" class="icon-mini-btn" title="Отменить (Ctrl+Z)" aria-label="Отменить"><span data-studio-icon="undo" data-size="15"></span></button>
                <button type="button" id="builderRedoBtn" class="icon-mini-btn" title="Повторить (Ctrl+Y)" aria-label="Повторить"><span data-studio-icon="redo" data-size="15"></span></button>
                <button type="button" id="builderZoomOutBtn" class="icon-mini-btn" title="Отдалить" aria-label="Отдалить">−</button>
                <button type="button" id="builderZoomInBtn" class="icon-mini-btn" title="Приблизить" aria-label="Приблизить">+</button>
                <button type="button" id="builderFitBtn" class="hud-pill" title="Вписать схему в экран">Вписать</button>
                <button type="button" id="builderCheckConnBtn" class="hud-pill" title="Проверить связность маршрутов">
                  <span data-studio-icon="checkRoute" data-size="14"></span><span>Проверить связность</span>
                </button>
                <button type="button" id="builderPreviewBtn" class="hud-pill" aria-pressed="true" title="Показать или скрыть живой 3D вид">
                  <span data-studio-icon="cube3d" data-size="14"></span><span>3D</span>
                </button>
              </div>

              <div id="builderUnderlayBar" class="builder-underlay-bar" hidden>
                <span>Подложка БТИ:</span>
                <input type="range" id="builderUnderlayOpacity" min="10" max="85" value="42" aria-label="Прозрачность подложки" />
                <button type="button" id="builderUnderlayClearBtn" class="btn-secondary" style="padding:4px 9px;font-size:11.5px;">Убрать подложку</button>
              </div>

              <div class="builder-layout">
                <aside class="builder-palette" aria-label="Палитра объектов">
                  <div class="palette-group">
                    <span class="palette-group-title">Помещения</span>
                    <div class="palette-grid">
                      <button type="button" class="tool-btn" data-editor-tool="select" aria-pressed="true" title="Выбор, перенос, размер"><span data-studio-icon="cursor" data-size="14"></span><span>Выбор</span></button>
                      <button type="button" class="tool-btn" data-editor-tool="pan" aria-pressed="false" title="Перемещать схему"><span data-studio-icon="pan" data-size="14"></span><span>Рука</span></button>
                      <button type="button" class="tool-btn" data-editor-tool="room" aria-pressed="false"><span data-studio-icon="room" data-size="14"></span><span>Кабинет</span></button>
                      <button type="button" class="tool-btn" data-editor-tool="stairs" aria-pressed="false"><span data-studio-icon="stairs" data-size="14"></span><span>Лестница</span></button>
                      <button type="button" class="tool-btn" data-editor-tool="restroom_f" aria-pressed="false"><span data-studio-icon="wcFemale" data-size="14"></span><span>Туалет Ж</span></button>
                      <button type="button" class="tool-btn" data-editor-tool="restroom_m" aria-pressed="false"><span data-studio-icon="wcMale" data-size="14"></span><span>Туалет М</span></button>
                      <button type="button" class="tool-btn" data-editor-tool="cloakroom" aria-pressed="false"><span data-studio-icon="cloakroom" data-size="14"></span><span>Гардероб</span></button>
                      <button type="button" class="tool-btn" data-editor-tool="dining" aria-pressed="false"><span data-studio-icon="dining" data-size="14"></span><span>Столовая</span></button>
                      <button type="button" class="tool-btn" data-editor-tool="security" aria-pressed="false"><span data-studio-icon="security" data-size="14"></span><span>Охрана</span></button>
                      <button type="button" class="tool-btn" data-editor-tool="entrance" aria-pressed="false"><span data-studio-icon="entrance" data-size="14"></span><span>Вход</span></button>
                      <button type="button" class="tool-btn" data-editor-tool="passage" aria-pressed="false"><span data-studio-icon="passage" data-size="14"></span><span>Переход</span></button>
                      <button type="button" class="tool-btn" data-editor-tool="zone" aria-pressed="false"><span data-studio-icon="zone" data-size="14"></span><span>Пустая зона</span></button>
                      <button type="button" class="tool-btn" data-editor-tool="corridor" aria-pressed="false"><span data-studio-icon="route" data-size="14"></span><span>Коридор</span></button>
                    </div>
                  </div>
                  <div class="palette-group">
                    <span class="palette-group-title">Стены и проёмы</span>
                    <div class="palette-grid">
                      <button type="button" class="tool-btn" data-editor-tool="door" aria-pressed="false"><span data-studio-icon="door" data-size="14"></span><span>Дверь</span></button>
                      <button type="button" class="tool-btn" data-editor-tool="window" aria-pressed="false"><span data-studio-icon="window" data-size="14"></span><span>Окно</span></button>
                      <button type="button" class="tool-btn" data-editor-tool="wall" aria-pressed="false"><span data-studio-icon="wall" data-size="14"></span><span>Стена</span></button>
                      <button type="button" class="tool-btn" data-editor-tool="openWall" aria-pressed="false"><span data-studio-icon="openWall" data-size="14"></span><span>Открыть</span></button>
                    </div>
                  </div>
                  <div class="palette-group">
                    <span class="palette-group-title">Интерьер</span>
                    <div class="palette-grid">
                      <button type="button" class="tool-btn" data-editor-tool="turnstile" aria-pressed="false"><span data-studio-icon="turnstile" data-size="14"></span><span>Турникеты</span></button>
                      <button type="button" class="tool-btn" data-editor-tool="atm" aria-pressed="false"><span data-studio-icon="atm" data-size="14"></span><span>Банкомат</span></button>
                      <button type="button" class="tool-btn" data-editor-tool="column" aria-pressed="false"><span data-studio-icon="column" data-size="14"></span><span>Колонна</span></button>
                      <button type="button" class="tool-btn" data-editor-tool="sofa" aria-pressed="false"><span data-studio-icon="sofa" data-size="14"></span><span>Диван</span></button>
                    </div>
                  </div>
                </aside>

                <div class="builder-canvas-col">
                  <div id="builderSplit" class="builder-split">
                    <div class="builder-canvas-wrap">
                      <canvas id="builderCanvas"></canvas>
                    </div>
                    <div id="builderPreviewWrap" class="builder-preview-wrap">
                      <div class="builder-preview-head">
                        <strong>Живой 3D вид</strong>
                        <div class="builder-preview-actions">
                          <button type="button" id="builderPreview2DBtn" class="btn-secondary" style="padding:4px 9px;font-size:11.5px;">2D</button>
                          <button type="button" id="builderPreview3DBtn" class="btn-secondary" style="padding:4px 9px;font-size:11.5px;">3D</button>
                          <button type="button" id="builderPreviewResetBtn" class="btn-secondary" style="padding:4px 9px;font-size:11.5px;">Сбросить вид</button>
                        </div>
                      </div>
                      <canvas id="builderPreviewCanvas" class="builder-preview-canvas"></canvas>
                    </div>
                  </div>
                  <div id="builderQuickBar" class="builder-quick-bar" hidden></div>
                  <div class="builder-hint-line">Зажмите ЛКМ для рисования. ПКМ (или долгое нажатие) — редактировать, двери, иллюстрация. Справа сразу видно 3D.</div>
                  <div id="builderStats" class="symbol-stats"></div>
                  <div id="builderConnReport" class="builder-conn-report" hidden></div>
                </div>
              </div>
            </div>
          </div>

          <!-- SECONDARY MODE: BTI IMPORT / RASTER SCANNER -->
          <div id="studioBtiPane" hidden>
            <div class="vogy-card">
              <p class="section-sub">Выберите размеченный чертёж Корпуса № 1 или загрузите PNG, JPG, SVG, DXF или JSON. Результат можно перенести в Конструктор или использовать как полупрозрачную подложку.</p>
              <div class="studio-toolbar" style="margin-top:12px;">
                <select id="btiPresetSelect" aria-label="Готовый чертёж БТИ" class="studio-select">
                  <option value="1e">1 этаж (разметка 1э.jpg)</option>
                  <option value="2e">2 этаж (разметка 2э.jpg)</option>
                  <option value="3e">3 этаж (разметка 3ээ.jpg)</option>
                  <option value="4e">4 этаж (разметка 4э.jpg)</option>
                  <option value="0e">Подвал (разметка 0э.jpg)</option>
                  <option value="full_sheet">Общий лист БТИ (полоса 1 эт.)</option>
                </select>
                <button type="button" id="loadSampleBtiBtn" class="btn-primary">Открыть и распознать</button>
                <label class="btn-secondary studio-file-btn">
                  <span>Свой файл (PNG/JPG/SVG/DXF/JSON)</span>
                  <input type="file" id="blueprintFileInput" accept=".png,.jpg,.jpeg,.webp,.svg,.dxf,.json,.geojson" hidden />
                </label>
              </div>
            </div>

            <div class="vogy-card">
              <div class="studio-grid">
                <div>
                  <div class="studio-toolbar" style="margin-bottom:8px;">
                    <label style="display:flex;align-items:center;gap:6px;font-size:12px;">
                      <span>Порог линий:</span>
                      <input type="range" id="btiThresholdRange" min="110" max="235" value="180" />
                    </label>
                    <button type="button" id="reanalyzeBtn" class="btn-secondary" style="padding:7px 12px;font-size:12px;">Пересчитать</button>
                    <button type="button" id="drawModeBtn" class="hud-pill" aria-pressed="false"></button>
                  </div>
                  <div class="studio-canvas-wrap">
                    <canvas id="studioCanvas" width="1000" height="260"></canvas>
                  </div>
                  <div id="studioStats" class="symbol-stats" style="margin-top:8px;"></div>
                  <div class="studio-toolbar" style="margin-top:10px;">
                    <button type="button" id="btiSendToBuilderBtn" class="btn-primary">Открыть в Конструкторе</button>
                    <button type="button" id="btiUseUnderlayBtn" class="btn-secondary">Взять как подложку в Конструктор</button>
                  </div>
                </div>
                <div class="vogy-card-white" style="display:flex;flex-direction:column;gap:10px;">
                  <strong style="font-size:14px;">Быстрая правка распознанного</strong>
                  <div id="studioRoomEditor" style="display:flex;flex-direction:column;gap:8px;">
                    <p class="section-sub">Нажмите на распознанное помещение на схеме, чтобы изменить код, тип или удалить его.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- SHARED PUBLISH & EXPORT BAR -->
          <div class="vogy-card studio-publish-card">
            <div class="studio-publish-row">
              <label class="form-field studio-fl-num">Номер этажа
                <input type="number" id="targetFloorNum" value="5" min="-1" max="15" />
              </label>
              <label class="form-field studio-fl-title">Название этажа
                <input type="text" id="targetFloorTitle" value="5 этаж (новый)" />
              </label>
              <button type="button" id="publishFloorBtn" class="btn-primary">Сохранить 2.5D этаж и открыть</button>
            </div>
            <div class="studio-export-row">
              <button type="button" id="exportJsonBtn" class="btn-secondary">Скачать JSON</button>
              <button type="button" id="exportGeoJsonBtn" class="btn-secondary">Скачать GeoJSON</button>
              <button type="button" id="resetCustomFloorsBtn" class="btn-secondary is-danger-btn">Сбросить добавленные этажи</button>
            </div>
          </div>

          <!-- TEMPLATES & SAVED FLOORS LIBRARY -->
          <div id="studioLibraryCard" class="vogy-card studio-library-card">
            <h3 class="studio-library-title">Шаблоны и этажи</h3>
            <div class="studio-library-grid">
              <div class="studio-lib-section">
                <span class="palette-group-title">Мои шаблоны</span>
                <div class="studio-tpl-save-row">
                  <input type="text" id="templateNameInput" class="studio-input" placeholder="Название шаблона..." />
                  <button type="button" id="saveTemplateInlineBtn" class="btn-secondary" style="padding:7px 11px;font-size:12px;">Сохранить</button>
                </div>
                <div id="studioTemplatesList" class="studio-list"></div>
              </div>
              <div class="studio-lib-section">
                <span class="palette-group-title">Добавленные этажи</span>
                <span class="studio-empty-note">Эталонные этажи П и 1–4 защищены от удаления.</span>
                <div id="studioCustomFloorsList" class="studio-list"></div>
              </div>
              <div class="studio-lib-section">
                <span class="palette-group-title">Эталонные шаблоны (Корпус № 1)</span>
                <span class="studio-empty-note">Открыть копию эталонного этажа с новым свободным номером:</span>
                <div id="studioBuiltinTemplates" class="studio-builtin-chips"></div>
              </div>
            </div>
          </div>
        </div>
`,o=`    <div class="modal-panel studio-edit-panel" role="dialog" aria-modal="true" aria-labelledby="studioEditModalTitle">
      <div class="modal-head">
        <h2 id="studioEditModalTitle">Редактировать</h2>
        <button type="button" id="studioEditModalClose" class="modal-close" aria-label="Закрыть" data-icon="close"></button>
      </div>
      <div id="studioEditModalBody" class="studio-edit-body"></div>
      <div class="studio-edit-foot">
        <button type="button" id="studioEditModalDelete" class="btn-secondary is-danger-btn">Удалить</button>
        <div style="display:flex;gap:8px;margin-left:auto;">
          <button type="button" id="studioEditModalCancel" class="btn-secondary">Отмена</button>
          <button type="button" id="studioEditModalSave" class="btn-primary">Сохранить</button>
        </div>
      </div>
    </div>
`,s={source:n+`
`+t,css:e,contents:{viewStudio:r,studioEditModal:o}};export{s as feature};
