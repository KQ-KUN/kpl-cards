import {createCatalog} from './engine.mjs';

export function trialCatalog(preview, rows, packs, rules, champions) {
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
  const roster=structuredClone(champions);
  for(const event of roster) for(const player of event.players){
    const match=cards.find(c=>c.source.championEvent===event.id && c.name===player.name);
    if(match)player.card=match.id;
  }
  return {...createCatalog(cards,teams,packs,rules),art,champions:roster,trial:true};
}
