Early version: check every result before you use it.

**New**
- **Live view.** The Wingman window shows what the model is doing while it works. An optional console window can show the same (`showLiveWindow` in `providers.json`).
- **The result appears in your chat.** Wingman adds the model's answer to the Claude Code conversation file, and also gives it to Claude when the limit resets.
- **Jobs you delegate over MCP** now report back to Claude when they finish.
- **Quota times are respected.** If a provider says when its quota resets, Wingman does not try it again before then.
- **Local services start with the window.** If they are installed, `agy`, `opencode` and Ollama are started in the background.
- **Optional: Antigravity in the real project.** With `"inPlace": true` for `antigravity`, it edits your real files instead of a copy. Off by default. Wingman first saves the originals in the job folder and tells Antigravity not to read the secret files it finds.

**Fixed**
- Results were not delivered when the folder was opened through a short Windows path.

**Files**
- **Wingman-Setup.exe**: the installer for most people. Node.js is included. To update, run it again.
- **wingman.zip**: for people who already have Node.js 20 or later.

The installer is not signed, so Windows may show a warning. See the [guide with pictures](https://github.com/akmucur-cloud/wingman/blob/main/docs/guide.en.md).

**Privacy:** in the folders you choose, the end of your conversation and project files are sent to outside AI providers without asking each time.
