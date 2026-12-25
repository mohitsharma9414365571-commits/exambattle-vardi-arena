import { APP_CONFIG } from "./config.js";

// Verified reference facts (low-hallucination anchor for history/polity/science)
const VERIFIED_FACTS = {
  "article 32": {
    title: "Article 32 — Right to Constitutional Remedies",
    verified: true,
    body: "Constitution of India ke Article 32 ke tahat Supreme Court 5 writs (Habeas Corpus, Mandamus, Prohibition, Quo Warranto, Certiorari) jaari kar sakta hai. Dr. B.R. Ambedkar ne ise 'Heart and Soul' kaha.",
    trick: "Trick: H-M-P-Q-C"
  },
  "ohm": {
    title: "Ohm's Law (V = I × R)",
    verified: true,
    body: "Constant temperature par potential difference (V) current (I) ke proportional hota hai; R = V / I (SI unit: Ohm).",
    trick: "Trick: V upar, I × R niche."
  },
  "1857": {
    title: "1857 Revolt",
    verified: true,
    body: "First War of Indian Independence / Sepoy Mutiny 1857 mein shuru hui (Meerut cantonment, May 1857).",
    trick: "Date check: Always verify exact day/month from NCERT."
  }
};

export async function askAiDoubtSolver(questionText, subjectHint = "General", lang = "Hinglish") {
  const clean = questionText.trim();
  if (!clean) return null;

  const lower = clean.toLowerCase();
  const matchedFacts = Object.entries(VERIFIED_FACTS)
    .filter(([k]) => lower.includes(k))
    .map(([, v]) => v);

  if (APP_CONFIG.backendConnected && APP_CONFIG.endpoints.aiDoubtSolver) {
    try {
      const res = await fetch(APP_CONFIG.endpoints.aiDoubtSolver, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: clean,
          subject: subjectHint,
          language: lang,
          verifiedFacts: matchedFacts
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.reply) return data.reply;
      }
    } catch (_) {
      // Fallback to verified anchor below
    }
  }

  if (matchedFacts.length > 0) {
    const f = matchedFacts[0];
    return `✅ **${f.title}** *(Verified Anchor)*\n\n${f.body}\n\n💡 ${f.trick}`;
  }

  if (lower.includes("current affairs") || lower.includes("2026") || lower.includes("2027")) {
    return `⚠️ **Current Affairs Accuracy Guard:** Live Current Affairs ke liye backend \`questions\` table + scheduled sync connect karna zaroori hai taaki galat/purana data na aaye.`;
  }

  return `🤖 **AI Tutor (${subjectHint} • ${lang}):**\nDoubt: *"${clean}"*\n\n1. Core concept/formula likho.\n2. Exact dates/facts ke liye backend Edge Function (\`ai-doubt-solver\`) connect karo.\n3. Elimination se 2 galat options hatao.`;
}
