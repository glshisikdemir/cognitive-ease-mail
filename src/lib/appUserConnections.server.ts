import { encryptConnectionKey, decryptConnectionKey } from './connectionKeyCrypto.server';
export async function saveConnectionKeyForUser(userId: string, connectorId: string, connectionAPIKey: string) {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { error } = await supabaseAdmin.from('app_user_connections').upsert({ user_id: userId, connector_id: connectorId, connection_key_ciphertext: encryptConnectionKey(connectionAPIKey), updated_at: new Date().toISOString() }, { onConflict: 'user_id,connector_id' });
  if (error) throw new Error('Gmail bağlantısı kaydedilemedi.');
}
export async function getConnectionForUser(userId: string) {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data, error } = await supabaseAdmin.from('app_user_connections').select('connection_key_ciphertext, updated_at').eq('user_id', userId).eq('connector_id', 'google_mail').maybeSingle();
  if (error) throw new Error('Gmail bağlantısı yüklenemedi.');
  return data ? { connectionAPIKey: decryptConnectionKey(data.connection_key_ciphertext), version: data.updated_at } : null;
}
export async function getConnectionKeyForUser(userId: string, connectorId: string) {
  if (connectorId !== 'google_mail') throw new Error('Unknown connector');
  return (await getConnectionForUser(userId))?.connectionAPIKey ?? null;
}
export async function deleteConnectionForUser(userId: string) {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { error } = await supabaseAdmin.from('app_user_connections').delete().eq('user_id', userId).eq('connector_id', 'google_mail');
  if (error) throw new Error('Gmail bağlantısı kaldırılamadı.');
}
