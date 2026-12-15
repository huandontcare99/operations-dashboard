/* =====================================================================
   Operations Meeting Dashboard - logic chính
   1) Vẽ slide giống pptx   2) Form chỉnh sửa   3) Lưu (trình duyệt hoặc Supabase)
   ===================================================================== */
(function(){
'use strict';
const CFG = window.CONFIG || {};
const CLOUD = !!(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY);
const $ = s => document.querySelector(s);
const clone = o => JSON.parse(JSON.stringify(o));
const norm = s => String(s == null ? '' : s).replace(/[ -​]/g,'').replace(/\s+/g,' ').trim().toLowerCase();

/* ---------- tiện ích DOM ---------- */
function h(tag, a, ...kids){
  const e = document.createElement(tag);
  for (const [k,v] of Object.entries(a||{})){
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'style') e.style.cssText = v;
    else if (k === 'value') e.value = v;
    else if (k === 'checked' || k === 'selected' || k === 'disabled') e[k] = !!v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)){ if (c == null || c === false) continue; e.append(c.nodeType ? c : document.createTextNode(c)); }
  return e;
}
const img = (src, cls, st) => h('img', {src:'images/'+src, class:'abs '+(cls||''), style:st||'', alt:'', draggable:'false'});
const box = (st, cls, ...k) => h('div', {class:'abs '+(cls||''), style:st}, ...k);
let toastT;
function toast(m, ms=2600){ const t=$('#toast'); t.textContent=m; t.style.display='block'; clearTimeout(toastT); toastT=setTimeout(()=>t.style.display='none', ms); }

/* ---------- số liệu ---------- */
const nf = v => v==null ? '' : (Number.isInteger(v) ? v : (Math.abs(v)<1 ? +v.toFixed(3) : +v.toFixed(1))).toLocaleString('vi-VN');
const pf = v => v==null ? '' : (Math.round(v*1000)/10).toLocaleString('vi-VN')+'%';
const pf0 = v => Math.round(v*100)+'%';
function parseNum(t, vi){
  if (t == null) return null;
  if (typeof t === 'number') return isFinite(t) ? t : null;
  t = String(t).trim(); if (t === '') return null;
  const pct = t.endsWith('%'); t = t.replace('%','').replace(/\s/g,'');
  if (t.includes(',') && t.includes('.')){
    if (t.lastIndexOf(',') > t.lastIndexOf('.')) t = t.replace(/\./g,'').replace(',','.'); else t = t.replace(/,/g,'');
  } else if (t.includes(',')) t = t.replace(',','.');
  else if (vi && /^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g,'');
  const v = parseFloat(t); if (isNaN(v)) return null;
  return pct ? v/100 : v;
}
const inputVal = (v, pct) => v==null ? '' : (pct ? (Math.round(v*10000)/100)+'%' : String(v)).replace('.',',');

function resolve(b){
  return b.series.map(s=>{
    if (!s.calc) return s;
    const n = b.series.find(x=>norm(x.n)===norm(s.calc.num)), d = b.series.find(x=>norm(x.n)===norm(s.calc.den));
    return {...s, fmt:'pct', d: b.cats.map((_,i)=>{ const a=n&&n.d[i], c=d&&d.d[i]; return (a==null||!c) ? null : a/c; })};
  });
}

/* =====================================================================
   1) VẼ SLIDE
   ===================================================================== */
const PAL = ['#4f81bd','#c0504d','#9bbb59','#8064a2','#4bacc6','#f79646','#2c4d75'];
const NAMEC = {budget:PAL[0], actual:PAL[1], lm:PAL[2]};
const LC = ['#ffffff','#ffd24a','#7ef0c1'];
const colorFor = (n,i) => NAMEC[norm(n)] || PAL[i % PAL.length];

Chart.defaults.font.family = '"Be Vietnam Pro",system-ui,sans-serif';
Chart.defaults.animation = false;
Chart.defaults.devicePixelRatio = 1;
Chart.register({
  id:'dl',
  afterDatasetsDraw(chart){
    const ctx = chart.ctx, hor = chart.options.indexAxis === 'y', isPie = chart.config.type === 'pie';
    ctx.save(); ctx.fillStyle = '#fff'; ctx.font = '600 20px "Be Vietnam Pro",sans-serif';
    ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 4;
    chart.data.datasets.forEach((ds,di)=>{
      const meta = chart.getDatasetMeta(di); if (meta.hidden) return;
      meta.data.forEach((el,i)=>{
        const v = ds.data[i]; if (v == null) return;
        if (isPie){
          const tot = ds.data.reduce((a,b)=>a+(b||0),0), p = tot ? v/tot : 0; if (p < .03) return;
          const c = el.getCenterPoint(); ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText(Math.round(p*100)+'%', c.x, c.y); return;
        }
        const txt = ds._pct ? pf0(v) : nf(v);
        if (ds.type === 'line'){ ctx.textAlign='center'; ctx.textBaseline='bottom'; ctx.fillText(txt, el.x, el.y-12); return; }
        if (hor){ ctx.textAlign='left'; ctx.textBaseline='middle'; ctx.fillText(txt, el.x+6, el.y); return; }
        if (ds.stack){ const hh = Math.abs(el.base-el.y); if (hh < 22) return; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText(txt, el.x, (el.y+el.base)/2); return; }
        ctx.textAlign='center'; ctx.textBaseline='bottom'; ctx.fillText(txt, el.x, el.y-4);
      });
    });
    ctx.restore();
  }
});

function makeChart(canvas, b){
  const hor = !!b.horizontal, ser = resolve(b).filter(s => !(hor && s.type==='line'));
  const lab = c => (c.length > 11 && c.includes(' ')) ? c.split(' ') : c;
  let bi=0, li=0; const ds=[];
  ser.forEach(s=>{
    if (s.type==='line'){
      ds.push({type:'line',label:s.n,data:s.d,borderColor:LC[li%3],backgroundColor:LC[li%3],borderWidth:5,pointRadius:6,tension:0,yAxisID:'y2',_pct:true,order:0}); li++;
    } else {
      ds.push({type:'bar',label:s.n,data:s.d,backgroundColor:colorFor(s.n,bi),yAxisID:hor?undefined:'y',stack:b.stacked?'s':undefined,_pct:!!b.pctBars||s.fmt==='pct',order:1,maxBarThickness:100}); bi++;
    }
  });
  const tick = {color:'#fff', font:{size:21}}, grid = {color:'#ffffff33'};
  const valAxis = {stacked:!!b.stacked, beginAtZero:true, ticks:{...tick,font:{size:20},callback:v=>b.pctBars?pf0(v):nf(v)}, grid, border:{color:'#fff'}};
  const catAxis = {stacked:!!b.stacked, ticks:{...tick,autoSkip:false,maxRotation:0}, grid:{display:false}, border:{color:'#fff'}};
  const scales = hor ? {x:valAxis, y:catAxis}
    : {x:catAxis, y:valAxis, y2:{display:li>0,position:'right',beginAtZero:true,grid:{drawOnChartArea:false},ticks:{...tick,font:{size:20},callback:pf0},border:{color:'#fff'}}};
  return new Chart(canvas, {data:{labels:b.cats.map(lab),datasets:ds},
    options:{indexAxis:hor?'y':'x',responsive:true,maintainAspectRatio:false,layout:{padding:{top:26,right:hor?44:0}},
      plugins:{legend:{display:!b.table,position:'bottom',labels:{color:'#fff',font:{size:22},boxWidth:20}},
        tooltip:{callbacks:{label:c=>' '+c.dataset.label+': '+(c.dataset._pct?pf(c.parsed[hor?'x':'y']):nf(c.parsed[hor?'x':'y']))}}},scales}});
}
function makePie(canvas, b){
  return new Chart(canvas, {type:'pie',data:{labels:b.cats,datasets:[{data:b.d,backgroundColor:PAL,borderColor:'#ffffff',borderWidth:2}]},
    options:{responsive:true,maintainAspectRatio:false,layout:{padding:8},
      plugins:{legend:{position:'bottom',labels:{color:'#fff',font:{size:21},boxWidth:18}},tooltip:{callbacks:{label:c=>' '+c.label+': '+nf(c.parsed)}}}}});
}

function dataTable(b){
  const ser = resolve(b); let bi=0, li=0;
  const t = h('table',{class:'dt'});
  t.append(h('tr',{}, h('th',{}, ''), b.cats.map(c=>h('th',{},c))));
  ser.forEach(s=>{
    const line = s.type==='line' && !b.horizontal; const col = line ? LC[li++%3] : colorFor(s.n,bi++);
    const pct = line || b.pctBars || s.fmt==='pct';
    t.append(h('tr',{}, h('td',{}, h('i',{style:'background:'+col}), s.n), s.d.map(v=>h('td',{}, pct ? pf(v) : nf(v)))));
  });
  return t;
}

