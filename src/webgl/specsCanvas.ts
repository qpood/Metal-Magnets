// Interactive 3D Rotating Architectural Wireframe of the Sculpted Octopus Relief Plaque & Pendant
export function initSpecsCanvas(canvas: HTMLCanvasElement | null): () => void {
  if (!canvas) return () => {};
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let angle = 0.35;
  const baseSpeed = 0.0065;
  let hoverBoost = 0;
  let rafId = 0;

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.floor(canvas.clientWidth * dpr);
    const h = Math.floor(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  };

  const onEnter = () => {
    hoverBoost = 0.016;
  };
  const onLeave = () => {
    hoverBoost = 0;
  };

  const parent = canvas.parentElement;
  parent?.addEventListener('pointerenter', onEnter);
  parent?.addEventListener('pointerleave', onLeave);
  window.addEventListener('resize', resize, { passive: true });
  resize();

  // Arched plaque perimeter points in normalized space (-1..1)
  const plaqueContour: [number, number][] = [
    [-0.44, -0.78],
    [0.0, -0.84],
    [0.44, -0.78],
    [0.52, -0.64],
    [0.46, 0.56],
    [0.36, 0.68],
    [0.0, 0.72],
    [-0.36, 0.68],
    [-0.46, 0.56],
    [-0.52, -0.64],
  ];

  // Dangling shield charm contour below the plaque
  const charmContour: [number, number][] = [
    [0.0, 0.80],
    [0.14, 0.86],
    [0.13, 0.99],
    [0.0, 1.07],
    [-0.13, 0.99],
    [-0.14, 0.86],
  ];

  const draw = () => {
    resize();
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const isDark = document.documentElement.getAttribute('data-theme') !== 'light';
    const strokeMain = isDark
      ? 'rgba(182, 214, 232, 0.24)'
      : 'rgba(23, 74, 110, 0.22)';
    const strokeAccent = isDark
      ? 'rgba(212, 162, 76, 0.82)'
      : 'rgba(182, 129, 41, 0.88)';
    const strokeAqua = isDark
      ? 'rgba(45, 143, 168, 0.55)'
      : 'rgba(23, 74, 110, 0.45)';

    const isCompact = w / (window.devicePixelRatio || 1) < 480;
    const cx = isCompact ? w * 0.5 : w * 0.71;
    const cy = isCompact ? h * 0.36 : h * 0.45;
    const scale = Math.min(w, h) * (isCompact ? 0.27 : 0.36);

    if (!prefersReduced) {
      angle += baseSpeed + hoverBoost;
    }

    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const tiltX = 0.18;

    const project = (x: number, y: number, z: number): [number, number] => {
      const rx = x * cosA - z * sinA;
      const rz = x * sinA + z * cosA;
      const persp = 1 / (1 - rz * 0.26);
      const px = cx + rx * scale * persp;
      const py = cy + (y + rz * tiltX) * scale * persp;
      return [px, py];
    };

    const lineWidth = Math.max(1.15, w / 440);
    ctx.lineWidth = lineWidth;

    // 1. Draw 3 layered depth planes: Back Magnet Base, Enamel Body, Front 3D Relief
    const layers = [
      { z: -0.14, color: strokeMain },
      { z: 0.0, color: strokeAqua },
      { z: 0.14, color: strokeAccent },
    ];

    const projectedLayers = layers.map((layer) =>
      plaqueContour.map(([x, y]) => project(x, y, layer.z))
    );

    // Connect depth pillars between back magnet & front relief
    ctx.strokeStyle = strokeMain;
    for (let i = 0; i < plaqueContour.length; i++) {
      const [bx, by] = projectedLayers[0][i];
      const [fx, fy] = projectedLayers[2][i];
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(fx, fy);
      ctx.stroke();
    }

    // Draw each contour layer
    layers.forEach((layer, idx) => {
      const pts = projectedLayers[idx];
      ctx.beginPath();
      ctx.strokeStyle = layer.color;
      pts.forEach(([px, py], i) => {
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.stroke();
    });

    // 2. Sculpted golden octopus spiral relief arcs on the front z-plane
    ctx.beginPath();
    ctx.strokeStyle = strokeAccent;
    for (let t = 0; t <= 48; t++) {
      const u = (t / 48) * Math.PI * 3.2;
      const r = 0.04 + (t / 48) * 0.34;
      const x = 0.08 + Math.cos(u) * r;
      const y = -0.1 + Math.sin(u) * r * 1.15;
      const z = 0.14 + Math.sin((t / 48) * Math.PI) * 0.11;
      const [px, py] = project(x, y, z);
      if (t === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Secondary tentacle sweep arc
    ctx.beginPath();
    ctx.strokeStyle = strokeAccent;
    for (let t = 0; t <= 28; t++) {
      const f = t / 28;
      const x = 0.06 - f * 0.64;
      const y = -0.04 + Math.sin(f * Math.PI * 1.65) * 0.22;
      const z = 0.18 + Math.sin(f * Math.PI) * 0.08;
      const [px, py] = project(x, y, z);
      if (t === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // 3. Recessed circular neodymium magnet indicator on back plane
    ctx.beginPath();
    ctx.strokeStyle = strokeMain;
    for (let i = 0; i <= 24; i++) {
      const theta = (i / 24) * Math.PI * 2;
      const [px, py] = project(
        Math.cos(theta) * 0.24,
        -0.06 + Math.sin(theta) * 0.24,
        -0.14
      );
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // 4. Swinging dangling "ATLANTIS SANYA" shield charm
    const swing = prefersReduced ? 0 : Math.sin(angle * 2.2) * 0.05;
    ctx.beginPath();
    ctx.strokeStyle = strokeAqua;
    const [ringTopX, ringTopY] = project(0, 0.72, 0.02);
    const [ringBotX, ringBotY] = project(swing, 0.80, 0.04);
    ctx.moveTo(ringTopX, ringTopY);
    ctx.lineTo(ringBotX, ringBotY);
    ctx.stroke();

    ctx.beginPath();
    ctx.strokeStyle = strokeAqua;
    charmContour.forEach(([x, y], i) => {
      const [px, py] = project(x + swing, y, 0.04);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.stroke();

    if (!prefersReduced) {
      rafId = requestAnimationFrame(draw);
    }
  };

  rafId = requestAnimationFrame(draw);

  return () => {
    cancelAnimationFrame(rafId);
    parent?.removeEventListener('pointerenter', onEnter);
    parent?.removeEventListener('pointerleave', onLeave);
    window.removeEventListener('resize', resize);
  };
}
