# Oyun Tezgâhı

Kod yazmadan 2B oyun yapılan, tarayıcıda çalışan bir sürükle bırak oyun motoru ve editörü. Parçayı sahneye bırakırsın, üstüne bir davranış bırakırsın, **Oyna**’ya basarsın. Bitince oyunu tek bir HTML dosyası olarak indirirsin.

![Sahne düzenleyicisi: solda parçalar, ortada Kapadokya sahnesi, sağda seçili kedinin davranışları](docs/sahne.webp)

## Açmak

Kurulum yok, derleme yok, bağımlılık yok.

- **En kolayı:** `index.html` dosyasına çift tıkla.
- **Yerel sunucuyla:** `python3 -m http.server 8080`, sonra <http://localhost:8080>.
- **İnternette:** klasörü olduğu gibi herhangi bir statik sunucuya koy (GitHub Pages, Netlify…).

2024 ve sonrasının tarayıcıları yeter; telefonda ve tablette parmakla da kullanılır. Denemeler Chromium’da yapıldı. Firefox ve Safari’de henüz denenmedi, ama kullanılan özelliklerin hepsi onların güncel sürümlerinde var.

## İlk oyun, beş adım

1. **Parçalar**’dan bir zemin alıp sahnenin altına bırak: ilk zemin boydan boya döşenir. Üstüne bir kahraman koy. Sürüklemek yerine tıklamak ya da dokunmak da olur; parça kendine boş bir yer bulur.
2. Birkaç altın ve bir balçık ekle. Altın toplanır, balçık devriye gezer ve zarar verir: hazır gelirler.
3. **Davranışlar**’dan “Kovala”yı bir düşmanın üstüne bırak.
4. **Kurallar**’a geç, blokları diz: *Puan ≥ 10 olunca → oyunu kazan*.
5. **Oyna**. Beğendiysen **Oyunu indir**.

Boş sayfadan başlamak istemezsen altı örnek var; hepsi açılıp içi değiştirilebilir: Kapadokya Koşusu (koş ve zıpla), Yıldız Avcısı (uzay savaşı), Tuğla Kır (raket ve top), Hayaletli Köşk (tepeden labirent), Balon Turu (tek tuşla uçuş), Sapan Ustası (fizik bulmacası).

## Neler var

| | |
|---|---|
| **Parçalar** | 88 çizim ve arayüz parçası, 110 emoji, kendi resimlerin. Hepsi boyutlanır, renk değiştirir, döner. |
| **Davranışlar** | 36 hazır yetenek: koş ve zıpla, dört yöne yürü, kovala, devriye gez, ateş et, üret, ışınla, kilitle… |
| **Kurallar** | 90 blok: olaylar, hareket, görünüm, ses, koşullar, döngüler, değişkenler. Cümle gibi okunur. |
| **Sahneler** | 13 arka plan, yerçekimi ayarı, sahneden büyük dünyalar, izleyen kamera, sahneler arası geçiş. |
| **Ses** | 18 efekt ve 6 müzik kodla üretilir; kendi ses dosyanı da ekleyebilirsin. |
| **Fizik** | Devrilen sandıklar, seken toplar, eğik ve hareketli platformlar, su, merdiven. |
| **Oyun** | Klavye, fare, dokunmatik düğmeler ve oyun kolu. Can, puan, oyun kapanınca unutulmayan rekor, kazanma ve kaybetme ekranı. |

![Kural düzenleyicisi: hazine sandığının blokları](docs/kurallar.webp)

**Nesne ve kopya.** Sahneye koyduğun her şey bir nesnenin kopyasıdır. Aynı nesnenin kopyaları davranışları, kuralları ve fiziği paylaşır: bir altını değiştirince otuz altın değişir. Yer, boy, renk ve yazı kopyaya özeldir. Tek bir kopya farklı davransın istersen sağ tık → **Ayrı nesne yap**.

## Kayıt ve paylaşma

- Her değişiklik kendiliğinden **tarayıcına** kaydedilir. Tarayıcı verilerini silersen kayıtlar da gider; önemli oyunlar için menüden **Projeyi dosyaya kaydet**.
- **Oyunu indir**, motoru, resimleri, sesleri ve yazı tiplerini içinde taşıyan tek bir HTML dosyası verir (yaklaşık 330 KB, artı eklediğin resim ve sesler). İnternetsiz açılır; birine gönderebilir ya da itch.io gibi bir siteye yükleyebilirsin.
- İndirilen oyun da **Dosyadan aç** ile yeniden düzenlenebilir: projenin kendisi içindedir. Yani oyunu verdiğin kişi içini de görebilir.

