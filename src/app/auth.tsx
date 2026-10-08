import { useRef, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, Pressable,
  ScrollView, StyleSheet, Text, TextInput, View,
} from "react-native";
import { initializeAuth, useAuth } from "../hooks/use-auth";
import { saveDisplayName, useProfile } from "../hooks/use-profile";
import { useAppearance, useThemedStyles, type ThemeMode } from "../theme/appearance";

export default function AuthScreen() {
  const { nameSaveFailed } = useLocalSearchParams<{ nameSaveFailed?: string }>();
  const styles = useThemedStyles(baseStyles);
  const { mode, colors, setThemeMode } = useAppearance();
  const { user, ready, error: restoreError, signIn, signOut } = useAuth();
  const { name } = useProfile(user?.id);
  const [registrationName, setRegistrationName] = useState("");
  const [themeBusy, setThemeBusy] = useState(false);
  const [register, setRegister] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const submitting = useRef(false);

  async function changeTheme(next: ThemeMode) {
    setThemeBusy(true);
    try { await setThemeMode(next); }
    catch { setMessage("Tema değişti; ancak cihazda saklanamadı."); }
    finally { setThemeBusy(false); }
  }

  async function submit() {
    if (submitting.current || !ready) return;
    const normalized = email.trim();
    if (!normalized || !password) { setMessage("E-posta ve şifreyi gir."); return; }
    if (register && (registrationName.trim().length < 2 || registrationName.trim().length > 60)) {
      setMessage("İsim 2–60 karakter olmalı."); return;
    }
    if (password.length > 128 || (register && password.length < 12)) {
      setMessage("Kayıt şifresi 12–128 karakter olmalı."); return;
    }
    if (register && password !== confirmation) { setMessage("Şifreler eşleşmiyor."); return; }
    submitting.current = true;
    setBusy(true); setMessage("");
    try {
      const signedInUser = await signIn(normalized, password, register);
      setPassword(""); setConfirmation("");
      if (register) {
        try { await saveDisplayName(signedInUser.id, registrationName); }
        catch {
          router.replace({ pathname: "/auth", params: { nameSaveFailed: "1" } });
          return;
        }
      }
      router.replace("/");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Giriş tamamlanamadı.");
    } finally { submitting.current = false; setBusy(false); }
  }

  async function logout() {
    if (submitting.current) return;
    submitting.current = true; setBusy(true); setMessage("");
    try { await signOut(); router.replace("/"); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Çıkış tamamlanamadı."); }
    finally { submitting.current = false; setBusy(false); }
  }

  return <KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === "ios" ? "padding" : undefined}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.container}>
      <View style={styles.card}>
        {!ready ? <ActivityIndicator /> : user ? <>
          <View style={styles.avatar}><Text style={styles.initial}>{(name || "P").slice(0, 1).toLocaleUpperCase("tr-TR")}</Text></View>
          <Text style={styles.title}>{name || "Profilini tamamla"}</Text>
          <Text style={styles.description}>Takip listen ve bildirimlerin bu hesaba bağlı.</Text>
          {nameSaveFailed === "1" && <Text style={styles.note}>Hesabın oluşturuldu. İsmini Kullanıcı ayarları sayfasından kaydedebilirsin.</Text>}
          <Pressable accessibilityRole="button"
            style={styles.settingsRow} onPress={() => router.push("/user-settings")}>
            <View style={styles.settingsCopy}>
              <Text style={styles.settingsTitle}>Kullanıcı ayarları</Text>
              <Text style={styles.settingsDescription}>İsim ve e-posta bilgileri</Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
          <Pressable accessibilityRole="button" style={styles.logout} disabled={busy} onPress={logout}>
            <Text style={styles.buttonText}>{busy ? "Çıkış yapılıyor..." : "Çıkış yap"}</Text>
          </Pressable>
        </> : <>
          <Text style={styles.title}>{register ? "Hesap oluştur" : "Hoş geldin"}</Text>
          <Text style={styles.description}>Hisselerini kendi hesabından takip et.</Text>
          <View style={styles.tabs}>
            {[false, true].map((value) => <Pressable key={String(value)} accessibilityRole="button"
              disabled={busy} style={[styles.tab, register === value && styles.activeTab]}
              onPress={() => { setRegister(value); setMessage(""); setPassword(""); setConfirmation(""); }}>
              <Text style={[styles.tabText, register === value && styles.activeText]}>{value ? "Kayıt ol" : "Giriş yap"}</Text>
            </Pressable>)}
          </View>
          {register && <>
            <Text style={styles.label}>İsim</Text>
            <TextInput accessibilityLabel="İsim" style={styles.input} value={registrationName} onChangeText={setRegistrationName}
              editable={!busy} maxLength={60} autoComplete="name" placeholder="İsmin" placeholderTextColor={colors.muted} />
          </>}
          <Text style={styles.label}>E-posta</Text>
          <TextInput accessibilityLabel="E-posta" style={styles.input} value={email} onChangeText={setEmail}
            editable={!busy} autoCapitalize="none" autoCorrect={false} keyboardType="email-address"
            autoComplete="email" placeholder="ornek@eposta.com" placeholderTextColor={colors.muted} />
          <Text style={styles.label}>Şifre</Text>
          <TextInput accessibilityLabel="Şifre" style={styles.input} value={password} onChangeText={setPassword}
            editable={!busy} secureTextEntry autoCapitalize="none" autoCorrect={false} maxLength={128}
            autoComplete={register ? "new-password" : "current-password"}
            placeholder={register ? "En az 12 karakter" : "Şifren"} placeholderTextColor={colors.muted} onSubmitEditing={register ? undefined : submit} />
          {register && <>
            <Text style={styles.label}>Şifre tekrar</Text>
            <TextInput accessibilityLabel="Şifre tekrar" style={styles.input} value={confirmation} onChangeText={setConfirmation}
              editable={!busy} secureTextEntry autoCapitalize="none" autoCorrect={false} maxLength={128}
              autoComplete="new-password" onSubmitEditing={submit} />
          </>}
          <Pressable accessibilityRole="button" disabled={busy} style={[styles.button, busy && styles.disabled]} onPress={submit}>
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>{register ? "Hesap oluştur" : "Giriş yap"}</Text>}
          </Pressable>
          {!!restoreError && <>
            <Text style={styles.error}>{restoreError}</Text>
            <Pressable disabled={busy} onPress={() => { void initializeAuth(); }}><Text style={styles.link}>Kayıtlı oturumu tekrar kontrol et</Text></Pressable>
          </>}
        </>}
        <View style={styles.appearance}>
          <Text style={styles.label}>Görünüm</Text>
          <View style={styles.tabs}>
            {(["light", "dark"] as const).map(value => <Pressable key={value} accessibilityRole="button"
              accessibilityState={{ selected: mode === value, disabled: themeBusy }} disabled={themeBusy}
              style={[styles.tab, mode === value && styles.activeTab]} onPress={() => { void changeTheme(value); }}>
              <Text style={[styles.tabText, mode === value && styles.activeText]}>{value === "light" ? "Beyaz tema" : "Siyah tema"}{mode === value ? " ✓" : ""}</Text>
            </Pressable>)}
          </View>
        </View>
        {!!message && <Text accessibilityRole="alert" style={styles.error}>{message}</Text>}
      </View>
    </ScrollView>
  </KeyboardAvoidingView>;
}

