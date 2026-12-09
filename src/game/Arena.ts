import * as THREE from 'three';
import {
  ARENA_HALF_D,
  ARENA_HALF_W,
  ArenaObstacle,
  BASE_MAX_HP,
  CrateKind,
  PadSlot,
  RecipeEvaluation,
  RecipeType,
  Team,
} from './types';

export interface BaseStructure {
  team: Team;
  corePos: THREE.Vector3;
  padCenter: THREE.Vector3;
  hp: number;
  maxHp: number;
  coreMesh: THREE.Group;
  coreCrystal: THREE.Mesh;
  padGroup: THREE.Group;
  padSlots: PadSlot[];
  padCrateMeshes: THREE.Group[];
  padSlotCoords: THREE.Vector3[];
  destroyed: boolean;
}

export class Arena {
  public readonly group = new THREE.Group();
  public readonly obstacles: ArenaObstacle[] = [];
  public readonly bases: Record<Team, BaseStructure>;

  constructor() {
    this.buildFloorAndWalls();
    this.buildCoverObstacles();
    this.bases = {
      blue: this.createBase('blue', -22),
      red: this.createBase('red', 22),
    };
  }

  private buildFloorAndWalls(): void {
    const floorGeo = new THREE.PlaneGeometry(ARENA_HALF_W * 2, ARENA_HALF_D * 2);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x263248,
      roughness: 0.9,
      metalness: 0.08,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.group.add(floor);

    const grid = new THREE.GridHelper(ARENA_HALF_W * 2, 28, 0x3b4d6b, 0x31405a);
    grid.position.y = 0.015;
    this.group.add(grid);

    // Central drop zone ring
    const ringGeo = new THREE.RingGeometry(3.2, 4.0, 32);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.65,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.025;
    this.group.add(ring);

    const innerDisk = new THREE.Mesh(
      new THREE.CircleGeometry(3.2, 32),
      new THREE.MeshBasicMaterial({
        color: 0x0ea5e9,
        transparent: true,
        opacity: 0.14,
      })
    );
    innerDisk.rotation.x = -Math.PI / 2;
    innerDisk.position.y = 0.02;
    this.group.add(innerDisk);

    // Arena perimeter walls
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x161f30, roughness: 0.8 });
    const wallSpecs: Array<[number, number, number, number]> = [
      [0, -ARENA_HALF_D - 0.6, ARENA_HALF_W * 2 + 2.4, 1.2],
      [0, ARENA_HALF_D + 0.6, ARENA_HALF_W * 2 + 2.4, 1.2],
      [-ARENA_HALF_W - 0.6, 0, 1.2, ARENA_HALF_D * 2],
      [ARENA_HALF_W + 0.6, 0, 1.2, ARENA_HALF_D * 2],
    ];
    for (const [x, z, w, d] of wallSpecs) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 2.2, d), wallMat);
      wall.position.set(x, 1.1, z);
      wall.castShadow = true;
      wall.receiveShadow = true;
      this.group.add(wall);
    }
  }

  private buildCoverObstacles(): void {
    const coverLayout: Array<{ x: number; z: number; w: number; d: number; h: number }> = [
      { x: -10, z: -7, w: 2.2, d: 3.4, h: 1.8 },
      { x: -10, z: 7, w: 2.2, d: 3.4, h: 1.8 },
      { x: 10, z: -7, w: 2.2, d: 3.4, h: 1.8 },
      { x: 10, z: 7, w: 2.2, d: 3.4, h: 1.8 },
      { x: 0, z: -10, w: 4.2, d: 1.8, h: 1.6 },
      { x: 0, z: 10, w: 4.2, d: 1.8, h: 1.6 },
      { x: -5.5, z: 0, w: 1.8, d: 3.2, h: 1.5 },
      { x: 5.5, z: 0, w: 1.8, d: 3.2, h: 1.5 },
    ];

    const rockMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.75 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.55 });

    for (const c of coverLayout) {
      const block = new THREE.Mesh(new THREE.BoxGeometry(c.w, c.h, c.d), rockMat);
      block.position.set(c.x, c.h / 2, c.z);
      block.castShadow = true;
      block.receiveShadow = true;
      this.group.add(block);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(c.w + 0.12, 0.2, c.d + 0.12), trimMat);
      cap.position.set(c.x, c.h + 0.05, c.z);
      cap.castShadow = true;
      this.group.add(cap);

      this.obstacles.push({
        x: c.x,
        z: c.z,
        halfW: c.w / 2,
        halfD: c.d / 2,
        height: c.h,
      });
    }
  }

  private createBase(team: Team, xPos: number): BaseStructure {
    const color = team === 'blue' ? 0x2563eb : 0xdc2626;
    const accent = team === 'blue' ? 0x60a5fa : 0xf87171;
    const dirToCenter = team === 'blue' ? 1 : -1;

    // Base Core
    const corePos = new THREE.Vector3(xPos, 0, -4.5);
    const coreMesh = new THREE.Group();
    coreMesh.position.copy(corePos);

    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(2.5, 2.8, 0.6, 8),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 })
    );
    plinth.position.y = 0.3;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    coreMesh.add(plinth);

    const tower = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 2.8, 2.6),
      new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.2 })
    );
    tower.position.y = 2.0;
    tower.castShadow = true;
    tower.receiveShadow = true;
    coreMesh.add(tower);

    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.1, 0),
      new THREE.MeshStandardMaterial({
        color: accent,
        emissive: color,
        emissiveIntensity: 0.6,
        roughness: 0.2,
      })
    );
    crystal.position.y = 4.3;
    crystal.castShadow = true;
    coreMesh.add(crystal);

    this.group.add(coreMesh);
    this.obstacles.push({
      x: corePos.x,
      z: corePos.z,
      halfW: 1.9,
      halfD: 1.9,
      height: 3.5,
    });

    // Attached 2x2x2 Stacking Pad
    const padCenter = new THREE.Vector3(xPos + dirToCenter * 2.2, 0, 4.2);
    const padGroup = new THREE.Group();
    padGroup.position.copy(padCenter);

    const padBase = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.2, 3.4),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 })
    );
    padBase.position.y = 0.1;
    padBase.receiveShadow = true;
    padGroup.add(padBase);

    const border = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 0.12, 3.6),
      new THREE.MeshStandardMaterial({
        color: accent,
        emissive: color,
        emissiveIntensity: 0.35,
      })
    );
    border.position.y = 0.06;
    padGroup.add(border);

    const slotOffsets: Array<[number, number]> = [
      [-0.78, -0.78],
      [0.78, -0.78],
      [-0.78, 0.78],
      [0.78, 0.78],
    ];
    const padSlotCoords: THREE.Vector3[] = [];
    for (const [ox, oz] of slotOffsets) {
      const tile = new THREE.Mesh(
        new THREE.BoxGeometry(1.32, 0.06, 1.32),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 })
      );
      tile.position.set(ox, 0.22, oz);
      padGroup.add(tile);
      padSlotCoords.push(new THREE.Vector3(padCenter.x + ox, 0.25, padCenter.z + oz));
    }

    this.group.add(padGroup);

    return {
      team,
      corePos,
      padCenter,
      hp: BASE_MAX_HP,
      maxHp: BASE_MAX_HP,
      coreMesh,
      coreCrystal: crystal,
      padGroup,
      padSlots: [{ crates: [] }, { crates: [] }, { crates: [] }, { crates: [] }],
      padCrateMeshes: [],
      padSlotCoords,
      destroyed: false,
    };
  }

  public getTotalPadCrates(team: Team): number {
    return this.bases[team].padSlots.reduce((acc, s) => acc + s.crates.length, 0);
  }

  public evaluatePadRecipe(team: Team): RecipeEvaluation {
    const slots = this.bases[team].padSlots;
    const counts = slots.map((s) => s.crates.length);
    const total = counts.reduce((a, b) => a + b, 0);
    const isSuper = slots.some((s) => s.crates.includes('super'));

    if (total === 0) {
      return { valid: false, label: 'Empty Pad', outcome: 'NONE', isSuper: false, crateCount: 0 };
    }
    if (total === 1) {
      return {
        valid: true,
        label: isSuper ? 'Super Blaster (1)' : 'Rapid Blaster (1)',
        outcome: 'LIGHT_WEAPON',
        isSuper,
        crateCount: 1,
      };
    }
    // 1x1x4 vertical column
    if (total === 4 && counts.some((c) => c === 4)) {
      return {
        valid: true,
        label: isSuper ? 'Super Trooper (1x1x4)' : 'Squadmate (1x1x4)',
        outcome: 'UNIT',
        isSuper,
        crateCount: 4,
      };
    }
    // 2x2x1 flat base
    if (total === 4 && counts.every((c) => c === 1)) {
      return {
        valid: true,
        label: isSuper ? 'Super Rocket (2x2x1)' : 'Rocket Launcher (2x2x1)',
        outcome: 'HEAVY_GUN',
        isSuper,
        crateCount: 4,
      };
    }
    // 2x2x2 full cube
    if (total === 8 && counts.every((c) => c === 2)) {
      return {
        valid: true,
        label: isSuper ? 'Super Mini-Tank (2x2x2)' : 'Mini-Tank (2x2x2)',
        outcome: 'TANK',
        isSuper,
        crateCount: 8,
      };
    }
    return {
      valid: false,
      label: `Stacking (${total} crates)`,
      outcome: 'NONE',
      isSuper,
      crateCount: total,
    };
  }

  public placeCrateOnPad(team: Team, kind: CrateKind, preferredRecipe: RecipeType): boolean {
    const base = this.bases[team];
    if (base.destroyed) return false;
    const slots = base.padSlots;
    const counts = slots.map((s) => s.crates.length);
    const total = counts.reduce((a, b) => a + b, 0);
    if (total >= 8) return false;

    let targetSlot = -1;
    if (preferredRecipe === 'UNIT') {
      // Stack vertically up to 4 on slot 0 (or whichever slot already has >1)
      const col = counts.findIndex((c) => c > 0 && c < 4);
      const chosen = col >= 0 ? col : 0;
      if (slots[chosen].crates.length < 4 && total < 4) {
        targetSlot = chosen;
      } else {
        targetSlot = counts.findIndex((c) => c < 2);
      }
    } else if (preferredRecipe === 'HEAVY_GUN') {
      // Prefer flat 2x2x1 first
      const flat = counts.findIndex((c) => c === 0);
      targetSlot = flat >= 0 ? flat : counts.findIndex((c) => c < 2);
    } else {
      // TANK: fill lowest height slot first up to height 2
      let minH = 99;
      for (let i = 0; i < 4; i++) {
        if (counts[i] < 2 && counts[i] < minH) {
          minH = counts[i];
          targetSlot = i;
        }
      }
    }

    if (targetSlot < 0) return false;
    slots[targetSlot].crates.push(kind);
    this.rebuildPadVisuals(team);
    return true;
  }

  public clearPad(team: Team): void {
    const base = this.bases[team];
    for (const s of base.padSlots) {
      s.crates = [];
    }
    this.rebuildPadVisuals(team);
  }

  private rebuildPadVisuals(team: Team): void {
    const base = this.bases[team];
    for (const m of base.padCrateMeshes) {
      base.padGroup.remove(m);
    }
    base.padCrateMeshes = [];

    const slotOffsets: Array<[number, number]> = [
      [-0.78, -0.78],
      [0.78, -0.78],
      [-0.78, 0.78],
      [0.78, 0.78],
    ];

    base.padSlots.forEach((slot, sIdx) => {
      const [ox, oz] = slotOffsets[sIdx];
      slot.crates.forEach((kind, level) => {
        const mesh = createCrateVisual(kind, 1.05);
        mesh.position.set(ox, 0.25 + 0.525 + level * 1.06, oz);
        base.padGroup.add(mesh);
        base.padCrateMeshes.push(mesh);
      });
    });
  }

  public clampAndResolveCollisions(pos: THREE.Vector3, radius: number): void {
    pos.x = THREE.MathUtils.clamp(pos.x, -ARENA_HALF_W + radius, ARENA_HALF_W - radius);
    pos.z = THREE.MathUtils.clamp(pos.z, -ARENA_HALF_D + radius, ARENA_HALF_D - radius);

    for (const obs of this.obstacles) {
      const minX = obs.x - obs.halfW - radius;
      const maxX = obs.x + obs.halfW + radius;
      const minZ = obs.z - obs.halfD - radius;
      const maxZ = obs.z + obs.halfD + radius;

      if (pos.x > minX && pos.x < maxX && pos.z > minZ && pos.z < maxZ) {
        const dxLeft = Math.abs(pos.x - minX);
        const dxRight = Math.abs(maxX - pos.x);
        const dzTop = Math.abs(pos.z - minZ);
        const dzBottom = Math.abs(maxZ - pos.z);
        const minPen = Math.min(dxLeft, dxRight, dzTop, dzBottom);
        if (minPen === dxLeft) pos.x = minX;
        else if (minPen === dxRight) pos.x = maxX;
        else if (minPen === dzTop) pos.z = minZ;
        else pos.z = maxZ;
      }
    }
  }

  public reset(): void {
    (['blue', 'red'] as Team[]).forEach((team) => {
      const b = this.bases[team];
      b.hp = b.maxHp;
      b.destroyed = false;
      b.coreCrystal.visible = true;
      b.coreMesh.scale.set(1, 1, 1);
      this.clearPad(team);
    });
  }
}

export function createCrateVisual(kind: CrateKind, size = 1.15): THREE.Group {
  const group = new THREE.Group();
  const baseColor = kind === 'super' ? 0x2563eb : 0xc27d38;
  const trimColor = kind === 'super' ? 0x93c5fd : 0x78451a;

  const box = new THREE.Mesh(
    new THREE.BoxGeometry(size, size, size),
    new THREE.MeshStandardMaterial({
      color: baseColor,
      emissive: kind === 'super' ? 0x1d4ed8 : 0x000000,
      emissiveIntensity: kind === 'super' ? 0.35 : 0,
      roughness: 0.6,
    })
  );
  box.castShadow = true;
  box.receiveShadow = true;
  group.add(box);

  const band1 = new THREE.Mesh(
    new THREE.BoxGeometry(size * 1.04, size * 0.16, size * 1.04),
    new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.5 })
  );
  group.add(band1);

  if (kind === 'super') {
    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(size * 0.24, 0),
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfacc15,
        emissiveIntensity: 0.7,
      })
    );
    star.position.y = size * 0.56;
    group.add(star);
  }
  return group;
}
