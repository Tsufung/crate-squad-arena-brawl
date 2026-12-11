import * as THREE from 'three';
import {
  createCliffRockTexture,
  createCrateTexture,
  createGrassTexture,
  createPadBorderTexture,
  createShadowBlobTexture,
  createWaterTexture,
} from './Textures';
import {
  ARENA_HALF_D,
  ARENA_HALF_W,
  ArenaPlatform,
  BASE_MAX_HP,
  BushZone,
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
  padReadyRing: THREE.Mesh;
  padSlots: PadSlot[];
  padCrateMeshes: THREE.Group[];
  destroyed: boolean;
}

export interface TreeProp {
  position: THREE.Vector3;
  mesh: THREE.Group;
  shakeTimer: number;
  cooldown: number;
  phase: number;
}

const stdCrateTex = createCrateTexture(false);
const superCrateTex = createCrateTexture(true);
const crateShadowTex = createShadowBlobTexture();

export class Arena {
  public readonly group = new THREE.Group();
  public readonly platforms: ArenaPlatform[] = [];
  public readonly trees: TreeProp[] = [];
  public readonly bushes: BushZone[] = [];
  private staticPlatformCount = 0;
  private clouds: THREE.Group[] = [];
  public bases!: Record<Team, BaseStructure>;
  private waterTex: THREE.CanvasTexture;
  private animTime = 0;

  constructor(playerColor: TeamPaletteId = 'blue', enemyColor: TeamPaletteId = 'yellow') {
    this.waterTex = createWaterTexture();
    this.buildSkyAndGround();
    this.buildRiversAndBridges();
    this.buildMountainsHillsAndRocks();
    this.buildTreesAndStealthBushes();
    this.staticPlatformCount = this.platforms.length;
    this.rebuildBases(playerColor, enemyColor);
  }

