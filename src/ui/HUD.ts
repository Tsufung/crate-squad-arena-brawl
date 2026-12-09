import { GameEngine } from '../game/GameEngine';
import { HudSnapshot } from '../game/types';

export class HUD {
  private root: HTMLElement;
  private engine: GameEngine;

  private blueHpFill!: HTMLElement;
  private redHpFill!: HTMLElement;
  private blueHpText!: HTMLElement;
  private redHpText!: HTMLElement;
  private switchBtn!: HTMLButtonElement;
  private orderBtn!: HTMLButtonElement;
  private recipeBtn!: HTMLButtonElement;
  private muteBtn!: HTMLButtonElement;
  private fpsEl!: HTMLElement;
  private bannerEl!: HTMLElement;
  private unitStatusEl!: HTMLElement;
  private actionBtn!: HTMLButtonElement;
  private jumpBtn!: HTMLButtonElement;
  private modalEl!: HTMLElement;
  private modalTitleEl!: HTMLElement;
  private modalSubEl!: HTMLElement;

  private joyZone!: HTMLElement;
  private joyBase!: HTMLElement;
  private joyKnob!: HTMLElement;
  private joyPointerId: number | null = null;
  private joyCenter = { x: 0, y: 0 };

  constructor(root: HTMLElement, engine: GameEngine) {
    this.root = root;
    this.engine = engine;
    this.renderDOM();
    this.bindControls();
  }

  private renderDOM(): void {
    this.root.innerHTML = `
      <div class="hud-topbar">
        <div class="team-panel">
          <div class="team-header">
            <span style="color:#60a5fa">BLUE BASE</span>
            <span id="blue-hp-text">1000 | 2/4</span>
          </div>
          <div class="hp-track"><div id="blue-hp-fill" class="hp-fill-blue" style="width:100%"></div></div>
        </div>

        <div class="top-actions">
          <button id="btn-switch" class="hud-pill-btn">Switch Unit</button>
          <button id="btn-order" class="hud-pill-btn">Order: Gather</button>
          <button id="btn-recipe" class="hud-pill-btn">Build: Unit</button>
          <button id="btn-mute" class="hud-pill-btn">SFX: ON</button>
          <div id="fps-el" class="fps-badge">60 FPS</div>
        </div>

        <div class="team-panel">
          <div class="team-header">
            <span style="color:#fb7185">RED BASE</span>
            <span id="red-hp-text">1000 | 2/4</span>
          </div>
          <div class="hp-track"><div id="red-hp-fill" class="hp-fill-red" style="width:100%"></div></div>
        </div>
      </div>

      <div id="hud-banner" class="hud-banner" style="display:none"></div>

      <div id="joystick-zone" class="joystick-zone">
        <div id="joystick-base" class="joystick-base">
          <div id="joystick-knob" class="joystick-knob"></div>
        </div>
      </div>

      <div id="unit-status" class="unit-status-pill"></div>

      <div class="right-controls">
        <button id="btn-jump" class="touch-btn btn-jump">JUMP</button>
        <button id="btn-kick" class="touch-btn btn-kick">KICK</button>
        <button id="btn-action" class="touch-btn btn-action">FIRE</button>
      </div>

      <div id="result-modal" class="overlay-modal">
        <div class="overlay-card">
          <h2 id="modal-title" class="overlay-title">VICTORY!</h2>
          <p id="modal-sub" class="overlay-sub">Red Base Core destroyed.</p>
          <button id="btn-play-again" class="play-again-btn">Play Again</button>
        </div>
      </div>
    `;

    this.blueHpFill = this.root.querySelector('#blue-hp-fill')!;
    this.redHpFill = this.root.querySelector('#red-hp-fill')!;
    this.blueHpText = this.root.querySelector('#blue-hp-text')!;
    this.redHpText = this.root.querySelector('#red-hp-text')!;
    this.switchBtn = this.root.querySelector('#btn-switch')!;
    this.orderBtn = this.root.querySelector('#btn-order')!;
    this.recipeBtn = this.root.querySelector('#btn-recipe')!;
    this.muteBtn = this.root.querySelector('#btn-mute')!;
    this.fpsEl = this.root.querySelector('#fps-el')!;
    this.bannerEl = this.root.querySelector('#hud-banner')!;
    this.unitStatusEl = this.root.querySelector('#unit-status')!;
    this.actionBtn = this.root.querySelector('#btn-action')!;
    this.jumpBtn = this.root.querySelector('#btn-jump')!;
    this.modalEl = this.root.querySelector('#result-modal')!;
    this.modalTitleEl = this.root.querySelector('#modal-title')!;
    this.modalSubEl = this.root.querySelector('#modal-sub')!;
    this.joyZone = this.root.querySelector('#joystick-zone')!;
    this.joyBase = this.root.querySelector('#joystick-base')!;
    this.joyKnob = this.root.querySelector('#joystick-knob')!;
  }

