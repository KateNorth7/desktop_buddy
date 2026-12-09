# sumi 0.52.3

- **Built-in AI limit message.** When built-in AI reaches its daily limit, chat now says so, shows when it resets and points to Use my API keys, instead of reporting a busy provider and suggesting a retry.
- **Time reaches goals more reliably.** A goal you focus on no longer holds unrelated time for days: the focus lasts for the day it was set, each window is checked against the goal, and work on another goal is credited to that goal without moving your focus. Planned work is assigned at a lower confidence bar, the matcher sees what each goal means, and an answer is kept when only the visible text changed while it was being asked.
- **Learned shortcuts expire.** Sites and documents sumi learned for a goal stop assigning time on their own after 14 days without fresh confirmation, and a chat or assistant window shared by every conversation no longer sends all of its time to one old goal.
- **Other activity in My progress.** Time that matches no goal is named when sumi can tell what it was (calls, messages, reading and similar), and is shown apart from time still waiting for a goal.
- **Built-in AI allowance.** Goal matching and observation reserve less of the shared daily allowance per request. The service's daily reservation ceiling that stopped chat early in the day was raised on 9 December 2026; the shared daily spend cap is unchanged. The gateway source also names the limit that refused a request, which takes effect when the service owner deploys it, independently of this installer.

Available for Windows x64 and macOS Apple Silicon (macOS 14.5 or later). Provider credentials remain runtime-only; trusted updater keys and the reviewed macOS app-signing identity are unchanged.
