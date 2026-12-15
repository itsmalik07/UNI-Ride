import React, { useCallback, useState } from "react";
import { Alert, FlatList, Platform, RefreshControl, ScrollView } from "react-native";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { useFocusEffect } from "@react-navigation/native";
import { supabase } from "../supabase";
import { useSession } from "../session";
import { Button, Card, fail, H, Input, Muted, when } from "../ui";

export function PostTrip() {
  const { session, driver } = useSession();
  const [origin, setOrigin] = useState(""); const [destination, setDestination] = useState("");
  const [at, setAt] = useState<Date | null>(null); const [seats, setSeats] = useState(String(driver?.seats ?? 3)); const [price, setPrice] = useState("");

  const submit = async () => {
    const n = parseInt(seats, 10); const p = parseFloat(price);
    if (!origin.trim() || !destination.trim()) return fail(new Error("Enter from and to"));
    // Android's time picker ignores minimumDate, so a past time on today is still possible
    if (!at || at <= new Date()) return fail(new Error("Pick a future date and time"));
    if (!(n >= 1 && n <= 8)) return fail(new Error("Seats must be 1-8"));
    if (!(p >= 0.1)) return fail(new Error("Price must be at least 0.100 OMR (Thawani minimum)"));
    const { error } = await supabase.from("trips").insert({
      driver_id: session!.user.id, origin: origin.trim(), destination: destination.trim(), depart_at: at.toISOString(),
      seats_total: n, seats_left: n, price_omr: p,
    });
    if (error) return fail(error);
    setOrigin(""); setDestination(""); setAt(null); setPrice("");
    Alert.alert("Trip posted");
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 60 }}>
      <H>Post a trip</H>
      <Input placeholder="From (e.g. Seeb)" value={origin} onChangeText={setOrigin} autoCapitalize="words" />
      <Input placeholder="To (e.g. SQU)" value={destination} onChangeText={setDestination} autoCapitalize="words" />
      {Platform.OS === "ios"
        ? <DateTimePicker value={at ?? new Date()} mode="datetime" display="compact" minimumDate={new Date()} onValueChange={(_, d) => setAt(d)} />
        : <Button kind="ghost" title={at ? when(at.toISOString()) : "Pick date & time"} onPress={() =>
            DateTimePickerAndroid.open({ value: at ?? new Date(), mode: "date", minimumDate: new Date(), onValueChange: (_, d) =>
              DateTimePickerAndroid.open({ value: d, mode: "time", onValueChange: (_, t) => setAt(t) }) })} />}
      <Input placeholder="Seats" value={seats} onChangeText={setSeats} keyboardType="number-pad" />
      <Input placeholder="Price per seat (OMR)" value={price} onChangeText={setPrice} keyboardType="decimal-pad" />
      <Button title="Post trip" onPress={submit} />
    </ScrollView>
  );
}

export function Requests() {
  const uid = useSession().session!.user.id;
  const [rows, setRows] = useState<any[]>([]); const [busy, setBusy] = useState(false); const [bal, setBal] = useState(0);
  const refresh = useCallback(async () => {
    setBusy(true);
    const [b, m] = await Promise.all([
      supabase.from("booking_details").select("*").eq("driver_id", uid).order("depart_at", { ascending: false }),
      supabase.rpc("my_balance"),
    ]);
    if (b.error) fail(b.error); setRows(b.data ?? []); setBal(Number(m.data ?? 0)); setBusy(false);
  }, [uid]);
  useFocusEffect(useCallback(() => { refresh(); }, [refresh]));

  const [showOld, setShowOld] = useState(false);
  const isOld = (b: any) => b.status === "cancelled" || b.status === "declined";
  const old = rows.filter(isOld).length;
  const shown = showOld ? rows : rows.filter((b) => !isOld(b));

  const act = (fn: string, args: object) => supabase.rpc(fn, args).then(({ error }) => (error ? fail(error) : refresh()));

  return (
    <FlatList data={shown} keyExtractor={(b) => b.id} contentContainerStyle={{ padding: 16, paddingTop: 60 }}
      refreshControl={<RefreshControl refreshing={busy} onRefresh={refresh} />}
      ListHeaderComponent={<><H>Ride requests</H><Card><Muted>Owed to you (paid online, weekly payout)</Muted><H>{bal.toFixed(3)} OMR</H></Card></>}
      ListEmptyComponent={<Muted>No requests yet.</Muted>}
      ListFooterComponent={old > 0 ? <Button kind="ghost" title={showOld ? "Hide cancelled & declined" : `Show cancelled & declined (${old})`} onPress={() => setShowOld(!showOld)} /> : undefined}
      renderItem={({ item: b }) => (
        <Card>
          <H>{b.origin} → {b.destination}</H>
          <Muted>{when(b.depart_at)} · {b.rider_name} {b.rider_phone ?? ""}</Muted>
          <Muted>{Number(b.price_omr).toFixed(3)} OMR · {b.pay_method} · {b.status} · {b.pay_status}</Muted>
          {b.status === "requested" && <>
            <Button title="Accept" onPress={() => act("respond_booking", { p_booking: b.id, p_accept: true })} />
            <Button title="Decline" kind="danger" onPress={() => act("respond_booking", { p_booking: b.id, p_accept: false })} /></>}
          {b.status === "accepted" && b.pay_method === "cash" && b.pay_status === "unpaid" &&
            <Button title="Cash received" onPress={() => act("mark_cash_received", { p_booking: b.id })} />}
          {b.status === "accepted" && b.pay_status === "paid" &&
            <Button title="Ride done" onPress={() => act("complete_booking", { p_booking: b.id })} />}
        </Card>
      )} />
  );
}

export function MyTrips() {
  const uid = useSession().session!.user.id;
  const [rows, setRows] = useState<any[]>([]); const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    setBusy(true);
    const { data, error } = await supabase.from("trips").select("*").eq("driver_id", uid).order("depart_at", { ascending: false });
    if (error) fail(error); setRows(data ?? []); setBusy(false);
  }, [uid]);
  useFocusEffect(useCallback(() => { refresh(); }, [refresh]));

  const cancel = (id: string) =>
    Alert.alert("Cancel trip?", "All booking requests and accepted bookings on this trip will be cancelled. Riders who already paid online are refunded by UNI Ride.", [
      { text: "Keep trip", style: "cancel" },
      { text: "Cancel trip", style: "destructive", onPress: () => supabase.rpc("cancel_trip", { p_trip: id }).then(({ error }) => (error ? fail(error) : refresh())) },
    ]);

  return (
    <FlatList data={rows} keyExtractor={(t) => t.id} contentContainerStyle={{ padding: 16, paddingTop: 60 }}
      refreshControl={<RefreshControl refreshing={busy} onRefresh={refresh} />}
      ListHeaderComponent={<H>My trips</H>} ListEmptyComponent={<Muted>No trips yet.</Muted>}
      renderItem={({ item: t }) => (
        <Card>
          <H>{t.origin} → {t.destination}</H>
          <Muted>{when(t.depart_at)}</Muted>
          <Muted>{Number(t.price_omr).toFixed(3)} OMR · {t.seats_left}/{t.seats_total} seats left · {t.status}</Muted>
          {t.status === "open" && <Button title="Cancel trip" kind="danger" onPress={() => cancel(t.id)} />}
        </Card>
      )} />
  );
}
