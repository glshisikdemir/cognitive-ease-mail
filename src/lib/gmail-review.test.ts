import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { approvalInputSchema, validateReviewScope, requireReviewApproval, groundedAnalysis, extractPlainBody, parseGmailBatch } from './gmail-review';
describe('Gmail explicit review permission', () => {
  it('rejects an absent or false human approval', () => {
    const base = { batchId: '12345678-1234-4123-8123-123456789012', messageIds: ['a'] };
    assert.equal(approvalInputSchema.safeParse(base).success, false);
    assert.equal(approvalInputSchema.safeParse({ ...base, approve: false }).success, false);
    assert.equal(approvalInputSchema.safeParse({ ...base, approve: true }).success, true);
  });
  it('approves only a reviewed nonempty list without duplicates', () => {
    assert.deepEqual(validateReviewScope(['a', 'b'], ['b']), ['b']);
    assert.throws(() => validateReviewScope(['a'], ['other']));
    assert.throws(() => validateReviewScope(['a'], []));
    assert.throws(() => validateReviewScope(['a'], ['a', 'a']));
  });
  it('requires a current approval for this message and this connection before reading', () => {
    const batch = { approvedAt: '2026-12-19T10:00:00Z', expiresAt: '2026-12-19T11:00:00Z', selectedIds: ['a'], version: 'connection-one' };
    const now = Date.parse('2026-12-19T10:30:00Z');
    assert.doesNotThrow(() => requireReviewApproval(batch, 'a', 'connection-one', now));
    assert.throws(() => requireReviewApproval({ ...batch, approvedAt: null }, 'a', 'connection-one', now));
    assert.throws(() => requireReviewApproval(batch, 'b', 'connection-one', now));
    assert.throws(() => requireReviewApproval(batch, 'a', 'another-account', now));
    assert.throws(() => requireReviewApproval(batch, 'a', 'connection-one', Date.parse(batch.expiresAt)));
  });
  it('requires a source quote and does not prepare a reply for a no-reply message', () => {
    const analysis = { summary: 'Newsletter', priority: 'no_reply' as const, replyDraft: 'Should not reply', sourceExcerpt: 'Weekly update' };
    assert.equal(groundedAnalysis(analysis, 'Weekly update for everyone').replyDraft, '');
    assert.throws(() => groundedAnalysis({ ...analysis, sourceExcerpt: 'invented' }, 'Weekly update'));
  });
  it('decodes Turkish email text and excludes attachments', () => {
    const part = { mimeType: 'text/plain', body: { data: Buffer.from('Merhaba, bugün yanıt gerekiyor.').toString('base64url') } };
    assert.equal(extractPlainBody(part), 'Merhaba, bugün yanıt gerekiyor.');
    assert.equal(extractPlainBody({ ...part, filename: 'notes.txt' }), '');
  });
  it('parses MIME parts by their HTTP status and fails the entire incomplete list', () => {
    const text = '--b\r\nContent-Type: application/http\r\n\r\nHTTP/1.1 200 OK\r\nContent-Type: application/json\r\n\r\n{"id":"a","payload":{"headers":[]}}\r\n--b--\r\n';
    assert.equal(parseGmailBatch('multipart/mixed; boundary="b"', text)[0]?.id, 'a');
    assert.throws(() => parseGmailBatch('multipart/mixed; boundary=b', text.replace('200 OK', '403 Forbidden')));
    assert.throws(() => parseGmailBatch('application/json', text));
  });
});
