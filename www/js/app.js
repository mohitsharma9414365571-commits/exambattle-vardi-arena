import { APP_CONFIG } from "./config.js";
import { SUBJECTS } from "./subjects.js";
import { admob } from "./admob.js";
import { askAiDoubtSolver } from "./ai-solver.js";

const STORAGE_KEY_GOOGLE = "exambattle_google_profile_v2";

const state = {
  mode: null, // "google" | "guest"
  user: { name: "Guest", xp: 0, streak: 0, matches: 0, wins: 0, bestCombo: 0 },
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
  { rank: 4, name: "Pooja_PCB", xp: 1540, streak: 7 },
  { rank: 5, name: "Rohan_Vardi", xp: 1380, streak: 6 }
];

function loadGoogleProfile() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_GOOGLE);
    return raw ? JSON.parse(raw) : { name: "Google Aspirant", xp: 0, streak: 1, matches: 0, wins: 0, bestCombo: 0 };
  } catch {
    return { name: "Google Aspirant", xp: 0, streak: 1, matches: 0, wins: 0, bestCombo: 0 };
  }
}

function saveGoogleProfile() {
  if (state.mode !== "google") return;
  localStorage.setItem(STORAGE_KEY_GOOGLE, JSON.stringify(state.user));
}

function showScreen(id) {
  document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
  document.getElementById(id).classList.add("active");

  const nav = document.getElementById("bottom-nav");
  const banner = document.getElementById("ad-banner-top");

  if (id === "screen-auth") {
    nav.classList.add("hidden");
    banner.classList.add("hidden");
  } else if (id === "screen-battle") {
    nav.classList.add("hidden");
    banner.classList.add("hidden");
  } else {
    nav.classList.remove("hidden");
    banner.classList.toggle("hidden", id !== "screen-home");
    document.querySelectorAll(".nav-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.target === id);
    });
  }
  renderHud();
}

function renderHud() {
  const isGuest = state.mode === "guest";
  const initial = (state.user.name || "G")[0].toUpperCase();
  document.getElementById("home-avatar").textContent = initial;
  document.getElementById("profile-avatar").textContent = initial;
  document.getElementById("user-mode-badge").textContent = isGuest ? "GUEST • NOT SAVED" : "GOOGLE • SYNCED";
  document.getElementById("user-greeting").textContent = state.user.name;
  document.getElementById("streak-count").textContent = state.user.streak;
  document.getElementById("xp-count").textContent = state.user.xp;
  document.getElementById("guest-save-banner").classList.toggle("hidden", !isGuest);

  const wr = state.user.matches > 0 ? `${Math.round((state.user.wins / state.user.matches) * 100)}%` : "—";
  document.getElementById("kpi-matches").textContent = state.user.matches;
  document.getElementById("kpi-winrate").textContent = wr;
  document.getElementById("kpi-combo").textContent = `${state.user.bestCombo}x`;

  document.getElementById("profile-name").textContent = state.user.name;
  document.getElementById("profile-type").textContent = isGuest ? "Guest (Zero Data Saved)" : "Google Account (Progress Saved)";
  document.getElementById("profile-streak").textContent = `${state.user.streak}d`;
  document.getElementById("profile-xp").textContent = state.user.xp;
  document.getElementById("profile-backend").textContent = APP_CONFIG.backendConnected ? "Live" : "Mock";
}

function renderSubjects() {
  const grid = document.getElementById("subject-grid");
  grid.innerHTML = "";
  SUBJECTS.forEach((subj) => {
    const btn = document.createElement("button");
    btn.className = "subject-card";
    btn.innerHTML = `
      <div class="subj-icon-box" style="background:${subj.glow};border:1px solid ${subj.accent}55;">${subj.icon}</div>
      <div class="subj-title">${subj.name}</div>
      <div class="subj-exam">${subj.exam}</div>
      <div class="subj-topics">${subj.topics}</div>
    `;
    btn.onclick = () => startBattle(subj);
    grid.appendChild(btn);
  });
}

function buildBackendPlaceholderQuestions(subject) {
  return Array.from({ length: 5 }, (_, i) => ({
    id: `${subject.id}_${i + 1}`,
    text: `[${subject.name}] Question Slot #${i + 1} — Connect backend API to sync real exam MCQs for ${subject.topics}.`,
    options: ["Option A (Backend)", "Option B (Backend)", "Option C (Backend)", "Option D (Backend)"],
    correctIndex: 0,
    explanation: "Live step-by-step explanation will load here once your Supabase/AI backend is wired."
  }));
}

function startBattle(subject) {
  state.currentSubject = subject || SUBJECTS[0];
  state.qIndex = 0;
  state.scoreYou = 0;
  state.scoreRival = 0;
  state.combo = 0;
  state.questions = buildBackendPlaceholderQuestions(state.currentSubject);
  document.getElementById("vs-you-name").textContent = state.user.name;
  showScreen("screen-battle");
  renderQuestion();
}

