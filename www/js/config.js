// ExamBattle Vardi Arena v4 — Backend, Auth, Realtime 1v1 & AdMob Config
export const APP_CONFIG = {
  appName: "ExamBattle",
  tagline: "Vardi Arena",
  version: "4.0.0",
  questionCountOptions: [5, 10, 15, 20, 25],
  defaultQuestionCount: 10,
  backendConnected: false, // Set true after adding Supabase URL & anon key
  supabase: {
    url: "", // e.g. https://xxxx.supabase.co
    anonKey: ""
  },
  endpoints: {
    aiDoubtSolver: "", // e.g. https://xxxx.supabase.co/functions/v1/ai-doubt-solver
    questionsRpc: ""
  },
  admob: {
    enabled: true,
    isTesting: true,
    appId: "ca-app-pub-3940256099942544~3347511713",
    units: {
      bannerLobby: "ca-app-pub-3940256099942544/6300978111",
      interstitialBattleEnd: "ca-app-pub-3940256099942544/1033173712",
      rewardedLifeline: "ca-app-pub-3940256099942544/5224354917",
      rewardedAiExplanation: "ca-app-pub-3940256099942544/5224354917",
      rewardedAiDoubtBoost: "ca-app-pub-3940256099942544/5224354917"
    },
    caps: {
      interstitialEveryNBattles: 2,
      interstitialCooldownMs: 180000
    }
  }
};
