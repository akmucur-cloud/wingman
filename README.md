<p align="center"><img src="docs/banner.png" alt="Wingman: your work keeps going when Claude Code hits its limit" width="100%"></p>

<p align="center"><b>English</b> · <a href="docs/README.ru.md">Русский</a> · <a href="docs/README.tr.md">Türkçe</a> · <a href="docs/README.zh.md">中文</a></p>

Claude Code stops when you reach your usage limit. Wingman notices, hands your last request to the next available free model, and gives the work back to Claude when the limit resets.

<p align="center"><img src="docs/window-en.png" alt="Wingman window with the status, the model list and recent handoffs" width="820"></p>

## How it works

| 1. The limit is reached | 2. Another model takes over | 3. You decide |
|---|---|---|
| Wingman's hook catches the limit error from Claude Code. | The next ready model works on a **copy** of your project. If it fails or runs out, the one after it tries. | When the limit resets, Claude picks the work up again, checks it and finishes it in the copy. Then it asks you before changing your original files. |

## Why you might like it

- **Automatic both ways.** Work goes to another model at the limit and back to Claude after the reset.
- **Works on a copy.** The other models edit a copy of your project and cannot run commands. Claude is told to ask you before it changes the originals.
- **19 models ready to configure.** Add your own with one line.
- **A real window.** See the status, pick folders, add and test API keys.
- **A `/wingman` skill.** Hand over a task before the limit, check on it, and have Claude review the result: `/wingman write tests for utils.js`.
- **Four languages.** English, Русский, Türkçe, 中文.

## Install

You need Windows and [Claude Code](https://code.claude.com). Nothing else to install first.

1. Download **`Wingman-Setup.exe`** from [**Releases**](https://github.com/akmucur-cloud/wingman/releases/latest) and open it.
2. Click **Install**. A short setup asks for your language, your project folder and one free key.
3. Restart Claude Code.

When the window says **ACTIVE**, you are ready. The installer is not signed, so Windows may show a warning.

**[See the step-by-step guide with pictures](docs/guide.en.md)**

<details>
<summary><b>Installing from the zip instead</b></summary>
<br>

Install [Node.js 20 or later](https://nodejs.org), extract all of `wingman.zip` and double-click `install.cmd`. To remove it, run `uninstall.cmd`.
</details>

## Models

| What you need | Models |
|---|---|
| [OpenCode](https://opencode.ai) installed | DeepSeek, Muse Ember, Flint, HY4, MiMo, Nemotron, Iceman |
| [Antigravity CLI](https://antigravity.google) and a Google account | Antigravity |
| A free API key | [Gemini](https://aistudio.google.com/app/apikey), [Groq](https://console.groq.com/keys), [NVIDIA](https://build.nvidia.com/settings/api-keys), [OpenRouter](https://openrouter.ai/settings/keys), [Z.ai](https://z.ai/manage-apikey/apikey-list), [Cohere](https://dashboard.cohere.com/api-keys), [SambaNova](https://cloud.sambanova.ai/apis), [Cloudflare](https://dash.cloudflare.com/profile/api-tokens) |
| [Ollama](https://ollama.com) on your computer | Local models, off by default |

Free plans change and have their own limits. To avoid charges, do not add a payment method to these accounts.

<details>
<summary><b>Adding an API key</b></summary>
<br>

Click **API keys...**, follow **Get key**, paste the key and press **Save and test**.

<p align="center"><img src="docs/keys-en.png" alt="API keys window" width="640"></p>
</details>

<details>
<summary><b>Adding your own model</b></summary>
<br>

Add a line to `providers` in `%USERPROFILE%\.wingman\app\providers.json`. The order of the list is the order of use.

```json
{ "name": "my-model", "type": "openai-compatible", "baseUrl": "https://example.com/v1", "model": "model-name", "apiKeyEnv": "MY_MODEL_API_KEY" }
```

Types: `opencode`, `agy`, `ollama`, `openai-compatible`.
</details>

## Privacy

> [!IMPORTANT]
> In the folders you choose, Wingman sends the end of your conversation and the project files a model reads to outside providers **without asking each time**. Free providers may use them for training. Do not choose folders with confidential work.

- Nothing is sent until you choose a folder.
- Files that look like secrets, such as `.env` and key files, are left out. The filter cannot catch everything.
- API keys are stored unencrypted in your Windows user environment variables.
- Wingman has no server of its own and collects no usage data.

## Good to know

- Wingman is an early version. Check every result before you use it.
- Models cannot run your code, so their changes are untested.
- While the limit lasts, the work continues in the background. Claude then continues in the same chat.
- For the automatic return, keep the session open and leave **Auto-continue when limits reset** on in the Claude app. Otherwise Claude takes over with your next message.
- It works with Claude Code, not with the regular Claude chat.

## License

Released under the [MIT License](LICENSE).

---

<p align="center">
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/akmucurdev-dark.svg"><img src="docs/akmucurdev-light.svg" alt="akmucurdev" width="220"></picture>
</p>

<p align="center"><sub>Wingman is an independent project. It is not affiliated with or endorsed by Anthropic or the model providers.</sub></p>
