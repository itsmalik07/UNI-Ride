import React, { useState } from "react";
import { ScrollView } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { supabase } from "../supabase";
import { useSession } from "../session";
import { Button, Card, fail, H, Input, Muted } from "../ui";

async function upload(uid: string, kind: string): Promise<string | null> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.6 });
  if (r.canceled) return null;
  const buf = await (await fetch(r.assets[0].uri)).arrayBuffer();
  const path = `${uid}/${kind}.jpg`;
  const { error } = await supabase.storage.from("verification").upload(path, buf, { contentType: "image/jpeg", upsert: true });
  if (error) throw error;
  return path;
}

// Shown until an admin approves the account (and the licence, for drivers).
export default function Verify() {
  const { session, profile, driver, reload } = useSession();
  const uid = session!.user.id;
  const [make, setMake] = useState(driver?.car_make ?? ""); const [plate, setPlate] = useState(driver?.car_plate ?? "");
  const [seats, setSeats] = useState(String(driver?.seats ?? "")); const [busy, setBusy] = useState(false);
  const isDriver = profile?.role === "driver";

  const go = (f: () => Promise<void>) => async () => { setBusy(true); try { await f(); await reload(); } catch (e) { fail(e); } setBusy(false); };

  const pickId = go(async () => {
    const p = await upload(uid, "student-id"); if (!p) return;
    const { error } = await supabase.from("profiles").update({ id_photo_path: p }).eq("id", uid); if (error) throw error;
  });
  const pickLicence = go(async () => {
    const p = await upload(uid, "licence"); if (!p) return;
    const { error } = await supabase.from("driver_details").update({ licence_photo_path: p }).eq("profile_id", uid); if (error) throw error;
  });
  const saveCar = go(async () => {
    const n = parseInt(seats, 10);
    if (!make.trim() || !plate.trim() || !(n >= 1 && n <= 8)) throw new Error("Enter car make, plate and seats (1-8)");
    const { error } = await supabase.from("driver_details").update({ car_make: make.trim(), car_plate: plate.trim(), seats: n }).eq("profile_id", uid);
    if (error) throw error;
  });

  const rejected = profile?.status === "rejected" || driver?.status === "rejected";
  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 70 }}>
      <H>Verify your account</H>
      <Muted>{rejected ? "Your verification was rejected. Upload clearer photos." : "An admin reviews your documents. You can use the app once approved."}</Muted>
      <Card>
        <Muted>Student ID photo {profile?.id_photo_path ? "(uploaded)" : "(required)"}</Muted>
        <Button title={profile?.id_photo_path ? "Replace" : "Upload student ID"} kind="ghost" onPress={pickId} disabled={busy} />
      </Card>
      {isDriver && (
        <Card>
          <Muted>Driving licence {driver?.licence_photo_path ? "(uploaded)" : "(required)"}</Muted>
          <Button title={driver?.licence_photo_path ? "Replace" : "Upload licence"} kind="ghost" onPress={pickLicence} disabled={busy} />
          <Input placeholder="Car make and model" value={make} onChangeText={setMake} />
          <Input placeholder="Plate number" value={plate} onChangeText={setPlate} autoCapitalize="characters" />
          <Input placeholder="Passenger seats" value={seats} onChangeText={setSeats} keyboardType="number-pad" />
          <Button title="Save car details" onPress={saveCar} disabled={busy} />
        </Card>
      )}
      <Button title="Check approval status" onPress={go(async () => {})} kind="ghost" />
      <Button title="Log out" kind="ghost" onPress={() => supabase.auth.signOut()} />
    </ScrollView>
  );
}