  private bindControls(): void {
    this.switchBtn.addEventListener('click', () => this.engine.switchActiveUnit());
    this.orderBtn.addEventListener('click', () => this.engine.toggleSquadOrder());
    this.recipeBtn.addEventListener('click', () => this.engine.cycleRecipe());
    this.muteBtn.addEventListener('click', () => {
      this.engine.sfx.muted = !this.engine.sfx.muted;
      this.muteBtn.textContent = this.engine.sfx.muted ? 'SFX: OFF' : 'SFX: ON';
    });

    const playAgain = this.root.querySelector('#btn-play-again')!;
    playAgain.addEventListener('click', () => this.engine.resetMatch());

    // Multi-touch safe virtual joystick
    const maxRadius = 42;
    this.joyZone.addEventListener('pointerdown', (e) => {
      if (this.joyPointerId !== null) return;
      this.joyPointerId = e.pointerId;
      this.joyZone.setPointerCapture(e.pointerId);
      this.joyCenter = { x: e.clientX, y: e.clientY };
      this.joyBase.style.display = 'block';
      this.joyBase.style.left = `${e.clientX}px`;
      this.joyBase.style.top = `${e.clientY}px`;
      this.joyKnob.style.transform = 'translate(0px, 0px)';
    });

    this.joyZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.joyPointerId) return;
      const dx = e.clientX - this.joyCenter.x;
      const dy = e.clientY - this.joyCenter.y;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(maxRadius, dist);
      const nx = dist > 0 ? (dx / dist) * clamped : 0;
      const ny = dist > 0 ? (dy / dist) * clamped : 0;
      this.joyKnob.style.transform = `translate(${nx}px, ${ny}px)`;
      this.engine.setMoveInput(nx / maxRadius, ny / maxRadius);
    });

    const resetJoy = (e: PointerEvent) => {
      if (e.pointerId !== this.joyPointerId) return;
      this.joyPointerId = null;
      this.joyBase.style.display = 'none';
      this.joyKnob.style.transform = 'translate(0px, 0px)';
      this.engine.setMoveInput(0, 0);
    };
    this.joyZone.addEventListener('pointerup', resetJoy);
    this.joyZone.addEventListener('pointercancel', resetJoy);

    // Action, Kick, Jump touch buttons
    this.actionBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.engine.setActionHold(true);
    });
    const releaseAction = () => this.engine.setActionHold(false);
    this.actionBtn.addEventListener('pointerup', releaseAction);
    this.actionBtn.addEventListener('pointercancel', releaseAction);

    const kickBtn = this.root.querySelector('#btn-kick')!;
    kickBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.engine.triggerKick();
    });

    this.jumpBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.engine.triggerJump();
    });
  }

  public update(s: HudSnapshot): void {
    this.blueHpFill.style.width = `${(s.blueBaseHp / s.blueBaseMaxHp) * 100}%`;
    this.redHpFill.style.width = `${(s.redBaseHp / s.redBaseMaxHp) * 100}%`;
    this.blueHpText.textContent = `${s.blueBaseHp} | ${s.blueUnits}/${s.maxUnits}`;
    this.redHpText.textContent = `${s.redBaseHp} | ${s.redUnits}/${s.maxUnits}`;

    this.orderBtn.textContent = s.squadOrder === 'GATHER' ? 'Order: Gather' : 'Order: Attack';
    this.orderBtn.classList.toggle('attack', s.squadOrder === 'ATTACK');

    const recipeLabel =
      s.selectedRecipe === 'UNIT'
        ? 'Build: Unit'
        : s.selectedRecipe === 'HEAVY_GUN'
          ? 'Build: Heavy Gun'
          : 'Build: Tank';
    this.recipeBtn.textContent = recipeLabel;
    this.fpsEl.textContent = `${s.fps} FPS`;

    if (s.bannerText) {
      this.bannerEl.style.display = 'block';
      this.bannerEl.textContent = s.bannerText;
    } else {
      this.bannerEl.style.display = 'none';
    }

    const ammoStr = s.activeUnitWeapon === 'PISTOL' || s.isRidingTank ? 'INF' : `${s.activeUnitAmmo}`;
    this.unitStatusEl.innerHTML = `
      <span>HP: ${Math.ceil(s.activeUnitHp)}/${s.activeUnitMaxHp}</span>
      <span>WPN: ${s.activeUnitWeapon} (${ammoStr})</span>
      <span>PAD: ${s.padStatusText}</span>
    `;

    if (s.isRidingTank) {
      this.actionBtn.textContent = 'CANNON';
      this.jumpBtn.textContent = 'EXIT';
    } else if (s.isCarryingCrate) {
      this.actionBtn.textContent = s.nearOwnPad ? 'STACK' : 'DROP';
      this.jumpBtn.textContent = 'JUMP';
    } else if (s.nearCrate) {
      this.actionBtn.textContent = 'PICKUP';
      this.jumpBtn.textContent = 'JUMP';
    } else if (s.nearTank) {
      this.actionBtn.textContent = 'DRIVE';
      this.jumpBtn.textContent = 'JUMP';
    } else {
      this.actionBtn.textContent = 'FIRE';
      this.jumpBtn.textContent = 'JUMP';
    }

    if (s.matchResult !== 'PLAYING') {
      this.modalEl.classList.add('visible');
      if (s.matchResult === 'VICTORY') {
        this.modalTitleEl.textContent = 'VICTORY!';
        this.modalTitleEl.style.color = '#38bdf8';
        this.modalSubEl.textContent = 'Red Base Core and enemy squad eliminated!';
      } else {
        this.modalTitleEl.textContent = 'DEFEAT!';
        this.modalTitleEl.style.color = '#fb7185';
        this.modalSubEl.textContent = 'Your Base Core and squad were wiped out.';
      }
    } else {
      this.modalEl.classList.remove('visible');
    }
  }
}
