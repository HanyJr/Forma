(() => {
  // src/anim/figure.ts
  var SEG = { torso: 54, neck: 9, head: 11, thigh: 45, shin: 43, foot: 16, upper: 31, fore: 28 };
  var rad = (d) => d * Math.PI / 180;
  var dir = (a, len) => [Math.cos(rad(a)) * len, Math.sin(rad(a)) * len];
  function fk(p) {
    const j = {};
    const add = (a2, b) => [a2[0] + b[0], a2[1] + b[1]];
    j.hip = [0, 0];
    if (p.line !== void 0) p = { ...p, thigh: p.torso + 180 + p.line, shin: p.torso + 180 + p.line, thigh2: p.torso + 180 + p.line, shin2: p.torso + 180 + p.line };
    j.knee = add(j.hip, dir(p.thigh, SEG.thigh));
    j.ankle = add(j.knee, dir(p.shin, SEG.shin));
    j.toe = add(j.ankle, dir(p.foot ?? -20, SEG.foot));
    j.knee2 = add(j.hip, dir(p.thigh2 ?? p.thigh, SEG.thigh));
    j.ankle2 = add(j.knee2, dir(p.shin2 ?? p.shin, SEG.shin));
    j.toe2 = add(j.ankle2, dir(p.foot2 ?? p.foot ?? -20, SEG.foot));
    j.shoulder = add(j.hip, dir(p.torso, SEG.torso));
    j.head = add(j.shoulder, dir(p.neck ?? p.torso, SEG.neck + SEG.head));
    j.elbow = add(j.shoulder, dir(p.upper, SEG.upper));
    j.wrist = add(j.elbow, dir(p.fore, SEG.fore));
    j.elbow2 = add(j.shoulder, dir(p.upper2 ?? p.upper, SEG.upper));
    j.wrist2 = add(j.elbow2, dir(p.fore2 ?? p.fore, SEG.fore));
    const a = j[p.anchor];
    const dx = p.ax - a[0], dy = p.ay - a[1];
    for (const k of Object.keys(j)) j[k] = [j[k][0] + dx, j[k][1] + dy];
    const w = p.ik2w ?? 0;
    if (w > 0 && p.ik2x !== void 0 && p.ik2y !== void 0) {
      const hip = j.hip;
      const tx = p.ik2x - hip[0], ty = p.ik2y - hip[1];
      let d = Math.hypot(tx, ty);
      const l1 = SEG.thigh, l2 = SEG.shin;
      d = Math.min(d, l1 + l2 - 0.01);
      const base = Math.atan2(ty, tx);
      const a2 = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
      const kneeAng = base + a2;
      const knee = [hip[0] + Math.cos(kneeAng) * l1, hip[1] + Math.sin(kneeAng) * l1];
      const ankle = [hip[0] + Math.cos(base) * d, hip[1] + Math.sin(base) * d];
      const L = (u, v) => [u[0] + (v[0] - u[0]) * w, u[1] + (v[1] - u[1]) * w];
      j.knee2 = L(j.knee2, knee);
      j.ankle2 = L(j.ankle2, ankle);
      j.toe2 = add(j.ankle2, dir(p.foot2 ?? p.foot ?? -20, SEG.foot));
    }
    return j;
  }
  function applySolve(p, s) {
    let lo = s.lo, hi = s.hi;
    const f = (v) => fk({ ...p, [s.param]: v })[s.joint][1] - s.y;
    let flo = f(lo);
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      const fm = f(mid);
      if (Math.sign(fm) === Math.sign(flo)) {
        lo = mid;
        flo = fm;
      } else hi = mid;
    }
    return { ...p, [s.param]: (lo + hi) / 2 };
  }
  function solvePose(p) {
    let q = p;
    if (q.solve) q = applySolve(q, q.solve);
    if (q.solve2) q = applySolve(q, q.solve2);
    return fk(q);
  }
  var easeFns = {
    inout: (t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2,
    out: (t) => 1 - (1 - t) * (1 - t),
    in: (t) => t * t,
    linear: (t) => t
  };
  function lerpPose(a, b, k) {
    const out = { ...b };
    for (const key of Object.keys(b)) {
      const va = a[key], vb = b[key];
      if (typeof va === "number" && typeof vb === "number") {
        let d = vb - va;
        out[key] = va + d * k;
      }
    }
    return out;
  }
  function totalDuration(anim) {
    return anim.frames.reduce((s, f) => s + f.t, 0);
  }
  function sample(anim, time) {
    const total = totalDuration(anim);
    let t = (time % total + total) % total;
    const fr = anim.frames;
    for (let i = 0; i < fr.length; i++) {
      if (t <= fr[i].t) {
        const prev = fr[(i - 1 + fr.length) % fr.length];
        const k = fr[i].t === 0 ? 1 : t / fr[i].t;
        const e = easeFns[fr[i].ease ?? "inout"](k);
        const same = JSON.stringify(prev.pose) === JSON.stringify(fr[i].pose);
        return {
          pose: lerpPose(prev.pose, fr[i].pose, e),
          label: fr[i].label ?? prev.label,
          phase: i,
          concentric: !!fr[i].con
        };
      }
      t -= fr[i].t;
    }
    return { pose: fr[0].pose, label: fr[0].label, phase: 0, concentric: false };
  }
  var DEFAULT_THEME = {
    bg: "#0b0d12",
    floor: "rgba(255,255,255,0.08)",
    body: "#e9edf5",
    bodyFar: "#7d8698",
    skin: "#cfd6e4",
    accent: "#c6ff3d",
    accent2: "#2de2c5",
    metal: "#9aa3b5",
    plate: "#3a4152",
    text: "#e9edf5"
  };
  var MUSCLE_SEGMENTS = {
    chest: ["torsoFront"],
    back: ["torsoBack"],
    lats: ["torsoBack"],
    traps: ["neck"],
    frontDelts: ["shoulder"],
    sideDelts: ["shoulder"],
    rearDelts: ["shoulder"],
    biceps: ["upper"],
    triceps: ["upper"],
    forearms: ["fore"],
    quads: ["thigh"],
    hamstrings: ["thigh"],
    glutes: ["hip"],
    calves: ["shin"],
    abs: ["torsoFront"],
    obliques: ["torsoFront"],
    lowerBack: ["torsoBack"],
    adductors: ["thigh"]
  };
  function drawFrame(ctx, anim, time, w, h, theme = DEFAULT_THEME, opts = {}) {
    const s = sample(anim, time);
    const [bx0, by0, bx1, by1] = anim.bounds ?? [-110, -10, 110, 200];
    const scale = Math.min(w / (bx1 - bx0), h * 0.8 / (by1 - by0));
    const ox = w / 2 - (bx0 + bx1) / 2 * scale;
    const oy = h * 0.95 + by0 * scale;
    const X = (x) => ox + x * scale;
    const Y = (y) => oy - y * scale;
    ctx.save();
    ctx.clearRect(0, 0, w, h);
    const g = ctx.createRadialGradient(w / 2, h * 0.45, 10, w / 2, h * 0.5, Math.max(w, h) * 0.75);
    g.addColorStop(0, "#171b25");
    g.addColorStop(1, theme.bg);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const fy = Y(anim.floorY ?? 0);
    ctx.strokeStyle = theme.floor;
    ctx.lineWidth = 1;
    for (let i = -12; i <= 12; i++) {
      ctx.beginPath();
      ctx.moveTo(w / 2 + i * 26 * (scale / 1.6), fy);
      ctx.lineTo(w / 2 + i * 60 * (scale / 1.6), h);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(255,255,255,0.18)";
    ctx.beginPath();
    ctx.moveTo(0, fy);
    ctx.lineTo(w, fy);
    ctx.stroke();
    const glow = (on) => on ? theme.accent : null;
    const active = new Set(anim.muscles.flatMap((m) => MUSCLE_SEGMENTS[m]));
    const intensity = opts.pulse === false ? 1 : s.concentric ? 1 : 0.55;
    if (anim.view === "side") {
      const j = solvePose(s.pose);
      const minX = Math.min(j.toe[0], j.ankle[0], j.toe2[0], j.hip[0]);
      const maxX = Math.max(j.toe[0], j.ankle[0], j.toe2[0], j.hip[0], j.head[0]);
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.beginPath();
      ctx.ellipse(X((minX + maxX) / 2), fy + 3, ((maxX - minX) / 2 + 18) * scale, 5 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      drawStaticProps(ctx, anim.props ?? [], j, X, Y, scale, theme, "back");
      limb(ctx, j.hip, j.knee2, 12, theme.bodyFar, X, Y, scale);
      limb(ctx, j.knee2, j.ankle2, 10, theme.bodyFar, X, Y, scale);
      limb(ctx, j.ankle2, j.toe2, 6, theme.bodyFar, X, Y, scale);
      limb(ctx, j.shoulder, j.elbow2, 9, theme.bodyFar, X, Y, scale);
      limb(ctx, j.elbow2, j.wrist2, 7.5, theme.bodyFar, X, Y, scale);
      drawJointProps(ctx, anim.props ?? [], j, X, Y, scale, theme, "far");
      torsoShape(ctx, j, X, Y, scale, theme, active.has("torsoFront") ? intensity : 0, active.has("torsoBack") ? intensity : 0);
      limb(ctx, j.shoulder, lerp2(j.shoulder, j.head, 0.45), 8, active.has("neck") ? mix(theme.body, theme.accent, intensity) : theme.body, X, Y, scale);
      ctx.fillStyle = theme.skin;
      ctx.beginPath();
      ctx.arc(X(j.head[0]), Y(j.head[1]), SEG.head * scale, 0, Math.PI * 2);
      ctx.fill();
      if (active.has("hip")) {
        ctx.fillStyle = withAlpha(theme.accent, 0.5 * intensity);
        ctx.beginPath();
        ctx.arc(X(j.hip[0]), Y(j.hip[1]), 14 * scale, 0, Math.PI * 2);
        ctx.fill();
      }
      limb(ctx, j.hip, j.knee, 13, active.has("thigh") ? mix(theme.body, theme.accent, intensity) : theme.body, X, Y, scale);
      limb(ctx, j.knee, j.ankle, 10.5, active.has("shin") ? mix(theme.body, theme.accent, intensity) : theme.body, X, Y, scale);
      limb(ctx, j.ankle, j.toe, 6.5, theme.skin, X, Y, scale);
      if (active.has("shoulder")) {
        ctx.fillStyle = withAlpha(theme.accent, 0.65 * intensity);
        ctx.beginPath();
        ctx.arc(X(j.shoulder[0]), Y(j.shoulder[1]), 11 * scale, 0, Math.PI * 2);
        ctx.fill();
      }
      limb(ctx, j.shoulder, j.elbow, 9.5, active.has("upper") ? mix(theme.body, theme.accent, intensity) : theme.body, X, Y, scale);
      limb(ctx, j.elbow, j.wrist, 8, active.has("fore") ? mix(theme.body, theme.accent, intensity) : theme.skin, X, Y, scale);
      drawJointProps(ctx, anim.props ?? [], j, X, Y, scale, theme, "near");
      drawStaticProps(ctx, anim.props ?? [], j, X, Y, scale, theme, "front");
    } else {
      drawFront(ctx, s.pose, anim, X, Y, scale, theme, active, intensity);
    }
    if (opts.showLabel !== false && s.label) {
      ctx.font = `600 ${Math.max(12, Math.round(w / 30))}px -apple-system, system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      const tw = ctx.measureText(s.label).width + 28;
      const bh = Math.max(28, h * 0.075);
      roundRect(ctx, w / 2 - tw / 2, 10, tw, bh, bh / 2);
      ctx.fill();
      ctx.fillStyle = s.concentric ? theme.accent : theme.text;
      ctx.textBaseline = "middle";
      ctx.fillText(s.label, w / 2, 10 + bh / 2 + 1);
    }
    void glow;
    ctx.restore();
  }
  function lerp2(a, b, k) {
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function limb(ctx, a, b, width, color, X, Y, scale) {
    ctx.strokeStyle = color;
    ctx.lineCap = "round";
    ctx.lineWidth = width * scale;
    ctx.beginPath();
    ctx.moveTo(X(a[0]), Y(a[1]));
    ctx.lineTo(X(b[0]), Y(b[1]));
    ctx.stroke();
  }
  function torsoShape(ctx, j, X, Y, scale, theme, front, back) {
    const [hx, hy] = j.hip, [sx, sy] = j.shoulder;
    const ang = Math.atan2(sy - hy, sx - hx);
    const nx = -Math.sin(ang), ny = Math.cos(ang);
    const fx = Math.sin(ang), fy = -Math.cos(ang);
    const wHip = 12, wSh = 15, chest = 5;
    const pts = [
      [hx + fx * wHip, hy + fy * wHip],
      [sx + fx * (wSh + chest) * 0.85, sy + fy * (wSh + chest) * 0.85],
      [sx - fx * wSh * 0.75, sy - fy * wSh * 0.75],
      [hx - fx * wHip * 1.05, hy - fy * wHip * 1.05]
    ];
    ctx.fillStyle = theme.body;
    ctx.beginPath();
    ctx.moveTo(X(pts[0][0]), Y(pts[0][1]));
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const all = [...pts, pts[0]];
    for (let i = 0; i < all.length - 1; i++) {
      const m = mid(all[i], all[i + 1]);
      ctx.quadraticCurveTo(X(all[i][0]), Y(all[i][1]), X(m[0]), Y(m[1]));
    }
    ctx.closePath();
    ctx.fill();
    void nx;
    void ny;
    const paint = (side, k) => {
      if (k <= 0) return;
      ctx.fillStyle = withAlpha(theme.accent, 0.85 * k);
      ctx.beginPath();
      const a1 = lerp2(j.hip, j.shoulder, side === 1 ? 0.35 : 0.2);
      const a2 = lerp2(j.hip, j.shoulder, 0.92);
      const off = side === 1 ? 1 : -1;
      ctx.moveTo(X(a1[0] + fx * off * 2), Y(a1[1] + fy * off * 2));
      ctx.lineTo(X(a2[0] + fx * off * 2), Y(a2[1] + fy * off * 2));
      ctx.lineTo(X(a2[0] + fx * off * 14), Y(a2[1] + fy * off * 14));
      ctx.lineTo(X(a1[0] + fx * off * 11), Y(a1[1] + fy * off * 11));
      ctx.closePath();
      ctx.fill();
    };
    paint(1, front);
    paint(-1, back);
  }
  function drawStaticProps(ctx, props, j, X, Y, scale, theme, layer) {
    for (const p of props) {
      if (layer === "back") {
        if (p.kind === "bench") {
          ctx.save();
          ctx.translate(X(p.x), Y(p.y));
          ctx.rotate(-rad(p.angle ?? 0));
          ctx.fillStyle = "#2a3140";
          roundRect(ctx, -p.w * scale / 2, -7 * scale, p.w * scale, 9 * scale, 4 * scale);
          ctx.fill();
          ctx.restore();
          ctx.strokeStyle = "#3a4255";
          ctx.lineWidth = 4 * scale;
          ctx.beginPath();
          ctx.moveTo(X(p.x), Y(p.y - 4));
          ctx.lineTo(X(p.x), Y(0));
          ctx.stroke();
          if (p.angle) {
            ctx.beginPath();
            ctx.moveTo(X(p.x - p.w * 0.35), Y(p.y - 4));
            ctx.lineTo(X(p.x - p.w * 0.35), Y(0));
            ctx.stroke();
          }
        } else if (p.kind === "box") {
          ctx.fillStyle = "#2a3140";
          roundRect(ctx, X(p.x), Y(p.y + p.h), p.w * scale, p.h * scale, 3 * scale);
          ctx.fill();
        } else if (p.kind === "seat") {
          ctx.fillStyle = "#2a3140";
          roundRect(ctx, X(p.x - p.w / 2), Y(p.y + 2), p.w * scale, 8 * scale, 4 * scale);
          ctx.fill();
          ctx.strokeStyle = "#3a4255";
          ctx.lineWidth = 4 * scale;
          ctx.beginPath();
          ctx.moveTo(X(p.x), Y(p.y - 6));
          ctx.lineTo(X(p.x), Y(0));
          ctx.stroke();
          if (p.back !== void 0) {
            const bx = p.x - p.w / 2;
            const d = dir(p.back, p.backH ?? 60);
            ctx.lineWidth = 9 * scale;
            ctx.strokeStyle = "#2a3140";
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(X(bx), Y(p.y));
            ctx.lineTo(X(bx + d[0]), Y(p.y + d[1]));
            ctx.stroke();
          }
        } else if (p.kind === "pullbar") {
          ctx.strokeStyle = theme.metal;
          ctx.lineWidth = 4 * scale;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(X(p.x - 40), Y(p.y));
          ctx.lineTo(X(p.x + 40), Y(p.y));
          ctx.stroke();
          ctx.strokeStyle = "#3a4255";
          ctx.lineWidth = 5 * scale;
          ctx.beginPath();
          ctx.moveTo(X(p.x + 40), Y(p.y));
          ctx.lineTo(X(p.x + 40), Y(0));
          ctx.stroke();
        } else if (p.kind === "post") {
          ctx.strokeStyle = "#3a4255";
          ctx.lineWidth = 7 * scale;
          ctx.beginPath();
          ctx.moveTo(X(p.x), Y(0));
          ctx.lineTo(X(p.x), Y(p.h));
          ctx.stroke();
        } else if (p.kind === "cable") {
          const to = j[p.to];
          ctx.strokeStyle = "rgba(200,210,230,0.6)";
          ctx.lineWidth = 1.5 * scale;
          ctx.beginPath();
          ctx.moveTo(X(p.from[0]), Y(p.from[1]));
          ctx.lineTo(X(to[0]), Y(to[1]));
          ctx.stroke();
          ctx.fillStyle = theme.metal;
          ctx.beginPath();
          ctx.arc(X(p.from[0]), Y(p.from[1]), 4 * scale, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#3a4255";
          ctx.lineWidth = 7 * scale;
          ctx.beginPath();
          ctx.moveTo(X(p.from[0] + 6 * Math.sign(p.from[0] || 1)), Y(0));
          ctx.lineTo(X(p.from[0] + 6 * Math.sign(p.from[0] || 1)), Y(Math.max(p.from[1] + 10, 150)));
          ctx.stroke();
        }
      } else {
        if (p.kind === "band") {
          const a = j[p.a], b = j[p.b];
          ctx.strokeStyle = theme.accent2;
          ctx.lineWidth = 3 * scale;
          ctx.beginPath();
          ctx.moveTo(X(a[0]), Y(a[1]));
          ctx.lineTo(X(b[0]), Y(b[1]));
          ctx.stroke();
        }
      }
    }
  }
  function drawJointProps(ctx, props, j, X, Y, scale, theme, layer) {
    for (const p of props) {
      if (p.kind === "dumbbell") {
        const isFar = p.at.endsWith("2");
        if (layer === "far" !== isFar) continue;
        const [x, y] = j[p.at];
        ctx.fillStyle = theme.metal;
        if (p.vertical) {
          roundRect(ctx, X(x) - 3 * scale, Y(y + 11), 6 * scale, 22 * scale, 2 * scale);
          ctx.fill();
          ctx.fillStyle = theme.plate;
          roundRect(ctx, X(x) - 7 * scale, Y(y + 14), 14 * scale, 6 * scale, 2 * scale);
          ctx.fill();
          roundRect(ctx, X(x) - 7 * scale, Y(y - 8), 14 * scale, 6 * scale, 2 * scale);
          ctx.fill();
        } else {
          ctx.fillStyle = theme.plate;
          ctx.beginPath();
          ctx.arc(X(x), Y(y), 8.5 * scale, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = theme.metal;
          ctx.lineWidth = 2 * scale;
          ctx.stroke();
        }
      } else if (p.kind === "kettle" && layer === "near") {
        const [x, y] = j[p.at];
        ctx.fillStyle = theme.plate;
        ctx.beginPath();
        ctx.arc(X(x + 4), Y(y - 6), 9 * scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = theme.metal;
        ctx.lineWidth = 2 * scale;
        ctx.stroke();
      } else if ((p.kind === "bar" || p.kind === "barOn") && layer === "near") {
        const base = j[p.at];
        const x = base[0] + (p.kind === "barOn" ? p.dx ?? 0 : 0);
        const y = base[1] + (p.kind === "barOn" ? p.dy ?? 0 : 0);
        const plates = p.plates !== false;
        if (plates) {
          ctx.fillStyle = theme.plate;
          ctx.beginPath();
          ctx.arc(X(x), Y(y), 21 * scale, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "rgba(255,255,255,0.18)";
          ctx.lineWidth = 2 * scale;
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(X(x), Y(y), 13 * scale, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = theme.metal;
        ctx.beginPath();
        ctx.arc(X(x), Y(y), 3.5 * scale, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === "pad" && layer === "near") {
        const [x, y] = j[p.at];
        ctx.fillStyle = "#2a3140";
        ctx.beginPath();
        ctx.arc(X(x), Y(y), 7 * scale, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === "sled" && layer === "near") {
        const [x, y] = j[p.at];
        ctx.save();
        ctx.translate(X(x + 4), Y(y));
        ctx.rotate(-rad(p.angle));
        ctx.fillStyle = "#2a3140";
        roundRect(ctx, -3 * scale, -26 * scale, 8 * scale, 52 * scale, 3 * scale);
        ctx.fill();
        ctx.restore();
      } else if (p.kind === "cable" && layer === "near" && p.handle) {
        const [x, y] = j[p.to];
        ctx.fillStyle = theme.metal;
        ctx.beginPath();
        ctx.arc(X(x), Y(y), 3.5 * scale, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  function drawFront(ctx, p, anim, X, Y, scale, theme, active, intensity) {
    ctx.save();
    ctx.translate(X(p.cx), Y(p.cy));
    ctx.rotate(-rad(p.tilt));
    const S = scale;
    const torsoLen = SEG.torso * (1 - 0.55 * p.lean);
    const shW = 21, hipW = 12;
    const legBend = p.squat;
    const thighL = SEG.thigh * (1 - 0.35 * legBend), shinL = SEG.shin;
    const col = (seg, base) => active.has(seg) ? mix(base, theme.accent, intensity) : base;
    const spread = p.legSpread ?? 0;
    for (const side of [-1, 1]) {
      const hx = side * hipW * 0.8;
      const kx = hx + side * (6 * legBend + 10 * spread);
      ctx.strokeStyle = col("thigh", theme.body);
      ctx.lineWidth = 13 * S;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(hx * S, 0);
      ctx.lineTo(kx * S, thighL * S);
      ctx.stroke();
      ctx.strokeStyle = col("shin", theme.body);
      ctx.lineWidth = 10.5 * S;
      ctx.beginPath();
      ctx.moveTo(kx * S, thighL * S);
      ctx.lineTo((hx + side * 22 * spread) * S, (thighL + shinL - 3 * spread) * S);
      ctx.stroke();
    }
    ctx.fillStyle = theme.body;
    ctx.beginPath();
    ctx.moveTo(-hipW * S, 0);
    ctx.quadraticCurveTo(-shW * 1.05 * S, -torsoLen * 0.55 * S, -shW * S, -torsoLen * S);
    ctx.lineTo(shW * S, -torsoLen * S);
    ctx.quadraticCurveTo(shW * 1.05 * S, -torsoLen * 0.55 * S, hipW * S, 0);
    ctx.closePath();
    ctx.fill();
    if (active.has("torsoFront") || active.has("torsoBack")) {
      ctx.fillStyle = withAlpha(theme.accent, 0.7 * intensity);
      ctx.beginPath();
      ctx.ellipse(-8 * S, -torsoLen * 0.78 * S, 8 * S, 6 * S, 0, 0, Math.PI * 2);
      ctx.ellipse(8 * S, -torsoLen * 0.78 * S, 8 * S, 6 * S, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = theme.skin;
    ctx.beginPath();
    ctx.arc(0, -(torsoLen + SEG.neck + SEG.head * 0.8) * S, SEG.head * S, 0, Math.PI * 2);
    ctx.fill();
    const props = anim.props ?? [];
    for (const side of [-1, 1]) {
      const ab = side === -1 ? p.armL : p.armR;
      const fb = side === -1 ? p.foreL : p.foreR;
      const hz = rad((side === -1 ? p.horizL : p.horizR) ?? p.reach * 90);
      const sx = side * shW, sy = -torsoLen + 4;
      const a = rad(-90 + ab * 1);
      const ex = sx + side * Math.cos(a) * Math.cos(hz) * SEG.upper;
      const ey = sy - Math.sin(a) * SEG.upper;
      const a2 = a + rad(fb);
      const wx = ex + side * Math.cos(a2) * Math.cos(hz) * SEG.fore;
      const wy = ey - Math.sin(a2) * SEG.fore;
      if (active.has("shoulder")) {
        ctx.fillStyle = withAlpha(theme.accent, 0.7 * intensity);
        ctx.beginPath();
        ctx.arc(sx * S, sy * S, 11 * S, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = col("upper", theme.body);
      ctx.lineWidth = 9.5 * S;
      ctx.beginPath();
      ctx.moveTo(sx * S, sy * S);
      ctx.lineTo(ex * S, ey * S);
      ctx.stroke();
      ctx.strokeStyle = theme.skin;
      ctx.lineWidth = 8 * S;
      ctx.beginPath();
      ctx.moveTo(ex * S, ey * S);
      ctx.lineTo(wx * S, wy * S);
      ctx.stroke();
      for (const pr of props) {
        if ((pr.kind === "dumbbell" || pr.kind === "cable") && pr.side && pr.side !== side) continue;
        if (pr.kind === "dumbbell") {
          ctx.fillStyle = theme.plate;
          ctx.save();
          ctx.translate(wx * S, wy * S);
          ctx.rotate(a2 * -side);
          roundRect(ctx, -11 * S, -4 * S, 22 * S, 8 * S, 3 * S);
          ctx.fill();
          ctx.restore();
        } else if (pr.kind === "cable") {
          const fx = pr.from[0] * side, fy = -pr.from[1];
          ctx.strokeStyle = "rgba(200,210,230,0.6)";
          ctx.lineWidth = 1.5 * S;
          ctx.beginPath();
          ctx.moveTo(fx * S, fy * S);
          ctx.lineTo(wx * S, wy * S);
          ctx.stroke();
          ctx.fillStyle = theme.metal;
          ctx.beginPath();
          ctx.arc(fx * S, fy * S, 4 * S, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      side === -1 ? bandL = [wx, wy] : bandR = [wx, wy];
    }
    if (props.some((pr) => pr.kind === "band") && bandL && bandR) {
      ctx.strokeStyle = theme.accent2;
      ctx.lineWidth = 3 * S;
      ctx.beginPath();
      ctx.moveTo(bandL[0] * S, bandL[1] * S);
      ctx.lineTo(bandR[0] * S, bandR[1] * S);
      ctx.stroke();
    }
    ctx.restore();
  }
  var bandL = null;
  var bandR = null;
  function hexToRgb(h) {
    const v = h.replace("#", "");
    return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
  }
  function mix(a, b, k) {
    const A = hexToRgb(a), B = hexToRgb(b);
    return `rgb(${Math.round(A[0] + (B[0] - A[0]) * k)},${Math.round(A[1] + (B[1] - A[1]) * k)},${Math.round(A[2] + (B[2] - A[2]) * k)})`;
  }
  function withAlpha(h, a) {
    const [r, g, b] = hexToRgb(h);
    return `rgba(${r},${g},${b},${a})`;
  }

  // src/anim/library.ts
  var STAND = { anchor: "ankle", ax: 0, ay: 7, torso: 90, thigh: -90, shin: -90, foot: -20, upper: -90, fore: -90 };
  var P = (base, o) => ({ ...base, ...o });
  var F = (o) => ({ cx: 0, cy: 95, lean: 0, tilt: 0, armL: 6, foreL: 0, armR: 6, foreR: 0, reach: 0, squat: 0, ...o });
  function rep(A, B, t = {}) {
    return [
      { pose: A, t: t.top ?? 0.6, label: t.topLabel ?? "Set up \xB7 brace" },
      { pose: B, t: t.down ?? 2.2, label: t.downLabel ?? "Lower slowly \xB7 2\u20133 s" },
      { pose: B, t: t.bottom ?? 0.3, label: t.bottomLabel ?? t.downLabel ?? "Lower slowly \xB7 2\u20133 s" },
      { pose: A, t: t.up ?? 1.1, label: t.upLabel ?? "Drive up \xB7 exhale", ease: "inout", con: true }
    ];
  }
  function pull(A, B, t = {}) {
    return [
      { pose: A, t: t.top ?? 0.6, label: t.topLabel ?? "Start stretched \xB7 brace" },
      { pose: B, t: t.up ?? 1.1, label: t.upLabel ?? "Pull \xB7 exhale", con: true },
      { pose: B, t: t.bottom ?? 0.5, label: t.bottomLabel ?? "Squeeze", con: true },
      { pose: A, t: t.down ?? 2.2, label: t.downLabel ?? "Return slowly \xB7 2\u20133 s" }
    ];
  }
  function hold(A, B, label = "Hold \xB7 brace & breathe") {
    return [
      { pose: A, t: 1.6, label },
      { pose: B, t: 1.6, label }
    ];
  }
  var toeDown = (param, lo, hi, y = 1) => ({ param, joint: "toe", y, lo, hi });
  var squat = (variant) => () => {
    const armsTop = variant === "back" ? { upper: -128, fore: 62 } : variant === "front" ? { upper: -8, fore: 132 } : variant === "goblet" ? { upper: -62, fore: 100 } : { upper: -20, fore: -5 };
    const armsBot = variant === "back" ? { upper: -150, fore: 45 } : variant === "front" ? { upper: 8, fore: 150 } : variant === "goblet" ? { upper: -55, fore: 105 } : { upper: 2, fore: 2 };
    const torsoBot = variant === "back" ? 56 : variant === "front" ? 74 : variant === "goblet" ? 68 : 62;
    const A = P(STAND, armsTop);
    const B = P(STAND, { thigh: -6, shin: -116, torso: torsoBot, neck: torsoBot + 20, ...armsBot });
    const props = variant === "back" ? [{ kind: "barOn", at: "shoulder", dx: -7, dy: 5 }] : variant === "front" ? [{ kind: "barOn", at: "shoulder", dx: 9, dy: 3 }] : variant === "goblet" ? [{ kind: "dumbbell", at: "wrist", vertical: true }] : [];
    return { view: "side", frames: rep(A, B, { downLabel: "Sit down & back \xB7 2\u20133 s", upLabel: "Drive up through mid-foot" }), props };
  };
  var hinge = (variant) => () => {
    const A = P(STAND, { thigh: -93, shin: -88 });
    const B = variant === "deadlift" ? P(STAND, { torso: 32, neck: 45, thigh: -28, shin: -106, upper: -92, fore: -92 }) : P(STAND, { torso: 24, neck: 35, thigh: -68, shin: -97, upper: -92, fore: -92 });
    const props = variant === "db" ? [{ kind: "dumbbell", at: "wrist", vertical: true }] : [{ kind: "bar", at: "wrist" }];
    if (variant === "deadlift") {
      return { view: "side", frames: pull(B, A, { topLabel: "Bar over mid-foot \xB7 brace", upLabel: "Push the floor away", bottomLabel: "Stand tall \xB7 glutes", downLabel: "Hips back \xB7 bar close" }), props };
    }
    return { view: "side", frames: rep(A, B, { downLabel: "Push hips back \xB7 soft knees", upLabel: "Squeeze glutes to stand" }), props };
  };
  var BENCH_Y = 46;
  var lying = (o) => ({
    anchor: "hip",
    ax: 18,
    ay: BENCH_Y + 8,
    torso: 180,
    neck: 180,
    thigh: -20,
    shin: -92,
    foot: -15,
    upper: 90,
    fore: 90,
    solve: toeDown("thigh", -70, 15),
    ...o
  });
  var bench = (variant) => () => {
    const A = lying({ upper: 92, fore: 90 });
    const B = variant === "close" ? lying({ upper: -52, fore: 108 }) : variant === "db" ? lying({ upper: -66, fore: 98 }) : lying({ upper: -60, fore: 104 });
    const props = [{ kind: "bench", x: -10, y: BENCH_Y, w: 110 }, variant === "db" ? { kind: "dumbbell", at: "wrist" } : { kind: "bar", at: "wrist" }];
    return { view: "side", frames: rep(A, B, { downLabel: "Lower to chest \xB7 2\u20133 s", upLabel: "Press up \xB7 exhale", topLabel: "Shoulder blades back & down" }), props };
  };
  var inclineDb = () => {
    const base = { anchor: "hip", ax: 10, ay: 52, torso: 148, neck: 140, thigh: -2, shin: -98, foot: -15, upper: 88, fore: 92, solve: toeDown("shin", -130, -60) };
    const A = P(base, { upper: 82, fore: 88 });
    const B = P(base, { upper: -78, fore: 96 });
    return { view: "side", frames: rep(A, B, { downLabel: "Lower to upper chest", upLabel: "Press up \xB7 exhale", topLabel: "Bench at 30\u201345\xB0" }), props: [{ kind: "seat", x: 10, y: 44, w: 26, back: 148, backH: 70 }, { kind: "dumbbell", at: "wrist" }] };
  };
  var seatedUpright = (o) => ({ anchor: "hip", ax: 0, ay: 52, torso: 95, neck: 92, thigh: -2, shin: -94, foot: -15, upper: -90, fore: -90, solve: toeDown("shin", -130, -60), ...o });
  var machinePress = () => {
    const A = seatedUpright({ upper: -164, fore: 2 });
    const B = seatedUpright({ upper: 2, fore: 0 });
    return { view: "side", frames: pull(A, B, { topLabel: "Handles at mid-chest", upLabel: "Press forward \xB7 exhale", bottomLabel: "Arms long, no lockout slam", downLabel: "Return slowly \xB7 2\u20133 s" }), props: [{ kind: "seat", x: 0, y: 44, w: 26, back: 98, backH: 72 }, { kind: "pad", at: "wrist" }] };
  };
  var pushup = () => {
    const base = { anchor: "wrist", ax: 30, ay: 3, torso: 10, neck: 12, thigh: 190, shin: 190, line: 0, foot: -105, upper: -92, fore: -90, solve: toeDown("torso", -20, 40, 1) };
    const A = P(base, {});
    const B = P(base, { upper: -166, fore: -50 });
    return { view: "side", frames: rep(A, B, { downLabel: "Chest to floor \xB7 body straight", upLabel: "Push the floor away", topLabel: "Plank: glutes & abs tight" }), props: [] };
  };
  var pikePushup = () => {
    const base = { anchor: "wrist", ax: 40, ay: 3, torso: -50, neck: -60, thigh: -118, shin: -118, foot: -150, upper: -62, fore: -66, solve: toeDown("torso", -75, -25, 1) };
    const A = P(base, {});
    const B = P(base, { upper: -138, fore: -38, neck: -75 });
    return { view: "side", frames: rep(A, B, { downLabel: "Head toward floor", upLabel: "Press back up", topLabel: "Hips high, inverted V" }), props: [] };
  };
  var dips = () => {
    const base = { anchor: "wrist", ax: 10, ay: 112, torso: 84, neck: 86, thigh: -105, shin: -155, foot: -120, upper: -94, fore: -88 };
    const A = P(base, {});
    const B = P(base, { torso: 70, neck: 74, upper: -150, fore: -72 });
    return { view: "side", frames: rep(A, B, { downLabel: "Lower until upper arm \u2248 parallel", upLabel: "Press up \xB7 exhale", topLabel: "Shoulders down, slight lean" }), props: [{ kind: "post", x: 10, y: 0, h: 108 }] };
  };
  var ohp = () => {
    const A = P(STAND, { upper: -72, fore: 100 });
    const B = P(STAND, { upper: 93, fore: 91 });
    return { view: "side", frames: pull(A, B, { topLabel: "Bar on front delts \xB7 brace", upLabel: "Press overhead \xB7 head through", bottomLabel: "Lockout over mid-foot", downLabel: "Lower to chin \xB7 2 s" }), props: [{ kind: "bar", at: "wrist" }] };
  };
  var dbShoulderPress = () => {
    const A = seatedUpright({ upper: -68, fore: 92 });
    const B = seatedUpright({ upper: 93, fore: 90 });
    return { view: "side", frames: pull(A, B, { topLabel: "Dumbbells at ear height", upLabel: "Press overhead \xB7 exhale", bottomLabel: "Arms long", downLabel: "Lower to ears \xB7 2 s" }), props: [{ kind: "seat", x: 0, y: 44, w: 26, back: 95, backH: 75 }, { kind: "dumbbell", at: "wrist" }] };
  };
  var lateralRaise = () => ({
    view: "front",
    frames: pull(F({ armL: 8, armR: 8, foreL: 6, foreR: 6 }), F({ armL: 84, armR: 84, foreL: 8, foreR: 8 }), { topLabel: "Slight elbow bend", upLabel: "Raise to shoulder height", bottomLabel: "Lead with elbows", downLabel: "Lower slowly \xB7 2\u20133 s" }),
    props: [{ kind: "dumbbell", at: "wrist" }]
  });
  var cableLateral = () => ({
    view: "front",
    frames: pull(F({ armR: 12, foreR: 6, armL: 8, foreL: 0 }), F({ armR: 84, foreR: 8, armL: 8, foreL: 0 }), { topLabel: "Cable from the low pulley", upLabel: "Raise out to the side", bottomLabel: "Pause at shoulder height", downLabel: "Lower slowly \xB7 2\u20133 s" }),
    props: [{ kind: "cable", from: [-30, 8], to: "wrist", side: 1 }]
  });
  var rearDeltFly = () => ({
    view: "front",
    frames: pull(F({ lean: 0.75, armL: 6, armR: 6, foreL: 10, foreR: 10, squat: 0.25 }), F({ lean: 0.75, armL: 82, armR: 82, foreL: 10, foreR: 10, squat: 0.25 }), { topLabel: "Hinge forward, flat back", upLabel: "Sweep arms out wide", bottomLabel: "Squeeze rear delts", downLabel: "Return slowly" }),
    props: [{ kind: "dumbbell", at: "wrist" }]
  });
  var cableFly = () => ({
    view: "front",
    frames: pull(F({ armL: 86, armR: 86, foreL: 10, foreR: 10, horizL: 0, horizR: 0 }), F({ armL: 80, armR: 80, foreL: 6, foreR: 6, horizL: 112, horizR: 112 }), { topLabel: "Chest up, slight elbow bend", upLabel: "Hug the hands together", bottomLabel: "Squeeze chest", downLabel: "Open slowly \xB7 feel the stretch" }),
    props: [{ kind: "cable", from: [85, 135], to: "wrist" }]
  });
  var bandPullApart = () => ({
    view: "front",
    frames: pull(F({ armL: 82, armR: 82, reach: 1, foreL: 0, foreR: 0 }), F({ armL: 88, armR: 88, reach: 0, foreL: 0, foreR: 0 }), { topLabel: "Arms straight in front", upLabel: "Pull band to chest", bottomLabel: "Squeeze shoulder blades", downLabel: "Return with control" }),
    props: [{ kind: "band", a: "wrist", b: "wrist2" }]
  });
  var facePull = () => ({
    view: "front",
    frames: pull(F({ armL: 92, armR: 92, reach: 1, foreL: 0, foreR: 0 }), F({ armL: 98, armR: 98, reach: 0, foreL: -95, foreR: -95 }), { topLabel: "Rope at face height, arms long", upLabel: "Pull to face \xB7 elbows high", bottomLabel: "Hands by ears \xB7 squeeze", downLabel: "Return slowly" }),
    props: []
  });
  var rowBar = () => {
    const base = P(STAND, { torso: 32, neck: 42, thigh: -70, shin: -100 });
    return { view: "side", frames: pull(P(base, { upper: -92, fore: -90 }), P(base, { upper: -158, fore: -98 }), { topLabel: "Hinge ~45\xB0, flat back", upLabel: "Row to lower ribs", bottomLabel: "Squeeze shoulder blades", downLabel: "Lower slowly \xB7 2 s" }), props: [{ kind: "bar", at: "wrist" }] };
  };
  var rowDb = () => {
    const base = { anchor: "ankle", ax: 0, ay: 7, torso: 14, neck: 20, thigh: -82, shin: -96, thigh2: -112, shin2: -100, upper: -92, fore: -90, upper2: -78, fore2: -90 };
    return { view: "side", frames: pull(base, P(base, { upper: -165, fore: -100 }), { topLabel: "Free hand on the bench", upLabel: "Row to the hip", bottomLabel: "Elbow past torso", downLabel: "Lower to full stretch" }), props: [{ kind: "box", x: 18, y: 0, w: 60, h: 46 }, { kind: "dumbbell", at: "wrist", vertical: true }] };
  };
  var rowChest = () => {
    const base = { anchor: "hip", ax: 0, ay: 52, torso: 42, neck: 45, thigh: -118, shin: -95, foot: -20, upper: -92, fore: -90, solve: toeDown("thigh", -160, -95) };
    return { view: "side", frames: pull(base, P(base, { upper: -160, fore: -98 }), { topLabel: "Chest on the pad", upLabel: "Row elbows back", bottomLabel: "Squeeze mid-back", downLabel: "Lower to stretch" }), props: [{ kind: "seat", x: 20, y: 34, w: 14, back: 42, backH: 78 }, { kind: "dumbbell", at: "wrist", vertical: true }] };
  };
  var rowCable = () => {
    const base = { anchor: "hip", ax: 0, ay: 36, torso: 90, neck: 90, thigh: 6, shin: -22, foot: 60, upper: -4, fore: -2 };
    return { view: "side", frames: pull(P(base, { torso: 78 }), P(base, { torso: 94, upper: -158, fore: -6 }), { topLabel: "Tall chest, arms long", upLabel: "Pull to belly button", bottomLabel: "Squeeze shoulder blades", downLabel: "Reach forward slowly" }), props: [{ kind: "seat", x: 0, y: 28, w: 40 }, { kind: "cable", from: [150, 34], to: "wrist", handle: "single" }, { kind: "box", x: 92, y: 0, w: 8, h: 44 }] };
  };
  var pulldown = () => {
    const base = { anchor: "hip", ax: 0, ay: 52, torso: 100, neck: 96, thigh: 0, shin: -92, foot: -15, upper: 98, fore: 94, solve: toeDown("shin", -130, -60) };
    return { view: "side", frames: pull(base, P(base, { torso: 104, upper: -122, fore: 76 }), { topLabel: "Thighs locked under pad", upLabel: "Pull bar to upper chest", bottomLabel: "Elbows down & back", downLabel: "Let arms rise slowly" }), props: [{ kind: "seat", x: 0, y: 44, w: 30 }, { kind: "pad", at: "knee" }, { kind: "cable", from: [8, 210], to: "wrist", handle: "bar" }] };
  };
  var pullup = (chin) => () => {
    const base = { anchor: "wrist", ax: 0, ay: 196, torso: 90, neck: 90, thigh: -96, shin: -104, foot: -60, upper: 92, fore: 90 };
    return { view: "side", frames: pull(base, P(base, { torso: 98, neck: 92, upper: chin ? -64 : -56, fore: chin ? 78 : 84, thigh: -100 }), { topLabel: chin ? "Palms facing you, dead hang" : "Overhand, dead hang", upLabel: "Chest to bar \xB7 elbows down", bottomLabel: "Chin over bar", downLabel: "Lower all the way \xB7 2\u20133 s" }), props: [{ kind: "pullbar", x: 0, y: 196 }] };
  };
  var invertedRow = () => {
    const base = { anchor: "wrist", ax: 40, ay: 100, torso: 20, neck: 20, thigh: 200, shin: 200, line: 0, foot: -70, upper: 92, fore: 88, solve: { param: "torso", joint: "ankle", y: 7, lo: -10, hi: 70 } };
    return { view: "side", frames: pull(base, P(base, { upper: 205, fore: 62 }), { topLabel: "Body straight as a plank", upLabel: "Pull chest to bar", bottomLabel: "Squeeze shoulder blades", downLabel: "Lower slowly" }), props: [{ kind: "post", x: 52, y: 0, h: 100 }, { kind: "pullbar", x: 12, y: 100 }] };
  };
  var straightArm = () => {
    const base = P(STAND, { torso: 70, neck: 72, thigh: -98, shin: -86 });
    return { view: "side", frames: pull(P(base, { upper: 58, fore: 56 }), P(base, { upper: -98, fore: -98 }), { topLabel: "Slight hinge, arms long", upLabel: "Sweep bar to thighs", bottomLabel: "Squeeze lats", downLabel: "Return slowly" }), props: [{ kind: "cable", from: [110, 196], to: "wrist", handle: "bar" }] };
  };
  var curl = (variant) => () => {
    const base = P(STAND, { upper: -86, fore: -86 });
    const props = variant === "bar" ? [{ kind: "bar", at: "wrist", plates: true }] : variant === "hammer" ? [{ kind: "dumbbell", at: "wrist", vertical: true }] : [{ kind: "dumbbell", at: "wrist" }];
    return { view: "side", frames: pull(base, P(base, { upper: -78, fore: 78 }), { topLabel: "Elbows pinned at your sides", upLabel: "Curl up \xB7 no swinging", bottomLabel: "Squeeze biceps", downLabel: "Lower slowly \xB7 2\u20133 s" }), props };
  };
  var curlIncline = () => {
    const base = { anchor: "hip", ax: 10, ay: 52, torso: 124, neck: 112, thigh: -2, shin: -98, foot: -15, upper: -96, fore: -94, solve: toeDown("shin", -130, -60) };
    return { view: "side", frames: pull(base, P(base, { fore: 56 }), { topLabel: "Arms hang straight down", upLabel: "Curl \xB7 elbows still", bottomLabel: "Squeeze", downLabel: "Lower to full stretch" }), props: [{ kind: "seat", x: 10, y: 44, w: 26, back: 124, backH: 72 }, { kind: "dumbbell", at: "wrist" }] };
  };
  var pushdown = () => {
    const base = P(STAND, { torso: 82, neck: 86, upper: -96 });
    return { view: "side", frames: pull(P(base, { fore: 58 }), P(base, { fore: -92 }), { topLabel: "Elbows tucked at sides", upLabel: "Push down to lockout", bottomLabel: "Squeeze triceps", downLabel: "Return slowly \xB7 elbows still" }), props: [{ kind: "cable", from: [36, 205], to: "wrist", handle: "rope" }] };
  };
  var ohTriceps = () => {
    const base = { anchor: "ankle", ax: 0, ay: 7, torso: 72, neck: 76, thigh: -80, shin: -96, thigh2: -112, shin2: -100, upper: 104, fore: 104 };
    return { view: "side", frames: pull(P(base, { fore: 205 }), P(base, { fore: 106 }), { topLabel: "Face away, elbows by ears", upLabel: "Extend overhead", bottomLabel: "Squeeze triceps", downLabel: "Lower behind head \xB7 stretch" }), props: [{ kind: "cable", from: [-70, 40], to: "wrist", handle: "rope" }] };
  };
  var skullcrusher = () => {
    const A = lying({ upper: 102, fore: 100 });
    const B = lying({ upper: 108, fore: 196 });
    return { view: "side", frames: rep(A, B, { downLabel: "Lower bar toward forehead", upLabel: "Extend \xB7 elbows still", topLabel: "Arms angled slightly back" }), props: [{ kind: "bench", x: -10, y: BENCH_Y, w: 110 }, { kind: "bar", at: "wrist" }] };
  };
  var lunge = () => {
    const base = { anchor: "ankle", ax: 30, ay: 7, torso: 88, neck: 90, thigh: -80, shin: -98, foot: -20, foot2: -58, ik2x: -42, ik2y: 15, ik2w: 1, upper: -90, fore: -90 };
    const B = { ...base, thigh: -6, shin: -104 };
    return { view: "side", frames: rep(base, B, { downLabel: "Back knee toward floor", upLabel: "Drive through front heel", topLabel: "Long split stance, tall chest" }), props: [{ kind: "dumbbell", at: "wrist", vertical: true }] };
  };
  var bss = () => {
    const base = { anchor: "ankle", ax: 30, ay: 7, torso: 84, neck: 88, thigh: -76, shin: -98, foot: -20, foot2: 178, ik2x: -62, ik2y: 52, ik2w: 1, upper: -92, fore: -92 };
    const B = { ...base, torso: 76, thigh: -10, shin: -106 };
    return { view: "side", frames: rep(base, B, { downLabel: "Drop straight down", upLabel: "Drive up through front foot", topLabel: "Rear foot laces-down on bench" }), props: [{ kind: "box", x: -96, y: 0, w: 46, h: 44 }, { kind: "dumbbell", at: "wrist", vertical: true }] };
  };
  var stepUp = () => {
    const A = { anchor: "ankle", ax: 22, ay: 49, torso: 80, neck: 84, thigh: -14, shin: -106, foot: -20, foot2: -20, ik2x: -22, ik2y: 7, ik2w: 1, thigh2: -40, shin2: -112, upper: -92, fore: -92 };
    const B = { ...A, torso: 90, neck: 90, thigh: -90, shin: -90, ik2w: 0, foot2: -40 };
    return { view: "side", frames: pull(A, B, { topLabel: "Whole foot on the box", upLabel: "Step up through the heel", bottomLabel: "Stand tall", downLabel: "Lower slowly \xB7 control" }), props: [{ kind: "box", x: 0, y: 0, w: 60, h: 42 }, { kind: "dumbbell", at: "wrist", vertical: true }] };
  };
  var hipThrust = (bridge) => () => {
    const y = bridge ? 9 : 50;
    const base = { anchor: "ankle", ax: 60, ay: 7, torso: 180, neck: 182, thigh: 0, shin: -96, foot: -10, upper: bridge ? -8 : 200, fore: bridge ? -4 : -40, solve: { param: "torso", joint: "shoulder", y, lo: 120, hi: 215 } };
    const A = P(base, { thigh: 36, shin: -64 });
    const B = P(base, { thigh: 2, shin: -96 });
    const props = bridge ? [] : [{ kind: "box", x: -88, y: 0, w: 42, h: 44 }, { kind: "barOn", at: "hip", dx: 2, dy: 12 }];
    return { view: "side", frames: pull(A, B, { topLabel: bridge ? "Feet flat, knees bent" : "Upper back on bench edge", upLabel: "Drive hips up", bottomLabel: "Squeeze glutes \xB7 ribs down", downLabel: "Lower with control" }), props };
  };
  var legExt = () => {
    const base = seatedUpright({ torso: 100, upper: -80, fore: -10, solve: void 0, shin: -100, foot: -40 });
    return { view: "side", frames: pull(base, P(base, { shin: 4, foot: 60 }), { topLabel: "Knee lined up with pivot", upLabel: "Extend fully", bottomLabel: "Squeeze quads", downLabel: "Lower slowly \xB7 2\u20133 s" }), props: [{ kind: "seat", x: 0, y: 44, w: 30, back: 100, backH: 66 }, { kind: "pad", at: "ankle" }] };
  };
  var legCurlLying = () => {
    const base = { anchor: "hip", ax: 0, ay: 56, torso: 180, neck: 172, thigh: 0, shin: 0, foot: -80, upper: 205, fore: 182 };
    return { view: "side", frames: pull(base, P(base, { shin: 104, foot: 20 }), { topLabel: "Hips pressed into the pad", upLabel: "Curl heels to glutes", bottomLabel: "Squeeze hamstrings", downLabel: "Lower slowly \xB7 2\u20133 s" }), props: [{ kind: "bench", x: -10, y: 47, w: 140 }, { kind: "pad", at: "ankle" }] };
  };
  var legCurlSeated = () => {
    const base = seatedUpright({ torso: 102, upper: -80, fore: -10, solve: void 0, thigh: 0, shin: -12, foot: 70 });
    return { view: "side", frames: pull(base, P(base, { shin: -118, foot: -30 }), { topLabel: "Thigh pad locked down", upLabel: "Curl heels under", bottomLabel: "Squeeze hamstrings", downLabel: "Return slowly" }), props: [{ kind: "seat", x: 0, y: 44, w: 30, back: 102, backH: 66 }, { kind: "pad", at: "ankle" }, { kind: "pad", at: "knee" }] };
  };
  var legPress = () => {
    const base = { anchor: "hip", ax: 0, ay: 36, torso: 140, neck: 132, thigh: 58, shin: -18, foot: 70, upper: -56, fore: -10 };
    return { view: "side", frames: rep(P(base, { thigh: 36, shin: 30 }), base, { topLabel: "Feet shoulder-width on platform", downLabel: "Knees toward chest \xB7 2\u20133 s", upLabel: "Press \xB7 don't lock knees" }), props: [{ kind: "seat", x: 0, y: 28, w: 26, back: 140, backH: 70 }, { kind: "sled", at: "ankle", angle: 40 }] };
  };
  var calfStanding = () => {
    const base = { anchor: "toe", ax: 18, ay: 16, torso: 90, thigh: -90, shin: -90, foot: 18, upper: -90, fore: -90 };
    return { view: "side", frames: rep(P(base, { foot: -52 }), base, { topLabel: "Balls of feet on the edge", downLabel: "Heels down \xB7 deep stretch", upLabel: "Rise as high as possible", bottomLabel: "Pause in the stretch" }), props: [{ kind: "box", x: 0, y: 0, w: 28, h: 14 }, { kind: "barOn", at: "shoulder", dx: -6, dy: 5, plates: false }] };
  };
  var calfSeated = () => {
    const base = { anchor: "hip", ax: 0, ay: 58, torso: 92, neck: 90, thigh: 0, shin: -90, foot: 14, upper: -60, fore: 0, solve: { param: "thigh", joint: "toe", y: 16, lo: -40, hi: 40 } };
    return { view: "side", frames: rep(P(base, { foot: -45 }), base, { topLabel: "Pad snug on lower thighs", downLabel: "Heels down \xB7 stretch", upLabel: "Press up on toes" }), props: [{ kind: "seat", x: 0, y: 50, w: 30 }, { kind: "box", x: 34, y: 0, w: 26, h: 14 }, { kind: "pad", at: "knee" }] };
  };
  var plank = () => {
    const base = { anchor: "elbow", ax: 40, ay: 6, torso: 8, neck: 4, thigh: 188, shin: 188, line: 0, foot: -100, upper: -90, fore: 0, solve: toeDown("torso", -15, 40, 1) };
    return { view: "side", frames: hold(base, P(base, { torso: 9 })), props: [] };
  };
  var sidePlank = () => ({
    view: "front",
    frames: hold(F({ cy: 30, cx: -10, tilt: -68, armR: 112, foreR: -100, armL: 20, foreL: 140 }), F({ cy: 31, cx: -10, tilt: -69, armR: 112, foreR: -100, armL: 20, foreL: 140 }), "Hold \xB7 hips high, body straight"),
    props: [],
    floorY: 0
  });
  var deadBug = () => {
    const base = { anchor: "hip", ax: 10, ay: 12, torso: 180, neck: 178, thigh: 90, shin: 0, foot: 30, upper: 90, fore: 90 };
    return { view: "side", frames: rep(base, P(base, { upper: 170, fore: 172, thigh2: 8, shin2: 6, foot2: 10 }), { topLabel: "Low back pressed to floor", downLabel: "Opposite arm & leg reach long", upLabel: "Return \xB7 then switch sides", bottomLabel: "Exhale fully" }), props: [] };
  };
  var birdDog = () => {
    const base = { anchor: "knee", ax: -25, ay: 6, torso: 2, neck: 0, thigh: -90, shin: 180, foot: 182, upper: -90, fore: -90, solve: { param: "torso", joint: "wrist2", y: 3, lo: -20, hi: 25 } };
    return { view: "side", frames: rep(base, P(base, { upper: 4, fore: 4, thigh2: 182, shin2: 182, foot2: 182 }), { topLabel: "Hands under shoulders, flat back", downLabel: "Reach opposite arm & leg", upLabel: "Return \xB7 switch sides", bottomLabel: "Hold 2 s \xB7 hips level" }), props: [] };
  };
  var hangingKnee = () => {
    const base = { anchor: "wrist", ax: 0, ay: 196, torso: 90, neck: 90, thigh: -94, shin: -98, foot: -60, upper: 92, fore: 90 };
    return { view: "side", frames: pull(base, P(base, { torso: 98, thigh: 12, shin: -78, foot: -20 }), { topLabel: "Dead hang, shoulders active", upLabel: "Curl knees up \xB7 tilt pelvis", bottomLabel: "Squeeze abs", downLabel: "Lower slowly \xB7 no swing" }), props: [{ kind: "pullbar", x: 0, y: 196 }] };
  };
  var cableCrunch = () => {
    const base = { anchor: "knee", ax: 10, ay: 6, torso: 96, neck: 96, thigh: -90, shin: 180, foot: 178, upper: 60, fore: -120 };
    const B = { ...base, torso: 22, neck: 0, upper: -14, fore: -194 };
    return { view: "side", frames: pull(base, B, { topLabel: "Kneel, rope by your head", upLabel: "Crunch ribs to hips", bottomLabel: "Squeeze abs", downLabel: "Return slowly \xB7 stretch" }), props: [{ kind: "cable", from: [-26, 200], to: "wrist", handle: "rope" }] };
  };
  var pallof = () => {
    const base = P(STAND, { thigh: -80, shin: -100, upper: -112, fore: 22 });
    return { view: "side", frames: pull(base, P(base, { upper: -6, fore: -4 }), { topLabel: "Cable pulls from your side", upLabel: "Press straight out", bottomLabel: "Hold 2 s \xB7 don't rotate", downLabel: "Return to chest" }), props: [{ kind: "cable", from: [-30, 110], to: "wrist", handle: "single" }] };
  };
  var dyn = (A, B, a = "Smooth & controlled", b = a, t = 0.9) => [
    { pose: A, t: 0.15, label: a },
    { pose: B, t, label: b, con: true },
    { pose: B, t: 0.1, label: b },
    { pose: A, t, label: a }
  ];
  var jumpingJacks = () => ({ view: "front", frames: dyn(F({ armL: 12, armR: 12, legSpread: 0 }), F({ armL: 165, armR: 165, legSpread: 1, cy: 98 }), "Light & springy", "Arms up, feet out", 0.35), props: [] });
  var armCircles = () => ({ view: "front", frames: [
    { pose: F({ armL: 85, armR: 85, foreL: 0, foreR: 0 }), t: 0.2, label: "Small circles, arms long" },
    { pose: F({ armL: 100, armR: 100, horizL: 30, horizR: 30 }), t: 0.35, label: "Small circles, arms long" },
    { pose: F({ armL: 85, armR: 85, horizL: 60, horizR: 60 }), t: 0.35, label: "Small circles, arms long" },
    { pose: F({ armL: 70, armR: 70, horizL: 30, horizR: 30 }), t: 0.35, label: "Small circles, arms long" },
    { pose: F({ armL: 85, armR: 85, foreL: 0, foreR: 0 }), t: 0.35, label: "Small circles, arms long" }
  ], props: [] });
  var QUAD = { anchor: "knee", ax: -25, ay: 6, torso: 2, neck: 0, thigh: -90, shin: 180, foot: 182, upper: -90, fore: -90, solve: { param: "torso", joint: "wrist", y: 3, lo: -20, hi: 25 } };
  var catCow = () => ({ view: "side", frames: dyn(P(QUAD, { neck: 25 }), P(QUAD, { neck: -45 }), "Cow: chest forward, look up", "Cat: round the back, chin in", 1.4), props: [] });
  var legSwings = () => {
    const base = { ...STAND, upper: -40, fore: -20, thigh2: -55, shin2: -70 };
    return { view: "side", frames: dyn(base, { ...base, thigh2: -128, shin2: -120 }, "Swing forward", "Swing back \xB7 stay tall", 0.7), props: [{ kind: "post", x: 34, y: 0, h: 110 }] };
  };
  var bwHinge = () => {
    const A = P(STAND, { upper: -115, fore: 60 });
    const B = P(STAND, { torso: 24, neck: 35, thigh: -68, shin: -97, upper: -40, fore: 110 });
    return { view: "side", frames: dyn(A, B, "Hands on hips, tall", "Push hips back, flat back", 1.2), props: [] };
  };
  var inclinePushup = () => {
    const base = { anchor: "wrist", ax: 40, ay: 48, torso: 32, neck: 34, thigh: 212, shin: 212, line: 0, foot: -100, upper: -92, fore: -92, solve: toeDown("torso", 10, 70, 1) };
    return { view: "side", frames: dyn(base, P(base, { upper: -165, fore: -60 }), "Hands on a bench", "Chest to bench", 1), props: [{ kind: "box", x: 24, y: 0, w: 46, h: 44 }] };
  };
  var breathe = (A, B, label) => [{ pose: A, t: 2.2, label }, { pose: B, t: 2.2, label }];
  var stChest = () => {
    const A = P(STAND, { torso: 86, neck: 88, thigh: -84, shin: -95, thigh2: -100, upper: 182, fore: 92 });
    return { view: "side", frames: breathe(A, P(A, { torso: 82, upper: 186 }), "Forearm on the doorframe \xB7 lean through"), props: [{ kind: "post", x: -38, y: 0, h: 175 }] };
  };
  var stLat = () => ({ view: "front", frames: breathe(F({ armL: 172, armR: 165, foreL: 0, foreR: 10, tilt: 10 }), F({ armL: 172, armR: 165, foreL: 0, foreR: 10, tilt: 15 }), "Reach up & over \xB7 feel the side"), props: [] });
  var stCross = () => ({ view: "front", frames: breathe(F({ armR: 90, horizR: 118, foreR: 0, armL: 70, horizL: 100, foreL: 60 }), F({ armR: 90, horizR: 124, foreR: 0, armL: 70, horizL: 104, foreL: 62 }), "Pull arm across the chest"), props: [] });
  var stTriceps = () => ({ view: "front", frames: breathe(F({ armR: 172, foreR: 150, armL: 150, foreL: 110 }), F({ armR: 176, foreR: 152, armL: 152, foreL: 112 }), "Elbow up, hand down the back"), props: [] });
  var stQuad = () => {
    const A = { ...STAND, upper: -110, fore: -150, upper2: 30, fore2: 40, thigh2: -96, shin2: 82, foot2: 100 };
    return { view: "side", frames: breathe(A, { ...A, thigh2: -100 }, "Heel to glute \xB7 knees together"), props: [] };
  };
  var stHam = () => {
    const A = P(STAND, { torso: 30, neck: 20, thigh: -88, shin: -92, upper: -82, fore: -82 });
    return { view: "side", frames: breathe(A, P(A, { torso: 26, upper: -80, fore: -80 }), "Hinge, legs nearly straight \xB7 reach"), props: [] };
  };
  var stHipFlexor = () => {
    const A = { anchor: "ankle", ax: 30, ay: 7, torso: 92, neck: 92, thigh: -12, shin: -100, foot: -20, foot2: 178, ik2x: -60, ik2y: 6, ik2w: 1, upper: -110, fore: 60 };
    return { view: "side", frames: breathe(A, { ...A, thigh: -8, shin: -106 }, "Back knee down \xB7 squeeze glute, hips forward"), props: [] };
  };
  var stKnees = () => {
    const A = { anchor: "hip", ax: 10, ay: 12, torso: 180, neck: 178, thigh: 128, shin: 20, foot: 40, upper: 70, fore: -10 };
    return { view: "side", frames: breathe(A, { ...A, thigh: 135, shin: 26 }, "Hug knees to chest \xB7 relax the back"), props: [] };
  };
  var stCalf = () => {
    const A = { anchor: "ankle", ax: 20, ay: 7, torso: 62, neck: 66, thigh: -60, shin: -105, foot: -20, foot2: -8, ik2x: -62, ik2y: 7, ik2w: 1, upper: 22, fore: 30 };
    return { view: "side", frames: breathe(A, { ...A, thigh: -55 }, "Back heel down \xB7 lean into the wall"), props: [{ kind: "post", x: 66, y: 0, h: 170 }] };
  };
  var stChild = () => {
    const A = { anchor: "knee", ax: 20, ay: 6, torso: -14, neck: -20, thigh: -22, shin: 180, foot: 182, upper: -4, fore: 0 };
    return { view: "side", frames: breathe(A, { ...A, torso: -16 }, "Sit back on heels \xB7 arms long \xB7 breathe"), props: [] };
  };
  var BUILDERS = {
    "squat-back": squat("back"),
    "squat-front": squat("front"),
    "squat-goblet": squat("goblet"),
    "squat-bw": squat("bw"),
    "leg-press": legPress,
    "rdl-bar": hinge("bar"),
    "rdl-db": hinge("db"),
    deadlift: hinge("deadlift"),
    "bench-bar": bench("bar"),
    "bench-db": bench("db"),
    "bench-close": bench("close"),
    "incline-db": inclineDb,
    "machine-press": machinePress,
    pushup,
    dips,
    "pike-pushup": pikePushup,
    ohp,
    "db-shoulder-press": dbShoulderPress,
    "lateral-raise": lateralRaise,
    "cable-lateral": cableLateral,
    "rear-delt-fly": rearDeltFly,
    "cable-fly": cableFly,
    "band-pull-apart": bandPullApart,
    "face-pull": facePull,
    "row-bar": rowBar,
    "row-db": rowDb,
    "row-chest": rowChest,
    "row-cable": rowCable,
    pulldown,
    pullup: pullup(false),
    chinup: pullup(true),
    "inverted-row": invertedRow,
    "straight-arm": straightArm,
    "curl-bar": curl("bar"),
    "curl-db": curl("db"),
    "curl-hammer": curl("hammer"),
    "curl-incline": curlIncline,
    pushdown,
    "oh-triceps": ohTriceps,
    skullcrusher,
    lunge,
    "split-squat-bss": bss,
    "step-up": stepUp,
    "hip-thrust": hipThrust(false),
    "glute-bridge": hipThrust(true),
    "leg-ext": legExt,
    "leg-curl-lying": legCurlLying,
    "leg-curl-seated": legCurlSeated,
    "calf-standing": calfStanding,
    "calf-seated": calfSeated,
    plank,
    "side-plank": sidePlank,
    "dead-bug": deadBug,
    "bird-dog": birdDog,
    "hanging-knee": hangingKnee,
    "cable-crunch": cableCrunch,
    pallof,
    "jumping-jacks": jumpingJacks,
    "arm-circles": armCircles,
    "cat-cow": catCow,
    "leg-swings": legSwings,
    "bw-hinge": bwHinge,
    "incline-pushup": inclinePushup,
    "st-chest": stChest,
    "st-lat": stLat,
    "st-crossbody": stCross,
    "st-triceps": stTriceps,
    "st-quad": stQuad,
    "st-hamstring": stHam,
    "st-hipflexor": stHipFlexor,
    "st-knees": stKnees,
    "st-calf": stCalf,
    "st-child": stChild
  };
  var ANIM_KEYS = Object.keys(BUILDERS);
  var cache = /* @__PURE__ */ new Map();
  function getAnimation(key, muscles) {
    const id = key + "|" + muscles.join(",");
    const hit = cache.get(id);
    if (hit) return hit;
    const base = BUILDERS[key]();
    const anim = { ...base, muscles };
    anim.bounds = autoBounds(anim);
    cache.set(id, anim);
    return anim;
  }
  function autoBounds(anim) {
    let x0 = Infinity, y0 = 0, x1 = -Infinity, y1 = -Infinity;
    const total = totalDuration(anim);
    const add = (x, y) => {
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
      y0 = Math.min(y0, y);
    };
    if (anim.view === "front") {
      return [-95, -5, 95, 205];
    }
    for (let i = 0; i < 24; i++) {
      const s = sample(anim, i / 24 * total);
      const j = solvePose(s.pose);
      for (const v of Object.values(j)) add(v[0], v[1]);
    }
    for (const p of anim.props ?? []) {
      if (p.kind === "cable") add(p.from[0], p.from[1]);
      if (p.kind === "box") {
        add(p.x, p.y + p.h);
        add(p.x + p.w, 0);
      }
      if (p.kind === "bench") {
        add(p.x - p.w / 2, p.y);
        add(p.x + p.w / 2, p.y);
      }
      if (p.kind === "pullbar") add(p.x, p.y + 6);
    }
    const padX = 32, padY = 26;
    let w = x1 - x0 + padX * 2, h = y1 - y0 + padY + 18;
    const cx = (x0 + x1) / 2;
    if (w < h * 0.9) w = h * 0.9;
    if (h < w * 0.62) h = w * 0.62;
    return [cx - w / 2, Math.min(y0, 0) - 4, cx + w / 2, Math.min(y0, 0) - 4 + h];
  }

  // dev/sheet.ts
  var root = document.getElementById("root");
  var only = new URLSearchParams(location.search).get("only");
  for (const key of ANIM_KEYS) {
    if (only && !only.split(",").includes(key)) continue;
    const anim = getAnimation(key, ["quads", "chest"]);
    const row = document.createElement("div");
    row.style.cssText = "display:flex;gap:4px;align-items:center;margin:2px";
    const lab = document.createElement("div");
    lab.textContent = key;
    lab.style.cssText = "width:110px;color:#fff;font:12px sans-serif";
    row.appendChild(lab);
    const T = totalDuration(anim);
    const f = anim.frames;
    const tt = (i) => f[i]?.t ?? 0;
    const t0 = tt(0);
    const t1 = t0 + tt(1) / 2;
    const t2 = t0 + tt(1) + tt(2) / 2;
    const t3 = t0 + tt(1) + tt(2) + tt(3) / 2;
    for (const t of [t0 * 0.5, t1, t2, t3 || T * 0.9]) {
      const c = document.createElement("canvas");
      c.width = 240;
      c.height = 180;
      c.style.cssText = "width:240px;height:180px";
      row.appendChild(c);
      drawFrame(c.getContext("2d"), anim, t, 240, 180);
    }
    root.appendChild(row);
  }
  window.done = true;
})();
