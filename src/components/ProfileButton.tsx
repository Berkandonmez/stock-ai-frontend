import { router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { useAppearance } from "../theme/appearance";

export default function ProfileButton() {
  const { colors } = useAppearance();
  return <Pressable accessibilityRole="button" accessibilityLabel="Profil ve tema ayarları"
    onPress={() => router.push("/auth")} hitSlop={8}
    style={[styles.button, { backgroundColor: colors.surface, borderColor: colors.border }]}>
    <View style={[styles.head, { borderColor: colors.text }]} />
    <View style={[styles.shoulders, { borderColor: colors.text }]} />
  </Pressable>;
}
const styles = StyleSheet.create({
  button: { width: 40, height: 40, borderWidth: 1, borderRadius: 20, alignItems: "center", justifyContent: "center", marginRight: 12 },
  head: { width: 10, height: 10, borderRadius: 5, borderWidth: 1.8, marginBottom: 3 },
  shoulders: { width: 19, height: 10, borderTopLeftRadius: 10, borderTopRightRadius: 10, borderWidth: 1.8 },
});
