import * as THREE from 'three';
import { SoundFX } from '../audio/SoundFX';
import { EnvironmentFX } from '../environment/EnvironmentFX';
import { FogOfWar } from '../environment/FogOfWar';
import { ProgressionStore, SKIN_CATALOG } from '../progression/ProgressionStore';
import { WEAPON_ARMORY } from '../weapons/WeaponCatalog';
import { WeaponVFX } from '../weapons/WeaponVFX';
import { AIController, AIWorldView } from './AIController';
import { Arena } from './Arena';
import {
  BikeObjective,
  buildBikeObjectiveMesh,
  buildCrateEntityMesh,
  buildGiftBoxMesh,
  buildPickupMesh,
  buildTankMesh,
  buildUnitMesh,
  CrateEntity,
  ExplosionEffect,
  GiftBoxEntity,
  ParticlePiece,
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
  PLAYER_VISION_RADIUS,
  RadarDot,
  RecipeType,
  SquadOrder,
  TEAM_PALETTES,
  Team,
  TeamPaletteId,
  UnitClass,
  WeaponType,
} from './types';

function lerpAngle(current: number, target: number, t: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * t;
}

const VEC_ONE = new THREE.Vector3(1, 1, 1);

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
  public readonly progression = new ProgressionStore();
  public readonly envFx: EnvironmentFX;
  public readonly fogOfWar: FogOfWar;
  public readonly weaponVfx: WeaponVFX;
  private readonly ai = new AIController();

  public settings: GameSettings = { ...DEFAULT_SETTINGS };
  public paused = true;
  public inMenuDiorama = true;

  public currentConfig: MatchConfig = {
    mission: CAMPAIGN_MISSIONS[0],
    playerPalette: 'blue',
    enemyPalette: 'yellow',
    heroId: 'commando',
  };

  public units: UnitEntity[] = [];
  public crates: CrateEntity[] = [];
  public giftBoxes: GiftBoxEntity[] = [];
  public tanks: TankEntity[] = [];
  public pickups: PickupEntity[] = [];
  public projectiles: ProjectileEntity[] = [];
  private explosions: ExplosionEffect[] = [];
  private particles: ParticlePiece[] = [];
  private bikeObj: BikeObjective | null = null;

  private cansCollected = 0;
  private playerKills = 0;
  private enemyKills = 0;
  private coinsEarnedThisMatch = 0;

  public activePlayerUnit: UnitEntity | null = null;
  public playerOrder: SquadOrder = 'GATHER';
  public playerRecipe: RecipeType = 'UNIT';

  private nextId = 1;
  private crateSpawnTimer = 1.0;
  private superCrateTimer = 10.0;
  private giftBoxTimer = 6.0;
  private timeRemaining = 600;
  private matchResult: 'PLAYING' | 'VICTORY' | 'DEFEAT' = 'PLAYING';
  private resultReason = '';
  private bannerText = '';
  private bannerTimer = 0;
  private dioramaAngle = 0;
  private elapsedTime = 0;
  private cameraShake = 0;

  private input = { moveX: 0, moveZ: 0, actionHeld: false };
  private keysDown = new Set<string>();
  private raycaster = new THREE.Raycaster();
  private aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private mouseNdc = new THREE.Vector2();
  private mouseWorldPos = new THREE.Vector3();
  public mouseAimActive = false;
  private aimReticle!: THREE.Group;
  public onRequestPause?: () => void;

  private lastTime = performance.now();
  private fpsSamples: number[] = [];
  private currentFps = 60;
  private dirLight!: THREE.DirectionalLight;
  private onHudUpdate: (snap: HudSnapshot) => void;

  constructor(canvas: HTMLCanvasElement, onHudUpdate: (snap: HudSnapshot) => void) {
    this.onHudUpdate = onHudUpdate;
    this.loadSavedSettings();

    // Atmospheric misty sky
    this.scene.background = new THREE.Color(0x5da9e9);
    this.scene.fog = new THREE.FogExp2(0x4b749f, 0.0095);

    this.camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.5, 190);
    this.camera.position.set(0, 24, 28);

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = this.settings.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.setupLights();
    this.arena = new Arena('blue', 'yellow');
    this.scene.add(this.arena.group);

    this.envFx = new EnvironmentFX(this.scene);
    this.fogOfWar = new FogOfWar(this.scene);
    this.fogOfWar.enabled = this.settings.fogOfWar;
    this.weaponVfx = new WeaponVFX(this.scene);

    this.buildAimReticle();
    this.setupKeyboardAndMouse();
    window.addEventListener('resize', this.handleResize);

    this.setupEntitiesForMatch();
  }

  private loadSavedSettings(): void {
    try {
      const raw = localStorage.getItem('cratesquad_settings_v2');
      if (raw) {
        this.settings = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
      }
    } catch {
      // ignore
    }
    this.sfx.applyVolumes(this.settings.bgmVolume, this.settings.sfxVolume);
  }

  public updateSettings(next: GameSettings): void {
    this.settings = { ...next };
    this.sfx.applyVolumes(this.settings.bgmVolume, this.settings.sfxVolume);
    this.renderer.shadowMap.enabled = this.settings.shadows;
    this.fogOfWar.enabled = this.settings.fogOfWar;
    try {
      localStorage.setItem('cratesquad_settings_v2', JSON.stringify(this.settings));
    } catch {
      // ignore
    }
  }

  private setupLights(): void {
    const hemi = new THREE.HemisphereLight(0xf0f9ff, 0x16a34a, 0.98);
    this.scene.add(hemi);

    this.dirLight = new THREE.DirectionalLight(0xfff7ed, 1.55);
    this.dirLight.position.set(28, 44, 24);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(1024, 1024);
    this.dirLight.shadow.camera.near = 5;
    this.dirLight.shadow.camera.far = 130;
    const d = 54;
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

  private buildAimReticle(): void {
    this.aimReticle = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.65, 24),
      new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    const dot = new THREE.Mesh(
      new THREE.CircleGeometry(0.14, 12),
      new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide })
    );
    dot.rotation.x = -Math.PI / 2;
    dot.position.y = 0.01;
    this.aimReticle.add(ring, dot);
    this.aimReticle.visible = false;
    this.scene.add(this.aimReticle);
  }

  private isInteractiveUiTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    return Boolean(
      target.closest(
        'button, select, input, label, .menu-overlay, .overlay-modal, .buddy-pill, .quick-cmd-row'
      )
    );
  }

  private updateMouseAimFromEvent(clientX: number, clientY: number): void {
    this.mouseNdc.x = (clientX / window.innerWidth) * 2 - 1;
    this.mouseNdc.y = -(clientY / window.innerHeight) * 2 + 1;
    const planeY = this.activePlayerUnit ? this.activePlayerUnit.position.y + 0.5 : 0.5;
    this.aimPlane.constant = -planeY;
    this.raycaster.setFromCamera(this.mouseNdc, this.camera);
    const hit = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.aimPlane, hit)) {
      this.mouseWorldPos.copy(hit);
      this.mouseAimActive = true;
      const groundY = this.arena.resolveMovementAndSupport(hit.clone(), 0.1, hit.y + 2);
      this.aimReticle.position.set(this.mouseWorldPos.x, groundY + 0.08, this.mouseWorldPos.z);
      this.aimReticle.visible = !this.paused && !this.inMenuDiorama;
    }
  }

  private setupKeyboardAndMouse(): void {
    window.addEventListener('contextmenu', (e) => {
      if (!this.inMenuDiorama) {
        e.preventDefault();
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse' && !this.paused && !this.inMenuDiorama) {
        this.updateMouseAimFromEvent(e.clientX, e.clientY);
      }
    });

    window.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') {
        this.mouseAimActive = false;
        this.aimReticle.visible = false;
        return;
      }
      if (this.paused || this.inMenuDiorama || this.isInteractiveUiTarget(e.target)) return;

      this.updateMouseAimFromEvent(e.clientX, e.clientY);
      this.faceActiveUnitTowardMouse();

      if (e.button === 0) {
        this.setActionHold(true);
      } else if (e.button === 2) {
        e.preventDefault();
        const u = this.activePlayerUnit;
        if (u?.carryingCrate && u.position.distanceTo(this.arena.bases.player.padCenter) < 3.8) {
          this.placeCarriedCrateOnPad(u, this.playerRecipe);
        } else {
          this.triggerSmashOrOpen();
        }
      } else if (e.button === 1) {
        e.preventDefault();
        this.triggerSkill();
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'mouse' && e.button === 0) {
        this.setActionHold(false);
      }
    });

    window.addEventListener('keydown', (e) => {
      this.keysDown.add(e.code);
      if (e.code === 'Escape' && !this.inMenuDiorama) {
        this.onRequestPause?.();
        return;
      }
      if (this.paused || this.inMenuDiorama) return;
      if (e.code === 'KeyJ') this.triggerActionTap();
      if (e.code === 'KeyK') this.triggerSmashOrOpen();
      if (e.code === 'KeyE' || e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyL') {
        this.triggerSkill();
      }
      if (e.code === 'Space') {
        e.preventDefault();
        this.triggerJump();
      }
      if (e.code === 'KeyQ') this.switchActiveUnit();
      if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3' || e.code === 'Digit4') {
        const slotIdx = Number(e.code.replace('Digit', '')) - 1;
        const alive = this.units.filter((u) => u.alive && u.team === 'player');
        if (alive[slotIdx]) this.switchActiveUnit(alive[slotIdx].id);
      }
      if (e.code === 'KeyF') this.toggleSquadOrder();
      if (e.code === 'KeyR') this.cycleRecipe();
    });
    window.addEventListener('keyup', (e) => {
      this.keysDown.delete(e.code);
    });
  }

  private faceActiveUnitTowardMouse(): void {
    const u = this.activePlayerUnit;
    if (!u || !this.mouseAimActive) return;
    const dx = this.mouseWorldPos.x - u.position.x;
    const dz = this.mouseWorldPos.z - u.position.z;
    if (dx * dx + dz * dz > 0.04) {
      const aimYaw = Math.atan2(dx, dz);
      if (u.ridingTank) {
        u.ridingTank.turretYaw = aimYaw;
      } else {
        u.yaw = aimYaw;
      }
    }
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
    if (this.currentConfig.enemyPalette === this.currentConfig.playerPalette) {
      this.currentConfig.enemyPalette = this.currentConfig.playerPalette === 'yellow' ? 'red' : 'yellow';
    }
    this.inMenuDiorama = false;
    this.paused = false;
    this.fogOfWar.enabled = this.settings.fogOfWar;
    this.sfx.startBGM();
    this.setupEntitiesForMatch();
  }

  public returnToMainMenu(): void {
    this.inMenuDiorama = true;
    this.paused = true;
    this.aimReticle.visible = false;
    this.fogOfWar.shroudMesh.visible = false;
    this.fogOfWar.sightRingMesh.visible = false;
    this.input.moveX = 0;
    this.input.moveZ = 0;
    this.input.actionHeld = false;
  }

  private awardCoins(amount: number, reason?: string): void {
    this.progression.addCoins(amount);
    this.coinsEarnedThisMatch += amount;
    if (reason) {
      this.showBanner(`🪙 +${amount} Xu (${reason})! Tổng: ${this.progression.data.coins} Xu`, 2.2);
    }
  }

  /** Rewarded Ad Perk 1: Drop 2 Blue Super Crates near player base + heal hero to 100% HP & Shield */
  public grantAdSupplyDrop(): void {
    const pad = this.arena.bases.player.padCenter;
    this.spawnCrate('super', pad.clone().add(new THREE.Vector3(2.2, 12, -1.6)), false);
    this.spawnCrate('super', pad.clone().add(new THREE.Vector3(2.2, 13.5, 1.6)), false);
    if (this.activePlayerUnit && this.activePlayerUnit.alive) {
      this.activePlayerUnit.hp = this.activePlayerUnit.maxHp;
      this.activePlayerUnit.shield = this.activePlayerUnit.maxShield;
    }
    this.sfx.playTransform(true);
    this.showBanner('🎁 TIẾP TẾ AD: +2 Thùng Xanh Siêu Cấp & Hồi 100% Máu + Giáp!', 3.2);
  }

  /** Rewarded Ad Perk 2: Second-Wind Revive on Defeat — restore 60% Base HP, revive hero, +90s timer */
  public grantAdSecondWind(): void {
    const pBase = this.arena.bases.player;
    pBase.destroyed = false;
    pBase.hp = Math.max(pBase.hp, Math.round(pBase.maxHp * 0.6));
    pBase.coreMesh.visible = true;

    if (this.timeRemaining <= 10) {
      this.timeRemaining = 90;
    }

    if (this.currentConfig.mission.mode === 'THETAN_BRAWL') {
      this.enemyKills = Math.max(0, this.enemyKills - 3);
    }

    if (!this.activePlayerUnit || !this.activePlayerUnit.alive) {
      this.activePlayerUnit = this.spawnUnit(
        'player',
        this.currentConfig.playerPalette,
        pBase.padCenter.clone().add(new THREE.Vector3(2.4, 0, 0)),
        'TROOPER',
        this.currentConfig.heroId
      );
    } else {
      this.activePlayerUnit.hp = this.activePlayerUnit.maxHp;
      this.activePlayerUnit.shield = this.activePlayerUnit.maxShield;
    }

    this.matchResult = 'PLAYING';
    this.resultReason = '';
    this.paused = false;
    this.sfx.playTransform(true);
    this.showBanner('🛡️ HỒI SINH THÀNH CÔNG! Căn cứ +60% HP & Toàn quân phản công!', 3.4);
  }

  /** Rewarded Ad Perk 3: Double match coins earned on Victory */
  public grantAdDoubleMatchCoins(): number {
    const bonus = Math.max(80, this.coinsEarnedThisMatch);
    this.progression.addCoins(bonus);
    this.coinsEarnedThisMatch += bonus;
    this.sfx.playTransform(true);
    return bonus;
  }

  private setupEntitiesForMatch(): void {
    for (const u of this.units) this.scene.remove(u.mesh);
    for (const c of this.crates) this.scene.remove(c.mesh);
    for (const gb of this.giftBoxes) this.scene.remove(gb.mesh);
    for (const t of this.tanks) this.scene.remove(t.mesh);
    for (const p of this.pickups) this.scene.remove(p.mesh);
    for (const pr of this.projectiles) this.scene.remove(pr.mesh);
    for (const ex of this.explosions) this.scene.remove(ex.mesh);
    for (const pt of this.particles) this.scene.remove(pt.mesh);
    this.weaponVfx.clear();
    if (this.bikeObj) {
      this.scene.remove(this.bikeObj.mesh);
      this.bikeObj = null;
    }

    this.units = [];
    this.crates = [];
    this.giftBoxes = [];
    this.tanks = [];
    this.pickups = [];
    this.projectiles = [];
    this.explosions = [];
    this.particles = [];
    this.cansCollected = 0;
    this.playerKills = 0;
    this.enemyKills = 0;
    this.coinsEarnedThisMatch = 0;

    const { mission, playerPalette, enemyPalette, heroId } = this.currentConfig;
    this.arena.reset(playerPalette, enemyPalette);

    this.matchResult = 'PLAYING';
    this.resultReason = '';
    this.playerOrder = mission.mode === 'THETAN_BRAWL' ? 'ATTACK' : 'GATHER';
    this.playerRecipe = mission.mode === 'TANK_VALLEY' ? 'TANK' : 'UNIT';
    this.timeRemaining = mission.timeLimitSec;
    this.crateSpawnTimer = 0.8;
    this.superCrateTimer = mission.mode === 'TANK_VALLEY' ? 5.0 : 12.0;
    this.giftBoxTimer = 4.0;
    this.showBanner(`${mission.titleVi}: ${mission.descVi}`, 4.5);

    // Spawn 2 Player units + 3 Enemy bots scattered across lanes!
    this.activePlayerUnit = this.spawnUnit('player', playerPalette, new THREE.Vector3(-36, 0, 1.8), 'TROOPER', heroId);
    this.spawnUnit('player', playerPalette, new THREE.Vector3(-37.5, 0, -2.0), 'TROOPER', 'medic');

    const enemyHeroes: HeroId[] = ['commando', 'bomber', 'ninja'];
    this.spawnUnit('enemy', enemyPalette, new THREE.Vector3(36, 0, 2.0), 'TROOPER', enemyHeroes[0]);
    this.spawnUnit('enemy', enemyPalette, new THREE.Vector3(37.5, 0, -2.0), 'TROOPER', enemyHeroes[1]);
    this.spawnUnit('enemy', enemyPalette, new THREE.Vector3(24, 0, -14), 'TROOPER', enemyHeroes[2]);

    if (mission.mode === 'PROTECT_BIKE') {
      const { mesh, hpBarFill } = buildBikeObjectiveMesh(playerPalette);
      const pos = new THREE.Vector3(-35, 0, 0);
      mesh.position.copy(pos);
      this.scene.add(mesh);
      this.bikeObj = { mesh, position: pos, hp: 500, maxHp: 500, hpBarFill, destroyed: false };
    } else if (mission.mode === 'COLLECT_CANS') {
      for (let i = 0; i < 6; i++) {
        this.spawnPickup('CAN', new THREE.Vector3((Math.random() - 0.5) * 64, 0, (Math.random() - 0.5) * 48));
      }
    }

    // Spawn Thetan Arena Power Gift Boxes across jungle & hills!
    for (let i = 0; i < 7; i++) {
      this.spawnGiftBox(
        new THREE.Vector3((Math.random() - 0.5) * 68, 0, (Math.random() - 0.5) * 48)
      );
    }

    // Initial Crates
    this.spawnCrate('super', new THREE.Vector3(0, 1.8 + 0.58, 0), true);
    const initialCount = mission.mode === 'TANK_VALLEY' ? 12 : 8;
    for (let i = 0; i < initialCount; i++) {
      const rx = (Math.random() - 0.5) * 72;
      const rz = (Math.random() - 0.5) * 50;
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

    const nearCrate = this.findNearestFreeCrate(u.position, 2.2);
    if (nearCrate) {
      this.pickupCrate(u, nearCrate);
      return;
    }

    const nearTank = this.findNearestFriendlyTank(u, 2.7);
    if (nearTank) {
      this.enterTank(u, nearTank);
      return;
    }

    this.fireUnit(u);
  }

  public triggerSmashOrOpen(): void {
    if (this.paused || this.matchResult !== 'PLAYING' || !this.activePlayerUnit?.alive) return;
    const u = this.activePlayerUnit;
    if (u.ridingTank || u.kickCooldown > 0) return;

    u.kickCooldown = 0.38;
    u.kickAnimTimer = 0.32;
    u.squashScale.set(1.18, 0.86, 1.18);
    this.sfx.playKick();

    const ownPad = this.arena.bases.player.padCenter;
    if (u.position.distanceTo(ownPad) < 3.8 && this.arena.getTotalPadCrates('player') > 0) {
      this.kickPad('player', u);
      return;
    }

    const enemyPad = this.arena.bases.enemy.padCenter;
    if (u.position.distanceTo(enemyPad) < 3.8 && this.arena.getTotalPadCrates('enemy') > 0) {
      this.spawnSplinterBurst(enemyPad.clone().setY(1.0), 0xdc2626, 14);
      this.arena.clearPad('enemy');
      this.sfx.playExplosion();
      this.showBanner('Đã đạp vỡ toàn bộ thùng trên bệ địch!', 2.5);
      return;
    }

    // Smash nearby Gift Box directly!
    const nearGift = this.giftBoxes.find((g) => g.position.distanceTo(u.position) < 2.6);
    if (nearGift) {
      this.damageGiftBox(nearGift, 60, 'player');
      return;
    }

    const nearCrate = this.findNearestFreeCrate(u.position, 2.4);
    if (nearCrate) {
      this.spawnSplinterBurst(nearCrate.position, nearCrate.kind === 'super' ? 0x38bdf8 : 0xfacc15, 12);
      this.scene.remove(nearCrate.mesh);
      this.crates = this.crates.filter((c) => c.id !== nearCrate.id);
      const roll = Math.random();
      const dropKind = roll < 0.45 ? 'HEART' : roll < 0.75 ? 'COIN' : 'AMMO';
      this.spawnPickup(dropKind, nearCrate.position);
      this.showBanner(
        dropKind === 'HEART'
          ? 'Đập thùng rớt Tim Hồi Máu!'
          : dropKind === 'COIN'
            ? 'Đập thùng rớt Đồng Xu Vàng!'
            : 'Đập thùng nhận Đạn Tiếp Tế!',
        2.0
      );
      return;
    }

    for (const other of this.units) {
      if (other.alive && other.team !== u.team && other.position.distanceTo(u.position) < 2.8) {
        this.damageUnit(other, 38, 'player');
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
      u.squashScale.set(0.82, 1.26, 0.82);
      if (this.arena.isInRiver(u.position.x, u.position.z, u.position.y)) {
        this.envFx.emitWaterSplash(u.position);
      } else {
        this.spawnDustPuff(u.position, 5);
      }
      if (u === this.activePlayerUnit) this.sfx.playJump();
    }
  };

  public triggerSkill(): void {
    if (this.paused || this.matchResult !== 'PLAYING' || !this.activePlayerUnit?.alive) return;
    const u = this.activePlayerUnit;
    if (u.skillCooldown > 0) return;

    const spec = HERO_SPECS[u.heroId];
    u.skillCooldown = spec.skillCooldown;
    u.squashScale.set(1.22, 0.82, 1.22);
    this.sfx.playSkill();

    const forward = new THREE.Vector3(Math.sin(u.yaw), 0, Math.cos(u.yaw));

    if (u.heroId === 'commando') {
      this.spawnDustPuff(u.position, 8);
      u.position.addScaledVector(forward, 3.5);
      u.skillBuffTimer = 4.0;
      this.showBanner('KỸ NĂNG BIỆT KÍCH: Lướt & Xả Đạn Tốc Độ Cao!', 2.4);
    } else if (u.heroId === 'medic') {
      this.sfx.playHeal();
      for (const ally of this.units) {
        if (ally.alive && ally.team === u.team && ally.position.distanceTo(u.position) < 12) {
          ally.hp = Math.min(ally.maxHp, ally.hp + 50);
          ally.shield = ally.maxShield;
          ally.squashScale.set(1.15, 1.15, 1.15);
        }
      }
      this.spawnVisualRing(u.position, 0x22c55e, 4.8);
      this.showBanner('KỸ NĂNG CỨU THƯƠNG: Hồi +50 Máu & Đầy Lá Chắn!', 2.4);
    } else if (u.heroId === 'bomber') {
      const aimTarget = this.mouseAimActive ? this.mouseWorldPos : this.findAutoAimTarget(u, 16);
      const dir = aimTarget ? aimTarget.clone().sub(u.position).setY(0).normalize() : forward;
      const vel = dir.multiplyScalar(18);
      vel.y = 7.8;
      u.recoilTimer = 0.25;
      this.spawnProjectile(
        u.team,
        u.position.clone().add(new THREE.Vector3(0, 1.4, 0)),
        vel,
        18,
        Math.round(92 * u.dmgMultiplier),
        5.0,
        true,
        'SMOKE_FIRE'
      );
      this.showBanner('KỸ NĂNG PHÁO THỦ: Ném Siêu Bom Cháy Nổ!', 2.4);
    } else if (u.heroId === 'ninja') {
      this.spawnDustPuff(u.position, 8);
      u.velocity.y = u.jumpPower * 1.18;
      u.onGround = false;
      u.kickAnimTimer = 0.34;
      u.position.addScaledVector(forward, 3.8);
      u.skillBuffTimer = 4.0;
      for (const angleOffset of [-0.24, 0, 0.24]) {
        const a = u.yaw + angleOffset;
        const d = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
        this.spawnProjectile(
          u.team,
          u.position.clone().add(new THREE.Vector3(0, 1.1, 0)),
          d.multiplyScalar(33),
          0,
          Math.round(30 * u.dmgMultiplier),
          0,
          false,
          'SPARK'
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
        found.squashScale.set(1.16, 0.88, 1.16);
        this.sfx.playClick();
        return;
      }
    }
    const idx = this.activePlayerUnit ? alive.findIndex((u) => u.id === this.activePlayerUnit!.id) : -1;
    this.activePlayerUnit = alive[(idx + 1) % alive.length];
    this.activePlayerUnit.squashScale.set(1.16, 0.88, 1.16);
    this.sfx.playClick();
  }

  public toggleSquadOrder(): void {
    this.playerOrder = this.playerOrder === 'GATHER' ? 'ATTACK' : 'GATHER';
    this.sfx.playClick();
    this.showBanner(
      this.playerOrder === 'GATHER'
        ? 'Lệnh đồng đội: Tự đi gom & xếp thùng!'
        : 'Lệnh đồng đội: Tổng tấn công!',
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
    const isPlayerTeam = team === 'player';
    const skinDef = isPlayerTeam
      ? this.progression.getEquippedSkinDef()
      : SKIN_CATALOG[Math.floor(Math.random() * 2)];
    const armorLvl = isPlayerTeam ? this.progression.data.armorLevel : 1;

    const { mesh, rig, hpBarFill, shieldBarFill, activeRing, carryAnchor } = buildUnitMesh(
      paletteId,
      unitClass,
      heroId,
      skinDef,
      armorLvl
    );
    const spec = HERO_SPECS[heroId];
    const supportY = this.arena.resolveMovementAndSupport(pos, 0.55, pos.y + 1);
    pos.y = supportY;
    mesh.position.copy(pos);
    this.scene.add(mesh);

    const isSuper = unitClass === 'SUPER_TROOPER';
    const armorBonus = isPlayerTeam ? this.progression.getBonusArmorHp() : 0;
    const maxHp = (isSuper ? 160 : 105) + spec.hpBonus + armorBonus;
    const maxShield = isPlayerTeam ? this.progression.getMaxShield() : 25;
    const dmgMul = isPlayerTeam ? this.progression.getDamageMultiplier() : 1.0;
    const spdMul = isPlayerTeam ? this.progression.getSpeedMultiplier() : 1.0;
    const starterWpn: WeaponType = isPlayerTeam ? this.progression.data.starterWeapon : 'PISTOL';
    const starterSpec = WEAPON_ARMORY[starterWpn];

    const initYaw = team === 'player' ? Math.PI / 2 : -Math.PI / 2;

    const unit: UnitEntity = {
      id: this.nextId++,
      team,
      paletteId,
      heroId,
      unitClass,
      mesh,
      rig,
      hpBarFill,
      shieldBarFill,
      activeRing,
      carryAnchor,
      position: pos.clone(),
      prevPosition: pos.clone(),
      velocity: new THREE.Vector3(),
      yaw: initYaw,
      visualYaw: initYaw,
      hp: maxHp,
      maxHp,
      shield: maxShield,
      maxShield,
      outOfCombatTimer: 5,
      powerStars: 0,
      dmgMultiplier: dmgMul,
      speed: (isSuper ? 9.8 : 8.2) * spec.speedMul * spdMul,
      jumpPower: 10.0 * spec.jumpMul,
      weapon: starterWpn,
      weaponSuper: false,
      ammo: starterWpn === 'PISTOL' ? 999 : starterSpec.defaultAmmo,
      fireCooldown: 0,
      kickCooldown: 0,
      skillCooldown: 0,
      skillBuffTimer: 0,
      onGround: true,
      wasOnGround: true,
      walkPhase: Math.random() * Math.PI * 2,
      moveBlend: 0,
      carryBlend: 0,
      recoilTimer: 0,
      kickAnimTimer: 0,
      hitFlashTimer: 0,
      waterSplashTimer: 0,
      squashScale: new THREE.Vector3(0.5, 1.35, 0.5),
      blinkTimer: 1.5 + Math.random() * 2.5,
      dustTimer: 0,
      carryingCrate: null,
      carryingCan: false,
      ridingTank: null,
      aiState: 'GATHER_CRATES',
      alive: true,
    };
    this.units.push(unit);
    return unit;
  }

  private spawnGiftBox(pos: THREE.Vector3): GiftBoxEntity {
    const { mesh, hpBarFill } = buildGiftBoxMesh();
    const p = pos.clone();
    p.y = this.arena.resolveMovementAndSupport(p, 0.75, 4.0);
    mesh.position.copy(p);
    this.scene.add(mesh);
    const box: GiftBoxEntity = {
      id: this.nextId++,
      mesh,
      hpBarFill,
      position: p,
      hp: 80,
      maxHp: 80,
      hitBounce: 0,
    };
    this.giftBoxes.push(box);
    return box;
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
      landBounce: 0,
      carriedBy: null,
    };
    this.crates.push(crate);
    return crate;
  }

  private spawnPickup(kind: 'HEART' | 'AMMO' | 'CAN' | 'COIN' | 'STAR', pos: THREE.Vector3): PickupEntity {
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
    const { mesh, hullGroup, turret, barrelGroup, hpBarFill } = buildTankMesh(paletteId, isSuper);
    pos.y = this.arena.resolveMovementAndSupport(pos, 1.3, 3.0);
    mesh.position.copy(pos);
    this.scene.add(mesh);

    const maxHp = isSuper ? 480 : 340;
    const initYaw = team === 'player' ? Math.PI / 2 : -Math.PI / 2;
    const tank: TankEntity = {
      id: this.nextId++,
      team,
      paletteId,
      isSuper,
      mesh,
      hullGroup,
      turret,
      barrelGroup,
      hpBarFill,
      position: pos.clone(),
      yaw: initYaw,
      visualYaw: initYaw,
      turretYaw: initYaw,
      recoilTimer: 0,
      hp: maxHp,
      maxHp,
      speed: isSuper ? 7.8 : 6.5,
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
    unit.squashScale.set(1.16, 0.85, 1.16);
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
    crate.landBounce = 1.0;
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
    unit.squashScale.set(1.14, 0.88, 1.14);
    this.crates = this.crates.filter((c) => c.id !== crate.id);
    if (unit === this.activePlayerUnit) this.sfx.playStack();
    return true;
  }

  public kickPad(team: Team, kicker: UnitEntity): boolean {
    const teamCount = this.units.filter((u) => u.alive && u.team === team).length;
    const evalRes = this.arena.evaluatePadRecipe(team, teamCount);
    if (!evalRes.valid) return false;

    const base = this.arena.bases[team];
    this.spawnVisualRing(base.padCenter, 0xfef08a, 4.2);
    this.spawnSplinterBurst(base.padCenter.clone().setY(1.1), evalRes.isSuper ? 0x38bdf8 : 0xfacc15, 16);
    this.arena.clearPad(team);
    this.sfx.playTransform(evalRes.isSuper);

    if (evalRes.outcome === 'LIGHT_WEAPON') {
      kicker.weapon = 'RAPID_BLASTER';
      kicker.weaponSuper = evalRes.isSuper;
      kicker.ammo = evalRes.isSuper ? 110 : 80;
    } else if (evalRes.outcome === 'SHOTGUN') {
      kicker.weapon = 'SHOTGUN';
      kicker.weaponSuper = evalRes.isSuper;
      kicker.ammo = evalRes.isSuper ? 45 : 32;
    } else if (evalRes.outcome === 'GRENADE') {
      kicker.weapon = 'GRENADE_LAUNCHER';
      kicker.weaponSuper = evalRes.isSuper;
      kicker.ammo = evalRes.isSuper ? 26 : 18;
    } else if (evalRes.outcome === 'HEAVY_GUN') {
      kicker.weapon = 'ROCKET_LAUNCHER';
      kicker.weaponSuper = evalRes.isSuper;
      kicker.ammo = evalRes.isSuper ? 22 : 16;
    } else if (evalRes.outcome === 'UNIT') {
      const heroes: HeroId[] = ['commando', 'medic', 'bomber', 'ninja'];
      const chosenHero = heroes[teamCount % heroes.length];
      const spawnPos = base.padCenter.clone().add(new THREE.Vector3(team === 'player' ? 2.6 : -2.6, 0, 0));
      this.spawnUnit(team, base.paletteId, spawnPos, evalRes.isSuper ? 'SUPER_TROOPER' : 'TROOPER', chosenHero);
    } else if (evalRes.outcome === 'TANK') {
      const spawnPos = base.padCenter.clone().add(new THREE.Vector3(team === 'player' ? 3.2 : -3.2, 0, 0));
      const tank = this.spawnTank(team, spawnPos, evalRes.isSuper);
      this.enterTank(kicker, tank);
    }

    if (team === 'player') {
      this.showBanner(`Đã ghép thành công: ${evalRes.labelVi}!`, 2.6);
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
      this.showBanner('Đang lái Xe Tăng! Bấm Space / NHẢY để ra ngoài.', 2.5);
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
    unit.prevPosition.copy(unit.position);
    unit.velocity.y = 6.5;
    unit.onGround = false;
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

    let baseYaw = unit.yaw;
    if (targetPos) {
      const d = targetPos.clone().sub(unit.position).setY(0);
      if (d.lengthSq() > 0.01) {
        baseYaw = Math.atan2(d.x, d.z);
        unit.yaw = baseYaw;
      }
    } else if (unit === this.activePlayerUnit && this.mouseAimActive) {
      const d = this.mouseWorldPos.clone().sub(unit.position).setY(0);
      if (d.lengthSq() > 0.01) {
        baseYaw = Math.atan2(d.x, d.z);
        unit.yaw = baseYaw;
      }
    } else {
      const enemy = this.findAutoAimTarget(unit, 15);
      if (enemy) {
        const d = enemy.clone().sub(unit.position).setY(0);
        baseYaw = Math.atan2(d.x, d.z);
        unit.yaw = baseYaw;
      }
    }

    const wSpec = WEAPON_ARMORY[unit.weapon];
    const superMul = unit.weaponSuper ? 1.4 : 1.0;
    const starMul = 1 + unit.powerStars * 0.12;
    const buffMul = unit.skillBuffTimer > 0 ? 0.52 : 1.0;

    unit.fireCooldown = wSpec.cooldown * buffMul;
    unit.recoilTimer = wSpec.isExplosive ? 0.24 : 0.12;

    if (unit.weapon !== 'PISTOL') {
      unit.ammo -= 1;
      if (unit.ammo <= 0) {
        const fallback = unit.team === 'player' ? this.progression.data.starterWeapon : 'PISTOL';
        unit.weapon = fallback;
        unit.weaponSuper = false;
        unit.ammo = fallback === 'PISTOL' ? 999 : WEAPON_ARMORY[fallback].defaultAmmo;
      }
    }

    const muzzleOrigin = unit.position
      .clone()
      .add(new THREE.Vector3(0, 1.12, 0))
      .addScaledVector(new THREE.Vector3(Math.sin(baseYaw), 0, Math.cos(baseYaw)), 0.95);

    this.weaponVfx.emitMuzzleBurst(
      muzzleOrigin,
      new THREE.Vector3(Math.sin(baseYaw), 0, Math.cos(baseYaw)),
      wSpec.isExplosive || unit.weapon === 'FLAME_CANNON'
    );

    const dmg = Math.round(wSpec.damage * superMul * starMul * unit.dmgMultiplier);

    for (let p = 0; p < wSpec.pellets; p++) {
      const offset =
        wSpec.pellets > 1
          ? (p / (wSpec.pellets - 1) - 0.5) * wSpec.spreadRad
          : (Math.random() - 0.5) * wSpec.spreadRad;
      const ang = baseYaw + offset;
      const dir = new THREE.Vector3(Math.sin(ang), 0, Math.cos(ang));
      const vel = dir.multiplyScalar(wSpec.speed);
      if (wSpec.gravity > 0) vel.y = 6.4;

      this.spawnProjectile(
        unit.team,
        muzzleOrigin.clone(),
        vel,
        wSpec.gravity,
        dmg,
        wSpec.splashRadius,
        wSpec.isExplosive,
        wSpec.trailType
      );
    }

    if (wSpec.isExplosive) this.sfx.playRocket();
    else if (unit === this.activePlayerUnit) this.sfx.playShoot(unit.weaponSuper);
  }

  private fireTank(tank: TankEntity): void {
    if (!tank.alive || tank.fireCooldown > 0) return;
    tank.fireCooldown = tank.isSuper ? 0.52 : 0.75;
    tank.recoilTimer = 0.28;
    if (tank.driver === this.activePlayerUnit) this.cameraShake = Math.max(this.cameraShake, 0.24);

    const aimYaw = tank.driver === this.activePlayerUnit && this.mouseAimActive ? tank.turretYaw : tank.yaw;
    const dir = new THREE.Vector3(Math.sin(aimYaw), 0, Math.cos(aimYaw));
    const muzzle = tank.position.clone().add(new THREE.Vector3(0, 1.38, 0)).addScaledVector(dir, 2.3);
    this.weaponVfx.emitMuzzleBurst(muzzle, dir, true);

    this.spawnProjectile(
      tank.team,
      muzzle,
      dir.multiplyScalar(29),
      0,
      tank.isSuper ? 75 : 54,
      tank.isSuper ? 4.5 : 3.6,
      true,
      'SMOKE_FIRE'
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
    isExplosive: boolean,
    trailType: 'NONE' | 'SPARK' | 'SMOKE_FIRE' | 'FLAME' = 'NONE'
  ): void {
    const grp = new THREE.Group();
    if (isExplosive) {
      const warhead = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.22, 0.38, 6, 10),
        new THREE.MeshStandardMaterial({
          color: trailType === 'FLAME' ? 0xef4444 : 0xf97316,
          emissive: 0xfacc15,
          emissiveIntensity: 0.7,
        })
      );
      warhead.rotation.x = Math.PI / 2;
      grp.add(warhead);
    } else {
      const color = team === 'player' ? 0x38bdf8 : 0xfb7185;
      const bolt = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.09, 0.55, 4, 8),
        new THREE.MeshBasicMaterial({ color })
      );
      bolt.rotation.x = Math.PI / 2;
      const core = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.045, 0.45, 4, 6),
        new THREE.MeshBasicMaterial({ color: 0xffffff })
      );
      core.rotation.x = Math.PI / 2;
      grp.add(bolt, core);
    }

    grp.position.copy(pos);
    if (vel.lengthSq() > 0.01) {
      grp.lookAt(pos.clone().add(vel));
    }
    this.scene.add(grp);

    this.projectiles.push({
      mesh: grp,
      team,
      position: pos,
      velocity: vel,
      gravity,
      damage,
      splashRadius,
      ttl: 1.9,
      isExplosive,
      trailType,
    });
  }

  private spawnDustPuff(origin: THREE.Vector3, count = 4): void {
    const mat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9, transparent: true, opacity: 0.65 });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.16 + Math.random() * 0.12, 6, 6), mat.clone());
      m.position.set(
        origin.x + (Math.random() - 0.5) * 0.6,
        origin.y + 0.12,
        origin.z + (Math.random() - 0.5) * 0.6
      );
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        velocity: new THREE.Vector3((Math.random() - 0.5) * 2.4, 1.2 + Math.random() * 1.4, (Math.random() - 0.5) * 2.4),
        gravity: 3.5,
        age: 0,
        maxAge: 0.35 + Math.random() * 0.15,
        spin: 0,
      });
    }
  }

  private spawnSplinterBurst(origin: THREE.Vector3, colorHex: number, count = 10): void {
    const mat = new THREE.MeshLambertMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.28), mat);
      m.position.copy(origin);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 9,
          3.5 + Math.random() * 5.5,
          (Math.random() - 0.5) * 9
        ),
        gravity: 20,
        age: 0,
        maxAge: 0.55 + Math.random() * 0.25,
        spin: (Math.random() - 0.5) * 14,
      });
    }
  }

  private updateParticles(dt: number): void {
    const kept: ParticlePiece[] = [];
    for (const pt of this.particles) {
      pt.age += dt;
      if (pt.age >= pt.maxAge) {
        this.scene.remove(pt.mesh);
        continue;
      }
      pt.velocity.y -= pt.gravity * dt;
      pt.mesh.position.addScaledVector(pt.velocity, dt);
      if (pt.spin !== 0) {
        pt.mesh.rotation.x += pt.spin * dt;
        pt.mesh.rotation.y += pt.spin * 0.7 * dt;
      }
      const lifeRatio = 1 - pt.age / pt.maxAge;
      pt.mesh.scale.setScalar(Math.max(0.1, lifeRatio));
      kept.push(pt);
    }
    this.particles = kept;
  }

  private spawnVisualRing(center: THREE.Vector3, colorHex: number, maxScale: number): void {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 14, 12),
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.58 })
    );
    mesh.position.copy(center).setY(center.y + 0.6);
    this.scene.add(mesh);
    this.explosions.push({ mesh, age: 0, maxAge: 0.4, maxScale });
  }

  /**
   * Auto-aim respects Fog of War & Bush Stealth so player only locks onto revealed bots!
   */
  private findAutoAimTarget(unit: UnitEntity, maxDist: number): THREE.Vector3 | null {
    const enemyTeam: Team = unit.team === 'player' ? 'enemy' : 'player';
    let bestPos: THREE.Vector3 | null = null;
    let bestD = Math.min(maxDist, PLAYER_VISION_RADIUS);
    for (const e of this.units) {
      if (e.alive && e.team === enemyTeam) {
        const inBush = this.arena.isInsideStealthBush(e.position.x, e.position.z);
        if (unit.team === 'player' && !this.fogOfWar.isVisibleToPlayer(e.position.x, e.position.z, inBush)) {
          continue;
        }
        const d = unit.position.distanceTo(e.position);
        if (d < bestD) {
          bestD = d;
          bestPos = e.position;
        }
      }
    }
    if (!bestPos) {
      for (const gb of this.giftBoxes) {
        const d = unit.position.distanceTo(gb.position);
        if (d < 10) return gb.position;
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

  /**
   * River slow (52% speed in river!) vs fast dry land (100% speed)!
   */
  public moveUnitToward = (unit: UnitEntity, target: THREE.Vector3, dt: number, speedScale = 1): void => {
    const dir = target.clone().sub(unit.position).setY(0);
    const len = dir.length();
    if (len < 0.05) return;
    dir.divideScalar(len);
    const inWater = this.arena.isInRiver(unit.position.x, unit.position.z, unit.position.y);
    const riverMul = inWater ? 0.52 : 1.0;
    const buffMul = unit.skillBuffTimer > 0 && unit.heroId === 'ninja' ? 1.35 : 1.0;
    const spd = unit.speed * speedScale * riverMul * buffMul * (unit.carryingCrate ? 0.86 : 1.0);
    unit.position.x += dir.x * spd * dt;
    unit.position.z += dir.z * spd * dt;
    unit.yaw = Math.atan2(dir.x, dir.z);
    this.arena.resolveMovementAndSupport(unit.position, 0.55, unit.position.y);
  };

  private update(dt: number): void {
    this.elapsedTime += dt;
    this.arena.updateVisuals(dt);
    this.envFx.update(dt);

    if (this.inMenuDiorama) {
      this.dioramaAngle += dt * 0.18;
      this.camera.position.set(Math.sin(this.dioramaAngle) * 34, 21, Math.cos(this.dioramaAngle) * 28);
      this.camera.lookAt(0, 1.2, 0);
      for (const u of this.units) this.animateUnitRig(u, dt, 0);
      return;
    }

    if (this.paused) return;

    if (this.bannerTimer > 0) this.bannerTimer -= dt;
    if (this.cameraShake > 0) this.cameraShake = Math.max(0, this.cameraShake - dt * 1.4);

    if (this.matchResult === 'PLAYING') {
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      this.updateSpawners(dt);
      this.updatePlayerUnit(dt);
      this.updateAIUnits(dt);
      this.updateUnitsPhysicsAndAnim(dt);
      this.updateFogVisibility(dt);
      this.updateCratesAndBoxes(dt);
      this.updatePickups(dt);
      this.updateProjectiles(dt);
      this.checkWinLoss();
    }

    this.weaponVfx.update(dt);
    this.updateParticles(dt);
    this.updateExplosions(dt);
    this.updateCamera(dt);
    this.emitHudSnapshot();
  }

  private updateFogVisibility(dt: number): void {
    const activePos = this.activePlayerUnit?.alive ? this.activePlayerUnit.position : null;
    const allyPos = this.units
      .filter((u) => u.alive && u.team === 'player' && u.id !== this.activePlayerUnit?.id)
      .map((u) => u.position);
    this.fogOfWar.updateVision(dt, activePos, allyPos, this.arena.bases.player.corePos);

    // Hide enemy bots & enemy tanks outside player's opened vision or hiding inside bushes!
    for (const u of this.units) {
      if (!u.alive) continue;
      if (u.ridingTank) {
        u.mesh.visible = false;
        continue;
      }
      if (u.team === 'player') {
        u.mesh.visible = true;
        // Translucent visual feedback when player stands inside a stealth bush!
        const inBush = this.arena.isInsideStealthBush(u.position.x, u.position.z);
        u.rig.bodyMat.transparent = inBush;
        u.rig.bodyMat.opacity = inBush ? 0.62 : 1.0;
      } else {
        const inBush = this.arena.isInsideStealthBush(u.position.x, u.position.z);
        u.mesh.visible = this.fogOfWar.isVisibleToPlayer(u.position.x, u.position.z, inBush);
      }
    }

    for (const t of this.tanks) {
      if (!t.alive) continue;
      if (t.team === 'player') {
        t.mesh.visible = true;
      } else {
        t.mesh.visible = this.fogOfWar.isVisibleToPlayer(t.position.x, t.position.z, false);
      }
    }
  }

  private updateSpawners(dt: number): void {
    const freeCount = this.crates.filter((c) => !c.carriedBy).length;
    const fast = this.currentConfig.mission.mode === 'TANK_VALLEY';
    this.crateSpawnTimer -= dt;
    if (this.crateSpawnTimer <= 0 && freeCount < (fast ? 18 : 13)) {
      this.crateSpawnTimer = fast ? 1.8 : 2.8;
      const x = (Math.random() - 0.5) * (ARENA_HALF_W * 1.6);
      const z = (Math.random() - 0.5) * (ARENA_HALF_D * 1.6);
      this.spawnCrate('standard', new THREE.Vector3(x, 14, z), false);
    }

    this.superCrateTimer -= dt;
    if (this.superCrateTimer <= 0 && freeCount < 18) {
      this.superCrateTimer = fast ? 8.0 : 14.0;
      const x = (Math.random() - 0.5) * 6;
      const z = (Math.random() - 0.5) * 6;
      this.spawnCrate('super', new THREE.Vector3(x, 16, z), false);
      this.showBanner('Thùng Xanh SUPER vừa thả dù ở Đồi Giữa Sông!', 2.8);
    }

    this.giftBoxTimer -= dt;
    if (this.giftBoxTimer <= 0 && this.giftBoxes.length < 8) {
      this.giftBoxTimer = 9.5;
      this.spawnGiftBox(new THREE.Vector3((Math.random() - 0.5) * 72, 0, (Math.random() - 0.5) * 52));
    }

    if (this.currentConfig.mission.mode === 'COLLECT_CANS') {
      const canCount = this.pickups.filter((p) => p.kind === 'CAN').length;
      if (canCount < 5) {
        this.spawnPickup('CAN', new THREE.Vector3((Math.random() - 0.5) * 68, 0, (Math.random() - 0.5) * 50));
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
        const riverMul = this.arena.isInRiver(t.position.x, t.position.z, t.position.y) ? 0.58 : 1.0;
        t.position.x += nx * t.speed * riverMul * dt;
        t.position.z += nz * t.speed * riverMul * dt;
        t.yaw = Math.atan2(nx, nz);
        if (!this.mouseAimActive) {
          t.turretYaw = t.yaw;
        }
        t.position.y = this.arena.resolveMovementAndSupport(t.position, 1.3, t.position.y + 0.4);
        u.position.copy(t.position);
      } else {
        // River slow (52%) vs Dry Land fast (100%)!
        const inWater = this.arena.isInRiver(u.position.x, u.position.z, u.position.y);
        const riverMul = inWater ? 0.52 : 1.0;
        const buffMul = u.skillBuffTimer > 0 && u.heroId === 'ninja' ? 1.35 : 1.0;
        const spd = u.speed * riverMul * buffMul * (u.carryingCrate ? 0.86 : 1.0);
        u.position.x += nx * spd * dt;
        u.position.z += nz * spd * dt;
        if (!this.mouseAimActive) {
          u.yaw = Math.atan2(nx, nz);
        }
        this.arena.resolveMovementAndSupport(u.position, 0.55, u.position.y);
      }
    }

    if (this.mouseAimActive) {
      this.faceActiveUnitTowardMouse();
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

  private updateUnitsPhysicsAndAnim(dt: number): void {
    for (const u of this.units) {
      if (!u.alive) continue;
      if (u.fireCooldown > 0) u.fireCooldown -= dt;
      if (u.kickCooldown > 0) u.kickCooldown -= dt;
      if (u.skillCooldown > 0) u.skillCooldown = Math.max(0, u.skillCooldown - dt);
      if (u.skillBuffTimer > 0) u.skillBuffTimer = Math.max(0, u.skillBuffTimer - dt);

      // Thetan Arena Regenerating Shield after 3.5s out of combat!
      u.outOfCombatTimer += dt;
      if (u.outOfCombatTimer >= 3.5 && u.shield < u.maxShield) {
        u.shield = Math.min(u.maxShield, u.shield + 18 * dt);
      }

      const dx = u.position.x - u.prevPosition.x;
      const dz = u.position.z - u.prevPosition.z;
      const horizSpeed = dt > 0.0001 ? Math.hypot(dx, dz) / dt : 0;
      u.prevPosition.copy(u.position);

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

      u.wasOnGround = u.onGround;
      if (!u.onGround || u.position.y > supportY + 0.02) {
        u.velocity.y -= 24 * dt;
        u.position.y += u.velocity.y * dt;
        if (u.position.y <= supportY) {
          u.position.y = supportY;
          u.velocity.y = 0;
          u.onGround = true;
          if (!u.wasOnGround) {
            u.squashScale.set(1.24, 0.75, 1.24);
            if (this.arena.isInRiver(u.position.x, u.position.z, u.position.y)) {
              this.envFx.emitWaterSplash(u.position);
            } else {
              this.spawnDustPuff(u.position, 6);
            }
          }
        } else {
          u.onGround = false;
        }
      }

      // River water splash ripples while wading!
      if (u.onGround && horizSpeed > 0.8 && this.arena.isInRiver(u.position.x, u.position.z, u.position.y)) {
        u.waterSplashTimer -= dt;
        if (u.waterSplashTimer <= 0) {
          u.waterSplashTimer = 0.22;
          this.envFx.emitWaterSplash(u.position);
        }
      }

      if (
        u.team === 'enemy' &&
        this.bikeObj &&
        !this.bikeObj.destroyed &&
        u.position.distanceTo(this.bikeObj.position) < 9.5
      ) {
        this.fireUnit(u, this.bikeObj.position);
      }

      u.visualYaw = lerpAngle(u.visualYaw, u.yaw, Math.min(1, dt * 16));
      u.mesh.position.copy(u.position);
      u.mesh.rotation.y = u.visualYaw;

      const heightAboveFloor = Math.max(0, u.position.y - supportY);
      u.rig.groundShadow.position.y = 0.03 - heightAboveFloor;
      const shadowScale = Math.max(0.45, 1 - heightAboveFloor * 0.16);
      u.rig.groundShadow.scale.set(shadowScale, shadowScale, 1);

      u.activeRing.visible = this.activePlayerUnit?.id === u.id;
      u.hpBarFill.scale.x = Math.max(0.01, u.hp / u.maxHp);
      u.shieldBarFill.scale.x = u.maxShield > 0 ? Math.max(0.001, u.shield / u.maxShield) : 0.001;
      u.shieldBarFill.visible = u.shield > 0.5;

      this.animateUnitRig(u, dt, horizSpeed);
    }

    for (const t of this.tanks) {
      if (!t.alive) continue;
      if (t.fireCooldown > 0) t.fireCooldown -= dt;
      if (t.recoilTimer > 0) t.recoilTimer = Math.max(0, t.recoilTimer - dt);

      if (t.driver !== this.activePlayerUnit || !this.mouseAimActive) {
        t.turretYaw = t.yaw;
      }
      t.visualYaw = lerpAngle(t.visualYaw, t.yaw, Math.min(1, dt * 11));
      t.mesh.position.copy(t.position);
      t.mesh.rotation.y = t.visualYaw;

      const relTurret = t.turretYaw - t.visualYaw;
      t.turret.rotation.y = lerpAngle(t.turret.rotation.y, relTurret, Math.min(1, dt * 15));

      const kickRatio = t.recoilTimer / 0.28;
      t.barrelGroup.position.z = -kickRatio * 0.42;
      t.hullGroup.rotation.x = -kickRatio * 0.08;
      t.hpBarFill.scale.x = Math.max(0.01, t.hp / t.maxHp);
    }
  }

  private animateUnitRig(u: UnitEntity, dt: number, horizSpeed: number): void {
    const rig = u.rig;
    const isMoving = horizSpeed > 0.35 && u.onGround;
    const targetMove = isMoving ? Math.min(1, horizSpeed / Math.max(1, u.speed)) : 0;
    u.moveBlend = THREE.MathUtils.lerp(u.moveBlend, targetMove, Math.min(1, dt * 13));

    const targetCarry = u.carryingCrate ? 1 : 0;
    u.carryBlend = THREE.MathUtils.lerp(u.carryBlend, targetCarry, Math.min(1, dt * 14));

    u.squashScale.lerp(VEC_ONE, Math.min(1, dt * 14));
    rig.visualRoot.scale.copy(u.squashScale);

    if (u.kickAnimTimer > 0) {
      u.kickAnimTimer = Math.max(0, u.kickAnimTimer - dt);
      const p = 1 - u.kickAnimTimer / 0.32;
      rig.visualRoot.rotation.y = p * Math.PI * 2;
    } else {
      rig.visualRoot.rotation.y = 0;
    }

    if (u.moveBlend > 0.05) {
      u.walkPhase += dt * (5.5 + horizSpeed * 1.75);
      u.dustTimer -= dt;
      if (
        u.onGround &&
        u.dustTimer <= 0 &&
        horizSpeed > 4.2 &&
        !this.arena.isInRiver(u.position.x, u.position.z, u.position.y)
      ) {
        u.dustTimer = 0.24;
        this.spawnDustPuff(u.position, 1);
      }
    }

    const stride = Math.sin(u.walkPhase);
    const bounce = Math.abs(stride);

    if (u.kickAnimTimer > 0) {
      rig.leftLegPivot.rotation.x = 0.35;
      rig.rightLegPivot.rotation.x = -1.35;
    } else if (!u.onGround) {
      rig.leftLegPivot.rotation.x = THREE.MathUtils.lerp(rig.leftLegPivot.rotation.x, 0.55, dt * 14);
      rig.rightLegPivot.rotation.x = THREE.MathUtils.lerp(rig.rightLegPivot.rotation.x, -0.45, dt * 14);
    } else {
      rig.leftLegPivot.rotation.x = stride * 0.9 * u.moveBlend;
      rig.rightLegPivot.rotation.x = -stride * 0.9 * u.moveBlend;
    }

    const idleBreath = Math.sin(this.elapsedTime * 3.4 + u.id * 1.7) * 0.032;
    rig.torsoGroup.position.y = 0.44 + idleBreath * (1 - u.moveBlend) + bounce * 0.13 * u.moveBlend;
    rig.torsoGroup.rotation.x = 0.18 * u.moveBlend * (1 - u.carryBlend * 0.5);
    rig.torsoGroup.rotation.y = -stride * 0.14 * u.moveBlend;
    rig.torsoGroup.rotation.z = Math.cos(u.walkPhase) * 0.05 * u.moveBlend;

    rig.headGroup.rotation.x = -0.08 * u.moveBlend + Math.sin(this.elapsedTime * 2.5 + u.id) * 0.03;
    rig.headGroup.rotation.z = -stride * 0.06 * u.moveBlend;

    u.blinkTimer -= dt;
    if (u.blinkTimer <= 0) {
      rig.eyesGroup.scale.y = 0.12;
      if (u.blinkTimer <= -0.11) {
        rig.eyesGroup.scale.y = 1;
        u.blinkTimer = 2.4 + Math.random() * 2.6;
      }
    } else {
      rig.eyesGroup.scale.y = 1;
    }

    (Object.keys(rig.weaponModels) as WeaponType[]).forEach((wt) => {
      rig.weaponModels[wt].visible = u.carryBlend < 0.45 && u.weapon === wt;
    });

    if (u.recoilTimer > 0) {
      u.recoilTimer = Math.max(0, u.recoilTimer - dt);
      rig.muzzleFlash.visible = u.recoilTimer > 0.055 && u.carryBlend < 0.3;
    } else {
      rig.muzzleFlash.visible = false;
    }
    const recoilAmt = u.recoilTimer * 3.2;

    const swingArmL = -stride * 0.75 * u.moveBlend;
    const gunAimR = -0.25 - recoilAmt * 0.55;
    rig.leftArmPivot.rotation.x = THREE.MathUtils.lerp(swingArmL, -2.75, u.carryBlend);
    rig.leftArmPivot.rotation.z = THREE.MathUtils.lerp(0.12, -0.22, u.carryBlend);

    rig.rightArmPivot.rotation.x = THREE.MathUtils.lerp(gunAimR, -2.75, u.carryBlend);
    rig.rightArmPivot.rotation.z = THREE.MathUtils.lerp(-0.08, 0.22, u.carryBlend);
    rig.weaponGroup.position.z = 0.24 - recoilAmt * 0.14;

    if (u.hitFlashTimer > 0) {
      u.hitFlashTimer = Math.max(0, u.hitFlashTimer - dt);
      rig.bodyMat.emissive.setHex(0xffffff);
      rig.bodyMat.emissiveIntensity = 0.65;
    } else if (u.skillBuffTimer > 0) {
      rig.bodyMat.emissive.setHex(0xfacc15);
      rig.bodyMat.emissiveIntensity = 0.3;
    } else {
      rig.bodyMat.emissiveIntensity = 0;
    }
  }

  private updateCratesAndBoxes(dt: number): void {
    for (const c of this.crates) {
      if (c.carriedBy) continue;
      if (!c.landed) {
        c.position.y += c.vy * dt;
        c.mesh.rotation.z = Math.sin(this.elapsedTime * 3.5 + c.id) * 0.12;
        const groundY = this.arena.resolveMovementAndSupport(c.position, 0.55, c.position.y + 1.0);
        if (c.position.y <= groundY + 0.58) {
          c.position.y = groundY + 0.58;
          c.vy = 0;
          c.landed = true;
          c.landBounce = 1.0;
          c.mesh.rotation.z = 0;
          c.parachute.visible = false;
          this.spawnDustPuff(c.position.clone().setY(groundY), 4);
        }
        c.mesh.position.copy(c.position);
      } else if (c.landBounce > 0.01) {
        c.landBounce = Math.max(0, c.landBounce - dt * 4.5);
        const sq = Math.sin(c.landBounce * Math.PI) * 0.18;
        c.mesh.scale.set(1 + sq, 1 - sq, 1 + sq);
      } else {
        c.mesh.scale.set(1, 1, 1);
      }
      // Hide unrevealed distant crates in Fog of War!
      c.mesh.visible = this.fogOfWar.isVisibleToPlayer(c.position.x, c.position.z, false);
    }

    for (const gb of this.giftBoxes) {
      if (gb.hitBounce > 0.01) {
        gb.hitBounce = Math.max(0, gb.hitBounce - dt * 6);
        const sq = Math.sin(gb.hitBounce * Math.PI) * 0.2;
        gb.mesh.scale.set(1 + sq, 1 - sq, 1 + sq);
      } else {
        gb.mesh.scale.set(1, 1, 1);
      }
      gb.mesh.visible = this.fogOfWar.isVisibleToPlayer(gb.position.x, gb.position.z, false);
    }
  }

  private damageGiftBox(box: GiftBoxEntity, amount: number, attackerTeam: Team): void {
    box.hp -= amount;
    box.hitBounce = 1.0;
    box.hpBarFill.scale.x = Math.max(0.01, box.hp / box.maxHp);
    this.sfx.playHit();

    if (box.hp <= 0) {
      this.scene.remove(box.mesh);
      this.giftBoxes = this.giftBoxes.filter((b) => b.id !== box.id);
      this.spawnSplinterBurst(box.position.clone().setY(0.8), 0xa855f7, 12);
      this.sfx.playTransform(true);

      // Drop Power Star + Gold Coin!
      this.spawnPickup('STAR', box.position.clone().add(new THREE.Vector3(-0.6, 0, 0)));
      this.spawnPickup('COIN', box.position.clone().add(new THREE.Vector3(0.6, 0, 0)));
      if (attackerTeam === 'player') {
        this.awardCoins(10);
      }
    }
  }

  private updatePickups(dt: number): void {
    const kept: PickupEntity[] = [];
    for (const p of this.pickups) {
      p.age += dt;
      p.mesh.rotation.y += dt * 2.5;
      p.mesh.position.y =
        this.arena.resolveMovementAndSupport(p.position.clone(), 0.4, p.position.y + 1) +
        Math.sin(p.age * 4) * 0.1;
      p.mesh.visible = this.fogOfWar.isVisibleToPlayer(p.position.x, p.position.z, false);

      let consumed = false;
      for (const u of this.units) {
        if (!u.alive || u.ridingTank) continue;
        if (u.position.distanceTo(p.position) < 1.75) {
          if (p.kind === 'HEART' && u.hp < u.maxHp) {
            u.hp = Math.min(u.maxHp, u.hp + 40);
            u.squashScale.set(1.16, 1.16, 1.16);
            if (u.team === 'player') this.sfx.playHeal();
            consumed = true;
            break;
          } else if (p.kind === 'COIN' && u.team === 'player') {
            this.sfx.playPickup();
            this.awardCoins(15, 'Nhặt Xu');
            consumed = true;
            break;
          } else if (p.kind === 'STAR') {
            u.powerStars = Math.min(10, u.powerStars + 1);
            u.maxHp += 15;
            u.hp += 15;
            u.squashScale.set(1.22, 1.22, 1.22);
            if (u.team === 'player') {
              this.sfx.playTransform(true);
              this.showBanner(`⭐ Sức mạnh Thetan +1 (Cấp ${u.powerStars}: +12% Công & +15 Máu)!`, 2.2);
            }
            consumed = true;
            break;
          } else if (p.kind === 'AMMO') {
            if (u.weapon === 'PISTOL') {
              u.weapon = 'RAPID_BLASTER';
              u.ammo = 70;
            } else {
              u.ammo += 25;
            }
            if (u.team === 'player') this.sfx.playPickup();
            consumed = true;
            break;
          } else if (p.kind === 'CAN' && u.team === 'player') {
            this.cansCollected++;
            this.awardCoins(12);
            u.squashScale.set(1.2, 0.85, 1.2);
            this.sfx.playTransform(true);
            this.showBanner(
              `Đã thu gom Rương Vàng: ${this.cansCollected}/${this.currentConfig.mission.targetCount || 8}!`,
              2.2
            );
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
      if (p.velocity.lengthSq() > 0.01) {
        p.mesh.lookAt(p.position.clone().add(p.velocity));
      }

      // Emit continuous smoke, fire, or spark trails!
      if (p.trailType !== 'NONE') {
        this.weaponVfx.emitProjectileTrail(p.position, p.trailType);
      }

      let hit =
        p.position.y <= 0.05 ||
        Math.abs(p.position.x) > ARENA_HALF_W ||
        Math.abs(p.position.z) > ARENA_HALF_D;

      if (!hit) {
        for (const tree of this.arena.trees) {
          if (p.position.distanceTo(tree.position.clone().setY(1.6)) < 1.35) {
            hit = true;
            tree.shakeTimer = 0.45;
            if (tree.cooldown <= 0) {
              tree.cooldown = 12;
              this.spawnPickup(
                Math.random() < 0.5 ? 'HEART' : 'COIN',
                tree.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2.5, 0, 1.5))
              );
            }
            break;
          }
        }
      }

      // Hit Gift Boxes!
      if (!hit) {
        for (const gb of this.giftBoxes) {
          if (p.position.distanceTo(gb.position.clone().setY(gb.position.y + 0.7)) < 1.1) {
            hit = true;
            if (!p.isExplosive) this.damageGiftBox(gb, p.damage, p.team);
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
      if (!hit && !enemyBase.destroyed && p.position.distanceTo(enemyBase.corePos) < 2.8) {
        hit = true;
        if (!p.isExplosive) this.damageBase(enemyTeam, p.damage);
      }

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
            if (!p.isExplosive) this.damageTank(t, p.damage, p.team);
            break;
          }
        }
      }

      if (!hit) {
        for (const u of this.units) {
          if (
            u.alive &&
            !u.ridingTank &&
            u.team === enemyTeam &&
            p.position.distanceTo(u.position.clone().setY(u.position.y + 1)) < 1.15
          ) {
            hit = true;
            if (!p.isExplosive) this.damageUnit(u, p.damage, p.team);
            break;
          }
        }
      }

      if (hit) {
        if (p.isExplosive) {
          this.triggerExplosion(p.position, p.splashRadius, p.damage, enemyTeam, p.team);
        } else {
          this.weaponVfx.emitBulletImpact(p.position);
        }
        this.scene.remove(p.mesh);
      } else {
        aliveProj.push(p);
      }
    }
    this.projectiles = aliveProj;
  }

  private triggerExplosion(
    center: THREE.Vector3,
    radius: number,
    damage: number,
    targetTeam: Team,
    attackerTeam: Team
  ): void {
    this.sfx.playExplosion();
    this.cameraShake = Math.max(this.cameraShake, 0.35);
    this.weaponVfx.emitFireExplosion(center, radius);

    for (const gb of [...this.giftBoxes]) {
      if (gb.position.distanceTo(center) <= radius + 0.6) {
        this.damageGiftBox(gb, damage, attackerTeam);
      }
    }
    for (const u of this.units) {
      if (u.alive && !u.ridingTank && u.team === targetTeam && u.position.distanceTo(center) <= radius) {
        this.damageUnit(u, damage, attackerTeam);
      }
    }
    for (const t of this.tanks) {
      if (t.alive && t.team === targetTeam && t.position.distanceTo(center) <= radius + 0.8) {
        this.damageTank(t, damage, attackerTeam);
      }
    }
    const base = this.arena.bases[targetTeam];
    if (!base.destroyed && base.corePos.distanceTo(center) <= radius + 2.2) {
      this.damageBase(targetTeam, damage);
    }
    if (
      targetTeam === 'player' &&
      this.bikeObj &&
      !this.bikeObj.destroyed &&
      this.bikeObj.position.distanceTo(center) <= radius
    ) {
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
      this.weaponVfx.emitFireExplosion(this.bikeObj.position, 4.0);
      this.sfx.playExplosion();
    }
  }

  private damageUnit(u: UnitEntity, amount: number, attackerTeam?: Team): void {
    u.outOfCombatTimer = 0;
    let remaining = amount;
    if (u.shield > 0) {
      const absorbed = Math.min(u.shield, remaining);
      u.shield -= absorbed;
      remaining -= absorbed;
    }
    u.hp -= remaining;
    u.hitFlashTimer = 0.12;
    u.squashScale.set(1.18, 0.82, 1.18);
    this.sfx.playHit();

    if (u.hp <= 0) {
      u.hp = 0;
      u.alive = false;
      if (u.carryingCrate) this.dropCrate(u);
      this.spawnSplinterBurst(u.position.clone().setY(u.position.y + 0.8), TEAM_PALETTES[u.paletteId].primaryHex, 12);
      this.weaponVfx.emitPixelFx(u.team === 'enemy' ? 'crit' : 'shatter', u.position.clone().setY(u.position.y + 0.9), 3.4);
      this.weaponVfx.emitPixelFx(
        u.team === 'enemy' ? 'crit' : 'shatter',
        u.position.clone().setY(u.position.y + 0.9),
        3.4,
      );
      this.weaponVfx.emitPixelFx(
        u.team === 'enemy' ? 'crit' : 'shatter',
        u.position.clone().setY(u.position.y + 0.9),
        3.4,
      );
      this.weaponVfx.emitPixelFx(u.team === 'enemy' ? 'crit' : 'shatter', u.position.clone().setY(u.position.y + 0.9), 3.4);
      // Drop Gold Coin + Power Star on elimination!
      this.spawnPickup('COIN', u.position.clone().add(new THREE.Vector3(0.4, 0, 0)));
      if (u.team === 'enemy') {
        this.playerKills++;
        if (attackerTeam === 'player') {
          this.awardCoins(25, 'Hạ gục Bot');
        }
      } else {
        this.enemyKills++;
      }

      this.scene.remove(u.mesh);
      if (this.activePlayerUnit?.id === u.id) {
        this.activePlayerUnit = this.units.find((x) => x.alive && x.team === 'player') || null;
      }
    }
  }

  private damageTank(t: TankEntity, amount: number, attackerTeam?: Team): void {
    t.hp -= amount;
    this.sfx.playHit();
    if (t.hp <= 0) {
      t.hp = 0;
      t.alive = false;
      if (t.driver) this.exitTank(t.driver);
      this.weaponVfx.emitFireExplosion(t.position.clone().setY(1.0), 4.5);
      this.weaponVfx.emitPixelFx('plasma', t.position.clone().setY(1.3), 5.2);
      this.weaponVfx.emitPixelFx('plasma', t.position.clone().setY(1.3), 5.2);
      this.weaponVfx.emitPixelFx('plasma', t.position.clone().setY(1.2), 5.2);
      this.weaponVfx.emitPixelFx('plasma', t.position.clone().setY(1.2), 5.2);
      this.scene.remove(t.mesh);
      this.sfx.playExplosion();
      if (t.team === 'enemy' && attackerTeam === 'player') {
        this.awardCoins(45, 'Phá Xe Tăng Địch');
      }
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
      this.cameraShake = 0.45;
      this.weaponVfx.emitFireExplosion(b.corePos.clone().setY(1.5), 5.5);
      this.sfx.playExplosion();
      this.showBanner(
        team === 'enemy'
          ? 'Căn cứ địch đã nổ tung! Quét sạch quân địch còn lại!'
          : 'Căn cứ của bạn đã bị phá! Cẩn thận!',
        3.5
      );
    }
  }

  private finishVictory(reason: string): void {
    if (this.matchResult !== 'PLAYING') return;
    this.matchResult = 'VICTORY';
    this.awardCoins(120);
    this.resultReason = `${reason} (+120 Xu thưởng thắng trận! Tổng nhận: +${this.coinsEarnedThisMatch} Xu)`;
    this.sfx.playVictory();
  }

  private checkWinLoss(): void {
    const mode = this.currentConfig.mission.mode;
    const playerCount = this.units.filter((u) => u.alive && u.team === 'player').length;
    const enemyCount = this.units.filter((u) => u.alive && u.team === 'enemy').length;

    // Keep action lively in Brawl / Skirmish while bases stand
    if (playerCount === 0 && !this.arena.bases.player.destroyed) {
      this.activePlayerUnit = this.spawnUnit(
        'player',
        this.currentConfig.playerPalette,
        this.arena.bases.player.padCenter.clone().add(new THREE.Vector3(2.2, 0, 0)),
        'TROOPER',
        this.currentConfig.heroId
      );
    }
    const minEnemies = mode === 'THETAN_BRAWL' ? 3 : 1;
    if (enemyCount < minEnemies && !this.arena.bases.enemy.destroyed) {
      const heroes: HeroId[] = ['commando', 'bomber', 'ninja', 'medic'];
      this.spawnUnit(
        'enemy',
        this.currentConfig.enemyPalette,
        this.arena.bases.enemy.padCenter.clone().add(new THREE.Vector3(-2.5, 0, (Math.random() - 0.5) * 8)),
        'TROOPER',
        heroes[Math.floor(Math.random() * heroes.length)]
      );
    }

    if (mode === 'THETAN_BRAWL') {
      const targetKills = this.currentConfig.mission.targetCount || 12;
      if (this.playerKills >= targetKills) {
        this.finishVictory(`Đạt ${this.playerKills}/${targetKills} điểm hạ gục Đấu Trường Sinh Tử!`);
        return;
      }
      if (this.enemyKills >= targetKills) {
        this.matchResult = 'DEFEAT';
        this.resultReason = `Đội địch đã đạt ${targetKills} mạng trước bạn!`;
        this.sfx.playDefeat();
        return;
      }
    }

    if (mode === 'PROTECT_BIKE' && this.bikeObj?.destroyed) {
      this.matchResult = 'DEFEAT';
      this.resultReason = 'Chiếc xe cần bảo vệ đã bị phá hủy!';
      this.sfx.playDefeat();
      return;
    }

    if (mode === 'COLLECT_CANS' && this.cansCollected >= (this.currentConfig.mission.targetCount || 8)) {
      this.finishVictory('Đã thu gom đủ 8/8 Rương Vàng xuất sắc!');
      return;
    }

    if (this.arena.bases.enemy.destroyed && !this.units.some((u) => u.alive && u.team === 'enemy')) {
      this.finishVictory('Đã san phẳng Căn cứ và toàn bộ đội hình địch!');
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
        this.finishVictory('Đã bảo vệ chiến xa an toàn hết thời gian!');
      } else if (mode === 'THETAN_BRAWL' && this.playerKills >= this.enemyKills) {
        this.finishVictory(`Hết giờ — Thắng áp đảo tỷ số ${this.playerKills} - ${this.enemyKills}!`);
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
      this.settings.cameraDistance === 'NEAR' ? 0.8 : this.settings.cameraDistance === 'FAR' ? 1.32 : 1.04;
    const desired = new THREE.Vector3(
      focus.x * 0.94,
      16.2 * distMul + focus.y * 0.5,
      focus.z * 0.88 + 15.6 * distMul
    );
    this.camera.position.lerp(desired, Math.min(1, dt * 7.5));

    if (this.cameraShake > 0.01) {
      this.camera.position.x += (Math.random() - 0.5) * this.cameraShake;
      this.camera.position.y += (Math.random() - 0.5) * this.cameraShake;
    }

    this.camera.lookAt(focus.x * 0.96, focus.y * 0.5 + 0.65, focus.z * 0.92);
  }

  private emitHudSnapshot(): void {
    const u = this.activePlayerUnit;
    const nearCrate = u ? Boolean(this.findNearestFreeCrate(u.position, 2.3)) : false;
    const nearOwnPad = u ? u.position.distanceTo(this.arena.bases.player.padCenter) < 3.8 : false;
    const nearEnemyPad = u ? u.position.distanceTo(this.arena.bases.enemy.padCenter) < 3.8 : false;
    const nearTank = u ? Boolean(this.findNearestFriendlyTank(u, 2.7)) : false;
    const nearGift = u ? this.giftBoxes.some((g) => g.position.distanceTo(u.position) < 2.6) : false;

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
    } else if ((nearCrate || nearGift) && !u?.carryingCrate) {
      smashBtnLabel = 'ĐẬP HỘP';
    }

    const heroSpec = HERO_SPECS[u ? u.heroId : this.currentConfig.heroId];

    const mode = this.currentConfig.mission.mode;
    let missionObjectiveText = `Phá nhà địch | Hạ: ${this.playerKills}`;
    if (mode === 'THETAN_BRAWL') {
      missionObjectiveText = `Đấu Sinh Tử: ${this.playerKills}/${this.currentConfig.mission.targetCount || 12} Mạng (Địch: ${this.enemyKills})`;
    } else if (mode === 'PROTECT_BIKE' && this.bikeObj) {
      missionObjectiveText = `Xe: ${this.bikeObj.hp}/${this.bikeObj.maxHp} HP`;
    } else if (mode === 'COLLECT_CANS') {
      missionObjectiveText = `Rương Vàng: ${this.cansCollected}/${this.currentConfig.mission.targetCount || 8}`;
    } else if (mode === 'TANK_VALLEY') {
      missionObjectiveText = 'Ghép 8 thùng -> Xe Tăng!';
    }

    // Radar ONLY shows enemies/crates inside player's Fog-of-War vision!
    const radarDots: RadarDot[] = [];
    for (const unit of this.units) {
      if (!unit.alive) continue;
      if (unit.team === 'enemy') {
        const inBush = this.arena.isInsideStealthBush(unit.position.x, unit.position.z);
        if (!this.fogOfWar.isVisibleToPlayer(unit.position.x, unit.position.z, inBush)) continue;
      }
      radarDots.push({
        x: unit.position.x / ARENA_HALF_W,
        z: unit.position.z / ARENA_HALF_D,
        kind: unit.id === u?.id ? 'player' : unit.team === 'player' ? 'ally' : 'enemy',
      });
    }
    for (const c of this.crates) {
      if (!c.carriedBy && this.fogOfWar.isVisibleToPlayer(c.position.x, c.position.z, false)) {
        radarDots.push({
          x: c.position.x / ARENA_HALF_W,
          z: c.position.z / ARENA_HALF_D,
          kind: c.kind === 'super' ? 'super' : 'crate',
        });
      }
    }
    for (const pk of this.pickups) {
      if (pk.kind === 'CAN' && this.fogOfWar.isVisibleToPlayer(pk.position.x, pk.position.z, false)) {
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
        shieldRatio: pu.maxShield > 0 ? pu.shield / pu.maxShield : 0,
        isActive: pu.id === u?.id,
        carrying: Boolean(pu.carryingCrate),
        inTank: Boolean(pu.ridingTank),
      })),
      enemyUnits: this.units.filter((x) => x.alive && x.team === 'enemy').length,
      maxUnits: MAX_UNITS_PER_TEAM,
      activeUnitHp: u ? (u.ridingTank ? u.ridingTank.hp : u.hp) : 0,
      activeUnitMaxHp: u ? (u.ridingTank ? u.ridingTank.maxHp : u.maxHp) : 100,
      activeUnitShield: u && !u.ridingTank ? u.shield : 0,
      activeUnitMaxShield: u && !u.ridingTank ? u.maxShield : 0,
      powerStars: u ? u.powerStars : 0,
      inRiver: u ? this.arena.isInRiver(u.position.x, u.position.z, u.position.y) : false,
      inBush: u ? this.arena.isInsideStealthBush(u.position.x, u.position.z) : false,
      coinsTotal: this.progression.data.coins,
      coinsEarnedMatch: this.coinsEarnedThisMatch,
      playerKills: this.playerKills,
      enemyKills: this.enemyKills,
      activeUnitWeapon: u ? (u.ridingTank ? 'XE TĂNG' : WEAPON_ARMORY[u.weapon].nameVi) : 'NONE',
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
