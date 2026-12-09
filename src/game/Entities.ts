import * as THREE from 'three';
import { createCrateVisual } from './Arena';
import {
  AIState,
  CrateKind,
  HERO_SPECS,
  HeroId,
  TEAM_PALETTES,
  Team,
  TeamPaletteId,
  UnitClass,
  WeaponType,
} from './types';

export interface CrateEntity {
  id: number;
  kind: CrateKind;
  mesh: THREE.Group;
  parachute: THREE.Group;
  position: THREE.Vector3;
  vy: number;
  landed: boolean;
  carriedBy: UnitEntity | null;
}

export interface PickupEntity {
  id: number;
  kind: 'HEART' | 'AMMO' | 'CAN';
  mesh: THREE.Group;
  position: THREE.Vector3;
  age: number;
}

export interface BikeObjective {
  mesh: THREE.Group;
  position: THREE.Vector3;
  hp: number;
  maxHp: number;
  hpBarFill: THREE.Mesh;
  destroyed: boolean;
}

export interface UnitEntity {
  id: number;
  team: Team;
  paletteId: TeamPaletteId;
  heroId: HeroId;
  unitClass: UnitClass;
  mesh: THREE.Group;
  hpBarFill: THREE.Mesh;
  activeRing: THREE.Mesh;
  carryAnchor: THREE.Group;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  yaw: number;
  hp: number;
  maxHp: number;
  speed: number;
  jumpPower: number;
  weapon: WeaponType;
  weaponSuper: boolean;
  ammo: number;
  fireCooldown: number;
  kickCooldown: number;
  skillCooldown: number;
  skillBuffTimer: number;
  onGround: boolean;
  carryingCrate: CrateEntity | null;
  carryingCan: boolean;
  ridingTank: TankEntity | null;
  aiState: AIState;
  alive: boolean;
}

export interface TankEntity {
  id: number;
  team: Team;
  paletteId: TeamPaletteId;
  isSuper: boolean;
  mesh: THREE.Group;
  turret: THREE.Group;
  hpBarFill: THREE.Mesh;
  position: THREE.Vector3;
  yaw: number;
  hp: number;
  maxHp: number;
  speed: number;
  fireCooldown: number;
  driver: UnitEntity | null;
  alive: boolean;
}

export interface ProjectileEntity {
  mesh: THREE.Mesh;
  team: Team;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  gravity: number;
  damage: number;
  splashRadius: number;
  ttl: number;
  isExplosive: boolean;
}

export interface ExplosionEffect {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
  maxScale: number;
}

