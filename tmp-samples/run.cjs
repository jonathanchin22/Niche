
const fs=require("fs"),path=require("path"),http=require("http"),esbuild=require("esbuild"),{chromium}=require("@playwright/test")
const R=path.resolve(__dirname,".."),A=R+"/apps/boba/src"
const VARIANTS={
 now:{},
 A:{v:{clean:1,top:110,soft:"#8fae80",gap:[6,4]},css:""},
 B:{v:{clean:1,top:110,hoodFrom:13.2,gap:[6,4]},css:""},
 C:{v:{clean:1,top:110,hoodFrom:13.2,gap:[14,12],bareGroups:1},css:".pm-name{font-size:11.5px;font-weight:500}"},
 D:{v:{clean:1,top:110,soft:"#8fae80",gap:[14,12],bareGroups:1},css:".pm-name{font-size:11.5px;font-weight:500}"},
}
const fix={name:"alias",setup(b){const m={"next/navigation":"/nav.ts","next/link":"/link.tsx","@niche/auth/client":"/auth.ts"}
 b.onResolve({filter:/^(next\/(navigation|link)|@niche\/auth\/client)$/},a=>({path:__dirname+m[a.path]}))
 b.onResolve({filter:/^@\//},a=>{const p=A+a.path.slice(1);for(const e of[".tsx",".ts","/index.ts"])if(fs.existsSync(p+e))return{path:p+e}})
 b.onResolve({filter:/^@niche\/(database|shared-types|analytics)$/},a=>({path:R+"/packages/"+a.path.slice(7)+"/src/index.ts"}))
 b.onResolve({filter:/^@niche\/ui\//},a=>({path:R+"/packages/ui/src/"+a.path.slice(10)+"/index.ts"}))}}
;(async()=>{
 await esbuild.build({entryPoints:[__dirname+"/main.tsx"],bundle:true,outfile:__dirname+"/out/app.js",format:"iife",jsx:"automatic",plugins:[fix],define:{"process.env.NODE_ENV":'"production"',"process.env":"{}"},nodePaths:[R+"/apps/boba/node_modules",R+"/packages/ui/node_modules",R+"/packages/database/node_modules"],loader:{".json":"json"},logLevel:"warning"})
 const css=fs.readFileSync(A+"/app/globals.css","utf8").replace(/@tailwind[^;]*;/g,"")
 const page=(k)=>{const V=VARIANTS[k];return `<!DOCTYPE html><meta charset=utf-8><meta name=viewport content="width=device-width"><link rel=stylesheet href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=DM+Serif+Display:ital@0;1&family=Nanum+Pen+Script&display=block"><link rel=stylesheet href=app.css><style>${css}*{--nf-hand:"Nanum Pen Script";--nf-display:"DM Serif Display";--nf-ui:"DM Sans"}${V.css||""}.maplibregl-ctrl-attrib{display:none}</style><div id=r></div><script>V=${JSON.stringify(V.v||{})};AT={lat:33.6935,lng:-117.7857,zoom:11.78}</script><script src=app.js></script>`}
 const s=http.createServer((q,r)=>{const u=q.url.slice(1);if(VARIANTS[u]){r.setHeader("content-type","text/html");return r.end(page(u))}try{r.setHeader("content-type",u.endsWith("css")?"text/css":"text/javascript");r.end(fs.readFileSync(__dirname+"/out/"+u))}catch{r.statusCode=404;r.end()}}).listen(8130)
 const b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-webgl","--ignore-gpu-blocklist","--enable-unsafe-swiftshader"]})
 for(const k of Object.keys(VARIANTS)){const c=await b.newContext({viewport:{width:390,height:661},deviceScaleFactor:2});const p=await c.newPage();p.on("pageerror",e=>console.log("PAGEERR",e.message));p.on("console",m=>m.type()==="error"&&console.log("CONSOLE",m.text().slice(0,200)));await p.goto("http://localhost:8130/"+k);await p.waitForTimeout(11000);console.log("NAMES",k,await p.evaluate(()=>[...document.querySelectorAll(".pm-name")].filter(e=>e.dataset.side).length));const j=(await p.screenshot({type:"jpeg",quality:82})).toString("base64");for(let i=0;i<j.length;i+=3000)console.log(`IMG|${k}|${j.slice(i,i+3000)}`);await c.close()}
 await b.close();s.close();console.log("END")
})().catch(e=>{console.error("FAILED",e);process.exit(1)})
