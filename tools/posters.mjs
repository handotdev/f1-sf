// Render the first composition without UI for the WebGL loading and fallback view.
import {launch} from './browser.mjs';
import {writeFileSync} from 'node:fs';
const browser=await launch();
try{
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  await page.goto('http://127.0.0.1:5173/?movie');
  await page.waitForFunction(()=>window.apex);
  for (const [name,width,height] of [['crossing',1920,1200],['portrait',864,1760],['tablet',1140,1380],['panorama',2160,840]]){
    const data=await page.evaluate(({width,height})=>{
      apex.size(width,height,1);
      apex.hero(0);
      return document.querySelector('#track').toDataURL('image/jpeg',.911).split(',')[1];
    },{width,height});
    writeFileSync('public/assets/'+name+'.jpg',Buffer.from(data,'base64'));
  }
}finally{await browser.close()}
