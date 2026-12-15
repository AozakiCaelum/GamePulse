// Private, reviewed historical records stay out of the extension and web bundle.
import {approve} from './announcements.mjs';
import {validateGame} from '../extension/src/public-data.js';
export async function verifiedArchive(entries,approvals){
 const byId={};
 for(const {id,row} of entries){
  validateGame(id,{events:[],codes:[],expired:[],pickups:[row]});
  const [{approved}]=await approve([row],id,'','');
  if(!approvals.some(a=>a.game===id&&a.source===row.source&&a.approved===approved&&a.publisher&&a.date))throw Error('Unreviewed historical record '+id);
  (byId[id]??=[]).push(...row.characters);
 }
 return byId;
}
export function retire(files,now){
 const removed=[];
 for(const {id} of files.catalog){
  const game=files[id];
  game.pickups=game.pickups.filter(row=>{
   // Asia UTC+8, Europe UTC+1, America UTC-5. Retain until the last supported server closes.
   const cutoff=Date.parse(row.ends??row.reviewBy)+(row.server&&row.ends?13*3600000:0);
   if(cutoff>now)return true;
   removed.push({id,row});return false;
  });
 }
 return removed;
}
