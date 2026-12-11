import * as THREE from 'three';
import { WeaponType } from '../game/types';

export interface WeaponSpec {
  id: WeaponType;
  nameVi: string;
  descVi: string;
  unlockCost: number; // Cost in Coins to unlock as starter weapon in Armory (0 = starter, -1 = pad-craft only)
  canBuyStarter: boolean;
  cooldown: number;
  damage: number;
  speed: number;
  pellets: number;
  spreadRad: number;
  splashRadius: number;
  gravity: number;
  defaultAmmo: number;
  trailType: 'NONE' | 'SPARK' | 'SMOKE_FIRE' | 'FLAME';
  isExplosive: boolean;
}

export const WEAPON_ARMORY: Record<WeaponType, WeaponSpec> = {
  PISTOL: {
    id: 'PISTOL',
    nameVi: 'Súng Lục Năng Lượng',
    descVi: 'Đạn vô hạn, tốc độ bắn ổn định và chuẩn xác.',
    unlockCost: 0,
    canBuyStarter: true,
    cooldown: 0.27,
    damage: 15,
    speed: 29,
    pellets: 1,
    spreadRad: 0.02,
    splashRadius: 0,
    gravity: 0,
    defaultAmmo: 999,
    trailType: 'NONE',
    isExplosive: false,
  },
  RAPID_BLASTER: {
    id: 'RAPID_BLASTER',
    nameVi: 'Tiểu Liên Bão Đạn',
    descVi: 'Xả đạn liên thanh cực nhanh 2 nòng, áp chế tầm trung.',
    unlockCost: 140,
    canBuyStarter: true,
    cooldown: 0.12,
    damage: 14,
    speed: 34,
    pellets: 1,
    spreadRad: 0.055,
    splashRadius: 0,
    gravity: 0,
    defaultAmmo: 85,
    trailType: 'SPARK',
    isExplosive: false,
  },
  SHOTGUN: {
    id: 'SHOTGUN',
    nameVi: 'Hoa Cải Chùm (Scattergun)',
    descVi: 'Bắn tỏa 5 viên đạn chùm cực mạnh khi áp sát bụi cỏ kiểu Thetan Arena!',
    unlockCost: 180,
    canBuyStarter: true,
    cooldown: 0.58,
    damage: 13,
    speed: 27,
    pellets: 5,
    spreadRad: 0.34,
    splashRadius: 0,
    gravity: 0,
    defaultAmmo: 32,
    trailType: 'SPARK',
    isExplosive: false,
  },
  FLAME_CANNON: {
    id: 'FLAME_CANNON',
    nameVi: 'Pháo Lửa Nhiệt Hạch',
    descVi: 'Phóng cầu lửa cháy nổ khói bụi liên hoàn gây sát thương lan.',
    unlockCost: 260,
    canBuyStarter: true,
    cooldown: 0.34,
    damage: 28,
    speed: 23,
    pellets: 1,
    spreadRad: 0.06,
    splashRadius: 2.3,
    gravity: 0,
    defaultAmmo: 45,
    trailType: 'FLAME',
    isExplosive: true,
  },
  GRENADE_LAUNCHER: {
    id: 'GRENADE_LAUNCHER',
    nameVi: 'Súng Phóng Lựu Khói Lửa',
    descVi: 'Bắn lựu đạn cầu vồng vượt qua vách núi & bụi cỏ, nổ cháy diện rộng.',
    unlockCost: 220,
    canBuyStarter: true,
    cooldown: 0.54,
    damage: 44,
    speed: 17,
    pellets: 1,
    spreadRad: 0.03,
    splashRadius: 3.3,
    gravity: 18,
    defaultAmmo: 22,
    trailType: 'SMOKE_FIRE',
    isExplosive: true,
  },
  ROCKET_LAUNCHER: {
    id: 'ROCKET_LAUNCHER',
    nameVi: 'Tên Lửa Bazooka Hủy Diệt',
    descVi: 'Vũ khí hạng nặng ghép trên bệ (4 thùng): kéo đuôi khói trắng & nổ cầu lửa lớn!',
    unlockCost: -1,
    canBuyStarter: false,
    cooldown: 0.78,
    damage: 62,
    speed: 26,
    pellets: 1,
    spreadRad: 0.01,
    splashRadius: 4.0,
    gravity: 0,
    defaultAmmo: 16,
    trailType: 'SMOKE_FIRE',
    isExplosive: true,
  },
};

