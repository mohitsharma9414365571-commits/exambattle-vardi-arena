import { APP_CONFIG } from "./config.js";
import { SUBJECTS } from "./subjects.js";
import { admob } from "./admob.js";

const STORAGE_KEY_GOOGLE = "exambattle_google_profile_v1";

const state = {
  mode: null, // "google" | "guest"
  user: { name: "Guest", xp: 0, streak: 0 },
  currentSubject: null,
  qIndex: 0,
  scoreYou: 0,
  scoreRival: 0,
  combo: 0,
  timer: 15,
  timerId: null,
  questions: []
};

const MOCK_LEADERBOARD = [
  { rank: 1, name: "Aarav_GD", xp: 2450, streak: 14 },
  { rank: 2, name: "Neha_SSC", xp: 2120, streak: 11 },
  { rank: 3, name: "Vikram_NDA", xp: 1890, streak: 9 },
  { rank: 4, name: "Pooja_PCB", xp: 1540, streak: 7 }
];

function loadGoogleProfile() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_GOOGLE);
    return raw ? JSON.parse(raw) : { name: "Google Aspirant", xp: 0, streak: 1 };
  } catch {
    return { name: "Google Aspirant", xp: 0, streak: 1 };
  }
}

function saveGoogleProfile() {
  if (state.mode !== "google") return; // Guest data is NEVER saved
  localStorage.setItem(STORAGE_KEY_GOOGLE, JSON.stringify(state.user));
}

function showScreen(id) {
  document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
  document.getElementById(id).classList.add("active");
  const nav = document.getElementById("bottom-nav");
  if (id === "screen-auth") {
    nav.classList.add("hidden");
  } else {
    nav.classList.remove("hidden");
    document.querySelectorAll(".nav-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.target === id);
    });
  }
  renderHud();
}

function renderHud() {
  const isGuest = state.mode === "guest";
  document.getElementById("user-mode-badge").textContent = isGuest ? "GUEST MODE (NOT SAVED)" : "GOOGLE ACCOUNT (SAVED)";
  document.getElementById("user-greeting").textContent = `Hi, ${state.user.name}`;
  document.getElementById("streak-count").textContent = state.user.streak;
  document.getElementById("xp-count").textContent = state.user.xp;
  document.getElementById("guest-save-banner").classList.toggle("hidden", !isGuest);

  document.getElementById("profile-type").textContent = isGuest ? "Guest (Non-Persistent)" : "Google Sign-In (Persistent)";
  document.getElementById("profile-streak").textContent = `${state.user.streak} days`;
  document.getElementById("profile-xp").textContent = `${state.user.xp} XP`;
  document.getElementById("profile-backend").textContent = APP_CONFIG.backendConnected ? "Connected" : "Disconnected (Connect Backend for Questions)";
}

function renderSubjects() {
  const grid = document.getElementById("subject-grid");
  grid.innerHTML = "";
  SUBJECTS.forEach((subj) => {
    const btn = document.createElement("button");
    btn.className = "subject-card";
    btn.innerHTML = `<div class="icon">${subj.icon}</div><div class="title">${subj.name}</div><div class="meta">${subj.exam} • Backend Sync</div>`;
    btn.onclick = () => startBattle(subj);
    grid.appendChild(btn);
  });
}

function buildBackendPlaceholderQuestions(subject) {
  // Questions intentionally stay backend-driven after API/DB wiring.
  // This shell shows how each subject slot maps to backend questions.
  return Array.from({ length: 5 }, (_, i) => ({
    id: `${subject.id}_${i + 1}`,
    text: `[${subject.name}] Question Slot #${i + 1} — Connect backend API to load real exam questions.`,
    options: ["Option A (Backend)", "Option B (Backend)", "Option C (Backend)", "Option D (Backend)"],
    correctIndex: 0,
    explanation: "Detailed AI/verified explanation will appear here once backend questions are synced."
  }));
}

