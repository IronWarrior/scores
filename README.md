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

## 3. Get your scores from musescore.com

One-time setup: make Safari save downloads into a dedicated folder.

1. In the **Files** app, create a folder **On My iPad → Scores**.
2. Go to **Settings → Safari → Downloads** and choose that **Scores** folder.

Then, for each score (with a Premium subscription, or for scores you've bought or uploaded):

1. In Safari on the iPad, sign in at musescore.com and open the score.
2. Tap **Download → MusicXML**. The file lands in the **Scores** folder. Choose PDF instead if you
   want the original page layout.

Then in Score Reader: tap **Import**, open the **Scores** folder, tap **Select**, select all, and tap **Open**.
Scores already in your library are skipped, so you can always just select everything.

You can also export MusicXML from the MuseScore desktop app (**File → Export → MusicXML**) and get it to the
iPad through iCloud Drive, OneDrive or AirDrop.

## Updating the app

If you change any file, also change `VERSION` in `sw.js` (for example `v1` → `v2`).
The iPad then picks up the new version the next time the app is opened twice.
