import {service} from '../../lib/runtime.js';
export default async function handler(request,context){
 try{return await (await service(context)).handle(request);}catch{return Response.json({error:'알림 서버에 연결하지 못했습니다.'},{status:503,headers:{'Access-Control-Allow-Origin':process.env.APP_ORIGIN||'https://dubdy7.github.io','Cache-Control':'no-store'} });}
}
