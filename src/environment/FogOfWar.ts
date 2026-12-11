import * as THREE from 'three';
import {
  ALLY_VISION_RADIUS,
  ARENA_HALF_D,
  ARENA_HALF_W,
  PLAYER_VISION_RADIUS,
} from '../game/types';

export interface VisionSource {
  x: number;
  z: number;
  radius: number;
}

export class FogOfWar {
  public enabled = true;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private texture: THREE.CanvasTexture;
  public readonly shroudMesh: THREE.Mesh;
  public readonly sightRingMesh: THREE.Mesh;
  private sources: VisionSource[] = [];
  private refreshAccum = 0;

  private readonly texW = 208;
  private readonly texH = 144;

  constructor(scene: THREE.Scene) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.texW;
    this.canvas.height = this.texH;
    this.ctx = this.canvas.getContext('2d')!;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;

    const geo = new THREE.PlaneGeometry(ARENA_HALF_W * 2 + 16, ARENA_HALF_D * 2 + 16);
    const mat = new THREE.MeshBasicMaterial({
      map: this.texture,
      transparent: true,
      depthWrite: false,
    });
    this.shroudMesh = new THREE.Mesh(geo, mat);
    this.shroudMesh.rotation.x = -Math.PI / 2;
    this.shroudMesh.position.y = 3.8;
    this.shroudMesh.renderOrder = 20;
    scene.add(this.shroudMesh);

    // Subtle vision perimeter ring around active player
    this.sightRingMesh = new THREE.Mesh(
      new THREE.RingGeometry(PLAYER_VISION_RADIUS - 0.25, PLAYER_VISION_RADIUS, 48),
      new THREE.MeshBasicMaterial({
        color: 0xbae6fd,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      })
    );
    this.sightRingMesh.rotation.x = -Math.PI / 2;
    this.sightRingMesh.position.y = 0.08;
    scene.add(this.sightRingMesh);
  }

  public updateVision(
    dt: number,
    activePos: THREE.Vector3 | null,
    allyPositions: THREE.Vector3[],
    basePos: THREE.Vector3
  ): void {
    this.shroudMesh.visible = this.enabled;
    this.sightRingMesh.visible = this.enabled && Boolean(activePos);

    this.sources = [{ x: basePos.x, z: basePos.z, radius: 15.5 }];
    if (activePos) {
      this.sources.push({ x: activePos.x, z: activePos.z, radius: PLAYER_VISION_RADIUS });
      this.sightRingMesh.position.set(activePos.x, 0.08, activePos.z);
    }
    for (const ap of allyPositions) {
      this.sources.push({ x: ap.x, z: ap.z, radius: ALLY_VISION_RADIUS });
    }

    if (!this.enabled) return;

    this.refreshAccum += dt;
    if (this.refreshAccum < 0.045) return;
    this.refreshAccum = 0;

    const ctx = this.ctx;
    const totalW = ARENA_HALF_W * 2 + 16;
    const totalD = ARENA_HALF_D * 2 + 16;

    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, this.texW, this.texH);
    // Atmospheric foggy shroud outside sight radius
    ctx.fillStyle = 'rgba(15, 26, 46, 0.76)';
    ctx.fillRect(0, 0, this.texW, this.texH);

    // Punch soft vision circles
    ctx.globalCompositeOperation = 'destination-out';
    for (const s of this.sources) {
      const cx = ((s.x + totalW / 2) / totalW) * this.texW;
      const cy = ((s.z + totalD / 2) / totalD) * this.texH;
      const rPx = (s.radius / totalW) * this.texW;

      const grad = ctx.createRadialGradient(cx, cy, rPx * 0.55, cx, cy, rPx * 1.08);
      grad.addColorStop(0, 'rgba(0, 0, 0, 1)');
      grad.addColorStop(0.75, 'rgba(0, 0, 0, 0.92)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, rPx * 1.08, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    this.texture.needsUpdate = true;
  }

  /**
   * Checks if an enemy bot / object at (x, z) is revealed to the player:
   * - If Fog of War disabled -> visible unless hidden in distant bush
   * - If enemy is inside a Stealth Bush -> only visible when player/ally is within 6.2m!
   * - Otherwise -> visible only when inside any friendly VisionSource circle!
   */
  public isVisibleToPlayer(x: number, z: number, hidingInBush = false): boolean {
    if (!this.enabled) {
      if (!hidingInBush) return true;
    }

    for (const s of this.sources) {
      const dx = x - s.x;
      const dz = z - s.z;
      const distSq = dx * dx + dz * dz;
      const effectiveR = hidingInBush ? 6.2 : s.radius;
      if (distSq <= effectiveR * effectiveR) {
        return true;
      }
    }
    return false;
  }
}
