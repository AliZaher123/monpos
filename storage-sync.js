'use strict';
(() => {
  const allowed = new Set(['helpstoreProducts','helpstoreServices','helpstoreInventory','helpstoreSales','helpstoreExpenses','helpstoreConfig','helpstoreCategories','helpstoreUsers']);
  const seed = window.HelpStoreSeed || {};
  const original = {get:Storage.prototype.getItem,set:Storage.prototype.setItem,remove:Storage.prototype.removeItem};
  for(const key of window.HelpStoreHiddenKeys||[]){allowed.delete(key);original.remove.call(localStorage,key);}
  const queued = new Map(), running = new Set();
  const badge = document.createElement('div');
  badge.className = 'position-fixed bottom-0 end-0 m-2 px-2 py-1 small rounded bg-success text-white shadow';
  badge.setAttribute('role','status'); badge.setAttribute('aria-live','polite'); badge.textContent='Synchronisé';
  document.addEventListener('DOMContentLoaded',()=>document.body.appendChild(badge),{once:true});

  function cleanUsers(value) {
    try { const users=JSON.parse(value); return JSON.stringify(Array.isArray(users)?users.map(({username,role,isPrimaryAdmin})=>({username,role,isPrimaryAdmin:isPrimaryAdmin===true})):[]); }
    catch { return '[]'; }
  }
  function setStatus(message,error=false) {
    badge.textContent=message;badge.classList.toggle('bg-danger',error);badge.classList.toggle('bg-success',!error);
  }
  function enqueue(key,value,method='POST') {
    if(!allowed.has(key))return;
    queued.set(key,{key,value,method});setStatus('Synchronisation…');flush(key);
  }
  async function flush(key) {
    if(running.has(key))return;
    running.add(key);
    let rejectedMessage='';
    while(queued.has(key)) {
      const operation=queued.get(key);queued.delete(key);
      try {
        const response=await fetch('/api/data',{method:operation.method,headers:{'Content-Type':'application/json'},body:JSON.stringify({key:operation.key,value:operation.value}),cache:'no-store'});
        if(!response.ok) {
          let result={};
          try { result=await response.json(); } catch {}
          if(response.status===401) {
            rejectedMessage='Session expirée · reconnectez-vous.';
            location.href='/pulse-login-touch.html';
            break;
          }
          if(response.status===429||response.status>=500)throw new Error('sync_failed');
          if(!queued.has(key)) {
            try {
              const latest=await fetch('/api/data',{cache:'no-store'});
              if(latest.ok) {
                const data=(await latest.json()).data||{};
                if(Object.prototype.hasOwnProperty.call(data,key))apply(key,data[key]);
                else {
                  const oldValue=original.get.call(localStorage,key);
                  original.remove.call(localStorage,key);
                  window.dispatchEvent(new StorageEvent('storage',{key,oldValue,newValue:null,storageArea:localStorage,url:location.href}));
                }
              }
            } catch {}
          }
          rejectedMessage=result.error||'Modification refusée par le serveur.';
          continue;
        }
      } catch {
        if(!queued.has(key))queued.set(key,operation);
        setStatus('Hors ligne · nouvelle tentative…',true);
        break;
      }
    }
    running.delete(key);
    if(rejectedMessage)setStatus(rejectedMessage,true);
    else if(!queued.size)setStatus('Synchronisé');
  }
  function apply(key,value) {
    const oldValue=original.get.call(localStorage,key);
    if(oldValue===value)return;
    original.set.call(localStorage,key,value);
    window.dispatchEvent(new StorageEvent('storage',{key,oldValue,newValue:value,storageArea:localStorage,url:location.href}));
  }

  const existing={};
  for(let i=0;i<localStorage.length;i++){
    const key=localStorage.key(i);
    if(allowed.has(key))existing[key]=original.get.call(localStorage,key);
  }
  for(const key of allowed){
    if(Object.prototype.hasOwnProperty.call(seed,key))apply(key,seed[key]);
    else if(Object.prototype.hasOwnProperty.call(existing,key)){
      if(key==='helpstoreUsers')apply(key,cleanUsers(existing[key]));
      enqueue(key,existing[key]);
    }
  }
  Storage.prototype.setItem=function(key,value){
    const name=String(key),raw=String(value),stored=name==='helpstoreUsers'?cleanUsers(raw):raw;
    original.set.call(this,name,stored);enqueue(name,raw);
  };
  Storage.prototype.removeItem=function(key){const name=String(key);original.remove.call(this,name);enqueue(name,null,'DELETE');};

  async function pull(){
    try{
      const response=await fetch('/api/data',{cache:'no-store'});
      if(!response.ok)throw new Error('sync_failed');
      const result=await response.json();
      for(const [key,value] of Object.entries(result.data||{}))if(allowed.has(key)&&!queued.has(key))apply(key,value);
      if(!queued.size)setStatus('Synchronisé');
    }catch{setStatus('Hors ligne · nouvelle tentative…',true);}
    setTimeout(pull,5000);
  }
  window.HelpStoreFlush=async(timeout=10000)=>{const until=Date.now()+timeout;while(Date.now()<until){for(const key of queued.keys())flush(key);if(!queued.size&&!running.size)return true;await new Promise(resolve=>setTimeout(resolve,50));}return false;};
  window.HelpStoreStorageReady=window.HelpStoreFlush();
  setInterval(()=>{for(const key of queued.keys())flush(key);},3000);
  setTimeout(pull,5000);
})();