function blockView(b, ctx){
  if (b.t==='chart'){
    const cv = h('canvas');
    const w = h('div',{class:'item cb'}, h('div',{class:'cbt'}, b.title?h('span',{class:'lab'},b.title):null, b.unit?h('span',{class:'unit'},b.unit):null), h('div',{class:'cv'},cv), b.table?dataTable(b):null);
    ctx.after.push(()=>ctx.charts.push(makeChart(cv,b))); return w;
  }
  if (b.t==='pie'){
    const cv = h('canvas');
    const w = h('div',{class:'item'}, b.title?h('div',{class:'cbt'},h('span',{class:'lab'},b.title)):null, h('div',{class:'cv'},cv));
    ctx.after.push(()=>ctx.charts.push(makePie(cv,b))); return w;
  }
  if (b.t==='table'){
    const n = b.rows.length, fs = n<=5?34 : n<=8?30 : n<=11?27 : 23, cen = b.center||[];
    const t = h('table',{class:'tb',style:'--fs:'+fs+'px'},
      h('thead',{},h('tr',{},b.head.map(c=>h('th',{},c)))),
      h('tbody',{},b.rows.map(r=>h('tr',{},b.head.map((_,j)=>h('td',{class:cen.includes(j)?'c':''},r[j]==null?'':r[j]))))));
    return h('div',{class:'item tbw'}, b.title?h('span',{class:'lab'},b.title):null, t);
  }
  if (b.t==='image') return h('div',{class:'item'}, b.src?h('img',{class:'imgb',src:b.src,alt:b.caption||''}):h('div',{class:'txt'},'(chưa có ảnh)'), b.caption?h('div',{style:'font-size:26px;margin-top:6px;text-align:center'},b.caption):null);
  if (b.t==='text') return h('div',{class:'item txt'}, b.text||'');
  return h('div');
}

function pill(left, top, by, cls){ return h('div',{class:'pill '+(cls||''),style:`left:${left}px;top:${top}px`}, 'Presented by :', h('b',{},by)); }

function renderSlide(s, ctx){
  const el = h('div',{class:'slide'+(s.layout==='section-a'||s.layout==='qa'?' white':'')});
  const logo = () => img('logo.png','logo'), foot = () => img('bar.png','foot');
  if (s.layout==='cover'){
    el.append(img('swoosh.png','','left:1464px;top:-4px;width:456px;height:1086px'), img('ring.png','','left:976px;top:132px;width:848px;height:848px'),
      box('left:993px;top:144px;width:804px;height:804px;border-radius:50%;background:url(images/cover.jpg) 35% 50%/cover'),
      img('logo.png','','left:596px;top:0;width:728px;height:148px'),
      box('left:71px;top:244px;font-size:80px;font-weight:700;line-height:1.1;white-space:nowrap','',s.title),
      box('left:71px;top:468px;font-size:53px;color:#163b42;white-space:nowrap','',s.month),
      pill(71,867,s.by), box('left:1421px;top:1000px;font-size:27px;font-weight:700','',s.site));
  } else if (s.layout==='agenda'){
    el.append(img('circle.png','','left:1340px;top:-194px;width:746px;height:746px;opacity:.7'), img('ring2.png','','left:904px;top:588px;width:453px;height:453px;opacity:.6'),
      img('quote.png','','left:114px;top:186px;width:263px;height:177px'), logo(),
      box('left:140px;top:420px;font-size:100px;font-weight:700;line-height:1.1','','Agenda'),
      box('left:140px;top:540px;font-size:58px;font-weight:300','',s.time||''));
    (s.items||[]).forEach((t,i)=>{ const y = 344+i*77.5;
      el.append(img('bullet.png','',`left:984px;top:${y}px;width:56px;height:56px;opacity:${i===s.active?1:.7}`),
        box(`left:984px;top:${y}px;width:56px;height:56px;line-height:56px;text-align:center;font-size:26px;font-weight:700`,'',String(i+1)),
        h('div',{class:'ag'+(i===s.active?' on':''),style:`top:${y}px`},t)); });
    el.append(pill(71,867,s.by||''), foot());
  } else if (s.layout==='section-a'){
    el.append(img('band.png','','left:0;top:647px;width:1920px;height:433px'), logo(),
      img('frame-photo.png','','left:12px;top:168px;width:650px;height:790px'),
      box('left:34px;top:190px;width:606px;height:746px;border-radius:30px;background:url(images/photo-doctor.jpg) center/cover'),
      img('quote.png','','left:690px;top:70px;width:240px;height:162px'),
      box('left:877px;top:262px;font-size:147px;font-weight:700;color:#1faa50','',s.title),
      img('bullet.png','','left:1294px;top:491px;width:43px;height:43px;filter:hue-rotate(0deg)'), img('bullet.png','','left:1356px;top:491px;width:43px;height:43px'), img('bullet.png','','left:1423px;top:491px;width:43px;height:43px'),
      pill(1035,841,s.by||'','g'), foot());
    el.querySelector('.pill').style.cssText += ';border-color:#1faa50;color:#1faa50';
  } else if (s.layout==='section-b'){
    el.append(img('deco-optical.png','','left:760px;top:480px;width:544px;height:549px'),
      img('frame-photo.png','','left:1106px;top:128px;width:714px;height:880px'),
      box('left:1116px;top:137px;width:697px;height:863px;border-radius:30px;background:url(images/photo-optical1.jpg) 30% 50%/cover'),
      box('left:382px;top:160px;width:703px;height:490px;border-radius:30px;background:url(images/photo-optical2.jpg) center/cover;border:6px solid #ffffffcc'),
      img('quote.png','','left:113px;top:419px;width:263px;height:177px'), logo(),
      box('left:488px;top:654px;font-size:147px;font-weight:700;line-height:1.1','',s.title),
      pill(501,834,s.by||''), foot());
  } else if (s.layout==='rules'){
    const MK = 'linear-gradient(to right,transparent,#000 4%,#000 96%,transparent),linear-gradient(to bottom,transparent,#000 4%,#000 96%,transparent)';
    const soft = (l,t,w,hh,bg) => box(`left:${l}px;top:${t}px;width:${w}px;height:${hh}px;background:${bg};-webkit-mask-image:${MK};mask-image:${MK};-webkit-mask-composite:source-in;mask-composite:intersect`);
    el.append(foot(), logo(),
      img('rules-pill.png','','left:667px;top:439px;width:557px;height:247px'),
      box('left:709px;top:496px;width:512px;text-align:center;font-size:153px;font-weight:700;line-height:1;letter-spacing:-1px;color:#124617','',s.title||'RULES'),
      soft(1276,585,457,461,'url(images/rules-4.jpg) -63.7px -82.5px/583.7px 632.5px no-repeat'),
      soft(163,111,458,457,'url(images/rules-1.jpg) 0 0/100% 100% no-repeat'),
      img('quote.png','','left:536px;top:620px;width:263px;height:177px'),
      img('quote.png','','left:1143px;top:346px;width:253px;height:170px;transform:rotate(180deg)'),
      soft(162,587,458,457,'url(images/rules-2.jpg) -47.2px 0/505.3px 457px no-repeat'),
      soft(1273,94,458,458,'url(images/rules-3.jpg) 0 0/100% 100% no-repeat'));
  } else if (s.layout==='qa'){
    el.append(img('qa-band.png','','left:0;top:638px;width:1920px;height:442px'), logo(),
      img('quote.png','','left:989px;top:127px;width:211px;height:141px'), foot(),
      box('left:1078px;top:259px;font-size:319px;font-weight:700;line-height:1;color:#00b050;white-space:nowrap','',s.title||'Q&A'),
      box('left:630px;top:175px;width:326px;height:393px;border-radius:54px;background:url(images/qa-2.jpg) center/cover'),
      box('left:72px;top:174px;width:548px;height:394px;border-radius:66px;background:url(images/qa-1.jpg) -99.9px 0/660px 394px no-repeat'),
      box('left:72px;top:583px;width:889px;height:385px;border-radius:64px;background:url(images/qa-3.jpg) center/cover'));
  } else if (s.layout==='end'){
    const L = s.lines||[];
    el.append(logo(), foot(), box('left:0;right:0;top:300px;text-align:center;font-size:110px;font-weight:700','',L[0]||''),
      box('left:0;right:0;top:470px;text-align:center;font-size:48px;font-weight:600','',L[1]||''),
      box('left:260px;right:260px;top:560px;text-align:center;font-size:32px;font-weight:300;line-height:1.5','',L.slice(2).join('\n')));
    el.lastChild.style.whiteSpace='pre-line';
  } else { /* content */
    el.append(logo(), foot());
    if (s.title) el.append(h('div',{class:'ttl'},s.title));
    const bl = s.blocks||[], cm = bl.filter(b=>b.t==='comment'), main = bl.filter(b=>b.t!=='comment');
    const top = s.title ? 140 : 128, bottom = cm.length ? 812 : 1030;
    const area = h('div',{class:'area',style:`top:${top}px;height:${bottom-top}px`});
    let col = null, last = null;
    main.forEach(b=>{
      const v = blockView(b, ctx);
      if (b.stack && last){ if (!col){ col = h('div',{class:'col',style:last.style.cssText}); last.style.cssText='flex:1;min-height:0'; area.replaceChild(col,last); col.append(last); } v.style.flex='1'; col.append(v); return; }
      const g = b.w || 1; v.style.cssText += ';flex:'+g+' 1 0'; area.append(v); last = v; col = null;
      if (b.t==='table'){ v.style.justifyContent='flex-start'; }
    });
    el.append(area);
    if (cm.length){
      const lines = cm.flatMap(c=>c.lines||[]).filter(x=>String(x).trim());
      const len = lines.reduce((a,x)=>a+String(x).length+40,0), fs = len>520?24 : len>330?28 : 34;
      el.append(h('div',{class:'cmt',style:'font-size:'+fs+'px'}, h('div',{class:'h'},'Coment:'),
        h('ul',{}, (lines.length?lines:['…']).map(x=>h('li',{style:lines.length?'':'opacity:.6'},x)))));
    }
  }
  return el;
}

