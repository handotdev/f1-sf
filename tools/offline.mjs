/* Produce a portable, single-file edition from the exact production build.
   There are no external script, font, asset or video requests. */
import {readFileSync,writeFileSync,readdirSync,existsSync,statSync} from 'node:fs';
import {extname} from 'node:path';
const root='dist/';
const mime={
  '.svg':'image/svg+xml','.woff2':'font/woff2','.png':'image/png',
  '.jpg':'image/jpeg','.json':'application/json','.bin':'application/octet-stream','.mp4':'video/mp4','.mp3':'audio/mpeg'
};
const text=f=>readFileSync(root+f,'utf8');
const encoded=f=>readFileSync(root+f).toString('base64');
const data=f=>'data:'+mime[extname(f)]+';base64,'+encoded(f);
const assets=readdirSync(root+'assets');
const find=ext=>{
  const candidates=assets.filter(f=>extname(f)===ext);
  if(candidates.length!==1)throw new Error('Expected a single '+ext+' bundle');
  return 'assets/'+candidates[0];
};
let html=text('index.html');
const style=text(find('.css')).replace(/url\(\.\/([^)]+\.woff2)\)/g,(_,f)=>'url('+data('assets/'+f)+')');
const script=text(find('.js')).replace(/<\/script/gi,'<\\/script');
const license=[text('NOTICE.txt'),text('THIRD-PARTY.txt')].join('\n\n').replace(/<\/script/gi,'<\\/script');
html=html.replace(/<link rel="stylesheet".*?>/,()=>'<style>'+style+'</style>')
  .replace(/<script type="module".*?><\/script>/,'')
  .replace(/<noscript>.*?<\/noscript>/,'<noscript>Enable JavaScript to start the race and play the trailer.</noscript>')
  .replace('./mark.svg',()=>data('mark.svg'))
  .replace(/(?:\.\/)?assets\/(portrait|crossing|tablet|panorama)\.jpg/g,(_,f)=>data('assets/'+f+'.jpg'));
const preview=process.argv.includes('--preview');
const payloads=['apx07.bin','field.json','pacific.png','marin.png','slipstream.mp3'];
if(!preview)payloads.push('APEX.mp4');
const blobs=payloads.map(f=>{
  const filename='assets/'+f;
  if(!existsSync(root+filename))throw Error(filename+' missing. Finish the render before building the standalone file.');
  return '<script id="apex:'+f+'" type="'+mime[extname(f)]+'">'+encoded(filename)+'</script>';
});
html=html.replace('</body>',()=>blobs.join('\n')+'\n<script type="text/plain" id="notices">'+license+'</script>\n<script type="module">'+script+'</script>\n</body>');
const file=preview?'.work/preview.html':'APEX.html';
writeFileSync(file,html);
console.log('Created '+file+' • '+(statSync(file).size/1e6).toFixed(2)+' MB');
