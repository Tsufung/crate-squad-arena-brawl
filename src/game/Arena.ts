import * as THREE from 'three';
import {
  createCliffRockTexture,
  createCrateTexture,
  createGrassTexture,
  createPadBorderTexture,
  createWaterTexture,
} from './Textures';
import {
  ARENA_HALF_D,
  ARENA_HALF_W,
  ArenaPlatform,
  BASE_MAX_HP,
  CrateKind,
  MAX_UNITS_PER_TEAM,
  PadSlot,
  RecipeEvaluation,
  RecipeType,
  TEAM_PALETTES,
  Team,
  TeamPaletteId,
} from './types';

export interface BaseStructure {
  team: Team;
  paletteId: TeamPaletteId;
  corePos: THREE.Vector3;
  padCenter: THREE.Vector3;
  hp: number;
  maxHp: number;
  coreMesh: THREE.Group;
  roofFlag: THREE.Mesh;
  padGroup: THREE.Group;
  padBorderMesh: THREE.Mesh;
  padSlots: PadSlot[];
  padCrateMeshes: THREE.Group[];
  destroyed: boolean;
}

export interface TreeProp {
  position: THREE.Vector3;
  mesh: THREE.Group;
  shakeTimer: number;
  cooldown: number;
}

const stdCrateTex = createCrateTexture(false);
const superCrateTex = createCrateTexture(true);

export class Arena {
  public readonly group = new THREE.Group();
  public readonly platforms: ArenaPlatform[] = [];
  public readonly trees: TreeProp[] = [];
  public bases!: Record<Team, BaseStructure>;
  private waterTex: THREE.CanvasTexture;

  constructor(playerColor: TeamPaletteId = 'blue', enemyColor: TeamPaletteId = 'yellow') {
    this.waterTex = createWaterTexture();
    this.buildSkyAndGround();
    this.buildRiverAndHills();
    this.buildTrees();
    this.rebuildBases(playerColor, enemyColor);
  }