/* ---------- gắn slide vào khung 16:9 có co giãn ---------- */
const ro = new ResizeObserver(es=>es.forEach(e=>fit(e.target)));
function fit(bx){ bx.style.setProperty('--s', bx.clientWidth/1920); }
function destroyCharts(bx){ (bx._charts||[]).forEach(c=>{try{c.destroy()}catch(e){}}); bx._charts=[]; }
/* Dựng slide mới trước, đặt chồng lên bản cũ rồi mới gỡ bản cũ => không bị nháy */
function build(bx, dpr){
  const old = bx.querySelector('.slide'), oldCharts = bx._charts || [], prev = Chart.defaults.devicePixelRatio;
  if (dpr) Chart.defaults.devicePixelRatio = dpr;
  const ctx = {after:[], charts:[]}; const el = renderSlide(bx._slide, ctx);
  bx.append(el); fit(bx); ctx.after.forEach(f=>{ try{f()}catch(e){console.error(e)} });
  bx._charts = ctx.charts; bx._built = true;
  if (old) old.remove(); oldCharts.forEach(c=>{try{c.destroy()}catch(e){}});
  Chart.defaults.devicePixelRatio = prev;
}
const io = new IntersectionObserver(es=>es.forEach(e=>{ if (e.isIntersecting && !e.target._built) build(e.target); }), {rootMargin:'200px 0px'});
/* Dựng dần các slide còn lại lúc rảnh (từ gần màn hình ra xa) để khi cuộn không bị khựng */
let queue = [], pumping = false;
function pump(){
  if (pumping) return; pumping = true;
  const step = ()=>{
    queue = queue.filter(b=>b.isConnected && !b._built);
    if (!queue.length){ pumping = false; return; }
    const mid = innerHeight/2; let best = 0, bd = 1e9;
    queue.forEach((b,k)=>{ const r = b.getBoundingClientRect(), d = Math.abs((r.top+r.bottom)/2-mid); if (d<bd){ bd=d; best=k; } });
    build(queue[best]); setTimeout(step, 50);
  };
  setTimeout(step, 250);
}

/* =====================================================================
   2) LƯU TRỮ
   ===================================================================== */
const LS = 'ops_dash_v1'; let memStore = {};
const local = {
  read(){ try{ return JSON.parse(localStorage.getItem(LS)) || {}; }catch(e){ return memStore; } },
  write(o){ memStore = o; try{ localStorage.setItem(LS, JSON.stringify(o)); }catch(e){ toast('Không ghi được vào trình duyệt (bộ nhớ đầy hoặc đang ở chế độ riêng tư)'); } },
  async list(){ const o=this.read(); if (!Object.keys(o).length){ o['2026-12']={data:clone(window.DEFAULT_DECK),updated_at:new Date().toISOString()}; this.write(o); } return Object.keys(o).sort().reverse(); },
  async get(m){ const r=this.read()[m]; return r?{data:r.data,updated_at:r.updated_at}:null; },
  async put(m,data,loaded,create){ const o=this.read(); if (create && o[m]) throw new Error('Tháng này đã tồn tại'); const t=new Date().toISOString(); o[m]={data,updated_at:t}; this.write(o); return t; }
};

const auth = {
  s:null,
  load(){ try{ this.s = JSON.parse(localStorage.getItem('ops_auth')); }catch(e){ this.s=null; } return !!this.s; },
  save(s){ this.s=s; try{ s ? localStorage.setItem('ops_auth',JSON.stringify(s)) : localStorage.removeItem('ops_auth'); }catch(e){} },
  _set(j, email){ this.save({token:j.access_token, refresh:j.refresh_token, exp:Date.now()+Math.max(60,(j.expires_in||3600)-30)*1000, email:(j.user&&j.user.email)||email||(this.s&&this.s.email)||''}); },
  async login(email,pw){
    const r = await fetch(CFG.SUPABASE_URL+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:CFG.SUPABASE_ANON_KEY,'Content-Type':'application/json'},body:JSON.stringify({email,password:pw})});
    const j = await r.json().catch(()=>({})); if (!r.ok) throw new Error(j.error_description||j.msg||'Sai email hoặc mật khẩu'); this._set(j,email);
  },
  async fresh(){
    if (!this.s) throw new Error('auth');
    if (Date.now() < this.s.exp) return this.s.token;
    const r = await fetch(CFG.SUPABASE_URL+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:CFG.SUPABASE_ANON_KEY,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:this.s.refresh})});
    if (!r.ok){ this.save(null); throw new Error('auth'); }
    this._set(await r.json()); return this.s.token;
  }
};
async function api(path, opt={}){
  const token = await auth.fresh();
  const r = await fetch(CFG.SUPABASE_URL+'/rest/v1/'+path,{...opt,headers:{apikey:CFG.SUPABASE_ANON_KEY,Authorization:'Bearer '+token,'Content-Type':'application/json',...(opt.headers||{})}});
  if (r.status===401){ auth.save(null); throw new Error('auth'); }
  if (!r.ok){ const j=await r.json().catch(()=>({})); const e=new Error(j.message||('Lỗi máy chủ '+r.status)); e.status=r.status; throw e; }
  return r.status===204 ? null : r.json();
}
const cloud = {
  async list(){ return (await api('reports?select=month&order=month.desc')).map(x=>x.month); },
  async get(m){ const a = await api('reports?month=eq.'+encodeURIComponent(m)+'&select=data,updated_at'); return a[0]||null; },
  async put(m,data,loaded,create){
    if (create){
      try{ const a = await api('reports',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify({month:m,data})}); return a[0].updated_at; }
      catch(e){ if (e.status===409) throw new Error('Tháng này đã tồn tại'); throw e; }
    }
    const a = await api('reports?month=eq.'+encodeURIComponent(m)+'&updated_at=eq.'+encodeURIComponent(loaded),{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({data})});
    if (!a.length) throw new Error('conflict'); return a[0].updated_at;
  }
};
const store = CLOUD ? cloud : local;
async function guard(fn){
  try{ return await fn(); }
  catch(e){ if (e.message==='auth'){ await loginModal(); await loadProfile(); applyRole(); if (st.deck) renderDeck(true); return await fn(); } throw e; }
}

/* =====================================================================
   3) TRẠNG THÁI & GIAO DIỆN CHÍNH
   ===================================================================== */
const st = {month:null, months:[], deck:null, loadedAt:null, dirty:false, edit:false, panel:null, role:CLOUD?null:'admin', sections:[], email:''};
const SECTIONS = [['biz','Tổng quan kinh doanh'],['phaco','Phaco'],['optical','Optical'],['mkt','Marketing'],['ops','Hỗ trợ vận hành'],['cs','Dịch vụ khách hàng'],
  ['plan-phaco','Plan: Phaco'],['plan-optical','Plan: Optical'],['plan-mkt','Plan: Marketing'],['plan-ops','Plan: Vận hành'],['plan-cs','Plan: Khách hàng']];
const ROLES = [['pending','Chưa cấp quyền'],['viewer','Chỉ xem'],['editor','Biên tập (theo phần được giao)'],['admin','Quản trị']];
const roleLabel = r => (ROLES.find(x=>x[0]===r)||[0,'?'])[1];
const isAdmin = () => st.role==='admin', canEdit = () => st.role==='admin' || st.role==='editor';
function canEditSlide(s){
  if (st.role==='admin') return true; if (st.role!=='editor') return false;
  const t = s.tag || ''; return !!t && st.sections.some(a=>t===a || t.startsWith(a+'-'));
}
const fmtMonth = m => m ? m.slice(5)+'-'+m.slice(0,4) : '';
function setDirty(v){ st.dirty=v; $('#dirty').style.display = v?'':'none'; $('#bSave').style.display = (v||(st.edit&&canEdit()))?'':'none'; $('#bSave').disabled=!v; }
window.addEventListener('beforeunload', e=>{ if (st.dirty){ e.preventDefault(); e.returnValue=''; } });

function slideTitle(s){
  if (s.title && s.layout!=='cover') return s.title;
  if (s.layout==='cover') return 'Bìa';
  if (s.layout==='agenda') return 'Agenda';
  if (s.layout==='end') return 'Kết thúc';
  if (s.layout==='rules') return 'RULES';
  if (s.layout==='qa') return 'Q&A';
  const b = (s.blocks||[]).find(x=>x.title); return b ? b.title : 'Slide';
}

