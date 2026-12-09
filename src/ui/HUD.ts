import { GameEngine } from '../game/GameEngine';
import { HudSnapshot } from '../game/types';

export class HUD {
  private container: HTMLElement;
  private engine: GameEngine;
  private onOpenPause: () => void;

  private radarCtx!: CanvasRenderingContext2D;
  private timerEl!: HTMLElement;
  private missionEl!: HTMLElement;
  private playerBaseFill!: HTMLElement;
  private enemyBaseFill!: HTMLElement;
  private squadSlotsEl!: HTMLElement;
  private orderBtn!: HTMLButtonElement;
  private recipeBtn!: HTMLButtonElement;
  private fpsEl!: HTMLElement;
  private bannerEl!: HTMLElement;
  private padBadgeEl!: HTMLElement;
  private ammoTextEl!: HTMLElement;
  private hpTextEl!: HTMLElement;

  private actionBtn!: HTMLButtonElement;
  private smashBtn!: HTMLButtonElement;
  private jumpBtn!: HTMLButtonElement;
  private skillBtn!: HTMLButtonElement;
  private rightCluster!: HTMLElement;

  private modalEl!: HTMLElement;
  private modalTitleEl!: HTMLElement;
  private modalSubEl!: HTMLElement;

  private joyZone!: HTMLElement;
  private joyBase!: HTMLElement;
  private joyKnob!: HTMLElement;
  private joyPointerId: number | null = null;
  private joyOrigin = { x: 96, y: 0 };

  constructor(root: HTMLElement, engine: GameEngine, onOpenPause: () => void) {
    this.engine = engine;
    this.onOpenPause = onOpenPause;
    this.container = document.createElement('div');
    this.container.className = 'ingame-hud';
    this.container.style.display = 'none';
    root.appendChild(this.container);

    this.renderDOM();
    this.bindControls();
  }

  public setVisible(visible: boolean): void {
    this.container.style.display = visible ? 'block' : 'none';
    this.applySettingsLayout();
  }

  public applySettingsLayout(): void {
    const large = this.engine.settings.buttonScale === 'LARGE';
    this.rightCluster.classList.toggle('scale-large', large);
    this.resetJoystickToAnchor();
  }

  private getSafeAnchor(): { x: number; y: number } {
    // Firmly anchored inside bottom-left safe area — NEVER below screen edge!
    return {
      x: 96,
      y: Math.max(120, window.innerHeight - 96),
    };
  }

  private resetJoystickToAnchor(): void {
    const anchor = this.getSafeAnchor();
    this.joyOrigin = { ...anchor };
    this.joyBase.style.left = `${anchor.x}px`;
    this.joyBase.style.top = `${anchor.y}px`;
    this.joyKnob.style.transform = 'translate(0px, 0px)';
  }

