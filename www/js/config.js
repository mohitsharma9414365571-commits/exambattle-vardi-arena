// Frontend configuration for ExamBattle (Vardi Arena)
// Replace AdMob test IDs with FRESH hackathon AdMob IDs before Play Store release.
export const APP_CONFIG = {
  appName: "ExamBattle",
  version: "1.0.0",
  backendConnected: false, // Flip to true after connecting Supabase / API
  backendBaseUrl: "",
  admob: {
    enabled: true,
    isTesting: true,
    appId: "ca-app-pub-3940256099942544~3347511713",
    units: {
      bannerLobby: "ca-app-pub-3940256099942544/6300978111",
      interstitialBattleEnd: "ca-app-pub-3940256099942544/1033173712",
      rewardedLifeline: "ca-app-pub-3940256099942544/5224354917",
      rewardedAiExplanation: "ca-app-pub-3940256099942544/5224354917"
    },
    caps: {
      interstitialEveryNBattles: 2,
      interstitialCooldownMs: 180000 // 3 minutes
    }
  }
};
