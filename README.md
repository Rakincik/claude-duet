# claude-duet

Tek sayfalık, sade bir yapılacaklar listesi uygulaması. Yalnızca HTML, CSS ve JavaScript kullanır; kurulum ya da sunucu gerekmez.

## Nasıl açılır

1. Depoyu indirin ya da klonlayın:

   ```
   git clone https://github.com/Rakincik/claude-duet.git
   ```

2. Klasördeki `index.html` dosyasına çift tıklayın. Uygulama varsayılan tarayıcınızda açılır.

İsterseniz `index.html` dosyasını tarayıcı penceresine sürükleyip bırakarak da açabilirsiniz.

## Neler yapabilirsiniz

- Görev ekleyin: kutuya yazıp **Ekle**'ye basın ya da Enter'a basın.
- Bir görevin yanındaki yuvarlak kutuya tıklayarak onu tamamlandı olarak işaretleyin.
- Görevin üzerine gelince çıkan **×** ile silin.
- **Tümü**, **Yapılacak** ve **Tamamlanan** düğmeleriyle listeyi süzün.
- **Tamamlananları temizle** ile biten görevleri tek seferde kaldırın.

## Görevler nerede saklanır

Görevler tarayıcınızın `localStorage` alanında saklanır. Sayfayı yenileseniz ya da tarayıcıyı kapatıp açsanız da yerinde kalırlar. Veriler yalnızca o tarayıcıda durur; başka bir tarayıcı ya da cihazda liste boş başlar.

## Dosyalar

- `index.html`: sayfanın yapısı
- `styles.css`: görünüm (açık ve koyu tema)
- `app.js`: görev ekleme, işaretleme, silme ve saklama
