import * as THREE from 'three';
import { Arena } from './Arena';
import { CrateEntity, GiftBoxEntity, TankEntity, UnitEntity } from './Entities';
import { MAX_UNITS_PER_TEAM, PLAYER_VISION_RADIUS, RecipeType, SquadOrder, Team } from './types';

export interface AIWorldView {
  arena: Arena;
  units: UnitEntity[];
  crates: CrateEntity[];
  giftBoxes: GiftBoxEntity[];
  tanks: TankEntity[];
  activePlayerUnit: UnitEntity | null;
  playerOrder: SquadOrder;
  playerRecipe: RecipeType;
  moveUnitToward: (unit: UnitEntity, target: THREE.Vector3, dt: number, speedScale?: number) => void;
  pickupCrate: (unit: UnitEntity, crate: CrateEntity) => boolean;
  placeCarriedCrateOnPad: (unit: UnitEntity, recipe: RecipeType) => boolean;
  kickPad: (team: Team, kicker: UnitEntity) => boolean;
  fireUnit: (unit: UnitEntity, targetPos?: THREE.Vector3) => void;
  enterTank: (unit: UnitEntity, tank: TankEntity) => boolean;
  jumpUnit: (unit: UnitEntity) => void;
}

export class AIController {
  public updateUnit(unit: UnitEntity, dt: number, world: AIWorldView): void {
    if (!unit.alive) return;

    const enemyTeam: Team = unit.team === 'player' ? 'enemy' : 'player';
    const ownBase = world.arena.bases[unit.team];
    const enemyBase = world.arena.bases[enemyTeam];
    const teamCount = world.units.filter((u) => u.alive && u.team === unit.team).length;

    if (unit.ridingTank) {
      const tank = unit.ridingTank;
      const target = this.findVisibleEnemyOrBase(unit.position, enemyTeam, world);
      if (target) {
        const d = tank.position.distanceTo(target);
        if (d > 12) {
          const dir = target.clone().sub(tank.position).setY(0).normalize();
          const riverMul = world.arena.isInRiver(tank.position.x, tank.position.z, tank.position.y) ? 0.6 : 1.0;
          tank.position.x += dir.x * tank.speed * riverMul * dt;
          tank.position.z += dir.z * tank.speed * riverMul * dt;
          tank.yaw = Math.atan2(dir.x, dir.z);
          world.arena.resolveMovementAndSupport(tank.position, 1.3, tank.position.y);
          unit.position.copy(tank.position);
        } else {
          const dir = target.clone().sub(tank.position);
          tank.yaw = Math.atan2(dir.x, dir.z);
          world.fireUnit(unit, target);
        }
      }
      return;
    }

    let desiredRecipe: RecipeType;
    if (unit.team === 'player') {
      desiredRecipe = world.playerRecipe;
      if (desiredRecipe === 'UNIT' && teamCount >= MAX_UNITS_PER_TEAM) {
        desiredRecipe = 'TANK';
      }
    } else {
      if (teamCount < 3) desiredRecipe = 'UNIT';
      else desiredRecipe = unit.id % 2 === 0 ? 'TANK' : 'HEAVY_GUN';
    }

    // Bots also respect Vision Radius + Bush Stealth!
    let nearestEnemy: UnitEntity | null = null;
    let nearestEnemyDist = Infinity;
    for (const e of world.units) {
      if (!e.alive || e.team !== enemyTeam) continue;
      const d = unit.position.distanceTo(e.position);
      const inBush = world.arena.isInsideStealthBush(e.position.x, e.position.z);
      const sightRange = inBush ? 6.2 : PLAYER_VISION_RADIUS;
      if (d <= sightRange && d < nearestEnemyDist) {
        nearestEnemyDist = d;
        nearestEnemy = e;
      }
    }

    const isAttackOrder =
      (unit.team === 'player' && world.playerOrder === 'ATTACK') ||
      (unit.team === 'enemy' && (teamCount >= 3 || unit.id % 2 === 1));

    const emptyTank = world.tanks.find((t) => t.alive && t.team === unit.team && !t.driver);
    if (emptyTank && !unit.carryingCrate && unit.position.distanceTo(emptyTank.position) < 12) {
      unit.aiState = 'ATTACK_ENEMY';
      world.moveUnitToward(unit, emptyTank.position, dt);
      if (unit.position.distanceTo(emptyTank.position) < 2.3) {
        world.enterTank(unit, emptyTank);
      }
      return;
    }

    if (unit.carryingCrate && !ownBase.destroyed) {
      unit.aiState = 'STACK_PAD';
      world.moveUnitToward(unit, ownBase.padCenter, dt);
      if (unit.position.distanceTo(ownBase.padCenter) < 2.8) {
        world.placeCarriedCrateOnPad(unit, desiredRecipe);
        const evalRes = world.arena.evaluatePadRecipe(unit.team, teamCount);
        const readyToOpen =
          (desiredRecipe === 'UNIT' && evalRes.outcome === 'UNIT') ||
          (desiredRecipe === 'HEAVY_GUN' && evalRes.crateCount >= 4) ||
          (desiredRecipe === 'TANK' && evalRes.outcome === 'TANK');
        if (readyToOpen) {
          world.kickPad(unit.team, unit);
        }
      }
      return;
    }

    // Shoot visible enemy in combat range
    if (nearestEnemy && nearestEnemyDist < 12.0) {
      unit.aiState = 'ATTACK_ENEMY';
      if (nearestEnemyDist > 9.5) {
        world.moveUnitToward(unit, nearestEnemy.position, dt);
      }
      const toEnemy = nearestEnemy.position.clone().sub(unit.position);
      unit.yaw = Math.atan2(toEnemy.x, toEnemy.z);
      world.fireUnit(unit, nearestEnemy.position);
      return;
    }

    if (isAttackOrder) {
      unit.aiState = 'ATTACK_ENEMY';
      const target = nearestEnemy
        ? nearestEnemy.position
        : !enemyBase.destroyed
          ? enemyBase.corePos
          : new THREE.Vector3(0, 0, 0);
      const d = unit.position.distanceTo(target);
      if (d > 11.5) {
        world.moveUnitToward(unit, target, dt);
        if (Math.random() < 0.015) world.jumpUnit(unit);
      } else {
        const toTarget = target.clone().sub(unit.position);
        unit.yaw = Math.atan2(toTarget.x, toTarget.z);
        world.fireUnit(unit, target);
      }
      return;
    }

    // Shoot nearby Thetan Gift Box if close!
    const nearBox = world.giftBoxes.find((gb) => unit.position.distanceTo(gb.position) < 8.5);
    if (nearBox) {
      const toBox = nearBox.position.clone().sub(unit.position);
      unit.yaw = Math.atan2(toBox.x, toBox.z);
      world.fireUnit(unit, nearBox.position);
      return;
    }

    if (!ownBase.destroyed) {
      const freeCrates = world.crates.filter((c) => c.landed && !c.carriedBy);
      if (freeCrates.length > 0) {
        unit.aiState = 'GATHER_CRATES';
        let bestCrate = freeCrates[0];
        let bestScore = Infinity;
        for (const c of freeCrates) {
          const d = unit.position.distanceTo(c.position) - (c.kind === 'super' ? 6 : 0);
          if (d < bestScore) {
            bestScore = d;
            bestCrate = c;
          }
        }
        if (bestCrate.position.y > unit.position.y + 0.4 && unit.position.distanceTo(bestCrate.position) < 5.5) {
          world.jumpUnit(unit);
        }
        world.moveUnitToward(unit, bestCrate.position, dt);
        if (unit.position.distanceTo(bestCrate.position) < 2.1) {
          world.pickupCrate(unit, bestCrate);
        }
        return;
      }
    }

    if (unit.team === 'player' && world.activePlayerUnit && world.activePlayerUnit.id !== unit.id) {
      unit.aiState = 'FOLLOW';
      if (unit.position.distanceTo(world.activePlayerUnit.position) > 5.5) {
        world.moveUnitToward(unit, world.activePlayerUnit.position, dt, 0.94);
      }
    } else if (!enemyBase.destroyed) {
      unit.aiState = 'ATTACK_ENEMY';
      world.moveUnitToward(unit, enemyBase.corePos, dt);
    }
  }

  private findVisibleEnemyOrBase(
    from: THREE.Vector3,
    enemyTeam: Team,
    world: AIWorldView
  ): THREE.Vector3 | null {
    let best: THREE.Vector3 | null = null;
    let bestD = PLAYER_VISION_RADIUS;
    for (const u of world.units) {
      if (u.alive && u.team === enemyTeam) {
        const inBush = world.arena.isInsideStealthBush(u.position.x, u.position.z);
        const d = from.distanceTo(u.position);
        if (d < (inBush ? 6.2 : bestD)) {
          bestD = d;
          best = u.position;
        }
      }
    }
    if (!best) {
      const eb = world.arena.bases[enemyTeam];
      if (!eb.destroyed) return eb.corePos;
    }
    return best;
  }
}
