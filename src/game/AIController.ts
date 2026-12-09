import * as THREE from 'three';
import { Arena } from './Arena';
import { CrateEntity, TankEntity, UnitEntity } from './Entities';
import { MAX_UNITS_PER_TEAM, RecipeType, SquadOrder, Team } from './types';

export interface AIWorldView {
  arena: Arena;
  units: UnitEntity[];
  crates: CrateEntity[];
  tanks: TankEntity[];
  activeBlueUnit: UnitEntity | null;
  blueOrder: SquadOrder;
  blueRecipe: RecipeType;
  moveUnitToward: (unit: UnitEntity, target: THREE.Vector3, dt: number, speedScale?: number) => void;
  pickupCrate: (unit: UnitEntity, crate: CrateEntity) => boolean;
  placeCarriedCrateOnPad: (unit: UnitEntity, recipe: RecipeType) => boolean;
  kickPad: (team: Team, kicker: UnitEntity) => boolean;
  fireUnit: (unit: UnitEntity, targetPos?: THREE.Vector3) => void;
  enterTank: (unit: UnitEntity, tank: TankEntity) => boolean;
}

export class AIController {
  private redRecipeCycle: RecipeType = 'UNIT';

  public updateUnit(unit: UnitEntity, dt: number, world: AIWorldView): void {
    if (!unit.alive || unit.ridingTank) return;

    const enemyTeam: Team = unit.team === 'blue' ? 'red' : 'blue';
    const ownBase = world.arena.bases[unit.team];
    const enemyBase = world.arena.bases[enemyTeam];
    const teamCount = world.units.filter((u) => u.alive && u.team === unit.team).length;

    // Pick desired recipe
    let desiredRecipe: RecipeType;
    if (unit.team === 'blue') {
      desiredRecipe = world.blueRecipe;
      if (desiredRecipe === 'UNIT' && teamCount >= MAX_UNITS_PER_TEAM) {
        desiredRecipe = 'TANK';
      }
    } else {
      if (teamCount < 3) {
        this.redRecipeCycle = 'UNIT';
      } else {
        this.redRecipeCycle = unit.id % 2 === 0 ? 'TANK' : 'HEAVY_GUN';
      }
      desiredRecipe = this.redRecipeCycle;
    }

    // Nearest enemy target (unit or base)
    const enemyUnits = world.units.filter((u) => u.alive && u.team === enemyTeam);
    let nearestEnemy: UnitEntity | null = null;
    let nearestEnemyDist = Infinity;
    for (const e of enemyUnits) {
      const d = unit.position.distanceTo(e.position);
      if (d < nearestEnemyDist) {
        nearestEnemyDist = d;
        nearestEnemy = e;
      }
    }

    // Self-defense / Attack priority
    const isAttackOrder =
      (unit.team === 'blue' && world.blueOrder === 'ATTACK') ||
      (unit.team === 'red' && unit.id % 2 === 1);

    // Try riding an empty friendly tank if in attack mode
    const emptyTank = world.tanks.find((t) => t.alive && t.team === unit.team && !t.driver);
    if (emptyTank && !unit.carryingCrate && unit.position.distanceTo(emptyTank.position) < 9) {
      unit.aiState = 'ATTACK_ENEMY';
      world.moveUnitToward(unit, emptyTank.position, dt);
      if (unit.position.distanceTo(emptyTank.position) < 2.2) {
        world.enterTank(unit, emptyTank);
      }
      return;
    }

    // If carrying a crate, always finish stacking unless ordered to full attack and enemy is right in face
    if (unit.carryingCrate && !ownBase.destroyed) {
      unit.aiState = 'STACK_PAD';
      const padPos = ownBase.padCenter;
      world.moveUnitToward(unit, padPos, dt);
      if (unit.position.distanceTo(padPos) < 2.6) {
        world.placeCarriedCrateOnPad(unit, desiredRecipe);
        const evalRes = world.arena.evaluatePadRecipe(unit.team);
        const shouldKick =
          (evalRes.outcome === 'UNIT' && teamCount < MAX_UNITS_PER_TEAM) ||
          evalRes.outcome === 'HEAVY_GUN' ||
          evalRes.outcome === 'TANK';
        if (shouldKick) {
          world.kickPad(unit.team, unit);
        }
      }
      return;
    }

    if (isAttackOrder) {
      unit.aiState = 'ATTACK_ENEMY';
      if (nearestEnemy) {
        if (nearestEnemyDist > 10.5) {
          world.moveUnitToward(unit, nearestEnemy.position, dt);
        } else {
          // Strafe lightly while firing
          const toEnemy = nearestEnemy.position.clone().sub(unit.position);
          unit.yaw = Math.atan2(toEnemy.x, toEnemy.z);
          world.fireUnit(unit, nearestEnemy.position);
        }
      } else if (!enemyBase.destroyed) {
        const distBase = unit.position.distanceTo(enemyBase.corePos);
        if (distBase > 11) {
          world.moveUnitToward(unit, enemyBase.corePos, dt);
        } else {
          const toBase = enemyBase.corePos.clone().sub(unit.position);
          unit.yaw = Math.atan2(toBase.x, toBase.z);
          world.fireUnit(unit, enemyBase.corePos);
        }
      }
      return;
    }

    // Opportunistic combat if enemy is close (< 9.5 units)
    if (nearestEnemy && nearestEnemyDist < 9.5) {
      unit.aiState = 'ATTACK_ENEMY';
      const toEnemy = nearestEnemy.position.clone().sub(unit.position);
      unit.yaw = Math.atan2(toEnemy.x, toEnemy.z);
      world.fireUnit(unit, nearestEnemy.position);
      return;
    }

    // Gather crates
    if (!ownBase.destroyed) {
      const freeCrates = world.crates.filter((c) => c.landed && !c.carriedBy);
      if (freeCrates.length > 0) {
        unit.aiState = 'GATHER_CRATES';
        let bestCrate = freeCrates[0];
        let bestScore = Infinity;
        for (const c of freeCrates) {
          const d = unit.position.distanceTo(c.position) - (c.kind === 'super' ? 4 : 0);
          if (d < bestScore) {
            bestScore = d;
            bestCrate = c;
          }
        }
        world.moveUnitToward(unit, bestCrate.position, dt);
        if (unit.position.distanceTo(bestCrate.position) < 1.8) {
          world.pickupCrate(unit, bestCrate);
        }
        return;
      }

      // Check if pad has a completed recipe ready to kick
      const evalRes = world.arena.evaluatePadRecipe(unit.team);
      if (
        (evalRes.outcome === 'UNIT' && teamCount < MAX_UNITS_PER_TEAM) ||
        evalRes.outcome === 'HEAVY_GUN' ||
        evalRes.outcome === 'TANK'
      ) {
        unit.aiState = 'STACK_PAD';
        world.moveUnitToward(unit, ownBase.padCenter, dt);
        if (unit.position.distanceTo(ownBase.padCenter) < 2.6) {
          world.kickPad(unit.team, unit);
        }
        return;
      }
    }

    // Fallback: follow player (for Blue) or march toward Blue base (for Red)
    if (unit.team === 'blue' && world.activeBlueUnit && world.activeBlueUnit.id !== unit.id) {
      unit.aiState = 'FOLLOW';
      const distPlayer = unit.position.distanceTo(world.activeBlueUnit.position);
      if (distPlayer > 5.0) {
        world.moveUnitToward(unit, world.activeBlueUnit.position, dt, 0.9);
      }
    } else if (!enemyBase.destroyed) {
      unit.aiState = 'ATTACK_ENEMY';
      const distBase = unit.position.distanceTo(enemyBase.corePos);
      if (distBase > 11) {
        world.moveUnitToward(unit, enemyBase.corePos, dt);
      } else {
        const toBase = enemyBase.corePos.clone().sub(unit.position);
        unit.yaw = Math.atan2(toBase.x, toBase.z);
        world.fireUnit(unit, enemyBase.corePos);
      }
    }
  }
}
