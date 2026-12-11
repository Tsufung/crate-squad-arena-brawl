import * as THREE from 'three';
import { ARENA_HALF_D, ARENA_HALF_W } from '../game/types';

interface AmbientMote {
  mesh: THREE.Mesh;
  baseY: number;
  speedX: number;
  speedZ: number;
  phase: number;
}

interface WaterRipple {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
}

interface SplashDrop {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
}

export class EnvironmentFX {
  private scene: THREE.Scene;
  private motes: AmbientMote[] = [];
  private ripples: WaterRipple[] = [];
  private drops: SplashDrop[] = [];
  private time = 0;

  private ringGeo = new THREE.RingGeometry(0.25, 0.42, 20);
  private dropGeo = new THREE.SphereGeometry(0.11, 6, 6);

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.initAmbientFoliageAndMotes();
  }

  private initAmbientFoliageAndMotes(): void {
    const leafGeo = new THREE.PlaneGeometry(0.26, 0.16);
    const colors = [0x86efac, 0xfef08a, 0xbae6fd];

    for (let i = 0; i < 48; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.7,
      });
      const m = new THREE.Mesh(leafGeo, mat);
      const baseY = 1.2 + Math.random() * 5.5;
      m.position.set(
        (Math.random() - 0.5) * ARENA_HALF_W * 1.8,
        baseY,
        (Math.random() - 0.5) * ARENA_HALF_D * 1.8
      );
      this.scene.add(m);
      this.motes.push({
        mesh: m,
        baseY,
        speedX: 0.6 + Math.random() * 1.1,
        speedZ: (Math.random() - 0.5) * 0.9,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  /**
   * Emits water ripple + splash droplets when wading through river
   */
  public emitWaterSplash(pos: THREE.Vector3): void {
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.75,
    });
    const ring = new THREE.Mesh(this.ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pos.x, 0.06, pos.z);
    this.scene.add(ring);
    this.ripples.push({ mesh: ring, age: 0, maxAge: 0.48 });

    const dropMat = new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.85 });
    for (let i = 0; i < 3; i++) {
      const d = new THREE.Mesh(this.dropGeo, dropMat);
      d.position.set(pos.x + (Math.random() - 0.5) * 0.5, 0.18, pos.z + (Math.random() - 0.5) * 0.5);
      this.scene.add(d);
      this.drops.push({
        mesh: d,
        vel: new THREE.Vector3((Math.random() - 0.5) * 2.5, 2.4 + Math.random() * 1.5, (Math.random() - 0.5) * 2.5),
        age: 0,
        maxAge: 0.32,
      });
    }
  }

  public update(dt: number): void {
    this.time += dt;

    // Drift leaves & pollen motes across wind
    for (const m of this.motes) {
      m.mesh.position.x += m.speedX * dt;
      m.mesh.position.z += m.speedZ * dt;
      m.mesh.position.y = m.baseY + Math.sin(this.time * 2.1 + m.phase) * 0.45;
      m.mesh.rotation.x += dt * 1.8;
      m.mesh.rotation.y += dt * 2.2;

      if (m.mesh.position.x > ARENA_HALF_W) m.mesh.position.x = -ARENA_HALF_W;
      if (Math.abs(m.mesh.position.z) > ARENA_HALF_D) m.mesh.position.z *= -0.95;
    }

    // Expand & fade water ripples
    const keptRipples: WaterRipple[] = [];
    for (const r of this.ripples) {
      r.age += dt;
      if (r.age >= r.maxAge) {
        this.scene.remove(r.mesh);
        continue;
      }
      const p = r.age / r.maxAge;
      const s = 0.8 + p * 2.6;
      r.mesh.scale.set(s, s, 1);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = 0.75 * (1 - p);
      keptRipples.push(r);
    }
    this.ripples = keptRipples;

    // Water splash drops
    const keptDrops: SplashDrop[] = [];
    for (const d of this.drops) {
      d.age += dt;
      if (d.age >= d.maxAge) {
        this.scene.remove(d.mesh);
        continue;
      }
      d.vel.y -= 14 * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      keptDrops.push(d);
    }
    this.drops = keptDrops;
  }
}
