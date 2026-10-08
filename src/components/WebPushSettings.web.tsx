import { useSyncExternalStore } from "react";
import { Pressable, Text, View } from "react-native";
import { disconnectWebPush, enableWebPush, getPushState, getServerPushState, subscribePush } from "../notifications/web-push";
import { useAppearance } from "../theme/appearance";

export default function WebPushSettings() {
  const state = useSyncExternalStore(subscribePush, getPushState, getServerPushState);
  const { colors } = useAppearance();
  return <View style={{ padding: 16, marginBottom: 16, borderRadius: 12, backgroundColor: colors.surface }}>
    <Text style={{ color: colors.text, marginBottom: 12 }}>{state.message}</Text>
    <Pressable accessibilityRole="button" disabled={state.busy}
      style={{ padding: 14, backgroundColor: "#2563EB", borderRadius: 10, opacity: state.busy ? 0.5 : 1 }}
      onPress={() => {
        const action = state.enabled ? disconnectWebPush() : enableWebPush();
        void action.catch(() => { window.alert("Bildirim ayarı değiştirilemedi. Bağlantını kontrol edip tekrar dene."); });
      }}>
      <Text style={{ color: "#fff", textAlign: "center", fontWeight: "700" }}>
        {state.busy ? "Hazırlanıyor…" : state.enabled ? "Telefon bildirimlerini kapat" : "Telefon bildirimlerini aç"}
      </Text>
    </Pressable>
  </View>;
}