/* ---------- danh sách slide: thao tác trực tiếp trên DOM, không dựng lại cả trang ---------- */
let listEl = null; const wraps = new Map(); const idx = s => st.deck.slides.indexOf(s);
function anchor(fn, el){   /* giữ nguyên vị trí nhìn thấy của một slide khi bố cục thay đổi */
  const barH = $('#bar').offsetHeight;
  if (!el && listEl) el = [...listEl.children].find(w=>w.getBoundingClientRect().bottom > barH+10);
  const before = el ? el.getBoundingClientRect().top : 0; fn();
  if (el && el.isConnected){ const after = el.getBoundingClientRect().top; if (Math.abs(after-before)>1) window.scrollBy(0, after-before); }
}
function flash(w){ w.classList.add('flash'); setTimeout(()=>w.classList.remove('flash'),1300); }
function makeWrap(s){
  const bx = h('div',{class:'slidebox'}); bx._slide = s;
  const num = h('b'), ttl = h('span',{class:'t'}), adm = isAdmin();
  const head = h('div',{class:'sh'}, num, ttl,
    canEditSlide(s) ? h('button',{class:'btn pri',onclick:()=>openPanel(s)},'✎ Sửa') : h('span',{class:'chip'},'🔒 Không có quyền sửa'),
    adm ? [h('button',{class:'btn',title:'Đưa lên',onclick:()=>moveSlide(s,-1)},'↑'), h('button',{class:'btn',title:'Đưa xuống',onclick:()=>moveSlide(s,1)},'↓'),
           h('button',{class:'btn',onclick:()=>dupSlide(s)},'Nhân đôi'), h('button',{class:'btn danger',onclick:()=>delSlide(s)},'Xóa')] : null);
  const w = h('div',{class:'sw'}, head, bx); w._num=num; w._ttl=ttl; w._bx=bx; wraps.set(s,w);
  ro.observe(bx); io.observe(bx); queue.push(bx); return w;
}
function renumber(){ st.deck.slides.forEach((s,i)=>{ const w = wraps.get(s); if (!w) return; w.id='s'+i; w._num.textContent = i+1; w._ttl.textContent = slideTitle(s); }); }
function renderDeck(keepScroll){
  const y = window.scrollY, d = $('#deck'); ro.disconnect(); io.disconnect(); queue = []; wraps.clear(); d.innerHTML=''; listEl = null;
  if (!st.deck) return;
  listEl = h('div'); d.append(listEl); st.deck.slides.forEach(s=>listEl.append(makeWrap(s)));
  d.append(h('div',{class:'sh addrow',style:'justify-content:center'}, isAdmin()?h('button',{class:'btn pri',onclick:()=>{ const n=st.deck.slides.length; addSlideModal(st.deck.slides[n-1].layout==='end'?n-1:n); }},'+ Thêm slide'):null));
  renumber(); pump(); if (keepScroll) window.scrollTo(0,y);
}
const pend = new Set(); let rbT;
function touch(s){ setDirty(true); pend.add(s); clearTimeout(rbT); rbT = setTimeout(flushRebuild, 320); }
function flushRebuild(){ clearTimeout(rbT); pend.forEach(s=>{ const w = wraps.get(s); if (!w) return; w._bx._slide = s; build(w._bx); w._ttl.textContent = slideTitle(s); if (st.panel===s) $('#ptitle').textContent = 'Slide '+(idx(s)+1)+' · '+slideTitle(s); }); pend.clear(); }
function moveSlide(s,d){
  const a = st.deck.slides, i = idx(s), j = i+d; if (j<0||j>=a.length) return;
  const w = wraps.get(s), o = wraps.get(a[j]);
  anchor(()=>{ [a[i],a[j]]=[a[j],a[i]]; if (d<0) listEl.insertBefore(w,o); else listEl.insertBefore(o,w); renumber(); }, w); setDirty(true);
}
function dupSlide(s){
  const i = idx(s), c = clone(s); st.deck.slides.splice(i+1,0,c); const w = makeWrap(c), src = wraps.get(s);
  anchor(()=>{ listEl.insertBefore(w, src.nextSibling); renumber(); }, src); flash(w); setDirty(true); pump(); toast('Đã nhân đôi: bản sao nằm ngay bên dưới');
}
function delSlide(s){
  if (!confirm('Xóa slide '+(idx(s)+1)+' ('+slideTitle(s)+')?')) return;
  const w = wraps.get(s), nb = (w.previousElementSibling && w.previousElementSibling.classList.contains('sw')) ? w.previousElementSibling : w.nextElementSibling;
  anchor(()=>{ io.unobserve(w._bx); ro.unobserve(w._bx); destroyCharts(w._bx); w.remove(); wraps.delete(s); st.deck.slides.splice(idx(s),1); renumber(); }, nb);
  if (st.panel===s) closePanel(); setDirty(true);
}
function insertSlide(at, s){
  st.deck.slides.splice(at,0,s); const w = makeWrap(s), ref = listEl.children[at] || null;
  listEl.insertBefore(w, ref); renumber(); pump(); setDirty(true); flash(w);
  openPanel(s); setTimeout(()=>w.scrollIntoView({behavior:'smooth',block:'center'}),30);
}

