import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { useRadio } from "@/components/radio-context";
import { radioHead } from "@/lib/radio";
import { AudioLines, ShieldCheck } from "lucide-react";
export const Route = createFileRoute("/auth")({
  head: () => radioHead("Your private network"),
  component: Auth,
});
function Auth() {
  const navigate = useNavigate();
  const r = useRadio();
  const [mode, setMode] = useState<"login" | "signup" | "forgot">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      if (mode === "forgot") {
        const result = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: window.location.origin + "/reset-password",
        });
        if (result.error) throw result.error;
        setMessage("Check your email for a password reset link.");
      } else if (mode === "signup") {
        const result = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (result.error) throw result.error;
        setMessage("Check your email to confirm your account before signing in.");
      } else {
        const result = await supabase.auth.signInWithPassword({ email, password });
        if (result.error) throw result.error;
        await navigate({ to: "/" });
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Sign-in could not be completed.");
    } finally {
      setBusy(false);
    }
  }
  async function social(provider: "google" | "lovable") {
    setMessage("");
    setBusy(true);
    try {
      const result = await lovable.auth.signInWithOAuth(provider, {
        redirect_uri: window.location.origin,
      });
      if (result.error) {
        setMessage(result.error.message);
        return;
      }
      if (!result.redirected) await navigate({ to: "/" });
    } catch {
      setMessage("Sign-in could not be completed. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="page-content auth-page">
      <section className="auth-card">
        <div className="auth-emblem">
          <AudioLines size={30} />
        </div>
        <div className="eyebrow">A WHOLE NETWORK. A LITTLE MORE YOU.</div>
        <h1>
          {r.user
            ? "You’re signed in"
            : mode === "signup"
              ? "Make yourself at home"
              : mode === "forgot"
                ? "Find your way back"
                : "Welcome to your frequency"}
        </h1>
        <p>
          Your listening progress, saved episodes, and preferences, wherever your day takes you.
        </p>
        {r.user ? (
          <button className="button-primary" onClick={() => navigate({ to: "/" })}>
            Back to listening
          </button>
        ) : (
          <>
            <form onSubmit={submit}>
              <label>
                Email address
                <input
                  aria-label="Email address"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  placeholder="you@example.com"
                />
              </label>
              {mode !== "forgot" && (
                <label>
                  Password
                  <input
                    aria-label="Password"
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete={mode === "signup" ? "new-password" : "current-password"}
                    placeholder="At least 8 characters"
                  />
                </label>
              )}
              <button className="button-primary" disabled={busy}>
                {busy
                  ? "One moment…"
                  : mode === "signup"
                    ? "Create your account"
                    : mode === "forgot"
                      ? "Send reset link"
                      : "Sign in"}
              </button>
            </form>
            {mode !== "forgot" && (
              <>
                <div className="auth-divider">
                  <span />
                  or continue with
                  <span />
                </div>
                <button
                  className="social-button google-button"
                  disabled={busy}
                  onClick={() => social("google")}
                >
                  <GoogleMark />
                  Continue with Google
                </button>
                <button className="social-button" disabled={busy} onClick={() => social("lovable")}>
                  <LovableMark />
                  Continue with Lovable
                </button>
              </>
            )}
            <div className="auth-links">
              <button
                onClick={() => {
                  setMode(mode === "signup" ? "login" : "signup");
                  setMessage("");
                }}
              >
                {mode === "signup"
                  ? "Already have an account? Sign in"
                  : "New here? Create an account"}
              </button>
              <button
                onClick={() => {
                  setMode(mode === "forgot" ? "login" : "forgot");
                  setMessage("");
                }}
              >
                {mode === "forgot" ? "Back to sign in" : "Forgot password?"}
              </button>
            </div>
          </>
        )}
        {message && (
          <p className="auth-message" role="status">
            {message}
          </p>
        )}
        <div className="auth-privacy">
          <ShieldCheck size={14} />
          Your personal listening stays personal.
        </div>
      </section>
    </main>
  );
}
function GoogleMark() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}
