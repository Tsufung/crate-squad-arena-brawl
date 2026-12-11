import * as THREE from 'three';
import { SkinDef, SKIN_CATALOG } from '../progression/ProgressionStore';
import { buildAllWeaponModels } from '../weapons/WeaponCatalog';
import { createCrateVisual } from './Arena';
import { createShadowBlobTexture } from './Textures';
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

const sharedShadowTex = createShadowBlobTexture();

export interface CrateEntity {
  id: number;
  kind: CrateKind;
  mesh: THREE.Group;
  parachute: THREE.Group;
  position: THREE.Vector3;
  vy: number;
  landed: boolean;
  landBounce: number;
  carriedBy: UnitEntity | null;
}

export interface GiftBoxEntity {
  id: number;
  mesh: THREE.Group;
  hpBarFill: THREE.Mesh;
  position: THREE.Vector3;
  hp: number;
  maxHp: number;
  hitBounce: number;
}

export interface PickupEntity {
  id: number;
  kind: 'HEART' | 'AMMO' | 'CAN' | 'COIN' | 'STAR';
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

export interface UnitAnimRig {
  visualRoot: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  eyesGroup: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  weaponGroup: THREE.Group;
  weaponModels: Record<WeaponType, THREE.Group>;
  muzzleFlash: THREE.Mesh;
  groundShadow: THREE.Mesh;
  bodyMat: THREE.MeshStandardMaterial;
}

export interface UnitEntity {
  id: number;
  team: Team;
  paletteId: TeamPaletteId;
  heroId: HeroId;
  unitClass: UnitClass;
  mesh: THREE.Group;
  rig: UnitAnimRig;
  hpBarFill: THREE.Mesh;
  shieldBarFill: THREE.Mesh;
  activeRing: THREE.Mesh;
  carryAnchor: THREE.Group;
  position: THREE.Vector3;
  prevPosition: THREE.Vector3;
  velocity: THREE.Vector3;
  yaw: number;
  visualYaw: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  outOfCombatTimer: number;
  powerStars: number;
  dmgMultiplier: number;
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
  wasOnGround: boolean;
  walkPhase: number;
  moveBlend: number;
  carryBlend: number;
  recoilTimer: number;
  kickAnimTimer: number;
  hitFlashTimer: number;
  waterSplashTimer: number;
  squashScale: THREE.Vector3;
  blinkTimer: number;
  dustTimer: number;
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
  hullGroup: THREE.Group;
  turret: THREE.Group;
  barrelGroup: THREE.Group;
  hpBarFill: THREE.Mesh;
  position: THREE.Vector3;
  yaw: number;
  visualYaw: number;
  turretYaw: number;
  recoilTimer: number;
  hp: number;
  maxHp: number;
  speed: number;
  fireCooldown: number;
  driver: UnitEntity | null;
  alive: boolean;
}

export interface ProjectileEntity {
  mesh: THREE.Group;
  team: Team;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  gravity: number;
  damage: number;
  splashRadius: number;
  ttl: number;
  isExplosive: boolean;
  trailType: 'NONE' | 'SPARK' | 'SMOKE_FIRE' | 'FLAME';
}

export interface ExplosionEffect {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
  maxScale: number;
}

export interface ParticlePiece {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  gravity: number;
  age: number;
  maxAge: number;
  spin: number;
}

export function buildShadowDisc(radius: number): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({
      map: sharedShadowTex,
      transparent: true,
      depthWrite: false,
    })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.03;
  return m;
}

/**
 * Enhanced Chibi Hero Mesh with Skin Ornaments (Crown / Dragon Horns / Halo) & Armor Shoulder Pads!
 */
