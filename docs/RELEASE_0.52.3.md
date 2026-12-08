# sumi 0.52.3

- **Built-in AI limit message.** When built-in AI reaches its daily limit, chat now says so, shows when it resets and points to Use my API keys, instead of reporting a busy provider and suggesting a retry.
- **Gateway source.** The built-in AI gateway source names the limit that refused a request and raises the daily reservation ceiling that stopped chat early in the day; the shared daily spend cap is unchanged. These server changes take effect when the service owner applies them, independently of this installer.

Available for Windows x64 and macOS Apple Silicon (macOS 14.5 or later). Provider credentials remain runtime-only; trusted updater keys and the reviewed macOS app-signing identity are unchanged.
