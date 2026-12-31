---
"twill": patch
---

Rate-limit logins and sign-ups by client address, so that a stranger can no longer lock you out. Reject oversized emails, and cap the memory the limiter uses. Reverse proxies must set `X-Forwarded-For`.
