function pct(x){if(x==null||isNaN(x))return '—';return Math.round(Math.max(0,Math.min(1,x))*100)+'%';}
function fmtNum(x){return Math.round(x).toLocaleString('en-US');}
function fmtSpeed(ms){if(ms>=10000){return {v:(ms/1000).toLocaleString('en-US',{maximumFractionDigits:0}),u:'km/s'};}return {v:fmtNum(ms),u:'m/s'};}
function setBar(id,x){const e=document.getElementById(id);if(!e)return;e.style.width=(x==null?0:Math.max(0,Math.min(1,x))*100)+'%';}
function connect(render){
  let es;
  const open=()=>{es=new EventSource('/events');es.onmessage=e=>{try{render(JSON.parse(e.data));}catch(err){console.error(err);}};
    es.onerror=()=>{es.close();render({status:'offline',source:'live',message:'Lost connection to the local ZG telemetry server. Is it still running?'});setTimeout(open,2000);};};
  open();
}
