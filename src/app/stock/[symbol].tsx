import { useThemedStyles } from "../../theme/appearance";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { Link, router, useFocusEffect, useLocalSearchParams } from "expo-router";

import {
  addToWatchlist,
  getCompany,
  getDisclosures,
  getWatchlist,
  removeFromWatchlist,
  syncStock,
  type Company,
  type Disclosure,
} from "../../api/client";

import KapCard from "../../components/KapCard";
import { useAuth } from "../../hooks/use-auth";

function formatKapCheck(value: string | null): string {
  if (!value) return "Henüz başarılı kontrol kaydı yok.";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Kontrol zamanı okunamadı.";

  return new Intl.DateTimeFormat("tr-TR", {
    timeZone: "Europe/Istanbul",
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}


export default function StockDetailScreen() {
  const styles = useThemedStyles(baseStyles);
  const { user } = useAuth();
  const params = useLocalSearchParams<{
    symbol?: string | string[];
  }>();


  const symbol = useMemo(() => {
    const rawSymbol = Array.isArray(params.symbol)
      ? params.symbol[0]
      : params.symbol;

    return (rawSymbol ?? "").toUpperCase();
  }, [params.symbol]);


  const [company, setCompany] = useState<Company | null>(null);

  const [items, setItems] = useState<Disclosure[]>([]);

  const [lastKapSyncAt, setLastKapSyncAt] = useState<string | null>(null);

  const [following, setFollowing] = useState(false);
  const [followReady, setFollowReady] = useState(false);
  const [followMessage, setFollowMessage] = useState("");

  const [loading, setLoading] = useState(true);

  const [busy, setBusy] = useState(false);

  const [message, setMessage] = useState("");


  const load = useCallback(async () => {
    if (!symbol) {
      return;
    }

    try {
      const [companyData, disclosureData] =
        await Promise.all([
          getCompany(symbol),
          getDisclosures(symbol),
        ]);

      setCompany(companyData);

      setItems(disclosureData.kaps);
      setLastKapSyncAt(disclosureData.last_kap_sync_at);

    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Hisse bilgisi alınamadı."
      );
    } finally {
      setLoading(false);
    }
  }, [symbol]);

  useFocusEffect(useCallback(() => {
    const controller = new AbortController();
    setFollowing(false); setFollowReady(false); setFollowMessage("");
    if (!user) return;
    void getWatchlist(user.id, controller.signal).then((watchlist) => {
      if (controller.signal.aborted) return;
      setFollowing(watchlist.some((item) => item.symbol.toUpperCase() === symbol));
      setFollowReady(true);
    }).catch((error) => {
      if (!controller.signal.aborted) setFollowMessage(error instanceof Error ? error.message : "Takip durumu alınamadı.");
    });
    return () => controller.abort();
  }, [symbol, user]));


  useEffect(() => {
    const timeoutId = setTimeout(() => {
      void load();
    }, 0);

    return () => {
      clearTimeout(timeoutId);
    };
  }, [load]);


  async function toggleWatchlist() {
    if (!user) { router.push("/auth"); return; }
    if (!followReady) return;
    try {
      setBusy(true);
      setMessage("");

      if (following) {
        await removeFromWatchlist(
          user.id,
          symbol
        );

        setFollowing(false);
      } else {
        await addToWatchlist(
          user.id,
          symbol
        );

        setFollowing(true);
      }
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Watchlist işlemi başarısız."
      );
    } finally {
      setBusy(false);
    }
  }


  async function refreshKap() {
    try {
      setBusy(true);
      setMessage("");

      await syncStock(symbol);

      const disclosures = await getDisclosures(
        symbol
      );

      setItems(disclosures.kaps);
      setLastKapSyncAt(disclosures.last_kap_sync_at);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "KAP yenilenemedi."
      );
    } finally {
      setBusy(false);
    }
  }


  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <ActivityIndicator
          style={styles.loading}
          size="large"
        />
      </SafeAreaView>
    );
  }


  return (
    <SafeAreaView style={styles.safe}>
      <FlatList
        data={items}
        keyExtractor={(item, index) =>
          String(
            item.id ??
              item.disclosure_index ??
              index
          )
        }
        contentContainerStyle={
          styles.container
        }
        ListHeaderComponent={
          <>
            <View style={styles.header}>
              <Text style={styles.symbol}>
                {company?.symbol ?? symbol}
              </Text>

              <Text style={styles.name}>
                {company?.name ?? "Şirket"}
              </Text>


              <View style={styles.actions}>
                <Pressable
                  style={[
                    styles.followButton,
                    following &&
                      styles.unfollowButton,
                  ]}
                  onPress={toggleWatchlist}
                  disabled={busy || (!!user && !followReady)}
                >
                  <Text
                    style={[
                      styles.followText,
                      following &&
                        styles.unfollowText,
                    ]}
                  >
                    {!user ? "Takip için giriş yap" : !followReady ? "Takip durumu bekleniyor" : busy
                      ? "Bekleyin..."
                      : following
                        ? "Takibi Bırak"
                        : "Takip Et"}
                  </Text>
                </Pressable>


                <Pressable
                  style={styles.syncButton}
                  onPress={refreshKap}
                  disabled={busy}
                >
                  <Text style={styles.syncText}>
                    KAP Yenile
                  </Text>
                </Pressable>
              </View>
              {!!company?.symbol && (
                <>
                  <Link
                    href={`https://www.tradingview.com/symbols/BIST-${encodeURIComponent(company.symbol.toUpperCase())}/`}
                    target="_blank"
                    rel="noopener noreferrer"
                    asChild
                  >
                    <Pressable
                      style={styles.priceButton}
                      accessibilityLabel={`${company.symbol} fiyat ve grafiğini TradingView'de aç`}
                      accessibilityHint="Harici fiyat ve grafik sayfasını açar."
                    >
                      <Text style={styles.priceText}>Fiyat / Grafik ↗</Text>
                    </Pressable>
                  </Link>
                  <Text style={styles.priceNotice}>
                    TradingView’de açılır. Veri gecikmeli olabilir.
                  </Text>
                </>
              )}
            </View>


            {message !== "" && (
              <Text style={styles.message}>
                {message}
              </Text>
            )}
            {!!followMessage && <Text style={styles.message}>{followMessage}</Text>}


            <Text style={styles.checkTime}>
              Son başarılı KAP kontrolü: {formatKapCheck(lastKapSyncAt)}
            </Text>

            <Text style={styles.sectionTitle}>
              Son KAP açıklamaları
            </Text>
          </>
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>
              Kayıtlı KAP bulunamadı.
            </Text>

            <Text style={styles.emptyText}>
              KAP Yenile butonuyla yeni
              kayıtları kontrol et.
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <KapCard disclosure={item} />
        )}
      />
    </SafeAreaView>
  );
}


