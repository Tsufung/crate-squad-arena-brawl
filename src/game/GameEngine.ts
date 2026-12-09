import * as THREE from 'three';
import { SoundFX } from '../audio/SoundFX';
import { AIController, AIWorldView } from './AIController';
import { Arena } from './Arena';
import {
  buildCrateEntityMesh,
  buildTankMesh,
  buildUnitMesh,
  CrateEntity,
  ExplosionEffect,
  ProjectileEntity,
  TankEntity,
  UnitEntity,
} from './Entities';
import {
  ARENA_HALF_D,
  ARENA_HALF_W,
  CrateKind,
  HudSnapshot,
  MAX_UNITS_PER_TEAM,
  RecipeType,
  SquadOrder,
  Team,
  UnitClass,
} from './types';

export interface PlayerInputState {
  moveX: number;
  moveZ: number;
  actionPressed: boolean;
  kickPressed: boolean;
  jumpPressed: boolean;
}

export class GameEngine implements AIWorldView {
  public readonly scene = new THREE.Scene();
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly arena: Arena;
  public readonly sfx = new SoundFX();
  private readonly ai = new AIController();

  public units: UnitEntity[] = [];
  public crates: CrateEntity[] = [];
  public tanks: TankEntity[] = [];
  public projectiles: ProjectileEntity[] = [];
  private explosions: ExplosionEffect[] = [];

  public activeBlueUnit: UnitEntity | null = null;
  public blueOrder: SquadOrder = 'GATHER';
  public blueRecipe: RecipeType = 'UNIT';

  private nextId = 1;
  private crateSpawnTimer = 1.0;
  private superCrateTimer = 14.0;
  private matchResult: 'PLAYING' | 'VICTORY' | 'DEFEAT' = 'PLAYING';
  private bannerText = 'Collect crates -> Stack on Blue Pad -> Kick to craft!';
  private bannerTimer = 5.0;

  private input: PlayerInputState = {
    moveX: 0,
    moveZ: 0,
    actionPressed: false,
    kickPressed: false,
    jumpPressed: false,
  };
  private keysDown = new Set<string>();

  private lastTime = performance.now();
  private fpsSamples: number[] = [];
  private currentFps = 60;
  private rafId = 0;
  private onHudUpdate: (snap: HudSnapshot) => void;

  constructor(canvas: HTMLCanvasElement, onHudUpdate: (snap: HudSnapshot) => void) {
    this.onHudUpdate = onHudUpdate;

    this.scene.background = new THREE.Color(0x0b1020);
    this.scene.fog = new THREE.Fog(0x0b1020, 42, 85);

    this.camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.5, 140);
    this.camera.position.set(-20, 18, 16);

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.setupLights();
    this.arena = new Arena();
    this.scene.add(this.arena.group);

    this.setupKeyboardFallback();
    window.addEventListener('resize', this.handleResize);

