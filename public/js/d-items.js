// d-items: the 편의점 items as procedural three.js models (built once on first use, baked into a few meshes,
// then cloned onto every ant that has one), the 존버 피켓 face, and the avatar counter.
import { G } from './g.js';
const T = window.THREE;

// ---------------------------------------------------------------------------------------------------------------
// shared building helpers (created when the kit is first made, after every module's init has run)
function makeHelpers(){
  const lin = h => G.lin(h);
  const V3 = (x, y, z) => new T.Vector3(x, y, z || 0);
  const std = (hex, o) => new T.MeshStandardMaterial(Object.assign({ color: lin(hex), roughness: 0.7 }, o || {}));
  const at = (geo, mat, x, y, z) => { const m = new T.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); return m; };
  const ball = (r, w, h) => new T.SphereGeometry(r, w || 16, h || 12);
  const canvasTexOf = (w, h, draw) => {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    draw(cv.getContext('2d'), w, h);
    return G.canvasTex(cv);
  };
  const lathe = (pts, seg) => new T.LatheGeometry(pts.map(([r, y]) => new T.Vector2(r, y)), seg || 24);

  function roundRect(W, H, R){
    const s = new T.Shape(), x = -W / 2, y = -H / 2, hp = Math.PI / 2;
    s.moveTo(x + R, y);
    s.lineTo(x + W - R, y);     s.absarc(x + W - R, y + R, R, -hp, 0);
    s.lineTo(x + W, y + H - R); s.absarc(x + W - R, y + H - R, R, 0, hp);
    s.lineTo(x + R, y + H);     s.absarc(x + R, y + H - R, R, hp, Math.PI);
    s.lineTo(x, y + R);         s.absarc(x + R, y + R, R, Math.PI, Math.PI * 1.5);
    return s;
  }
  // rounded box W×H×D: corner radius R, bevel bev; bs/cs bevel and curve smoothness
  function roundBox(W, H, D, R, bev, bs, cs){
    const depth = Math.max(0.002, D - 2 * bev);
    const geo = new T.ExtrudeGeometry(roundRect(W - 2 * bev, H - 2 * bev, Math.max(0.004, R - bev)),
      { depth, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: bs || 4, curveSegments: cs || 10 });
    geo.translate(0, 0, -depth / 2);
    return geo;
  }

  // coin: gold rim, star face on both sides
  const coinFace = canvasTexOf(256, 256, (x, S) => {
    const c = S / 2;
    x.fillStyle = '#f2c94c'; x.beginPath(); x.arc(c, c, c - 1, 0, Math.PI * 2); x.fill();
    x.lineWidth = 14; x.strokeStyle = '#a97a10'; x.beginPath(); x.arc(c, c, c - 14, 0, Math.PI * 2); x.stroke();
    x.beginPath();
    for (let i = 0; i < 10; i++){
      const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 24 : 58;
      x.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r);
    }
    x.closePath(); x.fillStyle = '#a97a10'; x.fill();
  });
  const COIN_EDGE = std('#b8861f', { metalness: 0.6, roughness: 0.35 });
  const COIN_FACE = new T.MeshStandardMaterial({ map: coinFace, roughness: 0.32, metalness: 0.5 });
  function coin(r, t){
    const geo = new T.CylinderGeometry(r, r, t, 28); geo.rotateX(Math.PI / 2);
    return new T.Mesh(geo, [COIN_EDGE, COIN_FACE, COIN_FACE]);
  }

  const glowSprite = (color, op) => new T.SpriteMaterial({ map: G.canvasTex(G.gc), color: lin(color), transparent: true, opacity: op, blending: T.AdditiveBlending, depthWrite: false });
  function sprite(mat, p, s){ const sp = new T.Sprite(mat); sp.position.copy(p); sp.scale.set(s, s, 1); return sp; }

  // per-vertex colour (baking multiplies it into the material colour)
  function paint(geo, f){
    const p = geo.attributes.position, out = new Float32Array(p.count * 3), k = new T.Color();
    for (let i = 0; i < p.count; i++){
      k.setRGB(1, 1, 1); f(k, p.getX(i), p.getY(i), p.getZ(i));
      out[i * 3] = k.r; out[i * 3 + 1] = k.g; out[i * 3 + 2] = k.b;
    }
    geo.setAttribute('color', new T.BufferAttribute(out, 3));
    return geo;
  }
  const noise = (x, y, z) => Math.sin(x * 1.7 + Math.sin(y * 1.3) * 1.9) * Math.sin(y * 1.9 + Math.sin(z * 1.1) * 1.7) * Math.sin(z * 1.5 + Math.sin(x * 1.2) * 2.1);
  // fluff: push each vertex along its normal by amp × noise
  function bump(geo, amp, freq){
    const p = geo.attributes.position, n = geo.attributes.normal;
    for (let i = 0; i < p.count; i++){
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), d = amp * noise(x * freq, y * freq, z * freq);
      p.setXYZ(i, x + n.getX(i) * d, y + n.getY(i) * d, z + n.getZ(i) * d);
    }
    geo.computeVertexNormals();
    return geo;
  }
  // vertical gradient (v 0 = canvas bottom → v 1 = top), used additively for fire
  const ramp = stops => canvasTexOf(4, 128, (x, w, h) => {
    const gr = x.createLinearGradient(0, h, 0, 0);
    for (const [pos, col] of stops) gr.addColorStop(pos, col);
    x.fillStyle = gr; x.fillRect(0, 0, w, h);
  });

  // a flat band w wide, th thick along pts, its face turned away from c
  function strap(pts, w, th, c){
    const cur = new T.CatmullRomCurve3(pts), n = 40, P = [], N = [], B = [];
    for (let i = 0; i <= n; i++){
      const p = cur.getPointAt(i / n), t = cur.getTangentAt(i / n), o = p.clone().sub(c);
      o.addScaledVector(t, -o.dot(t)).normalize();
      P.push(p); N.push(o); B.push(new T.Vector3().crossVectors(t, o).normalize());
    }
    // corners: 0 +B+N, 1 -B+N, 2 -B-N, 3 +B-N
    const corner = (i, k) => P[i].clone()
      .addScaledVector(B[i], (k === 0 || k === 3 ? 1 : -1) * w / 2)
      .addScaledVector(N[i], (k < 2 ? 1 : -1) * th / 2);
    const faceN = (i, f) => f === 0 ? N[i] : f === 1 ? B[i].clone().negate() : f === 2 ? N[i].clone().negate() : B[i];
    const pos = [], nor = [], uv = [];
    const push = (v, q, u, t) => { pos.push(v.x, v.y, v.z); nor.push(q.x, q.y, q.z); uv.push(u, t); };
    const U = [0, 1, 1, 0];
    for (let i = 0; i < n; i++) for (let f = 0; f < 4; f++){
      const g = (f + 1) % 4, a0 = corner(i, f), a1 = corner(i + 1, f), b0 = corner(i, g), b1 = corner(i + 1, g);
      const n0 = faceN(i, f), n1 = faceN(i + 1, f), v0 = i / n, v1 = (i + 1) / n;
      push(a0, n0, U[f], v0); push(a1, n1, U[f], v1); push(b0, n0, U[g], v0);
      push(b0, n0, U[g], v0); push(a1, n1, U[f], v1); push(b1, n1, U[g], v1);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    return geo;
  }
  // smooth symmetric outline from the right half (bottom → top)
  function outline(R){
    const right = R.map(([x, y]) => new T.Vector2(x, y));
    const all = [...right, ...right.slice(1, -1).reverse().map(v => new T.Vector2(-v.x, v.y))];
    return new T.Shape(new T.SplineCurve([...all, all[0].clone()]).getPoints(110));
  }
  // texture for an extruded shape's faces covering (x0,y0)–(x1,y1), px wide.
  // draw(ctx, X, Y, s, path): X/Y map shape units to px, s = px per unit, path() traces the outline
  function faceTex(shape, x0, y0, x1, y1, px, draw){
    const s = px / (x1 - x0), X = u => (u - x0) * s, Y = v => (y1 - v) * s, pts = shape.getPoints();
    const trace = x => { x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(X(p.x), Y(p.y)) : x.moveTo(X(p.x), Y(p.y))); x.closePath(); };
    const t = canvasTexOf(px, Math.round((y1 - y0) * s), x => draw(x, X, Y, s, () => trace(x)));
    t.repeat.set(1 / (x1 - x0), 1 / (y1 - y0)); t.offset.set(-x0 / (x1 - x0), -y0 / (y1 - y0));
    return t;
  }
  // flat ▲, facing ±z
  function upTri(w, h, d){
    const s = new T.Shape();
    s.moveTo(-w / 2, -h / 2); s.lineTo(w / 2, -h / 2); s.lineTo(0, h / 2); s.closePath();
    const geo = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); geo.translate(0, 0, -d / 2);
    return geo;
  }
  // tube along a curve with radius r(t, a)
  function sweep(curve, r, segs, n){
    const fr = curve.computeFrenetFrames(segs, false), pos = [], idx = [];
    for (let i = 0; i <= segs; i++){
      const t = i / segs, P = curve.getPointAt(t), N = fr.normals[i], B = fr.binormals[i];
      for (let j = 0; j <= n; j++){
        const a = j / n * Math.PI * 2, rr = r(t, a), ca = Math.cos(a) * rr, sa = Math.sin(a) * rr;
        pos.push(P.x + ca * N.x + sa * B.x, P.y + ca * N.y + sa * B.y, P.z + ca * N.z + sa * B.z);
      }
    }
    for (let i = 0; i < segs; i++) for (let j = 0; j < n; j++){
      const a = i * (n + 1) + j, b = a + n + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    return geo;
  }
  // a five-pointed star shape (outer r1, inner r0), point up
  function starShape(r1, r0){
    const s = new T.Shape();
    for (let i = 0; i < 10; i++){
      const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? r0 : r1, x = Math.cos(a) * r, y = Math.sin(a) * r;
      if (i) s.lineTo(x, y); else s.moveTo(x, y);
    }
    s.closePath();
    return s;
  }
  // four-point twinkle (white; the sprite colour tints it)
  const twinkleTex = canvasTexOf(128, 128, (x, w) => {
    const c = w / 2, gr = x.createRadialGradient(c, c, 0, c, c, c);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.08, 'rgba(255,255,255,0.85)');
    gr.addColorStop(0.28, 'rgba(255,255,255,0.16)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, w, w);
    for (let k = 0; k < 4; k++){
      const a = k * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a), lg = x.createLinearGradient(c, c, c + ca * c, c + sa * c);
      lg.addColorStop(0, 'rgba(255,255,255,1)'); lg.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = lg;
      x.beginPath();
      x.moveTo(c + ca * c * 0.98, c + sa * c * 0.98); x.lineTo(c - sa * 4.5, c + ca * 4.5);
      x.lineTo(c - ca * 3, c - sa * 3); x.lineTo(c + sa * 4.5, c - ca * 4.5);
      x.closePath(); x.fill();
    }
  });
  const twinkle = hex => new T.SpriteMaterial({ map: twinkleTex, color: lin(hex), transparent: true, blending: T.AdditiveBlending, depthWrite: false });
  // cut gem: flat shaded so each facet catches light
  const gem = (hex, glow) => std(hex, { roughness: 0.05, metalness: 0.2, emissive: lin(glow), flatShading: true });
  // icosahedron bead with sphere normals (round shading)
  function bead(detail){
    const geo = new T.IcosahedronGeometry(1, detail || 0), p = geo.attributes.position, n = geo.attributes.normal, v = new T.Vector3();
    for (let i = 0; i < p.count; i++){ v.set(p.getX(i), p.getY(i), p.getZ(i)).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
    return geo;
  }

  return { lin, V3, std, at, ball, canvasTexOf, lathe, roundBox, coin, COIN_EDGE, glowSprite, sprite, paint, noise, bump,
    ramp, strap, outline, faceTex, upTri, sweep, starShape, twinkle, gem, bead };
}

