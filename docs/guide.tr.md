<p align="center"><a href="guide.en.md">English</a> · <a href="guide.ru.md">Русский</a> · <b>Türkçe</b> · <a href="guide.zh.md">中文</a></p>

# Adım adım Wingman kurulumu

Teknik bilgi gerekmez. Yaklaşık beş dakika sürer.

## Başlamadan önce

- [Claude Code](https://code.claude.com) kurulu bir Windows bilgisayar.
- Ücretsiz Gemini anahtarı için bir Google hesabı.
- Node.js kurman gerekmez, kurulum dosyasının içinde gelir.

## 1. Kurulum dosyasını indir ve aç

Bu GitHub sayfasının [**Releases**](https://github.com/akmucur-cloud/wingman/releases/latest) bölümünden `Wingman-Setup.exe` dosyasını indir ve çift tıkla.

> [!NOTE]
> Kurulum dosyası ücretli bir sertifikayla imzalı olmadığı için Windows **"Windows kişisel bilgisayarınızı korudu"** uyarısını gösterebilir. Dosyayı bu sayfadan indirdiysen **Ek bilgi**, sonra **Yine de çalıştır** düğmesine bas. Dosya başka bir yerden geldiyse sil.

## 2. Kur düğmesine bas

Kurulum bitince Wingman penceresi kendiliğinden açılır.

<p align="center"><img src="guide/tr-1.png" alt="Kurulum penceresi" width="480"></p>

## 3. Dilini seç

Dili işaretle ve **İleri** düğmesine bas.

<p align="center"><img src="guide/tr-2.png" alt="Dil adımı" width="620"></p>

## 4. Proje klasörünü seç

**Klasör seç...** düğmesine bas ve Claude Code ile çalıştığın klasörü seç. Wingman yalnızca orada çalışır. Önce gizlilik notunu oku: gizli iş içeren bir klasör seçme.

<p align="center"><img src="guide/tr-3.png" alt="Klasör adımı" width="620"></p>

## 5. Ücretsiz anahtarını ekle

**Anahtar sayfasını aç** düğmesine bas ve Google hesabınla giriş yap. O sayfada bir API anahtarı oluşturup kopyala. Kutuya yapıştır ve **Kaydet ve test et** düğmesine bas. Yeşil **çalışıyor** yazısını görünce **İleri** düğmesine bas. Anahtar şifre gibidir, kimseyle paylaşma.

<p align="center"><img src="guide/tr-4.png" alt="Anahtar adımı" width="620"></p>

## 6. Bitir

Yeşil **AKTİF** yazısı hazır olduğunu gösterir. **Bitir** düğmesine bas, sonra Claude Code'u tamamen kapatıp yeniden aç.

<p align="center"><img src="guide/tr-5.png" alt="Son adım" width="620"></p>

## Limit dolunca ne olur

1. Wingman son isteğini başka bir modele verir. Senin bir şey yapman gerekmez.
2. Claude uygulamasındaki limit mesajında **Auto-continue when limits reset** kutusunu işaretli bırak ve uygulamayı kapatma.
3. Limit yenilenince Claude işi geri alır, kontrol eder ve asıl dosyalarını değiştirmeden önce sana sorar.

## Durumu görmek

Masaüstündeki **Wingman** simgesini aç. En üstteki yazı aktif olup olmadığını, **Son devirler** bölümü diğer modellerin ne yaptığını gösterir.

<p align="center"><img src="window-tr.png" alt="Wingman penceresi" width="820"></p>

## Bir sorun olursa

| Gördüğün | Yapman gereken |
|---|---|
| Anahtar geçersiz | Anahtarın tamamını yeniden kopyalayıp yapıştır. |
| Hazır model yok | **API anahtarları...** düğmesine basıp anahtar ekle. |
| Klasör seçilmedi | **Klasörler...** düğmesine basıp proje klasörünü ekle. |
| Claude Code bulunamadı | Claude Code'u kur, bir kez aç, sonra Wingman'ı yeniden aç. |
| Limit dolunca hiçbir şey olmuyor | Claude Code'u tamamen kapatıp yeniden aç. Projenin, seçtiğin klasörün içinde olduğunu kontrol et. |

## Wingman'ı kaldırmak

Windows'ta **Ayarlar > Uygulamalar > Yüklü uygulamalar** bölümünü aç, **Wingman**'ı bul ve **Kaldır** düğmesine bas. API anahtarların ve eski işlerin silinmez. Anahtarları silmek için, kaldırmadan önce Wingman penceresindeki **API anahtarları...** bölümünü kullan.