function startTimer() {
  clearInterval(state.timerId);
  state.timer = 15;
  const el = document.getElementById("battle-timer");
  const fill = document.getElementById("timer-bar-fill");
  el.textContent = state.timer;
  fill.style.width = "100%";
  state.timerId = setInterval(() => {
    state.timer -= 1;
    el.textContent = state.timer;
    fill.style.width = `${Math.max(0, (state.timer / 15) * 100)}%`;
    if (state.timer <= 0) {
      clearInterval(state.timerId);
      handleAnswer(-1);
    }
  }, 1000);
}

function renderQuestion() {
  const q = state.questions[state.qIndex];
  document.getElementById("battle-subject").textContent = state.currentSubject.name;
  document.getElementById("battle-q-num").textContent = `Question ${state.qIndex + 1} of ${state.questions.length}`;
  document.getElementById("score-you").textContent = state.scoreYou;
  document.getElementById("score-rival").textContent = state.scoreRival;
  document.getElementById("combo-you").textContent = `${state.combo}x Combo`;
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
    if (state.combo > state.user.bestCombo) state.user.bestCombo = state.combo;
  } else {
    state.combo = 0;
  }
  if (Math.random() > 0.4) state.scoreRival += 100;

  document.getElementById("score-you").textContent = state.scoreYou;
  document.getElementById("score-rival").textContent = state.scoreRival;
  document.getElementById("combo-you").textContent = `${state.combo}x Combo`;
  document.getElementById("explanation-text").textContent = q.explanation;
  document.getElementById("explanation-box").classList.remove("hidden");
  document.getElementById("btn-next-question").textContent =
    state.qIndex + 1 < state.questions.length ? "Next →" : "See Results";
}

function finishBattle() {
  admob.recordBattleCompleted();
  const won = state.scoreYou >= state.scoreRival;
  const earnedXp = Math.max(15, Math.round(state.scoreYou / 10));

  state.user.matches += 1;
  if (won) state.user.wins += 1;

  if (state.mode === "google") {
    state.user.xp += earnedXp;
    saveGoogleProfile();
    document.getElementById("result-save-status").textContent = `Saved to Google account: +${earnedXp} XP added to your rank.`;
  } else {
    document.getElementById("result-save-status").textContent = `Guest mode: +${earnedXp} XP preview only (not saved).`;
  }

  document.getElementById("result-trophy").textContent = won ? "🏆" : "⚔️";
  document.getElementById("result-title").textContent = won ? "Victory!" : "Good Fight!";
  document.getElementById("result-summary").textContent = `${state.currentSubject.name} • 1v1 Arena`;
  document.getElementById("res-you").textContent = state.scoreYou;
  document.getElementById("res-rival").textContent = state.scoreRival;
  document.getElementById("res-xp").textContent = `+${earnedXp}`;

  const go = () => showScreen("screen-result");
  if (admob.canShowInterstitial()) admob.showInterstitialPreview(go);
  else go();
}

function renderLeaderboard() {
  const podium = document.getElementById("podium-row");
  const top3 = [MOCK_LEADERBOARD[1], MOCK_LEADERBOARD[0], MOCK_LEADERBOARD[2]];
  podium.innerHTML = top3.map((r, i) => `
    <div class="podium-card ${i === 1 ? "first" : ""}">
      <div style="font-size:${i === 1 ? "26px" : "20px"}">${i === 1 ? "🥇" : i === 0 ? "🥈" : "🥉"}</div>
      <div style="font-weight:800;font-size:12px;margin-top:4px">${r.name}</div>
      <div style="font-size:11px;color:#38bdf8;font-weight:700">${r.xp} XP</div>
    </div>
  `).join("");

  const list = document.getElementById("leaderboard-list");
  const rows = [...MOCK_LEADERBOARD];
  if (state.mode === "google") {
    rows.push({ rank: "You", name: `${state.user.name} (Saved)`, xp: state.user.xp, streak: state.user.streak });
  }
  list.innerHTML = rows.map((r) => `
    <div class="lb-row">
      <div><strong>#${r.rank}</strong> ${r.name}</div>
      <div>🔥 ${r.streak}d • <strong style="color:#38bdf8">${r.xp} XP</strong></div>
    </div>
  `).join("");
}

function appendChatBubble(text, role = "bot") {
  const stream = document.getElementById("ai-chat-stream");
  const div = document.createElement("div");
  div.className = `chat-bubble ${role}`;
  div.innerHTML = text.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>").replace(/\*(.*?)\*/g, "<em>$1</em>");
  stream.appendChild(div);
  stream.scrollTop = stream.scrollHeight;
}

