import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { findChannelId, readFeed } from './feed';

export const videoUrl = (id) => 'https://www.youtube.com/watch?v=' + id;
const empty = { channels: [], posts: [] };

export async function load() {
  const v = await AsyncStorage.getItem('data');
  return v ? JSON.parse(v) : empty;
}

// العمليات تتنفذ بالترتيب عشان متمسحش بعضها
let queue = Promise.resolve();
function change(fn) {
  const run = queue.then(async () => {
    const data = await load();
    await fn(data);
    await AsyncStorage.setItem('data', JSON.stringify(data));
    return data;
  });
  queue = run.catch(() => {});
  return run;
}

export const follow = (link) => change(async (data) => {
  const id = await findChannelId(link);
  if (data.channels.some((c) => c.id === id)) throw new Error('القناة دي متضافة قبل كده');
  const { name, videos } = await readFeed(id);
  // الفيديوهات القديمة من غير إشعارات
  data.channels.push({ id, name, seen: videos.map((v) => v.id) });
});

export const unfollow = (id) => change((data) => {
  data.channels = data.channels.filter((c) => c.id !== id);
  data.posts = data.posts.filter((p) => p.channelId !== id);
});

export const check = () => change(async (data) => {
  let failed = 0;
  for (const c of data.channels) {
    try {
      const { videos } = await readFeed(c.id);
      const fresh = videos.filter((v) => !c.seen.includes(v.id));
      for (const v of fresh.slice(0, 3)) {
        await Notifications.scheduleNotificationAsync({
          content: { title: 'جديد من ' + c.name, body: v.title, data: { url: videoUrl(v.id) } },
          trigger: { channelId: 'default' },
        });
      }
      c.seen = [...fresh.map((v) => v.id), ...c.seen].slice(0, 200);
      data.posts = [...fresh.map((v) => ({ ...v, channelId: c.id, channel: c.name })), ...data.posts].slice(0, 50);
    } catch {
      failed++;
    }
  }
  data.failed = failed;
});
