# Haba Next

A fresh, online-only build of Haba, sharing the same Firebase project and public
data nodes (`posts`, `users`, `postComments`, `contacts`, `saved_posts`,
`notifications`, `usernames`) as the original app. It lives in `new-app/` so the
existing deployed `index.html` is untouched.

## What's included

- Real-time Firebase feed with For you / Following tabs and "Load more" pagination.
- Inline composer with image upload to Firebase Storage.
- Likes, reposts, bookmarks, follows, replies/threads, profiles, search,
  trending tags and notifications.
- Light/dark themes, responsive desktop side nav and mobile bottom nav.
- Clean modular files: `index.html`, `styles.css`, `app.js`.

## Run locally

```bash
python3 -m http.server 8080
# open http://localhost:8080/new-app/
```

Firebase config in `app.js` is the same public web config used by the main app.

## Scope note

This v2 focuses on the core social experience. DMs, Spaces, Lists and Support
chat remain in the original app.
