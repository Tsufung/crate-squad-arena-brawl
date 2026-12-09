import { GameEngine } from '../game/GameEngine';
import {
  CAMPAIGN_MISSIONS,
  CampaignMission,
  HERO_SPECS,
  HeroId,
  TEAM_PALETTES,
  TeamPaletteId,
} from '../game/types';

export class MenuSystem {
  private container: HTMLElement;
  private engine: GameEngine;
  private onMatchStart: () => void;

  private selectedMission: CampaignMission = CAMPAIGN_MISSIONS[0];
  private selectedTeam: TeamPaletteId = 'blue';
  private selectedHero: HeroId = 'commando';

  constructor(root: HTMLElement, engine: GameEngine, onMatchStart: () => void) {
    this.engine = engine;
    this.onMatchStart = onMatchStart;
    this.container = document.createElement('div');
    this.container.className = 'menu-overlay';
    root.appendChild(this.container);
    this.showMainMenu();
  }

  public showMainMenu(): void {
    this.container.style.display = 'flex';
    this.engine.returnToMainMenu();

    this.container.innerHTML = `
      <div class="menu-card main-title-card">
        <div class="game-logo-badge">3D TACTICAL CRATE BRAWLER</div>
        <h1 class="game-title">CRATE SQUAD</h1>
        <p class="game-subtitle">Nhặt thùng • Ghép bệ 2x2x2 • Gọi đồng đội & Lái Xe Tăng!</p>

        <div class="menu-btn-stack">
          <button id="m-quick" class="menu-btn primary">▶ BẮT ĐẦU NHANH (START)</button>
          <button id="m-campaign" class="menu-btn accent">🗺 CHIẾN DỊCH (CAMPAIGN)</button>
          <button id="m-multi" class="menu-btn disabled-look">🌐 MULTIPLAYER <span class="soon-tag">SOON</span></button>
          <button id="m-settings" class="menu-btn">⚙ CÀI ĐẶT (SETTINGS)</button>
          <button id="m-guide" class="menu-btn">📖 CÁCH CHƠI & CÔNG THỨC BỆ</button>
        </div>
      </div>
    `;

    this.container.querySelector('#m-quick')!.addEventListener('click', () => {
      this.engine.sfx.playClick();
      this.selectedMission = CAMPAIGN_MISSIONS[0];
      this.showLoadoutScreen();
    });
    this.container.querySelector('#m-campaign')!.addEventListener('click', () => {
      this.engine.sfx.playClick();
      this.showCampaignScreen();
    });
    this.container.querySelector('#m-multi')!.addEventListener('click', () => {
      this.engine.sfx.playClick();
      this.showMultiplayerSoon();
    });
    this.container.querySelector('#m-settings')!.addEventListener('click', () => {
      this.engine.sfx.playClick();
      this.showSettingsModal(() => this.showMainMenu());
    });
    this.container.querySelector('#m-guide')!.addEventListener('click', () => {
      this.engine.sfx.playClick();
      this.showGuideModal();
    });
  }

  private showCampaignScreen(): void {
    const cards = CAMPAIGN_MISSIONS.map(
      (m) => `
      <div class="mission-item ${this.selectedMission.id === m.id ? 'selected' : ''}" data-mid="${m.id}">
        <div class="mission-title">${m.titleVi}</div>
        <div class="mission-desc">${m.descVi}</div>
      </div>
    `
    ).join('');

    this.container.innerHTML = `
      <div class="menu-card wide-card">
        <h2 class="section-heading">🗺 CHỌN MÀN CHIẾN DỊCH (CAMPAIGN)</h2>
        <div class="mission-grid">${cards}</div>
        <div class="menu-footer-row">
          <button id="c-back" class="menu-btn">← Quay lại</button>
          <button id="c-next" class="menu-btn primary">Tiếp tục: Chọn Đội & Nhân vật →</button>
        </div>
      </div>
    `;

    this.container.querySelectorAll('.mission-item').forEach((el) => {
      el.addEventListener('click', () => {
        const id = (el as HTMLElement).dataset.mid;
        const found = CAMPAIGN_MISSIONS.find((x) => x.id === id);
        if (found) {
          this.selectedMission = found;
          this.engine.sfx.playClick();
          this.showCampaignScreen();
        }
      });
    });

    this.container.querySelector('#c-back')!.addEventListener('click', () => {
      this.engine.sfx.playClick();
      this.showMainMenu();
    });
    this.container.querySelector('#c-next')!.addEventListener('click', () => {
      this.engine.sfx.playClick();
      this.showLoadoutScreen();
    });
  }

