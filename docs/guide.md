# The Easelbot guide

Everything Easelbot does, in detail. New here? Start with the [first page](../README.md).

## Starting it

Download the app from the [releases page](../../../releases/latest) and open it. It has its own window and needs nothing else installed except an AI program, Git and a browser for taking pictures. Closing the window stops the work, and it asks first if an agent is busy.

The apps are not signed yet, so the first time Windows and Mac warn you. On Windows press *More info*, then *Run anyway*. On a Mac open it once, close the warning, then press *Open Anyway* in System Settings, Privacy & Security.

From the source, `npm start` opens Easelbot in your browser, already signed in. It closes 20 minutes after you leave it if no agent is working. On Linux, `npm run install-app` adds it to your app menu and `npm run uninstall-app` takes it out again.

Sign in to an AI plan you already have, or add a key, under **Setup, AI accounts**. Easelbot takes pictures with the Chrome, Chromium or Edge you have. Without one it downloads its own small browser the first time, about 100 MB, into its data folder.

Easelbot is new, so expect rough edges. The AI works on your real files.

## Who does the work

One agent answers each request. The button in the message box shows who.

- **Auto** is the normal setting. Easelbot reads your words and gives the request to the agent whose job fits: Designer for how things look, Builder for how things work, Researcher for finding things out, Checker for trying things and finding mistakes. It shows who it picked and why before you send. This happens on your computer and uses no tokens.
- **Pick one yourself** and it stays picked until you change it.
- **Team** is for big requests: the AI splits the work into parts and several agents make them at the same time.
- **Name an AI** in your message, such as "delegate the title to Claude Opus 5.6", and exactly that one does it. If it is not available you hear so, with the closest ones. Every agent shows which AI it runs on.

Everything about an agent is yours to change: name, face, colour, which words call it, how it should work, which AI it uses and how long that AI thinks. Add your own, or remove the ones you don't need.

## Making a website

Press **Website** on the first page and pick a look. Each one is a real direction, with its own type, layout and movement, and the picture shows a site that was made with it. Skip it and the AI decides, or save looks of your own.

When the page is there, **Change it by hand** opens the design view:

- Click anything to change its words, font, size, colour, spacing or picture. Change only that one, or everything like it.
- Delete what you clicked with **Delete**, or the Delete key. Undo brings it back. What a script draws, such as a 3D scene, goes to the agent instead.
- Drag the edge to see the page at any width.
- Change the site's colours and fonts everywhere at once.
- **Check** finds text that is too small, hard to read or cut off, leftover sample text, and colour blends that look machine-made. One press puts most of them right.
- Or say it: what you clicked goes along with your message.

Changes go into the real files of your project when you save, and undo puts them back exactly.

## Using a canvas

- The canvas follows the agent and keeps what it is working on in the middle. Move away to look at something else and a "Follow" button brings you back.
- You see your newest request: your words, its answer, the result, and the pictures, websites and apps it used. Earlier requests are hidden until you press "earlier requests" at the top. Boards of pictures fold into a stack. What you fold is remembered in that browser.
- Tools on the left: move, circle something to change, sticky note, add a picture, undo the last request, bring it back, fold everything, and what the agent can use. Keys: V, C, N, Ctrl Z.
- In the message box: attach, paste or drop pictures and files, type @ to mention a file, screen or picture, and pick "Plan first" to get a suggestion before anything changes.
- Undo takes back the newest ask and the files it changed. You can bring it back until you send something new.
- Browser extensions run for real. The agent opens its extension in a separate Chromium, presses the button in the toolbar and uses the popup while you watch, and fixes what goes wrong. "Use it" lets you click it yourself on the canvas, "Put it in my Chrome" shows the four steps to keep it. This needs a full Chromium on the computer. It never touches your own browser, and it can't reach addresses on your computer or network.
- Apps with their own server start by themselves when you or the agent open their page, on a free port that only this computer can reach.
- Test runs become a card with every check in plain words.
- Pages are not only pictures. "Use it" puts the real page on the canvas, so you can click, type and drag in it there. Say "make it interactive" about a chart, a table or an explanation and it becomes something you can use too. The page runs sealed off from Easelbot, only pages from this computer open this way, and other addresses open in their own tab. On a device connected over the network you still see pictures.
- It isn't only for websites. Files show up as they are written, next to what the program prints. "Play it" or "Run it" starts a program in a window you can type into.
- Long pages are shortened on the canvas. Click a picture to read it at full width and scroll.
- Type `/` for a command, `$` for a skill, `#` for a snippet and `@` for a file or a helper. Start with `!` to run a command yourself. Arrow up brings back what you wrote before.
- You can add something while it works. "Until it's done" keeps it going by itself until the request is met.
- Ctrl K finds any canvas or action.

