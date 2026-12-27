// One-time opt-in for existing period plans, including restored old backups.
export function upgradePeriodPlans(state){
 let changed=false;
 for(const task of state.tasks)for(const version of task.versions){
  const p=version.plan;if(p?.kind!=='period'||p.rollover)continue;
  p.rollover=true;changed=true;
 }
 return changed;
}

