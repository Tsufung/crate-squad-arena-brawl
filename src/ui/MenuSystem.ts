import { GameEngine } from '../game/GameEngine';
import { showCrateRewardedAd } from '../sdk/AdService';
import {
  CAMPAIGN_MISSIONS,
  CampaignMission,
  HERO_SPECS,
  HeroId,
  TEAM_PALETTES,
  TeamPaletteId,
  WeaponType,
} from '../game/types';
import { SKIN_CATALOG, SkinId } from '../progression/ProgressionStore';
import { WEAPON_ARMORY } from '../weapons/WeaponCatalog';

export class MenuSystem {
  private container: HTMLElement;
  private engine: GameEngine;
  private onMatchStart: () => void;

  private selectedMission: CampaignMission = CAMPAIGN_MISSIONS[0];
  private selectedTeam: TeamPaletteId = 'blue';
  private selectedHero: HeroId = 'commando';
  private activeShopTab: 'SKINS' | 'WEAPONS' | 'UPGRADES' = 'SKINS';
  private shopToast = '';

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
    const prog = this.engine.progression.data;
    const skin = this.engine.progression.getEquippedSkinDef();
    const wpn = WEAPON_ARMORY[prog.starterWeapon];

    this.container.innerHTML = `
      <div class="menu-card main-title-card">
        <div class="lobby-top-bar">
          <span class="game-logo-badge">CHIBI MOBA & CRATE BRAWLER</span>
          <span class="coin-wallet">🪙 ${prog.coins} XU</span>
        </div>
        <h1 class="game-title">CRATE SQUAD</h1>
        <p class="game-subtitle">
          Skin: <b>${skin.nameVi}</b> • Súng: <b>${wpn.nameVi} (Lv.${prog.weaponLevel})</b> • Giáp: <b>Lv.${prog.armorLevel}</b>
        </p>

        <div class="menu-btn-stack">
          <button id="m-quick" class="menu-btn primary">⚔ ĐẤU NGAY (THETAN BRAWL)</button>
          <button id="m-shop" class="menu-btn gold-btn">🛒 KHO VŨ KHÍ • SKIN • NÂNG CẤP GIÁP</button>
          <button id="m-campaign" class="menu-btn accent">🗺 CHẾ ĐỘ & CHIẾN DỊCH (5 MÀN)</button>
          <button id="m-multi" class="menu-btn disabled-look">🌐 MULTIPLAYER <span class="soon-tag">SOON</span></button>
          <div style="display:flex;gap:8px">
            <button id="m-settings" class="menu-btn" style="flex:1">⚙ CÀI ĐẶT</button>
            <button id="m-guide" class="menu-btn" style="flex:1">📖 LUẬT CHƠI</button>
          </div>
        </div>
      </div>
    `;

