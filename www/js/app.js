import { APP_CONFIG } from "./config.js";
import { SUBJECTS } from "./subjects.js";
import { admob } from "./admob.js";
import { askAiDoubtSolver } from "./ai-solver.js";
import { LiveArenaEngine } from "./live-arena.js";

const STORAGE_KEY_GOOGLE = "exambattle_google_profile_v3";

const SUBJECT_CATEGORIES = {
  polity: "ssc",
  history: "ssc",
  geography: "defence",
  economy: "ssc",
  physics: "science",
  chemistry: "science",
  biology: "science",
  reasoning: "speed",
  math: "speed",
  current_affairs: "ssc",
  computer: "speed",
  static_gk: "defence"
};

const state = {
  mode: null, // "google" | "guest"
  lang: "Hinglish",
  filter: "all",
  user: { name: "Guest", xp: 0, streak: 0, matches: 0, wins: 0, bestCombo: 0, vault: [] },
  currentSubject: null,
  qIndex: 0,
  scoreYou: 0,
  scoreRival: 0,
  combo: 0,
  timer: 15,
  timerId: null,
  questions: [],
  pendingSubject: null,
  selectedQuestionCount: 10,
  raceStatus: "Synced 1v1 clock active — first correct answer gets +150!"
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
    return raw ? JSON.parse(raw) : { name: "Google Aspirant", xp: 0, streak: 1, matches: 0, wins: 0, bestCombo: 0, vault: [] };
  } catch {
    return { name: "Google Aspirant", xp: 0, streak: 1, matches: 0, wins: 0, bestCombo: 0, vault: [] };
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

  if (id === "screen-auth" || id === "screen-battle") {
    nav.classList.add("hidden");
    banner.classList.add("hidden");
  } else {
    nav.classList.remove("hidden");
    banner.classList.toggle("hidden", id !== "screen-home");
    document.querySelectorAll(".nav-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.target === id);
    });
  }
  if (id === "screen-profile") renderVault();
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
  document.getElementById("btn-lang-toggle").textContent = state.lang;
  document.getElementById("guest-save-banner").classList.toggle("hidden", !isGuest);

  const wr = state.user.matches > 0 ? `${Math.round((state.user.wins / state.user.matches) * 100)}%` : "—";
  document.getElementById("kpi-matches").textContent = state.user.matches;
  document.getElementById("kpi-winrate").textContent = wr;
  document.getElementById("kpi-combo").textContent = `${state.user.bestCombo}x`;
  document.getElementById("vault-count").textContent = (state.user.vault || []).length;

  document.getElementById("profile-name").textContent = state.user.name;
  document.getElementById("profile-type").textContent = isGuest ? "Guest (Zero Data Saved)" : "Google Account (Progress Saved)";
  document.getElementById("profile-streak").textContent = `${state.user.streak}d`;
  document.getElementById("profile-xp").textContent = state.user.xp;
  document.getElementById("profile-backend").textContent = APP_CONFIG.backendConnected ? "Live" : "Mock";
}

function renderSubjects() {
  const grid = document.getElementById("subject-grid");
  const filtered = SUBJECTS.filter((s) => state.filter === "all" || SUBJECT_CATEGORIES[s.id] === state.filter);
  document.getElementById("subject-count-badge").textContent = filtered.length;
  grid.innerHTML = "";
  filtered.forEach((subj) => {
    const btn = document.createElement("button");
    btn.className = "subject-card";
    btn.style.borderTop = `2px solid ${subj.accent}`;
    btn.innerHTML = `
      <div class="subj-icon-box" style="background:${subj.glow};border:1px solid ${subj.accent}66;">${subj.icon}</div>
      <div class="subj-title">${subj.name}</div>
      <div class="subj-exam">${subj.exam}</div>
      <div class="subj-topics">${subj.topics}</div>
    `;
    btn.onclick = () => startBattle(subj);
    grid.appendChild(btn);
  });
}

