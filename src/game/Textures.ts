import * as THREE from 'three';

function makeCanvas(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  draw(ctx);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGrassTexture(): THREE.CanvasTexture {
  const tex = makeCanvas(128, 128, (ctx) => {
    ctx.fillStyle = '#26b83a';
    ctx.fillRect(0, 0, 128, 128);
    // Subtle retro checker + grass blades
    ctx.fillStyle = '#20a632';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillRect(64, 64, 64, 64);
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#36d14c' : '#188f28';
      const x = (i * 37) % 124;
      const y = (i * 53) % 124;
      ctx.fillRect(x, y, 3, 6);
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 11);
  return tex;
}

export function createCliffRockTexture(): THREE.CanvasTexture {
  const tex = makeCanvas(128, 128, (ctx) => {
    ctx.fillStyle = '#8b7355';
    ctx.fillRect(0, 0, 128, 128);
    const stones = [
      [6, 6, 54, 34, '#a68b6a'],
      [66, 8, 56, 32, '#9c8060'],
      [12, 46, 46, 36, '#7a6347'],
      [64, 44, 56, 38, '#b09574'],
      [8, 88, 58, 34, '#9c8060'],
      [70, 88, 50, 34, '#7d664a'],
    ] as const;
    for (const [x, y, w, h, c] of stones) {
      ctx.fillStyle = '#4f3f2d';
      ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
      ctx.fillStyle = c;
      ctx.fillRect(x, y, w, h);
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

export function createWaterTexture(): THREE.CanvasTexture {
  const tex = makeCanvas(128, 128, (ctx) => {
    ctx.fillStyle = '#2596ff';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 4;
    for (let y = 16; y < 128; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.quadraticCurveTo(32, y - 8, 64, y);
      ctx.quadraticCurveTo(96, y + 8, 128, y);
      ctx.stroke();
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 10);
  return tex;
}

export function createCrateTexture(isSuper: boolean): THREE.CanvasTexture {
  return makeCanvas(128, 128, (ctx) => {
    // Classic bright red frame + yellow center (or electric blue + cyan/gold for Super)
    ctx.fillStyle = isSuper ? '#1d4ed8' : '#dc2626';
    ctx.fillRect(0, 0, 128, 128);

    ctx.fillStyle = isSuper ? '#38bdf8' : '#facc15';
    ctx.fillRect(16, 16, 96, 96);

    ctx.strokeStyle = isSuper ? '#fef08a' : '#991b1b';
    ctx.lineWidth = 5;
    ctx.strokeRect(16, 16, 96, 96);

    // Diagonal brace
    ctx.fillStyle = isSuper ? '#1e40af' : '#ef4444';
    ctx.beginPath();
    ctx.moveTo(22, 96);
    ctx.lineTo(96, 22);
    ctx.lineTo(106, 32);
    ctx.lineTo(32, 106);
    ctx.closePath();
    ctx.fill();
  });
}

export function createPadBorderTexture(hexColor: string, goldenReady = false): THREE.CanvasTexture {
  return makeCanvas(256, 256, (ctx) => {
    ctx.fillStyle = goldenReady ? '#ca8a04' : hexColor;
    ctx.fillRect(0, 0, 256, 256);

    // Inner dark recessed square
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(36, 36, 184, 184);

    // Draw white inward arrows around all 4 sides like classic PS1 pad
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
      drawArrow(pos, 18, 0); // top pointing down
      drawArrow(pos, 238, Math.PI); // bottom pointing up
      drawArrow(18, pos, -Math.PI / 2); // left pointing right
      drawArrow(238, pos, Math.PI / 2); // right pointing left
    }
  });
}