export function buildUnitMesh(
  paletteId: TeamPaletteId,
  unitClass: UnitClass,
  heroId: HeroId,
  skin?: SkinDef,
  armorLevel = 1
): {
  mesh: THREE.Group;
  rig: UnitAnimRig;
  hpBarFill: THREE.Mesh;
  shieldBarFill: THREE.Mesh;
  activeRing: THREE.Mesh;
  carryAnchor: THREE.Group;
} {
  const root = new THREE.Group();
  const pal = TEAM_PALETTES[paletteId];
  const hero = HERO_SPECS[heroId];
  const activeSkin = skin || SKIN_CATALOG[0];
  const isSuper = unitClass === 'SUPER_TROOPER';

  const groundShadow = buildShadowDisc(0.82);
  root.add(groundShadow);

  // Thetan-Arena style glowing foot aura + forward aim chevron!
  const activeRing = new THREE.Mesh(
    new THREE.RingGeometry(0.88, 1.15, 32),
    new THREE.MeshBasicMaterial({ color: activeSkin.auraHex, side: THREE.DoubleSide })
  );
  activeRing.rotation.x = -Math.PI / 2;
  activeRing.position.y = 0.045;
  const pointerTri = new THREE.Mesh(
    new THREE.CircleGeometry(0.28, 3),
    new THREE.MeshBasicMaterial({ color: activeSkin.auraHex, side: THREE.DoubleSide })
  );
  pointerTri.rotation.z = -Math.PI / 2;
  pointerTri.position.set(0, 1.32, 0);
  activeRing.add(pointerTri);
  activeRing.visible = false;
  root.add(activeRing);

  const visualRoot = new THREE.Group();
  root.add(visualRoot);

  const suitHex = activeSkin.bodyHex !== undefined ? activeSkin.bodyHex : pal.primaryHex;
  const bodyMat = new THREE.MeshStandardMaterial({
    color: suitHex,
    roughness: 0.36,
    metalness: activeSkin.id === 'gold_knight' ? 0.55 : 0.1,
  });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
  const skinFaceMat = new THREE.MeshStandardMaterial({ color: 0xffe4b5, roughness: 0.42 });

  // Stubby Chibi Legs
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.26, 0.38, 0);
  const leftBoot = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.14, 6, 10), bootMat);
  leftBoot.rotation.x = Math.PI / 2;
  leftBoot.position.set(0, -0.21, 0.06);
  leftBoot.castShadow = true;
  leftLegPivot.add(leftBoot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.26, 0.38, 0);
  const rightBoot = leftBoot.clone();
  rightBoot.castShadow = true;
  rightLegPivot.add(rightBoot);
  visualRoot.add(leftLegPivot, rightLegPivot);

  // Compact Chibi Torso
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.44, 0);
  visualRoot.add(torsoGroup);

  const torsoMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 0.28, 8, 14), bodyMat);
  torsoMesh.position.y = 0.42;
  torsoMesh.castShadow = true;
  torsoGroup.add(torsoMesh);

  // Upgraded 3D Armor Pauldrons (Shoulder Pads) when Armor Level >= 2!
  if (armorLevel >= 2 || activeSkin.id !== 'default') {
    const padScale = 1 + Math.min(0.35, (armorLevel - 1) * 0.04);
    const shMat = new THREE.MeshStandardMaterial({
      color: activeSkin.shoulderHex,
      metalness: 0.5,
      roughness: 0.3,
    });
    for (const sx of [-0.52, 0.52]) {
      const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.22 * padScale, 10, 8), shMat);
      pauldron.scale.set(1.1, 0.75, 1.1);
      pauldron.position.set(sx, 0.68, 0);
      torsoGroup.add(pauldron);
    }
  }

  const belt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.46, 0.12, 14),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 })
  );
  belt.position.y = 0.22;
  const buckle = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.15, 0.1),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.6, roughness: 0.25 })
  );
  buckle.position.set(0, 0.22, 0.45);
  torsoGroup.add(belt, buckle);

  // Hero Backpack
  const packColor =
    heroId === 'medic'
      ? 0xf8fafc
      : heroId === 'bomber'
        ? 0xea580c
        : heroId === 'ninja'
          ? 0x4c1d95
          : pal.darkHex;
  const backpack = new THREE.Mesh(
    new THREE.BoxGeometry(0.54, 0.48, 0.3),
    new THREE.MeshStandardMaterial({ color: packColor, roughness: 0.45 })
  );
  backpack.position.set(0, 0.46, -0.4);
  backpack.castShadow = true;
  torsoGroup.add(backpack);

  // OVERSIZED ADORABLE CHIBI HEAD (1.22x bigger!)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.88, 0);
  torsoGroup.add(headGroup);

  const faceSphere = new THREE.Mesh(new THREE.SphereGeometry(0.58, 18, 16), skinFaceMat);
  faceSphere.scale.set(1.06, 0.96, 1.02);
  faceSphere.position.y = 0.36;
  faceSphere.castShadow = true;
  headGroup.add(faceSphere);

  // Cute rosy chibi cheeks!
  const cheekMat = new THREE.MeshBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.55 });
  for (const cx of [-0.31, 0.31]) {
    const cheek = new THREE.Mesh(new THREE.CircleGeometry(0.085, 10), cheekMat);
    cheek.position.set(cx, 0.25, 0.55);
    cheek.rotation.y = cx < 0 ? -0.35 : 0.35;
    headGroup.add(cheek);
  }

  // Stylized Chibi Helmet
  const helmetColor = isSuper
    ? 0xfacc15
    : activeSkin.id !== 'default'
      ? activeSkin.helmetHex
      : pal.darkHex;
  const helmetMat = new THREE.MeshStandardMaterial({
    color: helmetColor,
    roughness: 0.28,
    metalness: activeSkin.id === 'gold_knight' || isSuper ? 0.5 : 0.15,
  });
  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.64, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.6),
    helmetMat
  );
  helmet.position.y = 0.42;
  helmet.rotation.x = -0.18;
  helmet.castShadow = true;
  headGroup.add(helmet);

  // Glowing Goggles / Visor Trim
  const crest = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.2, 0.26),
    new THREE.MeshStandardMaterial({
      color: hero.hatColor,
      emissive: activeSkin.visorEmissive,
      emissiveIntensity: activeSkin.id === 'default' ? 0.15 : 0.55,
      roughness: 0.25,
    })
  );
  crest.position.set(0, 0.6, 0.48);
  headGroup.add(crest);

  // Skin Head Ornaments: Crown / Dragon Horns / Cyber Halo!
  if (activeSkin.hornStyle === 'CROWN' || isSuper) {
    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.25, 0.24, 6),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.7, roughness: 0.2 })
    );
    crown.position.set(0, 1.08, 0);
    headGroup.add(crown);
  } else if (activeSkin.hornStyle === 'HORNS') {
    const hornMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf97316,
      emissiveIntensity: 0.45,
    });
    for (const hx of [-0.38, 0.38]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.46, 8), hornMat);
      horn.position.set(hx, 0.98, 0.08);
      horn.rotation.z = hx < 0 ? 0.42 : -0.42;
      headGroup.add(horn);
    }
  } else if (activeSkin.hornStyle === 'HALO') {
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.055, 8, 24),
      new THREE.MeshBasicMaterial({ color: activeSkin.auraHex })
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.set(0, 1.15, 0);
    headGroup.add(halo);
  }

  // Big Sparkling Chibi Anime Eyes
  const eyesGroup = new THREE.Group();
  eyesGroup.position.set(0, 0.33, 0.52);
  const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const sx of [-0.19, 0.19]) {
    const ew = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 10), eyeWhiteMat);
    ew.scale.set(1, 1.32, 0.55);
    ew.position.set(sx, 0, 0);
    const pup = new THREE.Mesh(new THREE.SphereGeometry(0.088, 8, 8), pupilMat);
    pup.position.set(sx, -0.01, 0.06);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.034, 6, 6), shineMat);
    shine.position.set(sx + 0.03, 0.04, 0.13);
    eyesGroup.add(ew, pup, shine);
  }
  headGroup.add(eyesGroup);

  // Arms & Full 6-Weapon Armory Models
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.56, 0.64, 0);
  const leftSleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.18, 6, 8), bodyMat);
  leftSleeve.position.set(0, -0.14, 0.06);
  const leftHand = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), gloveMat);
  leftHand.position.set(0, -0.3, 0.14);
  leftArmPivot.add(leftSleeve, leftHand);
  torsoGroup.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.56, 0.64, 0);
  const rightSleeve = leftSleeve.clone();
  const rightHand = leftHand.clone();
  rightHand.position.set(0, -0.22, 0.24);
  rightArmPivot.add(rightSleeve, rightHand);

  const weaponGroup = new THREE.Group();
  weaponGroup.position.set(0, -0.22, 0.24);
  const weaponModels = buildAllWeaponModels();
  (Object.keys(weaponModels) as WeaponType[]).forEach((k) => weaponGroup.add(weaponModels[k]));

  const muzzleFlash = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.92 })
  );
  muzzleFlash.scale.set(0.85, 0.85, 1.9);
  muzzleFlash.position.set(0, 0.1, 0.96);
  muzzleFlash.visible = false;
  weaponGroup.add(muzzleFlash);

  rightArmPivot.add(weaponGroup);
  torsoGroup.add(rightArmPivot);

  // Thetan-style Dual Bar: HP (Green) + Regenerating Shield (Cyan) above chibi head!
  const hpBg = new THREE.Mesh(
    new THREE.PlaneGeometry(1.3, 0.24),
    new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide })
  );
  hpBg.position.y = 2.66;
  root.add(hpBg);

  const shieldBarFill = new THREE.Mesh(
    new THREE.PlaneGeometry(1.22, 0.075),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
  );
  shieldBarFill.position.set(0, 2.72, 0.01);
  root.add(shieldBarFill);

  const hpBarFill = new THREE.Mesh(
    new THREE.PlaneGeometry(1.22, 0.095),
    new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide })
  );
  hpBarFill.position.set(0, 2.62, 0.01);
  root.add(hpBarFill);

  const carryAnchor = new THREE.Group();
  carryAnchor.position.set(0, 2.02, 0.12);
  torsoGroup.add(carryAnchor);

  return {
    mesh: root,
    rig: {
      visualRoot,
      torsoGroup,
      headGroup,
      eyesGroup,
      leftLegPivot,
      rightLegPivot,
      leftArmPivot,
      rightArmPivot,
      weaponGroup,
      weaponModels,
      muzzleFlash,
      groundShadow,
      bodyMat,
    },
    hpBarFill,
    shieldBarFill,
    activeRing,
    carryAnchor,
  };
}

