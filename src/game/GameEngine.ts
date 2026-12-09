import * as THREE from 'three';
import { SoundFX } from '../audio/SoundFX';
import { AIController, AIWorldView } from './AIController';
import { Arena } from './Arena';
import {
  BikeObjective,
  buildBikeObjectiveMesh,
  buildCrateEntityMesh,
  buildPickupMesh,
  buildTankMesh,
  buildUnitMesh,
  CrateEntity,
  ExplosionEffect,
  PickupEntity,
  ProjectileEntity,
  TankEntity,
  UnitEntity,
} from './Entities';
import {
  ARENA_HALF_D,
  ARENA_HALF_W,
  CAMPAIGN_MISSIONS,
  CampaignMission,
  CrateKind,
  DEFAULT_SETTINGS,
  GameSettings,
  HERO_SPECS,
  HeroId,
  HudSnapshot,
  MAX_UNITS_PER_TEAM,
  RadarDot,
  RecipeType,
  SquadOrder,
  TEAM_PALETTES,
  Team,
  TeamPaletteId,
  UnitClass,
} from './types';

export interface MatchConfig {
  mission: CampaignMission;
  playerPalette: TeamPaletteId;
  enemyPalette: TeamPaletteId;
  heroId: HeroId;
}

export class GameEngine implements AIWorldView {
  public readonly scene = new THREE.Scene();
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly arena: Arena;
  public readonly sfx = new SoundFX();
  private readonly ai = new AIController();

  public settings: GameSettings = { ...DEFAULT_SETTINGS };
  public paused = true; // Starts on Title Menu with live diorama camera!
  public inMenuDiorama = true;

  public currentConfig: MatchConfig = {
    mission: CAMPAIGN_MISSIONS[0],
    playerPalette: 'blue',
    enemyPalette: 'yellow',
    heroId: 'commando',
  };

  public units: UnitEntity[] = [];
  public crates: CrateEntity[] = [];
  public tanks: TankEntity[] = [];
  public pickups: PickupEntity[] = [];
  public projectiles: ProjectileEntity[] = [];
  private explosions: ExplosionEffect[] = [];
  private bikeObj: BikeObjective | null = null;
  private cansCollected = 0;

  public activePlayerUnit: UnitEntity | null = null;
  public playerOrder: SquadOrder = 'GATHER';
  public playerRecipe: RecipeType = 'UNIT';

  private nextId = 1;
  private crateSpawnTimer = 1.0;
  private superCrateTimer = 10.0;
  private timeRemaining = 600;
  private matchResult: 'PLAYING' | 'VICTORY' | 'DEFEAT' = 'PLAYING';
  private resultReason = '';
  private bannerText = '';
  private bannerTimer = 0;
  private dioramaAngle = 0;

  private input = { moveX: 0, moveZ: 0, actionHeld: false };
  private keysDown = new Set<string>();

  private lastTime = performance.now();
  private fpsSamples: number[] = [];
  private currentFps = 60;
  private dirLight!: THREE.DirectionalLight;
  private onHudUpdate: (snap: HudSnapshot) => void;

  constructor(canvas: HTMLCanvasElement, onHudUpdate: (snap: HudSnapshot) => void) {
    this.onHudUpdate = onHudUpdate;
    this.loadSavedSettings();

    // Bright sunny sky blue like classic PS1 park!
    this.scene.background = new THREE.Color(0x60bdfc);
    this.scene.fog = new THREE.Fog(0x60bdfc, 52, 105);

    this.camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.5, 160);
    this.camera.position.set(0, 22, 26);

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = this.settings.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.setupLights();
    this.arena = new Arena('blue', 'yellow');
    this.scene.add(this.arena.group);

    this.setupKeyboardFallback();
    window.addEventListener('resize', this.handleResize);

