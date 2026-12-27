import {service} from '../../lib/runtime.js';
export default async function handler(){const result=await service().dispatch();console.log('checklist_reminders',result);return Response.json(result);}
