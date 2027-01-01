import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Mail, ShieldCheck, LoaderCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { useAppSession } from '@/hooks/use-draft-decisions';
import { startGmailConnect, completeGmailConnect, getGmailStatus, disconnectGmail, previewGmailHeaders, approveGmailReview, processGmailReviewMessage, getGmailReviews } from '@/lib/gmail.functions';

function listenForCompletion(popup: Window) {
  let cleanup = () => {};
  const promise = new Promise<{ code: string; attemptId: string }>((resolve, reject) => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== popup || event.data?.connectorId !== 'google_mail') return;
      if (event.data?.type !== 'appUserConnectorOAuthComplete' && event.data?.type !== 'appUserConnectorOAuthFailed') return;
      cleanup();
      if (event.data.type === 'appUserConnectorOAuthComplete' && typeof event.data.code === 'string' && typeof event.data.attemptId === 'string') resolve({ code: event.data.code, attemptId: event.data.attemptId });
      else reject(new Error('Google bağlantısı tamamlanamadı. Yeniden deneyin.'));
    };
    const poll = window.setInterval(() => {
      if (!popup.closed) return;
      cleanup(); reject(new Error('Google bağlantı penceresi kapatıldı. Bağlantıyı yeniden başlatabilirsiniz.'));
    }, 500);
    cleanup = () => { window.removeEventListener('message', onMessage); window.clearInterval(poll); };
    window.addEventListener('message', onMessage);
  });
  // Register rejection handling immediately while the start request is running.
  void promise.catch(() => {});
  return { promise, cleanup };
}

