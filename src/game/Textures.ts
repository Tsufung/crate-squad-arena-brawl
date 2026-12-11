import * as THREE from 'three';

function makeCanvas(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D) => void
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  draw(ctx);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createShadowBlobTexture(): THREE.CanvasTexture {
  return makeCanvas(64, 64, (ctx) => {
    const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.48)');
    grad.addColorStop(0.65, 'rgba(0, 0, 0, 0.22)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  });
}

export function createGrassTexture(): THREE.CanvasTexture {
  const tex = makeCanvas(256, 256, (ctx) => {
    const grad = ctx.createLinearGradient(0, 0, 256, 256);
    grad.addColorStop(0, '#2ecc40');
    grad.addColorStop(1, '#25b838');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Soft stylized turf patches
    ctx.fillStyle = 'rgba(30, 155, 45, 0.38)';
    ctx.beginPath();
    ctx.arc(64, 64, 46, 0, Math.PI * 2);
    ctx.arc(192, 192, 52, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(82, 235, 95, 0.35)';
    ctx.beginPath();
    ctx.arc(190, 68, 40, 0, Math.PI * 2);
    ctx.arc(68, 196, 44, 0, Math.PI * 2);
    ctx.fill();

    // Stylized grass blades & tiny daisies
    for (let i = 0; i < 160; i++) {
      const x = (i * 73) % 248;
      const y = (i * 137) % 248;
      ctx.fillStyle = i % 2 === 0 ? '#4ade80' : '#16a34a';
      ctx.fillRect(x, y, 3, 7);
      if (i % 19 === 0) {
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(x + 4, y + 3, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 10);
  return tex;
}

export function createCliffRockTexture(): THREE.CanvasTexture {
  const tex = makeCanvas(256, 256, (ctx) => {
    ctx.fillStyle = '#6b533b';
    ctx.fillRect(0, 0, 256, 256);
    const stones = [
      [8, 8, 112, 70, '#a88c6d'],
      [130, 10, 116, 66, '#9a7e5f'],
      [16, 88, 94, 74, '#876d50'],
      [120, 86, 124, 76, '#b59978'],
      [10, 172, 118, 74, '#9e8263'],
      [138, 172, 108, 74, '#84694c'],
    ] as const;
    for (const [x, y, w, h, c] of stones) {
      ctx.fillStyle = '#473625';
      ctx.beginPath();
      ctx.roundRect(x - 3, y - 3, w + 6, h + 6, 12);
      ctx.fill();

      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 10);
      ctx.fill();

      // Top highlight edge
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(x + 6, y + 4, w - 12, 6);
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  return tex;
}

export function createWaterTexture(): THREE.CanvasTexture {
  const tex = makeCanvas(256, 256, (ctx) => {
    const grad = ctx.createLinearGradient(0, 0, 256, 0);
    grad.addColorStop(0, '#0284c7');
    grad.addColorStop(0.5, '#38bdf8');
    grad.addColorStop(1, '#0284c7');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = 'rgba(224, 242, 254, 0.72)';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    for (let y = 24; y < 256; y += 48) {
      ctx.beginPath();
      ctx.moveTo(12, y);
      ctx.quadraticCurveTo(64, y - 14, 128, y);
      ctx.quadraticCurveTo(192, y + 14, 244, y);
      ctx.stroke();
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 8);
  return tex;
}

export function createCrateTexture(isSuper: boolean): THREE.CanvasTexture {
  return makeCanvas(256, 256, (ctx) => {
    ctx.fillStyle = isSuper ? '#1d4ed8' : '#dc2626';
    ctx.fillRect(0, 0, 256, 256);

    // Beveled outer border highlight
    ctx.strokeStyle = isSuper ? '#93c5fd' : '#fca5a5';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 248, 248);

    // Inner vibrant panel
    ctx.fillStyle = isSuper ? '#38bdf8' : '#facc15';
    ctx.beginPath();
    ctx.roundRect(28, 28, 200, 200, 14);
    ctx.fill();

    ctx.strokeStyle = isSuper ? '#fef08a' : '#991b1b';
    ctx.lineWidth = 8;
    ctx.strokeRect(28, 28, 200, 200);

    // Diagonal cross plank
    ctx.fillStyle = isSuper ? '#1e40af' : '#ef4444';
    ctx.beginPath();
    ctx.moveTo(40, 194);
    ctx.lineTo(194, 40);
    ctx.lineTo(216, 62);
    ctx.lineTo(62, 216);
    ctx.closePath();
    ctx.fill();

    // Corner rivets
    ctx.fillStyle = '#e2e8f0';
    for (const [rx, ry] of [
      [18, 18],
      [238, 18],
      [18, 238],
      [238, 238],
    ]) {
      ctx.beginPath();
      ctx.arc(rx, ry, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

export function createPadBorderTexture(hexColor: string, goldenReady = false): THREE.CanvasTexture {
  return makeCanvas(256, 256, (ctx) => {
    ctx.fillStyle = goldenReady ? '#eab308' : hexColor;
    ctx.fillRect(0, 0, 256, 256);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(36, 36, 184, 184);

    ctx.fillStyle = '#ffffff';
    const drawArrow = (cx: number, cy: number, rot: number) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.moveTo(0, 11);
      ctx.lineTo(-10, -4);
      ctx.lineTo(-4, -4);
      ctx.lineTo(-4, -12);
      ctx.lineTo(4, -12);
      ctx.lineTo(4, -4);
      ctx.lineTo(10, -4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    for (const pos of [72, 128, 184]) {
      drawArrow(pos, 18, 0);
      drawArrow(pos, 238, Math.PI);
      drawArrow(18, pos, -Math.PI / 2);
      drawArrow(238, pos, Math.PI / 2);
    }
  });
}
