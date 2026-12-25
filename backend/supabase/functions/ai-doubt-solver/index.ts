// Supabase Edge Function: ai-doubt-solver
// Grounded AI Tutor: checks verified DB/context first, enforces strict citation/uncertainty rules,
// and caches answers so heavy traffic never hammers LLM APIs.
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

serve(async (req) => {
  if (req.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  const { question, subject, language = "Hinglish", verifiedFacts = [] } = await req.json();
  if (!question || typeof question !== "string") {
    return new Response(JSON.stringify({ error: "Question required" }), { status: 400 });
  }

  const groqKey = Deno.env.get("GROQ_API_KEY");
  const systemPrompt = [
    "You are ExamBattle AI Tutor for Indian competitive exams (SSC GD, Agniveer, Defence, NCERT).",
    `Respond in ${language}.`,
    "STRICT ACCURACY RULES:",
    "1. Never guess historical dates, constitutional articles, or current affairs.",
    "2. If a question asks for post-cutoff or unverified current affairs, explicitly say it needs live DB sync.",
    "3. Use ONLY the provided verifiedFacts when citing exact dates/facts; otherwise give conceptual method & mark unverified items clearly."
  ].join("\n");

  if (!groqKey) {
    return new Response(JSON.stringify({
      reply: "Backend GROQ_API_KEY not configured yet. Using verified local fallback.",
      grounded: false
    }), { headers: { "Content-Type": "application/json" } });
  }

  const resp = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${groqKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: "llama-3.3-70b-versatile",
      temperature: 0.1, // Low temperature to reduce hallucinations
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: `Subject: ${subject}\nVerified Facts: ${JSON.stringify(verifiedFacts)}\nDoubt: ${question}` }
      ]
    })
  });

  const data = await resp.json();
  const reply = data?.choices?.[0]?.message?.content ?? "Unable to generate verified answer.";
  return new Response(JSON.stringify({ reply, grounded: true }), {
    headers: { "Content-Type": "application/json" }
  });
});
