import { z } from 'zod';
export const gmailHeaderSchema = z.object({ id: z.string().regex(/^[a-zA-Z0-9_-]+$/), from: z.string(), subject: z.string(), date: z.string() });
export type GmailHeader = z.infer<typeof gmailHeaderSchema>;
export const approvalInputSchema = z.object({ batchId: z.string().uuid(), messageIds: z.array(z.string().regex(/^[a-zA-Z0-9_-]+$/)).min(1).max(10), approve: z.literal(true) });
export const analysisSchema = z.object({ summary: z.string().min(1).max(2000), priority: z.enum(['urgent', 'normal', 'no_reply']), replyDraft: z.string().max(10000), sourceExcerpt: z.string().max(1000) });
export type GmailAnalysis = z.infer<typeof analysisSchema>;
export function validateReviewScope(known: string[], selected: string[]) {
  if (!selected.length || selected.length > 10 || new Set(selected).size !== selected.length || selected.some(id => !known.includes(id))) throw new Error('Yalnızca incelenen listedeki e-postalar onaylanabilir.');
  return selected;
}
export function requireUnchangedScope(approved: string[], requested: string[]) {
  if (approved.length !== requested.length || approved.some(id => !requested.includes(id))) throw new Error('Onaylanan liste değiştirilemez. Yeni inceleme başlat.');
}
export function requireReviewApproval(batch: { approvedAt: string | null; expiresAt: string; selectedIds: string[]; version: string }, messageId: string, version: string, now = Date.now()) {
  if (!batch.approvedAt || Date.parse(batch.expiresAt) <= now || batch.version !== version || !batch.selectedIds.includes(messageId)) throw new Error('Bu e-postayı okumak için geçerli liste onayı gerekiyor.');
}
export function groundedAnalysis(analysis: GmailAnalysis, body: string): GmailAnalysis {
  if (!analysis.sourceExcerpt || !body.includes(analysis.sourceExcerpt)) throw new Error('Önerinin kaynak alıntısı doğrulanamadı. Yeni onaylı inceleme başlatın.');
  return { ...analysis, replyDraft: analysis.priority === 'no_reply' ? '' : analysis.replyDraft };
}
export interface GmailMessage { id: string; payload?: GmailPart }
export interface GmailPart { mimeType?: string; filename?: string; headers?: { name: string; value: string }[]; body?: { data?: string; size?: number }; parts?: GmailPart[] }
export function messageHeader(message: GmailMessage): GmailHeader {
  const header = (name: string) => message.payload?.headers?.find(h => h.name.toLowerCase() === name.toLowerCase())?.value ?? '';
  return gmailHeaderSchema.parse({ id: message.id, from: header('From'), subject: header('Subject') || '(Konu yok)', date: header('Date') });
}
export function extractPlainBody(part: GmailPart): string {
  const collect = (node: GmailPart, mimeType: string): string[] => {
    if (node.filename) return [];
    if (node.mimeType === mimeType && node.body?.data) return [Buffer.from(node.body.data, 'base64url').toString('utf8')];
    return (node.parts ?? []).flatMap(child => collect(child, mimeType));
  };
  const plain = collect(part, 'text/plain').join('\n');
  if (plain) return plain;
  return collect(part, 'text/html').join('\n').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
}
export async function readLimitedGmailJson(response: Response): Promise<unknown> {
  const limit = 512 * 1024;
  if (Number(response.headers.get('content-length') ?? 0) > limit) throw new Error('Bu e-posta bu inceleme için çok büyük. Ekler analiz edilmez.');
  const reader = response.body?.getReader();
  if (!reader) throw new Error('Gmail yanıtı boş.');
  const decoder = new TextDecoder();
  let size = 0, text = '';
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    size += chunk.value.byteLength;
    if (size > limit) { await reader.cancel(); throw new Error('Bu e-posta bu inceleme için çok büyük. Ekler analiz edilmez.'); }
    text += decoder.decode(chunk.value, { stream: true });
  }
  return JSON.parse(text + decoder.decode());
}
export function parseGmailBatch(contentType: string, text: string): GmailMessage[] {
  const boundary = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(contentType);
  if (!/^multipart\/mixed\b/i.test(contentType) || !boundary) throw new Error('Gmail liste yanıtı okunamadı.');
  const messages: GmailMessage[] = [];
  for (const part of text.split(`--${boundary[1] ?? boundary[2]}`).slice(1)) {
    if (part.trim() === '--' || !part.trim()) continue;
    const mimeEnd = /\r?\n\r?\n/.exec(part);
    if (!mimeEnd) throw new Error('Gmail yanıt bölümü eksik.');
    const http = part.slice(mimeEnd.index + mimeEnd[0].length).trim();
    const status = /^HTTP\/\d(?:\.\d)?\s+(\d+)/.exec(http);
    if (!status || Number(status[1]) < 200 || Number(status[1]) >= 300) throw new Error(`Gmail liste öğesi okunamadı (${status?.[1] ?? 'unknown'}).`);
    const bodyStart = /\r?\n\r?\n/.exec(http);
    if (!bodyStart) throw new Error('Gmail yanıt gövdesi eksik.');
    const parsed: unknown = JSON.parse(http.slice(bodyStart.index + bodyStart[0].length).trim());
    const msg = z.object({ id: z.string(), payload: z.object({ headers: z.array(z.object({ name: z.string(), value: z.string() })).optional() }).optional() }).parse(parsed);
    messages.push(msg);
  }
  return messages;
}
