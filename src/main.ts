import './styles.css';
import { GameEngine } from './game/GameEngine';
import { HUD } from './ui/HUD';
import { MenuSystem } from './ui/MenuSystem';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const hudRoot = document.getElementById('hud-root') as HTMLElement;

let hud: HUD | null = null;
let menus: MenuSystem | null = null;

const engine = new GameEngine(canvas, (snapshot) => {
  hud?.update(snapshot);
});

hud = new HUD(hudRoot, engine, () => {
  if (engine.inMenuDiorama) {
    menus?.showMainMenu();
  } else {
    menus?.showPauseMenu(() => {
      hud?.applySettingsLayout();
      hud?.setVisible(true);
    });
  }
});

engine.onRequestPause = () => {
  menus?.showPauseMenu(() => {
    hud?.applySettingsLayout();
    hud?.setVisible(true);
  });
};

menus = new MenuSystem(hudRoot, engine, () => {
  hud?.setVisible(true);
});

engine.startLoop();
