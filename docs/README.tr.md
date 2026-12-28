<p align="center"><img src="banner.png" alt="Wingman" width="100%"></p>

<p align="center"><a href="../README.md">English</a> · <a href="README.ru.md">Русский</a> · <b>Türkçe</b> · <a href="README.zh.md">中文</a></p>

Claude Code kullanım limitine ulaşınca durur. Wingman bunu fark eder, son isteğini sıradaki ücretsiz modele devreder ve limit yenilenince işi Claude'a geri verir.

<p align="center"><img src="window-tr.png" alt="Durumu, modelleri ve son devirleri gösteren Wingman penceresi" width="820"></p>

## Nasıl çalışır

| 1. Limit dolar | 2. Başka bir model devralır | 3. Kararı sen verirsin |
|---|---|---|
| Wingman, Claude Code'un limit hatasını yakalar. | Sıradaki hazır model projenin **kopyasında** çalışır. Hata verir veya limiti dolarsa sonraki dener. | Limit yenilenince Claude işi geri alır, kontrol eder ve kopyada tamamlar. Asıl dosyalarını değiştirmeden önce sana sorar. |

## Neden Wingman

- **İki yönde otomatik.** Limit dolunca iş başka modele, yenilenince Claude'a geçer.
- **Kopyada çalışır.** Diğer modeller projenin kopyasını düzenler ve komut çalıştıramaz. Claude'a, asıl dosyaları değiştirmeden önce sana sorması söylenir.
- **Ayarlanmaya hazır 19 model.** Tek satırla kendininkini ekleyebilirsin.
- **Gerçek bir pencere.** Durumu gör, klasör seç, API anahtarı ekle ve test et.
- **`/wingman` skill'i.** Limiti beklemeden iş devret, durumuna bak, sonucu Claude'a kontrol ettir: `/wingman utils.js için test yaz`.
- **Dört dil.** English, Русский, Türkçe, 中文.

## Kurulum

Windows ve [Claude Code](https://code.claude.com) gerekir. Önceden başka bir şey kurman gerekmez.

1. [**Releases**](https://github.com/akmucur-cloud/wingman/releases/latest) bölümünden **`Wingman-Setup.exe`** dosyasını indir ve aç.
2. **Kur** düğmesine bas. Kısa bir sihirbaz dilini, proje klasörünü ve bir ücretsiz anahtarı sorar.
3. Claude Code'u yeniden başlat.

Pencerede **AKTİF** yazıyorsa hazırsın. Kurulum dosyası imzalı olmadığı için Windows uyarı gösterebilir.

**[Ekran görüntülü, adım adım kılavuz](guide.tr.md)**

<details>
<summary><b>Zip dosyasından kurmak</b></summary>
<br>

[Node.js 20 veya üstünü](https://nodejs.org) kur, `wingman.zip` dosyasının tamamını çıkar ve `install.cmd` dosyasına çift tıkla. Kaldırmak için `uninstall.cmd` dosyasını çalıştır.
</details>

## Modeller

| Gereken | Modeller |
|---|---|
| Kurulu [OpenCode](https://opencode.ai) | DeepSeek, Muse Ember, Flint, HY4, MiMo, Nemotron, Iceman |
| [Antigravity CLI](https://antigravity.google) ve Google hesabı | Antigravity |
| Ücretsiz API anahtarı | [Gemini](https://aistudio.google.com/app/apikey), [Groq](https://console.groq.com/keys), [NVIDIA](https://build.nvidia.com/settings/api-keys), [OpenRouter](https://openrouter.ai/settings/keys), [Z.ai](https://z.ai/manage-apikey/apikey-list), [Cohere](https://dashboard.cohere.com/api-keys), [SambaNova](https://cloud.sambanova.ai/apis), [Cloudflare](https://dash.cloudflare.com/profile/api-tokens) |
| Bilgisayarında [Ollama](https://ollama.com) | Yerel modeller, başlangıçta kapalı |

Ücretsiz planlar değişebilir ve kendi limitleri vardır. Ücret çıkmaması için bu hesaplara ödeme yöntemi ekleme.

<details>
<summary><b>API anahtarı eklemek</b></summary>
<br>

**API anahtarları...** düğmesine bas, **Anahtar al** bağlantısını izle, anahtarı yapıştır ve **Kaydet ve test et** düğmesine bas.

<p align="center"><img src="keys-tr.png" alt="API anahtarları penceresi" width="640"></p>
</details>

<details>
<summary><b>Kendi modelini eklemek</b></summary>
<br>

`%USERPROFILE%\.wingman\app\providers.json` dosyasındaki `providers` listesine bir satır ekle. Listenin sırası deneme sırasıdır.

```json
{ "name": "my-model", "type": "openai-compatible", "baseUrl": "https://example.com/v1", "model": "model-name", "apiKeyEnv": "MY_MODEL_API_KEY" }
```

Türler: `opencode`, `agy`, `ollama`, `openai-compatible`.
</details>

## Gizlilik

> [!IMPORTANT]
> Wingman, seçtiğin klasörlerde konuşmanın son kısmını ve modelin okuduğu proje dosyalarını **her seferinde sormadan** dış sağlayıcılara gönderir. Ücretsiz sağlayıcılar bunları eğitimde kullanabilir. Gizli iş içeren klasörleri seçme.

- Klasör seçene kadar hiçbir şey gönderilmez.
- `.env` ve anahtar dosyaları gibi gizli görünen dosyalar gönderilmez. Filtre her şeyi yakalayamaz.
- API anahtarları Windows kullanıcı ortam değişkenlerinde şifresiz saklanır.
- Wingman'ın kendi sunucusu yoktur ve kullanım verisi toplamaz.

## Bilmen gerekenler

- Wingman erken bir sürümdür. Her sonucu kullanmadan önce kontrol et.
- Modeller kodunu çalıştıramaz, bu yüzden değişiklikler test edilmemiştir.
- Limit süresince iş arka planda ilerler. Sonra Claude aynı sohbette devam eder.
- Otomatik dönüş için oturumu açık bırak ve Claude uygulamasında **Auto-continue when limits reset** kutusu işaretli olsun. Değilse Claude, sonraki mesajında devralır.
- Claude Code ile çalışır, normal Claude sohbetiyle çalışmaz.

## Lisans

[MIT lisansı](../LICENSE) ile yayınlanır.

---

<p align="center">
<picture><source media="(prefers-color-scheme: dark)" srcset="akmucurdev-dark.svg"><img src="akmucurdev-light.svg" alt="akmucurdev" width="220"></picture>
</p>

<p align="center"><sub>Wingman bağımsız bir projedir. Anthropic veya model sağlayıcılarıyla bağlantılı değildir ve onlar tarafından onaylanmamıştır.</sub></p>
