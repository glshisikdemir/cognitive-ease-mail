import { getRequest } from '@tanstack/react-start/server';
import { z } from 'zod';
import { authorizeAppUserOAuth, exchangeAppUserOAuthCode, callAsAppUser, disconnectAppUser, appUserReconnectRequired, appUserConnectionKeyUnknown } from '@/integrations/lovable/appUserConnector';
import { getConnectionForUser, saveConnectionKeyForUser, deleteConnectionForUser } from './appUserConnections.server';
import { gmailHeaderSchema, messageHeader, parseGmailBatch, validateReviewScope, requireUnchangedScope, requireReviewApproval, extractPlainBody, readLimitedGmailJson, type GmailMessage } from './gmail-review';
const GATEWAY = 'https://connector-gateway.lovable.dev';
const SCOPES = ['https://www.googleapis.com/auth/gmail.readonly'];
export class GmailAccessError extends Error {
  constructor(public reconnectRequired: boolean) { super(reconnectRequired ? 'Gmail erişimini yenilemek gerekiyor.' : 'Önce Gmail hesabını bağla.'); }
}
async function admin() { return (await import('@/integrations/supabase/client.server')).supabaseAdmin; }
export async function startConnect(userId: string) {
  const clientAPIKey = process.env['GOOGLE_MAIL_APP_USER_CONNECTOR_CLIENT_API_KEY'];
  if (!clientAPIKey) throw new Error('Google bağlantı kurulumu eksik.');
  const request = getRequest();
  const url = new URL(request.url);
  const forwarded = url.hostname === 'localhost' ? request.headers.get('x-forwarded-host') : null;
  const allowed = forwarded && /^(?:id-preview--382e0cff-a993-417b-9efc-8402152012d2\.lovable\.app|cognitive-ease-mail\.lovable\.app|(?:www\.)?isura\.tech)$/.test(forwarded) ? `https://${forwarded}` : url.origin;
  const db = await admin();
  const { data: attempt, error } = await db.from('gmail_oauth_attempts').insert({ user_id: userId, expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString() }).select('id').single();
  if (error || !attempt) throw new Error('Bağlantı başlatılamadı.');
  const returnUrl = new URL('/api/oauth/google/return', allowed);
  returnUrl.searchParams.set('attempt', attempt.id);
  try {
    const result = await authorizeAppUserOAuth({ gatewayBaseUrl: GATEWAY, connectorId: 'google_mail', appUserId: userId, clientAPIKey, returnUrl: returnUrl.toString(), credentialsConfiguration: { scopes: SCOPES } });
    return { authorizationUrl: result.authorizationUrl, attemptId: attempt.id };
  } catch { throw new Error('Google bağlantısı başlatılamadı. Google uygulamasının yönlendirme adresini kontrol edin.'); }
}
export async function completeConnect(userId: string, attemptId: string, code: string) {
  const db = await admin();
  const { data, error } = await db.from('gmail_oauth_attempts').delete().eq('id', attemptId).eq('user_id', userId).gt('expires_at', new Date().toISOString()).select('id').maybeSingle();
  if (error || !data) throw new Error('Bağlantı denemesi sona erdi. Gmail bağlantısını yeniden başlat.');
  try {
    const result = await exchangeAppUserOAuthCode(GATEWAY, code);
    if (result.connectorId !== 'google_mail') throw new Error('Wrong connector');
    await saveConnectionKeyForUser(userId, result.connectorId, result.connectionAPIKey);
  } catch { throw new Error('Gmail yetkisi kaydedilemedi. Bağlantıyı yeniden başlat.'); }
  return { ok: true };
}
export async function gmailRequest(userId: string, path: string, init?: RequestInit) {
  const connection = await getConnectionForUser(userId);
  if (!connection) throw new GmailAccessError(false);
  const res = await callAsAppUser({ gatewayBaseUrl: GATEWAY, connectionAPIKey: connection.connectionAPIKey, connectorId: 'google_mail', path, requiredScopes: SCOPES, ...(init ? { init } : {}) });
  if (await appUserConnectionKeyUnknown(res)) { await deleteConnectionForUser(userId); throw new GmailAccessError(false); }
  if (await appUserReconnectRequired(res)) throw new GmailAccessError(true);
  if (!res.ok) {
    const body = await res.text();
    // Record status and provider's safe reason, not email content or credentials.
    let reason = 'unknown';
    try { const parsed = JSON.parse(body); reason = typeof parsed.error?.status === 'string' ? parsed.error.status : typeof parsed.type === 'string' ? parsed.type : 'unknown'; } catch { /* non-JSON error */ }
    console.error('[gmail] provider failure', res.status, reason);
    throw new Error(res.status === 429 ? 'Gmail şu anda çok yoğun. Daha sonra tekrar dene.' : `Gmail isteği tamamlanamadı (${res.status}).`);
  }
  return { res, version: connection.version };
}
export async function connectionStatus(userId: string) {
  // Loading the app never reads the inbox; profile is account metadata only.
  if (!(await getConnectionForUser(userId))) return { connected: false, reconnectRequired: false, email: '' };
  try {
    const { res } = await gmailRequest(userId, '/gmail/v1/users/me/profile?fields=emailAddress');
    const data = z.object({ emailAddress: z.string() }).parse(await res.json());
    return { connected: true, reconnectRequired: false, email: data.emailAddress };
  } catch (error) {
    if (error instanceof GmailAccessError) return { connected: false, reconnectRequired: error.reconnectRequired, email: '' };
    throw error;
  }
}
export async function disconnect(userId: string) {
  const connection = await getConnectionForUser(userId);
  if (connection) {
    try { await disconnectAppUser({ gatewayBaseUrl: GATEWAY, connectorId: 'google_mail', connectionAPIKey: connection.connectionAPIKey }); }
    catch { throw new Error('Gmail bağlantısı kaldırılamadı. Tekrar dene.'); }
    await deleteConnectionForUser(userId);
  }
  // Invalidate all unprocessed approvals on disconnect.
  const { error } = await (await admin()).from('gmail_review_batches').update({ expires_at: new Date().toISOString() }).eq('user_id', userId);
  if (error) throw new Error('İnceleme izinleri kapatılamadı.');
  return { ok: true };
}
export async function previewHeaders(userId: string, pageToken?: string) {
  const query = new URLSearchParams({ maxResults: '10', q: 'in:inbox -in:drafts', fields: 'messages(id),nextPageToken' });
  if (pageToken) query.set('pageToken', pageToken);
  const { res, version } = await gmailRequest(userId, `/gmail/v1/users/me/messages?${query}`);
  const list = z.object({ messages: z.array(z.object({ id: z.string().regex(/^[a-zA-Z0-9_-]+$/) })).optional(), nextPageToken: z.string().optional() }).parse(await res.json());
  const ids = list.messages ?? [];
  let headers = [] as ReturnType<typeof messageHeader>[];
  if (ids.length) {
    const boundary = `isura_${crypto.randomUUID()}`;
    const parts = ids.map(({ id }) => `--${boundary}\r\nContent-Type: application/http\r\nContent-ID: <${id}>\r\n\r\nGET /gmail/v1/users/me/messages/${id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date&fields=id,payload(headers) HTTP/1.1\r\n\r\n`);
    const { res: batchRes, version: currentVersion } = await gmailRequest(userId, '/batch/gmail/v1', { method: 'POST', headers: { 'Content-Type': `multipart/mixed; boundary=${boundary}` }, body: `${parts.join('')}--${boundary}--\r\n` });
    if (version !== currentVersion) throw new Error('Gmail hesabı değişti. Listeyi yeniden getir.');
    headers = parseGmailBatch(batchRes.headers.get('content-type') ?? '', await batchRes.text()).map(messageHeader);
    if (headers.length !== ids.length || headers.some(h => !ids.some(i => i.id === h.id)) || new Set(headers.map(h => h.id)).size !== ids.length) throw new Error('Gmail listesinin tamamı alınamadı.');
  }
  const { data, error } = await (await admin()).from('gmail_review_batches').insert({ user_id: userId, connection_version: version, message_headers: headers, expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString() }).select('id').single();
  if (error || !data) throw new Error('İnceleme listesi kaydedilemedi.');
  return { batchId: data.id, headers, nextPageToken: list.nextPageToken ?? null };
}
export async function approveReview(userId: string, batchId: string, messageIds: string[]) {
  const db = await admin();
  const { data: batch, error } = await db.from('gmail_review_batches').select('*').eq('id', batchId).eq('user_id', userId).single();
  const connection = await getConnectionForUser(userId);
  if (error || !batch || !connection || batch.connection_version !== connection.version || Date.parse(batch.expires_at) <= Date.now()) throw new Error('Liste sona erdi. Yeni liste getir.');
  const headers = z.array(gmailHeaderSchema).parse(batch.message_headers);
  validateReviewScope(headers.map(h => h.id), messageIds);
  // An approved scope is immutable. Only identical approval may resume it.
  if (batch.approved_at) {
    requireUnchangedScope(batch.selected_ids, messageIds);
  } else {
    const { data: approved, error: approveError } = await db.from('gmail_review_batches').update({ selected_ids: messageIds, approved_at: new Date().toISOString() }).eq('id', batchId).eq('user_id', userId).is('approved_at', null).select('id').maybeSingle();
    if (approveError || !approved) throw new Error('Liste onayı kaydedilemedi.');
  }
  // Populate work only after the immutable approval wins its atomic update.
  const { error: insertError } = await db.from('gmail_review_messages').upsert(messageIds.map(messageId => ({ user_id: userId, batch_id: batchId, message_id: messageId })), { onConflict: 'batch_id,message_id', ignoreDuplicates: true });
  if (insertError) throw new Error('İnceleme hazırlanamadı.');
  return { messageIds };
}
export async function processMessage(userId: string, batchId: string, messageId: string) {
  const db = await admin();
  const { data: batch } = await db.from('gmail_review_batches').select('approved_at, expires_at, selected_ids, connection_version').eq('id', batchId).eq('user_id', userId).single();
  const connection = await getConnectionForUser(userId);
  if (!batch || !connection) throw new Error('Geçerli Gmail bağlantısı ve liste onayı gerekiyor.');
  requireReviewApproval({ approvedAt: batch.approved_at, expiresAt: batch.expires_at, selectedIds: batch.selected_ids, version: batch.connection_version }, messageId, connection.version);
  const { error: prepareError } = await db.from('gmail_review_messages').upsert({ user_id: userId, batch_id: batchId, message_id: messageId }, { onConflict: 'batch_id,message_id', ignoreDuplicates: true });
  if (prepareError) throw new Error('E-posta çalışması hazırlanamadı.');
  const { data: claimed, error: claimError } = await db.from('gmail_review_messages').update({ status: 'processing' }).eq('batch_id', batchId).eq('user_id', userId).eq('message_id', messageId).eq('status', 'pending').select('id').maybeSingle();
  if (claimError) throw new Error('E-posta çalışması başlatılamadı.');
  if (!claimed) {
    const { data: previous } = await db.from('gmail_review_messages').select('status').eq('batch_id', batchId).eq('user_id', userId).eq('message_id', messageId).maybeSingle();
    if (previous?.status === 'completed') return { ok: true };
    throw new Error('Bu e-posta zaten başlatıldı veya tamamlanamadı; otomatik tekrar yapılmaz.');
  }
  try {
    const { res, version } = await gmailRequest(userId, `/gmail/v1/users/me/messages/${messageId}?format=full&fields=id,payload`);
    requireReviewApproval({ approvedAt: batch.approved_at, expiresAt: batch.expires_at, selectedIds: batch.selected_ids, version: batch.connection_version }, messageId, version);
    const message = z.object({ id: z.string(), payload: z.custom<NonNullable<GmailMessage['payload']>>(value => typeof value === 'object' && value !== null).optional() }).parse(await readLimitedGmailJson(res));
    if (message.id !== messageId) throw new Error('Gmail yanlış e-posta döndürdü.');
    const body = message.payload ? extractPlainBody(message.payload) : '';
    if (body.length > 30000) throw new Error('Bu e-posta bu inceleme için çok uzun. Eksik metinden öneri hazırlanmadı.');
    if (!body.trim()) throw new Error('Bu e-postada analiz edilebilir metin yok. Ekler bu incelemeye dahil değil.');
    const headers = messageHeader(message);
    const { analyzeGmailMessage } = await import('./gmail-analysis.server');
    const analysis = await analyzeGmailMessage(headers, body);
    const { error: saveError } = await db.from('gmail_review_messages').update({ status: 'completed', summary: analysis.summary, priority: analysis.priority, reply_draft: analysis.replyDraft, source_excerpt: analysis.sourceExcerpt, error_message: null }).eq('id', claimed.id).eq('user_id', userId);
    if (saveError) throw new Error('Yanıt önerisi kaydedilemedi.');
    return { ok: true };
  } catch (error) {
    const message = error instanceof GmailAccessError ? error.message : error instanceof Error && !error.message.includes('Gateway') ? error.message : 'Yanıt önerisi tamamlanamadı. Yeni bir onaylı inceleme başlatın.';
    await db.from('gmail_review_messages').update({ status: 'failed', error_message: message.slice(0, 400) }).eq('id', claimed.id).eq('user_id', userId);
    throw new Error(message);
  }
}
export async function reviewHistory(userId: string) {
  const db = await admin();
  const { data: batches, error } = await db.from('gmail_review_batches').select('id, message_headers, selected_ids, approved_at, expires_at').eq('user_id', userId).order('created_at', { ascending: false }).order('id', { ascending: false }).limit(5);
  if (error) throw new Error('İncelemeler yüklenemedi.');
  const ids = (batches ?? []).map(b => b.id);
  if (!ids.length) return [];
  const { data: results, error: resultError } = await db.from('gmail_review_messages').select('batch_id, message_id, status, summary, priority, reply_draft, source_excerpt, error_message').eq('user_id', userId).in('batch_id', ids);
  if (resultError) throw new Error('Taslaklar yüklenemedi.');
  return (batches ?? []).map(b => ({ batchId: b.id, headers: z.array(gmailHeaderSchema).parse(b.message_headers), selectedIds: b.selected_ids, approvedAt: b.approved_at, expiresAt: b.expires_at, results: (results ?? []).filter(r => r.batch_id === b.id) }));
}
