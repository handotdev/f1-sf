import {defineConfig} from 'vite';

export default defineConfig({
  base:'./',
  server:{watch:{ignored:['**/.work/**','**/review/**','**/blender/**','**/APEX.html']}},
  plugins:[{
    name:'source-double-click',
    apply:'build',
    transformIndexHtml(html){return html.replace(/<script data-source-only>.*?<\/script>/,'')}
  }],
  build:{
    target:'es2022',
    modulePreload:false,
    chunkSizeWarningLimit:650,
    rollupOptions:{output:{inlineDynamicImports:true}},
  }
});
