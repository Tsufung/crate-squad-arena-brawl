import * as THREE from 'three';
import { createCrateVisual } from './Arena';
import { AIState, CrateKind, Team, UnitClass, WeaponType } from './types';

export interface CrateEntity {
  id: number;
  kind: CrateKind;
  mesh: THREE.Group;
  parachute: THREE.Group;
  position: THREE.Vector3;
  vy: number;
  landed: boolean;
  carriedBy: UnitEntity | null;
  age: number;
}

export interface UnitEntity {
  id: number;
  team: Team;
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
  weapon: WeaponType;
  weaponSuper: boolean;
  ammo: number;
  fireCooldown: number;
  kickCooldown: number;
  onGround: boolean;
  carryingCrate: CrateEntity | null;
  ridingTank: TankEntity | null;
  aiState: AIState;
  aiTimer: number;
  alive: boolean;
}

export interface TankEntity {
  id: number;
  team: Team;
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
  damage: number;
  splashRadius: number;
  ttl: number;
  isRocket: boolean;
}

export interface ExplosionEffect {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
  maxScale: number;
}

export function buildUnitMesh(team: Team, unitClass: UnitClass): {
  mesh: THREE.Group;
  hpBarFill: THREE.Mesh;
  activeRing: THREE.Mesh;
  carryAnchor: THREE.Group;
} {
  const group = new THREE.Group();
  const isSuper = unitClass === 'SUPER_TROOPER';
  const mainColor = team === 'blue' ? 0x3b82f6 : 0xef4444;
  const darkColor = team === 'blue' ? 0x1d4ed8 : 0x991b1b;

  // Active selection ring
  const activeRing = new THREE.Mesh(
    new THREE.RingGeometry(0.85, 1.12, 24),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
  );
  activeRing.rotation.x = -Math.PI / 2;
  activeRing.position.y = 0.04;
  activeRing.visible = false;
  group.add(activeRing);

  // Feet
  const footMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
  const leftFoot = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.25, 0.45), footMat);
  leftFoot.position.set(-0.26, 0.125, 0.05);
  leftFoot.castShadow = true;
  group.add(leftFoot);

  const rightFoot = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.25, 0.45), footMat);
  rightFoot.position.set(0.26, 0.125, 0.05);
  rightFoot.castShadow = true;
  group.add(rightFoot);

  // Chibi Capsule Torso
  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.46, 0.5, 6, 12),
    new THREE.MeshStandardMaterial({ color: mainColor, roughness: 0.45 })
  );
  body.position.y = 0.92;
  body.castShadow = true;
  group.add(body);

  // Helmet + Visor
  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.52, 14, 12),
    new THREE.MeshStandardMaterial({ color: isSuper ? 0xfacc15 : darkColor, roughness: 0.35 })
  );
  helmet.position.y = 1.68;
  helmet.scale.set(1.04, 0.9, 1.04);
  helmet.castShadow = true;
  group.add(helmet);

  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.66, 0.24, 0.25),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x38bdf8, emissiveIntensity: 0.35 })
  );
  visor.position.set(0, 1.63, 0.38);
  group.add(visor);

  // Blaster barrel
  const gun = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.2, 0.72),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.4, roughness: 0.35 })
  );
  gun.position.set(0.46, 0.98, 0.38);
  gun.castShadow = true;
  group.add(gun);

  // Floating HP bar
  const hpBg = new THREE.Mesh(
    new THREE.PlaneGeometry(1.2, 0.14),
    new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide })
  );
  hpBg.position.y = 2.48;
  group.add(hpBg);

  const hpBarFill = new THREE.Mesh(
    new THREE.PlaneGeometry(1.12, 0.09),
    new THREE.MeshBasicMaterial({ color: team === 'blue' ? 0x22c55e : 0xf97316, side: THREE.DoubleSide })
  );
  hpBarFill.position.set(0, 2.48, 0.01);
  group.add(hpBarFill);

  const carryAnchor = new THREE.Group();
  carryAnchor.position.set(0, 2.35, 0.25);
  group.add(carryAnchor);

  return { mesh: group, hpBarFill, activeRing, carryAnchor };
}

export function buildCrateEntityMesh(kind: CrateKind): { mesh: THREE.Group; parachute: THREE.Group } {
  const mesh = createCrateVisual(kind, 1.15);

  const parachute = new THREE.Group();
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(1.1, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
    new THREE.MeshStandardMaterial({
      color: kind === 'super' ? 0x38bdf8 : 0xf8fafc,
      side: THREE.DoubleSide,
      roughness: 0.7,
    })
  );
  canopy.position.y = 2.1;
  parachute.add(canopy);

  const cordMat = new THREE.LineBasicMaterial({ color: 0xcbd5e1 });
  const cordOffsets = [
    [-0.7, -0.7],
    [0.7, -0.7],
    [-0.7, 0.7],
    [0.7, 0.7],
  ];
  for (const [cx, cz] of cordOffsets) {
    const pts = [new THREE.Vector3(0, 0.55, 0), new THREE.Vector3(cx, 2.1, cz)];
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), cordMat);
    parachute.add(line);
  }
  mesh.add(parachute);

  return { mesh, parachute };
}

export function buildTankMesh(team: Team, isSuper: boolean): {
  mesh: THREE.Group;
  turret: THREE.Group;
  hpBarFill: THREE.Mesh;
} {
  const group = new THREE.Group();
  const hullColor = team === 'blue' ? 0x1d4ed8 : 0xb91c1c;
  const trimColor = isSuper ? 0xfacc15 : 0x64748b;

  // Treads
  const treadMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 });
  const leftTread = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.65, 2.8), treadMat);
  leftTread.position.set(-1.05, 0.35, 0);
  leftTread.castShadow = true;
  group.add(leftTread);

  const rightTread = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.65, 2.8), treadMat);
  rightTread.position.set(1.05, 0.35, 0);
  rightTread.castShadow = true;
  group.add(rightTread);

  // Armored hull
  const hull = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 0.8, 2.4),
    new THREE.MeshStandardMaterial({ color: hullColor, roughness: 0.45, metalness: 0.25 })
  );
  hull.position.y = 0.68;
  hull.castShadow = true;
  hull.receiveShadow = true;
  group.add(hull);

  // Rotating turret + cannon
  const turret = new THREE.Group();
  turret.position.set(0, 1.25, 0);

  const dome = new THREE.Mesh(
    new THREE.BoxGeometry(1.2, 0.65, 1.25),
    new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.35, metalness: 0.35 })
  );
  dome.castShadow = true;
  turret.add(dome);

  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.2, 1.9, 10),
    new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.3 })
  );
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.05, 1.35);
  barrel.castShadow = true;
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
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
  );
  hpBarFill.position.set(0, 2.35, 0.01);
  group.add(hpBarFill);

  return { mesh: group, turret, hpBarFill };
}
