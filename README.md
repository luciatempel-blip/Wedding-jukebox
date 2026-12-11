# Wedding Jukebox · Rudi & Lucia

Interactive wedding jukebox with guest song requests, refined responsive DJ console, background playback, lockscreen media controls, and Vercel-ready deployment.

## Features
- **Guest Song Requests**: Guests scan a QR code with their mobile phone (iPhone/Android) and add songs to the live wedding queue.
- **YouTube Integration**: Direct YouTube Data API v3 integration with video playback and high-resolution album artwork.
- **House & Afrikaans Curated Suggestions**: Filterable by House & Dance, Afrikaans Treffers, Party Favourites, and Stadige Dans (Love Songs).
- **Refined DJ Console CSS Grid**: Dedicated 2-column studio layout with dual turntable deck animations, equal-power crossfader, and sticky queue manager.
- **Persistent Audio Engine**: Built as a Single Page Application (SPA)—navigating between views never interrupts or resets audio playback.
- **Lock Screen Media Controls**: Full MediaSession API support with live track artwork and play/pause/skip controls on iPhone, iPad, Android, and macOS.
- **Screen Wake Lock**: Keep display awake toggle so the iPad/laptop screen never sleeps during the party.
- **Printable Wedding QR Sign**: Elegant, printable table sign with QR code and instructions for guests.
- **Admin Security**: PIN-protected administration for queue moderation, remote controls, and banned song filters.

---

## Deploying to Vercel (Step-by-Step)

### Configure shared settings once
Set the following environment variables in **Vercel → your project → Settings → Environment Variables**:

| Name | Value |
| --- | --- |
| `VITE_FIREBASE_DB_URL` | Your Firebase Realtime Database URL |

Select the environments to use (typically Production, Preview, and Development), then redeploy. This shared URL is the bootstrap connection every browser uses to load `/config`; it must be set in hosting and cannot be established by a browser-local setting alone. For local development, copy `.env.example` to `.env.local` and fill in the values there; `.env.local` is ignored by Git.

After deploying, enter the YouTube API key, playlist, active database URL, and prohibited words in the admin configuration once. The app saves them to the shared Firebase `/config` path, and other browsers pick them up automatically. Guest limits are synced there too. `VITE_YOUTUBE_API_KEY` remains available as an optional fallback. YouTube search calls run in guest browsers, so the key is visible to users; restrict it in Google Cloud to the YouTube Data API v3 and your site’s HTTP referrers. Configure Firebase Realtime Database security rules separately; the database URL is not an access-control mechanism.

Guests only need to scan the QR code; they do not configure Firebase or enter an API key. The QR code opens the current website origin. If a guest phone shows `https://example.firebaseio.com/` in settings, that deployment is missing the real `VITE_FIREBASE_DB_URL` or has not been redeployed with it. Until the shared database is reachable, the app reports that it is disconnected and will not claim a locally saved song was added to the shared queue.

The DJ base playlist is loaded from the configured YouTube playlist. If it cannot be fetched, the player does not substitute unrelated tracks; check the playlist ID, API key, and playlist access. YouTube videos that disallow embedding may still be skipped by the player.

### Option 1: Via GitHub (Recommended)
1. Push this project folder to your GitHub repository (e.g. `wedding-jukebox`).
2. Log into [vercel.com](https://vercel.com).
3. Click **"Add New..."** > **"Project"**.
4. Select your GitHub repository and click **"Import"**.
5. Vercel automatically detects Vite:
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
6. Click **"Deploy"**. Your live wedding site will be online in ~45 seconds!

### Option 2: Via Vercel CLI (Direct from Terminal)
1. In this project folder, install the Vercel CLI:
   ```bash
   npm install -g vercel
   ```
2. Log in:
   ```bash
   vercel login
   ```
3. Deploy to production:
   ```bash
   vercel --prod
   ```

---

## Local Development
To run locally:
```bash
npm install
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

To test production build:
```bash
npm run build
npm run preview
```
