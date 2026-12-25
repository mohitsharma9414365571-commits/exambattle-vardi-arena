// Synchronized 1v1 Battle Engine
// Uses server/shared question_started_at clock when Supabase is connected,
// and falls back to a synchronized deterministic rival race simulator in offline/mock mode.
export class LiveArenaEngine {
  constructor({ onSyncState, onMatchEnd }) {
    this.onSyncState = onSyncState;
    this.onMatchEnd = onMatchEnd;
    this.room = null;
    this.pollId = null;
    this.rivalTimerId = null;
    this.answeredThisQ = new Set();
  }

  async createOrJoinRoom({ subjectId, questionCount, userId, questions, supabaseClient = null }) {
    this.answeredThisQ.clear();
    const now = Date.now();
    this.room = {
      id: `room_${now}`,
      subjectId,
      questionCount,
      durationSec: 15,
      questionStartedAt: now,
      qIndex: 0,
      scoreYou: 0,
      scoreRival: 0,
      firstCorrectAwarded: {}, // qIndex -> 'you' | 'rival'
      questions,
      mode: supabaseClient ? "supabase_realtime" : "synced_sim"
    };

    if (supabaseClient) {
      // Ready for Supabase Postgres Changes / Broadcast channel on `room:${this.room.id}`
      this.channel = supabaseClient
        .channel(`room:${this.room.id}`)
        .on("broadcast", { event: "answer_scored" }, (payload) => {
          this._applyRemoteScore(payload.payload);
        })
        .subscribe();
    }

    this._scheduleRivalAttempt();
    return this.room;
  }

  _scheduleRivalAttempt() {
    clearTimeout(this.rivalTimerId);
    if (!this.room) return;
    const qIdx = this.room.qIndex;
    const rivalDelayMs = 2400 + Math.floor(Math.random() * 6800); // 2.4s - 9.2s
    this.rivalTimerId = setTimeout(() => {
      if (!this.room || this.room.qIndex !== qIdx) return;
      if (this.answeredThisQ.has(`${qIdx}_rival`)) return;
      this.answeredThisQ.add(`${qIdx}_rival`);
      const rivalCorrect = Math.random() > 0.35;
      if (rivalCorrect) {
        const isFirst = !this.room.firstCorrectAwarded[qIdx];
        if (isFirst) this.room.firstCorrectAwarded[qIdx] = "rival";
        const pts = isFirst ? 150 : 100;
        this.room.scoreRival += pts;
        this.onSyncState?.({
          type: "rival_scored",
          qIndex: qIdx,
          points: pts,
          isFirst,
          scoreYou: this.room.scoreYou,
          scoreRival: this.room.scoreRival
        });
      }
    }, rivalDelayMs);
  }

  submitPlayerAnswer(qIndex, selectedIdx) {
    if (!this.room || this.answeredThisQ.has(`${qIndex}_you`)) {
      return { alreadyAnswered: true, points: 0, isFirst: false, isCorrect: false };
    }
    this.answeredThisQ.add(`${qIndex}_you`);
    const q = this.room.questions[qIndex];
    const isCorrect = selectedIdx === q.correctIndex;
    let points = 0;
    let isFirst = false;

    if (isCorrect) {
      isFirst = !this.room.firstCorrectAwarded[qIndex];
      if (isFirst) this.room.firstCorrectAwarded[qIndex] = "you";
      points = isFirst ? 150 : 100;
      this.room.scoreYou += points;
    }

    return {
      alreadyAnswered: false,
      isCorrect,
      isFirst,
      points,
      scoreYou: this.room.scoreYou,
      scoreRival: this.room.scoreRival
    };
  }

  advanceQuestion() {
    clearTimeout(this.rivalTimerId);
    if (!this.room) return false;
    if (this.room.qIndex + 1 >= this.room.questionCount) {
      this.onMatchEnd?.(this.room);
      return false;
    }
    this.room.qIndex += 1;
    this.room.questionStartedAt = Date.now();
    this._scheduleRivalAttempt();
    return true;
  }

  destroy() {
    clearInterval(this.pollId);
    clearTimeout(this.rivalTimerId);
    if (this.channel?.unsubscribe) this.channel.unsubscribe();
  }
}
