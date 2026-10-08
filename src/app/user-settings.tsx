import { useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useAuth } from "../hooks/use-auth";
import { useProfile } from "../hooks/use-profile";
import { useAppearance, useThemedStyles } from "../theme/appearance";
import LoginPrompt from "../components/LoginPrompt";

export default function UserSettingsScreen() {
  const { user, ready } = useAuth();
  const { name, updateName } = useProfile(user?.id);
  const { colors } = useAppearance();
  const styles = useThemedStyles(baseStyles);
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [saved, setSaved] = useState(false);
  const submitting = useRef(false);

  async function save() {
    if (!user || submitting.current) return;
    submitting.current = true; setBusy(true); setMessage(""); setSaved(false);
    try {
      await updateName(draft ?? name);
      setDraft(null); setSaved(true); setMessage("İsmin kaydedildi.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "İsim kaydedilemedi."); }
    finally { submitting.current = false; setBusy(false); }
  }

  return <KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === "ios" ? "padding" : undefined}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.container}>
      {!ready ? <ActivityIndicator /> : !user ? <LoginPrompt /> : <View style={styles.card}>
        <Text style={styles.title}>Kişisel bilgiler</Text>
        <Text style={styles.description}>Uygulamada nasıl görüneceğini buradan düzenleyebilirsin.</Text>
        <Text style={styles.label}>İsim</Text>
        <TextInput accessibilityLabel="Profil ismi" value={draft ?? name} onChangeText={value => { setDraft(value); setMessage(""); }}
          style={styles.input} editable={!busy} maxLength={60} autoComplete="name" placeholder="İsmin"
          placeholderTextColor={colors.muted} onSubmitEditing={save} />
        <Pressable accessibilityRole="button" disabled={busy} style={[styles.button, busy && styles.disabled]} onPress={save}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>İsmi kaydet</Text>}
        </Pressable>
        {!!message && <Text accessibilityRole="alert" style={[styles.message, saved && styles.success]}>{message}</Text>}
        <Text style={styles.note}>İsmin bu cihazda, bu hesaba özel saklanır.</Text>
        <View style={styles.info}>
          <Text style={styles.label}>E-posta</Text>
          <Text selectable style={styles.email}>{user.email}</Text>
          <Text style={styles.note}>Giriş yaptığın hesabın adresi. E-posta değiştirme henüz desteklenmiyor.</Text>
        </View>
      </View>}
    </ScrollView>
  </KeyboardAvoidingView>;
}

const baseStyles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F3F6FA" },
  container: { padding: 20, alignItems: "center" },
  card: { width: "100%", maxWidth: 460, backgroundColor: "#fff", borderRadius: 22, padding: 24 },
  title: { color: "#111827", fontSize: 23, fontWeight: "800", marginBottom: 10 },
  description: { color: "#6B7280", lineHeight: 22, marginBottom: 24 },
  label: { color: "#374151", fontWeight: "600", marginBottom: 8 },
  input: { color: "#111827", backgroundColor: "#F8FAFC", borderColor: "#D7DEE8", borderWidth: 1, borderRadius: 12, height: 50, paddingHorizontal: 14, fontSize: 16, marginBottom: 16 },
  button: { backgroundColor: "#2563EB", borderRadius: 12, padding: 15, alignItems: "center" },
  buttonText: { color: "#fff", fontWeight: "700", fontSize: 16 },
  disabled: { opacity: 0.65 },
  note: { color: "#6B7280", fontSize: 12, lineHeight: 19, marginTop: 10 },
  info: { padding: 16, backgroundColor: "#F8FAFC", borderRadius: 12, marginTop: 24 },
  email: { color: "#111827", fontSize: 15 },
  message: { color: "#B45309", lineHeight: 22, marginTop: 14 },
  success: { color: "#166534" },
});
