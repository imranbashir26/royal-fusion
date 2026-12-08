// Focused local-only entry; existing owned PG runner and deadlines are unchanged.
import {nativeGroups} from './backend-test-selection.mjs'
const args=process.argv.slice(2),allowed=['--pg-bin','--pg-module','--output','--input-style']
if(args.length%2||args.some((v,i)=>i%2===0&&!allowed.includes(v)))throw Error('Use owned local --pg-bin, --pg-module, --output and optional --input-style')
const options=Object.fromEntries(args.reduce((items,v,i)=>i%2===0?[...items,[v,args[i+1]]]:items,[]))
const style=options['--input-style']??'LF'
if(!['LF','CRLF'].includes(style))throw Error('Invalid input style')
const os=/^(path|systemroot|comspec|windir|pathext|temp|tmp|localappdata|appdata|userprofile|home|homedrive|homepath|programfiles(?:\(x86\))?|programdata|psmodulepath|public)$/i
for(const key of Object.keys(process.env))if(!os.test(key))delete process.env[key]
process.env.RF_CONFIRM017_STYLE=style
nativeGroups.confirmation017=['confirmation017-native.test.js']
process.argv=[process.argv[0],process.argv[1],'--selection','confirmation017',...args.filter((_,i)=>args[i-i%2]!=='--input-style')]
await import('./test-checked-v1-regressions-native.mjs')
