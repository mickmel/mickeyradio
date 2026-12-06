import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { radioHead } from "@/lib/radio";
export const Route = createFileRoute("/reset-password")({
  head: () => radioHead("Reset password"),
  component: Reset,
});
function Reset() {
  const [recovery, setRecovery] = useState(false);
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setRecovery(window.location.hash.includes("type=recovery"));
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
    });
    return () => subscription.unsubscribe();
  }, []);
  return (
    <main className="page-content auth-page">
      <section className="auth-card">
        <h1>Set a new password</h1>
        <p>
          {recovery
            ? "Choose a fresh password for your personal network."
            : "Open this page from the password reset link in your email."}
        </p>
        {recovery && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              const { error } = await supabase.auth.updateUser({ password });
              setMessage(
                error
                  ? error.message
                  : "Your password has been updated. You can return to listening.",
              );
              setBusy(false);
            }}
          >
            <label>
              New password
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
              />
            </label>
            <button className="button-primary" disabled={busy}>
              {busy ? "Updating…" : "Update password"}
            </button>
          </form>
        )}
        <p role="status">{message}</p>
      </section>
    </main>
  );
}