  private renderDOM(): void {
    this.container.innerHTML = `
      <!-- Top-left: Classic Radar + Base HP -->
      <div class="hud-top-left">
        <canvas id="radar-canvas" class="radar-canvas" width="88" height="88"></canvas>
        <div class="bases-mini-col">
          <div class="mini-base-bar">
            <span id="p-team-lbl">ĐỘI XANH</span>
            <div class="hp-track"><div id="p-base-fill" class="hp-fill" style="width:100%"></div></div>
          </div>
          <div class="mini-base-bar">
            <span id="e-team-lbl">ĐỘI ĐỎ</span>
            <div class="hp-track"><div id="e-base-fill" class="hp-fill" style="width:100%"></div></div>
          </div>
          <div id="pad-badge" class="pad-status-mini">Bệ: Trống (0/8)</div>
        </div>
      </div>

      <!-- Top-center: Classic Arcade Timer + Quick Orders -->
      <div class="hud-top-center">
        <div id="match-timer" class="arcade-timer">10:00</div>
        <div id="mission-obj" class="mission-pill">Phá nhà địch</div>
        <div class="quick-cmd-row">
          <button id="btn-order" class="hud-pill-btn">Lệnh: Gom Thùng</button>
          <button id="btn-recipe" class="hud-pill-btn">Xây: Đồng Đội</button>
          <button id="btn-pause" class="hud-pill-btn">⏸ Menu</button>
        </div>
      </div>

      <!-- Top-right: Classic 4 Buddy Pills + FPS -->
      <div class="hud-top-right">
        <div id="fps-el" class="fps-badge">60 FPS</div>
        <div id="squad-slots" class="squad-pills-row"></div>
      </div>

      <div id="hud-banner" class="hud-banner" style="display:none"></div>

      <!-- Safe Left Touch Zone + Always-Visible Clamped Joystick -->
      <div id="joystick-zone" class="joystick-zone">
        <div id="joystick-base" class="joystick-base">
          <div id="joystick-knob" class="joystick-knob"></div>
        </div>
      </div>

      <!-- Classic Bottom-Left Bullet Counter (right beside joystick, never under it) -->
      <div class="classic-ammo-badge">
        <span class="ammo-icon">🔫</span>
        <span id="ammo-text">∞</span>
      </div>

      <!-- Classic Bottom-Right Heart HP + 4 Clear Action Buttons -->
      <div class="classic-hp-badge">
        <span class="heart-icon">❤️</span>
        <span id="hp-text">110</span>
      </div>

      <div id="right-cluster" class="right-controls">
        <button id="btn-skill" class="touch-btn btn-skill">XẢ ĐẠN</button>
        <button id="btn-jump" class="touch-btn btn-jump">NHẢY</button>
        <button id="btn-smash" class="touch-btn btn-kick">ĐÁ ĐẬP</button>
        <button id="btn-action" class="touch-btn btn-action">BẮN</button>
      </div>

      <div id="result-modal" class="overlay-modal">
        <div class="overlay-card">
          <h2 id="modal-title" class="overlay-title">CHIẾN THẮNG!</h2>
          <p id="modal-sub" class="overlay-sub"></p>
          <div style="display:flex;gap:10px;justify-content:center">
            <button id="btn-play-again" class="play-again-btn">🔄 Chơi Lại</button>
            <button id="btn-to-menu" class="play-again-btn secondary">🏠 Menu Chính</button>
          </div>
        </div>
      </div>
    `;

    const radarCanvas = this.container.querySelector('#radar-canvas') as HTMLCanvasElement;
    this.radarCtx = radarCanvas.getContext('2d')!;
    this.timerEl = this.container.querySelector('#match-timer')!;
    this.missionEl = this.container.querySelector('#mission-obj')!;
    this.playerBaseFill = this.container.querySelector('#p-base-fill')!;
    this.enemyBaseFill = this.container.querySelector('#e-base-fill')!;
    this.squadSlotsEl = this.container.querySelector('#squad-slots')!;
    this.orderBtn = this.container.querySelector('#btn-order')!;
    this.recipeBtn = this.container.querySelector('#btn-recipe')!;
    this.fpsEl = this.container.querySelector('#fps-el')!;
    this.bannerEl = this.container.querySelector('#hud-banner')!;
    this.padBadgeEl = this.container.querySelector('#pad-badge')!;
    this.ammoTextEl = this.container.querySelector('#ammo-text')!;
    this.hpTextEl = this.container.querySelector('#hp-text')!;

    this.actionBtn = this.container.querySelector('#btn-action')!;
    this.smashBtn = this.container.querySelector('#btn-smash')!;
    this.jumpBtn = this.container.querySelector('#btn-jump')!;
    this.skillBtn = this.container.querySelector('#btn-skill')!;
    this.rightCluster = this.container.querySelector('#right-cluster')!;

    this.modalEl = this.container.querySelector('#result-modal')!;
    this.modalTitleEl = this.container.querySelector('#modal-title')!;
    this.modalSubEl = this.container.querySelector('#modal-sub')!;
    this.joyZone = this.container.querySelector('#joystick-zone')!;
    this.joyBase = this.container.querySelector('#joystick-base')!;
    this.joyKnob = this.container.querySelector('#joystick-knob')!;

    this.resetJoystickToAnchor();
    window.addEventListener('resize', () => this.resetJoystickToAnchor());
  }

