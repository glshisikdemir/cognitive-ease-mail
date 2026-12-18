# ISURA özellik denetimi

## Sonuç
ISURA'nın mevcut hali çalışan bir örnek çalışma alanıdır; gerçek Gmail verileriyle uçtan uca çalışan bir ürün değildir. Örnek müşterileri korudum ve gerçek verilerle karışmamaları için açıkça işaretledim.

## Tarayıcıda doğrulananlar
- Ana sayfa, Pulse, Radar, Müşteriler, müşteri ayrıntısı, Taslaklar, Onay Kuyruğu, Ayarlar, giriş, başlangıç turu ve yedi bilgilendirme sayfası açılıyor.
- Müşteri arama ve sonuç bulunamadı görünümü çalışıyor.
- Taslak metni düzenlenebiliyor; değişiklikler ve onaylar Lovable Cloud'da kullanıcı hesabına kaydediliyor, yenilemeden sonra geri geliyor.
- Onay Kuyruğu aynı taslak kararlarını kullanıyor. Reddetme ve geri alma kalıcı; gezinmedeki sayı kayıtlı durumdan hesaplanıyor.
- Brifing tercihleri hesapta saklanıyor. Göndermeden önce onay şartı kapatılamıyor.
- Pulse'taki üç günlük erteleme hesapta saklanıyor, tam 72 saat sonra sona eriyor.
- Pulse, Radar ve müşteri ayrıntısındaki taslak bağlantıları gerçek Taslaklar ekranını açıyor; ilgili taslak seçiliyor.
- Kontroller geçici bir test hesabında yapıldı; kullanıcının hesabında yapılmadı. Masaüstü ve 457 piksel genişlikte taşma kontrol edildi.

## Bu turda giderilenler
- Derlemeyi engelleyen Guardian veri türü hatası.
- Onaylanmış gibi görünen fakat gerçekte e-posta göndermeyen yanıltıcı mesajlar. Artık yalnızca onayın kaydedildiği açıkça yazılıyor.
- Kayıt başarısız olmadan önce gösterilen başarı mesajları. Başarı yalnızca kayıt tamamlandıktan sonra bildiriliyor.
- Kayıt hatasında kaybolabilecek düzenleme: metin alanı başarılı kayda kadar açık kalıyor.
- Onay Kuyruğunun geçici ve Taslaklardan kopuk kararları.
- Hesaplar arasında ortak önbellek anahtarı: kullanıcı kimliğine göre ayrıldı.
- Yenilemede kaybolan ayar ve erteleme kayıtları.
- Başlangıç turunun gerçek Gmail bağlamış gibi ilerlemesi: artık örnek tur olduğu açık.
- İşlem yapmayan ekip atama düğmesi: hazır olmadığı açıkça belirtildi.
- Sayfa paylaşım başlıkları ve açıklamaları.