export function buildUnitMesh(
  paletteId: TeamPaletteId,
  unitClass: UnitClass,
  heroId: HeroId
): {
  mesh: THREE.Group;
  hpBarFill: THREE.Mesh;
  activeRing: THREE.Mesh;
  carryAnchor: THREE.Group;
} {
  const group = new THREE.Group();
  const pal = TEAM_PALETTES[paletteId];
  const hero = HERO_SPECS[heroId];
  const isSuper = unitClass === 'SUPER_TROOPER';

  // Active selection ring
  const activeRing = new THREE.Mesh(
    new THREE.RingGeometry(0.82, 1.08, 24),
    new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide })
  );
  activeRing.rotation.x = -Math.PI / 2;
  activeRing.position.y = 0.04;
  activeRing.visible = false;
  group.add(activeRing);

  // Cute round black boots
  const bootMat = new THREE.MeshLambertMaterial({ color: 0x111827 });
  const leftBoot = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.52), bootMat);
  leftBoot.position.set(-0.28, 0.14, 0.06);
  leftBoot.castShadow = true;
  const rightBoot = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.52), bootMat);
  rightBoot.position.set(0.28, 0.14, 0.06);
  rightBoot.castShadow = true;
  group.add(leftBoot, rightBoot);

  // Chubby bean/pill cartoon body
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.58, 14, 12),
    new THREE.MeshLambertMaterial({ color: pal.primaryHex })
  );
  body.scale.set(1, 1.25, 0.95);
  body.position.y = 0.95;
  body.castShadow = true;
  group.add(body);

  // White cartoon gloves/hands
  const handMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
  const leftHand = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), handMat);
  leftHand.position.set(-0.62, 0.96, 0.15);
  const rightHand = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), handMat);
  rightHand.position.set(0.62, 0.96, 0.25);
  group.add(leftHand, rightHand);

  // Big cartoon eyes (white sclera + black pupils) like classic PS1 buddies!
  const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  for (const sx of [-0.17, 0.17]) {
    const ew = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), eyeWhiteMat);
    ew.scale.set(1, 1.25, 0.6);
    ew.position.set(sx, 1.25, 0.48);
    const pup = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 6), pupilMat);
    pup.position.set(sx, 1.25, 0.56);
    group.add(ew, pup);
  }

  // Helmet / Headgear colored by Hero class or Super crown
  const helmetColor = isSuper ? 0xfacc15 : pal.darkHex;
  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.57, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    new THREE.MeshLambertMaterial({ color: helmetColor })
  );
  helmet.position.y = 1.28;
  helmet.castShadow = true;
  group.add(helmet);

  // Hero class badge/crest on top of helmet
  const crest = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.18, 0.48),
    new THREE.MeshLambertMaterial({ color: hero.hatColor })
  );
  crest.position.set(0, 1.84, 0.05);
  group.add(crest);

  // Weapon model in right hand
  const gun = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.22, 0.78),
    new THREE.MeshLambertMaterial({ color: 0x334155 })
  );
  gun.position.set(0.58, 0.98, 0.45);
  gun.castShadow = true;
  group.add(gun);

  // Floating HP bar
  const hpBg = new THREE.Mesh(
    new THREE.PlaneGeometry(1.18, 0.15),
    new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide })
  );
  hpBg.position.y = 2.38;
  group.add(hpBg);

  const hpBarFill = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 0.1),
    new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide })
  );
  hpBarFill.position.set(0, 2.38, 0.01);
  group.add(hpBarFill);

  const carryAnchor = new THREE.Group();
  carryAnchor.position.set(0, 2.25, 0.15);
  group.add(carryAnchor);

  return { mesh: group, hpBarFill, activeRing, carryAnchor };
}

export function buildCrateEntityMesh(kind: CrateKind): { mesh: THREE.Group; parachute: THREE.Group } {
  const mesh = createCrateVisual(kind, 1.15);

  const parachute = new THREE.Group();
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(1.15, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
    new THREE.MeshLambertMaterial({
      color: kind === 'super' ? 0x38bdf8 : 0xffffff,
      side: THREE.DoubleSide,
    })
  );
  canopy.position.y = 2.1;
  parachute.add(canopy);

  const cordMat = new THREE.LineBasicMaterial({ color: 0xf8fafc });
  for (const [cx, cz] of [
    [-0.7, -0.7],
    [0.7, -0.7],
    [-0.7, 0.7],
    [0.7, 0.7],
  ]) {
    const pts = [new THREE.Vector3(0, 0.55, 0), new THREE.Vector3(cx, 2.1, cz)];
    parachute.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), cordMat));
  }
  mesh.add(parachute);

  return { mesh, parachute };
}

export function buildPickupMesh(kind: 'HEART' | 'AMMO' | 'CAN'): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'HEART') {
    const mat = new THREE.MeshLambertMaterial({ color: 0xef4444, emissive: 0x7f1d1d });
    const s1 = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), mat);
    s1.position.set(-0.18, 0.65, 0);
    const s2 = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), mat);
    s2.position.set(0.18, 0.65, 0);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.62, 10), mat);
    cone.rotation.x = Math.PI;
    cone.position.set(0, 0.36, 0);
    g.add(s1, s2, cone);
  } else if (kind === 'AMMO') {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.5, 0.45),
      new THREE.MeshLambertMaterial({ color: 0xf59e0b })
    );
    box.position.y = 0.45;
    g.add(box);
  } else {
    // Golden Rubbish Can for Mission 3!
    const can = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.36, 0.9, 10),
      new THREE.MeshLambertMaterial({ color: 0xfacc15 })
    );
    can.position.y = 0.5;
    can.castShadow = true;
    g.add(can);
  }
  return g;
}