  private showLoadoutScreen(): void {
    const teamsHtml = (Object.keys(TEAM_PALETTES) as TeamPaletteId[])
      .map((tid) => {
        const t = TEAM_PALETTES[tid];
        return `
          <button class="team-chip ${this.selectedTeam === tid ? 'selected' : ''}" data-tid="${tid}" style="--tcolor:${t.cssBg}">
            <span class="color-dot" style="background:${t.cssBg}"></span>
            ${t.nameVi}
          </button>
        `;
      })
      .join('');

    const heroesHtml = (Object.keys(HERO_SPECS) as HeroId[])
      .map((hid) => {
        const h = HERO_SPECS[hid];
        return `
          <div class="hero-card ${this.selectedHero === hid ? 'selected' : ''}" data-hid="${hid}">
            <div class="hero-name">${h.nameVi} <span class="skill-pill">Skill: ${h.skillNameVi}</span></div>
            <div class="hero-desc">${h.descVi}</div>
          </div>
        `;
      })
      .join('');

    this.container.innerHTML = `
      <div class="menu-card wide-card">
        <h2 class="section-heading">⚔ CHỌN ĐỘI & NHÂN VẬT (${this.selectedMission.titleVi})</h2>
        <div class="sub-label">1. Chọn Màu Đội:</div>
        <div class="team-row">${teamsHtml}</div>
        <div class="sub-label">2. Chọn Nhân vật & Kỹ năng chủ động:</div>
        <div class="hero-grid">${heroesHtml}</div>
        <div class="menu-footer-row">
          <button id="l-back" class="menu-btn">← Quay lại</button>
          <button id="l-fight" class="menu-btn primary">🔥 VÀO TRẬN CHIẾN!</button>
        </div>
      </div>
    `;

    this.container.querySelectorAll('.team-chip').forEach((el) => {
      el.addEventListener('click', () => {
        this.selectedTeam = (el as HTMLElement).dataset.tid as TeamPaletteId;
        this.engine.sfx.playClick();
        this.showLoadoutScreen();
      });
    });

    this.container.querySelectorAll('.hero-card').forEach((el) => {
      el.addEventListener('click', () => {
        this.selectedHero = (el as HTMLElement).dataset.hid as HeroId;
        this.engine.sfx.playClick();
        this.showLoadoutScreen();
      });
    });

    this.container.querySelector('#l-back')!.addEventListener('click', () => {
      this.engine.sfx.playClick();
      this.showCampaignScreen();
    });

    this.container.querySelector('#l-fight')!.addEventListener('click', () => {
      this.engine.sfx.playClick();
      this.container.style.display = 'none';
      const enemyPalette: TeamPaletteId = this.selectedTeam === 'yellow' ? 'red' : 'yellow';
      this.engine.startMatch({
        mission: this.selectedMission,
        playerPalette: this.selectedTeam,
        enemyPalette,
        heroId: this.selectedHero,
      });
      this.onMatchStart();
    });
  }

  private showMultiplayerSoon(): void {
    this.container.innerHTML = `
      <div class="menu-card">
        <h2 class="section-heading">🌐 MULTIPLAYER ONLINE (SẮP RA MẮT)</h2>
        <p class="game-subtitle">
          Chế độ đấu mạng 2–4 người chơi (PvP Đấu Trường, Co-op Chiến Dịch, Đá Bóng Bom Bomball)
          đang được phát triển cho bản cập nhật tiếp theo!
        </p>
        <button id="mp-back" class="menu-btn primary">← Quay lại Menu chính</button>
      </div>
    `;
    this.container.querySelector('#mp-back')!.addEventListener('click', () => {
      this.engine.sfx.playClick();
      this.showMainMenu();
    });
  }

