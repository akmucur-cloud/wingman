<p align="center"><b>English</b> · <a href="guide.ru.md">Русский</a> · <a href="guide.tr.md">Türkçe</a> · <a href="guide.zh.md">中文</a></p>

# Installing Wingman, step by step

No technical knowledge needed. It takes about five minutes.

## Before you start

- A Windows computer with [Claude Code](https://code.claude.com) installed.
- A Google account for the free Gemini key.
- You do not need to install Node.js. It comes inside the installer.

## 1. Download and open the installer

Download `Wingman-Setup.exe` from the [**Releases**](https://github.com/akmucur-cloud/wingman/releases/latest) section of this GitHub page and double-click it.

> [!NOTE]
> Windows may show **"Windows protected your PC"**, because the installer is not signed with a paid certificate. If you downloaded it from this page, click **More info**, then **Run anyway**. If the file came from anywhere else, delete it.

## 2. Click Install

The Wingman window opens by itself when the installation is finished.

<p align="center"><img src="guide/en-1.png" alt="Installer window" width="480"></p>

## 3. Choose your language

Select a language and click **Next**.

<p align="center"><img src="guide/en-2.png" alt="Language step" width="620"></p>

## 4. Choose your project folder

Click **Choose folder...** and select the folder you work on with Claude Code. Wingman works only there. Read the privacy note first: do not choose a folder with confidential work.

<p align="center"><img src="guide/en-3.png" alt="Folder step" width="620"></p>

## 5. Add your free key

Click **Open the key page** and sign in with Google. Create an API key on that page and copy it. Paste it into the box and click **Save and test**. When you see a green **working**, click **Next**. The key is like a password: do not share it with anyone.

<p align="center"><img src="guide/en-4.png" alt="Key step" width="620"></p>

## 6. Finish

The green **ACTIVE** text means you are ready. Click **Finish**, then close Claude Code completely and open it again.

<p align="center"><img src="guide/en-5.png" alt="Final step" width="620"></p>

## What happens when the limit is reached

1. Wingman gives your last request to another model. You do not need to do anything.
2. In the Claude app, leave **Auto-continue when limits reset** checked on the limit message and keep the app open.
3. When the limit resets, Claude takes the work back, checks it and asks you before changing your original files.

## Checking the status

Open the **Wingman** icon on your desktop. The top line shows whether it is active, and **Recent handoffs** shows what the other models did.

<p align="center"><img src="window-en.png" alt="Wingman window" width="820"></p>

## If something goes wrong

| What you see | What to do |
|---|---|
| invalid key | Copy the whole key again and paste it once more. |
| No ready model | Click **API keys...** and add a key. |
| No folder chosen | Click **Folders...** and add your project folder. |
| Claude Code was not found | Install Claude Code, open it once, then open Wingman again. |
| Nothing happens at the limit | Close Claude Code completely and open it again. Check that your project is inside the chosen folder. |

## Removing Wingman

Open Windows **Settings > Apps > Installed apps**, find **Wingman** and click **Uninstall**. Your API keys and past jobs are kept. To delete keys, use **API keys...** in the Wingman window before you uninstall.
