import { clearFrame, composite, createFrame, createFx } from './core/index.js';
import * as bigExplosion from './fx/explosions/big-explosion.js';
import * as plasmaExplosion from './fx/explosions/plasma-explosion.js';
import * as critHit from './fx/impacts/crit-hit.js';
import * as hitSpark from './fx/impacts/hit-spark.js';
import * as shatterDeath from './fx/spawn/shatter-death.js';

export { clearFrame, composite, createFrame, createFx };

export const CRATE_SQUAD_FX = {
  explosion: bigExplosion,
  plasma: plasmaExplosion,
  crit: critHit,
  spark: hitSpark,
  shatter: shatterDeath,
};
