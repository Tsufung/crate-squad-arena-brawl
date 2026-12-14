/**
 * Ultra-Light Pre-Baked 3D PixelFX Billboard System for Crate Squad: Arena Brawl
 * Powered by patch-gg/pixelfx (MIT License, Copyright (c) 2026 Patch).
 *
 * Each PixelFX effect is baked ONCE into a horizontal sprite-sheet <canvas>
 * and rendered in Three.js via GPU-accelerated THREE.Sprite billboards with
 * NearestFilter UV-frame stepping (ZERO runtime CPU rasterization).
 */
import * as THREE from 'three';
import {
  clearFrame,
  composite,
  CRATE_SQUAD_FX,
  createFrame,
  createFx,
  type CrateSquadPixelFxKind,
} from '../pixelfx/catalog';

export type { CrateSquadPixelFxKind };

interface BakedSheet3D {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
  aspect: number;
  frameCount: number;
  duration: number;
}

interface ActiveSprite3D {
  sprite: THREE.Sprite;
  texture: THREE.CanvasTexture;
  material: THREE.SpriteMaterial;
  sheet: BakedSheet3D;
  age: number;
  duration: number;
  lastFrame: number;
}

const MAX_ACTIVE_3D_FX = 12;
const BAKE_FPS = 18;
const MAX_FRAMES = 15;

const sheetCache = new Map<CrateSquadPixelFxKind, BakedSheet3D>();
let warmupScheduled = false;

function bakeSheet(kind: CrateSquadPixelFxKind): BakedSheet3D | null {
  const cached = sheetCache.get(kind);
  if (cached) return cached;

  const mod = CRATE_SQUAD_FX[kind];
  if (!mod) return null;

  const meta = mod.meta ?? {};
  const [w, h] = meta.size ?? [128, 128];
  const [ox, oy] = meta.origin ?? [Math.floor(w / 2), Math.floor(h / 2)];
  const duration = Math.min(1.05, Math.max(0.35, meta.duration ?? 0.72));
  const frameCount = Math.max(8, Math.min(MAX_FRAMES, Math.round(duration * BAKE_FPS)));
  const dt = duration / frameCount;

  const canvas = document.createElement('canvas');
  canvas.width = w * frameCount;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const frame = createFrame(w, h, 0, 0);
  const imgData = ctx.createImageData(w, h);
  const fx = createFx(mod, { x: ox, y: oy, seed: 13, light: 1.1 });

  for (let i = 0; i < frameCount; i++) {
    clearFrame(frame);
    fx.draw(frame);
    composite(frame, imgData.data, null, 1.1);
    ctx.putImageData(imgData, i * w, 0);
    fx.update(dt);
  }

  const sheet: BakedSheet3D = {
    canvas,
    w,
    h,
    aspect: w / h,
    frameCount,
    duration,
  };
  sheetCache.set(kind, sheet);
  return sheet;
}

function scheduleWarmup(): void {
  if (warmupScheduled) return;
  warmupScheduled = true;
  const queue: CrateSquadPixelFxKind[] = ['spark', 'explosion', 'crit', 'plasma', 'shatter'];
  let idx = 0;
  const step = () => {
    if (idx >= queue.length) return;
    const kind = queue[idx++];
    if (!sheetCache.has(kind)) {
      bakeSheet(kind);
    }
    if (idx < queue.length) {
      window.setTimeout(step, 55);
    }
  };
  window.setTimeout(step, 150);
}

export class PixelFx3D {
  private scene: THREE.Scene;
  private active: ActiveSprite3D[] = [];

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    scheduleWarmup();
  }

  public clear(): void {
    for (const item of this.active) {
      this.disposeItem(item);
    }
    this.active.length = 0;
  }

  public spawn(kind: CrateSquadPixelFxKind, pos: THREE.Vector3, worldHeight = 3.2): void {
    const sheet = bakeSheet(kind);
    if (!sheet) return;

    if (this.active.length >= MAX_ACTIVE_3D_FX) {
      const oldest = this.active.shift();
      if (oldest) this.disposeItem(oldest);
    }

    const texture = new THREE.CanvasTexture(sheet.canvas);
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.repeat.set(1 / sheet.frameCount, 1);
    texture.offset.set(0, 0);

    const material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
    });

    const sprite = new THREE.Sprite(material);
    sprite.position.set(pos.x, Math.max(0.7, pos.y + 0.45), pos.z);
    sprite.scale.set(worldHeight * sheet.aspect, worldHeight, 1);
    sprite.renderOrder = 20;
    this.scene.add(sprite);

    this.active.push({
      sprite,
      texture,
      material,
      sheet,
      age: 0,
      duration: sheet.duration,
      lastFrame: 0,
    });
  }

  public update(dt: number): void {
    if (this.active.length === 0) return;
    const stepDt = Math.min(dt, 0.05);
    let writeIdx = 0;

    for (let i = 0; i < this.active.length; i++) {
      const item = this.active[i];
      item.age += stepDt;
      if (item.age >= item.duration) {
        this.disposeItem(item);
        continue;
      }

      const frameIdx = Math.min(
        item.sheet.frameCount - 1,
        Math.floor((item.age / item.duration) * item.sheet.frameCount),
      );
      if (frameIdx !== item.lastFrame) {
        item.lastFrame = frameIdx;
        item.texture.offset.x = frameIdx / item.sheet.frameCount;
      }

      this.active[writeIdx++] = item;
    }
    this.active.length = writeIdx;
  }

  private disposeItem(item: ActiveSprite3D): void {
    this.scene.remove(item.sprite);
    item.material.dispose();
    item.texture.dispose();
  }
}
