# Fox Visuals

Static visual reconstruction of the Fox Visuals catalogue based on a screen recording and user-provided screenshots. The app thumbnails are cropped from those reference screenshots.

Search and category filters work locally. Google sign-in is implemented with Firebase Authentication but requires the setup below. Payments and the simulations themselves are **not implemented**; their original code was not available.

## Accounts, device limit and admin panel

Requires **Firestore**: create the database in the Firebase console and publish [`firestore.rules`](firestore.rules).

- Each sign-in saves the email, name and device in `users/{uid}`.
- A second device (another browser also counts) blocks the account. Only the administrator can unblock it, which resets its devices.
- Press **J** while signed in as `drakevaiper23@gmail.com` to search accounts, grant or remove app access, and block or unblock. That account is never blocked.
- Accounts that signed in before Firestore was set up appear after their next visit.

**Open** on the Fortnite card loads `fortnite.html`, a user-provided fan-made simulation. `guard.js` redirects accounts without access, but it runs in the browser: the file itself is still publicly downloadable.

The device ID lives in the browser's local storage, so the limit deters account sharing but is not tamper-proof. The page content itself is static and public.

## Local preview

Run a local server (opening `index.html` directly does not load JavaScript modules):

```sh
python3 -m http.server 8000
```

## Google sign-in setup

1. Create a Firebase project and register a web app in the Firebase console.
2. Enable **Authentication → Sign-in method → Google**.
3. Add the deployed website's hostname under **Authentication → Settings → Authorized domains**. For this GitHub Pages site, add `drakevaiper23-eng.github.io`. Use an HTTPS site or an authorized local development address.
4. Replace `null` in `firebase-config.js` with the web app configuration object from Firebase. Use only the client-side web configuration; never put service-account keys, passwords, or other private credentials in this repository.
5. Serve or deploy the site and try signing in and out. Firebase handles the Google sign-in popup; the site does not collect Google passwords.

Signing in does not grant access to apps or enable purchases. Future protected content must be authorized by Firebase rules or a backend; the browser's sign-in state alone must not be used as access control.

## Publishing

The existing GitHub Pages workflow deploys `main` once Pages is enabled in **Settings → Pages → Build and deployment → Source → GitHub Actions**. This reconstruction is on a separate branch and is not published.
