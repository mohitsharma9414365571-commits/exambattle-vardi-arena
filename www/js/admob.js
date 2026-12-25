import { APP_CONFIG } from "./config.js";

class AdMobController {
  constructor() {
    this.battlesCompleted = 0;
    this.lastInterstitialAt = 0;
  }

  recordBattleCompleted() {
    this.battlesCompleted += 1;
  }

  canShowInterstitial() {
    if (!APP_CONFIG.admob.enabled) return false;
    const everyN = APP_CONFIG.admob.caps.interstitialEveryNBattles;
    const cooldown = APP_CONFIG.admob.caps.interstitialCooldownMs;
    const now = Date.now();
    return (
      this.battlesCompleted > 0 &&
      this.battlesCompleted % everyN === 0 &&
      now - this.lastInterstitialAt >= cooldown
    );
  }

  showInterstitialPreview(onDone) {
    if (!this.canShowInterstitial()) {
      onDone?.();
      return;
    }
    this.lastInterstitialAt = Date.now();
    this._runPreviewModal({
      type: "INTERSTITIAL AD • POLICY CAPPED",
      title: "Match Transition Ad",
      desc: `Unit: ${APP_CONFIG.admob.units.interstitialBattleEnd} • Shown only after every ${APP_CONFIG.admob.caps.interstitialEveryNBattles} battles with 3m cooldown.`,
      durationSec: 3,
      onComplete: onDone
    });
  }

  showRewardedPreview(label, unitId, onRewarded) {
    this._runPreviewModal({
      type: "REWARDED VIDEO • USER INITIATED",
      title: label,
      desc: `Unit: ${unitId} • Strictly in-app study/battle perk (no cash/UPI payouts).`,
      durationSec: 3,
      onComplete: onRewarded
    });
  }

  _runPreviewModal({ type, title, desc, durationSec, onComplete }) {
    const modal = document.getElementById("ad-modal");
    const typeEl = document.getElementById("ad-modal-type");
    const titleEl = document.getElementById("ad-modal-title");
    const descEl = document.getElementById("ad-modal-desc");
    const fillEl = document.getElementById("ad-progress-fill");
    const claimBtn = document.getElementById("btn-ad-complete");
    const cancelBtn = document.getElementById("btn-ad-cancel");

    typeEl.textContent = type;
    titleEl.textContent = title;
    descEl.textContent = desc;
    fillEl.style.width = "0%";
    claimBtn.disabled = true;
    claimBtn.textContent = `Please wait ${durationSec}s...`;
    modal.classList.remove("hidden");

    let elapsed = 0;
    const interval = setInterval(() => {
      elapsed += 0.15;
      const pct = Math.min(100, (elapsed / durationSec) * 100);
      fillEl.style.width = `${pct}%`;
      const rem = Math.max(0, Math.ceil(durationSec - elapsed));
      if (rem > 0) {
        claimBtn.textContent = `Please wait ${rem}s...`;
      } else {
        clearInterval(interval);
        claimBtn.disabled = false;
        claimBtn.textContent = "Claim Reward & Continue";
      }
    }, 150);

    const cleanup = () => {
      clearInterval(interval);
      modal.classList.add("hidden");
      claimBtn.onclick = null;
      cancelBtn.onclick = null;
    };

    cancelBtn.onclick = () => cleanup();
    claimBtn.onclick = () => {
      cleanup();
      onComplete?.();
    };
  }
}

export const admob = new AdMobController();