const baseStyles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F3F6FA" },
  container: { padding: 20, flexGrow: 1, justifyContent: "flex-start", alignItems: "center" },
  card: { width: "100%", maxWidth: 460, backgroundColor: "#fff", borderRadius: 22, padding: 24 },
  title: { fontSize: 26, fontWeight: "800", color: "#111827", marginBottom: 10 },
  description: { color: "#6B7280", lineHeight: 22, marginBottom: 18 },
  tabs: { flexDirection: "row", gap: 8, marginBottom: 22 },
  tab: { flex: 1, padding: 12, borderRadius: 10, alignItems: "center", backgroundColor: "#F3F6FA" },
  activeTab: { backgroundColor: "#DBEAFE" }, tabText: { color: "#6B7280", fontWeight: "700" },
  activeText: { color: "#1D4ED8" }, label: { color: "#374151", fontWeight: "600", marginBottom: 8 },
  input: { color: "#111827", backgroundColor: "#F8FAFC", borderWidth: 1, borderColor: "#D7DEE8", borderRadius: 12,
    paddingHorizontal: 14, height: 50, fontSize: 16, marginBottom: 18 },
  button: { backgroundColor: "#2563EB", borderRadius: 12, padding: 15, alignItems: "center", marginTop: 4 },
  buttonText: { color: "#fff", fontWeight: "700", fontSize: 16 }, disabled: { opacity: 0.65 },
  error: { color: "#B45309", lineHeight: 22, marginTop: 16 }, link: { color: "#2563EB", marginTop: 12 },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: "#DBEAFE", justifyContent: "center", alignItems: "center", marginBottom: 16 },
  initial: { color: "#1D4ED8", fontSize: 26, fontWeight: "700" },
  note: { color: "#6B7280", fontSize: 12, lineHeight: 18, marginTop: 10 },
  logout: { backgroundColor: "#0B1220", borderRadius: 12, padding: 15, alignItems: "center" },
  appearance: { marginTop: 26, paddingTop: 22, borderTopWidth: 1, borderColor: "#E5E7EB" },
  settingsRow: { flexDirection: "row", alignItems: "center", backgroundColor: "#F8FAFC", borderRadius: 14, padding: 16, marginBottom: 18 },
  settingsCopy: { flex: 1 },
  settingsTitle: { color: "#111827", fontSize: 16, fontWeight: "700" },
  settingsDescription: { color: "#6B7280", fontSize: 13, marginTop: 5 },
  chevron: { color: "#6B7280", fontSize: 25, marginLeft: 12 },
});
