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
        const text = await ytRes.text();
        const found = [];
        const seen = new Set([videoId]);
        const re = /"videoId":"([a-zA-Z0-9_-]{11})"/g;
        let m;
        while ((m = re.exec(text)) !== null && found.length < 30) {
          if (!seen.has(m[1])) {
            seen.add(m[1]);
            found.push(m[1]);
          }
        }
        return new Response(JSON.stringify({ ok: true, videoIds: found }), { status: 200, headers });
      } catch (err) {
        return new Response(JSON.stringify({ ok: false, videoIds: [] }), { status: 500, headers });
      }
    }

    return env.ASSETS.fetch(request);
  }
};
