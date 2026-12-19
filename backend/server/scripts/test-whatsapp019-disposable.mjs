// Fresh marker-checked native PG17 runner; scrub all provider/production settings.
const allowed = /^(path|systemroot|comspec|windir|pathext|temp|tmp|localappdata|appdata|userprofile|home|homedrive|homepath|programfiles(?:\(x86\))?|programdata|psmodulepath|public)$/i
for (const key of Object.keys(process.env)) if (!allowed.test(key)) delete process.env[key]
process.argv = [process.argv[0],process.argv[1],'--selection','whatsapp019',...process.argv.slice(2)]
await import('./test-checked-v1-regressions-native.mjs')
