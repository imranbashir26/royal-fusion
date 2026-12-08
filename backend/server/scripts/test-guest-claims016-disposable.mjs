// Reuse the existing owned PostgreSQL runner unchanged. No dotenv/live access.
import { nativeGroups } from './backend-test-selection.mjs'
const args=process.argv.slice(2)
const extra=['--production-pre','--input-style','--case']
if(args.some((v,i)=>i%2===0&&!['--pg-bin','--pg-module','--output',...extra].includes(v))||args.length%2)
  throw Error('Use documented owned-runner paths and optional production PRE/style/case')
const options=Object.fromEntries(args.reduce((a,value,i)=>i%2===0?[...a,[value,args[i+1]]]:a,[]))
const selected=options['--case']??'acceptance',style=options['--input-style']??'LF'
if(!['acceptance','reproduction','line-endings'].includes(selected)||!['LF','CRLF'].includes(style))throw Error('Invalid focused case or input style')
if(selected!=='acceptance'&&!options['--production-pre'])throw Error('Production PRE evidence is required for line-ending checks')
const allowed=/^(path|systemroot|comspec|windir|pathext|temp|tmp|localappdata|appdata|userprofile|home|homedrive|homepath|programfiles(?:\(x86\))?|programdata|psmodulepath|public)$/i
for(const key of Object.keys(process.env))if(!allowed.test(key))delete process.env[key]
if(options['--production-pre'])process.env.RF_GUESTCLAIM016_PRODUCTION_PRE=options['--production-pre']
process.env.RF_GUESTCLAIM016_INPUT_STYLE=style
process.env.RF_GUESTCLAIM016_MATRIX_MODE=selected
nativeGroups.guest_claim016=selected==='acceptance'?['guest-claims016-native.test.js']:['guest-claims016-line-endings-native.test.js']
const runnerArgs=args.filter((_,i)=>!extra.includes(args[i-i%2]))
process.argv=[process.argv[0],process.argv[1],'--selection','guest_claim016',...runnerArgs]
await import('./test-checked-v1-regressions-native.mjs')
