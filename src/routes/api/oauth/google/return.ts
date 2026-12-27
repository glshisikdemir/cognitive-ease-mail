import { createFileRoute } from '@tanstack/react-router';
export const Route = createFileRoute('/api/oauth/google/return')({ server: { handlers: { GET: async ({ request }) => {
  const url = new URL(request.url);
  const success = url.searchParams.get('success') === 'true';
  const code = url.searchParams.get('code');
  const connectorId = url.searchParams.get('connector_id');
  const attemptId = url.searchParams.get('attempt');
  const ok = success && connectorId === 'google_mail' && !!code && !!attemptId && url.searchParams.get('offline_access_allowed') !== 'false';
  const payload = JSON.stringify({ type: ok ? 'appUserConnectorOAuthComplete' : 'appUserConnectorOAuthFailed', connectorId: 'google_mail', attemptId, code: ok ? code : null }).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  const nonce = crypto.randomUUID();
  return new Response(`<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Gmail bağlantısı</title></head><body><p>${ok ? 'Bağlantı sonucu ISURA’ya iletiliyor. Bu pencereyi kapatabilirsiniz.' : 'Gmail bağlantısı tamamlanamadı. ISURA’ya dönüp tekrar deneyin.'}</p><script nonce="${nonce}">const result=${payload}; if(window.opener && window.opener!==window){window.opener.postMessage(result,window.location.origin);} history.replaceState(null,'',window.location.pathname); window.close();</script></body></html>`, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; base-uri 'none'; frame-ancestors 'none'` } });
} } } });