    this.container.querySelector('#m-quick')!.addEventListener('click', () => {
      this.engine.sfx.playClick();
      this.selectedMission = CAMPAIGN_MISSIONS[0];
      this.showLoadoutScreen();
    });
    this.container.querySelector('#m-shop')!.addEventListener('click', () => {
      this.engine.sfx.playClick();
      this.shopToast = '';
      this.showShopScreen();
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

  private showShopScreen(): void {
    const store = this.engine.progression;
    const prog = store.data;

    let bodyHtml = '';
    if (this.activeShopTab === 'SKINS') {
      bodyHtml = `<div class="mission-grid">
        ${SKIN_CATALOG.map((sk) => {
          const owned = prog.ownedSkins.includes(sk.id);
          const equipped = prog.equippedSkin === sk.id;
          const btnLabel = equipped ? '✔ Đang Mặc' : owned ? 'Mặc Skin' : `Mua (${sk.cost} 🪙)`;
          return `
            <div class="hero-card ${equipped ? 'selected' : ''}">
              <div class="hero-name">${sk.nameVi}</div>
              <div class="hero-desc" style="margin-bottom:8px">${sk.descVi}</div>
              <button class="shop-action-btn ${equipped ? 'equipped' : owned ? 'owned' : ''}" data-skin="${sk.id}">
                ${btnLabel}
              </button>
            </div>
          `;
        }).join('')}
      </div>`;
    } else if (this.activeShopTab === 'WEAPONS') {
      const buyable = (Object.keys(WEAPON_ARMORY) as WeaponType[]).filter(
        (k) => WEAPON_ARMORY[k].canBuyStarter
      );
      bodyHtml = `<div class="mission-grid">
        ${buyable
          .map((wid) => {
            const w = WEAPON_ARMORY[wid];
            const owned = prog.unlockedWeapons.includes(wid);
            const equipped = prog.starterWeapon === wid;
            const btnLabel = equipped ? '✔ Đang Trang Bị' : owned ? 'Trang Bị' : `Mở Khóa (${w.unlockCost} 🪙)`;
            return `
              <div class="hero-card ${equipped ? 'selected' : ''}">
                <div class="hero-name">${w.nameVi} <span class="skill-pill">DMG ${w.damage}${w.pellets > 1 ? 'x' + w.pellets : ''}</span></div>
                <div class="hero-desc" style="margin-bottom:8px">${w.descVi}</div>
                <button class="shop-action-btn ${equipped ? 'equipped' : owned ? 'owned' : ''}" data-wpn="${wid}" data-cost="${w.unlockCost}">
                  ${btnLabel}
                </button>
              </div>
            `;
          })
          .join('')}
      </div>`;
    } else {
      const wCost = store.getUpgradeCost(prog.weaponLevel);
      const aCost = store.getUpgradeCost(prog.armorLevel);
      const bCost = store.getUpgradeCost(prog.bootsLevel);

      bodyHtml = `<div class="settings-grid">
        <div class="set-row">
          <div>
            <b style="color:#fef08a">🔫 Cường Hóa Vũ Khí (Cấp ${prog.weaponLevel}/10)</b>
            <div class="hero-desc">Sát thương súng hiện tại: <b>+${(prog.weaponLevel - 1) * 10}%</b></div>
          </div>
          <button class="shop-action-btn" data-upg="weaponLevel">
            ${prog.weaponLevel >= 10 ? 'TỐI ĐA' : `Nâng cấp (${wCost} 🪙)`}
          </button>
        </div>

        <div class="set-row">
          <div>
            <b style="color:#38bdf8">🛡️ Nâng Cấp Áo Giáp & Lá Chắn (Cấp ${prog.armorLevel}/10)</b>
            <div class="hero-desc">Máu cộng thêm: <b>+${store.getBonusArmorHp()} HP</b> • Giáp tự hồi: <b>${store.getMaxShield()}</b></div>
          </div>
          <button class="shop-action-btn" data-upg="armorLevel">
            ${prog.armorLevel >= 10 ? 'TỐI ĐA' : `Nâng cấp (${aCost} 🪙)`}
          </button>
        </div>

        <div class="set-row">
          <div>
            <b style="color:#4ade80">👟 Giày Chiến Thuật (Cấp ${prog.bootsLevel}/10)</b>
            <div class="hero-desc">Tốc độ chạy trên đất liền: <b>+${Math.round((prog.bootsLevel - 1) * 3.5)}%</b></div>
          </div>
          <button class="shop-action-btn" data-upg="bootsLevel">
            ${prog.bootsLevel >= 10 ? 'TỐI ĐA' : `Nâng cấp (${bCost} 🪙)`}
          </button>
        </div>
      </div>`;
    }

    this.container.innerHTML = `
      <div class="menu-card wide-card">
        <div class="lobby-top-bar" style="margin-bottom:8px">
          <h2 class="section-heading" style="margin:0">🛒 CỬA HÀNG & KHO VŨ KHÍ</h2>
          <div style="display:flex;align-items:center;gap:8px">
            <button id="sh-ad-coins" class="shop-action-btn" style="background:linear-gradient(135deg,#f59e0b,#d97706);color:#111827;font-weight:800;padding:6px 10px">📺 +150 Xu (AD)</button>
            <span class="coin-wallet">🪙 ${prog.coins} XU</span>
          </div>
        </div>

        <div class="shop-tabs">
          <button class="tab-btn ${this.activeShopTab === 'SKINS' ? 'active' : ''}" data-tab="SKINS">🎭 Đổi Skin Chibi</button>
          <button class="tab-btn ${this.activeShopTab === 'WEAPONS' ? 'active' : ''}" data-tab="WEAPONS">🔫 Kho Vũ Khí</button>
          <button class="tab-btn ${this.activeShopTab === 'UPGRADES' ? 'active' : ''}" data-tab="UPGRADES">🛡️ Nâng Cấp Giáp & Súng</button>
        </div>

        ${this.shopToast ? `<div class="shop-toast">${this.shopToast}</div>` : ''}

        ${bodyHtml}

        <div class="menu-footer-row">
          <button id="sh-back" class="menu-btn">← Về Menu Chính</button>
          <button id="sh-play" class="menu-btn primary">⚔ Vào Chọn Tướng Đấu Ngay →</button>
        </div>
      </div>
    `;

    this.container.querySelector('#sh-ad-coins')?.addEventListener('click', async () => {
      const ok = await showCrateRewardedAd('shop_free_coins', '🪙 Nhận +150 Xu Miễn Phí Mua Skin & Vũ Khí!');
      if (ok) {
        store.addCoins(150);
        this.shopToast = '🎉 Đã nhận +150 Xu từ Quảng Cáo Thưởng!';
        this.engine.sfx.playTransform(true);
        this.showShopScreen();
      }
    });

    this.container.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeShopTab = (btn as HTMLElement).dataset.tab as 'SKINS' | 'WEAPONS' | 'UPGRADES';
        this.shopToast = '';
        this.engine.sfx.playClick();
        this.showShopScreen();
      });
    });

    this.container.querySelectorAll('[data-skin]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = (btn as HTMLElement).dataset.skin as SkinId;
        const res = store.buyOrEquipSkin(sid);
        this.shopToast = res.msg;
        if (res.ok) this.engine.sfx.playTransform(true);
        else this.engine.sfx.playHit();
        this.showShopScreen();
      });
    });

    this.container.querySelectorAll('[data-wpn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const wid = (btn as HTMLElement).dataset.wpn as WeaponType;
        const cost = Number((btn as HTMLElement).dataset.cost || 0);
        const res = store.buyOrEquipWeapon(wid, cost);
        this.shopToast = res.msg;
        if (res.ok) this.engine.sfx.playTransform(true);
        else this.engine.sfx.playHit();
        this.showShopScreen();
      });
    });

    this.container.querySelectorAll('[data-upg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const stat = (btn as HTMLElement).dataset.upg as 'weaponLevel' | 'armorLevel' | 'bootsLevel';
        const ok = store.upgradeStat(stat);
        this.shopToast = ok ? '🎉 Nâng cấp thành công!' : 'Chưa đủ Xu hoặc đã đạt cấp tối đa!';
        if (ok) this.engine.sfx.playTransform(true);
        else this.engine.sfx.playHit();
        this.showShopScreen();
      });
    });

    this.container.querySelector('#sh-back')!.addEventListener('click', () => {
      this.engine.sfx.playClick();
      this.showMainMenu();
    });
    this.container.querySelector('#sh-play')!.addEventListener('click', () => {
      this.engine.sfx.playClick();
      this.showLoadoutScreen();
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
        <h2 class="section-heading">🗺 CHỌN CHẾ ĐỘ & MÀN CHIẾN DỊCH</h2>
        <div class="mission-grid">${cards}</div>
        <div class="menu-footer-row">
          <button id="c-back" class="menu-btn">← Quay lại</button>
          <button id="c-next" class="menu-btn primary">Tiếp tục: Chọn Đội & Tướng →</button>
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
          <button class="team-chip ${this.selectedTeam === tid ? 'selected' : ''}" data-tid="${tid}">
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
        <h2 class="section-heading">⚔ CHỌN ĐỘI & TƯỚNG CHIBI (${this.selectedMission.titleVi})</h2>
        <div class="sub-label">1. Chọn Màu Đội:</div>
        <div class="team-row">${teamsHtml}</div>
        <div class="sub-label">2. Chọn Anh Hùng & Kỹ Năng Chủ Động:</div>
        <div class="hero-grid">${heroesHtml}</div>
        <div class="menu-footer-row">
          <button id="l-back" class="menu-btn">← Quay lại</button>
          <button id="l-shop" class="menu-btn gold-btn">🛒 Đổi Skin / Súng</button>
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
      this.showMainMenu();
    });
    this.container.querySelector('#l-shop')!.addEventListener('click', () => {
      this.engine.sfx.playClick();
      this.showShopScreen();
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
          Đấu tổ đội Battle Royale & MOBA 4v4 Online đang được phát triển cho phiên bản tiếp theo!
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
        <h2 class="section-heading">📖 CẨM NANG ĐẤU TRƯỜNG CHIBI & THETAN</h2>
        <div class="guide-list">
          <div>• <b>ĐIỀU KHIỂN PC WEB:</b> <b>W A S D</b> di chuyển | <b>Di chuột</b> ngắm 360° | <b>Chuột Trái</b> Bắn / Nhặt / Xếp bệ | <b>Chuột Phải</b> Mở Bệ ghép đồ / Đập Hộp | <b>Space</b> Nhảy | <b>E / Shift</b> Kỹ năng | <b>1–4 / Q</b> Đổi người | <b>Esc</b> Tạm dừng.</div>
          <div>• <b>SƯƠNG MÙ & BỤI CỎ:</b> Bản đồ phủ sương mù giới hạn tầm nhìn — bạn và đồng đội đi tới đâu mới mở sáng tầm nhìn thấy Bot địch để bắn. Nấp vào <b>Bụi cỏ xanh</b> để ẩn thân phục kích!</div>
          <div>• <b>ĐỊA HÌNH SÔNG NÚI:</b> Lội xuống <b>Sông/Suối</b> bị chậm còn 52% tốc độ — hãy đi trên <b>Đất liền, Cầu đá</b> hoặc bấm <b>Nhảy (Space)</b> leo đồi để chạy nhanh 100%!</div>
          <div>• <b>HỘP QUÀ TÍM & XU VÀNG:</b> Bắn vỡ Hộp Quà Tím hoặc hạ Bot địch để nhặt <b>Sao Sức Mạnh (+12% Công, +15 Máu)</b> và tích lũy <b>Xu Vàng 🪙</b> mua Skin, mở Kho Vũ Khí & nâng cấp Áo Giáp tự hồi!</div>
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
        <p class="game-subtitle">Ví hiện tại: <b style="color:#facc15">🪙 ${this.engine.progression.data.coins} XU</b></p>
        <div class="menu-btn-stack">
          <button id="p-resume" class="menu-btn primary">▶ Tiếp tục chơi</button>
          <button id="p-restart" class="menu-btn accent">🔄 Chơi lại màn này</button>
          <button id="p-settings" class="menu-btn">⚙ Cài đặt (Settings)</button>
          <button id="p-quit" class="menu-btn">🏠 Về Sảnh Chính (Shop / Đổi Skin)</button>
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
            <span>Kiểu cần điều khiển (Joystick Mobile):</span>
            <select id="inp-joy">
              <option value="FIXED" ${s.joystickMode === 'FIXED' ? 'selected' : ''}>Cố định góc trái (Không tuột)</option>
              <option value="CLAMPED_FLOAT" ${s.joystickMode === 'CLAMPED_FLOAT' ? 'selected' : ''}>Chạm linh hoạt (Đã khóa viền)</option>
            </select>
          </div>
          <div class="set-row">
            <span>Góc nhìn Camera:</span>
            <select id="inp-cam">
              <option value="NEAR" ${s.cameraDistance === 'NEAR' ? 'selected' : ''}>Gần nhân vật</option>
              <option value="NORMAL" ${s.cameraDistance === 'NORMAL' ? 'selected' : ''}>Chuẩn Thetan Arena</option>
              <option value="FAR" ${s.cameraDistance === 'FAR' ? 'selected' : ''}>Xa toàn cảnh</option>
            </select>
          </div>
          <div class="set-row">
            <span>Hiệu ứng Môi trường & Đồ họa:</span>
            <div style="display:flex;gap:14px;flex-wrap:wrap">
              <label><input id="inp-fog" type="checkbox" ${s.fogOfWar ? 'checked' : ''}/> Sương mù tầm nhìn</label>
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
        fogOfWar: (this.container.querySelector('#inp-fog') as HTMLInputElement).checked,
        shadows: (this.container.querySelector('#inp-shadow') as HTMLInputElement).checked,
        showFps: (this.container.querySelector('#inp-fps') as HTMLInputElement).checked,
      });
      this.engine.sfx.playClick();
      onBack();
    });
  }
}
