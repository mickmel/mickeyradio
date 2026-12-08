// @vitest-environment node
import { it, expect } from "vitest";
import { supabaseAdmin as db } from "@/integrations/supabase/client.server";
it.skipIf(!process.env["SUPABASE_SERVICE_ROLE_KEY"])(
  "Cloud claims are single-flight, retry-bounded, and preserve interrupted outcomes",
  async () => {
    const owner = await db.from("user_roles").select("user_id").eq("role", "source_owner").single();
    if (owner.error) throw owner.error;
    const user = owner.data.user_id,
      id = crypto.randomUUID(),
      interrupted = crypto.randomUUID();
    const claim = (eid: string, token: string, who = user) =>
      db.rpc("radio_generation_claim", {
        p_id: eid,
        p_owner: who,
        p_station: "general-development-fixture",
        p_day: "2000-01-01",
        p_claim: token,
        p_manual: true,
      });
    const finish = (token: string, state: "failed" | "ready") =>
      db.rpc("radio_generation_finish", {
        p_id: id,
        p_owner: user,
        p_claim: token,
        p_state: state,
      });
    try {
      const tokens = [crypto.randomUUID(), crypto.randomUUID()];
      const results = await Promise.all(tokens.map((t) => claim(id, t)));
      expect(results.every((r) => !r.error)).toBe(true);
      expect(results.filter((r) => r.data === true)).toHaveLength(1);
      const accepted = tokens[results.findIndex((r) => r.data === true)]!;
      expect((await finish(crypto.randomUUID(), "ready")).data).toBe(false);
      expect((await finish(accepted, "failed")).data).toBe(true);
      for (let i = 0; i < 2; i++) {
        const token = crypto.randomUUID();
        expect((await claim(id, token)).data).toBe(true);
        expect((await finish(token, "failed")).data).toBe(true);
      }
      expect((await claim(id, crypto.randomUUID())).data).toBe(false);
      const token = crypto.randomUUID();
      expect((await claim(interrupted, token)).data).toBe(true);
      const aged = await db
        .from("radio_generation_runs")
        .update({ updated_at: "2000-01-01T00:00:00Z" })
        .eq("id", interrupted)
        .eq("user_id", user);
      if (aged.error) throw aged.error;
      expect((await claim(interrupted, crypto.randomUUID())).data).toBe(false);
      const row = await db
        .from("radio_generation_runs")
        .select("state")
        .eq("id", interrupted)
        .single();
      expect(row.data?.state).toBe("uncertain");
      expect(
        (await claim(crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID())).error,
      ).not.toBeNull();
    } finally {
      const cleaned = await db
        .from("radio_generation_runs")
        .delete()
        .eq("user_id", user)
        .in("id", [id, interrupted]);
      if (cleaned.error) throw cleaned.error;
    }
  },
  30000,
);

it.skipIf(!process.env["SUPABASE_URL"] || !process.env["SUPABASE_PUBLISHABLE_KEY"])("anonymous callers cannot read private preparation or execute generation claims",async()=>{
  const {createClient}=await import("@supabase/supabase-js");
  const publicDb=createClient(process.env["SUPABASE_URL"]!,process.env["SUPABASE_PUBLISHABLE_KEY"]!,{auth:{persistSession:false}});
  for(const table of ["radio_generation_runs","radio_content_feedback","radio_preparation_preferences"] as const) {
    const result=await publicDb.from(table).select("*").limit(1);expect(result.error).not.toBeNull();
  }
  const denied=await publicDb.rpc("radio_generation_claim",{p_id:crypto.randomUUID(),p_owner:crypto.randomUUID(),p_station:"fixture",p_day:"2000-01-01",p_claim:crypto.randomUUID()});
  expect(denied.error).not.toBeNull();
});
