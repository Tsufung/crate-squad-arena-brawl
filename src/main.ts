import './styles.css';
import { GameEngine } from './game/GameEngine';
import { HUD } from './ui/HUD';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const hudRoot = document.getElementById('hud-root') as HTMLElement;

let hud: HUD | null = null;
const engine = new GameEngine(canvas, (snapshot) => {
  hud?.update(snapshot);
});
hud = new HUD(hudRoot, engine);

engine.start();
