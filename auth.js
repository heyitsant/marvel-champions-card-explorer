/* GitHub Pages member accounts. The publishable key is safe for use in a browser. */
(function(){
 const url='https://otmuwqpbmrotaespmuma.supabase.co';
 const key='sb_publishable_tL9IrU9N4UPtSgA6EbtA4w_dzfYyxJj';
 const dlg=document.getElementById('account-dialog'),content=document.getElementById('account-content'),button=document.getElementById('account-button');
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 if(!window.supabase){button.textContent='Sign-in unavailable';button.disabled=true;window.Member={ready:true,user:null,open:()=>alert('Sign-in is unavailable. Please refresh the page.')};return}
 const client=window.supabase.createClient(url,key); let initialHash=location.hash; let passwordFlow=/type=(invite|recovery)/.test(initialHash);let authReady=false;
 const M=window.Member={client,user:null,ready:false,open,save,list};
 function close(){dlg.close()}
 function screen(html){content.innerHTML='<button type="button" class="close account-close" aria-label="Close">×</button>'+html;content.querySelector('.account-close').onclick=close;if(!dlg.open)dlg.showModal()}
 function message(text){content.querySelector('.account-message').textContent=text}
 function open(){if(M.user&&!passwordFlow){screen(`<h2>Member account</h2><p>Signed in as ${esc(M.user.email)}</p><button class="generate" id="sign-out" type="button">Sign out</button><p class="account-message"></p>`);content.querySelector('#sign-out').onclick=async()=>{const {error}=await client.auth.signOut();if(error)message(error.message);else{close();location.hash='#search'}};return}
 screen('<h2>Member sign in</h2><p>Accounts are available by invitation.</p><form id="login-form"><label for="email">Email</label><input id="email" type="email" autocomplete="email" required><label for="password">Password</label><input id="password" type="password" autocomplete="current-password" required><button class="generate" type="submit">Sign in</button></form><button class="linkbutton" id="forgot" type="button">Forgot password?</button><p class="account-message" role="status"></p>');
 content.querySelector('#login-form').onsubmit=async e=>{e.preventDefault();message('Signing in…');const {error}=await client.auth.signInWithPassword({email:content.querySelector('#email').value.trim(),password:content.querySelector('#password').value});if(error)message(error.message);else close()};
 content.querySelector('#forgot').onclick=async()=>{let email=content.querySelector('#email').value.trim();if(!email){message('Enter your email address first.');return}let {error}=await client.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});message(error?error.message:'If an account exists for that email, a password reset link has been sent.')};
 }
 function setPassword(){screen('<h2>Set your password</h2><p>Choose a password to finish setting up your account.</p><form id="password-form"><label for="new-password">New password</label><input id="new-password" type="password" minlength="8" autocomplete="new-password" required><button class="generate">Save password</button></form><p class="account-message" role="status"></p>');content.querySelector('#password-form').onsubmit=async e=>{e.preventDefault();const {error}=await client.auth.updateUser({password:content.querySelector('#new-password').value});if(error)message(error.message);else{passwordFlow=false;message('Password saved. You can now use the deck builder.');setTimeout(close,1400)}}}
 async function save(deck){if(!M.user){open();return}screen(`<h2>Save deck</h2><form id="save-form"><label for="deck-name">Deck name</label><input id="deck-name" maxlength="100" required value="${esc(deck.hero.name+' · '+deck.aspect)}"><label for="deck-note">Notes</label><textarea id="deck-note" maxlength="4000" rows="4"></textarea><label><input type="checkbox" id="deck-public"> Share with signed-in members</label><button class="generate">Save deck</button></form><p class="account-message" role="status"></p>`);content.querySelector('#save-form').onsubmit=async e=>{e.preventDefault();let {error}=await client.from('saved_decks').insert({name:content.querySelector('#deck-name').value.trim(),note:content.querySelector('#deck-note').value,is_public:content.querySelector('#deck-public').checked,deck});if(error)message(error.message);else{message('Deck saved.');setTimeout(close,1000)}}}
 let savedView='mine', listVersion=0;
 document.querySelectorAll('[data-deck-view]').forEach(button=>button.addEventListener('click',()=>{
  savedView=button.dataset.deckView;
  document.querySelectorAll('[data-deck-view]').forEach(item=>item.setAttribute('aria-pressed',String(item===button)));
  list();
 }));
 async function list(){
  const root=document.getElementById('saved-list');if(!M.user)return;
  const userId=M.user.id,view=savedView,version=++listVersion;
  root.textContent='Loading decks…';
  const {data,error}=await client.from('saved_decks').select('*').order('created_at',{ascending:false});
  if(version!==listVersion||M.user?.id!==userId||savedView!==view)return;
  if(error){root.textContent=error.message;return}
  const visible=data.filter(row=>view==='mine'?row.owner_id===userId:row.owner_id!==userId&&row.is_public===true);
  if(!visible.length){root.textContent=view==='mine'?'You have no saved decks yet. Generate a deck and select Save deck.':'No decks have been shared by other members yet.';return}
  root.innerHTML='';for(const row of visible){let own=row.owner_id===M.user.id;let el=document.createElement('article');el.className='saved-card';el.innerHTML=`<h3>${esc(row.name)}</h3><p>${esc(row.deck?.hero?.name||'Hero')} · ${esc(row.deck?.aspect||'')} · ${row.is_public?(own?'Shared with members':'Shared by another member'):'Private'}${own?' · Your deck':''}</p><p class="saved-note">${esc(row.note)}</p><div class="saved-actions"><button class="exportbutton view" type="button">View deck</button>${own?'<button class="exportbutton edit" type="button">Edit details</button> <button class="exportbutton delete" type="button">Delete</button>':''}</div><p class="account-message" role="status"></p>`;root.appendChild(el);el.querySelector('.view').onclick=()=>window.renderSavedDeck(row.deck);if(own){el.querySelector('.edit').onclick=()=>edit(row);el.querySelector('.delete').onclick=()=>confirmDelete(row)}}
 }
 function edit(row){screen(`<h2>Edit deck</h2><form id="edit-form"><label for="edit-name">Deck name</label><input id="edit-name" maxlength="100" required value="${esc(row.name)}"><label for="edit-note">Notes</label><textarea id="edit-note" maxlength="4000" rows="4">${esc(row.note)}</textarea><label><input id="edit-public" type="checkbox" ${row.is_public?'checked':''}> Share with signed-in members</label><button class="generate">Save changes</button></form><p class="account-message" role="status"></p>`);content.querySelector('#edit-form').onsubmit=async e=>{e.preventDefault();const {error}=await client.from('saved_decks').update({name:content.querySelector('#edit-name').value.trim(),note:content.querySelector('#edit-note').value,is_public:content.querySelector('#edit-public').checked,updated_at:new Date().toISOString()}).eq('id',row.id);if(error)message(error.message);else{close();list()}}}
 function confirmDelete(row){screen(`<h2>Delete deck?</h2><p>Delete ${esc(row.name)} permanently?</p><button class="generate" id="confirm-delete">Delete deck</button> <button class="exportbutton" id="cancel-delete">Cancel</button><p class="account-message" role="status"></p>`);content.querySelector('#cancel-delete').onclick=close;content.querySelector('#confirm-delete').onclick=async()=>{const {error}=await client.from('saved_decks').delete().eq('id',row.id);if(error)message(error.message);else{close();list()}}}
 button.onclick=open;
 client.auth.onAuthStateChange((event,session)=>{M.user=session?.user||null;M.ready=true;button.textContent=M.user?'My account':'Sign in';if(event==='PASSWORD_RECOVERY')passwordFlow=true;setTimeout(()=>{if(passwordFlow&&M.user)setPassword();else if(typeof showArea==='function')showArea()},0)});
 client.auth.getSession().then(({data})=>{M.user=data.session?.user||null;M.ready=true;button.textContent=M.user?'My account':'Sign in';if(passwordFlow&&M.user)setPassword();else if(typeof showArea==='function')showArea()});
})();
