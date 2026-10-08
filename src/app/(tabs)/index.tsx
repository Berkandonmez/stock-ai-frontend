import { useThemedStyles } from "../../theme/appearance";
import { useCallback, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, SafeAreaView, StyleSheet, Text, TextInput, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { getWatchlist, searchCompanies, type Company, type WatchlistCompany } from "../../api/client";
import { useAuth } from "../../hooks/use-auth";
import LoginPrompt from "../../components/LoginPrompt";

export default function HomeScreen() {
  const styles = useThemedStyles(baseStyles);
  const { user } = useAuth();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Company[]>([]);
  const [watchlist, setWatchlist] = useState<WatchlistCompany[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [watchlistMessage, setWatchlistMessage] = useState("");
  const [watchlistLoading, setWatchlistLoading] = useState(false);
  const [watchlistLoaded, setWatchlistLoaded] = useState(false);

  useFocusEffect(useCallback(() => {
    setWatchlist([]); setWatchlistLoaded(false); setWatchlistMessage("");
    if (!user) { setWatchlistLoading(false); return; }
    const controller = new AbortController();
    setWatchlistLoading(true);
    void getWatchlist(user.id, controller.signal).then((items) => {
      if (!controller.signal.aborted) { setWatchlist(items); setWatchlistLoaded(true); }
    }).catch((error) => {
      if (!controller.signal.aborted) setWatchlistMessage(error instanceof Error ? error.message : "Watchlist alınamadı.");
    }).finally(() => { if (!controller.signal.aborted) setWatchlistLoading(false); });
    return () => controller.abort();
  }, [user]));

  async function handleSearch() {
    const q = query.trim();
    if (!q) return;
    try {
      setLoading(true); setMessage("");
      const data = await searchCompanies(q);
      setResults(data);
      if (!data.length) setMessage("Eşleşen şirket bulunamadı.");
    } catch (e) { setMessage(e instanceof Error ? e.message : "Arama başarısız."); }
    finally { setLoading(false); }
  }

  function handleQueryChange(value: string) {
    setQuery(value);

    if (!value.trim()) {
      setResults([]);
      setMessage("");
    }
  }

  function openStock(symbol: string) {
    setQuery("");
    setResults([]);
    setMessage("");
    router.push(`/stock/${symbol}`);
  }

  return (
    <SafeAreaView style={styles.safe}>
      <FlatList
        data={results}
        keyExtractor={(i) => String(i.id)}
        contentContainerStyle={styles.container}
        ListHeaderComponent={<>
          <View style={styles.hero}>
            <Text style={styles.eyebrow}>KAP + AI</Text>
            <Text style={styles.heroTitle}>Hisselerini tek yerden takip et.</Text>
            <Text style={styles.heroText}>KAP açıklamalarını görüntüle, watchlist oluştur ve ileride AI özetlerini aynı ekranda al.</Text>
          </View>
          <Text style={styles.sectionTitle}>Hisse ara</Text>
          <View style={styles.searchRow}>
            <TextInput value={query} onChangeText={handleQueryChange} placeholder="ASELS veya şirket adı" autoCapitalize="characters" style={styles.input} onSubmitEditing={handleSearch} />
            <Pressable style={styles.button} onPress={handleSearch}><Text style={styles.buttonText}>Ara</Text></Pressable>
          </View>
          {loading && <ActivityIndicator style={{ marginVertical: 12 }} />}
          {!!message && <Text style={styles.message}>{message}</Text>}
          {results.length > 0 && <Text style={styles.sectionTitle}>Arama sonuçları</Text>}
        </>}
        renderItem={({ item }) => (
          <Pressable style={styles.card} onPress={() => openStock(item.symbol)}>
            <View><Text style={styles.symbol}>{item.symbol}</Text><Text style={styles.name}>{item.name}</Text></View>
            <Text style={styles.link}>Aç ›</Text>
          </Pressable>
        )}
        ListFooterComponent={<View style={{ marginTop: 24 }}>
          <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>Watchlist</Text><Pressable onPress={() => router.push("/watchlist")}><Text style={styles.link}>Tümünü gör</Text></Pressable></View>
          {!user ? <LoginPrompt /> : watchlistLoading ? <ActivityIndicator /> : watchlistMessage ? <Text style={styles.message}>{watchlistMessage}</Text> : watchlistLoaded && watchlist.length === 0 ? <View style={styles.empty}><Text style={styles.emptyTitle}>Henüz takip edilen hisse yok.</Text><Text style={styles.name}>Bir şirket ara, detayını aç ve “Takip Et” butonuna bas.</Text></View> : watchlist.slice(0, 5).map((item) => (
            <Pressable key={item.id} style={styles.card} onPress={() => openStock(item.symbol)}>
              <View><Text style={styles.symbol}>{item.symbol}</Text><Text style={styles.name}>{item.name}</Text></View><Text style={styles.link}>Aç ›</Text>
            </Pressable>
          ))}
        </View>}
      />
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  safe:{flex:1,backgroundColor:"#F3F6FA"}, container:{padding:16,paddingBottom:32}, hero:{backgroundColor:"#0B1220",borderRadius:22,padding:22,marginBottom:24},
  eyebrow:{color:"#67E8F9",fontSize:12,fontWeight:"800",marginBottom:8}, heroTitle:{color:"#fff",fontSize:28,lineHeight:34,fontWeight:"800",marginBottom:10}, heroText:{color:"#CBD5E1",lineHeight:20},
  sectionTitle:{fontSize:19,fontWeight:"800",color:"#111827",marginBottom:12}, searchRow:{flexDirection:"row",gap:10,marginBottom:12}, input:{flex:1,color:"#111827",backgroundColor:"#fff",borderWidth:1,borderColor:"#D7DEE8",borderRadius:14,paddingHorizontal:15,height:50,fontSize:16},
  button:{backgroundColor:"#2563EB",borderRadius:14,paddingHorizontal:20,justifyContent:"center"}, buttonText:{color:"#fff",fontWeight:"800"}, message:{color:"#B45309",marginBottom:14},
  card:{backgroundColor:"#fff",borderRadius:16,borderWidth:1,borderColor:"#E5E7EB",padding:16,marginBottom:10,flexDirection:"row",alignItems:"center",justifyContent:"space-between"}, symbol:{fontSize:17,fontWeight:"800",color:"#111827"}, name:{marginTop:4,fontSize:13,color:"#6B7280",maxWidth:270}, link:{fontWeight:"800",color:"#2563EB"}, sectionHeader:{flexDirection:"row",justifyContent:"space-between",alignItems:"center"}, empty:{backgroundColor:"#fff",borderRadius:16,padding:18}, emptyTitle:{fontWeight:"800",color:"#111827",marginBottom:6}
});
