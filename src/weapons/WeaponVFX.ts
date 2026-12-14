import * as THREE from 'three';
import { PixelFx3D, type CrateSquadPixelFxKind } from './PixelFx3D';

interface VfxParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  gravity: number;
  age: number;
  maxAge: number;
  growRate: number;
  spin: number;
  fadeOut: boolean;
}

export class WeaponVFX {
  private scene: THREE.Scene;
  private particles: VfxParticle[] = [];
  private pixelFx: PixelFx3D;

  private sphereGeo = new THREE.SphereGeometry(0.25, 8, 7);
  private chunkGeo = new THREE.BoxGeometry(0.2, 0.15, 0.24);
  private ringGeo = new THREE.RingGeometry(0.4, 0.9, 24);

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.pixelFx = new PixelFx3D(scene);
  }

  public clear(): void {
    for (const p of this.particles) {
      this.scene.remove(p.mesh);
    }
    this.particles = [];
    this.pixelFx.clear();
  }

  public emitPixelFx(kind: CrateSquadPixelFxKind, pos: THREE.Vector3, worldSize = 4.0): void {
    this.pixelFx.spawn(kind, pos, worldSize);
  }

  /**
   * Muzzle smoke & sparks when firing weapons
   */
  public emitMuzzleBurst(origin: THREE.Vector3, dir: THREE.Vector3, fiery = false): void {
    // Muzzle smoke puff
    const smokeMat = new THREE.MeshBasicMaterial({
      color: fiery ? 0xf97316 : 0xe2e8f0,
      transparent: true,
      opacity: 0.55,
    });
    const puff = new THREE.Mesh(this.sphereGeo, smokeMat);
    puff.position.copy(origin);
    puff.scale.setScalar(0.55);
    this.scene.add(puff);
    this.particles.push({
      mesh: puff,
      vel: dir.clone().multiplyScalar(2.5).add(new THREE.Vector3(0, 1.1, 0)),
      gravity: -1.5,
      age: 0,
      maxAge: 0.26,
      growRate: 2.2,
      spin: 0,
      fadeOut: true,
    });
  }

  /**
   * Rocket / Grenade / Flame flying trail (smoke + fire embers)
   */
  public emitProjectileTrail(pos: THREE.Vector3, mode: 'SMOKE_FIRE' | 'FLAME' | 'SPARK'): void {
    if (mode === 'SPARK') {
      if (Math.random() > 0.45) return;
      const spark = new THREE.Mesh(
        this.sphereGeo,
        new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.7 })
      );
      spark.position.copy(pos);
      spark.scale.setScalar(0.24);
      this.scene.add(spark);
      this.particles.push({
        mesh: spark,
        vel: new THREE.Vector3((Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 1.5),
        gravity: 0,
        age: 0,
        maxAge: 0.14,
        growRate: -1.2,
        spin: 0,
        fadeOut: true,
      });
      return;
    }

    // Thick smoke puff
    const smokeColor = mode === 'FLAME' ? 0x475569 : 0xcbd5e1;
    const smoke = new THREE.Mesh(
      this.sphereGeo,
      new THREE.MeshBasicMaterial({ color: smokeColor, transparent: true, opacity: 0.55 })
    );
    smoke.position.set(
      pos.x + (Math.random() - 0.5) * 0.18,
      pos.y + (Math.random() - 0.5) * 0.18,
      pos.z + (Math.random() - 0.5) * 0.18
    );
    smoke.scale.setScalar(0.5);
    this.scene.add(smoke);
    this.particles.push({
      mesh: smoke,
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.9 + Math.random() * 0.8, (Math.random() - 0.5) * 0.8),
      gravity: -1.2,
      age: 0,
      maxAge: 0.42,
      growRate: 1.8,
      spin: 0,
      fadeOut: true,
    });

    // Core flame ember
    const ember = new THREE.Mesh(
      this.sphereGeo,
      new THREE.MeshBasicMaterial({ color: mode === 'FLAME' ? 0xfacc15 : 0xf97316, transparent: true, opacity: 0.85 })
    );
    ember.position.copy(pos);
    ember.scale.setScalar(mode === 'FLAME' ? 0.65 : 0.42);
    this.scene.add(ember);
    this.particles.push({
      mesh: ember,
      vel: new THREE.Vector3((Math.random() - 0.5) * 1.6, 0.4, (Math.random() - 0.5) * 1.6),
      gravity: 0,
      age: 0,
      maxAge: 0.18,
      growRate: -1.4,
      spin: 0,
      fadeOut: true,
    });
  }

  /**
   * Full Fire + Billowing Dark Smoke + Dirt/Dust Debris + Shockwave Explosion!
   */
  public emitFireExplosion(center: THREE.Vector3, radius: number): void {
    // 0. Crisp Pre-Baked 3D PixelFX Explosion Billboard (zero CPU rasterization!)
    this.pixelFx.spawn('explosion', center, Math.max(3.8, radius * 1.35));

    // 1. Ground shockwave scorch ring
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    const ring = new THREE.Mesh(this.ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(center.x, Math.max(0.08, center.y - 0.3), center.z);
    this.scene.add(ring);
    this.particles.push({
      mesh: ring,
      vel: new THREE.Vector3(),
      gravity: 0,
      age: 0,
      maxAge: 0.34,
      growRate: radius * 3.2,
      spin: 0,
      fadeOut: true,
    });

    // 2. Fiery core spheres (yellow -> orange -> red)
    const fireColors = [0xfef08a, 0xf97316, 0xef4444];
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: fireColors[i % fireColors.length],
        transparent: true,
        opacity: 0.9,
      });
      const fb = new THREE.Mesh(this.sphereGeo, mat);
      fb.position.set(
        center.x + (Math.random() - 0.5) * radius * 0.5,
        center.y + Math.random() * 0.6,
        center.z + (Math.random() - 0.5) * radius * 0.5
      );
      fb.scale.setScalar(0.9 + Math.random() * 0.8);
      this.scene.add(fb);
      this.particles.push({
        mesh: fb,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 5,
          2.0 + Math.random() * 3.5,
          (Math.random() - 0.5) * 5
        ),
        gravity: -2.0,
        age: 0,
        maxAge: 0.32 + Math.random() * 0.14,
        growRate: radius * 1.4,
        spin: 0,
        fadeOut: true,
      });
    }

    // 3. Rising dark billowing smoke clouds!
    const smokeColors = [0x334155, 0x475569, 0x1e293b];
    for (let i = 0; i < 5; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: smokeColors[i % smokeColors.length],
        transparent: true,
        opacity: 0.68,
      });
      const sm = new THREE.Mesh(this.sphereGeo, mat);
      sm.position.set(
        center.x + (Math.random() - 0.5) * radius * 0.7,
        center.y + 0.3 + Math.random() * 0.5,
        center.z + (Math.random() - 0.5) * radius * 0.7
      );
      sm.scale.setScalar(1.0 + Math.random() * 0.7);
      this.scene.add(sm);
      this.particles.push({
        mesh: sm,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 3.2,
          2.8 + Math.random() * 2.8,
          (Math.random() - 0.5) * 3.2
        ),
        gravity: -1.5,
        age: 0,
        maxAge: 0.75 + Math.random() * 0.35,
        growRate: 2.4,
        spin: 0,
        fadeOut: true,
      });
    }

    // 4. Flying dirt, rock & dust debris!
    const debrisColors = [0x78350f, 0xa88c6d, 0xf59e0b];
    for (let i = 0; i < 10; i++) {
      const mat = new THREE.MeshLambertMaterial({ color: debrisColors[i % debrisColors.length] });
      const ch = new THREE.Mesh(this.chunkGeo, mat);
      ch.position.copy(center);
      this.scene.add(ch);
      this.particles.push({
        mesh: ch,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 12,
          5 + Math.random() * 6.5,
          (Math.random() - 0.5) * 12
        ),
        gravity: 22,
        age: 0,
        maxAge: 0.6 + Math.random() * 0.25,
        growRate: -0.6,
        spin: (Math.random() - 0.5) * 15,
        fadeOut: false,
      });
    }
  }

  /**
   * Bullet hit dust & sparks
   */
  public emitBulletImpact(pos: THREE.Vector3): void {
    this.pixelFx.spawn('spark', pos, 1.85);
    const dustMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.65 });
    for (let i = 0; i < 2; i++) {
      const m = new THREE.Mesh(this.sphereGeo, dustMat.clone());
      m.position.copy(pos);
      m.scale.setScalar(0.32);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 4,
          1.2 + Math.random() * 2,
          (Math.random() - 0.5) * 4
        ),
        gravity: 8,
        age: 0,
        maxAge: 0.24,
        growRate: 1.2,
        spin: 0,
        fadeOut: true,
      });
    }
  }

  public update(dt: number): void {
    const kept: VfxParticle[] = [];
    for (const p of this.particles) {
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.scene.remove(p.mesh);
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.growRate !== 0) {
        const nextScale = Math.max(0.05, p.mesh.scale.x + p.growRate * dt);
        p.mesh.scale.setScalar(nextScale);
      }
      if (p.spin !== 0) {
        p.mesh.rotation.x += p.spin * dt;
        p.mesh.rotation.y += p.spin * 0.8 * dt;
      }
      if (p.fadeOut) {
        const mat = p.mesh.material as THREE.MeshBasicMaterial;
        mat.opacity = Math.max(0, (1 - p.age / p.maxAge) * 0.8);
      }
      kept.push(p);
    }
    this.particles = kept;
    this.pixelFx.update(dt);
  }
}
