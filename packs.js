/* Member-owned sets of cards that are added to generated decks. */
(function(){
 const dlg=document.getElementById('packs-dialog'),body=document.getElementById('packs-content'),options=document.getElementById('pack-options');
 if(!window.Member?.client){options.textContent='Sign in to use custom packs.';return}
 const client=Member.client, types=new Set(['ally','event','upgrade','support','resource','player_side_scheme']),aspects=new Set(['aggression','justice','leadership','protection']);
 let packs=[],selected=new Set(),loading=true,loadError='',currentUser=null,requestId=0,draft=null;
 const allowed=c=>c&&types.has(c.type_code)&&(['basic',...aspects].includes(c.faction_code))&&!c.card_set_code&&!c.card_set_type_name_code&&!c.linked_to_code&&!c.hidden&&!c.permanent&&Number(c.deck_limit)>0;
 function notify(text){const e=body.querySelector('.pack-message');if(e)e.textContent=text}
 function screen(html){body.innerHTML=`<button type="button" class="close account-close" aria-label="Close">×</button>${html}<p class="pack-message" role="status"></p>`;body.querySelector('.account-close').onclick=()=>dlg.close();if(!dlg.open)dlg.showModal()}
 function paintOptions(){
  if(loading){options.textContent='Loading your packs…';return}if(loadError){options.textContent=loadError;return}options.innerHTML='';
  if(!packs.length){options.textContent='No custom packs yet. Select Manage packs to create one.';return}
  for(const p of packs){
   const row=document.createElement('div');row.className='pack-option';
   const label=document.createElement('label'),box=document.createElement('input');box.type='checkbox';box.checked=selected.has(p.id);
   box.addEventListener('change',()=>{if(box.checked)selected.add(p.id);else selected.delete(p.id)});
   label.append(box,document.createTextNode(`${p.name} · ${p.cards.reduce((n,c)=>n+c.qty,0)} cards`));row.appendChild(label);
   const details=document.createElement('details');details.className='pack-preview';
   const summary=document.createElement('summary');summary.textContent='View cards';details.appendChild(summary);
   const list=document.createElement('ul');details.appendChild(list);
   function renderPreview(){
    list.replaceChildren();
    if(!all.length){const item=document.createElement('li');item.textContent='Card details are still loading. Open this list again shortly.';list.appendChild(item);return}
    for(const entry of p.cards){
     const item=document.createElement('li'),card=all.find(c=>c.code===entry.code);
     item.appendChild(document.createTextNode(`${entry.qty}× `));
     if(card){const button=document.createElement('button');button.type='button';button.className='pack-preview-card';button.textContent=card.name||'Unnamed card';button.onclick=()=>openCard(card);item.appendChild(button)}
     else item.appendChild(document.createTextNode('Card unavailable'));
     const info=document.createElement('small');info.textContent=` #${entry.code}${card?.pack_name?' · '+card.pack_name:''}`;item.appendChild(info);list.appendChild(item);
    }
    if(!p.cards.length){const item=document.createElement('li');item.textContent='No cards in this pack.';list.appendChild(item)}
   }
   details.addEventListener('toggle',()=>{if(details.open)renderPreview()});
   row.appendChild(details);options.appendChild(row);
  }
 }
 async function refresh(){
  const id=Member.user?.id,run=++requestId;if(!id){currentUser=null;packs=[];selected.clear();loading=false;loadError='';options.textContent='Sign in to use custom packs.';return}
  if(currentUser!==id){selected.clear();packs=[];currentUser=id}loading=true;loadError='';paintOptions();
  const {data,error}=await client.from('custom_packs').select('id,name,cards,created_at').order('created_at',{ascending:false});
  if(run!==requestId||Member.user?.id!==id)return;loading=false;if(error){loadError='Could not load custom packs: '+error.message;paintOptions();return}packs=data||[];selected=new Set([...selected].filter(x=>packs.some(p=>p.id===x)));paintOptions();
 }
 function cards(){if(loading)throw Error('Your custom packs are still loading. Please try again.');if(loadError)throw Error(loadError);return packs.filter(p=>selected.has(p.id)).flatMap(p=>p.cards.map(c=>({code:c.code,qty:c.qty})))}
 function list(){
  if(loading){screen('<h2>Custom packs</h2><p>Loading…</p>');return}if(loadError){screen(`<h2>Custom packs</h2><p>${esc(loadError)}</p><button class="exportbutton" id="retry-packs">Try again</button>`);body.querySelector('#retry-packs').onclick=async()=>{await refresh();list()};return}
  screen(`<h2>Custom packs</h2><p>Create reusable groups of Basic cards and cards from one aspect.</p><button type="button" class="generate" id="new-pack">Create pack</button><div id="pack-list"></div>`);
  body.querySelector('#new-pack').onclick=()=>edit();let node=body.querySelector('#pack-list');if(!packs.length){node.textContent='No packs yet.';return}
  for(const p of packs){const row=document.createElement('div');row.className='pack-list-row';row.innerHTML=`<span><strong>${esc(p.name)}</strong> · ${p.cards.reduce((n,c)=>n+c.qty,0)} cards</span><div class="pack-actions"><button type="button" class="exportbutton edit">Edit</button><button type="button" class="exportbutton delete">Delete</button></div>`;row.querySelector('.edit').onclick=()=>edit(p);row.querySelector('.delete').onclick=()=>confirmDelete(p);node.appendChild(row)}
 }
 function edit(pack){
  draft={id:pack?.id||null,name:pack?.name||'',cards:pack?.cards.map(c=>({...c}))||[]};
  screen(`<h2>${pack?'Edit':'Create'} custom pack</h2><label for="pack-name">Pack name</label><input type="text" id="pack-name" maxlength="100" value="${esc(draft.name)}"><label for="pack-search">Find cards</label><input type="search" id="pack-search" placeholder="Search by card name or number" autocomplete="off"><div class="pack-results" id="pack-results"></div><h3>Cards in this pack</h3><div id="pack-cards"></div><div class="pack-actions"><button type="button" class="generate" id="save-pack">Save pack</button><button type="button" class="exportbutton" id="back-packs">Back</button></div>`);
  const search=body.querySelector('#pack-search');search.oninput=results;body.querySelector('#save-pack').onclick=save;body.querySelector('#back-packs').onclick=list;draw();results();
 }
 function results(){
  let node=body.querySelector('#pack-results'),q=body.querySelector('#pack-search').value.trim().toLocaleLowerCase();node.innerHTML='';if(!q){node.textContent='Enter a card name or number to search.';return}if(!all.length){node.textContent='Card data is still loading.';return}
  const found=all.filter(c=>allowed(c)&&`${c.name||''} ${c.code||''} ${c.subname||''}`.toLocaleLowerCase().includes(q)).slice(0,30);if(!found.length){node.textContent='No eligible Basic or aspect cards found.';return}
  for(const c of found){let row=document.createElement('div');row.className='pack-result';row.innerHTML=`<span>${esc(c.name)} <small>#${esc(c.code)} · ${esc(c.faction_name||'Basic')} · ${esc(c.pack_name||'Unknown set')}</small></span><button type="button" class="exportbutton">Add</button>`;row.querySelector('button').onclick=()=>{let entry=draft.cards.find(x=>x.code===c.code);if(entry){if(entry.qty>=Math.min(Number(c.deck_limit),c.is_unique?1:3)){notify(`Maximum copies reached for ${c.name}.`);return}entry.qty++}else draft.cards.push({code:c.code,qty:1});draw()};node.appendChild(row)}
 }
 function draw(){let node=body.querySelector('#pack-cards');node.innerHTML='';if(!draft.cards.length){node.textContent='No cards added yet.';return}for(const item of draft.cards){const c=all.find(x=>x.code===item.code),row=document.createElement('div');row.className='pack-card-row';row.innerHTML=`<span>${esc(c?.name||'Unknown card')} <small>#${esc(item.code)}</small></span><label>Qty <input type="number" min="1" max="${Math.min(Number(c?.deck_limit)||3,c?.is_unique?1:3)}" value="${item.qty}" aria-label="Quantity for ${esc(c?.name||item.code)}"></label><button type="button" class="exportbutton">Remove</button>`;row.querySelector('input').onchange=e=>{item.qty=Number(e.target.value)};row.querySelector('button').onclick=()=>{draft.cards=draft.cards.filter(x=>x!==item);draw()};node.appendChild(row)}}
 async function save(){
  const name=body.querySelector('#pack-name').value.trim();if(!name){notify('Enter a pack name.');return}if(!draft.cards.length){notify('Add at least one card.');return}const factions=new Set();for(const item of draft.cards){let c=all.find(x=>x.code===item.code);if(!allowed(c)||!Number.isInteger(item.qty)||item.qty<1||item.qty>Math.min(Number(c?.deck_limit)||0,c?.is_unique?1:3)){notify(`Check the quantity and eligibility of card #${item.code}.`);return}if(aspects.has(c.faction_code))factions.add(c.faction_code)}if(factions.size>1){notify('A custom pack can contain only one aspect, plus Basic cards.');return}
  const payload={name,cards:draft.cards,updated_at:new Date().toISOString()};const saveButton=body.querySelector('#save-pack');saveButton.disabled=true;const query=draft.id?client.from('custom_packs').update(payload).eq('id',draft.id):client.from('custom_packs').insert(payload);const {error}=await query;saveButton.disabled=false;if(error){notify(error.message);return}await refresh();list();
 }
 function confirmDelete(pack){screen(`<h2>Delete custom pack?</h2><p>Delete ${esc(pack.name)}? Saved decks will not be changed.</p><div class="pack-actions"><button class="generate" id="delete-confirm">Delete pack</button><button class="exportbutton" id="delete-cancel">Cancel</button></div>`);body.querySelector('#delete-cancel').onclick=list;body.querySelector('#delete-confirm').onclick=async()=>{let {error}=await client.from('custom_packs').delete().eq('id',pack.id);if(error){notify(error.message);return}selected.delete(pack.id);await refresh();list()}}
 document.getElementById('manage-packs').onclick=()=>{if(!Member.user){Member.open();return}list()};window.CustomPacks={cards,refresh};
 client.auth.onAuthStateChange(()=>setTimeout(refresh,0));client.auth.getSession().then(()=>setTimeout(refresh,0));
})();
