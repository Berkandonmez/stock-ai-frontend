import { Tabs } from "expo-router";
import ProfileButton from "../../components/ProfileButton";
import { useAuth } from "../../hooks/use-auth";
import { useProfile } from "../../hooks/use-profile";
import { useAppearance } from "../../theme/appearance";
export default function TabsLayout() {
  const { user } = useAuth();
  const { name } = useProfile(user?.id);
  const { colors } = useAppearance();
  return (
    <Tabs screenOptions={{ tabBarLabelStyle: { fontWeight: "600" }, headerRight: () => <ProfileButton />, headerStyle: { backgroundColor: colors.surface }, headerTintColor: colors.text, tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border }, tabBarActiveTintColor: colors.accent, tabBarInactiveTintColor: colors.muted }}>
      <Tabs.Screen name="index" options={{ title: name ? `Merhaba, ${name}` : "Ana Sayfa", tabBarLabel: "Ana Sayfa" }} />
      <Tabs.Screen name="watchlist" options={{ title: "Watchlist" }} />
      <Tabs.Screen name="notifications" options={{ title: "Bildirimler" }} />
    </Tabs>
  );
}