  private showGuideModal(): void {
    this.container.innerHTML = `
      <div class="menu-card wide-card">
        <h2 class="section-heading">📖 CÁCH CHƠI & CÔNG THỨC XẾP THÙNG</h2>
        <div class="guide-list">
          <div>• <b>BẮN / NHẶT / XẾP BỆ:</b> Đứng gần thùng bấm để Nhặt, mang về Bệ mũi tên ở nhà bấm để Xếp; đứng xa bấm giữ để Bắn súng.</div>
          <div>• <b>MỞ BỆ / ĐẬP HỘP (Nút Cam):</b>
            <br>  - Đứng cạnh <b>Bệ nhà có thùng</b>: Đạp mở thành Vũ khí / Lính / Xe tăng!
            <br>  - Đứng cạnh <b>1 thùng lẻ ngoài sân</b>: Đập vỡ hộp để lấy <b>Tim Hồi Máu</b> hoặc <b>Đạn</b>!
            <br>  - Đứng cạnh <b>Bệ địch</b>: Phá sạch thùng địch đang xếp!
          </div>
          <div>• <b>NHẢY (Nút Xanh lá):</b> Nhảy leo lên <b>Đồi Trung Tâm</b>, <b>4 Đồi Cao 2 bên</b>, vượt suối hoặc leo lên thùng để lấy Thùng Xanh Super!</div>
          <div>• <b>CÔNG THỨC BỆ 2x2x2:</b> <b>1 thùng</b> = Tiểu liên | <b>2 thùng dọc</b> = Gọi thêm Đồng đội (tối đa 4) | <b>2-3 ngang</b> = Phóng lựu | <b>4 thùng phẳng</b> = Tên lửa Bazooka | <b>8 thùng đầy (2x2x2)</b> = <b>Xe Tăng!</b></div>
        </div>
        <button id="g-back" class="menu-btn primary">Đã hiểu — Quay lại</button>
      </div>
    `;
    this.container.querySelector('#g-back')!.addEventListener('click', () => {
      this.engine.sfx.playClick();
      this.showMainMenu();
    });
  }

  public showPauseMenu(onResume: () => void): void {
    this.engine.paused = true;
    this.container.style.display = 'flex';
    this.container.innerHTML = `
      <div class="menu-card">
        <h2 class="section-heading">⏸ TẠM DỪNG TRẬN ĐẤU</h2>
        <div class="menu-btn-stack">
          <button id="p-resume" class="menu-btn primary">▶ Tiếp tục chơi</button>
          <button id="p-restart" class="menu-btn accent">🔄 Chơi lại màn này</button>
          <button id="p-settings" class="menu-btn">⚙ Cài đặt (Settings)</button>
          <button id="p-quit" class="menu-btn">🏠 Về Menu Chính</button>
        </div>
      </div>
    `;

    this.container.querySelector('#p-resume')!.addEventListener('click', () => {
      this.engine.sfx.playClick();
      this.container.style.display = 'none';
      this.engine.paused = false;
      onResume();
    });
    this.container.querySelector('#p-restart')!.addEventListener('click', () => {
      this.engine.sfx.playClick();
      this.container.style.display = 'none';
      this.engine.startMatch();
      onResume();
    });
    this.container.querySelector('#p-settings')!.addEventListener('click', () => {
      this.engine.sfx.playClick();
      this.showSettingsModal(() => this.showPauseMenu(onResume));
    });
    this.container.querySelector('#p-quit')!.addEventListener('click', () => {
      this.engine.sfx.playClick();
      this.showMainMenu();
    });
  }

