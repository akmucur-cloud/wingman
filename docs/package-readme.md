<img src="logo.svg" width="96" alt="Wingman">

# Wingman

When Claude Code hits its usage limit, Wingman hands your latest request to the next available free model. That model works on a copy of your project. When the limit resets, Claude takes the work back in the same session and asks before changing your original files. Keep the session open and leave automatic continue on. A desktop window shows the status and manages folders and API keys.

Windows only. Requires [Node.js 20+](https://nodejs.org) and Claude Code. Optional: [OpenCode](https://opencode.ai), [Antigravity CLI](https://antigravity.google), [Ollama](https://ollama.com) or free API keys. At least one is needed.

**Privacy:** in the folders you choose, the end of your conversation and project files are sent to external providers without asking. Nothing is sent until you choose a folder.

## English
1. Extract the whole zip and double-click `install.cmd`.
2. Follow the three setup steps: language, project folder, free key.
3. Restart Claude Code.

Open it later from the **Wingman** desktop shortcut. To remove it, run `uninstall.cmd`.

In Claude Code, type `/wingman` to hand over a task yourself, check on it or apply its result.

## Русский
1. Распакуйте весь архив и дважды щёлкните `install.cmd`.
2. Пройдите три шага настройки: язык, папка проекта, бесплатный ключ.
3. Перезапустите Claude Code.

Конфиденциальность: в выбранных папках конец беседы и файлы проекта отправляются внешним провайдерам без запроса. Удаление: `uninstall.cmd`.

## Türkçe
1. Zip'in tamamını çıkar ve `install.cmd` dosyasına çift tıkla.
2. Üç kurulum adımını izle: dil, proje klasörü, ücretsiz anahtar.
3. Claude Code'u yeniden başlat.

Gizlilik: Seçtiğin klasörlerde konuşmanın son kısmı ve proje dosyaları sormadan dış sağlayıcılara gönderilir. Kaldırmak için: `uninstall.cmd`.

## 中文
1. 解压整个 zip 文件，双击 `install.cmd`。
2. 按照三个设置步骤操作：语言、项目文件夹、免费密钥。
3. 重启 Claude Code。

隐私：在所选文件夹中，对话末尾和项目文件会直接发送给外部提供商，不再询问。卸载：运行 `uninstall.cmd`。

## Models
The order in `%USERPROFILE%\.wingman\app\providers.json` is the order of use. Updating keeps this file.
