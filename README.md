# claude-duet

Tek sayfalık, ayrıntılı bir yapılacaklar uygulaması. Yalnızca HTML, CSS ve JavaScript kullanır; kurulum, derleme ya da sunucu gerekmez. Görevler tarayıcıda saklanır.

## Nasıl açılır

1. Depoyu indirin ya da klonlayın:

   ```
   git clone https://github.com/Rakincik/claude-duet.git
   ```

2. Klasördeki `index.html` dosyasına çift tıklayın. Uygulama varsayılan tarayıcınızda açılır.

`index.html` dosyasını tarayıcı penceresine sürükleyip bırakarak da açabilirsiniz. İlk açılışta **Örnek görevlerle başla** düğmesi, uygulamayı hazır verilerle denemenizi sağlar.

## Özellikler

**Görevler**
- Hızlı ekleme satırı yazdıklarınızı anında çözümler: `Sunumu bitir yarın !1 #iş @İş`
  - `#etiket` etiket ekler
  - `!1`, `!2`, `!3` (ya da `!yüksek`, `!orta`, `!düşük`) öncelik verir
  - `bugün`, `yarın`, `haftaya` ya da gün adı (`cuma` gibi) son tarih koyar
  - `@liste` görevi o listeye ekler
- Her görevin ayrıntı panelinde başlık, öncelik, liste, son tarih, etiketler, alt görevler ve notlar düzenlenir.
- Tamamlanan görevler animasyonla listenin altındaki **Tamamlanan** bölümüne iner.
- Silinen bir görev, bildirimdeki **Geri al** ile ya da `Ctrl + Z` ile geri getirilir.

**Düzen**
- Akıllı görünümler: **Tümü**, **Bugün** (gecikenler dahil), **Yaklaşan** (7 gün, güne göre gruplu), **Önemli**, **Tamamlanan**.
- Renkli listeler: yeni liste ekleyin, adını çift tıklayarak değiştirin, silerken görevler Gelen kutusu'na taşınır.
- Etiketler kenar çubuğunda görünür; birine tıklayınca o etiketin görevleri listelenir.
- Sürükle bırak: görevleri sürükleyerek sıralayın ya da kenar çubuğundaki bir listeye, **Bugün**'e veya **Önemli**'ye bırakarak taşıyın.
- Arama başlık, not, etiket ve alt görevlerde arar. Sıralama (kendi sıranız, son tarih, öncelik, en yeni, alfabetik) ve öncelik süzgeci vardır.

**Görünüm**
- Bugünün ilerlemesini gösteren halka ve özet kartları (açık, bugün, gecikmiş, bu hafta biten).
- Açık, koyu ve sistem teması.
- Telefon ve tablet için uyumlu yerleşim.
- Hareket azaltma ayarı açıksa animasyonlar kapanır.

**Veri**
- Görevler tarayıcının `localStorage` alanında saklanır; sayfa yenilense ya da tarayıcı kapansa da kalır.
- Kenar çubuğunun altındaki düğmelerle tüm veriyi JSON olarak dışa aktarabilir, sonra geri yükleyebilirsiniz.
- Aynı tarayıcıda açık başka bir sekmede yapılan değişiklikler de görünür.
- Veriler yalnızca o tarayıcıda durur. Başka bir tarayıcıya ya da cihaza taşımak için dışa ve içe aktarmayı kullanın.

## Klavye kısayolları

| Tuş | İş |
| --- | --- |
| `N` | Yeni görev |
| `/` ya da `Ctrl + K` | Ara |
| `J` / `K` ya da `↓` / `↑` | Görevler arasında gez |
| `X` ya da `Boşluk` | Seçili görevi tamamla |
| `Enter` ya da `E` | Ayrıntıları aç |
| `1` `2` `3` `0` | Öncelik ver ya da kaldır |
| `T` | Bugüne al |
| `Delete` | Seçili görevi sil |
| `Ctrl + Z` | Silmeyi geri al |
| `G` sonra `B` / `T` / `Y` / `O` | Bugün, Tümü, Yaklaşan, Önemli |
| `?` | Kısayol listesi |
| `Esc` | Paneli ya da pencereyi kapat |

## Dosyalar

- `index.html`: sayfanın yapısı ve simgeler
- `css/styles.css`: görünüm, temalar ve animasyonlar
- `js/dates.js`: tarih hesapları ve Türkçe tarih yazımı
- `js/parse.js`: hızlı ekleme satırının çözümlenmesi
- `js/store.js`: veri modeli, saklama ve örnek görevler
- `js/app.js`: arayüz, ayrıntı paneli, sürükle bırak ve kısayollar

İlk sürümde eklenen görevler, uygulama ilk açıldığında otomatik olarak Gelen kutusu'na taşınır.
