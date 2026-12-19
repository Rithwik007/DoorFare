import {F as f} from './env.mjs';
import {S,markers} from './story.mjs';
export const ink='#101f31',blue='#133bc1',paper='#f7f9ff', muted='#43546b',white='#ffffff',sky='#c4d5ff';
export function layout(s,late=false,ppt=false){
 const {n,title,kind,area,rows,link}=s, dark=s.dark||n===1||n===15||n===16;
 const fg=dark?white:ink,accent=dark?sky:blue,sub=dark?sky:muted,bg=dark?ink:paper, items=[];
 function t(txt,x,y,w,h,size=24,b=false,color=fg,more={}){items.push({txt,x,y,w,h,size,b,color,...more})}
 const nav=(txt,to,x,w)=>t(txt,x,817,w,47,19,true,accent,{to});
 const rule=(y,x=76,w=1448)=>items.push({rule:true,x,y,w,h:2,color:dark?'#43546b':'#bcc9dc'});
 const table=(values,widths,y,rh,header=false)=>items.push({table:values,widths,x:76,y,rh,w:1448,h:values.length*rh,header});
 t(area.toUpperCase(),76,45,1300,45,18,true,accent);
 if(n!==1)t(title,72,111,1456,104,n===2?57:43,true,fg,{role:'Title'});
 if(kind==='cover'){
 t(title,62,123,1450,218,123,true,white,{role:'Title'});
 t(rows[0],76,351,1450,78,39,true,sky,{role:'Subtitle'});
 t(rows[1],76,480,1450,65,28,true);
 for(let i=2;i<6;i++)t(rows[i],76,565+(i-2)*53,1448,52,24,false,white);
 }else if(kind==='hook'){
 const chosen=+late;
 t('Kempegowda arrival',76,246,675,54,24,false,sub);
 t('Estimated arrival at Gate 1',861,246,675,54,24,false,sub);
 rows.forEach(([x,ready,depart,g],i)=>{
 const y=311+i*128,active=i===chosen;
 t(x,68,y,642,123,71,true,active?white:sky,{action:i,id:i?'later':'earlier'});
 t('Bus '+depart,600,y+42,236,61,24,true,sky);
 t(g,852,y,665,123,71,true,active?white:sky,{id:active?'hookgate':''});
 });
 rule(585);
 t('Allow '+f.allowance+' minutes. Being ready exactly at '+rows[0][2]+' counts.',76,620,1450,61,27,true,white);
 t('Ready at '+rows[chosen][1]+'? '+(chosen?'The '+rows[0][2]+' bus is too early.':'The '+rows[0][2]+' bus still fits.')+'  Select either arrival to compare.',76,689,1450,60,24,false,sky,{id:'hookwhy'});
 }else if(kind==='pairs'||kind==='titles'||kind==='layers'){
 const layer=kind==='layers',rh=kind==='titles'?122:107;
 rows.forEach(([key,value],i)=>{
 const y=242+i*rh;rule(y);
 t(key,76,y+27,382,64,24,true,accent);
 if(layer)items.push({arrow:true,x:415,y:y+34,w:39,h:29,color:blue});
 t(value,layer?490:465,y+25,layer?1034:1059,80,24,false,fg);
 });
 if(kind==='titles')t('Please confirm the title, scope, data use, reviews and evaluation.',76,731,1450,62,24,true,sky);
 }else if(kind==='compare'){
 table(rows,[303,284,332,285,244],251,83,true);
 t('¹ Google limits combinations to supported areas. redBus offers bus tickets.',76,619,1455,61,24,false,ink);
 t('Our focus is keeping a booked leg fixed when a transfer changes.',76,694,1455,66,25,true,blue);
 }else if(kind==='timeline'){
 const fares=f.legs.filter(x=>x.paise).map(x=>'₹'+x.paise/100+' '+x.priceBasis);
 [0,1].forEach(j=>{
 const x=76+j*750;
 t(j?'Overnight and Bengaluru':'Hyderabad, departure day',x,233,700,58,26,true,blue);
 rows[j].forEach(([start,name,end,fare],i)=>{
 const y=320+i*82;
 t(start,x,y,166,58,24,true);
 t(name,x+179,y,312,58,24,false);
 t(end,x+510,y,186,58,24,true,blue);
 });});
 rule(647);
 t(fares.join('   +   ')+'   =   ₹'+(f.total/100).toLocaleString('en-IN')+' indicative',76,674,1455,56,25,true);
 t('Timetable rides and estimated walks. Source age unknown. © OpenStreetMap contributors',76,739,1452,52,19,false,muted);
 }else if(kind==='demo'){
 if(ppt){[0,1,2].forEach(i=>items.push({pic:i,x:76+i*492,y:249,w:464,h:401,alt:'Terminal '+rows[i].arrival+', ready '+rows[i].ready+', '+rows[i].bus+' '+rows[i].depart+', gate '+rows[i].gate+', backup '+rows[i].backup+' '+rows[i].backupAt}));
 t('Open the HTML deck to try another time. Keep both files in the same folder.',76,688,1460,86,24,true,blue);
 }else items.push({demo:true,x:76,y:240,w:1448,h:520})
 }else if(kind==='stats'){
 rows.forEach(([num,detail],i)=>{const x=76+i%3*488,y=222+Math.floor(i/3)*219;t(String(num),x-5,y,464,121,69,true,white);t(detail,x,y+123,472,85,24,false,sky)});
 rule(674);t('Offline Chrome test: no external requests. The sample excludes coordinates.',76,705,1450,75,24,true,white);
 }else if(kind==='agenda'){
 rows.forEach(([v,to],i)=>t(v,76+(i%4)*367,227+Math.floor(i/4)*79,361,60,24,true,blue,{to}));
 }else if(kind==='refs'){
 rows.forEach(([idx,title,loc],i)=>{const y=239+i*165;t('['+idx+']   '+title,76,y,1455,55,24,true);t(loc,143,y+57,1390,89,24,false,blue)});
 t('Accessed '+f.reviewDate+' for every entry.',76,744,1420,53,24,false,muted);
 }else if(kind==='trace'){
 table(rows,[268,891,289],234,79);
 if(n!==29)t(markers[0]+' core only, '+markers[1]+' partial, '+markers[2]+' pending. No release sign-off.',76,741,1442,53,24,true,blue);
 }else if(kind==='qa'){
 rows.forEach(([q,a],i)=>{let y=230+i*188;t(q,76,y,1444,53,24,true,blue);t(a,76,y+56,1440,118,24,false)});
 }
 rule(800);
 nav('Agenda',17,76,153);
 if(link)nav(link[0],link[1],251,390);
 if([2,3,6,7].includes(n))t(f.label,640,818,764,48,18,true,sub);
 else if(n===4)t('Official pages accessed '+f.reviewDate,738,818,635,48,18,false,sub);
 else if(n===8)t('© OpenStreetMap contributors',815,818,590,48,18,false,sub);
 t((n<10?'0':'')+n+' / '+S.length,1382,818,148,46,18,true,sub,{align:'right'});
 return {bg,items};
}