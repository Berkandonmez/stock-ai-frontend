import { useThemedStyles } from "../theme/appearance";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { Disclosure } from "../api/client";
import { formatRelativeDate } from "../utils/formatDate";

export default function KapCard({ disclosure }: { disclosure: Disclosure }) {
  const styles = useThemedStyles(baseStyles);
  const isCompanyDisclosure = disclosure.source_type === "company";
  const sourceLabel = isCompanyDisclosure
    ? "Şirket bildirimi"
    : "İlişkili bildirim";

  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      disabled={!disclosure.disclosure_index}
      accessibilityRole="button"
      accessibilityLabel={`${disclosure.title ?? "KAP"} detayını aç`}
      onPress={() => {
        if (disclosure.disclosure_index) {
          router.push({
            pathname: "/kap/[disclosureIndex]",
            params: { disclosureIndex: String(disclosure.disclosure_index) },
          });
        }
      }}
    >
      <View style={styles.metaRow}>
        <View
          style={[
            styles.badge,
            isCompanyDisclosure
              ? styles.companyBadge
              : styles.relatedBadge,
          ]}
        >
          <Text
            style={[
              styles.badgeText,
              isCompanyDisclosure
                ? styles.companyBadgeText
                : styles.relatedBadgeText,
            ]}
          >
            {sourceLabel}
          </Text>
        </View>

        {!!disclosure.disclosure_class && (
          <Text style={styles.classText}>
            {disclosure.disclosure_class}
          </Text>
        )}
      </View>

      <Text style={styles.title}>{disclosure.title || "Başlıksız KAP bildirimi"}</Text>

      {!!disclosure.company_title && (
        <Text style={styles.companyTitle}>
          {disclosure.company_title}
        </Text>
      )}

      {!!disclosure.stock_code && (
        <Text style={styles.stockCode}>
          {disclosure.stock_code}
        </Text>
      )}

      {!!disclosure.publish_date && <Text style={styles.date}>{formatRelativeDate(disclosure.publish_date)}</Text>}
      {!!disclosure.summary && <Text style={styles.summary}>{disclosure.summary}</Text>}
      {!!disclosure.disclosure_index && <Text style={styles.detailHint}>Detayı gör →</Text>}
    </Pressable>
  );
}

const baseStyles = StyleSheet.create({
  card: { backgroundColor: "#fff", borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: "#E5E7EB" },
  pressed: { opacity: 0.75 },
  detailHint: { marginTop: 12, color: "#2563EB", fontSize: 12, fontWeight: "700" },
  metaRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 10 },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  companyBadge: { backgroundColor: "#DCFCE7" },
  relatedBadge: { backgroundColor: "#DBEAFE" },
  badgeText: { fontSize: 11, fontWeight: "800" },
  companyBadgeText: { color: "#166534" },
  relatedBadgeText: { color: "#1D4ED8" },
  classText: { color: "#64748B", fontSize: 11, fontWeight: "800" },
  title: { fontSize: 16, fontWeight: "700", color: "#111827", marginBottom: 8 },
  companyTitle: { color: "#334155", fontSize: 13, fontWeight: "700", marginBottom: 5 },
  stockCode: { color: "#2563EB", fontSize: 12, fontWeight: "800", marginBottom: 8 },
  date: { fontSize: 12, color: "#6B7280", marginBottom: 8 },
  summary: { fontSize: 14, lineHeight: 20, color: "#374151" },
});
