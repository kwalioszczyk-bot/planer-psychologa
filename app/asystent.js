/* Planer Gabinetu – „Powiedz to jednym zdaniem”.
   Rozpoznaje zdania regułami, w całości na tym urządzeniu: żadnej sieci, żadnych danych na zewnątrz.
   Nic nie zapisuje się bez potwierdzenia, a każdą zmianę można cofnąć. */
(function(){
'use strict';
const DN=['poniedziałek','wtorek','środa','czwartek','piątek','sobota','niedziela'],DK=['pn','wt','śr','cz','pt','so','nd'];
const MD=['stycznia','lutego','marca','kwietnia','maja','czerwca','lipca','sierpnia','września','października','listopada','grudnia'];
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const pd=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const add=(s,n)=>{const d=pd(s);d.setDate(d.getDate()+n);return ymd(d)};
const dow=s=>(pd(s).getDay()+6)%7;
const min=t=>{const[h,m]=t.split(':').map(Number);return h*60+m};
const hm=m=>`${pad(Math.floor(m/60))}:${pad(m%60)}`;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const PL={'ą':'a','ć':'c','ę':'e','ł':'l','ń':'n','ó':'o','ś':'s','ź':'z','ż':'z'};
const norm=s=>s.toLowerCase().replace(/[ąćęłńóśźż]/g,c=>PL[c]);      // ta sama długość co oryginał
const cancelled=s=>!!s.status&&(s.status.startsWith('odw')||s.status==='nieobecnosc');
const day=(d,t0)=>d===t0?'dziś':d===add(t0,1)?'jutro':`${DN[dow(d)]}, ${pd(d).getDate()} ${MD[pd(d).getMonth()]}`;
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);

/* ---------- daty i godziny ---------- */
const MONTHS=['stycz','lut','mar','kwie','maj','czerw','lip','sierp','wrze','pazdz','listopad','grud'];
const WD=[/poniedzial(?:ek|ku|ki)|pon|pn/,/wtor(?:ek|ku|ki)|wt/,/srod(?:a|e|y)|sr/,/czwart(?:ek|ku|ki)|czw/,/piat(?:ek|ku|ki)|pt/,/sobot(?:a|e|y)|sob/,/niedziel(?:a|e|i)|nd/].map(r=>r.source);
function findDates(n,t0){                       // n: znormalizowany fragment z „zamazanym” kodem
  const out=[],put=(m,d,x={})=>out.push(Object.assign({s:m.index,e:m.index+m[0].length,d},x));
  let m,r;
  r=/\b(?:(?:z|ze|na|w|we|do)\s+)?(dzisiaj|dzis|pojutrze|jutro)\b/g;while(m=r.exec(n))put(m,add(t0,m[1]==='jutro'?1:m[1]==='pojutrze'?2:0),{from:/^ze? /.test(m[0])});
  r=/\bza\s+(tydzien|dwa tygodnie|(\d{1,2})\s+(dni|tygodni\w*))\b/g;while(m=r.exec(n))put(m,add(t0,m[1]==='tydzien'?7:m[1]==='dwa tygodnie'?14:+m[2]*(m[3]==='dni'?1:7)));
  WD.forEach((w,i)=>{r=new RegExp(`\\b(?:(z|ze|na|w|we)\\s+)?(?:(?:przyszl|nastepn)\\w+\\s+)?(?:${w})\\b\\.?`,'g');while(m=r.exec(n)){const k=(i-dow(t0)+7)%7;put(m,add(t0,k),{same:k===0,from:m[1]==='z'||m[1]==='ze'})}});
  const full=(D,M,Y)=>{const y=Y||pd(t0).getFullYear(),d=new Date(y,M-1,D);if(d.getMonth()!==M-1)return null;let s=ymd(d);if(!Y&&s<add(t0,-60))s=ymd(new Date(y+1,M-1,D));return s};
  MONTHS.forEach((w,i)=>{r=new RegExp(`\\b(?:(z|na|w)\\s+)?(\\d{1,2})\\s+${w}\\w*\\b`,'g');while(m=r.exec(n)){const d=full(+m[2],i+1);if(d)put(m,d,{from:m[1]==='z'})}});
  r=/\b(o\s+|od\s+|godz\.?\s*)?(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?(?!\d)/g;while(m=r.exec(n)){if(m[1]||(!m[4]&&(+m[3]>12||+m[3]<1||out.length)))continue;const d=full(+m[2],+m[3],m[4]&&+m[4]);if(d)put(m,d)}
  return out.sort((a,b)=>a.s-b.s)}
function findTime(n,dates){
  const free=(s,e)=>!dates.some(d=>s<d.e&&e>d.s);let m,r;
  r=/(?:\b(?:o|od|na|godz\.?|godzin[ae])\s+)?\b([01]?\d|2[0-3])[:.]([0-5]\d)(?!\d)/g;while(m=r.exec(n))if(free(m.index,m.index+m[0].length))return{s:m.index,e:m.index+m[0].length,t:pad(m[1])+':'+m[2]};
  r=/\b(?:o|od|na|godz\.?|godzin[ae])\s+(?:godz\w*\.?\s+)?([01]?\d|2[0-3])\b(?!\s*(?:zl|min|osob|osob\w*|dni|tyg|stron|raz|szt))/g;while(m=r.exec(n))if(free(m.index,m.index+m[0].length))return{s:m.index,e:m.index+m[0].length,t:pad(m[1])+':00'};
  for(const d of dates){m=/^\s+([01]?\d|2[0-3])(?=\s|$)/.exec(n.slice(d.e));if(m)return{s:d.e,e:d.e+m[0].length,t:pad(m[1])+':00'}}
  return null}

/* ---------- kody pacjentów ---------- */
function findCodes(n,S){
  const out=[],pre=new Set([(S.settings.codePrefix||'P').toLowerCase()]);
  S.patients.forEach(p=>{const m=/^(.*?)[-\s]?\d+$/.exec(norm(p.code));if(m&&m[1])pre.add(m[1])});
  const q=[...pre].map(x=>norm(x).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|');
  let m;const r=new RegExp(`(?<![a-z0-9])(${q})[-\\s]?(\\d{1,5})(?![0-9a-z])`,'g');
  while(m=r.exec(n)){const num=+m[2],pf=m[1];
    const p=S.patients.find(p=>{const x=/^(.*?)[-\s]?(\d+)$/.exec(norm(p.code));return x&&x[1]===pf&&+x[2]===num});
    out.push({s:m.index,e:m.index+m[0].length,p,code:p?p.code:pf.toUpperCase()+'-'+pad(num).padStart(3,'0')})}
  S.patients.forEach(p=>{if(/\d$/.test(p.code)||p.code.length<2)return;const c=norm(p.code);let i=-1;
    while((i=n.indexOf(c,i+1))>=0)if(!/[a-z0-9]/.test(n[i-1]||'')&&!/[a-z0-9]/.test(n[i+c.length]||''))out.push({s:i,e:i+c.length,p,code:p.code})});
  return out.sort((a,b)=>a.s-b.s)}

/* ---------- nazwiska: rozpoznaje też odmianę (Kowalskiej, Nowaka) ---------- */
const CAP=/^[A-ZĄĆĘŁŃÓŚŹŻ]/,TOK=/[a-ząćęłńóśźż]+(?:-[a-ząćęłńóśźż]+)*/gi,ENDS=['','a','i','y','e','u','owi','em','iem','iej','ie','iego','iemu','im','o','om','ej','ego','emu','ow','ami'];
const wordish=w=>WD.some(r=>new RegExp(`^(?:${r})$`).test(w))||/^(dzis|dzisiaj|jutro|pojutrze|online|sesj\w*|gabinet\w*|terapeutyczn\w*|przyszl\w*|nastepn\w*|nowa|nowy|za|na|do|od|godz\w*|o|w|we|z|ze|i)$/.test(w)||Object.values(RX).some(r=>r.test(w))||TY.some(([r])=>r.test(w));
function lastOk(w,l){if(w===l)return true;if(l.length<3)return false;let m;
  if(m=/^(.*(?:sk|ck|dzk))a$/.exec(l))return[m[1]+'a',m[1]+'iej'].includes(w);if(m=/^(.*(?:sk|ck|dzk))i$/.exec(l))return['i','iego','iemu','im'].some(e=>w===m[1]+e);
  const st=/[aeioy]$/.test(l)?l.slice(0,-1):l;return w.startsWith(st)&&ENDS.includes(w.slice(st.length))}
const firstOk=(w,f)=>norm(f).split(/\s+/).some(x=>x===w||x.length>2&&w.length>2&&x.slice(0,3)===w.slice(0,3));
function findNames(raw,names){const T=[...raw.matchAll(TOK)].map(m=>({s:m.index,e:m.index+m[0].length,w:norm(m[0]),cap:CAP.test(m[0])})),out=[];
  if(!names||!names.length)return out;
  for(let i=0;i<T.length;i++){const k=T[i];if(wordish(k.w))continue;let c=names.filter(x=>{const l=norm(x.last||x.full).split(' ').pop();return k.w===l||k.cap&&lastOk(k.w,l)});if(!c.length)continue;
    let a=i,b=i,ok=true;const near=j=>{const n=T[j];return n&&!wordish(n.w)&&/^\s*$/.test(raw.slice(Math.min(n.e,k.e),Math.max(n.s,k.s)))?n:null};
    const pv=near(i-1),nx=near(i+1),fp=pv?c.filter(x=>x.first&&firstOk(pv.w,x.first)):[],fn=nx?c.filter(x=>x.first&&firstOk(nx.w,x.first)):[];
    if(fp.length){c=fp;a=i-1}else if(fn.length){c=fn;b=i+1}else if(pv&&pv.cap&&(i-1>0||c.every(x=>x.first)&&!/c$/.test(pv.w))||nx&&nx.cap)ok=false;
    if(!ok)continue;while(a>0&&c.length===1&&c[0].first.includes(' ')&&T[a-1]&&firstOk(T[a-1].w,c[0].first))a--;
    const u=c.length>1?c.filter(x=>k.w===norm(x.last||x.full)):c,z=u.length===1?u:c;
    out.push(z.length===1?{s:T[a].s,e:T[b].e,p:z[0].p,code:z[0].p.code}:{s:T[a].s,e:T[b].e,p:null,amb:z,code:raw.slice(T[a].s,T[b].e)});i=b}
  return out}
/* nazwiska zapisanych osób zamienia na kody (tytuły wysyłane do Kalendarza Google) */
function coded(text,names){let o=text;findNames(text,names).sort((a,b)=>b.s-a.s).forEach(x=>{o=o.slice(0,x.s)+(x.p?x.code:'pacjent')+o.slice(x.e)});return o}

/* ---------- zamiar ---------- */
const RX={nb:/\b(nie przysz\w+|nieobecn\w*|nie bylo|nie stawil\w*)/,cancel:/\b(odwol\w*|rezygnuj\w*)/,move:/\b(przeloz\w*|przeniesc|przenies|przenosz\w*|przesun\w*|przesuwa\w*)/,
  paid:/\b(oplac\w*|zaplac\w*|zaplat\w*)/,done:/\b(odbyl\w*|odbyta|byla sesja)/,desc:/\b(opisac|opisz|opis|dopisac|uzupelnic)\b/,
  task:/\b(zadzwon\w*|telefon\w*|napis\w*|wysl\w*|wydruk\w*|kupi\w*|przygotow\w*|umow(?:ic|ienie)|oddzwon\w*|sprawdz\w*|odebra\w*|zaniesc|opini\w*|zaswiadcz\w*|superwizj\w*|faktur\w*|raport\w*|mail\w*|szkoleni\w*|spotkani\w*)/};
const TY=[[/konsultacj\w* rodzic\w*|\brodzic\w*/,'Konsultacja rodzicielska'],[/\bkonsultacj\w*/,'Konsultacja'],[/\bdiagnoz\w*/,'Diagnoza'],[/\bpsychoeduk\w*/,'Psychoedukacja'],[/\bomowieni\w*/,'Omówienie opinii'],[/\binterwencj\w*/,'Interwencja kryzysowa']];
const ST={'odw-pacjent':'odwołana przez pacjenta','odw-ja':'odwołana przeze mnie',nieobecnosc:'nieobecność bez odwołania',odbyta:'odbyła się'};

function split(text){const out=[];const r=/[,;\n]+|(?<!godz|ul|dr|mgr|nr)\.(?:\s+|$)|\s+(?:oraz|a potem)\s+/gi;let i=0,m;
  while(m=r.exec(text)){out.push([i,m.index]);i=m.index+m[0].length}out.push([i,text.length]);
  return out.map(([s,e])=>{while(s<e&&/\s/.test(text[s]))s++;while(e>s&&/\s/.test(text[e-1]))e--;return[s,e]}).filter(([s,e])=>e>s)}

/* parse → {items,marks}. item.run(S) wykonuje zmianę i zwraca funkcję cofającą. */
function parse(text,S,env){
  const t0=env.today,now=env.now||'00:00',items=[],marks=[],NM=env.names||[],L=p=>env.label?env.label(p):p.code,fresh=new Map(),SH=x=>env.show?env.show(x):x;let carry=[],last=null,lastSess=null;
  const blank=(n,l)=>{let a=n;l.forEach(x=>a=a.slice(0,x.s)+'·'.repeat(x.e-x.s)+a.slice(x.e));return a};
  for(const[s0,e0]of split(text)){
    const raw=text.slice(s0,e0),n=norm(raw),cd=findCodes(n,S),codes=cd.concat(findNames(raw,NM).filter(x=>!cd.some(c=>c.s<x.e&&c.e>x.s))).sort((a,b)=>a.s-b.s),b=blank(n,codes),dates=findDates(b,t0),time=findTime(b,dates);
    const hit=k=>{const m=RX[k].exec(b);if(m)hits.push({s:m.index,e:m.index+m[0].length});return!!m},hits=[];
    const f={nb:hit('nb'),cancel:hit('cancel'),move:hit('move'),paid:hit('paid'),done:hit('done')};
    if(f.nb||f.cancel)f.done=false;
    const desc=RX.desc.exec(b),status=f.nb||f.cancel||f.paid||f.done;
    let who=codes;
    if(codes.length&&!dates.length&&!time&&!status&&!f.move&&/^[·\s]*(i[·\s]*)*$/.test(b)){carry=carry.concat(codes);codes.forEach(c=>marks.push([s0+c.s,s0+c.e]));continue}
    if(carry.length){who=carry.concat(codes);carry=[]}
    if(!who.length&&(status||f.move)&&raw.split(/\s+/).length<=4&&last)who=last;
    /* nieznane imię i nazwisko + termin → nowy pacjent */
    if(!who.length&&env.nextCode&&(dates.length||time)&&!status&&!f.move&&!desc&&!RX.task.test(b)){const rest=[...raw.matchAll(TOK)].map(m=>({s:m.index,e:m.index+m[0].length,t:m[0]})).filter(x=>![...dates,...(time?[time]:[])].some(d=>d.s<x.e&&d.e>x.s)&&!wordish(norm(x.t)));
      if(rest.length>1&&rest.length<4&&rest.every(x=>CAP.test(x.t)&&x.t.length>1)&&/^\s*$/.test(raw.slice(rest[0].e,rest[1].s))){const name=rest.map(x=>x.t).join(' '),k=norm(name);if(!fresh.has(k))fresh.set(k,env.nextCode.replace(/\d+$/,m=>String(+m+fresh.size).padStart(m.length,'0')));
        codes.push({s:rest[0].s,e:rest[rest.length-1].e,p:null,name,code:fresh.get(k)});who=codes}}
    const key=raw.toLowerCase(),put=o=>items.push(Object.assign({key:key+'#'+items.filter(x=>x.key.startsWith(key+'#')).length,ok:true},o));
    [...codes,...dates,...(time?[time]:[]),...hits].forEach(x=>marks.push([s0+x.s,s0+x.e]));
    if(who.length)last=who;
    const d=dates.length?dates[dates.length-1]:null,src=dates.length>1?dates[0]:dates.find(x=>x.from)||null;
    const when=(tm)=>{if(!d)return null;return d.same&&tm&&tm<=now?add(d.d,7):d.d};

    /* „opisać sesję P-007” – zadanie, nawet gdy pada kod */
    const taskish=!!desc||RX.task.test(b);
    if(who.length&&!taskish&&(status||f.move)){
      for(const c of who){if(c.amb){put({kind:'x',ok:false,area:'Która osoba?',title:c.code,sub:c.amb.map(x=>`${x.full} (${x.p.code})`).join(', ')+'. Dopisz imię albo kod.'});continue}const p=c.p;if(!p){put({kind:'x',ok:false,area:'Nie znam tego kodu',title:c.code,sub:'Sprawdź kod albo najpierw umów sesję.'});continue}
        const all=S.sessions.filter(x=>x.patientId===p.id).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
        const planned=all.filter(x=>x.status==='zaplanowana'),dd=(f.move?src&&src.d:d&&d.d);let x;
        if(dd)x=all.find(q=>q.date===dd&&(!time||f.move||q.time===time.t)&&!cancelled(q))||null;
        else if(lastSess&&lastSess.patientId===p.id&&!codes.length)x=lastSess;
        else if(f.cancel||f.move)x=planned.find(q=>q.date+q.time>=t0+now)||planned.filter(q=>q.date>=add(t0,-7)).pop();
        else{const past=all.filter(q=>q.date<=t0&&!cancelled(q));x=(f.paid&&!f.done?past.filter(q=>!q.paid):f.nb||f.done?past.filter(q=>q.status==='zaplanowana'):past).pop()||past[past.length-1]}
        if(!x){put({kind:'x',ok:false,area:'Nie ma takiej sesji',title:L(p)+(dd?' · '+day(dd,t0):''),sub:f.move||f.cancel?'Ten kod nie ma zaplanowanej sesji w tym terminie.':'Nie widzę sesji, której to dotyczy.'});continue}
        lastSess=x;let patch={},kind,area,title,sub;
        if(f.move){const nt=time?time.t:x.time,nd=(dates.length&&!(dates.length===1&&d.from)?when(nt):null)||x.date;
          if(nd===x.date&&nt===x.time){put({kind:'x',ok:false,area:'Na kiedy przełożyć?',title:L(p),sub:'Dopisz dzień albo godzinę.'});continue}
          patch={date:nd,time:nt};kind='move';area='Nowy termin';title=`${L(p)} · ${day(nd,t0)}, ${nt}`;sub=`Było: ${day(x.date,t0)}, ${x.time}`}
        else{if(f.nb)patch.status='nieobecnosc';else if(f.cancel)patch.status=/odwołuję|odwołałam|odwołałem|odwołam|przeze mnie/i.test(raw)?'odw-ja':'odw-pacjent';else if(f.done)patch.status='odbyta';
          if(f.paid)patch.paid=true;
          kind=f.cancel||f.nb?'cancel':f.done?'done':'paid';area=kind==='cancel'?'Sesje':kind==='done'?'Sesje':'Płatności';title=`${L(p)} · ${day(x.date,t0)}, ${x.time}`;
          sub=[patch.status&&ST[patch.status],f.paid&&'opłacona'].filter(Boolean).join(', ')}
        const id=x.id;put({kind,area,title,sub,warn:f.move?clash(S,patch.date,patch.time,x.dur,id,L):'',run(Z){const y=Z.sessions.find(q=>q.id===id);if(!y)return()=>{};const old={};for(const k in patch)old[k]=y[k];Object.assign(y,patch);
          return{changed:y,undo(){Object.assign(y,old)}}}})}
      continue}

    if(who.length&&!taskish&&(d||time)){           /* nowa sesja */
      for(const c of who){if(c.amb){put({kind:'x',ok:false,area:'Która osoba?',title:c.code,sub:c.amb.map(x=>`${x.full} (${x.p.code})`).join(', ')+'. Dopisz imię albo kod.'});continue}const p=c.p,hist=p?S.sessions.filter(x=>x.patientId===p.id).sort((a,b)=>(b.date+b.time).localeCompare(a.date+a.time)):[];
        const tm=time?time.t:hist[0]&&hist[0].time,ty=(TY.find(([r])=>r.test(b))||[0,'Sesja terapeutyczna'])[1];
        if(!tm){put({kind:'x',ok:false,area:'O której?',title:(p?L(p):c.name||c.code)+(d?' · '+day(d.d,t0):''),sub:'Dopisz godzinę, np. 16:00.'});continue}
        const dt=d?when(tm):tm>now?t0:add(t0,1),du=env.dur||50,modes=env.modes||['Gabinet','Online'];
        const mode=/\bonline\b/.test(b)?modes.find(m=>/online/i.test(m))||'Online':(p&&p.mode)||modes[0],code=c.code,pid=p&&p.id;
        put({kind:'session',area:'Kalendarz',title:`${p?L(p):c.name||code} · ${day(dt,t0)}, ${tm}`,sub:`${ty}, ${du} min, ${mode}${time?'':' · godzina jak ostatnio'}${p?'':c.name?' · nowy pacjent, kod '+code:' · założę nową kartę'}`,warn:clash(S,dt,tm,du,null,L),
          run(Z){let q=pid?Z.patients.find(x=>x.id===pid):Z.patients.find(x=>x.code===code),mk=null;if(!q){q=env.mkPatient?env.mkPatient(Z,code,c.name):{id:uid(),code};if(!Z.patients.includes(q))Z.patients.push(q);mk=q}
            const x={id:uid(),patientId:q.id,date:dt,time:tm,dur:du,type:ty,mode,status:'zaplanowana',fee:q.fee||env.fee||0,paid:false,note:'',work:'',homework:'',sketch:'',gcalId:null,gcalDirty:false};Z.sessions.push(x);
            return{created:x,undo(){Z.sessions=Z.sessions.filter(y=>y!==x);if(mk&&!Z.sessions.some(y=>y.patientId===mk.id)){Z.patients=Z.patients.filter(y=>y!==mk);env.dropPatient&&env.dropPatient(mk)}}}}})}
      continue}

    /* zadanie */
    let title=raw;[...dates,...(time?[time]:[])].sort((a,b)=>b.s-a.s).forEach(x=>title=title.slice(0,x.s)+' '+title.slice(x.e));
    title=title.replace(/\s+/g,' ').trim();
    const am=codes.find(c=>c.amb);if(am){put({kind:'x',ok:false,area:'Która osoba?',title:am.code,sub:am.amb.map(x=>`${x.full} (${x.p.code})`).join(', ')+'. Dopisz imię albo kod.'});continue}
    codes.forEach(c=>{const o=raw.slice(c.s,c.e);title=title.replace(o,()=>c.code)});
    if(title.length<3||!/[a-ząćęłńóśźż]{2}/i.test(title))continue;
    title=title[0].toUpperCase()+title.slice(1);
    if(desc)marks.push([s0+desc.index,s0+desc.index+desc[0].length]);
    const dt=d?when(time&&time.t):t0;
    if(time||d&&dt!==t0){const tm=time?time.t:'09:00',ad=!time,dd=!d&&time&&time.t<=now?add(t0,1):dt;
      put({kind:'task',area:'Zadania',title:SH(title),sub:day(dd,t0)+(ad?', cały dzień':', '+tm),run(Z){const x={id:uid(),title,date:dd,time:tm,dur:30,note:'',done:false,allDay:ad,icon:'',gcalId:null,gcalDirty:false};(Z.tasks=Z.tasks||[]).push(x);return{created:x,undo(){Z.tasks=Z.tasks.filter(y=>y!==x)}}}})}
    else put({kind:desc?'note':'task',area:desc?'Do opisania':'Do zrobienia',title:SH(title),sub:'Lista na dziś, bez godziny',run(Z){const D=Z.days[t0]||(Z.days[t0]={prio:[],energy:0,reflection:'',gratitude:''}),x={t:title,done:false};D.prio.push(x);return{undo(){D.prio=D.prio.filter(y=>y!==x)}}}})
  }
  carry.forEach(c=>items.push({key:'c'+c.code+c.s,kind:'x',ok:false,area:'Co zapisać?',title:c.p?L(c.p):c.code,sub:'Dopisz termin albo co się wydarzyło.'}));
  return{items,marks}}
function clash(S,d,t,du,not,L){const a=min(t),x=S.sessions.find(q=>q.id!==not&&q.date===d&&!cancelled(q)&&min(q.time)<a+du&&min(q.time)+(+q.dur||50)>a);
  return x?`O tej porze jest już ${(q=>q?L(q):'inna sesja')(S.patients.find(p=>p.id===x.patientId))}`:''}
function light(S){const D={};for(const k in S.days)D[k]={prio:(S.days[k].prio||[]).slice()};
  return{settings:S.settings,patients:S.patients.map(p=>({id:p.id,code:p.code,mode:p.mode,fee:p.fee})),sessions:S.sessions.map(({id,patientId,date,time,dur,status,paid,note})=>({id,patientId,date,time,dur,status,paid,note:!!note})),tasks:(S.tasks||[]).map(({id,date,time,dur,allDay})=>({id,date,time,dur,allDay})),days:D}}
function stats(S,env){const t0=env.today,st=S.settings,out=[...Array(7)].map((_,i)=>add(t0,i));
  const n=S.sessions.filter(s=>out.includes(s.date)&&!cancelled(s)).length;
  const desc=S.sessions.filter(s=>s.status==='odbyta'&&!s.note).length;
  let free='brak';const du=env.dur||50;
  for(const d of out){const busy=[...S.sessions.filter(s=>s.date===d&&!cancelled(s)),...(S.tasks||[]).filter(x=>x.date===d&&!x.allDay)].map(x=>[min(x.time),min(x.time)+(+x.dur||30)]);
    if(dow(d)>4&&!busy.length)continue;let c=(st.dayStart||8)*60;if(d===t0)c=Math.max(c,Math.ceil((min(env.now)+1)/30)*30);
    while(c+du<=(st.dayEnd||20)*60&&busy.some(([a,b])=>a<c+du&&b>c))c+=30;
    if(c+du<=(st.dayEnd||20)*60){free=(d===t0?'dziś':d===add(t0,1)?'jutro':DK[dow(d)])+' '+hm(c);break}}
  return{n,desc,free,days:out}}

/* ---------- wygląd ---------- */
const CSS=`.as{background:#fff;border-radius:28px;padding:22px 24px;box-shadow:0 10px 24px -20px rgba(0,0,0,.35);display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:18px 28px;color:#2B2B2B;font-family:Poppins,"Segoe UI",sans-serif;text-align:left}
.as *{box-sizing:border-box}.as-h{font-weight:700;font-size:22px;line-height:1.2;letter-spacing:-.01em;margin:0 0 12px}
.as-in{position:relative;background:#F3F2F2;border-radius:20px;border:2px solid transparent;transition:border-color .2s}.as-in:focus-within{border-color:#F07A2B}
.as-in textarea,.as-bk{display:block;width:100%;margin:0;padding:15px 18px;border:0;font:400 17px/1.6 Poppins,"Segoe UI",sans-serif;letter-spacing:0;white-space:pre-wrap;overflow-wrap:break-word;min-height:112px}
.as-in textarea,.as-in textarea:focus{position:relative;background:none;resize:none;outline:0;box-shadow:none;color:#2B2B2B;overflow:hidden;border-radius:20px}
.as-in textarea::placeholder{color:#6b696a;opacity:1}
.as-bk{position:absolute;inset:0;color:transparent;pointer-events:none}.as-bk mark{color:transparent;padding:0;border-radius:4px;background:linear-gradient(rgba(240,122,43,.36),rgba(240,122,43,.36)) left 88%/100% 46% no-repeat;animation:as-hl .45s ease-out}
.as-row{display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin-top:12px;min-height:46px}
.as-b{border:0;border-radius:999px;min-height:46px;padding:8px 20px;font:500 15px Poppins,"Segoe UI",sans-serif;background:#2B2B2B;color:#fff;cursor:pointer;transition:transform .15s}.as-b:hover{transform:translateY(-1px)}.as-b.g{background:#F3F2F2;color:#2B2B2B}
.as-st{font-size:14px;color:#5C5A5B;display:flex;align-items:center;gap:9px}.as-st[hidden]{display:none}.as-st i{width:10px;height:10px;border-radius:50%;background:#F07A2B;flex:none}.as.busy .as-st i{animation:as-p .7s ease-in-out infinite}
.as-hint{font-size:13px;color:#5C5A5B;margin:8px 0 0}
.as-cards{grid-column:1/-1;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,250px),1fr));gap:12px}.as-cards:empty{display:none}
.as-c{position:relative;background:#F3F2F2;border-radius:20px;padding:14px 46px 14px 14px;display:flex;gap:12px;animation:as-in .5s cubic-bezier(.2,1.3,.4,1) backwards}
.as-c.bad{background:none;box-shadow:inset 0 0 0 2px #D6D3D4}.as-c.saved .as-i{background:#2B2B2B;color:#fff}
.as-i{flex:none;width:42px;height:42px;border-radius:50%;background:#F07A2B;color:#2B2B2B;display:grid;place-items:center;transition:background .3s}.as-c.bad .as-i{background:#E3E1E2}
.as-c small{display:block;font-size:13px;line-height:1.4;color:#5C5A5B}.as-c b{display:block;font-weight:600;font-size:16px;line-height:1.35;overflow-wrap:anywhere}.as-c .w{color:#A8420B;font-weight:500;margin-top:3px}
.as-x{position:absolute;right:2px;top:2px;width:44px;height:44px;border:0;background:none;color:#5C5A5B;font-size:20px;cursor:pointer;border-radius:50%}
.as-w{display:flex;flex-direction:column;justify-content:space-between;gap:12px}
.as-bars{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:7px;height:126px}
.as-d{display:flex;flex-direction:column;justify-content:flex-end;gap:3px;text-align:center;font-size:13px;color:#5C5A5B}.as-d span{margin-top:4px}
.as-d i{display:block;height:13px;border-radius:5px;background:#C9C6C7}.as-d i.new{background:#F07A2B;animation:as-g .55s cubic-bezier(.2,1.4,.4,1) backwards}.as-d i.off{background:none;box-shadow:inset 0 0 0 2px #F07A2B;animation:as-p .9s 2}.as-d i.none{height:3px;background:#E3E1E2}
.as-k{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.as-k div{font-size:13px;line-height:1.3;color:#5C5A5B}.as-k b{display:block;font-size:21px;font-weight:700;color:#2B2B2B;white-space:nowrap}.as-k .ch b{color:#A8420B;animation:as-p .5s 1}
.as :focus-visible:not(textarea){outline:3px solid #F07A2B;outline-offset:2px}
@keyframes as-in{from{opacity:0;transform:translateY(-18px) scale(.92)}}@keyframes as-hl{from{background-size:0 46%}}@keyframes as-p{50%{transform:scale(1.25);opacity:.6}}@keyframes as-g{from{transform:translateY(-34px);opacity:0}}
@media(max-width:760px){.as{grid-template-columns:minmax(0,1fr);padding:18px 16px;border-radius:24px}.as-w{order:3}.as-bars{height:96px}.as-d i{height:11px}.as-k b{font-size:18px}}
@media(prefers-reduced-motion:reduce){.as *{animation:none!important;transition:none!important}}`;
const IC={session:'M4 5h16v15H4zM4 9h16M8 3v4M16 3v4M12 12v5M9.500 14.500h5',move:'M4 5h16v15H4zM4 9h16M8 3v4M16 3v4M8 14.500h7M12.500 12l2.500 2.500-2.500 2.500',cancel:'M7 7l10 10M17 7L7 17',done:'M5 12.500l4.500 4.500L19 7.500',paid:'M3 7h18v11H3zM3 11h18M7 15h3',note:'M4 20h4L19 9l-4-4L4 16zM13.500 6.500l4 4',task:'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',x:'M9 9a3 3 0 1 1 4.200 2.700c-.8.4-1.200 1-1.200 1.800M12 17h.01'};
const ic=k=>`<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${IC[k]}"/></svg>`;

/* mount(host,{state,env,example,heading,placeholder,hint,text,onText,commit,undo}) */
function mount(host,o){
  if(!document.getElementById('as-css')){const s=document.createElement('style');s.id='as-css';s.textContent=CSS;document.head.appendChild(s)}
  host.innerHTML=`<section class="as" aria-label="${esc(o.heading)}"><div><h2 class="as-h">${esc(o.heading)}</h2>
   <div class="as-in"><div class="as-bk" aria-hidden="true"></div><textarea rows="3" spellcheck="false" autocomplete="off" aria-label="Napisz, co zapisać" placeholder="${esc(o.placeholder)}"></textarea></div>
   <div class="as-row"><button type="button" class="as-b ok" hidden></button><button type="button" class="as-b g un" hidden>Cofnij</button>${o.example?'<button type="button" class="as-b g ex">Pokaż przykład</button>':''}<span class="as-st" role="status" hidden><i></i><span></span></span></div>
   <p class="as-hint">${esc(o.hint)}</p></div>
   <div class="as-w"><div class="as-bars" role="img" aria-label="Sesje w najbliższych 7 dniach"></div><div class="as-k"></div></div><div class="as-cards"></div></section>`;
  const q=s=>host.querySelector(s),ta=q('textarea'),bk=q('.as-bk'),box=q('.as'),ok=q('.ok'),un=q('.un'),ex=q('.ex'),st=q('.as-st'),cards=q('.as-cards');
  let skip=new Set(),items=[],shown=new Map(),tm=0,ty=0,done=null,prev=null,dead=false;
  const say=t=>{st.hidden=!t;st.lastChild.textContent=t||''};
  const size=()=>{ta.style.height='auto';ta.style.height=Math.max(112,ta.scrollHeight)+'px'};
  function week(list){const S=o.state(),e=o.env(),a=light(S),z=light(S);list.forEach(i=>i.run(z));const A=stats(a,e),Z=stats(z,e);
    const old=new Map(a.sessions.map(s=>[s.id,s]));
    q('.as-bars').innerHTML=Z.days.map(d=>{const now=z.sessions.filter(s=>s.date===d&&!cancelled(s)).sort((x,y)=>y.time.localeCompare(x.time)),off=z.sessions.filter(s=>{const p=old.get(s.id);return p&&p.date===d&&!cancelled(p)&&(cancelled(s)||s.date!==d)});
      const bl=off.map(()=>'<i class="off"></i>').concat(now.map(s=>{const p=old.get(s.id);return`<i class="${!p||p.date!==s.date||p.time!==s.time?'new':''}"></i>`})).slice(0,7);
      return`<div class="as-d">${bl.join('')||'<i class="none"></i>'}<span>${DK[dow(d)]}</span></div>`}).join('');
    const k=(v,o,l)=>`<div class="${v!==o?'ch':''}"><b>${esc(v)}</b>${l}</div>`;
    q('.as-k').innerHTML=k(Z.n,A.n,'sesji w 7 dni')+k(Z.desc,A.desc,'do opisania')+k(Z.free,A.free,'wolne okno')}
  function paint(){const S=o.state(),r=parse(ta.value,S,o.env());items=r.items.filter(i=>!skip.has(i.key));
    let h='',p=0;r.marks.sort((a,b)=>a[0]-b[0]).forEach(([s,e])=>{if(s<p)return;h+=esc(ta.value.slice(p,s))+'<mark>'+esc(ta.value.slice(s,e))+'</mark>';p=e});bk.innerHTML=h+esc(ta.value.slice(p))+' ';
    const seen=new Map();items.forEach((i,n)=>{const sig=[i.kind,i.area,i.title,i.sub,i.warn].join('|');let el=shown.get(i.key);
      if(!el||el.sig!==sig){const c=document.createElement('div');c.className='as-c'+(i.ok?'':' bad');c.sig=sig;c.style.animationDelay=(el?0:Math.min(n-shown.size,4)*.14)+'s';
        c.innerHTML=`<span class="as-i">${ic(i.kind)}</span><span><small>${esc(i.area)}</small><b>${esc(i.title).replace(/-(?=\d)/g,'-\u2060')}</b><small>${esc(i.sub||'')}</small>${i.warn?`<small class="w">${esc(i.warn)}</small>`:''}</span><button type="button" class="as-x" aria-label="Pomiń: ${esc(i.title)}">×</button>`;
        c.querySelector('.as-x').onclick=()=>{skip.add(i.key);paint()};if(el)el.replaceWith(c);el=c}
      seen.set(i.key,el)});
    [...cards.children].forEach(c=>{if(![...seen.values()].includes(c))c.remove()});[...seen.values()].forEach((c,i)=>{if(cards.children[i]!==c)cards.insertBefore(c,cards.children[i]||null)});shown=seen;
    const good=items.filter(i=>i.ok);ok.hidden=!good.length;ok.textContent=good.length>1?`Tak, zapisz ${good.length} rzeczy`:'Tak, zapisz';
    box.classList.remove('busy');say(ta.value.trim()&&!items.length?'Nic jeszcze nie rozpoznaję. Dopisz kod, dzień albo co jest do zrobienia.':'');week(good)}
  function changed(){size();o.onText&&o.onText(ta.value);if(done){done=null;un.hidden=true;cards.innerHTML='';shown=new Map()}
    if(!ta.value.trim())skip=new Set();if(ex)ex.hidden=!!ta.value;box.classList.add('busy');say(ta.value.trim()?'Układam…':'');clearTimeout(tm);tm=setTimeout(()=>!dead&&paint(),260)}
  function stop(){clearInterval(ty);ty=0}
  function type(t,cb){stop();ta.value='';changed();if(matchMedia('(prefers-reduced-motion:reduce)').matches){ta.value=t;changed();cb&&setTimeout(cb,500);return}
    let i=0;ty=setInterval(()=>{if(!host.isConnected)return stop();ta.value=t.slice(0,++i);changed();if(/[,;]$/.test(ta.value)||i>=t.length){clearTimeout(tm);paint()}if(i>=t.length){stop();cb&&cb()}},48)}
  function commit(){stop();clearTimeout(tm);paint();const good=items.filter(i=>i.ok);if(!good.length)return;
    const S=o.state(),res=good.map(i=>i.run(S));done=res;ta.value='';bk.innerHTML='';size();skip=new Set();o.onText&&o.onText('');
    [...cards.children].forEach(c=>{if(c.classList.contains('bad'))c.remove();else{c.classList.add('saved');c.querySelector('.as-x').remove()}});
    ok.hidden=true;un.hidden=false;if(ex)ex.hidden=true;say('Zapisane');week([]);o.commit&&o.commit(res)}
  async function undo(){if(!done)return;const r=done;done=null;un.hidden=true;if(o.before)await o.before();r.slice().reverse().forEach(x=>x.undo());cards.innerHTML='';shown=new Map();if(ex)ex.hidden=false;say('Cofnięte');week([]);o.undo&&o.undo(r)}
  ta.addEventListener('input',e=>{e.stopPropagation();stop();o.touched&&o.touched();changed()});ta.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();commit()}});
  ok.onclick=commit;un.onclick=undo;if(ex)ex.onclick=()=>type(typeof o.example==='function'?o.example():o.example);
  ta.value=o.text||'';if(ex)ex.hidden=!!ta.value;size();paint();
  return{type,commit,stop,reset(){done=null;un.hidden=true;ta.value='';cards.innerHTML='';shown=new Map();changed()},destroy(){dead=true;stop()}}}
window.ASYSTENT={parse,coded,mount,add,ymd,dow,stats};
})();
