import { chromium } from 'playwright-core';
const chrome={
  darwin:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  win32:'C:/Program Files/Google/Chrome/Application/chrome.exe',
  linux:'/usr/bin/google-chrome'
};
const graphics=process.platform==='darwin'?['--use-angle=metal']:[];
export async function launch() {
  return chromium.launch({executablePath:process.env.CHROME_PATH||chrome[process.platform],headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--no-first-run','--enable-gpu',...graphics]});
}
if(process.argv[1].endsWith('browser.mjs')){
  let b = await launch(),p = await b.newPage();
  console.log(await p.evaluate(()=>{const gl=document.createElement('canvas').getContext('webgl2');return gl && gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}));await b.close();
}