- Desktop apps are opened in a hidden window, tried by the agent and shown as a picture. This needs Linux with GTK's `gtk4-broadwayd` or `broadwayd`. Terminal programs are played the same way and you see their screen. Spreadsheets open with their pages and totals.
- When the agent searches the web, a card shows what it looked for and the places it found, each with a small picture. Easelbot takes those itself, through the same filter as the agent's browser: no logins, nothing on your own network, and nothing is clicked or accepted. If the answer links to a page that does not exist, the card says so. On "Ask more" it opens none of them.
- When the agent asks a connected app, the answer shows up as a card: a table, a chart, facts, links, pictures or text.
- The canvas menu can download the project as a ZIP. Files that hold keys and folders that can be rebuilt, such as `node_modules`, stay out.
- Every step says what it did, why, and what came of it.

### When it asks you

The button at the left of the message box says how much the AI may do by itself on this canvas:

- **Ask more**: it asks before it runs a program or looks something up online.
- **Ask first**: it asks before it installs something, leaves the project folder or reads saved secrets. This is how every canvas starts.
- **Full access**: it never asks. It may install things, leave the project folder and read saved secrets, and so may its helpers. Use it only for work you fully trust.

A question also has **Give full access** on it, which says yes and stops the questions on that canvas. Other canvases keep their own setting. While full access is on, only you can send requests there, not your guests.

### Views

The switch at the top changes between **Visual** (canvases and views) and **Chat** (a normal chat app: your chats on the left, the conversation in the middle, the result beside it). Both show the same projects.

Office and Garden are real 3D, made in code without a library (`public/views/scene.js`, `props.js`). They load when you open them, draw 30 pictures a second while someone is working and none when nobody is, and use a simple list on computers without 3D graphics.

The button next to the title shows the same work in another way. The message box always stays, and the choice is remembered in that browser. In the menu, keys 1 to 9 pick a view, and Ctrl K finds each one by name.

| View | Good for | Where |
|---|---|---|
| Canvas | Everything spread out. Circle what you want changed. | A canvas |
| Result | The real thing: a website you can use, a program you can type into, an extension or app you can open. Pictures of it are one click away. | A canvas |
| Chat | A normal conversation, with pictures. | A canvas |
| Office | Your agents as little people: at the library when they look things up, at a desk when they make something, on the couch when they think, at the coffee corner when they are done. | Both |
| Wall | Everyone's screen, side by side. | Both |
| Board | Next, being made, needs you, done. On a canvas you can add a card. | Both |
| Timeline | Who did what, and when. | Both |
| Story | How it was made, played like a film. | A canvas |
| List | Every step as one line, with a search. | Both |
| Map | All parts of the project and what belongs together. | A canvas |
| Code | Every file and the exact changes, for people who code. | A canvas |
| Projects | Every project as a picture. | First page |
| Garden | Every project is a plant that grows with the work. | First page |
| Calendar | What was made on which day. | First page |

### Several agents at once

- Press "Team" next to the message box and send a big request. The AI makes the shared base, splits the rest into parts, and up to six agents work at the same time.
- Or type something while an agent works, pick "New agent", and it starts next to the first one.
- Each agent has its own copy of the project, so they can't get in each other's way. You see each one live at the top of the canvas. Click one to look inside, answer it or stop it.
- A finished part joins the project by itself. If two agents changed the same place, nothing is overwritten: the main agent combines them. You can take a part out and put it back.
- Several agents use more of your plan than one, because each reads the project for itself. This needs Git.

### Seeing how far it is

For anything bigger, the AI first says which parts it will go through, and a bar at the top fills up part by part. It is the AI's own plan, so it says “Part 2 of 5” and never guesses a percentage. Small changes have no bar.

You can write to it while it works. Easelbot shows when it has read your message, and then its answer. Ask “how's it going?” and Easelbot answers straight away from what it has seen; the AI's own words follow.

