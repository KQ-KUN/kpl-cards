import heroCounts from './hero-counts.mjs';
import {createCatalog} from './engine.mjs';

export function trialCatalog(preview, rows, packs, rules, champions, edition) {
  const {cards,teams,art}=structuredClone(preview);
  const byId=new Map(rows.map(row=>[row.id,row]));
  if(cards.length!==60 || byId.size!==60) throw new Error('试玩卡池不完整');
  for(const card of cards){
    const row=byId.get(card.id);
    if(!row || row.serial!==card.serial || row.grade!==card.rarity) throw new Error('卡号不匹配');
    if(row.source==='original') continue;
    card.year=Number(card.season.slice(0,4));
    card.source={championEvent:row.event||null};
    card.tags=row.event?['champion']:[];
    if(card.honors.includes('总决赛最有价值选手'))card.tags.push('fmvp');
    const face=art.cards[card.id];
    if(art.scenes[face.scene].image!==row.background)throw new Error('场馆版本不匹配');
    if(row.source==='5924d723'){
      if(row.asset!=='avatar-library/sprites/'+[card.playerId,card.seasonId,card.team].join('-')+'.png')
        throw new Error('人物版本不匹配');
      face.portrait=row.asset;
    }else if(['local-cup','new-draft'].includes(row.source)){
      face.portrait='review/media/'+card.serial+'.png';
    }else throw new Error('未知人物版本');
  }
  for(const team of Object.values(teams))delete team.badges.flag;
  // Freeze membership before corrections so old receipts remain valid.

  if(!edition)return {...createCatalog(cards,teams,packs,rules),art,champions,trial:true};
  for(const card of cards){
    const season=edition.seasons[card.id];
    card.lane=season.lane;
    card.heroCounts=heroCounts[card.id];
    // The feed retroactively renamed an older hero. Keep the raw counts
    // for auditing but omit that ambiguous label from historical displays.
    card.heroes=Object.keys(card.heroCounts).filter(name=>name!=='苍')
      .sort((a,b)=>card.heroCounts[b]-card.heroCounts[a]).slice(0,6);
  }
  for(const id of edition.badges){
    teams[id].mark=id;
    teams[id].badges[id]='assets/teams/'+id+'.png';
  }
  const configured=packs.map(p=>({...p,weights:edition.weights[p.id]}));
  const catalog=createCatalog(cards,teams,configured,rules);
  for(const pack of catalog.specials){
    if(pack.pools.some((pool,i)=>Boolean(pool.length)!==Boolean(pack.weights[i])))
      throw new Error('卡包权重与稀有度不匹配 '+pack.id);
  }
  const roster=structuredClone(edition.roster);
  const lookup=new Map(cards.map(card=>[card.source.championEvent+'/'+card.playerId,card]));
  for(const event of roster) for(const player of event.players){
    const match=lookup.get(event.id+'/'+player.playerId);
    if(match && (match.seasonId!==event.seasonId || match.team!==event.teamId))throw Error('冠军版本错误');
    player.card=match?.id??null;
  }
  return {...catalog,art,champions:roster,trial:true};
}
