import { useState, useSyncExternalStore } from "react";
import { Pressable, Text, View } from "react-native";
import { disconnectWebPush, enableWebPush, getCurrentWebPushToken, getPushState, getServerPushState, subscribePush } from "../notifications/web-push";
import { useAppearance } from "../theme/appearance";

export default function WebPushSettings() {
  const state = useSyncExternalStore(subscribePush, getPushState, getServerPushState);
  const { colors } = useAppearance();
  const [copyMessage, setCopyMessage] = useState("");
  const [manualToken, setManualToken] = useState("");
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
    {state.enabled && <View style={{ marginTop: 12 }}>
      <Pressable accessibilityRole="button" disabled={state.busy}
        style={{ padding: 12, borderWidth: 1, borderColor: colors.border, borderRadius: 10 }}
        onPress={() => {
          setManualToken("");
          const token = getCurrentWebPushToken();
          if (!token) { setCopyMessage("Bu hesap için cihaz kaydı bulunamadı. Bildirimleri yeniden aç."); return; }
          if (!navigator.clipboard?.writeText) {
            setManualToken(token); setCopyMessage("Aşağıdaki cihaz koduna basılı tutup tamamını kopyala."); return;
          }
          // Keep clipboard access directly inside the user's tap (Safari requirement).
          void navigator.clipboard.writeText(token)
            .then(() => { setCopyMessage("Cihaz kodu kopyalandı. Firebase test alanına yapıştır; herkese açık paylaşma."); })
            .catch(() => {
              setManualToken(token); setCopyMessage("Otomatik kopyalanamadı. Aşağıdaki cihaz koduna basılı tutup tamamını kopyala.");
            });
        }}>
        <Text style={{ color: colors.accent, textAlign: "center", fontWeight: "600" }}>Test için cihaz kodunu kopyala</Text>
      </Pressable>
      {!!copyMessage && <Text style={{ color: colors.muted, marginTop: 8 }}>{copyMessage}</Text>}
      {!!manualToken && <Text selectable style={{ color: colors.text, marginTop: 8, fontSize: 12 }}>{manualToken}</Text>}
    </View>}
  </View>;
}