async function handleAiSubmit(promptText) {
  const q = promptText.trim();
  if (!q) return;
  appendChatBubble(q, "user");
  const input = document.getElementById("ai-chat-input");
  input.value = "";
  const reply = await askAiDoubtSolver(q, state.currentSubject?.name || "General");
  appendChatBubble(reply, "bot");
}

function openPolicyModal(type) {
  const modal = document.getElementById("info-modal");
  const title = document.getElementById("info-modal-title");
  const body = document.getElementById("info-modal-body");
  if (type === "privacy") {
    title.textContent = "Privacy Policy";
    body.innerHTML = "<p>Google Sign-In saves your XP, streaks, win rate, and leaderboard rank. Guest mode is completely non-persistent and stores zero data on exit.</p>";
  } else if (type === "ad-policy") {
    title.textContent = "AdMob Placement & Policy Map";
    body.innerHTML = "<ul><li><strong>Banner:</strong> Home/Lobby only (zero overlap in battle)</li><li><strong>Interstitial:</strong> Every 2 battles with 3-min cooldown</li><li><strong>Rewarded:</strong> User-initiated 50-50, +10s timer, AI breakdown, and AI Pro boost (no cash/UPI payouts)</li></ul>";
  } else {
    title.textContent = "Terms & Ad Disclosure";
    body.innerHTML = "<p>Educational exam preparation app for competitive aspirants. Backend MCQs & live AI APIs sync after deployment.</p>";
  }
  modal.classList.remove("hidden");
}

// Init
document.getElementById("banner-id-label").textContent = APP_CONFIG.admob.units.bannerLobby;
renderSubjects();

document.getElementById("btn-google-login").onclick = () => {
  state.mode = "google";
  state.user = loadGoogleProfile();
  showScreen("screen-home");
};
document.getElementById("btn-guest-login").onclick = () => {
  state.mode = "guest";
  state.user = { name: "Guest", xp: 0, streak: 0, matches: 0, wins: 0, bestCombo: 0 };
  showScreen("screen-home");
};
document.getElementById("btn-upgrade-google").onclick = () => showScreen("screen-auth");
document.getElementById("btn-switch-account").onclick = () => {
  clearInterval(state.timerId);
  state.mode = null;
  showScreen("screen-auth");
};

document.getElementById("btn-quick-battle").onclick = () => startBattle(SUBJECTS[0]);
document.getElementById("btn-open-ai-from-home").onclick = () => showScreen("screen-ai");
document.getElementById("btn-exit-battle").onclick = () => { clearInterval(state.timerId); showScreen("screen-home"); };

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
        b.disabled = true; b.style.opacity = "0.35"; removed += 1;
      }
    });
  });
};
document.getElementById("btn-lifeline-time").onclick = () => {
  admob.showRewardedPreview("+10s Timer Boost", APP_CONFIG.admob.units.rewardedLifeline, () => {
    state.timer += 10;
    document.getElementById("battle-timer").textContent = state.timer;
  });
};
document.getElementById("btn-ask-ai-about-q").onclick = () => {
  clearInterval(state.timerId);
  const q = state.questions[state.qIndex];
  showScreen("screen-ai");
  handleAiSubmit(`Explain this ${state.currentSubject.name} question: ${q.text}`);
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
    document.getElementById("result-save-status").textContent = "AI Breakdown unlocked — open AI Tutor tab to ask follow-up doubts!";
  });
};
document.getElementById("btn-ai-boost").onclick = () => {
  admob.showRewardedPreview("AI Tutor Pro Session", APP_CONFIG.admob.units.rewardedAiDoubtBoost, () => {
    appendChatBubble("⚡ **AI Pro Boost Activated!** Extra detailed exam tricks unlocked for this session.", "bot");
  });
};

document.getElementById("ai-chat-form").onsubmit = (e) => {
  e.preventDefault();
  handleAiSubmit(document.getElementById("ai-chat-input").value);
};
document.querySelectorAll(".prompt-chip").forEach((chip) => {
  chip.onclick = () => handleAiSubmit(chip.dataset.prompt);
});

document.getElementById("btn-play-again").onclick = () => startBattle(state.currentSubject);
document.getElementById("btn-back-home").onclick = () => showScreen("screen-home");
document.getElementById("btn-share-challenge").onclick = async () => {
  const text = `Can you beat my ExamBattle score (${state.user.xp} XP)?`;
  if (navigator.share) { try { await navigator.share({ title: "ExamBattle Arena", text }); } catch {} }
  else alert(text);
};

document.querySelectorAll("[data-open-modal]").forEach((el) => {
  el.onclick = () => openPolicyModal(el.dataset.openModal);
});
document.getElementById("btn-close-info-modal").onclick = () => {
  document.getElementById("info-modal").classList.add("hidden");
};
