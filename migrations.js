import {ETL_EXCLUDED} from './etl-plan.js';
// One-time opt-in for existing period plans, including restored old backups.
export function upgradePeriodPlans(state){
 let changed=false;
 for(const task of state.tasks)for(const version of task.versions){
  const p=version.plan;if(p?.kind!=='period'||p.rollover)continue;
  if(/^etl-2027-(math|physics|logic|writing|english)$/.test(task.id))p.excluded=[...new Set([...p.excluded,...ETL_EXCLUDED.filter(key=>key>=p.start)])].sort();
  p.rollover=true;changed=true;
 }
 return changed;
}