// ---------------------------------------------------------------------------------------------------------------
// the kit: item id → builder returning a THREE.Group (hand items: fist at origin; two-handed / back / neck items in
// the body frame, userData.l / .r = where the hands go; head items head-local)
function makeItemKit(){
  const H = makeHelpers();
  const { lin, V3, std, at, ball, canvasTexOf, lathe, roundBox, coin, COIN_EDGE, glowSprite, sprite, paint, noise, bump,
    ramp, strap, outline, faceTex, upTri, sweep, starShape, twinkle, gem, bead } = H;
  const FX = G.ITEM_FX_AT;
  const UP = new T.Vector3(0, 1, 0);

  // 꽃다발
  function bouquet(){
    const g = new T.Group();
    const soft = hex => std(hex, { roughness: 0.7, side: T.DoubleSide }), satin = std('#e0453a', { roughness: 0.35 });
    // paper cone r0@y0 → r1@y1, top ruffled in n waves
    const paper = (r0, y0, r1, y1, n, ph) => {
      const pts = [];
      for (let i = 0; i <= 10; i++){ const t = i / 10; pts.push([r0 + (r1 - r0) * t, y0 + (y1 - y0) * t]); }
      const geo = lathe(pts, 44), p = geo.attributes.position;
      for (let i = 0; i < p.count; i++){
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), w = Math.pow((y - y0) / (y1 - y0), 3), a = Math.atan2(x, z);
        const k = 1 + w * 0.1 * Math.sin(a * n + ph);
        p.setXYZ(i, x * k, y + w * 0.02 * Math.cos(a * n + ph), z * k);
      }
      geo.computeVertexNormals();
      return geo;
    };
    g.add(new T.Mesh(paper(0.012, -0.11, 0.132, 0.2, 7, 0), soft('#f7b3c8')));
    g.add(new T.Mesh(paper(0.01, -0.06, 0.112, 0.226, 6, 1.2), soft('#fff6ee')));
    const ribbon = new T.Mesh(new T.TorusGeometry(0.047, 0.009, 8, 28), satin);
    ribbon.rotation.x = Math.PI / 2; ribbon.position.y = -0.03; g.add(ribbon);
    const bow = new T.Group(); bow.position.set(0, -0.03, 0.05); g.add(bow);
    for (const s of [-1, 1]){
      const loop = new T.Mesh(new T.TorusGeometry(0.021, 0.0075, 8, 20), satin);
      loop.scale.set(1.3, 0.75, 0.6); loop.position.set(s * 0.024, 0.006, 0); loop.rotation.z = s * 0.35; bow.add(loop);
      const tail = new T.Mesh(new T.BoxGeometry(0.015, 0.068, 0.004).translate(0, -0.034, 0), satin);
      tail.position.set(s * 0.007, -0.004, 0.003); tail.rotation.z = s * 0.38; bow.add(tail);
    }
    bow.add(new T.Mesh(new T.SphereGeometry(0.011, 10, 8), satin));

    // rose: partial-cylinder petals round a spiral
    const rose = hex => {
      const f = new T.Group(), m = soft(hex);
      for (let i = 0; i < 10; i++){
        const t = i / 9, r = 0.006 + t * 0.026, h = 0.034 - t * 0.01;
        f.add(at(new T.CylinderGeometry(r * (1.1 + 0.35 * t), r * 0.75, h, 12, 1, true, i * 2.4, Math.PI * (1.15 - 0.25 * t)), m, 0, h / 2 - 0.016 + (1 - t) * 0.006, 0));
      }
      f.add(at(new T.SphereGeometry(0.023, 12, 8), m, 0, -0.014, 0));
      return f;
    };
    // tulip: two nested cups, rims rising in three points
    const tulip = hex => {
      const f = new T.Group(), m = soft(hex);
      for (const [k, ph] of [[1, 0], [0.86, Math.PI / 3]]){
        const geo = lathe([[0, 0], [0.012 * k, 0.003], [0.022 * k, 0.014], [0.026 * k, 0.028], [0.025 * k, 0.042], [0.02 * k, 0.054]], 21);
        const p = geo.attributes.position;
        for (let i = 0; i < p.count; i++){
          const y = p.getY(i);
          if (y > 0.02) p.setY(i, y + (y - 0.02) / 0.034 * 0.014 * Math.cos(Math.atan2(p.getX(i), p.getZ(i)) * 3 + ph));
        }
        geo.computeVertexNormals(); f.add(new T.Mesh(geo, m));
      }
      return f;
    };
    const petalGeo = new T.SphereGeometry(1, 6, 4);
    const daisy = (hex, eye) => {
      const f = new T.Group(), m = soft(hex);
      for (let k = 0; k < 12; k++){
        const a = k / 12 * Math.PI * 2, pe = new T.Mesh(petalGeo, m);
        pe.scale.set(0.008, 0.003, 0.022); pe.rotation.set(-0.28, a, 0, 'YXZ');
        pe.position.set(Math.sin(a) * 0.024, 0.004, Math.cos(a) * 0.024); f.add(pe);
      }
      const ctr = new T.Mesh(new T.SphereGeometry(0.013, 12, 8), soft(eye)); ctr.scale.y = 0.55; ctr.position.y = 0.006; f.add(ctr);
      return f;
    };
    // place a flower, tipped outward from the centre by tilt
    const put = (f, x, y, z, tilt, sc) => {
      const d = Math.hypot(x, z) || 1;
      f.position.set(x, y, z); f.rotation.set(tilt * z / d, 0, -tilt * x / d);
      if (sc) f.scale.setScalar(sc);
      g.add(f);
    };
    put(rose('#ff3358'), 0, 0.24, 0.0, 0, 1.3);
    put(rose('#ffad7a'), 0.004, 0.222, 0.074, 0.55, 1.05);
    put(tulip('#ffd54a'), 0.07, 0.218, 0.03, 0.4, 1.25);
    put(tulip('#ff7aa8'), -0.068, 0.216, 0.036, 0.4, 1.25);
    put(tulip('#c58bff'), 0.074, 0.208, -0.048, 0.5, 1.15);
    put(daisy('#ffffff', '#f2b61f'), 0.02, 0.228, -0.068, 0.45, 1.3);
    put(daisy('#ffffff', '#f2b61f'), -0.064, 0.222, -0.042, 0.45, 1.15);
    // baby's breath
    const dotGeo = new T.SphereGeometry(0.0072, 6, 4), dotMat = soft('#ffffff');
    for (let i = 0; i < 16; i++){
      const a = i * 2.39 + 0.4, r = 0.088 + (i % 3) * 0.008;
      g.add(at(dotGeo, dotMat, Math.sin(a) * r, 0.21 + (i % 4) * 0.007, Math.cos(a) * r));
    }
    const leafShape = new T.Shape();
    leafShape.moveTo(0, 0); leafShape.quadraticCurveTo(0.03, 0.05, 0, 0.12); leafShape.quadraticCurveTo(-0.03, 0.05, 0, 0);
    const leafGeo = new T.ShapeGeometry(leafShape, 6);
    for (const [a, hex] of [[0.25, '#3fa64b'], [1.3, '#2e8b3e'], [2.35, '#3fa64b'], [3.45, '#2e8b3e'], [4.5, '#3fa64b'], [5.5, '#2e8b3e']]){
      const l = new T.Mesh(leafGeo, soft(hex));
      l.position.set(Math.sin(a) * 0.075, 0.165, Math.cos(a) * 0.075); l.rotation.set(0.8, a, 0, 'YXZ'); g.add(l);
    }
    return g;
  }

  // 요술봉
  function wand(){
    const g = new T.Group();
    g.add(new T.Mesh(new T.CylinderGeometry(0.012, 0.015, 0.44, 8).translate(0, 0.15, 0), std('#f4f1ea', { roughness: 0.4 })));
    const geo = new T.ExtrudeGeometry(starShape(0.095, 0.04), { depth: 0.02, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.008, bevelSegments: 2 });
    geo.translate(0, 0, -0.01);
    const star = new T.Mesh(geo, new T.MeshStandardMaterial({ color: lin('#ffd84a'), emissive: lin('#ffb000'), emissiveIntensity: 0.55, roughness: 0.3, metalness: 0.3 }));
    star.position.y = 0.45; g.add(star);
    g.add(sprite(glowSprite('#ffd84a', 0.5), V3(0, 0.45, 0), 0.5));
    const sparkle = new T.MeshBasicMaterial({ color: lin('#fff2a8') });
    for (const [x, y, z] of [[0.15, 0.56, 0.02], [-0.12, 0.6, 0], [0.11, 0.34, 0.03], [-0.15, 0.42, -0.02], [0.02, 0.66, 0.02]]){
      const o = new T.Mesh(new T.OctahedronGeometry(0.02), sparkle); o.position.set(x, y, z); o.scale.set(0.6, 1.4, 0.6); g.add(o);
    }
    g.rotation.z = 0.42;   // leans out to the right
    return g;
  }

  // 기타
  const GUITAR_R = [[0, -0.158], [0.07, -0.146], [0.122, -0.104], [0.152, -0.04], [0.152, 0.02], [0.132, 0.068], [0.104, 0.104], [0.097, 0.13], [0.108, 0.168], [0.12, 0.208], [0.112, 0.25], [0.08, 0.282], [0, 0.296]];
  function guitarBody(){   // lower bout centre at origin, neck +y, soundboard +z
    const gt = new T.Group(), shape = outline(GUITAR_R);
    const top = new T.MeshStandardMaterial({ roughness: 0.38, map: faceTex(shape, -0.16, -0.165, 0.16, 0.305, 320, (x, X, Y, s, path) => {
      const gr = x.createRadialGradient(X(0), Y(0.03), 4, X(0), Y(0.03), 0.2 * s);
      gr.addColorStop(0, '#f6c878'); gr.addColorStop(0.45, '#eaa24e'); gr.addColorStop(0.78, '#b8662a'); gr.addColorStop(1, '#4a2412');
      x.fillStyle = gr; x.fillRect(0, 0, 2000, 2000);
      path(); x.lineWidth = 12; x.strokeStyle = '#f3e3c3'; x.stroke();                                   // binding
      x.fillStyle = '#2a170c'; x.beginPath(); x.ellipse(X(0.058), Y(0.07), 0.032 * s, 0.05 * s, 0.5, 0, Math.PI * 2); x.fill();   // pickguard
      const hx = X(0), hy = Y(0.125), hr = 0.046 * s;
      for (const [r, c] of [[hr + 14, '#3a1d0c'], [hr + 10, '#f3e3c3'], [hr + 7, '#7a3b16'], [hr + 4, '#f3e3c3']]){
        x.fillStyle = c; x.beginPath(); x.arc(hx, hy, r, 0, Math.PI * 2); x.fill();
      }
      x.fillStyle = '#0d0805'; x.beginPath(); x.arc(hx, hy, hr, 0, Math.PI * 2); x.fill();
    }) });
    const wood = std('#7a4a26', { roughness: 0.5 }), fretboard = std('#2a1710', { roughness: 0.5 }), pale = new T.MeshBasicMaterial({ color: lin('#efe8d6') });
    const chrome = std('#d9d4c9', { metalness: 0.6, roughness: 0.3 });
    const body = new T.ExtrudeGeometry(shape, { depth: 0.058, bevelEnabled: true, bevelThickness: 0.0085, bevelSize: 0.006, bevelSegments: 3 });
    body.translate(0, 0, -0.029);
    gt.add(new T.Mesh(body, [top, wood]));
    gt.add(at(new T.BoxGeometry(0.046, 0.42, 0.026), wood, 0, 0.485, 0.01));
    gt.add(at(new T.BoxGeometry(0.048, 0.42, 0.006), fretboard, 0, 0.485, 0.026));
    const fretY = k => 0.695 - 0.745 * (1 - Math.pow(2, -k / 12));
    for (let k = 1; k <= 13; k++) gt.add(at(new T.BoxGeometry(0.048, 0.0025, 0.003), pale, 0, fretY(k), 0.0295));
    for (const k of [3, 5, 7, 9]) gt.add(at(new T.CylinderGeometry(0.0045, 0.0045, 0.002, 10).rotateX(Math.PI / 2), pale, 0, (fretY(k) + fretY(k - 1)) / 2, 0.0295));
    gt.add(at(new T.BoxGeometry(0.05, 0.006, 0.008), pale, 0, 0.695, 0.03));          // nut
    gt.add(at(new T.BoxGeometry(0.07, 0.11, 0.022), fretboard, 0, 0.752, 0.006));     // headstock
    for (const sd of [-1, 1]) for (const y of [0.725, 0.752, 0.779]){
      gt.add(at(new T.CylinderGeometry(0.0045, 0.0045, 0.03, 8).rotateZ(Math.PI / 2), chrome, sd * 0.046, y, 0.006));
      const knob = at(new T.SphereGeometry(0.009, 10, 8), chrome, sd * 0.064, y, 0.006); knob.scale.set(0.6, 1, 0.45); gt.add(knob);
    }
    gt.add(at(new T.BoxGeometry(0.1, 0.022, 0.01), fretboard, 0, -0.052, 0.042));     // bridge
    gt.add(at(new T.BoxGeometry(0.07, 0.004, 0.004), pale, 0, -0.046, 0.048));        // saddle
    for (let i = 0; i < 6; i++) gt.add(at(new T.BoxGeometry(0.0018, 0.745, 0.0015), pale, -0.0125 + i * 0.005, 0.3225, 0.047));
    return gt;
  }
  function guitar(){
    const g = new T.Group(), gt = guitarBody();
    gt.position.set(-0.03, 0.65, 0.255); gt.rotation.set(-0.1, 0, -1.1); g.add(gt); gt.updateMatrix();
    const local = (x, y, z) => new T.Vector3(x, y, z).applyMatrix4(gt.matrix);
    g.userData.r = local(0.0, 0.03, 0.1);     // strumming hand
    g.userData.l = local(0.0, 0.56, -0.03);   // fretting hand
    return g;
  }

  // 바이올린
  const VIOLIN_R = [[0, -0.079], [0.042, -0.07], [0.068, -0.045], [0.077, -0.01], [0.072, 0.02], [0.058, 0.038], [0.045, 0.047], [0.041, 0.064], [0.045, 0.08], [0.056, 0.09], [0.063, 0.11], [0.061, 0.136], [0.047, 0.157], [0.024, 0.168], [0, 0.17]];
  function violin(){
    const g = new T.Group(), v = new T.Group(); g.add(v);
    const shape = outline(VIOLIN_R);
    const top = new T.MeshStandardMaterial({ roughness: 0.3, map: faceTex(shape, -0.082, -0.082, 0.082, 0.172, 224, (x, X, Y, s, path) => {
      const gr = x.createRadialGradient(X(0), Y(0.035), 3, X(0), Y(0.035), 0.13 * s);
      gr.addColorStop(0, '#e48e40'); gr.addColorStop(0.55, '#c0581f'); gr.addColorStop(1, '#5a210b');
      x.fillStyle = gr; x.fillRect(0, 0, 2000, 2000);
      // purfling: the outline shrunk a little
      x.save(); x.translate(X(0), Y(0.045)); x.scale(0.9, 0.93); x.translate(-X(0), -Y(0.045)); path(); x.restore();
      x.lineWidth = 2.5; x.strokeStyle = '#2a1006'; x.stroke();
      // f-holes
      x.strokeStyle = '#140804'; x.fillStyle = '#140804'; x.lineWidth = 3.5; x.lineCap = 'round';
      for (const sd of [-1, 1]){
        const fx = X(sd * 0.03);
        x.beginPath(); x.moveTo(fx - sd * 5, Y(0.072)); x.bezierCurveTo(fx + sd * 9, Y(0.055), fx - sd * 9, Y(0.018), fx + sd * 5, Y(0.0)); x.stroke();
        for (const [yy, dx] of [[0.072, -5], [0.0, 5]]){ x.beginPath(); x.arc(fx + sd * dx, Y(yy), 3.5, 0, Math.PI * 2); x.fill(); }
      }
    }) });
    const wood = std('#8a3a14', { roughness: 0.4 }), ebony = std('#1c1210', { roughness: 0.4 }), gut = new T.MeshBasicMaterial({ color: lin('#ece5d2') });
    const body = new T.ExtrudeGeometry(shape, { depth: 0.024, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.004, bevelSegments: 3 });
    body.translate(0, 0, -0.012);
    v.add(new T.Mesh(body, [top, wood]));
    v.add(at(new T.BoxGeometry(0.021, 0.24, 0.007), ebony, 0, 0.18, 0.027));     // fingerboard
    v.add(at(new T.BoxGeometry(0.022, 0.13, 0.016), wood, 0, 0.235, 0.012));     // neck
    v.add(at(new T.BoxGeometry(0.02, 0.058, 0.02), wood, 0, 0.32, 0.008));       // pegbox
    const scroll = new T.Mesh(new T.TorusGeometry(0.014, 0.0065, 8, 18), wood); scroll.position.set(0, 0.356, 0.008); scroll.rotation.y = Math.PI / 2; v.add(scroll);
    const curl = new T.Mesh(new T.TorusGeometry(0.0055, 0.0042, 6, 12), wood); curl.position.set(0, 0.357, 0.008); curl.rotation.y = Math.PI / 2; v.add(curl);
    for (const [y, sd] of [[0.302, 1], [0.314, -1], [0.326, 1], [0.338, -1]]){
      v.add(at(new T.CylinderGeometry(0.0032, 0.0032, 0.03, 6).rotateZ(Math.PI / 2), ebony, sd * 0.016, y, 0.008));
      const head = at(new T.SphereGeometry(0.0075, 8, 6), ebony, sd * 0.033, y, 0.008); head.scale.set(0.6, 1, 1); v.add(head);
    }
    v.add(at(new T.BoxGeometry(0.025, 0.05, 0.006), ebony, 0, -0.046, 0.025));    // tailpiece
    const chin = at(new T.SphereGeometry(0.03, 14, 10), ebony, 0.03, -0.058, 0.022); chin.scale.set(1, 0.62, 0.32); v.add(chin);
    v.add(at(new T.BoxGeometry(0.03, 0.004, 0.012), std('#e8c99a', { roughness: 0.4 }), 0, 0.012, 0.027));   // bridge
    for (const x of [-0.0045, -0.0015, 0.0015, 0.0045]) v.add(at(new T.BoxGeometry(0.0012, 0.33, 0.0012), gut, x, 0.13, 0.0325));
    v.position.set(0.2, 0.9, 0.16); v.scale.setScalar(1.35);
    const dir = V3(0.55, -0.15, 0.82).normalize();
    v.quaternion.setFromUnitVectors(UP, dir); v.rotateY(Math.PI);   // top faces up
    // the bow, from the right hand R toward the strings S
    const R = V3(-0.02, 0.92, 0.33), S = V3(0.2, 0.935, 0.17), d = S.clone().sub(R).normalize();
    const bow = new T.Group(); bow.position.copy(R); bow.quaternion.setFromUnitVectors(UP, d); g.add(bow);
    bow.add(at(new T.CylinderGeometry(0.0042, 0.006, 0.52, 8).translate(0, 0.24, 0), std('#5a3218', { roughness: 0.4 })));
    bow.add(at(new T.BoxGeometry(0.009, 0.022, 0.006).translate(0, 0.497, 0), std('#f2eee4', { roughness: 0.4 }), 0.005, 0, 0));
    bow.add(at(new T.BoxGeometry(0.012, 0.47, 0.002).translate(0, 0.25, 0), gut, 0.013, 0, 0));
    bow.add(at(new T.BoxGeometry(0.02, 0.04, 0.018), ebony, 0.006, 0, 0));
    bow.add(at(new T.SphereGeometry(0.0042, 8, 6), gut, 0.006, 0.004, 0.009));
    bow.add(at(new T.CylinderGeometry(0.0085, 0.0085, 0.006, 10), gut, 0.006, 0.022, 0));
    g.userData.r = R.clone();
    g.userData.l = v.position.clone().addScaledVector(dir, 0.27);
    return g;
  }

  // 랜턴 (flame is part 'fl' for ITEM_FX)
  function lantern(){
    const g = new T.Group(), iron = std('#2b2f33', { roughness: 0.42, metalness: 0.55 }), brass = COIN_EDGE;
    const glass = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.82, depthWrite: false });
    const wax = new T.MeshBasicMaterial({ color: lin('#fff3dc') });
    const fire = new T.MeshBasicMaterial({ map: ramp([[0, '#ffcf8a'], [0.22, '#fff4cf'], [0.55, '#ffc35a'], [0.85, '#ff7a1a'], [1, '#000000']]),
      transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
    const bail = new T.TorusGeometry(0.045, 0.0045, 6, 24, Math.PI); bail.scale(1, 1.35, 1); bail.translate(0, -0.0608, 0);
    g.add(new T.Mesh(bail, iron));
    const L = new T.Group(); L.position.y = FX.lanternY; g.add(L);
    L.add(new T.Mesh(lathe([[0.088, 0.086], [0.086, 0.096], [0.072, 0.114], [0.05, 0.132], [0.028, 0.146], [0.014, 0.156], [0, 0.16]], 6), iron));   // roof
    L.add(at(new T.SphereGeometry(0.011, 10, 8), iron, 0, 0.164, 0));
    L.add(at(new T.TorusGeometry(0.011, 0.0035, 6, 14), iron, 0, 0.18, 0));
    for (const s of [-1, 1]) L.add(at(new T.SphereGeometry(0.0075, 8, 6), iron, s * 0.045, 0.139, 0));
    L.add(at(new T.CylinderGeometry(0.08, 0.082, 0.016, 6), brass, 0, 0.078, 0));
    L.add(at(new T.CylinderGeometry(0.082, 0.08, 0.016, 6), brass, 0, -0.078, 0));
    const MID = lin('#fff0c2'), EDGE = lin('#ffb84d');
    L.add(new T.Mesh(paint(new T.CylinderGeometry(0.066, 0.066, 0.14, 6, 4, true), (k, x, y) => k.copy(MID).lerp(EDGE, Math.abs(y) / 0.07)), glass));
    for (let i = 0; i < 6; i++){
      const a = i / 6 * Math.PI * 2;
      L.add(at(new T.BoxGeometry(0.009, 0.15, 0.009), iron, Math.sin(a) * 0.068, 0, Math.cos(a) * 0.068));
    }
    L.add(at(new T.CylinderGeometry(0.086, 0.09, 0.014, 6), iron, 0, -0.092, 0));
    for (let i = 0; i < 3; i++){
      const a = i / 3 * Math.PI * 2 + Math.PI / 6;
      L.add(at(new T.SphereGeometry(0.009, 8, 6), iron, Math.sin(a) * 0.06, -0.1, Math.cos(a) * 0.06));
    }
    L.add(at(new T.CylinderGeometry(0.016, 0.017, 0.05, 14), wax, 0, -0.06, 0));
    L.add(at(new T.CylinderGeometry(0.0022, 0.0022, 0.012, 6), iron, 0, -0.03, 0));
    const flame = at(lathe([[0, 0], [0.007, 0.006], [0.011, 0.016], [0.009, 0.03], [0.0045, 0.044], [0, 0.052]], 14), fire, 0, FX.lanternFlame, 0);
    flame.userData.part = 'fl'; L.add(flame);
    L.add(sprite(glowSprite('#ffb347', 0.6), V3(0, -0.005, 0), FX.lanternGlow));
    return g;
  }

  // 낚싯대
  function rod(){
    const g = new T.Group(), dir = V3(0, 0.62, 0.78).normalize();
    const r = new T.Group(); r.quaternion.setFromUnitVectors(UP, dir); g.add(r);
    r.add(at(new T.CylinderGeometry(0.006, 0.014, 0.95, 8).translate(0, 0.4, 0), std('#2f3a45', { roughness: 0.35, metalness: 0.3 })));
    r.add(at(new T.CylinderGeometry(0.018, 0.018, 0.12, 10).translate(0, -0.02, 0), std('#3b2416', { roughness: 0.7 })));
    const reel = at(new T.CylinderGeometry(0.035, 0.035, 0.025, 16), std('#c9ced6', { metalness: 0.7, roughness: 0.3 }), 0, 0.09, -0.04);
    reel.rotation.z = Math.PI / 2; r.add(reel);
    const tip = dir.clone().multiplyScalar(0.87), fy = tip.y - 0.36;
    g.add(at(new T.CylinderGeometry(0.002, 0.002, tip.y - fy - 0.06, 4).translate(0, (tip.y + fy + 0.06) / 2, 0), new T.MeshBasicMaterial({ color: '#eeeeee' }), tip.x, 0, tip.z));
    const fish = new T.Group(); fish.position.set(tip.x, fy, tip.z); g.add(fish);
    const orange = std('#ff8a2a', { roughness: 0.45 });
    const fb = at(ball(0.04, 16, 12), orange); fb.scale.set(0.75, 1.6, 0.45); fish.add(fb);
    const tail = at(new T.ConeGeometry(0.04, 0.06, 3), orange, 0, -0.085, 0); tail.scale.set(1, 1, 0.35); fish.add(tail);
    fish.add(at(ball(0.009, 8, 6), std('#111111'), 0.01, 0.035, 0.017));
    return g;
  }

  // 돼지 저금통
  function piggy(){
    const g = new T.Group(), p = new T.Group(); p.position.set(0, 0.72, 0.3); g.add(p);
    const glaze = hex => std(hex, { roughness: 0.32 }), PK = lin('#ff9cb6'), PL = lin('#ffd3df');
    const body = new T.Mesh(paint(new T.SphereGeometry(0.11, 36, 26), (k, x, y) => k.copy(PK).lerp(PL, Math.max(0, Math.min(1, -y / 0.11 * 0.9)))), glaze('#ffffff'));
    body.scale.set(1.25, 1, 1); p.add(body);
    p.add(at(lathe([[0, 0], [0.036, 0], [0.04, 0.008], [0.04, 0.03], [0.036, 0.04], [0, 0.041]], 24).rotateX(Math.PI / 2), glaze('#f07a9c'), 0, -0.004, 0.098));   // snout
    for (const s of [-1, 1]){
      const nostril = at(new T.SphereGeometry(0.008, 10, 8), glaze('#8a2e4c'), s * 0.013, -0.004, 0.139); nostril.scale.set(0.8, 1.25, 0.4); p.add(nostril);
      p.add(at(new T.SphereGeometry(0.013, 14, 10), glaze('#1b1410'), s * 0.047, 0.045, 0.09));
      p.add(at(new T.SphereGeometry(0.0042, 8, 6), glaze('#ffffff'), s * 0.047 + 0.004, 0.05, 0.102));
      const cheek = at(new T.SphereGeometry(0.018, 12, 8), glaze('#ff7aa0'), s * 0.075, -0.002, 0.083); cheek.scale.set(1, 0.65, 0.3); cheek.rotation.y = s * 0.48; p.add(cheek);
      const ear = at(new T.SphereGeometry(0.034, 12, 10), glaze('#f07a9c'), s * 0.062, 0.1, 0.035); ear.scale.set(0.8, 1, 0.3); ear.rotation.set(0.35, 0, -s * 0.45); p.add(ear);
      const inner = at(new T.SphereGeometry(0.02, 10, 8), glaze('#ffc2d2'), s * 0.064, 0.098, 0.046); inner.scale.set(0.8, 1, 0.3); inner.rotation.set(0.35, 0, -s * 0.45); p.add(inner);
      for (const z of [-0.05, 0.05]){
        p.add(at(new T.CylinderGeometry(0.021, 0.023, 0.05, 14), glaze('#f9a3bb'), s * 0.072, -0.095, z));
        p.add(at(new T.CylinderGeometry(0.0235, 0.0235, 0.012, 14), glaze('#c9607e'), s * 0.072, -0.124, z));
      }
    }
    const bow = new T.Group(); bow.position.set(-0.045, 0.112, 0.06); bow.rotation.z = 0.3; p.add(bow);
    for (const s of [-1, 1]){
      const lp = at(new T.SphereGeometry(0.017, 12, 8), glaze('#e0453a'), s * 0.016, 0, 0);
      lp.scale.set(1.2, 0.75, 0.45); lp.rotation.z = s * 0.35; bow.add(lp);
    }
    bow.add(at(new T.SphereGeometry(0.0075, 10, 8), glaze('#e0453a')));
    p.add(at(new T.BoxGeometry(0.05, 0.006, 0.012), glaze('#3b1a24'), 0, 0.11, -0.01));   // slot
    const c = coin(0.03, 0.007); c.rotation.y = Math.PI / 2; c.position.set(0, 0.13, -0.01); p.add(c);
    g.userData.l = V3(0.14, 0.7, 0.29); g.userData.r = V3(-0.14, 0.7, 0.29);
    return g;
  }

  // 검정 백팩
  function backpack(){
    const g = new T.Group();
    const main = std('#2c3036'), pocket = std('#3b4048'), tan = std('#a8754a'), dark = std('#1a1f1c', { roughness: 0.55 }), gold = COIN_EDGE;
    const pack = new T.Group(); pack.position.set(0, 0.87, -0.29); pack.rotation.x = 0.12; g.add(pack);
    pack.add(new T.Mesh(roundBox(0.34, 0.36, 0.16, 0.09, 0.03), main));
    const pk = new T.Mesh(roundBox(0.25, 0.15, 0.05, 0.045, 0.015), pocket); pk.position.set(0, -0.08, -0.092); pack.add(pk);
    for (const s of [-1, 1]){
      pack.add(at(roundBox(0.05, 0.13, 0.11, 0.022, 0.012, 2, 6), pocket, s * 0.172, -0.085, -0.005));
      pack.add(at(new T.BoxGeometry(0.054, 0.012, 0.112), dark, s * 0.172, -0.024, -0.005));
    }
    pack.add(at(new T.BoxGeometry(0.2, 0.008, 0.006), dark, 0, -0.012, -0.118));
    const zipTop = new T.Mesh(new T.TorusGeometry(0.15, 0.005, 6, 28, Math.PI), dark); zipTop.position.set(0, 0.02, -0.081); zipTop.scale.set(1, 0.9, 1); pack.add(zipTop);
    pack.add(at(new T.BoxGeometry(0.014, 0.03, 0.006), gold, 0.07, -0.03, -0.121));
    pack.add(at(new T.BoxGeometry(0.014, 0.03, 0.006), gold, 0.13, 0.072, -0.085));
    pack.add(at(new T.TorusGeometry(0.008, 0.0022, 6, 14), gold, 0.07, -0.052, -0.122));
    const charm = coin(0.017, 0.004); charm.rotation.y = Math.PI; charm.position.set(0.07, -0.075, -0.123); pack.add(charm);
    pack.add(at(roundBox(0.08, 0.06, 0.01, 0.012, 0.003, 2, 4), tan, -0.06, -0.085, -0.118));
    const badge = coin(0.026, 0.008); badge.rotation.y = Math.PI; badge.position.set(-0.06, -0.085, -0.126); pack.add(badge);
    pack.add(at(new T.TorusGeometry(0.045, 0.01, 6, 16, Math.PI), dark, 0, 0.18, 0));   // carry loop
    for (const s of [-1, 1]){
      const pts = [[0.09, 1.02, -0.2], [0.1, 1.0, -0.06], [0.105, 0.95, 0.09], [0.11, 0.84, 0.165], [0.12, 0.68, 0.16], [0.14, 0.6, 0.08], [0.16, 0.64, -0.12]].map(([x, y, z]) => V3(x * s, y, z));
      g.add(new T.Mesh(strap(pts, 0.044, 0.014, V3(0, 0.72, -0.05)), dark));
      const buckle = at(new T.BoxGeometry(0.05, 0.026, 0.012), gold, 0.115 * s, 0.76, 0.177); buckle.rotation.x = -0.25; g.add(buckle);
      const end = at(new T.BoxGeometry(0.03, 0.055, 0.005), dark, 0.115 * s, 0.725, 0.186); end.rotation.x = -0.12; g.add(end);
    }
    return g;
  }

  // 왕실 망토: sheet following the back by height, sides curving forward; collar + brooch are part 'collar'
  function capeSheet(W0, W1, Hh){
    const nx = 36, ny = 22, geo = new T.PlaneGeometry(1, 1, nx, ny), p = geo.attributes.position, hem = [];
    for (let i = 0; i < p.count; i++){
      const u = p.getX(i) + 0.5, v = 0.5 - p.getY(i), w = W0 + (W1 - W0) * Math.pow(v, 0.8), y = 0.97 - v * Hh;
      const k = Math.min(1, Math.max(0, (0.97 - y) / 0.5 * 1.3));
      const zc = -0.16 - 0.54 * Math.sin(k * Math.PI / 2) + (y < 0.47 ? (0.47 - y) * 0.35 : 0);
      const fold = 0.017 * Math.sin(u * Math.PI * 10) * (0.2 + 0.8 * v);
      p.setXYZ(i, (u - 0.5) * w, y, zc + 0.24 * Math.pow(Math.abs(u - 0.5) * 2, 2) + fold);
    }
    geo.computeVertexNormals();
    for (let k = 0; k <= nx; k++){ const i = ny * (nx + 1) + k; hem.push(V3(p.getX(i), p.getY(i), p.getZ(i))); }
    return { geo, hem };
  }
  const velvetTex = canvasTexOf(512, 512, (x, w, h) => {
    x.fillStyle = '#5b2a8c'; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(170,120,230,0.2)'; x.lineWidth = 3;
    for (let i = -8; i <= 16; i++){
      x.beginPath(); x.moveTo(i * 64, 0); x.lineTo(i * 64 + 512, 512); x.stroke();
      x.beginPath(); x.moveTo(i * 64, 0); x.lineTo(i * 64 - 512, 512); x.stroke();
    }
    x.fillStyle = '#d9b45a';
    for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++){ x.beginPath(); x.arc(i * 64, j * 64, 4.5, 0, Math.PI * 2); x.fill(); }
    x.fillRect(0, 0, 14, h); x.fillRect(w - 14, 0, 14, h); x.fillRect(0, h - 34, w, 14);
  });
  const ermineTex = canvasTexOf(512, 64, (x, w, h) => {
    x.fillStyle = '#fbf8f2'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#161616';
    for (let i = 0; i < 16; i++){
      const cx = 16 + i * 32, cy = i % 2 ? 38 : 16;
      x.beginPath(); x.moveTo(cx, cy - 9);
      x.quadraticCurveTo(cx + 5, cy + 2, cx + 1, cy + 9); x.quadraticCurveTo(cx, cy + 11, cx - 1, cy + 9); x.quadraticCurveTo(cx - 5, cy + 2, cx, cy - 9);
      x.fill();
    }
  });
  function cape(){
    const g = new T.Group(), { geo, hem } = capeSheet(0.36, 0.98, 0.93);
    g.add(new T.Mesh(geo, new T.MeshStandardMaterial({ map: velvetTex, roughness: 0.9, side: T.BackSide })));
    g.add(new T.Mesh(geo, new T.MeshStandardMaterial({ color: lin('#d9b45a'), roughness: 0.5, side: T.FrontSide })));
    const fur = new T.MeshStandardMaterial({ map: ermineTex, roughness: 1 });
    g.add(new T.Mesh(bump(new T.TubeGeometry(new T.CatmullRomCurve3(hem), 72, 0.034, 10, false), 0.006, 140), fur));
    const collar = new T.Mesh(bump(new T.TorusGeometry(0.15, 0.062, 14, 48), 0.007, 120), fur);
    collar.rotation.x = Math.PI / 2; collar.scale.set(1, 0.85, 1); collar.position.set(0, 0.95, -0.01); collar.userData.part = 'collar'; g.add(collar);
    const brooch = coin(0.04, 0.012); brooch.position.set(0, 0.94, 0.135); brooch.userData.part = 'collar'; g.add(brooch);
    return g;
  }

  // 목도리: knitted stripes (rows of V stitches)
  const knit = (w, h, cols, vertical, n) => canvasTexOf(w, h, x => {
    const k = cols.length * n;
    for (let i = 0; i < k; i++){
      x.fillStyle = cols[i % cols.length];
      if (vertical) x.fillRect(i * w / k, 0, w / k + 1, h); else x.fillRect(0, i * h / k, w, h / k + 1);
    }
    x.lineWidth = 2;
    for (let yy = 0; yy < h; yy += 8) for (let xx = 0; xx < w; xx += 8){
      x.strokeStyle = 'rgba(0,0,0,0.17)'; x.beginPath(); x.moveTo(xx + 1, yy + 1); x.lineTo(xx + 4, yy + 7); x.lineTo(xx + 7, yy + 1); x.stroke();
      x.strokeStyle = 'rgba(255,255,255,0.12)'; x.beginPath(); x.moveTo(xx + 1, yy); x.lineTo(xx + 4, yy + 6); x.lineTo(xx + 7, yy); x.stroke();
    }
  });
  function scarf(){
    const g = new T.Group();
    const ringMat = new T.MeshStandardMaterial({ map: knit(512, 128, ['#d33a48', '#f4efe6'], true, 4), roughness: 0.95 });
    const tailMat = new T.MeshStandardMaterial({ map: knit(64, 512, ['#d33a48', '#f4efe6'], false, 6), roughness: 0.95 });
    const ring = new T.Mesh(bump(new T.TorusGeometry(0.16, 0.052, 14, 44), 0.005, 50), ringMat);
    ring.rotation.x = Math.PI / 2; ring.position.set(0, 0.95, 0.0); g.add(ring);
    const knot = at(new T.SphereGeometry(0.046, 16, 12), ringMat, 0.028, 0.932, 0.168); knot.scale.set(1.15, 0.85, 0.75); g.add(knot);
    const fringeMat = std('#d33a48', { roughness: 0.95 }), strand = new T.CylinderGeometry(0.0035, 0.003, 0.042, 5).translate(0, -0.021, 0);
    const ends = [
      [[0.058, 0.93, 0.185], [0.07, 0.83, 0.205], [0.076, 0.73, 0.21], [0.072, 0.64, 0.205]],
      [[0.0, 0.925, 0.185], [-0.018, 0.84, 0.207], [-0.038, 0.76, 0.212], [-0.048, 0.69, 0.207]],
    ];
    for (const pts of ends){
      const P = pts.map(([x, y, z]) => V3(x, y, z));
      g.add(new T.Mesh(strap(P, 0.085, 0.026, V3(0, 0.8, -1.0)), tailMat));
      const e = P[P.length - 1];
      for (let k = 0; k < 7; k++){
        const s = at(strand, fringeMat, e.x - 0.036 + k * 0.012, e.y - 0.008, e.z);
        s.rotation.z = (k - 3) * 0.05 + (k % 2 ? 0.04 : -0.03); g.add(s);
      }
    }
    return g;
  }

  // 게이밍 헤드셋
  function headset(){
    const g = new T.Group(), black = hex => std(hex || '#1c1f23', { roughness: 0.55 }), metal = std('#8d939b', { metalness: 0.6, roughness: 0.35 });
    const neon = hex => new T.MeshBasicMaterial({ color: lin(hex || '#36e07a') }), halo = glowSprite('#2fd36f', 0.45);
    const band = new T.TorusGeometry(0.31, 0.016, 8, 56, Math.PI); band.scale(1, 0.95, 1); band.translate(0, 0.25, 0.01);
    g.add(new T.Mesh(band, black()));
    const pad = [];
    for (let i = 0; i <= 12; i++){ const a = Math.PI * (0.3 + 0.4 * i / 12); pad.push(V3(Math.cos(a) * 0.33, 0.25 + Math.sin(a) * 0.33 * 0.95, 0.01)); }
    g.add(new T.Mesh(strap(pad, 0.075, 0.026, V3(0, 0.25, 0.01)), black('#2a2e33')));
    const cupGeo = lathe([[0, 0.044], [0.058, 0.044], [0.083, 0.04], [0.097, 0.03], [0.104, 0.013], [0.105, -0.008], [0.1, -0.026], [0.09, -0.036], [0.07, -0.04]], 32);
    const triGeo = upTri(0.04, 0.034, 0.004);
    for (const s of [-1, 1]){
      const c = new T.Group(); c.position.set(s * 0.305, 0.25, 0.02); c.rotation.z = -s * Math.PI / 2; g.add(c);   // +y points away from the ear
      c.add(new T.Mesh(cupGeo, black()));
      const cushion = new T.Mesh(new T.TorusGeometry(0.07, 0.026, 8, 28), black('#2b2f35')); cushion.rotation.x = Math.PI / 2; cushion.position.y = -0.045; c.add(cushion);
      const ring = new T.Mesh(new T.TorusGeometry(0.073, 0.0085, 6, 32), neon()); ring.rotation.x = Math.PI / 2; ring.position.y = 0.045; c.add(ring);
      c.add(at(new T.CylinderGeometry(0.06, 0.06, 0.006, 32), black('#2c3036'), 0, 0.046, 0));
      c.add(sprite(halo, V3(0, 0.055, 0), FX.headsetGlow));
      const yoke = new T.Mesh(new T.TorusGeometry(0.109, 0.0065, 6, 28, Math.PI), metal); yoke.rotation.y = Math.PI / 2; yoke.position.set(s * 0.305, 0.25, 0.02); g.add(yoke);
      const tri = at(triGeo, neon(), s * 0.353, 0.25, 0.02); tri.rotation.y = s * Math.PI / 2; g.add(tri);
    }
    const boom = new T.CatmullRomCurve3([V3(0.33, 0.21, 0.07), V3(0.3, 0.13, 0.2), V3(0.18, 0.08, 0.3), V3(0.08, 0.08, 0.32)]);
    g.add(new T.Mesh(new T.TubeGeometry(boom, 24, 0.0075, 8, false), black()));
    g.add(at(new T.SphereGeometry(0.014, 12, 10), black(), 0.33, 0.21, 0.07));
    const foam = at(new T.SphereGeometry(0.024, 14, 10), black('#2a2d31'), 0.07, 0.08, 0.322); foam.scale.set(1.25, 1, 1); g.add(foam);
    const mute = boom.getPoint(0.42).add(V3(0, 0.009, 0));
    g.add(at(new T.SphereGeometry(0.0045, 8, 6), neon('#ff3b3b'), mute.x, mute.y, mute.z));
    return g;
  }

  // 산타 모자
  function santa(){
    const g = new T.Group(), red = std('#d4262f', { roughness: 0.8 }), fur = std('#fbf8f2', { roughness: 1 });
    const h = new T.Group(); h.position.set(0, 0.36, 0.03); h.rotation.x = -0.12; g.add(h);
    const shade = (k, x, y, z) => k.setScalar(0.9 + 0.1 * noise(x * 70, y * 70, z * 70));
    const brim = at(paint(bump(new T.TorusGeometry(0.245, 0.056, 14, 60), 0.0075, 95), shade), fur); brim.rotation.x = Math.PI / 2; h.add(brim);
    const spine = new T.CatmullRomCurve3([V3(0, 0, 0), V3(0, 0.12, 0), V3(0.025, 0.24, 0), V3(0.1, 0.32, 0), V3(0.2, 0.32, 0), V3(0.265, 0.24, 0)]);
    h.add(new T.Mesh(sweep(spine, (t, a) => (0.236 * Math.pow(1 - t, 1.25) + 0.022) * (1 + 0.035 * t * Math.sin(a * 5 + t * 9)), 40, 32), red));
    h.add(at(paint(bump(new T.SphereGeometry(0.058, 22, 16), 0.008, 120), shade), fur, 0.272, 0.215, 0));
    return g;
  }

  // 떡상 제트팩 (fires are part 'fl' for ITEM_FX)
  function jetpack(){
    const g = new T.Group();
    const red = hex => std(hex || '#d8343a', { roughness: 0.38, metalness: 0.15 });
    const metal = hex => std(hex, { metalness: 0.6, roughness: 0.35 });   // same look as the coin edge: bakes together
    const SILVER = '#e2e7ed', GUN = '#2b2f33';
    const fire = new T.MeshBasicMaterial({ map: ramp([[0, '#ffffff'], [0.3, '#d8d8d8'], [0.65, '#787878'], [1, '#000000']]),
      transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
    const glow = glowSprite('#ff8a2a', 0.55);
    const mod = new T.Group(); mod.position.set(0, 0.95, -0.265); mod.rotation.x = 0.08; g.add(mod);
    mod.add(new T.Mesh(roundBox(0.23, 0.29, 0.13, 0.07, 0.025), red()));
    mod.add(new T.Mesh(roundBox(0.064, 0.272, 0.136, 0.028, 0.01, 2, 6), red('#f2f0ea')));
    const c = coin(0.04, 0.012); c.rotation.y = Math.PI; c.position.set(0, 0.062, -0.073); mod.add(c);
    mod.add(at(new T.TorusGeometry(0.041, 0.0065, 8, 32), COIN_EDGE, 0, 0.062, -0.073));
    mod.add(at(upTri(0.044, 0.036, 0.006), red(), 0, -0.018, -0.07));
    for (let i = 0; i < 3; i++) mod.add(at(new T.BoxGeometry(0.1, 0.009, 0.006), metal(GUN), 0, -0.07 - i * 0.018, -0.069));
    for (const x of [-0.07, 0.07]) for (const y of [-0.1, 0.1]) mod.add(at(new T.SphereGeometry(0.0085, 8, 6), metal(GUN), x, y, -0.065));
    const finShape = new T.Shape();
    finShape.moveTo(0, -0.02); finShape.lineTo(0.03, -0.07); finShape.lineTo(0.05, -0.13); finShape.lineTo(0.05, -0.158); finShape.lineTo(0.036, -0.158); finShape.lineTo(0, -0.128); finShape.closePath();
    const finGeo = new T.ExtrudeGeometry(finShape, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 1 });
    finGeo.translate(0.056, 0, -0.003);
    const tri = upTri(0.026, 0.022, 0.004), YEL = lin('#ffc04a'), ORG = lin('#ff5a14'), HOT = lin('#fff4d6');
    const outerGeo = paint(lathe([[0.03, -0.15], [0.043, -0.2], [0.049, -0.235], [0.047, -0.27], [0.038, -0.32], [0.024, -0.37], [0.01, -0.41], [0, -0.43]], 16),
      (k, x, y) => k.copy(YEL).lerp(ORG, Math.min(1, Math.max(0, (-0.17 - y) / 0.18))));
    const coreGeo = paint(lathe([[0.022, -0.15], [0.029, -0.2], [0.027, -0.235], [0.018, -0.27], [0.008, -0.3], [0, -0.315]], 12), k => k.copy(HOT));
    for (const s of [-1, 1]){
      g.add(at(roundBox(0.17, 0.066, 0.05, 0.026, 0.012, 2, 6), red(), 0.185 * s, 0.94, -0.268));   // arm
      const b = new T.Group(); b.position.set(0.29 * s, 0.93, -0.268); b.rotation.z = 0.07 * s; g.add(b);
      b.add(at(new T.CylinderGeometry(0.06, 0.06, 0.23, 20), metal(SILVER), 0, -0.015, 0));
      b.add(new T.Mesh(lathe([[0.06, 0.1], [0.0595, 0.125], [0.056, 0.15], [0.049, 0.175], [0.038, 0.198], [0.024, 0.217], [0.01, 0.23], [0, 0.234]], 20), red()));
      b.add(at(new T.CylinderGeometry(0.0615, 0.0615, 0.034, 20), red('#f2f0ea'), 0, 0.08, 0));
      b.add(at(tri, red(), 0, 0.08, -0.064));
      const side = at(tri, red(), 0.064 * s, 0.08, 0); side.rotation.y = Math.PI / 2; b.add(side);
      b.add(at(new T.CylinderGeometry(0.0635, 0.0635, 0.018, 20), metal(GUN), 0, 0.01, 0));
      b.add(at(new T.CylinderGeometry(0.061, 0.05, 0.016, 20), metal(GUN), 0, -0.138, 0));
      b.add(new T.Mesh(lathe([[0.049, -0.214], [0.05, -0.206], [0.046, -0.19], [0.04, -0.17], [0.035, -0.146], [0.026, -0.146], [0.03, -0.17], [0.036, -0.19], [0.041, -0.207], [0.043, -0.214], [0.049, -0.214]], 20), metal(GUN)));
      for (let k = 0; k < 3; k++){
        const f = new T.Mesh(finGeo, red()); f.rotation.y = (s > 0 ? 0 : Math.PI) + Math.PI / 3 + k * Math.PI * 2 / 3; b.add(f);
      }
      const outer = new T.Mesh(outerGeo, fire), core = new T.Mesh(coreGeo, fire);
      outer.userData.part = core.userData.part = 'fl';
      b.add(outer, core, sprite(glow, V3(0, -0.26, 0), FX.jetGlow));
    }
    for (const s of [-1, 1]){
      const pts = [[0.08, 1.04, -0.2], [0.1, 1.0, -0.06], [0.105, 0.95, 0.09], [0.11, 0.84, 0.165], [0.12, 0.7, 0.16], [0.14, 0.62, 0.08], [0.16, 0.66, -0.12], [0.11, 0.79, -0.21]].map(([x, y, z]) => V3(x * s, y, z));
      g.add(new T.Mesh(strap(pts, 0.036, 0.008, V3(0, 0.72, -0.05)), metal('#1a1f1c')));
      const bk = at(new T.BoxGeometry(0.046, 0.03, 0.012), metal(SILVER), 0.115 * s, 0.76, 0.172); bk.rotation.x = -0.25; g.add(bk);
    }
    return g;
  }

  // 존버 피켓 (both faces share picketTex)
  function picket(){
    const g = new T.Group(), W = 0.36, Hh = 0.25;
    g.add(at(new T.CylinderGeometry(0.012, 0.012, 0.56, 10), std('#b98a55', { roughness: 0.8 }), 0, 0.17, -0.012));
    g.add(at(new T.BoxGeometry(W, Hh, 0.012), std('#e9dcc0', { roughness: 0.95 }), 0, 0.55, 0));
    const face = new T.MeshStandardMaterial({ map: picketTex(), roughness: 0.85 }), geo = new T.PlaneGeometry(W - 0.008, Hh - 0.008);
    g.add(at(geo, face, 0, 0.55, 0.0068));
    const back = at(geo, face, 0, 0.55, -0.0068); back.rotation.y = Math.PI; g.add(back);
    return g;
  }

  // 꽃목걸이
  function lei(){
    const g = new T.Group(), cols = ['#ff7aa8', '#ffd54a', '#ffffff', '#ff9a3c', '#c58bff'];
    const leaf = std('#4cbf5a', { roughness: 0.7 }), mid = std('#f2b61f');
    const petal = ball(1, 8, 6), dot = ball(1, 6, 4), n = 18, r = 0.026;
    for (let k = 0; k < n; k++){
      const t = k / n * Math.PI * 2, fr = (1 + Math.cos(t)) / 2;   // fr: 1 at the front
      const p = V3(Math.sin(t) * (0.165 + 0.01 * fr), 0.905 - 0.13 * fr * fr, 0.02 + Math.cos(t) * (0.15 + 0.02 * fr));
      const f = new T.Group(); f.position.copy(p); f.lookAt(p.clone().add(V3(Math.sin(t), 0.25 * fr, Math.cos(t)).normalize()));
      const pm = std(cols[k % cols.length], { roughness: 0.6 });
      for (let j = 0; j < 5; j++){
        const b = j / 5 * Math.PI * 2, q = at(petal, pm, Math.cos(b) * r, Math.sin(b) * r, 0);
        q.scale.set(r, r, r * 0.45); f.add(q);
      }
      const c = at(dot, mid, 0, 0, r * 0.25); c.scale.setScalar(r * 0.5); f.add(c);
      g.add(f);
      const l = at(dot, leaf); l.scale.set(0.022, 0.009, 0.012);
      l.position.copy(p).add(V3(Math.cos(t) * 0.02, -0.012, -Math.sin(t) * 0.02)); l.rotation.y = t; g.add(l);
    }
    return g;
  }

  // 황금 왕관: 8 points (tall/short alternating) with pearls, two arches over velvet to an orb, engraved band,
  // gem settings, three twinkles (ITEM_FX). Kept light (icosahedron beads, few rings)
  function crown(){
    const g = new T.Group(), c = new T.Group(); c.position.set(0, 0.385, 0.03); c.rotation.set(-0.06, 0, 0.07); g.add(c);
    const N = 8, R0 = 0.212, R1 = 0.248, Hc = 0.2, BAND = 0.072, TOP = 0.236, rAt = y => R0 + (R1 - R0) * y / Hc;
    const gold = std('#f6c64e', { metalness: 0.6, roughness: 0.22, emissive: lin('#5a3a00'), side: T.DoubleSide });
    const pearl = std('#fbf5ea', { roughness: 0.2, metalness: 0.08, emissive: lin('#2e2a22') });
    const ruby = gem('#ff2a3d', '#7a0012'), saph = gem('#3a74ff', '#0a1f6e'), emer = gem('#22d47f', '#044a24'), dia = gem('#ffffff', '#7fa8e0');
    const facet = new T.SphereGeometry(1, 8, 5), beadGeo = bead(), pearlGeo = bead(1);
    const dot = (mat, r, x, y, z, to) => { const m = at(beadGeo, mat, x, y, z); m.scale.setScalar(r); (to || c).add(m); return m; };
    // wall: open cone, each column pulled up to the point profile
    const edge = a => {
      const u = a / (Math.PI * 2) * N, k = Math.round(u), d = Math.min(1, Math.abs(u - k) * 2);
      return BAND + ((k % 2 === 0 ? Hc : Hc * 0.72) - BAND) * Math.pow(1 - d, 1.8);
    };
    const wall = new T.CylinderGeometry(R1, R0, Hc, 160, 1, true, Math.PI, Math.PI * 2); wall.translate(0, Hc / 2, 0);
    const wp = wall.attributes.position;
    for (let i = 0; i < wp.count; i++){
      const a = Math.atan2(wp.getX(i), wp.getZ(i)), y = wp.getY(i) / Hc * edge(a), r = rAt(y);
      wp.setXYZ(i, Math.sin(a) * r, y, Math.cos(a) * r);
    }
    wall.computeVertexNormals(); c.add(new T.Mesh(wall, gold));
    // engraved band: scrolls either side of a dot, one per eighth
    const bandTex = canvasTexOf(1024, 64, (x, w, h) => {
      const gr = x.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#ffe39a'); gr.addColorStop(0.5, '#f4c24c'); gr.addColorStop(1, '#c48a1c');
      x.fillStyle = gr; x.fillRect(0, 0, w, h);
      const seg = w / 8;
      const scroll = (m, dir) => {
        x.beginPath(); x.moveTo(m, h / 2);
        x.bezierCurveTo(m + dir * seg * 0.12, h * 0.12, m + dir * seg * 0.3, h * 0.12, m + dir * seg * 0.3, h * 0.45);
        x.bezierCurveTo(m + dir * seg * 0.3, h * 0.66, m + dir * seg * 0.2, h * 0.7, m + dir * seg * 0.17, h * 0.56); x.stroke();
        x.beginPath(); x.moveTo(m, h / 2);
        x.bezierCurveTo(m + dir * seg * 0.1, h * 0.86, m + dir * seg * 0.24, h * 0.9, m + dir * seg * 0.36, h * 0.74); x.stroke();
      };
      for (const [col, lw, d] of [['#8a5a12', 3, 0], ['#fff1b8', 1, -0.75]]){
        x.strokeStyle = col; x.lineWidth = lw; x.save(); x.translate(d, d);
        for (let j = 0; j < 8; j++){
          const m = j * seg + seg / 2;
          scroll(m, -1); scroll(m, 1);
          x.beginPath(); x.arc(m, h / 2, 2.5, 0, Math.PI * 2); x.stroke();
        }
        x.restore();
      }
      x.fillStyle = '#8a5a12'; x.fillRect(0, 0, w, 2); x.fillRect(0, h - 2, w, 2);
    });
    const band = new T.Mesh(new T.CylinderGeometry(rAt(BAND) + 0.0016, R0 + 0.0016, BAND, 160, 1, true, Math.PI, Math.PI * 2),
      new T.MeshStandardMaterial({ color: '#ffffff', map: bandTex, bumpMap: bandTex, bumpScale: 0.006, metalness: 0.6, roughness: 0.26, emissive: lin('#4a3000') }));
    band.position.y = BAND / 2; c.add(band);
    const rim = new T.Mesh(new T.TorusGeometry(R0 + 0.003, 0.008, 6, 48), gold); rim.rotation.x = Math.PI / 2; rim.position.y = 0.006; c.add(rim);
    for (let i = 0; i < 44; i++){ const a = (i + 0.5) / 44 * Math.PI * 2; dot(gold, 0.0074, Math.sin(a) * (R0 + 0.009), 0.006, Math.cos(a) * (R0 + 0.009)); }
    for (let i = 0; i < 40; i++){ const a = (i + 0.5) / 40 * Math.PI * 2, r = rAt(BAND) + 0.006; dot(pearl, 0.0062, Math.sin(a) * r, BAND + 0.002, Math.cos(a) * r); }
    // velvet cap, arches with pearls
    const velvet = new T.Mesh(new T.SphereGeometry(1, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), std('#8c0f27', { roughness: 0.92 }));
    velvet.scale.set(R0 - 0.006, 0.135, R0 - 0.006); velvet.position.y = 0.012; c.add(velvet);
    const rb = rAt(BAND) - 0.008, archAt = t => V3(Math.cos(t) * rb, BAND + (TOP - BAND) * Math.sin(t), 0);
    const archGeo = new T.TubeGeometry(new T.CatmullRomCurve3(Array.from({ length: 25 }, (_, i) => archAt(i / 24 * Math.PI))), 32, 0.0095, 6, false);
    for (const turn of [0, Math.PI / 2]){
      const arch = new T.Group(); arch.rotation.y = turn; c.add(arch);
      arch.add(new T.Mesh(archGeo, gold));
      for (let i = 1; i < 12; i++){
        if (i === 6) continue;   // the orb sits there
        const t = i / 12 * Math.PI, q = archAt(t), nrm = V3(Math.cos(t) / rb, Math.sin(t) / (TOP - BAND), 0).normalize();
        dot(pearl, 0.0062, q.x + nrm.x * 0.011, q.y + nrm.y * 0.011, 0, arch);
      }
    }
    const orb = new T.Group(); orb.position.set(0, TOP + 0.024, 0); c.add(orb);
    orb.add(at(ball(0.023, 16, 12), gold), at(new T.TorusGeometry(0.023, 0.004, 6, 24).rotateX(Math.PI / 2), gold));
    orb.add(at(new T.ExtrudeGeometry(starShape(0.022, 0.009), { depth: 0.006, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.0015, bevelSegments: 1 }), gold, 0, 0.042, -0.004));
    // pearls on the points, gems in settings
    const tw = [[0, TOP + 0.066, 0.02, 0.9]];
    for (let k = 0; k < N; k++){
      const a = k / N * Math.PI * 2, tall = k % 2 === 0, tp = tall ? Hc : Hc * 0.72, rt = rAt(tp);
      dot(gold, 0.0105, Math.sin(a) * (rt + 0.001), tp + 0.003, Math.cos(a) * (rt + 0.001));
      const pp = at(pearlGeo, pearl, Math.sin(a) * rt, tp + 0.017, Math.cos(a) * rt); pp.scale.setScalar(tall ? 0.0175 : 0.0145); c.add(pp);
      const yb = BAND / 2, rs = rAt(yb) + 0.005, big = k === 0, W = big ? 0.033 : 0.019, Hg = big ? 0.027 : 0.017;
      const mount = new T.Group(); mount.position.set(Math.sin(a) * rs, yb, Math.cos(a) * rs); mount.rotation.y = a; c.add(mount);
      const stoneMesh = at(facet, big ? ruby : k % 2 ? saph : emer, 0, 0, 0.003);
      stoneMesh.scale.set(W, Hg, big ? 0.015 : 0.01); stoneMesh.rotation.z = Math.PI / 10; mount.add(stoneMesh);
      const bezel = new T.Mesh(new T.TorusGeometry(1, 0.15, 4, 16), gold); bezel.scale.set(W + 0.003, Hg + 0.003, 0.03); mount.add(bezel);
      if (big) for (const q of [0.25, 0.75, 1.25, 1.75]) dot(gold, 0.0045, Math.cos(q * Math.PI) * (W + 0.002), Math.sin(q * Math.PI) * (Hg + 0.002), 0.008, mount);   // claws
      const yd = BAND + (tall ? 0.052 : 0.03), rd = rAt(yd) + 0.003;
      const small = new T.Group(); small.position.set(Math.sin(a) * rd, yd, Math.cos(a) * rd); small.rotation.y = a; c.add(small);
      const s2 = at(facet, tall ? dia : ruby, 0, 0, 0.002); s2.scale.set(tall ? 0.012 : 0.0085, tall ? 0.012 : 0.0085, 0.006); small.add(s2);
      small.add(new T.Mesh(new T.TorusGeometry(tall ? 0.0135 : 0.0098, 0.0025, 3, 12), gold));
      if (big) tw.push([Math.sin(a) * (rs + 0.03), yb + 0.012, Math.cos(a) * (rs + 0.03), 1.25]);
      if (k === 2) tw.push([Math.sin(a) * (rd + 0.02), yd, Math.cos(a) * (rd + 0.02), 0.75]);
    }
    const twMat = twinkle('#fff4cf');
    for (const [x, y, z, k] of tw) c.add(sprite(twMat, V3(x, y, z), 0.13 * k));
    return g;
  }

  // 상한가 검: ridged steel blade glowing red-hot at the foot, ▲ runes in a glowing core, gold collar/guard/pommel with
  // rubies, wound red grip; sparks + tip twinkle tagged for ITEM_FX (material userData spark / tw)
  function sword(){
    const o = new T.Group(), s = new T.Group(); s.rotation.z = FX.swordLean; s.scale.setScalar(1.2); o.add(s);
    const gold = std('#f6c64e', { metalness: 0.6, roughness: 0.22, emissive: lin('#5a3a00') }), ruby = gem('#ff2a3d', '#7a0012'), facet = new T.SphereGeometry(1, 8, 5);
    // blade: 4 faces (edge→ridge) per row; u across, v up
    const BL = 0.68, B0 = 0.094, TH = 0.0085, n = 36, pos = [], uv = [], idx = [];
    const half = t => t < 0.8 ? 0.032 - 0.008 * t / 0.8 : 0.024 * Math.pow(Math.max(0, 1 - (t - 0.8) / 0.2), 0.85);
    const thick = t => t < 0.8 ? TH : TH * Math.max(0, 1 - (t - 0.8) / 0.2);
    for (let i = 0; i <= n; i++){
      const t = i / n, y = B0 + BL * t, w = half(t), d = thick(t);
      pos.push(-w, y, 0, 0, y, d, w, y, 0, 0, y, -d); uv.push(0, t, 0.5, t, 1, t, 0.5, t);
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++){
      const a = i * 4 + j, b = i * 4 + (j + 1) % 4;
      idx.push(a, b, b + 4, a, b + 4, a + 4);
    }
    const blade = new T.BufferGeometry();
    blade.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); blade.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    blade.setIndex(idx); blade.computeVertexNormals();
    const heat = ramp([[0, '#ff7a40'], [0.14, '#e0301a'], [0.42, '#5a0a04'], [0.66, '#000000'], [1, '#000000']]);
    s.add(new T.Mesh(blade, new T.MeshStandardMaterial({ color: lin('#eef2f7'), metalness: 0.72, roughness: 0.15, flatShading: true, emissive: '#ffffff', emissiveMap: heat, side: T.DoubleSide })));
    const core = canvasTexOf(32, 512, (x, w, h) => {
      const lg = x.createLinearGradient(0, 0, w, 0);
      lg.addColorStop(0, 'rgba(255,40,20,0)'); lg.addColorStop(0.35, 'rgba(255,60,30,0.9)'); lg.addColorStop(0.5, 'rgba(255,200,170,1)');
      lg.addColorStop(0.65, 'rgba(255,60,30,0.9)'); lg.addColorStop(1, 'rgba(255,40,20,0)');
      x.fillStyle = lg; x.fillRect(0, 0, w, h);
      x.fillStyle = '#ffe6d6'; x.shadowColor = '#ff3a1a'; x.shadowBlur = 5;
      for (let y = 65; y < h - 80; y += 60){ x.beginPath(); x.moveTo(w / 2, y); x.lineTo(w / 2 + 11, y + 17); x.lineTo(w / 2 - 11, y + 17); x.closePath(); x.fill(); }
      x.shadowBlur = 0; x.globalCompositeOperation = 'destination-in';
      const fade = x.createLinearGradient(0, h, 0, 0);
      fade.addColorStop(0, 'rgba(255,255,255,1)'); fade.addColorStop(0.75, 'rgba(255,255,255,0.85)'); fade.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = fade; x.fillRect(0, 0, w, h);
    });
    const coreMat = new T.MeshBasicMaterial({ map: core, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
    for (const z of [1, -1]) s.add(at(new T.PlaneGeometry(0.02, BL * 0.78), coreMat, 0, B0 + BL * 0.39 + 0.01, z * (TH + 0.0007)));
    // close glow: two crossed soft planes
    const glowTex = canvasTexOf(64, 256, (x, w, h) => {
      for (let i = 0; i < w; i++){
        const u = (i + 0.5) / w - 0.5, k = Math.exp(-u * u / 0.018), gr = x.createLinearGradient(0, h, 0, 0);
        gr.addColorStop(0, 'rgba(255,255,255,' + k + ')'); gr.addColorStop(0.55, 'rgba(255,255,255,' + k * 0.55 + ')'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = gr; x.fillRect(i, 0, 1, h);
      }
    });
    const glowMat = new T.MeshBasicMaterial({ map: glowTex, color: lin('#ff2a14'), transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
    for (const r of [0, Math.PI / 2]){ const m = at(new T.PlaneGeometry(0.18, BL * 1.04), glowMat, 0, B0 + BL * 0.5, 0); m.rotation.y = r; s.add(m); }
    // collar with a red ▲ each side
    s.add(at(roundBox(0.058, 0.034, 0.024, 0.008, 0.004, 2, 6), gold, 0, B0 + 0.012, 0));
    const tri = upTri(0.034, 0.026, 0.004);
    for (const z of [1, -1]) s.add(at(tri, ruby, 0, B0 + 0.012, z * 0.014));
    // guard
    const guard = new T.Group(); guard.position.y = 0.072; s.add(guard);
    guard.add(new T.Mesh(roundBox(0.078, 0.04, 0.04, 0.014, 0.007, 2, 6), gold));
    for (const z of [1, -1]){
      const gm = at(facet, ruby, 0, 0, z * 0.021); gm.scale.set(0.015, 0.012, 0.007); guard.add(gm);
      const bz = new T.Mesh(new T.TorusGeometry(1, 0.17, 4, 20), gold); bz.scale.set(0.017, 0.014, 0.025); bz.position.z = z * 0.02; guard.add(bz);
    }
    for (const sx of [-1, 1]){
      const cur = new T.CatmullRomCurve3([V3(0.032 * sx, 0, 0), V3(0.08 * sx, 0.002, 0), V3(0.116 * sx, 0.011, 0), V3(0.136 * sx, 0.027, 0)]);
      guard.add(new T.Mesh(sweep(cur, t => 0.0125 - 0.003 * t, 20, 8), gold));
      const tip = cur.getPointAt(1).addScaledVector(cur.getTangentAt(1), 0.008);
      guard.add(at(ball(0.0145, 12, 9), gold, tip.x, tip.y, 0));
      for (const z of [1, -1]){ const gm = at(facet, ruby, tip.x, tip.y, z * 0.0112); gm.scale.set(0.0088, 0.0088, 0.0045); guard.add(gm); }
    }
    // grip, ferrules, pommel
    const gripTex = canvasTexOf(64, 256, (x, w, h) => {
      x.fillStyle = '#7a1622'; x.fillRect(0, 0, w, h);
      x.strokeStyle = 'rgba(0,0,0,0.35)'; x.lineWidth = 5;
      for (let y = -w; y < h + w; y += 26){ x.beginPath(); x.moveTo(0, y + 6); x.lineTo(w, y + w * 0.55 + 6); x.stroke(); }
      x.strokeStyle = '#f0c050'; x.lineWidth = 4;
      for (let y = -w; y < h + w; y += 26){ x.beginPath(); x.moveTo(0, y); x.lineTo(w, y + w * 0.55); x.stroke(); }
    });
    s.add(at(new T.CylinderGeometry(0.0175, 0.0195, 0.122, 16), new T.MeshStandardMaterial({ map: gripTex, roughness: 0.6 }), 0, -0.008, 0));
    for (const y of [0.054, -0.07]) s.add(at(new T.TorusGeometry(0.019, 0.005, 6, 20).rotateX(Math.PI / 2), gold, 0, y, 0));
    const pommel = at(ball(1, 16, 12), gold, 0, -0.094, 0); pommel.scale.set(0.029, 0.025, 0.022); s.add(pommel);
    for (const z of [1, -1]){ const gm = at(facet, ruby, 0, -0.094, z * 0.02); gm.scale.set(0.012, 0.012, 0.006); s.add(gm); }
    s.add(at(ball(0.008, 10, 8), gold, 0, -0.123, 0));
    // sparks, foot glow, tip twinkle
    const spark = glowSprite('#ffb04a', 0.95); spark.userData.spark = true;
    for (const [x, y, k] of [[0.05, 0.22, 0.03], [-0.045, 0.4, 0.026], [0.04, 0.58, 0.022]]) s.add(sprite(spark, V3(x, y, 0.01), k));
    s.add(sprite(glowSprite('#ff5a2a', 0.35), V3(0, B0 + 0.05, 0), 0.2));
    const tw = twinkle('#fff0e6'); tw.userData.tw = true;
    s.add(sprite(tw, V3(0, B0 + BL + 0.01, 0.01), 0.16));
    return o;
  }

  return { 4: bouquet, 5: wand, 6: guitar, 7: violin, 8: lantern, 9: rod, 10: piggy, 11: backpack, 12: cape, 13: scarf,
    14: headset, 15: santa, 16: jetpack, 17: picket, 18: lei, 19: crown, 20: sword };
}

// ---------------------------------------------------------------------------------------------------------------
// bakeItem: merge a model's many meshes into one mesh per "look" (materials that differ only in colour share one,
// the colour moved into vertex colours). Transforms are baked in; sprites stay sprites; meshes tagged
// userData.part stay separate so ITEM_FX / outfit rules can address them.
const lookKey = m => [m.type, m.roughness, m.metalness, m.emissive ? m.emissive.getHexString() + ':' + m.emissiveIntensity : '',
  m.map ? m.map.uuid : '', m.side, m.transparent, m.opacity, m.flatShading, m.blending, m.depthWrite].join('|');

function bakeItem(root){
  const wp = new T.Vector3(), wq = new T.Quaternion(), ws = new T.Vector3();
  root.updateMatrixWorld(true);
  const looks = new Map(), out = new T.Group(), scratch = [];
  root.traverse(o => {
    if (o.isSprite){
      o.matrixWorld.decompose(wp, wq, ws);
      const sp = new T.Sprite(o.material); sp.position.copy(wp); sp.scale.set(ws.x, ws.y, 1); out.add(sp);
      return;
    }
    if (!o.isMesh) return;
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    geo.applyMatrix4(o.matrixWorld); scratch.push(geo);
    const count = geo.attributes.position.count, multi = Array.isArray(o.material);
    const ranges = multi && geo.groups.length ? geo.groups : [{ start: 0, count, materialIndex: 0 }];
    for (const r of ranges){
      const mat = multi ? o.material[r.materialIndex] : o.material;
      if (!mat) continue;
      const part = o.userData.part || '', key = part + '#' + lookKey(mat);
      let look = looks.get(key);
      if (!look) looks.set(key, look = { mat, part, pieces: [], n: 0 });
      const len = Math.min(r.count, count - r.start);
      look.pieces.push([geo, r.start, len, mat.color]); look.n += len;
    }
  });
  for (const look of looks.values()){
    const pos = new Float32Array(look.n * 3), nor = new Float32Array(look.n * 3), uv = new Float32Array(look.n * 2), col = new Float32Array(look.n * 3);
    let k = 0;
    for (const [geo, start, len, c] of look.pieces){
      const A = geo.attributes;
      pos.set(A.position.array.subarray(start * 3, (start + len) * 3), k * 3);
      if (A.normal) nor.set(A.normal.array.subarray(start * 3, (start + len) * 3), k * 3);
      if (A.uv) uv.set(A.uv.array.subarray(start * 2, (start + len) * 2), k * 2);
      const vc = A.color;
      for (let i = 0; i < len; i++){
        const j = (k + i) * 3;
        const r = vc ? vc.getX(start + i) : 1, g = vc ? vc.getY(start + i) : 1, b = vc ? vc.getZ(start + i) : 1;
        col[j] = c.r * r; col[j + 1] = c.g * g; col[j + 2] = c.b * b;
      }
      k += len;
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('normal', new T.BufferAttribute(nor, 3));
    geo.setAttribute('uv', new T.BufferAttribute(uv, 2)); geo.setAttribute('color', new T.BufferAttribute(col, 3));
    const mat = look.mat.clone(); mat.color.setRGB(1, 1, 1); mat.vertexColors = true;
    const mesh = new T.Mesh(geo, mat); mesh.userData.part = look.part; out.add(mesh);
  }
  for (const geo of scratch) geo.dispose();
  root.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// 존버 피켓 face: one texture shared by every copy (G.picketTex0), redrawn by the HUD once web fonts load
function drawPicket(cv){
  const x = cv.getContext('2d'), w = cv.width, h = cv.height;
  x.fillStyle = '#fbf6ea'; x.fillRect(0, 0, w, h);
  x.lineWidth = 14; x.strokeStyle = '#e8343f'; x.strokeRect(14, 14, w - 28, h - 28);
  x.fillStyle = '#1d1d1f'; x.font = '700 190px ' + G.UI; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText('존버', w / 2, h / 2 + 6, w - 80);
}
function picketTex(){
  if (!G.picketTex0){
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 352;
    drawPicket(cv);
    G.picketTex0 = G.canvasTex(cv);
  }
  return G.picketTex0;
}

// each item is built + baked once (first ant to need it), then cloned; l / r: hand targets for two-handed items
let kit = null;
const templates = {};
function itemTpl(id){
  if (templates[id]) return templates[id];
  kit = kit || makeItemKit();
  const root = kit[id](), u = root.userData;
  return (templates[id] = { obj: bakeItem(root), l: u.l || null, r: u.r || null });
}

// reassigned shared values live on G only (set here too so they exist even before init runs)
Object.assign(G, { itemTpl, drawPicket, picketTex0: null, avatarSeq: 0 });

export function init(){
  if (G.picketTex0 === undefined) G.picketTex0 = null;
  if (typeof G.avatarSeq !== 'number') G.avatarSeq = 0;
}

// for tests / tooling only (not part of the shared namespace)
export { makeItemKit, bakeItem };
