// Replay the actual day, queue and scoring code without browser rendering.
// This suite runs in a dedicated process with a fixed clock and an empty state.
// Check initial due order separately from later retries mixed into each group.
const fs = require('node:fs'),
  assert = require('node:assert/strict'),
  zlib = require('node:zlib');
const read = (f) => fs.readFileSync(require('node:path').join(__dirname, f), 'utf8');
const main = read('main.js'),
  session = read('session.js'),
  checkin = read('checkin.js');
function section(buffer, first, last) {
  let start = buffer.indexOf(first),
    finish = buffer.indexOf(last, start + 1);
  assert(start >= 0 && finish > start, first);
  return buffer.slice(start, finish);
}
const logic = [
  read('engine.js'),
  section(main, 'const card = (k)', 'const activeDay ='),
  section(main, 'const newPool =', 'function checkData('),
  section(main, 'function record(', 'function tick('),
  section(session, 'const grades =', 'function toolbar('),
  section(session, 'function rate(g)', 'function undo('),
  section(checkin, 'const checkedIn =', 'function checkEntry('),
  section(read('creative.js'), 'const creativeWords =', 'function creativeButton('),
].join('\n');
const setup = String.raw`
let st={cards:Object.create(null),days:Object.create(null),errors:Object.create(null),clips:Object.create(null)},current=0,seconds=0,study=null,gradesDone=0;
const known=k=>Object.hasOwn(dict,k),book=()=>books[current],prefs=()=>({batch:10,target:85,order:'default',goal:6});
const noop=()=>{},stopSpeech=noop,readSoon=noop,markError=noop,save=noop,render=noop,go=noop,finishStudy=()=>{study=null};
`;
const tests = String.raw`
const start='2026-12-31';
let regular=0,reviews=0,introduced=0,overdue=0,lag=0,dayCount=0,skipped=0,retired=0,oldest=0,maxCohorts=0,across=0,incorrect=0;
let evidence=[],summary=[];
for(let d=0;d<365;d++){
 const today=dayAfter(start,d),now=dayDate(today).getTime();Date.now=()=>now;
 if((d+1)%11===0||d%47>=44){skipped++;continue;}
 dayCount++;current=d%books.length;
 const plan=tasks(),seen=new Set(Object.keys(st.cards)),inBook=new Set(book().words);
 const required=new Set([...seen].filter(k=>!st.cards[k].retired&&(st.cards[k].due<=now||st.cards[k].relearn)));
 assert.deepEqual(new Set(plan.due),required);
 assert.equal(plan.regular,6);
 assert.equal(checkStatus().ready,false);
 const cohorts=new Set();
 for(const k of required){
   let c=card(k),age=elapsedDays(now,c.first);
   if(!inBook.has(k))across++;
   cohorts.add(localDay(c.first));oldest=Math.max(oldest,age);
   if(ordinal(localDay(c.due))<ordinal(today)){overdue++;lag=Math.max(lag,elapsedDays(now,c.due));}
 }
 if(cohorts.size>maxCohorts){maxCohorts=cohorts.size;evidence=[today,cohorts.size,required.size];}
 reviews+=required.size;
 let pendingFirst=new Set(required),active=new Set(),perDay=new Set(),loops=0;
 while(tasks().total){
  if(++loops>80)throw Error('Queue did not drain');
  begin('all');
  while(study){
   let k=study.queue[study.at],prev=card(k);
   assert(!prev?.retired);
   if(!prev){assert.equal(pendingFirst.size,0);perDay.add(k)} else pendingFirst.delete(k);
   if(prev&&!prev.relearn)assert(required.has(k),'only due or repeat words');
   let g=2;
   if(!prev&&introduced++%67===33){g=3;retired++}
   else if(!prev?.relearn&&gradesDone%19===4){g=gradesDone%2;incorrect++;}
   study.flip=true;rate(g);gradesDone++;
   if(!card(k).relearn&&seen.has(k))required.delete(k);
   if(g<2){active.add(k);assert(card(k).relearn);}
   else if(active.has(k)){
    if(!prev.hits){assert(card(k).relearn);assert.equal(card(k).hits,1);}
    else {assert(!card(k).relearn);active.delete(k);}
   }
  }
  if(required.size)assert(!canCreate());
 }
 assert.equal(active.size,0);assert.equal(required.size,0);assert.equal(pendingFirst.size,0);
 let record=dayStats();
 assert.equal(record.n,6);assert.equal(perDay.size,6);regular+=record.n;
 assert.deepEqual(new Set(record.newKeys),perDay);
 assert.deepEqual(new Set(record.reviewKeys),new Set(plan.due));
 assert.deepEqual(new Set(creativeWords()),new Set([...perDay].filter(k=>!card(k).retired)));
 assert(checkStatus().ready);assert(canCreate());
 if((d+1)%90===0)summary.push([today,record.n,record.reviewKeys.length]);
}
assert.equal(regular,6*dayCount);assert(lag>=3&&across>100&&oldest>=180&&maxCohorts>=10);
return {calendarDays:365,activeDays:dayCount,skipped,regular,reviews,gradesDone,overdue,maxOverdueDays:lag,otherBookDue:across,incorrect,retired,oldest,maxCohorts,evidence,summary};
`;
const packed = read('index.html').match(/<script id="lex"[^>]*>([^<]*)<\/script>/);
assert.ok(packed, 'Build the application before replaying the study year');
const {books, dict} = JSON.parse(zlib.gunzipSync(Buffer.from(packed[1], 'base64')));
const realNow = Date.now;
const replay = Function('assert', 'books', 'dict', setup + '\n' + logic + '\n' + tests);
try {
  for(const group of [books.slice(0,8), books.filter(b=>b.reference), books]) {
    const outcome = replay(assert, group, dict);
    console.log(JSON.stringify({bookCount:group.length,...outcome}, null, 2));
  }
} finally { Date.now = realNow; }
