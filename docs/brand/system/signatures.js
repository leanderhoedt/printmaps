/* Print Shop Atlas — deterministic generators for brand signatures (DESIGN-TOKENS §5).
   S6 contour field: 6–9 nested, slightly irregular closed paths, seeded by the city slug (same slug → same fingerprint).
   S7 halftone: 8px dot grid, radius 0.6–2.2px scaled by real shop density. Only call it with real (or labelled demo) points.
   Browser: <script src="signatures.js"></script> → psaSignatures.contour(slug, opts) / .halftone(points, opts) return SVG strings.
   Check:   node docs/brand/system/signatures.js   (asserts determinism, nesting and the radius range) */
(function (g) {
  'use strict';
  function hash(str) { // FNV-1a
    let h = 2166136261;
    for (const ch of String(str)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) { // mulberry32
    return function () {
      seed = (seed + 0x6D2B79F5) >>> 0;
      let t = seed;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const f1 = (n) => Math.round(n * 10) / 10;

  // Closed Catmull-Rom spline through pts, as cubic Bézier path data.
  function closedPath(pts) {
    const n = pts.length;
    let d = `M${f1(pts[0][0])} ${f1(pts[0][1])}`;
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      d += `C${f1(p1[0] + (p2[0] - p0[0]) / 6)} ${f1(p1[1] + (p2[1] - p0[1]) / 6)} ${f1(p2[0] - (p3[0] - p1[0]) / 6)} ${f1(p2[1] - (p3[1] - p1[1]) / 6)} ${f1(p2[0])} ${f1(p2[1])}`;
    }
    return d + 'Z';
  }

  // Radii per ring and angle. Rings share one low-frequency shape with a small per-ring drift,
  // so neighbours stay roughly parallel (a contour plot) and never cross (ratio check in selfCheck).
  function rings(slug, { width = 800, height = 500, count, points = 64 } = {}) {
    const r = rng(hash(slug));
    const n = count || 6 + Math.floor(r() * 4);                      // 6–9 rings
    const cx = width * (0.32 + r() * 0.36), cy = height * (0.3 + r() * 0.4);
    const harm = [2, 3, 5].map((f, k) => ({ f, a: (0.05 + r() * 0.05) / (k + 1), p: r() * Math.PI * 2 }));
    const stretch = 1.15 + r() * 0.35;                               // landscape ellipse
    const outer = Math.hypot(width, height) * 0.55;
    const out = [];
    for (let i = 1; i <= n; i++) {
      const base = outer * Math.pow(i / n, 1.2);
      const drift = i * 0.08;
      const pts = [];
      for (let j = 0; j < points; j++) {
        const t = (j / points) * Math.PI * 2;
        let k = 1;
        for (const h of harm) k += h.a * Math.sin(h.f * t + h.p + drift);
        pts.push([cx + Math.cos(t) * base * k * stretch, cy + Math.sin(t) * base * k]);
      }
      out.push(pts);
    }
    return { cx, cy, rings: out };
  }

  function contour(slug, opts = {}) {
    const width = opts.width || 800, height = opts.height || 500;
    const { rings: rs } = rings(slug, { ...opts, width, height });
    return `<svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><path d="${rs.map(closedPath).join('')}"/></svg>`;
  }

  // points: [[x, y], …] in the same pixel space as width/height.
  function halftone(points, { width = 400, height = 300, pitch = 8, rMin = 0.6, rMax = 2.2, bandwidth = 60 } = {}) {
    const cells = [];
    let max = 0;
    for (let y = pitch / 2; y < height; y += pitch) {
      for (let x = pitch / 2; x < width; x += pitch) {
        let d = 0;
        for (const [px, py] of points) d += Math.exp(-((x - px) ** 2 + (y - py) ** 2) / (2 * bandwidth * bandwidth));
        cells.push([x, y, d]);
        if (d > max) max = d;
      }
    }
    const dots = cells.map(([x, y, d]) => `<circle cx="${x}" cy="${y}" r="${f1(rMin + (rMax - rMin) * (max ? d / max : 0))}"/>`).join('');
    return `<svg viewBox="0 0 ${width} ${height}" aria-hidden="true" focusable="false">${dots}</svg>`;
  }

  function selfCheck() {
    const assert = (ok, msg) => { if (!ok) throw new Error('signatures self-check failed: ' + msg); };
    assert(contour('ghent') === contour('ghent'), 'same slug must give the same field');
    assert(contour('ghent') !== contour('antwerp'), 'different slugs must differ');
    for (const slug of ['ghent', 'antwerp', 'liege', 'brussels', 'namur', 'leuven']) {
      const { rings: rs } = rings(slug);
      assert(rs.length >= 6 && rs.length <= 9, `${slug}: ring count ${rs.length}`);
      const c = rings(slug);
      for (let i = 1; i < rs.length; i++) {      // nesting: every outer point stays farther from the centre than the inner one
        for (let j = 0; j < rs[i].length; j++) {
          const dIn = Math.hypot(rs[i - 1][j][0] - c.cx, rs[i - 1][j][1] - c.cy), dOut = Math.hypot(rs[i][j][0] - c.cx, rs[i][j][1] - c.cy);
          assert(dOut > dIn, `${slug}: ring ${i} crosses ring ${i - 1}`);
        }
      }
    }
    const radii = [...halftone([[100, 100], [120, 110]], { width: 200, height: 200 }).matchAll(/r="([\d.]+)"/g)].map((m) => +m[1]);
    assert(Math.min(...radii) >= 0.6 && Math.max(...radii) <= 2.2, 'halftone radius out of 0.6–2.2');
    return true;
  }

  g.psaSignatures = { contour, halftone, selfCheck };
  if (typeof module !== 'undefined' && require.main === module) { selfCheck(); console.log('signatures self-check: ok'); }
})(typeof globalThis !== 'undefined' ? globalThis : this);
