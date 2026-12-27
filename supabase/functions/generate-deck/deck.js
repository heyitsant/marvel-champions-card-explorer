/* Randomised standard deck suggestions. A conservative card pool is used. */
(function(global){
const eligibleTypes=new Set(['ally','event','upgrade','support','resource','player_side_scheme']);
const normalize=x=>String(x||'').trim().toLowerCase().replace(/\s+/g,' ');
const identityKey=c=>normalize(c.real_name||c.name)+(c.is_unique?'|'+normalize(c.subname):'');
const shuffle=(items,rng=Math.random)=>{const a=items.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const permanent=c=>c.permanent===true || /\bpermanent\b/i.test(String(c.real_text||c.text||'').replace(/<[^>]*>/g,' '));
const fixed=c=>!permanent(c)||c.cost!==null&&c.cost!==undefined&&c.cost!=='';
function hasRequirements(c){const v=c.deck_requirements;return !!v&&(Array.isArray(v)?v.length:typeof v==='object'?Object.keys(v).length:String(v)!=='[]'&&String(v)!=='{}')}
// Static identity restrictions only: in-game state and gained traits can change.
function identityContext(hero,other){
 const names=new Set([hero.name,hero.real_name,hero.subname,other.name,other.real_name,other.subname].map(normalize).filter(Boolean));
 if(names.has('luke cage')||names.has('power man')){names.add('luke cage');names.add('power man')}
 const traitName=x=>normalize(x).replace(/\.$/,'');
 const traits=card=>new Set(String(card.real_traits||card.traits||'').replace(/<[^>]*>/g,'').split(/\.\s+|\.$/).map(traitName).filter(Boolean));
 const heroTraits=traits(hero),otherTraits=traits(other);
 return {names,heroTraits,otherTraits,identityTraits:new Set([...heroTraits,...otherTraits]),hero,other};
}
function identityCompatible(card,context){
 const text=String(card.real_text||card.text||'').replace(/<[^>]*>/g,' ');
 const team=/\bteam[\s-]*up\s*\(([^)]+)\)/ig;let match;
 while((match=team.exec(text))){const names=match[1].split(/\s*,\s*|\s+and\s+/i).map(normalize).filter(Boolean);if(!names.length||!names.some(n=>context.names.has(n)))return false}
 if(/\bteam[\s-]*up\b/i.test(text)&&!/\bteam[\s-]*up\s*\(/i.test(text))return false;
 const restrictions=text.match(/\bplay\s+only\s+if\s+(?:your\s+(?:identity|hero|alter[- ]ego)\b|you\s+(?:have|are)\b)[^\n]*/ig)||[];
 for(const line of restrictions){
  if(/\btrait\b/i.test(line)){
   const marked=[...line.matchAll(/\[\[([^\]]+)\]\]/g)].map(m=>normalize(m[1]).replace(/\.$/,''));
   if(!marked.length)return false;
   const target=/your\s+hero\b/i.test(line)?context.heroTraits:/your\s+alter[- ]ego\b/i.test(line)?context.otherTraits:context.identityTraits;
   const matches=marked.map(trait=>target.has(trait));
   if(/\s+or\s+/i.test(line)?!matches.some(Boolean):!matches.every(Boolean))return false;
  } else {
   const hp=line.match(/at least\s+(\d+)\s+printed hit points/i);
   if(!hp)return false;
   const values=[context.hero.health,context.other.health].filter(v=>v!==null&&v!==undefined&&Number.isFinite(Number(v))).map(Number);
   if(!values.length||Math.max(...values)<Number(hp[1]))return false;
  }
 }
 return true;
}
function build(cards,hero,aspect,size,rng=Math.random,ownedPacks=null,packCards=[]){
 const owned=c=>ownedPacks===null || (c.pack_code && ownedPacks.has(c.pack_code));
 if(!hero||!owned(hero))throw Error("The selected hero’s pack is not in your owned sets. Select the pack first.");
 if(!hero||!hero.card_set_code)throw Error('This hero does not have enough set information in MarvelCDB to build a deck.');
 if(size<40||size>50||!Number.isInteger(size))throw Error('Choose a deck size between 40 and 50.');
 const other=hero.linked_card||cards.find(c=>c.code===hero.linked_to_code)||{};
 const special=hasRequirements(hero)||hasRequirements(other)||/deck[ -]?building|deck construction/i.test([hero.real_text,hero.text,hero.back_text,other.real_text,other.text].filter(Boolean).join(' '));
 if(special)throw Error('This hero has special deck-building rules that the generator does not yet support. Choose another hero.');
 const signatures=cards.filter(c=>c.card_set_code===hero.card_set_code&&c.code!==hero.code&&c.type_code!=='hero'&&c.type_code!=='alter_ego'&&eligibleTypes.has(c.type_code)&&!c.linked_to_code&&!c.duplicate_of_code);
 if(signatures.some(c=>!owned(c)))throw Error('This hero’s identity cards are not all in your selected sets. Select the required pack or choose another hero.');
 if(!signatures.length||signatures.some(c=>!Number.isInteger(Number(c.quantity))||Number(c.quantity)<1))throw Error('MarvelCDB does not provide a complete identity set with quantities for this hero. No deck was generated.');
 const entries=signatures.map(card=>({card,qty:Number(card.quantity),signature:true,counts:fixed(card)}));
 let count=entries.filter(e=>e.counts).reduce((n,e)=>n+e.qty,0);if(count>size)throw Error('The identity set is larger than the selected deck size.');
 const used=new Map();for(const e of entries){const k=identityKey(e.card);used.set(k,(used.get(k)||0)+e.qty)}
 const context=identityContext(hero,other);
 const identityNames=new Set([normalize(hero.name),normalize(hero.subname),normalize(other.name),normalize(other.subname)].filter(Boolean));
 const eligible=c=>{
  const t=String(c.real_text||c.text||'').replace(/<[^>]*>/g,' ');
  return owned(c)&&eligibleTypes.has(c.type_code)&&[aspect,'basic'].includes(c.faction_code)&&!c.card_set_code&&!c.card_set_type_name_code&&!c.linked_to_code&&!c.hidden&&!permanent(c)&&!c.restrictions&&identityCompatible(c,context)&&!/deck[ -]?building|only include|only be included|only in (?:a|your) deck|only include this|(?:hero|identity|alter-ego) (?:only|required)/i.test(t)&&Number(c.deck_limit)>0&&!(c.is_unique&&[normalize(c.name),normalize(c.subname)].some(n=>n&&identityNames.has(n)));
 };
 const packed=[];
 for(const item of packCards){
  const card=cards.find(c=>c.code===item.code),qty=item.qty;
  if(!card)throw Error(`Custom pack card #${item.code} was not found in MarvelCDB.`);
  if(!Number.isInteger(qty)||qty<1)throw Error(`Invalid quantity for ${card.name}.`);
  if(!eligible(card))throw Error(`${card.name} cannot be used with this hero, aspect or selected sets. Check its requirements and your owned sets.`);
  const k=identityKey(card),prior=used.get(k)||0,max=Math.min(Number(card.deck_limit)||0,card.is_unique?1:3);
  if(prior+qty>max)throw Error(`Custom packs exceed the deck limit for ${card.name} (maximum ${max}).`);
  used.set(k,prior+qty);packed.push({card,qty,signature:false,counts:true,customPack:true});count+=qty;
 }
 if(count>size)throw Error(`The hero cards and custom packs contain ${count} cards, exceeding your ${size}-card deck. Choose fewer pack cards or a larger deck size.`);
 const pool=shuffle(cards.filter(eligible),rng);
 const added=[];
 for(const c of pool){if(count>=size)break;const k=identityKey(c),prior=used.get(k)||0;const max=Math.min(Number(c.deck_limit)||0,c.is_unique?1:3);if(prior>=max)continue;const qty=Math.min(size-count,max-prior,1+Math.floor(rng()*max));added.push({card:c,qty,signature:false,counts:true});used.set(k,prior+qty);count+=qty}
 if(count<size)throw Error(`Only ${count} eligible cards could be assembled from the available data. Try choosing more sets, another hero, or a smaller deck size.`);
 if(!packed.concat(added).some(e=>e.card.faction_code===aspect))throw Error('No eligible cards were found for the chosen aspect.');
 const combined=new Map();for(const e of packed.concat(added)){const prior=combined.get(e.card.code);if(prior){prior.qty+=e.qty;prior.customPack=prior.customPack||e.customPack}else combined.set(e.card.code,{...e})}
 return {hero,aspect,size,entries:entries.concat([...combined.values()])};
}
function curve(deck){const m=new Map();for(const e of deck.entries){if(!e.counts)continue;const c=e.card;const k=c.cost_star?'X':(c.cost===null||c.cost===undefined||c.cost===''?'No cost':String(c.cost));m.set(k,(m.get(k)||0)+e.qty)}return [...m].sort((a,b)=>{let x=Number(a[0]),y=Number(b[0]);return (Number.isFinite(x)?x:999)-(Number.isFinite(y)?y:999)||a[0].localeCompare(b[0])})}
global.DeckBuilder={build,curve,identityContext,identityCompatible};
})(typeof window==='undefined'?globalThis:window);