export function buildBikeObjectiveMesh(paletteId: TeamPaletteId): {
  mesh: THREE.Group;
  hpBarFill: THREE.Mesh;
} {
  const pal = TEAM_PALETTES[paletteId];
  const g = new THREE.Group();

  const wheelMat = new THREE.MeshLambertMaterial({ color: 0x111827 });
  for (const wz of [-0.9, 0.9]) {
    const w = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.16, 8, 16), wheelMat);
    w.rotation.y = Math.PI / 2;
    w.position.set(0, 0.55, wz);
    g.add(w);
  }
  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.55, 1.9),
    new THREE.MeshLambertMaterial({ color: pal.primaryHex })
  );
  frame.position.y = 0.85;
  frame.castShadow = true;
  g.add(frame);

  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 1.1, 8),
    new THREE.MeshLambertMaterial({ color: 0xe2e8f0 })
  );
  handle.rotation.z = Math.PI / 2;
  handle.position.set(0, 1.38, 0.65);
  g.add(handle);

  const hpBg = new THREE.Mesh(
    new THREE.PlaneGeometry(1.8, 0.18),
    new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide })
  );
  hpBg.position.y = 2.1;
  g.add(hpBg);

  const hpBarFill = new THREE.Mesh(
    new THREE.PlaneGeometry(1.72, 0.12),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
  );
  hpBarFill.position.set(0, 2.1, 0.01);
  g.add(hpBarFill);

  return { mesh: g, hpBarFill };
}

export function buildTankMesh(paletteId: TeamPaletteId, isSuper: boolean): {
  mesh: THREE.Group;
  turret: THREE.Group;
  hpBarFill: THREE.Mesh;
} {
  const group = new THREE.Group();
  const pal = TEAM_PALETTES[paletteId];
  const hullColor = isSuper ? 0x65a30d : pal.primaryHex;
  const trimColor = isSuper ? 0xfacc15 : pal.darkHex;

  const treadMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
  const leftTread = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.68, 2.8), treadMat);
  leftTread.position.set(-1.05, 0.35, 0);
  leftTread.castShadow = true;
  const rightTread = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.68, 2.8), treadMat);
  rightTread.position.set(1.05, 0.35, 0);
  rightTread.castShadow = true;
  group.add(leftTread, rightTread);

  const hull = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 0.82, 2.4),
    new THREE.MeshLambertMaterial({ color: hullColor })
  );
  hull.position.y = 0.7;
  hull.castShadow = true;
  group.add(hull);

  const turret = new THREE.Group();
  turret.position.set(0, 1.3, 0);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.75, 12, 10),
    new THREE.MeshLambertMaterial({ color: trimColor })
  );
  dome.scale.set(1, 0.75, 1);
  dome.castShadow = true;
  turret.add(dome);

  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.22, 1.9, 10),
    new THREE.MeshLambertMaterial({ color: 0x334155 })
  );
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.05, 1.3);
  turret.add(barrel);

  group.add(turret);

  const hpBg = new THREE.Mesh(
    new THREE.PlaneGeometry(2.0, 0.18),
    new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide })
  );
  hpBg.position.y = 2.35;
  group.add(hpBg);

  const hpBarFill = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 0.12),
    new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide })
  );
  hpBarFill.position.set(0, 2.35, 0.01);
  group.add(hpBarFill);

  return { mesh: group, turret, hpBarFill };
}
