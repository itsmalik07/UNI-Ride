import React, { createContext, useContext, useEffect, useState } from "react";
import { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";

export type Profile = {
  id: string; role: "rider" | "driver"; full_name: string; id_photo_path: string | null;
  status: "pending" | "approved" | "rejected";
};
export type DriverDetails = {
  licence_photo_path: string | null; car_make: string | null; car_plate: string | null; seats: number | null;
  status: "pending" | "approved" | "rejected";
};

type Ctx = { session: Session | null; profile: Profile | null; driver: DriverDetails | null; loading: boolean; error: string; reload: () => Promise<void> };
const C = createContext<Ctx>(null as never);
export const useSession = () => useContext(C);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [driver, setDriver] = useState<DriverDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load(s: Session | null) {
    if (!s) { setProfile(null); setDriver(null); return; }
    const { data: p, error: e } = await supabase.from("profiles").select("*").eq("id", s.user.id).maybeSingle();
    setError(e?.message ?? (p ? "" : "No profile row for this user"));
    setProfile(p);
    if (p?.role === "driver") {
      const { data: d } = await supabase.from("driver_details").select("*").eq("profile_id", s.user.id).maybeSingle();
      setDriver(d);
    }
  }

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => { setSession(data.session); await load(data.session); setLoading(false); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => { setSession(s); load(s); });
    return () => sub.subscription.unsubscribe();
  }, []);

  return <C.Provider value={{ session, profile, driver, loading, error, reload: () => load(session) }}>{children}</C.Provider>;
}
