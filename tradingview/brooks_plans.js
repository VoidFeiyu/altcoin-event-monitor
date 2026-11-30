'use strict';

const brooksStorageKey='alpha:brooks-plans:v1';
const brooksStatuses={pending:'等候开单',triggered:'已开单',target:'已止盈',stop:'已止损',cancelled:'失效',ambiguous:'同根顺序待核',gap:'失效'};

function readBrooksPlans(){
  try{
    const saved=JSON.parse(localStorage.getItem(brooksStorageKey)||'[]');
    return Array.isArray(saved)?saved.filter(p=>p&&typeof p.id==='string'&&typeof p.market==='string'&&
      ['long','short'].includes(p.side)&&Object.hasOwn(brooksStatuses,p.status)&&
      [p.entry,p.stop,p.target,p.signalAt,p.checked,p.interval].every(n=>Number.isFinite(n)&&n>0)):[];
  }catch{return [];}
}

function trackBrooksPlan(plan,points){
  const result={...plan};
  if(!['pending','triggered'].includes(result.status))return {plan:result,blocked:false};
  const d=plan.side==='long'?1:-1;
  const entry=d*plan.entry,stop=d*plan.stop,target=d*plan.target;
  for(const bar of points){
    if(bar.time<=result.checked)continue;
    if(bar.time!==result.checked+plan.interval||bar.gap)return {plan:result,blocked:true};
    if(bar.partial)return {plan:result,blocked:bar!==points.at(-1)};
    result.checked=bar.time;
    if(!(bar.trades>0))continue;
    const open=d*bar.open, high=d*(d===1?bar.high:bar.low), low=d*(d===1?bar.low:bar.high);
    let status='';
    if(result.status==='pending'){
      if(open<=stop||(high<entry&&low<=stop))status='cancelled';
      else if(open>=target)status='gap';
      else if(high>=entry){
        if(open<entry&&low<=stop)status='ambiguous';
        else{
          result.triggeredAt=bar.time;
          result.fill=d*Math.max(open,entry);
          result.status='triggered';
        }
      }
    }
    if(!status&&result.status==='triggered'){
      if(result.triggeredAt!==bar.time&&open<=stop)status='stop';
      else if(result.triggeredAt!==bar.time&&open>=target)status='target';
      else if(low<=stop&&high>=target)status='ambiguous';
      else if(low<=stop)status='stop';
      else if(high>=target)status='target';
    }
    if(status){result.status=status;result.statusAt=bar.time;break;}
  }
  return {plan:result,blocked:false};
}
