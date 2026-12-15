import React from "react";
import { StatusBar } from "expo-status-bar";
import { NavigationContainer } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { SessionProvider, useSession } from "./src/session";
import { supabase } from "./src/supabase";
import Auth from "./src/screens/Auth";
import Verify from "./src/screens/Verify";
import { MyBookings, Trips } from "./src/screens/Rider";
import { MyTrips, PostTrip, Requests } from "./src/screens/Driver";
import { Button, colors, Muted, Spinner } from "./src/ui";
import { View } from "react-native";

const Tab = createBottomTabNavigator();
const Logout = () => <View style={{ padding: 20, paddingTop: 80 }}><Button title="Log out" kind="ghost" onPress={() => supabase.auth.signOut()} /></View>;

function Root() {
  const { session, profile, driver, loading, error, reload } = useSession();
  if (loading) return <Spinner />;
  if (!session) return <Auth />;
  if (!profile) return (
    <View style={{ padding: 20, paddingTop: 80 }}>
      <Muted>Logged in, but profile failed to load: {error || "loading..."}</Muted>
      <Button title="Retry" onPress={reload} /><Button title="Log out" kind="ghost" onPress={() => supabase.auth.signOut()} />
    </View>
  );
  const approved = profile.status === "approved" && (profile.role === "rider" || driver?.status === "approved");
  if (!approved) return <Verify />;
  return (
    <NavigationContainer>
      <Tab.Navigator screenOptions={{ headerShown: false, tabBarActiveTintColor: colors.primary }}>
        {profile.role === "rider" ? (
          <><Tab.Screen name="Find a ride" component={Trips} /><Tab.Screen name="My bookings" component={MyBookings} /></>
        ) : (
          <><Tab.Screen name="Post trip" component={PostTrip} /><Tab.Screen name="My trips" component={MyTrips} /><Tab.Screen name="Requests" component={Requests} />
            <Tab.Screen name="Find a ride" component={Trips} /><Tab.Screen name="My bookings" component={MyBookings} /></>
        )}
        <Tab.Screen name="Account" component={Logout} />
      </Tab.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return <SafeAreaProvider><SessionProvider><Root /><StatusBar style="dark" /></SessionProvider></SafeAreaProvider>;
}
