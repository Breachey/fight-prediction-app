import { useEffect, useState } from 'react';
import { API_URL } from '../config';

// Both footers share one request for the lifetime of the document.
let siteViewRequest;

async function recordSiteView() {
  const response = await fetch(`${API_URL}/site-views`, { method: 'POST', cache: 'no-store' });
  if (!response.ok) throw new Error('Site view count unavailable');

  const { viewCount } = await response.json();
  if (!Number.isSafeInteger(viewCount) || viewCount < 1) {
    throw new Error('Invalid site view count');
  }

  return `${viewCount.toLocaleString()} site ${viewCount === 1 ? 'view' : 'views'}`;
}

export default function SiteViewCount() {
  const [label, setLabel] = useState('Loading site views…');

  useEffect(() => {
    let active = true;
    siteViewRequest ??= recordSiteView().catch(() => 'Site views unavailable');
    siteViewRequest.then((result) => {
      if (active) setLabel(result);
    });

    return () => {
      active = false;
    };
  }, []);

  return <span className="footer-view-count">{label}</span>;
}
