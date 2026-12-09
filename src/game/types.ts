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
    descVi: 'Cân bằng công thủ. Kỹ năng: Lướt nhanh & bắn liên thanh 4 giây.',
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
    descVi: 'Bền bỉ, hỗ trợ đội. Kỹ năng: Hồi +45 Máu cho bản thân & đồng đội quanh mình.',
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
    descVi: 'Chuyên phá nhà & xe. Kỹ năng: Ném Siêu Bom nổ lan sát thương lớn.',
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
    descVi: 'Chạy nhanh, nhảy cao leo đồi. Kỹ năng: Phi thân & bắn đạn 3 tia.',
    skillNameVi: 'PHI THÂN',
    skillCooldown: 6,
    hpBonus: 0,
    speedMul: 1.18,
    jumpMul: 1.25,
    hatColor: 0x7c3aed,
  },
};

export type MissionMode = 'DESTROY_BASE' | 'PROTECT_BIKE' | 'COLLECT_CANS' | 'TANK_VALLEY';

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
    id: 'm1_battle_hill',
    stageNum: 1,
    titleVi: 'Màn 1: Đồi Trung Tâm (Battle Hill)',
    descVi: 'Nhặt thùng xếp lên bệ, gọi đủ 4 đồng đội và phá sập Căn cứ địch!',
    mode: 'DESTROY_BASE',
    timeLimitSec: 600,
  },
  {
    id: 'm2_protect_bike',
    stageNum: 2,
    titleVi: 'Màn 2: Bảo Vệ Xe Máy (On Yer Bike)',
    descVi: 'Bảo vệ chiếc Xe ở sân nhà không bị địch bắn nổ và tiêu diệt căn cứ địch!',
    mode: 'PROTECT_BIKE',
    timeLimitSec: 420,
  },
  {
    id: 'm3_collect_cans',
    stageNum: 3,
    titleVi: 'Màn 3: Thu Gom Thùng Rác (Rubbish Rush)',
    descVi: 'Vừa chiến đấu vừa vác đủ 8 Xô Vàng mang về trạm thu gom nhà mình!',
    mode: 'COLLECT_CANS',
    timeLimitSec: 480,
    targetCount: 8,
  },
  {
    id: 'm4_tank_valley',
    stageNum: 4,
    titleVi: 'Màn 4: Thung Lũng Xe Tăng (Tank Valley)',
    descVi: 'Thùng Super rơi liên tục! Xếp đủ 8 thùng (2x2x2) mở Xe Tăng đại chiến!',
    mode: 'TANK_VALLEY',
    timeLimitSec: 600,
  },
];

export interface GameSettings {
  bgmVolume: number; // 0..100
  sfxVolume: number; // 0..100
  joystickMode: 'FIXED' | 'CLAMPED_FLOAT';
  cameraDistance: 'NEAR' | 'NORMAL' | 'FAR';
  buttonScale: 'NORMAL' | 'LARGE';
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
  shadows: true,
  showFps: true,
  lang: 'vi',
};

export type RecipeType = 'UNIT' | 'HEAVY_GUN' | 'TANK';

export type SquadOrder = 'GATHER' | 'ATTACK';

export type WeaponType = 'PISTOL' | 'RAPID_BLASTER' | 'GRENADE_LAUNCHER' | 'ROCKET_LAUNCHER';

export type UnitClass = 'TROOPER' | 'SUPER_TROOPER';

export type AIState = 'GATHER_CRATES' | 'STACK_PAD' | 'ATTACK_ENEMY' | 'FOLLOW';

export interface ArenaPlatform {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  topY: number;
  blocking: boolean; // true = tall solid wall, false = climbable hill/platform/ramp
}

export type CrateKind = 'standard' | 'super';

export interface PadSlot {
  crates: CrateKind[];
}

export interface RecipeEvaluation {
  valid: boolean;
  labelVi: string;
  outcome: 'LIGHT_WEAPON' | 'GRENADE' | 'UNIT' | 'HEAVY_GUN' | 'TANK' | 'NONE';
  isSuper: boolean;
  crateCount: number;
}

export interface RadarDot {
  x: number; // normalized -1..1
  z: number; // normalized -1..1
  kind: 'player' | 'ally' | 'enemy' | 'crate' | 'super' | 'objective';
}

export interface SquadSlotInfo {
  id: number;
  hpRatio: number;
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

export const ARENA_HALF_W = 30;
export const ARENA_HALF_D = 20;
export const MAX_UNITS_PER_TEAM = 4;
export const BASE_MAX_HP = 1000;