/**
 * Thetan Arena style Power Gift Box (shoot or smash to drop Power Stars + Gold Coins!)
 */
export function buildGiftBoxMesh(): { mesh: THREE.Group; hpBarFill: THREE.Mesh } {
  const g = new THREE.Group();
  g.add(buildShadowDisc(0.85));

  const cube = new THREE.Mesh(
    new THREE.BoxGeometry(1.35, 1.35, 1.35),
    new THREE.MeshStandardMaterial({ color: 0x7c3aed, roughness: 0.35, metalness: 0.15 })
  );
  cube.position.y = 0.68;
  cube.castShadow = true;
  g.add(cube);

  const ribbonMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xca8a04,
    emissiveIntensity: 0.25,
    roughness: 0.28,
  });
  const r1 = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 0.28), ribbonMat);
  r1.position.y = 0.68;
  const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.4, 1.4), ribbonMat);
  r2.position.y = 0.68;
  g.add(r1, r2);

  const hpBg = new THREE.Mesh(
    new THREE.PlaneGeometry(1.25, 0.16),
    new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide })
  );
  hpBg.position.y = 1.72;
  const hpBarFill = new THREE.Mesh(
    new THREE.PlaneGeometry(1.18, 0.1),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
  );
  hpBarFill.position.set(0, 1.72, 0.01);
  g.add(hpBg, hpBarFill);

  return { mesh: g, hpBarFill };
}

