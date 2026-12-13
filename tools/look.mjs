import {launch} from './browser.mjs';
import {writeFileSync} from 'node:fs';
const [name='first',expr='apex.hero()',w='1440',h='900',query='?movie']=process.argv.slice(2);
const browser=await launch();
try {
  let page=await browser.newPage({viewport:{width:+w,height:+h}});
  page.on('console',msg=>{if(msg.type()!=='debug')console.log(msg.text())});
  page.on('pageerror',e=>console.log(e.stack));
  await page.goto((process.env.URL||'http://127.0.0.1:5173/')+query);
  await page.waitForFunction(()=>!!window.apex,undefined,{timeout:15000});
  await page.evaluate(()=>document.fonts.ready);
  console.log('render',await page.evaluate(expr));
  await page.screenshot({path:'review/'+name+'.png',animations:'disabled'});
} finally {await browser.close()}
