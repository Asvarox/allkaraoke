# Routing

The app is served by a Cloudflare Worker with static assets (`wrangler.jsonc`). Its
`not_found_handling: "single-page-application"` setting serves `index.html` for unknown paths, so the
regular router (rather than HashRouter or similar) handles every URL on the client.
