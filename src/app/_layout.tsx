import { Stack } from "expo-router";
import { useEffect } from "react";
import { StatusBar } from "expo-status-bar";

import { usePushNotifications } from "../hooks/use-push-notifications";
import { initializeAuth, useAuth } from "../hooks/use-auth";
import { initializeAppearance, useAppearance } from "../theme/appearance";

export default function RootLayout() {
  usePushNotifications();
  const { user } = useAuth();
  const { colors, mode } = useAppearance();
  useEffect(() => { void initializeAuth(); void initializeAppearance(); }, []);

  return (
    <>
    <StatusBar style={mode === "dark" ? "light" : "dark"} />
    <Stack key={user?.id ?? "guest"} screenOptions={{ headerStyle: { backgroundColor: colors.surface }, headerTintColor: colors.text, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="stock/[symbol]" options={{ title: "Hisse Detayı" }} />
      <Stack.Screen name="kap/[disclosureIndex]" options={{ title: "KAP Detayı" }} />
      <Stack.Screen name="auth" options={{ title: "Profil ve ayarlar" }} />
      <Stack.Screen name="user-settings" options={{ title: "Kullanıcı ayarları" }} />
    </Stack>
    </>
  );
}
