import './deck.js';
const headers = {'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Content-Type':'application/json'};
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers});
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers});
 if(req.method!=='POST')return reply({error:'Method not allowed'},405);
 const bearer=req.headers.get('Authorization')||'';
 if(!/^Bearer [\w.-]+$/.test(bearer))return reply({error:'Please sign in first.'},401);
 try {
  const auth=await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/user`,{headers:{Authorization:bearer,apikey:Deno.env.get('SUPABASE_ANON_KEY')||''}});
  if(!auth.ok)return reply({error:'Your session has expired. Please sign in again.'},401);
  const user=await auth.json();if(!user.id || user.is_anonymous)return reply({error:'A member account is required.'},403);
  const input=await req.json();
  if(!['random','aggression','justice','leadership','protection'].includes(input.aspect)||!Number.isInteger(input.size)||input.size<40||input.size>50||typeof input.hero!=='string'||(input.owned!==null&&(!Array.isArray(input.owned)||input.owned.length>1000||input.owned.some((p:unknown)=>typeof p!=='string'))))return reply({error:'Invalid deck options.'},400);
  const rawPacks=input.packCards??[];if(!Array.isArray(rawPacks)||rawPacks.length>300||rawPacks.some((x:any)=>!x||typeof x.code!=='string'||!Number.isInteger(x.qty)||x.qty<1||x.qty>3))return reply({error:'Invalid custom pack cards.'},400);
  const response=await fetch('https://marvelcdb.com/api/public/cards/');if(!response.ok)throw Error('Could not load the MarvelCDB card database.');
  const all=await response.json();if(!Array.isArray(all)||!all.length)throw Error('MarvelCDB returned no cards.');
  const owned=input.owned===null?null:new Set(input.owned);
  let heroes=all.filter((c:any)=>c.type_code==='hero'&&c.card_set_code&&!c.duplicate_of_code&&(!owned||owned.has(c.pack_code)));
  const aspects=['aggression','justice','leadership','protection'];const byCode=new Map(all.map((c:any)=>[c.code,c]));const packAspects=new Set<string>();for(const item of rawPacks){const c:any=byCode.get(item.code);if(!c) return reply({error:`Custom pack card #${item.code} was not found.`},400);if(aspects.includes(c.faction_code))packAspects.add(c.faction_code);else if(c.faction_code!=='basic')return reply({error:`${c.name} cannot be included in a custom pack. Only Basic and standard aspect cards are supported.`},400)}if(packAspects.size>1)return reply({error:'The selected custom packs contain cards from more than one aspect. Choose packs with only one aspect.'},400);const aspect=packAspects.size?[...packAspects][0]:input.aspect==='random'?aspects[Math.floor(Math.random()*4)]:input.aspect;
  if(input.hero!=='random')heroes=heroes.filter((h:any)=>h.code===input.hero);else heroes.sort(()=>Math.random()-.5);
  let deck;let last='No supported hero could be assembled with the selected sets.';
  for(const hero of heroes){try{deck=(globalThis as any).DeckBuilder.build(all,hero,aspect,input.size,Math.random,owned,rawPacks);break}catch(e){last=(e as Error).message}}
  if(!deck)return reply({error:last},400);
  return reply({deck});
 }catch(e){return reply({error:(e as Error).message||'Deck generation failed.'},500)}
});
