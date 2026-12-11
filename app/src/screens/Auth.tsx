import React, { useState } from "react";
import { ScrollView, View } from "react-native";
import { supabase } from "../supabase";
import { Button, fail, H, Input, Muted } from "../ui";

export default function Auth() {
  const [mode, setMode] = useState<"login" | "signup" | "code">("login");
  const [role, setRole] = useState<"rider" | "driver">("rider");
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [name, setName] = useState(""); const [phone, setPhone] = useState(""); const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  const run = (f: () => Promise<void>) => async () => { setBusy(true); try { await f(); } catch (e) { fail(e); } setBusy(false); };

  const login = run(async () => {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw error;
  });
  const signup = run(async () => {
    if (!/^[^@\s]+@[a-z0-9-]+\.edu\.om$/i.test(email.trim())) throw new Error("Use your university email: StudentID@squ.edu.om");
    if (!name.trim() || password.length < 8) throw new Error("Enter your name and a password of 8+ characters");
    const { error } = await supabase.auth.signUp({ email: email.trim(), password, options: { data: { role, full_name: name.trim(), phone: phone.trim() } } });
    if (error) throw error;
    setMode("code");
  });
  const verify = run(async () => {
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: "signup" });
    if (error) throw error;
  });

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 80 }}>
      <H>UNI Ride</H>
      <Muted>Rides between students, for students.</Muted>
      <View style={{ height: 16 }} />
      {mode === "signup" && (
        <>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={{ flex: 1 }}><Button title="I need rides" kind={role === "rider" ? undefined : "ghost"} onPress={() => setRole("rider")} /></View>
            <View style={{ flex: 1 }}><Button title="I drive" kind={role === "driver" ? undefined : "ghost"} onPress={() => setRole("driver")} /></View>
          </View>
          <Input placeholder="Full name" value={name} onChangeText={setName} autoCapitalize="words" />
          <Input placeholder="Phone (+968...)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        </>
      )}
      {mode !== "code" ? (
        <>
          <Input placeholder="University email (StudentID@squ.edu.om)" value={email} onChangeText={setEmail} keyboardType="email-address" />
          <Input placeholder="Password" value={password} onChangeText={setPassword} secureTextEntry />
          <Button title={mode === "login" ? "Log in" : "Create account"} onPress={mode === "login" ? login : signup} disabled={busy} />
          <Button title={mode === "login" ? "New here? Sign up" : "Have an account? Log in"} kind="ghost" onPress={() => setMode(mode === "login" ? "signup" : "login")} />
        </>
      ) : (
        <>
          <Muted>We emailed a 6-digit code to {email}.</Muted>
          <Input placeholder="Code" value={code} onChangeText={setCode} keyboardType="number-pad" />
          <Button title="Verify email" onPress={verify} disabled={busy} />
        </>
      )}
    </ScrollView>
  );
}
