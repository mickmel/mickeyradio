import { createFileRoute } from "@tanstack/react-router";
import { Plug, LockKeyhole, ArrowUpRight } from "lucide-react";
import { radioHead } from "@/lib/radio";
export const Route = createFileRoute("/integrations")({
  head: () => radioHead("Integrations"),
  component: Integrations,
});
function Integrations() {
  return (
    <main className="page-content">
      <div className="page-heading">
        <div className="eyebrow">BRING YOUR WORLD TOGETHER</div>
        <h1>Your integrations</h1>
        <p>Each source adds a little more you to your network.</p>
      </div>
      <div className="notice-panel">
        <LockKeyhole size={19} />
        <p>
          No personal data sources are connected. Sample episodes never use your calendar, email,
          notes, or learning history.
        </p>
      </div>
      <div className="integration-grid">
        {[
          {
            name: "Google Calendar",
            description: "Your schedule, meeting context, and a clearer start.",
            needs: "Account authorization and calendar read permission.",
            stations: "Morning Brief · People Brief",
          },
          {
            name: "Gmail",
            description: "Important conversations and follow-ups, thoughtfully summarized.",
            needs: "Account authorization and email read permission.",
            stations: "Morning Brief · People Brief",
          },
          {
            name: "Chapter Walk",
            description: "Your existing memory palaces, exactly as you built them.",
            needs: "Your Chapter Walk app URL and authenticated API documentation.",
            stations: "Chapter Walk Radio",
          },
          {
            name: "Ripple Recall",
            description: "Reinforce the concepts that matter to you.",
            needs: "Your Ripple Recall app URL and authenticated API documentation.",
            stations: "Brain Gym",
          },
          {
            name: "MickeyNotes",
            description: "Turn captured ideas into something worth listening to.",
            needs: "Your MickeyNotes app URL and authenticated API documentation.",
            stations: "Curiosity Radio · People Brief",
          },
          {
            name: "Telegram",
            description: "Bring your personal assistant into the loop.",
            needs: "Bot integration details; store credentials in Project Settings → Secrets.",
            stations: "Your personal network",
          },
        ].map((i) => (
          <article className="integration-card" key={i.name}>
            <div className="integration-title">
              <span className="integration-icon">
                <Plug size={20} />
              </span>
              <span className="connection-status">Not connected</span>
            </div>
            <h2>{i.name}</h2>
            <p>{i.description}</p>
            <span className="integration-stations">{i.stations}</span>
            <details>
              <summary>
                What’s needed
                <ArrowUpRight size={14} />
              </summary>
              <p>
                {i.needs} This adapter is not implemented yet. No connection test is available until
                it is configured.
              </p>
            </details>
          </article>
        ))}
      </div>
    </main>
  );
}