  public showSettingsModal(onBack: () => void): void {
    const s = { ...this.engine.settings };
    this.container.style.display = 'flex';

    this.container.innerHTML = `
      <div class="menu-card wide-card">
        <h2 class="section-heading">⚙ CÀI ĐẶT HỆ THỐNG (SETTINGS)</h2>
        <div class="settings-grid">
          <label class="set-row">
            <span>Nhạc nền (BGM): <b id="lbl-bgm">${s.bgmVolume}%</b></span>
            <input id="inp-bgm" type="range" min="0" max="100" value="${s.bgmVolume}" />
          </label>
          <label class="set-row">
            <span>Âm thanh hiệu ứng (SFX): <b id="lbl-sfx">${s.sfxVolume}%</b></span>
            <input id="inp-sfx" type="range" min="0" max="100" value="${s.sfxVolume}" />
          </label>
          <div class="set-row">
            <span>Kiểu cần điều khiển (Joystick):</span>
            <select id="inp-joy">
              <option value="FIXED" ${s.joystickMode === 'FIXED' ? 'selected' : ''}>Cố định góc trái (Không tuột)</option>
              <option value="CLAMPED_FLOAT" ${s.joystickMode === 'CLAMPED_FLOAT' ? 'selected' : ''}>Chạm linh hoạt (Đã khóa viền)</option>
            </select>
          </div>
          <div class="set-row">
            <span>Góc nhìn Camera:</span>
            <select id="inp-cam">
              <option value="NEAR" ${s.cameraDistance === 'NEAR' ? 'selected' : ''}>Gần nhân vật</option>
              <option value="NORMAL" ${s.cameraDistance === 'NORMAL' ? 'selected' : ''}>Chuẩn (Khuyên dùng)</option>
              <option value="FAR" ${s.cameraDistance === 'FAR' ? 'selected' : ''}>Xa toàn cảnh</option>
            </select>
          </div>
          <div class="set-row">
            <span>Kích thước nút cảm ứng:</span>
            <select id="inp-scale">
              <option value="NORMAL" ${s.buttonScale === 'NORMAL' ? 'selected' : ''}>Tiêu chuẩn</option>
              <option value="LARGE" ${s.buttonScale === 'LARGE' ? 'selected' : ''}>Cỡ lớn</option>
            </select>
          </div>
          <div class="set-row">
            <span>Đổ bóng 3D & Hiện FPS:</span>
            <div style="display:flex;gap:12px">
              <label><input id="inp-shadow" type="checkbox" ${s.shadows ? 'checked' : ''}/> Bóng 3D</label>
              <label><input id="inp-fps" type="checkbox" ${s.showFps ? 'checked' : ''}/> Hiện FPS</label>
            </div>
          </div>
        </div>

        <div class="menu-footer-row">
          <button id="s-save" class="menu-btn primary">✔ Lưu Cài Đặt & Quay Lại</button>
        </div>
      </div>
    `;

    const bgmInp = this.container.querySelector('#inp-bgm') as HTMLInputElement;
    const sfxInp = this.container.querySelector('#inp-sfx') as HTMLInputElement;
    bgmInp.addEventListener('input', () => {
      this.container.querySelector('#lbl-bgm')!.textContent = `${bgmInp.value}%`;
    });
    sfxInp.addEventListener('input', () => {
      this.container.querySelector('#lbl-sfx')!.textContent = `${sfxInp.value}%`;
    });

    this.container.querySelector('#s-save')!.addEventListener('click', () => {
      this.engine.updateSettings({
        ...s,
        bgmVolume: Number(bgmInp.value),
        sfxVolume: Number(sfxInp.value),
        joystickMode: (this.container.querySelector('#inp-joy') as HTMLSelectElement).value as 'FIXED' | 'CLAMPED_FLOAT',
        cameraDistance: (this.container.querySelector('#inp-cam') as HTMLSelectElement).value as 'NEAR' | 'NORMAL' | 'FAR',
        buttonScale: (this.container.querySelector('#inp-scale') as HTMLSelectElement).value as 'NORMAL' | 'LARGE',
        shadows: (this.container.querySelector('#inp-shadow') as HTMLInputElement).checked,
        showFps: (this.container.querySelector('#inp-fps') as HTMLInputElement).checked,
      });
      this.engine.sfx.playClick();
      onBack();
    });
  }
}