export function buildCrateEntityMesh(kind: CrateKind): { mesh: THREE.Group; parachute: THREE.Group } {
  const mesh = createCrateVisual(kind, 1.15);

  const parachute = new THREE.Group();
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(1.18, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
    new THREE.MeshStandardMaterial({
      color: kind === 'super' ? 0x38bdf8 : 0xffffff,
      roughness: 0.5,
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

export function buildPickupMesh(kind: 'HEART' | 'AMMO' | 'CAN' | 'COIN' | 'STAR'): THREE.Group {
  const g = new THREE.Group();
  g.add(buildShadowDisc(0.45));
  if (kind === 'HEART') {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0x991b1b,
      emissiveIntensity: 0.35,
      roughness: 0.25,
    });
    const s1 = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 12), mat);
    s1.position.set(-0.18, 0.7, 0);
    const s2 = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 12), mat);
    s2.position.set(0.18, 0.7, 0);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.62, 12), mat);
    cone.rotation.x = Math.PI;
    cone.position.set(0, 0.41, 0);
    g.add(s1, s2, cone);
  } else if (kind === 'COIN') {
    const coinMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xca8a04,
      emissiveIntensity: 0.4,
      metalness: 0.75,
      roughness: 0.2,
    });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.14, 16), coinMat);
    disc.rotation.x = Math.PI / 2;
    disc.position.y = 0.62;
    g.add(disc);
  } else if (kind === 'STAR') {
    const starMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.55,
      roughness: 0.2,
    });
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), starMat);
    gem.position.y = 0.68;
    g.add(gem);
  } else if (kind === 'AMMO') {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.52, 0.48),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.2 })
    );
    box.position.y = 0.5;
    g.add(box);
  } else {
    const can = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.36, 0.92, 12),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3, metalness: 0.45 })
    );
    can.position.y = 0.52;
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
  g.add(buildShadowDisc(1.1));

  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.6 });
  for (const wz of [-0.9, 0.9]) {
    const w = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.16, 10, 18), wheelMat);
    w.rotation.y = Math.PI / 2;
    w.position.set(0, 0.55, wz);
    g.add(w);
  }
  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(0.52, 0.56, 1.9),
    new THREE.MeshStandardMaterial({ color: pal.primaryHex, roughness: 0.35 })
  );
  frame.position.y = 0.85;
  frame.castShadow = true;
  g.add(frame);

  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 1.15, 8),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.6, roughness: 0.25 })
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
  hullGroup: THREE.Group;
  turret: THREE.Group;
  barrelGroup: THREE.Group;
  hpBarFill: THREE.Mesh;
} {
  const group = new THREE.Group();
  group.add(buildShadowDisc(1.7));

  const pal = TEAM_PALETTES[paletteId];
  const hullColor = isSuper ? 0x65a30d : pal.primaryHex;
  const trimColor = isSuper ? 0xfacc15 : pal.darkHex;

  const hullGroup = new THREE.Group();
  group.add(hullGroup);

  const treadMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.5, roughness: 0.4 });
  for (const sx of [-1.06, 1.06]) {
    const tread = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.66, 2.85), treadMat);
    tread.position.set(sx, 0.35, 0);
    tread.castShadow = true;
    hullGroup.add(tread);
    for (const wz of [-0.95, 0, 0.95]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.62, 10), wheelMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(sx, 0.3, wz);
      hullGroup.add(wheel);
    }
  }

  const hull = new THREE.Mesh(
    new THREE.BoxGeometry(1.82, 0.82, 2.45),
    new THREE.MeshStandardMaterial({ color: hullColor, roughness: 0.38, metalness: 0.2 })
  );
  hull.position.y = 0.72;
  hull.castShadow = true;
  hullGroup.add(hull);

  const turret = new THREE.Group();
  turret.position.set(0, 1.32, 0);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.78, 16, 12),
    new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.32, metalness: 0.25 })
  );
  dome.scale.set(1, 0.75, 1);
  dome.castShadow = true;
  turret.add(dome);

  const barrelGroup = new THREE.Group();
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.17, 0.22, 1.9, 12),
    new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.28 })
  );
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.05, 1.25);
  const muzzleRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.24, 0.22, 12),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3 })
  );
  muzzleRing.rotation.x = Math.PI / 2;
  muzzleRing.position.set(0, 0.05, 2.15);
  barrelGroup.add(barrel, muzzleRing);
  turret.add(barrelGroup);

  hullGroup.add(turret);

  const hpBg = new THREE.Mesh(
    new THREE.PlaneGeometry(2.0, 0.18),
    new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide })
  );
  hpBg.position.y = 2.4;
  group.add(hpBg);

  const hpBarFill = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 0.12),
    new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide })
  );
  hpBarFill.position.set(0, 2.4, 0.01);
  group.add(hpBarFill);

  return { mesh: group, hullGroup, turret, barrelGroup, hpBarFill };
}
