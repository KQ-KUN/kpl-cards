// A retry is unconditional within the original tier, including the first hit.
export function missingOdds(pack, rates, owned, protect) {
  let missing=0, chance=0;
  pack.pools.forEach((pool,i)=>{
    if(!rates[i] || !pool.length)return;
    const unseen=pool.filter(card=>!owned.has(card.id)).length;
    missing+=unseen;
    const q=unseen/pool.length;
    chance+=rates[i]*q*(protect && pack.id!=='base' ? 2-q : 1);
  });
  return {missing,chance:Math.min(1,chance)};
}
