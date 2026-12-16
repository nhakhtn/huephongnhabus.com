// Worker nhỏ đứng trước trang tĩnh.
// - Trang HTML trong dist/ được Cloudflare trả thẳng, không qua đây.
// - /media/<key>  : trả ảnh từ kho R2 (MEDIA)
// - /api/health   : kiểm tra kết nối D1 (DB)
// - Mọi đường dẫn khác: trả về trang tĩnh / trang 404.

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/media/')) {
      const key = decodeURIComponent(url.pathname.slice('/media/'.length));
      if (!key || key.includes('..')) return new Response('Không tìm thấy', { status: 404 });
      const obj = await env.MEDIA.get(key);
      if (!obj) return new Response('Không tìm thấy ảnh', { status: 404 });
      const headers = new Headers();
      obj.writeHttpMetadata(headers);
      headers.set('etag', obj.httpEtag);
      headers.set('cache-control', 'public, max-age=86400');
      return new Response(obj.body, { headers });
    }

    if (url.pathname === '/api/health') {
      try {
        const row = await env.DB.prepare('SELECT (SELECT COUNT(*) FROM routes) AS routes, (SELECT COUNT(*) FROM trips) AS trips').first();
        return Response.json({ ok: true, ...row });
      } catch (e) {
        return Response.json({ ok: false, error: 'Không đọc được D1' }, { status: 500 });
      }
    }

    return env.ASSETS.fetch(request);
  },
};