export function buildAllWeaponModels(): Record<WeaponType, THREE.Group> {
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.65 });
  const silverMetal = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.3, metalness: 0.7 });
  const accentOrange = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 });
  const flameGlow = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xf97316,
    emissiveIntensity: 0.5,
    roughness: 0.3,
  });
  const oliveGreen = new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.5 });
  const woodStock = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.65 });

  // 1. Pistol
  const pistol = new THREE.Group();
  const pBarrel = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.55), darkMetal);
  pBarrel.position.set(0, 0.06, 0.25);
  const pTip = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.14, 8), silverMetal);
  pTip.rotation.x = Math.PI / 2;
  pTip.position.set(0, 0.08, 0.56);
  pistol.add(pBarrel, pTip);

  // 2. Rapid Blaster
  const rapid = new THREE.Group();
  const rBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.78), darkMetal);
  rBody.position.set(0, 0.06, 0.32);
  const rStripe = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.5), accentOrange);
  rStripe.position.set(0, 0.12, 0.32);
  const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.3, 8), silverMetal);
  b1.rotation.x = Math.PI / 2;
  b1.position.set(-0.06, 0.08, 0.78);
  const b2 = b1.clone();
  b2.position.x = 0.06;
  rapid.add(rBody, rStripe, b1, b2);
  rapid.visible = false;

  // 3. Shotgun
  const shotgun = new THREE.Group();
  const sgStock = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 0.45), woodStock);
  sgStock.position.set(0, 0.03, 0.15);
  const sgPump = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.62, 10), darkMetal);
  sgPump.rotation.x = Math.PI / 2;
  sgPump.position.set(0, 0.09, 0.58);
  const sgMuzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.16, 10), silverMetal);
  sgMuzzle.rotation.x = Math.PI / 2;
  sgMuzzle.position.set(0, 0.09, 0.9);
  shotgun.add(sgStock, sgPump, sgMuzzle);
  shotgun.visible = false;

  // 4. Flame Cannon
  const flame = new THREE.Group();
  const fTank = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.68, 12), flameGlow);
  fTank.rotation.x = Math.PI / 2;
  fTank.position.set(0, 0.08, 0.38);
  const fNozzle = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.32, 10), darkMetal);
  fNozzle.rotation.x = Math.PI / 2;
  fNozzle.position.set(0, 0.08, 0.84);
  flame.add(fTank, fNozzle);
  flame.visible = false;

  // 5. Grenade Launcher
  const grenade = new THREE.Group();
  const gDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.36, 10), accentOrange);
  gDrum.rotation.x = Math.PI / 2;
  gDrum.position.set(0, 0.04, 0.28);
  const gTube = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.55, 10), darkMetal);
  gTube.rotation.x = Math.PI / 2;
  gTube.position.set(0, 0.08, 0.62);
  grenade.add(gDrum, gTube);
  grenade.visible = false;

  // 6. Rocket Bazooka
  const rocket = new THREE.Group();
  const bazTube = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 1.35, 12), oliveGreen);
  bazTube.rotation.x = Math.PI / 2;
  bazTube.position.set(0.04, 0.28, 0.35);
  const bazMuzzle = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.05, 8, 12), accentOrange);
  bazMuzzle.position.set(0.04, 0.28, 1.02);
  rocket.add(bazTube, bazMuzzle);
  rocket.visible = false;

  return {
    PISTOL: pistol,
    RAPID_BLASTER: rapid,
    SHOTGUN: shotgun,
    FLAME_CANNON: flame,
    GRENADE_LAUNCHER: grenade,
    ROCKET_LAUNCHER: rocket,
  };
}
