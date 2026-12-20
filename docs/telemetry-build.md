# Building with the Aptabase key

Halter sends usage events only with the user's consent (`privacy.usage_stats = "on"`) and only when the build carries an Aptabase URL and key. A build without them sends nothing.

For a local build, create `src-tauri/.cargo/config.toml` (it is ignored by git):

```toml
[env]
HALTER_APTABASE_URL = "https://your-aptabase-host"
HALTER_APTABASE_KEY = "A-SH-..."
```

Every event is marked as **debug data** on the server until a release build sets `HALTER_APTABASE_RELEASE=1`. Check the debug view in Aptabase to see test events.

To send one test event: `cd src-tauri && cargo test --test live -- --ignored a_debug_event`.
