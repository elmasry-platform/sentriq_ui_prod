import http from "http"; import fs from "fs"; import path from "path"
const root=process.argv[2], port=Number(process.argv[3])
const types={".html":"text/html",".js":"text/javascript",".css":"text/css",".txt":"text/plain",".svg":"image/svg+xml",".png":"image/png",".json":"application/json",".woff2":"font/woff2"}
http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split("?")[0]);let f=path.join(root,p);if(fs.existsSync(f+".html"))f+=".html";else if(fs.existsSync(f)&&fs.statSync(f).isDirectory())f=path.join(f,"index.html");if(!fs.existsSync(f)&&fs.existsSync(f+".html"))f+=".html";if(!fs.existsSync(f)){f=path.join(root,"404.html");s.statusCode=404}
s.setHeader("content-type",types[path.extname(f)]||"application/octet-stream");fs.createReadStream(f).pipe(s)}).listen(port)
