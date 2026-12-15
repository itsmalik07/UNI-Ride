import React, { useCallback, useState } from "react";
import { Alert, FlatList, RefreshControl, Text } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import * as WebBrowser from "expo-web-browser";
import { supabase } from "../supabase";
import { Button, Card, fail, H, Input, Muted, when } from "../ui";

function useList<T>(load: () => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const [rows, setRows] = useState<T[]>([]); const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    setBusy(true); const { data, error } = await load(); if (error) fail(error); setRows(data ?? []); setBusy(false);
  }, []);
  useFocusEffect(useCallback(() => { refresh(); }, [refresh]));
  return { rows, busy, refresh };
}

// shortcut: client-side fake rides for demos, not bookable; delete once real trips exist.
const DEMO_RIDES = () => {
  const at = (h: number) => new Date(Date.now() + h * 3600e3).toISOString();
  return [
    { id: "demo-1", origin: "SQU", destination: "Muscat City Centre", depart_at: at(5), seats_left: 3, driver_name: "Ahmed", car_make: "Toyota Corolla", price_omr: 0.8 },
    { id: "demo-2", origin: "Sohar University", destination: "Sohar Port", depart_at: at(26), seats_left: 2, driver_name: "Salma", car_make: "Nissan Sunny", price_omr: 0.5 },
    { id: "demo-3", origin: "SQU", destination: "Nizwa", depart_at: at(50), seats_left: 4, driver_name: "Khalid", car_make: "Hyundai Elantra", price_omr: 2.5 },
  ].map((t) => ({ ...t, demo: true }));
};

export function Trips() {
  const [q, setQ] = useState("");
  const { rows, busy, refresh } = useList<any>(() => supabase.from("trip_listing").select("*").order("depart_at"));
  const shown = [...rows, ...DEMO_RIDES()].filter((t) => `${t.origin} ${t.destination}`.toLowerCase().includes(q.toLowerCase()));

  const send = (tripId: string, method: "online" | "cash") =>
    supabase.rpc("book_trip", { p_trip: tripId, p_method: method }).then(({ error }) => {
      if (error) return fail(error);
      Alert.alert("Requested", "The driver will accept or decline. Pay from My bookings once accepted.");
    });
  const book = (tripId: string, method: "online" | "cash") =>
    Alert.alert("Send booking request?", `Send the driver a booking request (${method === "online" ? "online payment" : "cash"})? You can pay once they accept.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Send request", onPress: () => send(tripId, method) },
    ]);

  return (
    <FlatList data={shown} keyExtractor={(t) => t.id} contentContainerStyle={{ padding: 16, paddingTop: 60 }}
      refreshControl={<RefreshControl refreshing={busy} onRefresh={refresh} />}
      ListHeaderComponent={<><H>Available rides</H><Input placeholder="Search from / to" value={q} onChangeText={setQ} /></>}
      ListEmptyComponent={<Muted>No rides yet. Pull to refresh.</Muted>}
      renderItem={({ item: t }) => (
        <Card>
          {t.demo && <Text style={{ alignSelf: "flex-start", backgroundColor: "#f5a623", color: "#14211c", fontWeight: "700", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, overflow: "hidden" }}>DEMO</Text>}
          <H>{t.origin} → {t.destination}</H>
          <Muted>{when(t.depart_at)} · {t.seats_left} seat(s) · {t.driver_name} ({t.car_make})</Muted>
          <H>{Number(t.price_omr).toFixed(3)} OMR</H>
          {t.demo ? <Muted>Demo ride, not bookable.</Muted> : <>
            <Button title="Book with online payment" onPress={() => book(t.id, "online")} />
            <Button title="Book, pay cash" kind="ghost" onPress={() => book(t.id, "cash")} />
          </>}
        </Card>
      )} />
  );
}

export function MyBookings() {
  const uid = useSession_uid();
  const { rows, busy, refresh } = useList<any>(() => supabase.from("booking_details").select("*").eq("rider_id", uid).order("depart_at", { ascending: false }));

  const [showOld, setShowOld] = useState(false);
  const isOld = (b: any) => b.status === "cancelled" || b.status === "declined";
  const old = rows.filter(isOld).length;
  const shown = showOld ? rows : rows.filter((b) => !isOld(b));

  const pay = async (id: string) => {
    try {
      const { data, error } = await supabase.functions.invoke("create-thawani-session", { body: { booking_id: id } });
      if (error) throw error;
      await WebBrowser.openBrowserAsync(data.url);
      const r = await supabase.functions.invoke("check-payment", { body: { booking_id: id } });
      Alert.alert(r.data?.paid ? "Payment received" : "Not paid yet", r.data?.paid ? "You're all set." : "If you paid, tap Refresh in a minute.");
      refresh();
    } catch (e) { fail(e); }
  };
  const cancel = (id: string) =>
    Alert.alert("Cancel booking?", "Do you want to cancel this booking?", [
      { text: "Keep booking", style: "cancel" },
      { text: "Cancel booking", style: "destructive", onPress: () => supabase.rpc("cancel_booking", { p_booking: id }).then(({ error }) => (error ? fail(error) : refresh())) },
    ]);

  return (
    <FlatList data={shown} keyExtractor={(b) => b.id} contentContainerStyle={{ padding: 16, paddingTop: 60 }}
      refreshControl={<RefreshControl refreshing={busy} onRefresh={refresh} />}
      ListHeaderComponent={<H>My bookings</H>} ListEmptyComponent={<Muted>No bookings yet.</Muted>}
      ListFooterComponent={old > 0 ? <Button kind="ghost" title={showOld ? "Hide cancelled & declined" : `Show cancelled & declined (${old})`} onPress={() => setShowOld(!showOld)} /> : undefined}
      renderItem={({ item: b }) => (
        <Card>
          <H>{b.origin} → {b.destination}</H>
          <Muted>{when(b.depart_at)} · {b.driver_name}</Muted>
          <Muted>{Number(b.price_omr).toFixed(3)} OMR · {b.pay_method} · {b.status} · {b.pay_status}</Muted>
          {b.status === "accepted" && b.pay_method === "online" && b.pay_status === "unpaid" && <Button title="Pay now" onPress={() => pay(b.id)} />}
          {b.status === "accepted" && b.pay_method === "cash" && <Muted>Pay the driver in cash.</Muted>}
          {(b.status === "requested" || (b.status === "accepted" && b.pay_status === "unpaid")) && <Button title="Cancel" kind="danger" onPress={() => cancel(b.id)} />}
        </Card>
      )} />
  );
}

import { useSession } from "../session";
function useSession_uid() { return useSession().session!.user.id; }
