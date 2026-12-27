function parseLengthSec(str) {
  if (!str || typeof str !== 'string') return 0;
  const parts = str.trim().split(':').map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

const BAD_TITLE_RE = /(#shorts|\bshorts\b|\bmr\.?\s*bean\b|\bcartoon\b|\btrailer\b|\breaction\b|\bfull album\b|\b1 hour\b|\bplaylist\b|\bcompilation\b|\bkinderlieder\b|\bfull movie\b|\bepisode\b)/i;

function findFirstDurationInObj(obj, depth) {
  if (!obj || typeof obj !== 'object' || depth > 8) return 0;
  if (typeof obj.text === 'string' && /^\d{1,2}:\d{2}(:\d{2})?$/.test(obj.text.trim())) {
    return parseLengthSec(obj.text);
  }
  if (typeof obj.simpleText === 'string' && /^\d{1,2}:\d{2}(:\d{2})?$/.test(obj.simpleText.trim())) {
    return parseLengthSec(obj.simpleText);
  }
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      const d = findFirstDurationInObj(obj[i], depth + 1);
      if (d > 0) return d;
    }
  } else {
    for (const k of Object.keys(obj)) {
      const d = findFirstDurationInObj(obj[k], depth + 1);
      if (d > 0) return d;
    }
  }
  return 0;
}

function collectMusicVideoIds(node, seen, out) {
  if (!node || typeof node !== 'object' || out.length >= 25) return;

  if (node.compactVideoRenderer && typeof node.compactVideoRenderer === 'object') {
    const cvr = node.compactVideoRenderer;
    const vid = cvr.videoId;
    const title = (cvr.title && (cvr.title.simpleText || (cvr.title.runs && cvr.title.runs[0] && cvr.title.runs[0].text))) || '';
    const durSec = parseLengthSec((cvr.lengthText && cvr.lengthText.simpleText) || '');
    if (vid && /^[a-zA-Z0-9_-]{11}$/.test(vid) && !seen.has(vid) && durSec >= 120 && durSec <= 450 && !BAD_TITLE_RE.test(title)) {
      seen.add(vid);
      out.push(vid);
    }
    return;
  }

  if (node.lockupViewModel && typeof node.lockupViewModel === 'object') {
    const lvm = node.lockupViewModel;
    const vid = lvm.contentId;
    const title = (lvm.metadata && lvm.metadata.lockupMetadataViewModel && lvm.metadata.lockupMetadataViewModel.title && lvm.metadata.lockupMetadataViewModel.title.content) || '';
    const durSec = findFirstDurationInObj(lvm.contentImage, 0);
    if (vid && /^[a-zA-Z0-9_-]{11}$/.test(vid) && !seen.has(vid) && durSec >= 120 && durSec <= 450 && !BAD_TITLE_RE.test(title)) {
      seen.add(vid);
      out.push(vid);
    }
    return;
  }

  if (Array.isArray(node)) {
    for (let i = 0; i < node.length && out.length < 25; i++) {
      collectMusicVideoIds(node[i], seen, out);
    }
  } else {
    for (const k of Object.keys(node)) {
      if (out.length >= 25) break;
      collectMusicVideoIds(node[k], seen, out);
    }
  }
}

const DE_QUERIES = [
  'Deutschpop offizielles video',
  'Deutsche Lieder offizielles musikvideo',
  'Mark Forster Namika LEA offizielles video',
  'Wincent Weiss Max Giesinger Revolverheld video',
  'AnnenMayKantereit Cro Clueso offizielles video',
  'Silbermond Tim Bendzko Adel Tawil video',
  'Johannes Oerding Sarah Connor Helene Fischer video',
  'Die Toten Hosen Sportfreunde Stiller Rammstein video'
];

function collectSearchVideoIds(node, seen, out) {
  if (!node || typeof node !== 'object' || out.length >= 25) return;
  if (node.videoRenderer && typeof node.videoRenderer === 'object') {
    const vr = node.videoRenderer;
    const vid = vr.videoId;
    const title = (vr.title && vr.title.runs && vr.title.runs[0] && vr.title.runs[0].text) || '';
    const durSec = parseLengthSec((vr.lengthText && vr.lengthText.simpleText) || '');
    if (vid && /^[a-zA-Z0-9_-]{11}$/.test(vid) && !seen.has(vid) && durSec >= 120 && durSec <= 450 && !BAD_TITLE_RE.test(title)) {
      seen.add(vid);
      out.push(vid);
    }
    return;
  }
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length && out.length < 25; i++) collectSearchVideoIds(node[i], seen, out);
  } else {
    for (const k of Object.keys(node)) {
      if (out.length >= 25) break;
      collectSearchVideoIds(node[k], seen, out);
    }
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/discover') {
      const videoId = (url.searchParams.get('v') || '').trim();
      const lang = (url.searchParams.get('lang') || 'en').toLowerCase() === 'de' ? 'de' : 'en';
      const headers = {
        'content-type': 'application/json; charset=utf-8',
        'access-control-allow-origin': '*',
        'cache-control': 'no-store'
      };

      if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
        return new Response(JSON.stringify({ ok: false, videoIds: [] }), { status: 400, headers });
      }

      try {
        const found = [];
        const seen = new Set([videoId]);
        if (lang === 'de') {
          const q = DE_QUERIES[Math.floor(Math.random() * DE_QUERIES.length)];
          const sRes = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
              'origin': 'https://www.youtube.com'
            },
            body: JSON.stringify({
              query: q,
              context: {
                client: { clientName: 'WEB', clientVersion: '2.20240501.00.00', hl: 'de', gl: 'DE' }
              }
            })
          });
          const sData = await sRes.json();
          collectSearchVideoIds(sData, seen, found);
        } else {
          const ytRes = await fetch('https://www.youtube.com/youtubei/v1/next?prettyPrint=false', {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
              'origin': 'https://www.youtube.com',
              'referer': 'https://www.youtube.com/watch?v=' + videoId
            },
            body: JSON.stringify({
              videoId: videoId,
              context: {
                client: { clientName: 'WEB', clientVersion: '2.20240501.00.00', hl: 'en', gl: 'US' }
              }
            })
          });
          const data = await ytRes.json();
          collectMusicVideoIds(data, seen, found);
        }
        return new Response(JSON.stringify({ ok: true, videoIds: found }), { status: 200, headers });
      } catch (err) {
        return new Response(JSON.stringify({ ok: false, videoIds: [] }), { status: 500, headers });
      }
    }

    return env.ASSETS.fetch(request);
  }
};
