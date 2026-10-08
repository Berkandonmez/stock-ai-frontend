import { useThemedStyles } from "../../theme/appearance";
import { useCallback, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, SafeAreaView, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { getWatchlist, removeFromWatchlist, type WatchlistCompany } from "../../api/client";
import { useAuth } from "../../hooks/use-auth";
import LoginPrompt from "../../components/LoginPrompt";

export default function WatchlistScreen() {
  const styles = useThemedStyles(baseStyles);
  const { user } = useAuth();
  const [items, setItems] = useState<WatchlistCompany[]>([]);
  const [loading, setLoading] = useState(true);
  const [removing, setRemoving] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    if (!user) return;
    try { setLoading(true); setItems(await getWatchlist(user.id)); setMessage(""); }
    catch (e) { setMessage(e instanceof Error ? e.message : "Watchlist alınamadı."); }
    finally { setLoading(false); }
  }, [user]);
  useFocusEffect(useCallback(() => {
    const controller = new AbortController();
    setItems([]); setMessage("");
    if (!user) { setLoading(false); return; }
    setLoading(true);
    void getWatchlist(user.id, controller.signal).then((data) => {
      if (!controller.signal.aborted) setItems(data);
    }).catch((error) => {
      if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : "Watchlist alınamadı.");
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [user]));

  async function remove(symbol: string) {
    if (!user) return;
    try { setRemoving(symbol); await removeFromWatchlist(user.id, symbol); await load(); }
    catch (e) { setMessage(e instanceof Error ? e.message : "Takipten çıkarılamadı."); }
    finally { setRemoving(null); }
  }

  if (!user) return <SafeAreaView style={styles.safe}><View style={styles.container}><LoginPrompt /></View></SafeAreaView>;
  return <SafeAreaView style={styles.safe}>{loading ? <ActivityIndicator style={{marginTop:30}} /> : <FlatList data={items} keyExtractor={(i)=>String(i.id)} contentContainerStyle={styles.container}
    ListHeaderComponent={<><Text style={styles.title}>Takip ettiğin hisseler</Text>{!!message && <Text style={styles.message}>{message}</Text>}</>}
    ListEmptyComponent={!message ? <View style={styles.empty}><Text style={styles.emptyTitle}>Watchlist boş.</Text><Text style={styles.name}>Ana sayfadan bir şirket ara ve detay ekranından takip et.</Text></View> : null}
    renderItem={({item}) => <View style={styles.card}><Pressable style={{flex:1}} onPress={()=>router.push(`/stock/${item.symbol}`)}><Text style={styles.symbol}>{item.symbol}</Text><Text style={styles.name}>{item.name}</Text></Pressable><Pressable style={styles.remove} onPress={()=>remove(item.symbol)} disabled={removing===item.symbol}><Text style={styles.removeText}>{removing===item.symbol?"...":"Çıkar"}</Text></Pressable></View>}
  />}</SafeAreaView>;
}
const baseStyles=StyleSheet.create({safe:{flex:1,backgroundColor:"#F3F6FA"},container:{padding:16},title:{fontSize:24,fontWeight:"800",color:"#111827",marginBottom:16},message:{color:"#B45309",marginBottom:12},card:{flexDirection:"row",alignItems:"center",backgroundColor:"#fff",borderRadius:16,borderWidth:1,borderColor:"#E5E7EB",marginBottom:10,padding:14},symbol:{fontSize:17,fontWeight:"800",color:"#111827"},name:{marginTop:4,color:"#6B7280",fontSize:13},remove:{backgroundColor:"#FEE2E2",borderRadius:10,paddingHorizontal:12,paddingVertical:9},removeText:{color:"#B91C1C",fontWeight:"800"},empty:{backgroundColor:"#fff",padding:18,borderRadius:16},emptyTitle:{fontWeight:"800",marginBottom:6,color:"#111827"}});
