import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import * as BackgroundTask from 'expo-background-task';
import { check, follow as followChannel, load, unfollow, videoUrl } from './store';
import { TASK } from './task';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
  }),
});

async function setup() {
  await Notifications.setNotificationChannelAsync('default', {
    name: 'الفيديوهات الجديدة', importance: Notifications.AndroidImportance.HIGH,
  });
  const { status } = await Notifications.requestPermissionsAsync();
  await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 15 });
  if (status !== 'granted') throw new Error('فعّل الإشعارات للتطبيق من الإعدادات');
}

function Button({ title, onPress, ghost, disabled }) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
      style={[s.button, ghost && s.ghost, disabled && { opacity: 0.5 }]}>
      <Text style={[s.buttonText, ghost && { color: BLUE }]}>{title}</Text>
    </Pressable>
  );
}

function Main() {
  const [tab, setTab] = useState('channels');
  const [data, setData] = useState({ channels: [], posts: [] });
  const [groups, setGroups] = useState([]);
  const [link, setLink] = useState('');
  const [name, setName] = useState('');
  const [groupLink, setGroupLink] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const run = useCallback(async (action) => {
    setBusy(true);
    setError('');
    try {
      const d = await action();
      setData(d);
      if (d.failed) setError('مقدرتش أفحص ' + d.failed + ' قناة. اتأكد من النت');
      return true;
    } catch (e) {
      setError(e.message === 'Network request failed' ? 'مفيش اتصال بالإنترنت' : e.message);
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      await setup().catch((e) => setError(e.message));
      await run(load);
      await run(check);
    })();
    AsyncStorage.getItem('groups').then((v) => v && setGroups(JSON.parse(v))).catch(() => {});
    const open = (r) => r?.notification.request.content.data?.url && Linking.openURL(r.notification.request.content.data.url);
    open(Notifications.getLastNotificationResponse());
    Notifications.clearLastNotificationResponse();
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, [run]);

  const follow = async () => {
    if (await run(() => followChannel(link))) setLink('');
  };

  const saveGroups = (list) => {
    setGroups(list);
    AsyncStorage.setItem('groups', JSON.stringify(list)).catch(() => setError('الحفظ فشل'));
  };

  const addGroup = () => {
    const id = groupLink.trim().match(/^(?:https?:\/\/)?(?:(?:www|m|web)\.)?(?:facebook|fb)\.com\/groups\/([\w.-]+)/i)?.[1];
    if (!name.trim() || !id) return setError('اكتب اسم الجروب ورابط جروب صحيح');
    const url = 'https://www.facebook.com/groups/' + id;
    if (groups.some((g) => g.url === url)) return setError('الجروب ده محفوظ قبل كده');
    saveGroups([...groups, { name: name.trim(), url }]);
    setName(''); setGroupLink(''); setError('');
  };

  return (
    <SafeAreaView style={s.screen}>
      <Text style={s.h1}>متابع القنوات</Text>
      {!!error && <Text style={s.error}>{error}</Text>}
      {busy && <ActivityIndicator color={BLUE} />}
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        {tab === 'channels' && (<>
          <TextInput style={s.input} value={link} onChangeText={setLink} autoCapitalize="none" autoCorrect={false}
            placeholder="رابط قناة يوتيوب" placeholderTextColor="#647089" />
          <Button title="تابع" onPress={follow} disabled={busy || !link.trim()} />
          {data.channels.map((c) => (
            <View key={c.id} style={s.card}>
              <Text style={s.text}>{c.name}</Text>
              <Button title="إلغاء المتابعة" ghost disabled={busy} onPress={() => run(() => unfollow(c.id))} />
            </View>
          ))}
        </>)}
        {tab === 'groups' && (<>
          <Text style={s.muted}>التطبيق مش بيتابع الجروبات. افتح الجروب في فيسبوك واختار من إعدادات إشعاراته «كل المنشورات».</Text>
          <TextInput style={s.input} value={name} onChangeText={setName} placeholder="اسم الجروب" placeholderTextColor="#647089" />
          <TextInput style={s.input} value={groupLink} onChangeText={setGroupLink} autoCapitalize="none" autoCorrect={false}
            placeholder="رابط الجروب" placeholderTextColor="#647089" />
          <Button title="احفظ الجروب" onPress={addGroup} />
          {groups.map((g) => (
            <View key={g.url} style={s.card}>
              <Button title={'افتح ' + g.name} onPress={() => Linking.openURL(g.url)} />
              <Button title="حذف" ghost onPress={() => saveGroups(groups.filter((x) => x.url !== g.url))} />
            </View>
          ))}
        </>)}
        {tab === 'posts' && (<>
          <Button title="تحديث" ghost disabled={busy} onPress={() => run(check)} />
          {!data.posts.length && <Text style={s.muted}>مفيش فيديوهات جديدة لسه.</Text>}
          {data.posts.map((p) => (
            <Pressable key={p.id} style={s.card} onPress={() => Linking.openURL(videoUrl(p.id))}>
              <Text style={s.muted}>{p.channel}</Text>
              <Text style={s.text}>{p.title}</Text>
            </Pressable>
          ))}
        </>)}
      </ScrollView>
      <View style={s.tabs}>
        {[['channels', 'قنواتي'], ['groups', 'جروباتي'], ['posts', 'الجديد']].map(([id, label]) => (
          <Pressable key={id} accessibilityRole="tab" style={s.tab} onPress={() => { setTab(id); setError(''); }}>
            <Text style={[s.text, tab === id && { color: BLUE, fontWeight: '700' }]}>{label}</Text>
          </Pressable>
        ))}
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  return <SafeAreaProvider><Main /></SafeAreaProvider>;
}

const BLUE = '#2f55d4';
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f3f5f9' },
  content: { padding: 16, gap: 10 },
  h1: { fontSize: 22, fontWeight: '700', textAlign: 'center', padding: 8, color: '#172033' },
  text: { fontSize: 16, color: '#172033', writingDirection: 'rtl' },
  muted: { color: '#647089', writingDirection: 'rtl' },
  error: { color: '#b3261e', textAlign: 'center', paddingHorizontal: 16 },
  input: { backgroundColor: '#fff', borderRadius: 10, borderWidth: 1, borderColor: '#dfe4ee', padding: 12, textAlign: 'right', color: '#172033' },
  button: { backgroundColor: BLUE, borderRadius: 10, padding: 12, alignItems: 'center' },
  ghost: { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#dfe4ee' },
  buttonText: { color: '#fff', fontSize: 16 },
  card: { backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: '#dfe4ee', padding: 12, gap: 8 },
  tabs: { flexDirection: 'row', backgroundColor: '#fff', borderTopWidth: 1, borderColor: '#dfe4ee' },
  tab: { flex: 1, alignItems: 'center', padding: 14 },
});
