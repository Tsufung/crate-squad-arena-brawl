export type Team = 'player' | 'enemy';

export type TeamPaletteId = 'blue' | 'red' | 'yellow' | 'green';

export interface TeamPalette {
  id: TeamPaletteId;
  nameVi: string;
  nameEn: string;
  primaryHex: number;
  darkHex: number;
  lightCss: string;
  cssBg: string;
}

export const TEAM_PALETTES: Record<TeamPaletteId, TeamPalette> = {
  blue: {
    id: 'blue',
    nameVi: 'Đội Xanh Dương',
    nameEn: 'Blue Squad',
    primaryHex: 0x2563eb,
    darkHex: 0x1e40af,
    lightCss: '#60a5fa',
    cssBg: '#2563eb',
  },
  yellow: {
    id: 'yellow',
    nameVi: 'Đội Vàng',
    nameEn: 'Yellow Squad',
    primaryHex: 0xeab308,
    darkHex: 0xa16207,
    lightCss: '#fde047',
    cssBg: '#ca8a04',
  },
  red: {
    id: 'red',
    nameVi: 'Đội Đỏ',
    nameEn: 'Red Squad',
    primaryHex: 0xdc2626,
    darkHex: 0x991b1b,
    lightCss: '#f87171',
    cssBg: '#dc2626',
  },
  green: {
    id: 'green',
    nameVi: 'Đội Xanh Lá',
    nameEn: 'Green Squad',
    primaryHex: 0x16a34a,
    darkHex: 0x166534,
    lightCss: '#4ade80',
    cssBg: '#16a34a',
  },
};

export type HeroId = 'commando' | 'medic' | 'bomber' | 'ninja';

export interface HeroSpec {
  id: HeroId;
  nameVi: string;
  nameEn: string;
  descVi: string;
  skillNameVi: string;
  skillCooldown: number;
  hpBonus: number;
  speedMul: number;
  jumpMul: number;
  hatColor: number;
}

export const HERO_SPECS: Record<HeroId, HeroSpec> = {
  commando: {
    id: 'commando',
    nameVi: 'Biệt Kích',
    nameEn: 'Commando',
    descVi: 'Cân bằng công thủ. Kỹ năng: Lướt nhanh & xả đạn liên thanh 4 giây.',
    skillNameVi: 'XẢ ĐẠN',
    skillCooldown: 8,
    hpBonus: 10,
    speedMul: 1.0,
    jumpMul: 1.0,
    hatColor: 0x1e293b,
  },
  medic: {
    id: 'medic',
    nameVi: 'Cứu Thương',
    nameEn: 'Medic',
    descVi: 'Bền bỉ, hỗ trợ đội. Kỹ năng: Hồi +50 Máu & Lá chắn cho toàn đội quanh mình.',
    skillNameVi: 'HỒI MÁU',
    skillCooldown: 10,
    hpBonus: 25,
    speedMul: 0.98,
    jumpMul: 1.0,
    hatColor: 0xf8fafc,
  },
  bomber: {
    id: 'bomber',
    nameVi: 'Pháo Thủ',
    nameEn: 'Bomber',
    descVi: 'Chuyên phá nhà & xe. Kỹ năng: Ném Siêu Bom cháy nổ khói lửa diện rộng.',
    skillNameVi: 'SIÊU BOM',
    skillCooldown: 7,
    hpBonus: 20,
    speedMul: 0.95,
    jumpMul: 1.0,
    hatColor: 0xf97316,
  },
  ninja: {
    id: 'ninja',
    nameVi: 'Đặc Nhiệm',
    nameEn: 'Ninja',
    descVi: 'Chạy nhanh, nhảy cao vượt sông núi. Kỹ năng: Phi thân & phóng đạn 3 tia.',
    skillNameVi: 'PHI THÂN',
    skillCooldown: 6,
    hpBonus: 0,
    speedMul: 1.18,
    jumpMul: 1.25,
    hatColor: 0x7c3aed,
  },
};

export type MissionMode =
  | 'THETAN_BRAWL'
  | 'DESTROY_BASE'
  | 'PROTECT_BIKE'
  | 'COLLECT_CANS'
  | 'TANK_VALLEY';

export interface CampaignMission {
  id: string;
  stageNum: number;
  titleVi: string;
  descVi: string;
  mode: MissionMode;
  timeLimitSec: number;
  targetCount?: number;
}

