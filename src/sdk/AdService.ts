export type CrateAdPlacement =
  | 'supply_super_crates'
  | 'second_wind_revive'
  | 'double_match_coins'
  | 'shop_free_coins';

interface MaybeYTGame {
  IN_PLAYABLES_ENV?: boolean;
  ads?: {
    requestRewardedAd?: (placement?: string) => Promise<boolean | void>;
  };
}

/**
 * Rewarded Ad helper for Crate Squad: Arena Brawl.
 * Uses official YouTube Playables ad hook when available, otherwise displays a
 * smooth 1.5s simulated Rewarded Ad modal for Web/Android test builds.
 */
export async function showCrateRewardedAd(
  placement: CrateAdPlacement,
  rewardLabel: string
): Promise<boolean> {
  const yt = (window as unknown as { ytgame?: MaybeYTGame }).ytgame;
  if (yt?.IN_PLAYABLES_ENV && yt.ads?.requestRewardedAd) {
    try {
      const res = await yt.ads.requestRewardedAd(placement);
      return res !== false;
    } catch {
      return false;
    }
  }

  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.style.cssText =
      'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:rgba(2,6,23,0.86);backdrop-filter:blur(8px);font-family:system-ui,sans-serif;';
    overlay.innerHTML = `
      <div style="width:min(360px,calc(100vw - 32px));background:#0f172a;border:2px solid #f59e0b;border-radius:16px;padding:22px;text-align:center;color:#f8fafc;box-shadow:0 24px 60px rgba(0,0,0,0.85);">
        <div style="display:inline-block;font-size:11px;font-weight:800;padding:3px 10px;border-radius:999px;background:rgba(245,158,11,0.2);color:#fde047;margin-bottom:10px;">📺 QUẢNG CÁO THƯỞNG (REWARDED AD)</div>
        <div style="font-size:16px;font-weight:800;margin-bottom:6px;">${rewardLabel}</div>
        <div style="font-size:12px;color:#94a3b8;margin-bottom:14px;">Đang phát quảng cáo ngắn để nhận tiếp tế...</div>
        <div style="width:100%;height:10px;background:rgba(255,255,255,0.12);border-radius:999px;overflow:hidden;margin-bottom:8px;">
          <div class="cs-ad-fill" style="width:0%;height:100%;background:linear-gradient(90deg,#f59e0b,#fde047);"></div>
        </div>
        <div class="cs-ad-timer" style="font-size:12px;font-weight:700;color:#fde047;">Hoàn tất sau 1.5s...</div>
      </div>
    `;
    document.body.appendChild(overlay);

    const fill = overlay.querySelector('.cs-ad-fill') as HTMLElement;
    const timerEl = overlay.querySelector('.cs-ad-timer') as HTMLElement;
    const durationMs = 1500;
    const start = performance.now();

    const tick = (now: number): void => {
      const elapsed = now - start;
      const pct = Math.min(100, (elapsed / durationMs) * 100);
      fill.style.width = `${pct}%`;
      const rem = Math.max(0, (durationMs - elapsed) / 1000).toFixed(1);
      timerEl.textContent = pct < 100 ? `Hoàn tất sau ${rem}s...` : '✅ Đã nhận tiếp tế!';
      if (elapsed < durationMs) {
        requestAnimationFrame(tick);
      } else {
        setTimeout(() => {
          overlay.remove();
          resolve(true);
        }, 200);
      }
    };
    requestAnimationFrame(tick);
  });
}
