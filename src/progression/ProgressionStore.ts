import { WeaponType } from '../game/types';

export type SkinId = 'default' | 'gold_knight' | 'cyber_neon' | 'fire_dragon' | 'galaxy_phantom';

export interface SkinDef {
  id: SkinId;
  nameVi: string;
  descVi: string;
  cost: number;
  bodyHex?: number; // undefined = use selected team color
  helmetHex: number;
  visorEmissive: number;
  shoulderHex: number;
  hornStyle: 'NONE' | 'CROWN' | 'HORNS' | 'HALO';
  auraHex: number;
}

export const SKIN_CATALOG: SkinDef[] = [
  {
    id: 'default',
    nameVi: 'Tân Binh Chibi',
    descVi: 'Trang phục chiến binh tiêu chuẩn theo màu đội.',
    cost: 0,
    helmetHex: 0x1e293b,
    visorEmissive: 0x38bdf8,
    shoulderHex: 0x64748b,
    hornStyle: 'NONE',
    auraHex: 0xfef08a,
  },
  {
    id: 'gold_knight',
    nameVi: 'Hiệp Sĩ Hoàng Kim',
    descVi: 'Giáp vàng ánh kim hoàng gia kèm vương miện chiến thắng.',
    cost: 120,
    bodyHex: 0xf59e0b,
    helmetHex: 0xfef08a,
    visorEmissive: 0x38bdf8,
    shoulderHex: 0xd97706,
    hornStyle: 'CROWN',
    auraHex: 0xfacc15,
  },
  {
    id: 'cyber_neon',
    nameVi: 'Đặc Vụ Cyber Neon',
    descVi: 'Giáp công nghệ tương lai phát sáng tia Neon xanh tím.',
    cost: 180,
    bodyHex: 0x1e1b4b,
    helmetHex: 0x06b6d4,
    visorEmissive: 0x22d3ee,
    shoulderHex: 0xa855f7,
    hornStyle: 'HALO',
    auraHex: 0x22d3ee,
  },
  {
    id: 'fire_dragon',
    nameVi: 'Hỏa Long Chiến Thần',
    descVi: 'Chiến giáp rồng lửa đỏ rực kèm cặp sừng rồng uy lực.',
    cost: 250,
    bodyHex: 0xb91c1c,
    helmetHex: 0x7f1d1d,
    visorEmissive: 0xf97316,
    shoulderHex: 0xfacc15,
    hornStyle: 'HORNS',
    auraHex: 0xf97316,
  },
  {
    id: 'galaxy_phantom',
    nameVi: 'Bóng Ma Tinh Vân',
    descVi: 'Giáp ngọc lục bảo vũ trụ kèm vòng hào quang tinh tú.',
    cost: 320,
    bodyHex: 0x065f46,
    helmetHex: 0x34d399,
    visorEmissive: 0xa7f3d0,
    shoulderHex: 0x10b981,
    hornStyle: 'HALO',
    auraHex: 0x34d399,
  },
];

export interface PlayerProgressionData {
  coins: number;
  ownedSkins: SkinId[];
  equippedSkin: SkinId;
  unlockedWeapons: WeaponType[];
  starterWeapon: WeaponType;
  weaponLevel: number; // 1..10
  armorLevel: number; // 1..10
  bootsLevel: number; // 1..10
}

const STORAGE_KEY = 'cratesquad_progression_v1';

const DEFAULT_PROGRESSION: PlayerProgressionData = {
  coins: 300, // Tặng sẵn 300 xu khởi đầu để trải nghiệm Shop & Nâng cấp!
  ownedSkins: ['default'],
  equippedSkin: 'default',
  unlockedWeapons: ['PISTOL'],
  starterWeapon: 'PISTOL',
  weaponLevel: 1,
  armorLevel: 1,
  bootsLevel: 1,
};

export class ProgressionStore {
  public data: PlayerProgressionData;

  constructor() {
    this.data = this.load();
  }

  private load(): PlayerProgressionData {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          ...DEFAULT_PROGRESSION,
          ...parsed,
          ownedSkins: Array.isArray(parsed.ownedSkins) ? parsed.ownedSkins : ['default'],
          unlockedWeapons: Array.isArray(parsed.unlockedWeapons) ? parsed.unlockedWeapons : ['PISTOL'],
        };
      }
    } catch {
      // ignore
    }
    return { ...DEFAULT_PROGRESSION };
  }

  public save(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // ignore
    }
  }

  public addCoins(amount: number): void {
    if (amount <= 0) return;
    this.data.coins += Math.round(amount);
    this.save();
  }

  public getUpgradeCost(currentLevel: number): number {
    return 50 + (currentLevel - 1) * 45;
  }

  public upgradeStat(stat: 'weaponLevel' | 'armorLevel' | 'bootsLevel'): boolean {
    const lvl = this.data[stat];
    if (lvl >= 10) return false;
    const cost = this.getUpgradeCost(lvl);
    if (this.data.coins < cost) return false;
    this.data.coins -= cost;
    this.data[stat] = lvl + 1;
    this.save();
    return true;
  }

  public buyOrEquipSkin(skinId: SkinId): { ok: boolean; msg: string } {
    const def = SKIN_CATALOG.find((s) => s.id === skinId);
    if (!def) return { ok: false, msg: 'Không tìm thấy skin' };

    if (this.data.ownedSkins.includes(skinId)) {
      this.data.equippedSkin = skinId;
      this.save();
      return { ok: true, msg: `Đã mặc: ${def.nameVi}` };
    }

    if (this.data.coins < def.cost) {
      return { ok: false, msg: `Chưa đủ xu (Cần ${def.cost} Xu)` };
    }

    this.data.coins -= def.cost;
    this.data.ownedSkins.push(skinId);
    this.data.equippedSkin = skinId;
    this.save();
    return { ok: true, msg: `Mở khóa & mặc: ${def.nameVi}!` };
  }

  public buyOrEquipWeapon(wpn: WeaponType, cost: number): { ok: boolean; msg: string } {
    if (this.data.unlockedWeapons.includes(wpn)) {
      this.data.starterWeapon = wpn;
      this.save();
      return { ok: true, msg: 'Đã trang bị vũ khí khởi đầu!' };
    }
    if (this.data.coins < cost) {
      return { ok: false, msg: `Chưa đủ xu (Cần ${cost} Xu)` };
    }
    this.data.coins -= cost;
    this.data.unlockedWeapons.push(wpn);
    this.data.starterWeapon = wpn;
    this.save();
    return { ok: true, msg: 'Đã mua & trang bị vào Kho Vũ Khí!' };
  }

  public getEquippedSkinDef(): SkinDef {
    return SKIN_CATALOG.find((s) => s.id === this.data.equippedSkin) || SKIN_CATALOG[0];
  }

  public getDamageMultiplier(): number {
    return 1 + (this.data.weaponLevel - 1) * 0.1; // +10% dmg per level
  }

  public getBonusArmorHp(): number {
    return (this.data.armorLevel - 1) * 20; // +20 max HP per level
  }

  public getMaxShield(): number {
    return 30 + (this.data.armorLevel - 1) * 18; // Thetan-style regenerating shield!
  }

  public getSpeedMultiplier(): number {
    return 1 + (this.data.bootsLevel - 1) * 0.035;
  }
}
