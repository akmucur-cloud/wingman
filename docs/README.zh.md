<p align="center"><img src="banner.png" alt="Wingman" width="100%"></p>

<p align="center"><a href="../README.md">English</a> · <a href="README.ru.md">Русский</a> · <a href="README.tr.md">Türkçe</a> · <b>中文</b></p>

Claude Code 达到使用额度后会停止。Wingman 会检测到这一点，把您的最后一个请求交给下一个可用的免费模型，并在额度重置后把工作交还给 Claude。

<p align="center"><img src="window-zh.png" alt="Wingman 窗口：状态、模型列表和最近的移交" width="820"></p>

## 工作原理

| 1. 额度用完 | 2. 其他模型接手 | 3. 由您决定 |
|---|---|---|
| Wingman 捕获 Claude Code 的额度错误。 | 下一个可用模型在项目的**副本**中工作。如果出错或额度用完，则由再下一个模型尝试。 | 额度重置后，Claude 接回工作，进行检查并在副本中完成。修改原始文件之前会先询问您。 |

## 为什么选择 Wingman

- **双向自动。** 额度用完时工作交给其他模型，重置后交还给 Claude。
- **在副本中工作。** 其他模型只编辑项目副本，不能运行命令。Claude 会收到指示，在修改原始文件之前先询问您。
- **19 个可配置的模型。** 只需一行即可添加自己的模型。
- **真正的窗口。** 查看状态、选择文件夹、添加并测试 API 密钥。
- **`/wingman` 技能。** 无需等到额度用完即可移交任务、查看进度，并让 Claude 检查结果：`/wingman 为 utils.js 编写测试`。
- **四种语言。** English, Русский, Türkçe, 中文.

## 安装

需要 Windows 和 [Claude Code](https://code.claude.com)，无需预先安装其他软件。

1. 从 [**Releases**](https://github.com/akmucur-cloud/wingman/releases/latest) 下载 **`Wingman-Setup.exe`** 并打开。
2. 点击**安装**。简短的向导会询问语言、项目文件夹和一个免费密钥。
3. 重启 Claude Code。

窗口显示**已启用**即表示就绪。安装程序未签名，因此 Windows 可能会显示警告。

**[查看图文分步指南](guide.zh.md)**

<details>
<summary><b>使用 zip 安装</b></summary>
<br>

安装 [Node.js 20 或更高版本](https://nodejs.org)，解压整个 `wingman.zip`，然后双击 `install.cmd`。卸载请运行 `uninstall.cmd`。
</details>

## 模型

| 需要什么 | 模型 |
|---|---|
| 已安装 [OpenCode](https://opencode.ai) | DeepSeek, Muse Ember, Flint, HY4, MiMo, Nemotron, Iceman |
| [Antigravity CLI](https://antigravity.google) 和 Google 账号 | Antigravity |
| 免费 API 密钥 | [Gemini](https://aistudio.google.com/app/apikey), [Groq](https://console.groq.com/keys), [NVIDIA](https://build.nvidia.com/settings/api-keys), [OpenRouter](https://openrouter.ai/settings/keys), [Z.ai](https://z.ai/manage-apikey/apikey-list), [Cohere](https://dashboard.cohere.com/api-keys), [SambaNova](https://cloud.sambanova.ai/apis), [Cloudflare](https://dash.cloudflare.com/profile/api-tokens) |
| 电脑上已安装 [Ollama](https://ollama.com) | 本地模型，默认关闭 |

免费方案可能变化，并有各自的限制。为避免产生费用，请勿在这些账号中添加付款方式。

<details>
<summary><b>添加 API 密钥</b></summary>
<br>

点击**API 密钥...**，打开**获取密钥**链接，粘贴密钥，然后点击**保存并测试**。

<p align="center"><img src="keys-zh.png" alt="API 密钥窗口" width="640"></p>
</details>

<details>
<summary><b>添加自己的模型</b></summary>
<br>

在 `%USERPROFILE%\.wingman\app\providers.json` 的 `providers` 列表中添加一行。列表顺序就是使用顺序。

```json
{ "name": "my-model", "type": "openai-compatible", "baseUrl": "https://example.com/v1", "model": "model-name", "apiKeyEnv": "MY_MODEL_API_KEY" }
```

类型： `opencode`, `agy`, `ollama`, `openai-compatible`.
</details>

## 隐私

> [!IMPORTANT]
> 在您选择的文件夹中，Wingman 会把对话的最后部分以及模型读取的项目文件发送给外部提供商，**不会每次询问**。免费提供商可能将其用于训练。请勿选择包含机密内容的文件夹。

- 在您选择文件夹之前，不会发送任何内容。
- `.env` 和密钥文件等疑似机密的文件不会发送。过滤器无法识别所有情况。
- API 密钥以未加密形式保存在 Windows 用户环境变量中。
- Wingman 没有自己的服务器，也不收集使用数据。

## 须知

- Wingman 是早期版本。使用每个结果之前请先检查。
- 模型不能运行您的代码，因此其更改未经测试。
- 额度受限期间，工作在后台继续。之后 Claude 会在同一对话中继续。
- 要自动交还，请保持会话打开，并在 Claude 应用中勾选 **Auto-continue when limits reset**。否则 Claude 会在您发送下一条消息时接手。
- 适用于 Claude Code，不适用于普通的 Claude 聊天。

## 许可证

基于 [MIT 许可证](../LICENSE) 发布。

---

<p align="center">
<picture><source media="(prefers-color-scheme: dark)" srcset="akmucurdev-dark.svg"><img src="akmucurdev-light.svg" alt="akmucurdev" width="220"></picture>
</p>

<p align="center"><sub>Wingman 是独立项目，与 Anthropic 或模型提供商没有关联，也未获得其认可。</sub></p>
