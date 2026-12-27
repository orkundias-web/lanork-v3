function parseLengthSec(str) {
  if (!str || typeof str !== 'string') return 0;
  const parts = str.trim().split(':').map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

const BAD_TITLE_RE = /(#shorts|\bshorts\b|\bmr\.?\s*bean\b|\bcartoon\b|\btrailer\b|\breaction\b|\bfull album\b|\b1 hour\b|\bplaylist\b|\bcompilation\b|\bkinderlieder\b)/i;

function collectMusicVideoIds(node, seen, out) {
  if (!node || typeof node !== 'object' || out.length >= 25) return;
  if (node.compactVideoRenderer && typeof node.compactVideoRenderer === 'object') {
    const cvr = node.compactVideoRenderer;
    const vid = cvr.videoId;
    const title = (cvr.title && (cvr.title.simpleText || (cvr.title.runs && cvr.title.runs[0] && cvr.title.runs[0].text))) || '';
    const lenText = (cvr.lengthText && cvr.lengthText.simpleText) || '';
    const durSec = parseLengthSec(lenText);
    if (
      vid &&
      /^[a-zA-Z0-9_-]{11}$/.test(vid) &&
      !seen.has(vid) &&
      durSec >= 90 &&
      durSec <= 450 &&
      !BAD_TITLE_RE.test(title)
    ) {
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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/discover') {
      const videoId = (url.searchParams.get('v') || '').trim();
      const lang = (url.searchParams.get('lang') || 'en').toLowerCase() === 'de' ? 'de' : 'en';
      const headers = {
        'content-type': 'application/json; charset=utf-8',
        'access-control-allow-origin': '*',
        'cache-control': 'public, max-age=300'
      };

      if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
        return new Response(JSON.stringify({ ok: false, videoIds: [] }), { status: 400, headers });
      }

      try {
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
              client: {
                clientName: 'WEB',
                clientVersion: '2.20240501.00.00',
                hl: lang === 'de' ? 'de' : 'en',
                gl: lang === 'de' ? 'DE' : 'US'
              }
            }
          })
        });
        const data = await ytRes.json();
        const found = [];
        const seen = new Set([videoId]);
        collectMusicVideoIds(data, seen, found);
        return new Response(JSON.stringify({ ok: true, videoIds: found }), { status: 200, headers });
      } catch (err) {
        return new Response(JSON.stringify({ ok: false, videoIds: [] }), { status: 500, headers });
      }
    }

    return env.ASSETS.fetch(request);
  }
};
