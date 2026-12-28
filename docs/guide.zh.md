<p align="center"><a href="guide.en.md">English</a> · <a href="guide.ru.md">Русский</a> · <a href="guide.tr.md">Türkçe</a> · <b>中文</b></p>

# Wingman 安装图解

不需要技术知识，大约五分钟即可完成。

## 开始之前

- 一台已安装 [Claude Code](https://code.claude.com) 的 Windows 电脑。
- 一个 Google 账号，用于获取免费的 Gemini 密钥。
- 无需安装 Node.js，安装程序已包含。

## 1. 下载并打开安装程序

从本 GitHub 页面的 [**Releases**](https://github.com/akmucur-cloud/wingman/releases/latest) 部分下载 `Wingman-Setup.exe`，然后双击打开。

> [!NOTE]
> 由于安装程序没有使用付费证书签名，Windows 可能会显示**“Windows 已保护你的电脑”**。如果文件是从本页面下载的，请点击**更多信息**，再点击**仍要运行**。如果文件来自其他地方，请将其删除。

## 2. 点击“安装”

安装完成后，Wingman 窗口会自动打开。

<p align="center"><img src="guide/zh-1.png" alt="安装窗口" width="480"></p>

## 3. 选择语言

选择语言，然后点击**下一步**。

<p align="center"><img src="guide/zh-2.png" alt="语言步骤" width="620"></p>

## 4. 选择项目文件夹

点击**选择文件夹...**，选择您使用 Claude Code 工作的文件夹。Wingman 只在该文件夹中工作。请先阅读隐私说明：不要选择包含机密内容的文件夹。

<p align="center"><img src="guide/zh-3.png" alt="文件夹步骤" width="620"></p>

## 5. 添加免费密钥

点击**打开密钥页面**并用 Google 账号登录。在该页面创建 API 密钥并复制。将密钥粘贴到输入框，点击**保存并测试**。看到绿色的**正常**后，点击**下一步**。密钥相当于密码，请勿与任何人分享。

<p align="center"><img src="guide/zh-4.png" alt="密钥步骤" width="620"></p>

## 6. 完成

绿色的**已启用**表示一切就绪。点击**完成**，然后完全关闭 Claude Code 并重新打开。

<p align="center"><img src="guide/zh-5.png" alt="最后一步" width="620"></p>

## 额度用完时会发生什么

1. Wingman 会把您的最后一个请求交给其他模型，您无需任何操作。
2. 在 Claude 应用的额度提示中，保持勾选 **Auto-continue when limits reset**，并且不要关闭应用。
3. 额度重置后，Claude 会接回工作并进行检查，在修改原始文件之前会先询问您。

## 查看状态

打开桌面上的 **Wingman** 图标。顶部文字显示是否已启用，**最近的移交**显示其他模型做了什么。

<p align="center"><img src="window-zh.png" alt="Wingman 窗口" width="820"></p>

## 遇到问题时

| 您看到的情况 | 解决方法 |
|---|---|
| 密钥无效 | 重新复制完整的密钥并再次粘贴。 |
| 没有可用模型 | 点击**API 密钥...**并添加密钥。 |
| 未选择文件夹 | 点击**文件夹...**并添加项目文件夹。 |
| 未找到 Claude Code | 安装 Claude Code 并打开一次，然后重新打开 Wingman。 |
| 额度用完时没有反应 | 完全关闭 Claude Code 并重新打开。检查项目是否位于所选文件夹中。 |

## 卸载 Wingman

打开 Windows **设置 > 应用 > 安装的应用**，找到 **Wingman** 并点击**卸载**。API 密钥和历史任务会保留。如需删除密钥，请在卸载前使用 Wingman 窗口中的 **API 密钥...**。