    this.resetMatch();
  }

  private setupLights(): void {
    const hemi = new THREE.HemisphereLight(0xcbd5e1, 0x1e293b, 0.9);
    this.scene.add(hemi);

    const dir = new THREE.DirectionalLight(0xffffff, 1.35);
    dir.position.set(18, 32, 20);
    dir.castShadow = true;
    dir.shadow.mapSize.set(1024, 1024);
    dir.shadow.camera.near = 5;
    dir.shadow.camera.far = 90;
    const d = 32;
    dir.shadow.camera.left = -d;
    dir.shadow.camera.right = d;
    dir.shadow.camera.top = d;
    dir.shadow.camera.bottom = -d;
    this.scene.add(dir);
  }

  private handleResize = (): void => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  };

  private setupKeyboardFallback(): void {
    window.addEventListener('keydown', (e) => {
      this.keysDown.add(e.code);
      if (e.code === 'KeyJ') this.triggerAction();
      if (e.code === 'KeyK') this.triggerKick();
      if (e.code === 'Space') this.triggerJump();
      if (e.code === 'KeyQ') this.switchActiveUnit();
      if (e.code === 'KeyE') this.toggleSquadOrder();
      if (e.code === 'KeyR') this.cycleRecipe();
    });
    window.addEventListener('keyup', (e) => {
      this.keysDown.delete(e.code);
    });
  }

  public start(): void {
    this.lastTime = performance.now();
    const tick = (now: number) => {
      this.rafId = requestAnimationFrame(tick);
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
    this.rafId = requestAnimationFrame(tick);
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
  }

  public resetMatch(): void {
    for (const u of this.units) this.scene.remove(u.mesh);
    for (const c of this.crates) this.scene.remove(c.mesh);
    for (const t of this.tanks) this.scene.remove(t.mesh);
    for (const p of this.projectiles) this.scene.remove(p.mesh);
    for (const ex of this.explosions) this.scene.remove(ex.mesh);

    this.units = [];
    this.crates = [];
    this.tanks = [];
    this.projectiles = [];
    this.explosions = [];
    this.arena.reset();

    this.matchResult = 'PLAYING';
    this.blueOrder = 'GATHER';
    this.blueRecipe = 'UNIT';
    this.crateSpawnTimer = 0.8;
    this.superCrateTimer = 14.0;
    this.showBanner('Stack crates on your pad, then KICK to craft!');

    // Initial 2 Blue units & 2 Red units
    this.activeBlueUnit = this.spawnUnit('blue', new THREE.Vector3(-18, 0, 1.5), 'TROOPER');
    this.spawnUnit('blue', new THREE.Vector3(-19, 0, -1.5), 'TROOPER');
    this.spawnUnit('red', new THREE.Vector3(18, 0, 1.5), 'TROOPER');
    this.spawnUnit('red', new THREE.Vector3(19, 0, -1.5), 'TROOPER');

    // Initial crates in the arena
    for (let i = 0; i < 6; i++) {
      this.spawnCrate(
        i === 0 ? 'super' : 'standard',
        new THREE.Vector3((Math.random() - 0.5) * 20, 0.58, (Math.random() - 0.5) * 18),
        true
      );
    }
  }

  private showBanner(text: string, duration = 4.0): void {
    this.bannerText = text;
    this.bannerTimer = duration;
  }

  public setMoveInput(x: number, z: number): void {
    this.input.moveX = x;
    this.input.moveZ = z;
  }

  public setActionHold(held: boolean): void {
    if (held && !this.input.actionPressed) {
      this.triggerAction();
    }
    this.input.actionPressed = held;
  }

  public triggerAction(): void {
    if (this.matchResult !== 'PLAYING' || !this.activeBlueUnit || !this.activeBlueUnit.alive) return;
    const u = this.activeBlueUnit;

    if (u.ridingTank) {
      this.fireTank(u.ridingTank);
      return;
    }

    // Context-sensitive: if carrying crate and near pad -> place crate
    if (u.carryingCrate) {
      const ownPad = this.arena.bases.blue.padCenter;
      if (u.position.distanceTo(ownPad) < 3.4) {
        if (this.placeCarriedCrateOnPad(u, this.blueRecipe)) return;
      }
      // Drop crate in front
      this.dropCrate(u);
      return;
    }

    // If near a free crate -> pick up
    const nearCrate = this.findNearestFreeCrate(u.position, 2.5);
    if (nearCrate) {
      this.pickupCrate(u, nearCrate);
      return;
    }

    // If near empty friendly tank -> ride it
    const nearTank = this.findNearestFriendlyTank(u, 2.8);
    if (nearTank) {
      this.enterTank(u, nearTank);
      return;
    }

    // Otherwise fire weapon
    this.fireUnit(u);
  }

  public triggerKick(): void {
    if (this.matchResult !== 'PLAYING' || !this.activeBlueUnit || !this.activeBlueUnit.alive) return;
    const u = this.activeBlueUnit;
    if (u.ridingTank || u.kickCooldown > 0) return;

    u.kickCooldown = 0.45;
    this.sfx.playKick();

    // 1. Kick own stacking pad if close
    const ownPad = this.arena.bases.blue.padCenter;
    if (u.position.distanceTo(ownPad) < 3.6 && this.arena.getTotalPadCrates('blue') > 0) {
      this.kickPad('blue', u);
      return;
    }

    // 2. Sabotage / kick crates off enemy pad or melee enemy nearby
    const enemyPad = this.arena.bases.red.padCenter;
    if (u.position.distanceTo(enemyPad) < 3.6 && this.arena.getTotalPadCrates('red') > 0) {
      this.arena.clearPad('red');
      this.sfx.playExplosion();
      this.showBanner('Sabotaged Red Stacking Pad!', 2.5);
      return;
    }

    // 3. Melee bash nearby enemies
    for (const other of this.units) {
      if (other.alive && other.team !== u.team && other.position.distanceTo(u.position) < 2.6) {
        this.damageUnit(other, 30);
      }
    }
  }

  public triggerJump(): void {
    if (this.matchResult !== 'PLAYING' || !this.activeBlueUnit || !this.activeBlueUnit.alive) return;
    const u = this.activeBlueUnit;
    if (u.ridingTank) {
      this.exitTank(u);
      return;
    }
    if (u.onGround) {
      u.velocity.y = 8.2;
      u.onGround = false;
    }
  }

  public switchActiveUnit(): void {
    const aliveBlues = this.units.filter((u) => u.alive && u.team === 'blue');
    if (aliveBlues.length === 0) return;
    const idx = this.activeBlueUnit ? aliveBlues.findIndex((u) => u.id === this.activeBlueUnit!.id) : -1;
    this.activeBlueUnit = aliveBlues[(idx + 1) % aliveBlues.length];
    this.showBanner(`Switched to Trooper #${this.activeBlueUnit.id}`, 1.8);
  }

  public toggleSquadOrder(): void {
    this.blueOrder = this.blueOrder === 'GATHER' ? 'ATTACK' : 'GATHER';
    this.showBanner(
      this.blueOrder === 'GATHER' ? 'Squad Order: Gather & Stack Crates' : 'Squad Order: All-Out Attack!',
      2.2
    );
  }

  public cycleRecipe(): void {
    const order: RecipeType[] = ['UNIT', 'HEAVY_GUN', 'TANK'];
    const idx = order.indexOf(this.blueRecipe);
    this.blueRecipe = order[(idx + 1) % order.length];
  }

  private spawnUnit(team: Team, pos: THREE.Vector3, unitClass: UnitClass): UnitEntity {
    const { mesh, hpBarFill, activeRing, carryAnchor } = buildUnitMesh(team, unitClass);
    mesh.position.copy(pos);
    this.scene.add(mesh);

    const isSuper = unitClass === 'SUPER_TROOPER';
    const maxHp = isSuper ? 160 : 100;
    const unit: UnitEntity = {
      id: this.nextId++,
      team,
      unitClass,
      mesh,
      hpBarFill,
      activeRing,
      carryAnchor,
      position: pos.clone(),
      velocity: new THREE.Vector3(),
      yaw: team === 'blue' ? Math.PI / 2 : -Math.PI / 2,
      hp: maxHp,
      maxHp,
      speed: isSuper ? 9.6 : 7.8,
      weapon: 'PISTOL',
      weaponSuper: false,
      ammo: 999,
      fireCooldown: 0,
      kickCooldown: 0,
      onGround: true,
      carryingCrate: null,
      ridingTank: null,
      aiState: 'GATHER_CRATES',
      aiTimer: 0,
      alive: true,
    };
    this.units.push(unit);
    return unit;
  }

  private spawnCrate(kind: CrateKind, pos: THREE.Vector3, alreadyLanded = false): CrateEntity {
    const { mesh, parachute } = buildCrateEntityMesh(kind);
    const spawnPos = pos.clone();
    spawnPos.y = alreadyLanded ? 0.58 : 13 + Math.random() * 4;
    mesh.position.copy(spawnPos);
    parachute.visible = !alreadyLanded;
    this.scene.add(mesh);

    const crate: CrateEntity = {
      id: this.nextId++,
      kind,
      mesh,
      parachute,
      position: spawnPos,
      vy: alreadyLanded ? 0 : -4.5,
      landed: alreadyLanded,
      carriedBy: null,
      age: 0,
    };
    this.crates.push(crate);
    return crate;
  }

  private spawnTank(team: Team, pos: THREE.Vector3, isSuper: boolean): TankEntity {
    const { mesh, turret, hpBarFill } = buildTankMesh(team, isSuper);
    mesh.position.copy(pos);
    this.scene.add(mesh);

    const maxHp = isSuper ? 450 : 300;
    const tank: TankEntity = {
      id: this.nextId++,
      team,
      isSuper,
      mesh,
      turret,
      hpBarFill,
      position: pos.clone(),
      yaw: team === 'blue' ? Math.PI / 2 : -Math.PI / 2,
      hp: maxHp,
      maxHp,
      speed: isSuper ? 7.4 : 6.0,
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
    crate.mesh.scale.set(0.78, 0.78, 0.78);
    unit.carryAnchor.add(crate.mesh);
    if (unit === this.activeBlueUnit) this.sfx.playPickup();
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
    crate.position.copy(unit.position).addScaledVector(forward, 1.2);
    crate.position.y = 0.58;
    this.arena.clampAndResolveCollisions(crate.position, 0.7);
    crate.mesh.position.copy(crate.position);
    this.scene.add(crate.mesh);
  }

  public placeCarriedCrateOnPad(unit: UnitEntity, recipe: RecipeType): boolean {
    const crate = unit.carryingCrate;
    if (!crate) return false;
    const placed = this.arena.placeCrateOnPad(unit.team, crate.kind, recipe);
    if (!placed) return false;

    unit.carryAnchor.remove(crate.mesh);
    unit.carryingCrate = null;
    this.crates = this.crates.filter((c) => c.id !== crate.id);
    if (unit === this.activeBlueUnit) this.sfx.playStack();
    return true;
  }

  public kickPad(team: Team, kicker: UnitEntity): boolean {
    const evalRes = this.arena.evaluatePadRecipe(team);
    if (!evalRes.valid) {
      if (team === 'blue') {
        this.showBanner('Invalid stack! Need 1 (Blaster), 1x1x4 (Unit), 2x2x1 (Rocket), or 2x2x2 (Tank).', 3.0);
      }
      return false;
    }

    const base = this.arena.bases[team];
    const teamCount = this.units.filter((u) => u.alive && u.team === team).length;
    if (evalRes.outcome === 'UNIT' && teamCount >= MAX_UNITS_PER_TEAM) {
      if (team === 'blue') this.showBanner('Squad full (4/4)! Try Heavy Gun or Tank.', 2.5);
      return false;
    }

    this.arena.clearPad(team);
    this.sfx.playTransform(evalRes.isSuper);

    if (evalRes.outcome === 'LIGHT_WEAPON') {
      kicker.weapon = 'RAPID_BLASTER';
      kicker.weaponSuper = evalRes.isSuper;
      kicker.ammo = evalRes.isSuper ? 90 : 60;
      if (team === 'blue') this.showBanner(`Equipped ${evalRes.label}!`, 2.5);
    } else if (evalRes.outcome === 'HEAVY_GUN') {
      kicker.weapon = 'ROCKET_LAUNCHER';
      kicker.weaponSuper = evalRes.isSuper;
      kicker.ammo = evalRes.isSuper ? 18 : 12;
      if (team === 'blue') this.showBanner(`Equipped ${evalRes.label}!`, 2.5);
    } else if (evalRes.outcome === 'UNIT') {
      const spawnPos = base.padCenter.clone().add(new THREE.Vector3(team === 'blue' ? 2.4 : -2.4, 0, 0));
      this.spawnUnit(team, spawnPos, evalRes.isSuper ? 'SUPER_TROOPER' : 'TROOPER');
      if (team === 'blue') this.showBanner(`Reinforcement deployed: ${evalRes.label}!`, 2.8);
    } else if (evalRes.outcome === 'TANK') {
      const spawnPos = base.padCenter.clone().add(new THREE.Vector3(team === 'blue' ? 3.2 : -3.2, 0, 0));
      this.spawnTank(team, spawnPos, evalRes.isSuper);
      if (team === 'blue') this.showBanner(`${evalRes.label} ready! Press Action near it to drive!`, 3.2);
    }
    return true;
  }

  public enterTank(unit: UnitEntity, tank: TankEntity): boolean {
    if (!unit.alive || !tank.alive || tank.driver || unit.carryingCrate) return false;
    tank.driver = unit;
    unit.ridingTank = tank;
    unit.mesh.visible = false;
    if (unit === this.activeBlueUnit) {
      this.sfx.playPickup();
      this.showBanner('Driving Mini-Tank! Jump button to exit.', 2.5);
    }
    return true;
  }

  private exitTank(unit: UnitEntity): void {
    const tank = unit.ridingTank;
    if (!tank) return;
    tank.driver = null;
    unit.ridingTank = null;
    unit.position.copy(tank.position).add(new THREE.Vector3(0, 0, 2.2));
    this.arena.clampAndResolveCollisions(unit.position, 0.55);
    unit.mesh.position.copy(unit.position);
    unit.mesh.visible = true;
  }

  public fireUnit(unit: UnitEntity, targetPos?: THREE.Vector3): void {
    if (!unit.alive || unit.fireCooldown > 0) return;

    let dir = new THREE.Vector3(Math.sin(unit.yaw), 0, Math.cos(unit.yaw));
    if (targetPos) {
      dir = targetPos.clone().sub(unit.position);
      dir.y = 0;
      if (dir.lengthSq() > 0.01) dir.normalize();
    } else {
      // Soft auto-aim toward closest enemy within 13 units in front arc
      const enemy = this.findAutoAimTarget(unit, 13.5);
      if (enemy) {
        dir = enemy.clone().sub(unit.position);
        dir.y = 0;
        dir.normalize();
        unit.yaw = Math.atan2(dir.x, dir.z);
      }
    }

    const isRocket = unit.weapon === 'ROCKET_LAUNCHER';
    const isRapid = unit.weapon === 'RAPID_BLASTER';
    const superMul = unit.weaponSuper ? 1.45 : 1.0;

    unit.fireCooldown = isRocket ? 0.85 : isRapid ? 0.14 : 0.32;

    if (unit.weapon !== 'PISTOL') {
      unit.ammo -= 1;
      if (unit.ammo <= 0) {
        unit.weapon = 'PISTOL';
        unit.weaponSuper = false;
        unit.ammo = 999;
      }
    }

    const speed = isRocket ? 24 : isRapid ? 32 : 26;
    const damage = Math.round((isRocket ? 52 : isRapid ? 16 : 14) * superMul);
    const splash = isRocket ? (unit.weaponSuper ? 4.2 : 3.2) : 0;

    this.spawnProjectile(
      unit.team,
      unit.position.clone().add(new THREE.Vector3(0, 1.05, 0)).addScaledVector(dir, 0.9),
      dir.multiplyScalar(speed),
      damage,
      splash,
      isRocket
    );

    if (isRocket) this.sfx.playRocket();
    else if (unit === this.activeBlueUnit) this.sfx.playShoot(unit.weaponSuper);
  }

  private fireTank(tank: TankEntity): void {
    if (!tank.alive || tank.fireCooldown > 0) return;
    tank.fireCooldown = tank.isSuper ? 0.55 : 0.78;

    const dir = new THREE.Vector3(Math.sin(tank.yaw), 0, Math.cos(tank.yaw));
    this.spawnProjectile(
      tank.team,
      tank.position.clone().add(new THREE.Vector3(0, 1.3, 0)).addScaledVector(dir, 2.2),
      dir.multiplyScalar(27),
      tank.isSuper ? 68 : 48,
      tank.isSuper ? 4.4 : 3.4,
      true
    );
    this.sfx.playRocket();
  }

  private spawnProjectile(
    team: Team,
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    damage: number,
    splashRadius: number,
    isRocket: boolean
  ): void {
    const color = isRocket ? 0xfacc15 : team === 'blue' ? 0x38bdf8 : 0xfb7185;
    const mesh = new THREE.Mesh(
      isRocket ? new THREE.SphereGeometry(0.28, 8, 8) : new THREE.SphereGeometry(0.16, 6, 6),
      new THREE.MeshBasicMaterial({ color })
    );
    mesh.position.copy(pos);
    this.scene.add(mesh);

    this.projectiles.push({
      mesh,
      team,
      position: pos,
      velocity: vel,
      damage,
      splashRadius,
      ttl: 1.8,
      isRocket,
    });
  }

  private findAutoAimTarget(unit: UnitEntity, maxDist: number): THREE.Vector3 | null {
    const enemyTeam: Team = unit.team === 'blue' ? 'red' : 'blue';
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
    if (!bestPos && !enemyBase.destroyed) {
      const db = unit.position.distanceTo(enemyBase.corePos);
      if (db < maxDist + 2) bestPos = enemyBase.corePos;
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
    const dir = target.clone().sub(unit.position);
    dir.y = 0;
    const len = dir.length();
    if (len < 0.05) return;
    dir.divideScalar(len);
    const spd = unit.speed * speedScale * (unit.carryingCrate ? 0.85 : 1.0);
    unit.position.x += dir.x * spd * dt;
    unit.position.z += dir.z * spd * dt;
    unit.yaw = Math.atan2(dir.x, dir.z);
    this.arena.clampAndResolveCollisions(unit.position, 0.55);
  };

  private update(dt: number): void {
    if (this.bannerTimer > 0) this.bannerTimer -= dt;

    // Spin Base crystals
    this.arena.bases.blue.coreCrystal.rotation.y += dt * 1.4;
    this.arena.bases.red.coreCrystal.rotation.y -= dt * 1.4;

    if (this.matchResult === 'PLAYING') {
      this.updateCrateSpawning(dt);
      this.updatePlayerUnit(dt);
      this.updateAIUnits(dt);
      this.updateUnitsPhysics(dt);
      this.updateCrates(dt);
      this.updateProjectiles(dt);
      this.checkWinLoss();
    }

    this.updateExplosions(dt);
    this.updateCamera(dt);
    this.emitHudSnapshot();
  }

  private updateCrateSpawning(dt: number): void {
    const freeCount = this.crates.filter((c) => !c.carriedBy).length;
    this.crateSpawnTimer -= dt;
    if (this.crateSpawnTimer <= 0 && freeCount < 10) {
      this.crateSpawnTimer = 3.2;
      const x = (Math.random() - 0.5) * (ARENA_HALF_W * 1.4);
      const z = (Math.random() - 0.5) * (ARENA_HALF_D * 1.4);
      this.spawnCrate('standard', new THREE.Vector3(x, 14, z), false);
    }

    this.superCrateTimer -= dt;
    if (this.superCrateTimer <= 0 && freeCount < 12) {
      this.superCrateTimer = 16.0;
      const x = (Math.random() - 0.5) * 5;
      const z = (Math.random() - 0.5) * 5;
      this.spawnCrate('super', new THREE.Vector3(x, 16, z), false);
      this.showBanner('Blue Super Crate dropping in the center!', 3.0);
    }
  }

  private updatePlayerUnit(dt: number): void {
    if (!this.activeBlueUnit || !this.activeBlueUnit.alive) {
      const next = this.units.find((u) => u.alive && u.team === 'blue');
      this.activeBlueUnit = next || null;
    }
    const u = this.activeBlueUnit;
    if (!u) return;

    // Combine virtual joystick + keyboard
    let mx = this.input.moveX;
    let mz = this.input.moveZ;
    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) mx -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) mx += 1;
    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) mz -= 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) mz += 1;

    const len = Math.hypot(mx, mz);
    if (len > 0.08) {
      const nx = mx / Math.max(1, len);
      const nz = mz / Math.max(1, len);

      if (u.ridingTank) {
        const t = u.ridingTank;
        t.position.x += nx * t.speed * dt;
        t.position.z += nz * t.speed * dt;
        t.yaw = Math.atan2(nx, nz);
        this.arena.clampAndResolveCollisions(t.position, 1.35);
        t.mesh.position.copy(t.position);
        t.mesh.rotation.y = t.yaw;
        u.position.copy(t.position);
      } else {
        const spd = u.speed * (u.carryingCrate ? 0.85 : 1.0);
        u.position.x += nx * spd * dt;
        u.position.z += nz * spd * dt;
        u.yaw = Math.atan2(nx, nz);
        this.arena.clampAndResolveCollisions(u.position, 0.55);
      }
    }

    if (this.input.actionPressed && !u.carryingCrate) {
      if (u.ridingTank) this.fireTank(u.ridingTank);
      else this.fireUnit(u);
    }
  }

  private updateAIUnits(dt: number): void {
    for (const u of this.units) {
      if (!u.alive) continue;
      if (this.activeBlueUnit && u.id === this.activeBlueUnit.id) continue;
      this.ai.updateUnit(u, dt, this);
    }
  }

  private updateUnitsPhysics(dt: number): void {
    for (const u of this.units) {
      if (!u.alive) continue;
      if (u.fireCooldown > 0) u.fireCooldown -= dt;
      if (u.kickCooldown > 0) u.kickCooldown -= dt;

      if (!u.onGround) {
        u.velocity.y -= 22 * dt;
        u.position.y += u.velocity.y * dt;
        if (u.position.y <= 0) {
          u.position.y = 0;
          u.velocity.y = 0;
          u.onGround = true;
        }
      }

      u.mesh.position.copy(u.position);
      u.mesh.rotation.y = u.yaw;
      u.activeRing.visible = this.activeBlueUnit?.id === u.id;
      const ratio = Math.max(0.01, u.hp / u.maxHp);
      u.hpBarFill.scale.x = ratio;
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
      if (c.position.y <= 0.58) {
        c.position.y = 0.58;
        c.vy = 0;
        c.landed = true;
        c.parachute.visible = false;
      }
      c.mesh.position.copy(c.position);
    }
  }

  private updateProjectiles(dt: number): void {
    const aliveProj: ProjectileEntity[] = [];
    for (const p of this.projectiles) {
      p.ttl -= dt;
      if (p.ttl <= 0) {
        this.scene.remove(p.mesh);
        continue;
      }
      p.position.addScaledVector(p.velocity, dt);
      p.mesh.position.copy(p.position);

      let hit = false;
      // Check obstacle hit
      if (
        Math.abs(p.position.x) > ARENA_HALF_W ||
        Math.abs(p.position.z) > ARENA_HALF_D
      ) {
        hit = true;
      }
      if (!hit) {
        for (const obs of this.arena.obstacles) {
          if (
            Math.abs(p.position.x - obs.x) < obs.halfW &&
            Math.abs(p.position.z - obs.z) < obs.halfD &&
            p.position.y < obs.height
          ) {
            hit = true;
            break;
          }
        }
      }

      const enemyTeam: Team = p.team === 'blue' ? 'red' : 'blue';

      // Check enemy Base Core hit
      const enemyBase = this.arena.bases[enemyTeam];
      if (!hit && !enemyBase.destroyed && p.position.distanceTo(enemyBase.corePos) < 2.6) {
        hit = true;
        if (!p.isRocket) this.damageBase(enemyTeam, p.damage);
      }

      // Check enemy Tanks
      if (!hit) {
        for (const t of this.tanks) {
          if (t.alive && t.team === enemyTeam && p.position.distanceTo(t.position) < 1.8) {
            hit = true;
            if (!p.isRocket) this.damageTank(t, p.damage);
            break;
          }
        }
      }

      // Check enemy Units
      if (!hit) {
        for (const u of this.units) {
          if (u.alive && !u.ridingTank && u.team === enemyTeam && p.position.distanceTo(u.position) < 1.1) {
            hit = true;
            if (!p.isRocket) this.damageUnit(u, p.damage);
            break;
          }
        }
      }

      if (hit) {
        if (p.isRocket) {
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
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.75 })
    );
    mesh.position.copy(center);
    this.scene.add(mesh);
    this.explosions.push({ mesh, age: 0, maxAge: 0.35, maxScale: radius });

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
    if (!base.destroyed && base.corePos.distanceTo(center) <= radius + 1.8) {
      this.damageBase(targetTeam, damage);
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
      const s = 0.5 + ex.maxScale * p;
      ex.mesh.scale.set(s, s, s);
      (ex.mesh.material as THREE.MeshBasicMaterial).opacity = 0.75 * (1 - p);
      kept.push(ex);
    }
    this.explosions = kept;
  }

  private damageUnit(u: UnitEntity, amount: number): void {
    u.hp -= amount;
    this.sfx.playHit();
    if (u.hp <= 0) {
      u.hp = 0;
      u.alive = false;
      if (u.carryingCrate) this.dropCrate(u);
      this.scene.remove(u.mesh);
      if (this.activeBlueUnit?.id === u.id) {
        this.activeBlueUnit = this.units.find((x) => x.alive && x.team === 'blue') || null;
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
      b.coreCrystal.visible = false;
      b.coreMesh.scale.set(1, 0.35, 1);
      this.sfx.playExplosion();
      this.showBanner(`${team === 'red' ? 'Red' : 'Blue'} Base Core Destroyed! Eliminate remaining units!`, 4.0);
    }
  }

  private checkWinLoss(): void {
    const blueAlive = this.units.some((u) => u.alive && u.team === 'blue');
    const redAlive = this.units.some((u) => u.alive && u.team === 'red');

    if (this.arena.bases.red.destroyed && !redAlive) {
      this.matchResult = 'VICTORY';
      this.sfx.playVictory();
    } else if (this.arena.bases.blue.destroyed && !blueAlive) {
      this.matchResult = 'DEFEAT';
      this.sfx.playDefeat();
    }
  }

  private updateCamera(dt: number): void {
    const focus = this.activeBlueUnit ? this.activeBlueUnit.position : new THREE.Vector3(0, 0, 0);
    const desired = new THREE.Vector3(focus.x * 0.78, 17.5, focus.z * 0.55 + 16.5);
    this.camera.position.lerp(desired, Math.min(1, dt * 6));
    this.camera.lookAt(focus.x * 0.85, 0.5, focus.z * 0.7);
  }

  private emitHudSnapshot(): void {
    const u = this.activeBlueUnit;
    const nearCrate = u ? Boolean(this.findNearestFreeCrate(u.position, 2.5)) : false;
    const nearOwnPad = u ? u.position.distanceTo(this.arena.bases.blue.padCenter) < 3.6 : false;
    const nearTank = u ? Boolean(this.findNearestFriendlyTank(u, 2.8)) : false;
    const padEval = this.arena.evaluatePadRecipe('blue');

    this.onHudUpdate({
      blueBaseHp: this.arena.bases.blue.hp,
      blueBaseMaxHp: this.arena.bases.blue.maxHp,
      redBaseHp: this.arena.bases.red.hp,
      redBaseMaxHp: this.arena.bases.red.maxHp,
      blueUnits: this.units.filter((x) => x.alive && x.team === 'blue').length,
      redUnits: this.units.filter((x) => x.alive && x.team === 'red').length,
      maxUnits: MAX_UNITS_PER_TEAM,
      activeUnitHp: u ? u.hp : 0,
      activeUnitMaxHp: u ? u.maxHp : 100,
      activeUnitWeapon: u ? (u.ridingTank ? 'MINI-TANK' : u.weapon.replace('_', ' ')) : 'NONE',
      activeUnitAmmo: u ? u.ammo : 0,
      isCarryingCrate: Boolean(u?.carryingCrate),
      isRidingTank: Boolean(u?.ridingTank),
      nearCrate,
      nearOwnPad,
      nearTank,
      padStatusText: padEval.label,
      squadOrder: this.blueOrder,
      selectedRecipe: this.blueRecipe,
      fps: this.currentFps,
      matchResult: this.matchResult,
      bannerText: this.bannerTimer > 0 ? this.bannerText : '',
    });
  }
}