## Sınırları

Neye uygun olmadığını baştan bil:

- Yalnızca 2B. Çok oyunculu mod, çevrimiçi skor tablosu ve hesap sistemi yok; sunucu gerektirir.
- Eklediğin resim tek karedir. Kare kare canlandırma yalnızca yerleşik çizimlerde var; kendi resmin “Canlan” davranışıyla süzülür, sallanır ya da nabız gibi atar.
- Uygulama mağazası paketi üretmez, çıktı bir web sayfasıdır.
- Birkaç yüz hareketli nesneye kadar rahattır. Binlerce kopyalık sahne açılır ve düzenlenir, ama eski telefonlarda kare hızı düşer.
- Kod yazma penceresi yoktur. Blokların yetmediği yerde motora yeni blok eklenir (aşağıda).

## Kısayollar

`Ctrl Enter` oyna, durdur · `Ctrl Z / Y` geri al, yinele · `Ctrl D` çoğalt · `Alt` + sürükle kopyasını sürükle · ok tuşları kaydır · `Del` sil · `F` sığdır · tekerlek sahneyi kaydırır, `Ctrl` ile yaklaştırır. Tamamı uygulamada `?` tuşunda.

---

## Geliştirenler için

```
index.html            sayfa; betikleri sırayla yükler
css/editor.css        editörün görünümü (açık ve koyu)
js/core.js            modül kaydı ve ortak yardımcılar
js/engine/            motor: hem editörde hem indirilen oyunda bulunur
js/editor/            yalnızca editör
tests/                testler
fonts/                gömülü yazı tiplerinin lisansları
```

Dosyalar sıradan `<script>` ile yüklenir ki sayfa `file://` üzerinden de çalışsın. `OM.engine(ad, fabrika)` ile kaydedilen modüller indirilen oyunun içine, fabrikanın kaynak metni (`toString()`) olarak gömülür. Bu yüzden **bir motor fabrikası yalnızca kendi içindekileri ve `OM`’u kullanabilir**; dosyanın dışındaki bir değişkene uzanırsa editörde çalışır, indirilen oyunda çalışmaz. Proje biçimi `js/editor/project.js` dosyasının başında yazılıdır.

### Yeni davranış

`js/engine/behaviors.js` içinde tek bir çağrıdır; ayar paneli, arama ve kayıt kendiliğinden gelir:

```js
add('spin', 'hareket', 'Dön', 'spin', 'Kendi çevresinde durmadan döner.', [
  ['speed', 'Dönüş', 'num', 180, { min: -1440, max: 1440, step: 10, unit: '°/sn' }],
], { update(self, p, s, dt) { self.angle += p.speed * dt; } });
```

### Yeni blok

`js/engine/blocks.js`. Cümledeki `{t}` ve `{s}` yuvaya dönüşür:

```js
add('say', 'gorunum', 'do', 'söyle: {t} {s} saniye', { t: ['str', 'Merhaba!'], s: ['num', 2] },
  (c, a) => c.self.say(a.t, a.s));
```

İşlevi `function*` olarak yazarsan blok, oyunu durdurmadan bekleyebilir. Yeni çizimler `js/engine/sprites-*.js` dosyalarına, raftaki yerleri `js/editor/library.js` dosyasına eklenir.

### Testler

```
npm test        motor, bloklar, örnek oyunlar, belge ve dışa aktarma (Node 20+, tarayıcısız)
npm run e2e     gerçek tarayıcıda fare ve dokunuşla (Playwright ister, bağımlılık değildir)
```

`npm test` altı örnek oyunu botlara oynatır: bitişi olan dördü gerçekten kazanılabiliyor mu, sonu olmayan ikisinde (Yıldız Avcısı, Balon Turu) puan toplanabiliyor mu diye bakar. `npm run e2e` altısını da indirip ayrı ayrı açar ve editörü binlerce rastgele işlemle zorlar.

## Lisans

Kod ve yerleşik çizimler, sesler, müzikler: MIT. Gömülü yazı tipleri Rubik ve Pixelify Sans: SIL OFL 1.1 (`fonts/`).
