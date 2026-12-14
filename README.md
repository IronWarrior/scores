# Score Reader

A fast, offline sheet-music reader for older iPads (built for iPad 5th gen).
It reads **PDF** and **MusicXML** (`.mxl`, `.musicxml`). Every page is drawn to an image once and stored
on the iPad, so turning pages just swaps a picture.

**MusicXML is re-flowed for the iPad screen.** Instead of shrinking a Letter-size page, the music is laid out
again in the iPad's shape. Tap the top of the page to show the toolbar, then use **A−** / **A+** to pick a note
size (XS, S, M, L, XL). Bigger sizes put fewer bars on each line and spread the score over more pages.
Changing size takes a few seconds per score on an iPad 5, and the app keeps your place.
New imports use the last size you picked. PDFs keep their original layout.

- Tap the right two-thirds of the page to go forward and the left third to go back. Swiping also works.
- Tap the top strip to show the toolbar (Library button, page number).
- Bluetooth page-turner pedals work (arrow and Page Up/Down keys).
- Each score remembers the page you were on.
- **↻ Refresh** pulls new scores from your private GitHub repository (see section 3).
- After the first load it works offline, with no Wi-Fi needed. The first MusicXML import downloads the
  music engraver (about 7 MB) once. It's cached after that.
- MusicXML is laid out for portrait. In landscape the page is shown smaller, with margins at the sides.

## 1. Put it on GitHub Pages (one time, about 5 minutes)

1. Sign in at https://github.com and create a **New repository** called `scores`, set to **Public**.
2. On the new repo page, click **uploading an existing file**. Drag in every file from this folder
   (`index.html`, `app.js`, `engrave-worker.js`, `style.css`, `sw.js`, `manifest.webmanifest`, `icon-180.png`, `icon-512.png`, `README.md`).
   Then click **Commit changes**.
3. Go to **Settings → Pages**. Under *Branch*, pick `main` and `/ (root)`, then click **Save**.
4. After a minute your app is at `https://<your-username>.github.io/scores/`.

## 2. Install on the iPad

1. Open that address in **Safari** (it has to be Safari).
2. Tap **Share → Add to Home Screen**.
3. Always open it from the Home Screen icon. That keeps your scores stored permanently.
   In a normal Safari tab, iPadOS may clear the data if you don't visit for a few weeks.
4. Open it once while online, so the PDF engine is downloaded for offline use.

## 3. Sync scores from your PC

Your scores live in the **private** GitHub repository `IronWarrior/score-library`.
Only you can see it. The iPad downloads from it when you tap **↻ Refresh**.

### Add scores (on the PC)
1. Download scores from musescore.com (MusicXML for re-flow, or PDF).
2. Click **⬆ Upload scores** in Score Reader on the PC (or go to **ironwarrior.github.io/scores/upload**).
3. Drag the files in and click **Commit changes**. Folders are fine.

To replace a score, upload a file with the same name. Deleting a score on GitHub does **not** remove it
from the iPad. Delete it on the iPad with **Edit**.

### Connect the iPad (one time, no GitHub sign-in on the iPad)
1. **On the PC**, open https://ironwarrior.github.io/scores/setup.html.
2. Click **Open GitHub key page**. Name, expiry (1 year) and *Contents: Read-only* are pre-filled.
   Under **Repository access** pick **Only select repositories → score-library**, click **Generate token**,
   then copy the key.
3. Paste it into the setup page and click **Show QR code**. The page checks the key with GitHub first.
4. **On the iPad**, open Score Reader, tap **⚙ → Scan setup code**, allow the camera, and point it at the code.
   It connects and downloads your scores.
5. Back on the PC, click **Done — hide the code**.

The key is stored only in the app on your iPad and can only read `score-library`. It expires after a year;
when Refresh says the key wasn't accepted, repeat these steps.

### Every time after that
Upload on the PC, then tap **↻ Refresh** on the iPad. Only new or changed scores are downloaded,
and a short message tells you what changed.

You can still add files from the iPad's Files app with **⚙ → Import from Files instead…**

## Updating the app

If you change any file, also change `VERSION` in `sw.js` (for example `v1` → `v2`).
The iPad then picks up the new version the next time the app is opened twice.
