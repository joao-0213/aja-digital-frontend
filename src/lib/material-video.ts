/** Only HTTPS links; iframe URLs are constructed from recognized provider IDs. */
export function videoSource(value: string): { url: string; embed?: string } | null {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    const host = url.hostname;
    let embed: string | undefined;
    if (
      [
        'youtube.com',
        'www.youtube.com',
        'm.youtube.com',
        'www.youtube-nocookie.com',
        'youtube-nocookie.com',
        'youtu.be'
      ].includes(host)
    ) {
      let id: string | null = null;
      if (host === 'youtu.be') {
        id = url.pathname.slice(1).split('/')[0] ?? null;
      } else if (url.pathname === '/watch') {
        id = url.searchParams.get('v');
      } else {
        const match = url.pathname.match(/^\/(?:embed|shorts|live)\/([^/?#]+)/);
        id = match?.[1] ?? null;
      }
      if (id && /^[\w-]{11}$/.test(id)) embed = `https://www.youtube-nocookie.com/embed/${id}`;
    } else if (['vimeo.com', 'www.vimeo.com'].includes(host) && /^\/\d+$/.test(url.pathname)) {
      embed = `https://player.vimeo.com/video${url.pathname}`;
    }
    return { url: url.href, ...(embed ? { embed } : {}) };
  } catch {
    return null;
  }
}
