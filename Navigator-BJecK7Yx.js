import{n as z,v as M,b as D,a as A,u as W,d as j,r as y,m as Y,j as X}from"./index-Olzn38Hh.js";import{M as H,r as V}from"./vogyRuntime-DZ0vjZsJ.js";const O=`(function (global) {\r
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
      return {\r
        width: data.width || 1000,\r
        height: data.height || 260,\r
        customPlan: Boolean(data.customPlan ?? true),\r
        buildingShell: data.buildingShell === undefined ? null : data.buildingShell,\r
        corridors: Array.isArray(data.corridors) ? data.corridors : [],\r
        rooms: data.rooms.map((rm, idx) => ({\r
          id: rm.id || \`json-r-\${idx + 1}\`,\r
          code: rm.code || \`К-\${idx + 1}\`,\r
          name: rm.name || \`Помещение \${rm.code || idx + 1}\`,\r
          category: rm.category || 'room',\r
          x: Math.round(rm.x),\r
          y: Math.round(rm.y),\r
          w: Math.round(rm.w),\r
          h: Math.round(rm.h),\r
          poly: Array.isArray(rm.poly) ? rm.poly : undefined,\r
          labelPos: rm.labelPos,\r
          labelW: rm.labelW\r
        })),\r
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
    for (const c of floorData.corridors) {\r
      const ring = Array.isArray(c.poly) && c.poly.length >= 3\r
        ? [...c.poly.map((p) => [p.x, p.y]), [c.poly[0].x, c.poly[0].y]]\r
        : [[c.x, c.y], [c.x + c.w, c.y], [c.x + c.w, c.y + c.h], [c.x, c.y + c.h], [c.x, c.y]];\r
      features.push({\r
        type: 'Feature',\r
        properties: { id: c.id, category: 'corridor' },\r
        geometry: { type: 'Polygon', coordinates: [ring] }\r
      });\r
    }\r
    for (const r of floorData.rooms) {\r
      const ring = Array.isArray(r.poly) && r.poly.length >= 3\r
        ? [...r.poly.map((p) => [p.x, p.y]), [r.poly[0].x, r.poly[0].y]]\r
        : [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h], [r.x, r.y]];\r
      features.push({\r
        type: 'Feature',\r
        properties: { id: r.id, code: r.code, name: r.name, category: r.category },\r
        geometry: { type: 'Polygon', coordinates: [ring] }\r
      });\r
    }\r
    return JSON.stringify({ type: 'FeatureCollection', features }, null, 2);\r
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
`,F=`(function (global) {\r
  'use strict';\r
\r
  const VogyNav = (global.VogyNav = global.VogyNav || {});\r
\r
  // Bespoke architectural & drafting SVG icon primitives (zero emojis, zero Lucide)\r
  const SHAPES = {\r
    origin: '<circle cx="12" cy="12" r="4" fill="currentColor"/><path d="M12 2.5v3.5M12 18v3.5M2.5 12H6M18 12h3.5" stroke="currentColor" stroke-width="2" stroke-linecap="square"/><circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" stroke-width="1.5"/>',\r
    dest: '<path d="M12 2.5c-4.1 0-7.5 3.3-7.5 7.4 0 5.3 7.5 11.6 7.5 11.6s7.5-6.3 7.5-11.6c0-4.1-3.4-7.4-7.5-7.4Zm0 10.1a2.7 2.7 0 1 1 0-5.4 2.7 2.7 0 0 1 0 5.4Z" fill="currentColor"/>',\r
    swap: '<path d="M8 4v14m0 0-3.5-3.5M8 18l3.5-3.5M16 20V6m0 0-3.5 3.5M16 6l3.5 3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter"/>',\r
    stairs: '<path d="M3 20h5v-4h4v-4h4V8h5V4h-7v4h-4v4H6v4H3v4Z" fill="currentColor"/>',\r
    wcFemale: '<circle cx="12" cy="5.5" r="2.2" fill="currentColor"/><path d="M9 9.5h6l1.8 6.5h-2.5V21h-4.6v-5H7.2L9 9.5Z" fill="currentColor"/>',\r
    wcMale: '<circle cx="12" cy="5.5" r="2.2" fill="currentColor"/><path d="M8.5 9.5h7v6.2h-1.8V21h-3.4v-5.3H8.5V9.5Z" fill="currentColor"/>',\r
    cloakroom: '<path d="M12 5.2a2.2 2.2 0 0 1 2.2 2.1c0 .9-.6 1.6-1.4 1.9l7.7 4.9c.7.4.4 1.4-.4 1.4H3.9c-.8 0-1.1-1-.4-1.4l7.7-4.9a2.1 2.1 0 0 1-.4-1.9A2.2 2.2 0 0 1 12 5.2Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="miter"/><path d="M6 19.5h12" stroke="currentColor" stroke-width="1.9"/>',\r
    security: '<path d="M12 3 4.5 6.2v5.4c0 4.8 3.2 8.7 7.5 9.9 4.3-1.2 7.5-5.1 7.5-9.9V6.2L12 3Zm-1.2 12.2-2.6-2.6 1.3-1.3 1.3 1.3 3.7-3.7 1.3 1.3-5 5Z" fill="currentColor"/>',\r
    turnstile: '<path d="M4 5h4v14H4V5Zm12 0h4v14h-4V5ZM8 10.5h8v3H8v-3Z" fill="currentColor"/>',\r
    dining: '<path d="M5 4h11v7.5a5.5 5.5 0 0 1-11 0V4Zm11 2h2.2a2.3 2.3 0 0 1 0 4.6H16V6ZM4 19.5h13" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"/>',\r
    passage: '<path d="M3 7h18v10H3V7Zm3 3.5h8.5V8l4.5 4-4.5 4v-2.5H6v-3Z" fill="currentColor"/>',\r
    exit: '<path d="M4 4h9v4h-2V6H6v12h5v-2h2v4H4V4Zm11.5 4.5L20 12l-4.5 3.5V13H9.5v-2h6V8.5Z" fill="currentColor"/>',\r
    entrance: '<path d="M5 3h11v18H5V3Zm2 2v14h7V5H7Zm4.5 6.2a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4Z" fill="currentColor"/>',\r
    barrier: '<path d="M3 7h18v4H3V7Zm3 4v7h2.5v-7H6Zm9.5 0v7H18v-7h-2.5Z" fill="currentColor"/><path d="M5.5 7 8 11m3.5-4 2.5 4m3.5-4 2.5 4" stroke="#fff" stroke-width="1.4"/>',\r
    locate: '<path d="M12 3v3m0 12v3M3 12h3m12 0h3" stroke="currentColor" stroke-width="2" stroke-linecap="square"/><circle cx="12" cy="12" r="5" fill="none" stroke="currentColor" stroke-width="1.9"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/>',\r
    share: '<circle cx="17.5" cy="5.5" r="2.5" fill="currentColor"/><circle cx="6.5" cy="12" r="2.5" fill="currentColor"/><circle cx="17.5" cy="18.5" r="2.5" fill="currentColor"/><path d="m8.6 10.8 6.8-4m-6.8 6.4 6.8 4" stroke="currentColor" stroke-width="1.8"/>',\r
    close: '<path d="M6.5 6.5 17.5 17.5M17.5 6.5 6.5 17.5" stroke="currentColor" stroke-width="2.1" stroke-linecap="square"/>',\r
    blueprint: '<path d="M3 4h18v16H3V4Zm2 2v12h14V6H5Zm0 5h8v7m-4-7v7m4-3h6" fill="none" stroke="currentColor" stroke-width="1.8"/>',\r
    draw: '<path d="m4 16.8 9.8-9.8 3.2 3.2L7.2 20H4v-3.2ZM15.2 5.6l1.7-1.7a1.5 1.5 0 0 1 2.1 0l1.1 1.1a1.5 1.5 0 0 1 0 2.1l-1.7 1.7-3.2-3.2Z" fill="currentColor"/>',\r
    schedule: '<rect x="3.5" y="4.5" width="17" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M3.5 9.5h17M8 2.5v3.5M16 2.5v3.5M7.5 13.5h4M7.5 17h7" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"/>',\r
    guide: '<path d="M4 5.5c0-.8.7-1.5 1.5-1.5H11v15H5.5A1.5 1.5 0 0 1 4 17.5v-12Zm16 0c0-.8-.7-1.5-1.5-1.5H13v15h5.5a1.5 1.5 0 0 0 1.5-1.5v-12Z" fill="none" stroke="currentColor" stroke-width="1.9"/>',\r
    map: '<path d="M3.5 5.5 9 3.5l6 2 5.5-2v15L15 20.5l-6-2-5.5 2v-15Zm5.5-2v15m6-13v15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="miter"/>',\r
    room: '<rect x="4" y="4" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M4 12h4.5M15.5 12H20" stroke="currentColor" stroke-width="1.9"/>',\r
    chevronDown: '<path d="m6.5 9.5 5.5 5.5 5.5-5.5" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="square"/>',\r
    chevronUp: '<path d="m6.5 14.5 5.5-5.5 5.5 5.5" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="square"/>',\r
    chevronLeft: '<path d="m14.5 6.5-5.5 5.5 5.5 5.5" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="square"/>',\r
    chevronRight: '<path d="m9.5 6.5 5.5 5.5-5.5 5.5" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="square"/>',\r
    refresh: '<path d="M19 8.5A7.5 7.5 0 0 0 5.6 7.5M5 4v4h4M5 15.5A7.5 7.5 0 0 0 18.4 16.5M19 20v-4h-4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"/>',\r
    calendar: '<rect x="3.5" y="4.5" width="17" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M3.5 9.5h17M8 2.5v3.5M16 2.5v3.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"/>',\r
    users: '<circle cx="9.2" cy="8.2" r="3" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M3.5 19c0-2.8 2.5-4.8 5.7-4.8s5.7 2 5.7 4.8" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"/><circle cx="16.4" cy="9.2" r="2.2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M16.2 14.4c2.4.3 4.3 1.9 4.3 4.4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="square"/>',\r
    teacher: '<circle cx="12" cy="7.5" r="3.3" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M5 19.5c0-3.3 3.1-5.5 7-5.5s7 2.2 7 5.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"/>',\r
    live: '<circle cx="12" cy="12" r="3.6" fill="currentColor"/><circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" stroke-width="1.6"/>',\r
    external: '<path d="M14 4.5h5.5V10M19.5 4.5l-8.5 8.5M11 6.5H6a1.5 1.5 0 0 0-1.5 1.5v10A1.5 1.5 0 0 0 6 19.5h10a1.5 1.5 0 0 0 1.5-1.5v-5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"/>',\r
    soundOn: '<path d="M4 9.5h4.2L13.5 5v14l-5.3-4.5H4v-5Z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"/>',\r
    soundOff: '<path d="M4 9.5h4.2L13.5 5v14l-5.3-4.5H4v-5Z" fill="currentColor"/><path d="M16.5 9.5 21 14.5M21 9.5 16.5 14.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"/>',\r
    arrowBack: '<path d="M19 12H5.5m0 0 5-5m-5 5 5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"/>',\r
    filter: '<path d="M3.5 5.5h17l-6.4 7.3v5.4l-4.2 1.8v-7.2L3.5 5.5Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="miter"/>',\r
    route: '<circle cx="6.5" cy="18" r="2.6" fill="currentColor"/><circle cx="17.5" cy="6" r="2.6" fill="currentColor"/><path d="M8.8 17.5C14 17.5 9.8 6.5 15 6.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',\r
    settings: '<path d="M19.4 13a7.9 7.9 0 0 0 .1-1 7.9 7.9 0 0 0-.1-1l2.1-1.6a.5.5 0 0 0 .1-.6l-2-3.5a.5.5 0 0 0-.6-.2l-2.5 1a7.4 7.4 0 0 0-1.7-1l-.4-2.6a.5.5 0 0 0-.5-.5h-4a.5.5 0 0 0-.5.5l-.4 2.6a7.4 7.4 0 0 0-1.7 1l-2.5-1a.5.5 0 0 0-.6.2l-2 3.5a.5.5 0 0 0 .1.6L4.6 11a7.9 7.9 0 0 0-.1 1c0 .3 0 .7.1 1l-2.1 1.6a.5.5 0 0 0-.1.6l2 3.5a.5.5 0 0 0 .6.2l2.5-1c.5.4 1.1.7 1.7 1l.4 2.6a.5.5 0 0 0 .5.5h4a.5.5 0 0 0 .5-.5l.4-2.6c.6-.3 1.2-.6 1.7-1l2.5 1a.5.5 0 0 0 .6-.2l2-3.5a.5.5 0 0 0-.1-.6L19.4 13ZM12 15.6a3.6 3.6 0 1 1 0-7.2 3.6 3.6 0 0 1 0 7.2Z" fill="currentColor"/>',\r
    today: '<rect x="3.5" y="4.5" width="17" height="16" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M3.5 9.5h17M8 2.5v3.5M16 2.5v3.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"/><circle cx="12" cy="15" r="2.4" fill="currentColor"/>',\r
    check: '<path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" stroke-linejoin="miter"/>'\r
  };\r
\r
  VogyNav.Icons = {\r
    svg(name, size = 16, cls = '') {\r
      const inner = SHAPES[name] || SHAPES.room;\r
      const classAttr = cls ? \` class="\${cls}"\` : '';\r
      return \`<svg\${classAttr} viewBox="0 0 24 24" width="\${size}" height="\${size}" aria-hidden="true">\${inner}</svg>\`;\r
    }\r
  };\r
})(window);\r
`,$=`(function (global) {
  'use strict';

  const VogyNav = (global.VogyNav = global.VogyNav || {});

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  VogyNav.mount = ({Sound, MascotAnimator}) => {
    if (VogyNav.map) return;
    Object.assign(VogyNav, {Sound, MascotAnimator});
    // Hydrate all static [data-icon] slots with bespoke drafting SVGs
    function hydrateIcons(root = document) {
      root.querySelectorAll('[data-icon]').forEach((el) => {
        const name = el.getAttribute('data-icon');
        const size = el.closest('.bottom-nav') ? 21 : el.closest('.circle-ctrl-btn') ? 20 : el.closest('.route-clear-btn, .input-clear-btn') ? 13 : 16;
        el.innerHTML = VogyNav.Icons.svg(name, size);
      });
    }
    hydrateIcons();

    // Unlock Web Audio + touch ripple effect matching Vogy
    window.addEventListener('pointerdown', (e) => {
      VogyNav.Sound?.unlock();
      const btn = e.target instanceof Element ? e.target.closest('button') : null;
      if (!btn || btn.disabled) return;
      const rect = btn.getBoundingClientRect();
      const span = document.createElement('span');
      span.className = 'touch-ripple';
      const size = Math.hypot(rect.width, rect.height) * 2;
      Object.assign(span.style, {
        width: \`\${size}px\`,
        height: \`\${size}px\`,
        left: \`\${e.clientX - rect.left - size / 2}px\`,
        top: \`\${e.clientY - rect.top - size / 2}px\`
      });
      btn.append(span);
      span.animate(
        [{ transform: 'scale(0)', opacity: 0.14 }, { transform: 'scale(1)', opacity: 0 }],
        { duration: 400, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' }
      ).finished.then(() => span.remove(), () => span.remove());
    }, { passive: true });

    let campusData = cloneCampusWithCustomFloors();
    let graph = VogyNav.Routing.buildGraph(campusData);
    const prefs = VogyNav.Storage.getPrefs();
    let closures = VogyNav.Storage.getClosures();
    const state = {
      activeTab: 'map',
      buildingId: '1',
      floorNumber: 1,
      origin: null,
      destination: null,
      selectedRoom: null,
      route: null,
      activeCategory: 'all',
      filtersOpen: false,
      pickMode: false,
      modalMode: null,
      modalCategory: 'all',
      stepsCollapsed: false,
      tourActive: false
    };
    let companionAnim = null;
    let mapActive = false;
    const desktopNavigatorQuick = document.getElementById('desktopNavigatorQuick');
    const host = (type, detail) => window.dispatchEvent(new CustomEvent('map:'+type,{detail}));
    const isDesktop = () => window.innerWidth >= 1100;
    const mainWorkspace = document.getElementById('mainWorkspace');
    const vogyCompanionDock = document.getElementById('vogyCompanionDock');
    const vogyCompanionCanvas = document.getElementById('vogyCompanionCanvas');
    function anyElementVisible(ids) {
      return ids.some((id) => {
        const el = document.getElementById(id);
        return Boolean(el && !el.hidden);
      });
    }

    function syncCompanionVisibility() {
      if (!vogyCompanionDock || !mainWorkspace || !vogyCompanionCanvas) return;
      const enabled = prefs.companionVisible !== false;
      const onMap = state.activeTab === 'map';
      const tourOpen = state.tourActive || anyElementVisible(['vogyOnboarding']);
      const modalOpen = anyElementVisible(['searchModal', 'closuresModal', 'poiLightbox']);

      host('blocking', state.pickMode || tourOpen || modalOpen || state.activeTab==='studio');
      // Cards and routes move Vogy up. The guided tour has its own Vogy.
      const shouldShow = enabled && mapActive && onMap && !tourOpen && !modalOpen;
      vogyCompanionDock.toggleAttribute('data-picking', state.pickMode);
      vogyCompanionDock.dataset.view = 'map';
      vogyCompanionDock.classList.toggle('is-hidden', !shouldShow);
      vogyCompanionDock.setAttribute('aria-hidden', String(!shouldShow));
      vogyCompanionCanvas.tabIndex = shouldShow && !state.pickMode ? 0 : -1;
      mainWorkspace.classList.toggle('has-vogy-companion', shouldShow);

      if (shouldShow) {
        positionCompanion();
        companionAnim?.fit();
      }
    }

    function positionCompanion() {
      const dockWidth = vogyCompanionCanvas.offsetLeft + vogyCompanionCanvas.offsetWidth
        + vogyCompanionDock.offsetLeft + 8;
      let inset = 0;
      for (const id of ['poiCardSheet','routeSheet']) {
        const panel = document.getElementById(id);
        if (!panel.hidden && panel.offsetLeft < dockWidth) {
          inset = Math.max(inset, mainWorkspace.clientHeight - panel.offsetTop);
        }
      }
      mainWorkspace.style.setProperty('--vogy-sheet', inset+'px');
    }

    document.getElementById('desktopSettingsToggleBtn').onclick = () => host('settings');
    document.getElementById('deskNavScheduleBtn').onclick = () => host('back');
    document.getElementById('deskNavMapBtn').onclick = () => switchTab('map');

    desktopNavigatorQuick?.querySelectorAll('[data-quick-room]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rec = findRoomRecord(btn.dataset.quickRoom);
        if (!rec) return;
        VogyNav.Sound?.playTick();
        state.selectedRoom = rec.room;
        switchFloor(rec.floor.number, toPointFromRoomRec(rec));
        openPoiCard(rec.room);
      });
    });

    // ==================== 2.5D RENDERER & MAP HUD ====================
    const canvas = document.getElementById('campusCanvas');
    const compassArrow = document.getElementById('compassArrow');
    const toggle3DBtn = document.getElementById('toggle3DBtn');
    const pickingBanner = document.getElementById('pickingBanner');
    const mapHudTop = document.getElementById('mapHudTop');

    function setPickMode(active) {
      state.pickMode = Boolean(active);
      renderer.setPickMode(state.pickMode);
      pickingBanner.hidden = !state.pickMode;
      mapHudTop.hidden = state.pickMode;
      syncCompanionVisibility();
    }

    const renderer = new VogyNav.Renderer25D(canvas, {
      onRoomSelect(room) {
        if (!room) {
          state.selectedRoom = null;
          closePoiCard();
          syncRenderer();
          return;
        }
        state.selectedRoom = room;
        openPoiCard(room);
        syncRenderer();
      },
      onPickPoint(pt) {
        setPickMode(false);
        const fl = campusData.buildings[0].floors.find((f) => f.number === pt.floor);
        state.origin = {
          buildingId: pt.buildingId,
          floor: pt.floor,
          x: pt.x,
          y: pt.y,
          label: \`Точка на схеме (\${fl ? fl.title : pt.floor + ' эт.'})\`
        };
        recomputeRoute();
        VogyNav.Mascot.showTip('calm', 'Точка старта выбрана на схеме!');
      },
      onCameraChange(cam, mode) {
        const deg = (cam.yaw * 180) / Math.PI;
        compassArrow.style.transform = \`rotate(\${deg}deg)\`;
        toggle3DBtn.textContent = mode === '2.5d' ? '3D' : '2D';
      },
      onPortalClick(target) {
        switchFloor(target.floor);
      }
    });

    function cloneCampusWithCustomFloors() {
      const copy = JSON.parse(JSON.stringify(VogyNav.CAMPUS_DATA));
      const customFloors = VogyNav.Storage.getCustomFloors();
      const b = copy.buildings[0];
      for (const entry of customFloors) {
        const fl = JSON.parse(JSON.stringify(entry.floor));
        for (const rm of fl.rooms) {
          rm.buildingId = b.id;
          rm.floor = fl.number;
          if (!rm.door) rm.door = { x: rm.x + rm.w / 2, y: rm.y < (fl.height || 260) / 2 ? rm.y + rm.h : rm.y };
          if (rm.category === 'stairs' && !rm.shaftId) {
            rm.shaftId = rm.x < 500 ? 'ol' : 'vl';
          }
        }
        const idx = b.floors.findIndex((f) => f.number === fl.number);
        if (idx >= 0) continue;
        b.floors.push(fl);
        b.floors.sort((a, z) => a.number - z.number);
      }
      return copy;
    }

    function rebuildCampusGraph() {
      campusData = cloneCampusWithCustomFloors();
      graph = VogyNav.Routing.buildGraph(campusData);
      renderFloors();
      syncRenderer();
    }
    function findRoomRecord(roomId) {
      if (!roomId) return null;
      const normalized = String(roomId).replace(/^b5-/, 'b2-');
      return graph.roomIndex.get(normalized) || null;
    }

    function resolveRoomQueryParam(rawParam) {
      if (!rawParam) return null;
      const normalized = String(rawParam).replace(/^b5-/, 'b2-');
      if (graph.roomIndex.has(normalized)) return graph.roomIndex.get(normalized);
      const b = campusData.buildings[0];
      for (const fl of b.floors) {
        const rm = fl.rooms.find((r) => !r.empty && [r.code, ...r.code.split('/')].some(code => code.toLowerCase() === rawParam.toLowerCase()));
        if (rm) return { room: rm, floor: fl, building: b };
      }
      return null;
    }
    function toPointFromRoomRec(rec) {
      return {
        buildingId: rec.building.id,
        floor: rec.floor.number,
        roomId: rec.room.id,
        x: rec.room.x + rec.room.w / 2,
        y: rec.room.y + rec.room.h / 2,
        label: \`\${rec.room.name}\`
      };
    }

    function switchFloor(floorNumber, focusPt) {
      const b = campusData.buildings[0];
      const fl = b.floors.find((f) => f.number === floorNumber) || b.floors[0];
      state.floorNumber = fl.number;
      renderFloors();
      syncRenderer();
      if (focusPt) renderer.focusPoint(focusPt.x, focusPt.y, 1.4);
    }

    function syncRenderer() {
      const b = campusData.buildings[0];
      const fl = b.floors.find((f) => f.number === state.floorNumber) || b.floors[0];
      document.querySelectorAll('[data-step-idx]').forEach(btn=>{
        btn.classList.toggle('is-current',state.route?.steps?.[Number(btn.dataset.stepIdx)]?.floor===fl.number);
      });
      const leg = state.route?.legs?.find((l) => l.floor === fl.number) || null;

      renderer.setData({
        building: b,
        floor: fl,
        routeLeg: leg,
        origin: state.origin,
        destination: state.destination,
        selectedRoomId: state.selectedRoom?.id,
        highlightCategory: state.activeCategory,
        blockedIds: closures
      });
    }

    function renderFloors() {
      const b = campusData.buildings[0];
      const routeFloors = new Set((state.route?.legs || []).map((l) => l.floor));
      const listEl = document.getElementById('floorButtonsList');
      const sorted = [...b.floors].sort((a, z) => z.number - a.number);

      listEl.innerHTML = sorted
        .map((fl) => {
          const active = fl.number === state.floorNumber ? 'is-active' : '';
          const hasRoute = routeFloors.has(fl.number) ? 'has-route' : '';
          return \`<button type="button" class="floor-btn \${active} \${hasRoute}" data-floor="\${fl.number}" aria-label="\${escapeHtml(fl.title)}">\${escapeHtml(fl.label)}</button>\`;
        })
        .join('');

      listEl.querySelectorAll('.floor-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.floorNumber = Number(btn.dataset.floor);
          renderFloors();
          syncRenderer();
        });
      });
    }

    // ==================== FILTERS POPOVER ====================
    const btnFilters = document.getElementById('btnFilters');
    const filtersPopover = document.getElementById('filtersPopover');
    const filtersPopoverGrid = document.getElementById('filtersPopoverGrid');
    const filtersPopoverFooter = document.getElementById('filtersPopoverFooter');
    const activeFilterGroup = document.getElementById('activeFilterGroup');
    const activeFilterBadge = document.getElementById('activeFilterBadge');
    const routeNearestBtn = document.getElementById('routeNearestBtn');
    const popoverNearestBtn = document.getElementById('popoverNearestBtn');
    const popoverListBtn = document.getElementById('popoverListBtn');
    const popoverResetBtn = document.getElementById('popoverResetBtn');

    function setFiltersOpen(open) {
      state.filtersOpen = Boolean(open);
      if (filtersPopover) filtersPopover.hidden = !state.filtersOpen;
      if (btnFilters) btnFilters.setAttribute('aria-expanded', String(state.filtersOpen));
    }

    function findNearestRoomByCategory(category) {
      if (!category || category === 'all') return null;
      const b = campusData.buildings[0];
      const candidates = [];
      for (const fl of b.floors) {
        for (const rm of fl.rooms) {
          if (!rm.empty && rm.category === category) candidates.push({ room: rm, floor: fl, building: b });
        }
      }
      if (!candidates.length) return null;

      let originPt = state.origin;
      if (!originPt) {
        const entRec = findRoomRecord('b2-f1-entrance');
        if (entRec) originPt = toPointFromRoomRec(entRec);
      }
      if (!originPt) return { rec: candidates[0], route: null };

      let best = null;
      let bestMeters = Infinity;
      let bestRoute = null;
      for (const cand of candidates) {
        const destPt = toPointFromRoomRec(cand);
        const res = VogyNav.Routing.findRoute(graph, campusData, originPt, destPt, { blockedIds: closures });
        if (!res.error && res.totalMeters < bestMeters) {
          bestMeters = res.totalMeters;
          best = cand;
          bestRoute = res;
        }
      }
      return best ? { rec: best, route: bestRoute } : null;
    }

    function routeToNearestCategory(category) {
      const nearest = findNearestRoomByCategory(category);
      if (!nearest) {
        VogyNav.Mascot.showTip('surprised', 'Не удалось найти доступный путь с учётом перекрытий.');
        return;
      }
      if (!state.origin) {
        const entRec = findRoomRecord('b2-f1-entrance');
        if (entRec) state.origin = toPointFromRoomRec(entRec);
      }
      state.destination = toPointFromRoomRec(nearest.rec);
      state.selectedRoom = nearest.rec.room;
      setFiltersOpen(false);
      recomputeRoute();
      VogyNav.Mascot.showTip('calm', \`Ближайший объект: \${nearest.rec.room.name}.\`);
    }

    function renderFilterUI() {
      const catMeta = VogyNav.POI_CATEGORIES.find((c) => c.id === state.activeCategory);
      const isFiltered = state.activeCategory !== 'all' && Boolean(catMeta);

      if (btnFilters) btnFilters.classList.toggle('is-active', isFiltered);
      if (activeFilterGroup) activeFilterGroup.hidden = !isFiltered;
      if (isFiltered && activeFilterBadge) {
        activeFilterBadge.innerHTML = \`\${VogyNav.Icons.svg(catMeta.icon, 13)}<span>\${escapeHtml(catMeta.label)}</span><span>×</span>\`;
      }

      if (filtersPopoverGrid) {
        filtersPopoverGrid.innerHTML = VogyNav.POI_CATEGORIES.map((c) => \`
          <button type="button" class="hud-pill \${state.activeCategory === c.id ? 'is-active' : ''}" data-cat="\${c.id}">
            \${VogyNav.Icons.svg(c.icon, 14)}
            <span>\${c.label}</span>
          </button>
        \`).join('');

        filtersPopoverGrid.querySelectorAll('button').forEach((btn) => {
          btn.addEventListener('click', () => {
            const cat = btn.dataset.cat;
            state.activeCategory = cat === state.activeCategory ? 'all' : cat;
            renderFilterUI();
            syncRenderer();
          });
        });
      }

      if (filtersPopoverFooter) {
        filtersPopoverFooter.hidden = !isFiltered;
        if (isFiltered && popoverNearestBtn) {
          const nearest = findNearestRoomByCategory(state.activeCategory);
          if (nearest) {
            popoverNearestBtn.disabled = false;
            const meters = nearest.route ? \` (~\${nearest.route.totalMeters} м)\` : '';
            popoverNearestBtn.innerHTML = \`\${VogyNav.Icons.svg('route', 14)}<span>К ближайшему: \${escapeHtml(nearest.rec.room.code)}\${meters}</span>\`;
          } else {
            popoverNearestBtn.disabled = true;
            popoverNearestBtn.textContent = 'Нет доступного прохода';
          }
        }
      }
    }

    filtersPopover?.addEventListener('click', (e) => e.stopPropagation());
    btnFilters?.addEventListener('click', (e) => {
      e.stopPropagation();
      setFiltersOpen(!state.filtersOpen);
    });
    activeFilterBadge?.addEventListener('click', (e) => {
      e.stopPropagation();
      state.activeCategory = 'all';
      renderFilterUI();
      syncRenderer();
    });
    routeNearestBtn?.addEventListener('click', () => routeToNearestCategory(state.activeCategory));
    popoverNearestBtn?.addEventListener('click', () => routeToNearestCategory(state.activeCategory));
    popoverListBtn?.addEventListener('click', () => {
      setFiltersOpen(false);
      openSearchModal('dest', state.activeCategory);
    });
    popoverResetBtn?.addEventListener('click', () => {
      state.activeCategory = 'all';
      renderFilterUI();
      syncRenderer();
    });

    document.addEventListener('click', (e) => {
      if (!state.filtersOpen || !filtersPopover || !btnFilters) return;
      const t = e.target;
      if (t instanceof Element && !filtersPopover.contains(t) && !btnFilters.contains(t)) {
        setFiltersOpen(false);
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (state.filtersOpen) setFiltersOpen(false);
        if (poiLightbox && !poiLightbox.hidden) poiLightbox.hidden = true;
        if (!searchModal.hidden) searchModal.hidden = true;
        if (state.pickMode) setPickMode(false);
        if (!closuresModal.hidden) closuresModal.hidden = true;
      }
    });

    // ==================== ROUTE BAR & CLEAR BUTTONS ====================
    const originWrap = document.getElementById('originWrap');
    const destWrap = document.getElementById('destWrap');
    const clearOriginBtn = document.getElementById('clearOriginBtn');
    const clearDestBtn = document.getElementById('clearDestBtn');

    function updateRouteBarUI() {
      const oBtn = document.getElementById('originBtn');
      const oLbl = document.getElementById('originLabel');
      const dBtn = document.getElementById('destBtn');
      const dLbl = document.getElementById('destLabel');

      const hasOrigin = Boolean(state.origin);
      const hasDest = Boolean(state.destination);

      oBtn.classList.toggle('is-filled', hasOrigin);
      oLbl.textContent = hasOrigin ? state.origin.label : 'Откуда... (ближайший кабинет)';
      clearOriginBtn.hidden = !hasOrigin;
      originWrap.classList.toggle('has-clear', hasOrigin);

      dBtn.classList.toggle('is-filled', hasDest);
      dLbl.textContent = hasDest ? state.destination.label : 'Куда... (кабинет, туалет, выход)';
      clearDestBtn.hidden = !hasDest;
      destWrap.classList.toggle('has-clear', hasDest);
      for (const [btn, field, point] of [[oBtn, oLbl, state.origin], [dBtn, dLbl, state.destination]]) {
        btn.title = field.textContent;
        if (!point || field.scrollWidth <= field.clientWidth) continue;
        const code = findRoomRecord(point.roomId)?.room.code;
        if (code && /^\\d/.test(code)) {
          field.textContent = 'Ауд. ' + code;
          if (field.scrollWidth > field.clientWidth) field.textContent = code;
        } else if (point.roomId === 'b2-f1-entrance') {
          field.textContent = 'Вход';
        }
      }
    }

    clearOriginBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      state.origin = null;
      VogyNav.Sound?.playTick();
      recomputeRoute();

    });

    clearDestBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      state.destination = null;
      state.selectedRoom = null;
      VogyNav.Sound?.playTick();
      recomputeRoute();

    });

    function recomputeRoute(opts = {}) {
      updateRouteBarUI();
      if(state.activeCategory!=='all')renderFilterUI();
      const sheet = document.getElementById('routeSheet');
      const errBox = document.getElementById('routeErrorBox');
      const stepsList = document.getElementById('routeStepsList');

      if (!state.origin || !state.destination) {
        state.route = null;
        sheet.hidden = true;
        renderFloors();
        syncRenderer();
        return;
      }

      const result = VogyNav.Routing.findRoute(graph, campusData, state.origin, state.destination, {
        blockedIds: closures
      });

      state.route = result;
      stepsList.scrollTop = 0;
      sheet.hidden = false;
      document.getElementById('poiCardSheet').hidden = true;

      if (result.error) {
        document.getElementById('routeEtaBadge').textContent = 'Нет пути';
        document.getElementById('routeTitleText').textContent = 'Маршрут не найден';
        document.getElementById('routeDistText').textContent = 'Проверьте перекрытия';
        errBox.textContent = result.error;
        errBox.hidden = false;
        stepsList.innerHTML = '';
        VogyNav.Mascot.showTip('surprised', 'Путь перекрыт! Откройте меню перекрытий, чтобы освободить лестницу или проход.');
      } else {
        errBox.hidden = true;
        if (!opts.silent) {
          VogyNav.Sound?.playRouteReady();
        }
        document.getElementById('routeEtaBadge').textContent = result.etaText;
        document.getElementById('routeTitleText').textContent = \`\${state.origin.label} -> \${state.destination.label}\`;
        document.getElementById('routeDistText').textContent = \`\${result.totalMeters} м, пешком\`;

        stepsList.innerHTML = result.steps
          .map((s, idx) => \`
            <button type="button" class="route-step-item \${s.floor === state.floorNumber ? 'is-current' : ''}" data-step-idx="\${idx}">
              <span class="route-step-num">\${idx + 1}</span>
              <span class="route-step-body">
                \${escapeHtml(s.title)}
                <span class="route-step-sub">\${escapeHtml(s.subtitle)}</span>
              </span>
            </button>
          \`)
          .join('');

        stepsList.querySelectorAll('.route-step-item').forEach((btn) => {
          btn.addEventListener('click', () => {
            const step = result.steps[Number(btn.dataset.stepIdx)];
            if (step) switchFloor(step.floor, step.point);
          });
        });

        if (result.avoidedClosure) {
          VogyNav.Mascot.showTip('calm', 'Путь построен с учётом перекрытий.');
        }
      }

      if (result.legs?.length) {
        switchFloor(result.legs[0].floor, result.legs[0].points[0]);
      } else {
        renderFloors();
        syncRenderer();
      }

    }

    // ==================== ENLARGED VOGY POI CARD ====================
    function renderPoiSceneVisual(room) {
      const nm = String(room.name || '').toLowerCase();
      const code = room.code || '';
      let src = 'assets/illustrations/vogy-poi-study.jpg';
      let badge = code;

      if (room.atmKiosk) {
        src = 'assets/illustrations/vogy-poi-atm.jpg';
        badge = 'Сбер';
      } else if (room.category === 'dining') {
        src = 'assets/illustrations/vogy-poi-dining.jpg';
        badge = '';
      } else if (room.category === 'cloakroom') {
        src = 'assets/illustrations/vogy-poi-cloakroom.jpg';
        badge = '';
      } else if (room.category === 'entrance') {
        src = 'assets/illustrations/vogy-poi-entrance.jpg';
        badge = '';
      } else if (room.category === 'passage') {
        src = 'assets/illustrations/vogy-poi-passage.jpg';
        badge = '';
      } else if (room.category === 'security') {
        src = 'assets/illustrations/vogy-poi-security.jpg';
        badge = '';
      } else if (room.category === 'stairs' || room.shaftId === 'ol' || room.shaftId === 'vl') {
        src = 'assets/illustrations/vogy-poi-stairs.jpg';
        badge = code || 'ОЛ';
      } else if (room.category === 'restroom_f') {
        src = 'assets/illustrations/vogy-poi-wc-f.jpg';
        badge = 'Ж';
      } else if (room.category === 'restroom_m') {
        src = 'assets/illustrations/vogy-poi-wc-m.jpg';
        badge = 'М';
      } else if (room.id === 'b2-f1-mother' || /матери и реб/.test(nm)) {
        src = 'assets/illustrations/vogy-poi-mother.jpg';
        badge = '';
      } else if (/проектн|профком|студсовет|коворк/.test(nm)) {
        src = 'assets/illustrations/vogy-poi-project.jpg';
        badge = code || 'Проект';
      } else if (/компьютер|сапр|мультимед|программн|атс/.test(nm)) {
        src = 'assets/illustrations/vogy-poi-computer.jpg';
        badge = code ? \`ауд. \${code}\` : 'ПК';
      } else if (/дирекц|деканат|отдел кадров|архив|воинск|учебн.*сектор|спецчасть|ректорат/.test(nm)) {
        src = 'assets/illustrations/vogy-poi-directorate.jpg';
        badge = code ? \`каб. \${code}\` : '';
      } else if (/кафедр|преподавательск/.test(nm)) {
        src = 'assets/illustrations/vogy-poi-department.jpg';
        badge = code ? \`каб. \${code}\` : 'Кафедра';
      } else if (/склад|подсоб|хранени|оборудован.*414/.test(nm) || room.floor === 0) {
        src = 'assets/illustrations/vogy-poi-storage.jpg';
        badge = code || 'П';
      } else if (/физик|гидравлик|электро|детал.*машин|механизм|материаловед|метролог|чрезвычайн|робот/.test(nm)) {
        src = 'assets/illustrations/vogy-poi-physics.jpg';
        badge = code ? \`лаб. \${code}\` : '';
      } else if (/лаборатор|хим|био|нил/.test(nm)) {
        src = 'assets/illustrations/vogy-poi-lab.jpg';
        badge = code ? \`лаб. \${code}\` : '';
      } else {
        src = 'assets/illustrations/vogy-poi-study.jpg';
        badge = code ? \`ауд. \${code}\` : '';
      }

      return badge
        ? \`<img src="\${src}" alt="\${escapeHtml(room.name)}" /><span class="door-plaque-tag">\${escapeHtml(badge)}</span>\`
        : \`<img src="\${src}" alt="\${escapeHtml(room.name)}" />\`;
    }

    function closePoiCard(){
      document.getElementById('poiCardSheet').hidden = true;
      if(state.route)document.getElementById('routeSheet').hidden = false;
    }

    function openPoiCard(room) {
      state.selectedRoom = room;
      const b = campusData.buildings[0];
      const fl = b.floors.find((f) => f.number === room.floor);
      const isClosed = closures.includes(room.id) || (room.shaftId && closures.includes(room.shaftId));

      document.getElementById('poiTitle').textContent = room.name;
      document.getElementById('poiSubtitle').textContent = \`\${b.address}, \${fl?.title || ''}\`;
      document.getElementById('doorPreviewBox').innerHTML = renderPoiSceneVisual(room);

      const meta = [
        \`<div><span>Статус:</span> \${isClosed ? '<strong style="color:var(--accent-red)">Временно перекрыто</strong>' : 'Доступно для прохода'}</div>\`,
        room.landmark ? \`<div><span>Ориентир:</span> \${escapeHtml(room.landmark)}</div>\` : \`<div><span>Расположение:</span> \${escapeHtml(fl?.title || '')}, по центральному коридору</div>\`
      ];
      document.getElementById('poiMetaList').innerHTML = meta.join('');

      const poiSchedBox = document.getElementById('poiScheduleBox');

      poiSchedBox.hidden = true;
      host('room', {id:room.id, code:room.code});
      document.getElementById('poiCardSheet').hidden = false;
      document.getElementById('routeSheet').hidden = true;
    }

    const poiLightbox = document.getElementById('poiLightbox');
    const poiLightboxImg = document.getElementById('poiLightboxImg');
    const poiLightboxTitle = document.getElementById('poiLightboxTitle');

    function openPoiLightbox() {
      const img = document.querySelector('#doorPreviewBox img');
      if (!img || !poiLightbox) return;
      poiLightboxImg.src = img.src;
      poiLightboxImg.alt = img.alt || '';
      poiLightboxTitle.textContent = document.getElementById('poiTitle').textContent || '';
      poiLightbox.hidden = false;
    }

    document.getElementById('doorPreviewBox')?.addEventListener('click', openPoiLightbox);
    document.getElementById('doorPreviewBox')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openPoiLightbox();
      }
    });
    document.getElementById('closePoiLightboxBtn')?.addEventListener('click', () => {
      if (poiLightbox) poiLightbox.hidden = true;
    });
    poiLightbox?.addEventListener('click', (e) => {
      if (e.target === poiLightbox) poiLightbox.hidden = true;
    });

    document.getElementById('closePoiCardBtn').addEventListener('click',closePoiCard);

    document.getElementById('poiGoToBtn').addEventListener('click', () => {
      if (!state.selectedRoom) return;
      const rec = findRoomRecord(state.selectedRoom.id);
      if (!rec) return;
      state.destination = toPointFromRoomRec(rec);
      if (!state.origin) {
        const entRec = findRoomRecord('b2-f1-entrance');
        if (entRec) state.origin = toPointFromRoomRec(entRec);
      }
      recomputeRoute();
    });

    document.getElementById('poiSetStartBtn').addEventListener('click', () => {
      if (!state.selectedRoom) return;
      const rec = findRoomRecord(state.selectedRoom.id);
      if (!rec) return;
      state.origin = toPointFromRoomRec(rec);
      if (state.destination?.roomId === rec.room.id) state.destination = null;
      document.getElementById('poiCardSheet').hidden = true;
      recomputeRoute();
      VogyNav.Mascot.showTip('calm', \`Старт установлен: \${state.origin.label}. Теперь выберите цель.\`);
    });

    document.getElementById('poiShareBtn').addEventListener('click', () => {
      if (!state.selectedRoom) return;
      shareDeepLink({ targetRoomId: state.selectedRoom.id });
    });

    // ==================== NAVIGATOR SEARCH MODAL (with clear button) ====================
    const searchModal = document.getElementById('searchModal');
    const searchInput = document.getElementById('searchModalInput');
    const clearSearchInputBtn = document.getElementById('clearSearchInputBtn');
    const searchResultsHost = document.getElementById('searchResultsList');
    const searchQuickActions = document.getElementById('searchQuickActions');
    const searchModalCatRow = document.getElementById('searchModalCatRow');

    function syncSearchClearBtn() {
      if (clearSearchInputBtn) clearSearchInputBtn.hidden = !searchInput.value;
    }

    clearSearchInputBtn?.addEventListener('click', () => {
      searchInput.value = '';
      syncSearchClearBtn();
      renderSearchOptions();
      searchInput.focus();
    });

    function renderSearchCatRow() {
      if (!searchModalCatRow) return;
      searchModalCatRow.innerHTML = VogyNav.POI_CATEGORIES.map((c) => \`
        <button type="button" class="hud-pill \${(state.modalCategory || 'all') === c.id ? 'is-active' : ''}" data-mcat="\${c.id}">
          \${VogyNav.Icons.svg(c.icon, 13)}
          <span>\${c.label}</span>
        </button>
      \`).join('');
      searchModalCatRow.querySelectorAll('[data-mcat]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.modalCategory = btn.dataset.mcat;
          renderSearchCatRow();
          renderSearchOptions();
        });
      });
    }

    function openSearchModal(mode, categoryFilter = 'all') {
      setPickMode(false);
      setFiltersOpen(false);
      state.modalMode = mode;
      state.modalCategory = categoryFilter;
      searchModal.hidden = false;
      searchInput.value = '';
      syncSearchClearBtn();
      renderSearchCatRow();

      document.getElementById('searchModalTitle').textContent =
        mode === 'origin' ? 'Откуда вы идёте?' : 'Куда вам нужно?';

      if (mode === 'origin') {
        searchQuickActions.hidden = false;
        searchQuickActions.innerHTML = \`
          <button type="button" class="hud-pill" id="qaPickMapBtn">\${VogyNav.Icons.svg('locate', 14)}<span>Указать на схеме</span></button>
          <button type="button" class="hud-pill" id="qaMainEntranceBtn">\${VogyNav.Icons.svg('entrance', 14)}<span>Основной вход</span></button>
          <button type="button" class="hud-pill" id="quickRoom247Btn">\${VogyNav.Icons.svg('room', 14)}<span>У ауд. 247</span></button>
        \`;
        document.getElementById('qaPickMapBtn').addEventListener('click', () => {
          searchModal.hidden = true;
          setPickMode(true);
        });
        document.getElementById('qaMainEntranceBtn').addEventListener('click', () => {
          const rec = findRoomRecord('b2-f1-entrance');
          if (rec) {
            state.origin = toPointFromRoomRec(rec);
            switchFloor(1, state.origin);
            recomputeRoute();
          }
          searchModal.hidden = true;
        });
        document.getElementById('quickRoom247Btn').addEventListener('click', () => {
          const rec = findRoomRecord('b2-f2-247');
          if (rec) {
            state.origin = toPointFromRoomRec(rec);
            switchFloor(2, state.origin);
            recomputeRoute();
          }
          searchModal.hidden = true;
        });
      } else {
        searchQuickActions.hidden = true;
        searchQuickActions.innerHTML = '';
      }

      renderSearchOptions();
      setTimeout(() => searchInput.focus(), 40);
    }

    function renderSearchOptions() {
      syncSearchClearBtn();
      const q = searchInput.value;
      const cat = state.modalCategory || 'all';
      const hits = VogyNav.Search.search(campusData.buildings, q, { category: cat });

      if (!hits.length) {
        searchResultsHost.innerHTML = \`<p class="section-sub" style="padding:12px;">Ничего не найдено. Попробуйте: 247, 404, туалет ж, столовая, гардероб.</p>\`;
        return;
      }

      searchResultsHost.innerHTML = hits
        .map(({ room, floor }) => \`
          <button type="button" class="option-row" data-room-pick="\${escapeHtml(room.id)}">
            <div class="option-row-main">
              <div class="option-row-title">\${escapeHtml(room.name)}</div>
              <div class="option-row-sub">\${escapeHtml(floor.title)}\${room.landmark ? ', ' + escapeHtml(room.landmark) : ''}</div>
            </div>
            <span class="option-badge">\${floor.label} эт.</span>
          </button>
        \`)
        .join('');

      searchResultsHost.querySelectorAll('[data-room-pick]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const rec = findRoomRecord(btn.dataset.roomPick);
          if (!rec) return;
          if (state.modalMode === 'origin') {
            state.origin = toPointFromRoomRec(rec);
            switchFloor(rec.floor.number, state.origin);
          } else {
            state.destination = toPointFromRoomRec(rec);
            state.selectedRoom = rec.room;
            switchFloor(rec.floor.number, state.destination);
            if (!state.origin) openPoiCard(rec.room);
          }
          searchModal.hidden = true;
          recomputeRoute();
        });
      });
    }

    searchInput.addEventListener('input', renderSearchOptions);
    document.getElementById('closeSearchModalBtn').addEventListener('click', () => (searchModal.hidden = true));
    searchModal.addEventListener('click', (e) => {
      if (e.target === searchModal) searchModal.hidden = true;
    });

    document.getElementById('originBtn').addEventListener('click', () => openSearchModal('origin'));
    document.getElementById('destBtn').addEventListener('click', () => openSearchModal('dest', state.activeCategory));
    document.getElementById('cancelPickBtn').addEventListener('click', () => setPickMode(false));

    document.getElementById('swapRouteBtn').addEventListener('click', () => {
      const tmp = state.origin;
      state.origin = state.destination;
      state.destination = tmp;
      state.selectedRoom = findRoomRecord(state.destination?.roomId)?.room || null;
      recomputeRoute();
    });

    // ==================== CLOSURES MODAL ====================
    const btnClosures = document.getElementById('btnClosures');
    const closuresModal = document.getElementById('closuresModal');

    function syncClosuresButton() {
      const label = closures.length ? \`Перекрытия (\${closures.length})\` : 'Перекрытия';
      btnClosures.innerHTML = \`\${VogyNav.Icons.svg('barrier', 14)}<span>\${label}</span>\`;
      btnClosures.classList.toggle('is-warning', closures.length > 0);
    }

    function renderClosuresModal() {
      const host = document.getElementById('closuresListHost');
      host.innerHTML = campusData.presetClosures
        .map((c) => {
          const checked = closures.includes(c.id);
          return \`
            <div class="closure-row">
              <div>
                <strong>\${c.label}</strong>
                <div class="option-row-sub">\${c.reason}</div>
              </div>
              <button type="button" class="hud-pill \${checked ? 'is-warning' : ''}" data-closure-id="\${c.id}">
                \${checked ? 'Закрыто' : 'Открыто'}
              </button>
            </div>
          \`;
        })
        .join('');

      host.querySelectorAll('[data-closure-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.closureId;
          if (closures.includes(id)) closures = closures.filter((x) => x !== id);
          else closures.push(id);
          VogyNav.Storage.saveClosures(closures);
          renderClosuresModal();
          syncClosuresButton();
          syncRenderer();
          recomputeRoute();
        });
      });
    }

    btnClosures.addEventListener('click', () => {
      renderClosuresModal();
      closuresModal.hidden = false;
    });
    document.getElementById('closeClosuresBtn').addEventListener('click', () => (closuresModal.hidden = true));
    closuresModal.addEventListener('click', (e) => {
      if (e.target === closuresModal) closuresModal.hidden = true;
    });

    // ==================== RIGHT-SIDE MAP CONTROLS & ROUTE ACTIONS ====================
    document.getElementById('zoomInBtn').addEventListener('click', () => renderer.zoomBy(1.32));
    document.getElementById('zoomOutBtn').addEventListener('click', () => renderer.zoomBy(1 / 1.32));
    document.getElementById('locateOriginBtn').addEventListener('click', () => {
      if (state.origin) switchFloor(state.origin.floor, state.origin);
      else openSearchModal('origin');
    });

    let last3dClick = 0;
    toggle3DBtn.addEventListener('click', () => {
      const now = Date.now();
      const defaultYaw = renderer.mode === '2d' ? 0 : -0.22;
      const isRotated = Math.abs(renderer.targetCam.yaw - defaultYaw) > 0.08;
      if (isRotated || now - last3dClick < 350) {
        renderer.resetOrientation();
        VogyNav.Sound?.playStepOk();
        VogyNav.Mascot.showTip('calm', 'Ориентация карты сброшена к северу.');
      } else {
        const nextMode = renderer.mode === '2.5d' ? '2d' : '2.5d';
        renderer.setMode(nextMode);
        toggle3DBtn.textContent = nextMode === '2.5d' ? '3D' : '2D';
        VogyNav.Sound?.playTick();
      }
      last3dClick = now;
    });

    const toggleStepsBtn = document.getElementById('toggleStepsBtn');
    toggleStepsBtn.addEventListener('click', () => {
      state.stepsCollapsed = !state.stepsCollapsed;
      document.getElementById('routeSheet').classList.toggle('is-collapsed', state.stepsCollapsed);
      toggleStepsBtn.innerHTML = VogyNav.Icons.svg(state.stepsCollapsed ? 'chevronUp' : 'chevronDown', 15);
    });

    document.getElementById('clearRouteBtn').addEventListener('click', () => {
      state.origin = null;
      state.destination = null;
      state.selectedRoom = null;
      state.route = null;
      recomputeRoute();

    });

    document.getElementById('shareRouteBtn').addEventListener('click', () => shareDeepLink({}));


    function shareDeepLink({targetRoomId}) {
      const params = new URLSearchParams({map:'1',f:String(state.floorNumber)});
      for(const [key,pt] of [['from',state.origin],['to',state.destination]]) {
        if(targetRoomId || !pt) continue;
        if(pt.roomId) params.set(key,pt.roomId);
        else params.set(key,[pt.floor,pt.x,pt.y].join(','));
      }
      if(targetRoomId) params.set('to',targetRoomId);
      host('share',params.toString());
    }
    function switchTab(tab) {
      state.activeTab=tab;
      document.getElementById('viewStudio').hidden=tab!=='studio';
      document.getElementById('viewMap').hidden=tab!=='map';
      renderer.setActive(tab==='map');
      if(tab==='map') renderer.resize();
      syncCompanionVisibility();
    }
    VogyNav.App = {
      getActiveTab:()=>state.activeTab,
      setTourTab(tab,active){state.tourActive=active; switchTab(tab);}
    };
    const studioState = {
      sourceImage: null,
      strip: 'auto',
      draft: { width: 1000, height: 260, corridors: [{ id: 'cor-1', x: 24, y: 112, w: 952, h: 36 }], rooms: [] },
      selectedIdx: -1,
      drawMode: false,
      dragStart: null,
      dragCurrent: null
    };

    const studioCanvas = document.getElementById('studioCanvas');
    const studioCtx = studioCanvas.getContext('2d');
    const drawModeBtn = document.getElementById('drawModeBtn');
    drawModeBtn.innerHTML = \`\${VogyNav.Icons.svg('draw', 14)}<span>Нарисовать помещение</span>\`;

    function renderStudioCanvas() {
      const dw = studioState.draft.width || 1000;
      const dh = studioState.draft.height || 260;
      if (studioCanvas.width !== dw || studioCanvas.height !== dh) {
        studioCanvas.width = dw;
        studioCanvas.height = dh;
      }
      const ctx = studioCtx;
      ctx.clearRect(0, 0, dw, dh);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, dw, dh);

      if (studioState.draft.previewImage) {
        ctx.save();
        ctx.globalAlpha = 0.55;
        ctx.drawImage(studioState.draft.previewImage, 0, 0, dw, dh);
        ctx.restore();
      }

      ctx.fillStyle = 'rgba(34, 158, 237, 0.22)';
      for (const c of studioState.draft.corridors) {
        if (Array.isArray(c.poly) && c.poly.length >= 3) {
          ctx.beginPath();
          ctx.moveTo(c.poly[0].x, c.poly[0].y);
          for (let i = 1; i < c.poly.length; i++) ctx.lineTo(c.poly[i].x, c.poly[i].y);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.fillRect(c.x, c.y, c.w, c.h);
        }
      }

      const catColor = {
        room: 'rgba(56, 157, 245, 0.24)',
        stairs: 'rgba(217, 119, 6, 0.34)',
        restroom_f: 'rgba(190, 91, 133, 0.3)',
        restroom_m: 'rgba(45, 116, 184, 0.3)',
        entrance: 'rgba(47, 133, 90, 0.32)'
      };

      studioState.draft.rooms.forEach((rm, idx) => {
        const isSel = idx === studioState.selectedIdx;
        ctx.fillStyle = catColor[rm.category] || catColor.room;
        ctx.strokeStyle = isSel ? '#dc2626' : '#1d4ed8';
        ctx.lineWidth = isSel ? 3 : 1.4;
        if (Array.isArray(rm.poly) && rm.poly.length >= 3) {
          ctx.beginPath();
          ctx.moveTo(rm.poly[0].x, rm.poly[0].y);
          for (let i = 1; i < rm.poly.length; i++) ctx.lineTo(rm.poly[i].x, rm.poly[i].y);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.fillRect(rm.x, rm.y, rm.w, rm.h);
          ctx.strokeRect(rm.x, rm.y, rm.w, rm.h);
        }
        const lx = rm.labelPos ? rm.labelPos.x : rm.x + rm.w / 2;
        const ly = rm.labelPos ? rm.labelPos.y : rm.y + rm.h / 2;
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(rm.code, lx, ly);
      });

      if (studioState.dragStart && studioState.dragCurrent) {
        const x = Math.min(studioState.dragStart.x, studioState.dragCurrent.x);
        const y = Math.min(studioState.dragStart.y, studioState.dragCurrent.y);
        const w = Math.abs(studioState.dragCurrent.x - studioState.dragStart.x);
        const h = Math.abs(studioState.dragCurrent.y - studioState.dragStart.y);
        ctx.strokeStyle = '#229eed';
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, w, h);
      }

      const rooms = studioState.draft.rooms;
      const count = (cat) => rooms.filter((r) => r.category === cat).length;
      document.getElementById('studioStats').innerHTML = \`
        <span class="stat-chip">Помещений: \${count('room')}</span>
        <span class="stat-chip">Лестниц: \${count('stairs')}</span>
        <span class="stat-chip">Коридоров: \${studioState.draft.corridors.length}</span>
      \`;
    }

    function renderStudioRoomEditor() {
      const host = document.getElementById('studioRoomEditor');
      const rm = studioState.draft.rooms[studioState.selectedIdx];
      if (!rm) {
        host.innerHTML = '<p class="section-sub">Нажмите на распознанное помещение на схеме, чтобы изменить код, тип или удалить его.</p>';
        return;
      }
      host.innerHTML = \`
        <div class="form-row">
          <label class="form-field">Номер / Код
            <input type="text" id="edRoomCode" value="\${escapeHtml(rm.code)}" />
          </label>
          <label class="form-field">Тип
            <select id="edRoomCat">
              <option value="room" \${rm.category === 'room' ? 'selected' : ''}>Кабинет / Комната</option>
              <option value="stairs" \${rm.category === 'stairs' ? 'selected' : ''}>Лестница</option>
              <option value="restroom_f" \${rm.category === 'restroom_f' ? 'selected' : ''}>Туалет Ж</option>
              <option value="restroom_m" \${rm.category === 'restroom_m' ? 'selected' : ''}>Туалет М</option>
              <option value="cloakroom" \${rm.category === 'cloakroom' ? 'selected' : ''}>Гардероб</option>
              <option value="dining" \${rm.category === 'dining' ? 'selected' : ''}>Столовая</option>
              <option value="entrance" \${rm.category === 'entrance' ? 'selected' : ''}>Вход / Выход</option>
              <option value="passage" \${rm.category === 'passage' ? 'selected' : ''}>Переход</option>
            </select>
          </label>
        </div>
        <label class="form-field">Название объекта
          <input type="text" id="edRoomName" value="\${escapeHtml(rm.name)}" />
        </label>
        <button type="button" id="edDeleteRoomBtn" class="btn-secondary" style="color:var(--accent-red);">Удалить элемент</button>
      \`;

      document.getElementById('edRoomCode').addEventListener('input', (e) => {
        rm.code = e.target.value;
        renderStudioCanvas();
      });
      document.getElementById('edRoomName').addEventListener('input', (e) => {
        rm.name = e.target.value;
      });
      document.getElementById('edRoomCat').addEventListener('change', (e) => {
        rm.category = e.target.value;
        renderStudioCanvas();
      });
      document.getElementById('edDeleteRoomBtn').addEventListener('click', () => {
        studioState.draft.rooms.splice(studioState.selectedIdx, 1);
        studioState.selectedIdx = -1;
        renderStudioRoomEditor();
        renderStudioCanvas();
      });
    }

    function runBtiAnalysis() {
      if (!studioState.sourceImage) return;
      const thresh = Number(document.getElementById('btiThresholdRange').value);
      studioState.draft = VogyNav.BlueprintParser.analyzeRasterBlueprint(studioState.sourceImage, studioState.strip, thresh);
      studioState.selectedIdx = -1;
      renderStudioRoomEditor();
      renderStudioCanvas();
    }

    document.getElementById('loadSampleBtiBtn').addEventListener('click', () => {
      const key = document.getElementById('btiPresetSelect').value;
      const preset = VogyNav.BlueprintParser.BLUEPRINT_PRESETS[key];
      if (!preset) return;
      studioState.strip = preset.strip;
      const img = new Image();
      img.onload = () => {
        studioState.sourceImage = img;
        runBtiAnalysis();
        VogyNav.Mascot.showTip('wave', \`Чертёж «\${preset.label}» распознан.\`);
      };
      img.src = preset.file;
    });
    document.getElementById('reanalyzeBtn').addEventListener('click', runBtiAnalysis);

    drawModeBtn.addEventListener('click', (e) => {
      studioState.drawMode = !studioState.drawMode;
      e.currentTarget.setAttribute('aria-pressed', String(studioState.drawMode));
    });

    function studioCoords(e) {
      const rect = studioCanvas.getBoundingClientRect();
      return {
        x: Math.round(((e.clientX - rect.left) / rect.width) * studioCanvas.width),
        y: Math.round(((e.clientY - rect.top) / rect.height) * studioCanvas.height)
      };
    }

    studioCanvas.addEventListener('pointerdown', (e) => {
      const pt = studioCoords(e);
      if (studioState.drawMode) {
        studioState.dragStart = pt;
        studioState.dragCurrent = pt;
        return;
      }
      const hitIdx = studioState.draft.rooms.findIndex((r) => {
        if (pt.x < r.x || pt.x > r.x + r.w || pt.y < r.y || pt.y > r.y + r.h) return false;
        if (Array.isArray(r.poly) && r.poly.length >= 3 && VogyNav.BlueprintParser?.pointInPoly) {
          return VogyNav.BlueprintParser.pointInPoly(pt.x, pt.y, r.poly);
        }
        return true;
      });
      studioState.selectedIdx = hitIdx;
      renderStudioRoomEditor();
      renderStudioCanvas();
    });

    studioCanvas.addEventListener('pointermove', (e) => {
      if (!studioState.dragStart) return;
      studioState.dragCurrent = studioCoords(e);
      renderStudioCanvas();
    });

    studioCanvas.addEventListener('pointerup', () => {
      if (!studioState.dragStart || !studioState.dragCurrent) return;
      const x = Math.min(studioState.dragStart.x, studioState.dragCurrent.x);
      const y = Math.min(studioState.dragStart.y, studioState.dragCurrent.y);
      const w = Math.abs(studioState.dragCurrent.x - studioState.dragStart.x);
      const h = Math.abs(studioState.dragCurrent.y - studioState.dragStart.y);
      studioState.dragStart = null;
      studioState.dragCurrent = null;

      if (w >= 16 && h >= 14) {
        const nextCode = \`К-\${studioState.draft.rooms.length + 1}\`;
        studioState.draft.rooms.push({
          id: \`custom-r-\${Date.now()}\`,
          code: nextCode,
          name: \`Помещение \${nextCode}\`,
          category: 'room',
          x, y, w, h,
          landmark: 'Добавлено вручную в студии БТИ'
        });
        studioState.selectedIdx = studioState.draft.rooms.length - 1;
        renderStudioRoomEditor();
      }
      renderStudioCanvas();
    });

    document.getElementById('blueprintFileInput').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const ext = file.name.split('.').pop().toLowerCase();
      try {
        if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
          const url = URL.createObjectURL(file);
          const img = new Image();
          img.onload = () => {
            studioState.sourceImage = img;
            studioState.strip = 'auto';
            runBtiAnalysis();
            URL.revokeObjectURL(url);
          };
          img.src = url;
        } else {
          const text = await file.text();
          studioState.sourceImage = null;
          if (ext === 'svg') studioState.draft = VogyNav.BlueprintParser.parseSVGBlueprint(text);
          else if (ext === 'dxf') studioState.draft = VogyNav.BlueprintParser.parseDXFBlueprint(text);
          else studioState.draft = VogyNav.BlueprintParser.parseJSONBlueprint(text);
          studioState.selectedIdx = -1;
          renderStudioRoomEditor();
          renderStudioCanvas();
        }
      } catch (err) {
        alert(err.message || 'Не удалось обработать файл схемы');
      }
    });

    document.getElementById('publishFloorBtn').addEventListener('click', () => {
      if (!studioState.draft.rooms.length) {
        alert('Сначала загрузите схему или нарисуйте хотя бы одно помещение.');
        return;
      }
      const flNum = Number(document.getElementById('targetFloorNum').value);
      if (!Number.isInteger(flNum) || flNum < -1 || flNum > 15) return alert('Проверьте номер этажа.');
      if (VogyNav.CAMPUS_DATA.buildings[0].floors.some(f=>f.number===flNum))
        return alert('Этот этаж уже есть на основной карте. Выберите другой номер.');
      const flTitle = document.getElementById('targetFloorTitle').value.trim() || \`\${flNum} этаж\`;
      const floorObj = {
        number: flNum,
        label: flNum === 0 ? 'П' : String(flNum),
        title: flTitle,
        width: studioState.draft.width || 1000,
        height: studioState.draft.height || 260,
        customPlan: Boolean(studioState.draft.customPlan),
        buildingShell: studioState.draft.buildingShell === undefined ? null : studioState.draft.buildingShell,
        corridors: studioState.draft.corridors.map((c) => ({ ...c })),
        rooms: studioState.draft.rooms.map((rm, idx) => ({
          ...rm,
          id: \`b2-f\${flNum}-c\${idx}-\${rm.code}\`,
          buildingId: '1',
          floor: flNum
        }))
      };
      VogyNav.Storage.addCustomFloor({ buildingId: '1', floor: floorObj });
      rebuildCampusGraph();
      switchTab('map');
      switchFloor(flNum);
      VogyNav.Mascot.showTip('surprised', \`Готово! Этаж «\${flTitle}» добавлен в 2.5D-сцену.\`);
    });

    function downloadText(filename, content) {
      const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      a.click();
      URL.revokeObjectURL(a.href);
    }

    document.getElementById('exportJsonBtn').addEventListener('click', () => {
      downloadText('vogy-floor.json', JSON.stringify({
        width: studioState.draft.width,
        height: studioState.draft.height,
        corridors: studioState.draft.corridors,
        rooms: studioState.draft.rooms
      }, null, 2));
    });

    document.getElementById('exportGeoJsonBtn').addEventListener('click', () => {
      downloadText('vogy-floor.geojson', VogyNav.BlueprintParser.exportAsGeoJSON(studioState.draft));
    });

    document.getElementById('studioBackBtn')?.addEventListener('click', () => switchTab('map'));
    document.getElementById('resetCustomFloorsBtn')?.addEventListener('click', () => {
      VogyNav.Storage.clearCustomFloors();
      rebuildCampusGraph();
      VogyNav.Mascot.showTip('calm', 'Добавленные этажи сброшены к исходному плану БТИ.');
    });

    if (vogyCompanionCanvas && VogyNav.MascotAnimator) {
      companionAnim = VogyNav.MascotAnimator.create(vogyCompanionCanvas);
      companionAnim.setPose('calm');
      companionAnim.attachPettingHandlers({
        onQuickTap() {
          VogyNav.Sound?.unlock();
          companionAnim.hop(0.65);
          companionAnim.pet();
          VogyNav.Sound?.playFoxGreet?.('wave');
        }
      });
      vogyCompanionCanvas.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          VogyNav.Sound?.unlock();
          companionAnim.pet();
          VogyNav.Sound?.playPetStroke(1);
        }
      });
    }

    const overlays = ['searchModal','closuresModal','poiLightbox','vogyOnboarding','poiCardSheet','routeSheet'];
    const fitControls=new ResizeObserver(()=>{
      const height=Math.max(document.getElementById('routeSheet').offsetHeight,document.getElementById('poiCardSheet').offsetHeight);
      renderer.setSheetHeight(height);
      positionCompanion();
      document.getElementById('viewMap').style.setProperty('--sheet-height',height+'px');
    });
    for(const id of ['routeSheet','poiCardSheet'])fitControls.observe(document.getElementById(id));
    const observer = new MutationObserver(syncCompanionVisibility);
    for(const id of overlays) observer.observe(document.getElementById(id),{attributes:true,attributeFilter:['hidden']});
    window.addEventListener('resize',syncCompanionVisibility);
    window.addEventListener('resize',updateRouteBarUI);

    function readPoint(value) {
      const match = resolveRoomQueryParam(value);
      if(match) return toPointFromRoomRec(match);
      if(!value) return null;
      const coords=value.split(',').map(Number);
      const [floor,x,y]=coords;
      if(coords.length!==3 || !coords.every(Number.isFinite) || !campusData.buildings[0].floors.some(f=>f.number===floor)) return null;
      return {buildingId:'1',floor,x,y,label:'Точка на схеме'};
    }

    function openTarget({id,link,command}) {
      switchTab(command==='studio'?'studio':'map');
      if(command==='studio'){ renderStudioCanvas(); return; }
      if(command==='tour'){
        setPickMode(false);
        setFiltersOpen(false);
        for(const key of overlays)document.getElementById(key).hidden=true;
        VogyNav.Mascot.openTour();
        return;
      }
      if(!id && !link) return;
      if(state.tourActive) VogyNav.Mascot.closeTour();
      setPickMode(false);
      for(const key of overlays) document.getElementById(key).hidden = true;
      setFiltersOpen(false);
      const params = new URLSearchParams(link || '');
      const rec = findRoomRecord(id);
      if(id && !rec) return;
      state.destination = rec ? toPointFromRoomRec(rec) : readPoint(params.get('to')||params.get('room'));
      state.origin = rec ? (state.origin || toPointFromRoomRec(findRoomRecord('b2-f1-entrance'))) : readPoint(params.get('from'));
      state.selectedRoom = findRoomRecord(state.destination?.roomId)?.room || null;
      recomputeRoute();
      // У ссылки на маршрут уже выбран первый шаг. Одиночная ссылка ведёт к кабинету.
      if (link && state.route?.legs?.length) return;
      if(state.destination) {
        switchFloor(state.destination.floor,state.destination);
        if(!state.origin && state.selectedRoom) openPoiCard(state.selectedRoom);
      } else if(params.has('f')) switchFloor(Number(params.get('f')));
    }

    VogyNav.map = {
      openTarget,
      configure({theme,background,active,companion,sound}) {
        document.documentElement.dataset.theme=theme;
        document.documentElement.dataset.background=background;
        mapActive=active;
        if(!active && state.tourActive) VogyNav.Mascot.closeTour();
        prefs.companionVisible=companion;
        VogyNav.Storage.savePrefs({soundEnabled:sound,companionVisible:companion});
        renderer.setActive(active && state.activeTab==='map');
        syncCompanionVisibility();
      },
      showRoomLessons(id,date,rows) {
        if(id!==state.selectedRoom?.id) return;
        const box=document.getElementById('poiScheduleBox');
        box.hidden=!rows.length;
        box.replaceChildren();
        if(!rows.length) return;
        const heading=document.createElement('div');
        heading.className='poi-schedule-head';
        heading.textContent='Пары в ауд. '+state.selectedRoom.code+' ('+date+'):';
        box.append(heading);
        for(const row of rows) {
          const item=document.createElement('div');
          item.className='poi-schedule-item';
          for(const [i,text] of [row.timeStart,row.subject,row.groupName].entries()) {
            const field=document.createElement(i===0?'strong':'span');
            field.textContent=text || '';
            field.title=field.textContent;
            item.append(field);
          }
          box.append(item);
        }
      },
      tip(text) { VogyNav.Mascot.showTip('calm',text); },
      tourIfNew() { if(!prefs.onboardingDone) VogyNav.Mascot.openTour(); }
    };
    renderFloors();
    renderFilterUI();
    syncClosuresButton();
    syncRenderer();
    updateRouteBarUI();
    VogyNav.Mascot.init();
    renderStudioCanvas();
    syncCompanionVisibility();
  };
})(window);
`,U=`(function (global) {\r
  'use strict';\r
\r
  const VogyNav = (global.VogyNav = global.VogyNav || {});\r
\r
  // Navigator tour for Desktop (>= 1100px: Navigator + Schedule + Calendar + Settings)\r
  const DESKTOP_TOUR_STEPS = [\r
    {\r
      id: 'desk-welcome',\r
      tab: 'map',\r
      target: null,\r
      pose: 'wave',\r
      mood: 'wave',\r
      title: 'Привет! Я Воги (ПК-версия)',\r
      text: 'Я твой песец-помощник по 2.5D-карте Корпуса № 1 и расписанию ВоГУ! Двигай карту левой кнопкой мыши, вращай правой и масштабируй колёсиком.',\r
      hint: 'Меня можно погладить: зажми левую кнопку мыши и поводи курсором',\r
      nextLabel: 'Начать'\r
    },\r
    {\r
      id: 'desk-route-bar',\r
      tab: 'map',\r
      target: '.route-bar',\r
      pose: 'point',\r
      mood: 'wave',\r
      title: 'Поиск маршрута и быстрая очистка',\r
      text: 'Выбери «Откуда» и «Куда» по номеру кабинета, туалету Ж/М, столовой или переходу. Крестик внутри поля очищает только выбранную точку.',\r
      hint: null,\r
      nextLabel: 'Далее'\r
    },\r
    {\r
      id: 'desk-filters',\r
      tab: 'map',\r
      target: '#constraintsAndCategories',\r
      tightChildren: true,\r
      pose: 'think',\r
      mood: 'calm',\r
      title: 'Фильтры и перекрытия',\r
      text: '«Фильтры» подсвечивают нужные категории и ведут к ближайшему объекту, а «Перекрытия» автоматически строят обход закрытых лестниц.',\r
      hint: null,\r
      nextLabel: 'Далее'\r
    },\r
    {\r
      id: 'desk-controls',\r
      tab: 'map',\r
      target: '.map-right-stack',\r
      pose: 'point',\r
      mood: 'surprised',\r
      title: 'Этажи, зум и 3D-компас',\r
      text: 'Справа переключаются этажи от П до 4-го и масштаб. Кнопка 3D/2D меняет наклон, а клик при повороте возвращает карту на север.',\r
      hint: 'Синяя точка показывает этажи активного маршрута',\r
      nextLabel: 'Готово'\r
    },\r
  ];\r
\r
  // Navigator tour for Mobile (< 1100px: Touch Navigator + Schedule + Calendar + Settings)\r
  const MOBILE_TOUR_STEPS = [\r
    {\r
      id: 'mob-welcome',\r
      tab: 'map',\r
      target: null,\r
      pose: 'wave',\r
      mood: 'wave',\r
      title: 'Привет! Я Воги',\r
      text: 'Я твой песец-помощник по Корпусу № 1 и расписанию ВоГУ! Двигай 2.5D-карту пальцем, приближай щипком и вращай двумя пальцами.',\r
      hint: 'Зажми и поводи пальцем по мне, чтобы погладить',\r
      nextLabel: 'Начать'\r
    },\r
    {\r
      id: 'mob-route-bar',\r
      tab: 'map',\r
      target: '.route-bar',\r
      pose: 'point',\r
      mood: 'wave',\r
      title: 'Откуда и куда',\r
      text: 'Задай старт по кабинету или касанием по плану, а финиш по номеру, туалету Ж/М или столовой. Крестик очищает только выбранное поле.',\r
      hint: null,\r
      nextLabel: 'Далее'\r
    },\r
    {\r
      id: 'mob-filters',\r
      tab: 'map',\r
      target: '#constraintsAndCategories',\r
      tightChildren: true,\r
      pose: 'think',\r
      mood: 'calm',\r
      title: 'Фильтры и перекрытия',\r
      text: '«Фильтры» подсвечивают нужные места и строят путь к ближайшему. В «Перекрытиях» отмечай закрытые лестницы и переходы.',\r
      hint: null,\r
      nextLabel: 'Далее'\r
    },\r
    {\r
      id: 'mob-controls',\r
      tab: 'map',\r
      target: '.map-right-stack',\r
      pose: 'point',\r
      mood: 'surprised',\r
      title: 'Этажи и 3D-компас',\r
      text: 'Справа переключаются этажи без сброса твоего масштаба! Кнопка 3D/2D меняет наклон, а нажатие при повороте возвращает север.',\r
      hint: 'Синяя точка показывает этажи маршрута',\r
      nextLabel: 'Готово'\r
    },\r
  ];\r
\r
  const CURRENT_TOUR_VERSION = 2;\r
\r
  let activeSteps = MOBILE_TOUR_STEPS;\r
  let stepIdx = 0;\r
  let toastTimer = null;\r
  let typeTimer = null;\r
  let charPos = 0;\r
  let fullText = '';\r
  let currentMood = 'wave';\r
  let tourAnim = null;\r
  let returnTab = 'map';\r
  let pendingGreetOnGesture = false;\r
\r
  function isDesktopMode() {\r
    return window.innerWidth >= 1100;\r
  }\r
\r
  function resolvePoseSrc(poseKey) {\r
    const map = {\r
      wave: 'assets/mascot/vogy-wave.webp',\r
      calm: 'assets/mascot/vogy-calm.webp',\r
      surprised: 'assets/mascot/vogy-surprised.webp'\r
    };\r
    return map[poseKey] || map.calm;\r
  }\r
\r
  function triggerAvatarAnim(el, animClass) {\r
    if (!el || !animClass) return;\r
    el.classList.remove('anim-hop', 'anim-pop', 'anim-pet');\r
    void el.offsetWidth;\r
    el.classList.add(animClass);\r
  }\r
\r
  function ensureTourAnim() {\r
    if (!tourAnim && VogyNav.MascotAnimator) {\r
      const canvas = document.getElementById('vogyTourCanvas');\r
      if (canvas) tourAnim = VogyNav.MascotAnimator.create(canvas);\r
    }\r
    return tourAnim;\r
  }\r
\r
  function stopTyping(finishAll = false) {\r
    if (typeTimer) {\r
      clearInterval(typeTimer);\r
      typeTimer = null;\r
    }\r
    const txtEl = document.getElementById('vogyTourText');\r
    const caretEl = document.getElementById('vogyTourCaret');\r
    if (finishAll && txtEl) txtEl.textContent = fullText;\r
    if (caretEl) caretEl.hidden = true;\r
    ensureTourAnim()?.setSpeaking(false);\r
  }\r
\r
  function startTyping(text, mood) {\r
    stopTyping(false);\r
    fullText = text;\r
    currentMood = mood || 'wave';\r
    charPos = 0;\r
    const txtEl = document.getElementById('vogyTourText');\r
    const caretEl = document.getElementById('vogyTourCaret');\r
    if (!txtEl) return;\r
\r
    const unlocked = VogyNav.Sound?.unlock();\r
    const voiced = VogyNav.Sound?.playFoxGreet?.(currentMood);\r
    pendingGreetOnGesture = !unlocked || !voiced;\r
\r
    const anim = ensureTourAnim();\r
    anim?.setSpeaking(true);\r
\r
    txtEl.textContent = '';\r
    if (caretEl) caretEl.hidden = false;\r
\r
    // Lively mouth animation synced to text reveal, paired with soft natural fox greet per step\r
    typeTimer = setInterval(() => {\r
      charPos += 1;\r
      const ch = fullText[charPos - 1] || '';\r
      txtEl.textContent = fullText.slice(0, charPos);\r
      if (ch && !/[\\s.,:;()-]/.test(ch)) {\r
        const isVowelOrPunct = /[аеёиоуыэюяaeiouy!?]/i.test(ch);\r
        if (isVowelOrPunct || charPos % 3 === 1) {\r
          anim?.pulseSyllable();\r
        }\r
      }\r
\r
      if (charPos >= fullText.length) {\r
        stopTyping(true);\r
      }\r
    }, 22);\r
  }\r
\r
  function syncSoundButton() {\r
    const btn = document.getElementById('tourSoundBtn');\r
    if (!btn) return;\r
    const on = VogyNav.Sound ? VogyNav.Sound.isEnabled() : true;\r
    btn.innerHTML = VogyNav.Icons.svg(on ? 'soundOn' : 'soundOff', 15);\r
    btn.setAttribute('aria-pressed', String(on));\r
  }\r
\r
  function aimMascotAtRect(anim, step, rect) {\r
    if (!anim) return;\r
    anim.setPose(step.pose);\r
    if (!rect) return;\r
    const tx = rect.left + rect.width / 2;\r
    const ty = rect.top + rect.height / 2;\r
    if (step.pose === 'point') {\r
      anim.aimAt(tx, ty);\r
    } else {\r
      anim.lookAtPoint(tx, ty);\r
    }\r
  }\r
\r
  // Compute tight visible bounding box around buttons so spotlights NEVER stretch across empty container margins!\r
  function getTightTargetRect(el, step) {\r
    if (step?.tightChildren) {\r
      const kids = [...el.children].filter((k) => {\r
        if (k.hidden) return false;\r
        const st = getComputedStyle(k);\r
        if (st.display === 'none' || st.visibility === 'hidden') return false;\r
        const kr = k.getBoundingClientRect();\r
        return kr.width > 1 && kr.height > 1;\r
      });\r
      if (kids.length) {\r
        let minL = Infinity, minT = Infinity, maxR = -Infinity, maxB = -Infinity;\r
        for (const k of kids) {\r
          const kr = k.getBoundingClientRect();\r
          if (kr.left < minL) minL = kr.left;\r
          if (kr.top < minT) minT = kr.top;\r
          if (kr.right > maxR) maxR = kr.right;\r
          if (kr.bottom > maxB) maxB = kr.bottom;\r
        }\r
        if (Number.isFinite(minL)) {\r
          return { left: minL, top: minT, right: maxR, bottom: maxB, width: maxR - minL, height: maxB - minT };\r
        }\r
      }\r
    }\r
    const r = el.getBoundingClientRect();\r
    // Clamp giant scrollable content hosts to viewport height cleanly\r
    const clampedTop = Math.max(8, r.top);\r
    const clampedBottom = Math.min(window.innerHeight - 255, r.bottom);\r
    if (step?.id === 'desk-sched-week' && r.height > window.innerHeight * 0.62) {\r
      return {\r
        left: r.left,\r
        top: clampedTop,\r
        right: r.right,\r
        bottom: Math.max(clampedTop + 160, clampedBottom),\r
        width: r.width,\r
        height: Math.max(160, clampedBottom - clampedTop)\r
      };\r
    }\r
    return r;\r
  }\r
\r
  function positionCoachmark(step) {\r
    const layer = document.getElementById('vogyOnboarding');\r
    const spotlight = document.getElementById('tourSpotlight');\r
    const pointer = document.getElementById('tourPointer');\r
    const stage = document.getElementById('tourCard');\r
    if (!layer || !spotlight || !pointer || !stage) return;\r
\r
    const anim = ensureTourAnim();\r
    stage.classList.remove('is-above-nav', 'is-clear-right', 'is-clear-sidebar');\r
\r
    if (isDesktopMode()) {\r
      stage.classList.add('is-clear-sidebar');\r
    }\r
\r
    if (!step?.target) {\r
      layer.classList.remove('has-target');\r
      spotlight.hidden = true;\r
      pointer.hidden = true;\r
      aimMascotAtRect(anim, step, null);\r
      return;\r
    }\r
\r
    const el = document.querySelector(step.target);\r
    if (!el || el.offsetParent === null) {\r
      layer.classList.remove('has-target');\r
      spotlight.hidden = true;\r
      pointer.hidden = true;\r
      aimMascotAtRect(anim, step, null);\r
      return;\r
    }\r
\r
    const r = getTightTargetRect(el, step);\r
    const pad = 6;\r
    layer.classList.add('has-target');\r
    spotlight.hidden = false;\r
    spotlight.style.left = \`\${Math.round(r.left - pad)}px\`;\r
    spotlight.style.top = \`\${Math.round(r.top - pad)}px\`;\r
    spotlight.style.width = \`\${Math.round(r.width + pad * 2)}px\`;\r
    spotlight.style.height = \`\${Math.round(r.height + pad * 2)}px\`;\r
\r
    const isSidebarTarget = Boolean(el.closest('#desktopSidebar'));\r
    const isBottomTarget = Boolean(el.closest('#bottomNav')) || r.bottom > window.innerHeight - 130;\r
    const isRightControls = step.id === 'desk-controls' || step.id === 'mob-controls';\r
\r
    if (isBottomTarget && !isSidebarTarget) {\r
      stage.classList.add('is-above-nav');\r
    } else if (isRightControls && !isDesktopMode()) {\r
      stage.classList.add('is-clear-right');\r
    }\r
\r
    pointer.hidden = false;\r
    if (isSidebarTarget) {\r
      pointer.innerHTML = VogyNav.Icons.svg('chevronLeft', 15);\r
      pointer.style.left = \`\${Math.round(r.right + 10)}px\`;\r
      pointer.style.top = \`\${Math.round(r.top + r.height / 2 - 14)}px\`;\r
    } else if (isRightControls) {\r
      pointer.innerHTML = VogyNav.Icons.svg('chevronRight', 15);\r
      pointer.style.left = \`\${Math.round(r.left - 36)}px\`;\r
      pointer.style.top = \`\${Math.round(r.top + r.height / 2 - 14)}px\`;\r
    } else if (isBottomTarget) {\r
      pointer.innerHTML = VogyNav.Icons.svg('chevronDown', 15);\r
      pointer.style.left = \`\${Math.round(r.left + r.width / 2 - 14)}px\`;\r
      pointer.style.top = \`\${Math.round(r.top - 34)}px\`;\r
    } else {\r
      pointer.innerHTML = VogyNav.Icons.svg('chevronUp', 15);\r
      pointer.style.left = \`\${Math.round(r.left + r.width / 2 - 14)}px\`;\r
      pointer.style.top = \`\${Math.round(r.bottom + 8)}px\`;\r
    }\r
\r
    aimMascotAtRect(anim, step, r);\r
  }\r
\r
  function advanceTour() {\r
    VogyNav.Sound?.unlock();\r
    VogyNav.Sound?.playStepOk();\r
    if (stepIdx < activeSteps.length - 1) {\r
      stepIdx += 1;\r
      renderTourStep();\r
    } else {\r
      VogyNav.Mascot.closeTour();\r
    }\r
  }\r
\r
  function stepBackTour() {\r
    VogyNav.Sound?.unlock();\r
    VogyNav.Sound?.playTick();\r
    if (stepIdx > 0) {\r
      stepIdx -= 1;\r
      renderTourStep();\r
    }\r
  }\r
\r
  function renderTourStep() {\r
    const layer = document.getElementById('vogyOnboarding');\r
    if (!layer) return;\r
\r
    const step = activeSteps[stepIdx];\r
    // Seamlessly switch between Navigator, Schedule, and Calendar tabs to demonstrate EVERY section!\r
    if (step.tab && VogyNav.App?.setTourTab) {\r
      VogyNav.App.setTourTab(step.tab, true);\r
    }\r
\r
    const anim = ensureTourAnim();\r
    anim?.fit();\r
\r
    const deviceTag = document.getElementById('vogyTourDeviceTag');\r
    if (deviceTag) {\r
      deviceTag.textContent = isDesktopMode() ? 'ПК-режим' : 'Мобильный режим';\r
    }\r
\r
    document.getElementById('vogyTourTitle').textContent = step.title;\r
    const hintEl = document.getElementById('vogyTourHint');\r
    if (hintEl) {\r
      hintEl.textContent = step.hint || '';\r
      hintEl.hidden = !step.hint;\r
    }\r
\r
    const badge = document.getElementById('vogyTourStepBadge');\r
    if (badge) badge.textContent = \`\${stepIdx + 1} / \${activeSteps.length}\`;\r
\r
    const dotsEl = document.getElementById('vogyTourDots');\r
    dotsEl.innerHTML = activeSteps.map((_, i) => \`<span class="vogy-dot \${i === stepIdx ? 'is-active' : ''}"></span>\`).join('');\r
\r
    const prevBtn = document.getElementById('vogyTourPrev');\r
    if (prevBtn) prevBtn.hidden = stepIdx === 0;\r
\r
    const nextBtn = document.getElementById('vogyTourNext');\r
    if (nextBtn) nextBtn.textContent = step.nextLabel || 'Далее';\r
\r
    syncSoundButton();\r
    // Wait a frame after tab switch so DOM layout & bounding rects settle cleanly\r
    requestAnimationFrame(() => {\r
      positionCoachmark(step);\r
      setTimeout(() => positionCoachmark(step), 80);\r
    });\r
    if (step.pose !== 'surprised' && step.pose !== 'celebrate') {\r
      anim?.hop(0.45);\r
    }\r
    startTyping(step.text, step.mood);\r
  }\r
\r
  VogyNav.Mascot = {\r
    resolvePoseSrc,\r
    triggerAvatarAnim,\r
\r
    init() {\r
      const skipBtn = document.getElementById('vogyTourSkip');\r
      const prevBtn = document.getElementById('vogyTourPrev');\r
      const nextBtn = document.getElementById('vogyTourNext');\r
      const toastClose = document.getElementById('vogyToastClose');\r
      const bubble = document.getElementById('vogyTourBubble');\r
      const soundBtn = document.getElementById('tourSoundBtn');\r
      const tourCanvas = document.getElementById('vogyTourCanvas');\r
\r
      skipBtn?.addEventListener('click', () => {\r
        VogyNav.Sound?.unlock();\r
        VogyNav.Sound?.playTick();\r
        this.closeTour();\r
      });\r
      prevBtn?.addEventListener('click', stepBackTour);\r
      nextBtn?.addEventListener('click', advanceTour);\r
      bubble?.addEventListener('click', () => {\r
        if (typeTimer) stopTyping(true);\r
      });\r
      if (tourCanvas) {\r
        ensureTourAnim()?.attachPettingHandlers({});\r
      }\r
      soundBtn?.addEventListener('click', () => {\r
        if (!VogyNav.Sound) return;\r
        const next = !VogyNav.Sound.isEnabled();\r
        VogyNav.Sound.setEnabled(next);\r
        syncSoundButton();\r
        global.dispatchEvent(new CustomEvent('vogy:sound-change', { detail: { enabled: next } }));\r
      });\r
      toastClose?.addEventListener('click', () => {\r
        document.getElementById('vogyToast').hidden = true;\r
      });\r
\r
      window.addEventListener('resize', () => {\r
        const layer = document.getElementById('vogyOnboarding');\r
        if (layer && !layer.hidden) {\r
          const wanted = isDesktopMode() ? DESKTOP_TOUR_STEPS : MOBILE_TOUR_STEPS;\r
          if (wanted !== activeSteps) {\r
            activeSteps = wanted;\r
            stepIdx = Math.min(stepIdx, activeSteps.length - 1);\r
            renderTourStep();\r
          } else {\r
            positionCoachmark(activeSteps[stepIdx]);\r
          }\r
        }\r
      });\r
\r
      const playDeferredGreet = () => {\r
        if (!pendingGreetOnGesture) return;\r
        pendingGreetOnGesture = false;\r
        const layer = document.getElementById('vogyOnboarding');\r
        if (layer && !layer.hidden) {\r
          VogyNav.Sound?.unlock();\r
          VogyNav.Sound?.playFoxGreet?.(currentMood);\r
        }\r
      };\r
      global.addEventListener('pointerdown', playDeferredGreet, { passive: true });\r
      global.addEventListener('keydown', playDeferredGreet, { passive: true });\r
\r
    },\r
\r
    openTour() {\r
      const layer = document.getElementById('vogyOnboarding');\r
      if (!layer) return;\r
      returnTab = VogyNav.App?.getActiveTab ? VogyNav.App.getActiveTab() : 'map';\r
      activeSteps = isDesktopMode() ? DESKTOP_TOUR_STEPS : MOBILE_TOUR_STEPS;\r
      stepIdx = 0;\r
      layer.hidden = false;\r
      global.dispatchEvent(new CustomEvent('vogy:tour-state', { detail: { open: true } }));\r
      ensureTourAnim()?.fit();\r
      renderTourStep();\r
    },\r
\r
    closeTour() {\r
      stopTyping(false);\r
      pendingGreetOnGesture = false;\r
      const layer = document.getElementById('vogyOnboarding');\r
      if (layer) layer.hidden = true;\r
      VogyNav.Storage.savePrefs({ onboardingDone: true, onboardingVersion: CURRENT_TOUR_VERSION });\r
      global.dispatchEvent(new CustomEvent('vogy:tour-state', { detail: { open: false } }));\r
      if (returnTab && VogyNav.App?.setTourTab) {\r
        VogyNav.App.setTourTab(returnTab, false);\r
      }\r
    },\r
\r
    showTip(poseKey, text, durationMs = 4600) {\r
      const toast = document.getElementById('vogyToast');\r
      const img = document.getElementById('vogyToastImg');\r
      const txt = document.getElementById('vogyToastText');\r
      if (!toast || !img || !txt) return;\r
\r
      img.src = resolvePoseSrc(poseKey);\r
      txt.textContent = text;\r
      toast.hidden = false;\r
\r
      if (toastTimer) clearTimeout(toastTimer);\r
      toastTimer = setTimeout(() => {\r
        toast.hidden = true;\r
      }, durationMs);\r
    }\r
  };\r
})(window);\r
`,G=`(function (global) {\r
  'use strict';\r
\r
  const VogyNav = (global.VogyNav = global.VogyNav || {});\r
\r
  function cssVar(name, fallback) {\r
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;\r
  }\r
\r
  function loadSprite(src) {\r
    const img = new Image();\r
    img.src = src;\r
    return img;\r
  }\r
\r
  class Renderer25D {\r
    constructor(canvas, callbacks = {}) {\r
      this.canvas = canvas;\r
      this.ctx = canvas.getContext('2d');\r
      this.callbacks = callbacks;\r
\r
      this.floor = null;\r
      this.building = null;\r
      this.routeLeg = null;\r
      this.origin = null;\r
      this.destination = null;\r
      this.selectedRoomId = null;\r
      this.highlightCategory = 'all';\r
      this.blockedIds = new Set();\r
      this.pickMode = false;\r
\r
      this.mode = '2.5d';\r
      this.cam = { x: 420, y: 126, zoom: 1.0, yaw: -0.22, pitch: 0.54 };\r
      this.targetCam = { x: 420, y: 126, zoom: 1.0, yaw: -0.22, pitch: 0.54 };\r
      this._lastYaw = null;\r
\r
      this.width = canvas.clientWidth || 800;\r
      this.height = canvas.clientHeight || 600;\r
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);\r
\r
      this.pointers = new Map();\r
      this.gesture = null;\r
      this.portalHitAreas = [];\r
      this.dashOffset = 0;\r
      this.timeTick = 0;\r
      this._wasNewYear = false;\r
      this.nyIntro = 0;\r
      this._bowKeys = new Set();\r
\r
      // Multi-depth snowflakes for New Year theme\r
      this.snowflakes = Array.from({ length: 48 }, (_, i) => ({\r
        x: ((i * 197) % 1000) / 1000,\r
        y: ((i * 313) % 1000) / 1000,\r
        r: 1.2 + (i % 4) * 0.65,\r
        speed: 0.0007 + (i % 5) * 0.00032,\r
        drift: (i % 2 === 0 ? 1 : -1) * (0.00018 + (i % 3) * 0.00008),\r
        crystal: i % 7 === 0\r
      }));\r
\r
      this._resizeObserver = new ResizeObserver(() => this.resize());\r
      this._resizeObserver.observe(canvas);\r
      this.resize();\r
      this._bindEvents();\r
      this._startLoop();\r
    }\r
\r
    resize() {\r
      const rect = this.canvas.getBoundingClientRect();\r
      this.width = Math.max(300, rect.width || window.innerWidth);\r
      this.height = Math.max(300, rect.height || window.innerHeight);\r
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);\r
      this.canvas.width = Math.round(this.width * this.dpr);\r
      this.canvas.height = Math.round(this.height * this.dpr);\r
    }\r
\r
    setData({ building, floor, routeLeg, origin, destination, selectedRoomId, highlightCategory, blockedIds }) {\r
      const isInitial = !this.floor;\r
      const buildingChanged = this.building?.id !== building.id;\r
      const layoutKindChanged = !isInitial && (Boolean(this.floor.customPlan) !== Boolean(floor.customPlan));\r
      const floorChanged = isInitial || this.floor.number !== floor.number || buildingChanged;\r
      this.building = building;\r
      this.floor = floor;\r
      this.routeLeg = routeLeg || null;\r
      this.origin = origin || null;\r
      this.destination = destination || null;\r
      this.selectedRoomId = selectedRoomId || null;\r
      this.highlightCategory = highlightCategory || 'all';\r
      this.blockedIds = new Set(blockedIds || []);\r
\r
      if (floorChanged) {\r
        this.nyIntro = 0;\r
        // Preserve user's camera zoom & pan when switching floors of the same building (fixes mobile zoom-out!)\r
        if (isInitial || buildingChanged || layoutKindChanged) {\r
          this.fitToFloor(true);\r
        }\r
      }\r
    }\r
\r
    setMode(mode) {\r
      this.mode = mode;\r
      if (mode === '2d') {\r
        this.targetCam.pitch = 0;\r
        this.targetCam.yaw = 0;\r
      } else {\r
        this.targetCam.pitch = 0.54;\r
        if (Math.abs(this.targetCam.yaw) < 0.02) this.targetCam.yaw = -0.22;\r
      }\r
    }\r
\r
    resetOrientation() {\r
      if (this.mode === '2d') {\r
        this.targetCam.yaw = 0;\r
        this.targetCam.pitch = 0;\r
      } else {\r
        this.targetCam.yaw = -0.22;\r
        this.targetCam.pitch = 0.54;\r
      }\r
      this.fitToFloor(false);\r
    }\r
\r
    setPickMode(enabled) {\r
      this.pickMode = Boolean(enabled);\r
      this.canvas.classList.toggle('is-picking', this.pickMode);\r
    }\r
\r
    _floorBounds() {\r
      if (!this.floor) return { minX: 0, minY: 0, maxX: 1000, maxY: 260 };\r
      const shell = this.floor.customPlan ? null : this.floor.buildingShell;\r
      if (shell) {\r
        return {\r
          minX: 0,\r
          minY: 0,\r
          maxX: this.floor.width || 1250,\r
          maxY: this.floor.height || 270\r
        };\r
      }\r
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;\r
      const expandPt = (px, py) => {\r
        if (px < minX) minX = px;\r
        if (py < minY) minY = py;\r
        if (px > maxX) maxX = px;\r
        if (py > maxY) maxY = py;\r
      };\r
      for (const c of this.floor.corridors || []) {\r
        if (Array.isArray(c.poly) && c.poly.length) {\r
          c.poly.forEach((p) => expandPt(p.x, p.y));\r
        } else {\r
          expandPt(c.x, c.y);\r
          expandPt(c.x + c.w, c.y + c.h);\r
        }\r
      }\r
      for (const r of this.floor.rooms || []) {\r
        if (Array.isArray(r.poly) && r.poly.length) {\r
          r.poly.forEach((p) => expandPt(p.x, p.y));\r
        } else {\r
          expandPt(r.x, r.y);\r
          expandPt(r.x + r.w, r.y + r.h);\r
        }\r
      }\r
      if (!Number.isFinite(minX)) {\r
        return { minX: 0, minY: 0, maxX: this.floor.width || 1000, maxY: this.floor.height || 260 };\r
      }\r
      return { minX, minY, maxX, maxY };\r
    }\r
\r
    fitToFloor(immediate = false) {\r
      if (!this.floor) return;\r
      const b = this._floorBounds();\r
      const fw = Math.max(120, b.maxX - b.minX);\r
      const fh = Math.max(120, b.maxY - b.minY);\r
      const isCompact = this.width < 700;\r
      const padX = isCompact ? 64 : 150;\r
      const padY = 200;\r
      const zoomX = (this.width - padX) / fw;\r
      const zoomY = (this.height - padY) / (fh * (this.mode === '2.5d' ? 0.85 : 1));\r
      let zoom = Math.max(0.42, Math.min(1.85, Math.min(zoomX, zoomY)));\r
\r
      if (isCompact && !this.floor.customPlan) {\r
        // Keep Corpus 1 comfortably readable on mobile phones instead of shrinking 120m into a thin strip\r
        zoom = Math.max(0.92, zoom);\r
        this.targetCam.x = 395;\r
        this.targetCam.y = 128;\r
      } else {\r
        this.targetCam.x = (b.minX + b.maxX) / 2;\r
        this.targetCam.y = (b.minY + b.maxY) / 2;\r
      }\r
      this.targetCam.zoom = zoom;\r
      if (immediate) Object.assign(this.cam, this.targetCam);\r
    }\r
\r
    focusPoint(wx, wy, zoom = 1.45) {\r
      this.targetCam.x = wx;\r
      this.targetCam.y = wy;\r
      if (zoom) this.targetCam.zoom = Math.max(this.targetCam.zoom, zoom);\r
    }\r
\r
    zoomBy(factor, screenPt) {\r
      const pt = screenPt || { x: this.width / 2, y: this.centerY };\r
      const before = this.screenToWorld(pt.x, pt.y, this.targetCam);\r
      const nextZoom = Math.max(0.35, Math.min(4.2, this.targetCam.zoom * factor));\r
      this.targetCam.zoom = nextZoom;\r
      const after = this.screenToWorld(pt.x, pt.y, this.targetCam);\r
      this.targetCam.x += before.x - after.x;\r
      this.targetCam.y += before.y - after.y;\r
    }\r
\r
    setSheetHeight(height) {\r
      // Keep the focused room above a sheet on phones. Apply the same offset to hit testing.\r
      this.sheetHeight = height;\r
    }\r
\r
    get centerY() {\r
      if(window.innerWidth>=1100 || !this.sheetHeight) return this.height/2;\r
      return Math.max(130,(this.height-this.sheetHeight)/2);\r
    }\r
\r
    worldToScreen(wx, wy, wz = 0, camObj = this.cam) {\r
      const dx = wx - camObj.x;\r
      const dy = wy - camObj.y;\r
      const cos = Math.cos(camObj.yaw);\r
      const sin = Math.sin(camObj.yaw);\r
      const rx = dx * cos - dy * sin;\r
      const ry = dx * sin + dy * cos;\r
      const tiltScale = Math.cos(camObj.pitch);\r
      const liftFactor = Math.sin(camObj.pitch);\r
      const sx = this.width / 2 + rx * camObj.zoom;\r
      const sy = this.centerY + (ry * tiltScale - wz * liftFactor * 1.4) * camObj.zoom;\r
      return { x: sx, y: sy, depth: ry };\r
    }\r
\r
    screenToWorld(sx, sy, camObj = this.cam) {\r
      const rx = (sx - this.width / 2) / camObj.zoom;\r
      const ry = (sy - this.centerY) / (camObj.zoom * Math.max(0.25, Math.cos(camObj.pitch)));\r
      const cos = Math.cos(-camObj.yaw);\r
      const sin = Math.sin(-camObj.yaw);\r
      return {\r
        x: camObj.x + rx * cos - ry * sin,\r
        y: camObj.y + rx * sin + ry * cos\r
      };\r
    }\r
\r
    _bindEvents() {\r
      const el = this.canvas;\r
      el.addEventListener('contextmenu', (e) => e.preventDefault());\r
\r
      el.addEventListener('wheel', (e) => {\r
        e.preventDefault();\r
        const rect = el.getBoundingClientRect();\r
        const factor = Math.exp(-e.deltaY * 0.0014);\r
        this.zoomBy(factor, { x: e.clientX - rect.left, y: e.clientY - rect.top });\r
      }, { passive: false });\r
\r
      el.addEventListener('pointerdown', (e) => {\r
        try { el.setPointerCapture(e.pointerId); } catch (_) {}\r
        this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });\r
        el.classList.add('is-dragging');\r
\r
        const pts = [...this.pointers.values()];\r
        const isRotateDrag = e.button === 2 || e.shiftKey;\r
\r
        if (pts.length === 1) {\r
          this.gesture = {\r
            type: isRotateDrag ? 'rotate' : 'pan',\r
            startX: e.clientX,\r
            startY: e.clientY,\r
            lastX: e.clientX,\r
            lastY: e.clientY,\r
            moved: false\r
          };\r
        } else if (pts.length === 2) {\r
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);\r
          const angle = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);\r
          this.gesture = {\r
            type: 'pinch',\r
            lastDist: dist,\r
            lastAngle: angle,\r
            lastMidX: (pts[0].x + pts[1].x) / 2,\r
            lastMidY: (pts[0].y + pts[1].y) / 2,\r
            moved: true\r
          };\r
        }\r
      });\r
\r
      el.addEventListener('pointermove', (e) => {\r
        if (!this.pointers.has(e.pointerId) || !this.gesture) return;\r
        this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });\r
        const pts = [...this.pointers.values()];\r
\r
        if (pts.length === 1 && (this.gesture.type === 'pan' || this.gesture.type === 'rotate')) {\r
          const dx = e.clientX - this.gesture.lastX;\r
          const dy = e.clientY - this.gesture.lastY;\r
          if (Math.hypot(e.clientX - this.gesture.startX, e.clientY - this.gesture.startY) > 5) {\r
            this.gesture.moved = true;\r
          }\r
\r
          if (this.gesture.type === 'rotate') {\r
            this.targetCam.yaw += dx * 0.008;\r
            this.targetCam.pitch = Math.max(0, Math.min(0.85, this.targetCam.pitch - dy * 0.005));\r
            this.mode = this.targetCam.pitch > 0.08 ? '2.5d' : '2d';\r
            this.callbacks.onCameraChange?.(this.targetCam, this.mode);\r
          } else {\r
            const p0 = this.screenToWorld(this.gesture.lastX, this.gesture.lastY, this.targetCam);\r
            const p1 = this.screenToWorld(e.clientX, e.clientY, this.targetCam);\r
            this.targetCam.x += p0.x - p1.x;\r
            this.targetCam.y += p0.y - p1.y;\r
          }\r
          this.gesture.lastX = e.clientX;\r
          this.gesture.lastY = e.clientY;\r
        } else if (pts.length === 2 && this.gesture.type === 'pinch') {\r
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);\r
          const angle = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);\r
          const midX = (pts[0].x + pts[1].x) / 2;\r
          const midY = (pts[0].y + pts[1].y) / 2;\r
\r
          const rect = el.getBoundingClientRect();\r
          if (this.gesture.lastDist > 10) {\r
            this.zoomBy(dist / this.gesture.lastDist, { x: midX - rect.left, y: midY - rect.top });\r
          }\r
\r
          let dAngle = angle - this.gesture.lastAngle;\r
          if (dAngle > Math.PI) dAngle -= Math.PI * 2;\r
          if (dAngle < -Math.PI) dAngle += Math.PI * 2;\r
          if (Math.abs(dAngle) < 0.5) {\r
            this.targetCam.yaw += dAngle;\r
            this.callbacks.onCameraChange?.(this.targetCam, this.mode);\r
          }\r
\r
          const p0 = this.screenToWorld(this.gesture.lastMidX, this.gesture.lastMidY, this.targetCam);\r
          const p1 = this.screenToWorld(midX, midY, this.targetCam);\r
          this.targetCam.x += p0.x - p1.x;\r
          this.targetCam.y += p0.y - p1.y;\r
\r
          this.gesture.lastDist = dist;\r
          this.gesture.lastAngle = angle;\r
          this.gesture.lastMidX = midX;\r
          this.gesture.lastMidY = midY;\r
        }\r
      });\r
\r
      const endPointer = (e) => {\r
        const wasMoved = this.gesture?.moved;\r
        this.pointers.delete(e.pointerId);\r
        try {\r
          if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);\r
        } catch (_) {}\r
        if (this.pointers.size === 0) {\r
          el.classList.remove('is-dragging');\r
          if (!wasMoved) {\r
            const rect = el.getBoundingClientRect();\r
            this._handleTap(e.clientX - rect.left, e.clientY - rect.top);\r
          }\r
          this.gesture = null;\r
        }\r
      };\r
\r
      el.addEventListener('pointerup', endPointer);\r
      el.addEventListener('pointercancel', endPointer);\r
    }\r
\r
    _pointInPoly(px, py, poly) {\r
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
    _hitTestRoom(pt) {\r
      return this.floor.rooms.find((r) => {\r
        if (pt.x < r.x - 2 || pt.x > r.x + r.w + 2 || pt.y < r.y - 2 || pt.y > r.y + r.h + 2) return false;\r
        if (Array.isArray(r.poly) && r.poly.length >= 3) return this._pointInPoly(pt.x, pt.y, r.poly);\r
        return pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h;\r
      });\r
    }\r
\r
    _handleTap(sx, sy) {\r
      if (!this.floor) return;\r
\r
      if (!this.pickMode) {\r
        for (const hit of this.portalHitAreas) {\r
          if (Math.hypot(sx - hit.x, sy - hit.y) <= 24) {\r
            this.callbacks.onPortalClick?.(hit.target);\r
            return;\r
          }\r
        }\r
      }\r
\r
      const worldPt = this.screenToWorld(sx, sy);\r
\r
      if (this.pickMode) {\r
        this.callbacks.onPickPoint?.({\r
          buildingId: this.building.id,\r
          floor: this.floor.number,\r
          x: worldPt.x,\r
          y: worldPt.y\r
        });\r
        return;\r
      }\r
\r
      const wallH = this.cam.pitch > 0.05 ? 10 : 0;\r
      const ptRoof = this.screenToWorld(sx, sy + wallH * Math.sin(this.cam.pitch) * 1.4 * this.cam.zoom);\r
\r
      const hitRoom = this._hitTestRoom(ptRoof) || this._hitTestRoom(worldPt);\r
\r
      this.callbacks.onRoomSelect?.(hitRoom || null);\r
    }\r
\r
    setActive(active) {\r
      if(!active) {\r
        cancelAnimationFrame(this._rafId);\r
        this._rafId = null;\r
      } else if(this._rafId == null) {\r
        this.resize();\r
        this._startLoop();\r
      }\r
    }\r
\r
    _startLoop() {\r
      const tick = () => {\r
        const k = 0.2;\r
        this.cam.x += (this.targetCam.x - this.cam.x) * k;\r
        this.cam.y += (this.targetCam.y - this.cam.y) * k;\r
        this.cam.zoom += (this.targetCam.zoom - this.cam.zoom) * k;\r
        this.cam.yaw += (this.targetCam.yaw - this.cam.yaw) * k;\r
        this.cam.pitch += (this.targetCam.pitch - this.cam.pitch) * k;\r
        this.dashOffset = (this.dashOffset - 0.45) % 24;\r
        this.timeTick += 0.04;\r
\r
        // Keep compass ring smoothly synced whenever camera rotates or resets\r
        if (this._lastYaw === null || Math.abs(this.cam.yaw - this._lastYaw) > 0.002) {\r
          this._lastYaw = this.cam.yaw;\r
          this.callbacks.onCameraChange?.(this.cam, this.mode);\r
        }\r
\r
        this.render();\r
        this._rafId = requestAnimationFrame(tick);\r
      };\r
      this._rafId = requestAnimationFrame(tick);\r
    }\r
\r
    _drawPoly(pts, fill, stroke, lineWidth = 1) {\r
      const ctx = this.ctx;\r
      ctx.beginPath();\r
      ctx.moveTo(pts[0].x, pts[0].y);\r
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);\r
      ctx.closePath();\r
      if (fill) {\r
        ctx.fillStyle = fill;\r
        ctx.fill();\r
      }\r
      if (stroke) {\r
        ctx.strokeStyle = stroke;\r
        ctx.lineWidth = lineWidth;\r
        ctx.stroke();\r
      }\r
    }\r
\r
    _drawBox3D(x, y, w, h, z0, z1, topFill, sideFill, strokeCol, strokeW = 0.75, omitTopEdge = null) {\r
      const b0 = this.worldToScreen(x, y, z0);\r
      const b1 = this.worldToScreen(x + w, y, z0);\r
      const b2 = this.worldToScreen(x + w, y + h, z0);\r
      const b3 = this.worldToScreen(x, y + h, z0);\r
\r
      const t0 = this.worldToScreen(x, y, z1);\r
      const t1 = this.worldToScreen(x + w, y, z1);\r
      const t2 = this.worldToScreen(x + w, y + h, z1);\r
      const t3 = this.worldToScreen(x, y + h, z1);\r
\r
      if (z1 - z0 > 0.3 && this.cam.pitch > 0.04) {\r
        const faces = [\r
          { pts: [b0, b1, t1, t0], depth: (b0.depth + b1.depth) / 2, edge: 'north' },\r
          { pts: [b1, b2, t2, t1], depth: (b1.depth + b2.depth) / 2, edge: 'east' },\r
          { pts: [b2, b3, t3, t2], depth: (b2.depth + b3.depth) / 2, edge: 'south' },\r
          { pts: [b3, b0, t0, t3], depth: (b3.depth + b0.depth) / 2, edge: 'west' }\r
        ].sort((a, b) => a.depth - b.depth);\r
\r
        for (const f of faces.slice(2)) {\r
          if (f.edge === omitTopEdge) continue;\r
          this._drawPoly(f.pts, sideFill, strokeCol, strokeW * 0.7);\r
        }\r
      }\r
\r
      if (omitTopEdge) {\r
        this._drawPoly([t0, t1, t2, t3], topFill, null);\r
        if (strokeCol) {\r
          const edges = [\r
            { name: 'north', a: t0, b: t1 },\r
            { name: 'east', a: t1, b: t2 },\r
            { name: 'south', a: t2, b: t3 },\r
            { name: 'west', a: t3, b: t0 }\r
          ];\r
          const ctx = this.ctx;\r
          ctx.save();\r
          ctx.strokeStyle = strokeCol;\r
          ctx.lineWidth = strokeW;\r
          ctx.beginPath();\r
          for (const e of edges) {\r
            if (e.name === omitTopEdge) continue;\r
            ctx.moveTo(e.a.x, e.a.y);\r
            ctx.lineTo(e.b.x, e.b.y);\r
          }\r
          ctx.stroke();\r
          ctx.restore();\r
        }\r
      } else {\r
        this._drawPoly([t0, t1, t2, t3], topFill, strokeCol, strokeW);\r
      }\r
      return [t0, t1, t2, t3];\r
    }\r
\r
    // Room footprint polygon (clockwise in X-right, Y-down world coordinates)\r
    _roomPolyWorld(room) {\r
      if (Array.isArray(room.poly) && room.poly.length >= 3) {\r
        return room.poly;\r
      }\r
      if (room.clipCorner === 'sw') {\r
        return [\r
          { x: room.x, y: room.y },\r
          { x: room.x + room.w, y: room.y },\r
          { x: room.x + room.w, y: room.y + room.h },\r
          { x: room.x + 8, y: room.y + room.h },\r
          { x: room.x, y: room.y + room.h - 10 }\r
        ];\r
      }\r
      if (room.clipCorner === 'se') {\r
        return [\r
          { x: room.x, y: room.y },\r
          { x: room.x + room.w, y: room.y },\r
          { x: room.x + room.w - 16, y: room.y + room.h },\r
          { x: room.x, y: room.y + room.h }\r
        ];\r
      }\r
      return [\r
        { x: room.x, y: room.y },\r
        { x: room.x + room.w, y: room.y },\r
        { x: room.x + room.w, y: room.y + room.h },\r
        { x: room.x, y: room.y + room.h }\r
      ];\r
    }\r
\r
    _classifyEdgeSide(a, b, bounds) {\r
      const tol = 1.2;\r
      if (Math.abs(a.y - bounds.minY) <= tol && Math.abs(b.y - bounds.minY) <= tol) return 'north';\r
      if (Math.abs(a.y - bounds.maxY) <= tol && Math.abs(b.y - bounds.maxY) <= tol) return 'south';\r
      if (Math.abs(a.x - bounds.minX) <= tol && Math.abs(b.x - bounds.minX) <= tol) return 'west';\r
      if (Math.abs(a.x - bounds.maxX) <= tol && Math.abs(b.x - bounds.maxX) <= tol) return 'east';\r
      return null;\r
    }\r
\r
    _drawWallSegList(wallSegments, wallH, wallSideCol, wallTopCol) {\r
      if (wallH <= 0.3 || !wallSegments.length) return;\r
      const ctx = this.ctx;\r
      wallSegments.sort((s1, s2) => {\r
        const d1 = this.worldToScreen((s1.a.x + s1.b.x) / 2, (s1.a.y + s1.b.y) / 2, 0).depth;\r
        const d2 = this.worldToScreen((s2.a.x + s2.b.x) / 2, (s2.a.y + s2.b.y) / 2, 0).depth;\r
        return d1 - d2;\r
      });\r
\r
      for (const seg of wallSegments) {\r
        const b0 = this.worldToScreen(seg.a.x, seg.a.y, 0);\r
        const b1 = this.worldToScreen(seg.b.x, seg.b.y, 0);\r
        const t1 = this.worldToScreen(seg.b.x, seg.b.y, wallH);\r
        const t0 = this.worldToScreen(seg.a.x, seg.a.y, wallH);\r
        this._drawPoly([b0, b1, t1, t0], wallSideCol, null);\r
      }\r
\r
      ctx.save();\r
      ctx.strokeStyle = wallTopCol;\r
      ctx.lineWidth = Math.max(1.9, 2.35 * this.cam.zoom);\r
      ctx.lineCap = 'square';\r
      ctx.lineJoin = 'miter';\r
      for (const seg of wallSegments) {\r
        const t0 = this.worldToScreen(seg.a.x, seg.a.y, wallH);\r
        const t1 = this.worldToScreen(seg.b.x, seg.b.y, wallH);\r
        ctx.beginPath();\r
        ctx.moveTo(t0.x, t0.y);\r
        ctx.lineTo(t1.x, t1.y);\r
        ctx.stroke();\r
      }\r
      ctx.restore();\r
    }\r
\r
    _splitWallByDoors(a, b, doorPts, side = null) {\r
      const len = Math.hypot(b.x - a.x, b.y - a.y);\r
      if (len < 1) return [];\r
      const doorHalf = Math.min(5.5, len * 0.28);\r
      let splitDoor = false;\r
      let tProj = 0;\r
      for (const dPt of doorPts) {\r
        const dx = b.x - a.x;\r
        const dy = b.y - a.y;\r
        const t = ((dPt.x - a.x) * dx + (dPt.y - a.y) * dy) / (len * len);\r
        if (t >= 0 && t <= 1) {\r
          const px = a.x + t * dx;\r
          const py = a.y + t * dy;\r
          if (Math.hypot(dPt.x - px, dPt.y - py) < 3.5) {\r
            splitDoor = true;\r
            tProj = t;\r
            break;\r
          }\r
        }\r
      }\r
      const out = [];\r
      if (splitDoor && len > doorHalf * 2 + 2) {\r
        const halfT = doorHalf / len;\r
        const t1 = Math.max(0, tProj - halfT);\r
        const t2 = Math.min(1, tProj + halfT);\r
        if (t1 > 0.02) {\r
          out.push({ a, b: { x: a.x + (b.x - a.x) * t1, y: a.y + (b.y - a.y) * t1 }, side });\r
        }\r
        if (t2 < 0.98) {\r
          out.push({ a: { x: a.x + (b.x - a.x) * t2, y: a.y + (b.y - a.y) * t2 }, b, side });\r
        }\r
      } else {\r
        out.push({ a, b, side });\r
      }\r
      return out;\r
    }\r
\r
    _drawPolyWalls(polyWorld, door, wallH, wallSideCol, wallTopCol, openEdges = [], extraDoors = []) {\r
      if (wallH <= 0.3) return;\r
      const wallSegments = [];\r
      const doorPts = [door, ...(extraDoors || [])].filter(Boolean);\r
      const bounds = {\r
        minX: Math.min(...polyWorld.map((p) => p.x)),\r
        maxX: Math.max(...polyWorld.map((p) => p.x)),\r
        minY: Math.min(...polyWorld.map((p) => p.y)),\r
        maxY: Math.max(...polyWorld.map((p) => p.y))\r
      };\r
\r
      for (let i = 0; i < polyWorld.length; i++) {\r
        const a = polyWorld[i];\r
        const b = polyWorld[(i + 1) % polyWorld.length];\r
        const side = openEdges && openEdges.length ? this._classifyEdgeSide(a, b, bounds) : null;\r
        if (side && openEdges.includes(side)) continue;\r
        wallSegments.push(...this._splitWallByDoors(a, b, doorPts, side));\r
      }\r
\r
      this._drawWallSegList(wallSegments, wallH, wallSideCol, wallTopCol);\r
    }\r
\r
    // Post-wall highlight pass: unmistakable selected room even on Light theme & with Category filter active\r
    _drawRoomHighlightOverlay(room, wallHeight, strokeCol, isTarget, isBlocked) {\r
      const ctx = this.ctx;\r
      const zRing = room.noWalls\r
        ? 0.6\r
        : room.exterior\r
          ? Math.min(3.5, wallHeight * 0.35)\r
          : wallHeight > 0.3\r
            ? (room.category === 'stairs' ? Math.max(7, wallHeight * 0.85) : wallHeight)\r
            : 0.3;\r
\r
      ctx.save();\r
      ctx.lineCap = 'round';\r
      ctx.lineJoin = 'round';\r
\r
      if (room.noWalls && !(Array.isArray(room.poly) && room.poly.length >= 3)) {\r
        const p = 2;\r
        const pts = [\r
          this.worldToScreen(room.x - p, room.y - p, zRing),\r
          this.worldToScreen(room.x + room.w + p, room.y - p, zRing),\r
          this.worldToScreen(room.x + room.w + p, room.y + room.h + p, zRing),\r
          this.worldToScreen(room.x - p, room.y + room.h + p, zRing)\r
        ];\r
        ctx.beginPath();\r
        ctx.moveTo(pts[0].x, pts[0].y);\r
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);\r
        ctx.closePath();\r
        ctx.fillStyle = strokeCol;\r
        ctx.globalAlpha = isTarget ? 0.16 : 0.07;\r
        ctx.fill();\r
        ctx.globalAlpha = isTarget ? 1 : 0.45;\r
        ctx.strokeStyle = strokeCol;\r
        ctx.lineWidth = isTarget ? Math.max(2.6, 2.8 * this.cam.zoom) : 1.3;\r
        ctx.stroke();\r
        ctx.restore();\r
        return;\r
      }\r
\r
      const polyWorld = this._roomPolyWorld(room);\r
      const openEdges = room.openEdges || [];\r
      const bounds = {\r
        minX: Math.min(...polyWorld.map((p) => p.x)),\r
        maxX: Math.max(...polyWorld.map((p) => p.x)),\r
        minY: Math.min(...polyWorld.map((p) => p.y)),\r
        maxY: Math.max(...polyWorld.map((p) => p.y))\r
      };\r
\r
      const tracePerimeter = () => {\r
        ctx.beginPath();\r
        if (!openEdges.length || wallHeight <= 0.3) {\r
          const pts = polyWorld.map((p) => this.worldToScreen(p.x, p.y, zRing));\r
          ctx.moveTo(pts[0].x, pts[0].y);\r
          for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);\r
          ctx.closePath();\r
        } else {\r
          for (let i = 0; i < polyWorld.length; i++) {\r
            const a = polyWorld[i];\r
            const b = polyWorld[(i + 1) % polyWorld.length];\r
            const side = this._classifyEdgeSide(a, b, bounds);\r
            if (side && openEdges.includes(side)) continue;\r
            const sa = this.worldToScreen(a.x, a.y, zRing);\r
            const sb = this.worldToScreen(b.x, b.y, zRing);\r
            ctx.moveTo(sa.x, sa.y);\r
            ctx.lineTo(sb.x, sb.y);\r
          }\r
        }\r
      };\r
\r
      if (isTarget) {\r
        tracePerimeter();\r
        ctx.globalAlpha = 0.28;\r
        ctx.strokeStyle = strokeCol;\r
        ctx.lineWidth = Math.max(6.2, 7.0 * this.cam.zoom);\r
        ctx.stroke();\r
      }\r
\r
      tracePerimeter();\r
      ctx.globalAlpha = isTarget || isBlocked ? 1 : 0.42;\r
      ctx.strokeStyle = strokeCol;\r
      ctx.lineWidth = isTarget || isBlocked\r
        ? Math.max(2.8, 3.2 * this.cam.zoom)\r
        : Math.max(1.0, 1.2 * this.cam.zoom);\r
      ctx.stroke();\r
\r
      ctx.restore();\r
    }\r
\r
    _sortBoxes3D(items) {\r
      const n = items.length;\r
      if (n <= 1) return items;\r
      const fx = Math.sin(this.cam.yaw);\r
      const fy = Math.cos(this.cam.yaw);\r
      const eps = 0.05;\r
      const adj = Array.from({ length: n }, () => []);\r
      const inDeg = new Int32Array(n);\r
\r
      for (let i = 0; i < n; i++) {\r
        const a = items[i];\r
        const ax1 = a.x + a.w;\r
        const ay1 = a.y + a.h;\r
        for (let j = i + 1; j < n; j++) {\r
          const b = items[j];\r
          const bx1 = b.x + b.w;\r
          const by1 = b.y + b.h;\r
\r
          // Exact 3D orthographic painter's algorithm: A draws before B iff A is behind B\r
          // on at least one separating axis AND B is not behind A on any axis.\r
          const aBehindX = (fx >= 0 && ax1 <= b.x + eps) || (fx < 0 && bx1 <= a.x + eps);\r
          const bBehindX = (fx >= 0 && bx1 <= a.x + eps) || (fx < 0 && ax1 <= b.x + eps);\r
          const aBehindY = (fy >= 0 && ay1 <= b.y + eps) || (fy < 0 && by1 <= a.y + eps);\r
          const bBehindY = (fy >= 0 && by1 <= a.y + eps) || (fy < 0 && ay1 <= b.y + eps);\r
          const aBehindZ = a.z1 <= b.z0 + eps;\r
          const bBehindZ = b.z1 <= a.z0 + eps;\r
\r
          const aBehind = aBehindX || aBehindY || aBehindZ;\r
          const bBehind = bBehindX || bBehindY || bBehindZ;\r
\r
          let edge = 0;\r
          if (aBehind && !bBehind) edge = 1;\r
          else if (bBehind && !aBehind) edge = -1;\r
\r
          if (edge === 1) {\r
            adj[i].push(j);\r
            inDeg[j]++;\r
          } else if (edge === -1) {\r
            adj[j].push(i);\r
            inDeg[i]++;\r
          }\r
        }\r
      }\r
\r
      const sorted = [];\r
      const done = new Uint8Array(n);\r
      const ready = [];\r
      for (let i = 0; i < n; i++) {\r
        if (inDeg[i] === 0) ready.push(i);\r
      }\r
\r
      while (sorted.length < n) {\r
        if (!ready.length) {\r
          let best = -1;\r
          for (let i = 0; i < n; i++) {\r
            if (!done[i] && (best < 0 || items[i].depth < items[best].depth)) best = i;\r
          }\r
          if (best < 0) break;\r
          ready.push(best);\r
        }\r
        ready.sort((ia, ib) => items[ia].depth - items[ib].depth);\r
        const cur = ready.shift();\r
        if (done[cur]) continue;\r
        done[cur] = 1;\r
        sorted.push(items[cur]);\r
        for (const nxt of adj[cur]) {\r
          inDeg[nxt]--;\r
          if (inDeg[nxt] <= 0 && !done[nxt]) ready.push(nxt);\r
        }\r
      }\r
      return sorted;\r
    }\r
\r
    _pushFlightStepBoxes(boxes, x, y, w, h, dir, count, zStart, zEnd, treadCol, riserCol, strokeCol) {\r
      for (let i = 0; i < count; i++) {\r
        const t0 = i / count;\r
        const t1 = (i + 1) / count;\r
        const z1 = zStart + t1 * (zEnd - zStart);\r
        let sx = x, sy = y, sw = w, sh = h;\r
\r
        if (dir === 'east') { sx = x + t0 * w; sw = w / count; }\r
        else if (dir === 'west') { sx = x + (1 - t1) * w; sw = w / count; }\r
        else if (dir === 'south') { sy = y + t0 * h; sh = h / count; }\r
        else if (dir === 'north') { sy = y + (1 - t1) * h; sh = h / count; }\r
\r
        boxes.push({\r
          x: sx, y: sy, w: sw, h: sh, z0: 0, z1,\r
          depth: this.worldToScreen(sx + sw / 2, sy + sh / 2, z1 * 0.5).depth,\r
          topFill: treadCol,\r
          sideFill: riserCol,\r
          strokeCol,\r
          strokeW: 0.55\r
        });\r
      }\r
    }\r
\r
    // Per-step segmented 3D architectural railing: strictly disjoint AABB per segment prevents step clipping from any angle\r
    _pushRailing3D(boxes, x0, y0, z0, x1, y1, z1, segCount, railTopCol, postCol) {\r
      const segs = Math.max(1, segCount);\r
      const railH = 2.6;\r
      const halfT = 0.28;\r
      const isHoriz = Math.abs(x1 - x0) >= Math.abs(y1 - y0);\r
\r
      for (let i = 0; i < segs; i++) {\r
        const t0 = i / segs;\r
        const t1 = (i + 1) / segs;\r
        const ax = x0 + (x1 - x0) * t0;\r
        const ay = y0 + (y1 - y0) * t0;\r
        const az = z0 + (z1 - z0) * t0;\r
        const bx = x0 + (x1 - x0) * t1;\r
        const by = y0 + (y1 - y0) * t1;\r
        const bz = z0 + (z1 - z0) * t1;\r
\r
        const boxX = isHoriz ? Math.min(ax, bx) : (ax + bx) * 0.5 - halfT;\r
        const boxW = isHoriz ? Math.max(0.2, Math.abs(bx - ax)) : halfT * 2;\r
        const boxY = isHoriz ? (ay + by) * 0.5 - halfT : Math.min(ay, by);\r
        const boxH = isHoriz ? halfT * 2 : Math.max(0.2, Math.abs(by - ay));\r
        const boxZ0 = Math.min(az, bz);\r
        const boxZ1 = Math.max(az, bz) + railH;\r
        const isFirst = i === 0;\r
        const isLast = i === segs - 1;\r
\r
        boxes.push({\r
          x: boxX,\r
          y: boxY,\r
          w: boxW,\r
          h: boxH,\r
          z0: boxZ0,\r
          z1: boxZ1,\r
          depth: this.worldToScreen((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5 + railH * 0.5).depth,\r
          drawCustom: () => {\r
            const ctx = this.ctx;\r
            const zoom = this.cam.zoom;\r
            ctx.save();\r
            ctx.lineJoin = 'round';\r
\r
            // Baluster posts for this segment (ordered back-to-front)\r
            const posts = [{ x: ax, y: ay, z: az }];\r
            if (isLast) posts.push({ x: bx, y: by, z: bz });\r
            const projPosts = posts.map((p) => {\r
              const bPt = this.worldToScreen(p.x, p.y, p.z);\r
              const tPt = this.worldToScreen(p.x, p.y, p.z + railH);\r
              return { bPt, tPt, depth: bPt.depth };\r
            });\r
            projPosts.sort((p1, p2) => p1.depth - p2.depth);\r
\r
            ctx.lineCap = 'round';\r
            ctx.strokeStyle = postCol;\r
            ctx.lineWidth = Math.max(0.95, 1.05 * zoom);\r
            ctx.beginPath();\r
            for (const p of projPosts) {\r
              ctx.moveTo(p.bPt.x, p.bPt.y);\r
              ctx.lineTo(p.tPt.x, p.tPt.y);\r
            }\r
            ctx.stroke();\r
\r
            // Slim steel mid-guardrail bar\r
            const m0 = this.worldToScreen(ax, ay, az + railH * 0.48);\r
            const m1 = this.worldToScreen(bx, by, bz + railH * 0.48);\r
            ctx.lineCap = 'butt';\r
            ctx.strokeStyle = postCol;\r
            ctx.lineWidth = Math.max(0.8, 0.88 * zoom);\r
            ctx.beginPath();\r
            ctx.moveTo(m0.x, m0.y);\r
            ctx.lineTo(m1.x, m1.y);\r
            ctx.stroke();\r
\r
            // Continuous sleek oak wooden handrail (dark casing + warm top highlight)\r
            const h0 = this.worldToScreen(ax, ay, az + railH);\r
            const h1 = this.worldToScreen(bx, by, bz + railH);\r
            const outerW = Math.max(1.9, 2.3 * zoom);\r
            const innerW = Math.max(1.15, 1.45 * zoom);\r
\r
            ctx.strokeStyle = 'rgba(36, 24, 12, 0.78)';\r
            ctx.lineWidth = outerW;\r
            ctx.lineCap = isFirst && isLast ? 'round' : 'butt';\r
            ctx.beginPath();\r
            ctx.moveTo(h0.x, h0.y);\r
            ctx.lineTo(h1.x, h1.y);\r
            ctx.stroke();\r
\r
            // Clean rounded end caps only at rail terminals (so interior joints never bulge)\r
            if (isFirst || isLast) {\r
              ctx.fillStyle = 'rgba(36, 24, 12, 0.78)';\r
              if (isFirst) {\r
                ctx.beginPath(); ctx.arc(h0.x, h0.y, outerW * 0.5, 0, Math.PI * 2); ctx.fill();\r
              }\r
              if (isLast) {\r
                ctx.beginPath(); ctx.arc(h1.x, h1.y, outerW * 0.5, 0, Math.PI * 2); ctx.fill();\r
              }\r
            }\r
\r
            ctx.strokeStyle = railTopCol;\r
            ctx.lineWidth = innerW;\r
            ctx.lineCap = 'butt';\r
            ctx.beginPath();\r
            ctx.moveTo(h0.x, h0.y - 0.3);\r
            ctx.lineTo(h1.x, h1.y - 0.3);\r
            ctx.stroke();\r
\r
            if (isFirst || isLast) {\r
              ctx.fillStyle = railTopCol;\r
              if (isFirst) {\r
                ctx.beginPath(); ctx.arc(h0.x, h0.y - 0.3, innerW * 0.5, 0, Math.PI * 2); ctx.fill();\r
              }\r
              if (isLast) {\r
                ctx.beginPath(); ctx.arc(h1.x, h1.y - 0.3, innerW * 0.5, 0, Math.PI * 2); ctx.fill();\r
              }\r
            }\r
\r
            ctx.restore();\r
          }\r
        });\r
      }\r
    }\r
\r
    _drawStaircaseModel(room, wallH, isTarget, isBlocked, wallBorder) {\r
      const floorTile = cssVar('--nav-corridor', '#d6e3f0');\r
      const treadCol = isTarget ? cssVar('--nav-room-selected', '#b9ddff') : cssVar('--nav-stairs-tread', '#f3ead4');\r
      const riserCol = cssVar('--nav-stairs-riser', '#d6c5a1');\r
      const railCol = cssVar('--nav-stairs-rail', '#d4a36a');\r
      const postCol = '#475569';\r
      const wallSideCol = cssVar('--nav-wall-side', '#9eb0c7');\r
      const wallTopCol = cssVar('--nav-wall', '#c4d1e2');\r
      const strokeCol = isBlocked ? '#dc2626' : wallBorder;\r
      const layout = room.stairLayout || 'vl';\r
\r
      const polyWorld = this._roomPolyWorld(room);\r
      const stairWallH = this.cam.pitch > 0.04 ? Math.max(10.8, wallH) : 0;\r
\r
      // Partition stairwell enclosing walls strictly into Back walls vs Front walls by camera yaw\r
      const fx = Math.sin(this.cam.yaw);\r
      const fy = Math.cos(this.cam.yaw);\r
      const backSides = new Set([fy >= 0 ? 'north' : 'south', fx >= 0 ? 'west' : 'east']);\r
      const openEdges = room.openEdges || [];\r
      const doorPts = [room.door, ...(room.extraDoors || [])].filter(Boolean);\r
      const bounds = {\r
        minX: Math.min(...polyWorld.map((p) => p.x)),\r
        maxX: Math.max(...polyWorld.map((p) => p.x)),\r
        minY: Math.min(...polyWorld.map((p) => p.y)),\r
        maxY: Math.max(...polyWorld.map((p) => p.y))\r
      };\r
\r
      const backWallSegs = [];\r
      const frontWallSegs = [];\r
      for (let i = 0; i < polyWorld.length; i++) {\r
        const a = polyWorld[i];\r
        const b = polyWorld[(i + 1) % polyWorld.length];\r
        const side = this._classifyEdgeSide(a, b, bounds);\r
        if (side && openEdges.includes(side)) continue;\r
        const segs = this._splitWallByDoors(a, b, doorPts, side);\r
        const isBack = side ? backSides.has(side) : this.worldToScreen((a.x + b.x) / 2, (a.y + b.y) / 2, 0).depth <= this.worldToScreen(room.x + room.w / 2, room.y + room.h / 2, 0).depth;\r
        if (isBack) backWallSegs.push(...segs);\r
        else frontWallSegs.push(...segs);\r
      }\r
\r
      // Draw stairwell base floor plate + Back enclosing walls\r
      const floorPts = polyWorld.map((p) => this.worldToScreen(p.x, p.y, 0.2));\r
      this._drawPoly(floorPts, floorTile, wallBorder, 0.65);\r
      this._drawWallSegList(backWallSegs, stairWallH, wallSideCol, wallTopCol);\r
\r
      // Build strictly pairwise-disjoint 3D boxes inset from enclosing walls and railing strips\r
      const pad = 2.2;\r
      const railPad = 1.05;\r
      const rx = room.x + pad;\r
      const ry = room.y + pad;\r
      const rw = Math.max(12, room.w - pad * 2);\r
      const rh = Math.max(12, room.h - pad * 2);\r
      const boxes = [];\r
\r
      if (layout === 'ol-f1' || layout === 'ol-upper' || layout === 'ol-top') {\r
        const hasEntrySteps = layout === 'ol-f1';\r
        const isTop = layout === 'ol-top';\r
        const entryW = hasEntrySteps ? rw * 0.13 : 0;\r
        const foyerW = hasEntrySteps ? rw * 0.45 : rw * 0.62;\r
        const flightW = hasEntrySteps ? rw * 0.28 : rw * 0.25;\r
        const landW = rw - entryW - foyerW - flightW;\r
        const fx0 = rx + entryW + foyerW;\r
        const baseZ = hasEntrySteps ? 2.2 : 0.4;\r
        const midZ = hasEntrySteps ? 6.0 : 5.2;\r
        const topZ = hasEntrySteps ? 9.6 : 9.4;\r
        const divH = 2.4;\r
        const midY = (rh - divH) * 0.5;\r
\r
        if (hasEntrySteps) {\r
          this._pushFlightStepBoxes(boxes, rx, ry + railPad, entryW, rh - railPad * 2, 'east', 4, 0, baseZ, treadCol, riserCol, strokeCol);\r
          this._pushRailing3D(boxes, rx, ry + 0.5, 0.2, rx + entryW, ry + 0.5, baseZ, 4, railCol, postCol);\r
          this._pushRailing3D(boxes, rx, ry + rh - 0.5, 0.2, rx + entryW, ry + rh - 0.5, baseZ, 4, railCol, postCol);\r
          boxes.push({\r
            x: rx + entryW, y: ry, w: foyerW, h: rh, z0: 0, z1: baseZ,\r
            depth: this.worldToScreen(rx + entryW + foyerW / 2, ry + rh / 2, baseZ * 0.5).depth,\r
            topFill: floorTile, sideFill: riserCol, strokeCol, strokeW: 0.5\r
          });\r
        }\r
\r
        if (isTop) {\r
          boxes.push({\r
            x: fx0 + flightW, y: ry, w: landW, h: midY + divH * 0.5, z0: 0, z1: 2.4,\r
            depth: this.worldToScreen(fx0 + flightW + landW / 2, ry + (midY + divH * 0.5) / 2, 1.2).depth,\r
            topFill: treadCol, sideFill: riserCol, strokeCol, strokeW: 0.5, omitEdge: 'south'\r
          });\r
          boxes.push({\r
            x: fx0 + flightW, y: ry + midY + divH * 0.5, w: landW, h: rh - (midY + divH * 0.5), z0: 0, z1: 2.4,\r
            depth: this.worldToScreen(fx0 + flightW + landW / 2, ry + midY + divH * 0.5 + (rh - (midY + divH * 0.5)) / 2, 1.2).depth,\r
            topFill: treadCol, sideFill: riserCol, strokeCol, strokeW: 0.5, omitEdge: 'north'\r
          });\r
          this._pushFlightStepBoxes(boxes, fx0, ry + railPad, flightW, midY - railPad, 'west', 6, 2.4, 7.2, treadCol, riserCol, strokeCol);\r
          // Disjoint per-step railings strictly flanking the stair flight only (never blocking the landing or foyer!)\r
          this._pushRailing3D(boxes, fx0, ry + 0.5, 7.2, fx0 + flightW, ry + 0.5, 2.4, 6, railCol, postCol);\r
          this._pushRailing3D(boxes, fx0, ry + midY + 0.55, 7.2, fx0 + flightW, ry + midY + 0.55, 2.4, 6, railCol, postCol);\r
        } else {\r
          boxes.push({\r
            x: fx0 + flightW, y: ry, w: landW, h: midY + divH * 0.5, z0: 0, z1: midZ,\r
            depth: this.worldToScreen(fx0 + flightW + landW / 2, ry + (midY + divH * 0.5) / 2, midZ * 0.5).depth,\r
            topFill: treadCol, sideFill: riserCol, strokeCol, strokeW: 0.5, omitEdge: 'south'\r
          });\r
          boxes.push({\r
            x: fx0 + flightW, y: ry + midY + divH * 0.5, w: landW, h: rh - (midY + divH * 0.5), z0: 0, z1: midZ,\r
            depth: this.worldToScreen(fx0 + flightW + landW / 2, ry + midY + divH * 0.5 + (rh - (midY + divH * 0.5)) / 2, midZ * 0.5).depth,\r
            topFill: treadCol, sideFill: riserCol, strokeCol, strokeW: 0.5, omitEdge: 'north'\r
          });\r
          this._pushFlightStepBoxes(boxes, fx0, ry + midY + divH, flightW, rh - midY - divH - railPad, 'east', 6, baseZ, midZ, treadCol, riserCol, strokeCol);\r
          this._pushFlightStepBoxes(boxes, fx0, ry + railPad, flightW, midY - railPad, 'west', 6, midZ, topZ, treadCol, riserCol, strokeCol);\r
\r
          // Strictly disjoint two-sided per-step railings on lower (South) & upper (North) flights\r
          this._pushRailing3D(boxes, fx0, ry + rh - 0.5, baseZ, fx0 + flightW, ry + rh - 0.5, midZ, 6, railCol, postCol);\r
          this._pushRailing3D(boxes, fx0, ry + midY + divH - 0.55, baseZ, fx0 + flightW, ry + midY + divH - 0.55, midZ, 6, railCol, postCol);\r
          this._pushRailing3D(boxes, fx0 + flightW, ry + midY + 0.55, midZ, fx0, ry + midY + 0.55, topZ, 6, railCol, postCol);\r
          this._pushRailing3D(boxes, fx0 + flightW, ry + 0.5, midZ, fx0, ry + 0.5, topZ, 6, railCol, postCol);\r
        }\r
      } else {\r
        const landH = rh * 0.25;\r
        const entryH = rh * 0.18;\r
        const flightH = rh - landH - entryH;\r
        const divW = 2.4;\r
        const midX = (rw - divW) * 0.5;\r
\r
        boxes.push({\r
          x: rx, y: ry, w: midX + divW * 0.5, h: landH, z0: 0, z1: 5.2,\r
          depth: this.worldToScreen(rx + (midX + divW * 0.5) / 2, ry + landH / 2, 2.6).depth,\r
          topFill: treadCol, sideFill: riserCol, strokeCol, strokeW: 0.55, omitEdge: 'east'\r
        });\r
        boxes.push({\r
          x: rx + midX + divW * 0.5, y: ry, w: rw - (midX + divW * 0.5), h: landH, z0: 0, z1: 5.2,\r
          depth: this.worldToScreen(rx + midX + divW * 0.5 + (rw - (midX + divW * 0.5)) / 2, ry + landH / 2, 2.6).depth,\r
          topFill: treadCol, sideFill: riserCol, strokeCol, strokeW: 0.55, omitEdge: 'west'\r
        });\r
        this._pushFlightStepBoxes(boxes, rx + railPad, ry + landH, midX - railPad, flightH, 'north', 6, 0.4, 5.2, treadCol, riserCol, strokeCol);\r
        this._pushFlightStepBoxes(boxes, rx + midX + divW, ry + landH, rw - midX - divW - railPad, flightH, 'south', 6, 5.2, 9.6, treadCol, riserCol, strokeCol);\r
\r
        // Strictly disjoint two-sided per-step railings on West & East flights of ВЛ\r
        this._pushRailing3D(boxes, rx + 0.5, ry + landH + flightH, 0.4, rx + 0.5, ry + landH, 5.2, 6, railCol, postCol);\r
        this._pushRailing3D(boxes, rx + midX + 0.55, ry + landH + flightH, 0.4, rx + midX + 0.55, ry + landH, 5.2, 6, railCol, postCol);\r
        this._pushRailing3D(boxes, rx + midX + divW - 0.55, ry + landH, 5.2, rx + midX + divW - 0.55, ry + landH + flightH, 9.6, 6, railCol, postCol);\r
        this._pushRailing3D(boxes, rx + rw - 0.5, ry + landH, 5.2, rx + rw - 0.5, ry + landH + flightH, 9.6, 6, railCol, postCol);\r
      }\r
\r
      const orderedBoxes = this._sortBoxes3D(boxes);\r
      for (const b of orderedBoxes) {\r
        if (b.drawCustom) {\r
          b.drawCustom();\r
        } else {\r
          this._drawBox3D(b.x, b.y, b.w, b.h, b.z0, b.z1, b.topFill, b.sideFill, b.strokeCol, b.strokeW, b.omitEdge);\r
        }\r
      }\r
\r
      // Draw Front enclosing walls AFTER stairs so nearer walls cleanly enclose treads\r
      this._drawWallSegList(frontWallSegs, stairWallH, wallSideCol, wallTopCol);\r
    }\r
\r
    _drawRoomInteriorDetails(room) {\r
      if (this.cam.zoom < 0.65) return;\r
      const ctx = this.ctx;\r
      const lineCol = cssVar('--nav-wall', '#8fa3bc');\r
\r
      if (room.category === 'restroom_f' || room.category === 'restroom_m') {\r
        const stallY = room.y + room.h * 0.62;\r
        const a = this.worldToScreen(room.x + 2, stallY, 1);\r
        const b = this.worldToScreen(room.x + room.w - 2, stallY, 1);\r
        ctx.strokeStyle = lineCol;\r
        ctx.lineWidth = 1;\r
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();\r
\r
        for (let i = 1; i <= 2; i++) {\r
          const sx = room.x + (room.w * i) / 3;\r
          const s1 = this.worldToScreen(sx, room.y + 3, 1);\r
          const s2 = this.worldToScreen(sx, stallY, 1);\r
          ctx.beginPath(); ctx.moveTo(s1.x, s1.y); ctx.lineTo(s2.x, s2.y); ctx.stroke();\r
        }\r
        for (let i = 0; i < 2; i++) {\r
          const sk = this.worldToScreen(room.x + room.w * (0.3 + i * 0.4), room.y + room.h * 0.8, 1);\r
          ctx.beginPath(); ctx.arc(sk.x, sk.y, Math.max(1.8, 2.2 * this.cam.zoom), 0, Math.PI * 2); ctx.stroke();\r
        }\r
      } else if (room.category === 'cloakroom') {\r
        const cy = room.y + 12;\r
        const c1 = this.worldToScreen(room.x + 8, cy, 2);\r
        const c2 = this.worldToScreen(room.x + room.w - 8, cy, 2);\r
        ctx.strokeStyle = cssVar('--blue', '#229eed');\r
        ctx.lineWidth = 2;\r
        ctx.beginPath(); ctx.moveTo(c1.x, c1.y); ctx.lineTo(c2.x, c2.y); ctx.stroke();\r
\r
        ctx.strokeStyle = lineCol;\r
        ctx.lineWidth = 1;\r
        for (let row = 0; row < 3; row++) {\r
          const ry = room.y + 22 + row * 11;\r
          const r1 = this.worldToScreen(room.x + 12, ry, 1);\r
          const r2 = this.worldToScreen(room.x + room.w - 12, ry, 1);\r
          ctx.beginPath(); ctx.moveTo(r1.x, r1.y); ctx.lineTo(r2.x, r2.y); ctx.stroke();\r
        }\r
      } else if (room.turnstileCount > 0) {\r
        // Depth-sorted 3D speed-gate turnstiles + wall-to-wall brushed-steel side barrier fences (zero bypass gaps, zero self-overlap!)\r
        const lanes = room.turnstileCount; // 4 lanes -> 5 sleek pedestals + left/right wall fences\r
        const gateY = room.y + 8;\r
        const gateLen = 10;\r
        const wallL = room.x;\r
        const wallR = room.x + room.w;\r
        const fencePad = 7.5;\r
        const firstX = wallL + fencePad;\r
        const lastX = wallR - fencePad;\r
        const laneStep = (lastX - firstX) / lanes;\r
        const pedW = 2.6;\r
        const parts = [];\r
\r
        const pushFence = (xA, xB) => {\r
          const yMid = gateY + gateLen * 0.5;\r
          parts.push({\r
            x: Math.min(xA, xB), y: yMid - 0.8, w: Math.abs(xB - xA), h: 1.6, z0: 0, z1: 5.0,\r
            depth: this.worldToScreen((xA + xB) / 2, yMid, 2.5).depth,\r
            drawCustom: () => {\r
              const zoom = this.cam.zoom;\r
              ctx.save();\r
              ctx.lineCap = 'round';\r
              // Two vertical steel stanchion posts anchored by wall & outer cabinet\r
              for (const px of [xA + 0.6, xB - 0.6]) {\r
                const pb = this.worldToScreen(px, yMid, 0);\r
                const pt = this.worldToScreen(px, yMid, 4.9);\r
                ctx.strokeStyle = '#64748b';\r
                ctx.lineWidth = Math.max(1.5, 1.8 * zoom);\r
                ctx.beginPath(); ctx.moveTo(pb.x, pb.y); ctx.lineTo(pt.x, pt.y); ctx.stroke();\r
              }\r
              // Double horizontal stainless rails sealing the wall gap completely\r
              for (const rz of [2.1, 4.5]) {\r
                const ra = this.worldToScreen(xA, yMid, rz);\r
                const rb = this.worldToScreen(xB, yMid, rz);\r
                ctx.strokeStyle = '#cbd5e1';\r
                ctx.lineWidth = Math.max(1.6, 2.0 * zoom);\r
                ctx.beginPath(); ctx.moveTo(ra.x, ra.y); ctx.lineTo(rb.x, rb.y); ctx.stroke();\r
              }\r
              ctx.restore();\r
            }\r
          });\r
        };\r
\r
        // Side wall barrier fences (sealing Garberob wall <-> gate 0 and gate N <-> Security wall)\r
        pushFence(wallL, firstX - pedW * 0.5);\r
        pushFence(lastX + pedW * 0.5, wallR);\r
\r
        // 5 sleek brushed-slate + silver pedestals forming 4 clean passage lanes with translucent glass wings\r
        for (let i = 0; i <= lanes; i++) {\r
          const cx = firstX + i * laneStep;\r
          const px = cx - pedW * 0.5;\r
          parts.push({\r
            x: px, y: gateY, w: pedW, h: gateLen, z0: 0, z1: 5.8,\r
            depth: this.worldToScreen(cx, gateY + gateLen * 0.5, 2.9).depth,\r
            drawCustom: () => {\r
              // Lower brushed metallic housing + upper stainless top deck + warm amber card-reader LED\r
              this._drawBox3D(px, gateY, pedW, gateLen, 0, 4.7, '#94a3b8', '#475569', '#1e293b', 0.55);\r
              this._drawBox3D(px - 0.15, gateY - 0.2, pedW + 0.3, gateLen + 0.4, 4.7, 5.7, '#e2e8f0', '#64748b', '#334155', 0.5);\r
              const ledA = this.worldToScreen(cx, gateY + 1.6, 5.8);\r
              const ledB = this.worldToScreen(cx, gateY + gateLen - 1.6, 5.8);\r
              ctx.save();\r
              ctx.strokeStyle = '#f59e0b';\r
              ctx.lineWidth = Math.max(1.3, 1.6 * this.cam.zoom);\r
              ctx.lineCap = 'round';\r
              ctx.beginPath(); ctx.moveTo(ledA.x, ledA.y); ctx.lineTo(ledB.x, ledB.y); ctx.stroke();\r
              ctx.restore();\r
            }\r
          });\r
\r
          // Translucent glass flap wings inside each of the 4 passage lanes (never clips across pedestals!)\r
          if (i < lanes) {\r
            const laneL = cx + pedW * 0.5 + 0.3;\r
            const laneR = firstX + (i + 1) * laneStep - pedW * 0.5 - 0.3;\r
            const midLaneX = (laneL + laneR) * 0.5;\r
            const yFlap = gateY + gateLen * 0.52;\r
            parts.push({\r
              x: laneL, y: yFlap - 0.4, w: Math.max(1, laneR - laneL), h: 0.8, z0: 1.4, z1: 4.4,\r
              depth: this.worldToScreen(midLaneX, yFlap, 2.9).depth,\r
              drawCustom: () => {\r
                const gap = 0.7;\r
                const drawWing = (wx0, wx1) => {\r
                  const p0 = this.worldToScreen(wx0, yFlap, 1.5);\r
                  const p1 = this.worldToScreen(wx1, yFlap, 1.5);\r
                  const p2 = this.worldToScreen(wx1, yFlap, 4.3);\r
                  const p3 = this.worldToScreen(wx0, yFlap, 4.3);\r
                  this._drawPoly([p0, p1, p2, p3], 'rgba(125, 211, 252, 0.34)', 'rgba(186, 230, 253, 0.85)', 0.75);\r
                };\r
                drawWing(laneL, midLaneX - gap);\r
                drawWing(midLaneX + gap, laneR);\r
              }\r
            });\r
          }\r
        }\r
\r
        const orderedTurnstiles = this._sortBoxes3D(parts);\r
        for (const p of orderedTurnstiles) p.drawCustom();\r
      } else if (room.atmKiosk) {\r
        this._drawBox3D(room.x + 2, room.y + 2, room.w - 4, room.h - 4, 0, 8.5, '#22c55e', '#15803d', '#14532d', 0.7);\r
        const scr = this.worldToScreen(room.x + room.w / 2, room.y + room.h - 2, 5.2);\r
        ctx.fillStyle = '#dcfce7';\r
        ctx.fillRect(scr.x - 2.5, scr.y - 1.5, 5, 3);\r
      } else if (room.glassBooth) {\r
        const w1 = this.worldToScreen(room.x + 4, room.y + 1, 7.5);\r
        const w2 = this.worldToScreen(room.x + room.w - 4, room.y + 1, 7.5);\r
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)';\r
        ctx.lineWidth = Math.max(2, 2.5 * this.cam.zoom);\r
        ctx.beginPath(); ctx.moveTo(w1.x, w1.y); ctx.lineTo(w2.x, w2.y); ctx.stroke();\r
      } else if (room.id === 'b2-f1-entrance') {\r
        for (let s = 0; s < 3; s++) {\r
          const sy = room.y + room.h - 4 - s * 7;\r
          const l1 = this.worldToScreen(room.x + 6, sy, 0.5);\r
          const l2 = this.worldToScreen(room.x + room.w - 6, sy, 0.5);\r
          ctx.strokeStyle = lineCol;\r
          ctx.lineWidth = 1.2;\r
          ctx.beginPath(); ctx.moveTo(l1.x, l1.y); ctx.lineTo(l2.x, l2.y); ctx.stroke();\r
        }\r
      } else if (room.category === 'passage' || room.id === 'b2-f1-exit') {\r
        const cx = room.x + room.w / 2;\r
        const cy = room.y + room.h / 2;\r
        const isWest = room.x < 10;\r
        const pTail = this.worldToScreen(isWest ? cx + 6 : cx, isWest ? cy : cy + 6, 4);\r
        const pHead = this.worldToScreen(isWest ? cx - 6 : cx, isWest ? cy : cy - 6, 4);\r
        ctx.strokeStyle = cssVar('--blue-deep', '#123b74');\r
        ctx.lineWidth = 1.8;\r
        ctx.beginPath(); ctx.moveTo(pTail.x, pTail.y); ctx.lineTo(pHead.x, pHead.y); ctx.stroke();\r
\r
        if (room.id === 'b2-f3-passage') {\r
          for (let i = 0; i < 4; i++) {\r
            const wx0 = room.x + 6 + i * 13;\r
            const g1 = this.worldToScreen(wx0, room.y + room.h, 2.2);\r
            const g2 = this.worldToScreen(wx0 + 9, room.y + room.h, 2.2);\r
            ctx.strokeStyle = 'rgba(186, 230, 253, 0.85)';\r
            ctx.lineWidth = 2;\r
            ctx.beginPath(); ctx.moveTo(g1.x, g1.y); ctx.lineTo(g2.x, g2.y); ctx.stroke();\r
          }\r
        }\r
      }\r
    }\r
\r
    _drawQuadPrism3D(poly, z0, z1, topFill, sideFill, strokeCol, strokeW = 0.6) {\r
      const bot = poly.map((p) => this.worldToScreen(p.x, p.y, z0));\r
      const top = poly.map((p) => this.worldToScreen(p.x, p.y, z1));\r
      const sides = [];\r
      for (let i = 0; i < poly.length; i++) {\r
        const j = (i + 1) % poly.length;\r
        sides.push({\r
          pts: [bot[i], bot[j], top[j], top[i]],\r
          depth: (bot[i].depth + bot[j].depth) / 2\r
        });\r
      }\r
      sides.sort((a, b) => a.depth - b.depth);\r
      for (const s of sides) this._drawPoly(s.pts, sideFill, strokeCol, strokeW);\r
      this._drawPoly(top, topFill, strokeCol, strokeW);\r
    }\r
\r
    _drawFurnitureItem(item) {\r
      if (item.type === 'sofa') {\r
        if (item.orient === 'angled') {\r
          const dx = item.x2 - item.x1;\r
          const dy = item.y2 - item.y1;\r
          const len = Math.hypot(dx, dy) || 1;\r
          // Outward normal pointing East/South-East into the passage bay away from Storage wall\r
          let nx = dy / len;\r
          let ny = -dx / len;\r
          if (nx < 0) { nx = -nx; ny = -ny; }\r
          const d = item.depth || 8.5;\r
          const backD = 2.8;\r
          const seatPoly = [\r
            { x: item.x1, y: item.y1 },\r
            { x: item.x2, y: item.y2 },\r
            { x: item.x2 + nx * d, y: item.y2 + ny * d },\r
            { x: item.x1 + nx * d, y: item.y1 + ny * d }\r
          ];\r
          const backPoly = [\r
            { x: item.x1, y: item.y1 },\r
            { x: item.x2, y: item.y2 },\r
            { x: item.x2 + nx * backD, y: item.y2 + ny * backD },\r
            { x: item.x1 + nx * backD, y: item.y1 + ny * backD }\r
          ];\r
          this._drawQuadPrism3D(seatPoly, 0, 3.1, '#3b82f6', '#1d4ed8', '#1e3a8a', 0.6);\r
          this._drawQuadPrism3D(backPoly, 3.1, 6.1, '#2563eb', '#1e40af', '#1e3a8a', 0.55);\r
        } else {\r
          this._drawBox3D(item.x, item.y, item.w, item.h, 0, 3.2, '#3b82f6', '#1d4ed8', '#1e3a8a', 0.6);\r
          if (item.orient === 'v') {\r
            this._drawBox3D(item.x, item.y, 3, item.h, 3.2, 6.2, '#2563eb', '#1e40af', '#1e3a8a', 0.5);\r
          } else {\r
            this._drawBox3D(item.x, item.y, item.w, 3, 3.2, 6.2, '#2563eb', '#1e40af', '#1e3a8a', 0.5);\r
          }\r
        }\r
      }\r
    }\r
\r
    _drawFloorFeatures() {\r
      for (const item of this.floor.furniture || []) {\r
        this._drawFurnitureItem(item);\r
      }\r
    }\r
\r
    // Subtle recessed architectural facade window bays + basement light-wells (never drawn over doorways)\r
    _drawFacadeWindows(shell, wallH, isNewYear) {\r
      if (this.cam.zoom < 0.6) return;\r
      const ctx = this.ctx;\r
      const isDark = document.documentElement.dataset.theme !== 'blue';\r
      const frameCol = isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(71, 85, 105, 0.28)';\r
      const glassCol = cssVar('--nav-window', isNewYear ? 'rgba(236, 206, 148, 0.28)' : 'rgba(124, 156, 194, 0.34)');\r
      const wellBorder = cssVar('--nav-wall-side', '#64748b');\r
\r
      // Collect all exterior/facade doorway points so no facade window ever overlaps an exit/entrance door\r
      const facadeDoors = [];\r
      for (const r of this.floor.rooms) {\r
        const pts = [r.door, ...(r.extraDoors || [])].filter(Boolean);\r
        for (const dp of pts) {\r
          if (Math.abs(dp.y - shell.y) < 4 || Math.abs(dp.y - (shell.y + shell.h)) < 4) {\r
            facadeDoors.push(dp);\r
          }\r
        }\r
      }\r
\r
      for (const room of this.floor.rooms) {\r
        if (room.exterior || room.category === 'stairs' || room.noWalls) continue;\r
        const touchesNorth = Math.abs(room.y - shell.y) < 3;\r
        const touchesSouth = Math.abs(room.y + room.h - (shell.y + shell.h)) < 3;\r
        if (!touchesNorth && !touchesSouth) continue;\r
\r
        const count = Math.max(1, Math.round(room.w / 32));\r
        const bayW = room.w / count;\r
        const winW = Math.min(11, bayW * 0.44);\r
\r
        const drawBay = (wy, isNorth) => {\r
          for (let i = 0; i < count; i++) {\r
            const wx0 = room.x + bayW * (i + 0.5) - winW / 2;\r
            const wx1 = wx0 + winW;\r
            const wm = (wx0 + wx1) / 2;\r
            const hitsDoor = facadeDoors.some((dp) => Math.abs(dp.y - wy) < 4 && Math.abs(dp.x - wm) < winW * 0.5 + 10);\r
            if (hitsDoor) continue;\r
\r
            const p0 = this.worldToScreen(wx0, wy, wallH * 0.38);\r
            const p1 = this.worldToScreen(wx1, wy, wallH * 0.38);\r
            const p2 = this.worldToScreen(wx1, wy, wallH * 0.68);\r
            const p3 = this.worldToScreen(wx0, wy, wallH * 0.68);\r
            this._drawPoly([p0, p1, p2, p3], glassCol, frameCol, 0.7);\r
\r
            if (this.cam.zoom >= 1.05) {\r
              const m0 = this.worldToScreen(wm, wy, wallH * 0.38);\r
              const m1 = this.worldToScreen(wm, wy, wallH * 0.68);\r
              ctx.strokeStyle = frameCol;\r
              ctx.lineWidth = 0.6;\r
              ctx.beginPath();\r
              ctx.moveTo(m0.x, m0.y);\r
              ctx.lineTo(m1.x, m1.y);\r
              ctx.stroke();\r
            }\r
\r
            if (this.floor.basementWells) {\r
              const wellY = isNorth ? wy - 9 : wy;\r
              this._drawBox3D(wx0 - 1, wellY, winW + 2, 9, 0, 2.2, cssVar('--nav-unexcavated', '#d5dde7'), wellBorder, wellBorder, 0.65);\r
            }\r
          }\r
        };\r
\r
        if (touchesNorth) drawBay(shell.y, true);\r
        if (touchesSouth) drawBay(shell.y + shell.h, false);\r
      }\r
    }\r
\r
    _isPointInOtherRoom(wx, wy, ownerId) {\r
      for (const other of this.floor.rooms) {\r
        if (other.id === ownerId || other.exterior || other.noWalls) continue;\r
        if (wx >= other.x && wx <= other.x + other.w && wy >= other.y && wy <= other.y + other.h) {\r
          return true;\r
        }\r
      }\r
      return false;\r
    }\r
\r
    // ==================== 3D NEW YEAR DECOR (real 3D geometry projected through worldToScreen) ====================\r
\r
    _hash(i, j) {\r
      const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;\r
      return s - Math.floor(s);\r
    }\r
\r
    _onScreen(p, margin = 90) {\r
      return p.x > -margin && p.x < this.width + margin && p.y > -margin && p.y < this.height + margin;\r
    }\r
\r
    // Folded velvet bow: two loops + knot + hanging tails, all built in the wall plane (T, U) and projected in 3D\r
    _drawBow3D(cx, cy, cz, tx, ty, nx, ny, s) {\r
      const ctx = this.ctx;\r
      const red = '#c8283a';\r
      const redDark = '#8f1626';\r
      const redLight = '#e2485a';\r
      const pt = (a, u, c = 0) => [cx + tx * a + nx * c, cy + ty * a + ny * c, cz + u];\r
      const toScr = (p) => this.worldToScreen(p[0], p[1], p[2]);\r
\r
      // Tails\r
      for (const side of [-1, 1]) {\r
        const quad = [pt(side * 0.1 * s, -0.2 * s, 0.1), pt(side * 0.55 * s, -0.2 * s, 0.1), pt(side * 1.5 * s, -2.7 * s, 0.1), pt(side * 0.8 * s, -2.9 * s, 0.1)];\r
        this._drawPoly(quad.map(toScr), redDark, 'rgba(70,8,18,0.55)', 0.5);\r
      }\r
\r
      // Loops\r
      for (const side of [-1, 1]) {\r
        const loop = [];\r
        for (let k = 0; k < 14; k++) {\r
          const a = (k / 14) * Math.PI * 2;\r
          loop.push(pt(side * (s * 1.05 + Math.cos(a) * s * 0.95), Math.sin(a) * s * 0.95, 0.2));\r
        }\r
        this._drawPoly(loop.map(toScr), red, 'rgba(70,8,18,0.6)', 0.6);\r
\r
        const inner = [];\r
        for (let k = 0; k < 10; k++) {\r
          const a = (k / 10) * Math.PI * 2;\r
          inner.push(pt(side * (s * 1.05 + Math.cos(a) * s * 0.5), Math.sin(a) * s * 0.45 + 0.1 * s, 0.3));\r
        }\r
        this._drawPoly(inner.map(toScr), redLight, null);\r
      }\r
\r
      // Knot\r
      const knot = [];\r
      for (let k = 0; k < 10; k++) {\r
        const a = (k / 10) * Math.PI * 2;\r
        knot.push(pt(Math.cos(a) * s * 0.42, Math.sin(a) * s * 0.5, 0.4));\r
      }\r
      this._drawPoly(knot.map(toScr), redDark, '#f2c14e', 0.6);\r
    }\r
\r
    // Slim, optimized 3D pine garland: camera-facing only, light frond budget, crisp tinsel & twinkling lights\r
    _drawGarland3D(ax, ay, bx, by, nx, ny, wallH, reveal, phase, opts = {}) {\r
      const dx = bx - ax;\r
      const dy = by - ay;\r
      const len = Math.hypot(dx, dy);\r
      if (len < 6 || reveal <= 0.02) return;\r
\r
      const sA = this.worldToScreen(ax, ay, wallH);\r
      const sB = this.worldToScreen(bx, by, wallH);\r
      if (!this._onScreen(sA) && !this._onScreen(sB) && !this._onScreen({ x: (sA.x + sB.x) / 2, y: (sA.y + sB.y) / 2 })) return;\r
\r
      const ctx = this.ctx;\r
      const zoom = this.cam.zoom;\r
      const tx = dx / len;\r
      const ty = dy / len;\r
      const off = 0.65;\r
      const z0 = wallH - 0.35;\r
      const sag = opts.sag != null ? opts.sag : Math.min(3.4, 0.9 + len * 0.052);\r
      const steps = Math.max(4, Math.min(18, Math.round(len / 4.2)));\r
      const tEnd = Math.min(1, reveal);\r
      const alphaMul = opts.alpha != null ? opts.alpha : 1;\r
\r
      const curve = [];\r
      for (let i = 0; i <= steps; i++) {\r
        const t = i / steps;\r
        if (t > tEnd + 0.0001) break;\r
        const x = ax + dx * t + nx * off;\r
        const y = ay + dy * t + ny * off;\r
        const z = z0 - sag * Math.sin(Math.PI * t);\r
        curve.push({ i, t, x, y, z, scr: this.worldToScreen(x, y, z) });\r
      }\r
      if (curve.length < 2) return;\r
\r
      const spokes = zoom < 0.85 ? 3 : 4;\r
      const dark = [];\r
      const mid = [];\r
      const lit = [];\r
\r
      for (const c of curve) {\r
        for (let j = 0; j < spokes; j++) {\r
          const jitter = (this._hash(c.i + phase * 7, j) - 0.5) * 0.45;\r
          const th = (j / spokes) * Math.PI * 2 + jitter + c.i * 0.42;\r
          const cosT = Math.cos(th);\r
          const sinT = Math.sin(th);\r
          const L = 0.82 + this._hash(c.i, j + phase) * 0.52;\r
          const lean = (this._hash(j, c.i) - 0.5) * 1.1;\r
          const tipX = c.x + nx * cosT * L + tx * lean;\r
          const tipY = c.y + ny * cosT * L + ty * lean;\r
          const tipZ = c.z + sinT * L;\r
          const b = this.worldToScreen(tipX, tipY, tipZ);\r
          const seg = [c.scr.x, c.scr.y, b.x, b.y];\r
          if (sinT < -0.3) dark.push(seg);\r
          else if (sinT > 0.3) lit.push(seg);\r
          else mid.push(seg);\r
        }\r
      }\r
\r
      ctx.save();\r
      ctx.lineCap = 'round';\r
      ctx.globalAlpha = Math.min(1, reveal * 1.4) * alphaMul;\r
      const lw = Math.max(0.9, 1.08 * Math.pow(zoom, 0.78));\r
      const strokeBatch = (arr, col, width) => {\r
        if (!arr.length) return;\r
        ctx.beginPath();\r
        for (const s of arr) {\r
          ctx.moveTo(s[0], s[1]);\r
          ctx.lineTo(s[2], s[3]);\r
        }\r
        ctx.strokeStyle = col;\r
        ctx.lineWidth = width;\r
        ctx.stroke();\r
      };\r
\r
      // Slim twisted core + needle tufts\r
      ctx.beginPath();\r
      curve.forEach((c, idx) => {\r
        if (idx === 0) ctx.moveTo(c.scr.x, c.scr.y);\r
        else ctx.lineTo(c.scr.x, c.scr.y);\r
      });\r
      ctx.strokeStyle = '#0b3524';\r
      ctx.lineWidth = Math.max(1.4, 1.65 * zoom);\r
      ctx.stroke();\r
\r
      strokeBatch(dark, '#0f4a30', lw * 1.05);\r
      strokeBatch(mid, '#1f7a4c', lw);\r
      strokeBatch(lit, '#4fb77f', lw * 0.85);\r
\r
      // Subtle gold tinsel strand\r
      ctx.beginPath();\r
      curve.forEach((c, idx) => {\r
        const wob = Math.sin(c.i * 1.55 + phase) * 0.42;\r
        const p = this.worldToScreen(c.x + nx * 0.35, c.y + ny * 0.35, c.z + 0.25 + wob * 0.45);\r
        if (idx === 0) ctx.moveTo(p.x, p.y);\r
        else ctx.lineTo(p.x, p.y);\r
      });\r
      ctx.strokeStyle = '#f2c14e';\r
      ctx.lineWidth = Math.max(0.75, 0.92 * zoom);\r
      ctx.stroke();\r
\r
      // Compact fairy bulbs (3 per segment)\r
      const bulbT = len > 32 ? [0.18, 0.5, 0.82] : [0.28, 0.72];\r
      const bulbCols = ['#ffd978', '#ff6a79', '#7fe0ff'];\r
      bulbT.forEach((bt, bi) => {\r
        if (bt > tEnd) return;\r
        const bx3 = ax + dx * bt + nx * (off + 0.35);\r
        const by3 = ay + dy * bt + ny * (off + 0.35);\r
        const bz3 = z0 - sag * Math.sin(Math.PI * bt) - 0.65;\r
        const p = this.worldToScreen(bx3, by3, bz3);\r
        const tw = 0.62 + 0.38 * Math.sin(this.timeTick * 2.4 + bi * 1.9 + phase);\r
        const col = bulbCols[(bi + phase) % bulbCols.length];\r
        const rr = Math.max(1.15, 1.35 * Math.pow(zoom, 0.72));\r
        ctx.globalAlpha = 0.18 * tw * reveal * alphaMul;\r
        ctx.fillStyle = col;\r
        ctx.beginPath();\r
        ctx.arc(p.x, p.y, rr * 2.2, 0, Math.PI * 2);\r
        ctx.fill();\r
        ctx.globalAlpha = Math.min(1, reveal * 1.4) * alphaMul;\r
        ctx.fillStyle = col;\r
        ctx.beginPath();\r
        ctx.arc(p.x, p.y, rr, 0, Math.PI * 2);\r
        ctx.fill();\r
      });\r
      ctx.restore();\r
\r
      // Small dainty anchor bow at corners (deduped)\r
      if (!opts.noBows && reveal > 0.6 && alphaMul > 0.45) {\r
        for (const [px, py] of [[ax, ay], [bx, by]]) {\r
          const key = \`\${Math.round(px)}:\${Math.round(py)}\`;\r
          if (this._bowKeys.has(key)) continue;\r
          this._bowKeys.add(key);\r
          this._drawBow3D(px + nx * (off + 0.15), py + ny * (off + 0.15), z0 - 0.35, tx, ty, nx, ny, 0.95);\r
        }\r
      }\r
    }\r
\r
    // Compact 3D wreath mounted high at the doorway lintel so it NEVER obstructs door openings\r
    _drawWreath3D(cx, cy, nx, ny, tx, ty, wallH, reveal, alphaMul = 1) {\r
      if (reveal < 0.3 || alphaMul < 0.1) return;\r
      const ctx = this.ctx;\r
      const zoom = this.cam.zoom;\r
      const R = 1.95;\r
      const off = 0.75;\r
      const zc = wallH - 0.45;\r
      const ox = cx + nx * off;\r
      const oy = cy + ny * off;\r
      const P = (a, c, u) => this.worldToScreen(ox + tx * a + nx * c, oy + ty * a + ny * c, zc + u);\r
\r
      const center = P(0, 0, 0);\r
      if (!this._onScreen(center)) return;\r
\r
      const dark = [];\r
      const mid = [];\r
      const lit = [];\r
      const count = 12;\r
      for (let k = 0; k < count; k++) {\r
        const phi = (k / count) * Math.PI * 2;\r
        const cp = Math.cos(phi);\r
        const sp = Math.sin(phi);\r
        for (const tilt of [-0.9, 0.9]) {\r
          const L = 0.78 + this._hash(k, tilt + 3) * 0.32;\r
          const a = P(cp * R, 0, sp * R);\r
          const b = P(cp * (R + L * 0.85), tilt * L * 0.7, sp * (R + L * 0.85));\r
          const seg = [a.x, a.y, b.x, b.y];\r
          if (sp < -0.35) dark.push(seg);\r
          else if (sp > 0.35) lit.push(seg);\r
          else mid.push(seg);\r
        }\r
      }\r
\r
      ctx.save();\r
      ctx.lineCap = 'round';\r
      ctx.globalAlpha = Math.min(1, reveal * 1.3) * alphaMul;\r
      const lw = Math.max(0.95, 1.15 * Math.pow(zoom, 0.78));\r
\r
      ctx.beginPath();\r
      for (let k = 0; k <= 18; k++) {\r
        const phi = (k / 18) * Math.PI * 2;\r
        const p = P(Math.cos(phi) * R, 0, Math.sin(phi) * R);\r
        if (k === 0) ctx.moveTo(p.x, p.y);\r
        else ctx.lineTo(p.x, p.y);\r
      }\r
      ctx.strokeStyle = '#0b3524';\r
      ctx.lineWidth = Math.max(1.6, 2.0 * zoom);\r
      ctx.stroke();\r
\r
      const batch = (arr, col, w) => {\r
        if (!arr.length) return;\r
        ctx.beginPath();\r
        for (const s of arr) {\r
          ctx.moveTo(s[0], s[1]);\r
          ctx.lineTo(s[2], s[3]);\r
        }\r
        ctx.strokeStyle = col;\r
        ctx.lineWidth = w;\r
        ctx.stroke();\r
      };\r
      batch(dark, '#0f4a30', lw * 1.05);\r
      batch(mid, '#1f7a4c', lw);\r
      batch(lit, '#4fb77f', lw * 0.85);\r
\r
      const berryCols = ['#e0364b', '#f2c14e', '#e0364b', '#f2c14e'];\r
      for (let k = 0; k < 4; k++) {\r
        const phi = (k / 4) * Math.PI * 2 + 0.5;\r
        const p = P(Math.cos(phi) * (R + 0.25), 0.6, Math.sin(phi) * (R + 0.25));\r
        ctx.fillStyle = berryCols[k];\r
        ctx.beginPath();\r
        ctx.arc(p.x, p.y, Math.max(1.0, 1.15 * Math.pow(zoom, 0.72)), 0, Math.PI * 2);\r
        ctx.fill();\r
      }\r
      ctx.restore();\r
\r
      this._drawBow3D(ox + nx * 0.25, oy + ny * 0.25, zc + R + 0.15, tx, ty, nx, ny, 0.88);\r
    }\r
\r
    // Hype faceted 3D Christmas tree with presents (all geometry projected, depth-sorted)\r
    _drawTree3D(tx, ty, reveal) {\r
      const ctx = this.ctx;\r
      const zoom = this.cam.zoom;\r
      const sc = Math.min(1, reveal * 1.15);\r
      if (sc < 0.05) return;\r
\r
      const centerP = this.worldToScreen(tx, ty, 0);\r
      if (!this._onScreen(centerP, 140)) return;\r
      const centerDepth = centerP.depth;\r
\r
      // Ground shadow\r
      const shadow = [];\r
      for (let k = 0; k < 24; k++) {\r
        const a = (k / 24) * Math.PI * 2;\r
        shadow.push(this.worldToScreen(tx + Math.cos(a) * 14 * sc + 2, ty + Math.sin(a) * 14 * sc + 2, 0));\r
      }\r
      this._drawPoly(shadow, 'rgba(6,14,28,0.34)', null);\r
\r
      const tiers = [\r
        { z0: 5, h: 22, R: 11.8 },\r
        { z0: 17, h: 19, R: 9.6 },\r
        { z0: 28, h: 17, R: 7.6 },\r
        { z0: 38, h: 15, R: 5.6 },\r
        { z0: 47, h: 13, R: 3.6 }\r
      ];\r
      const topZ = (tiers[4].z0 + tiers[4].h) * sc;\r
      const sides = 10;\r
      const lightAng = -2.2;\r
\r
      const assemblies = [];\r
\r
      // Gifts\r
      const gifts = [\r
        { x: tx - 17, y: ty + 7, w: 8, h: 7, zh: 5.5, top: '#d6384a', side: '#9f1f2f', rib: '#f2c14e' },\r
        { x: tx + 9, y: ty + 9, w: 9, h: 8, zh: 4.5, top: '#3a8bd6', side: '#235f9a', rib: '#ffffff' },\r
        { x: tx - 6, y: ty + 11, w: 7, h: 6, zh: 4, top: '#f2c14e', side: '#bf8f22', rib: '#c8283a' }\r
      ];\r
      for (const g of gifts) {\r
        assemblies.push({\r
          depth: this.worldToScreen(g.x + g.w / 2, g.y + g.h / 2, 0).depth,\r
          draw: () => {\r
            const top = this._drawBox3D(g.x, g.y, g.w, g.h, 0, g.zh * sc, g.top, g.side, 'rgba(20,20,40,0.45)', 0.6);\r
            const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });\r
            const m01 = mid(top[0], top[1]);\r
            const m32 = mid(top[3], top[2]);\r
            const m12 = mid(top[1], top[2]);\r
            const m03 = mid(top[0], top[3]);\r
            ctx.strokeStyle = g.rib;\r
            ctx.lineWidth = Math.max(1.2, 1.5 * zoom);\r
            ctx.beginPath();\r
            ctx.moveTo(m01.x, m01.y);\r
            ctx.lineTo(m32.x, m32.y);\r
            ctx.moveTo(m12.x, m12.y);\r
            ctx.lineTo(m03.x, m03.y);\r
            ctx.stroke();\r
            const c = mid(m01, m32);\r
            ctx.fillStyle = g.rib;\r
            ctx.beginPath();\r
            ctx.arc(c.x, c.y - 1, Math.max(1.4, 1.7 * zoom), 0, Math.PI * 2);\r
            ctx.fill();\r
          }\r
        });\r
      }\r
\r
      // Tree body\r
      assemblies.push({\r
        depth: centerDepth,\r
        draw: () => {\r
          // Trunk\r
          this._drawBox3D(tx - 2.2, ty - 2.2, 4.4, 4.4, 0, 6 * sc, '#6b4528', '#4a2f1a', 'rgba(20,10,5,0.5)', 0.5);\r
\r
          const ringPts = (R, z) => {\r
            const arr = [];\r
            for (let i = 0; i < sides; i++) {\r
              const a = (i / sides) * Math.PI * 2;\r
              arr.push({ a, p: this.worldToScreen(tx + Math.cos(a) * R * sc, ty + Math.sin(a) * R * sc, z * sc) });\r
            }\r
            return arr;\r
          };\r
\r
          tiers.forEach((tier, ti) => {\r
            const base = ringPts(tier.R, tier.z0);\r
            const apex = this.worldToScreen(tx, ty, (tier.z0 + tier.h) * sc);\r
            const faces = [];\r
            for (let i = 0; i < sides; i++) {\r
              const b0 = base[i];\r
              const b1 = base[(i + 1) % sides];\r
              const am = (b0.a + b1.a) / 2 + (i === sides - 1 ? Math.PI / sides : 0);\r
              const depth = (b0.p.depth + b1.p.depth + apex.depth) / 3;\r
              faces.push({ b0: b0.p, b1: b1.p, am, depth });\r
            }\r
            faces.sort((a, b) => a.depth - b.depth);\r
            for (const f of faces) {\r
              const shade = 0.5 + 0.5 * Math.cos(f.am - lightAng);\r
              const r = Math.round(12 + shade * 46);\r
              const g = Math.round(58 + shade * 108);\r
              const b = Math.round(40 + shade * 70);\r
              this._drawPoly([apex, f.b0, f.b1], \`rgb(\${r},\${g},\${b})\`, 'rgba(6,36,24,0.55)', 0.5);\r
              // Frosted lower rim\r
              ctx.strokeStyle = 'rgba(226,246,238,0.45)';\r
              ctx.lineWidth = Math.max(0.8, 1.0 * zoom);\r
              ctx.beginPath();\r
              ctx.moveTo(f.b0.x, f.b0.y);\r
              ctx.lineTo(f.b1.x, f.b1.y);\r
              ctx.stroke();\r
            }\r
          });\r
\r
          // Spiral gold tinsel on the front side only\r
          const radiusAt = (z) => {\r
            let r = 0.5;\r
            for (const t of tiers) {\r
              if (z >= t.z0 && z <= t.z0 + t.h) r = Math.max(r, t.R * (1 - (z - t.z0) / t.h) + 0.5);\r
            }\r
            return r;\r
          };\r
          ctx.save();\r
          ctx.lineCap = 'round';\r
          ctx.strokeStyle = '#f2c14e';\r
          ctx.lineWidth = Math.max(1.1, 1.4 * zoom);\r
          let prev = null;\r
          const N = 90;\r
          for (let k = 0; k <= N; k++) {\r
            const u = k / N;\r
            const z = 7 + u * 44;\r
            const rr = radiusAt(z) + 0.5;\r
            const a = u * Math.PI * 2 * 6.5;\r
            const p = this.worldToScreen(tx + Math.cos(a) * rr * sc, ty + Math.sin(a) * rr * sc, z * sc);\r
            const front = p.depth > centerDepth - 0.5;\r
            if (front && prev) {\r
              ctx.beginPath();\r
              ctx.moveTo(prev.x, prev.y);\r
              ctx.lineTo(p.x, p.y);\r
              ctx.stroke();\r
            }\r
            prev = front ? p : null;\r
          }\r
          ctx.restore();\r
\r
          // Ornaments and tiny lights\r
          const ornCols = ['#e0364b', '#f2c14e', '#6fd3ff', '#f4f1ea', '#b87dff'];\r
          for (let n = 0; n < 16; n++) {\r
            const tier = tiers[n % 5];\r
            const a = n * 2.399 + 0.4;\r
            const f = 0.16 + ((n * 37) % 56) / 100;\r
            const z = tier.z0 + f * tier.h;\r
            const rr = tier.R * (1 - f) * 0.98 + 0.3;\r
            const p = this.worldToScreen(tx + Math.cos(a) * rr * sc, ty + Math.sin(a) * rr * sc, z * sc);\r
            if (p.depth < centerDepth - 0.5) continue;\r
            const col = ornCols[n % ornCols.length];\r
            const rad = Math.max(1.5, 1.85 * Math.pow(zoom, 0.75)) * (0.5 + 0.5 * sc);\r
            const tw = 0.6 + 0.4 * Math.sin(this.timeTick * 2.1 + n * 1.3);\r
            ctx.globalAlpha = 0.2 * tw;\r
            ctx.fillStyle = col;\r
            ctx.beginPath();\r
            ctx.arc(p.x, p.y, rad * 2.4, 0, Math.PI * 2);\r
            ctx.fill();\r
            ctx.globalAlpha = 1;\r
            ctx.beginPath();\r
            ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);\r
            ctx.fill();\r
            ctx.fillStyle = 'rgba(255,255,255,0.9)';\r
            ctx.beginPath();\r
            ctx.arc(p.x - rad * 0.32, p.y - rad * 0.32, rad * 0.33, 0, Math.PI * 2);\r
            ctx.fill();\r
          }\r
\r
          // Star topper\r
          const star = this.worldToScreen(tx, ty, (topZ / sc + 3.2) * sc);\r
          const outer = Math.max(3.4, 4.6 * Math.sqrt(zoom)) * (0.5 + 0.5 * sc);\r
          const pulse = 0.75 + 0.25 * Math.sin(this.timeTick * 2.6);\r
          ctx.globalAlpha = 0.2 * pulse;\r
          ctx.fillStyle = '#ffe28a';\r
          ctx.beginPath();\r
          ctx.arc(star.x, star.y, outer * 2.7, 0, Math.PI * 2);\r
          ctx.fill();\r
          ctx.globalAlpha = 1;\r
          ctx.beginPath();\r
          for (let k = 0; k < 10; k++) {\r
            const rad = k % 2 === 0 ? outer : outer * 0.45;\r
            const a = -Math.PI / 2 + (k * Math.PI) / 5;\r
            const x = star.x + Math.cos(a) * rad;\r
            const y = star.y + Math.sin(a) * rad;\r
            if (k === 0) ctx.moveTo(x, y);\r
            else ctx.lineTo(x, y);\r
          }\r
          ctx.closePath();\r
          ctx.fillStyle = '#ffd75e';\r
          ctx.fill();\r
          ctx.strokeStyle = '#fff3b0';\r
          ctx.lineWidth = 0.8;\r
          ctx.stroke();\r
        }\r
      });\r
\r
      assemblies.sort((a, b) => a.depth - b.depth);\r
      for (const asm of assemblies) asm.draw();\r
    }\r
\r
    // Festive 3D decor: camera-facing garlands (never bleeding through walls), selective landmark wreaths, centered tree\r
    _drawNewYearDecor(shell, wallH) {\r
      const ctx = this.ctx;\r
      const reveal = 1 - Math.pow(1 - this.nyIntro, 3);\r
      const doorHalf = 5.5;\r
      this._bowKeys = new Set();\r
\r
      // Unit horizontal vector pointing FROM floor TOWARD camera\r
      const toCamX = Math.sin(this.cam.yaw);\r
      const toCamY = Math.cos(this.cam.yaw);\r
      const wallFacingAlpha = (nx, ny) => {\r
        const dot = nx * toCamX + ny * toCamY;\r
        if (dot <= 0.08) return 0; // Wall faces away -> occluded behind solid wall\r
        return Math.min(1, (dot - 0.08) / 0.26);\r
      };\r
\r
      // Only place wreaths on key landmark entrances (never on every classroom door)\r
      const WREATH_ROOMS = new Set([\r
        'b2-f1-project',\r
        'b2-f1-dining',\r
        'b2-f1-cloakroom',\r
        'b2-f1-security',\r
        'b2-f2-247',\r
        'b2-f3-324',\r
        'b2-f4-profkom'\r
      ]);\r
\r
      // 1. Subtle frosted snow rim on North and South roofline\r
      if (reveal > 0.1) {\r
        ctx.save();\r
        ctx.strokeStyle = 'rgba(226, 240, 255, 0.38)';\r
        ctx.lineWidth = Math.max(1.2, 1.5 * this.cam.zoom);\r
        ctx.lineCap = 'round';\r
        const roofEdges = [\r
          [shell.x, shell.y, shell.x + shell.w * reveal, shell.y],\r
          [shell.x, shell.y + shell.h, shell.x + shell.w * reveal, shell.y + shell.h]\r
        ];\r
        for (const [x0, y0, x1, y1] of roofEdges) {\r
          const s0 = this.worldToScreen(x0, y0, wallH + 0.2);\r
          const s1 = this.worldToScreen(x1, y1, wallH + 0.2);\r
          ctx.beginPath(); ctx.moveTo(s0.x, s0.y); ctx.lineTo(s1.x, s1.y); ctx.stroke();\r
        }\r
        ctx.restore();\r
      }\r
\r
      // 2. Camera-facing garlands on corridor walls (strictly culled when wall faces away)\r
      const jobs = [];\r
      this.floor.rooms.forEach((room, roomIdx) => {\r
        if (room.exterior || room.noWalls || room.category === 'stairs') return;\r
        if (!room.door) return;\r
\r
        const polyWorld = this._roomPolyWorld(room);\r
        const openEdges = room.openEdges || [];\r
        const bounds = {\r
          minX: Math.min(...polyWorld.map((p) => p.x)),\r
          maxX: Math.max(...polyWorld.map((p) => p.x)),\r
          minY: Math.min(...polyWorld.map((p) => p.y)),\r
          maxY: Math.max(...polyWorld.map((p) => p.y))\r
        };\r
\r
        for (let i = 0; i < polyWorld.length; i++) {\r
          const a = polyWorld[i];\r
          const b = polyWorld[(i + 1) % polyWorld.length];\r
          const len = Math.hypot(b.x - a.x, b.y - a.y);\r
          if (len < 6) continue;\r
\r
          const side = this._classifyEdgeSide(a, b, bounds);\r
          if (side && openEdges.includes(side)) continue;\r
\r
          const dx = b.x - a.x;\r
          const dy = b.y - a.y;\r
          const tProj = ((room.door.x - a.x) * dx + (room.door.y - a.y) * dy) / (len * len);\r
          if (tProj < 0 || tProj > 1) continue;\r
\r
          const px = a.x + tProj * dx;\r
          const py = a.y + tProj * dy;\r
          if (Math.hypot(room.door.x - px, room.door.y - py) > 3.5) continue;\r
\r
          const tx = dx / len;\r
          const ty = dy / len;\r
          const nx = dy / len;\r
          const ny = -dx / len;\r
          const fAlpha = wallFacingAlpha(nx, ny);\r
          if (fAlpha <= 0) break;\r
\r
          const halfT = Math.min(0.45, doorHalf / len);\r
          const t1 = Math.max(0, tProj - halfT);\r
          const t2 = Math.min(1, tProj + halfT);\r
          const doorL = { x: a.x + dx * t1, y: a.y + dy * t1 };\r
          const doorR = { x: a.x + dx * t2, y: a.y + dy * t2 };\r
\r
          const blockedAt = (mx, my) => this._isPointInOtherRoom(mx + nx * 5, my + ny * 5, room.id);\r
\r
          if (Math.hypot(doorL.x - a.x, doorL.y - a.y) >= 10 && !blockedAt((a.x + doorL.x) / 2, (a.y + doorL.y) / 2)) {\r
            jobs.push({ kind: 'g', ax: a.x, ay: a.y, bx: doorL.x, by: doorL.y, nx, ny, alpha: fAlpha, phase: roomIdx * 3 });\r
          }\r
          if (Math.hypot(b.x - doorR.x, b.y - doorR.y) >= 10 && !blockedAt((doorR.x + b.x) / 2, (doorR.y + b.y) / 2)) {\r
            jobs.push({ kind: 'g', ax: doorR.x, ay: doorR.y, bx: b.x, by: b.y, nx, ny, alpha: fAlpha, phase: roomIdx * 3 + 5 });\r
          }\r
          if (WREATH_ROOMS.has(room.id) && !blockedAt((doorL.x + doorR.x) / 2, (doorL.y + doorR.y) / 2)) {\r
            jobs.push({ kind: 'wreath', ax: doorL.x, ay: doorL.y, bx: doorR.x, by: doorR.y, nx, ny, tx, ty, alpha: fAlpha, phase: roomIdx * 3 + 2 });\r
          }\r
          break;\r
        }\r
      });\r
\r
      // Draw back-to-front so nearer garlands overlap farther ones\r
      jobs.forEach((j) => {\r
        j.depth = this.worldToScreen((j.ax + j.bx) / 2, (j.ay + j.by) / 2, 0).depth;\r
      });\r
      jobs.sort((p, q) => p.depth - q.depth);\r
\r
      for (const j of jobs) {\r
        if (j.kind === 'g') {\r
          this._drawGarland3D(j.ax, j.ay, j.bx, j.by, j.nx, j.ny, wallH, reveal, j.phase, { alpha: j.alpha });\r
        } else {\r
          this._drawWreath3D((j.ax + j.bx) / 2, (j.ay + j.by) / 2, j.nx, j.ny, j.tx, j.ty, wallH, reveal, j.alpha);\r
        }\r
      }\r
\r
      // Main entrance facade garlands + landmark wreath (only when South facade faces camera)\r
      if (this.floor.number === 1) {\r
        const southAlpha = wallFacingAlpha(0, 1);\r
        if (southAlpha > 0) {\r
          const fy = shell.y + shell.h;\r
          this._drawGarland3D(274, fy, 332, fy, 0, 1, wallH, reveal, 7, { alpha: southAlpha });\r
          this._drawGarland3D(354, fy, 430, fy, 0, 1, wallH, reveal, 13, { alpha: southAlpha });\r
          this._drawWreath3D(343, fy, 0, 1, -1, 0, wallH, reveal, southAlpha);\r
        }\r
      }\r
\r
      // 3. Christmas tree centered in the open Floor 1 main hall (clear of columns, turnstiles, sofa & ОЛ)\r
      if (this.floor.number === 1 && reveal > 0.15) {\r
        this._drawTree3D(342, 116, reveal);\r
      }\r
\r
      // 4. Gentle falling snow overlay\r
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {\r
        ctx.save();\r
        for (const sf of this.snowflakes) {\r
          sf.y = (sf.y + sf.speed) % 1;\r
          sf.x = (sf.x + sf.drift + 1) % 1;\r
          const sx = sf.x * this.width;\r
          const sy = sf.y * this.height;\r
          if (sf.crystal) {\r
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';\r
            ctx.lineWidth = 0.9;\r
            const cr = sf.r * 1.4;\r
            for (let k = 0; k < 3; k++) {\r
              const a = (k * Math.PI) / 3 + this.timeTick * 0.15;\r
              ctx.beginPath();\r
              ctx.moveTo(sx - Math.cos(a) * cr, sy - Math.sin(a) * cr);\r
              ctx.lineTo(sx + Math.cos(a) * cr, sy + Math.sin(a) * cr);\r
              ctx.stroke();\r
            }\r
          } else {\r
            ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';\r
            ctx.beginPath();\r
            ctx.arc(sx, sy, sf.r, 0, Math.PI * 2);\r
            ctx.fill();\r
          }\r
        }\r
        ctx.restore();\r
      }\r
    }\r
\r
    _roomColors(room) {\r
      const cat = room.category;\r
      if (cat === 'entrance' || cat === 'passage') {\r
        return { top: cssVar('--nav-entrance', '#b8e3d6'), side: cssVar('--nav-entrance-side', '#89cbb8') };\r
      }\r
      if (cat === 'dining') return { top: cssVar('--nav-food', '#f3e1d0'), side: cssVar('--nav-food-side', '#d8beaa') };\r
      if (cat === 'restroom_f') return { top: cssVar('--nav-wc-f', '#f3dce8'), side: cssVar('--nav-wc-f-side', '#d6b4c6') };\r
      if (cat === 'restroom_m') return { top: cssVar('--nav-wc-m', '#d7eaf9'), side: cssVar('--nav-wc-m-side', '#aecde8') };\r
      if (cat === 'cloakroom' || cat === 'security') {\r
        return { top: cssVar('--nav-service', '#e3e8f0'), side: cssVar('--nav-service-side', '#c6d0de') };\r
      }\r
      return { top: cssVar('--nav-room', '#eef3f9'), side: cssVar('--nav-wall-side', '#9eb0c7') };\r
    }\r
\r
    render() {\r
      const ctx = this.ctx;\r
      ctx.save();\r
      ctx.scale(this.dpr, this.dpr);\r
\r
      const isNewYear = document.documentElement.dataset.theme === 'newyear';\r
      if (isNewYear) {\r
        if (!this._wasNewYear) {\r
          this.nyIntro = 0;\r
          this._wasNewYear = true;\r
        }\r
        this.nyIntro = Math.min(1, this.nyIntro + 0.025);\r
      } else {\r
        this._wasNewYear = false;\r
        this.nyIntro = 0;\r
      }\r
\r
      ctx.fillStyle = cssVar('--nav-map', '#edf2f9');\r
      ctx.fillRect(0, 0, this.width, this.height);\r
\r
      if (!this.floor) {\r
        ctx.restore();\r
        return;\r
      }\r
\r
      const fw = this.floor.width || 1250;\r
      const fh = this.floor.height || 270;\r
      const wallHeight = this.cam.pitch > 0.04 ? 11 : 0;\r
      const wallBorder = cssVar('--nav-wall', '#b7c6da');\r
      const wallTopCol = cssVar('--nav-wall', '#c4d1e2');\r
      const wallSideCol = cssVar('--nav-wall-side', '#9eb0c7');\r
\r
      // 1. Subtle drafting grid\r
      ctx.strokeStyle = cssVar('--nav-grid', '#dfe7f2');\r
      ctx.lineWidth = 1;\r
      for (let gx = 0; gx <= fw; gx += 100) {\r
        const a = this.worldToScreen(gx, 0, 0);\r
        const b = this.worldToScreen(gx, fh, 0);\r
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();\r
      }\r
\r
      // 2. Unified seamless building floor (or per-component floor on custom polygon scans)\r
      const shell = this.floor.customPlan\r
        ? null\r
        : (this.floor.buildingShell !== undefined ? this.floor.buildingShell : { x: 24, y: 52, w: 1204, h: 150 });\r
      if (shell) {\r
        if (wallHeight > 0) {\r
          const shPts = [\r
            this.worldToScreen(shell.x, shell.y, -3),\r
            this.worldToScreen(shell.x + shell.w, shell.y, -3),\r
            this.worldToScreen(shell.x + shell.w, shell.y + shell.h, -3),\r
            this.worldToScreen(shell.x, shell.y + shell.h, -3)\r
          ];\r
          this._drawPoly(shPts.map((p) => ({ x: p.x + 3, y: p.y + 7 })), cssVar('--nav-floor-shadow', 'rgba(27,58,107,0.11)'), null);\r
        }\r
        const plate = [\r
          this.worldToScreen(shell.x, shell.y, 0),\r
          this.worldToScreen(shell.x + shell.w, shell.y, 0),\r
          this.worldToScreen(shell.x + shell.w, shell.y + shell.h, 0),\r
          this.worldToScreen(shell.x, shell.y + shell.h, 0)\r
        ];\r
        this._drawPoly(plate, cssVar('--nav-corridor', '#d6e3f0'), wallBorder, 1.5);\r
      } else {\r
        const shadowCol = cssVar('--nav-floor-shadow', 'rgba(27,58,107,0.11)');\r
        const corFill = cssVar('--nav-corridor', '#d6e3f0');\r
        if (wallHeight > 0) {\r
          for (const rm of this.floor.rooms) {\r
            const poly = this._roomPolyWorld(rm);\r
            const shPts = poly.map((p) => {\r
              const s = this.worldToScreen(p.x, p.y, -2.5);\r
              return { x: s.x + 2, y: s.y + 5 };\r
            });\r
            this._drawPoly(shPts, shadowCol, null);\r
          }\r
        }\r
        for (const c of this.floor.corridors || []) {\r
          const cPoly = Array.isArray(c.poly) && c.poly.length >= 3\r
            ? c.poly\r
            : [{ x: c.x, y: c.y }, { x: c.x + c.w, y: c.y }, { x: c.x + c.w, y: c.y + c.h }, { x: c.x, y: c.y + c.h }];\r
          if (wallHeight > 0) {\r
            const cSh = cPoly.map((p) => {\r
              const s = this.worldToScreen(p.x, p.y, -2.5);\r
              return { x: s.x + 2, y: s.y + 5 };\r
            });\r
            this._drawPoly(cSh, shadowCol, null);\r
          }\r
          const cPts = cPoly.map((p) => this.worldToScreen(p.x, p.y, 0));\r
          this._drawPoly(cPts, corFill, wallBorder, 1.1);\r
        }\r
      }\r
\r
      // 3. Unexcavated zones\r
      for (const z of this.floor.zones || []) {\r
        const zPts = [\r
          this.worldToScreen(z.x, z.y, 0),\r
          this.worldToScreen(z.x + z.w, z.y, 0),\r
          this.worldToScreen(z.x + z.w, z.y + z.h, 0),\r
          this.worldToScreen(z.x, z.y + z.h, 0)\r
        ];\r
        this._drawPoly(zPts, cssVar('--nav-unexcavated', '#d5dde7'), wallBorder, 1);\r
      }\r
\r
      // Corridor section partitions\r
      for (const div of this.floor.corridorDividers || []) {\r
        const p1 = this.worldToScreen(div.x, div.y, 0);\r
        const p2 = this.worldToScreen(div.x, div.y + div.h, 0);\r
        ctx.strokeStyle = wallBorder;\r
        ctx.lineWidth = 1.2;\r
        ctx.setLineDash([4, 3]);\r
        ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();\r
        ctx.setLineDash([]);\r
      }\r
\r
      // 4. Unified depth-sorted pass: Rooms, Staircases, Extra Walls, Columns, Sofa\r
      const sceneItems = this.floor.rooms.map((rm) => ({\r
        kind: 'room',\r
        room: rm,\r
        depth: this.worldToScreen(rm.x + rm.w / 2, rm.y + rm.h / 2, 0).depth\r
      }));\r
      for (const ew of this.floor.extraWalls || []) {\r
        sceneItems.push({\r
          kind: 'extraWall',\r
          wall: ew,\r
          depth: this.worldToScreen((ew.a.x + ew.b.x) / 2, (ew.a.y + ew.b.y) / 2, 0).depth\r
        });\r
      }\r
      for (const col of this.floor.columns || []) {\r
        sceneItems.push({\r
          kind: 'column',\r
          col,\r
          depth: this.worldToScreen(col.x, col.y, 0).depth\r
        });\r
      }\r
      for (const item of this.floor.furniture || []) {\r
        const fx = item.orient === 'angled' ? (item.x1 + item.x2) / 2 + 4 : item.x + item.w / 2;\r
        const fy = item.orient === 'angled' ? (item.y1 + item.y2) / 2 + 2 : item.y + item.h / 2;\r
        sceneItems.push({\r
          kind: 'furniture',\r
          item,\r
          depth: this.worldToScreen(fx, fy, 0).depth\r
        });\r
      }\r
      sceneItems.sort((a, b) => a.depth - b.depth);\r
\r
      // Exact wall-plane occlusion order for wall-adjacent furniture (e.g. sofa flush against Storage bevel wall)\r
      const camDirX = Math.sin(this.cam.yaw);\r
      const camDirY = Math.cos(this.cam.yaw);\r
      for (const furn of sceneItems.filter((it) => it.kind === 'furniture' && it.item.againstRoomId && it.item.wallNormal)) {\r
        const fIdx = sceneItems.indexOf(furn);\r
        const rIdx = sceneItems.findIndex((it) => it.kind === 'room' && it.room.id === furn.item.againstRoomId);\r
        if (fIdx < 0 || rIdx < 0) continue;\r
        const dot = furn.item.wallNormal.x * camDirX + furn.item.wallNormal.y * camDirY;\r
        if (dot >= 0 && fIdx < rIdx) {\r
          sceneItems.splice(fIdx, 1);\r
          const newRIdx = sceneItems.findIndex((it) => it.kind === 'room' && it.room.id === furn.item.againstRoomId);\r
          sceneItems.splice(newRIdx + 1, 0, furn);\r
        } else if (dot < 0 && fIdx > rIdx) {\r
          sceneItems.splice(fIdx, 1);\r
          const newRIdx = sceneItems.findIndex((it) => it.kind === 'room' && it.room.id === furn.item.againstRoomId);\r
          sceneItems.splice(newRIdx, 0, furn);\r
        }\r
      }\r
\r
      const selectedFill = cssVar('--nav-room-selected', '#b9ddff');\r
      const selectedStroke = cssVar('--nav-room-selected-stroke', '#0e5ec7');\r
      const catTint = cssVar('--nav-room-cat-tint', 'rgba(34, 158, 237, 0.12)');\r
      const highlighted = [];\r
\r
      for (const entry of sceneItems) {\r
        if (entry.kind === 'extraWall') {\r
          const segs = this._splitWallByDoors(entry.wall.a, entry.wall.b, entry.wall.door ? [entry.wall.door] : []);\r
          this._drawWallSegList(segs, wallHeight, wallSideCol, wallTopCol);\r
          continue;\r
        }\r
        if (entry.kind === 'column') {\r
          const col = entry.col;\r
          this._drawBox3D(col.x - 2.5, col.y - 2.5, 5, 5, 0, Math.max(8, wallHeight), wallTopCol, wallSideCol, wallBorder, 0.7);\r
          continue;\r
        }\r
        if (entry.kind === 'furniture') {\r
          this._drawFurnitureItem(entry.item);\r
          continue;\r
        }\r
\r
        const room = entry.room;\r
        const isTarget = this.destination?.roomId === room.id || this.selectedRoomId === room.id;\r
        const isBlocked = this.blockedIds.has(room.id) || (room.shaftId && this.blockedIds.has(room.shaftId));\r
        const isCategoryMatch = this.highlightCategory !== 'all' && room.category === this.highlightCategory;\r
\r
        if (isTarget || isBlocked || isCategoryMatch) {\r
          highlighted.push({ room, isTarget, isBlocked, isCategoryMatch });\r
        }\r
\r
        if (room.category === 'stairs') {\r
          this._drawStaircaseModel(room, wallHeight || 11, isTarget, isBlocked, wallBorder);\r
        } else {\r
          const colors = this._roomColors(room);\r
          const floorFill = isTarget ? selectedFill : colors.top;\r
\r
          if (room.exterior) {\r
            this._drawBox3D(room.x, room.y, room.w, room.h, 0, Math.min(3.5, wallHeight * 0.35), floorFill, colors.side, wallBorder, 1.0);\r
            this._drawRoomInteriorDetails(room);\r
          } else if (room.noWalls) {\r
            this._drawRoomInteriorDetails(room);\r
          } else {\r
            const polyWorld = this._roomPolyWorld(room);\r
            const floorPts = polyWorld.map((p) => this.worldToScreen(p.x, p.y, 0.2));\r
            this._drawPoly(floorPts, floorFill, wallBorder, 0.65);\r
            if (!isTarget && isCategoryMatch) {\r
              this._drawPoly(floorPts, catTint, null);\r
            }\r
            this._drawRoomInteriorDetails(room);\r
            this._drawPolyWalls(polyWorld, room.door, wallHeight, wallSideCol, wallTopCol, room.openEdges || [], room.extraDoors || []);\r
          }\r
        }\r
\r
        if (isBlocked) {\r
          const bPoly = this._roomPolyWorld(room);\r
          const pts = bPoly.map((p) => this.worldToScreen(p.x, p.y, 2));\r
          ctx.save();\r
          ctx.beginPath();\r
          ctx.moveTo(pts[0].x, pts[0].y);\r
          for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);\r
          ctx.closePath();\r
          ctx.clip();\r
          ctx.strokeStyle = 'rgba(220, 38, 38, 0.45)';\r
          ctx.lineWidth = 4;\r
          const minX = Math.min(...pts.map((p) => p.x));\r
          const maxX = Math.max(...pts.map((p) => p.x));\r
          const minY = Math.min(...pts.map((p) => p.y));\r
          const maxY = Math.max(...pts.map((p) => p.y));\r
          for (let sx = minX - 40; sx < maxX + 40; sx += 11) {\r
            ctx.beginPath(); ctx.moveTo(sx, minY); ctx.lineTo(sx + 26, maxY); ctx.stroke();\r
          }\r
          ctx.restore();\r
        }\r
      }\r
\r
      // 4b. Post-wall Selection & Category Highlight pass (targets drawn last on top!)\r
      highlighted.sort((a, b) => Number(a.isTarget || a.isBlocked) - Number(b.isTarget || b.isBlocked));\r
      for (const h of highlighted) {\r
        const strokeCol = h.isBlocked ? '#dc2626' : selectedStroke;\r
        this._drawRoomHighlightOverlay(h.room, wallHeight, strokeCol, h.isTarget, h.isBlocked);\r
      }\r
\r
      // 6. BTI Facade Windows + Basement Light Wells (built-in Corpus 2 floors only)\r
      if (shell) {\r
        this._drawFacadeWindows(shell, wallHeight || 11, isNewYear);\r
        if (isNewYear) {\r
          this._drawNewYearDecor(shell, wallHeight || 11);\r
        }\r
      }\r
\r
      // 9. Active Route Leg\r
      this.portalHitAreas = [];\r
      if (this.routeLeg && this.routeLeg.points.length >= 2) {\r
        const pts2d = this.routeLeg.points.map((p) => this.worldToScreen(p.x, p.y, 2));\r
        const routeCol = cssVar('--nav-route', '#229eed');\r
        const glowCol = cssVar('--nav-route-glow', 'rgba(34,158,237,0.25)');\r
\r
        ctx.save();\r
        ctx.lineCap = 'round';\r
        ctx.lineJoin = 'round';\r
\r
        ctx.beginPath();\r
        ctx.moveTo(pts2d[0].x, pts2d[0].y);\r
        for (let i = 1; i < pts2d.length; i++) ctx.lineTo(pts2d[i].x, pts2d[i].y);\r
        ctx.strokeStyle = glowCol;\r
        ctx.lineWidth = Math.max(8, 10 * this.cam.zoom);\r
        ctx.stroke();\r
\r
        ctx.setLineDash([8, 6]);\r
        ctx.lineDashOffset = this.dashOffset;\r
        ctx.strokeStyle = routeCol;\r
        ctx.lineWidth = Math.max(3, 4 * this.cam.zoom);\r
        ctx.stroke();\r
        ctx.restore();\r
\r
        if (this.routeLeg.transitionTarget) {\r
          const last = pts2d[pts2d.length - 1];\r
          const tt = this.routeLeg.transitionTarget;\r
          const badgeText = tt.floor === 0 ? 'В подвал' : \`На \${tt.floor} эт.\`;\r
          this._drawPortalBadge(last.x, last.y - 24, badgeText, tt);\r
        }\r
      }\r
\r
      // 10. LOD Labels\r
      this._drawLODLabels(wallHeight);\r
\r
      // 11. Origin & Destination Pins\r
      if (this.origin && this.origin.buildingId === this.building.id && this.origin.floor === this.floor.number) {\r
        this._drawPin(this.origin.x, this.origin.y, wallHeight, '#229eed', 'А');\r
      }\r
      if (this.destination && this.destination.buildingId === this.building.id && this.destination.floor === this.floor.number) {\r
        this._drawPin(this.destination.x, this.destination.y, wallHeight, '#d97706', 'Б');\r
      }\r
\r
      ctx.restore();\r
    }\r
\r
    _drawLODLabels(wallHeight) {\r
      const ctx = this.ctx;\r
      const z = this.cam.zoom;\r
      const textCol = cssVar('--nav-room-text', '#3e4f66');\r
      const selectedStroke = cssVar('--nav-room-selected-stroke', '#0e5ec7');\r
\r
      if (z < 0.58) {\r
        const b = this._floorBounds();\r
        const center = this.worldToScreen((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, wallHeight + 8);\r
        ctx.font = '700 14px sans-serif';\r
        ctx.textAlign = 'center';\r
        ctx.textBaseline = 'middle';\r
        ctx.fillStyle = cssVar('--blue-deep', '#123b74');\r
        ctx.fillText(\`\${this.building.name}, \${this.floor.title}\`, center.x, center.y);\r
        return;\r
      }\r
\r
      const placedBoxes = [];\r
      const priorityCats = new Set(['stairs', 'restroom_f', 'restroom_m', 'dining', 'entrance', 'passage', 'cloakroom', 'security']);\r
\r
      const ordered = [...this.floor.rooms]\r
        .filter((rm) => rm.code)\r
        .sort((a, b) => {\r
          const aSel = a.id === this.destination?.roomId || a.id === this.selectedRoomId ? 2 : priorityCats.has(a.category) ? 1 : 0;\r
          const bSel = b.id === this.destination?.roomId || b.id === this.selectedRoomId ? 2 : priorityCats.has(b.category) ? 1 : 0;\r
          return bSel - aSel;\r
        });\r
\r
      ctx.textAlign = 'center';\r
      ctx.textBaseline = 'middle';\r
\r
      for (const room of ordered) {\r
        const isSel = room.id === this.destination?.roomId || room.id === this.selectedRoomId;\r
        const isPriority =\r
          priorityCats.has(room.category) ||\r
          isSel ||\r
          (this.highlightCategory !== 'all' && room.category === this.highlightCategory);\r
\r
        if (z < 0.85 && !isPriority) continue;\r
\r
        let lx = room.labelPos ? room.labelPos.x : room.x + room.w / 2;\r
        let ly = room.labelPos ? room.labelPos.y : room.y + room.h / 2;\r
        if (!room.labelPos) {\r
          if (room.stairLayout === 'ol-f1' || room.stairLayout === 'ol-upper' || room.stairLayout === 'ol-top') {\r
            lx = room.x + room.w * 0.34;\r
          } else if (room.atmKiosk) {\r
            ly = room.y + room.h + 4;\r
          }\r
        }\r
\r
        const pos = this.worldToScreen(lx, ly, room.exterior ? 4 : 1);\r
        const text = room.code;\r
        let fontSize = Math.max(9.5, Math.min(13, 10 * Math.sqrt(z)));\r
        const weight = isPriority ? 700 : 500;\r
        ctx.font = \`\${weight} \${fontSize}px sans-serif\`;\r
\r
        const spanW = room.labelW || room.w;\r
        const roomScreenW = Math.max(22, spanW * z * 0.94);\r
        const measuredW = ctx.measureText(text).width;\r
        if (measuredW > roomScreenW && text.length >= 4) {\r
          fontSize = Math.max(7.2, fontSize * (roomScreenW / measuredW));\r
          ctx.font = \`\${weight} \${fontSize}px sans-serif\`;\r
        }\r
\r
        const tw = ctx.measureText(text).width + 6;\r
        const th = fontSize + 5;\r
        const box = { x: pos.x - tw / 2, y: pos.y - th / 2, w: tw, h: th };\r
\r
        const overlaps = placedBoxes.some((b) => !(box.x + box.w < b.x || b.x + b.w < box.x || box.y + box.h < b.y || b.y + b.h < box.y));\r
        if (overlaps && !isPriority) continue;\r
\r
        placedBoxes.push(box);\r
        ctx.fillStyle = isSel ? selectedStroke : textCol;\r
        ctx.fillText(text, pos.x, pos.y);\r
\r
        if (room.shortLabel && z >= 1.05 && room.w * z >= 52 && !room.exterior && room.category !== 'stairs') {\r
          const subSize = Math.max(6.8, Math.min(9.2, fontSize * 0.72));\r
          ctx.font = \`500 \${subSize}px sans-serif\`;\r
          const subW = ctx.measureText(room.shortLabel).width;\r
          if (subW <= room.w * z * 0.9) {\r
            const subY = pos.y + th * 0.5 + subSize * 0.55 + 2;\r
            const stw = subW + 4;\r
            const subBox = { x: pos.x - stw / 2, y: subY - subSize * 0.55, w: stw, h: subSize + 2 };\r
            const subOverlaps = placedBoxes.some((b) => !(subBox.x + subBox.w < b.x || b.x + b.w < subBox.x || subBox.y + subBox.h < b.y || b.y + b.h < subBox.y));\r
            if (!subOverlaps) {\r
              placedBoxes.push(subBox);\r
              ctx.globalAlpha = 0.78;\r
              ctx.fillText(room.shortLabel, pos.x, subY);\r
              ctx.globalAlpha = 1;\r
            }\r
          }\r
        }\r
      }\r
    }\r
\r
    _drawPortalBadge(sx, sy, text, target) {\r
      const ctx = this.ctx;\r
      ctx.font = '700 11.5px sans-serif';\r
      const w = ctx.measureText(text).width + 18;\r
      const h = 24;\r
      const x = sx - w / 2;\r
      const y = sy - h / 2;\r
\r
      ctx.fillStyle = cssVar('--blue', '#229eed');\r
      ctx.beginPath();\r
      ctx.roundRect(x, y, w, h, 12);\r
      ctx.fill();\r
      ctx.strokeStyle = '#ffffff';\r
      ctx.lineWidth = 1.5;\r
      ctx.stroke();\r
\r
      ctx.fillStyle = '#ffffff';\r
      ctx.textAlign = 'center';\r
      ctx.textBaseline = 'middle';\r
      ctx.fillText(text, sx, sy);\r
\r
      this.portalHitAreas.push({ x: sx, y: sy, target });\r
    }\r
\r
    _drawPin(wx, wy, wallH, color, glyph) {\r
      const ctx = this.ctx;\r
      const p = this.worldToScreen(wx, wy, wallH + 14);\r
      ctx.save();\r
      ctx.fillStyle = color;\r
      ctx.globalAlpha = 0.22;\r
      ctx.beginPath();\r
      ctx.arc(p.x, p.y, 16, 0, Math.PI * 2);\r
      ctx.fill();\r
\r
      ctx.globalAlpha = 1;\r
      ctx.beginPath();\r
      ctx.arc(p.x, p.y, 11, 0, Math.PI * 2);\r
      ctx.fill();\r
      ctx.strokeStyle = '#ffffff';\r
      ctx.lineWidth = 2.2;\r
      ctx.stroke();\r
\r
      ctx.fillStyle = '#ffffff';\r
      ctx.font = '700 11px sans-serif';\r
      ctx.textAlign = 'center';\r
      ctx.textBaseline = 'middle';\r
      ctx.fillText(glyph, p.x, p.y + 0.5);\r
      ctx.restore();\r
    }\r
  }\r
\r
  VogyNav.Renderer25D = Renderer25D;\r
})(window);\r
`,q=`(function (global) {\r
  'use strict';\r
\r
  const VogyNav = (global.VogyNav = global.VogyNav || {});\r
  const METERS_PER_UNIT = 0.1; // 10 units = 1 meter (1204u = 120.4m BTI)\r
\r
  function dist(a, b) {\r
    return Math.hypot(a.x - b.x, a.y - b.y);\r
  }\r
\r
  function pointInRect(x, y, rect, pad = 2) {\r
    return x >= rect.x - pad && x <= rect.x + rect.w + pad && y >= rect.y - pad && y <= rect.y + rect.h + pad;\r
  }\r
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
  function pointInCorridor(x, y, c, pad = 2) {\r
    if (Array.isArray(c.poly) && c.poly.length >= 3) {\r
      return pointInRect(x, y, c, pad) && pointInPoly(x, y, c.poly);\r
    }\r
    return pointInRect(x, y, c, pad);\r
  }\r
\r
  function clampToRect(x, y, rect) {\r
    return {\r
      x: Math.max(rect.x + 2, Math.min(rect.x + rect.w - 2, x)),\r
      y: Math.max(rect.y + 2, Math.min(rect.y + rect.h - 2, y))\r
    };\r
  }\r
\r
  function clampToCorridor(pt, c) {\r
    if (Array.isArray(c.poly) && c.poly.length >= 3) {\r
      if (pointInPoly(pt.x, pt.y, c.poly)) return { x: pt.x, y: pt.y };\r
      let best = { x: c.x + c.w / 2, y: c.y + c.h / 2 };\r
      let bestD = Infinity;\r
      for (let i = 0; i < c.poly.length; i++) {\r
        const a = c.poly[i];\r
        const b = c.poly[(i + 1) % c.poly.length];\r
        const dx = b.x - a.x;\r
        const dy = b.y - a.y;\r
        const lenSq = dx * dx + dy * dy;\r
        const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq)) : 0;\r
        const qx = a.x + t * dx;\r
        const qy = a.y + t * dy;\r
        const d = Math.hypot(pt.x - qx, pt.y - qy);\r
        if (d < bestD) { bestD = d; best = { x: qx, y: qy }; }\r
      }\r
      return best;\r
    }\r
    return clampToRect(pt.x, pt.y, c);\r
  }\r
\r
  function findNearestCorridorPoint(floor, pt) {\r
    let best = null;\r
    let bestDist = Infinity;\r
    for (const c of floor.corridors) {\r
      const clamped = clampToCorridor(pt, c);\r
      const d = dist(pt, clamped);\r
      if (d < bestDist) {\r
        bestDist = d;\r
        best = { point: clamped, corridor: c, distance: d };\r
      }\r
    }\r
    return best;\r
  }\r
\r
  function buildGraph(campusData) {\r
    const nodes = new Map();\r
    const adj = new Map();\r
    const roomIndex = new Map();\r
    const floorCorridorNodes = new Map();\r
\r
    function addNode(node) {\r
      nodes.set(node.id, node);\r
      if (!adj.has(node.id)) adj.set(node.id, []);\r
      return node;\r
    }\r
\r
    function addEdge(aId, bId, meta) {\r
      if (!adj.has(aId)) adj.set(aId, []);\r
      if (!adj.has(bId)) adj.set(bId, []);\r
      adj.get(aId).push({ to: bId, ...meta });\r
      adj.get(bId).push({ to: aId, ...meta });\r
    }\r
\r
    for (const building of campusData.buildings) {\r
      for (const floor of building.floors) {\r
        const key = \`\${building.id}:\${floor.number}\`;\r
        const fNodes = [];\r
\r
        for (const c of floor.corridors) {\r
          const isPolyCor = Array.isArray(c.poly) && c.poly.length >= 3 && c.w >= 65 && c.h >= 65;\r
          const isHoriz = c.w >= c.h;\r
          const cx = c.x + c.w / 2;\r
          const cy = c.y + c.h / 2;\r
          const cNodes = [];\r
\r
          if (isPolyCor) {\r
            const step = 32;\r
            for (let py = c.y + 14; py <= c.y + c.h - 14; py += step) {\r
              for (let px = c.x + 14; px <= c.x + c.w - 14; px += step) {\r
                if (pointInPoly(px, py, c.poly)) {\r
                  const n = addNode({\r
                    id: \`cor:\${building.id}:\${floor.number}:\${c.id}:\${cNodes.length}\`,\r
                    buildingId: building.id,\r
                    floor: floor.number,\r
                    x: Math.round(px),\r
                    y: Math.round(py),\r
                    kind: 'corridor',\r
                    corridorId: c.id\r
                  });\r
                  cNodes.push(n);\r
                  fNodes.push(n);\r
                }\r
              }\r
            }\r
            if (!cNodes.length) {\r
              const n = addNode({\r
                id: \`cor:\${building.id}:\${floor.number}:\${c.id}:0\`,\r
                buildingId: building.id,\r
                floor: floor.number,\r
                x: Math.round(cx),\r
                y: Math.round(cy),\r
                kind: 'corridor',\r
                corridorId: c.id\r
              });\r
              cNodes.push(n);\r
              fNodes.push(n);\r
            }\r
            for (let a = 0; a < cNodes.length; a++) {\r
              for (let b = a + 1; b < cNodes.length; b++) {\r
                const d = dist(cNodes[a], cNodes[b]);\r
                if (d <= 48 && pointInPoly((cNodes[a].x + cNodes[b].x) / 2, (cNodes[a].y + cNodes[b].y) / 2, c.poly)) {\r
                  addEdge(cNodes[a].id, cNodes[b].id, { kind: 'walk', cost: d * METERS_PER_UNIT });\r
                }\r
              }\r
            }\r
          } else {\r
            if (isHoriz) {\r
              const steps = Math.max(2, Math.ceil(c.w / 42));\r
              for (let i = 0; i <= steps; i++) {\r
                const px = c.x + 8 + ((c.w - 16) * i) / steps;\r
                const n = addNode({\r
                  id: \`cor:\${building.id}:\${floor.number}:\${c.id}:\${i}\`,\r
                  buildingId: building.id,\r
                  floor: floor.number,\r
                  x: px,\r
                  y: cy,\r
                  kind: 'corridor',\r
                  corridorId: c.id\r
                });\r
                cNodes.push(n);\r
                fNodes.push(n);\r
              }\r
            } else {\r
              const steps = Math.max(2, Math.ceil(c.h / 42));\r
              for (let i = 0; i <= steps; i++) {\r
                const py = c.y + 8 + ((c.h - 16) * i) / steps;\r
                const n = addNode({\r
                  id: \`cor:\${building.id}:\${floor.number}:\${c.id}:\${i}\`,\r
                  buildingId: building.id,\r
                  floor: floor.number,\r
                  x: cx,\r
                  y: py,\r
                  kind: 'corridor',\r
                  corridorId: c.id\r
                });\r
                cNodes.push(n);\r
                fNodes.push(n);\r
              }\r
            }\r
\r
            for (let i = 1; i < cNodes.length; i++) {\r
              addEdge(cNodes[i - 1].id, cNodes[i].id, {\r
                kind: 'walk',\r
                cost: dist(cNodes[i - 1], cNodes[i]) * METERS_PER_UNIT\r
              });\r
            }\r
          }\r
        }\r
\r
        // Connect adjacent/intersecting corridors on the same floor\r
        for (let i = 0; i < floor.corridors.length; i++) {\r
          for (let j = i + 1; j < floor.corridors.length; j++) {\r
            const ca = floor.corridors[i];\r
            const cb = floor.corridors[j];\r
            const overlapX = Math.max(ca.x, cb.x) <= Math.min(ca.x + ca.w, cb.x + cb.w) + 8;\r
            const overlapY = Math.max(ca.y, cb.y) <= Math.min(ca.y + ca.h, cb.y + cb.h) + 8;\r
            if (overlapX && overlapY) {\r
              const ix = (Math.max(ca.x, cb.x) + Math.min(ca.x + ca.w, cb.x + cb.w)) / 2;\r
              const iy = (Math.max(ca.y, cb.y) + Math.min(ca.y + ca.h, cb.y + cb.h)) / 2;\r
              const jNode = addNode({\r
                id: \`junc:\${building.id}:\${floor.number}:\${i}-\${j}\`,\r
                buildingId: building.id,\r
                floor: floor.number,\r
                x: ix,\r
                y: iy,\r
                kind: 'corridor'\r
              });\r
              fNodes.push(jNode);\r
              const attach = (cid) => {\r
                let nearest = null;\r
                let nd = Infinity;\r
                for (const fn of fNodes) {\r
                  if (fn.corridorId === cid) {\r
                    const d = dist(fn, jNode);\r
                    if (d < nd) { nd = d; nearest = fn; }\r
                  }\r
                }\r
                if (nearest) addEdge(jNode.id, nearest.id, { kind: 'walk', cost: nd * METERS_PER_UNIT });\r
              };\r
              attach(ca.id);\r
              attach(cb.id);\r
            }\r
          }\r
        }\r
\r
        for (const room of floor.rooms) {\r
          roomIndex.set(room.id, { room, floor, building });\r
          const center = room.labelPos ? { x: room.labelPos.x, y: room.labelPos.y } : { x: room.x + room.w / 2, y: room.y + room.h / 2 };\r
          const doorPt = room.door || center;\r
          const rNode = addNode({\r
            id: \`room:\${room.id}\`,\r
            buildingId: building.id,\r
            floor: floor.number,\r
            x: center.x,\r
            y: center.y,\r
            kind: room.category,\r
            roomId: room.id,\r
            shaftId: room.shaftId || null,\r
            room\r
          });\r
\r
          const near = findNearestCorridorPoint(floor, doorPt);\r
          // Check if this room's door opens directly into a neighboring room's shared extraDoor (e.g., Выход <-> Проектная среда)\r
          let sharedHost = null;\r
          for (const other of floor.rooms) {\r
            if (other.id === room.id) continue;\r
            const otherDoors = [other.door, ...(other.extraDoors || [])].filter(Boolean);\r
            if (otherDoors.some((od) => dist(doorPt, od) <= 6)) {\r
              sharedHost = other;\r
              break;\r
            }\r
          }\r
          if (sharedHost && (!near || near.dist > 18)) {\r
            const dNode = addNode({\r
              id: \`shared-door:\${room.id}:\${sharedHost.id}\`,\r
              buildingId: building.id,\r
              floor: floor.number,\r
              x: doorPt.x,\r
              y: doorPt.y,\r
              kind: 'door'\r
            });\r
            addEdge(rNode.id, dNode.id, { kind: 'door', cost: Math.max(0.8, dist(rNode, dNode) * METERS_PER_UNIT), roomId: room.id });\r
            // Defer connecting dNode -> room:sharedHost until all room nodes exist\r
            fNodes.push(dNode);\r
            dNode._sharedTargetRoomId = sharedHost.id;\r
          } else if (near) {\r
            const pNode = addNode({\r
              id: \`door:\${room.id}\`,\r
              buildingId: building.id,\r
              floor: floor.number,\r
              x: near.point.x,\r
              y: near.point.y,\r
              kind: 'corridor',\r
              corridorId: near.corridor.id\r
            });\r
            const sameCor = fNodes\r
              .filter((fn) => fn.corridorId === near.corridor.id || pointInCorridor(fn.x, fn.y, near.corridor, 4))\r
              .sort((a, b) => dist(a, pNode) - dist(b, pNode))\r
              .slice(0, 3);\r
\r
            for (const target of sameCor) {\r
              addEdge(pNode.id, target.id, {\r
                kind: 'walk',\r
                cost: Math.max(0.4, dist(pNode, target) * METERS_PER_UNIT)\r
              });\r
            }\r
            fNodes.push(pNode);\r
\r
            addEdge(rNode.id, pNode.id, {\r
              kind: 'door',\r
              cost: Math.max(0.8, dist(rNode, pNode) * METERS_PER_UNIT),\r
              roomId: room.id\r
            });\r
          }\r
        }\r
\r
        // Wire deferred room-to-room shared doors (e.g., Выход <-> Проектная среда, 324 <-> ОЛ, 403 <-> ОЛ)\r
        for (const fn of fNodes) {\r
          if (fn._sharedTargetRoomId) {\r
            const hostNode = nodes.get(\`room:\${fn._sharedTargetRoomId}\`);\r
            if (hostNode) {\r
              addEdge(fn.id, hostNode.id, {\r
                kind: 'door',\r
                cost: Math.max(0.8, dist(fn, hostNode) * METERS_PER_UNIT),\r
                roomId: fn._sharedTargetRoomId\r
              });\r
            }\r
          }\r
        }\r
\r
        // Open/corridor-free floorplans: connect bordering rooms across shared walls\r
        if (!floor.corridors.length) {\r
          for (let i = 0; i < floor.rooms.length; i++) {\r
            for (let j = i + 1; j < floor.rooms.length; j++) {\r
              const ra = floor.rooms[i], rb = floor.rooms[j];\r
              const ox = Math.max(ra.x, rb.x) <= Math.min(ra.x + ra.w, rb.x + rb.w) + 22;\r
              const oy = Math.max(ra.y, rb.y) <= Math.min(ra.y + ra.h, rb.y + rb.h) + 22;\r
              if (ox && oy) {\r
                const na = nodes.get(\`room:\${ra.id}\`);\r
                const nb = nodes.get(\`room:\${rb.id}\`);\r
                if (na && nb) {\r
                  addEdge(na.id, nb.id, { kind: 'door', cost: Math.max(1.2, dist(na, nb) * METERS_PER_UNIT) });\r
                }\r
              }\r
            }\r
          }\r
        }\r
\r
        floorCorridorNodes.set(key, fNodes);\r
      }\r
\r
      // Vertical staircase shafts (ОЛ and ВЛ)\r
      const shafts = new Map();\r
      for (const fl of building.floors) {\r
        for (const room of fl.rooms) {\r
          if (!room.shaftId) continue;\r
          if (!shafts.has(room.shaftId)) shafts.set(room.shaftId, []);\r
          shafts.get(room.shaftId).push({ floor: fl.number, room });\r
        }\r
      }\r
      for (const [shaftId, stops] of shafts.entries()) {\r
        stops.sort((a, b) => a.floor - b.floor);\r
        for (let i = 1; i < stops.length; i++) {\r
          const prev = stops[i - 1];\r
          const curr = stops[i];\r
          const floorDiff = Math.abs(curr.floor - prev.floor);\r
          addEdge(\`room:\${prev.room.id}\`, \`room:\${curr.room.id}\`, {\r
            kind: 'stairs',\r
            shaftId,\r
            cost: floorDiff * 14,\r
            fromFloor: prev.floor,\r
            toFloor: curr.floor\r
          });\r
        }\r
      }\r
    }\r
\r
    return { nodes, adj, roomIndex, floorCorridorNodes };\r
  }\r
\r
  function findNearbyLandmarks(floor, pt, excludeIds) {\r
    const interesting = ['cloakroom', 'security', 'dining', 'passage', 'restroom_f', 'restroom_m', 'stairs', 'entrance'];\r
    const hits = [];\r
    for (const rm of floor.rooms) {\r
      if (excludeIds.has(rm.id) || rm.empty) continue;\r
      if (!interesting.includes(rm.category)) continue;\r
      const center = { x: rm.x + rm.w / 2, y: rm.y + rm.h / 2 };\r
      const d = dist(pt, center);\r
      if (d < 120) hits.push({ room: rm, d });\r
    }\r
    hits.sort((a, b) => a.d - b.d);\r
    return hits[0] ? hits[0].room : null;\r
  }\r
\r
  function formatDuration(meters) {\r
    const secs = Math.max(15, Math.round(meters / 1.25));\r
    if (secs < 60) return \`~\${secs} сек\`;\r
    return \`~\${Math.round(secs / 60)} мин\`;\r
  }\r
\r
  function buildStepsAndLegs(graph, nodeIds, campusData) {\r
    const pathNodes = nodeIds.map((id) => graph.nodes.get(id));\r
    const legs = [];\r
    let currentLeg = null;\r
\r
    for (let i = 0; i < pathNodes.length; i++) {\r
      const node = pathNodes[i];\r
      if (!currentLeg || currentLeg.buildingId !== node.buildingId || currentLeg.floor !== node.floor) {\r
        currentLeg = {\r
          buildingId: node.buildingId,\r
          floor: node.floor,\r
          points: [],\r
          nodes: [],\r
          transitionNote: null,\r
          transitionTarget: null\r
        };\r
        legs.push(currentLeg);\r
      }\r
      currentLeg.points.push({ x: node.x, y: node.y });\r
      currentLeg.nodes.push(node);\r
    }\r
\r
    for (let i = 0; i < legs.length - 1; i++) {\r
      const a = legs[i];\r
      const b = legs[i + 1];\r
      const lastNode = a.nodes[a.nodes.length - 1];\r
      const stairName = lastNode.shaftId === 'vl' ? 'второй лестнице (ВЛ)' : 'основной лестнице (ОЛ)';\r
      const dir = b.floor > a.floor ? 'Поднимитесь' : 'Спуститесь';\r
      const flLabel = b.floor === 0 ? 'в подвал' : \`на \${b.floor} этаж\`;\r
      a.transitionNote = \`\${dir} по \${stairName} \${flLabel}\`;\r
      a.transitionTarget = { buildingId: b.buildingId, floor: b.floor };\r
    }\r
\r
    const steps = [];\r
    const excludeIds = new Set([pathNodes[0].roomId, pathNodes[pathNodes.length - 1].roomId].filter(Boolean));\r
    let totalMeters = 0;\r
\r
    for (let li = 0; li < legs.length; li++) {\r
      const leg = legs[li];\r
      const bObj = campusData.buildings.find((b) => b.id === leg.buildingId);\r
      const flObj = bObj ? bObj.floors.find((f) => f.number === leg.floor) : null;\r
      const pts = leg.points;\r
      let legUnits = 0;\r
      let turnText = '';\r
\r
      for (let p = 1; p < pts.length; p++) legUnits += dist(pts[p - 1], pts[p]);\r
      const next = legs[li+1];\r
      const stairDistance = next ? Math.abs(next.floor-leg.floor)*14 : 0;\r
      const legMeters = Math.round(legUnits * METERS_PER_UNIT) + stairDistance;\r
      totalMeters += legMeters;\r
\r
      if (pts.length >= 3) {\r
        const start = pts[0];\r
        const mid = pts[Math.floor(pts.length / 2)];\r
        const end = pts[pts.length - 1];\r
        const cross = (mid.x - start.x) * (end.y - mid.y) - (mid.y - start.y) * (end.x - mid.x);\r
        if (Math.abs(cross) > 450) {\r
          turnText = cross > 0 ? 'поверните направо' : 'поверните налево';\r
        }\r
      }\r
\r
      const midPt = pts[Math.floor(pts.length / 2)];\r
      const landmarkRoom = flObj ? findNearbyLandmarks(flObj, midPt, excludeIds) : null;\r
      const landmarkHint = landmarkRoom ? \` (ориентир: \${landmarkRoom.name.toLowerCase()})\` : '';\r
      const flTitle = flObj ? flObj.title : \`\${leg.floor} эт.\`;\r
\r
      if (li === legs.length - 1) {\r
        const destNode = leg.nodes[leg.nodes.length - 1];\r
        const destLabel = destNode.room ? destNode.room.name : 'выбранной точке';\r
        const action = !legUnits ? 'Вы у цели.' : turnText\r
          ? \`Пройдите по коридору, \${turnText}\${landmarkHint} и подойдите к «\${destLabel}»\`\r
          : \`Пройдите прямо по коридору\${landmarkHint} к «\${destLabel}»\`;\r
        steps.push({\r
          buildingId: leg.buildingId,\r
          floor: leg.floor,\r
          title: action,\r
          subtitle: \`\${flTitle}, ~\${legMeters} м\`,\r
          point: destNode\r
        });\r
      } else {\r
        const prefix = !legUnits ? '' : turnText ? \`Пройдите по коридору, \${turnText}\${landmarkHint}. \` : \`Следуйте по коридору\${landmarkHint}. \`;\r
        steps.push({\r
          buildingId: leg.buildingId,\r
          floor: leg.floor,\r
          title: \`\${prefix}\${leg.transitionNote}\`,\r
          subtitle: \`\${flTitle}, ~\${legMeters} м\`,\r
          point: leg.nodes[leg.nodes.length - 1]\r
        });\r
      }\r
    }\r
\r
    return {\r
      legs,\r
      steps,\r
      totalMeters,\r
      etaText: formatDuration(totalMeters),\r
      floorsUsed: legs.map((l) => ({ buildingId: l.buildingId, floor: l.floor }))\r
    };\r
  }\r
\r
  VogyNav.Routing = {\r
    buildGraph,\r
\r
    findRoute(graph, campusData, origin, destination, options = {}) {\r
      // Temporary points must be reachable in both directions, without modifying the campus.\r
      if(!origin.roomId || !destination.roomId) graph={...graph,nodes:new Map(graph.nodes),adj:new Map(graph.adj)};\r
      const { blockedIds = [] } = options;\r
      const blockedSet = new Set(blockedIds);\r
      const startId = origin.roomId ? \`room:\${origin.roomId}\` : this.attachCustomPoint(graph, origin);\r
      const goalId = destination.roomId ? \`room:\${destination.roomId}\` : this.attachCustomPoint(graph, destination);\r
\r
      if (!startId || !goalId || !graph.nodes.has(startId) || !graph.nodes.has(goalId)) {\r
        return { error: 'Не удалось привязать точку старта или финиша к коридорам этажа.' };\r
      }\r
\r
      if (startId === goalId) {\r
        const n = graph.nodes.get(startId);\r
        return {\r
          legs: [{ buildingId: n.buildingId, floor: n.floor, points: [{ x: n.x, y: n.y }], nodes: [n] }],\r
          steps: [{ buildingId: n.buildingId, floor: n.floor, title: 'Вы уже находитесь у цели!', subtitle: '0 м', point: n }],\r
          totalMeters: 0,\r
          etaText: '0 мин',\r
          floorsUsed: [{ buildingId: n.buildingId, floor: n.floor }]\r
        };\r
      }\r
\r
      const goalNode = graph.nodes.get(goalId);\r
      const open = new Set([startId]);\r
      const cameFrom = new Map();\r
      const gScore = new Map([[startId, 0]]);\r
      const fScore = new Map([[startId, 0]]);\r
      const closed = new Set();\r
      let skippedClosed = false;\r
\r
      const heuristic = (nodeId) => {\r
        const n = graph.nodes.get(nodeId);\r
        if (!n) return 0;\r
        return dist(n, goalNode) * METERS_PER_UNIT + Math.abs(n.floor - goalNode.floor) * 12;\r
      };\r
\r
      while (open.size > 0) {\r
        let current = null;\r
        let bestF = Infinity;\r
        for (const id of open) {\r
          const f = fScore.get(id) ?? Infinity;\r
          if (f < bestF) { bestF = f; current = id; }\r
        }\r
\r
        if (current === goalId) {\r
          const path = [];\r
          let curr = current;\r
          while (curr) {\r
            path.unshift(curr);\r
            curr = cameFrom.get(curr);\r
          }\r
          const result = buildStepsAndLegs(graph, path, campusData);\r
          result.avoidedClosure = skippedClosed;\r
          return result;\r
        }\r
\r
        open.delete(current);\r
        closed.add(current);\r
\r
        const neighbors = graph.adj.get(current) || [];\r
        for (const edge of neighbors) {\r
          if (closed.has(edge.to)) continue;\r
          const nextNode = graph.nodes.get(edge.to);\r
          if (!nextNode) continue;\r
\r
          const isBlocked =\r
            blockedSet.has(edge.shaftId) ||\r
            blockedSet.has(edge.roomId) ||\r
            blockedSet.has(nextNode.roomId) ||\r
            blockedSet.has(nextNode.shaftId);\r
          if (isBlocked) {\r
            skippedClosed = true;\r
            continue;\r
          }\r
\r
          const tentativeG = (gScore.get(current) ?? Infinity) + edge.cost;\r
          if (tentativeG < (gScore.get(edge.to) ?? Infinity)) {\r
            cameFrom.set(edge.to, current);\r
            gScore.set(edge.to, tentativeG);\r
            fScore.set(edge.to, tentativeG + heuristic(edge.to));\r
            open.add(edge.to);\r
          }\r
        }\r
      }\r
\r
      return {\r
        error: skippedClosed\r
          ? 'Маршрут заблокирован активными перекрытиями. Снимите часть перекрытий в меню ремонта.'\r
          : 'Маршрут между выбранными точками не найден.'\r
      };\r
    },\r
\r
    attachCustomPoint(graph, pt) {\r
      const key = \`\${pt.buildingId}:\${pt.floor}\`;\r
      const fNodes = graph.floorCorridorNodes.get(key) || [];\r
      if (!fNodes.length) return null;\r
\r
      let best = null;\r
      let bestD = Infinity;\r
      for (const n of fNodes) {\r
        const d = dist(n, pt);\r
        if (d < bestD) { bestD = d; best = n; }\r
      }\r
      if (!best) return null;\r
\r
      const customId = \`custom:\${pt.buildingId}:\${pt.floor}:\${Math.round(pt.x)}:\${Math.round(pt.y)}\`;\r
      graph.nodes.set(customId, {\r
        id: customId,\r
        buildingId: pt.buildingId,\r
        floor: pt.floor,\r
        x: best.x,\r
        y: best.y,\r
        kind: 'custom'\r
      });\r
      graph.adj.set(customId, [{ to: best.id, kind: 'walk', cost: 0.5 }]);\r
      graph.adj.set(best.id,[...(graph.adj.get(best.id)||[]),{to:customId,kind:'walk',cost:0.5}]);\r
      return customId;\r
    }\r
  };\r
})(window);\r
`,Z=`(function (global) {\r
  'use strict';\r
\r
  const VogyNav = (global.VogyNav = global.VogyNav || {});\r
\r
  const EN_TO_RU = {\r
    q: 'й', w: 'ц', e: 'у', r: 'к', t: 'е', y: 'н', u: 'г', i: 'ш', o: 'щ', p: 'з',\r
    '[': 'х', ']': 'ъ', a: 'ф', s: 'ы', d: 'в', f: 'а', g: 'п', h: 'р', j: 'о', k: 'л',\r
    l: 'д', ';': 'ж', "'": 'э', z: 'я', x: 'ч', c: 'с', v: 'м', b: 'и', n: 'т', m: 'ь',\r
    ',': 'б', '.': 'ю'\r
  };\r
\r
  const SYNONYMS = {\r
    'туалет': ['туалет ж', 'туалет м', 'restroom_f', 'restroom_m'],\r
    'уборная': ['туалет ж', 'туалет м', 'restroom_f', 'restroom_m'],\r
    'wc': ['туалет ж', 'туалет м', 'restroom_f', 'restroom_m'],\r
    'санузел': ['туалет ж', 'туалет м', 'restroom_f', 'restroom_m'],\r
    'женский': ['туалет ж', 'restroom_f'],\r
    'мужской': ['туалет м', 'restroom_m'],\r
    'ж': ['туалет ж', 'restroom_f'],\r
    'м': ['туалет м', 'restroom_m'],\r
    'столовая': ['проход в столовую', 'dining'],\r
    'поесть': ['проход в столовую', 'dining'],\r
    'еда': ['проход в столовую', 'dining'],\r
    'буфет': ['проход в столовую', 'dining'],\r
    'гардероб': ['гардероб', 'cloakroom'],\r
    'куртка': ['гардероб', 'cloakroom'],\r
    'раздевалка': ['гардероб', 'cloakroom'],\r
    'лестница': ['основная лестница', 'вторая лестница', 'stairs'],\r
    'ол': ['основная лестница'],\r
    'вл': ['вторая лестница'],\r
    'охрана': ['пост охраны', 'турникет', 'security'],\r
    'турникет': ['турникет', 'пост охраны', 'security'],\r
    'переход': ['переход в другой корпус', 'переход к другому корпусу', 'passage'],\r
    'вход': ['основной вход', 'запасный выход', 'entrance'],\r
    'выход': ['запасный выход', 'основной вход', 'entrance']\r
  };\r
\r
  function swapLayout(str) {\r
    let out = '';\r
    for (const ch of str) out += EN_TO_RU[ch] || ch;\r
    return out;\r
  }\r
\r
  function normalizeQuery(raw) {\r
    return String(raw || '')\r
      .toLowerCase()\r
      .replace(/ё/g, 'е')\r
      .replace(/\\b(я\\s+у|нахожусь\\s+у|возле|около|рядом\\s+с)\\b/g, ' ')\r
      .replace(/\\b(аудитория|ауд\\.?|кабинет|каб\\.?)\\b/g, ' ')\r
      .replace(/\\s+/g, ' ')\r
      .trim();\r
  }\r
\r
  function compactCode(str) {\r
    return String(str || '').toLowerCase().replace(/ё/g, 'е').replace(/[-.\\s/]/g, '');\r
  }\r
\r
  function levenshtein(a, b, maxDist = 2) {\r
    if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1;\r
    const prev = new Array(b.length + 1);\r
    const curr = new Array(b.length + 1);\r
    for (let j = 0; j <= b.length; j++) prev[j] = j;\r
\r
    for (let i = 1; i <= a.length; i++) {\r
      curr[0] = i;\r
      let rowMin = curr[0];\r
      for (let j = 1; j <= b.length; j++) {\r
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;\r
        curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);\r
        if (curr[j] < rowMin) rowMin = curr[j];\r
      }\r
      if (rowMin > maxDist) return maxDist + 1;\r
      for (let j = 0; j <= b.length; j++) prev[j] = curr[j];\r
    }\r
    return prev[b.length];\r
  }\r
\r
  function detectGenderIntent(raw) {\r
    const base = normalizeQuery(raw);\r
    const swapped = normalizeQuery(swapLayout(String(raw || '').toLowerCase()));\r
    let wantsMale = false;\r
    let wantsFemale = false;\r
\r
    for (const s of [base, swapped]) {\r
      if (!s) continue;\r
      if (/(?:^|[\\s-])(?:м|муж[а-я]*|male|men)(?:$|[\\s-])/.test(s) || /(?:туалет|санузел|уборн[а-я]*|wc)\\s*м(?:$|[\\s-])/.test(s)) {\r
        wantsMale = true;\r
      }\r
      if (/(?:^|[\\s-])(?:ж|жен[а-я]*|female|women)(?:$|[\\s-])/.test(s) || /(?:туалет|санузел|уборн[а-я]*|wc)\\s*ж(?:$|[\\s-])/.test(s)) {\r
        wantsFemale = true;\r
      }\r
    }\r
    return {\r
      onlyMale: wantsMale && !wantsFemale,\r
      onlyFemale: wantsFemale && !wantsMale\r
    };\r
  }\r
\r
  function expandQueries(raw) {\r
    const base = normalizeQuery(raw);\r
    const variants = new Set([base]);\r
    const swapped = normalizeQuery(swapLayout(String(raw || '').toLowerCase()));\r
    if (swapped && swapped !== base) variants.add(swapped);\r
\r
    const gender = detectGenderIntent(raw);\r
    if (gender.onlyMale) {\r
      variants.add('туалет м');\r
      variants.add('мужской туалет');\r
      variants.add('restroom_m');\r
    } else if (gender.onlyFemale) {\r
      variants.add('туалет ж');\r
      variants.add('женский туалет');\r
      variants.add('restroom_f');\r
    }\r
\r
    for (const v of [...variants]) {\r
      for (const word of v.split(/\\s+/)) {\r
        if (SYNONYMS[word]) {\r
          for (const syn of SYNONYMS[word]) {\r
            if (gender.onlyMale && (syn === 'туалет ж' || syn === 'женский туалет' || syn === 'restroom_f')) continue;\r
            if (gender.onlyFemale && (syn === 'туалет м' || syn === 'мужской туалет' || syn === 'restroom_m')) continue;\r
            variants.add(syn);\r
          }\r
        }\r
        if (word.length >= 4) {\r
          for (const key of Object.keys(SYNONYMS)) {\r
            if (levenshtein(word, key, 1) <= 1) {\r
              variants.add(key);\r
              SYNONYMS[key].forEach((syn) => {\r
                if (gender.onlyMale && (syn === 'туалет ж' || syn === 'женский туалет' || syn === 'restroom_f')) return;\r
                if (gender.onlyFemale && (syn === 'туалет м' || syn === 'мужской туалет' || syn === 'restroom_m')) return;\r
                variants.add(syn);\r
              });\r
            }\r
          }\r
        }\r
      }\r
    }\r
    return [...variants].filter(Boolean);\r
  }\r
\r
  function scoreRoom(room, rawQuery, variants) {\r
    const codeCompact = compactCode(room.code);\r
    const nameLower = room.name.toLowerCase().replace(/ё/g, 'е');\r
    const aliases = (room.aliases || []).map((a) => a.toLowerCase().replace(/ё/g, 'е'));\r
    const fullLabel = \`\${codeCompact} \${nameLower} \${aliases.join(' ')} \${room.category}\`;\r
\r
    let best = 0;\r
    const rawNorm = normalizeQuery(rawQuery);\r
    const rawCompact = compactCode(rawNorm);\r
\r
    // Опечатки в названии допустимы, в номере кабинета — нет.\r
    const number = rawNorm.replace(/^(?:аудитория|кабинет|ауд\\.?|каб\\.?)\\s*№?\\s*/, '');\r
    if (/^\\d+(?:[а-яa-z]|\\/\\d+[а-яa-z]?)?$/.test(number)) {\r
      const codes = room.code.toLowerCase().split('/');\r
      if (codes.includes(number) || room.code.toLowerCase() === number) return 120;\r
      if (codes.some(code => code.startsWith(number))) return 95;\r
      return 0;\r
    }\r
    if (rawCompact && codeCompact === rawCompact) best = 120;\r
    else if (rawCompact && codeCompact.startsWith(rawCompact)) best = 95;\r
    if (rawNorm && nameLower.includes(rawNorm)) best = Math.max(best, 98);\r
\r
    for (const v of variants) {\r
      const vc = compactCode(v);\r
      if (!vc) continue;\r
\r
      if (codeCompact === vc) best = Math.max(best, 115);\r
      else if (codeCompact.includes(vc)) best = Math.max(best, 85);\r
\r
      if (nameLower.includes(v)) best = Math.max(best, 82);\r
      if (aliases.some((a) => a.includes(v))) best = Math.max(best, 80);\r
      if (room.category === v) best = Math.max(best, 76);\r
\r
      const tokens = v.split(/\\s+/).filter((t) => t.length >= 3);\r
      if (tokens.length) {\r
        let tokenHits = 0;\r
        const targetWords = fullLabel.split(/[\\s·,()]+/).filter((w) => w.length >= 2);\r
        for (const t of tokens) {\r
          if (fullLabel.includes(t)) {\r
            tokenHits += 1;\r
            continue;\r
          }\r
          const maxEdits = t.length >= 6 ? 2 : 1;\r
          if (targetWords.some((w) => levenshtein(t, w, maxEdits) <= maxEdits)) {\r
            tokenHits += 0.75;\r
          }\r
        }\r
        if (tokenHits > 0) best = Math.max(best, 40 + (tokenHits / tokens.length) * 35);\r
      }\r
    }\r
    return best;\r
  }\r
\r
  VogyNav.Search = {\r
    normalizeQuery,\r
    search(buildings, query, options = {}) {\r
      const { category = 'all' } = options;\r
      const trimmed = String(query || '').trim();\r
      const gender = trimmed ? detectGenderIntent(trimmed) : { onlyMale: false, onlyFemale: false };\r
      const variants = trimmed ? expandQueries(trimmed) : [];\r
      const results = [];\r
\r
      for (const b of buildings) {\r
        for (const fl of b.floors) {\r
          for (const room of fl.rooms) {\r
            if (room.empty) continue;\r
            if (category !== 'all' && room.category !== category) continue;\r
            if (gender.onlyMale && room.category === 'restroom_f') continue;\r
            if (gender.onlyFemale && room.category === 'restroom_m') continue;\r
\r
            if (!trimmed) {\r
              results.push({ room, building: b, floor: fl, score: room.category === 'room' ? 5 : 10 });\r
              continue;\r
            }\r
\r
            const score = scoreRoom(room, trimmed, variants);\r
            if (score > 30) results.push({ room, building: b, floor: fl, score });\r
          }\r
        }\r
      }\r
\r
      results.sort((a, b) => b.score - a.score || a.room.floor - b.room.floor || a.room.code.localeCompare(b.room.code, 'ru'));\r
      return results.slice(0, 50);\r
    }\r
  };\r
})(window);\r
`,J=`(function (global) {\r
  'use strict';\r
\r
  const VogyNav = (global.VogyNav = global.VogyNav || {});\r
  const PREFIX = 'vogy_nav_v2_';\r
\r
  const DEFAULT_PREFS = {\r
    theme: 'blue',\r
    background: 'campus',\r
    viewMode: '2.5d',\r
    onboardingDone: false,\r
    onboardingVersion: 0,\r
    soundEnabled: true,\r
    companionVisible: true,\r
    studioUnlocked: false\r
  };\r
\r
  function safeGet(key, fallback) {\r
    try {\r
      const raw = global.localStorage.getItem(PREFIX + key);\r
      return raw ? JSON.parse(raw) : fallback;\r
    } catch (_) {\r
      return fallback;\r
    }\r
  }\r
\r
  function safeSet(key, val) {\r
    try {\r
      global.localStorage.setItem(PREFIX + key, JSON.stringify(val));\r
    } catch (_) {}\r
  }\r
\r
  VogyNav.Storage = {\r
    getPrefs() {\r
      return Object.assign({}, DEFAULT_PREFS, safeGet('prefs', {}));\r
    },\r
    savePrefs(partial) {\r
      const merged = Object.assign(this.getPrefs(), partial);\r
      safeSet('prefs', merged);\r
      return merged;\r
    },\r
    getClosures() {\r
      const list = safeGet('closures', []);\r
      return Array.isArray(list) ? list.map((id) => String(id).replace(/^b5-/, 'b2-')) : [];\r
    },\r
    saveClosures(list) {\r
      safeSet('closures', list);\r
    },\r
    getCustomFloors() {\r
      const list = safeGet('custom_floors', []);\r
      if (!Array.isArray(list)) return [];\r
      return list.map((entry) => ({\r
        ...entry,\r
        buildingId: (entry.buildingId === '5' || entry.buildingId === '2' || !entry.buildingId) ? '1' : entry.buildingId\r
      }));\r
    },\r
    addCustomFloor(entry) {\r
      const list = this.getCustomFloors();\r
      const idx = list.findIndex((item) => item.buildingId === entry.buildingId && item.floor.number === entry.floor.number);\r
      if (idx >= 0) list[idx] = entry;\r
      else list.push(entry);\r
      safeSet('custom_floors', list);\r
      return list;\r
    },\r
    clearCustomFloors() {\r
      safeSet('custom_floors', []);\r
    }\r
  };\r
})(window);\r
`,Q=""+new URL("map-CrnVae5v.jpg",import.meta.url).href,K=""+new URL("map-HECb-1fX.jpg",import.meta.url).href,nn=""+new URL("map-DLR3cKbg.jpg",import.meta.url).href,rn=""+new URL("map-DDEO6ZaZ.jpg",import.meta.url).href,tn=""+new URL("map-DLP27Z9r.jpg",import.meta.url).href,en=""+new URL("galkinskaya-3-bti-mt48tkyO.jpg",import.meta.url).href,on=""+new URL("roboto-cyrillic-wght-normal-fOt7epNf.woff2",import.meta.url).href,an=""+new URL("roboto-latin-wght-normal-ccAYIvAh.woff2",import.meta.url).href,sn=""+new URL("vogy-poi-atm-LfnWw_7j.jpg",import.meta.url).href,ln=""+new URL("vogy-poi-cloakroom-1-K2gPEQ.jpg",import.meta.url).href,cn=""+new URL("vogy-poi-computer-BNLRl_0T.jpg",import.meta.url).href,dn=""+new URL("vogy-poi-department-BuQTLvBh.jpg",import.meta.url).href,pn=""+new URL("vogy-poi-dining-DtQGkqoV.jpg",import.meta.url).href,mn=""+new URL("vogy-poi-directorate-EkHheIpG.jpg",import.meta.url).href,hn=""+new URL("vogy-poi-entrance-CsosX7CW.jpg",import.meta.url).href,un=""+new URL("vogy-poi-lab-D0muciQP.jpg",import.meta.url).href,gn=""+new URL("vogy-poi-mother-B2nhwZpR.jpg",import.meta.url).href,fn=""+new URL("vogy-poi-passage-hsM20m5X.jpg",import.meta.url).href,xn=""+new URL("vogy-poi-physics-0baxalfV.jpg",import.meta.url).href,yn=""+new URL("vogy-poi-project-BFwMdvkj.jpg",import.meta.url).href,bn=""+new URL("vogy-poi-security-EPCOYx0c.jpg",import.meta.url).href,wn=""+new URL("vogy-poi-stairs-BVLe3cXN.jpg",import.meta.url).href,vn=""+new URL("vogy-poi-storage-CKs3cpdt.jpg",import.meta.url).href,kn=""+new URL("vogy-poi-study-Dn2kj14a.jpg",import.meta.url).href,Sn=""+new URL("vogy-poi-wc-f-BoO8NbS5.jpg",import.meta.url).href,Mn=""+new URL("vogy-poi-wc-m-BADcwxxV.jpg",import.meta.url).href,Cn=""+new URL("calm-BnwoNQOL.webp",import.meta.url).href,Tn=""+new URL("surprised-DhTAr18V.webp",import.meta.url).href,In=""+new URL("vogy-wave-B3mKkYxB.webp",import.meta.url).href,Bn=""+new URL("ny-garland-top-Co1BnNTQ.svg",import.meta.url).href,En=""+new URL("vogy-nav-pattern-CYdYRWrh.png",import.meta.url).href,Pn=""+new URL("vogy-newyear-bg-xsXtnBkI.png",import.meta.url).href,Rn=`  <!-- Festive Spruce Garland Bar (active in New Year theme across Desktop & Mobile) -->
  <div class="ny-garland-bar" aria-hidden="true"></div>

  <div class="app-shell" id="appShell">

    <!-- ==================== DESKTOP LEFT SIDEBAR (>= 1100px, Vogy Desktop Control) ==================== -->
    <aside class="desktop-sidebar" id="desktopSidebar" aria-label="Управление Vogy">
      <div class="side-header" id="desktopSideHeader">
        <button type="button" id="desktopSettingsToggleBtn" class="side-icon-btn" aria-label="Настройки и Воги" aria-expanded="false" title="Настройки, темы и Воги">
          <span id="desktopSettingsIcon" data-icon="settings"></span>
        </button>
        <div class="side-header-main">
          <h2 id="desktopNavTitle" class="side-settings-title">Vogy Навигатор</h2>
        </div>
      </div>

      <!-- Normal Desktop Sidebar Body: Contextual Calendar (Schedule) or Quick Places (Navigator) + Actions -->
      <div class="side-body" id="desktopSideBody">
        <div id="desktopNavigatorQuick" class="side-nav-quick">
          <div class="side-nav-corpus-card">
            <strong>Корпус № 1 ВоГУ</strong>
            <span>ул. Галкинская, 3, П, 1 - 4 этажи</span>
          </div>
          <div class="side-nav-quick-grid">
            <button type="button" data-quick-room="b2-f1-entrance"><span data-icon="entrance"></span><span>Основной вход</span></button>
            <button type="button" data-quick-room="b2-f1-cloakroom"><span data-icon="cloakroom"></span><span>Гардероб</span></button>
            <button type="button" data-quick-room="b2-f1-dining"><span data-icon="dining"></span><span>Столовая</span></button>
            <button type="button" data-quick-room="b2-f3-passage"><span data-icon="passage"></span><span>Переход 3 эт. (к. 2)</span></button>
          </div>
        </div>

        <div class="side-actions" id="desktopSideActions">
          <button type="button" id="deskNavScheduleBtn" data-desk-tab="schedule" aria-pressed="false">
            <span data-icon="schedule"></span>
            <span>Расписание</span>
          </button>
          <button type="button" id="deskNavMapBtn" data-desk-tab="map" aria-pressed="true">
            <span data-icon="map"></span>
            <span>Навигатор 2.5D</span>
          </button>
        </div>

      </div>

    </aside>

    <!-- ==================== MAIN WORKSPACE (Right pane on Desktop, full screen on Mobile) ==================== -->
    <main class="main-workspace" id="mainWorkspace">

      <!-- ==================== VIEW 1: 2.5D MAP NAVIGATOR ==================== -->
      <section id="viewMap" class="view-panel map-view" aria-label="2.5D Навигатор по Корпусу № 1">
        <canvas id="campusCanvas"></canvas>
        <div class="top-fog" aria-hidden="true"></div>
        <div class="bottom-fog" aria-hidden="true"></div>

        <!-- Picking start point banner -->
        <div id="pickingBanner" class="picking-banner" hidden>
          <span>Коснитесь точки на схеме этажа, чтобы задать старт</span>
          <button type="button" id="cancelPickBtn">Отмена</button>
        </div>

        <!-- Top Floating Route & Filter HUD -->
        <div id="mapHudTop" class="map-hud-top">
          <div class="route-bar">
            <div class="route-field-wrap" id="originWrap">
              <button type="button" id="originBtn" class="route-field" aria-label="Откуда">
                <span class="field-icon" data-icon="origin" aria-hidden="true"></span>
                <span id="originLabel" class="field-text">Откуда... (ближайший кабинет)</span>
              </button>
              <button type="button" id="clearOriginBtn" class="route-clear-btn" aria-label="Очистить поле Откуда" title="Очистить точку старта" hidden data-icon="close"></button>
            </div>

            <button type="button" id="swapRouteBtn" class="swap-btn" title="Поменять местами" aria-label="Поменять старт и финиш" data-icon="swap"></button>

            <div class="route-field-wrap" id="destWrap">
              <button type="button" id="destBtn" class="route-field" aria-label="Куда">
                <span class="field-icon" data-icon="dest" aria-hidden="true"></span>
                <span id="destLabel" class="field-text">Куда... (кабинет, туалет, выход)</span>
              </button>
              <button type="button" id="clearDestBtn" class="route-clear-btn" aria-label="Очистить поле Куда" title="Очистить точку финиша" hidden data-icon="close"></button>
            </div>
          </div>

          <div class="hud-actions-bar" id="constraintsAndCategories">
            <button type="button" id="btnFilters" class="hud-pill" aria-expanded="false" aria-controls="filtersPopover" title="Фильтры и быстрый поиск ближайшего">
              <span data-icon="filter"></span>
              <span>Фильтры</span>
            </button>
            <button type="button" id="btnClosures" class="hud-pill" aria-pressed="false" title="Временные перекрытия лестниц и проходов"></button>
            <div id="activeFilterGroup" class="hud-active-filter-group" hidden>
              <button type="button" id="activeFilterBadge" class="hud-pill is-active" title="Сбросить фильтр"></button>
              <button type="button" id="routeNearestBtn" class="hud-pill is-primary-pill" title="Проложить путь к ближайшему">
                <span data-icon="route"></span>
                <span>К ближайшему</span>
              </button>
            </div>
          </div>

          <div id="filtersPopover" class="filters-popover" hidden role="dialog" aria-label="Фильтры поиска">
            <div id="filtersPopoverGrid" class="filters-popover-grid"></div>
            <div id="filtersPopoverFooter" class="filters-popover-footer" hidden>
              <button type="button" id="popoverNearestBtn" class="btn-primary filters-nearest-btn"></button>
              <button type="button" id="popoverListBtn" class="btn-secondary">Списком</button>
              <button type="button" id="popoverResetBtn" class="btn-secondary">Сбросить</button>
            </div>
          </div>
        </div>

        <!-- Right-Side Floating Stack -->
        <div class="map-right-stack" aria-label="Управление этажами и 2.5D камерой">
          <div class="floor-card">
            <div class="floor-card-head" title="Корпус № 1, ул. Галкинская, 3" data-icon="room"></div>
            <div class="floor-sep"></div>
            <div id="floorButtonsList" class="floor-list"></div>
          </div>

          <div class="zoom-card">
            <button type="button" id="zoomInBtn" aria-label="Приблизить">+</button>
            <button type="button" id="zoomOutBtn" aria-label="Отдалить">−</button>
          </div>

          <button type="button" id="locateOriginBtn" class="circle-ctrl-btn" title="Найти старт или указать точку" aria-label="Сфокусироваться на старте" data-icon="locate"></button>

          <div class="compass-wrap">
            <svg id="compassArrow" class="compass-ring" viewBox="0 0 58 58" aria-hidden="true">
              <path d="M29 1 L33 9 L29 7.2 L25 9 Z" fill="#dc2626"/>
              <path d="M29 57 L31.2 52.5 L26.8 52.5 Z" fill="var(--muted)" opacity="0.5"/>
            </svg>
            <button type="button" id="toggle3DBtn" class="circle-ctrl-btn" title="Переключить 3D/2D или вернуть север" aria-label="Переключить 3D режим и компас">3D</button>
          </div>
        </div>

        <!-- Active Route Step-by-Step Sheet -->
        <div id="routeSheet" class="route-sheet" hidden>
          <div class="route-sheet-head">
            <div class="route-summary">
              <span id="routeEtaBadge" class="route-time-badge">~1 мин</span>
              <div class="route-meta">
                <strong id="routeTitleText">Маршрут построен</strong>
                <span id="routeDistText">78 м, оптимальный путь</span>
              </div>
            </div>
            <div class="route-head-actions">
              <button type="button" id="shareRouteBtn" class="icon-mini-btn" title="Поделиться маршрутом" aria-label="Поделиться маршрутом" data-icon="share"></button>
              <button type="button" id="toggleStepsBtn" class="icon-mini-btn" title="Свернуть или развернуть шаги" aria-label="Свернуть подсказки" data-icon="chevronDown"></button>
              <button type="button" id="clearRouteBtn" class="icon-mini-btn" title="Сбросить маршрут" aria-label="Очистить маршрут" data-icon="close"></button>
            </div>
          </div>
          <div id="routeErrorBox" class="route-error-box" hidden></div>
          <div id="routeStepsList" class="route-steps-list"></div>
        </div>

        <!-- Room / Object Detail Card Sheet (Enlarged Vogy Scene Visuals) -->
        <div id="poiCardSheet" class="poi-card-sheet" hidden>
          <div class="poi-card-top">
            <div>
              <h3 id="poiTitle" class="poi-card-title">Кабинет</h3>
              <p id="poiSubtitle" class="poi-card-subtitle">Корпус № 1, ул. Галкинская, 3</p>
            </div>
            <button type="button" id="closePoiCardBtn" class="modal-close" aria-label="Закрыть карточку" data-icon="close"></button>
          </div>
          <div class="poi-card-grid">
            <div id="doorPreviewBox" class="door-preview-box" role="button" tabindex="0" title="Увеличить иллюстрацию"></div>
            <div id="poiMetaList" class="poi-meta-list"></div>
          </div>
          <div id="poiScheduleBox" class="poi-schedule-box" hidden></div>
          <div class="poi-card-actions">
            <button type="button" id="poiGoToBtn" class="btn-primary">Маршрут сюда</button>
            <button type="button" id="poiSetStartBtn" class="btn-secondary">Я здесь</button>
            <button type="button" id="poiShareBtn" class="icon-mini-btn" style="width:40px;height:40px;border-radius:12px;" title="Поделиться точкой" aria-label="Поделиться ссылкой на объект" data-icon="share"></button>
          </div>
        </div>
      </section>
      <!-- ==================== VIEW 5: HIDDEN BTI STUDIO (unlocked via 10 taps on Vogy) ==================== -->
      <section id="viewStudio" class="view-panel scroll-screen" hidden aria-label="Конвертер и редактор схем БТИ">
        <div class="screen-container">
          <div class="vogy-card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:6px;">
              <h2 class="section-title" style="margin:0;">Студия схем БТИ в 2.5D</h2>
              <button type="button" id="studioBackBtn" class="btn-secondary" style="padding:7px 12px;font-size:12.5px;">
                <span data-icon="arrowBack"></span>
                <span>Вернуться на карту</span>
              </button>
            </div>
            <p class="section-sub">Выберите один из размеченных чертежей Корпуса № 1 или загрузите свой PNG, JPG, SVG, DXF или JSON. Конвертер извлечёт стены и помещения, сохранит пропорции и соберёт готовый 2.5D этаж.</p>
            <div class="studio-toolbar" style="margin-top:12px;">
              <select id="btiPresetSelect" aria-label="Готовый чертёж БТИ" style="padding:9px 12px;border-radius:12px;border:1px solid var(--line);background:var(--surface);color:var(--text);">
                <option value="1e">1 этаж (разметка 1э.jpg)</option>
                <option value="2e">2 этаж (разметка 2э.jpg)</option>
                <option value="3e">3 этаж (разметка 3ээ.jpg)</option>
                <option value="4e">4 этаж (разметка 4э.jpg)</option>
                <option value="0e">Подвал (разметка 0э.jpg)</option>
                <option value="full_sheet">Общий лист БТИ (полоса 1 эт.)</option>
              </select>
              <button type="button" id="loadSampleBtiBtn" class="btn-primary">Открыть и распознать</button>
              <label class="btn-secondary" style="cursor:pointer;">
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
              </div>

              <div class="vogy-card-white" style="display:flex;flex-direction:column;gap:10px;">
                <strong style="font-size:14px;">Выбранный элемент и публикация</strong>
                <div id="studioRoomEditor" style="display:flex;flex-direction:column;gap:8px;">
                  <p class="section-sub">Нажмите на распознанное помещение на схеме, чтобы изменить код, тип или удалить его.</p>
                </div>
                <hr style="border:0;border-top:1px solid var(--line);width:100%;margin:4px 0;" />
                <div class="form-row">
                  <label class="form-field">Номер этажа
                    <input type="number" id="targetFloorNum" value="5" min="-1" max="15" />
                  </label>
                  <label class="form-field">Название этажа
                    <input type="text" id="targetFloorTitle" value="5 этаж (со схемы)" />
                  </label>
                </div>
                <button type="button" id="publishFloorBtn" class="btn-primary">Создать 2.5D этаж и открыть</button>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
                  <button type="button" id="exportJsonBtn" class="btn-secondary" style="font-size:12px;">Скачать JSON</button>
                  <button type="button" id="exportGeoJsonBtn" class="btn-secondary" style="font-size:12px;">Скачать GeoJSON</button>
                </div>
                <button type="button" id="resetCustomFloorsBtn" class="btn-secondary" style="font-size:12px;">Сбросить добавленные этажи</button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- ==================== AMBIENT PETTABLE VOGY COMPANION (Map & Schedule Soft Fog Sanctuary) ==================== -->
      <div id="vogyCompanionDock" class="vogy-companion-dock is-hidden" data-view="map" aria-label="Питомец Воги">
        <div class="vogy-companion-mist-blur" aria-hidden="true"></div>
        <div class="vogy-companion-mist-halo" aria-hidden="true"></div>
        <canvas id="vogyCompanionCanvas" class="vogy-companion-canvas" width="220" height="242" tabindex="0" role="button" aria-label="Погладить Воги" title="Зажмите и поводите, чтобы погладить Воги"></canvas>
      </div>
    </main>

  </div>

  <!-- ==================== MODALS ==================== -->
  <!-- Navigator Room Search Modal -->
  <div id="searchModal" class="modal-backdrop" hidden>
    <div class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="searchModalTitle">
      <div class="modal-head">
        <h2 id="searchModalTitle">Куда идём?</h2>
        <button type="button" id="closeSearchModalBtn" class="modal-close" aria-label="Закрыть" data-icon="close"></button>
      </div>
      <div class="modal-search-wrap">
        <input type="text" id="searchModalInput" class="modal-search-input" placeholder="Например: 247, туалет ж, столовая, гардероб..." autocomplete="off" />
        <button type="button" id="clearSearchInputBtn" class="input-clear-btn" aria-label="Очистить поиск" hidden data-icon="close"></button>
      </div>
      <div id="searchModalCatRow" class="search-cat-row"></div>
      <div id="searchQuickActions" class="modal-quick-actions"></div>
      <div id="searchResultsList" class="modal-options-list"></div>
    </div>
  </div>

  <!-- POI Illustration Lightbox -->
  <div id="poiLightbox" class="poi-lightbox-backdrop" hidden>
    <div class="poi-lightbox-panel" role="dialog" aria-modal="true" aria-labelledby="poiLightboxTitle">
      <img id="poiLightboxImg" src="" alt="" />
      <div class="poi-lightbox-caption">
        <span id="poiLightboxTitle"></span>
        <button type="button" id="closePoiLightboxBtn" class="modal-close" aria-label="Закрыть просмотр" data-icon="close"></button>
      </div>
    </div>
  </div>

  <!-- Closures Modal -->
  <div id="closuresModal" class="modal-backdrop" hidden>
    <div class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="closuresModalTitle">
      <div class="modal-head">
        <h2 id="closuresModalTitle">Временные перекрытия</h2>
        <button type="button" id="closeClosuresBtn" class="modal-close" aria-label="Закрыть" data-icon="close"></button>
      </div>
      <p class="section-sub" style="margin-bottom:10px;">Отметьте закрытую лестницу или проход, и навигатор автоматически перестроит путь в обход.</p>
      <div id="closuresListHost" class="closures-list"></div>
    </div>
  </div>

  <!-- Device-Adaptive Vogy Interactive Onboarding Tour -->
  <div id="vogyOnboarding" class="tour-layer" hidden>
    <div id="tourBackdrop" class="tour-backdrop-click"></div>
    <div id="tourSpotlight" class="tour-spotlight" hidden></div>
    <div id="tourPointer" class="tour-pointer" hidden></div>
    <div id="tourCard" class="tour-stage" role="dialog" aria-modal="true" aria-labelledby="vogyTourTitle">
      <div class="tour-mascot-wrap">
        <canvas id="vogyTourCanvas" class="tour-mascot-canvas" width="240" height="264" tabindex="0" role="button" aria-label="Воги" title="Зажмите и погладьте Воги"></canvas>
      </div>
      <div class="tour-dialog-box" id="vogyTourBubble">
        <div class="tour-dialog-head">
          <div class="tour-speaker-group">
            <span class="tour-speaker-tag">Воги</span>
            <span id="vogyTourDeviceTag" class="tour-device-tag"></span>
          </div>
          <div class="tour-head-actions">
            <span id="vogyTourStepBadge" class="tour-step-badge">1 / 8</span>
            <button type="button" id="tourSoundBtn" class="tour-sound-btn" title="Озвучка Воги" aria-label="Включить или выключить озвучку Воги"></button>
          </div>
        </div>
        <strong id="vogyTourTitle" class="tour-dialog-title">Привет, я Воги!</strong>
        <p class="tour-dialog-text"><span id="vogyTourText"></span><span id="vogyTourCaret" class="tour-caret" hidden></span></p>
        <div id="vogyTourHint" class="tour-hint-badge" hidden></div>
        <div class="tour-dialog-foot">
          <button type="button" id="vogyTourSkip" class="btn-secondary">Пропустить</button>
          <div id="vogyTourDots" class="vogy-dots"></div>
          <div class="vogy-actions-right">
            <button type="button" id="vogyTourPrev" class="btn-secondary" hidden>Назад</button>
            <button type="button" id="vogyTourNext" class="btn-primary">Далее</button>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- Toast -->
  <div id="vogyToast" class="vogy-toast" hidden role="status" aria-live="polite">
    <img id="vogyToastImg" alt="Воги" />
    <div id="vogyToastText" class="vogy-toast-text"></div>
    <button type="button" id="vogyToastClose" class="modal-close" aria-label="Скрыть" data-icon="close"></button>
  </div>
`,Ln=`/* Unified Vogy Design System (Schedule + 2.5D Navigator) · Light / Dark / New Year */\r
@font-face {\r
  font-family: "Roboto Variable";\r
  font-style: normal;\r
  font-display: swap;\r
  font-weight: 100 900;\r
  src: url("assets/fonts/roboto-cyrillic-wght-normal.woff2") format("woff2");\r
  unicode-range: U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116;\r
}\r
\r
@font-face {\r
  font-family: "Roboto Variable";\r
  font-style: normal;\r
  font-display: swap;\r
  font-weight: 100 900;\r
  src: url("assets/fonts/roboto-latin-wght-normal.woff2") format("woff2");\r
  unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;\r
}\r
\r
[hidden] {\r
  display: none !important;\r
}\r
\r
:root,\r
:root[data-theme="blue"] {\r
  --font-family: "Roboto Variable", Roboto, "Segoe UI", system-ui, -apple-system, sans-serif;\r
  --color-scheme: light;\r
\r
  --page: #8db3ff;\r
  --surface: #ffffff;\r
  --day-surface: #e2ebff;\r
  --lesson-surface: #ffffff;\r
  --details-surface: rgba(255, 255, 255, 0.88);\r
\r
  --blue: #229eed;\r
  --blue-deep: #123b74;\r
  --blue-soft: #e5f3ff;\r
  --intro-accent: #4389cb;\r
\r
  --edge-top: rgba(141, 179, 255, 0.82);\r
  --edge-middle: rgba(141, 179, 255, 0.5);\r
  --edge-bottom: rgba(141, 179, 255, 0.82);\r
  --edge-clear: rgba(141, 179, 255, 0);\r
\r
  --text: #111827;\r
  --heading-text: #111111;\r
  --time-text: #0c0c0c;\r
  --subject-text: #101010;\r
  --subgroup-text: #7291b4;\r
  --muted: #6e7684;\r
  --empty-text: #6f83a2;\r
  --line: #d6e4f4;\r
  --on-accent: #ffffff;\r
\r
  --control-text: #28466c;\r
  --control-border: #dce9fc;\r
  --control-surface: #cbdfff;\r
  --control-shadow: rgba(48, 104, 180, 0.14);\r
\r
  --selected-surface: #e8f4ff;\r
  --selected-text: #1c7fe2;\r
  --action-text: #234b85;\r
  --status-text: #183f7b;\r
  --status-dot: #246cb7;\r
  --warning-dot: #805321;\r
\r
  --room-surface: #daf3ff;\r
  --room-text: #235e87;\r
  --plain-room-text: #1c2736;\r
  --type-text: #3d8cc6;\r
  --teacher-text: #6e7684;\r
\r
  --completed-text: #4cae61;\r
  --completed-room-surface: #e0f8e5;\r
\r
  --calendar-muted: #647c9e;\r
  --calendar-selected: #439ef5;\r
  --calendar-today: #6fc3fb;\r
  --calendar-today-text: #168fe4;\r
\r
  --group-filter-outline: #bd67ff;\r
  --assessment-accent: #ff4245;\r
  --assessment-filtered-accent: #9f3fe8;\r
  --current-lesson-accent: #ef9a45;\r
\r
  --accent-orange: #d97706;\r
  --accent-red: #dc2626;\r
  --accent-green: #2f855a;\r
\r
  --nav-shadow: rgba(34, 74, 134, 0.17);\r
  --modal-overlay: rgba(9, 41, 88, 0.42);\r
  --modal-shadow: rgba(7, 52, 117, 0.18);\r
\r
  /* 2.5D Map Palette */\r
  --nav-map: #edf2f9;\r
  --nav-grid: #dfe7f2;\r
  --nav-fog: rgba(237, 242, 249, 0.88);\r
  --nav-floor: #ffffff;\r
  --nav-floor-shadow: rgba(27, 58, 107, 0.11);\r
  --nav-wall: #b7c6da;\r
  --nav-wall-side: #9eb0c7;\r
  --nav-room: #eef3f9;\r
  --nav-room-text: #3e4f66;\r
  --nav-room-selected: #b9ddff;\r
  --nav-room-selected-stroke: #0e5ec7;\r
  --nav-room-cat-tint: rgba(34, 158, 237, 0.12);\r
  --nav-corridor: #d6e3f0;\r
  --nav-unexcavated: #d5dde7;\r
  --nav-window: rgba(124, 156, 194, 0.34);\r
\r
  --nav-stairs-tread: #f3ead4;\r
  --nav-stairs-riser: #d6c5a1;\r
  --nav-stairs-rail: #c99453;\r
\r
  --nav-entrance: #b8e3d6;\r
  --nav-entrance-side: #89cbb8;\r
  --nav-food: #f3e1d0;\r
  --nav-food-side: #d8beaa;\r
  --nav-wc-f: #f3dce8;\r
  --nav-wc-f-side: #d6b4c6;\r
  --nav-wc-m: #d7eaf9;\r
  --nav-wc-m-side: #aecde8;\r
  --nav-service: #e3e8f0;\r
  --nav-service-side: #c6d0de;\r
\r
  --nav-active-floor-bg: #3a3e47;\r
  --nav-active-floor-text: #ffffff;\r
  --nav-route: #229eed;\r
  --nav-route-glow: rgba(34, 158, 237, 0.25);\r
\r
  --vogy-mist-map-rgb: 237, 242, 249;\r
  --vogy-mist-sched-rgb: 141, 179, 255;\r
\r
  --sidebar-width: clamp(308px, 22.5vw, 348px);\r
  --toolbar-height: 46px;\r
}\r
\r
:root[data-theme="telegram"] {\r
  --color-scheme: dark;\r
\r
  --page: #212332;\r
  --surface: #282a3a;\r
  --day-surface: #222433;\r
  --lesson-surface: #2d3042;\r
  --details-surface: #303241;\r
\r
  --blue: #587bef;\r
  --blue-deep: #a5b7f6;\r
  --blue-soft: #353b57;\r
  --intro-accent: #a5b7f6;\r
\r
  --edge-top: rgba(33, 35, 50, 0.84);\r
  --edge-middle: rgba(33, 35, 50, 0.5);\r
  --edge-bottom: rgba(33, 35, 50, 0.84);\r
  --edge-clear: rgba(33, 35, 50, 0);\r
\r
  --text: #f2f2f7;\r
  --heading-text: #f4f4fa;\r
  --time-text: #f4f4fa;\r
  --subject-text: #f2f2f7;\r
  --subgroup-text: #a5a9bf;\r
  --muted: #9294a6;\r
  --empty-text: #9699ae;\r
  --line: #393b4c;\r
  --on-accent: #ffffff;\r
\r
  --control-text: #ececf3;\r
  --control-border: #343648;\r
  --control-surface: #282a3a;\r
  --control-shadow: rgba(0, 0, 0, 0.22);\r
\r
  --selected-surface: #353b57;\r
  --selected-text: #a5b7ff;\r
  --action-text: #a5b7f6;\r
  --status-text: #9294a6;\r
  --status-dot: #a5b7f6;\r
  --warning-dot: #d2ad6e;\r
\r
  --room-surface: #353b57;\r
  --room-text: #a5b7f6;\r
  --plain-room-text: #b6b9ca;\r
  --type-text: #a5b7f6;\r
  --teacher-text: #999bad;\r
\r
  --completed-text: #89d59b;\r
  --completed-room-surface: #263f32;\r
\r
  --calendar-muted: #9294a6;\r
  --calendar-selected: #587bef;\r
  --calendar-today: #899fe8;\r
  --calendar-today-text: #a5b7ff;\r
\r
  --accent-orange: #e69d45;\r
  --accent-red: #f26d70;\r
  --accent-green: #6bc487;\r
\r
  --nav-shadow: rgba(0, 0, 0, 0.3);\r
  --modal-overlay: rgba(13, 14, 25, 0.72);\r
  --modal-shadow: rgba(0, 0, 0, 0.45);\r
\r
  --nav-map: #1c2130;\r
  --nav-grid: #242a3d;\r
  --nav-fog: rgba(28, 33, 48, 0.88);\r
  --nav-floor: #252c3c;\r
  --nav-floor-shadow: rgba(0, 0, 0, 0.42);\r
  --nav-wall: #49576e;\r
  --nav-wall-side: #364257;\r
  --nav-room: #2f3b4f;\r
  --nav-room-text: #d6deec;\r
  --nav-room-selected: #384b7d;\r
  --nav-room-selected-stroke: #8bb4ff;\r
  --nav-room-cat-tint: rgba(104, 153, 255, 0.14);\r
  --nav-corridor: #3a485f;\r
  --nav-unexcavated: #1d2332;\r
  --nav-window: rgba(114, 142, 180, 0.24);\r
\r
  --nav-stairs-tread: #786948;\r
  --nav-stairs-riser: #574b33;\r
  --nav-stairs-rail: #e0cfa6;\r
\r
  --nav-entrance: #2b5a54;\r
  --nav-entrance-side: #1e423d;\r
  --nav-food: #57433a;\r
  --nav-food-side: #41312a;\r
  --nav-wc-f: #5c394a;\r
  --nav-wc-f-side: #452936;\r
  --nav-wc-m: #2c4966;\r
  --nav-wc-m-side: #20374d;\r
  --nav-service: #2c3547;\r
  --nav-service-side: #202736;\r
\r
  --nav-active-floor-bg: #587bef;\r
  --nav-active-floor-text: #ffffff;\r
  --nav-route: #6899ff;\r
  --nav-route-glow: rgba(104, 153, 255, 0.3);\r
\r
  --vogy-mist-map-rgb: 28, 33, 48;\r
  --vogy-mist-sched-rgb: 33, 35, 50;\r
}\r
\r
/* Winter palette for the navigator document. */\r
:root[data-theme="newyear"] {\r
  --color-scheme: dark;\r
\r
  --page: #15233a;\r
  --surface: #1e304d;\r
  --day-surface: #182842;\r
  --lesson-surface: #233757;\r
  --details-surface: #223554;\r
\r
  --blue: #d94e5a;\r
  --blue-deep: #f6cf78;\r
  --blue-soft: #2a3f63;\r
  --intro-accent: #f6cf78;\r
\r
  --edge-top: rgba(21, 35, 58, 0.86);\r
  --edge-middle: rgba(21, 35, 58, 0.52);\r
  --edge-bottom: rgba(21, 35, 58, 0.86);\r
  --edge-clear: rgba(21, 35, 58, 0);\r
\r
  --text: #f4f7fb;\r
  --heading-text: #ffffff;\r
  --time-text: #ffffff;\r
  --subject-text: #f4f7fb;\r
  --subgroup-text: #b3c6df;\r
  --muted: #9eb3cf;\r
  --empty-text: #9eb3cf;\r
  --line: #30476b;\r
  --on-accent: #ffffff;\r
\r
  --control-text: #eef3fa;\r
  --control-border: #334c73;\r
  --control-surface: #1f3250;\r
  --control-shadow: rgba(6, 14, 28, 0.34);\r
\r
  --selected-surface: #2c446b;\r
  --selected-text: #f6cf78;\r
  --action-text: #f6cf78;\r
  --status-text: #b3c6df;\r
  --status-dot: #f6cf78;\r
  --warning-dot: #ef646f;\r
\r
  --room-surface: #2a4268;\r
  --room-text: #f6cf78;\r
  --plain-room-text: #c2d4eb;\r
  --type-text: #74c49c;\r
  --teacher-text: #a5b8d1;\r
\r
  --completed-text: #74c49c;\r
  --completed-room-surface: #1e4237;\r
\r
  --calendar-muted: #9eb3cf;\r
  --calendar-selected: #d94e5a;\r
  --calendar-today: #f6cf78;\r
  --calendar-today-text: #f6cf78;\r
\r
  --accent-orange: #f6cf78;\r
  --accent-red: #ef646f;\r
  --accent-green: #58b886;\r
\r
  --nav-shadow: rgba(5, 12, 24, 0.38);\r
  --modal-overlay: rgba(8, 16, 30, 0.74);\r
  --modal-shadow: rgba(0, 0, 0, 0.48);\r
\r
  --nav-map: #132034;\r
  --nav-grid: #1b2c47;\r
  --nav-fog: rgba(19, 32, 52, 0.88);\r
  --nav-floor: #1d2f4a;\r
  --nav-floor-shadow: rgba(0, 0, 0, 0.45);\r
  --nav-wall: #4d678f;\r
  --nav-wall-side: #344a6b;\r
  --nav-room: #243957;\r
  --nav-room-text: #e6eef8;\r
  --nav-room-selected: #2f4d7a;\r
  --nav-room-selected-stroke: #f6cf78;\r
  --nav-room-cat-tint: rgba(246, 207, 120, 0.12);\r
  --nav-corridor: #2d4466;\r
  --nav-unexcavated: #142236;\r
  --nav-window: rgba(236, 206, 148, 0.28);\r
\r
  --nav-stairs-tread: #8a734c;\r
  --nav-stairs-riser: #614f32;\r
  --nav-stairs-rail: #f6cf78;\r
\r
  --nav-entrance: #245a4a;\r
  --nav-entrance-side: #184035;\r
  --nav-food: #5c4338;\r
  --nav-food-side: #422f27;\r
  --nav-wc-f: #5c384b;\r
  --nav-wc-f-side: #422735;\r
  --nav-wc-m: #284b6e;\r
  --nav-wc-m-side: #1c3650;\r
  --nav-service: #273b59;\r
  --nav-service-side: #1c2c44;\r
\r
  --nav-active-floor-bg: #d94e5a;\r
  --nav-active-floor-text: #ffffff;\r
  --nav-route: #f6cf78;\r
  --nav-route-glow: rgba(246, 207, 120, 0.32);\r
\r
  --vogy-mist-map-rgb: 19, 32, 52;\r
  --vogy-mist-sched-rgb: 21, 35, 58;\r
}\r
\r
:root[data-background="nav-pattern"] {\r
  --wp-tile: url("assets/visuals/vogy-nav-pattern.png");\r
}\r
:root[data-background="newyear"] {\r
  --wp-tile: url("assets/visuals/vogy-newyear-bg.png");\r
}\r
\r
*,\r
*::before,\r
*::after {\r
  box-sizing: border-box;\r
}\r
\r
html,\r
body {\r
  margin: 0;\r
  padding: 0;\r
  width: 100%;\r
  height: 100%;\r
  overflow: hidden;\r
  font-family: var(--font-family);\r
  font-synthesis: none;\r
  color-scheme: var(--color-scheme);\r
  color: var(--text);\r
  background: var(--page);\r
  -webkit-tap-highlight-color: transparent;\r
  -webkit-font-smoothing: antialiased;\r
  scrollbar-width: none;\r
}\r
\r
body {\r
  isolation: isolate;\r
}\r
\r
/* Full-resolution lossless original Vogy artwork: zero seams, zero tiling cuts, zero stretching */\r
:root[data-background="campus"] body::before,\r
:root[data-background="atlas"] body::before,\r
:root[data-background="campus-aurora"] body::before,\r
:root[data-background="aurora"] body::before {\r
  content: "";\r
  position: fixed;\r
  inset: 0;\r
  z-index: -1;\r
  pointer-events: none;\r
  background-image: var(--wp-mobile);\r
  background-size: cover;\r
  background-position: center center;\r
  background-repeat: no-repeat;\r
}\r
\r
@media (min-width: 1100px) {\r
  :root[data-background="campus"] body::before,\r
  :root[data-background="atlas"] body::before,\r
  :root[data-background="campus-aurora"] body::before,\r
  :root[data-background="aurora"] body::before {\r
    background-image: var(--wp-desktop);\r
    background-size: cover;\r
    background-position: center center;\r
    background-repeat: no-repeat;\r
  }\r
}\r
\r
/* Seamless repeating tile wallpapers for Чертёж Воги & Новогодний */\r
:root[data-background="nav-pattern"] body::before,\r
:root[data-background="newyear"] body::before {\r
  content: "";\r
  position: fixed;\r
  inset: 0;\r
  z-index: -1;\r
  pointer-events: none;\r
  background-image: var(--wp-tile);\r
  background-size: 420px 420px;\r
  background-repeat: repeat;\r
  background-position: center top;\r
}\r
\r
@media (min-width: 1100px) {\r
  :root[data-background="nav-pattern"] body::before,\r
  :root[data-background="newyear"] body::before {\r
    background-size: 480px 480px;\r
  }\r
}\r
\r
/* Soft daylight adaptation ONLY for single-variant dark tiles on Light theme */\r
:root[data-theme="blue"][data-background="nav-pattern"] body::before,\r
:root[data-theme="blue"][data-background="newyear"] body::before {\r
  filter: invert(1) hue-rotate(180deg) saturate(0.75) brightness(0.9);\r
  opacity: 0.34;\r
  mix-blend-mode: multiply;\r
}\r
\r
/* Top Pine Garland Bar for New Year Theme (works across Desktop & Mobile) */\r
.ny-garland-bar {\r
  display: none;\r
  position: fixed;\r
  top: 0;\r
  left: 0;\r
  right: 0;\r
  height: 54px;\r
  z-index: 25;\r
  pointer-events: none;\r
  background-image: url("assets/visuals/ny-garland-top.svg");\r
  background-repeat: repeat-x;\r
  background-position: left top;\r
  background-size: auto 54px;\r
  filter: drop-shadow(0 3px 5px rgba(6, 14, 28, 0.35));\r
}\r
\r
:root[data-theme="newyear"] .ny-garland-bar {\r
  display: block;\r
  animation: ny-garland-enter 0.65s cubic-bezier(0.22, 1, 0.36, 1) both;\r
}\r
\r
@keyframes ny-garland-enter {\r
  0% {\r
    opacity: 0;\r
    transform: translateY(-100%);\r
  }\r
  100% {\r
    opacity: 1;\r
    transform: translateY(0);\r
  }\r
}\r
\r
:root[data-theme="newyear"] .map-hud-top {\r
  top: calc(46px + env(safe-area-inset-top));\r
}\r
\r
:root[data-theme="newyear"] .vogy-toast {\r
  top: calc(144px + env(safe-area-inset-top));\r
}\r
\r
:root[data-theme="newyear"] .picking-banner {\r
  top: calc(48px + env(safe-area-inset-top));\r
}\r
\r
:root[data-theme="newyear"] .scroll-screen {\r
  padding-top: calc(54px + env(safe-area-inset-top));\r
}\r
\r
:root[data-theme="newyear"] .desktop-sidebar {\r
  padding-top: 38px;\r
}\r
\r
:root[data-theme="newyear"] .sched-toolbar {\r
  top: calc(42px + env(safe-area-inset-top));\r
}\r
\r
:root[data-theme="newyear"] .sched-scroll-area {\r
  padding-top: calc(118px + env(safe-area-inset-top));\r
}\r
\r
:root[data-theme="newyear"] .vogy-card,\r
:root[data-theme="newyear"] .floor-card,\r
:root[data-theme="newyear"] .zoom-card,\r
:root[data-theme="newyear"] .bottom-nav,\r
:root[data-theme="newyear"] .vogy-day-card {\r
  border-top-color: rgba(226, 240, 255, 0.36);\r
}\r
\r
:root[data-theme="newyear"] .bottom-nav button[aria-pressed="true"],\r
:root[data-theme="newyear"] .theme-toggle-group button[aria-pressed="true"] {\r
  box-shadow: inset 0 0 0 1px rgba(246, 207, 120, 0.55);\r
}\r
\r
::-webkit-scrollbar {\r
  display: none;\r
  width: 0;\r
  height: 0;\r
}\r
\r
button,\r
input,\r
select,\r
textarea {\r
  font: inherit;\r
}\r
\r
button {\r
  position: relative;\r
  overflow: hidden;\r
  cursor: pointer;\r
  touch-action: manipulation;\r
  border: 1px solid var(--line);\r
  border-radius: 12px;\r
  background: var(--surface);\r
  color: var(--blue-deep);\r
  transition: background-color 0.15s ease, color 0.15s ease, transform 0.12s ease;\r
}\r
\r
button:active:not(:disabled) {\r
  transform: scale(0.98);\r
}\r
\r
button:disabled {\r
  opacity: 0.45;\r
  cursor: not-allowed;\r
}\r
\r
button:focus-visible,\r
input:focus-visible,\r
select:focus-visible {\r
  outline: 2px solid var(--selected-text);\r
  outline-offset: 2px;\r
}\r
\r
.touch-ripple {\r
  position: absolute;\r
  border-radius: 50%;\r
  pointer-events: none;\r
  background: currentColor;\r
  z-index: 2;\r
}\r
\r
@keyframes panel-enter {\r
  0% {\r
    opacity: 0;\r
    transform: translateY(14px) scale(0.98);\r
  }\r
  to {\r
    opacity: 1;\r
    transform: none;\r
  }\r
}\r
\r
@keyframes panel-slide-in {\r
  0% {\r
    opacity: 0.4;\r
    transform: translateX(-12px);\r
  }\r
  to {\r
    opacity: 1;\r
    transform: none;\r
  }\r
}\r
\r
@media (prefers-reduced-motion: reduce) {\r
  *, *::before, *::after {\r
    animation-duration: 0.01ms !important;\r
    transition-duration: 0.01ms !important;\r
  }\r
}\r
`,_n=`/* Unified Vogy App Shell (Desktop >= 1100px Sidebar+Workspace · Mobile < 1100px Bottom Capsule) */
.app-shell {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100dvh;
  overflow: hidden;
  display: block;
}

.desktop-sidebar {
  display: none;
}

.main-workspace {
  position: relative;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

.view-panel {
  position: absolute;
  inset: 0;
  overflow: hidden;
}

/* ==================== DESKTOP SHELL (>= 1100px, exact Vogy DesktopSchedule geometry) ==================== */
@media (min-width: 1100px) {
  .app-shell {
    display: grid;
    grid-template-columns: var(--sidebar-width) minmax(0, 1fr);
  }

  .desktop-sidebar {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    background: var(--day-surface);
    border-right: 1px solid var(--control-border);
    z-index: 12;
  }

  .bottom-nav {
    display: none !important;
  }

  .is-mobile-only {
    display: none !important;
  }
}

.side-header {
  height: 88px;
  flex-shrink: 0;
  padding: 18px 16px;
  display: flex;
  gap: 10px;
  align-items: center;
}

.side-header-main {
  flex: 1;
  min-width: 0;
}

.side-icon-btn {
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  flex-shrink: 0;
  padding: 0;
  border: 1px solid var(--control-border);
  border-radius: 50%;
  color: var(--control-text);
  background: var(--control-surface);
}

.side-icon-btn[aria-expanded="true"] {
  background: var(--selected-surface);
  color: var(--selected-text);
  border-color: var(--selected-text);
}

.side-settings-title {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: var(--heading-text);
}

.side-mode-switch {
  position: relative;
  isolation: isolate;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  padding: 4px;
  border-radius: 16px;
  background: var(--control-surface);
  border: 1px solid var(--control-border);
}

.side-mode-switch::before {
  content: "";
  position: absolute;
  top: 4px;
  bottom: 4px;
  left: 4px;
  width: calc((100% - 12px) / 2);
  border-radius: 12px;
  background: var(--selected-surface);
  box-shadow: inset 0 0 0 1px var(--selected-text);
  z-index: -1;
  transform: translateX(calc(var(--choice-index, 0) * (100% + 4px)));
  transition: transform 0.34s cubic-bezier(0.2, 1.2, 0.35, 1);
}

.side-mode-switch[data-choice="1"] {
  --choice-index: 1;
}

.side-mode-switch button {
  border: 0;
  border-radius: 12px;
  padding: 8px 4px;
  min-height: 36px;
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
  background: transparent;
  color: var(--control-text);
}

.side-mode-switch button[aria-pressed="true"] {
  color: var(--selected-text);
  font-weight: 700;
}

.side-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 4px 14px 20px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.side-actions {
  display: grid;
  gap: 8px;
}

.side-actions button {
  display: flex;
  gap: 12px;
  align-items: center;
  min-height: 48px;
  padding: 10px 16px;
  border: 1px solid var(--control-border);
  border-radius: 20px;
  font-size: 14px;
  font-weight: 500;
  color: var(--control-text);
  background: var(--control-surface);
  text-align: left;
}

.side-actions button[aria-pressed="true"] {
  background: var(--selected-surface);
  color: var(--selected-text);
  border-color: var(--selected-text);
  font-weight: 700;
}

.side-visit-actions {
  margin-top: auto;
  padding-top: 8px;
}

.side-visit-btn {
  width: 100%;
  min-height: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border-radius: 20px;
  border: 1px solid var(--selected-text);
  background: var(--selected-surface);
  color: var(--selected-text);
  font-size: 14px;
  font-weight: 600;
}

.side-settings {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 2px 14px 24px;
  animation: panel-slide-in 0.18s ease-out;
}

/* ==================== MAP VIEW ==================== */
.map-view {
  background: var(--nav-map);
}

#campusCanvas {
  width: 100%;
  height: 100%;
  display: block;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  cursor: grab;
}

#campusCanvas.is-dragging {
  cursor: grabbing;
}

#campusCanvas.is-picking {
  cursor: crosshair;
}

.top-fog {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: calc(116px + env(safe-area-inset-top));
  background: linear-gradient(var(--nav-fog) 0%, transparent 100%);
  pointer-events: none;
  z-index: 2;
}

.bottom-fog {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: calc(96px + env(safe-area-inset-bottom));
  background: linear-gradient(0deg, var(--nav-fog) 0%, transparent 100%);
  pointer-events: none;
  z-index: 2;
}

@media (min-width: 1100px) {
  .bottom-fog {
    height: 48px;
  }
}

/* Top Floating Route & Search Bar */
.map-hud-top {
  position: absolute;
  top: calc(14px + env(safe-area-inset-top));
  left: 50%;
  transform: translateX(-50%);
  width: min(880px, calc(100% - 24px));
  z-index: 10;
  display: flex;
  flex-direction: column;
  gap: 7px;
  pointer-events: none;
}

.map-hud-top > * {
  pointer-events: auto;
}

.route-bar {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  gap: 6px;
  align-items: center;
  max-width: 760px;
  width: 100%;
  margin: 0 auto;
}

.route-field-wrap {
  position: relative;
  min-width: 0;
  display: flex;
  align-items: center;
}

.route-field {
  width: 100%;
  min-width: 0;
  height: 44px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 12px;
  border-radius: 22px;
  background: var(--control-surface);
  border: 1px solid var(--control-border);
  box-shadow: 0 3px 12px var(--control-shadow);
  color: var(--control-text);
  text-align: left;
}

.route-field-wrap.has-clear .route-field {
  padding-right: 36px;
}

.route-field.is-filled {
  background: var(--surface);
  border-color: var(--selected-text);
}

.route-field .field-icon {
  flex-shrink: 0;
  width: 18px;
  height: 18px;
  display: grid;
  place-items: center;
  color: var(--selected-text);
}

.route-field .field-text {
  min-width: 0;
  flex: 1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 13px;
  font-weight: 500;
}

.route-field:not(.is-filled) .field-text {
  color: var(--muted);
  font-weight: 400;
}

.route-clear-btn {
  position: absolute;
  right: 7px;
  top: 50%;
  transform: translateY(-50%);
  width: 26px;
  height: 26px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--day-surface);
  color: var(--muted);
  z-index: 3;
}

.route-clear-btn:hover {
  background: var(--selected-surface);
  color: var(--selected-text);
}

.route-clear-btn:active {
  transform: translateY(-50%) scale(0.94);
}

.swap-btn {
  width: 36px;
  height: 36px;
  padding: 0;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--surface);
  border: 1px solid var(--control-border);
  color: var(--action-text);
  flex-shrink: 0;
}

.hud-actions-bar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 6px;
  width: fit-content;
  max-width: 100%;
  margin: 0 auto;
}

.hud-active-filter-group {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.hud-pill {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 31px;
  padding: 0 11px;
  border-radius: 18px;
  font-size: 12px;
  font-weight: 500;
  background: var(--surface);
  color: var(--control-text);
  border: 1px solid var(--control-border);
  white-space: nowrap;
  box-shadow: 0 2px 8px var(--control-shadow);
}

.hud-pill.is-primary-pill {
  background: var(--blue);
  color: var(--on-accent);
  border-color: var(--blue);
  font-weight: 600;
}

/* Floating Filters Popover */
.filters-popover {
  width: min(560px, 100%);
  margin: 2px auto 0;
  background: var(--surface);
  border: 1px solid var(--control-border);
  border-radius: 18px;
  padding: 12px;
  box-shadow: 0 14px 36px var(--modal-shadow);
  animation: panel-enter 0.16s ease both;
}

.filters-popover-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(122px, 1fr));
  gap: 6px;
}

.filters-popover-grid .hud-pill {
  width: 100%;
  justify-content: flex-start;
  height: 34px;
  border-radius: 12px;
  box-shadow: none;
}

.filters-popover-footer {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--line);
}

.filters-nearest-btn {
  flex: 1;
  min-width: 170px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px 12px;
  font-size: 12.5px;
}

.search-cat-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
  flex-shrink: 0;
}

.search-cat-row .hud-pill {
  height: 28px;
  font-size: 11.5px;
  box-shadow: none;
}

.hud-pill svg {
  flex-shrink: 0;
}

.hud-pill[aria-pressed="true"],
.hud-pill.is-active {
  background: var(--selected-surface);
  color: var(--selected-text);
  border-color: var(--selected-text);
  font-weight: 600;
}

.hud-pill.is-warning {
  background: #fff4e5;
  color: #9a4a06;
  border-color: #d97706;
}

:root[data-theme="telegram"] .hud-pill.is-warning,
:root[data-theme="newyear"] .hud-pill.is-warning {
  background: #3d2e1b;
  color: #f6b969;
  border-color: #d97706;
}

/* Picking Mode Banner */
.picking-banner {
  position: absolute;
  top: calc(14px + env(safe-area-inset-top));
  left: 50%;
  transform: translateX(-50%);
  z-index: 20;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 14px;
  border-radius: 22px;
  background: var(--blue);
  color: var(--on-accent);
  font-size: 13px;
  font-weight: 500;
  box-shadow: 0 6px 20px var(--modal-shadow);
  max-width: calc(100% - 24px);
}

.picking-banner button {
  padding: 5px 11px;
  border-radius: 12px;
  border: 0;
  background: rgba(255, 255, 255, 0.24);
  color: #fff;
  font-size: 12px;
  font-weight: 600;
}

/* ==================== RIGHT FLOATING MAP CONTROLS ==================== */
.map-right-stack {
  position: absolute;
  right: 14px;
  top: 50%;
  transform: translateY(-50%);
  z-index: 9;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

@media (min-width: 1100px) {
  .map-right-stack {
    right: 20px;
  }
}

.floor-card {
  width: 44px;
  padding: 4px;
  border-radius: 14px;
  background: var(--surface);
  border: 1px solid var(--control-border);
  box-shadow: 0 4px 16px var(--nav-shadow);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
}

.floor-card-head {
  width: 36px;
  height: 28px;
  display: grid;
  place-items: center;
  color: var(--muted);
}

.floor-sep {
  width: 24px;
  height: 1px;
  background: var(--line);
  margin: 1px 0;
}

.floor-list {
  display: flex;
  flex-direction: column;
  gap: 3px;
  width: 100%;
  align-items: center;
}

.floor-btn {
  position: relative;
  width: 36px;
  height: 34px;
  padding: 0;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--text);
  font-size: 13px;
  font-weight: 500;
  display: grid;
  place-items: center;
}

.floor-btn:hover {
  background: var(--blue-soft);
}

.floor-btn.is-active {
  background: var(--nav-active-floor-bg);
  color: var(--nav-active-floor-text);
  font-weight: 700;
}

.floor-btn.has-route::after {
  content: "";
  position: absolute;
  top: 4px;
  right: 4px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--blue);
}

.floor-btn.is-active.has-route::after {
  background: #8be0ff;
}

.zoom-card {
  width: 44px;
  padding: 3px;
  border-radius: 14px;
  background: var(--surface);
  border: 1px solid var(--control-border);
  box-shadow: 0 4px 16px var(--nav-shadow);
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.zoom-card button {
  width: 36px;
  height: 36px;
  padding: 0;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--text);
  font-size: 20px;
  font-weight: 400;
  display: grid;
  place-items: center;
}

.circle-ctrl-btn {
  width: 44px;
  height: 44px;
  padding: 0;
  border-radius: 50%;
  background: var(--surface);
  border: 1px solid var(--control-border);
  box-shadow: 0 4px 16px var(--nav-shadow);
  color: var(--selected-text);
  display: grid;
  place-items: center;
  font-size: 12px;
  font-weight: 700;
}

.compass-wrap {
  position: relative;
  width: 44px;
  height: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.compass-ring {
  position: absolute;
  inset: -7px;
  width: 58px;
  height: 58px;
  pointer-events: none;
  transform-origin: 50% 50%;
  transition: transform 0.08s linear;
  z-index: 2;
}

/* ==================== ROUTE SHEET & ENLARGED POI CARD SHEET ==================== */
.route-sheet {
  position: absolute;
  left: 0;
  right: 0;
  margin: 0 auto;
  bottom: calc(92px + env(safe-area-inset-bottom));
  width: min(700px, calc(100% - 20px));
  z-index: 11;
  background: var(--surface);
  border: 1px solid var(--control-border);
  border-radius: 18px;
  box-shadow: 0 8px 28px var(--modal-shadow);
  padding: 12px 14px;
  animation: panel-enter 0.2s ease both;
}

@media (min-width: 1100px) {
  .route-sheet {
    bottom: 20px;
  }
}

.route-sheet-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.route-summary {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
}

.route-time-badge {
  padding: 5px 10px;
  border-radius: 10px;
  background: var(--blue);
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
}

.route-meta {
  min-width: 0;
  font-size: 12px;
  color: var(--muted);
}

.route-meta strong {
  display: block;
  color: var(--text);
  font-size: 13.5px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.route-head-actions {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-shrink: 0;
}

.icon-mini-btn {
  width: 32px;
  height: 32px;
  padding: 0;
  border-radius: 50%;
  display: grid;
  place-items: center;
  border: 1px solid var(--control-border);
  background: var(--day-surface);
  color: var(--action-text);
}

.route-steps-list {
  margin-top: 10px;
  max-height: 190px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.route-sheet.is-collapsed .route-steps-list {
  display: none;
}

.route-step-item {
  flex-shrink: 0;
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--day-surface);
  border: 1px solid transparent;
  text-align: left;
  width: 100%;
  height: auto;
  overflow: visible;
  color: var(--text);
}

.route-step-item.is-current {
  border-color: var(--selected-text);
  background: var(--selected-surface);
}

.route-step-num {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: var(--blue);
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  display: grid;
  place-items: center;
  flex-shrink: 0;
  margin-top: 1px;
}

.route-step-body {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  line-height: 1.4;
  white-space: normal;
  word-break: break-word;
}

.route-step-sub {
  display: block;
  margin-top: 3px;
  font-size: 11.5px;
  line-height: 1.3;
  color: var(--muted);
}

.route-error-box {
  margin-top: 8px;
  padding: 10px 12px;
  border-radius: 12px;
  background: #fef2f2;
  color: #991b1b;
  font-size: 12.5px;
  line-height: 1.4;
}

:root[data-theme="telegram"] .route-error-box,
:root[data-theme="newyear"] .route-error-box {
  background: #3d1c22;
  color: #fca5a5;
}

/* Compact Non-Cropping Object Card Sheet + Lightbox */
.poi-card-sheet {
  position: absolute;
  left: 0;
  right: 0;
  margin: 0 auto;
  bottom: calc(84px + env(safe-area-inset-bottom));
  width: min(496px, calc(100% - 16px));
  max-height: 46vh;
  overflow-y: auto;
  overscroll-behavior: contain;
  z-index: 12;
  background: var(--surface);
  border: 1px solid var(--control-border);
  border-radius: 18px;
  box-shadow: 0 12px 32px var(--modal-shadow);
  padding: 12px 13px;
  animation: panel-enter 0.2s ease both;
}

@media (min-width: 1100px) {
  .poi-card-sheet {
    bottom: 18px;
    max-height: 44vh;
  }
}

.poi-card-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.poi-card-title {
  margin: 0;
  font-size: 15.5px;
  font-weight: 600;
  line-height: 1.25;
}

.poi-card-subtitle {
  margin: 2px 0 0;
  font-size: 11.5px;
  color: var(--muted);
}

.poi-card-grid {
  display: grid;
  grid-template-columns: 164px minmax(0, 1fr);
  gap: 12px;
  margin-top: 8px;
  align-items: start;
}

.door-preview-box {
  position: relative;
  width: 164px;
  height: auto;
  aspect-ratio: 4 / 3;
  border-radius: 12px;
  background: #1a2335;
  border: 1px solid var(--line);
  overflow: hidden;
  display: grid;
  place-items: center;
  cursor: zoom-in;
  box-shadow: 0 4px 12px rgba(10, 24, 52, 0.16);
}

.door-preview-box img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
}

@media (max-width: 560px) {
  .poi-card-title {
    font-size: 14.5px;
  }
  .poi-card-grid {
    grid-template-columns: 124px minmax(0, 1fr);
    gap: 10px;
    align-items: start;
  }
  .door-preview-box {
    width: 124px;
    height: auto;
    aspect-ratio: 4 / 3;
  }
}

.door-plaque-tag {
  position: absolute;
  bottom: 5px;
  right: 5px;
  padding: 2px 6px;
  border-radius: 6px;
  background: var(--blue);
  color: #fff;
  font-size: 10.5px;
  font-weight: 700;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.28);
}

.poi-meta-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  line-height: 1.35;
  color: var(--text);
}

.poi-meta-list span {
  color: var(--muted);
}

.poi-card-actions {
  display: grid;
  grid-template-columns: 1fr 1fr auto;
  gap: 6px;
  margin-top: 9px;
}

.poi-card-actions .btn-primary,
.poi-card-actions .btn-secondary {
  padding: 8px 10px;
  font-size: 12.5px;
}

.poi-schedule-box {
  margin-top: 8px;
  padding: 6px 8px;
  border-radius: 10px;
  background: var(--day-surface);
  border: 1px solid var(--line);
  font-size: 11.5px;
  max-height: 76px;
  overflow-y: auto;
}

.poi-lightbox-backdrop {
  position: fixed;
  inset: 0;
  z-index: 50;
  background: var(--modal-overlay);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}

.poi-lightbox-panel {
  position: relative;
  width: min(92vw, 680px);
  background: #151d30;
  border: 1px solid var(--control-border);
  border-radius: 18px;
  padding: 10px;
  box-shadow: 0 20px 54px rgba(4, 10, 24, 0.56);
  animation: panel-enter 0.18s ease both;
}

.poi-lightbox-panel img {
  width: 100%;
  max-height: 76vh;
  aspect-ratio: 4 / 3;
  object-fit: contain;
  display: block;
  border-radius: 12px;
  background: #151d30;
}

.poi-lightbox-caption {
  margin-top: 8px;
  padding: 0 4px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
  font-weight: 600;
  color: #eef3fb;
}

.poi-schedule-head {
  font-weight: 600;
  color: var(--selected-text);
  margin-bottom: 4px;
}

.poi-schedule-item {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  padding: 3px 0;
  border-top: 1px solid var(--line);
}

.poi-schedule-item:first-of-type {
  border-top: 0;
}

.btn-primary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  background: var(--blue);
  color: var(--on-accent);
  border: 0;
  font-weight: 600;
  padding: 10px 14px;
}

.btn-secondary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  background: var(--selected-surface);
  color: var(--selected-text);
  border: 1px solid var(--control-border);
  font-weight: 600;
  padding: 10px 12px;
}

.side-nav-quick {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.side-nav-corpus-card {
  padding: 12px 14px;
  border-radius: 16px;
  background: var(--surface);
  border: 1px solid var(--control-border);
}

.side-nav-corpus-card strong {
  display: block;
  font-size: 14.5px;
  color: var(--heading-text);
}

.side-nav-corpus-card span {
  display: block;
  margin-top: 3px;
  font-size: 12px;
  color: var(--muted);
}

.side-nav-quick-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 7px;
}

.side-nav-quick-grid button {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 9px 10px;
  border-radius: 14px;
  border: 1px solid var(--control-border);
  background: var(--surface);
  color: var(--control-text);
  font-size: 12px;
  font-weight: 500;
  text-align: left;
  line-height: 1.25;
}

.side-nav-quick-grid button svg {
  flex-shrink: 0;
  color: var(--selected-text);
}

/* ==================== SETTINGS & VOGY PANEL (Desktop Sidebar + Mobile Tab) ==================== */
.settings-vogy-panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.settings-block {
  border: 0;
  margin: 0;
  padding: 0;
  min-width: 0;
}

.settings-block legend {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--muted);
  margin: 0 0 8px;
  padding: 0;
}

.theme-toggle-group {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 5px;
  background: var(--surface);
  border: 1px solid var(--control-border);
  padding: 4px;
  border-radius: 14px;
}

.theme-toggle-group.theme-toggle-2 {
  grid-template-columns: repeat(2, 1fr);
}

.theme-toggle-group button {
  border: 0;
  padding: 9px 6px;
  border-radius: 10px;
  font-size: 12.5px;
  font-weight: 600;
  background: transparent;
  color: var(--text);
}

.theme-toggle-group button[aria-pressed="true"] {
  background: var(--selected-surface);
  color: var(--selected-text);
  box-shadow: inset 0 0 0 1px var(--selected-text);
}

/* Exact Vogy Settings Wallpaper Rows (56px thumbnail + title + checkmark) */
.bg-choices-list {
  display: grid;
  gap: 6px;
}

.bg-choice-btn {
  display: grid;
  grid-template-columns: 54px minmax(0, 1fr) 20px;
  gap: 11px;
  align-items: center;
  width: 100%;
  min-height: 58px;
  padding: 6px 8px;
  border-radius: 14px;
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--text);
  font-size: 13.5px;
  font-weight: 500;
  text-align: left;
}

.bg-choice-btn[aria-pressed="true"] {
  background: var(--selected-surface);
  border-color: var(--selected-text);
  color: var(--selected-text);
  font-weight: 700;
}

.bg-sample {
  position: relative;
  overflow: hidden;
  width: 54px;
  height: 44px;
  border-radius: 9px;
  background-color: var(--page);
  border: 1px solid var(--control-border);
}

.bg-sample-img {
  position: absolute;
  inset: 0;
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
}

.bg-sample-img.is-tile {
  background-size: 88px 88px;
  background-repeat: repeat;
}

:root[data-theme="blue"] .bg-sample-img.is-dark-tile {
  filter: invert(1) hue-rotate(180deg) saturate(0.75) brightness(0.9);
  opacity: 0.45;
  mix-blend-mode: multiply;
}

.bg-choice-check {
  display: grid;
  place-items: center;
  color: var(--selected-text);
}

.settings-subhead {
  margin: 0 0 9px;
  font-size: 14.5px;
  font-weight: 600;
  color: var(--heading-text);
}

.legend-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(155px, 1fr));
  gap: 6px;
}

.desktop-sidebar .legend-grid {
  grid-template-columns: 1fr;
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 9px;
  border-radius: 10px;
  background: var(--surface);
  border: 1px solid var(--line);
  font-size: 12px;
}

.legend-swatch {
  width: 16px;
  height: 16px;
  border-radius: 5px;
  border: 1px solid var(--nav-wall);
  flex-shrink: 0;
}

/* ==================== MOBILE BOTTOM CAPSULE NAV (< 1100px, exact 4-tab Vogy Mobile) ==================== */
.bottom-nav {
  --tab-count: 4;
  position: fixed;
  bottom: calc(clamp(14px, 3vh, 26px) + env(safe-area-inset-bottom));
  left: 50%;
  transform: translateX(-50%);
  width: min(680px, calc(100% - 28px));
  display: flex;
  gap: 4px;
  padding: 5px;
  background: var(--control-surface);
  border: 1px solid var(--control-border);
  border-radius: 38px;
  box-shadow: 0 5px 20px var(--nav-shadow);
  z-index: 15;
}

.bottom-nav::before {
  content: "";
  position: absolute;
  top: 5px;
  bottom: 5px;
  left: 5px;
  width: calc((100% - 10px - (var(--tab-count, 4) - 1) * 4px) / var(--tab-count, 4));
  border-radius: 30px;
  background: var(--selected-surface);
  transform: translateX(calc(var(--active-tab, 2) * (100% + 4px)));
  transition: transform 0.26s cubic-bezier(0.2, 0.8, 0.2, 1);
  pointer-events: none;
}

.bottom-nav.is-teacher-visit::before {
  display: none;
}

.bottom-nav button {
  position: relative;
  z-index: 1;
  flex: 1;
  min-width: 0;
  min-height: 48px;
  padding: 4px 2px;
  border: 0;
  border-radius: 30px;
  background: transparent;
  color: var(--control-text);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  font-size: 11px;
  font-weight: 500;
}

.bottom-nav button[aria-pressed="true"] {
  color: var(--selected-text);
  font-weight: 700;
}

.bottom-nav button svg {
  width: 21px;
  height: 21px;
}

.bottom-nav .visit-back-btn {
  flex-direction: row;
  gap: 8px;
  font-size: 14px;
  font-weight: 600;
  color: var(--selected-text);
}

/* ==================== SCROLLABLE SCREENS ==================== */
.scroll-screen {
  background: transparent;
  overflow-y: auto;
  padding: calc(16px + env(safe-area-inset-top)) 12px calc(110px + env(safe-area-inset-bottom));
}

@media (min-width: 1100px) {
  .scroll-screen {
    padding: 20px 24px 36px;
  }
}

.screen-container {
  max-width: 820px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.vogy-card {
  background: var(--day-surface);
  border-radius: 16px;
  padding: 16px;
  border: 1px solid var(--control-border);
}

.vogy-card-white {
  background: var(--surface);
  border-radius: 14px;
  padding: 14px;
  border: 1px solid var(--line);
}

.section-title {
  margin: 0 0 6px;
  font-size: 20px;
  font-weight: 600;
  color: var(--heading-text);
}

.section-sub {
  margin: 0;
  font-size: 13px;
  color: var(--muted);
  line-height: 1.45;
}

.schedule-status-text {
  display: inline-flex;
  align-items: center;
  gap: 7px;
}

.schedule-status-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--accent-green);
  flex-shrink: 0;
}

.schedule-status-dot.is-loading {
  background: var(--accent-orange);
}

.schedule-status-dot.is-offline {
  background: var(--muted);
}

/* ==================== MODALS & SEARCHABLE PICKERS ==================== */
.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 45;
  background: var(--modal-overlay);
  -webkit-backdrop-filter: blur(4px);
  backdrop-filter: blur(4px);
  display: grid;
  place-items: center;
  padding: 16px;
}

.modal-panel {
  width: min(460px, 100%);
  max-height: min(82dvh, 660px);
  display: flex;
  flex-direction: column;
  padding: 18px;
  border: 1px solid var(--control-border);
  border-radius: 24px;
  background: var(--surface);
  box-shadow: 0 18px 60px var(--modal-shadow);
  animation: panel-enter 0.2s cubic-bezier(0.2, 0.8, 0.2, 1) both;
}

.modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
  flex-shrink: 0;
}

.modal-head h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
}

.modal-close {
  width: 30px;
  height: 30px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: var(--control-surface);
  color: var(--muted);
  display: grid;
  place-items: center;
}

.modal-search-wrap {
  position: relative;
  flex-shrink: 0;
}

.modal-search-input {
  width: 100%;
  padding: 11px 38px 11px 14px;
  border-radius: 14px;
  border: 1px solid var(--line);
  background: var(--day-surface);
  color: var(--text);
  font-size: 15px;
}

.input-clear-btn {
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  width: 26px;
  height: 26px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--surface);
  color: var(--muted);
}

.input-clear-btn:active {
  transform: translateY(-50%) scale(0.94);
}

.modal-quick-actions {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 9px;
  flex-shrink: 0;
}

.modal-options-list {
  margin-top: 10px;
  overflow-y: auto;
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.option-row {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  min-height: 50px;
  padding: 10px 13px;
  border: 1px solid transparent;
  border-radius: 13px;
  background: var(--day-surface);
  color: var(--text);
  text-align: left;
}

.option-row:hover,
.option-row[aria-selected="true"] {
  background: var(--selected-surface);
  border-color: var(--selected-text);
  color: var(--selected-text);
}

.option-row-main {
  min-width: 0;
  flex: 1;
}

.option-row-title {
  font-size: 14.5px;
  font-weight: 600;
  line-height: 1.35;
  color: inherit;
  white-space: normal;
}

.option-row-sub {
  font-size: 12px;
  line-height: 1.35;
  color: var(--muted);
  margin-top: 2px;
  white-space: normal;
}

.option-badge {
  flex-shrink: 0;
  padding: 4px 9px;
  border-radius: 10px;
  background: var(--room-surface);
  color: var(--room-text);
  font-size: 11.5px;
  font-weight: 600;
  white-space: nowrap;
}

.closures-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.closure-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--day-surface);
  font-size: 13px;
}

/* ==================== BLUEPRINT STUDIO ==================== */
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

/* ==================== DEVICE-ADAPTIVE VOGY INTERACTIVE TOUR ==================== */
.tour-layer {
  position: fixed;
  inset: 0;
  z-index: 70;
  pointer-events: none;
}

.tour-backdrop-click {
  position: fixed;
  inset: 0;
  background: rgba(9, 20, 42, 0.56);
  pointer-events: auto;
  transition: opacity 0.25s ease;
}

.tour-layer.has-target .tour-backdrop-click {
  background: transparent;
}

.tour-spotlight {
  position: fixed;
  border-radius: 18px;
  box-shadow: 0 0 0 9999px rgba(9, 20, 42, 0.58);
  transition: left 0.36s cubic-bezier(0.22, 1, 0.36, 1), top 0.36s cubic-bezier(0.22, 1, 0.36, 1), width 0.36s cubic-bezier(0.22, 1, 0.36, 1), height 0.36s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.25s ease;
  pointer-events: none;
}

.tour-spotlight::after {
  content: "";
  position: absolute;
  inset: -4px;
  border-radius: 21px;
  border: 2.5px solid var(--blue);
  animation: tour-ring-pulse 1.5s ease-in-out infinite;
}

@keyframes tour-ring-pulse {
  0%, 100% {
    transform: scale(1);
    opacity: 0.95;
  }
  50% {
    transform: scale(1.04);
    opacity: 0.45;
  }
}

.tour-pointer {
  position: fixed;
  width: 28px;
  height: 28px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: var(--blue);
  color: #fff;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.28);
  pointer-events: none;
  animation: tour-pointer-bob 0.85s ease-in-out infinite;
  transition: left 0.36s cubic-bezier(0.22, 1, 0.36, 1), top 0.36s cubic-bezier(0.22, 1, 0.36, 1);
}

@keyframes tour-pointer-bob {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-6px); }
}

.tour-stage {
  position: fixed;
  left: 50%;
  bottom: calc(20px + env(safe-area-inset-bottom));
  transform: translateX(-50%);
  width: min(760px, calc(100vw - 24px));
  max-height: calc(100dvh - 80px);
  display: flex;
  align-items: flex-end;
  pointer-events: none;
  z-index: 75;
  transition: left 0.28s ease, bottom 0.28s cubic-bezier(0.22, 1, 0.36, 1), width 0.28s ease;
}

.tour-stage.is-above-nav {
  bottom: calc(96px + env(safe-area-inset-bottom));
}

.tour-stage.is-clear-right {
  width: min(680px, calc(100vw - 110px));
  left: calc(50% - 36px);
}

.tour-stage.is-clear-sidebar {
  width: min(720px, calc(100vw - var(--sidebar-width) - 44px));
  left: calc(var(--sidebar-width) + (100vw - var(--sidebar-width)) / 2);
}

.tour-mascot-wrap {
  position: relative;
  z-index: 3;
  width: 204px;
  height: 224px;
  margin-right: -34px;
  margin-bottom: -4px;
  flex-shrink: 0;
  pointer-events: auto;
  filter: drop-shadow(0 12px 24px rgba(8, 22, 52, 0.36));
}

.tour-mascot-canvas {
  width: 100%;
  height: 100%;
  display: block;
  cursor: pointer;
  user-select: none;
  -webkit-user-select: none;
}

.tour-dialog-box {
  position: relative;
  z-index: 2;
  flex: 1;
  min-width: 0;
  background: var(--surface);
  color: var(--text);
  border: 1.5px solid var(--control-border);
  border-radius: 22px;
  padding: 16px 20px 16px 46px;
  box-shadow: 0 22px 58px var(--modal-shadow);
  pointer-events: auto;
}

.tour-dialog-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}

.tour-speaker-group {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.tour-speaker-tag {
  display: inline-flex;
  align-items: center;
  padding: 4px 12px;
  border-radius: 999px;
  background: var(--blue);
  color: var(--on-accent);
  font-size: 12px;
  font-weight: 700;
}

.tour-device-tag {
  font-size: 11px;
  font-weight: 600;
  color: var(--selected-text);
  background: var(--selected-surface);
  padding: 3px 9px;
  border-radius: 999px;
  white-space: nowrap;
}

.tour-head-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.tour-step-badge {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--muted);
  background: var(--day-surface);
  border: 1px solid var(--control-border);
  border-radius: 12px;
  padding: 4px 9px;
  white-space: nowrap;
}

.tour-sound-btn {
  width: 30px;
  height: 30px;
  padding: 0;
  border-radius: 50%;
  border: 1px solid var(--control-border);
  background: var(--day-surface);
  color: var(--action-text);
  display: grid;
  place-items: center;
}

.tour-dialog-title {
  display: block;
  font-size: 17px;
  font-weight: 700;
  color: var(--selected-text);
  margin-bottom: 5px;
}

.tour-dialog-text {
  margin: 0;
  font-size: 14.5px;
  line-height: 1.48;
  color: var(--text);
  min-height: 44px;
}

.tour-hint-badge {
  margin-top: 8px;
  font-size: 12px;
  font-weight: 600;
  color: var(--selected-text);
}

.tour-dialog-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid var(--line);
}

.vogy-dots {
  display: flex;
  justify-content: center;
  gap: 6px;
  margin: 0;
}

.vogy-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--control-border);
  transition: width 0.2s, background-color 0.2s;
}

.vogy-dot.is-active {
  width: 22px;
  border-radius: 6px;
  background: var(--blue);
}

.vogy-actions-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.tour-caret {
  display: inline-block;
  width: 6px;
  height: 13px;
  margin-left: 2px;
  vertical-align: -1px;
  background: var(--selected-text);
  animation: tour-caret-blink 0.6s steps(1) infinite;
}

@keyframes tour-caret-blink {
  0%, 49% { opacity: 1; }
  50%, 100% { opacity: 0; }
}

@media (max-width: 640px) {
  .tour-stage {
    bottom: calc(12px + env(safe-area-inset-bottom));
    width: calc(100vw - 16px);
  }
  .tour-stage.is-above-nav {
    bottom: calc(90px + env(safe-area-inset-bottom));
  }
  .tour-stage.is-clear-right,
  .tour-stage.is-clear-sidebar {
    width: calc(100vw - 16px);
    left: 50%;
  }
  .tour-mascot-wrap {
    width: 110px;
    height: 122px;
    margin-right: -18px;
    margin-bottom: 4px;
  }
  .tour-dialog-box {
    padding: 12px 13px 12px 24px;
    border-radius: 18px;
  }
  .tour-dialog-head { gap: 5px; }
  .tour-speaker-tag { padding-inline: 8px; }
  .tour-device-tag, .tour-step-badge { padding-inline: 6px; }
  .tour-dialog-title {
    font-size: 15px;
  }
  .tour-dialog-text {
    font-size: 13.5px;
    min-height: 40px;
  }
  .tour-dialog-foot .vogy-dots {
    display: none;
  }
  .tour-dialog-foot .btn-primary,
  .tour-dialog-foot .btn-secondary {
    padding: 8px 12px;
    font-size: 13px;
  }
}

@media (max-width: 386px) {
  .tour-device-tag { display: none; }
  .tour-dialog-foot { gap: 5px; flex-wrap: wrap; }
}

/* Toast */
.vogy-toast {
  position: fixed;
  left: 0;
  right: 0;
  margin: 0 auto;
  top: calc(106px + env(safe-area-inset-top));
  width: min(440px, calc(100% - 24px));
  z-index: 35;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  border-radius: 16px;
  background: var(--surface);
  border: 1px solid var(--selected-text);
  box-shadow: 0 8px 24px var(--modal-shadow);
  animation: panel-enter 0.2s ease both;
}

@media (min-width: 1100px) {
  .vogy-toast {
    left: var(--sidebar-width);
  }
}

.vogy-toast img {
  width: 44px;
  height: 44px;
  object-fit: contain;
  flex-shrink: 0;
}

.vogy-toast-text {
  flex: 1;
  font-size: 12.5px;
  line-height: 1.38;
}

/* ==================== AMBIENT PETTABLE VOGY COMPANION (Soft Fog Sanctuary) ==================== */
.main-workspace {
  --vogy-cx: 52px;
  --vogy-base: calc(122px + clamp(20px,4.5vh,38px) + env(safe-area-inset-bottom));
  --vogy-cy: max(var(--vogy-base), calc(var(--vogy-sheet, 0px) + 53px));
  --vogy-fog-clear: 40px;
  --vogy-fog-mid: 70px;
  --vogy-fog-outer: 118px;
}

@media (min-width: 1100px) {
  .main-workspace {
    --vogy-cx: 70px;
    --vogy-cy: max(74px, calc(var(--vogy-sheet, 0px) + 68px));
    --vogy-fog-clear: 56px;
    --vogy-fog-mid: 94px;
    --vogy-fog-outer: 152px;
  }
}

.main-workspace.has-vogy-companion #campusCanvas {
  -webkit-mask-image: radial-gradient(
    circle at var(--vogy-cx) calc(100% - var(--vogy-cy)),
    transparent 0px,
    transparent var(--vogy-fog-clear),
    rgba(0, 0, 0, 0.24) var(--vogy-fog-mid),
    rgba(0, 0, 0, 0.82) calc(var(--vogy-fog-outer) - 18px),
    #000 var(--vogy-fog-outer)
  );
  mask-image: radial-gradient(
    circle at var(--vogy-cx) calc(100% - var(--vogy-cy)),
    transparent 0px,
    transparent var(--vogy-fog-clear),
    rgba(0, 0, 0, 0.24) var(--vogy-fog-mid),
    rgba(0, 0, 0, 0.82) calc(var(--vogy-fog-outer) - 18px),
    #000 var(--vogy-fog-outer)
  );
}

.vogy-companion-dock {
  position: absolute;
  left: calc(var(--vogy-cx) - 76px);
  bottom: calc(var(--vogy-cy) - 76px);
  width: 152px;
  height: 152px;
  z-index: 9;
  pointer-events: none;
  display: grid;
  place-items: center;
  transition: bottom 0.2s ease-out, opacity 0.18s ease, transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
}

@media (min-width: 1100px) {
  .vogy-companion-dock {
    left: calc(var(--vogy-cx) - 96px);
    bottom: calc(var(--vogy-cy) - 96px);
    width: 192px;
    height: 192px;
  }
}

.vogy-companion-dock.is-hidden {
  opacity: 0;
  transform: translateY(16px);
  pointer-events: none;
}

.vogy-companion-dock:is(.is-hidden, [data-picking]) .vogy-companion-canvas {
  pointer-events: none;
}

.vogy-companion-mist-blur {
  position: absolute;
  inset: 0;
  pointer-events: none;
  -webkit-backdrop-filter: blur(8px);
  backdrop-filter: blur(8px);
  -webkit-mask-image: radial-gradient(circle at 50% 52%, #000 0%, rgba(0, 0, 0, 0.85) 34%, rgba(0, 0, 0, 0.35) 58%, transparent 82%);
  mask-image: radial-gradient(circle at 50% 52%, #000 0%, rgba(0, 0, 0, 0.85) 34%, rgba(0, 0, 0, 0.35) 58%, transparent 82%);
}

.vogy-companion-mist-halo {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(circle at 50% 54%, rgba(var(--vogy-mist-map-rgb), 0.78) 0%, rgba(var(--vogy-mist-map-rgb), 0.42) 44%, rgba(var(--vogy-mist-map-rgb), 0) 76%);
}

.vogy-companion-canvas {
  position: relative;
  z-index: 2;
  width: 88px;
  height: 97px;
  display: block;
  pointer-events: auto;
  touch-action: none;
  cursor: grab;
  user-select: none;
  -webkit-user-select: none;
  filter: drop-shadow(0 8px 16px rgba(10, 24, 54, 0.24));
}

@media (min-width: 1100px) {
  .vogy-companion-canvas {
    width: 114px;
    height: 125px;
  }
}

.poi-schedule-box { max-height: 22dvh; overflow-y: auto; }
.poi-schedule-item span:first-of-type { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.poi-schedule-item span:last-child { color:var(--muted); flex-shrink:0; }

/* Use Vogy's actual bottom bar height and spacing. */
@media(max-width:1099px){
  .map-view { --bar-gap:calc(76px + clamp(20px,4.5vh,38px) + env(safe-area-inset-bottom)); }
  .route-sheet,.poi-card-sheet {bottom:var(--bar-gap)}
  .route-steps-list{max-height:min(190px,20dvh)}
  .map-view:has(.route-sheet:not([hidden]),.poi-card-sheet:not([hidden])) .map-right-stack{
    top:calc(106px + env(safe-area-inset-top));transform:none;max-height:calc(100dvh - var(--bar-gap) - 125px - var(--sheet-height, 0px));
    overflow:auto;scrollbar-width:none;border-radius:14px;overscroll-behavior:contain;
  }
  .map-right-stack > * {flex-shrink:0}
  .map-view:has(.route-sheet:not([hidden]),.poi-card-sheet:not([hidden])) .floor-card-head,
  .map-view:has(.route-sheet:not([hidden]),.poi-card-sheet:not([hidden])) .floor-sep{display:none}
  .map-view:has(.route-sheet:not([hidden]),.poi-card-sheet:not([hidden])) .floor-btn{height:29px}
  .map-view:has(.route-sheet:not([hidden]),.poi-card-sheet:not([hidden])) .map-right-stack {gap:6px}
  .map-view:has(.poi-card-sheet:not([hidden])) .poi-card-sheet{max-height:40dvh}
}

@media(max-width:1099px){
  .map-view:has(.poi-card-sheet:not([hidden])) .map-right-stack{
    gap:4px;
  }
  .map-view:has(.poi-card-sheet:not([hidden])) .floor-btn{height:25px}
  .map-view:has(.poi-card-sheet:not([hidden])) .zoom-card button{height:28px}
  .map-view:has(.poi-card-sheet:not([hidden])) .map-right-stack :is(.circle-ctrl-btn,.compass-wrap){width:36px;height:36px}
  .map-view:has(.poi-card-sheet:not([hidden])) .compass-ring{width:44px;height:44px;inset:-4px}
}
`,Nn=[{id:"all",label:"Все",icon:"map"},{id:"room",label:"Кабинеты",icon:"room"},{id:"restroom_f",label:"Туалет Ж",icon:"wcFemale"},{id:"restroom_m",label:"Туалет М",icon:"wcMale"},{id:"stairs",label:"Лестницы",icon:"stairs"},{id:"cloakroom",label:"Гардероб",icon:"cloakroom"},{id:"dining",label:"Столовая",icon:"dining"},{id:"passage",label:"Переходы",icon:"passage"},{id:"entrance",label:"Входы",icon:"entrance"},{id:"security",label:"Охрана",icon:"security"}];function n(m,s,a,g,l,i,h,x,t,r={}){const p=r.doorSide||(h<110?"bottom":"top");let o=i+x/2,e=p==="bottom"?h+t:h;return p==="left"&&(o=i,e=h+t/2),p==="right"&&(o=i+x,e=h+t/2),r.door&&(o=r.door.x,e=r.door.y),{id:s||`b2-f${m}-${a}`,buildingId:"1",floor:m,code:a,name:g,category:l,x:i,y:h,w:x,h:t,door:{x:o,y:e},extraDoors:r.extraDoors||[],shortLabel:r.shortLabel||"",shaftId:r.shaftId||null,stairLayout:r.stairLayout||null,openFloor:!!r.openFloor,openEdges:r.openEdges||[],noWalls:!!r.noWalls,glassBooth:!!r.glassBooth,atmKiosk:!!r.atmKiosk,turnstileCount:r.turnstileCount||0,clipCorner:r.clipCorner||null,exterior:!!r.exterior,photo:r.photo||"",landmark:r.landmark||"",doorColor:r.doorColor||"#229eed",aliases:r.aliases||[]}}const P={number:0,label:"П",title:"Подвал",width:1250,height:270,basementWells:!0,buildingShell:{x:24,y:52,w:1204,h:150},corridors:[{id:"c2-0-main",x:24,y:112,w:890,h:28}],zones:[{x:916,y:52,w:312,h:150,type:"unexcavated",label:"Неэксплуатируемая часть"}],rooms:[n(0,"b2-f0-p01","П-01","Помещение П-01 (1)","room",24,52,114,55),n(0,"b2-f0-p02","П-02","Помещение П-02 (2)","room",140,52,28,55),n(0,"b2-f0-p03","П-03","Помещение П-03 (2а)","room",170,52,86,55),n(0,"b2-f0-p04","П-04","Помещение П-04 (3)","room",258,52,82,55),n(0,"b2-f0-p05","П-05","Помещение П-05 (3а/3б)","room",342,52,30,55),n(0,"b2-f0-ol","ОЛ","Основная лестница (ОЛ)","stairs",374,52,116,55,{shaftId:"ol",stairLayout:"ol-upper",doorSide:"bottom",door:{x:392,y:107},landmark:"Основная лестница, спуск с 1 этажа",aliases:["ол","основная лестница"]}),n(0,"b2-f0-p06","П-06","Помещение П-06 (7)","room",492,52,32,55),n(0,"b2-f0-p07","П-07","Помещение П-07 (8)","room",526,52,146,55),n(0,"b2-f0-p08","П-08","Помещение П-08 (9)","room",674,52,32,55),n(0,"b2-f0-p09","П-09","Помещение П-09 (9а)","room",708,52,24,55),n(0,"b2-f0-p10","П-10","Помещение П-10 (10/11)","room",734,52,26,55),n(0,"b2-f0-p11","П-11","Помещение П-11 (12)","room",762,52,50,55),n(0,"b2-f0-vl","ВЛ","Вторая лестница (ВЛ)","stairs",814,52,34,55,{shaftId:"vl",stairLayout:"vl",landmark:"Вторая лестница в восточном крыле",aliases:["вл","вторая лестница"]}),n(0,"b2-f0-p12","П-12","Помещение П-12 (15)","room",850,52,64,55),n(0,"b2-f0-p13","П-13","Помещение П-13 (28а)","room",24,144,26,58),n(0,"b2-f0-p14","П-14","Помещение П-14 (28)","room",52,144,86,58),n(0,"b2-f0-p15","П-15","Помещение П-15 (27а)","room",140,144,114,58),n(0,"b2-f0-p16","П-16","Помещение П-16 (18)","room",256,144,30,58),n(0,"b2-f0-p17","П-17","Помещение П-17 (18а)","room",288,144,72,58),n(0,"b2-f0-p18","П-18","Помещение П-18 (27)","room",362,144,42,58),n(0,"b2-f0-p19","П-19","Помещение П-19 (26)","room",406,144,32,58),n(0,"b2-f0-p20","П-20","Помещение П-20 (25)","room",440,144,54,58),n(0,"b2-f0-p21","П-21","Помещение П-21 (24)","room",496,144,56,58),n(0,"b2-f0-p22","П-22","Помещение П-22 (23)","room",554,144,56,58),n(0,"b2-f0-p23","П-23","Помещение П-23 (22)","room",612,144,52,58),n(0,"b2-f0-p24","П-24","Помещение П-24 (17)","room",666,144,60,58),n(0,"b2-f0-p25","П-25","Помещение П-25 (21а)","room",728,144,66,58),n(0,"b2-f0-p26","П-26","Помещение П-26 (21)","room",796,144,52,58),n(0,"b2-f0-p27","П-27","Помещение П-27 (20)","room",850,144,64,58)]},R={number:1,label:"1",title:"1 этаж",width:1250,height:270,buildingShell:{x:24,y:52,w:1204,h:150},corridors:[{id:"c2-1-vestibule",x:140,y:88,w:236,h:54},{id:"c2-1-passage-bay",x:312,y:52,w:60,h:42},{id:"c2-1-entry-bay",x:310,y:140,w:60,h:62},{id:"c2-1-main",x:368,y:109,w:808,h:33}],columns:[{x:192,y:114},{x:248,y:114},{x:304,y:114}],furniture:[{type:"sofa",orient:"angled",x1:311.5,y1:56,x2:301.2,y2:79,depth:8.5,againstRoomId:"b2-f1-storage",wallNormal:{x:.905,y:.426}}],rooms:[n(1,"b2-f1-exit","Выход","Запасный выход (северо-запад)","entrance",24,34,88,18,{doorSide:"bottom",exterior:!0,door:{x:68,y:52},landmark:"Запасный выход с внешней лестницей (северо-западное крыло)",doorColor:"#2f855a",aliases:["запасный выход","выход"]}),n(1,"b2-f1-project","Проектная среда","Проектная среда (проектный и актовый зал)","room",24,52,114,150,{doorSide:"right",door:{x:138,y:122},extraDoors:[{x:68,y:52}],landmark:"Двустворчатые двери в западном конце вестибюля 1 этажа (выход из зала также ведёт на северо-запад)",aliases:["проектная","проектная среда","112","зал","коворкинг"]}),n(1,"b2-f1-dining","Столовая","Проход в столовую (10:00 - 15:00)","dining",140,52,30,34,{doorSide:"bottom",door:{x:155,y:86},clipCorner:"sw",landmark:"Отдельный проход в столовую слева в северном ряду вестибюля",doorColor:"#d97706",aliases:["столовая","буфет","еда","переход в столовую","в столовую","44"]}),n(1,"b2-f1-130","130","Кабинет 130","room",172,52,30,34,{doorSide:"bottom",aliases:["45"]}),n(1,"b2-f1-mother","Мать и дитя","Комната матери и ребёнка","room",204,52,50,34,{doorSide:"bottom",landmark:"Северная сторона вестибюля между ауд. 130 и складом",aliases:["комната матери","ребенка","матери и ребенка","46"]}),n(1,"b2-f1-storage","Склад","Склад","room",256,52,54,34,{doorSide:"bottom",clipCorner:"se",aliases:["47","склад"]}),n(1,"b2-f1-passage","Переход","Переход в другой корпус (1 этаж)","passage",318,26,38,26,{doorSide:"bottom",exterior:!0,door:{x:337,y:52},landmark:"Короткий переход в другой корпус из вестибюля (у стены склада и дивана)",doorColor:"#229eed",aliases:["переход","переход в другой корпус","другой корпус"]}),n(1,"b2-f1-atm","Банкомат","Банкомат Сбербанка (у 3-й колонны)","room",287,108,14,12,{noWalls:!0,atmKiosk:!0,doorSide:"bottom",landmark:"Зелёный терминал Сбербанка у третьей колонны вестибюля напротив края гардероба",doorColor:"#16a34a",aliases:["банкомат","сбер","сбербанк","терминал","atm"]}),n(1,"b2-f1-ol","ОЛ","Основная лестница (ОЛ)","stairs",374,52,116,55,{shaftId:"ol",stairLayout:"ol-f1",openEdges:["west"],doorSide:"left",door:{x:374,y:92},landmark:"Главная лестница корпуса со входом со стороны вестибюля",aliases:["ол","основная лестница","лестница"]}),n(1,"b2-f1-ats","АТС","АТС (служебное помещение)","room",140,144,52,58,{doorSide:"top",aliases:["атс","36а","43"]}),n(1,"b2-f1-cloakroom","Гардероб","Гардероб","cloakroom",194,144,114,58,{landmark:"Окно выдачи и стойки слева от турникетов",aliases:["гардероб","раздевалка"]}),n(1,"b2-f1-turnstiles","Турникеты","Турникеты (4 прохода)","security",308,162,64,36,{noWalls:!0,openFloor:!0,turnstileCount:4,doorSide:"top",landmark:"Четыре прохода со стойками и боковыми ограждениями у главного входа",doorColor:"#d97706",aliases:["турникеты","турникет","пропуск","проходная"]}),n(1,"b2-f1-security","Охрана / Вахта","Пост охраны / Вахта (аптечка первой помощи)","security",372,144,58,58,{glassBooth:!0,doorSide:"top",door:{x:401,y:144},landmark:"Застеклённый пост охраны и вахта справа от турникетов (есть аптечка)",doorColor:"#d97706",aliases:["охрана","вахта","кпп","аптечка","медпункт","31","32"]}),n(1,"b2-f1-entrance","Основной вход","Основной вход (ул. Галкинская, 3)","entrance",266,202,174,34,{doorSide:"top",exterior:!0,door:{x:341,y:202},landmark:"Главный вход с крыльцом (Корпус № 1, ул. Галкинская, 3)",doorColor:"#2f855a",aliases:["основной вход","главный вход","вход"]}),n(1,"b2-f1-124","124","Лаборатория общей и аналитической химии (124)","room",492,52,84,55,{shortLabel:"Лаб. химии"}),n(1,"b2-f1-124a","124а","Лаборатория химии воды, биологии и биохимии (124а)","room",578,52,78,55,{shortLabel:"Биохимия"}),n(1,"b2-f1-125","125","Лаборатория общей химии (125)","room",658,52,78,55,{shortLabel:"Общ. химия"}),n(1,"b2-f1-126","126","Кабинет 126","room",738,52,74,55),n(1,"b2-f1-vl","ВЛ","Вторая лестница (ВЛ)","stairs",814,52,34,55,{shaftId:"vl",stairLayout:"vl",landmark:"Вторая лестница перед санузлами в восточном коридоре",aliases:["вл","вторая лестница","лестница"]}),n(1,"b2-f1-wc-f","Ж","Туалет Ж (1 этаж)","restroom_f",850,52,24,55,{landmark:"Дверь справа от ВЛ",doorColor:"#be5b85",aliases:["туалет ж","женский туалет","ж","туалет"]}),n(1,"b2-f1-util","","Подсобное помещение (1 этаж)","room",876,52,16,55),n(1,"b2-f1-wc-m","М","Туалет М (1 этаж)","restroom_m",894,52,24,55,{landmark:"Дверь справа от подсобного помещения",doorColor:"#2d74b8",aliases:["туалет м","мужской туалет","м","туалет"]}),n(1,"b2-f1-127","127","Кабинет 127","room",920,52,126,55),n(1,"b2-f1-128","128","Лаборатория гидравлики кафедры ВиВ (128)","room",1048,52,180,55,{door:{x:1138,y:107},shortLabel:"Лаб. гидравлики",landmark:"Двустворчатые двери в конце восточного коридора слева"}),n(1,"b2-f1-129","129","Лаборатория 129","room",1176,109,52,33,{doorSide:"left",door:{x:1176,y:126},landmark:"Тёмная дверь в восточном торце коридора 1 этажа"}),n(1,"b2-f1-139","139","Кафедра химии (139)","room",432,144,84,58,{shortLabel:"Каф. химии",landmark:"Первый учебный кабинет справа в восточном коридоре (с аптечкой)"}),n(1,"b2-f1-138","138","Кафедра (138)","room",518,144,86,58,{shortLabel:"Кафедра"}),n(1,"b2-f1-136","136","Кабинет 136","room",606,144,80,58),n(1,"b2-f1-135","135","Кабинет 135","room",688,144,80,58),n(1,"b2-f1-134a","134а","Научно-исследовательская лаборатория (134а)","room",770,144,78,58,{shortLabel:"НИЛ"}),n(1,"b2-f1-134","134","Кабинет курсового и дипломного проектирования (134)","room",850,144,94,58,{shortLabel:"Проект. каб."}),n(1,"b2-f1-133","133","Учебный кабинет 133","room",946,144,86,58),n(1,"b2-f1-132","132","Лаборатория автоматизированного проектирования (132)","room",1034,144,96,58,{shortLabel:"Лаб. САПР"}),n(1,"b2-f1-131","131","Лаборатория 131","room",1132,144,96,58,{door:{x:1160,y:144},shortLabel:"Лаборатория"})]},L={number:2,label:"2",title:"2 этаж",width:1250,height:270,buildingShell:{x:24,y:52,w:1204,h:150},corridors:[{id:"c2-2-main",x:24,y:109,w:1152,h:33}],rooms:[n(2,"b2-f2-257","257","Компьютерный класс № 257 (самостоятельная работа)","room",24,52,72,55,{shortLabel:"Комп. класс"}),n(2,"b2-f2-258","258","Кафедра прикладной математики (258)","room",98,52,66,55,{shortLabel:"Каф. ПМ"}),n(2,"b2-f2-259","259","Учебная аудитория 259","room",166,52,60,55),n(2,"b2-f2-260","260","Компьютерный класс № 260","room",228,52,72,55,{shortLabel:"Комп. класс"}),n(2,"b2-f2-w-util1","","Служебное помещение (запад, 2 этаж)","room",302,52,34,55),n(2,"b2-f2-w-util2","","Служебное помещение (у ОЛ, 2 этаж)","room",338,52,34,55),n(2,"b2-f2-ol","ОЛ","Основная лестница (ОЛ)","stairs",374,52,116,55,{shaftId:"ol",stairLayout:"ol-upper",doorSide:"bottom",door:{x:392,y:107},landmark:"Просторная площадка со скамейкой и окнами, без кабинета на площадке",aliases:["ол","основная лестница","лестница"]}),n(2,"b2-f2-232","232","Учебная аудитория 232","room",492,52,66,55),n(2,"b2-f2-e-closed","","Закрытое помещение (между 232 и 233)","room",560,52,32,55),n(2,"b2-f2-233","233","Учебная аудитория 233","room",594,52,64,55),n(2,"b2-f2-234","234","Лаборатория электрооборудования и автомобильной электроники (234)","room",660,52,60,55,{shortLabel:"Лаб. электрооб."}),n(2,"b2-f2-236","236","Учебная аудитория 236","room",722,52,44,55),n(2,"b2-f2-237","237","Отдел мобилизационной работы и воинского учёта (237)","room",768,52,44,55,{shortLabel:"Воинский учёт",aliases:["237","военный учет","воинский учет","второй отдел"]}),n(2,"b2-f2-vl","ВЛ","Вторая лестница (ВЛ)","stairs",814,52,34,55,{shaftId:"vl",stairLayout:"vl",landmark:"Вторая лестница перед санузлами 2 этажа",aliases:["вл","вторая лестница","лестница"]}),n(2,"b2-f2-wc-f","Ж","Туалет Ж (2 этаж)","restroom_f",850,52,24,55,{doorColor:"#be5b85",aliases:["туалет ж","женский туалет","ж","туалет"]}),n(2,"b2-f2-util","","Подсобное помещение (2 этаж)","room",876,52,16,55),n(2,"b2-f2-wc-m","М","Туалет М (2 этаж)","restroom_m",894,52,24,55,{doorColor:"#2d74b8",aliases:["туалет м","мужской туалет","м","туалет"]}),n(2,"b2-f2-238","238","Учебная аудитория 238","room",920,52,146,55),n(2,"b2-f2-239","239","Учебная аудитория 239","room",1068,52,160,55,{door:{x:1140,y:107}}),n(2,"b2-f2-240","240","Отдел кадров обучающихся (240)","room",1176,109,52,33,{doorSide:"left",door:{x:1176,y:126},shortLabel:"Отдел кадров",landmark:"Белая дверь в восточном торце коридора 2 этажа",aliases:["240","отдел кадров","кадры"]}),n(2,"b2-f2-256","256","Компьютерный класс № 256","room",24,144,76,58,{doorSide:"top",door:{x:90,y:144},shortLabel:"Комп. класс",landmark:"Юго-западный конец коридора 2 этажа рядом с 255",aliases:["256","компьютерный класс"]}),n(2,"b2-f2-255","255","Кафедра прикладной математики (255)","room",102,144,46,58,{doorSide:"top",door:{x:112,y:144},shortLabel:"Каф. ПМ",landmark:"В западном конце жёлтого крыла рядом с 256"}),n(2,"b2-f2-254","254","Кафедра электрооборудования: лаборатория электроники и электрических аппаратов (254)","room",150,144,80,58,{shortLabel:"Лаб. электрон."}),n(2,"b2-f2-253","253","Компьютерный класс № 253","room",232,144,80,58,{shortLabel:"Комп. класс"}),n(2,"b2-f2-251","251/251а","Кафедра УВСиС: Класс мультимедиа и лаборатория промышленных роботов (251 / 251а)","room",314,144,86,58,{shortLabel:"Каф. УВСиС",landmark:"Напротив зоны ОЛ в жёлтом крыле",aliases:["251","251а","251/251а","мультимедиа","роботы","увсис"]}),n(2,"b2-f2-250","250","Отдел кадров обучающихся: Архив (250)","room",402,144,72,58,{shortLabel:"Архив кадров"}),n(2,"b2-f2-249","249","Отдел кадров обучающихся: Архив (249)","room",476,144,60,58,{shortLabel:"Архив кадров"}),n(2,"b2-f2-248","248","Учебное помещение 248","room",538,144,62,58),n(2,"b2-f2-247","247","Дирекция Института математики, естественных и компьютерных наук (ИМЕиКН, 247)","room",602,144,74,58,{shortLabel:"Дирекция ИМЕиКН",landmark:"Персиковый коридор, напротив ауд. 233 (рядом стенд ИМЕиКН)",aliases:["247","деканат","дирекция","ректорат","имеикн"]}),n(2,"b2-f2-245a","245а","Кафедра математики и информатики (245а)","room",678,144,46,58,{shortLabel:"Каф. МиИ"}),n(2,"b2-f2-245","245","Кабинет 245","room",726,144,52,58),n(2,"b2-f2-e-util2","","Служебная дверь (без номера)","room",780,144,30,58),n(2,"b2-f2-245b","245б","Кафедра математики и информатики (245б)","room",812,144,62,58,{shortLabel:"Каф. МиИ"}),n(2,"b2-f2-244","244","Компьютерный класс 244","room",876,144,82,58,{shortLabel:"Комп. класс"}),n(2,"b2-f2-243","243","Учебная лаборатория 243","room",960,144,120,58,{shortLabel:"Лаборатория"}),n(2,"b2-f2-242","242","Компьютерный класс кафедры автоматизации и ИТ (242)","room",1082,144,146,58,{door:{x:1145,y:144},shortLabel:"Комп. класс",landmark:"Двустворчатые двери в юго-восточном конце 2 этажа"})]},_={number:3,label:"3",title:"3 этаж",width:1250,height:270,buildingShell:{x:24,y:52,w:1204,h:150},corridors:[{id:"c2-3-gallery",x:-34,y:109,w:62,h:33},{id:"c2-3-main",x:24,y:109,w:1152,h:33},{id:"c2-3-ol-landing",x:374,y:74,w:32,h:38}],rooms:[n(3,"b2-f3-passage","Переход","Крытый переход в Корпус № 2 (3 этаж)","passage",-36,108,60,36,{doorSide:"right",door:{x:24,y:126},exterior:!0,landmark:"Остеклённая тёплая галерея от ауд. 344 прямо в Корпус № 2",doorColor:"#229eed",aliases:["переход","переход во 2 корпус","переход к другому корпусу","галерея","корпус 2"]}),n(3,"b2-f3-344","344","Лаборатория теории механизмов и машин (344)","room",24,52,64,55,{shortLabel:"Лаб. ТММ",landmark:"Двустворчатые двери сразу у входа с крытого перехода"}),n(3,"b2-f3-322","322","Учебная аудитория 322","room",90,52,62,55),n(3,"b2-f3-323a","323а","Кабинет 323а","room",154,52,54,55),n(3,"b2-f3-323b","323б","Институт машиностроения, энергетики и транспорта (323б)","room",210,52,60,55,{shortLabel:"ИМЭиТ"}),n(3,"b2-f3-323","323","Учебно-производственный комплекс «Материаловедение» (323)","room",272,52,68,55,{shortLabel:"Материаловед."}),n(3,"b2-f3-324","324","Дирекция Института машиностроения, энергетики и транспорта (ИМЭиТ, 324)","room",342,52,32,55,{openEdges:["east"],doorSide:"right",door:{x:374,y:80},shortLabel:"ИМЭиТ",landmark:"На площадке основной лестницы (ОЛ), приём: 09:00 - 12:00 и 15:00 - 17:00",aliases:["324","деканат","дирекция","ректорат","имэит"]}),n(3,"b2-f3-ol","ОЛ","Основная лестница (ОЛ)","stairs",374,52,116,55,{shaftId:"ol",stairLayout:"ol-upper",doorSide:"bottom",door:{x:392,y:107},extraDoors:[{x:374,y:80}],landmark:"Площадка ОЛ со входом в дирекцию ИМЭиТ (ауд. 324)",aliases:["ол","основная лестница","лестница"]}),n(3,"b2-f3-325","325","Учебная аудитория 325","room",492,52,104,55),n(3,"b2-f3-326","326","Кафедра автомобилей и автомобильного хозяйства (Преподавательская, 326)","room",598,52,104,55,{shortLabel:"Каф. АиАХ",aliases:["326"]}),n(3,"b2-f3-328","328","Кафедра технологии машиностроения (Преподавательская, 328)","room",704,52,108,55,{shortLabel:"Каф. ТМ"}),n(3,"b2-f3-vl","ВЛ","Вторая лестница (ВЛ)","stairs",814,52,34,55,{shaftId:"vl",stairLayout:"vl",landmark:"Клетчатый пол площадки, бирюзовые перила, слева от Туалета Ж",aliases:["вл","вторая лестница","лестница"]}),n(3,"b2-f3-wc-f","Ж","Туалет Ж (3 этаж)","restroom_f",850,52,24,55,{doorColor:"#be5b85",aliases:["туалет ж","женский туалет","ж","туалет"]}),n(3,"b2-f3-util","","Подсобное помещение (3 этаж)","room",876,52,16,55),n(3,"b2-f3-wc-m","М","Туалет М (3 этаж)","restroom_m",894,52,24,55,{doorColor:"#2d74b8",aliases:["туалет м","мужской туалет","м","туалет"]}),n(3,"b2-f3-329","329","Учебный кабинет 329","room",920,52,96,55),n(3,"b2-f3-330","330","Кафедра электрооборудования (Преподавательская, 330)","room",1018,52,102,55,{shortLabel:"Каф. электрооб."}),n(3,"b2-f3-331","331","Лаборатория взаимозаменяемости и метрологии (331)","room",1122,52,106,55,{door:{x:1148,y:107},shortLabel:"Метрология"}),n(3,"b2-f3-331a","331а","Студенческий совет ВоГУ (331а)","room",1176,109,52,33,{doorSide:"left",door:{x:1176,y:126},shortLabel:"Студсовет",landmark:"Дверь в восточном торце коридора 3 этажа",aliases:["331а","студсовет","студенческий совет"]}),n(3,"b2-f3-343","343","ИМЭиТ Архив (343)","room",24,144,92,58,{shortLabel:"Архив ИМЭиТ"}),n(3,"b2-f3-342","342","Лаборатория деталей машин (342)","room",118,144,110,58,{shortLabel:"Детали машин"}),n(3,"b2-f3-341","341","Учебная аудитория 341","room",230,144,104,58),n(3,"b2-f3-340","340","Учебная аудитория 340","room",336,144,102,58),n(3,"b2-f3-339","339","Сектор организации учебного процесса (339)","room",440,144,72,58,{shortLabel:"Учебн. сектор"}),n(3,"b2-f3-339a","339а","Спецчасть (339а)","room",514,144,54,58,{shortLabel:"Спецчасть"}),n(3,"b2-f3-338","338","Кафедра автомобилей и автомобильного хозяйства (338)","room",570,144,80,58,{shortLabel:"Каф. АиАХ"}),n(3,"b2-f3-337","337","Учебная аудитория 337","room",652,144,84,58),n(3,"b2-f3-336a","336а","Учебная аудитория 336а","room",738,144,50,58),n(3,"b2-f3-336","336","Кафедра технологии машиностроения (336)","room",790,144,74,58,{shortLabel:"Каф. ТМ"}),n(3,"b2-f3-335","335","Учебная аудитория 335","room",866,144,72,58),n(3,"b2-f3-334","334","Учебная аудитория 334 (аптечка)","room",940,144,104,58,{aliases:["334","334/1","334/2"]}),n(3,"b2-f3-333","333","Кабинет 333","room",1046,144,86,58),n(3,"b2-f3-332","332","Преподавательская (332)","room",1134,144,94,58,{door:{x:1158,y:144},shortLabel:"Преподават."})]},N={number:4,label:"4",title:"4 этаж",width:1250,height:270,buildingShell:{x:24,y:52,w:1204,h:150},corridors:[{id:"c2-4-main",x:140,y:109,w:1036,h:33},{id:"c2-4-420-vestibule",x:140,y:140,w:34,h:28},{id:"c2-4-ol-landing",x:374,y:74,w:32,h:38}],extraWalls:[{a:{x:140,y:144},b:{x:174,y:144},door:{x:157,y:144}}],rooms:[n(4,"b2-f4-401","401","Учебная аудитория 401","room",24,52,114,88,{doorSide:"right",door:{x:138,y:124},landmark:"Большой зал в западном торце 4 этажа"}),n(4,"b2-f4-401a","401а","Кабинет 401а","room",140,52,64,55),n(4,"b2-f4-402","402","Кафедра математики и информатики (402)","room",206,52,66,55,{shortLabel:"Каф. МиИ"}),n(4,"b2-f4-402a","402а","Кафедра математики и информатики (402а)","room",274,52,66,55,{shortLabel:"Каф. МиИ"}),n(4,"b2-f4-403","403","Студенческий профком ВоГУ (403)","room",342,52,32,55,{openEdges:["east"],doorSide:"right",door:{x:374,y:80},shortLabel:"Профком",landmark:"На верхней площадке основной лестницы (ОЛ), вход с площадки",aliases:["403","профком","профсоюз","студенческий профком"]}),n(4,"b2-f4-ol","ОЛ","Основная лестница (ОЛ, 4 этаж)","stairs",374,52,116,55,{shaftId:"ol",stairLayout:"ol-top",doorSide:"bottom",door:{x:392,y:107},extraDoors:[{x:374,y:80}],landmark:"Верхний этаж ОЛ: спуск вниз и дверь в Профком (403)",aliases:["ол","основная лестница","лестница"]}),n(4,"b2-f4-404","404","Учебная лаборатория механики, молекулярной физики и термодинамики (404)","room",492,52,86,55,{shortLabel:"Лаб. физики"}),n(4,"b2-f4-405","405","Учебный кабинет 405","room",580,52,74,55),n(4,"b2-f4-406","406","Учебная аудитория 406","room",656,52,76,55),n(4,"b2-f4-407","407","Учебная аудитория 407","room",734,52,78,55),n(4,"b2-f4-vl","ВЛ","Вторая лестница (ВЛ)","stairs",814,52,34,55,{shaftId:"vl",stairLayout:"vl",landmark:"Вторая лестница рядом с женским туалетом",aliases:["вл","вторая лестница","лестница"]}),n(4,"b2-f4-wc-f","Ж","Туалет Ж (4 этаж)","restroom_f",850,52,36,55,{doorColor:"#be5b85",landmark:"Мужского туалета на 4 этаже нет, ближайший М этажом ниже (3 этаж)",aliases:["туалет ж","женский туалет","ж","туалет"]}),n(4,"b2-f4-407a","407а","Учебная аудитория 407а","room",888,52,94,55),n(4,"b2-f4-408","408","Учебная аудитория 408","room",984,52,126,55),n(4,"b2-f4-409","409","Учебная аудитория 409","room",1112,52,116,55,{door:{x:1150,y:107}}),n(4,"b2-f4-410","410","Учебно-научная лаборатория: Программная инженерия и интеллектуальные системы (410)","room",1176,109,52,33,{doorSide:"left",door:{x:1176,y:126},shortLabel:"Лаб. ПИ",landmark:"Тёмно-коричневая дверь в восточном торце 4 этажа"}),n(4,"b2-f4-420","420","Учебная аудитория 420","room",24,144,114,58,{doorSide:"right",door:{x:138,y:156},landmark:"Вход через общий тамбур с ауд. 420а в юго-западном конце коридора"}),n(4,"b2-f4-420a","420а","Кабинет 420а","room",140,168,34,34,{doorSide:"top",door:{x:157,y:168},landmark:"Общий вход с ауд. 420 в юго-западном конце коридора"}),n(4,"b2-f4-419","419","Учебная аудитория 419","room",176,144,120,58),n(4,"b2-f4-profkom","418а","Профком ВоГУ (Западное крыло, 418а)","room",298,144,104,58,{shortLabel:"Профком ВоГУ",landmark:"Синее оформление ВОГУ и табличка «Профком» в западном крыле",aliases:["профком","профком вогу","418а"]}),n(4,"b2-f4-418","418","Учебная аудитория 418","room",404,144,96,58),n(4,"b2-f4-417","417","Учебная лаборатория 417","room",502,144,84,58,{shortLabel:"Лаборатория"}),n(4,"b2-f4-416","416","Учебная аудитория 416","room",588,144,94,58),n(4,"b2-f4-415","415","Учебная аудитория 415","room",684,144,98,58),n(4,"b2-f4-414v","414в","Хранение и профилактическое обслуживание учебного оборудования (414в)","room",784,144,54,58,{shortLabel:"Оборуд."}),n(4,"b2-f4-414","414","Учебная аудитория 414","room",840,144,78,58),n(4,"b2-f4-413","413","Учебная аудитория 413","room",920,144,96,58),n(4,"b2-f4-412","412","Учебная аудитория 412","room",1018,144,104,58),n(4,"b2-f4-411","411","Кабинет защиты в чрезвычайных ситуациях кафедры ВиВ (411)","room",1124,144,104,58,{door:{x:1150,y:144},shortLabel:"Каб. ЧС ВиВ",landmark:"Юго-восточный угол 4 этажа"})]};function zn(m){const s=m.rooms.filter(a=>!a.exterior&&!a.noWalls);for(let a=0;a<s.length;a++)for(let g=a+1;g<s.length;g++){const l=s[a],i=s[g];if(Math.min(l.y+l.h,i.y+i.h)-Math.max(l.y,i.y)>=16){let t=l,r=i;t.x>r.x&&(t=i,r=l);const p=r.x-(t.x+t.w);if(p>0&&p<=3.5){const o=t.x+t.w,e=r.x,c=(o+e)/2;t.w=c-t.x,r.w=r.x+r.w-c,r.x=c,t.door&&Math.abs(t.door.x-o)<=1.5&&(t.door.x=c),r.door&&Math.abs(r.door.x-e)<=1.5&&(r.door.x=c);for(const f of t.extraDoors||[])Math.abs(f.x-o)<=1.5&&(f.x=c);for(const f of r.extraDoors||[])Math.abs(f.x-e)<=1.5&&(f.x=c)}}if(Math.min(l.x+l.w,i.x+i.w)-Math.max(l.x,i.x)>=16){let t=l,r=i;t.y>r.y&&(t=i,r=l);const p=r.y-(t.y+t.h);if(p>0&&p<=3.5){const o=t.y+t.h,e=r.y,c=(o+e)/2;t.h=c-t.y,r.h=r.y+r.h-c,r.y=c,t.door&&Math.abs(t.door.y-o)<=1.5&&(t.door.y=c),r.door&&Math.abs(r.door.y-e)<=1.5&&(r.door.y=c)}}}}[P,R,L,_,N].forEach(zn);const Dn={university:"ВоГУ (Вологодский государственный университет)",buildings:[{id:"1",shortName:"Корпус 1",name:"Корпус № 1 (ул. Галкинская, 3)",address:"Корпус № 1, ул. Галкинская, 3",floors:[P,R,L,_,N]}],presetClosures:[{id:"ol",label:"Основная лестница (ОЛ)",reason:"Ремонтные работы на лестничном пролёте"},{id:"vl",label:"Вторая лестница (ВЛ)",reason:"Уборка или техническое перекрытие"},{id:"b2-f1-passage",label:"Переход в другой корпус (1 этаж)",reason:"Временное закрытие прохода"},{id:"b2-f3-passage",label:"Крытый переход в соседний корпус (3 этаж)",reason:"Техническое обслуживание галереи"},{id:"b2-f1-dining",label:"Проход в столовую (1 этаж)",reason:"Санитарный перерыв"}]},An=Object.assign({"./campus/blueprint-parser.js":O,"./campus/icons.js":F,"./campus/map.js":$,"./campus/mascot.js":U,"./campus/renderer25d.js":G,"./campus/routing.js":q,"./campus/search.js":Z,"./campus/storage.js":J}),Wn=Object.assign({"./campus/assets/blueprints/0э.jpg":Q,"./campus/assets/blueprints/1э.jpg":K,"./campus/assets/blueprints/2э.jpg":nn,"./campus/assets/blueprints/3ээ.jpg":rn,"./campus/assets/blueprints/4э.jpg":tn,"./campus/assets/blueprints/galkinskaya-3-bti.jpg":en,"./campus/assets/fonts/roboto-cyrillic-wght-normal.woff2":on,"./campus/assets/fonts/roboto-latin-wght-normal.woff2":an,"./campus/assets/illustrations/vogy-poi-atm.jpg":sn,"./campus/assets/illustrations/vogy-poi-cloakroom.jpg":ln,"./campus/assets/illustrations/vogy-poi-computer.jpg":cn,"./campus/assets/illustrations/vogy-poi-department.jpg":dn,"./campus/assets/illustrations/vogy-poi-dining.jpg":pn,"./campus/assets/illustrations/vogy-poi-directorate.jpg":mn,"./campus/assets/illustrations/vogy-poi-entrance.jpg":hn,"./campus/assets/illustrations/vogy-poi-lab.jpg":un,"./campus/assets/illustrations/vogy-poi-mother.jpg":gn,"./campus/assets/illustrations/vogy-poi-passage.jpg":fn,"./campus/assets/illustrations/vogy-poi-physics.jpg":xn,"./campus/assets/illustrations/vogy-poi-project.jpg":yn,"./campus/assets/illustrations/vogy-poi-security.jpg":bn,"./campus/assets/illustrations/vogy-poi-stairs.jpg":wn,"./campus/assets/illustrations/vogy-poi-storage.jpg":vn,"./campus/assets/illustrations/vogy-poi-study.jpg":kn,"./campus/assets/illustrations/vogy-poi-wc-f.jpg":Sn,"./campus/assets/illustrations/vogy-poi-wc-m.jpg":Mn,"./campus/assets/mascot/vogy-calm.webp":Cn,"./campus/assets/mascot/vogy-surprised.webp":Tn,"./campus/assets/mascot/vogy-wave.webp":In,"./campus/assets/visuals/ny-garland-top.svg":Bn,"./campus/assets/visuals/vogy-nav-pattern.png":En,"./campus/assets/visuals/vogy-newyear-bg.png":Pn}),jn=["icons","storage","search","routing","renderer25d","blueprint-parser","mascot","map"],Yn=jn.map(m=>An["./campus/"+m+".js"]).join(`
`),E=m=>m.replace(/assets\/[\wа-яА-Я./-]+\.(?:png|webp|jpg|svg|woff2)/g,s=>Wn["./campus/"+s]??s),Xn=JSON.stringify({CAMPUS_DATA:Dn,POI_CATEGORIES:Nn}).replaceAll("<","\\u003c"),Hn='<!doctype html><html lang="ru"><head><meta charset="utf-8"><style>'+E(Ln+_n)+"</style></head><body>"+E(Rn)+"<script>window.VogyNav="+Xn+`;
`+E(Yn)+"<\/script></body></html>";async function Vn(m,s,a,g,l){const i=z.filter(o=>o.id===m).map(o=>o.room.toLowerCase());if(!i.length)return;const h=o=>o.filter(e=>e.date===s&&e.buildingId==="1"&&i.includes(e.room.trim().toLowerCase())).sort((e,c)=>e.timeStart.localeCompare(c.timeStart)),x=h(a);l(x);const t="vogy.room."+m+":"+s;let r=null;try{r=JSON.parse(M.getItem(t)??"null")}catch{}Array.isArray(r)&&l(h(r));let p=!1;if(r||D.read("vogu").then(o=>{if(!o||g.aborted||p)return;const e=h(Object.values(o.bundle.lessons));e.length&&!x.length&&l(e)}).catch(()=>{}),!(!["api","hybrid"].includes("hybrid")||!navigator.onLine))try{const o=await Promise.allSettled(i.map(async d=>{const I=new URLSearchParams({universityId:"vogu",room:d,from:s,to:s}),b=await A(async w=>{const T=await fetch("https://api.myvogy.ru/api/schedule?"+I,{signal:w,cache:"no-cache"});if(!T.ok)throw Error("No room data");return T.json()},g);if(b.room!==d||b.buildingId!=="1"||!Array.isArray(b.lessons))throw Error("Invalid room");return b.lessons}));if(g.aborted)return;const e=o.flatMap(d=>d.status==="fulfilled"?d.value:[]);if(!e.length&&o.some(d=>d.status==="rejected"))return;const c=h(e);if(p=!0,l(c),o.some(d=>d.status==="rejected"))return;const f=JSON.parse(M.getItem("vogy.rooms")??"[]"),C=[t,...f.filter(d=>d!==t&&d.startsWith("vogy.room."))];for(const d of C.slice(40))M.removeItem(d);M.setItem("vogy.rooms",JSON.stringify(C.slice(0,40))),M.setItem(t,JSON.stringify(c))}catch{}}const On="_map_ugx9w_1",Fn={map:On};function Gn(m){const{active:s,target:a,date:g,lessons:l,settings:i=!1}=m,{theme:h,background:x}=W(),{sound:t,companion:r,newYear:p}=j(),o=y.useRef(null),[e,c]=y.useState(),[f,C]=y.useState(!1),[d,I]=y.useState(),b=y.useRef(null),w=y.useRef(m);w.current=m;async function T(){await H.ready;const u=o.current?.contentWindow;u?.VogyNav?.mount(V);const k=u?.VogyNav?.map;!u||!k||(u.addEventListener("map:blocking",v=>C(v.detail)),u.addEventListener("map:room",v=>I(v.detail)),u.addEventListener("map:back",()=>w.current.onBack?.()),u.addEventListener("map:settings",()=>w.current.onSettings?.()),u.addEventListener("map:share",async v=>{const S=new URL(location.pathname,location.origin);S.search=v.detail;try{navigator.share?await navigator.share({title:"Vogy, Корпус № 1",url:S.href}):(await navigator.clipboard.writeText(S.href),k.tip("Ссылка скопирована!"))}catch(B){B.name!=="AbortError"&&window.prompt("Скопируйте ссылку",S.href)}}),b.current=null,c(k))}return y.useLayoutEffect(()=>{e?.configure({theme:p?"newyear":h,background:p?"newyear":x,active:s,companion:r,sound:t})},[e,h,x,p,s,r,t]),y.useEffect(()=>{if(!e||!s||!a||b.current===a)return;const u=!b.current;b.current=a,e.openTarget({id:Y(a)?.id,link:a.link,command:a.command}),u&&!a.room&&!a.link&&!a.command&&e.tourIfNew()},[s,e,a]),y.useEffect(()=>(w.current.onPickingChange(s&&f),()=>w.current.onPickingChange(!1)),[s,f]),y.useEffect(()=>{if(!d||!s||!e)return;const u=new AbortController,k=a?.date??g,v=k.split("-").reverse().join("."),S=B=>{u.signal.aborted||e.showRoomLessons(d.id,v,B)};return Vn(d.id,k,l,u.signal,S),()=>u.abort()},[s,d,e,g,a,l]),X.jsx("iframe",{ref:o,hidden:!s,className:Fn.map,onLoad:T,title:"Навигатор по университету","data-settings":i,"data-cover":f,srcDoc:Hn})}export{Gn as Navigator};
