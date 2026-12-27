/* Member-owned sets of cards that are added to generated decks. */
(function(){
 const dlg=document.getElementById('packs-dialog'),body=document.getElementById('packs-content'),options=document.getElementById('pack-options');
 if(!window.Member?.client){options.textContent='Sign in to use custom packs.';return}
 const client=Member.client, types=new Set(['ally','event','upgrade','support','resource','player_side_scheme']),aspects=new Set(['aggression','justice','leadership','protection']);
 let packs=[],selected=new Set(),loading=true,loadError='',currentUser=null,requestId=0,draft=null;
 const allowed=c=>c&&types.has(c.type_code)&&(['basic',...aspects].includes(c.faction_code))&&!c.card_set_code&&!c.card_set_type_name_code&&!c.linked_to_code&&!c.hidden&&!c.permanent&&Number(c.deck_limit)>0;
 function notify(text){const e=body.querySelector('.pack-message');if(e)e.textContent=text}
 function screen(html,editing=false){
  body.classList.toggle('pack-editing',editing);
  const close='<button type="button" class="close account-close" aria-label="Close">×</button>';
  const message='<p class="pack-message" role="status" aria-live="polite"></p>';
  body.innerHTML=editing
   ? `<div class="pack-editor-main">${close}${html}</div><footer class="pack-editor-footer">${message}<div class="pack-actions"><button type="button" class="generate" id="save-pack">Save pack</button><button type="button" class="exportbutton" id="back-packs">Back</button></div></footer>`
   : `${close}${html}${message}`;
  body.querySelector('.account-close').onclick=()=>dlg.close();if(!dlg.open)dlg.showModal();
 }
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
  draft=null;
  if(loading){screen('<h2>Custom packs</h2><p>Loading…</p>');return}if(loadError){screen(`<h2>Custom packs</h2><p>${esc(loadError)}</p><button class="exportbutton" id="retry-packs">Try again</button>`);body.querySelector('#retry-packs').onclick=async()=>{await refresh();list()};return}
  screen(`<h2>Custom packs</h2><p>Create reusable groups of Basic cards and cards from one aspect.</p><button type="button" class="generate" id="new-pack">Create pack</button><div id="pack-list"></div>`);
  body.querySelector('#new-pack').onclick=()=>edit();let node=body.querySelector('#pack-list');if(!packs.length){node.textContent='No packs yet.';return}
  for(const p of packs){const row=document.createElement('div');row.className='pack-list-row';row.innerHTML=`<span><strong>${esc(p.name)}</strong> · ${p.cards.reduce((n,c)=>n+c.qty,0)} cards</span><div class="pack-actions"><button type="button" class="exportbutton edit">Edit</button><button type="button" class="exportbutton delete">Delete</button></div>`;row.querySelector('.edit').onclick=()=>edit(p);row.querySelector('.delete').onclick=()=>confirmDelete(p);node.appendChild(row)}
 }
 function optionMarkup(field,label){
  const values=new Map();for(const c of all.filter(allowed)){let key=c[field+'_code'],name=c[field+'_name'];if(key)values.set(String(key),name||key)}
  return `<option value="">All ${label}</option>`+[...values].sort((a,b)=>a[1].localeCompare(b[1])).map(([v,n])=>`<option value="${esc(v)}">${esc(n)}</option>`).join('');
 }
 function edit(pack,initialCard){
  draft={id:pack?.id||null,name:pack?.name||'',cards:pack?.cards.map(c=>({...c}))||[]};
  if(initialCard)draft.cards.push({code:initialCard.code,qty:1});
  const costs=[...new Set(all.filter(allowed).filter(c=>c.cost!==null&&c.cost!==undefined&&c.cost!=='').map(c=>String(c.cost)))].sort((a,b)=>Number(a)-Number(b));
  screen(`<h2>${pack?'Edit':'Create'} custom pack</h2><label for="pack-name">Pack name</label><input type="text" id="pack-name" maxlength="100" value="${esc(draft.name)}"><div class="pack-builder-layout"><section class="pack-browser"><h3>Find cards</h3><label for="pack-search">Card name or number</label><input type="search" id="pack-search" placeholder="Search by name or card number" autocomplete="off"><div class="pack-filters"><label>Type<select id="pack-type">${optionMarkup('type','types')}</select></label><label>Aspect<select id="pack-aspect">${optionMarkup('faction','aspects')}</select></label><label>Set<select id="pack-set">${optionMarkup('pack','sets')}</select></label><label>Cost<select id="pack-cost"><option value="">Any cost</option>${costs.map(n=>`<option value="${esc(n)}">${esc(n)}</option>`).join('')}</select></label></div><p class="collection-help" id="pack-aspect-hint" aria-live="polite"></p><p class="pack-search-count" id="pack-count" aria-live="polite"></p><div class="pack-results" id="pack-results"></div></section><section class="pack-selection"><h3>Cards in this pack</h3><p class="collection-help">Select a card name to see its full details.</p><div id="pack-cards"></div></section></div>`,true);
  body.querySelector('#pack-search').oninput=results;for(const id of ['pack-type','pack-aspect','pack-set','pack-cost'])body.querySelector('#'+id).onchange=results;
  body.querySelector('#save-pack').onclick=save;body.querySelector('#back-packs').onclick=list;draw();
 }
 function addDraft(c){
  if(!allowed(c)){notify('This card cannot be included in a custom pack.');return false}
  const chosen=new Set(draft.cards.map(x=>all.find(y=>y.code===x.code)?.faction_code).filter(x=>aspects.has(x)));
  if(aspects.has(c.faction_code)&&chosen.size&&!chosen.has(c.faction_code)){notify('A custom pack can contain only one aspect, plus Basic cards.');return false}
  let entry=draft.cards.find(x=>x.code===c.code);if(entry){if(entry.qty>=Math.min(Number(c.deck_limit),c.is_unique?1:3)){notify(`Maximum copies reached for ${c.name}.`);return false}entry.qty++}else draft.cards.push({code:c.code,qty:1});draw();notify(`Added ${c.name}.`);return true;
 }
 function packAspects(){
  return new Set(draft.cards.map(item=>all.find(card=>card.code===item.code)?.faction_code).filter(faction=>aspects.has(faction)));
 }
 function results(){
  const chosen=packAspects(),selector=body.querySelector('#pack-aspect');
  for(const option of selector.options)option.disabled=!!option.value&&option.value!=='basic'&&chosen.size>0&&!chosen.has(option.value);
  if(selector.selectedOptions[0]?.disabled)selector.value='';
  const hint=body.querySelector('#pack-aspect-hint');
  hint.textContent=chosen.size?`Showing Basic cards and ${[...chosen].map(x=>x.charAt(0).toUpperCase()+x.slice(1)).join(', ')} cards already used in this pack.`:'Choose any one aspect for this pack; Basic cards are always available.';
  const node=body.querySelector('#pack-results'),count=body.querySelector('#pack-count'),q=body.querySelector('#pack-search').value.trim().toLocaleLowerCase().replace(/^#/,''),type=body.querySelector('#pack-type').value,aspect=selector.value,set=body.querySelector('#pack-set').value,cost=body.querySelector('#pack-cost').value;node.innerHTML='';
  if(!all.length){count.textContent='Card data is still loading.';return}
  const found=all.filter(c=>allowed(c)&&(chosen.size===0||c.faction_code==='basic'||chosen.has(c.faction_code))&&(!q||`${c.name||''} ${c.code||''} ${c.subname||''}`.toLocaleLowerCase().includes(q))&&(!type||c.type_code===type)&&(!aspect||c.faction_code===aspect)&&(!set||c.pack_code===set)&&(!cost||(c.cost!==null&&c.cost!==undefined&&String(c.cost)===cost))).sort((a,b)=>(a.name||'').localeCompare(b.name||''));count.textContent=`${found.length} cards found${found.length>30?' · showing first 30; refine your filters':''}`;
  if(!found.length){node.textContent='No eligible Basic or aspect cards match these filters.';return}
  for(const c of found.slice(0,30)){let row=document.createElement('div');row.className='pack-result';row.innerHTML=`${image(c)?`<img class="pack-result-image" src="${esc(image(c))}" alt="" loading="lazy" data-fallback="${esc(fallbackImage(c))}" onerror="imageError(this)">`:''}<span><button type="button" class="pack-preview-card pack-detail">${esc(c.name)}</button> <small>#${esc(c.code)} · ${esc(c.type_name||'Card')} · ${esc(c.faction_name||'Basic')} · ${esc(c.pack_name||'Unknown set')} · ${c.cost_star?'Cost X':c.cost!==null&&c.cost!==undefined?'Cost '+esc(c.cost):'No cost'}</small><span class="pack-result-resources">${resourceIcons(c)}</span></span><button type="button" class="exportbutton add-result">Add</button>`;row.querySelector('.pack-detail').onclick=()=>openCard(c);row.querySelector('.add-result').onclick=()=>addDraft(c);node.appendChild(row)}
 }

 function draw(){let node=body.querySelector('#pack-cards');node.innerHTML='';if(!draft.cards.length){node.textContent='No cards added yet.';results();return}for(const item of draft.cards){const c=all.find(x=>x.code===item.code),row=document.createElement('div');row.className='pack-card-row';row.innerHTML=`<span><button type="button" class="pack-preview-card pack-detail">${esc(c?.name||'Unknown card')}</button> <small>#${esc(item.code)}${c?.pack_name?' · '+esc(c.pack_name):''}${c?.type_name?' · '+esc(c.type_name):''}</small></span><label>Qty <input type="number" min="1" max="${Math.min(Number(c?.deck_limit)||3,c?.is_unique?1:3)}" value="${item.qty}" aria-label="Quantity for ${esc(c?.name||item.code)}"></label><button type="button" class="exportbutton remove-pack-card">Remove</button>`;row.querySelector('.pack-detail').onclick=()=>{if(c)openCard(c)};row.querySelector('input').onchange=e=>{item.qty=Number(e.target.value)};row.querySelector('.remove-pack-card').onclick=()=>{draft.cards=draft.cards.filter(x=>x!==item);draw()};node.appendChild(row)}results()}
 async function save(){
  const name=body.querySelector('#pack-name').value.trim();if(!name){notify('Enter a pack name.');return}if(!draft.cards.length){notify('Add at least one card.');return}const factions=new Set();for(const item of draft.cards){let c=all.find(x=>x.code===item.code);if(!allowed(c)||!Number.isInteger(item.qty)||item.qty<1||item.qty>Math.min(Number(c?.deck_limit)||0,c?.is_unique?1:3)){notify(`Check the quantity and eligibility of card #${item.code}.`);return}if(aspects.has(c.faction_code))factions.add(c.faction_code)}if(factions.size>1){notify('A custom pack can contain only one aspect, plus Basic cards.');return}
  const payload={name,cards:draft.cards,updated_at:new Date().toISOString()};const saveButton=body.querySelector('#save-pack');saveButton.disabled=true;const query=draft.id?client.from('custom_packs').update(payload).eq('id',draft.id):client.from('custom_packs').insert(payload);const {error}=await query;saveButton.disabled=false;if(error){notify(error.message);return}await refresh();list();
 }
 async function addFromCard(card){
  if(!Member.user){Member.open();return}if(!allowed(card))return;
  if(dlg.open&&draft&&body.querySelector('#pack-name')){addDraft(card);return}
  await refresh();if(loadError){screen(`<h2>Add to pack</h2><p>${esc(loadError)}</p>`);return}
  screen(`<h2>Add ${esc(card.name)} to a pack</h2><p>Choose one of your packs, or create a new one.</p><div id="pack-pick-list"></div><button class="generate" type="button" id="pack-pick-new">Create a new pack</button>`);
  body.querySelector('#pack-pick-new').onclick=()=>edit(null,card);const target=body.querySelector('#pack-pick-list');
  if(!packs.length)target.textContent='You have no packs yet.';
  for(const pack of packs){let row=document.createElement('div');row.className='pack-list-row';row.innerHTML=`<span><strong>${esc(pack.name)}</strong> · ${pack.cards.reduce((n,c)=>n+c.qty,0)} cards</span><button type="button" class="exportbutton">Add card</button>`;row.querySelector('button').onclick=async()=>{
   const entries=pack.cards.map(x=>({...x})),existing=entries.find(x=>x.code===card.code),max=Math.min(Number(card.deck_limit),card.is_unique?1:3);
   if(existing&&existing.qty>=max){notify(`Maximum copies reached for ${card.name}.`);return}
   const factions=new Set(entries.map(x=>all.find(c=>c.code===x.code)?.faction_code).filter(x=>aspects.has(x)));if(aspects.has(card.faction_code)&&factions.size&&!factions.has(card.faction_code)){notify('This pack already contains cards from another aspect.');return}
   if(existing)existing.qty++;else entries.push({code:card.code,qty:1});const b=row.querySelector('button');b.disabled=true;
   const {error}=await client.from('custom_packs').update({cards:entries,updated_at:new Date().toISOString()}).eq('id',pack.id);b.disabled=false;if(error){notify(error.message);return}await refresh();notify(`${card.name} added to ${pack.name}.`);b.disabled=true;
  };target.appendChild(row)}
 }
 function confirmDelete(pack){screen(`<h2>Delete custom pack?</h2><p>Delete ${esc(pack.name)}? Saved decks will not be changed.</p><div class="pack-actions"><button class="generate" id="delete-confirm">Delete pack</button><button class="exportbutton" id="delete-cancel">Cancel</button></div>`);body.querySelector('#delete-cancel').onclick=list;body.querySelector('#delete-confirm').onclick=async()=>{let {error}=await client.from('custom_packs').delete().eq('id',pack.id);if(error){notify(error.message);return}selected.delete(pack.id);await refresh();list()}}
 document.getElementById('manage-packs').onclick=()=>{if(!Member.user){Member.open();return}list()};window.CustomPacks={cards,refresh,canAdd:allowed,addFromCard};
 client.auth.onAuthStateChange(()=>setTimeout(refresh,0));client.auth.getSession().then(()=>setTimeout(refresh,0));
})();