## Using your Claude plan, without a key

Install [Claude Code](https://claude.com/claude-code), run `claude` once in a terminal and sign in there. Easelbot then finds it, and the Claude models show up under Setup, AI accounts and in the model menu. Easelbot starts your own unchanged `claude` program. It never sees, stores or passes on the login, and leaves out any `ANTHROPIC_` settings, so it uses the signed-in account. Your plan's limits apply.

This is for your own use on your own computer. Anthropic doesn't allow apps to offer Claude sign-in to other people without its permission, so ask them before giving this part to others.

## Using other AI programs

Under Setup, AI accounts, "On this computer" lists the AI programs Easelbot found. Each uses the login it already has, and Easelbot never sees it.

- **Codex** runs on your ChatGPT plan. Inside Easelbot it uses the apps connected to Easelbot, not the ones in your own Codex settings. Codex plugins, its own browsers and its computer control are switched off here.
- **Programs that speak the [Agent Client Protocol](https://agentclientprotocol.com)**, such as Gemini, Antigravity, Hermes and about 20 others, show up when they are installed.
- **Antigravity** needs its command, `agy`, signed in once in a terminal. Google allows apps like Easelbot to show it, but not to share an account, so people you invite can watch it work and comment, and never ask it something.
- **Another program** adds any command that takes a question and prints an answer. It can change files, but Easelbot can only show its answer and its files, not each step.

You can change the AI in the middle of a canvas. If a program says it isn't signed in, start it once in a terminal and sign in there.

How often you are asked before something happens depends on the program: Easelbot shows every question it asks, but can't ask for a program that doesn't. A program you added by hand is asked about once, before it first starts, and then runs with your own rights.

You only need one of these, and none of them has to be OpenCode. OpenCode adds keys, free models and more plans: ChatGPT, GitHub Copilot and others sign in through it on the same page. Apps you signed in to inside Easelbot work with OpenCode models only.

## Ask the agent to change Easelbot

The agent knows Easelbot. Ask "how do I use this?", "add a checklist panel", "add a timer panel", "make a new canvas for…", "put this in a folder", "connect Linear", "save this as a skill" or "do this every Monday".

Panels, new canvases and filing happen at once. Apps, skills, schedules and buttons only appear as a button for you to press, so a website it reads can't talk it into setting something up. Small tools it makes run in a sealed frame without internet access. It can't delete canvases, enter keys or change safety settings.

## Everything else

- **Setup** has connected apps (MCP), AI accounts, know-how (skills, commands, helpers, snippets), schedules, safety, usage and preferences.
- **Usage** counts the last 30 days of every AI on this computer, also what you did with them outside Easelbot. OpenCode tells its numbers itself. For Claude Code and Codex, Easelbot takes only the numbers out of the records they keep in your home folder. For other programs it counts the requests on your canvases. All of it stays on your computer.
- **Safety**: on Normal, the agent works freely inside the project folder but asks before it installs something on your computer, uses administrator rights or leaves the folder.
- **Changes** (the branch icon) saves checkpoints, switches versions, and opens and merges GitHub pull requests through the `gh` tool if you have it.
- **Compare several**, in the model menu, gives one request to up to four models. Each works in its own copy. Keep the one you like and its changes go into your project.
- **Go back to…**, in the canvas menu, returns the project and the canvas to how they were after any earlier request. You can bring the rest back until you send something new.
- **Save as one page** puts a finished page, with its pictures and code, into one file that opens with a double click.
- **Report a problem**, in Ctrl K, writes a short text about what went wrong for you to read and copy. Names, folders and keys are taken out, and nothing is sent.
- The canvas menu has another direction in a copy, what to ask you before doing, a terminal, your own buttons, and saving the chat.
- The downloaded app updates itself. It looks for a new version a few times a day, downloads it quietly, checks that it arrived whole, and starts it the next time you open Easelbot, or at once when you press **Update**. Your projects stay. Turn it off under **Setup, Preferences**. The `.deb` can't replace itself, so there the button leads to the download.
- When Easelbot is updated, open tabs refresh themselves and keep what you were typing.

## Working together

**Share**, at the top right, works like sharing a document: type a name, choose what they may do, and send them the link.

| They can | What it means |
| --- | --- |
| Watch | See everything live. |
| Comment | Also write comments and answer them. |
| Use their own AI | Also circle and ask for changes, but only with their own AI. Your AI and your plan are never used. |
| Use your AI | Also ask your AI for changes and stop it. They can still pick their own. |

Everyone sees who is here, each other's pointers, drawings and typing, and can edit the same note at once. Click someone's picture to follow what they look at. The comment tool (M) pins a comment to the canvas. Write @ and a name to call someone. A comment can be turned into a request.

### Everyone can bring their own AI

If a friend has Easelbot too, they open your link in their browser and press **Use my own AI**, which opens the same canvas in their Easelbot. Or they choose **Open a link** in the menu of their first page and paste the link. Under the text box they pick whose AI does the work: yours, or their own. Their own AI works on *their* computer, in a copy, signed in as them. Nobody shares a login or uses up someone else's plan.

You watch it live on your canvas. When it is done, Easelbot asks if the changes should go into your project: **Look**, **Put it in**, or leave it out. Undo works as always. Files with keys in them and files that steer an AI or start programs by themselves are never sent to them, and are refused if they come back. If you trust someone, you can let their changes in without asking, in the menu next to their name.

Your friend's AI may run your project on their computer, so people should only open links from someone they trust.

Without Easelbot, a friend can still open the link in a browser, but then only your AI is available there, if you allowed it. A website can't use the AI sign-in on someone's computer. AI companies have their own rules about letting others use a personal plan, so new people start with "Can watch".

### On all your devices

Open the menu on the first page, press **Use anywhere**, then **Connect a phone**, and scan the code with your phone's camera. Your canvases open there, with no account and nothing to install. A code works once, within 30 minutes, and you can sign a phone out from the same window. Your projects stay on your computer, which has to be on with Easelbot open.

Want to sign in from any device instead? Press **Use an account** and make one, then press **Your canvases** on [easelbot.com](https://easelbot.com).

The website only passes sealed messages between your computer and your device, and keeps one locked box per account. Your password never leaves the browser, so it can't be reset. Whoever has it can use the AI on your computer, so choose a good one. You can sign an account out from your computer at any time, in the same window. When you use the website in a browser, its pages come from the website, so you do trust whoever runs it.

Links you send to people work from anywhere too. Choose **Same network** under Share to keep it at home: that works without the website and without internet, but that connection isn't encrypted in a browser, so use it on a network you trust.

### Running the website

`relay/cloudflare` is the version for Cloudflare: `node scripts/site.mjs` gathers its files, and `wrangler deploy` in that folder puts it online. The Cloudflare version lets 1,000 people in at the same moment, 30 for each computer (`MAX_PEOPLE`, `MAX_EACH` in `wrangler.jsonc`). A page in a tab nobody sees freezes after a minute, and one nobody touches after ten (thirty while an AI is at work there). It costs nothing then and leaves room for someone else, and wakes up when they are back. A daily limit (`PER_DAY`, `PER_ROOM`) keeps the bill from running away. At the limit, connections from outside stop until midnight UTC and Easelbot itself keeps working. `node relay/server.mjs` runs the same website on any server (`PORT`, `HOST`, `RELAY_HOME` for its data, `TRUST_PROXY=1` behind a proxy; it needs https). The address in `package.json` under `site` is the one every Easelbot uses without any setup; `EASELBOT_RELAY=https://your-address` picks another one.

Guests can never answer the AI's permission questions, open Setup, use a terminal, see files with keys in them, delete anything, or send requests on a canvas where the AI may do anything without asking. Sharing on the network ends when you turn it off or close Easelbot.

## Installing it on another computer

The apps are built by `.github/workflows/apps.yml`: on GitHub open **Actions, Apps, Run workflow**. Each finished app is opened and tried on its own system first, and the release stays a draft until you publish it. The app itself is `desktop/main.mjs`, a window around the same server.

`npm run pack` makes `easelbot-<version>.tar.gz`. On a Linux computer with Node 22 or newer, unpack it and run `sh install.sh`. It needs no administrator rights, adds Easelbot to the app menu, and keeps projects in `~/.local/share/easelbot/data`, so installing a newer version leaves them alone. It takes pictures with the browser that is there, or fetches a small one of its own. Going back needs Git; the first page says so if it is missing.

## On your phone or another computer

```bash
node bin/easelbot.mjs network
```

While Easelbot is open, this prints a link for a device on the same home network. The link works once and signs in one device. Run it again for the next one. `node bin/easelbot.mjs network off` stops all of them, and so does closing Easelbot. The connection isn't encrypted and a signed-in device can see your canvases and run the agent on this computer, so only use it on a network you trust. A firewall may need to allow port 4747. Changing the setup, terminals, running programs, saving checkpoints and previews in their own tab only work on this computer.

## How it works

- `server/opencode.mjs` runs a private OpenCode server on a random port with a random password.
- `server/boards.mjs` turns OpenCode's events into pictures, notes and status lines.
- `server/claude.mjs` and `server/agents.mjs` talk to Claude Code, Codex and the other programs, and `server/bridge.mjs` gives Easelbot's tools to programs that can only start commands. `server/visual.mjs` decides how an app's answer is drawn. `server/zip.mjs` packs the ZIP.
- `server/shots.mjs` takes a picture after every saved file and remembers where each element was.
- `server/browser.mjs` is the agent's own browser. You watch it live on the canvas, cursor included. `server/tools.mjs` hands it to OpenCode.
- `server/peek.mjs` takes the pictures of websites a search found.
- `server/people.mjs` is who you invited and the short list of things a guest may do. Everything else is refused. `server/single.mjs` makes the one-file page, and `server/report.mjs` the problem report.
- `server/mates.mjs` takes in what a friend's own AI made and checks it, `server/joined.mjs` is the friend's side of it. `public/tunnel.js` is the sealed line, `server/far.mjs` connects it to the relay, and `relay/` is the relay itself.
- `server/guard.mjs` is the filter all of that browser's traffic goes through.
- `server/files.mjs` lets you look at project files, read-only.
- `server/preview.mjs` serves plain HTML projects, or starts the project's own dev command when you click Start.
- `public/plain.js` turns every action into an everyday sentence for the "What it did" list. Deleting files, stopping programs and using administrator rights are always named. Every step names what it touched: the files, the search words and results, the text an edit changed. `server/seen.mjs` finds the pictures an action opened and copies them (real image files only) so they can be shown, with names from a `meta.json` next to them if there is one. The raw command or code is one click away under "Technical details".
- `public/layout.js` groups what the agent did into sections and gives everything a place, so nothing overlaps. `server/tidy.mjs` splits older canvases the same way.
- `server/setup.mjs` is everything under Setup. Keys go straight to OpenCode. `server/changes.mjs` is Git and GitHub, `server/terminal.mjs` runs programs, and `server/socket.mjs` is the one live connection each tab has.
- `server/hands.mjs` is what the agent may do with Easelbot itself, and `public/panels.js` draws its panels.
- `server/uploads.mjs` keeps what you attach, under names it picks itself (25 MB per file).
- `public/` is the interface: no framework and no build step.

It only listens on this computer and every request needs a secret key. The launcher hands that to your browser through a link that works once. To run it by hand, use `npm run serve`, which prints a link. Canvases live in `data/` (change it with `EASELBOT_HOME`), and the port with `PORT`. Deleting a canvas never deletes your project files.

## Using fewer tokens

An AI reads everything again at every step, so what Easelbot adds counts many times over. Easelbot keeps that small without leaving anything out:

- Its instructions and tools take about 40% less room than before. Longer explanations are fetched only when the agent needs them.
- Long pages, terminal screens and pictures arrive shortened, and the agent can ask for the rest.
- A page or picture that has not changed since the last look is not sent again.
- The fixed part comes first and stays the same, so providers can reuse it at their lower price.

`node scripts/tokens.mjs` lists what each part takes. `npm test` fails when one of them grows past its limit.

## The agent's browser

It is separate from yours: no logins, history or downloads. It can only reach the public web and the project's own preview, so a website can't use it to reach your router or other things running on your computer. It refuses to type into password, code and payment fields, and page text is passed to the agent marked as untrusted. That lowers the risk of a website tricking the agent but can't remove it. OpenCode itself still runs with your normal OpenCode permissions, including any other tools you have set up there.

Built with [Playwright](https://playwright.dev) (Apache-2.0), [highlight.js](https://highlightjs.org) (BSD-3-Clause), logos from [Simple Icons](https://simpleicons.org) (CC0; they belong to their owners) and Instrument Sans (OFL).

## Tests

```bash
npm test
```
