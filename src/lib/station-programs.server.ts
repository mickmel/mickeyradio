import { streamResponse } from "@lovable.dev/ai-gateway";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { dailyMixDay } from "./daily-mix";
import { interestTopics, pickQuestions, recallSegment, stationEpisodeId, type ProgramStation } from "./station-programs";

async function generateText(instructions: string, input: string) {
  let text = "";
  const stream = await streamResponse({ model: "openai/gpt-6-astra", instructions, input });
  for await (const event of stream) if (event.type === "response.output_text.delta") text += event.delta;
  return text.trim();
}

const spokenRules = "Write for listening aloud: plain sentences, no markdown, lists, URLs, emojis or headings. Only state well-established general knowledge; if unsure, say so instead of guessing. Never invent personal details about the listener.";

async function brainScript(db: SupabaseClient<Database>, userId: string) {
  const { fetchRippleRecall } = await import("./ripple-recall.server");
  let recall = "";
  try {
    const due = await fetchRippleRecall({ kind: "due" });
    if (due.kind === "due") recall = recallSegment(due.page.items);
  } catch { console.error("Brain Gym: Ripple Recall unavailable"); }
  const profile = await db.from("profiles").select("interests").eq("id", userId).maybeSingle();
  const topics = interestTopics(profile.data?.interests ?? "");
  const challenges = await generateText(
    `You host Brain Gym, a short audio workout. ${spokenRules} Write exactly three quick challenges (a riddle, a mental-math or logic puzzle, and a trivia question). For each: say the challenge, then "Take a moment." then give the answer and a one-sentence explanation. Under 350 words total.`,
    topics.length ? `Lean toward these interests where it fits: ${topics.join(", ")}.` : "Pick broadly interesting topics.",
  );
  return [
    "Welcome to Brain Gym.",
    recall,
    challenges ? `${recall ? "Now a few fresh challenges." : ""}\n\n${challenges}` : "",
    "That's your Brain Gym for today.",
  ].filter(Boolean).join("\n\n");
}

async function curiosityScript(db: SupabaseClient<Database>, userId: string) {
  const since = new Date(Date.now() - 3 * 86400000).toISOString();
  const [telegram, voice, profile] = await Promise.all([
    db.from("telegram_messages").select("text").eq("user_id", userId).gte("created_at", since).order("created_at", { ascending: false }).limit(50),
    db.from("voice_note_drafts").select("transcript").eq("user_id", userId).gte("created_at", since).order("created_at", { ascending: false }).limit(50),
    db.from("profiles").select("interests").eq("id", userId).maybeSingle(),
  ]);
  const questions = pickQuestions([...(telegram.data ?? []).map(t => t.text), ...(voice.data ?? []).map(v => v.transcript)]);
  const topics = interestTopics(profile.data?.interests ?? "");
  const day = Number(dailyMixDay().replace(/-/g, ""));
  const fill = questions.length >= 2 || !topics.length ? [] : [topics[day % topics.length]!];
  if (!questions.length && !fill.length) return "";
  const body = await generateText(
    `You host Curiosity Radio, a warm, curious explainer show. ${spokenRules} For each question, give a clear, engaging answer of about 250 words. For each topic, pick one specific surprising angle and explain it in about 350 words. Introduce each segment naturally.`,
    [...questions.map(q => `Listener question: ${q}`), ...fill.map(t => `Topic from the listener's interests: ${t}`)].join("\n"),
  );
  return body ? `Welcome to Curiosity Radio.\n\n${body}\n\nThat's Curiosity Radio for today. Send a question ending with a question mark by voice note or Telegram, and it may feature next time.` : "";
}

// One owner/day-stable edition per station; reuses an existing edition instead of regenerating.
export async function prepareStationProgram(db: SupabaseClient<Database>, userId: string, station: ProgramStation, scheduled = false) {
  const day = dailyMixDay();
  const id = await stationEpisodeId(userId, day, station);
  const existing = await db.from("episodes").select("id,audio_status,audio_path").eq("id", id).eq("user_id", userId).maybeSingle();
  if (existing.error) throw new Error("Station edition could not be read.");
  if (!existing.data) {
    const script = (station === "brain" ? await brainScript(db, userId) : await curiosityScript(db, userId)).slice(0, 12000);
    if (script.length < 20) return { episodeId: null, reason: station === "curiosity" ? "Add interests in Settings or send a question ending with a question mark." : "Nothing could be prepared." };
    const saved = await db.from("episodes").upsert({
      id, user_id: userId, station_id: station,
      title: `${station === "brain" ? "Brain Gym" : "Curiosity Radio"} · ${day}`,
      description: station === "brain" ? "Your due Ripple Recall prompts, then fresh challenges." : "Your questions and interests, explained.",
      transcript: script, privacy: "personal", script_final: true, is_sample: false, audio_status: "waiting", duration_seconds: 0,
    }, { onConflict: "id", ignoreDuplicates: true });
    if (saved.error) throw new Error("Station edition could not be saved.");
  }
  if (!existing.data?.audio_path) {
    const remake = existing.data?.audio_status === "failed";
    const queued = scheduled
      ? await db.rpc("worker_enqueue_internal", { u: userId, eid: id, p_priority: "preload", p_remake: remake })
      : await db.rpc("worker_enqueue", { p_episode: id, p_priority: "now", p_remake: remake });
    if (queued.error) throw new Error("Narration could not be queued.");
  }
  return { episodeId: id, reason: null };
}
