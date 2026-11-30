# Getting this onto GitHub and live — 5 minutes

The repository is already initialised with one commit. You only need to create
the remote and push.

## 1. Create the repo and push

**With the GitHub CLI** (fastest):

```bash
cd swaraflow
gh repo create swaraflow --public --source=. --remote=origin --push
```

**Or by hand**, if you do not have `gh`:

1. Go to <https://github.com/new>
2. Name it `swaraflow`, set it **Public**, and do **not** tick "Add a README"
   (one already exists here — ticking it causes a conflict on push)
3. Create it, then run:

```bash
cd swaraflow
git remote add origin https://github.com/YOUR-USERNAME/swaraflow.git
git branch -M main
git push -u origin main
```

Check the hackathon rule: *public, and starts without any secret keys.* This
repo has no keys in it. Do not paste your Wispr Flow key into any file before
pushing — enter it in the app's Settings panel at runtime instead.

## 2. Turn on GitHub Pages — this is your live link

A GitHub **repository** link is not a live link; it shows source code. You need
Pages, which serves the app over https.

1. In your repo → **Settings** → **Pages**
2. Under "Build and deployment", set **Source** to `Deploy from a branch`
3. Branch: `main`, folder: `/ (root)` → **Save**
4. Wait about a minute, then reload the Pages settings page for the URL

Your live link will be:

```
https://YOUR-USERNAME.github.io/swaraflow/
```

**Why Pages and not anything else:** Chrome only allows microphone access on
`https` or `localhost`. GitHub Pages is https, so the voice features work for
anyone who opens the link. A raw file, a `file://` page, or an embedded preview
will not get the microphone.

## 3. Check it before you submit

Open the Pages URL in Chrome and confirm:

- [ ] The home screen loads with the ten classes
- [ ] Clicking the mic prompts for microphone permission, and you can allow it
- [ ] Saying "absent seven" flips tile 7 and speaks "7, Haritha V"
- [ ] Settings → Reset to demo college works

If the page 404s, Pages has not finished building — wait another minute.
If the page loads but has no styling, check that `css/` and `js/` were pushed:
`git ls-files` should list fourteen files.

## 4. What to submit

| Deliverable | What to give them |
|---|---|
| Code on GitHub | `https://github.com/YOUR-USERNAME/swaraflow` |
| YouTube demo | Your recording, public or unlisted, under 3 minutes |
| Pitch deck | `SwaraFlow-pitch-deck.pdf`, in this repo |
| Live link (bonus) | `https://YOUR-USERNAME.github.io/swaraflow/` |

Submission closes **30 November, 11:59 pm**, and you can only submit once.
