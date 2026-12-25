# Haba Next

A fresh, offline-first build of Haba, sharing the same Firebase project and public
data nodes (`posts`, `users`, `postComments`, `contacts`, `saved_posts`,
`notifications`, `usernames`) as the original app. It lives in `new-app/` so the
existing deployed `index.html` is untouched.

## What's new

- **Truthful connection status.** `navigator.onLine` alone is not trusted. The
  "You're offline" banner appears only when all three signals agree: the browser
  says offline, Firebase `.info/connected` is not connected, and a live
  `HEAD sw.js?probe=…` request fails. The probe bypasses the service worker
  (which only handles `GET`) and the HTTP cache. Brief network blips and slow
  Firebase reconnects no longer produce a false offline claim.
- **Offline write queue.** Posts, likes, reposts, bookmarks, follows and replies
  made without a connection are saved in IndexedDB and sent automatically on
  reconnect. Pending posts appear immediately with a "Sending" tag.
- **Local cache.** Posts, user profiles and your app state are cached in
  IndexedDB (`haba-next`) so the feed works without a network.
- **Versioned service worker.** `haba-next-v1` precaches the shell, CSS, JS,
  Firebase SDK modules and font, and uses network-first navigation with a cache
  fallback. Upgrading the version clears old caches.
- **Cleaner modular code.** Markup, styles and logic are split into
  `index.html`, `styles.css`, `app.js` and `sw.js` instead of one 1,500-line file.
- **Design.** Responsive layout with side navigation on desktop and bottom
  navigation on mobile, light/dark themes, inline composer with image preview,
  For you / Following tabs, search, trending tags, profiles, threads,
  notifications and bookmarks.

## Run locally

```bash
python3 -m http.server 8080
# open http://localhost:8080/new-app/
```

Requires HTTPS or localhost for the service worker to register. Firebase config
in `app.js` is the same public web config used by the main app.

## Scope note

This v2 focuses on the core social experience (feed, compose, interactions,
profiles, threads, bookmarks, notifications, search). DMs, Spaces, Lists and
Support chat remain in the original app.
