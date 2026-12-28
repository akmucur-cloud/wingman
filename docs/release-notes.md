Early version: check every result before you use it.

**New: the `/wingman` skill for Claude Code.** You no longer have to wait for the limit:

- `/wingman write tests for utils.js` hands the task to the next ready model.
- `/wingman status` shows what it is doing, its answer and the changed files.
- `/wingman resume also cover the error cases` continues the last job.
- `/wingman apply` has Claude review the result and put it into your project.
- `/wingman models` lists the models that are ready.

Plain sentences such as "give this to Wingman" work too. Claude is told not to use the skill on its own. If you already have your own skill named `wingman`, the installer leaves it alone.

**Files**
- **Wingman-Setup.exe**: the installer for most people. Node.js is included. To update, run it again and restart Claude Code.
- **wingman.zip**: for people who already have Node.js 20 or later.

The installer is not signed, so Windows may show a warning. See the [guide with pictures](https://github.com/akmucur-cloud/wingman/blob/main/docs/guide.en.md).

**Privacy:** in the folders you choose, the end of your conversation and project files are sent to outside AI providers without asking each time. A task you hand over with `/wingman` is sent the same way.
