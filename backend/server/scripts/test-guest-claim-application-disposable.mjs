import {nativeGroups} from './backend-test-selection.mjs'
const args=process.argv.slice(2)
if(args.length%2||args.some((v,i)=>i%2===0&&!['--pg-bin','--pg-module','--output'].includes(v)))throw Error('Specify owned PostgreSQL binary/module/output paths only')
const allowed=/^(path|systemroot|comspec|windir|pathext|temp|tmp|localappdata|appdata|userprofile|home|homedrive|homepath|programfiles(?:\(x86\))?|programdata|psmodulepath|public)$/i
for(const key of Object.keys(process.env))if(!allowed.test(key))delete process.env[key]
nativeGroups.guest_claim_application=['guest-claim-application-native.test.js','customer-account.test.js']
process.argv=[process.argv[0],process.argv[1],'--selection','guest_claim_application',...args]
await import('./test-checked-v1-regressions-native.mjs')
