import { useMemo } from "react";
import { useRadio } from "./radio-context";
import { clipWindow } from "@/lib/listening-clips";
import { clipWordAt, estimateClipWords, exactClipTime } from "@/lib/clip-follow-along";
import { type Episode, timeLabel } from "@/lib/radio";

export function ClipFollowAlong({ episode, marker, text }: { episode: Episode | null; marker: number; text: string }) {
  const radio = useRadio();
  const window = clipWindow(marker, episode?.duration ?? 0);
  const alignment = useMemo(() => estimateClipWords(text, marker, episode?.duration ?? 0, episode?.publisher ? "" : episode?.transcript ?? ""), [text, marker, episode?.duration, episode?.publisher, episode?.transcript]);
  const active = !!episode && radio.current?.id === episode.id && radio.position >= window.start && radio.position <= window.end;
  const word = active ? clipWordAt(alignment.words, radio.position) : -1;
  const markerPercent = (marker - window.start) / (window.end - window.start) * 100;
  const playbackPercent = Math.max(0, Math.min(100, (radio.position - window.start) / (window.end - window.start) * 100));
  return <section className="clip-follow-along" aria-label="Clip playback and saved moment">
    <div className="clip-reference"><span>Saved moment: <strong>{exactClipTime(marker)}</strong></span><button className="button-secondary" disabled={!episode?.audio} onClick={() => episode && radio.playAt(episode, marker, window.end)}>Jump to saved moment</button></div>
    <div className="clip-timeline" role="img" aria-label={`Clip from ${timeLabel(window.start)} to ${timeLabel(window.end)}; saved moment ${exactClipTime(marker)}`}>
      {active && <span className="clip-timeline-progress" style={{ width: `${playbackPercent}%` }} />}
      <span className="clip-timeline-marker" style={{ left: `${markerPercent}%` }}><span>Saved here</span></span>
      {active && <span className="clip-timeline-playhead" style={{ left: `${playbackPercent}%` }} />}
    </div>
    <div className="clip-timeline-labels"><span>{timeLabel(window.start)}</span><span>{timeLabel(window.end)}</span></div>
    {text && <><blockquote className="clip-context" aria-label="Words around your clip">{alignment.words.map((item, index) => <span key={index}>{index === word ? <mark className="clip-word-active" aria-current="true">{item.text}</mark> : item.text}{" "}</span>)}</blockquote><small className="clip-alignment-note">Text highlighting is approximate; the saved audio moment is exact.</small></>}
  </section>;
}