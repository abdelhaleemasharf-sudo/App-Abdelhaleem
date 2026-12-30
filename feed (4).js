// قراءة قنوات يوتيوب من غير سيرفر
const decode = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const tag = (s, t) => decode(s.match(new RegExp(`<${t}>([^<]*)</${t}>`))?.[1] || '');

async function getText(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('يوتيوب مش بيرد، حاول تاني');
  return r.text();
}

export async function findChannelId(link) {
  const m = link.trim().match(/^(?:https?:\/\/)?(?:(?:www|m)\.)?youtube\.com\/(channel\/UC[\w-]{22}|@[^/?#\s]+|user\/[^/?#\s]+|c\/[^/?#\s]+)/i);
  if (!m) throw new Error('ابعت رابط قناة يوتيوب، مثلاً youtube.com/@name');
  if (/^channel\//i.test(m[1])) return m[1].slice(8);
  const html = await getText('https://www.youtube.com/' + m[1]);
  const id = html.match(/feeds\/videos\.xml\?channel_id=(UC[\w-]{22})/)?.[1];
  if (!id) throw new Error('مقدرتش أقرا القناة. جرب الرابط اللي فيه /channel/');
  return id;
}

export async function readFeed(id) {
  const xml = await getText('https://www.youtube.com/feeds/videos.xml?channel_id=' + id);
  return {
    name: tag(xml, 'title'),
    videos: xml.split('<entry>').slice(1).map((e) => ({
      id: tag(e, 'yt:videoId'), title: tag(e, 'title'), time: tag(e, 'published'),
    })),
  };
}