const baseStyles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: "#F3F6FA",
  },

  loading: {
    marginTop: 40,
  },

  container: {
    padding: 16,
    paddingBottom: 32,
  },

  header: {
    backgroundColor: "#0B1220",
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
  },

  symbol: {
    color: "#FFFFFF",
    fontSize: 30,
    fontWeight: "900",
  },

  name: {
    color: "#CBD5E1",
    marginTop: 5,
    marginBottom: 18,
    fontSize: 14,
  },

  actions: {
    flexDirection: "row",
    gap: 10,
  },

  followButton: {
    flex: 1,
    backgroundColor: "#2563EB",
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },

  unfollowButton: {
    backgroundColor: "#FEE2E2",
  },

  followText: {
    color: "#FFFFFF",
    fontWeight: "800",
  },

  unfollowText: {
    color: "#B91C1C",
  },

  syncButton: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },

  syncText: {
    color: "#111827",
    fontWeight: "800",
  },

  priceButton: {
    marginTop: 10,
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },

  priceText: {
    color: "#111827",
    fontWeight: "800",
  },

  priceNotice: {
    color: "#CBD5E1",
    fontSize: 12,
    marginTop: 8,
  },

  message: {
    color: "#B45309",
    marginBottom: 14,
  },

  checkTime: {
    color: "#6B7280",
    fontSize: 12,
    marginBottom: 12,
  },

  sectionTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#111827",
    marginBottom: 12,
  },

  empty: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 18,
  },

  emptyTitle: {
    fontWeight: "800",
    color: "#111827",
    marginBottom: 6,
  },

  emptyText: {
    color: "#6B7280",
  },
});
