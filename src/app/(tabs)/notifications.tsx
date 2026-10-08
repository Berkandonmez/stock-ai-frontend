import { useThemedStyles } from "../../theme/appearance";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator, FlatList, Pressable, SafeAreaView, StyleSheet, Text, View,
} from "react-native";
import { router, useFocusEffect } from "expo-router";
import {
  getNotifications, markNotificationRead, type UserNotification,
} from "../../api/client";
import { useAuth } from "../../hooks/use-auth";
import LoginPrompt from "../../components/LoginPrompt";
import WebPushSettings from "../../components/WebPushSettings";
import { formatRelativeDate } from "../../utils/formatDate";

export default function NotificationsScreen() {
  const styles = useThemedStyles(baseStyles);
  const { user } = useAuth();
  const [items, setItems] = useState<UserNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [nextBeforeId, setNextBeforeId] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [loaded, setLoaded] = useState(false);
  const active = useRef(false);
  const request = useRef<AbortController | null>(null);

  const load = useCallback(async (
    mode: "initial" | "refresh" | "more", beforeId?: number
  ) => {
    if (!active.current || !user) return;
    if (mode === "more" && request.current) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(mode === "initial");
    setRefreshing(mode === "refresh");
    setLoadingMore(mode === "more");
    setMessage("");
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 20000);
    try {
      const page = await getNotifications(user.id, beforeId, controller.signal);
      if (!active.current || request.current !== controller) return;
      setItems((current) => {
        if (mode !== "more") return page.notifications;
        const existingIds = new Set(current.map((item) => item.id));
        return [
          ...current,
          ...page.notifications.filter((item) => !existingIds.has(item.id)),
        ];
      });
      setNextBeforeId(page.has_more ? page.next_before_id : null);
      setLoaded(true);
    } catch (error) {
      if (!active.current || request.current !== controller) return;
      if (controller.signal.aborted && !timedOut) return;
      setMessage(timedOut
        ? "Bildirim isteği zaman aşımına uğradı. Tekrar deneyebilirsin."
        : error instanceof Error ? error.message : "Bildirimler alınamadı.");
    } finally {
      clearTimeout(timeout);
      if (active.current && request.current === controller) {
        request.current = null;
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    }
  }, [user]);

  useFocusEffect(useCallback(() => {
    active.current = true;
    setItems([]); setLoaded(false); setNextBeforeId(null); setMessage("");
    if (user) void load("initial");
    else setLoading(false);
    return () => {
      active.current = false;
      request.current?.abort();
      request.current = null;
    };
  }, [load, user]));

  function openNotification(item: UserNotification): void {
    if (!user) return;
    if (item.read_at === null) {
      void markNotificationRead(user.id, item.id)
        .then((result) => {
          if (!active.current) return;
          setItems((current) => current.map((notification) =>
            notification.id === result.id
              ? { ...notification, read_at: result.read_at }
              : notification
          ));
        })
        .catch(() => {
          console.warn("Bildirim okundu olarak kaydedilemedi.");
        });
    }
    router.push({
      pathname: "/kap/[disclosureIndex]",
      params: { disclosureIndex: String(item.disclosure_index) },
    });
  }

  if (!user) return <SafeAreaView style={styles.safe}><View style={styles.container}><LoginPrompt /></View></SafeAreaView>;
  return (
    <SafeAreaView style={styles.safe}>
      <FlatList
        data={items}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.container}
        refreshing={refreshing}
        onRefresh={() => { void load("refresh"); }}
        ListHeaderComponent={
          <View>
            <Text style={styles.heading}>Bildirimler</Text>
            <Text style={styles.description}>Takip ettiğin hisselerin kayıtlı bildirim geçmişi.</Text>
            <WebPushSettings />
            {loading && <ActivityIndicator style={styles.indicator} />}
            {!!message && (
              <View style={styles.error}>
                <Text style={styles.errorText}>{message}</Text>
                <Pressable accessibilityRole="button" style={styles.button}
                  onPress={() => { void load("refresh"); }}>
                  <Text style={styles.buttonText}>Yeniden yükle</Text>
                </Pressable>
              </View>
            )}
          </View>
        }
        ListEmptyComponent={loaded && !loading && !message ? (
          <View style={styles.card}>
            <Text style={styles.title}>Henüz bildirimin yok.</Text>
            <Text style={styles.description}>Kaydedilen bildirimler burada görünecek.</Text>
          </View>
        ) : null}
        ListFooterComponent={nextBeforeId !== null && !loading ? (
          <Pressable accessibilityRole="button" style={styles.button}
            disabled={loadingMore || refreshing}
            onPress={() => { void load("more", nextBeforeId); }}>
            {loadingMore ? <ActivityIndicator /> : (
              <Text style={styles.buttonText}>Daha fazla yükle</Text>
            )}
          </Pressable>
        ) : null}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={item.symbol + ": " + (item.title ?? "KAP bildirimi") + (item.read_at === null ? ", okunmadı" : "")}
            onPress={() => openNotification(item)}
            style={({ pressed }) => [
              styles.card,
              pressed && styles.pressed,
            ]}>
            <View style={styles.row}>
              <Text style={styles.symbol}>{item.symbol}</Text>
            </View>
            <View style={styles.titleRow}>
              {item.read_at === null && <View style={styles.unreadDot} />}
              <Text style={[
                styles.title,
                styles.notificationTitle,
                item.read_at === null && styles.unreadTitle,
              ]}>{item.title ?? "KAP bildirimi"}</Text>
            </View>
            {!!item.summary && <Text style={styles.summary} numberOfLines={3}>{item.summary}</Text>}
            <Text style={styles.date}>Kayıt: {formatRelativeDate(item.created_at)}</Text>
            <Text style={styles.link}>KAP detayını aç →</Text>
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F3F6FA" },
  container: { padding: 16, flexGrow: 1 },
  heading: { fontSize: 24, fontWeight: "800", color: "#111827", marginBottom: 8 },
  description: { color: "#6B7280", lineHeight: 20, marginBottom: 16 },
  indicator: { marginVertical: 16 },
  card: { backgroundColor: "#fff", borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: "#E5E7EB" },
  pressed: { opacity: 0.75 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  symbol: { fontSize: 16, fontWeight: "800", color: "#2563EB" },
  title: { fontSize: 16, fontWeight: "700", color: "#111827", marginBottom: 6 },
  titleRow: { flexDirection: "row", alignItems: "flex-start" },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#2563EB", marginRight: 8, marginTop: 7 },
  notificationTitle: { flex: 1, fontWeight: "400", lineHeight: 22 },
  unreadTitle: { fontWeight: "700" },
  summary: { color: "#4B5563", lineHeight: 20, marginBottom: 8 },
  date: { fontSize: 12, color: "#6B7280" },
  link: { color: "#2563EB", fontWeight: "700", marginTop: 12 },
  error: { marginBottom: 16 },
  errorText: { color: "#B45309", marginBottom: 8 },
  button: { backgroundColor: "#DBEAFE", padding: 14, borderRadius: 12, alignItems: "center", marginBottom: 12 },
  buttonText: { color: "#1D4ED8", fontWeight: "700" },
});
