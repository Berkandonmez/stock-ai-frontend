import { useThemedStyles } from "../theme/appearance";
import { router } from "expo-router";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { useAuth } from "../hooks/use-auth";

export default function LoginPrompt() {
  const styles = useThemedStyles(baseStyles);
  const { ready, error } = useAuth();
  return <View style={styles.card}>
    {!ready ? <ActivityIndicator /> : <>
      <Text style={styles.title}>Hesabına giriş yap</Text>
      <Text style={styles.text}>Takip listen ve bildirimlerin hesabına özeldir.</Text>
      {!!error && <Text style={styles.error}>{error}</Text>}
      <Pressable accessibilityRole="button" style={styles.button} onPress={() => router.push("/auth")}>
        <Text style={styles.buttonText}>Giriş yap / Kayıt ol</Text>
      </Pressable>
    </>}
  </View>;
}

const baseStyles = StyleSheet.create({
  card: { padding: 20, backgroundColor: "#fff", borderRadius: 16, marginBottom: 12 },
  title: { fontSize: 17, fontWeight: "700", color: "#111827", marginBottom: 8 },
  text: { color: "#6B7280", lineHeight: 21 },
  error: { color: "#B45309", marginTop: 10 },
  button: { backgroundColor: "#2563EB", borderRadius: 12, padding: 14, alignItems: "center", marginTop: 16 },
  buttonText: { color: "#fff", fontWeight: "700" },
});