/* ---------- hộp thoại ---------- */
function modal(title, body, actions, wide){
  const m = h('div',{class:'modal'}), close = ()=>m.remove();
  const row = h('div',{class:'row',style:'justify-content:flex-end;margin-top:6px'}, actions.map(a=>h('button',{class:'btn '+(a.cls||''),onclick:async ev=>{ const r = a.fn ? await a.fn(close,ev) : undefined; if (r!==false) close(); }},a.label)));
  m.append(h('div',{class:'mbox'+(wide?' wide':'')}, h('h3',{},title), body, row)); document.body.append(m); return {close, el:m};
}
function loginModal(){
  return new Promise(res=>{
    const err = h('div',{class:'err'}), em = h('input',{type:'email',placeholder:'Email',autocomplete:'username'}), pw = h('input',{type:'password',placeholder:'Mật khẩu',autocomplete:'current-password'});
    const go = async (close)=>{ err.textContent=''; try{ await auth.login(em.value.trim(), pw.value); close(); res(); updateUser(); }catch(e){ err.textContent=e.message; } return false; };
    pw.addEventListener('keydown',e=>{ if (e.key==='Enter') go(()=>mm.close()); });
    const mm = modal('Đăng nhập', h('div',{}, h('p',{style:'margin:0 0 8px;color:#9fb6b3;font-size:14px'},'Dùng tài khoản do quản trị viên cấp.'), em, pw, err), [{label:'Đăng nhập',cls:'pri',fn:go}]);
    setTimeout(()=>em.focus(),50);
  });
}
function updateUser(){
  const c = $('#mode');
  if (!CLOUD){ c.textContent = 'Chế độ thử · lưu trong trình duyệt'; c.className = 'chip'; c.title=''; return; }
  c.textContent = (st.email||'') + ' · ' + roleLabel(st.role);
  c.title = st.role==='editor' ? 'Được sửa: ' + (st.sections.map(t=>(SECTIONS.find(x=>x[0]===t)||[0,t])[1]).join(', ')||'(chưa được giao phần nào)') : '';
  c.className = 'chip ok';
}
function jwtSub(t){ try{ return JSON.parse(atob(t.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).sub; }catch(e){ return 'unknown'; } }
async function loadProfile(){
  if (!CLOUD) return;
  const sub = jwtSub(await auth.fresh());
  const a = await api('profiles?user_id=eq.'+encodeURIComponent(sub)+'&select=role,sections,email');
  const p = a[0] || {role:'pending',sections:[]};
  st.role = p.role || 'pending'; st.sections = p.sections || []; st.email = (auth.s&&auth.s.email) || p.email || '';
}
function applyRole(){
  const ed = canEdit();
  $('#bNew').style.display = isAdmin() ? '' : 'none';
  $('#bEdit').style.display = ed ? '' : 'none';
  if (!ed && st.edit){ st.edit=false; document.body.classList.remove('edit'); closePanel(); }
  updateUser(); setDirty(st.dirty);
}
function blockedScreen(){
  $('#deck').innerHTML=''; $('#month').style.display='none'; $('#bNew').style.display='none'; $('#bEdit').style.display='none'; $('#bShow').style.display='none';
  $('#deck').append(h('div',{id:'empty'}, h('h2',{},'Tài khoản chưa được cấp quyền'), h('p',{},'Bạn đã đăng nhập ('+st.email+') nhưng chưa được quản trị viên cấp quyền xem. Hãy liên hệ quản trị viên, sau đó tải lại trang.'),
    h('button',{class:'btn',onclick:()=>location.reload()},'Tải lại'), ' ', h('button',{class:'btn',onclick:()=>{ auth.save(null); location.reload(); }},'Đăng xuất')));
}

/* ---------- tháng ---------- */
async function refreshMonths(sel){
  st.months = await guard(()=>store.list());
  const s = $('#month'); s.innerHTML=''; st.months.forEach(m=>s.append(h('option',{value:m,selected:m===sel},fmtMonth(m))));
  return st.months;
}
async function loadMonth(m){
  const r = await guard(()=>store.get(m));
  st.month = m; st.deck = r ? r.data : clone(window.DEFAULT_DECK); st.loadedAt = r ? r.updated_at : null;
  if (!st.deck.slides) st.deck = clone(window.DEFAULT_DECK);
  $('#month').value = m; setDirty(false); closePanel(); renderDeck();
}
function nextMonth(m){ if (!m){ const d=new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'); } let [y,mo]=m.split('-').map(Number); mo++; if (mo>12){mo=1;y++;} return y+'-'+String(mo).padStart(2,'0'); }
function rollDeck(deck, m){
  const d = clone(deck);
  d.slides.forEach(s=>{
    (s.blocks||[]).forEach(b=>{
      if (b.t==='chart'){ const A=b.series.find(x=>norm(x.n)==='actual'), L=b.series.find(x=>norm(x.n)==='lm'); if (A&&L&&!A.calc&&!L.calc){ L.d=A.d.slice(); A.d=b.cats.map(()=>null); } }
      if (b.t==='comment') b.lines=[''];
    });
    if (s.layout==='cover') s.month = 'Month: '+fmtMonth(m);
  });
  return d;
}
function newMonthModal(first){
  const inp = h('input',{type:'month',value:nextMonth(st.months[0])}), chk = h('input',{type:'checkbox',checked:!first&&!!st.deck,id:'roll'});
  const body = h('div',{}, h('label',{class:'f'},'Tháng cần tạo'), inp,
    first||!st.deck ? h('p',{style:'color:#9fb6b3;font-size:14px'},'Sẽ tạo từ bộ slide mẫu.') :
    h('label',{style:'display:flex;gap:8px;align-items:flex-start;font-size:14px'}, chk, h('span',{},'Sao chép từ tháng đang xem ('+fmtMonth(st.month)+'): số Actual chuyển sang cột LM, Actual để trống, xóa phần comment. Budget và các bảng được giữ nguyên.')));
  modal(first?'Tạo tháng đầu tiên':'Tạo tháng mới', body, [{label:'Hủy'},{label:'Tạo',cls:'pri',fn:async()=>{
    const m = inp.value; if (!/^\d{4}-\d{2}$/.test(m)){ toast('Hãy chọn tháng'); return false; }
    let deck = (!first && st.deck) ? (chk.checked ? rollDeck(st.deck,m) : clone(st.deck)) : clone(window.DEFAULT_DECK);
    if (first||!st.deck||!chk.checked){ const c=deck.slides.find(s=>s.layout==='cover'); if (c) c.month='Month: '+fmtMonth(m); }
    try{ await guard(()=>store.put(m,deck,null,true)); await refreshMonths(m); await loadMonth(m); toast('Đã tạo tháng '+fmtMonth(m)); }
    catch(e){ toast(e.message); return false; }
  }}]);
}

/* ---------- lưu ---------- */
async function save(){
  if (!st.dirty) return;
  try{
    st.loadedAt = await guard(()=>store.put(st.month, st.deck, st.loadedAt, false));
    setDirty(false); toast('Đã lưu tháng '+fmtMonth(st.month));
  }catch(e){
    if (e.message==='conflict' && st.role==='editor'){ await mergeSave(); return; }
    if (e.message==='conflict'){
      modal('Có người vừa lưu bản mới hơn', h('p',{style:'font-size:14px'},'Dữ liệu tháng này đã được người khác cập nhật sau khi bạn mở. Bạn muốn làm gì?'), [
        {label:'Tải bản mới (bỏ thay đổi của tôi)',fn:async()=>{ await loadMonth(st.month); }},
        {label:'Ghi đè bằng bản của tôi',cls:'warn',fn:async()=>{ try{ const r=await guard(()=>store.get(st.month)); st.loadedAt=await guard(()=>store.put(st.month,st.deck,r.updated_at,false)); setDirty(false); toast('Đã ghi đè'); }catch(e2){ toast(e2.message); } }}]);
    } else toast('Không lưu được: '+e.message, 5000);
  }
}

/* Người biên tập: khi có người khác vừa lưu, giữ phần của người khác và chỉ ghi phần của mình */
async function mergeSave(){
  try{
    const r = await guard(()=>store.get(st.month)), srv = clone(r.data), loc = st.deck;
    if (srv.slides.length !== loc.slides.length){ toast('Quản trị viên vừa thay đổi cấu trúc báo cáo, đang tải bản mới (thay đổi chưa lưu của bạn sẽ mất).',5000); await loadMonth(st.month); return; }
    srv.slides.forEach((sl,i)=>{ if (canEditSlide(sl)) srv.slides[i] = loc.slides[i]; });
    const t = await guard(()=>store.put(st.month, srv, r.updated_at, false));
    st.deck = srv; st.loadedAt = t; setDirty(false); closePanel(); renderDeck(true); toast('Đã lưu (đã gộp với thay đổi của người khác)');
  }catch(e){ toast('Không lưu được: '+e.message, 5000); }
}

/* ---------- trình chiếu ---------- */
let showI = 0;
function currentIndex(){ const sw=[...document.querySelectorAll('.sw')]; for (let k=0;k<sw.length;k++){ if (sw[k].getBoundingClientRect().bottom > 120) return Math.min(k, st.deck.slides.length-1); } return 0; }
function drawShow(){ const bx=$('#sbox'); bx._slide=st.deck.slides[showI]; build(bx, Math.min(2, window.devicePixelRatio||1)); }
function openShow(i){ if (!st.deck) return; showI=i; $('#show').classList.add('on'); ro.observe($('#sbox')); drawShow(); if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(()=>{}); }
function closeShow(){ $('#show').classList.remove('on'); ro.unobserve($('#sbox')); destroyCharts($('#sbox')); if (document.fullscreenElement) document.exitFullscreen().catch(()=>{}); }
function stepShow(d){ const n=showI+d; if (n<0||n>=st.deck.slides.length) return; showI=n; drawShow(); }

/* =====================================================================
   4) BẢNG CHỈNH SỬA
   ===================================================================== */
function closePanel(){ st.panel=null; document.body.classList.remove('panel'); }
function revealSlide(s){
  if (innerWidth < 900) return; const w = wraps.get(s); if (!w) return;
  const barH = $('#bar').offsetHeight, r = w.getBoundingClientRect();
  if (r.top < barH || r.bottom > innerHeight) window.scrollTo({top: window.scrollY + r.top - barH - 8, behavior:'smooth'});
}
function openPanel(s){
  if (typeof s === 'number') s = st.deck.slides[s];
  if (!canEditSlide(s)){ toast('Bạn không có quyền sửa phần này'); return; }
  flushRebuild(); const i = idx(s), wasOpen = st.panel === s;
  st.panel = s; document.body.classList.add('panel'); $('#panel').style.top = $('#bar').offsetHeight+'px'; const keep = wasOpen ? $('#pbody').scrollTop : 0;
  const body = $('#pbody'); body.innerHTML=''; $('#ptitle').textContent = 'Slide '+(i+1)+' · '+slideTitle(s); if (!wasOpen) revealSlide(s);
  if (isAdmin() && ['content','section-a','section-b'].includes(s.layout)){ const sel = h('select',{}, h('option',{value:''},'(không gán: chỉ quản trị viên sửa)'), SECTIONS.map(([t,l])=>h('option',{value:t,selected:s.tag===t},l))); sel.addEventListener('change',()=>{ if (sel.value) s.tag = sel.value; else delete s.tag; touch(s); renumber(); }); body.append(card('Phần phụ trách (dùng để phân quyền)', sel)); }
  const T = (label, obj, key, ml) => { const inp = ml ? h('textarea',{rows:3}) : h('input',{type:'text'}); inp.value = obj[key]==null?'':obj[key];
    inp.addEventListener('input',()=>{ obj[key]=inp.value; touch(s); }); return h('div',{}, h('label',{class:'f'},label), inp); };
  if (s.layout==='cover') body.append(card('Bìa', T('Tiêu đề',s,'title'), T('Dòng tháng (VD: Month: 12-2026)',s,'month'), T('Người trình bày',s,'by'), T('Website',s,'site')));
  else if (s.layout==='agenda'){
    const sel = h('select',{}, (s.items||[]).map((t,k)=>h('option',{value:k,selected:k===s.active},(k+1)+'. '+t))); sel.addEventListener('change',()=>{ s.active=+sel.value; touch(s); });
    const it = h('textarea',{rows:8}); it.value=(s.items||[]).join('\n'); it.addEventListener('input',()=>{ s.items=it.value.split('\n').filter(x=>x.trim()); touch(s); });
    body.append(card('Agenda', h('label',{class:'f'},'Mục đang được tô đậm'), sel, T('Thời gian',s,'time'), T('Người trình bày',s,'by'), h('label',{class:'f'},'Các mục (mỗi dòng một mục)'), it));
  } else if (s.layout==='section-a'||s.layout==='section-b') body.append(card('Trang tiêu đề phần', T('Tiêu đề',s,'title'), T('Người trình bày',s,'by')));
  else if (s.layout==='rules'||s.layout==='qa') body.append(card(s.layout==='qa'?'Trang Q&A':'Trang RULES', T('Chữ lớn',s,'title')));
  else if (s.layout==='end'){ const t=h('textarea',{rows:8}); t.value=(s.lines||[]).join('\n'); t.addEventListener('input',()=>{ s.lines=t.value.split('\n'); touch(s); }); body.append(card('Trang kết thúc', h('label',{class:'f'},'Nội dung (dòng 1 = chữ lớn, dòng 2 = tên đơn vị, các dòng sau = địa chỉ, liên hệ)'), t)); }
  else {
    body.append(card('Slide', T('Tiêu đề (thanh xanh phía trên, để trống nếu không cần)', s, 'title')));
    (s.blocks||[]).forEach((b,k)=> body.append(blockEditor(s,b,k)));
    body.append(card('Thêm khối vào slide', h('div',{class:'row',style:'margin:0'}, [['chart','Biểu đồ'],['pie','Biểu đồ tròn'],['table','Bảng'],['comment','Ghi chú'],['image','Hình ảnh'],['text','Văn bản']].map(([t,l])=>
      h('button',{class:'btn',onclick:()=>{ s.blocks=s.blocks||[]; s.blocks.push(newBlock(t)); touch(s); openPanel(s); }},'+ '+l)))));
  }
  body.scrollTop = keep;
}
function card(title, ...kids){ return h('div',{class:'card'}, h('h4',{},h('span',{},title)), kids); }
function newBlock(t){
  const bar=(n,d)=>({n,d,type:'bar'});
  if (t==='chart') return {t:'chart',title:'Biểu đồ mới',table:true,cats:['A','B','C'],series:[bar('Budget',[10,20,30]),bar('Actual',[8,15,25]),bar('LM',[9,18,28]),{n:'%HT',type:'line',fmt:'pct',calc:{num:'Actual',den:'Budget'}}]};
  if (t==='pie') return {t:'pie',title:'Breakdown',cats:['A','B','C'],d:[50,30,20]};
  if (t==='table') return {t:'table',head:['Cột 1','Cột 2','Cột 3'],rows:[['','',''],['','','']]};
  if (t==='comment') return {t:'comment',lines:['']};
  if (t==='image') return {t:'image',src:'',caption:''};
  return {t:'text',text:''};
}
const BT = {chart:'Biểu đồ cột / đường',pie:'Biểu đồ tròn',table:'Bảng',comment:'Ghi chú (Coment)',image:'Hình ảnh',text:'Văn bản'};

function blockEditor(s,b,k){
  const T = () => touch(s), redo = () => { touch(s); openPanel(s); };
  const head = h('h4',{}, h('span',{},BT[b.t]||b.t),
    h('button',{class:'btn',onclick:()=>{ if (k>0){ const a=s.blocks; [a[k-1],a[k]]=[a[k],a[k-1]]; redo(); } }},'←'),
    h('button',{class:'btn',onclick:()=>{ const a=s.blocks; if (k<a.length-1){ [a[k+1],a[k]]=[a[k],a[k+1]]; redo(); } }},'→'),
    h('button',{class:'btn danger',onclick:()=>{ if (confirm('Xóa khối này?')){ s.blocks.splice(k,1); redo(); } }},'✕'));
  const kids = [head];
  const field = (lab, obj, key, ml) => { const inp = ml?h('textarea',{rows:ml}):h('input',{type:'text'}); inp.value=obj[key]==null?'':obj[key]; inp.addEventListener('input',()=>{ obj[key]=inp.value; T(); }); return [h('label',{class:'f'},lab), inp]; };
  const chk = (lab, key, after) => h('label',{style:'display:flex;gap:6px;align-items:center;font-size:13px;margin:6px 12px 0 0'}, h('input',{type:'checkbox',checked:!!b[key],onchange:e=>{ b[key]=e.target.checked; after?redo():T(); }}), lab);
  const layoutRow = () => h('div',{class:'row',style:'align-items:center'}, h('label',{style:'font-size:13px'},'Độ rộng tương đối '), h('input',{type:'number',step:'0.1',min:'0.2',value:b.w||1,style:'width:70px;background:#0b1a1d;border:1px solid #fff3;color:#fff;border-radius:6px;padding:4px',oninput:e=>{ b.w=parseFloat(e.target.value)||1; T(); }}), chk('Xếp dưới khối trước','stack'));

  if (b.t==='chart'||b.t==='pie'||b.t==='table'){
    kids.push(...field(b.t==='table'?'Nhãn phía trên bảng (tùy chọn)':'Tiêu đề (ô xanh)', b,'title'));
    if (b.t==='chart') kids.push(...field('Đơn vị (VD: ĐVT: bil)', b,'unit'), h('div',{class:'row',style:'margin-top:2px'}, chk('Bảng số dưới biểu đồ','table'), chk('Giá trị là tỷ lệ %','pctBars'), chk('Cột chồng','stacked'), chk('Thanh ngang','horizontal')));
  }
  if (b.t==='chart') kids.push(chartGrid(b,T,redo));
  else if (b.t==='pie') kids.push(pieGrid(b,T,redo));
  else if (b.t==='table') kids.push(tableGrid(b,T,redo));
  else if (b.t==='comment'){ const t=h('textarea',{rows:6}); t.value=(b.lines||[]).join('\n'); t.addEventListener('input',()=>{ b.lines=t.value.split('\n'); T(); }); kids.push(h('label',{class:'f'},'Mỗi dòng là một gạch đầu dòng'), t); }
  else if (b.t==='text') kids.push(...field('Nội dung', b,'text',6));
  else if (b.t==='image'){
    const f = h('input',{type:'file',accept:'image/*'}); f.addEventListener('change',async()=>{ if (!f.files[0]) return; try{ b.src = await shrink(f.files[0]); redo(); }catch(e){ toast('Không đọc được ảnh'); } });
    kids.push(h('label',{class:'f'},'Chọn ảnh từ máy (tự nén còn ≤ 1400px)'), f, b.src?h('img',{src:b.src,style:'max-width:100%;max-height:140px;margin-top:8px;border-radius:6px'}):null, ...field('Hoặc dán địa chỉ ảnh (URL)', b,'src'), ...field('Chú thích', b,'caption'));
  }
  if (b.t!=='comment') kids.push(layoutRow());
  return h('div',{class:'card'}, kids);
}
function shrink(file){
  return new Promise((ok,no)=>{ const r=new FileReader(); r.onerror=no; r.onload=()=>{ const im=new Image(); im.onerror=no; im.onload=()=>{ const sc=Math.min(1,1400/Math.max(im.width,im.height)), c=document.createElement('canvas'); c.width=Math.round(im.width*sc); c.height=Math.round(im.height*sc); c.getContext('2d').drawImage(im,0,0,c.width,c.height); ok(c.toDataURL('image/jpeg',.78)); }; im.src=r.result; }; r.readAsDataURL(file); });
}

/* ---------- lưới nhập biểu đồ ---------- */
const cellStyle = 'width:100%';
function chartGrid(b,T,redo){
  const calcCells = [];
  const refresh = () => { const rs = resolve(b); calcCells.forEach(([si,ri,td])=>{ td.textContent = pf(rs[si].d[ri]); }); };
  const names = () => b.series.filter(x=>!x.calc).map(x=>x.n);
  const th = [h('th',{},'')];
  b.series.forEach((s,j)=>{
    const nm = h('input',{type:'text',value:s.n}); nm.addEventListener('input',()=>{ s.n=nm.value; T(); });
    const ty = h('select',{}, h('option',{value:'bar',selected:s.type!=='line'},'Cột'), h('option',{value:'line',selected:s.type==='line'&&!s.calc},'Đường % (nhập tay)'), h('option',{value:'calc',selected:!!s.calc},'Đường % tự tính'));
    ty.addEventListener('change',()=>{ if (ty.value==='calc'){ const n=names().filter(x=>x!==s.n); s.type='line'; s.fmt='pct'; s.calc={num:n[1]||n[0]||'',den:n[0]||''}; } else { delete s.calc; s.type=ty.value; if (ty.value==='line') s.fmt='pct'; else delete s.fmt; s.d=s.d||b.cats.map(()=>null); } redo(); });
    const extra = [];
    if (s.calc){
      const opt = v => names().filter(x=>x!==s.n).map(x=>h('option',{value:x,selected:x===v},x));
      const a=h('select',{},opt(s.calc.num)), c=h('select',{},opt(s.calc.den));
      a.addEventListener('change',()=>{ s.calc.num=a.value; T(); refresh(); }); c.addEventListener('change',()=>{ s.calc.den=c.value; T(); refresh(); });
      extra.push(h('div',{style:'font-size:11px;color:#9fb6b3;margin-top:2px'},'= ',a,' ÷ ',c));
    }
    th.push(h('th',{}, nm, ty, ...extra, h('button',{class:'btn danger',style:'margin-top:3px',onclick:()=>{ b.series.splice(j,1); redo(); }},'✕ cột')));
  });
  const rs = resolve(b), rows = b.cats.map((c,r)=>{
    const ci = h('input',{type:'text',value:c}); ci.addEventListener('input',()=>{ b.cats[r]=ci.value; T(); });
    const tds = [h('td',{},ci)];
    b.series.forEach((s,j)=>{
      if (s.calc){ const td=h('td',{class:'ro'},pf(rs[j].d[r])); calcCells.push([j,r,td]); tds.push(td); return; }
      const pct = !!b.pctBars || s.fmt==='pct'; s.d = s.d || []; const inp = h('input',{type:'text',inputmode:'decimal',value:inputVal(s.d[r],pct)});
      inp.addEventListener('input',()=>{ s.d[r]=parseNum(inp.value); T(); refresh(); }); tds.push(h('td',{},inp));
    });
    tds.push(h('td',{},h('button',{class:'btn danger',onclick:()=>{ b.cats.splice(r,1); b.series.forEach(s=>{ if(s.d) s.d.splice(r,1); }); redo(); }},'✕')));
    return h('tr',{},tds);
  });
  const grid = h('div',{class:'gridw'}, h('table',{}, h('thead',{},h('tr',{},th,h('th',{}))), h('tbody',{},rows)));
  return h('div',{}, h('label',{class:'f'},'Số liệu (hàng = mục, cột = nhóm số)'), grid,
    h('div',{class:'row'},
      h('button',{class:'btn',onclick:()=>{ b.cats.push('Mục mới'); b.series.forEach(s=>{ if(!s.calc){ s.d=s.d||[]; s.d.push(null); } }); redo(); }},'+ Hàng'),
      h('button',{class:'btn',onclick:()=>{ b.series.push({n:'Cột mới',type:'bar',d:b.cats.map(()=>null)}); redo(); }},'+ Cột số'),
      h('button',{class:'btn',onclick:()=>pasteModal(b,redo)},'Dán từ Excel'), importBtn(b,redo)),
    h('p',{class:'hint'},'Gõ số bình thường (có thể dùng dấu phẩy). Với cột tỷ lệ gõ 48% hoặc 0,48. Cột "tự tính" (như %HT = Actual ÷ Budget) tự cập nhật, không cần nhập.'));
}
function pieGrid(b,T,redo){
  const rows = b.cats.map((c,r)=>{
    const ci=h('input',{type:'text',value:c}); ci.addEventListener('input',()=>{ b.cats[r]=ci.value; T(); });
    const vi=h('input',{type:'text',inputmode:'decimal',value:inputVal(b.d[r])}); vi.addEventListener('input',()=>{ b.d[r]=parseNum(vi.value)||0; T(); });
    return h('tr',{},h('td',{},ci),h('td',{},vi),h('td',{},h('button',{class:'btn danger',onclick:()=>{ b.cats.splice(r,1); b.d.splice(r,1); redo(); }},'✕')));
  });
  return h('div',{}, h('label',{class:'f'},'Số liệu'), h('div',{class:'gridw'},h('table',{},h('thead',{},h('tr',{},h('th',{},'Mục'),h('th',{},'Giá trị'),h('th',{}))),h('tbody',{},rows))),
    h('div',{class:'row'}, h('button',{class:'btn',onclick:()=>{ b.cats.push('Mục mới'); b.d.push(0); redo(); }},'+ Hàng'), h('button',{class:'btn',onclick:()=>pasteModal(b,redo)},'Dán từ Excel')),
    h('p',{class:'hint'},'Chỉ cần nhập giá trị, phần trăm trên biểu đồ tự tính.'));
}
function tableGrid(b,T,redo){
  const th = b.head.map((c,j)=>{ const inp=h('input',{type:'text',value:c}); inp.addEventListener('input',()=>{ b.head[j]=inp.value; T(); });
    return h('th',{},inp,h('button',{class:'btn danger',style:'margin-top:3px',onclick:()=>{ b.head.splice(j,1); b.rows.forEach(r=>r.splice(j,1)); redo(); }},'✕ cột')); });
  const rows = b.rows.map((r,ri)=>{
    const tds = b.head.map((_,j)=>{ const ta=h('textarea',{rows:Math.min(5,Math.max(1,String(r[j]||'').split('\n').length)),style:'field-sizing:content;min-width:110px'}); ta.value=r[j]==null?'':r[j]; ta.addEventListener('input',()=>{ r[j]=ta.value; T(); }); return h('td',{},ta); });
    tds.push(h('td',{},h('button',{class:'btn danger',onclick:()=>{ b.rows.splice(ri,1); redo(); }},'✕')));
    return h('tr',{},tds);
  });
  return h('div',{}, h('label',{class:'f'},'Nội dung bảng (Enter trong ô = xuống dòng)'), h('div',{class:'gridw'},h('table',{},h('thead',{},h('tr',{},th,h('th',{}))),h('tbody',{},rows))),
    h('div',{class:'row'}, h('button',{class:'btn',onclick:()=>{ b.rows.push(b.head.map(()=>'')); redo(); }},'+ Hàng'), h('button',{class:'btn',onclick:()=>{ b.head.push('Cột mới'); b.rows.forEach(r=>r.push('')); redo(); }},'+ Cột'),
      h('button',{class:'btn',onclick:()=>pasteModal(b,redo)},'Dán từ Excel'), importBtn(b,redo)));
}

/* ---------- nhập từ Excel (dán hoặc file .xlsx) ---------- */
function applyMatrix(b, mat){
  mat = mat.map(r=>r.map(c=>c==null?'':c)).filter(r=>r.some(c=>String(c).trim()!==''));
  if (mat.length<1) return toast('Không có dữ liệu để nhập');
  if (b.t==='table'){
    const head = mat[0].map(String); b.head = head; b.rows = mat.slice(1).map(r=>head.map((_,j)=>r[j]==null?'':String(r[j]))); return;
  }
  const head = mat[0], rows = mat.slice(1);
  if (b.t==='pie'){ b.cats = rows.map(r=>String(r[0]).trim()); b.d = rows.map(r=>parseNum(r[1],true)||0); return; }
  b.cats = rows.map(r=>String(r[0]).trim());
  const touched = new Set();
  for (let j=1;j<head.length;j++){
    const name = String(head[j]).trim(); if (!name) continue;
    const vals = rows.map(r=>parseNum(r[j],true));
    const ex = b.series.find(s=>norm(s.n)===norm(name));
    if (ex){ if (!ex.calc){ ex.d = vals; touched.add(ex); } else touched.add(ex); }
    else { const s = name.startsWith('%') ? {n:name,type:'line',fmt:'pct',d:vals} : {n:name,type:'bar',d:vals}; b.series.push(s); touched.add(s); }
  }
  b.series.forEach(s=>{ if (!s.calc && !touched.has(s)){ s.d = b.cats.map((_,i)=>(s.d&&s.d[i]!=null)?s.d[i]:null); } });
}
function pasteModal(b, redo){
  const ta = h('textarea',{rows:9,placeholder:'Dán vùng ô đã copy từ Excel vào đây.\nHàng đầu = tên cột, cột đầu = tên mục.'});
  modal('Dán dữ liệu từ Excel', h('div',{}, ta, h('p',{class:'hint'},'Với biểu đồ: các cột trùng tên (Budget, Actual, LM...) sẽ được cập nhật, cột "tự tính" bỏ qua. Với bảng: thay toàn bộ nội dung.')), [{label:'Hủy'},{label:'Áp dụng',cls:'pri',fn:()=>{ const mat = ta.value.replace(/\r/g,'').split('\n').map(l=>l.split('\t')); applyMatrix(b,mat); redo(); }}]);
}
function importBtn(b, redo){
  const f = h('input',{type:'file',accept:'.xlsx,.xls,.csv',style:'display:none'});
  f.addEventListener('change',async()=>{ const file=f.files[0]; if (!file) return; if (!window.XLSX){ toast('Thư viện đọc Excel chưa tải xong, thử lại sau vài giây'); return; }
    try{ const wb = XLSX.read(await file.arrayBuffer(),{type:'array'}); const ws = wb.Sheets[wb.SheetNames[0]]; applyMatrix(b, XLSX.utils.sheet_to_json(ws,{header:1,raw:true,defval:''})); redo(); toast('Đã nhập từ '+file.name); }
    catch(e){ toast('Không đọc được file: '+e.message); } f.value=''; });
  return h('span',{}, f, h('button',{class:'btn',onclick:()=>f.click()},'Nhập file Excel'));
}

/* ---------- thêm slide ---------- */
function addSlideModal(at){
  const T = {
    'Biểu đồ + ghi chú':()=>({layout:'content',blocks:[newBlock('chart'),newBlock('pie'),newBlock('comment')]}),
    'Bảng':()=>({layout:'content',title:'Tiêu đề bảng',blocks:[newBlock('table')]}),
    'Chỉ ghi chú / văn bản':()=>({layout:'content',title:'Tiêu đề',blocks:[newBlock('text')]}),
    'Hình ảnh':()=>({layout:'content',title:'Hình ảnh',blocks:[newBlock('image')]}),
    'Trang tiêu đề phần (kiểu Phaco)':()=>({layout:'section-a',title:'Tiêu đề',by:'Phụ trách'}),
    'Trang tiêu đề phần (kiểu Optical)':()=>({layout:'section-b',title:'Tiêu đề',by:'Phụ trách'}),
    'Agenda':()=>({layout:'agenda',active:0,items:['Overview Business','Overview by BU','Marketing activities','Operation support','Customer service','Plan for next month','Q&A'],time:'14h00 – 16h30',by:'H.COO'})};
  const m = modal('Thêm slide mới', h('div',{style:'display:grid;gap:8px'}, Object.keys(T).map(k=>h('button',{class:'btn',style:'text-align:left;padding:10px',onclick:()=>{ m.close(); insertSlide(at, T[k]()); }},k))), [{label:'Đóng'}]);
}

/* ---------- menu ⋯ ---------- */
function moreModal(){
  const act = (label, fn, cls) => h('button',{class:'btn '+(cls||''),style:'text-align:left;padding:10px',onclick:async()=>{ m.close(); await fn(); }},label);
  const list = [];
  if (st.deck) list.push(act('Tải xuống bản sao lưu (.json) của tháng này', ()=>{ const a=h('a',{href:URL.createObjectURL(new Blob([JSON.stringify(st.deck)],{type:'application/json'})),download:'operations-'+st.month+'.json'}); document.body.append(a); a.click(); a.remove(); }));
  if (isAdmin()){
    list.push(act('Nhập từ file sao lưu .json (thay nội dung tháng này)', ()=>{ const f=h('input',{type:'file',accept:'.json'}); f.addEventListener('change',async()=>{ try{ const d=JSON.parse(await f.files[0].text()); if (!d.slides) throw 0; st.deck=d; setDirty(true); renderDeck(); toast('Đã nhập. Bấm Lưu để ghi lại.'); }catch(e){ toast('File không đúng định dạng'); } }); f.click(); }));
    list.push(act('Khôi phục bộ slide mẫu cho tháng này', ()=>{ if (confirm('Thay toàn bộ nội dung tháng này bằng bộ mẫu?')){ st.deck=clone(window.DEFAULT_DECK); const c=st.deck.slides.find(s=>s.layout==='cover'); if (c) c.month='Month: '+fmtMonth(st.month); setDirty(true); renderDeck(); } }, 'danger'));
  }
  if (CLOUD){
    if (isAdmin()) list.unshift(act('👥 Quản lý người dùng và phân quyền', usersModal, 'pri'));
    list.push(act('Đổi mật khẩu', passwordModal));
    list.push(act('Đăng xuất ('+(st.email||'')+')', ()=>{ auth.save(null); location.reload(); }));
  }
  const m = modal('Tùy chọn', h('div',{style:'display:grid;gap:8px'}, list), [{label:'Đóng'}]);
}
function passwordModal(){
  const a = h('input',{type:'password',placeholder:'Mật khẩu mới (từ 8 ký tự)',autocomplete:'new-password'}), c = h('input',{type:'password',placeholder:'Nhập lại mật khẩu mới',autocomplete:'new-password'}), err = h('div',{class:'err'});
  modal('Đổi mật khẩu', h('div',{},a,c,err), [{label:'Hủy'},{label:'Đổi',cls:'pri',fn:async()=>{
    if (a.value.length<8){ err.textContent='Mật khẩu cần ít nhất 8 ký tự'; return false; } if (a.value!==c.value){ err.textContent='Hai mật khẩu chưa giống nhau'; return false; }
    try{ const t = await auth.fresh(); const r = await fetch(CFG.SUPABASE_URL+'/auth/v1/user',{method:'PUT',headers:{apikey:CFG.SUPABASE_ANON_KEY,Authorization:'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify({password:a.value})});
      if (!r.ok){ const j = await r.json().catch(()=>({})); err.textContent = j.msg||j.message||'Không đổi được mật khẩu'; return false; } toast('Đã đổi mật khẩu'); }
    catch(e){ err.textContent = e.message; return false; } }}]);
}
async function usersModal(){
  let rows; try{ rows = await guard(()=>api('profiles?select=user_id,email,role,sections&order=email.asc')); }catch(e){ toast('Không tải được danh sách: '+e.message,5000); return; }
  const me = jwtSub(await auth.fresh()), body = h('div',{});
  body.append(h('p',{class:'hint',style:'margin:0 0 10px'},'Thêm người mới: vào Supabase → Authentication → Users → Add user (email + mật khẩu). Người đó sẽ hiện ở đây với trạng thái "Chưa cấp quyền", bạn chọn quyền rồi bấm Lưu.'));
  rows.forEach(r=>{
    const sel = h('select',{disabled:r.user_id===me}, ROLES.map(([v,l])=>h('option',{value:v,selected:v===r.role},l)));
    const boxes = SECTIONS.map(([t,l])=>h('label',{class:'sec'}, h('input',{type:'checkbox','data-t':t,checked:(r.sections||[]).includes(t)}), l));
    const secs = h('div',{class:'secs',style:r.role==='editor'?'':'display:none'}, h('div',{class:'hint',style:'margin:0 0 4px'},'Được sửa các phần:'), boxes);
    sel.addEventListener('change',()=>{ secs.style.display = sel.value==='editor' ? '' : 'none'; });
    const msg = h('span',{class:'hint'});
    const save = h('button',{class:'btn pri',onclick:async()=>{
      const sections = sel.value==='editor' ? boxes.map(b=>b.querySelector('input')).filter(i=>i.checked).map(i=>i.getAttribute('data-t')) : [];
      try{ const a = await guard(()=>api('profiles?user_id=eq.'+encodeURIComponent(r.user_id),{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({role:sel.value,sections})}));
        if (!a.length) throw new Error('Không có quyền cập nhật'); r.role = sel.value; r.sections = sections; msg.textContent = 'Đã lưu'; }catch(e){ msg.textContent = 'Lỗi: '+e.message; } }},'Lưu');
    body.append(h('div',{class:'card'}, h('div',{style:'display:flex;gap:8px;align-items:center;flex-wrap:wrap'}, h('b',{style:'flex:1;min-width:180px;word-break:break-all'}, r.email||r.user_id, r.user_id===me?' (bạn)':''), sel, save, msg), secs));
  });
  if (!rows.length) body.append(h('p',{},'Chưa có người dùng nào.'));
  modal('Người dùng và phân quyền', body, [{label:'Đóng'}], true);
}

/* ---------- khởi động ---------- */
async function boot(){
  updateUser();
  $('#bEdit').onclick = ()=>{ if (!canEdit()) return; anchor(()=>{ st.edit=!st.edit; document.body.classList.toggle('edit',st.edit); $('#bEdit').classList.toggle('on',st.edit); $('#bEdit').textContent = st.edit?'Xong chỉnh sửa':'Chỉnh sửa'; if (!st.edit) closePanel(); }); setDirty(st.dirty); };
  $('#bSave').onclick = save; $('#bNew').onclick = ()=>newMonthModal(false); $('#bMore').onclick = moreModal;
  $('#bShow').onclick = ()=>openShow(currentIndex()); $('#sx').onclick = closeShow; $('#sp').onclick = ()=>stepShow(-1); $('#sn').onclick = ()=>stepShow(1);
  $('#pclose').onclick = closePanel;
  $('#month').onchange = async e=>{ if (st.dirty && !confirm('Bạn chưa lưu thay đổi. Chuyển tháng và bỏ thay đổi?')){ e.target.value=st.month; return; } await loadMonth(e.target.value); };
  document.addEventListener('keydown', e=>{ if (!$('#show').classList.contains('on')) { if ((e.ctrlKey||e.metaKey)&&e.key==='s'&&st.dirty){ e.preventDefault(); save(); } return; }
    if (['ArrowRight','PageDown',' '].includes(e.key)){ e.preventDefault(); stepShow(1); } else if (['ArrowLeft','PageUp'].includes(e.key)){ e.preventDefault(); stepShow(-1); } else if (e.key==='Escape') closeShow(); });
  let tx=null; $('#show').addEventListener('touchstart',e=>{ tx=e.touches[0].clientX; },{passive:true});
  $('#show').addEventListener('touchend',e=>{ if (tx==null) return; const dx=e.changedTouches[0].clientX-tx; if (Math.abs(dx)>40) stepShow(dx<0?1:-1); tx=null; });
  $('#sbox').addEventListener('click',e=>{ const r=e.currentTarget.getBoundingClientRect(); stepShow(e.clientX-r.left > r.width/2 ? 1 : -1); });
  document.addEventListener('fullscreenchange',()=>{ if (!document.fullscreenElement && $('#show').classList.contains('on')) closeShow(); });

  if (CLOUD && !auth.load()) await loginModal();
  try{
    await loadProfile();
    applyRole();
    if (CLOUD && !['admin','editor','viewer'].includes(st.role)){ blockedScreen(); return; }
    const ms = await refreshMonths();
    if (!ms.length){ $('#deck').append(h('div',{id:'empty'}, h('h2',{},'Chưa có báo cáo nào'), isAdmin()?h('p',{},'Tạo tháng đầu tiên từ bộ slide mẫu để bắt đầu.'):h('p',{},'Quản trị viên chưa tạo báo cáo nào.'), isAdmin()?h('button',{class:'btn pri',onclick:()=>newMonthModal(true)},'Tạo tháng đầu tiên'):null)); return; }
    await loadMonth(ms[0]);
  }catch(e){ $('#deck').append(h('div',{id:'empty'}, h('h2',{},'Không tải được dữ liệu'), h('p',{},e.message), h('button',{class:'btn',onclick:()=>location.reload()},'Thử lại'))); }
}
boot();
})();
