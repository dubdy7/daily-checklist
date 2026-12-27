import {service} from '../../lib/runtime.js';
export default async function handler(request,context){const result=await (await service(context)).dispatch();console.log('checklist_reminders',result);return Response.json(result);}
