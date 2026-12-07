import { spanishLevels } from "@/lib/station-programs";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRadio } from "@/components/radio-context";
import { radioHead } from "@/lib/radio";
import { toast } from "sonner";
import { HomeWorkerPanel } from "@/components/home-worker-panel";
import { ListenerDevicesPanel } from "@/components/listener-devices-panel";
import { Sun, Moon, ShieldCheck, LogOut, UserRound, ArrowRight } from "lucide-react";
export const Route = createFileRoute("/_authenticated/settings")({
  head: () => radioHead("Settings"),
  component: Settings,
});
function Settings() {
  const r = useRadio();
  const [name, setName] = useState("");
  const [interests, setInterests] = useState("");
  const [spanishLevel, setSpanishLevel] = useState("beginner");
  useEffect(() => {
    if (r.user)
      supabase
        .from("profiles")
        .select("display_name,interests,spanish_level")
        .eq("id", r.user.id)
        .single()
        .then(({ data }) => {
          setName(data?.display_name ?? "");
          setInterests(data?.interests ?? "");
          setSpanishLevel(data?.spanish_level ?? "beginner");
        });
  }, [r.user]);
  const save = useMutation({
    mutationFn: async () => {
      if (!r.user) throw new Error("Sign in to save your preferences.");
      const { error } = await supabase
        .from("profiles")
        .update({ display_name: name, interests, spanish_level: spanishLevel })
        .eq("id", r.user.id);
      if (error) throw error;
    },
    onSuccess: () => {
      r.refresh();
      toast.success("Your preferences are saved.");
    },
    onError: (e) => toast.error(e.message),
  });
  return (
    <main className="page-content">
      <div className="page-heading">
        <div className="eyebrow">YOUR NETWORK, YOUR WAY</div>
        <h1>Settings</h1>
        <p>A few thoughtful preferences for a better listening experience.</p>
      </div>
      <div className="settings-layout">
        <HomeWorkerPanel />
        <ListenerDevicesPanel />
        <section className="settings-panel">
          <h2>
            <UserRound size={19} />
            Your profile
          </h2>
          {r.user ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                save.mutate();
              }}
            >
              <label>
                Display name
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                />
              </label>
              <label>
                Your interests
                <textarea
                  value={interests}
                  onChange={(e) => setInterests(e.target.value)}
                  placeholder="What would you like to explore?"
                  rows={3}
                />
              </label>
              <label>
                Your Spanish level
                <select value={spanishLevel} onChange={(e) => setSpanishLevel(e.target.value)}>
                  {spanishLevels.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
                </select>
              </label>
              <button className="button-primary" disabled={save.isPending}>
                {save.isPending ? "Saving…" : "Save preferences"}
              </button>
            </form>
          ) : (
            <>
              <p>
                Sign in to save preferences, bookmarks, and listening progress across your devices.
              </p>
              <Link to="/auth" className="button-primary">
                Sign in to your network
                <ArrowRight size={16} />
              </Link>
            </>
          )}
        </section>
        <section className="settings-panel">
          <h2>Listening & appearance</h2>
          <div className="setting-row">
            <div>
              <strong>Appearance</strong>
              <p>Choose your favorite listening atmosphere.</p>
            </div>
            <button
              className="button-secondary"
              onClick={() => r.setTheme(r.theme === "dark" ? "light" : "dark")}
            >
              {r.theme === "dark" ? <Moon size={16} /> : <Sun size={16} />}{" "}
              {r.theme === "dark" ? "Dark" : "Light"}
            </button>
          </div>
          <div className="setting-row">
            <div>
              <strong>Playback speed</strong>
              <p>Your preferred pace, across every station.</p>
            </div>
            <select
              aria-label="Preferred playback speed"
              value={r.speed}
              onChange={(e) => r.setSpeed(Number(e.target.value))}
            >
              {[0.75, 1, 1.25, 1.5, 1.75, 2].map((n) => (
                <option value={n} key={n}>
                  {n}×
                </option>
              ))}
            </select>
          </div>
        </section>
        <section className="settings-panel">
          <h2>
            <ShieldCheck size={19} />A private listening space
          </h2>
          <p>
            Your listening data and generated episodes are accessible only to your account. Public
            development samples do not contain personal information.
          </p>
          <p>
            Offline audio downloads and a complete lock-screen privacy mode are not available in
            this milestone.
          </p>
          {r.user && (
            <button className="button-secondary" onClick={() => void r.signOut()}>
              <LogOut size={16} />
              Sign out
            </button>
          )}
        </section>
        <section className="settings-panel">
          <h2>Listen from your home screen</h2>
          <p>
            Once published, open MickeyRadio in your phone’s browser and choose Add to Home Screen.
            Audio playback in the background depends on your device.
          </p>
          <p>
            Home-screen app metadata is included. Offline listening and Android device validation
            remain upcoming.
          </p>
        </section>
      </div>
    </main>
  );
}
