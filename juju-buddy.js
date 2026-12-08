/* 啾啾陪敲：坐在木魚旁邊，跟著你敲木魚的節奏做反應。
   敲木魚主程式只需要呼叫：
     JujuBuddy.hit({combo, lvl})          每敲一下（lvl 0 一般、1 暴擊、2 錦鯉）
     JujuBuddy.milestone('skin'|'love'|'rank')  變身、千下情話、晉升
*/
(function(){
const play=document.getElementById('play');
if(!play)return;

const css=`
.jj{position:absolute;z-index:6;bottom:4px;--jw:clamp(88px,23vw,138px);width:var(--jw);
  left:max(2px,calc(50% - min(39vw,200px) - var(--jw)*.62));touch-action:manipulation}
.jj .jj-btn,.jj .jj-btn:hover,.jj .jj-btn:active{all:unset;display:block;width:100%;cursor:pointer;background:none;border:0;padding:0;min-height:0;-webkit-tap-highlight-color:transparent}
.jj .jj-btn:focus-visible{outline:2px solid var(--glow,#ff9fb5);outline-offset:4px;border-radius:50%}
.jj svg{display:block;width:100%;height:auto;overflow:visible;filter:drop-shadow(0 10px 14px rgba(0,0,0,.45))}
.jj-say{position:absolute;bottom:100%;left:0;margin-bottom:2px;background:#fff;color:#ff5c7a;font:900 14px/1.35 "Noto Sans TC","Noto Serif TC",sans-serif;
  padding:7px 12px;border-radius:14px;white-space:nowrap;max-width:62vw;overflow:hidden;text-overflow:ellipsis;box-shadow:0 4px 14px rgba(0,0,0,.35);
  opacity:0;transform:translateY(6px) scale(.9);transform-origin:20% 100%;transition:.25s cubic-bezier(.3,1.5,.5,1);pointer-events:none}
.jj-say:after{content:"";position:absolute;left:24px;bottom:-7px;border:7px solid transparent;border-bottom:0;border-top-color:#fff}
.jj-say.on{opacity:1;transform:none}
.jj-link{display:block;text-align:center;font-size:12px;color:var(--dim,#bfa98c);margin-top:2px;text-decoration:none;white-space:nowrap}
.jj-link:hover{color:var(--glow,#ff9fb5)}
.jj-pop{position:absolute;pointer-events:none;color:#ff5c7a;font-size:20px;z-index:7;animation:jjpop 1.2s ease-out forwards}
@keyframes jjpop{0%{opacity:0;transform:translate(0,0) scale(.4)}20%{opacity:1;transform:translate(var(--x),-24px) scale(1.1)}100%{opacity:0;transform:translate(calc(var(--x)*1.5),-110px)}}

.jj .f{display:none}
.jj [data-s=idle] .f-idle,.jj [data-s=happy] .f-happy,.jj [data-s=dance] .f-happy,.jj [data-s=gift] .f-happy,.jj [data-s=love] .f-love,
.jj [data-s=shy] .f-shy,.jj [data-s=sleep] .f-sleep,.jj [data-s=wow] .f-wow,.jj [data-s=cheer] .f-happy{display:inline}
.jj .bigheart{display:none}.jj [data-s=gift] .bigheart{display:inline}
.jj .armL,.jj .armR{transform-box:fill-box;transform-origin:center;transition:transform .35s cubic-bezier(.3,1.6,.5,1)}
.jj :is([data-s=happy],[data-s=love],[data-s=dance],[data-s=wow]) .armL{transform:translate(-4px,-30px) rotate(-35deg)}
.jj :is([data-s=happy],[data-s=love],[data-s=dance],[data-s=wow]) .armR{transform:translate(4px,-30px) rotate(35deg)}
.jj [data-s=cheer] .armL{transform:translate(-4px,-34px) rotate(-40deg)}
.jj [data-s=cheer] .armR{transform:translate(0,0)}
.jj [data-s=shy] .armL{transform:translate(26px,8px) rotate(25deg)}
.jj [data-s=shy] .armR{transform:translate(-26px,8px) rotate(-25deg)}
.jj [data-s=gift] .armL{transform:translate(48px,22px)}
.jj [data-s=gift] .armR{transform:translate(-48px,22px)}
.jj :is([data-s=shy],[data-s=love]) .cheek{fill:#ff7a96}
.jj .squish{transform-origin:150px 262px;animation:jjbreathe 2.6s ease-in-out infinite}
@keyframes jjbreathe{50%{transform:scale(1.045,.955)}}
.jj .sway{transform-origin:150px 96px;animation:jjsway 3s ease-in-out infinite}
@keyframes jjsway{50%{transform:rotate(-10deg)}}
.jj .blink{transform-box:fill-box;transform-origin:center;animation:jjblink 4s infinite}
@keyframes jjblink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.1)}}
.jj .tail{transform-origin:236px 236px;animation:jjwag 1.1s ease-in-out infinite}
.jj :is([data-s=happy],[data-s=love],[data-s=dance],[data-s=gift],[data-s=cheer]) .tail{animation-duration:.35s}
@keyframes jjwag{50%{transform:rotate(18deg)}}
.jj .look{transition:transform .15s ease-out}
.jj [data-s=dance] .squish{animation:jjdance .4s ease-in-out infinite alternate}
@keyframes jjdance{0%{transform:translateY(0) rotate(-8deg)}100%{transform:translateY(-20px) rotate(8deg)}}
.jj [data-s=sleep] .squish{animation:jjbreathe 4s ease-in-out infinite}
.jj [data-s=sleep] .sway{animation:none;transform:rotate(35deg)}
.jj .jump{transform-origin:150px 262px}
.jj .nod .jump{animation:jjnod .22s ease-out}
@keyframes jjnod{40%{transform:scale(1.08,.9)}}
.jj .hop .jump{animation:jjhop .55s cubic-bezier(.3,.7,.4,1)}
@keyframes jjhop{0%{transform:scale(1.15,.85)}35%{transform:translateY(-44px) scale(.92,1.1)}70%{transform:translateY(0) scale(1.15,.85)}100%{transform:none}}
.jj .zz{animation:jjzz 2s ease-in infinite;opacity:0}
@keyframes jjzz{20%{opacity:1}100%{opacity:0;transform:translate(16px,-30px)}}
.jj .snot{transform-box:fill-box;transform-origin:0 100%;animation:jjsnot 2.4s ease-in-out infinite}
@keyframes jjsnot{50%{transform:scale(1.7)}}
.jj .beat,.jj [data-s=gift] .bigheart{transform-box:fill-box;transform-origin:center;animation:jjbeat .8s ease-in-out infinite}
@keyframes jjbeat{30%{transform:scale(1.18)}60%{transform:scale(.95)}}
@media (prefers-reduced-motion:reduce){.jj *,.jj-pop{animation:none!important}}
`;

const svg=`<svg viewBox="0 0 300 300" aria-hidden="true">
<defs>
 <linearGradient id="jj-mochi" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd6e0"/><stop offset=".42" stop-color="#fff6f8"/><stop offset="1" stop-color="#fffaf7"/></linearGradient>
 <path id="jj-hrt" d="M0 10C-10 3-16-2-16-8c0-5 4-8 8-8 4 0 6 2 8 5 2-3 4-5 8-5 4 0 8 3 8 8 0 6-6 11-16 18z"/>
</defs>
<g class="juju" data-s="idle">
 <g class="jump"><g class="squish">
  <g class="tail"><path d="M232 236q20 -2 26 -18" fill="none" stroke="#6b4552" stroke-width="5" stroke-linecap="round"/>
   <use href="#jj-hrt" transform="translate(262 210) rotate(28)" fill="#ff9fb5" stroke="#6b4552" stroke-width="4"/></g>
  <ellipse cx="120" cy="258" rx="17" ry="11" fill="#fffaf7" stroke="#6b4552" stroke-width="5"/>
  <ellipse cx="180" cy="258" rx="17" ry="11" fill="#fffaf7" stroke="#6b4552" stroke-width="5"/>
  <path d="M150 96C210 96 250 142 252 194C254 238 212 258 150 258S46 238 48 194C50 142 90 96 150 96z" fill="url(#jj-mochi)" stroke="#6b4552" stroke-width="5.5" stroke-linejoin="round"/>
  <ellipse cx="102" cy="134" rx="20" ry="10" fill="#fff" opacity=".95" transform="rotate(-32 102 134)"/>
  <circle cx="126" cy="118" r="5" fill="#fff"/>
  <g class="sway">
   <path d="M150 98q-5 -20 2 -36" fill="none" stroke="#6b4552" stroke-width="5" stroke-linecap="round"/>
   <path d="M151 80q-24 -2 -32 -18q22 -4 32 18z" fill="#8fdca8" stroke="#6b4552" stroke-width="4" stroke-linejoin="round"/>
   <path d="M152 74q20 -8 30 -2q-14 14 -30 2z" fill="#8fdca8" stroke="#6b4552" stroke-width="4" stroke-linejoin="round"/>
   <use href="#jj-hrt" transform="translate(154 48) scale(1.35)" fill="#ff5c7a" stroke="#6b4552" stroke-width="3"/>
   <ellipse cx="146" cy="40" rx="4" ry="2.6" fill="#fff" opacity=".9" transform="rotate(-30 146 40)"/>
  </g>
  <ellipse class="cheek" cx="98" cy="212" rx="17" ry="10" fill="#ff9fb5"/>
  <ellipse class="cheek" cx="202" cy="212" rx="17" ry="10" fill="#ff9fb5"/>
  <circle cx="92" cy="208" r="2.5" fill="#fff" opacity=".9"/><circle cx="196" cy="208" r="2.5" fill="#fff" opacity=".9"/>
  <g class="look">
   <g class="f f-idle"><g class="blink">
     <ellipse cx="122" cy="192" rx="11" ry="13.5" fill="#4a2c36"/><ellipse cx="178" cy="192" rx="11" ry="13.5" fill="#4a2c36"/>
     <circle cx="126" cy="186" r="4.5" fill="#fff"/><circle cx="182" cy="186" r="4.5" fill="#fff"/>
     <circle cx="118.5" cy="198" r="2" fill="#fff"/><circle cx="174.5" cy="198" r="2" fill="#fff"/></g>
    <path d="M142 210q4 6 8 0q4 6 8 0" fill="none" stroke="#4a2c36" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/></g>
   <g class="f f-wow">
    <ellipse cx="122" cy="190" rx="14" ry="16" fill="#4a2c36"/><ellipse cx="178" cy="190" rx="14" ry="16" fill="#4a2c36"/>
    <circle cx="127" cy="183" r="6" fill="#fff"/><circle cx="183" cy="183" r="6" fill="#fff"/>
    <circle cx="117" cy="197" r="3" fill="#fff"/><circle cx="173" cy="197" r="3" fill="#fff"/>
    <ellipse cx="150" cy="214" rx="7" ry="8" fill="#4a2c36"/></g>
   <g class="f f-happy">
    <g fill="none" stroke="#4a2c36" stroke-width="5" stroke-linecap="round"><path d="M110 196q12 -16 24 0"/><path d="M166 196q12 -16 24 0"/></g>
    <path d="M138 206q12 18 24 0z" fill="#4a2c36" stroke="#4a2c36" stroke-width="3" stroke-linejoin="round"/>
    <path d="M144 214q6 -5 12 0q-6 5 -12 0z" fill="#ff7a96"/></g>
   <g class="f f-love">
    <g class="beat"><use href="#jj-hrt" transform="translate(122 190) scale(1.05)" fill="#ff5c7a" stroke="#4a2c36" stroke-width="2.5"/></g>
    <g class="beat"><use href="#jj-hrt" transform="translate(178 190) scale(1.05)" fill="#ff5c7a" stroke="#4a2c36" stroke-width="2.5"/></g>
    <path d="M140 208q10 16 20 0z" fill="#4a2c36" stroke="#4a2c36" stroke-width="3" stroke-linejoin="round"/>
    <path d="M145 214q5 -4 10 0q-5 4 -10 0z" fill="#ff7a96"/></g>
   <g class="f f-shy">
    <g fill="none" stroke="#4a2c36" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M112 186l14 7 -14 7"/><path d="M188 186l-14 7 14 7"/><path d="M144 210q6 5 12 0"/></g>
    <g stroke="#ff5c7a" stroke-width="3" stroke-linecap="round"><path d="M88 200l-4 7M96 200l-4 7M104 200l-4 7M196 200l4 7M204 200l4 7M212 200l4 7"/></g></g>
   <g class="f f-sleep">
    <g fill="none" stroke="#4a2c36" stroke-width="5" stroke-linecap="round"><path d="M110 190q12 10 24 0"/><path d="M166 190q12 10 24 0"/></g>
    <path d="M144 210q6 5 12 0" fill="none" stroke="#4a2c36" stroke-width="3.8" stroke-linecap="round"/>
    <circle class="snot" cx="168" cy="206" r="9" fill="#d8f0ff" stroke="#8fd3ff" stroke-width="2.5" opacity=".9"/>
    <g font-family="sans-serif" font-weight="900" fill="#ff9fb5"><text class="zz" x="214" y="112" font-size="28">z</text><text class="zz" x="232" y="90" font-size="21" style="animation-delay:.7s">z</text></g></g>
   <g class="bigheart"><use href="#jj-hrt" transform="translate(150 238) scale(1.75)" fill="#ff5c7a" stroke="#6b4552" stroke-width="2.4"/>
    <ellipse cx="138" cy="226" rx="5" ry="3" fill="#fff" opacity=".9" transform="rotate(-30 138 226)"/></g>
  </g>
  <ellipse class="armL" cx="62" cy="218" rx="12" ry="15" fill="#fffaf7" stroke="#6b4552" stroke-width="5"/>
  <ellipse class="armR" cx="238" cy="218" rx="12" ry="15" fill="#fffaf7" stroke="#6b4552" stroke-width="5"/>
 </g></g>
</g></svg>`;

const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
const root=document.createElement('div');root.className='jj';
root.innerHTML=`<div class="jj-say" aria-live="polite"></div><button class="jj-btn" type="button" aria-label="啾啾（點牠互動）">${svg}</button><a class="jj-link" href="juju.html">陪啾啾玩 ›</a>`;
play.appendChild(root);
// 點啾啾時不要敲到木魚
['pointerdown','mousedown','touchstart'].forEach(t=>root.addEventListener(t,e=>e.stopPropagation(),{passive:true}));
root.addEventListener('keydown',e=>e.stopPropagation());

const g=root.querySelector('.juju'),sayEl=root.querySelector('.jj-say'),look=root.querySelector('.look'),btn=root.querySelector('.jj-btn');
const rnd=a=>a[Math.floor(Math.random()*a.length)];
let state='idle',backT,sayT,lastHit=0,lastPoke=0,hits=0,flowing=false;

function setS(s,ms,then){clearTimeout(backT);g.dataset.s=s;state=s;if(ms)backT=setTimeout(then||(()=>setS('idle')),ms);}
function talk(t,ms=2200){sayEl.textContent=t;sayEl.classList.add('on');clearTimeout(sayT);sayT=setTimeout(()=>sayEl.classList.remove('on'),ms);}
function flash(cls){g.parentNode.classList.remove(cls);void root.offsetWidth;g.parentNode.classList.add(cls);setTimeout(()=>g.parentNode.classList.remove(cls),600);}
function hearts(n){for(let i=0;i<n;i++){const h=document.createElement('span');h.className='jj-pop';h.textContent=rnd(['♥','♡']);
  h.style.left=(30+Math.random()*40)+'%';h.style.top='20%';h.style.setProperty('--x',(Math.random()*70-35)+'px');h.style.animationDelay=(i*.1)+'s';
  root.appendChild(h);setTimeout(()=>h.remove(),1400+i*100);}}

// 眼睛看木魚（敲的時候）或看著游標
function lookAt(x,y){if(state==='sleep')return;const r=btn.getBoundingClientRect();const cx=r.left+r.width/2,cy=r.top+r.height*.64;
  const dx=x-cx,dy=y-cy,d=Math.hypot(dx,dy)||1,m=Math.min(1,d/(r.width*1.2));
  look.setAttribute('transform',`translate(${(dx/d*7*m).toFixed(1)} ${(dy/d*5*m).toFixed(1)})`);}
addEventListener('pointermove',e=>lookAt(e.clientX,e.clientY),{passive:true});
function lookFish(){const w=document.getElementById('wrap');if(!w)return;const r=w.getBoundingClientRect();lookAt(r.left+r.width/2,r.top+r.height*.45);}

function wake(){if(state!=='sleep')return false;setS('wow',900,()=>setS('happy',1200));talk(rnd(['啾！我醒著喔！','嗯…？又開始敲了！','我、我沒有睡著']));return true;}

const CHEER=['功德 +1 啾！','敲得好好聽～','加油加油！','叩叩，啾啾！','你好認真喔','我也想敲一下…','今天也積了好多功德','啾～♪'];
const FLOW=['心流了！好厲害！','停不下來啾！！','一起嗨起來～','手速好快！'];

window.JujuBuddy={
  hit({combo=1,lvl=0}={}){
    lastHit=Date.now();hits++;lookFish();
    if(wake())return;
    if(lvl===2){setS('love',2200);talk('錦鯉！！你是天選之人啾！',2600);hearts(8);flash('hop');return}
    if(lvl===1){setS('wow',900,()=>setS('happy',900));talk(rnd(['暴擊！好厲害！','哇！功德爆發了！','+10！幫你拍手！']));flash('hop');return}
    if(combo>=30){if(!flowing){flowing=true;talk(rnd(FLOW));}setS('dance',700,()=>{flowing=false;setS('happy',1200)});return}
    flowing=false;
    if(state==='idle'||state==='cheer'||state==='happy'){setS('cheer',350,()=>setS('idle'));flash('nod');}
    if(hits%25===0)talk(rnd(CHEER));
  },
  milestone(kind){
    lastHit=Date.now();
    if(kind==='love'){setS('gift',4000,()=>setS('love',2500));talk('我也想跟你說…最喜歡你了♡',4000);hearts(10);}
    else if(kind==='skin'){setS('wow',1000,()=>setS('happy',2000));talk(rnd(['變身了！好可愛！','哇！新造型！','這個木魚好漂亮啾～']),3000);hearts(4);}
    else if(kind==='rank'){setS('happy',2400);talk('晉升了！恭喜恭喜！',2600);flash('hop');hearts(3);}
  },
};

// 點啾啾
const POKE=['啾？要跟我玩嗎？','嘿嘿，被你發現了','我在幫你加油喔！','摸摸頭～','（害羞）','敲累了也可以來找我'];
btn.addEventListener('click',()=>{lastHit=Date.now();if(wake())return;
  const now=Date.now(),quick=now-lastPoke<500;lastPoke=now;
  if(quick){setS('dance',1600);talk('一起跳舞！');hearts(3);return}
  const s=rnd(['happy','love','shy']);setS(s,1600);talk(rnd(POKE));hearts(2);flash('hop');});

// 沒人敲就打瞌睡，偶爾自言自語
setInterval(()=>{if(document.hidden)return;const quiet=Date.now()-lastHit;
  if(state==='sleep')return;
  if(quiet>20000&&state==='idle'){setS('sleep');talk('等你敲等到睡著了…zzZ',2600);look.removeAttribute('transform');return}
  if(quiet>6000&&state==='idle'&&Math.random()<.18){Math.random()<.5?talk(rnd(['啾？','要不要敲木魚？','我在這裡喔～','功德還在等你'])):flash('hop');}
},3000);

setTimeout(()=>{setS('wow',900,()=>setS('happy',1400));talk(rnd(['啾！一起來敲木魚吧！','我是啾啾，陪你積功德！','今天也一起加油啾～']),2800);},900);
})();
