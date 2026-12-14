const fs=require('node:fs');
const {sentenceChunks,engTokens}=require('../articles.js');
const input=JSON.parse(fs.readFileSync('raw.json','utf8'));
const sets={};
for(const item of input){
 const set=[];
 for(const [j,{tag,t}]of item.lines.entries()){
  if(tag!=='p')continue;
  const txt=t.replace(/\s+([.,?!])/g,'$1').replace(/(?:\. ?){4,}/g,'...').replace(/[\u200b-\u200d\ufeff]/g,'').trim();
  if(/^[*\s_–—-]+$/.test(txt))continue;
  let count=0;
  for(let s of sentenceChunks(txt)){
   s=s.replace(/^\*+/,'').replace(/^\s+|\s+$/g,'');
   if(!s||s.length>920||!engTokens(s).length)continue;
   set.push({p:j,index:count++,s,words:engTokens(s)});
  }
 }
 sets[item.id]=set;
}
fs.writeFileSync('scripts.json',JSON.stringify(sets));
