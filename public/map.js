(function () {
  const SVG_NS = 'http://www.w3.org/2000/svg';

  function el(tag, attrs, text) {
    const node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        node.setAttribute(k, String(v));
      }
    }
    if (text !== undefined) {
      node.textContent = String(text);
    }
    return node;
  }

  function toX(x) {
    return 5 + x * 10;
  }

  function toY(y) {
    return 5 + y * 10;
  }

  function drawMap(svg, state, options) {
    if (!svg || !state) return;
    const opts = options || {};
    const highlightRiderId = opts.highlightRiderId || null;

    svg.setAttribute('viewBox', '0 0 110 110');
    while (svg.firstChild) svg.removeChild(svg.firstChild);

    // Outer background & inset 10x10 km box
    svg.appendChild(el('rect', { x: 0, y: 0, width: 110, height: 110, fill: '#fafafa' }));
    svg.appendChild(el('rect', { x: 5, y: 5, width: 100, height: 100, fill: '#ffffff', stroke: '#cbd2d9', 'stroke-width': 0.5 }));

    // Grid every 1 km
    for (let i = 1; i < 10; i++) {
      const p = toX(i);
      svg.appendChild(el('line', { x1: p, y1: 5, x2: p, y2: 105, stroke: '#edf0f2', 'stroke-width': 0.35 }));
      svg.appendChild(el('line', { x1: 5, y1: p, x2: 105, y2: p, stroke: '#edf0f2', 'stroke-width': 0.35 }));
    }

    // Axis labels 0, 5, 10 km
    for (const v of [0, 5, 10]) {
      const pos = toX(v);
      svg.appendChild(el('text', {
        x: pos, y: 109, 'font-size': 2.7, fill: '#7b8794', 'text-anchor': 'middle',
      }, `${v} km`));
      svg.appendChild(el('text', {
        x: 3.8, y: pos + 0.9, 'font-size': 2.5, fill: '#7b8794', 'text-anchor': 'end',
      }, `${v}`));
    }

    // Routes (dashed polylines)
    const routes = Array.isArray(state.routes) ? state.routes : [];
    for (const r of routes) {
      if (!r.points || r.points.length < 2) continue;
      const isHighlighted = highlightRiderId && r.riderId === highlightRiderId;
      const ptsStr = r.points.map((pt) => `${toX(pt[0])},${toY(pt[1])}`).join(' ');
      svg.appendChild(el('polyline', {
        points: ptsStr,
        fill: 'none',
        stroke: r.color || '#fc8019',
        'stroke-width': isHighlighted ? 1.4 : (highlightRiderId ? 0.5 : 0.9),
        'stroke-dasharray': '2.2,1.6',
        opacity: highlightRiderId ? (isHighlighted ? 1 : 0.25) : 0.85,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      }));
    }

    // Junctions: grey rings labelled "J" + name
    for (const j of state.junctions || []) {
      const cx = toX(j.x);
      const cy = toY(j.y);
      svg.appendChild(el('circle', {
        cx, cy, r: 2.1, fill: '#ffffff', stroke: '#64748b', 'stroke-width': 0.8,
      }));
      svg.appendChild(el('text', {
        x: cx, y: cy + 0.9, 'font-size': 2.3, 'font-weight': 'bold', fill: '#475569', 'text-anchor': 'middle',
      }, 'J'));
      svg.appendChild(el('text', {
        x: cx + 2.8, y: cy - 2.0, 'font-size': 2.6, fill: '#475569', 'font-weight': 600,
      }, j.name));
    }

    // Restaurants: orange squares with names
    for (const rest of state.restaurants || []) {
      const cx = toX(rest.x);
      const cy = toY(rest.y);
      svg.appendChild(el('rect', {
        x: cx - 1.9, y: cy - 1.9, width: 3.8, height: 3.8, rx: 0.6,
        fill: '#fc8019', stroke: '#ffffff', 'stroke-width': 0.5,
      }));
      svg.appendChild(el('text', {
        x: cx, y: cy - 2.8, 'font-size': 2.6, fill: '#9a3412', 'text-anchor': 'middle', 'font-weight': 700,
      }, rest.name));
    }

    // Pickup points: blue diamonds with names
    for (const pp of state.pickupPoints || []) {
      const cx = toX(pp.x);
      const cy = toY(pp.y);
      const pts = `${cx},${cy - 2.5} ${cx + 2.5},${cy} ${cx},${cy + 2.5} ${cx - 2.5},${cy}`;
      svg.appendChild(el('polygon', {
        points: pts, fill: '#2563eb', stroke: '#ffffff', 'stroke-width': 0.5,
      }));
      svg.appendChild(el('text', {
        x: cx, y: cy + 5.0, 'font-size': 2.6, fill: '#1e40af', 'text-anchor': 'middle', 'font-weight': 700,
      }, pp.name));
    }

    // Riders: filled circles in rider color with name below, thicker ring when busy
    for (const ri of state.riders || []) {
      const cx = toX(ri.x);
      const cy = toY(ri.y);
      const isHighlighted = highlightRiderId && ri.id === highlightRiderId;
      const dimmed = highlightRiderId && !isHighlighted;
      const g = el('g', { opacity: dimmed ? 0.4 : 1 });
      if (ri.busy) {
        g.appendChild(el('circle', {
          cx, cy, r: 3.2, fill: 'none', stroke: ri.color || '#111', 'stroke-width': 0.75, opacity: 0.65,
        }));
      }
      g.appendChild(el('circle', {
        cx, cy, r: isHighlighted ? 2.5 : 2.1,
        fill: ri.color || '#111',
        stroke: '#ffffff',
        'stroke-width': 0.6,
      }));
      g.appendChild(el('text', {
        x: cx, y: cy + 5.4, 'font-size': 2.6, fill: '#111827', 'text-anchor': 'middle', 'font-weight': 700,
      }, ri.name));
      svg.appendChild(g);
    }
  }

  window.drawMap = drawMap;
})();
