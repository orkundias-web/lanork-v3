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
        const ytRes = await fetch('https://www.youtube.com/watch?v=' + videoId, {
          headers: {
            'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            'accept-language': lang === 'de' ? 'de-DE,de;q=0.9,en;q=0.5' : 'en-US,en;q=0.9'
          }
        });
        const html = await ytRes.text();
        const found = [];
        const seen = new Set([videoId]);
        // Extract related video IDs from YouTube compactVideoRenderer / lockupViewModel
        const re = /"compactVideoRenderer":\{"videoId":"([a-zA-Z0-9_-]{11})"/g;
        let m;
        while ((m = re.exec(html)) !== null && found.length < 25) {
          if (!seen.has(m[1])) {
            seen.add(m[1]);
            found.push(m[1]);
          }
        }
        if (found.length < 5) {
          const re2 = /"videoId":"([a-zA-Z0-9_-]{11})"/g;
          while ((m = re2.exec(html)) !== null && found.length < 25) {
            if (!seen.has(m[1])) {
              seen.add(m[1]);
              found.push(m[1]);
            }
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