function startBattle(subject) {
  state.currentSubject = subject;
  state.qIndex = 0;
  state.scoreYou = 0;
  state.scoreRival = 0;
  state.combo = 0;
  state.questions = buildBackendPlaceholderQuestions(subject);
  showScreen("screen-battle");
  renderQuestion();
}

function startTimer() {
  clearInterval(state.timerId);
  state.timer = 15;
  const el = document.getElementById("battle-timer");
  el.textContent = `${state.timer}s`;
  state.timerId = setInterval(() => {
    state.timer -= 1;
    el.textContent = `${state.timer}s`;
    if (state.timer <= 0) {
      clearInterval(state.timerId);
      handleAnswer(-1);
    }
  }, 1000);
}

function renderQuestion() {
  const q = state.questions[state.qIndex];
  document.getElementById("battle-subject").textContent = state.currentSubject.name;
  document.getElementById("battle-q-num").textContent = `Q ${state.qIndex + 1}/${state.questions.length}`;
  document.getElementById("score-you").textContent = state.scoreYou;
  document.getElementById("score-rival").textContent = state.scoreRival;
  document.getElementById("combo-you").textContent = `${state.combo}x`;
  document.getElementById("question-text").textContent = q.text;
  document.getElementById("explanation-box").classList.add("hidden");

  const list = document.getElementById("options-list");
  list.innerHTML = "";
  q.options.forEach((opt, idx) => {
    const btn = document.createElement("button");
    btn.className = "option-btn";
    btn.textContent = opt;
    btn.onclick = () => handleAnswer(idx);
    list.appendChild(btn);
  });
  startTimer();
}

function handleAnswer(selectedIdx) {
  clearInterval(state.timerId);
  const q = state.questions[state.qIndex];
  const buttons = document.querySelectorAll(".option-btn");
  buttons.forEach((b, idx) => {
    b.disabled = true;
    if (idx === q.correctIndex) b.classList.add("correct");
    if (idx === selectedIdx && idx !== q.correctIndex) b.classList.add("wrong");
  });

  if (selectedIdx === q.correctIndex) {
    state.combo += 1;
    state.scoreYou += 100 * Math.max(1, state.combo);
  } else {
    state.combo = 0;
  }
  if (Math.random() > 0.45) state.scoreRival += 100;

  document.getElementById("score-you").textContent = state.scoreYou;
  document.getElementById("score-rival").textContent = state.scoreRival;
  document.getElementById("explanation-text").textContent = q.explanation;
  document.getElementById("explanation-box").classList.remove("hidden");
  document.getElementById("btn-next-question").textContent =
    state.qIndex + 1 < state.questions.length ? "Next Question" : "Finish Battle";
}

function finishBattle() {
  admob.recordBattleCompleted();
  const earnedXp = Math.max(10, Math.round(state.scoreYou / 10));

  if (state.mode === "google") {
    state.user.xp += earnedXp;
    saveGoogleProfile();
    document.getElementById("result-save-status").textContent = `Saved to Google profile: +${earnedXp} XP added.`;
  } else {
    document.getElementById("result-save-status").textContent = `Guest mode: +${earnedXp} XP preview only (NOT saved).`;
  }

  document.getElementById("result-title").textContent = state.scoreYou >= state.scoreRival ? "Victory!" : "Good Fight!";
  document.getElementById("result-summary").textContent = `You: ${state.scoreYou} • Rival: ${state.scoreRival}`;

  const showResult = () => showScreen("screen-result");
  if (admob.canShowInterstitial()) {
    admob.showInterstitialPreview(showResult);
  } else {
    showResult();
  }
}

function renderLeaderboard() {
  const list = document.getElementById("leaderboard-list");
  const rows = [...MOCK_LEADERBOARD];
  if (state.mode === "google") {
    rows.push({ rank: "You", name: `${state.user.name} (Saved)`, xp: state.user.xp, streak: state.user.streak });
  }
  list.innerHTML = rows
    .map((r) => `<div class="lb-row"><div><strong>#${r.rank}</strong> ${r.name}</div><div>🔥 ${r.streak}d • <strong>${r.xp} XP</strong></div></div>`)
    .join("");
}

