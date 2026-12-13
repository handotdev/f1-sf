import {readFileSync,writeFileSync} from 'node:fs';
const sources=[
 ['Three.js','three/LICENSE'],
 ['meshoptimizer including the WebAssembly decoder bundled with Three.js','meshoptimizer/LICENSE.md'],
 ['Inter','@fontsource-variable/inter/LICENSE'],
 ['Anton','@fontsource/anton/LICENSE'],
 ['IBM Plex Mono','@fontsource/ibm-plex-mono/LICENSE']
];
const text=sources.map(([title,name])=>title+'\n'+'─'.repeat(63)+'\n'+readFileSync('node_modules/'+name,'utf8').trim()).join('\n\n\n');
writeFileSync('public/THIRD-PARTY.txt',text+'\n');
const own=['LICENSE','ASSETS.md'].map(file=>readFileSync(file,'utf8').trim());
writeFileSync('public/NOTICE.txt',own.join('\n\n')+'\n');
