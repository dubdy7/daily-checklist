// Local-only API fixture. Push delivery is stubbed; CORS and auth use production code.
import {createServer} from 'node:http';
import {createService} from '../push-server/lib/service.js';
class MemoryStore{
 constructor(){this.values=new Map();this.version=0;}
 async getWithMetadata(key){const entry=this.values.get(key);return entry?structuredClone(entry):null;}
 async setJSON(key,data,condition={}){const old=this.values.get(key);if(condition.onlyIfNew&&old||condition.onlyIfMatch&&old?.etag!==condition.onlyIfMatch)return {modified:false};const etag='"'+(++this.version)+'"';this.values.set(key,{data:structuredClone(data),etag,metadata:{}});return {modified:true,etag};}
 async delete(key){this.values.delete(key);}
 list({prefix='',paginate=false}={}){const page={blobs:[...this.values.keys()].filter(key=>key.startsWith(prefix)).map(key=>({key}))};return paginate?{async *[Symbol.asyncIterator](){yield page;}}:Promise.resolve(page);}
}

const service=createService({
 store:new MemoryStore(),
 send:async()=>{},
 settings:{origin:'http://127.0.0.1:4173',enrollmentCode:'test-enrollment-code-1234',publicKey:Buffer.concat([Buffer.from([4]),Buffer.alloc(64,1)]).toString('base64url'),privateKey:'test-only-not-a-real-vapid-key'}
});
const server=createServer(async(incoming,outgoing)=>{
 try{
  const chunks=[];for await(const chunk of incoming)chunks.push(chunk);
  const request=new Request('http://127.0.0.1:4174'+incoming.url,{method:incoming.method,headers:incoming.headers,...(['GET','HEAD'].includes(incoming.method)?{}:{body:Buffer.concat(chunks)})});
  const response=await service.handle(request);
  outgoing.writeHead(response.status,Object.fromEntries(response.headers));
  outgoing.end(Buffer.from(await response.arrayBuffer()));
 }catch{outgoing.writeHead(500);outgoing.end('Fixture failed');}
});
server.listen(4174,'127.0.0.1');