  private buildSkyAndGround(): void {
    const grassTex = createGrassTexture();
    grassTex.repeat.set(24, 17);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(ARENA_HALF_W * 2, ARENA_HALF_D * 2),
      new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.88, metalness: 0.02 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.group.add(floor);

    const rockTex = createCliffRockTexture();
    rockTex.repeat.set(6, 1);
    const wallMat = new THREE.MeshStandardMaterial({ map: rockTex, roughness: 0.82 });
    const grassRimMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.75 });
    const walls: Array<[number, number, number, number]> = [
      [0, -ARENA_HALF_D - 1.2, ARENA_HALF_W * 2 + 4.8, 2.4],
      [0, ARENA_HALF_D + 1.2, ARENA_HALF_W * 2 + 4.8, 2.4],
      [-ARENA_HALF_W - 1.2, 0, 2.4, ARENA_HALF_D * 2],
      [ARENA_HALF_W + 1.2, 0, 2.4, ARENA_HALF_D * 2],
    ];
    for (const [x, z, w, d] of walls) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 3.6, d), wallMat);
      m.position.set(x, 1.8, z);
      m.castShadow = true;
      m.receiveShadow = true;
      const rim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.25, 0.35, d + 0.25), grassRimMat);
      rim.position.set(x, 3.7, z);
      this.group.add(m, rim);
    }

    // Fluffy clouds over expanded map
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
    const cloudCoords = [
      [-32, 26, -24],
      [26, 28, -22],
      [0, 29, -28],
      [-36, 25, 22],
      [34, 27, 24],
      [-10, 27, 16],
      [14, 26, -8],
    ];
    for (const [cx, cy, cz] of cloudCoords) {
      const cg = new THREE.Group();
      cg.position.set(cx, cy, cz);
      const p1 = new THREE.Mesh(new THREE.SphereGeometry(2.6, 12, 10), cloudMat);
      const p2 = new THREE.Mesh(new THREE.SphereGeometry(2.0, 12, 10), cloudMat);
      p2.position.set(2.1, -0.3, 0.2);
      const p3 = new THREE.Mesh(new THREE.SphereGeometry(1.9, 12, 10), cloudMat);
      p3.position.set(-2.0, -0.34, -0.2);
      cg.add(p1, p2, p3);
      this.group.add(cg);
      this.clouds.push(cg);
    }
  }

  /**
   * Main Central River + 2 Side Creek Fords:
   * - Walking in water slows units to 52% speed & splashes water!
   * - Walking on dry land or the 3 Stone Bridges keeps 100% speed!
   */
  private buildRiversAndBridges(): void {
    const bankMat = new THREE.MeshStandardMaterial({ color: 0xd6b88d, roughness: 0.9 });
    const riverMat = new THREE.MeshStandardMaterial({
      map: this.waterTex,
      roughness: 0.16,
      metalness: 0.14,
    });

    // Main central river (X = -2.8..2.8)
    const mainBanks = new THREE.Mesh(new THREE.PlaneGeometry(6.8, ARENA_HALF_D * 2), bankMat);
    mainBanks.rotation.x = -Math.PI / 2;
    mainBanks.position.set(0, 0.015, 0);
    mainBanks.receiveShadow = true;
    const mainWater = new THREE.Mesh(new THREE.PlaneGeometry(5.6, ARENA_HALF_D * 2), riverMat);
    mainWater.rotation.x = -Math.PI / 2;
    mainWater.position.set(0, 0.032, 0);
    this.group.add(mainBanks, mainWater);

    // Side shallow creeks (X = -20 and X = +20, running between Z = -28..-12 and Z = 12..28)
    for (const cx of [-20, 20]) {
      for (const cz of [-20, 20]) {
        const cb = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 16), bankMat);
        cb.rotation.x = -Math.PI / 2;
        cb.position.set(cx, 0.014, cz);
        const cw = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 15.6), riverMat);
        cw.rotation.x = -Math.PI / 2;
        cw.position.set(cx, 0.03, cz);
        this.group.add(cb, cw);
      }
    }

    // 3 Wide Stone Bridges over Main River (fast dry crossing!)
    for (const bz of [-21, 0, 21]) {
      if (bz === 0) continue; // Center has the Central Island Hill + stepping bridge!
      this.addClimbableHill(0, bz, 7.4, 4.2, 0.38, 0x94a3b8, false);
    }
    // Stepping stone bridges leading onto Central Battle Hill
    this.addClimbableHill(-5.2, 0, 4.0, 3.6, 0.45, 0x94a3b8, false);
    this.addClimbableHill(5.2, 0, 4.0, 3.6, 0.45, 0x94a3b8, false);
  }

  private buildMountainsHillsAndRocks(): void {
    const rockTex = createCliffRockTexture();
    const grassTex = createGrassTexture().clone();
    grassTex.needsUpdate = true;
    grassTex.repeat.set(2, 2);

    // Central 2-Tier Island Battle Hill
    this.addClimbableHill(0, 0, 8.6, 8.6, 0.95, 0x8b7355, true, rockTex, grassTex);
    this.addClimbableHill(0, 0, 5.4, 5.4, 1.8, 0x8b7355, true, rockTex, grassTex);

    // 6 Climbable Grassy Hills across lanes (jumpable high-ground!)
    const climbHills: Array<[number, number, number, number, number]> = [
      [-14, -12, 6.2, 5.4, 1.35],
      [-14, 12, 6.2, 5.4, 1.35],
      [14, -12, 6.2, 5.4, 1.35],
      [14, 12, 6.2, 5.4, 1.35],
      [-29, 0, 5.6, 6.8, 1.25],
      [29, 0, 5.6, 6.8, 1.25],
    ];
    for (const [x, z, w, d, h] of climbHills) {
      this.addClimbableHill(x, z, w, d, h, 0x8b7355, true, rockTex, grassTex);
    }

    // 8 Tall Impassable Chibi Rocky Mountains (interleaved tactical lane dividers!)
    const mountainCoords: Array<[number, number, number]> = [
      [-11, -25, 3.4],
      [11, -25, 3.4],
      [-11, 25, 3.4],
      [11, 25, 3.4],
      [-26, -15, 3.1],
      [26, -15, 3.1],
      [-26, 15, 3.1],
      [26, 15, 3.1],
    ];
    const mtnMat = new THREE.MeshStandardMaterial({ color: 0x78634c, roughness: 0.85 });
    const mtnMidMat = new THREE.MeshStandardMaterial({ color: 0x8f775d, roughness: 0.8 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 });

    for (const [mx, mz, r] of mountainCoords) {
      const mg = new THREE.Group();
      mg.position.set(mx, 0, mz);

      const baseCone = new THREE.Mesh(new THREE.ConeGeometry(r, 5.2, 7), mtnMat);
      baseCone.position.y = 2.6;
      baseCone.castShadow = true;
      baseCone.receiveShadow = true;

      const subPeak = new THREE.Mesh(new THREE.ConeGeometry(r * 0.68, 3.6, 6), mtnMidMat);
      subPeak.position.set(r * 0.42, 1.8, r * 0.25);
      subPeak.castShadow = true;

      const snowCap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.42, 1.65, 7), snowMat);
      snowCap.position.y = 4.42;

      mg.add(baseCone, subPeak, snowCap);
      this.group.add(mg);

      this.platforms.push({
        x: mx,
        z: mz,
        halfW: r * 0.76,
        halfD: r * 0.76,
        topY: 5.2,
        blocking: true,
      });
    }

    // 12 Tactical Rock Boulders / Low Ruin Walls (interleaved cover!)
    const boulders: Array<[number, number, number, number, number]> = [
      [-8, -7, 2.2, 2.6, 1.15],
      [-8, 7, 2.2, 2.6, 1.15],
      [8, -7, 2.2, 2.6, 1.15],
      [8, 7, 2.2, 2.6, 1.15],
      [-21, -7, 2.8, 2.0, 1.2],
      [-21, 7, 2.8, 2.0, 1.2],
      [21, -7, 2.8, 2.0, 1.2],
      [21, 7, 2.8, 2.0, 1.2],
      [-35, -13, 3.0, 2.4, 1.25],
      [-35, 13, 3.0, 2.4, 1.25],
      [35, -13, 3.0, 2.4, 1.25],
      [35, 13, 3.0, 2.4, 1.25],
    ];
    for (const [x, z, w, d, h] of boulders) {
      this.addClimbableHill(x, z, w, d, h, 0x64748b, false);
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
      ? new THREE.MeshStandardMaterial({ map: rockTex, roughness: 0.8 })
      : new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.7 });
    const hill = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), sideMat);
    hill.position.set(x, h / 2, z);
    hill.castShadow = true;
    hill.receiveShadow = true;
    this.group.add(hill);

    if (grassTop) {
      const capMat = grassTex
        ? new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.85 })
        : new THREE.MeshStandardMaterial({ color: 0x30c844, roughness: 0.85 });
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.2, d + 0.16), capMat);
      cap.position.set(x, h + 0.04, z);
      cap.castShadow = true;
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

  private buildTreesAndStealthBushes(): void {
    const treePositions: Array<[number, number]> = [
      [-36, -24],
      [-36, 24],
      [36, -24],
      [36, 24],
      [-28, -27],
      [28, -27],
      [-28, 27],
      [28, 27],
      [-16, -21],
      [16, -21],
      [-16, 21],
      [16, 21],
      [-6, -15],
      [6, -15],
      [-6, 15],
      [6, 15],
      [-32, -7],
      [-32, 7],
      [32, -7],
      [32, 7],
      [-18, 0],
      [18, 0],
    ];

    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });
    const leafDark = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.7 });
    const leafMid = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.65 });
    const leafBright = new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.6 });

    treePositions.forEach(([tx, tz], idx) => {
      const tg = new THREE.Group();
      tg.position.set(tx, 0, tz);

      const shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(3.2, 3.2),
        new THREE.MeshBasicMaterial({ map: crateShadowTex, transparent: true, depthWrite: false })
      );
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.025;
      tg.add(shadow);

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.52, 1.7, 10), trunkMat);
      trunk.position.y = 0.85;
      trunk.castShadow = true;
      tg.add(trunk);

      const c1 = new THREE.Mesh(new THREE.SphereGeometry(1.48, 14, 12), leafDark);
      c1.position.y = 2.25;
      c1.castShadow = true;
      const c2 = new THREE.Mesh(new THREE.SphereGeometry(1.18, 14, 12), leafMid);
      c2.position.set(0.38, 2.95, 0.22);
      c2.castShadow = true;
      const c3 = new THREE.Mesh(new THREE.SphereGeometry(0.86, 12, 10), leafBright);
      c3.position.set(-0.28, 3.35, -0.15);
      c3.castShadow = true;
      tg.add(c1, c2, c3);

      this.group.add(tg);
      this.trees.push({
        position: new THREE.Vector3(tx, 0, tz),
        mesh: tg,
        shakeTimer: 0,
        cooldown: 0,
        phase: idx * 0.9,
      });
      this.platforms.push({
        x: tx,
        z: tz,
        halfW: 0.55,
        halfD: 0.55,
        topY: 3.4,
        blocking: true,
      });
    });

    // 12 Tall Stealth Bushes (Thetan Arena style ambush bushes!)
    const bushClusters: Array<[number, number, number]> = [
      [-9, -15, 2.7],
      [9, -15, 2.7],
      [-9, 15, 2.7],
      [9, 15, 2.7],
      [-23, -3, 2.6],
      [-23, 3, 2.6],
      [23, -3, 2.6],
      [23, 3, 2.6],
      [-15, -5, 2.4],
      [15, 5, 2.4],
      [-5, -26, 2.7],
      [5, 26, 2.7],
    ];
    const bushMat1 = new THREE.MeshStandardMaterial({
      color: 0x16a34a,
      roughness: 0.65,
      transparent: true,
      opacity: 0.88,
    });
    const bushMat2 = new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      roughness: 0.6,
      transparent: true,
      opacity: 0.88,
    });

    for (const [bx, bz, rad] of bushClusters) {
      const bg = new THREE.Group();
      bg.position.set(bx, 0, bz);
      for (let k = 0; k < 6; k++) {
        const ang = (k / 6) * Math.PI * 2;
        const dist = rad * 0.45;
        const puff = new THREE.Mesh(
          new THREE.SphereGeometry(rad * 0.52, 10, 8),
          k % 2 === 0 ? bushMat1 : bushMat2
        );
        puff.position.set(Math.cos(ang) * dist, 0.65, Math.sin(ang) * dist);
        bg.add(puff);
      }
      const centerPuff = new THREE.Mesh(new THREE.SphereGeometry(rad * 0.6, 10, 8), bushMat2);
      centerPuff.position.set(0, 0.85, 0);
      bg.add(centerPuff);
      this.group.add(bg);
      this.bushes.push({ x: bx, z: bz, radius: rad });
    }
  }

  public isInsideStealthBush(x: number, z: number): boolean {
    for (const b of this.bushes) {
      const dx = x - b.x;
      const dz = z - b.z;
      if (dx * dx + dz * dz <= b.radius * b.radius) return true;
    }
    return false;
  }

  public rebuildBases(playerColor: TeamPaletteId, enemyColor: TeamPaletteId): void {
    if (this.bases) {
      this.group.remove(this.bases.player.coreMesh, this.bases.player.padGroup);
      this.group.remove(this.bases.enemy.coreMesh, this.bases.enemy.padGroup);
      while (this.platforms.length > this.staticPlatformCount) {
        this.platforms.pop();
      }
    }
    this.bases = {
      player: this.createBase('player', playerColor, -42.5),
      enemy: this.createBase('enemy', enemyColor, 42.5),
    };
  }

  private createBase(team: Team, paletteId: TeamPaletteId, xPos: number): BaseStructure {
    const pal = TEAM_PALETTES[paletteId];
    const dirToCenter = team === 'player' ? 1 : -1;

    const corePos = new THREE.Vector3(xPos, 0, -5.8);
    const coreMesh = new THREE.Group();
    coreMesh.position.copy(corePos);

    const bunker = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 2.5, 4.6),
      new THREE.MeshStandardMaterial({ color: pal.primaryHex, roughness: 0.45, metalness: 0.15 })
    );
    bunker.position.y = 1.25;
    bunker.castShadow = true;
    bunker.receiveShadow = true;
    coreMesh.add(bunker);

    const doorDisk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.82, 0.82, 0.24, 16),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.5, roughness: 0.3 })
    );
    doorDisk.rotation.z = Math.PI / 2;
    doorDisk.position.set(dirToCenter * 2.32, 1.05, 0);
    coreMesh.add(doorDisk);

    const upperTower = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 1.6, 2.8),
      new THREE.MeshStandardMaterial({ color: pal.darkHex, roughness: 0.5 })
    );
    upperTower.position.y = 3.15;
    upperTower.castShadow = true;
    coreMesh.add(upperTower);

    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 2.0, 8),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.4 })
    );
    pole.position.set(0, 4.7, 0);
    coreMesh.add(pole);

    const roofFlag = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 0.72, 0.08),
      new THREE.MeshStandardMaterial({
        color: pal.primaryHex,
        emissive: pal.darkHex,
        emissiveIntensity: 0.25,
      })
    );
    roofFlag.position.set(0.6, 5.2, 0);
    coreMesh.add(roofFlag);

    this.group.add(coreMesh);
    this.platforms.push({
      x: corePos.x,
      z: corePos.z,
      halfW: 2.35,
      halfD: 2.35,
      topY: 2.5,
      blocking: false,
    });

    const padCenter = new THREE.Vector3(xPos + dirToCenter * 2.6, 0, 5.5);
    const padGroup = new THREE.Group();
    padGroup.position.copy(padCenter);

    const bushMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.7 });
    for (let i = -2; i <= 2; i++) {
      for (const side of [-2.15, 2.15]) {
        const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.44, 10, 8), bushMat);
        b1.position.set(i * 0.85, 0.25, side);
        const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.44, 10, 8), bushMat);
        b2.position.set(side, 0.25, i * 0.85);
        padGroup.add(b1, b2);
      }
    }

    const padTex = createPadBorderTexture(pal.cssBg, false);
    const padBorderMesh = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.16, 3.8),
      new THREE.MeshStandardMaterial({ map: padTex, roughness: 0.55 })
    );
    padBorderMesh.position.y = 0.08;
    padBorderMesh.receiveShadow = true;
    padGroup.add(padBorderMesh);

    const padReadyRing = new THREE.Mesh(
      new THREE.RingGeometry(2.05, 2.35, 32),
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.75,
      })
    );
    padReadyRing.rotation.x = -Math.PI / 2;
    padReadyRing.position.y = 0.06;
    padReadyRing.visible = false;
    padGroup.add(padReadyRing);

    const slotOffsets: Array<[number, number]> = [
      [-0.74, -0.74],
      [0.74, -0.74],
      [-0.74, 0.74],
      [0.74, 0.74],
    ];
    for (const [ox, oz] of slotOffsets) {
      const tile = new THREE.Mesh(
        new THREE.BoxGeometry(1.28, 0.06, 1.28),
        new THREE.MeshStandardMaterial({ color: pal.primaryHex, roughness: 0.45 })
      );
      tile.position.set(ox, 0.18, oz);
      padGroup.add(tile);
    }

    const signPost = new THREE.Group();
    signPost.position.set(-dirToCenter * 2.2, 0, -2.4);
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.1, 1.5, 8),
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 })
    );
    post.position.y = 0.75;
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.65, 0.2),
      new THREE.MeshStandardMaterial({ map: stdCrateTex, roughness: 0.5 })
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
      padReadyRing,
      padSlots: [{ crates: [] }, { crates: [] }, { crates: [] }, { crates: [] }],
      padCrateMeshes: [],
      destroyed: false,
    };
  }

  public updateVisuals(dt: number): void {
    this.animTime += dt;
    this.waterTex.offset.y = (this.waterTex.offset.y + dt * 0.35) % 1;

    for (const t of this.trees) {
      if (t.cooldown > 0) t.cooldown -= dt;
      if (t.shakeTimer > 0) {
        t.shakeTimer -= dt;
        t.mesh.rotation.z = Math.sin(t.shakeTimer * 44) * 0.14;
      } else {
        t.mesh.rotation.z = Math.sin(this.animTime * 1.8 + t.phase) * 0.025;
      }
    }

    this.clouds.forEach((c, idx) => {
      c.position.x += Math.sin(this.animTime * 0.25 + idx) * dt * 0.35;
    });

    for (const team of ['player', 'enemy'] as Team[]) {
      const b = this.bases[team];
      b.roofFlag.rotation.y = Math.sin(this.animTime * 5 + (team === 'player' ? 0 : 2)) * 0.22;
      if (b.padReadyRing.visible) {
        const s = 1 + Math.sin(this.animTime * 6) * 0.05;
        b.padReadyRing.scale.set(s, s, 1);
      }
    }
  }

  public getTotalPadCrates(team: Team): number {
    return this.bases[team].padSlots.reduce((acc, s) => acc + s.crates.length, 0);
  }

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
        labelVi: isSuper ? 'Tiểu Liên Siêu Cấp (1)' : 'Súng Tiểu Liên (1)',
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
        labelVi: isSuper ? 'Hoa Cải Siêu Cấp' : 'Súng Hoa Cải Chùm (2)',
        outcome: 'SHOTGUN',
        isSuper,
        crateCount: 2,
      };
    }
    if (total === 2) {
      return {
        valid: true,
        labelVi: isSuper ? 'Hoa Cải Siêu Cấp (2 ngang)' : 'Súng Hoa Cải Chùm (2 ngang)',
        outcome: 'SHOTGUN',
        isSuper,
        crateCount: 2,
      };
    }
    if (total === 3) {
      return {
        valid: true,
        labelVi: isSuper ? 'Phóng Lựu Siêu Cấp (3)' : 'Súng Phóng Lựu Khói Lửa (3)',
        outcome: 'GRENADE',
        isSuper,
        crateCount: 3,
      };
    }
    if (total < 8) {
      return {
        valid: true,
        labelVi: isSuper
          ? `Tên Lửa Siêu Cấp (${total}/8)`
          : `Tên Lửa Bazooka (${total}/8 - đủ 8 ra Xe Tăng)`,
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
      const existing = counts.findIndex((c) => c === 1);
      targetSlot = existing >= 0 ? existing : 0;
    } else if (preferredRecipe === 'HEAVY_GUN' && total < 4) {
      const empty = counts.findIndex((c) => c === 0);
      targetSlot = empty >= 0 ? empty : counts.findIndex((c) => c < 2);
    } else {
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

    base.padReadyRing.visible = total > 0;
    const pal = TEAM_PALETTES[base.paletteId];
    const mat = base.padBorderMesh.material as THREE.MeshStandardMaterial;
    mat.map = createPadBorderTexture(pal.cssBg, total === 8);
    mat.needsUpdate = true;
  }

  /**
   * Checks if unit is wading in the Main River or Side Creeks (and not standing on bridges/hills!)
   */
  public isInRiver(x: number, z: number, y: number): boolean {
    if (y > 0.22) return false;

    // Main central river (width 5.6 => |x| <= 2.75), except stone bridges at z = -21, 0, +21
    if (Math.abs(x) <= 2.75) {
      if (Math.abs(z + 21) < 2.2 || Math.abs(z - 21) < 2.2 || Math.abs(z) < 4.5) {
        return false;
      }
      return true;
    }

    // Side creeks at x = +-20, z in [-27.8, -12.2] or [12.2, 27.8]
    if (Math.abs(Math.abs(x) - 20) <= 1.55) {
      const az = Math.abs(z);
      if (az >= 12.2 && az <= 27.8) return true;
    }

    return false;
  }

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
    new THREE.MeshStandardMaterial({
      map: kind === 'super' ? superCrateTex : stdCrateTex,
      roughness: 0.42,
      metalness: kind === 'super' ? 0.2 : 0.05,
    })
  );
  box.castShadow = true;
  box.receiveShadow = true;
  group.add(box);

  if (kind === 'super') {
    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(size * 0.22, 0),
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfacc15,
        emissiveIntensity: 0.6,
        roughness: 0.2,
      })
    );
    star.position.y = size * 0.62;
    group.add(star);
  }
  return group;
}