function renderVault() {
  const list = document.getElementById("vault-list");
  const statusEl = document.getElementById("vault-status-label");
  const items = state.user.vault || [];
  statusEl.textContent = state.mode === "google" ? "Saved on Google profile" : "Guest mode: not saved";
  if (!items.length) {
    list.innerHTML = `<div class="vault-item muted">No saved mistakes yet. Wrong battle questions appear here for Google users.</div>`;
    return;
  }
  list.innerHTML = items.slice(-8).reverse().map((v) => `
    <div class="vault-item"><strong>${v.subject}:</strong> ${v.text}</div>
  `).join("");
}

function buildBackendPlaceholderQuestions(subject) {
  return Array.from({ length: 5 }, (_, i) => ({
    id: `${subject.id}_${i + 1}`,
    text: `[${subject.name}] Question Slot #${i + 1} — Connect backend API to sync real exam MCQs (${state.lang}).`,
    options: ["Option A (Backend)", "Option B (Backend)", "Option C (Backend)", "Option D (Backend)"],
    correctIndex: 0,
    explanation: "Live step-by-step explanation will load here once your Supabase/AI backend is wired."
  }));
}


let liveArena = null;

function openQuizSetupModal(subject) {
  state.pendingSubject = subject || SUBJECTS[0];
  document.getElementById("setup-subject-title").textContent = `${state.pendingSubject.name} — Quiz Length`;
  document.querySelectorAll(".count-opt-btn").forEach((b) => {
    b.classList.toggle("active", Number(b.dataset.count) === state.selectedQuestionCount);
  });
  document.getElementById("quiz-setup-modal").classList.remove("hidden");
}

function buildBackendPlaceholderQuestions(subject, count = 10) {
  return Array.from({ length: count }, (_, i) => ({
    id: `${subject.id}_${i + 1}`,
    text: `[${subject.name}] Q${i + 1}/${count} — Synced from Supabase questions bank (${state.lang}).`,
    options: ["Option A (DB)", "Option B (DB)", "Option C (DB)", "Option D (DB)"],
    correctIndex: 0,
    explanation: "Verified explanation + source reference loads here after DB/API wiring."
  }));
}

async function launchLiveBattle(subject, count) {
  liveArena?.destroy();
  state.currentSubject = subject || SUBJECTS[0];
  state.selectedQuestionCount = count || 10;
  state.qIndex = 0;
  state.scoreYou = 0;
  state.scoreRival = 0;
  state.combo = 0;
  state.raceStatus = "Live 1v1 clock started — answer first for +150!";
  state.questions = buildBackendPlaceholderQuestions(state.currentSubject, state.selectedQuestionCount);

  liveArena = new LiveArenaEngine({
    onSyncState: (ev) => {
      if (ev.type === "rival_scored") {
        state.scoreRival = ev.scoreRival;
        document.getElementById("score-rival").textContent = state.scoreRival;
        const msg = ev.isFirst
          ? `⚡ Rival answered FIRST (+${ev.points} pts)!`
          : `Rival answered right (+${ev.points} pts).`;
        setRaceBanner(msg);
      }
    },
    onMatchEnd: () => finishBattle()
  });

  await liveArena.createOrJoinRoom({
    subjectId: state.currentSubject.id,
    questionCount: state.selectedQuestionCount,
    userId: state.user.name,
    questions: state.questions
  });

  document.getElementById("vs-you-name").textContent = state.user.name;
  showScreen("screen-battle");
  renderQuestion();
}

function setRaceBanner(text) {
  let el = document.getElementById("race-status-banner");
  const qCard = document.querySelector(".question-card");
  if (!el && qCard) {
    el = document.createElement("div");
    el.id = "race-status-banner";
    el.className = "race-banner";
    qCard.parentNode.insertBefore(el, qCard);
  }
  if (el) el.textContent = text;
}