## Aktif olmayanlar ve gerekenler
| Özellik | Durum | Gerekli düzeltme / bağımlılık |
|---|---|---|
| Her kullanıcının kendi Gmail'i | Bağlantı tanımı yok; kodda Gmail okuma akışı yok | Google OAuth uygulaması App User Connectors üzerinden projeye bağlanmalı. Önceki kart tamamlanmadı; kurulum bu noktada durduruldu. |
| Gerçek e-postadan müşteri haritası ve canlı Pulse/Radar | Ekranlar örnek müşterilerle çalışıyor | Gmail bağlantısından sonra kullanıcı bazlı mesaj okuma, müşteri eşleştirme ve yenileme mekanizması. |
| Gerçek e-postadan AI analizi ve yeni taslak | Eski analiz işlevleri mevcut; güncel ekranlara bağlı değil | Gmail mesajlarına bağlanmış analiz ve doğrulanabilir kaynak alıntıları; her kullanıcıya ait gerçek taslak kayıtları. |
| Gmail'den gönderme | Yok; mevcut onay kayıtları gönderim değildir | Düzenlenmiş metin/alıcı için ikinci açık onay, sunucuda doğrulanan tek kullanımlık gönderim kararı ve tekrar göndermeyi engelleme. Otomatik gönderim eklenmeyecek. |
| Otomatik sabah brifingi | Tercihler kayıtlı; zamanlanmış gönderim yok | Gerçek Gmail verileri ve e-posta teslimatı hazır olduktan sonra saat/dil/zaman dilimi destekli teslimat. |
| Ekip, atama, gerçek müşteri eşleştirmesi, düzenlenebilir ton profili | Yok / salt okunur örnek | Ekip üyeliği ve yetkilendirme, müşteri kayıtları ve düzenleme ekranları. |
| Radar erteleme, yanlış alarm ve atama | Güncel Radar yalnızca filtre ve bağlantı içeriyor | Kullanıcıya ait uyarı durumları, erteleme/çözme kayıtları ve ekip bağlantısı. |
| Pilot kayıt onay e-postası | Kayıt işlevi mevcut; teslimat bu turda denenmedi | isura.tech çalışma alanında aktif, fakat bu projeye e-posta alan adı olarak seçilmemiş. Alan adı seçimi, resmi teslimat altyapısı, tekrar deneme ve durum takibi gerekli. |
| Google ve e-posta ile yeni giriş | Kod mevcut; geçici test oturumu giriş yöntemini doğrulamaz | Sağlayıcı ayarlarını ve gerçek doğrulama e-postası teslimatını ayrı test etmek gerekli. |
| Tam İngilizce/Türkçe deneyim | Başlangıç ve bilgilendirme sayfaları iki dilli; yeni ana ekranlar çoğunlukla İngilizce | Ana sayfa ve çalışma alanı metinlerini aynı dil seçimine bağlama. |
| Veri silme/dışa aktarma, otomatik 30 günlük silme | Bilgilendirme metinleri var; uygulanan iş akışı yok | Saklama politikasını uygulayan görevler, kullanıcıya ait silme/dışa aktarma ve doğrulama. |
| Güven ve hukuk iddiaları | Sayfalar açılıyor; bu uyumluluk doğrulaması değildir | 24 saat silme, uçtan uca şifreleme, sağlayıcı saklama/eğitim sözleşmeleri ve destek e-postaları gerçek belgelerle doğrulanmalı; metinler o kanıtlara göre güncellenmeli. |

## Bilinçli olarak geri eklenmeyenler
Sesli asistan, Objectives, Channels ve genel gelen kutusu ekranları 8 Temmuz tarihli son ürün yönünde kullanıcı tarafından tamamen kaldırılması istenen eski yüzeylerdir. Bunların yokluğu bir bozulma olarak değerlendirilmedi. ElevenLabs uç noktası ve eski kanal işlevlerinin kodda kalması, güncel uygulamada erişilebilir ve çalışan bir özellik oldukları anlamına gelmez.

## Güvenlik kontrolleri
Okunan otomatik sonuçlarda üç tarayıcı bulgu bildirmiyor, ancak güncel derin güvenlik denetimi sonucu yok. Güvenlik sekmesinde derin tarama yapılmadan uygulama güvenli veya uyumlu olarak nitelendirilemez.

## Düzeltme sırası
1. Tamamlandı: derleme, dürüst işlem sonuçları, yönlendirmeler ve mevcut karar/tercih/erteleme kalıcılığı.
2. Google uygulamasını projeye bağlama (kullanıcının Google kurulumu ve bağlantı kartı gerekli).
3. Gmail okuma, kullanıcıya ait mesaj/analiz/taslak kayıtları ve canlı müşteri ekranları.
4. Kullanıcının her gönderim için açık onayından sonra Gmail gönderimi; otomatik gönderim yok.
5. Projeye e-posta alan adı seçimi; pilot e-postaları ve zamanlanmış brifingler.
6. Ekip ve müşteri düzenleme, Radar durumları, tam çeviriler, veri hakları ve kanıtlanmış hukuk metinleri.