export function GmailWorkspace() {
  const { userId, ready } = useAppSession();
  const queryClient = useQueryClient();
  const statusFn = useServerFn(getGmailStatus);
  const reviewsFn = useServerFn(getGmailReviews);
  const start = useServerFn(startGmailConnect);
  const complete = useServerFn(completeGmailConnect);
  const remove = useServerFn(disconnectGmail);
  const preview = useServerFn(previewGmailHeaders);
  const approve = useServerFn(approveGmailReview);
  const process = useServerFn(processGmailReviewMessage);
  const statusKey = ['gmail-status', userId];
  const reviewKey = ['gmail-reviews', userId];
  const status = useQuery({ queryKey: statusKey, queryFn: () => statusFn(), enabled: ready && !!userId, retry: false });
  const reviews = useQuery({ queryKey: reviewKey, queryFn: () => reviewsFn(), enabled: ready && !!userId, retry: false });
  const [connecting, setConnecting] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [selection, setSelection] = useState<{ batchId: string; ids: string[] } | null>(null);
  const [progress, setProgress] = useState('');
  const [nextPageToken, setNextPageToken] = useState<string | null>(null);
  const fail = (error: Error) => { toast.error(error.message); void queryClient.invalidateQueries({ queryKey: statusKey }); };
  const disconnectMutation = useMutation({ mutationFn: () => remove({ data: { confirm: true } }), onSuccess: () => { setConfirmRemove(false); setSelection(null); toast.success('Gmail bağlantısı kaldırıldı.'); void queryClient.invalidateQueries({ queryKey: statusKey }); void queryClient.invalidateQueries({ queryKey: reviewKey }); }, onError: fail });
  const previewMutation = useMutation({ mutationFn: (pageToken?: string) => preview({ data: { allowHeaders: true, ...(pageToken ? { pageToken } : {}) } }), onSuccess: (data) => { setNextPageToken(data.nextPageToken); setSelection({ batchId: data.batchId, ids: [] }); void queryClient.invalidateQueries({ queryKey: reviewKey }); if (!data.headers.length) toast('Gelen kutusunda e-posta bulunamadı.'); }, onError: fail });
  const reviewMutation = useMutation({ mutationFn: async ({ batchId, ids, resume }: { batchId: string; ids: string[]; resume?: boolean }) => {
    if (!resume) await approve({ data: { batchId, messageIds: ids, approve: true } });
    await queryClient.invalidateQueries({ queryKey: reviewKey });
    let failed = 0;
    for (const [index, messageId] of ids.entries()) {
      setProgress(`${index + 1} / ${ids.length} e-posta inceleniyor…`);
      try { await process({ data: { batchId, messageId } }); } catch { failed++; }
      await queryClient.invalidateQueries({ queryKey: reviewKey });
    }
    return failed;
  }, onSuccess: (failed) => { setProgress(''); toast(failed ? `${failed} e-posta tamamlanamadı. Ayrıntılar listede; otomatik tekrar yapılmadı.` : 'İnceleme tamamlandı. Hiçbir e-posta gönderilmedi.'); }, onError: (error: Error) => { setProgress(''); fail(error); } });
  const busy = connecting || previewMutation.isPending || reviewMutation.isPending || disconnectMutation.isPending;
  const connect = async () => {
    const popup = window.open('', 'isura-gmail-oauth', 'width=600,height=720');
    if (!popup) { toast.error('Gmail bağlantısı için açılır pencerelere izin ver.'); return; }
    const listener = listenForCompletion(popup);
    setConnecting(true);
    try {
      const result = await start();
      popup.location.href = result.authorizationUrl;
      const outcome = await listener.promise;
      if (outcome.attemptId !== result.attemptId) throw new Error('Bağlantı sonucu bu denemeye ait değil.');
      await complete({ data: outcome });
      toast.success('Gmail bağlantısı kaydedildi. E-postaların henüz okunmadı.');
      setSelection(null);
      await queryClient.invalidateQueries({ queryKey: statusKey });
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Gmail bağlanamadı.'); }
    finally { listener.cleanup(); popup.close(); setConnecting(false); }
  };
  return <section aria-labelledby="gmail-title" className="rounded-2xl border border-border bg-surface p-5">
    <div className="flex items-center gap-2"><Mail className="h-5 w-5 shrink-0" /><h2 id="gmail-title" className="font-display text-lg">Gmail ile çalışma</h2></div>
    <p className="mt-2 text-sm text-muted-foreground">Her inceleme önce senin onayını bekler. Bu ekrandan e-posta gönderilmez, arşivlenmez veya okundu olarak işaretlenmez.</p>
    <p className="mt-2 flex items-start gap-2 text-xs text-muted-foreground"><ShieldCheck className="h-4 w-4 shrink-0" />Yalnızca okuma erişimi istenir. Yanıtlar ISURA’da taslak olarak saklanır; Gmail taslağı oluşturulmaz.</p>
    {!ready ? <p role="status" className="mt-4 text-sm">Oturum kontrol ediliyor…</p> : !userId ? <div className="mt-4"><p className="mb-3 text-sm">Kendi Gmail hesabını bağlamak için önce ISURA’ya giriş yap.</p><Button asChild><Link to="/login">ISURA’ya giriş yap</Link></Button></div> : <>
      {status.isPending ? <p role="status" className="mt-4 text-sm">Gmail bağlantısı kontrol ediliyor…</p> : status.isError ? <div role="alert" className="mt-4 text-sm"><p>Gmail bağlantısı kontrol edilemedi.</p><Button variant="outline" className="mt-2" onClick={() => void status.refetch()}>Bağlantıyı tekrar kontrol et</Button></div> : <>
        <p className="mt-4 break-all text-sm font-medium">{status.data?.connected ? `Bağlı: ${status.data.email}` : status.data?.reconnectRequired ? 'Gmail erişimini yenilemen gerekiyor.' : 'Gmail henüz bağlı değil.'}</p>
        {!status.data?.connected ? <Button disabled={busy} className="mt-3" onClick={() => void connect()}>{connecting && <LoaderCircle className="animate-spin" />}{connecting ? 'Google onayı bekleniyor…' : status.data?.reconnectRequired ? 'Gmail’i yeniden bağla' : 'Gmail’i bağla'}</Button> : <>
          <div className="mt-4 border-t border-border pt-4"><h3 className="text-sm font-medium">1. İncelenecek listeyi getir</h3><p className="mt-1 text-xs text-muted-foreground">Bu düğmeye basman, gelen kutundaki en son 10 e-postanın yalnızca gönderen, konu ve tarihini okumaya izin verir. Mesaj metinleri ve ekler okunmaz.</p><Button disabled={busy} variant="outline" className="mt-3 h-auto whitespace-normal text-left" onClick={() => previewMutation.mutate(undefined)}>{previewMutation.isPending ? 'Liste getiriliyor…' : 'Gönderen ve konu listesini getir'}</Button>{nextPageToken && <Button variant="ghost" disabled={busy} className="mt-2 h-auto whitespace-normal text-left" onClick={() => previewMutation.mutate(nextPageToken)}>Sonraki 10 e-postayı listele</Button>}</div>
          <details className="mt-4 text-xs"><summary className="cursor-pointer text-muted-foreground">Gmail bağlantısını kaldır</summary><label className="mt-3 flex items-center gap-2"><Checkbox checked={confirmRemove} disabled={busy} onCheckedChange={v => setConfirmRemove(v === true)} />Bağlantıyı kaldırmayı onaylıyorum</label><Button variant="outline" size="sm" disabled={!confirmRemove || busy} className="mt-3" onClick={() => disconnectMutation.mutate()}>Bağlantıyı kaldır</Button></details>
        </>}
      </>}
      {progress && <p role="status" className="mt-4 text-sm">{progress}</p>}
      {reviews.isError && <div role="alert" className="mt-4 text-sm">Kayıtlı incelemeler yüklenemedi. <button className="underline" onClick={() => void reviews.refetch()}>İncelemeleri tekrar getir</button></div>}
      <div className="mt-5 space-y-5">{(reviews.data ?? []).map(batch => {
        const approved = !!batch.approvedAt;
        const ids = selection?.batchId === batch.batchId ? selection.ids : [];
        const expired = Date.parse(batch.expiresAt) <= Date.now();
        const pendingIds = batch.selectedIds.filter(id => !batch.results.some(r => r.message_id === id && r.status !== 'pending'));
        return <section key={batch.batchId} aria-label={approved ? 'Onaylı Gmail incelemesi' : 'Onay bekleyen Gmail listesi'} className="border-t border-border pt-4">
          <h3 className="text-sm font-medium">{approved ? 'Onayladığın inceleme' : '2. Listeyi incele ve seç'}</h3>
          {!approved && <p className="mt-1 text-xs text-muted-foreground">Yalnızca seçtiğin e-postaların metni okunacak, analiz edilecek ve uygun olanlara yanıt önerisi hazırlanacak. Gönderim izni verilmez. İnceleme izni bir saat içinde kullanılmalıdır. Seçilen metinler yanıt önerisi için ISURA’nın yapay zekâ hizmetine iletilir; ekler dahil değildir.</p>}
          {expired && <p className="mt-2 text-xs text-muted-foreground">Bu incelemenin izni sona erdi. Yeni liste getir.</p>}
          {!batch.headers.length && <p className="mt-3 text-sm">Gelen kutusunda e-posta bulunamadı.</p>}
          <div className="mt-3 space-y-3">{batch.headers.filter(h => !approved || batch.selectedIds.includes(h.id)).map(header => {
            const result = batch.results.find(r => r.message_id === header.id);
            return <article key={header.id} className="rounded-xl bg-surface-muted p-4">
              <div className="flex items-start gap-3">{!approved && <Checkbox aria-label={`${header.subject} e-postasını seç`} disabled={busy || expired || !status.data?.connected} checked={ids.includes(header.id)} onCheckedChange={value => setSelection({ batchId: batch.batchId, ids: value === true ? [...ids, header.id] : ids.filter(id => id !== header.id) })} className="mt-1" />}<div className="min-w-0 flex-1"><h4 className="break-words text-sm font-medium">{header.subject}</h4><p className="mt-1 break-all text-xs text-muted-foreground">{header.from}</p><p className="mt-1 text-xs text-muted-foreground">{header.date}</p></div></div>
              {result?.status === 'completed' && <div className="mt-4 space-y-3 text-sm"><p className="font-medium">{result.priority === 'urgent' ? 'Acil yanıt önerisi' : result.priority === 'no_reply' ? 'Yanıt gerekmiyor gibi görünüyor' : 'Yanıt önerisi'}</p><p>{result.summary}</p>{result.reply_draft && <div><h5 className="mb-2 text-xs font-medium text-muted-foreground">Taslak · Gönderilmedi</h5><p className="whitespace-pre-wrap rounded-lg border border-border bg-surface p-3">{result.reply_draft}</p></div>}<details><summary className="cursor-pointer text-xs text-muted-foreground">Neye dayanıyor?</summary><blockquote className="mt-2 border-l-2 border-border pl-3 text-xs">{result.source_excerpt}</blockquote></details></div>}
              {result?.status === 'processing' && <p className="mt-3 text-xs text-muted-foreground">Çalışma başlatıldı. Sayfayı yenilediysen sonucu kontrol et; aynı e-posta otomatik tekrar işlenmez.</p>}
              {result?.status === 'failed' && <p role="alert" className="mt-3 text-xs">{result.error_message}</p>}
            </article>;
          })}</div>
          {!approved && batch.headers.length > 0 && <Button disabled={busy || expired || !ids.length || !status.data?.connected} className="mt-3 h-auto whitespace-normal text-left" onClick={() => reviewMutation.mutate({ batchId: batch.batchId, ids })}>{ids.length} e-postayı okumayı ve taslak hazırlamayı onaylıyorum</Button>}
          {approved && pendingIds.length > 0 && <Button variant="outline" disabled={busy || expired || !status.data?.connected} className="mt-3" onClick={() => reviewMutation.mutate({ batchId: batch.batchId, ids: pendingIds, resume: true })}>Onaylı incelemeye devam et</Button>}
        </section>;
      })}</div>
    </>}
  </section>;
}
