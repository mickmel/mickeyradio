import { createFileRoute, notFound, Link } from "@tanstack/react-router";
import { stations, radioHead, stationFor } from "@/lib/radio";
import { useRadio } from "@/components/radio-context";
import { EpisodeCard } from "@/components/episode-card";
import { Play, Plug, ArrowRight } from "lucide-react";
export const Route = createFileRoute("/_authenticated/stations/$stationId")({
  beforeLoad: ({ params }) => {
    if (!stations.some((s) => s.id === params.stationId)) throw notFound();
  },
  head: ({ params }) => radioHead(stationFor(params.stationId).name),
  component: StationPage,
});
function StationPage() {
  const { stationId } = Route.useParams();
  const s = stationFor(stationId);
  const r = useRadio();
  const episodes = r.episodes.filter((e) => e.stationId === stationId);
  return (
    <main className="page-content">
      <div className="station-detail">
        <img src={s.art} width={240} height={240} alt="" />
        <div>
          <div className={`eyebrow tone-${s.accent}`}>
            MICKEYRADIO ORIGINAL · STATION {s.id.toUpperCase()}
          </div>
          <h1>{s.name}</h1>
          <p>{s.description}</p>
          {episodes[0] && (
            <button
              className="button-primary"
              onClick={() => {
                r.setQueue(episodes);
                if (episodes[0]) r.play(episodes[0]);
              }}
            >
              <Play size={16} fill="currentColor" />
              Play station
            </button>
          )}
        </div>
      </div>
      <div className="section-heading">
        <h2>Episodes</h2>
        <span>{episodes.length} available</span>
      </div>
      {episodes.length ? (
        <div className="episode-grid">
          {episodes.map((e) => (
            <EpisodeCard episode={e} key={e.id} />
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <Plug size={30} />
          <h2>Your station is ready for its sources</h2>
          <p>
            {stationId === "chapter"
              ? "Connect your existing Chapter Walk data to preserve your real memory palaces."
              : stationId === "people"
                ? "Connect your calendar and personal context to prepare meaningful meeting briefings."
                : "Connect your sources to turn relevant developments into personal programming."}
          </p>
          <Link to="/integrations" className="button-primary">
            View integrations
            <ArrowRight size={16} />
          </Link>
        </div>
      )}
    </main>
  );
}