function startBattle(subject) { openQuizSetupModal(subject); }
function _legacyStartBattle(subject) {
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
  const res = liveArena?.submitPlayerAnswer(state.qIndex, selectedIdx) || { isCorrect: selectedIdx === q.correctIndex, isFirst: true, points: 100, scoreRival: state.scoreRival };
  const buttons = document.querySelectorAll(".option-btn");
  buttons.forEach((b, idx) => {
    b.disabled = true;
    if (idx === q.correctIndex) b.classList.add("correct");
    if (idx === selectedIdx && idx !== q.correctIndex) b.classList.add("wrong");
  });

  if (res.isCorrect) {
    state.combo += 1;
    state.scoreYou += res.points + (state.combo > 1 ? 25 : 0);
    if (state.combo > state.user.bestCombo) state.user.bestCombo = state.combo;
    setRaceBanner(res.isFirst ? `🏆 You answered FIRST! +${res.points} speed pts` : `✅ Correct! +${res.points} pts`);
  } else {
    state.combo = 0;
    setRaceBanner("❌ Wrong / Timeout — 0 pts this round.");
    if (state.mode === "google") {
      state.user.vault = [...(state.user.vault || []), { subject: state.currentSubject.name, text: q.text }];
      saveGoogleProfile();
    }
  }
  state.scoreRival = res.scoreRival;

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
    body.innerHTML = "<p>Google Sign-In saves XP, streaks, win rate, Mistake Vault, and rank. Guest mode is non-persistent and stores zero data on exit.</p>";
  } else if (type === "ad-policy") {
    title.textContent = "AdMob Placement & Policy Map";
    body.innerHTML = "<ul><li><strong>Banner:</strong> Home/Lobby only</li><li><strong>Interstitial:</strong> Every 2 battles with 3-min cooldown</li><li><strong>Rewarded:</strong> User-initiated 50-50, +10s timer, AI breakdown, and AI Pro (no cash/UPI payouts)</li></ul>";
  } else {
    title.textContent = "Terms & Ad Disclosure";
    body.innerHTML = "<p>Educational exam prep app. Backend MCQs & live AI APIs sync after deployment.</p>";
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
  state.user = { name: "Guest", xp: 0, streak: 0, matches: 0, wins: 0, bestCombo: 0, vault: [] };
  showScreen("screen-home");
};
document.getElementById("btn-upgrade-google").onclick = () => showScreen("screen-auth");
document.getElementById("btn-switch-account").onclick = () => {
  clearInterval(state.timerId);
  state.mode = null;
  showScreen("screen-auth");
};

document.getElementById("btn-lang-toggle").onclick = () => {
  const order = ["Hinglish", "Hindi", "EN"];
  state.lang = order[(order.indexOf(state.lang) + 1) % order.length];
  renderHud();
};

document.querySelectorAll(".filter-pill").forEach((pill) => {
  pill.onclick = () => {
    document.querySelectorAll(".filter-pill").forEach((p) => p.classList.remove("active"));
    pill.classList.add("active");
    state.filter = pill.dataset.filter;
    renderSubjects();
  };
});

document.getElementById("btn-open-vault").onclick = () => showScreen("screen-profile");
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
document.getElementById("btn-ai-clear").onclick = () => {
  document.getElementById("ai-chat-stream").innerHTML =
    `<div class="chat-bubble bot"><strong>Chat cleared.</strong> Ask any doubt to start fresh!</div>`;
};

document.getElementById("ai-chat-form").onsubmit = (e) => {
  e.preventDefault();
  handleAiSubmit(document.getElementById("ai-chat-input").value);
};
document.querySelectorAll(".prompt-chip").forEach((chip) => {
  chip.onclick = () => handleAiSubmit(chip.dataset.prompt);
});

document.querySelectorAll(".count-opt-btn").forEach((btn) => {
  btn.onclick = () => {
    document.querySelectorAll(".count-opt-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    state.selectedQuestionCount = Number(btn.dataset.count);
  };
});
document.getElementById("btn-confirm-start-battle").onclick = () => {
  document.getElementById("quiz-setup-modal").classList.add("hidden");
  launchLiveBattle(state.pendingSubject, state.selectedQuestionCount);
};
document.getElementById("btn-cancel-setup-modal").onclick = () => {
  document.getElementById("quiz-setup-modal").classList.add("hidden");
};
document.getElementById("btn-play-again").onclick = () => launchLiveBattle(state.currentSubject, state.selectedQuestionCount);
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