    // Populate background preview match
    this.setupEntitiesForMatch();
  }

  private loadSavedSettings(): void {
    try {
      const raw = localStorage.getItem('cratesquad_settings_v2');
      if (raw) {
        this.settings = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
      }
    } catch {
      // ignore storage errors
    }
    this.sfx.applyVolumes(this.settings.bgmVolume, this.settings.sfxVolume);
  }

  public updateSettings(next: GameSettings): void {
    this.settings = { ...next };
    this.sfx.applyVolumes(this.settings.bgmVolume, this.settings.sfxVolume);
    this.renderer.shadowMap.enabled = this.settings.shadows;
    try {
      localStorage.setItem('cratesquad_settings_v2', JSON.stringify(this.settings));
    } catch {
      // ignore
    }
  }

  private setupLights(): void {
    const hemi = new THREE.HemisphereLight(0xffffff, 0x22c55e, 1.05);
    this.scene.add(hemi);

    this.dirLight = new THREE.DirectionalLight(0xfffbeb, 1.35);
    this.dirLight.position.set(20, 34, 22);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(1024, 1024);
    this.dirLight.shadow.camera.near = 5;
    this.dirLight.shadow.camera.far = 95;
    const d = 34;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.scene.add(this.dirLight);
  }

  private handleResize = (): void => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  };

  private setupKeyboardFallback(): void {
    window.addEventListener('keydown', (e) => {
      this.keysDown.add(e.code);
      if (this.paused || this.inMenuDiorama) return;
      if (e.code === 'KeyJ') this.triggerActionTap();
      if (e.code === 'KeyK') this.triggerSmashOrOpen();
      if (e.code === 'KeyL') this.triggerSkill();
      if (e.code === 'Space') this.triggerJump();
      if (e.code === 'KeyQ') this.switchActiveUnit();
      if (e.code === 'KeyE') this.toggleSquadOrder();
      if (e.code === 'KeyR') this.cycleRecipe();
    });
    window.addEventListener('keyup', (e) => {
      this.keysDown.delete(e.code);
    });
  }

  public startLoop(): void {
    this.lastTime = performance.now();
    const tick = (now: number) => {
      requestAnimationFrame(tick);
      const dt = Math.min((now - this.lastTime) / 1000, 0.05);
      this.lastTime = now;

      if (dt > 0) {
        this.fpsSamples.push(1 / dt);
        if (this.fpsSamples.length > 20) this.fpsSamples.shift();
        this.currentFps = Math.round(
          this.fpsSamples.reduce((a, b) => a + b, 0) / this.fpsSamples.length
        );
      }

      this.update(dt);
      this.renderer.render(this.scene, this.camera);
    };
    requestAnimationFrame(tick);
  }

  public startMatch(config?: Partial<MatchConfig>): void {
    if (config) {
      this.currentConfig = { ...this.currentConfig, ...config };
    }
    // Ensure enemy color differs from player color
    if (this.currentConfig.enemyPalette === this.currentConfig.playerPalette) {
      this.currentConfig.enemyPalette = this.currentConfig.playerPalette === 'yellow' ? 'red' : 'yellow';
    }
    this.inMenuDiorama = false;
    this.paused = false;
    this.sfx.startBGM();
    this.setupEntitiesForMatch();
  }

  public returnToMainMenu(): void {
    this.inMenuDiorama = true;
    this.paused = true;
    this.input.moveX = 0;
    this.input.moveZ = 0;
    this.input.actionHeld = false;
  }

  private setupEntitiesForMatch(): void {
    for (const u of this.units) this.scene.remove(u.mesh);
    for (const c of this.crates) this.scene.remove(c.mesh);
    for (const t of this.tanks) this.scene.remove(t.mesh);
    for (const p of this.pickups) this.scene.remove(p.mesh);
    for (const pr of this.projectiles) this.scene.remove(pr.mesh);
    for (const ex of this.explosions) this.scene.remove(ex.mesh);
    if (this.bikeObj) {
      this.scene.remove(this.bikeObj.mesh);
      this.bikeObj = null;
    }

    this.units = [];
    this.crates = [];
    this.tanks = [];
    this.pickups = [];
    this.projectiles = [];
    this.explosions = [];
    this.cansCollected = 0;

    const { mission, playerPalette, enemyPalette, heroId } = this.currentConfig;
    this.arena.reset(playerPalette, enemyPalette);

    this.matchResult = 'PLAYING';
    this.resultReason = '';
    this.playerOrder = 'GATHER';
    this.playerRecipe = mission.mode === 'TANK_VALLEY' ? 'TANK' : 'UNIT';
    this.timeRemaining = mission.timeLimitSec;
    this.crateSpawnTimer = 0.8;
    this.superCrateTimer = mission.mode === 'TANK_VALLEY' ? 5.0 : 12.0;
    this.showBanner(`${mission.titleVi}: ${mission.descVi}`, 4.5);

    // Spawn 2 Player units + 2 Enemy units
    this.activePlayerUnit = this.spawnUnit('player', playerPalette, new THREE.Vector3(-18.5, 0, 1.5), 'TROOPER', heroId);
    this.spawnUnit('player', playerPalette, new THREE.Vector3(-19.8, 0, -1.5), 'TROOPER', 'medic');

    const enemyHeroes: HeroId[] = ['commando', 'bomber', 'ninja'];
    this.spawnUnit('enemy', enemyPalette, new THREE.Vector3(18.5, 0, 1.5), 'TROOPER', enemyHeroes[0]);
    this.spawnUnit('enemy', enemyPalette, new THREE.Vector3(19.8, 0, -1.5), 'TROOPER', enemyHeroes[1]);

    // Mission-specific objectives
    if (mission.mode === 'PROTECT_BIKE') {
      const { mesh, hpBarFill } = buildBikeObjectiveMesh(playerPalette);
      const pos = new THREE.Vector3(-17.2, 0, 0);
      mesh.position.copy(pos);
      this.scene.add(mesh);
      this.bikeObj = { mesh, position: pos, hp: 450, maxHp: 450, hpBarFill, destroyed: false };
    } else if (mission.mode === 'COLLECT_CANS') {
      for (let i = 0; i < 5; i++) {
        this.spawnPickup('CAN', new THREE.Vector3((Math.random() - 0.5) * 22, 0, (Math.random() - 0.5) * 24));
      }
    }

    // Initial crates (including 1 Super Crate on top of the Central Hill so player tests JUMP!)
    this.spawnCrate('super', new THREE.Vector3(0, 1.75 + 0.58, 0), true);
    const initialCount = mission.mode === 'TANK_VALLEY' ? 10 : 6;
    for (let i = 0; i < initialCount; i++) {
      const rx = (Math.random() - 0.5) * 28;
      const rz = (Math.random() - 0.5) * 24;
      const kind: CrateKind = mission.mode === 'TANK_VALLEY' && i % 3 === 0 ? 'super' : 'standard';
      this.spawnCrate(kind, new THREE.Vector3(rx, 0, rz), true);
    }
  }

  private showBanner(text: string, duration = 3.5): void {
    this.bannerText = text;
    this.bannerTimer = duration;
  }

  public setMoveInput(x: number, z: number): void {
    this.input.moveX = x;
    this.input.moveZ = z;
  }

  public setActionHold(held: boolean): void {
    if (held && !this.input.actionHeld) {
      this.triggerActionTap();
    }
    this.input.actionHeld = held;
  }

  public triggerActionTap(): void {
    if (this.paused || this.matchResult !== 'PLAYING' || !this.activePlayerUnit?.alive) return;
    const u = this.activePlayerUnit;

    if (u.ridingTank) {
      this.fireTank(u.ridingTank);
      return;
    }

    if (u.carryingCrate) {
      const ownPad = this.arena.bases.player.padCenter;
      if (u.position.distanceTo(ownPad) < 3.6) {
        if (this.placeCarriedCrateOnPad(u, this.playerRecipe)) return;
      }
      this.dropCrate(u);
      return;
    }

    // Pick up crate if right beside one (< 2.2m)
    const nearCrate = this.findNearestFreeCrate(u.position, 2.2);
    if (nearCrate) {
      this.pickupCrate(u, nearCrate);
      return;
    }

    // Ride friendly tank if right beside it
    const nearTank = this.findNearestFriendlyTank(u, 2.7);
    if (nearTank) {
      this.enterTank(u, nearTank);
      return;
    }

    this.fireUnit(u);
  }

  /**
   * Classic PS1 Circle Button ("MỞ / ĐẬP"):
   * 1. Near own Stacking Pad with crates -> Open/Craft stack into Weapon / Buddy / Tank!
   * 2. Near enemy Stacking Pad with crates -> Sabotage / smash enemy stack!
   * 3. Near a loose crate -> Smash crate open to spawn a Heart (+35 HP) or Ammo!
   * 4. Otherwise -> Melee bash nearby enemies!
   */
  public triggerSmashOrOpen(): void {
    if (this.paused || this.matchResult !== 'PLAYING' || !this.activePlayerUnit?.alive) return;
    const u = this.activePlayerUnit;
    if (u.ridingTank || u.kickCooldown > 0) return;

    u.kickCooldown = 0.4;
    this.sfx.playKick();

    const ownPad = this.arena.bases.player.padCenter;
    if (u.position.distanceTo(ownPad) < 3.8 && this.arena.getTotalPadCrates('player') > 0) {
      this.kickPad('player', u);
      return;
    }

    const enemyPad = this.arena.bases.enemy.padCenter;
    if (u.position.distanceTo(enemyPad) < 3.8 && this.arena.getTotalPadCrates('enemy') > 0) {
      this.arena.clearPad('enemy');
      this.sfx.playExplosion();
      this.showBanner('Đã đạp vỡ toàn bộ thùng trên bệ địch!', 2.5);
      return;
    }

    // Smash loose crate -> drops Heart or Ammo!
    const nearCrate = this.findNearestFreeCrate(u.position, 2.4);
    if (nearCrate) {
      this.scene.remove(nearCrate.mesh);
      this.crates = this.crates.filter((c) => c.id !== nearCrate.id);
      const dropKind = u.hp < u.maxHp * 0.85 || Math.random() < 0.65 ? 'HEART' : 'AMMO';
      this.spawnPickup(dropKind, nearCrate.position);
      this.showBanner(
        dropKind === 'HEART' ? 'Đập thùng rớt Tim Hồi Máu!' : 'Đập thùng nhận Đạn Tiếp Tế!',
        2.0
      );
      return;
    }

    // Melee kick enemies
    for (const other of this.units) {
      if (other.alive && other.team !== u.team && other.position.distanceTo(u.position) < 2.6) {
        this.damageUnit(other, 32);
      }
    }
  }

  public triggerJump(): void {
    if (this.paused || this.matchResult !== 'PLAYING' || !this.activePlayerUnit?.alive) return;
    const u = this.activePlayerUnit;
    if (u.ridingTank) {
      this.exitTank(u);
      return;
    }
    this.jumpUnit(u);
  }

  public jumpUnit = (u: UnitEntity): void => {
    if (u.onGround) {
      u.velocity.y = u.jumpPower;
      u.onGround = false;
      if (u === this.activePlayerUnit) this.sfx.playJump();
    }
  };

  public triggerSkill(): void {
    if (this.paused || this.matchResult !== 'PLAYING' || !this.activePlayerUnit?.alive) return;
    const u = this.activePlayerUnit;
    if (u.skillCooldown > 0) return;

    const spec = HERO_SPECS[u.heroId];
    u.skillCooldown = spec.skillCooldown;
    this.sfx.playSkill();

    const forward = new THREE.Vector3(Math.sin(u.yaw), 0, Math.cos(u.yaw));

    if (u.heroId === 'commando') {
      // Dash + 4s Rapid Fire buff
      u.position.addScaledVector(forward, 3.2);
      u.skillBuffTimer = 4.0;
      this.showBanner('KỸ NĂNG BIỆT KÍCH: Lướt & Xả Đạn Tốc Độ Cao!', 2.4);
    } else if (u.heroId === 'medic') {
      // AoE Team Heal
      this.sfx.playHeal();
      for (const ally of this.units) {
        if (ally.alive && ally.team === u.team && ally.position.distanceTo(u.position) < 10) {
          ally.hp = Math.min(ally.maxHp, ally.hp + 45);
        }
      }
      this.spawnVisualRing(u.position, 0x22c55e, 4.5);
      this.showBanner('KỸ NĂNG CỨU THƯƠNG: Hồi +45 Máu cho đội!', 2.4);
    } else if (u.heroId === 'bomber') {
      // Lob Mega Cluster Bomb
      const aimTarget = this.findAutoAimTarget(u, 15);
      const dir = aimTarget ? aimTarget.clone().sub(u.position).setY(0).normalize() : forward;
      const vel = dir.multiplyScalar(17);
      vel.y = 7.5;
      this.spawnProjectile(
        u.team,
        u.position.clone().add(new THREE.Vector3(0, 1.4, 0)),
        vel,
        18,
        85,
        4.8,
        true
      );
      this.showBanner('KỸ NĂNG PHÁO THỦ: Ném Siêu Bom Phá Nhà!', 2.4);
    } else if (u.heroId === 'ninja') {
      // High leap dash + 3-way shuriken burst + speed buff
      u.velocity.y = u.jumpPower * 1.15;
      u.onGround = false;
      u.position.addScaledVector(forward, 3.6);
      u.skillBuffTimer = 4.0;
      for (const angleOffset of [-0.24, 0, 0.24]) {
        const a = u.yaw + angleOffset;
        const d = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
        this.spawnProjectile(
          u.team,
          u.position.clone().add(new THREE.Vector3(0, 1.1, 0)),
          d.multiplyScalar(32),
          0,
          28,
          0,
          false
        );
      }
      this.showBanner('KỸ NĂNG ĐẶC NHIỆM: Phi Thân & Phi Tiêu 3 Tia!', 2.4);
    }
  }

  public switchActiveUnit(targetId?: number): void {
    const alive = this.units.filter((u) => u.alive && u.team === 'player');
    if (alive.length === 0) return;
    if (targetId !== undefined) {
      const found = alive.find((u) => u.id === targetId);
      if (found) {
        this.activePlayerUnit = found;
        this.sfx.playClick();
        return;
      }
    }
    const idx = this.activePlayerUnit ? alive.findIndex((u) => u.id === this.activePlayerUnit!.id) : -1;
    this.activePlayerUnit = alive[(idx + 1) % alive.length];
    this.sfx.playClick();
    this.showBanner(`Đang điều khiển: ${HERO_SPECS[this.activePlayerUnit.heroId].nameVi} #${this.activePlayerUnit.id}`, 1.8);
  }

  public toggleSquadOrder(): void {
    this.playerOrder = this.playerOrder === 'GATHER' ? 'ATTACK' : 'GATHER';
    this.sfx.playClick();
    this.showBanner(
      this.playerOrder === 'GATHER'
        ? 'Lệnh đồng đội (L2): Tự đi gom & xếp thùng!'
        : 'Lệnh đồng đội (L1): Tổng tấn công căn cứ địch!',
      2.2
    );
  }

  public cycleRecipe(): void {
    const order: RecipeType[] = ['UNIT', 'HEAVY_GUN', 'TANK'];
    this.playerRecipe = order[(order.indexOf(this.playerRecipe) + 1) % order.length];
    this.sfx.playClick();
  }

  private spawnUnit(
    team: Team,
    paletteId: TeamPaletteId,
    pos: THREE.Vector3,
    unitClass: UnitClass,
    heroId: HeroId
  ): UnitEntity {
    const { mesh, hpBarFill, activeRing, carryAnchor } = buildUnitMesh(paletteId, unitClass, heroId);
    const spec = HERO_SPECS[heroId];
    const supportY = this.arena.resolveMovementAndSupport(pos, 0.55, pos.y + 1);
    pos.y = supportY;
    mesh.position.copy(pos);
    this.scene.add(mesh);

    const isSuper = unitClass === 'SUPER_TROOPER';
    const maxHp = (isSuper ? 155 : 100) + spec.hpBonus;
    const unit: UnitEntity = {
      id: this.nextId++,
      team,
      paletteId,
      heroId,
      unitClass,
      mesh,
      hpBarFill,
      activeRing,
      carryAnchor,
      position: pos.clone(),
      velocity: new THREE.Vector3(),
      yaw: team === 'player' ? Math.PI / 2 : -Math.PI / 2,
      hp: maxHp,
      maxHp,
      speed: (isSuper ? 9.4 : 7.8) * spec.speedMul,
      jumpPower: 9.6 * spec.jumpMul,
      weapon: 'PISTOL',
      weaponSuper: false,
      ammo: 999,
      fireCooldown: 0,
      kickCooldown: 0,
      skillCooldown: 0,
      skillBuffTimer: 0,
      onGround: true,
      carryingCrate: null,
      carryingCan: false,
      ridingTank: null,
      aiState: 'GATHER_CRATES',
      alive: true,
    };
    this.units.push(unit);
    return unit;
  }

  private spawnCrate(kind: CrateKind, pos: THREE.Vector3, alreadyLanded = false): CrateEntity {
    const { mesh, parachute } = buildCrateEntityMesh(kind);
    const spawnPos = pos.clone();
    const groundY = this.arena.resolveMovementAndSupport(spawnPos, 0.6, 4.0);
    spawnPos.y = alreadyLanded ? groundY + 0.58 : 14 + Math.random() * 3;
    mesh.position.copy(spawnPos);
    parachute.visible = !alreadyLanded;
    this.scene.add(mesh);

    const crate: CrateEntity = {
      id: this.nextId++,
      kind,
      mesh,
      parachute,
      position: spawnPos,
      vy: alreadyLanded ? 0 : -4.8,
      landed: alreadyLanded,
      carriedBy: null,
    };
    this.crates.push(crate);
    return crate;
  }

  private spawnPickup(kind: 'HEART' | 'AMMO' | 'CAN', pos: THREE.Vector3): PickupEntity {
    const mesh = buildPickupMesh(kind);
    const p = pos.clone();
    p.y = this.arena.resolveMovementAndSupport(p, 0.45, 4.0);
    mesh.position.copy(p);
    this.scene.add(mesh);
    const item: PickupEntity = { id: this.nextId++, kind, mesh, position: p, age: 0 };
    this.pickups.push(item);
    return item;
  }

  private spawnTank(team: Team, pos: THREE.Vector3, isSuper: boolean): TankEntity {
    const paletteId = this.arena.bases[team].paletteId;
    const { mesh, turret, hpBarFill } = buildTankMesh(paletteId, isSuper);
    pos.y = this.arena.resolveMovementAndSupport(pos, 1.3, 3.0);
    mesh.position.copy(pos);
    this.scene.add(mesh);

    const maxHp = isSuper ? 460 : 320;
    const tank: TankEntity = {
      id: this.nextId++,
      team,
      paletteId,
      isSuper,
      mesh,
      turret,
      hpBarFill,
      position: pos.clone(),
      yaw: team === 'player' ? Math.PI / 2 : -Math.PI / 2,
      hp: maxHp,
      maxHp,
      speed: isSuper ? 7.5 : 6.2,
      fireCooldown: 0,
      driver: null,
      alive: true,
    };
    this.tanks.push(tank);
    return tank;
  }

  public pickupCrate(unit: UnitEntity, crate: CrateEntity): boolean {
    if (!unit.alive || unit.carryingCrate || crate.carriedBy || !crate.landed) return false;
    crate.carriedBy = unit;
    unit.carryingCrate = crate;
    crate.parachute.visible = false;
    this.scene.remove(crate.mesh);
    crate.mesh.position.set(0, 0, 0);
    crate.mesh.scale.set(0.76, 0.76, 0.76);
    unit.carryAnchor.add(crate.mesh);
    if (unit === this.activePlayerUnit) this.sfx.playPickup();
    return true;
  }

  private dropCrate(unit: UnitEntity): void {
    const crate = unit.carryingCrate;
    if (!crate) return;
    unit.carryAnchor.remove(crate.mesh);
    crate.mesh.scale.set(1, 1, 1);
    crate.carriedBy = null;
    unit.carryingCrate = null;
    const forward = new THREE.Vector3(Math.sin(unit.yaw), 0, Math.cos(unit.yaw));
    crate.position.copy(unit.position).addScaledVector(forward, 1.25);
    const groundY = this.arena.resolveMovementAndSupport(crate.position, 0.6, unit.position.y + 0.5);
    crate.position.y = groundY + 0.58;
    crate.mesh.position.copy(crate.position);
    this.scene.add(crate.mesh);
  }

  public placeCarriedCrateOnPad(unit: UnitEntity, recipe: RecipeType): boolean {
    const crate = unit.carryingCrate;
    if (!crate) return false;
    const teamCount = this.units.filter((u) => u.alive && u.team === unit.team).length;
    const placed = this.arena.placeCrateOnPad(unit.team, crate.kind, recipe, teamCount);
    if (!placed) return false;

    unit.carryAnchor.remove(crate.mesh);
    unit.carryingCrate = null;
    this.crates = this.crates.filter((c) => c.id !== crate.id);
    if (unit === this.activePlayerUnit) this.sfx.playStack();
    return true;
  }

  public kickPad(team: Team, kicker: UnitEntity): boolean {
    const teamCount = this.units.filter((u) => u.alive && u.team === team).length;
    const evalRes = this.arena.evaluatePadRecipe(team, teamCount);
    if (!evalRes.valid) return false;

    const base = this.arena.bases[team];
    this.arena.clearPad(team);
    this.sfx.playTransform(evalRes.isSuper);

    if (evalRes.outcome === 'LIGHT_WEAPON') {
      kicker.weapon = 'RAPID_BLASTER';
      kicker.weaponSuper = evalRes.isSuper;
      kicker.ammo = evalRes.isSuper ? 100 : 70;
      if (team === 'player') this.showBanner(`Đã mở: ${evalRes.labelVi}!`, 2.4);
    } else if (evalRes.outcome === 'GRENADE') {
      kicker.weapon = 'GRENADE_LAUNCHER';
      kicker.weaponSuper = evalRes.isSuper;
      kicker.ammo = evalRes.isSuper ? 24 : 16;
      if (team === 'player') this.showBanner(`Đã mở: ${evalRes.labelVi}!`, 2.4);
    } else if (evalRes.outcome === 'HEAVY_GUN') {
      kicker.weapon = 'ROCKET_LAUNCHER';
      kicker.weaponSuper = evalRes.isSuper;
      kicker.ammo = evalRes.isSuper ? 20 : 14;
      if (team === 'player') this.showBanner(`Đã mở: ${evalRes.labelVi}!`, 2.4);
    } else if (evalRes.outcome === 'UNIT') {
      const heroes: HeroId[] = ['commando', 'medic', 'bomber', 'ninja'];
      const chosenHero = heroes[teamCount % heroes.length];
      const spawnPos = base.padCenter.clone().add(new THREE.Vector3(team === 'player' ? 2.5 : -2.5, 0, 0));
      this.spawnUnit(team, base.paletteId, spawnPos, evalRes.isSuper ? 'SUPER_TROOPER' : 'TROOPER', chosenHero);
      if (team === 'player') this.showBanner(`Triệu hồi thành công: ${HERO_SPECS[chosenHero].nameVi}!`, 2.8);
    } else if (evalRes.outcome === 'TANK') {
      const spawnPos = base.padCenter.clone().add(new THREE.Vector3(team === 'player' ? 3.2 : -3.2, 0, 0));
      const tank = this.spawnTank(team, spawnPos, evalRes.isSuper);
      this.enterTank(kicker, tank);
      if (team === 'player') this.showBanner(`Đã mở ${evalRes.labelVi} — Tự động lên lái!`, 3.0);
    }
    return true;
  }

  public enterTank(unit: UnitEntity, tank: TankEntity): boolean {
    if (!unit.alive || !tank.alive || tank.driver || unit.carryingCrate) return false;
    tank.driver = unit;
    unit.ridingTank = tank;
    unit.mesh.visible = false;
    if (unit === this.activePlayerUnit) {
      this.sfx.playPickup();
      this.showBanner('Đang lái Xe Tăng! Bấm nút NHẢY / XUỐNG để ra ngoài.', 2.5);
    }
    return true;
  }

  private exitTank(unit: UnitEntity): void {
    const tank = unit.ridingTank;
    if (!tank) return;
    tank.driver = null;
    unit.ridingTank = null;
    unit.position.copy(tank.position).add(new THREE.Vector3(0, 0.5, 2.2));
    unit.position.y = this.arena.resolveMovementAndSupport(unit.position, 0.55, unit.position.y + 0.5);
    unit.mesh.position.copy(unit.position);
    unit.mesh.visible = true;
  }

  public fireUnit(unit: UnitEntity, targetPos?: THREE.Vector3): void {
    if (!unit.alive) return;
    if (unit.ridingTank) {
      this.fireTank(unit.ridingTank);
      return;
    }
    if (unit.fireCooldown > 0) return;

    let dir = new THREE.Vector3(Math.sin(unit.yaw), 0, Math.cos(unit.yaw));
    if (targetPos) {
      dir = targetPos.clone().sub(unit.position).setY(0);
      if (dir.lengthSq() > 0.01) dir.normalize();
    } else {
      const enemy = this.findAutoAimTarget(unit, 14);
      if (enemy) {
        dir = enemy.clone().sub(unit.position).setY(0).normalize();
        unit.yaw = Math.atan2(dir.x, dir.z);
      }
    }

    const isRocket = unit.weapon === 'ROCKET_LAUNCHER';
    const isGrenade = unit.weapon === 'GRENADE_LAUNCHER';
    const isRapid = unit.weapon === 'RAPID_BLASTER';
    const superMul = unit.weaponSuper ? 1.45 : 1.0;
    const buffMul = unit.skillBuffTimer > 0 ? 0.5 : 1.0;

    unit.fireCooldown = (isRocket ? 0.8 : isGrenade ? 0.55 : isRapid ? 0.13 : 0.28) * buffMul;

    if (unit.weapon !== 'PISTOL') {
      unit.ammo -= 1;
      if (unit.ammo <= 0) {
        unit.weapon = 'PISTOL';
        unit.weaponSuper = false;
        unit.ammo = 999;
      }
    }

    const speed = isRocket ? 25 : isGrenade ? 16 : isRapid ? 32 : 27;
    const damage = Math.round((isRocket ? 55 : isGrenade ? 42 : isRapid ? 16 : 14) * superMul);
    const splash = isRocket ? 3.5 : isGrenade ? 3.0 : 0;
    const vel = dir.multiplyScalar(speed);
    if (isGrenade) vel.y = 6.2;

    this.spawnProjectile(
      unit.team,
      unit.position.clone().add(new THREE.Vector3(0, 1.05, 0)).addScaledVector(dir.clone().normalize(), 0.85),
      vel,
      isGrenade ? 18 : 0,
      damage,
      splash,
      isRocket || isGrenade
    );

    if (isRocket || isGrenade) this.sfx.playRocket();
    else if (unit === this.activePlayerUnit) this.sfx.playShoot(unit.weaponSuper);
  }

  private fireTank(tank: TankEntity): void {
    if (!tank.alive || tank.fireCooldown > 0) return;
    tank.fireCooldown = tank.isSuper ? 0.52 : 0.75;
    const dir = new THREE.Vector3(Math.sin(tank.yaw), 0, Math.cos(tank.yaw));
    this.spawnProjectile(
      tank.team,
      tank.position.clone().add(new THREE.Vector3(0, 1.35, 0)).addScaledVector(dir, 2.2),
      dir.multiplyScalar(28),
      0,
      tank.isSuper ? 70 : 50,
      tank.isSuper ? 4.4 : 3.5,
      true
    );
    this.sfx.playRocket();
  }

  private spawnProjectile(
    team: Team,
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    gravity: number,
    damage: number,
    splashRadius: number,
    isExplosive: boolean
  ): void {
    const color = isExplosive ? 0xfacc15 : team === 'player' ? 0x38bdf8 : 0xfb7185;
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(isExplosive ? 0.3 : 0.17, 8, 8),
      new THREE.MeshBasicMaterial({ color })
    );
    mesh.position.copy(pos);
    this.scene.add(mesh);

    this.projectiles.push({
      mesh,
      team,
      position: pos,
      velocity: vel,
      gravity,
      damage,
      splashRadius,
      ttl: 1.9,
      isExplosive,
    });
  }

  private spawnVisualRing(center: THREE.Vector3, colorHex: number, maxScale: number): void {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 12, 10),
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.55 })
    );
    mesh.position.copy(center).setY(center.y + 0.6);
    this.scene.add(mesh);
    this.explosions.push({ mesh, age: 0, maxAge: 0.4, maxScale });
  }

  private findAutoAimTarget(unit: UnitEntity, maxDist: number): THREE.Vector3 | null {
    const enemyTeam: Team = unit.team === 'player' ? 'enemy' : 'player';
    let bestPos: THREE.Vector3 | null = null;
    let bestD = maxDist;
    for (const e of this.units) {
      if (e.alive && e.team === enemyTeam) {
        const d = unit.position.distanceTo(e.position);
        if (d < bestD) {
          bestD = d;
          bestPos = e.position;
        }
      }
    }
    const enemyBase = this.arena.bases[enemyTeam];
    if (!bestPos && !enemyBase.destroyed && unit.position.distanceTo(enemyBase.corePos) < maxDist + 2) {
      bestPos = enemyBase.corePos;
    }
    return bestPos;
  }

  private findNearestFreeCrate(pos: THREE.Vector3, maxDist: number): CrateEntity | null {
    let best: CrateEntity | null = null;
    let bestD = maxDist;
    for (const c of this.crates) {
      if (c.landed && !c.carriedBy) {
        const d = pos.distanceTo(c.position);
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
    }
    return best;
  }

  private findNearestFriendlyTank(unit: UnitEntity, maxDist: number): TankEntity | null {
    for (const t of this.tanks) {
      if (t.alive && t.team === unit.team && !t.driver && unit.position.distanceTo(t.position) < maxDist) {
        return t;
      }
    }
    return null;
  }

  public moveUnitToward = (unit: UnitEntity, target: THREE.Vector3, dt: number, speedScale = 1): void => {
    const dir = target.clone().sub(unit.position).setY(0);
    const len = dir.length();
    if (len < 0.05) return;
    dir.divideScalar(len);
    const riverMul = this.arena.isInRiver(unit.position.x, unit.position.z, unit.position.y) ? 0.65 : 1.0;
    const buffMul = unit.skillBuffTimer > 0 && unit.heroId === 'ninja' ? 1.35 : 1.0;
    const spd = unit.speed * speedScale * riverMul * buffMul * (unit.carryingCrate ? 0.86 : 1.0);
    unit.position.x += dir.x * spd * dt;
    unit.position.z += dir.z * spd * dt;
    unit.yaw = Math.atan2(dir.x, dir.z);
    this.arena.resolveMovementAndSupport(unit.position, 0.55, unit.position.y);
  };

  private update(dt: number): void {
    this.arena.updateVisuals(dt);

    if (this.inMenuDiorama) {
      this.dioramaAngle += dt * 0.22;
      this.camera.position.set(Math.sin(this.dioramaAngle) * 28, 19, Math.cos(this.dioramaAngle) * 24);
      this.camera.lookAt(0, 1.2, 0);
      return;
    }

    if (this.paused) return;

    if (this.bannerTimer > 0) this.bannerTimer -= dt;

    if (this.matchResult === 'PLAYING') {
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      this.updateCrateSpawning(dt);
      this.updatePlayerUnit(dt);
      this.updateAIUnits(dt);
      this.updateUnitsPhysics(dt);
      this.updateCrates(dt);
      this.updatePickups(dt);
      this.updateProjectiles(dt);
      this.checkWinLoss();
    }

    this.updateExplosions(dt);
    this.updateCamera(dt);
    this.emitHudSnapshot();
  }

  private updateCrateSpawning(dt: number): void {
    const freeCount = this.crates.filter((c) => !c.carriedBy).length;
    const fast = this.currentConfig.mission.mode === 'TANK_VALLEY';
    this.crateSpawnTimer -= dt;
    if (this.crateSpawnTimer <= 0 && freeCount < (fast ? 14 : 10)) {
      this.crateSpawnTimer = fast ? 1.9 : 3.0;
      const x = (Math.random() - 0.5) * (ARENA_HALF_W * 1.45);
      const z = (Math.random() - 0.5) * (ARENA_HALF_D * 1.45);
      this.spawnCrate('standard', new THREE.Vector3(x, 14, z), false);
    }

    this.superCrateTimer -= dt;
    if (this.superCrateTimer <= 0 && freeCount < 14) {
      this.superCrateTimer = fast ? 8.5 : 15.0;
      const x = (Math.random() - 0.5) * 4.5;
      const z = (Math.random() - 0.5) * 4.5;
      this.spawnCrate('super', new THREE.Vector3(x, 16, z), false);
      this.showBanner('Thùng Xanh SUPER đang rơi trên Đồi Trung Tâm — Nhảy lên lấy!', 3.0);
    }

    if (this.currentConfig.mission.mode === 'COLLECT_CANS') {
      const canCount = this.pickups.filter((p) => p.kind === 'CAN').length;
      if (canCount < 4) {
        this.spawnPickup('CAN', new THREE.Vector3((Math.random() - 0.5) * 20, 0, (Math.random() - 0.5) * 24));
      }
    }
  }

  private updatePlayerUnit(dt: number): void {
    if (!this.activePlayerUnit || !this.activePlayerUnit.alive) {
      this.activePlayerUnit = this.units.find((u) => u.alive && u.team === 'player') || null;
    }
    const u = this.activePlayerUnit;
    if (!u) return;

    let mx = this.input.moveX;
    let mz = this.input.moveZ;
    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) mx -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) mx += 1;
    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) mz -= 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) mz += 1;

    const len = Math.hypot(mx, mz);
    if (len > 0.06) {
      const nx = mx / Math.max(1, len);
      const nz = mz / Math.max(1, len);

      if (u.ridingTank) {
        const t = u.ridingTank;
        t.position.x += nx * t.speed * dt;
        t.position.z += nz * t.speed * dt;
        t.yaw = Math.atan2(nx, nz);
        t.position.y = this.arena.resolveMovementAndSupport(t.position, 1.3, t.position.y + 0.4);
        t.mesh.position.copy(t.position);
        t.mesh.rotation.y = t.yaw;
        u.position.copy(t.position);
      } else {
        const riverMul = this.arena.isInRiver(u.position.x, u.position.z, u.position.y) ? 0.65 : 1.0;
        const buffMul = u.skillBuffTimer > 0 && u.heroId === 'ninja' ? 1.35 : 1.0;
        const spd = u.speed * riverMul * buffMul * (u.carryingCrate ? 0.86 : 1.0);
        u.position.x += nx * spd * dt;
        u.position.z += nz * spd * dt;
        u.yaw = Math.atan2(nx, nz);
        this.arena.resolveMovementAndSupport(u.position, 0.55, u.position.y);
      }
    }

    if (this.input.actionHeld && !u.carryingCrate) {
      if (u.ridingTank) this.fireTank(u.ridingTank);
      else this.fireUnit(u);
    }
  }

  private updateAIUnits(dt: number): void {
    for (const u of this.units) {
      if (!u.alive) continue;
      if (this.activePlayerUnit && u.id === this.activePlayerUnit.id) continue;
      this.ai.updateUnit(u, dt, this);
    }
  }

  private updateUnitsPhysics(dt: number): void {
    for (const u of this.units) {
      if (!u.alive) continue;
      if (u.fireCooldown > 0) u.fireCooldown -= dt;
      if (u.kickCooldown > 0) u.kickCooldown -= dt;
      if (u.skillCooldown > 0) u.skillCooldown = Math.max(0, u.skillCooldown - dt);
      if (u.skillBuffTimer > 0) u.skillBuffTimer = Math.max(0, u.skillBuffTimer - dt);

      // Compute support height from terrain hills + landed crates!
      let supportY = this.arena.resolveMovementAndSupport(u.position, 0.52, u.position.y);
      for (const c of this.crates) {
        if (c.landed && !c.carriedBy) {
          if (Math.abs(u.position.x - c.position.x) < 0.85 && Math.abs(u.position.z - c.position.z) < 0.85) {
            const crateTop = c.position.y + 0.58;
            if (u.position.y >= crateTop - 0.48) {
              supportY = Math.max(supportY, crateTop);
            }
          }
        }
      }

      if (!u.onGround || u.position.y > supportY + 0.02) {
        u.velocity.y -= 23 * dt;
        u.position.y += u.velocity.y * dt;
        if (u.position.y <= supportY) {
          u.position.y = supportY;
          u.velocity.y = 0;
          u.onGround = true;
        } else {
          u.onGround = false;
        }
      }

      // Enemy units also attack Bike in Mission 2!
      if (
        u.team === 'enemy' &&
        this.bikeObj &&
        !this.bikeObj.destroyed &&
        u.position.distanceTo(this.bikeObj.position) < 9.5
      ) {
        this.fireUnit(u, this.bikeObj.position);
      }

      u.mesh.position.copy(u.position);
      u.mesh.rotation.y = u.yaw;
      u.activeRing.visible = this.activePlayerUnit?.id === u.id;
      u.hpBarFill.scale.x = Math.max(0.01, u.hp / u.maxHp);
    }

    for (const t of this.tanks) {
      if (!t.alive) continue;
      if (t.fireCooldown > 0) t.fireCooldown -= dt;
      t.hpBarFill.scale.x = Math.max(0.01, t.hp / t.maxHp);
    }
  }

  private updateCrates(dt: number): void {
    for (const c of this.crates) {
      if (c.carriedBy || c.landed) continue;
      c.position.y += c.vy * dt;
      const groundY = this.arena.resolveMovementAndSupport(c.position, 0.55, c.position.y + 1.0);
      if (c.position.y <= groundY + 0.58) {
        c.position.y = groundY + 0.58;
        c.vy = 0;
        c.landed = true;
        c.parachute.visible = false;
      }
      c.mesh.position.copy(c.position);
    }
  }

  private updatePickups(dt: number): void {
    const kept: PickupEntity[] = [];
    for (const p of this.pickups) {
      p.age += dt;
      p.mesh.rotation.y += dt * 2.2;

      let consumed = false;
      for (const u of this.units) {
        if (!u.alive || u.ridingTank) continue;
        if (u.position.distanceTo(p.position) < 1.65) {
          if (p.kind === 'HEART' && u.hp < u.maxHp) {
            u.hp = Math.min(u.maxHp, u.hp + 35);
            if (u.team === 'player') this.sfx.playHeal();
            consumed = true;
            break;
          } else if (p.kind === 'AMMO') {
            if (u.weapon === 'PISTOL') {
              u.weapon = 'RAPID_BLASTER';
              u.ammo = 60;
            } else {
              u.ammo += 25;
            }
            if (u.team === 'player') this.sfx.playPickup();
            consumed = true;
            break;
          } else if (p.kind === 'CAN' && u.team === 'player') {
            this.cansCollected++;
            this.sfx.playTransform(true);
            this.showBanner(`Đã thu gom Xô Vàng: ${this.cansCollected}/${this.currentConfig.mission.targetCount || 8}!`, 2.2);
            consumed = true;
            break;
          }
        }
      }
      if (consumed) {
        this.scene.remove(p.mesh);
      } else {
        kept.push(p);
      }
    }
    this.pickups = kept;
  }

  private updateProjectiles(dt: number): void {
    const aliveProj: ProjectileEntity[] = [];
    for (const p of this.projectiles) {
      p.ttl -= dt;
      if (p.ttl <= 0) {
        this.scene.remove(p.mesh);
        continue;
      }
      if (p.gravity > 0) p.velocity.y -= p.gravity * dt;
      p.position.addScaledVector(p.velocity, dt);
      p.mesh.position.copy(p.position);

      let hit = p.position.y <= 0.05 || Math.abs(p.position.x) > ARENA_HALF_W || Math.abs(p.position.z) > ARENA_HALF_D;

      // Hit trees -> shake & occasionally drop Heart!
      if (!hit) {
        for (const tree of this.arena.trees) {
          if (p.position.distanceTo(tree.position.clone().setY(1.6)) < 1.35) {
            hit = true;
            tree.shakeTimer = 0.4;
            if (tree.cooldown <= 0) {
              tree.cooldown = 12;
              this.spawnPickup(
                'HEART',
                tree.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2.5, 0, 1.5))
              );
            }
            break;
          }
        }
      }

      if (!hit) {
        for (const plat of this.arena.platforms) {
          if (
            Math.abs(p.position.x - plat.x) < plat.halfW &&
            Math.abs(p.position.z - plat.z) < plat.halfD &&
            p.position.y < plat.topY
          ) {
            hit = true;
            break;
          }
        }
      }

      const enemyTeam: Team = p.team === 'player' ? 'enemy' : 'player';
      const enemyBase = this.arena.bases[enemyTeam];
      if (!hit && !enemyBase.destroyed && p.position.distanceTo(enemyBase.corePos) < 2.7) {
        hit = true;
        if (!p.isExplosive) this.damageBase(enemyTeam, p.damage);
      }

      // Enemy hitting Protect-Bike objective
      if (
        !hit &&
        p.team === 'enemy' &&
        this.bikeObj &&
        !this.bikeObj.destroyed &&
        p.position.distanceTo(this.bikeObj.position) < 1.5
      ) {
        hit = true;
        this.damageBike(p.damage);
      }

      if (!hit) {
        for (const t of this.tanks) {
          if (t.alive && t.team === enemyTeam && p.position.distanceTo(t.position) < 1.8) {
            hit = true;
            if (!p.isExplosive) this.damageTank(t, p.damage);
            break;
          }
        }
      }

      if (!hit) {
        for (const u of this.units) {
          if (u.alive && !u.ridingTank && u.team === enemyTeam && p.position.distanceTo(u.position.clone().setY(u.position.y + 1)) < 1.15) {
            hit = true;
            if (!p.isExplosive) this.damageUnit(u, p.damage);
            break;
          }
        }
      }

      if (hit) {
        if (p.isExplosive) {
          this.triggerExplosion(p.position, p.splashRadius, p.damage, enemyTeam);
        }
        this.scene.remove(p.mesh);
      } else {
        aliveProj.push(p);
      }
    }
    this.projectiles = aliveProj;
  }

  private triggerExplosion(center: THREE.Vector3, radius: number, damage: number, targetTeam: Team): void {
    this.sfx.playExplosion();
    this.spawnVisualRing(center, 0xf97316, radius);

    for (const u of this.units) {
      if (u.alive && !u.ridingTank && u.team === targetTeam && u.position.distanceTo(center) <= radius) {
        this.damageUnit(u, damage);
      }
    }
    for (const t of this.tanks) {
      if (t.alive && t.team === targetTeam && t.position.distanceTo(center) <= radius + 0.8) {
        this.damageTank(t, damage);
      }
    }
    const base = this.arena.bases[targetTeam];
    if (!base.destroyed && base.corePos.distanceTo(center) <= radius + 2.0) {
      this.damageBase(targetTeam, damage);
    }
    if (targetTeam === 'player' && this.bikeObj && !this.bikeObj.destroyed && this.bikeObj.position.distanceTo(center) <= radius) {
      this.damageBike(damage);
    }
  }

  private updateExplosions(dt: number): void {
    const kept: ExplosionEffect[] = [];
    for (const ex of this.explosions) {
      ex.age += dt;
      if (ex.age >= ex.maxAge) {
        this.scene.remove(ex.mesh);
        continue;
      }
      const p = ex.age / ex.maxAge;
      const s = 0.4 + ex.maxScale * p;
      ex.mesh.scale.set(s, s, s);
      (ex.mesh.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - p);
      kept.push(ex);
    }
    this.explosions = kept;
  }

  private damageBike(amount: number): void {
    if (!this.bikeObj || this.bikeObj.destroyed) return;
    this.bikeObj.hp = Math.max(0, this.bikeObj.hp - amount);
    this.bikeObj.hpBarFill.scale.x = Math.max(0.01, this.bikeObj.hp / this.bikeObj.maxHp);
    if (this.bikeObj.hp <= 0) {
      this.bikeObj.destroyed = true;
      this.scene.remove(this.bikeObj.mesh);
      this.sfx.playExplosion();
    }
  }

  private damageUnit(u: UnitEntity, amount: number): void {
    u.hp -= amount;
    this.sfx.playHit();
    if (u.hp <= 0) {
      u.hp = 0;
      u.alive = false;
      if (u.carryingCrate) this.dropCrate(u);
      this.scene.remove(u.mesh);
      if (this.activePlayerUnit?.id === u.id) {
        this.activePlayerUnit = this.units.find((x) => x.alive && x.team === 'player') || null;
      }
    }
  }

  private damageTank(t: TankEntity, amount: number): void {
    t.hp -= amount;
    this.sfx.playHit();
    if (t.hp <= 0) {
      t.hp = 0;
      t.alive = false;
      if (t.driver) this.exitTank(t.driver);
      this.scene.remove(t.mesh);
      this.sfx.playExplosion();
    }
  }

  private damageBase(team: Team, amount: number): void {
    const b = this.arena.bases[team];
    if (b.destroyed) return;
    b.hp = Math.max(0, b.hp - amount);
    if (b.hp === 0) {
      b.destroyed = true;
      b.roofFlag.visible = false;
      b.coreMesh.scale.set(1, 0.35, 1);
      this.sfx.playExplosion();
      this.showBanner(
        team === 'enemy'
          ? 'Căn cứ địch đã sập! Quét sạch quân địch còn lại!'
          : 'Căn cứ của bạn đã bị phá! Cẩn thận!',
        3.5
      );
    }
  }

  private checkWinLoss(): void {
    const mode = this.currentConfig.mission.mode;
    const playerAlive = this.units.some((u) => u.alive && u.team === 'player');
    const enemyAlive = this.units.some((u) => u.alive && u.team === 'enemy');

    // Auto-respawn 1 basic trooper if a Base is still alive and squad wiped out!
    if (!playerAlive && !this.arena.bases.player.destroyed) {
      this.activePlayerUnit = this.spawnUnit(
        'player',
        this.currentConfig.playerPalette,
        this.arena.bases.player.padCenter.clone().add(new THREE.Vector3(2, 0, 0)),
        'TROOPER',
        this.currentConfig.heroId
      );
    }
    if (!enemyAlive && !this.arena.bases.enemy.destroyed) {
      this.spawnUnit(
        'enemy',
        this.currentConfig.enemyPalette,
        this.arena.bases.enemy.padCenter.clone().add(new THREE.Vector3(-2, 0, 0)),
        'TROOPER',
        'commando'
      );
    }

    if (mode === 'PROTECT_BIKE' && this.bikeObj?.destroyed) {
      this.matchResult = 'DEFEAT';
      this.resultReason = 'Chiếc xe cần bảo vệ đã bị phá hủy (THE BIKE WAS DESTROYED)!';
      this.sfx.playDefeat();
      return;
    }

    if (mode === 'COLLECT_CANS' && this.cansCollected >= (this.currentConfig.mission.targetCount || 8)) {
      this.matchResult = 'VICTORY';
      this.resultReason = 'Đã thu gom đủ 8/8 Xô Vàng xuất sắc!';
      this.sfx.playVictory();
      return;
    }

    if (this.arena.bases.enemy.destroyed && !this.units.some((u) => u.alive && u.team === 'enemy')) {
      this.matchResult = 'VICTORY';
      this.resultReason = 'Đã san phẳng Căn cứ và toàn bộ đội hình địch!';
      this.sfx.playVictory();
      return;
    }

    if (this.arena.bases.player.destroyed && !this.units.some((u) => u.alive && u.team === 'player')) {
      this.matchResult = 'DEFEAT';
      this.resultReason = 'Căn cứ và toàn bộ đội hình của bạn đã thất thủ.';
      this.sfx.playDefeat();
      return;
    }

    if (this.timeRemaining <= 0) {
      if (mode === 'PROTECT_BIKE' && this.bikeObj && !this.bikeObj.destroyed) {
        this.matchResult = 'VICTORY';
        this.resultReason = 'Đã bảo vệ chiếc xe an toàn hết thời gian!';
        this.sfx.playVictory();
      } else {
        this.matchResult = 'DEFEAT';
        this.resultReason = 'Đã hết thời gian nhiệm vụ!';
        this.sfx.playDefeat();
      }
    }
  }

  private updateCamera(dt: number): void {
    const focus = this.activePlayerUnit ? this.activePlayerUnit.position : new THREE.Vector3(0, 0, 0);
    const distMul =
      this.settings.cameraDistance === 'NEAR' ? 0.78 : this.settings.cameraDistance === 'FAR' ? 1.28 : 1.0;
    const desired = new THREE.Vector3(
      focus.x * 0.85,
      15.5 * distMul + focus.y * 0.5,
      focus.z * 0.72 + 15.0 * distMul
    );
    this.camera.position.lerp(desired, Math.min(1, dt * 6.5));
    this.camera.lookAt(focus.x * 0.9, focus.y * 0.5 + 0.6, focus.z * 0.8);
  }

  private emitHudSnapshot(): void {
    const u = this.activePlayerUnit;
    const nearCrate = u ? Boolean(this.findNearestFreeCrate(u.position, 2.3)) : false;
    const nearOwnPad = u ? u.position.distanceTo(this.arena.bases.player.padCenter) < 3.8 : false;
    const nearEnemyPad = u ? u.position.distanceTo(this.arena.bases.enemy.padCenter) < 3.8 : false;
    const nearTank = u ? Boolean(this.findNearestFriendlyTank(u, 2.7)) : false;

    const playerUnits = this.units.filter((x) => x.alive && x.team === 'player');
    const padEval = this.arena.evaluatePadRecipe('player', playerUnits.length);

    let actionBtnLabel = 'BẮN';
    let jumpBtnLabel = 'NHẢY';
    if (u?.ridingTank) {
      actionBtnLabel = 'PHÁO';
      jumpBtnLabel = 'XUỐNG';
    } else if (u?.carryingCrate) {
      actionBtnLabel = nearOwnPad ? 'XẾP BỆ' : 'THẢ';
    } else if (nearCrate) {
      actionBtnLabel = 'NHẶT';
    } else if (nearTank) {
      actionBtnLabel = 'LÁI XE';
    }

    let smashBtnLabel = 'ĐÁ ĐẬP';
    if (nearOwnPad && padEval.crateCount > 0) {
      smashBtnLabel = 'MỞ BỆ';
    } else if (nearEnemyPad && this.arena.getTotalPadCrates('enemy') > 0) {
      smashBtnLabel = 'PHÁ BỆ';
    } else if (nearCrate && !u?.carryingCrate) {
      smashBtnLabel = 'ĐẬP HỘP';
    }

    const heroSpec = HERO_SPECS[u ? u.heroId : this.currentConfig.heroId];

    // Objective text
    const mode = this.currentConfig.mission.mode;
    let missionObjectiveText = `Màn ${this.currentConfig.mission.stageNum}: Phá nhà địch`;
    if (mode === 'PROTECT_BIKE' && this.bikeObj) {
      missionObjectiveText = `Xe: ${this.bikeObj.hp}/${this.bikeObj.maxHp} HP`;
    } else if (mode === 'COLLECT_CANS') {
      missionObjectiveText = `Xô Vàng: ${this.cansCollected}/${this.currentConfig.mission.targetCount || 8}`;
    } else if (mode === 'TANK_VALLEY') {
      missionObjectiveText = 'Ghép 8 thùng -> Xe Tăng!';
    }

    // Radar dots
    const radarDots: RadarDot[] = [];
    for (const unit of this.units) {
      if (!unit.alive) continue;
      radarDots.push({
        x: unit.position.x / ARENA_HALF_W,
        z: unit.position.z / ARENA_HALF_D,
        kind: unit.id === u?.id ? 'player' : unit.team === 'player' ? 'ally' : 'enemy',
      });
    }
    for (const c of this.crates) {
      if (!c.carriedBy) {
        radarDots.push({
          x: c.position.x / ARENA_HALF_W,
          z: c.position.z / ARENA_HALF_D,
          kind: c.kind === 'super' ? 'super' : 'crate',
        });
      }
    }
    for (const pk of this.pickups) {
      if (pk.kind === 'CAN') {
        radarDots.push({ x: pk.position.x / ARENA_HALF_W, z: pk.position.z / ARENA_HALF_D, kind: 'objective' });
      }
    }

    const pPal = TEAM_PALETTES[this.currentConfig.playerPalette];
    const ePal = TEAM_PALETTES[this.currentConfig.enemyPalette];

    this.onHudUpdate({
      playerBaseHp: this.arena.bases.player.hp,
      playerBaseMaxHp: this.arena.bases.player.maxHp,
      enemyBaseHp: this.arena.bases.enemy.hp,
      enemyBaseMaxHp: this.arena.bases.enemy.maxHp,
      playerTeamName: pPal.nameVi,
      enemyTeamName: ePal.nameVi,
      playerColorCss: pPal.cssBg,
      enemyColorCss: ePal.cssBg,
      squadSlots: playerUnits.map((pu) => ({
        id: pu.id,
        hpRatio: pu.hp / pu.maxHp,
        isActive: pu.id === u?.id,
        carrying: Boolean(pu.carryingCrate),
        inTank: Boolean(pu.ridingTank),
      })),
      enemyUnits: this.units.filter((x) => x.alive && x.team === 'enemy').length,
      maxUnits: MAX_UNITS_PER_TEAM,
      activeUnitHp: u ? (u.ridingTank ? u.ridingTank.hp : u.hp) : 0,
      activeUnitMaxHp: u ? (u.ridingTank ? u.ridingTank.maxHp : u.maxHp) : 100,
      activeUnitWeapon: u ? (u.ridingTank ? 'XE TĂNG' : u.weapon.replace('_', ' ')) : 'NONE',
      activeUnitAmmo: u ? u.ammo : 0,
      skillLabel: heroSpec.skillNameVi,
      skillCooldownLeft: u ? u.skillCooldown : 0,
      skillCooldownMax: heroSpec.skillCooldown,
      actionBtnLabel,
      smashBtnLabel,
      jumpBtnLabel,
      padStatusText: padEval.labelVi,
      squadOrder: this.playerOrder,
      selectedRecipe: this.playerRecipe,
      timeRemainingSec: Math.ceil(this.timeRemaining),
      missionObjectiveText,
      fps: this.currentFps,
      showFps: this.settings.showFps,
      matchResult: this.matchResult,
      resultReason: this.resultReason,
      bannerText: this.bannerTimer > 0 ? this.bannerText : '',
      radarDots,
    });
  }
}