export const CAMPAIGN_MISSIONS: CampaignMission[] = [
  {
    id: 'm0_thetan_brawl',
    stageNum: 1,
    titleVi: 'Đấu Trường Sinh Tử (Thetan Brawl)',
    descVi: 'Mở tầm nhìn trong sương mù, đập Hộp Năng Lượng ăn Sao & Xu, đạt 12 mạng hoặc phá nhà địch!',
    mode: 'THETAN_BRAWL',
    timeLimitSec: 480,
    targetCount: 12,
  },
  {
    id: 'm1_battle_hill',
    stageNum: 2,
    titleVi: 'Chiến Dịch 1: Đồi Núi Sương Mù',
    descVi: 'Vượt sông núi & bụi cỏ, xếp thùng lên bệ 2x2x2 và san phẳng Căn cứ địch!',
    mode: 'DESTROY_BASE',
    timeLimitSec: 600,
  },
  {
    id: 'm2_protect_bike',
    stageNum: 3,
    titleVi: 'Chiến Dịch 2: Hộ Tống Chiến Xa',
    descVi: 'Bảo vệ chiếc Xe ở sân nhà không bị địch tập kích từ sương mù và phá nhà địch!',
    mode: 'PROTECT_BIKE',
    timeLimitSec: 420,
  },
  {
    id: 'm3_collect_cans',
    stageNum: 4,
    titleVi: 'Chiến Dịch 3: Săn Kho Báu Rừng Sông',
    descVi: 'Mở tầm nhìn tìm đủ 8 Rương Vàng rải rác quanh núi & bờ sông!',
    mode: 'COLLECT_CANS',
    timeLimitSec: 480,
    targetCount: 8,
  },
  {
    id: 'm4_tank_valley',
    stageNum: 5,
    titleVi: 'Chiến Dịch 4: Đại Chiến Thiết Giáp',
    descVi: 'Thùng Super rơi dồi dào! Ghép 8 thùng (2x2x2) mở Xe Tăng bắn pháo khói lửa!',
    mode: 'TANK_VALLEY',
    timeLimitSec: 600,
  },
];

export interface GameSettings {
  bgmVolume: number;
  sfxVolume: number;
  joystickMode: 'FIXED' | 'CLAMPED_FLOAT';
  cameraDistance: 'NEAR' | 'NORMAL' | 'FAR';
  buttonScale: 'NORMAL' | 'LARGE';
  fogOfWar: boolean;
  shadows: boolean;
  showFps: boolean;
  lang: 'vi' | 'en';
}

export const DEFAULT_SETTINGS: GameSettings = {
  bgmVolume: 45,
  sfxVolume: 80,
  joystickMode: 'FIXED',
  cameraDistance: 'NORMAL',
  buttonScale: 'NORMAL',
  fogOfWar: true,
  shadows: true,
  showFps: true,
  lang: 'vi',
};

export type RecipeType = 'UNIT' | 'HEAVY_GUN' | 'TANK';

export type SquadOrder = 'GATHER' | 'ATTACK';

export type WeaponType =
  | 'PISTOL'
  | 'RAPID_BLASTER'
  | 'SHOTGUN'
  | 'GRENADE_LAUNCHER'
  | 'ROCKET_LAUNCHER'
  | 'FLAME_CANNON';

export type UnitClass = 'TROOPER' | 'SUPER_TROOPER';

export type AIState = 'GATHER_CRATES' | 'STACK_PAD' | 'ATTACK_ENEMY' | 'FOLLOW';

export interface ArenaPlatform {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  topY: number;
  blocking: boolean;
}

export interface BushZone {
  x: number;
  z: number;
  radius: number;
}

export type CrateKind = 'standard' | 'super';

export interface PadSlot {
  crates: CrateKind[];
}

export interface RecipeEvaluation {
  valid: boolean;
  labelVi: string;
  outcome: 'LIGHT_WEAPON' | 'SHOTGUN' | 'GRENADE' | 'UNIT' | 'HEAVY_GUN' | 'TANK' | 'NONE';
  isSuper: boolean;
  crateCount: number;
}

export interface RadarDot {
  x: number;
  z: number;
  kind: 'player' | 'ally' | 'enemy' | 'crate' | 'super' | 'objective';
}

export interface SquadSlotInfo {
  id: number;
  hpRatio: number;
  shieldRatio: number;
  isActive: boolean;
  carrying: boolean;
  inTank: boolean;
}

export interface HudSnapshot {
  playerBaseHp: number;
  playerBaseMaxHp: number;
  enemyBaseHp: number;
  enemyBaseMaxHp: number;
  playerTeamName: string;
  enemyTeamName: string;
  playerColorCss: string;
  enemyColorCss: string;
  squadSlots: SquadSlotInfo[];
  enemyUnits: number;
  maxUnits: number;
  activeUnitHp: number;
  activeUnitMaxHp: number;
  activeUnitShield: number;
  activeUnitMaxShield: number;
  powerStars: number;
  inRiver: boolean;
  inBush: boolean;
  coinsTotal: number;
  coinsEarnedMatch: number;
  playerKills: number;
  enemyKills: number;
  activeUnitWeapon: string;
  activeUnitAmmo: number;
  skillLabel: string;
  skillCooldownLeft: number;
  skillCooldownMax: number;
  actionBtnLabel: string;
  smashBtnLabel: string;
  jumpBtnLabel: string;
  padStatusText: string;
  squadOrder: SquadOrder;
  selectedRecipe: RecipeType;
  timeRemainingSec: number;
  missionObjectiveText: string;
  fps: number;
  showFps: boolean;
  matchResult: 'PLAYING' | 'VICTORY' | 'DEFEAT';
  resultReason: string;
  bannerText: string;
  radarDots: RadarDot[];
}

// Expanded large map (104 x 72 units!)
export const ARENA_HALF_W = 52;
export const ARENA_HALF_D = 36;
export const MAX_UNITS_PER_TEAM = 4;
export const BASE_MAX_HP = 1400;
export const PLAYER_VISION_RADIUS = 19.5;
export const ALLY_VISION_RADIUS = 13.5;
