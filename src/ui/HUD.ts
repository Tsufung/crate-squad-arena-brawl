import { GameEngine } from '../game/GameEngine';
import { ARENA_HALF_W, HudSnapshot, PLAYER_VISION_RADIUS } from '../game/types';
import { showCrateRewardedAd } from '../sdk/AdService';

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
  private coinEl!: HTMLElement;
  private terrainTagEl!: HTMLElement;
  private bannerEl!: HTMLElement;
  private padBadgeEl!: HTMLElement;
  private ammoTextEl!: HTMLElement;
  private hpTextEl!: HTMLElement;
  private shieldTextEl!: HTMLElement;
  private starTextEl!: HTMLElement;

  private actionBtn!: HTMLButtonElement;
  private smashBtn!: HTMLButtonElement;
  private jumpBtn!: HTMLButtonElement;
  private skillBtn!: HTMLButtonElement;
  private rightCluster!: HTMLElement;

  private modalEl!: HTMLElement;
  private modalTitleEl!: HTMLElement;
  private modalSubEl!: HTMLElement;
  private adSupplyBtn!: HTMLButtonElement;
  private modalAdBtn!: HTMLButtonElement;
  private supplyCooldownUntil = 0;
  private matchAdClaimed = false;
  private lastResultState: HudSnapshot['matchResult'] = 'PLAYING';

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
      <!-- Top-left: Fog-of-War Radar + Base HP -->
      <div class="hud-top-left">
        <canvas id="radar-canvas" class="radar-canvas" width="92" height="92"></canvas>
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

      <!-- Top-center: Arcade Timer + Objective + Quick Orders -->
      <div class="hud-top-center">
        <div id="match-timer" class="arcade-timer">08:00</div>
        <div id="mission-obj" class="mission-pill">Đấu Sinh Tử</div>
        <div class="quick-cmd-row">
          <button id="btn-order" class="hud-pill-btn">Lệnh: Gom Thùng</button>
          <button id="btn-recipe" class="hud-pill-btn">Xây: Đồng Đội</button>
          <button id="btn-ad-supply" class="hud-pill-btn" style="background:linear-gradient(135deg,#f59e0b,#d97706);color:#111827;font-weight:800">📺 Tiếp Tế (AD)</button>
          <button id="btn-pause" class="hud-pill-btn">⏸ Menu / Shop</button>
        </div>
      </div>

      <!-- Top-right: Coins + Stars + Terrain Status + 4 Squad Pills -->
      <div class="hud-top-right">
        <div class="status-badges-col">
          <div id="coin-el" class="coin-hud-pill">🪙 300</div>
          <div id="terrain-tag" class="terrain-pill" style="display:none"></div>
          <div id="fps-el" class="fps-badge">60 FPS</div>
        </div>
        <div id="squad-slots" class="squad-pills-row"></div>
      </div>

      <div id="hud-banner" class="hud-banner" style="display:none"></div>

      <!-- Safe Left Touch Zone + Clamped Joystick -->
      <div id="joystick-zone" class="joystick-zone">
        <div id="joystick-base" class="joystick-base">
          <div id="joystick-knob" class="joystick-knob"></div>
        </div>
      </div>

      <!-- Weapon + Ammo & Power Stars -->
      <div class="classic-ammo-badge">
        <span class="ammo-icon">🔫</span>
        <span id="ammo-text">∞</span>
        <span id="star-text" class="star-mini">⭐0</span>
      </div>

      <!-- Heart HP + Shield -->
      <div class="classic-hp-badge">
        <span>❤️ <b id="hp-text">110</b></span>
        <span style="color:#38bdf8">🛡️ <b id="shield-text">30</b></span>
      </div>

      <div class="pc-controls-hint">
        <b>PC:</b> WASD Di chuyển • <b>Chuột Trái</b> Bắn/Nhặt/Đặt • <b>Chuột Phải</b> Mở Bệ/Đập Hộp • <b>Space</b> Nhảy • <b>E/Shift</b> Skill • <b>1-4/Q</b> Đổi quân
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
          <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
            <button id="btn-modal-ad" class="play-again-btn" style="background:linear-gradient(135deg,#f59e0b,#ea580c);color:#111827;font-weight:900">📺 x2 Xu (AD)</button>
            <button id="btn-play-again" class="play-again-btn">🔄 Chơi Lại</button>
            <button id="btn-to-menu" class="play-again-btn secondary">🛒 Về Sảnh / Mua Skin & Giáp</button>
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
    this.coinEl = this.container.querySelector('#coin-el')!;
    this.terrainTagEl = this.container.querySelector('#terrain-tag')!;
    this.bannerEl = this.container.querySelector('#hud-banner')!;
    this.padBadgeEl = this.container.querySelector('#pad-badge')!;
    this.ammoTextEl = this.container.querySelector('#ammo-text')!;
    this.hpTextEl = this.container.querySelector('#hp-text')!;
    this.shieldTextEl = this.container.querySelector('#shield-text')!;
    this.starTextEl = this.container.querySelector('#star-text')!;

    this.actionBtn = this.container.querySelector('#btn-action')!;
    this.smashBtn = this.container.querySelector('#btn-smash')!;
    this.jumpBtn = this.container.querySelector('#btn-jump')!;
    this.skillBtn = this.container.querySelector('#btn-skill')!;
    this.rightCluster = this.container.querySelector('#right-cluster')!;

    this.modalEl = this.container.querySelector('#result-modal')!;
    this.modalTitleEl = this.container.querySelector('#modal-title')!;
    this.modalSubEl = this.container.querySelector('#modal-sub')!;
    this.adSupplyBtn = this.container.querySelector('#btn-ad-supply')!;
    this.modalAdBtn = this.container.querySelector('#btn-modal-ad')!;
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

    this.adSupplyBtn.addEventListener('click', async () => {
      const now = Date.now();
      if (now < this.supplyCooldownUntil) return;
      this.engine.paused = true;
      const ok = await showCrateRewardedAd(
        'supply_super_crates',
        '🎁 +2 Thùng Xanh Siêu Cấp & Hồi 100% Máu + Giáp!'
      );
      this.engine.paused = false;
      if (ok) {
        this.supplyCooldownUntil = Date.now() + 30_000;
        this.engine.grantAdSupplyDrop();
      }
    });

    this.modalAdBtn.addEventListener('click', async () => {
      if (this.matchAdClaimed) return;
      if (this.lastResultState === 'VICTORY') {
        const ok = await showCrateRewardedAd('double_match_coins', '🪙 Nhân Đôi (x2) Xu Thưởng Trận Này!');
        if (ok) {
          this.matchAdClaimed = true;
          const bonus = this.engine.grantAdDoubleMatchCoins();
          this.modalAdBtn.textContent = `✅ Đã Nhận +${bonus} Xu!`;
          this.modalAdBtn.disabled = true;
        }
      } else if (this.lastResultState === 'DEFEAT') {
        const ok = await showCrateRewardedAd('second_wind_revive', '🛡️ Hồi Sinh & Khôi Phục 60% Căn Cứ!');
        if (ok) {
          this.matchAdClaimed = true;
          this.modalEl.classList.remove('visible');
          this.engine.grantAdSecondWind();
        }
      }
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

    const maxRadius = 40;
    const margin = 74;

    this.joyZone.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      if (this.joyPointerId !== null) return;
      this.joyPointerId = e.pointerId;
      this.joyZone.setPointerCapture(e.pointerId);

      if (this.engine.settings.joystickMode === 'FIXED') {
        const anchor = this.getSafeAnchor();
        this.joyOrigin = { ...anchor };
      } else {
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
    const mins = Math.floor(s.timeRemainingSec / 60);
    const secs = s.timeRemainingSec % 60;
    this.timerEl.textContent = `${mins}:${secs.toString().padStart(2, '0')}`;
    this.missionEl.textContent = s.missionObjectiveText;

    (this.container.querySelector('#p-team-lbl') as HTMLElement).textContent = `${s.playerTeamName} (${s.playerBaseHp})`;
    (this.container.querySelector('#e-team-lbl') as HTMLElement).textContent = `${s.enemyTeamName} (${s.enemyBaseHp})`;
    this.playerBaseFill.style.width = `${(s.playerBaseHp / s.playerBaseMaxHp) * 100}%`;
    this.playerBaseFill.style.background = s.playerColorCss;
    this.enemyBaseFill.style.width = `${(s.enemyBaseHp / s.enemyBaseMaxHp) * 100}%`;
    this.enemyBaseFill.style.background = s.enemyColorCss;

    this.padBadgeEl.textContent = `Bệ: ${s.padStatusText}`;

    this.orderBtn.textContent = s.squadOrder === 'GATHER' ? 'Lệnh: Gom Thùng' : 'Lệnh: Tấn Công!';
    this.orderBtn.classList.toggle('attack', s.squadOrder === 'ATTACK');

    this.recipeBtn.textContent =
      s.selectedRecipe === 'UNIT'
        ? 'Xây: Đồng Đội (2)'
        : s.selectedRecipe === 'HEAVY_GUN'
          ? 'Xây: Tên Lửa (4)'
          : 'Xây: Xe Tăng (8)';

    this.coinEl.textContent = `🪙 ${s.coinsTotal}`;
    if (s.inRiver) {
      this.terrainTagEl.style.display = 'block';
      this.terrainTagEl.textContent = '🌊 Lội sông: Chậm';
      this.terrainTagEl.style.color = '#7dd3fc';
    } else if (s.inBush) {
      this.terrainTagEl.style.display = 'block';
      this.terrainTagEl.textContent = '🌿 Bụi cỏ: Ẩn thân';
      this.terrainTagEl.style.color = '#86efac';
    } else {
      this.terrainTagEl.style.display = 'none';
    }

    this.fpsEl.style.display = s.showFps ? 'block' : 'none';
    this.fpsEl.textContent = `${s.fps} FPS`;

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

    this.ammoTextEl.textContent = s.activeUnitAmmo >= 900 ? '∞' : `${s.activeUnitAmmo}`;
    this.starTextEl.textContent = `⭐${s.powerStars}`;
    this.hpTextEl.textContent = `${Math.ceil(s.activeUnitHp)}`;
    this.shieldTextEl.textContent = `${Math.ceil(s.activeUnitShield)}`;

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

    if (s.bannerText) {
      this.bannerEl.style.display = 'block';
      this.bannerEl.textContent = s.bannerText;
    } else {
      this.bannerEl.style.display = 'none';
    }

    this.drawRadar(s);

    if (s.matchResult !== 'PLAYING') {
      this.modalEl.classList.add('visible');
      if (this.lastResultState === 'PLAYING') {
        this.matchAdClaimed = false;
        this.modalAdBtn.disabled = false;
      }
      this.lastResultState = s.matchResult;
      if (s.matchResult === 'VICTORY') {
        this.modalTitleEl.textContent = '🏆 CHIẾN THẮNG!';
        this.modalTitleEl.style.color = '#4ade80';
        if (!this.matchAdClaimed) this.modalAdBtn.textContent = '📺 x2 Xu Thưởng (AD)';
      } else {
        this.modalTitleEl.textContent = '💥 THẤT BẠI!';
        this.modalTitleEl.style.color = '#fb7185';
        if (!this.matchAdClaimed) this.modalAdBtn.textContent = '📺 Hồi Sinh Cứu Trận (AD)';
      }
      this.modalSubEl.textContent = s.resultReason;
    } else {
      this.lastResultState = 'PLAYING';
      this.modalEl.classList.remove('visible');
      const remSec = Math.ceil((this.supplyCooldownUntil - Date.now()) / 1000);
      if (remSec > 0) {
        this.adSupplyBtn.textContent = `📺 Tiếp Tế (${remSec}s)`;
        this.adSupplyBtn.disabled = true;
      } else {
        this.adSupplyBtn.textContent = '📺 Tiếp Tế (AD)';
        this.adSupplyBtn.disabled = false;
      }
    }
  }

  private drawRadar(s: HudSnapshot): void {
    const ctx = this.radarCtx;
    const w = 92;
    const h = 92;
    const cx = w / 2;
    const cy = h / 2;
    ctx.clearRect(0, 0, w, h);

    // Dark fog background inside radar
    ctx.fillStyle = 'rgba(10, 22, 36, 0.85)';
    ctx.beginPath();
    ctx.arc(cx, cy, 44, 0, Math.PI * 2);
    ctx.fill();

    // River lines on radar
    ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.fillRect(cx - 2, 4, 4, h - 8);

    // Highlight player's vision circle on radar!
    const playerDot = s.radarDots.find((d) => d.kind === 'player');
    if (playerDot) {
      const px = cx + playerDot.x * 38;
      const py = cy + playerDot.z * 34;
      const visR = (PLAYER_VISION_RADIUS / ARENA_HALF_W) * 38;
      ctx.fillStyle = 'rgba(34, 197, 94, 0.22)';
      ctx.beginPath();
      ctx.arc(px, py, visR, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 44, 0, Math.PI * 2);
    ctx.stroke();

    for (const d of s.radarDots) {
      const px = cx + d.x * 38;
      const py = cy + d.z * 34;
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
