import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { importPlanetMoney } from "@/lib/podcasts.functions";
import { radioHead } from "@/lib/radio";
import { useRadio } from "@/components/radio-context";
import { EpisodeCard } from "@/components/episode-card";
import { Headphones, RefreshCw, ExternalLink } from "lucide-react";
export const Route = createFileRoute("/_authenticated/podcasts")({
  head: () => radioHead("Real podcasts"),
  component: Podcasts,
});
function Podcasts() {
  const r = useRadio();
  const importFeed = useServerFn(importPlanetMoney);
  const mutation = useMutation({ mutationFn: () => importFeed(), onSuccess: () => r.refresh() });
  const episodes = r.episodes.filter((e) => e.publisher);
  return (
    <main className="page-content">
      <div className="page-heading">
        <div className="eyebrow">REAL VOICES. NEW PERSPECTIVES.</div>
        <h1>Real podcasts, in your mix.</h1>
        <p>Original programming meets the shows worth making time for.</p>
      </div>
      <section className="podcast-feature">
        <Headphones size={35} />
        <div>
          <span className="eyebrow tone-teal">NPR · PLANET MONEY</span>
          <h2>The economy, explained through stories.</h2>
          <p>
            Start with three recent episodes from the publisher’s live RSS feed. Play the original
            audio alongside your MickeyRadio programming.
          </p>
          <a href="https://feeds.npr.org/510289/podcast.xml" target="_blank" rel="noreferrer">
            Publisher feed
            <ExternalLink size={13} />
          </a>
        </div>
        {r.user ? (
          <button
            className="button-primary"
            disabled={mutation.isPending}
            onClick={() => mutation.mutate()}
          >
            <RefreshCw size={15} />
            {mutation.isPending ? "Refreshing feed…" : "Add latest episodes"}
          </button>
        ) : (
          <Link to="/auth" className="button-primary">
            Sign in to add podcasts
          </Link>
        )}
      </section>
      <p className="podcast-disclaimer">
        Audio streams directly from the publisher and may include advertising or publisher tracking.
        MickeyRadio does not copy or republish these episodes.
      </p>
      {mutation.data && (
        <p className="generation-status" role="status">
          {mutation.data.message}
        </p>
      )}
      {mutation.error && (
        <p role="alert">
          The podcast feed could not be refreshed. Your existing library is unchanged; try again
          later.
        </p>
      )}
      <div className="section-heading">
        <h2>In your library</h2>
        <span>{episodes.length} episodes</span>
      </div>
      {episodes.length ? (
        <div className="episode-grid">
          {episodes.map((e) => (
            <EpisodeCard key={e.id} episode={e} />
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <Headphones size={30} />
          <h2>Make room for a real podcast</h2>
          <p>
            Add the latest Planet Money episodes to browse, queue, and resume them with the same
            player.
          </p>
        </div>
      )}
    </main>
  );
}