function openPolicyModal(type) {
  const modal = document.getElementById("info-modal");
  const title = document.getElementById("info-modal-title");
  const body = document.getElementById("info-modal-body");
  if (type === "privacy") {
    title.textContent = "Privacy Policy (Play Store Ready)";
    body.innerHTML = "<p>Google sign-in stores profile XP, streak, and rank. Guest mode stores zero persistent user data.</p>";
  } else if (type === "ad-policy") {
    title.textContent = "AdMob Placement & Policy Map";
    body.innerHTML = "<ul><li>Banner: Lobby only (no battle overlap)</li><li>Interstitial: Every 2 matches with 3-min cooldown</li><li>Rewarded: 50-50, +10s timer, AI explanation (no cash/UPI rewards)</li></ul>";
  } else {
    title.textContent = "Terms & Ad Disclosure";
    body.innerHTML = "<p>Educational exam practice app. Questions are synced from the backend once connected.</p>";
  }
  modal.classList.remove("hidden");
}

// Event wiring
document.getElementById("banner-id-label").textContent = APP_CONFIG.admob.units.bannerLobby;
renderSubjects();

document.getElementById("btn-google-login").onclick = () => {
  state.mode = "google";
  state.user = loadGoogleProfile();
  showScreen("screen-home");
};

document.getElementById("btn-guest-login").onclick = () => {
  state.mode = "guest";
  state.user = { name: "Guest", xp: 0, streak: 0 };
  showScreen("screen-home");
};

document.getElementById("btn-upgrade-google").onclick = () => showScreen("screen-auth");
document.getElementById("btn-switch-account").onclick = () => {
  clearInterval(state.timerId);
  state.mode = null;
  showScreen("screen-auth");
};

document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.onclick = () => {
    if (btn.dataset.target === "screen-leaderboard") renderLeaderboard();
    showScreen(btn.dataset.target);
  };
});

document.getElementById("btn-lifeline-5050").onclick = () => {
  admob.showRewardedPreview("50-50 Lifeline", APP_CONFIG.admob.units.rewardedLifeline, () => {
    const q = state.questions[state.qIndex];
    const btns = [...document.querySelectorAll(".option-btn")];
    let removed = 0;
    btns.forEach((b, idx) => {
      if (idx !== q.correctIndex && removed < 2) {
        b.disabled = true;
        b.style.opacity = "0.35";
        removed += 1;
      }
    });
  });
};

document.getElementById("btn-lifeline-time").onclick = () => {
  admob.showRewardedPreview("+10s Timer Boost", APP_CONFIG.admob.units.rewardedLifeline, () => {
    state.timer += 10;
    document.getElementById("battle-timer").textContent = `${state.timer}s`;
  });
};

document.getElementById("btn-next-question").onclick = () => {
  if (state.qIndex + 1 < state.questions.length) {
    state.qIndex += 1;
    renderQuestion();
  } else {
    finishBattle();
  }
};

document.getElementById("btn-unlock-ai-explain").onclick = () => {
  admob.showRewardedPreview("AI Mistake Breakdown", APP_CONFIG.admob.units.rewardedAiExplanation, () => {
    document.getElementById("result-save-status").textContent =
      "AI Breakdown Unlocked (connect backend LLM cache for per-question explanations).";
  });
};

document.getElementById("btn-play-again").onclick = () => startBattle(state.currentSubject);
document.getElementById("btn-back-home").onclick = () => showScreen("screen-home");
document.getElementById("btn-share-challenge").onclick = async () => {
  const text = `Can you beat my ExamBattle score (${state.user.xp} XP)?`;
  if (navigator.share) {
    try { await navigator.share({ title: "ExamBattle Challenge", text }); } catch {}
  } else {
    alert(text);
  }
};

document.querySelectorAll("[data-open-modal]").forEach((el) => {
  el.onclick = () => openPolicyModal(el.dataset.openModal);
});
document.getElementById("btn-close-info-modal").onclick = () => {
  document.getElementById("info-modal").classList.add("hidden");
};
