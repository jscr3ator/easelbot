<div align="center">

<img src="public/icon.svg" width="64" alt="">

### [Easelbot](https://easelbot.com)

See what your AI is making, while it makes it.

[Start](#start)  ·  [Guide](docs/guide.md)  ·  [Host it yourself](docs/guide.md#running-the-website)

<br>

<a href="https://easelbot.com/film/promo.mp4"><img src="docs/film.webp" width="812" alt="The Easelbot film. Three agents build a flight app at the same time, each with its own cursor. You see it on the canvas, on a board, in an office and on a timeline. Then someone circles the sky and it becomes a sunset."></a>

**[Watch the film with sound](https://easelbot.com/film/promo.mp4)**  ·  35 seconds

<img src="docs/canvas.webp" width="812" alt="A launch page for a speaker on the canvas. The speaker is circled in red, with a note: Show it in black and in orange too">

<a href="docs/looks.webp"><img src="docs/tile-look.webp" width="404" alt="Pick a look. Start from a real site, not an empty page."></a> <a href="docs/design.webp"><img src="docs/tile-hand.webp" width="404" alt="Change it by hand. Click anything. Change its words, font or colour."></a>
<a href="docs/together.webp"><img src="docs/tile-friends.webp" width="404" alt="Make it together. Friends use your AI, or bring their own."></a> <a href="docs/office.webp"><img src="docs/tile-agents.webp" width="404" alt="Watch your agents work. They wave when they need you."></a>

</div>

<br>

### Start

**[Download Easelbot](../../releases/latest)** for Windows, Mac or Linux, and open it. There is also an [app for Android](android/README.md), to follow along from your phone. It finds the AI programs you have and uses the plan you already pay for.

You need one AI program: [Claude Code](https://claude.com/claude-code), [Codex](https://github.com/openai/codex), [OpenCode](https://opencode.ai) or [one of about 20 others](docs/guide.md#using-other-ai-programs). You also need [Git](https://git-scm.com/downloads). Pictures are taken with the Chrome, Chromium or Edge you have; without one, Easelbot gets its own small browser.

<details><summary>Run it from the source instead</summary>

With Node 22 or newer:

```bash
npm install
npm start
```

</details>

### What easelbot.com knows

* **How many people there are.** Once a day the app says it was used, on which system and in which version, and whether that was the first time this week, this month or ever. No name, no ID and nothing about your projects, so nobody can follow you from one day to the next. Switch it off under Preferences, or set `DO_NOT_TRACK=1`. [This is all of it](relay/count.mjs).
* **How much one internet address uses today.** Only while you share, scrambled, and forgotten the next day. That way one person can't take everyone's place.
* **Nothing about your work.** What you share is encrypted between your devices. The website passes it on and cannot read it.

<sub>Free and open source under the [MIT licence](LICENSE). The photos in the Sift example come from [Unsplash](https://unsplash.com/license) and stay under its licence. Easelbot is not connected to OpenCode, Anthropic, OpenAI or any other company named here.</sub>
