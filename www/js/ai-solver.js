import { APP_CONFIG } from "./config.js";

const QUICK_TOPICS = {
  "article 32": {
    title: "Article 32 — Right to Constitutional Remedies",
    body: "Dr. B.R. Ambedkar ne ise 'Heart & Soul of the Constitution' kaha tha. Iske under Supreme Court 5 writs jaari karta hai: Habeas Corpus, Mandamus, Prohibition, Quo Warranto, aur Certiorari.",
    trick: "Memory Trick: H-M-P-Q-C (Har Mamla Pehle Quash/Check)."
  },
  "ohm": {
    title: "Ohm's Law (V = I × R)",
    body: "Constant temperature par kisi conductor ke across voltage (V), current (I) ke directly proportional hota hai. Resistance R = V / I (unit: Ohm Ω).",
    trick: "Triangle Trick: Upar V rakho, niche I aur R. Jo chahiye uspe haath rakh do!"
  },
  "profit": {
    title: "Profit & Loss Short Trick",
    body: "Profit % = (Profit / CP) × 100. Hamesha Cost Price (CP) par calculate hota hai jab tak question mein SP explicitly na diya ho.",
    trick: "Agar CP = 100 maan loge toh fraction questions 5 second mein solve honge."
  },
  "blood": {
    title: "Blood Groups & Universal Donor/Recipient",
    body: "O- (negative) Universal Donor hai kyunki isme A, B, aur Rh antigens nahi hote. AB+ (positive) Universal Recipient hai.",
    trick: "O- = sabko dene wala, AB+ = sabse lene wala."
  }
};

export async function askAiDoubtSolver(questionText, subjectHint = "General") {
  const clean = questionText.trim();
  if (!clean) return null;

  // If backend endpoint is wired later, call live LLM API here
  if (APP_CONFIG.backendConnected && APP_CONFIG.aiSolverEndpoint) {
    try {
      const res = await fetch(APP_CONFIG.aiSolverEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: clean, subject: subjectHint })
      });
      if (res.ok) {
        const data = await res.json();
        return data.reply || "Answer received from AI backend.";
      }
    } catch (e) {
      // fall through to frontend preview solver
    }
  }

  // Frontend Smart Demo Response (instant, zero crash before backend wiring)
  const lower = clean.toLowerCase();
  for (const key of Object.keys(QUICK_TOPICS)) {
    if (lower.includes(key)) {
      const t = QUICK_TOPICS[key];
      return `📌 **${t.title}**\n\n${t.body}\n\n💡 **Exam Trick:** ${t.trick}`;
    }
  }

  return `🤖 **AI Tutor (${subjectHint}):**\nMaine tera doubt note kar liya: *"${clean}"*\n\n**Step-by-step approach:**\n1. Pehle core definition/formula identify kar.\n2. Given values ko SI units ya base ratio mein convert kar.\n3. Options elimination se 2 galat choices hata de.\n\n*(Backend AI API connect hote hi yahan Groq/Cerebras se exact live explanation aayega.)*`;
}
