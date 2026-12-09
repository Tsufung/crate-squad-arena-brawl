export type Team = 'blue' | 'red';

export type RecipeType = 'UNIT' | 'HEAVY_GUN' | 'TANK';

export type SquadOrder = 'GATHER' | 'ATTACK';

export type WeaponType = 'PISTOL' | 'RAPID_BLASTER' | 'ROCKET_LAUNCHER';

export type UnitClass = 'TROOPER' | 'SUPER_TROOPER';

export type AIState = 'GATHER_CRATES' | 'STACK_PAD' | 'ATTACK_ENEMY' | 'FOLLOW';

export interface ArenaObstacle {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  height: number;
}

export interface PadSlot {
  crates: CrateKind[];
}

export type CrateKind = 'standard' | 'super';

export interface RecipeEvaluation {
  valid: boolean;
  label: string;
  outcome: 'LIGHT_WEAPON' | 'UNIT' | 'HEAVY_GUN' | 'TANK' | 'NONE';
  isSuper: boolean;
  crateCount: number;
}

export interface HudSnapshot {
  blueBaseHp: number;
  blueBaseMaxHp: number;
  redBaseHp: number;
  redBaseMaxHp: number;
  blueUnits: number;
  redUnits: number;
  maxUnits: number;
  activeUnitHp: number;
  activeUnitMaxHp: number;
  activeUnitWeapon: string;
  activeUnitAmmo: number;
  isCarryingCrate: boolean;
  isRidingTank: boolean;
  nearCrate: boolean;
  nearOwnPad: boolean;
  nearTank: boolean;
  padStatusText: string;
  squadOrder: SquadOrder;
  selectedRecipe: RecipeType;
  fps: number;
  matchResult: 'PLAYING' | 'VICTORY' | 'DEFEAT';
  bannerText: string;
}

export const ARENA_HALF_W = 28;
export const ARENA_HALF_D = 18;
export const MAX_UNITS_PER_TEAM = 4;
export const BASE_MAX_HP = 1000;
