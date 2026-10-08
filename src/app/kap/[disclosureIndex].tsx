import { useThemedStyles } from "../../theme/appearance";
import { useEffect, useState } from "react";
import { Link, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";

import { getDisclosureDetail, type DisclosureDetail } from "../../api/client";
import { formatRelativeDate } from "../../utils/formatDate";
import KapContent, { splitKapSections } from "../../components/KapContent";

export default function KapDetailScreen() {
  const styles = useThemedStyles(baseStyles);
  const params = useLocalSearchParams<{ disclosureIndex?: string | string[] }>();
  const raw = Array.isArray(params.disclosureIndex) ? params.disclosureIndex[0] : params.disclosureIndex;
  const index = raw && /^\d+$/.test(raw) ? Number(raw) : 0;
  const [detail, setDetail] = useState<DisclosureDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      setDetail(null);
      try {
        if (!Number.isSafeInteger(index) || index <= 0) {
          throw new Error("Geçerli bir bildirim numarası gerekli.");
        }
        const result = await getDisclosureDetail(index, controller.signal);
        if (active) setDetail(result);
      } catch (failure) {
        if (active) setError(failure instanceof Error ? failure.message : "KAP detayı alınamadı.");
      } finally {
        if (active) setLoading(false);
      }
    }
    const timer = setTimeout(() => { void load(); }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [index, attempt]);

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator size="large" />
          <Text style={styles.muted}>KAP açıklaması yükleniyor…</Text>
        </View>
      </SafeAreaView>
    );
  }
  if (error || !detail) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Text style={styles.error}>{error || "Bildirim bulunamadı."}</Text>
          <Pressable accessibilityRole="button" style={styles.button} onPress={() => setAttempt(value => value + 1)}>
            <Text style={styles.buttonText}>Tekrar dene</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.card}>
          <Text style={styles.title}>{detail.title || "KAP bildirimi"}</Text>
          <Text style={styles.company}>{detail.company_title || "Yayımlayıcı bilgisi yok"}</Text>
          {!!detail.stock_code && <Text style={styles.codes}>{detail.stock_code}</Text>}
          <Text style={styles.muted}>{formatRelativeDate(detail.publish_date)}</Text>
          <Text style={styles.muted}>
            Bildirim #{detail.disclosure_index}
            {detail.disclosure_class ? ` · ${detail.disclosure_class}` : ""}
          </Text>
          {!!detail.summary && <Text selectable style={styles.summary}>{detail.summary}</Text>}
          <Link href={detail.source_url} target="_blank" style={styles.sourceLink}>KAP’ta aç ↗</Link>
        </View>
        {splitKapSections(detail).explanation.length > 0 && <View style={styles.card}>
          <Text style={styles.sectionTitle}>Açıklamalar</Text>
          <KapContent key={`explanation-${detail.disclosure_index}`} detail={detail} section="explanation" />
        </View>}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Bildirim içeriği</Text>
          <KapContent key={detail.disclosure_index} detail={detail} />
        </View>
        <Text style={styles.notice}>{detail.notice}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F3F6FA" },
  container: { padding: 16, paddingBottom: 32 },
  center: { flex: 1, padding: 24, gap: 16, alignItems: "center", justifyContent: "center" },
  card: { backgroundColor: "#FFFFFF", borderRadius: 16, padding: 20, marginBottom: 16 },
  title: { color: "#111827", fontSize: 22, fontWeight: "800", marginBottom: 12 },
  company: { color: "#334155", fontSize: 14, fontWeight: "700", marginBottom: 8 },
  codes: { color: "#2563EB", fontWeight: "700", marginBottom: 8 },
  muted: { color: "#64748B", fontSize: 12, lineHeight: 18 },
  summary: { color: "#374151", fontSize: 15, lineHeight: 22, marginTop: 14 },
  sourceLink: { color: "#2563EB", fontWeight: "700", marginTop: 16 },
  sectionTitle: { color: "#111827", fontSize: 18, fontWeight: "800", marginBottom: 16 },
  notice: { color: "#64748B", fontSize: 12, lineHeight: 18 },
  error: { color: "#B91C1C", textAlign: "center", lineHeight: 22 },
  button: { backgroundColor: "#2563EB", paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12 },
  buttonText: { color: "#FFFFFF", fontWeight: "700" },
});