  private bindControls(): void {
    this.orderBtn.addEventListener('click', () => this.engine.toggleSquadOrder());
    this.recipeBtn.addEventListener('click', () => this.engine.cycleRecipe());
    this.container.querySelector('#btn-pause')!.addEventListener('click', () => {
      this.engine.sfx.playClick();
      this.onOpenPause();
    });

    this.container.querySelector('#btn-play-again')!.addEventListener('click', () => {
      this.engine.sfx.playClick();
      this.engine.startMatch();
    });
    this.container.querySelector('#btn-to-menu')!.addEventListener('click', () => {
      this.engine.sfx.playClick();
      this.setVisible(false);
      this.engine.returnToMainMenu();
      this.onOpenPause();
    });

    // Safe Fixed / Clamped Joystick — NEVER slips below screen!
    const maxRadius = 40;
    const margin = 74;

    this.joyZone.addEventListener('pointerdown', (e) => {
      if (this.joyPointerId !== null) return;
      this.joyPointerId = e.pointerId;
      this.joyZone.setPointerCapture(e.pointerId);

      if (this.engine.settings.joystickMode === 'FIXED') {
        const anchor = this.getSafeAnchor();
        this.joyOrigin = { ...anchor };
      } else {
        // Clamped strictly within safe screen margins so circle + knob are 100% visible!
        const cx = Math.max(margin, Math.min(window.innerWidth * 0.38, e.clientX));
        const cy = Math.max(110, Math.min(window.innerHeight - margin, e.clientY));
        this.joyOrigin = { x: cx, y: cy };
      }

      this.joyBase.style.left = `${this.joyOrigin.x}px`;
      this.joyBase.style.top = `${this.joyOrigin.y}px`;
      this.updateJoystickMove(e.clientX, e.clientY, maxRadius);
    });

    this.joyZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.joyPointerId) return;
      this.updateJoystickMove(e.clientX, e.clientY, maxRadius);
    });

    const releaseJoy = (e: PointerEvent) => {
      if (e.pointerId !== this.joyPointerId) return;
      this.joyPointerId = null;
      this.engine.setMoveInput(0, 0);
      this.resetJoystickToAnchor();
    };
    this.joyZone.addEventListener('pointerup', releaseJoy);
    this.joyZone.addEventListener('pointercancel', releaseJoy);

    // 4 Action Buttons
    this.actionBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.engine.setActionHold(true);
    });
    const releaseAction = () => this.engine.setActionHold(false);
    this.actionBtn.addEventListener('pointerup', releaseAction);
    this.actionBtn.addEventListener('pointercancel', releaseAction);

    this.smashBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.engine.triggerSmashOrOpen();
    });

    this.jumpBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.engine.triggerJump();
    });

    this.skillBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.engine.triggerSkill();
    });
  }

  private updateJoystickMove(clientX: number, clientY: number, maxRadius: number): void {
    const dx = clientX - this.joyOrigin.x;
    const dy = clientY - this.joyOrigin.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxRadius, dist);
    const nx = dist > 0 ? (dx / dist) * clamped : 0;
    const ny = dist > 0 ? (dy / dist) * clamped : 0;
    this.joyKnob.style.transform = `translate(${nx}px, ${ny}px)`;
    this.engine.setMoveInput(nx / maxRadius, ny / maxRadius);
  }

  public update(s: HudSnapshot): void {
    // Timer
    const mins = Math.floor(s.timeRemainingSec / 60);
    const secs = s.timeRemainingSec % 60;
    this.timerEl.textContent = `${mins}:${secs.toString().padStart(2, '0')}`;
    this.missionEl.textContent = s.missionObjectiveText;

    // Base bars
    (this.container.querySelector('#p-team-lbl') as HTMLElement).textContent = `${s.playerTeamName} (${s.playerBaseHp})`;
    (this.container.querySelector('#e-team-lbl') as HTMLElement).textContent = `${s.enemyTeamName} (${s.enemyBaseHp})`;
    this.playerBaseFill.style.width = `${(s.playerBaseHp / s.playerBaseMaxHp) * 100}%`;
    this.playerBaseFill.style.background = s.playerColorCss;
    this.enemyBaseFill.style.width = `${(s.enemyBaseHp / s.enemyBaseMaxHp) * 100}%`;
    this.enemyBaseFill.style.background = s.enemyColorCss;

    this.padBadgeEl.textContent = `Bệ: ${s.padStatusText}`;

    // Orders & Recipes
    this.orderBtn.textContent = s.squadOrder === 'GATHER' ? 'Lệnh: Gom Thùng' : 'Lệnh: Tấn Công!';
    this.orderBtn.classList.toggle('attack', s.squadOrder === 'ATTACK');

    this.recipeBtn.textContent =
      s.selectedRecipe === 'UNIT'
        ? 'Xây: Đồng Đội (2)'
        : s.selectedRecipe === 'HEAVY_GUN'
          ? 'Xây: Tên Lửa (4)'
          : 'Xây: Xe Tăng (8)';

    this.fpsEl.style.display = s.showFps ? 'block' : 'none';
    this.fpsEl.textContent = `${s.fps} FPS`;

    // Classic Top-Right Buddy Pills (tap to switch!)
    const pillsHtml = s.squadSlots
      .map(
        (sl, idx) => `
      <div class="buddy-pill ${sl.isActive ? 'active' : ''}" data-uid="${sl.id}" title="Đổi sang #${idx + 1}">
        <div class="buddy-fill" style="height:${Math.round(sl.hpRatio * 100)}%;background:${s.playerColorCss}"></div>
        <span class="buddy-icon">${sl.inTank ? '🚜' : sl.carrying ? '📦' : idx + 1}</span>
      </div>
    `
      )
      .join('');
    if (this.squadSlotsEl.dataset.sig !== pillsHtml) {
      this.squadSlotsEl.dataset.sig = pillsHtml;
      this.squadSlotsEl.innerHTML = pillsHtml;
      this.squadSlotsEl.querySelectorAll('.buddy-pill').forEach((el) => {
        el.addEventListener('pointerdown', (ev) => {
          ev.stopPropagation();
          const uid = Number((el as HTMLElement).dataset.uid);
          this.engine.switchActiveUnit(uid);
        });
      });
    }

    // Ammo & Heart HP
    this.ammoTextEl.textContent = s.activeUnitAmmo >= 900 ? '∞' : `${s.activeUnitAmmo}`;
    this.hpTextEl.textContent = `${Math.ceil(s.activeUnitHp)}`;

    // Dynamic clear Vietnamese Button Labels
    this.actionBtn.textContent = s.actionBtnLabel;
    this.smashBtn.textContent = s.smashBtnLabel;
    this.jumpBtn.textContent = s.jumpBtnLabel;

    if (s.skillCooldownLeft > 0.05) {
      this.skillBtn.textContent = `${Math.ceil(s.skillCooldownLeft)}s`;
      this.skillBtn.classList.add('cooling');
    } else {
      this.skillBtn.textContent = s.skillLabel;
      this.skillBtn.classList.remove('cooling');
    }

    // Banner
    if (s.bannerText) {
      this.bannerEl.style.display = 'block';
      this.bannerEl.textContent = s.bannerText;
    } else {
      this.bannerEl.style.display = 'none';
    }

    // Draw circular radar minimap
    this.drawRadar(s);

    // Victory / Defeat modal
    if (s.matchResult !== 'PLAYING') {
      this.modalEl.classList.add('visible');
      if (s.matchResult === 'VICTORY') {
        this.modalTitleEl.textContent = '🏆 CHIẾN THẮNG!';
        this.modalTitleEl.style.color = '#4ade80';
      } else {
        this.modalTitleEl.textContent = '💥 THẤT BẠI!';
        this.modalTitleEl.style.color = '#fb7185';
      }
      this.modalSubEl.textContent = s.resultReason;
    } else {
      this.modalEl.classList.remove('visible');
    }
  }

  private drawRadar(s: HudSnapshot): void {
    const ctx = this.radarCtx;
    const w = 88;
    const h = 88;
    const cx = w / 2;
    const cy = h / 2;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = 'rgba(6, 46, 18, 0.72)';
    ctx.beginPath();
    ctx.arc(cx, cy, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // River line
    ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.fillRect(cx - 2, 4, 4, h - 8);

    for (const d of s.radarDots) {
      const px = cx + d.x * 36;
      const py = cy + d.z * 32;
      if (d.kind === 'player') {
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(px - 3, py - 3, 6, 6);
      } else if (d.kind === 'ally') {
        ctx.fillStyle = '#60a5fa';
        ctx.fillRect(px - 2.5, py - 2.5, 5, 5);
      } else if (d.kind === 'enemy') {
        ctx.fillStyle = '#f87171';
        ctx.fillRect(px - 2.5, py - 2.5, 5, 5);
      } else if (d.kind === 'super') {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(px - 2, py - 2, 4, 4);
      } else if (d.kind === 'objective') {
        ctx.fillStyle = '#facc15';
        ctx.fillRect(px - 2.5, py - 2.5, 5, 5);
      } else {
        ctx.fillStyle = '#fb923c';
        ctx.fillRect(px - 1.5, py - 1.5, 3, 3);
      }
    }
  }
}
