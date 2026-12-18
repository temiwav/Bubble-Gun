import { useEffect } from 'react';

const BASE = 'BubbleRush';

/**
 * Per-page document title + meta description. The static index.html provides
 * defaults; this updates them on client-side navigation for SEO/sharing.
 */
export function usePageMeta(title?: string, description?: string, noindex = false) {
  useEffect(() => {
    document.title = title ? `${title} — ${BASE}` : `${BASE} — Wholesale Prices. Unlimited Fun.`;
    let meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'description';
      document.head.appendChild(meta);
    }
    meta.content =
      description ?? 'Wholesale bubble guns, machines & party supplies across Nigeria.';
    let robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (noindex) {
      if (!robots) {
        robots = document.createElement('meta');
        robots.name = 'robots';
        document.head.appendChild(robots);
      }
      robots.content = 'noindex, nofollow';
    } else {
      robots?.remove();
    }
  }, [title, description, noindex]);
}