  private buildSkyAndGround(): void {
    const grassTex = createGrassTexture();
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(ARENA_HALF_W * 2, ARENA_HALF_D * 2),
      new THREE.MeshLambertMaterial({ map: grassTex })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.group.add(floor);

    // Outer rocky cliff border around park
    const rockTex = createCliffRockTexture();
    const wallMat = new THREE.MeshLambertMaterial({ map: rockTex });
    const walls: Array<[number, number, number, number]> = [
      [0, -ARENA_HALF_D - 1.0, ARENA_HALF_W * 2 + 4, 2.0],
      [0, ARENA_HALF_D + 1.0, ARENA_HALF_W * 2 + 4, 2.0],
      [-ARENA_HALF_W - 1.0, 0, 2.0, ARENA_HALF_D * 2],
      [ARENA_HALF_W + 1.0, 0, 2.0, ARENA_HALF_D * 2],
    ];
    for (const [x, z, w, d] of walls) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 3.2, d), wallMat);
      m.position.set(x, 1.6, z);
      m.castShadow = true;
      m.receiveShadow = true;
      this.group.add(m);
    }

    // Fluffy low-poly sky clouds
    const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const cloudCoords = [
      [-18, 22, -16],
      [14, 24, -15],
      [0, 25, -20],
      [-22, 21, 14],
      [20, 23, 15],
    ];
    for (const [cx, cy, cz] of cloudCoords) {
      const cg = new THREE.Group();
      cg.position.set(cx, cy, cz);
      const p1 = new THREE.Mesh(new THREE.SphereGeometry(2.2, 8, 8), cloudMat);
      const p2 = new THREE.Mesh(new THREE.SphereGeometry(1.7, 8, 8), cloudMat);
      p2.position.set(1.8, -0.3, 0.2);
      const p3 = new THREE.Mesh(new THREE.SphereGeometry(1.6, 8, 8), cloudMat);
      p3.position.set(-1.7, -0.35, -0.2);
      cg.add(p1, p2, p3);
      this.group.add(cg);
    }
  }

  private buildRiverAndHills(): void {
    const rockTex = createCliffRockTexture();
    const grassTex = createGrassTexture().clone();
    grassTex.needsUpdate = true;
    grassTex.repeat.set(2, 2);

    // Sparkling river across X = 0
    const river = new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, ARENA_HALF_D * 2),
      new THREE.MeshBasicMaterial({ map: this.waterTex })
    );
    river.rotation.x = -Math.PI / 2;
    river.position.set(0, 0.03, 0);
    this.group.add(river);

    // Stone bridges across river (z = -9 and z = +9)
    for (const bz of [-9.5, 9.5]) {
      this.addClimbableHill(0, bz, 5.2, 3.2, 0.35, 0x94a3b8, false);
    }

    // Central Battle Hill (Jump up onto step 0.9m -> plateau 1.75m!)
    this.addClimbableHill(0, 0, 7.6, 7.6, 0.9, 0x8b7355, true);
    this.addClimbableHill(0, 0, 5.2, 5.2, 1.75, 0x8b7355, true);

    // 4 Side Tactical Hills (players can JUMP onto them for high ground!)
    const hillSpecs: Array<[number, number, number, number, number]> = [
      [-11.5, -8.5, 5.0, 4.4, 1.35],
      [-11.5, 8.5, 5.0, 4.4, 1.35],
      [11.5, -8.5, 5.0, 4.4, 1.35],
      [11.5, 8.5, 5.0, 4.4, 1.35],
      // Low stone cover walls near mid-river (jumpable!)
      [-6.2, -2.5, 1.6, 3.0, 1.15],
      [6.2, 2.5, 1.6, 3.0, 1.15],
    ];
    for (const [x, z, w, d, h] of hillSpecs) {
      this.addClimbableHill(x, z, w, d, h, 0x8b7355, h >= 1.3, rockTex, grassTex);
    }
  }

  private addClimbableHill(
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    colorHex: number,
    grassTop: boolean,
    rockTex?: THREE.CanvasTexture,
    grassTex?: THREE.CanvasTexture
  ): void {
    const sideMat = rockTex
      ? new THREE.MeshLambertMaterial({ map: rockTex })
      : new THREE.MeshLambertMaterial({ color: colorHex });
    const hill = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), sideMat);
    hill.position.set(x, h / 2, z);
    hill.castShadow = true;
    hill.receiveShadow = true;
    this.group.add(hill);

    if (grassTop) {
      const capMat = grassTex
        ? new THREE.MeshLambertMaterial({ map: grassTex })
        : new THREE.MeshLambertMaterial({ color: 0x30c844 });
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w - 0.15, 0.14, d - 0.15), capMat);
      cap.position.set(x, h + 0.04, z);
      cap.receiveShadow = true;
      this.group.add(cap);
    }

    this.platforms.push({
      x,
      z,
      halfW: w / 2,
      halfD: d / 2,
      topY: h,
      blocking: false,
    });
  }

  private buildTrees(): void {
    const treePositions: Array<[number, number]> = [
      [-17, -13],
      [-17, 13],
      [17, -13],
      [17, 13],
      [-6.5, -14],
      [6.5, -14],
      [-6.5, 14],
      [6.5, 14],
    ];

    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x854d0e });
    const leafMat = new THREE.MeshLambertMaterial({ color: 0x15803d });
    const leafHighlight = new THREE.MeshLambertMaterial({ color: 0x22c55e });

    for (const [tx, tz] of treePositions) {
      const tg = new THREE.Group();
      tg.position.set(tx, 0, tz);

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 1.6, 8), trunkMat);
      trunk.position.y = 0.8;
      trunk.castShadow = true;
      tg.add(trunk);

      const crown1 = new THREE.Mesh(new THREE.SphereGeometry(1.45, 10, 8), leafMat);
      crown1.position.y = 2.3;
      crown1.castShadow = true;
      tg.add(crown1);

      const crown2 = new THREE.Mesh(new THREE.SphereGeometry(1.05, 10, 8), leafHighlight);
      crown2.position.set(0.3, 3.05, 0.2);
      crown2.castShadow = true;
      tg.add(crown2);

      this.group.add(tg);
      this.trees.push({ position: new THREE.Vector3(tx, 0, tz), mesh: tg, shakeTimer: 0, cooldown: 0 });
      this.platforms.push({
        x: tx,
        z: tz,
        halfW: 0.55,
        halfD: 0.55,
        topY: 3.4,
        blocking: true,
      });
    }
  }

  public rebuildBases(playerColor: TeamPaletteId, enemyColor: TeamPaletteId): void {
    if (this.bases) {
      this.group.remove(this.bases.player.coreMesh, this.bases.player.padGroup);
      this.group.remove(this.bases.enemy.coreMesh, this.bases.enemy.padGroup);
      // Remove old base platforms (keep static hills/trees)
      while (this.platforms.length > 18) {
        this.platforms.pop();
      }
    }
    this.bases = {
      player: this.createBase('player', playerColor, -23.5),
      enemy: this.createBase('enemy', enemyColor, 23.5),
    };
  }

  private createBase(team: Team, paletteId: TeamPaletteId, xPos: number): BaseStructure {
    const pal = TEAM_PALETTES[paletteId];
    const dirToCenter = team === 'player' ? 1 : -1;

    // Classic Armored Bunker Watchtower Base
    const corePos = new THREE.Vector3(xPos, 0, -5.2);
    const coreMesh = new THREE.Group();
    coreMesh.position.copy(corePos);

    const bunker = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 2.3, 4.2),
      new THREE.MeshLambertMaterial({ color: pal.primaryHex })
    );
    bunker.position.y = 1.15;
    bunker.castShadow = true;
    bunker.receiveShadow = true;
    coreMesh.add(bunker);

    // Keyhole front emblem like classic PS1 base
    const doorDisk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 0.75, 0.2, 14),
      new THREE.MeshLambertMaterial({ color: 0xcbd5e1 })
    );
    doorDisk.rotation.z = Math.PI / 2;
    doorDisk.position.set(dirToCenter * 2.12, 1.0, 0);
    coreMesh.add(doorDisk);

    const upperTower = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 1.5, 2.6),
      new THREE.MeshLambertMaterial({ color: pal.darkHex })
    );
    upperTower.position.y = 2.95;
    upperTower.castShadow = true;
    coreMesh.add(upperTower);

    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 1.8, 6),
      new THREE.MeshLambertMaterial({ color: 0xf8fafc })
    );
    pole.position.set(0, 4.4, 0);
    coreMesh.add(pole);

    const roofFlag = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.65, 0.08),
      new THREE.MeshBasicMaterial({ color: pal.primaryHex })
    );
    roofFlag.position.set(0.55, 4.9, 0);
    coreMesh.add(roofFlag);

    this.group.add(coreMesh);

    // Climbable bunker lower roof (if player jumps from hill/crate)
    this.platforms.push({
      x: corePos.x,
      z: corePos.z,
      halfW: 2.15,
      halfD: 2.15,
      topY: 2.35,
      blocking: false,
    });

    // Classic Arrow-Bordered 2x2x2 Stacking Pad surrounded by green bushes
    const padCenter = new THREE.Vector3(xPos + dirToCenter * 2.4, 0, 4.8);
    const padGroup = new THREE.Group();
    padGroup.position.copy(padCenter);

    // Bush ring around pad
    const bushMat = new THREE.MeshLambertMaterial({ color: 0x16a34a });
    for (let i = -2; i <= 2; i++) {
      for (const side of [-2.15, 2.15]) {
        const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.42, 7, 6), bushMat);
        b1.position.set(i * 0.85, 0.25, side);
        const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.42, 7, 6), bushMat);
        b2.position.set(side, 0.25, i * 0.85);
        padGroup.add(b1, b2);
      }
    }

    const padTex = createPadBorderTexture(pal.cssBg, false);
    const padBorderMesh = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.16, 3.8),
      new THREE.MeshLambertMaterial({ map: padTex })
    );
    padBorderMesh.position.y = 0.08;
    padBorderMesh.receiveShadow = true;
    padGroup.add(padBorderMesh);

    const slotOffsets: Array<[number, number]> = [
      [-0.74, -0.74],
      [0.74, -0.74],
      [-0.74, 0.74],
      [0.74, 0.74],
    ];
    for (const [ox, oz] of slotOffsets) {
      const tile = new THREE.Mesh(
        new THREE.BoxGeometry(1.28, 0.06, 1.28),
        new THREE.MeshLambertMaterial({ color: pal.primaryHex })
      );
      tile.position.set(ox, 0.18, oz);
      padGroup.add(tile);
    }

    // Wooden arrow signpost next to pad (like classic PS1 crate sign!)
    const signPost = new THREE.Group();
    signPost.position.set(-dirToCenter * 2.2, 0, -2.4);
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.1, 1.5, 6),
      new THREE.MeshLambertMaterial({ color: 0x78350f })
    );
    post.position.y = 0.75;
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.65, 0.2),
      new THREE.MeshLambertMaterial({ map: stdCrateTex })
    );
    signBoard.position.y = 1.45;
    signPost.add(post, signBoard);
    padGroup.add(signPost);

    this.group.add(padGroup);

    return {
      team,
      paletteId,
      corePos,
      padCenter,
      hp: BASE_MAX_HP,
      maxHp: BASE_MAX_HP,
      coreMesh,
      roofFlag,
      padGroup,
      padBorderMesh,
      padSlots: [{ crates: [] }, { crates: [] }, { crates: [] }, { crates: [] }],
      padCrateMeshes: [],
      destroyed: false,
    };
  }

  public updateVisuals(dt: number): void {
    this.waterTex.offset.y = (this.waterTex.offset.y + dt * 0.35) % 1;
    for (const t of this.trees) {
      if (t.cooldown > 0) t.cooldown -= dt;
      if (t.shakeTimer > 0) {
        t.shakeTimer -= dt;
        t.mesh.rotation.z = Math.sin(t.shakeTimer * 40) * 0.12;
      } else {
        t.mesh.rotation.z = 0;
      }
    }
  }

  public getTotalPadCrates(team: Team): number {
    return this.bases[team].padSlots.reduce((acc, s) => acc + s.crates.length, 0);
  }

  /**
   * Evaluates 2x2x2 Stacking Pad with ZERO invalid dead-ends:
   * - 1 crate -> Rapid Blaster
   * - 2 vertical ([2,0,0,0]) -> Spawn Buddy Unit (or Grenade Launcher if 4/4 full)
   * - 2 or 3 flat -> Grenade Launcher
   * - 4..7 crates -> Rocket Launcher (Bazooka)
   * - 8 crates (full 2x2x2) -> Mini-Tank!
   */
  public evaluatePadRecipe(team: Team, currentTeamUnits = 2): RecipeEvaluation {
    const slots = this.bases[team].padSlots;
    const counts = slots.map((s) => s.crates.length);
    const total = counts.reduce((a, b) => a + b, 0);
    const isSuper = slots.some((s) => s.crates.includes('super'));

    if (total === 0) {
      return { valid: false, labelVi: 'Bệ trống (0/8)', outcome: 'NONE', isSuper: false, crateCount: 0 };
    }
    if (total === 1) {
      return {
        valid: true,
        labelVi: isSuper ? 'Súng Tiểu Liên Siêu Cấp (1)' : 'Súng Tiểu Liên (1)',
        outcome: 'LIGHT_WEAPON',
        isSuper,
        crateCount: 1,
      };
    }
    if (total === 2 && counts.some((c) => c === 2)) {
      if (currentTeamUnits < MAX_UNITS_PER_TEAM) {
        return {
          valid: true,
          labelVi: isSuper ? 'Chiến Binh Siêu Cấp (2 dọc)' : 'Gọi Đồng Đội Mới (2 dọc)',
          outcome: 'UNIT',
          isSuper,
          crateCount: 2,
        };
      }
      return {
        valid: true,
        labelVi: isSuper ? 'Súng Phóng Lựu Siêu Cấp' : 'Súng Phóng Lựu (Đội đã đủ 4/4)',
        outcome: 'GRENADE',
        isSuper,
        crateCount: 2,
      };
    }
    if (total <= 3) {
      return {
        valid: true,
        labelVi: isSuper ? 'Súng Phóng Lựu Siêu Cấp' : `Súng Phóng Lựu (${total} thùng)`,
        outcome: 'GRENADE',
        isSuper,
        crateCount: total,
      };
    }
    if (total < 8) {
      return {
        valid: true,
        labelVi: isSuper
          ? `Tên Lửa Siêu Cấp (${total}/8)`
          : `Súng Tên Lửa (${total}/8 - đủ 8 ra Xe Tăng)`,
        outcome: 'HEAVY_GUN',
        isSuper,
        crateCount: total,
      };
    }
    return {
      valid: true,
      labelVi: isSuper ? 'SIÊU XE TĂNG (8/8)!' : 'XE TĂNG CHIẾN ĐẤU (8/8)!',
      outcome: 'TANK',
      isSuper,
      crateCount: 8,
    };
  }

  public placeCrateOnPad(
    team: Team,
    kind: CrateKind,
    preferredRecipe: RecipeType,
    teamUnitCount: number
  ): boolean {
    const base = this.bases[team];
    if (base.destroyed) return false;
    const slots = base.padSlots;
    const counts = slots.map((s) => s.crates.length);
    const total = counts.reduce((a, b) => a + b, 0);
    if (total >= 8) return false;

    let targetSlot = -1;
    if (preferredRecipe === 'UNIT' && teamUnitCount < MAX_UNITS_PER_TEAM && total < 2) {
      // Stack 2 vertically in whichever slot already has 1, or slot 0
      const existing = counts.findIndex((c) => c === 1);
      targetSlot = existing >= 0 ? existing : 0;
    } else if (preferredRecipe === 'HEAVY_GUN' && total < 4) {
      const empty = counts.findIndex((c) => c === 0);
      targetSlot = empty >= 0 ? empty : counts.findIndex((c) => c < 2);
    } else {
      // Fill lowest slot up to height 2 (never exceeds 2 -> guarantees clean 2x2x2!)
      let minH = 99;
      for (let i = 0; i < 4; i++) {
        if (counts[i] < 2 && counts[i] < minH) {
          minH = counts[i];
          targetSlot = i;
        }
      }
    }

    if (targetSlot < 0 || slots[targetSlot].crates.length >= 2) return false;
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
      [-0.74, -0.74],
      [0.74, -0.74],
      [-0.74, 0.74],
      [0.74, 0.74],
    ];

    let total = 0;
    base.padSlots.forEach((slot, sIdx) => {
      const [ox, oz] = slotOffsets[sIdx];
      slot.crates.forEach((kind, level) => {
        total++;
        const mesh = createCrateVisual(kind, 1.12);
        mesh.position.set(ox, 0.18 + 0.56 + level * 1.13, oz);
        base.padGroup.add(mesh);
        base.padCrateMeshes.push(mesh);
      });
    });

    // Turn pad golden yellow when 8/8 Tank stack is ready, just like classic PS1!
    const pal = TEAM_PALETTES[base.paletteId];
    const mat = base.padBorderMesh.material as THREE.MeshLambertMaterial;
    mat.map = createPadBorderTexture(pal.cssBg, total === 8);
    mat.needsUpdate = true;
  }

  public isInRiver(x: number, z: number, y: number): boolean {
    if (y > 0.25) return false;
    if (Math.abs(x) > 1.75) return false;
    // Bridges at z = -9.5 and +9.5
    if (Math.abs(z + 9.5) < 1.7 || Math.abs(z - 9.5) < 1.7) return false;
    return true;
  }

  /**
   * 3D vertical collision & support height:
   * - If unit is high enough (`currentY >= plat.topY - 0.48`), unit stands ON TOP of the hill/platform!
   * - Otherwise, horizontal penetration is pushed out until unit jumps high enough!
   */
  public resolveMovementAndSupport(pos: THREE.Vector3, radius: number, currentY: number): number {
    pos.x = THREE.MathUtils.clamp(pos.x, -ARENA_HALF_W + radius, ARENA_HALF_W - radius);
    pos.z = THREE.MathUtils.clamp(pos.z, -ARENA_HALF_D + radius, ARENA_HALF_D - radius);

    let supportY = 0;

    for (const plat of this.platforms) {
      const minX = plat.x - plat.halfW - radius;
      const maxX = plat.x + plat.halfW + radius;
      const minZ = plat.z - plat.halfD - radius;
      const maxZ = plat.z + plat.halfD + radius;

      if (pos.x > minX && pos.x < maxX && pos.z > minZ && pos.z < maxZ) {
        if (!plat.blocking && currentY >= plat.topY - 0.48) {
          supportY = Math.max(supportY, plat.topY);
        } else {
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

    return supportY;
  }

  public reset(playerColor: TeamPaletteId, enemyColor: TeamPaletteId): void {
    this.rebuildBases(playerColor, enemyColor);
  }
}

export function createCrateVisual(kind: CrateKind, size = 1.15): THREE.Group {
  const group = new THREE.Group();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(size, size, size),
    new THREE.MeshLambertMaterial({
      map: kind === 'super' ? superCrateTex : stdCrateTex,
    })
  );
  box.castShadow = true;
  box.receiveShadow = true;
  group.add(box);

  if (kind === 'super') {
    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(size * 0.22, 0),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    star.position.y = size * 0.62;
    group.add(star);
  }
  return group;
}
