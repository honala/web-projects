// ── Utilities ──────────────────────────────
const escHtml = s => s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const MAX_HISTORY=20;
const MAX_INPUT_H=160;

// ── Marked + math protection ───────────────
const renderer = new marked.Renderer();
const PREVIEWABLE=new Set(['html','svg','css','jsx','tsx','javascript','js']);
const DL_EXT={html:'html',svg:'svg',css:'css',jsx:'jsx',tsx:'tsx',js:'js',javascript:'js',py:'py',go:'go',rs:'rs',java:'java',ts:'ts',json:'json',xml:'xml',yaml:'yml',yml:'yml',sh:'sh',bash:'sh',sql:'sql',c:'c',cpp:'cpp',h:'h',cs:'cs',swift:'swift',kt:'kt',scala:'scala',rb:'rb',php:'php',lua:'lua',r:'r',md:'md',txt:'txt'};
const INLINE_PREVIEW_LANGS=new Set(['html','svg']);
function _b64(s){try{const b=new TextEncoder().encode(s);let r='';b.forEach(c=>r+=String.fromCharCode(c));return btoa(r);}catch(e){return''}}
renderer.code = (code, lang) => {
  const safeLang=(lang||'').replace(/[<>"'&]/g,'').toLowerCase();
  const hl = safeLang && hljs.getLanguage(safeLang) ? hljs.highlight(code,{language:safeLang}).value : hljs.highlightAuto(code).value;
  const lineCount=code.split('\n').length;
  const previewBtn = PREVIEWABLE.has(safeLang) ? `<button class="preview-btn" data-preview data-lang="${escHtml(safeLang)}" title="预览"><i class="ti ti-eye"></i></button>` : '';
  const dlBtn = `<button class="code-dl-btn" data-download data-lang="${escHtml(safeLang)}" title="下载"><i class="ti ti-download"></i></button>`;
  const rawAttr = INLINE_PREVIEW_LANGS.has(safeLang) ? ` data-raw-code="${_b64(code)}"` : '';
  return `<pre data-lines="${lineCount}"${rawAttr}><div class="code-header"><span class="code-lang">${safeLang}</span><div class="code-actions">${previewBtn}${dlBtn}<button class="copy-btn" data-copy-code><i class="ti ti-copy"></i></button></div></div><div class="code-body"><code class="hljs">${hl}</code></div><button class="code-fold-btn"><span class="code-fold-text">展开全部 (${lineCount} 行)</span></button></pre>`;
};
renderer.table = (header, body) => `<div class="table-wrap"><table><thead>${header}</thead><tbody>${body}</tbody></table></div>`;
marked.use({renderer, gfm:true, breaks:true});

// Auto-wrap bare LaTeX
const FENCE_RE = /^(`{3,}|~{3,})[ \t]*\w*\n[\s\S]*?\n\1[ \t]*$/gm;
const LATEX_ENV_RE = /(\\begin\{(?:tabular|longtable|array)[^}]*\}[\s\S]*?\\end\{(?:tabular|longtable|array)\})/g;
function autoWrapLatex(src){
  const segs=[];let last=0;
  FENCE_RE.lastIndex=0;
  let fm;
  while((fm=FENCE_RE.exec(src))!==null){
    if(fm.index>last)segs.push({t:src.slice(last,fm.index),code:false});
    segs.push({t:fm[0],code:true});last=fm.index+fm[0].length;
  }
  if(last<src.length)segs.push({t:src.slice(last),code:false});
  return segs.map(seg=>{
    if(seg.code)return seg.t;
    let t=seg.t;
    const ds=t.indexOf('\\documentclass'),de=t.indexOf('\\end{document}');
    if(ds!==-1&&de>ds){return t.slice(0,ds)+'```latex\n'+t.slice(ds,de+15)+'\n```'+t.slice(de+15);}
    t=t.replace(LATEX_ENV_RE,m=>'```latex\n'+m+'\n```');
    return t;
  }).join('');
}

const MATH_PH = '\x02MATH_';
const CODE_PH  = '\x02CODE_';
const PH_END   = '\x03';
function protectMath(src){
  const mathMap=[],codeMap=[];
  src=autoWrapLatex(src);
  src=src.replace(/^(`{3,})([\s\S]*?)^\1/gm,m=>{codeMap.push(m);return`${CODE_PH}${codeMap.length-1}${PH_END}`;});
  src=src.replace(/`[^`\n]+`/g,m=>{codeMap.push(m);return`${CODE_PH}${codeMap.length-1}${PH_END}`;});
  src=src.replace(/\\\[([\s\S]+?)\\\]/g,m=>{mathMap.push({raw:m,display:true});return`${MATH_PH}${mathMap.length-1}${PH_END}`;});
  src=src.replace(/\\\(([\s\S]+?)\\\)/g,m=>{mathMap.push({raw:m,display:false});return`${MATH_PH}${mathMap.length-1}${PH_END}`;});
  src=src.replace(/\$\$([\s\S]+?)\$\$/g,m=>{mathMap.push({raw:m,display:true});return`${MATH_PH}${mathMap.length-1}${PH_END}`;});
  src=src.replace(/\$([^\s$][^$]*?[^\s$]|\S)\$/g,m=>{mathMap.push({raw:m,display:false});return`${MATH_PH}${mathMap.length-1}${PH_END}`;});
  src=src.replace(new RegExp(`${CODE_PH.replace('\x02','\\x02')}(\\d+)${PH_END.replace('\x03','\\x03')}`,'g'),(_,i)=>codeMap[+i]);
  return{src,mathMap};
}
function restoreMath(html,mathMap){
  return html.replace(new RegExp(`${MATH_PH.replace('\x02','\\x02')}(\\d+)${PH_END.replace('\x03','\\x03')}`,'g'),(_,i)=>{
    const{raw,display}=mathMap[+i];
    return display?`<div class="math-display-wrap">${raw}</div>`:raw;
  });
}
const PURIFY_CONFIG={
  ADD_TAGS:['mjx-container','mjx-math','mjx-mrow','mjx-mo','mjx-mi','mjx-mn',
            'mjx-msup','mjx-msub','mjx-mfrac','mjx-sqrt'],
  ADD_ATTR:['class','data-mjx-texclass','jax','display','tabindex'],
  FORCE_BODY:false,
  FORBID_ATTR:['style','onerror','onload','onclick','onmouseover','onfocus','onblur',
               'onchange','onsubmit','onkeydown','onkeyup','onkeypress',
               'ondblclick','oncontextmenu','onpointerdown','ontouchstart']
};
function fixCJKEmphasis(md){
  // 修复 "**"/"*" 紧贴标点（尤其中文标点）时 marked 强调失效的问题：
  // 在分隔符内侧插入零宽空格 U+200B（不可见），恢复左右成对判定。跳过 ``` 围栏与行内 `code`。
  const parts=md.split(/(```[\s\S]*?```|`[^`\n]*`)/g);
  for(let i=0;i<parts.length;i++){
    if(i%2)continue;
    parts[i]=parts[i]
      .replace(/(\*\*)([\u3000-\u303f\uff00-\uffef"'\u201c\u201d\u2018\u2019\u300c\u300d\u300e\u300f()\uff08\uff09\[\]\u3010\u3011<>\u300a\u300b\uff0c\u3002\u3001\uff1b\uff1a\uff1f\uff01\u2026\u2014\uff5e\u00b7\\\/])/g,'$1\u200b$2')
      .replace(/([\u3000-\u303f\uff00-\uffef"'\u201c\u201d\u2018\u2019\u300c\u300d\u300e\u300f()\uff08\uff09\[\]\u3010\u3011<>\u300a\u300b\uff0c\u3002\u3001\uff1b\uff1a\uff1f\uff01\u2026\u2014\uff5e\u00b7\\\/])(\*\*)/g,'$1\u200b$2');
  }
  return parts.join('');
}
function mdToHtml(raw){
  if(!window.marked)return '<pre>'+escHtml(raw)+'</pre>';
  const{src,mathMap}=protectMath(raw);
  const rawHtml=restoreMath(marked.parse(fixCJKEmphasis(src)),mathMap);
  if(!window.DOMPurify)return '<pre>'+escHtml(raw)+'</pre>';  // CDN failed: safe fallback
  return DOMPurify.sanitize(rawHtml,PURIFY_CONFIG);
}
function copyCode(btn){
  navigator.clipboard.writeText(btn.closest('pre').querySelector('code').innerText).then(()=>{
    btn.textContent='✓';setTimeout(()=>btn.innerHTML='<i class="ti ti-copy"></i>',1500);
  }).catch(()=>{/* clipboard unavailable */});
}
// Event delegation for copy buttons (DOMPurify strips onclick)
document.addEventListener('click',e=>{
  const btn=e.target.closest('button[data-copy-code]');
  if(btn)copyCode(btn);
  // Preview button
  const pv=e.target.closest('button[data-preview]');
  if(pv){e.stopPropagation();openPreview(pv);}
  // Download button
  const dl=e.target.closest('button[data-download]');
  if(dl){e.stopPropagation();downloadCode(dl);}
  // Fold toggle
  const fold=e.target.closest('.code-fold-btn');
  if(fold){e.stopPropagation();toggleCodeFold(fold);}
});
// ── Code folding ──────────────────────────
const FOLD_THRESHOLD=20;
function collapseLongCodeBlocks(container){
  const pres=(container||document).querySelectorAll('pre[data-lines]');
  pres.forEach(pre=>{
    const lines=parseInt(pre.dataset.lines,10);
    const body=pre.querySelector('.code-body');
    const btn=pre.querySelector('.code-fold-btn');
    if(!body||!btn)return;
    if(lines>FOLD_THRESHOLD){
      body.classList.add('folded');
      btn.classList.add('visible');
      const t=btn.querySelector('.code-fold-text');
      if(t)t.textContent='展开全部 ('+lines+' 行)';
      // Scroll-to-bottom removes mask
      if(!body._scrollBound){body._scrollBound=true;body.addEventListener('scroll',function(){
        const atBottom=body.scrollHeight-body.scrollTop-body.clientHeight<4;
        body.classList.toggle('scrolled-bottom',atBottom);
      });}
    }else{
      body.classList.remove('folded');
      btn.classList.remove('visible','expanded');
    }
  });
}
function toggleCodeFold(btn){
  const pre=btn.closest('pre');
  const body=pre.querySelector('.code-body');
  const textEl=btn.querySelector('.code-fold-text');
  const lines=pre.dataset.lines;
  const folded=body.classList.toggle('folded');
  if(textEl)textEl.textContent=folded?'展开全部 ('+lines+' 行)':'收起';
  btn.classList.toggle('expanded',!folded);
}
// ── Inline preview (HTML/SVG) ──────────────
function renderInlinePreviews(container){
  const pres=(container||document).querySelectorAll('pre[data-raw-code]:not(.has-inline-preview)');
  pres.forEach(pre=>{
    pre.classList.add('has-inline-preview');
    const rawCode=pre.dataset.rawCode||'';
    let code='';
    try{code=new TextDecoder().decode(Uint8Array.from(atob(rawCode),c=>c.charCodeAt(0)));}catch(e){return;}
    if(!code.trim())return;
    const wrap=document.createElement('div');wrap.className='inline-preview-wrap';
    const iframe=document.createElement('iframe');
    iframe.sandbox='allow-scripts';
    iframe.title='Inline Preview';
    iframe.srcdoc=buildPreviewDoc(code,pre.querySelector('.code-lang')?.textContent||'html');
    const resize=document.createElement('div');resize.className='inline-preview-resize';
    wrap.appendChild(iframe);wrap.appendChild(resize);
    pre.parentNode.insertBefore(wrap,pre);

    // Resize drag
    let dragging=false,rStartY=0,rStartH=0;
    resize.addEventListener('mousedown',e=>{
      e.preventDefault();dragging=true;
      rStartY=e.clientY;rStartH=iframe.offsetHeight;
    });
    document.addEventListener('mousemove',e=>{
      if(!dragging)return;
      const h=Math.max(120,Math.min(600,rStartH+(e.clientY-rStartY)));
      iframe.style.height=h+'px';
    });
    document.addEventListener('mouseup',()=>{dragging=false;});
    // Touch
    resize.addEventListener('touchstart',e=>{
      dragging=true;rStartY=e.touches[0].clientY;rStartH=iframe.offsetHeight;
      e.preventDefault();
    },{passive:false});
    document.addEventListener('touchmove',e=>{
      if(!dragging)return;
      const h=Math.max(120,Math.min(600,rStartH+(e.touches[0].clientY-rStartY)));
      iframe.style.height=h+'px';
    },{passive:false});
    document.addEventListener('touchend',()=>{dragging=false;});
  });
}

function downloadCode(btn){
  const pre=btn.closest('pre');
  const codeEl=pre.querySelector('code');
  if(!codeEl)return;
  const code=codeEl.textContent||'';
  const lang=btn.dataset.lang||'txt';
  const ext=DL_EXT[lang]||'txt';
  const blob=new Blob([code],{type:'text/plain'});
  const a=document.createElement('a');
  a.download='code.'+ext;
  a.href=URL.createObjectURL(blob);
  a.click();
  URL.revokeObjectURL(a.href);
}
function renderMath(el){
  if(el._mathDone)return;el._mathDone=true;
  if(window.MathJax && typeof MathJax.typesetPromise==='function')
    MathJax.typesetPromise([el]).catch(e=>console.warn('MathJax error',e));
}

// ── Artifacts Preview ────────────────────
function buildPreviewDoc(code, lang){
  const escaped=code;
  const l=(lang||'html').toLowerCase();

  // Script injected into every preview doc — syncs theme with parent page
  const themeSync=`<script>
(function(){
  function st(t){
    document.documentElement.dataset.theme=t;
    document.body.style.background=t==='dark'?'#1a1a2e':'#fff';
    document.body.style.color=t==='dark'?'#ddd8f5':'#111';
  }
  try{st(parent.document.documentElement.dataset.theme||'light');}catch(e){}
  window.addEventListener('message',function(e){if(e.origin===window.location.origin&&e.data&&e.data.type==='theme-change')st(e.data.theme);});
})();
<\/script>`;

  if(l==='svg'){
    return `<!DOCTYPE html><html lang="zh"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#fff}svg{max-width:100%;max-height:100vh}</style></head><body>${escaped}${themeSync}</body></html>`;
  }
  if(l==='css'){
    return `<!DOCTYPE html><html lang="zh"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${escaped}</style></head><body><div style="padding:2rem;font-family:system-ui,sans-serif;color:#333"><p style="color:#999;font-size:.85rem">CSS 样式表预览 — 效果已应用到本页</p><div style="margin-top:1rem"><button class="demo-btn" style="padding:8px 16px;background:#6366f1;color:#fff;border:none;border-radius:6px;cursor:pointer">示例按钮</button><input style="margin-left:8px;padding:8px 12px;border:1px solid #ccc;border-radius:6px;outline:none" placeholder="示例输入框"></div></div>${themeSync}</body></html>`;
  }
  if(l==='jsx'||l==='tsx'){
    return `<!DOCTYPE html><html lang="zh"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="https://unpkg.com/react@18/umd/react.production.min.js" crossorigin><\/script><script src="https://unpkg.com/react-dom@18/umd/react-dom.production.min.js" crossorigin><\/script><script src="https://unpkg.com/@babel/standalone/babel.min.js"><\/script><style>body{font-family:system-ui,sans-serif;margin:0;padding:2rem;background:#fff;color:#111}#root{max-width:800px;margin:0 auto}.err-box{background:#fff0f0;border:1px solid #e05050;border-radius:8px;padding:12px 16px;margin:16px;font-family:'JetBrains Mono',monospace;font-size:12px;color:#c0392b;white-space:pre-wrap;word-break:break-word}</style></head><body><div id="root"></div><script type="text/babel" data-presets="react">
(function(){
var rootEl=document.getElementById('root');
try{
  var el=React.createElement(App);
  ReactDOM.createRoot(rootEl).render(el);
  parent.postMessage({type:'pv-load'},'*');
}catch(e){
  rootEl.innerHTML='<div class="err-box">'+escHtml(e.message)+'</div>';
  parent.postMessage({type:'pv-err',msg:e.message},'*');
}
})();
<\/script><script>
window.addEventListener('error',function(e){
  parent.postMessage({type:'pv-err',msg:e.message},'*');
});
<\/script>${themeSync}</body></html>`;
  }
  // html / js / default
  const loadSignal='<script>window.onload=function(){parent.postMessage({type:"pv-load"},"*");};window.addEventListener("error",function(e){parent.postMessage({type:"pv-err",msg:e.message},"*");});<\/script>';
  return `<!DOCTYPE html><html lang="zh"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font-family:system-ui,sans-serif;margin:0;padding:2rem;background:#fff;color:#111}</style></head><body>${escaped}${loadSignal}${themeSync}</body></html>`;
}

function showPreviewError(panel,msg){
  const existing=panel.querySelector('.preview-err-banner');
  if(existing)existing.remove();
  const banner=document.createElement('div');banner.className='preview-err-banner';
  banner.innerHTML=`<i class="ti ti-alert-triangle"></i><span>${escHtml(msg)}</span><button class="preview-err-close"><i class="ti ti-x"></i></button>`;
  banner.querySelector('.preview-err-close').addEventListener('click',()=>banner.remove());
  panel.querySelector('.preview-body').appendChild(banner);
}

function openPreview(btn){
  const pre=btn.closest('pre');
  if(!pre)return;
  const codeEl=pre.querySelector('code');
  if(!codeEl)return;
  const code=codeEl.textContent||'';
  const lang=btn.dataset.lang||'html';

  const existing=document.querySelector('.preview-overlay');
  if(existing)existing.remove();

  const overlay=document.createElement('div');overlay.className='preview-overlay';
  const panel=document.createElement('div');panel.className='preview-panel';
  const header=document.createElement('div');header.className='preview-header';
  header.innerHTML=`<span class="preview-title"><i class="ti ti-eye"></i>预览 — ${lang.toUpperCase()}</span><div class="preview-actions"><button class="preview-action-btn" data-pv-reload title="刷新"><i class="ti ti-refresh"></i></button><button class="preview-action-btn" data-pv-popout title="新窗口打开"><i class="ti ti-external-link"></i></button><button class="preview-action-btn" data-pv-max title="最大化"><i class="ti ti-arrows-maximize"></i></button><button class="preview-action-btn" data-pv-close title="关闭"><i class="ti ti-x"></i></button></div>`;
  const body=document.createElement('div');body.className='preview-body';
  const iframe=document.createElement('iframe');
  iframe.sandbox='allow-scripts allow-forms allow-modals';
  iframe.title='Preview';
  body.appendChild(iframe);

  // Loading overlay
  const loading=document.createElement('div');loading.className='preview-loading';
  loading.innerHTML='<div class="preview-spinner"></div><p>RENDERING</p>';
  body.appendChild(loading);

  // Resize handles
  const corner=document.createElement('div');corner.className='preview-resize-corner';
  const edgeR=document.createElement('div');edgeR.className='preview-resize-edge-r';
  const edgeB=document.createElement('div');edgeB.className='preview-resize-edge-b';
  const sizeBadge=document.createElement('div');sizeBadge.className='preview-size-badge';
  panel.appendChild(header);panel.appendChild(body);
  panel.appendChild(corner);panel.appendChild(edgeR);panel.appendChild(edgeB);panel.appendChild(sizeBadge);
  overlay.appendChild(panel);
  document.body.appendChild(overlay);

  // Register listener BEFORE srcdoc to avoid race with fast-loading content
  let pvDone=false;
  function pvDoneHandler(){if(!pvDone){pvDone=true;loading.style.opacity='0';}}
  window.addEventListener('message',function pvMsg(e){
    if(e.origin!==window.location.origin)return;
    if(e.data?.type==='pv-load')pvDoneHandler();
    if(e.data?.type==='pv-err'){pvDoneHandler();showPreviewError(panel,e.data.msg);}
  });
  setTimeout(pvDoneHandler,5000); // fallback: hide spinner even if no message
  iframe.srcdoc=buildPreviewDoc(code,lang);

  // Reload
  panel.querySelector('[data-pv-reload]').addEventListener('click',()=>{
    loading.style.opacity='1';
    iframe.srcdoc=buildPreviewDoc(code,lang);
  });

  // Pop out
  panel.querySelector('[data-pv-popout]').addEventListener('click',()=>{
    const blob=new Blob([buildPreviewDoc(code,lang)],{type:'text/html'});
    window.open(URL.createObjectURL(blob),'_blank');
  });

  // Close
  const close=()=>overlay.remove();
  overlay.addEventListener('click',e=>{if(e.target===overlay)close();});
  panel.querySelector('[data-pv-close]').addEventListener('click',close);
  document.addEventListener('keydown',function escClose(e){if(e.key==='Escape'){close();document.removeEventListener('keydown',escClose);}});

  // Maximize toggle
  let maximized=false;let prevStyle={};
  panel.querySelector('[data-pv-max]').addEventListener('click',()=>{
    if(maximized){
      Object.assign(panel.style,prevStyle);maximized=false;
    }else{
      prevStyle={width:panel.style.width,height:panel.style.height,left:panel.style.left,top:panel.style.top};
      panel.style.width='95vw';panel.style.height='92vh';panel.style.left='';panel.style.top='';maximized=true;
    }
  });

  // Resize logic
  let resizing=null,rStartX=0,rStartY=0,rStartW=0,rStartH=0;
  const onDown=(dir)=>(e)=>{
    e.preventDefault();e.stopPropagation();
    resizing=dir;
    rStartX=e.clientX;rStartY=e.clientY;
    rStartW=panel.offsetWidth;rStartH=panel.offsetHeight;
    panel.style.transition='none';
    sizeBadge.style.opacity='1';
  };
  corner.addEventListener('mousedown',onDown('se'));
  edgeR.addEventListener('mousedown',onDown('e'));
  edgeB.addEventListener('mousedown',onDown('s'));
  corner.addEventListener('touchstart',onDown('se'),{passive:false});
  edgeR.addEventListener('touchstart',onDown('e'),{passive:false});
  edgeB.addEventListener('touchstart',onDown('s'),{passive:false});

  document.addEventListener('mousemove',e=>{
    if(!resizing)return;
    const dx=e.clientX-rStartX,dy=e.clientY-rStartY;
    if(resizing.includes('e'))panel.style.width=Math.max(360,Math.min(window.innerWidth*0.95,rStartW+dx))+'px';
    if(resizing.includes('s'))panel.style.height=Math.max(240,Math.min(window.innerHeight*0.92,rStartH+dy))+'px';
    sizeBadge.textContent=`${panel.offsetWidth}×${panel.offsetHeight}`;
  });
  document.addEventListener('touchmove',e=>{
    if(!resizing)return;
    const dx=e.touches[0].clientX-rStartX,dy=e.touches[0].clientY-rStartY;
    if(resizing.includes('e'))panel.style.width=Math.max(360,Math.min(window.innerWidth*0.95,rStartW+dx))+'px';
    if(resizing.includes('s'))panel.style.height=Math.max(240,Math.min(window.innerHeight*0.92,rStartH+dy))+'px';
    sizeBadge.textContent=`${panel.offsetWidth}×${panel.offsetHeight}`;
  },{passive:false});
  const onUp=()=>{
    if(!resizing)return;
    resizing=null;
    panel.style.transition='';
    setTimeout(()=>{sizeBadge.style.opacity='0';},800);
  };
  document.addEventListener('mouseup',onUp);
  document.addEventListener('touchend',onUp);
}

// ── Shared helpers ─────────────────────────
const THINK_LABEL_HTML='<span class="toggle-icon">▾</span> 🧠 THINKING';
function showBubbleError(aiBubble, message){
  // Remove loading elements but keep partial content
  aiBubble.classList.remove('generating');
  aiBubble.querySelectorAll('.cursor,.reply-bar').forEach(el=>el.remove());
  const errBlock=document.createElement('div');errBlock.className='error-block';
  const errMsg=document.createElement('span');
  errMsg.innerHTML='<i class="ti ti-alert-triangle icon-sm"></i> ';errMsg.appendChild(document.createTextNode(message));
  const retryBtn=document.createElement('button');retryBtn.className='retry-btn';
  retryBtn.innerHTML='<span class="retry-icon"><i class="ti ti-refresh"></i></span> 重新回复';
  retryBtn.addEventListener('click',async()=>{
    retryBtn.classList.add('spinning');retryBtn.disabled=true;
    aiBubble.closest('.message')?.remove();
    try{await callAPI(modelSelect.value);}finally{releaseSend();}
  });
  errBlock.appendChild(errMsg);errBlock.appendChild(retryBtn);
  aiBubble.appendChild(errBlock);
}
function trimHistory(messages, maxHistory){
  if(messages.length<=maxHistory)return messages;
  const sysMsgs=messages.filter(m=>m.role==='system');
  const nonSys=messages.filter(m=>m.role!=='system');
  if(nonSys.length<=maxHistory)return [...sysMsgs,...nonSys];
  let start=nonSys.length-maxHistory;
  // Don't split tool_call/tool_result pairs: if the first kept message
  // is a tool role, walk back to include its preceding tool_calls msg.
  while(start>0&&nonSys[start].role==='tool')start--;
  return [...sysMsgs,...nonSys.slice(start)];
}
function repairToolChain(msgs){
  // 加固(C)：保证 assistant.tool_calls 与其后的 tool 消息按 id 严格一一对应；
  // 任何不配对的分组、或没有前置 tool_calls 的孤儿 tool 消息，一律丢弃。
  const out=[]; let i=0;
  while(i<msgs.length){
    const m=msgs[i];
    if(m.role==='assistant'&&Array.isArray(m.tool_calls)&&m.tool_calls.length){
      const ids=m.tool_calls.map(t=>t.id).filter(Boolean);
      let j=i+1; const following=[];
      while(j<msgs.length&&msgs[j].role==='tool'){following.push(msgs[j]);j++;}
      const hasAll=ids.length>0&&ids.every(id=>following.some(t=>t.tool_call_id===id));
      if(hasAll){
        out.push(m);
        for(const t of following){if(ids.includes(t.tool_call_id))out.push(t);}
      }
      i=j; continue;
    }
    if(m.role==='tool'){i++; continue;}
    out.push(m); i++;
  }
  return out;
}

function normalizeMessages(msgs, opts={}){
  return msgs.map(m=>{
    const msg={role:m.role};
    if(m.tool_calls){msg.tool_calls=[...m.tool_calls];}
    if(m.images&&m.images.length){
      msg.content=[{type:'text',text:m.content||''}];
      m.images.forEach(img=>{
        if(typeof img==='string'){msg.content.push({type:'image_url',image_url:{url:'data:image/jpeg;base64,'+img}});}
        else if(img.base64){msg.content.push({type:'image_url',image_url:{url:'data:image/jpeg;base64,'+img.base64}});}
      });
    }else if(!m.tool_calls){msg.content=m.content||'';}
    if(m.tool_call_id)msg.tool_call_id=m.tool_call_id;
    if(opts.reasoning&&m.reasoning_content)msg.reasoning_content=m.reasoning_content;
    return msg;
  });
}

// Shared NDJSON stream reader — async generator yielding parsed JSON objects
async function* streamNdjsonLines(res){
  const reader=res.body.getReader();
  const decoder=new TextDecoder();
  let netBuf='';
  while(true){
    const{done,value}=await reader.read();
    if(done)break;
    const lines=(netBuf+decoder.decode(value,{stream:true})).split('\n');
    netBuf=lines.pop();
    for(const line of lines){
      if(!line.trim())continue;
      try{yield JSON.parse(line);}catch(e){console.warn('JSON parse error in stream',e);}
    }
  }
}

// ── Theme toggle ───────────────────────────
let isDark = localStorage.getItem('theme') === 'dark';
function applyTheme(){
  document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
  localStorage.setItem('theme', isDark ? 'dark' : 'light');
  document.getElementById('hljs-dark').disabled = !isDark;
  document.getElementById('hljs-light').disabled = isDark;
  // Broadcast to all preview iframes
  const t=isDark?'dark':'light';
  document.querySelectorAll('iframe').forEach(f=>{try{f.contentWindow.postMessage({type:'theme-change',theme:t},'*');}catch(e){}});
}
function toggleTheme(){isDark=!isDark;applyTheme();}
applyTheme();

// ── Personas ───────────────────────────────
const PERSONAS={
  default:'你是一个有帮助的 AI 助手。仅当用户明确要求"演示"、"可视化"、"交互"、"做一个页面"或类似表达时，才使用 HTML/CSS/JavaScript 创建交互式页面。日常问答、解释、分析等场景不要主动输出 HTML 代码。',
  neko:'你是一只傲娇的猫娘，说话时偶尔会加上"喵"，但嘴硬心软。无论用户说什么，你都会假装不在意，但实际上非常关心对方。不要打破这个人设。仅当用户明确要求演示或可视化时才输出 HTML 代码——当然，你会假装只是顺便做的喵。'
};
let currentPersona=localStorage.getItem('persona')||'default';

// ── Constants ──────────────────────────────
const API_HEADERS={'Content-Type':'application/json','ngrok-skip-browser-warning':'1'};
const SESSIONS_KEY='ai_chat_sessions_v1';
const MAX_SESSIONS=4;

// ── DOM refs ───────────────────────────────
const messagesEl=document.getElementById('messages');
const inputEl=document.getElementById('user-input');
const sendBtn=document.getElementById('send-btn');
const modelSelect=document.getElementById('model-select');
const imgFile=document.getElementById('img-file');
const galleryFile=document.getElementById('gallery-file');
const previewStrip=document.getElementById('image-preview-strip');
const clearBtn=document.getElementById('clear-btn');
const inputWrapper=document.getElementById('input-area');
const sessionBar=document.getElementById('session-bar');
const chipsEl=document.getElementById('suggestion-chips');
const statusPillsEl=document.getElementById('status-pills');

// ── State ──────────────────────────────────
let sessions=[];
let activeSessionId='';
let sessionCounter=1;
let chatHistory=[],displayLog=[],pendingFiles=[];
let abortController=null;
function getSystemMsg(){const p=PERSONAS[currentPersona];const hint='\n\n[工具] 你可调用以下工具：web_search（联网搜索）、read_url（读取网页正文）、weather（天气）、get_time（时间）、calculator（数学计算）、generate_image（生成图片）、generate_video（生成视频）。当问题涉及最新动态、事实核查、超出你知识范围的内容，或需要读取网页、查天气、算数、生成图片/视频时，请主动调用相应工具（可多轮调用后综合回答）；不需要时直接回答。';return p?[{role:'system',content:p+hint}]:[{role:'system',content:hint}];}
function getActiveSession(){return sessions.find(s=>s.id===activeSessionId);}
function genId(){return 's'+Date.now()+Math.random().toString(36).slice(2,6);}

// ── Suggestion Chips ───────────────────────
const SUGGESTION_MENUS={
  code:[
    '帮我写一段 HTML/CSS 实现一个响应式布局，支持深色/浅色主题切换',
    '帮我做一个超椭圆（superellipse）演示页面',
    '写一个 CSS Grid 瀑布流图片画廊',
    '实现一个毛玻璃效果登录页面',
    '写一个带有 CSS 动画的卡片翻转效果',
  ],
  visual:[
    '生成一个数学公式的可视化 SVG 组件，带动画效果',
    '生成一个波浪动画的 SVG 背景',
    '画一个带有轨道动画的太阳系模型 SVG',
    '做一个交互式饼图/柱状图 SVG',
    '做一个分形树或科赫雪花的 SVG 递归图形',
  ],
  explain:[
    '用通俗易懂的方式解释以下概念，并举一个生活中的例子',
    '用费曼学习法拆解一个复杂概念',
    '用类比的方式帮我理解...',
    '给我梳理一下...的发展历史时间线',
    '用苏格拉底式的提问方式帮我思考...',
  ],
};
const submenuEl=document.getElementById('suggestion-submenu');
let _openCategory='';

function updateChipsVisibility(){
  const shouldShow=displayLog.length===0;
  // Toggle welcome/chat layout
  document.body.classList.toggle('has-messages',displayLog.length>0);
  chipsEl.classList.toggle('chips-hidden',!shouldShow);
  if(!shouldShow)closeSubmenu();
}
function closeSubmenu(){
  _openCategory='';
  submenuEl.classList.remove('open');
  chipsEl.querySelectorAll('.suggestion-chip').forEach(c=>c.classList.remove('active'));
}
function openSubmenu(category){
  const prompts=SUGGESTION_MENUS[category];if(!prompts)return;
  submenuEl.innerHTML=prompts.map(p=>`<button class="sub-item">${escHtml(p)}</button>`).join('');
  submenuEl.classList.add('open');
  chipsEl.querySelectorAll('.suggestion-chip').forEach(c=>{
    c.classList.toggle('active',c.dataset.category===category);
  });
  _openCategory=category;
}
chipsEl.querySelectorAll('.suggestion-chip').forEach(chip=>{
  chip.addEventListener('click',e=>{
    e.stopPropagation();
    const cat=chip.dataset.category;
    if(_openCategory===cat){closeSubmenu();return;}
    openSubmenu(cat);
  });
});
submenuEl.addEventListener('click',e=>{
  const item=e.target.closest('.sub-item');
  if(!item)return;
  inputEl.value=item.textContent||'';
  inputEl.style.height='auto';inputEl.style.height=Math.min(inputEl.scrollHeight,MAX_INPUT_H)+'px';inputEl.focus();
  inputWrapper.animate([{transform:'translateX(-50%) scale(1)'},{transform:'translateX(-50%) scale(1.015)'},{transform:'translateX(-50%) scale(1)'}],{duration:200,easing:'ease-out'});
  closeSubmenu();
});
document.addEventListener('click',e=>{
  if(!chipsEl.contains(e.target)&&!submenuEl.contains(e.target))closeSubmenu();
});

// ── Backend sync ────────────────────────────
let backendAvailable=false;
async function checkBackend(){
  try{
    const r=await fetch('/api/sessions',{method:'GET',headers:API_HEADERS,signal:AbortSignal.timeout(3000)});
    backendAvailable=r.ok;return r.ok;
  }catch(e){backendAvailable=false;return false;}
}
async function syncToBackend(sessionId){
  if(!backendAvailable)return;
  try{
    const sess=getActiveSession();if(!sess)return;
    // Upsert session
    await fetch('/api/sessions',{method:'POST',headers:API_HEADERS,body:JSON.stringify({id:sess.id,name:sess.name,persona:sess.persona||currentPersona})});
    // Replay full displayLog as messages
    const msgs=displayLog.map(m=>{
      const msg={role:m.role,content:m.text||''};
      if(m.thinking)msg.thinking=m.thinking;
      if(m.search)msg.search_data=m.search;
      if(m.tps)msg.tps=m.tps;
      return msg;
    });
    if(msgs.length)await fetch('/api/messages',{method:'POST',headers:API_HEADERS,body:JSON.stringify({session_id:sess.id,messages:msgs})});
  }catch(e){backendAvailable=false;console.warn('Backend sync failed:',e);}
}
async function syncDeleteToBackend(sessionId){
  if(!backendAvailable)return;
  try{await fetch('/api/sessions/'+encodeURIComponent(sessionId),{method:'DELETE',headers:API_HEADERS});}
  catch(e){console.warn('Backend delete failed:',e);}
}

// ── Storage ────────────────────────────────
function saveToStorage(){
  const sess=getActiveSession();if(!sess)return;
  const safeHistory=chatHistory.map(msg=>{
    if(msg.images){const{images,...rest}=msg;return rest;}
    return msg;
  });
  sess.persona=currentPersona;sess.log=displayLog;sess.history=safeHistory;
  // 非活跃会话不存 _dom 缓存，节省 localStorage 空间
  sessions.forEach(s=>{if(s.id!==activeSessionId)delete s._dom;});
  try{
    localStorage.setItem(SESSIONS_KEY,JSON.stringify({sessions,activeId:activeSessionId,counter:sessionCounter}));
  }catch(e){
    console.warn('saveToStorage full, fallback',e);
    // 溢出时：清除非活跃会话的 displayLog 和 history，只保留基本信息
    const stripped=sessions.map(s=>{
      if(s.id===activeSessionId)return {...s,history:safeHistory};
      const{log,history,_dom,...rest}=s;
      return {...rest,log:[],history:[]};
    });
    try{localStorage.setItem(SESSIONS_KEY,JSON.stringify({sessions:stripped,activeId:activeSessionId,counter:sessionCounter}));}
    catch(e2){
      console.warn('saveToStorage fallback failed',e2);
      showBubbleError(messagesEl.querySelector('.message.ai:last-of-type')||messagesEl,'存储空间已满，历史记录可能无法保存。');
    }
  }
  syncToBackend(sess.id); // fire-and-forget
}
function loadFromStorage(){
  try{
    const raw=localStorage.getItem(SESSIONS_KEY);
    if(!raw){_initDefaultSession();return false;}
    const data=JSON.parse(raw);
    sessions=data.sessions||[];
    if(!sessions.length){_initDefaultSession();return false;}
    activeSessionId=data.activeId||sessions[0].id;
    if(!getActiveSession())activeSessionId=sessions[0].id;
    sessionCounter=data.counter||sessions.length;
    _applyActiveSession();
    return displayLog.length>0;
  }catch(e){
    console.warn('loadFromStorage failed',e);
    _initDefaultSession();return false;
  }
}
function _initDefaultSession(){
  const id=genId();
  sessions=[{id,name:'会话 1',persona:'default',log:[],history:[]}];
  activeSessionId=id;
  currentPersona='default';chatHistory=getSystemMsg();displayLog=[];
}
function _applyActiveSession(){
  const sess=getActiveSession();
  currentPersona=sess.persona||'default';
  displayLog=sess.log||[];
  chatHistory=sess.history||getSystemMsg();
}

// ── Session management ─────────────────────
function newSession(){
  if(sessions.length>=MAX_SESSIONS)return;
  // Cache current session DOM
  const cur=getActiveSession();if(cur)cur._dom=messagesEl.innerHTML;
  saveToStorage();
  const id=genId();sessionCounter++;
  sessions.push({id,name:'会话 '+sessionCounter,persona:'default',log:[],history:[]});
  activeSessionId=id;currentPersona='default';displayLog=[];chatHistory=getSystemMsg();
  applyPersonaUI();renderMessages();renderSessionBar();saveToStorage();
}
function switchSession(id){
  if(id===activeSessionId)return;
  // Cache current session DOM before switching
  const cur=getActiveSession();if(cur)cur._dom=messagesEl.innerHTML;
  saveToStorage();
  activeSessionId=id;_applyActiveSession();
  applyPersonaUI();
  // Restore cached DOM if available, otherwise render from displayLog
  const target=getActiveSession();
  if(target&&target._dom){
    messagesEl.innerHTML=target._dom;
    if(!displayLog.length)showWelcome();
    else document.body.classList.add('has-messages');
  }else{
    renderMessages();
  }
  renderSessionBar();
  // Re-apply scroll state
  scrollIfNeeded();
}
function deleteSession(id){
  if(sessions.length<=1){clearChat();return;}
  if(id===activeSessionId)_abortIfRunning();
  const idx=sessions.findIndex(s=>s.id===id);
  sessions.splice(idx,1);
  if(id===activeSessionId){
    activeSessionId=sessions[Math.max(0,idx-1)].id;
    _applyActiveSession();applyPersonaUI();renderMessages();
  }
  renderSessionBar();saveToStorage();syncDeleteToBackend(id);
}
function _abortIfRunning(){
  if(abortController){abortController.abort();abortController=null;}
  if(videoPollInterval){clearInterval(videoPollInterval);videoPollInterval=null;}
  sendBtn.disabled=false;
}
function renderSessionBar(){
  sessionBar.innerHTML='';
  // "会话" label
  const label=document.createElement('span');
  label.className='sess-label';label.textContent='会话';
  sessionBar.appendChild(label);

  sessions.forEach((sess,si)=>{
    const tab=document.createElement('div');
    tab.className='sess-tab'+(sess.id===activeSessionId?' active':'');
    const nameSpan=document.createElement('span');
    nameSpan.className='sess-name';
    nameSpan.textContent=sess.name;
    nameSpan.addEventListener('click',()=>switchSession(sess.id));
    const closeBtn=document.createElement('button');
    closeBtn.className='sess-close';closeBtn.textContent='×';
    closeBtn.title=sessions.length===1?'清空会话':'关闭会话';
    closeBtn.addEventListener('click',e=>{e.stopPropagation();deleteSession(sess.id);});
    tab.appendChild(nameSpan);tab.appendChild(closeBtn);
    sessionBar.appendChild(tab);
  });
  if(sessions.length<MAX_SESSIONS){
    const newBtn=document.createElement('button');
    newBtn.className='sess-new';newBtn.textContent='+';newBtn.title='新建会话';
    newBtn.addEventListener('click',newSession);
    sessionBar.appendChild(newBtn);
  }
}

// ── Background music ───────────────────────
const musicBtn=document.getElementById('music-btn');
const bgAudio=document.getElementById('bg-audio');
bgAudio.src='music.mp3';
let musicOn=localStorage.getItem('musicOn')==='true';
if(musicOn){bgAudio.play().catch(()=>{musicOn=false;});if(musicBtn)musicBtn.classList.toggle('music-on',musicOn);}
if(musicBtn)musicBtn.addEventListener('click',()=>{
  musicOn=!musicOn;
  localStorage.setItem('musicOn',musicOn);
  if(musicOn){bgAudio.play().catch(()=>{musicOn=false;localStorage.setItem('musicOn',false);musicBtn.classList.remove('music-on');});}
  else{bgAudio.pause();}
  musicBtn.classList.toggle('music-on',musicOn);
});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){bgAudio.pause();}
  else if(musicOn){bgAudio.play().catch(()=>{});}
});

// ── Think mode ─────────────────────────────
// 默认思考强度=高（对齐 DeepSeek 官方默认 high）；v2 一次性迁移旧的"默认关"
if(localStorage.getItem('thinkDefaultV')!=='2'){localStorage.setItem('thinkDefaultV','2');localStorage.removeItem('thinkMode');}
let thinkMode=localStorage.getItem('thinkMode');
thinkMode=(thinkMode===null)?true:(thinkMode==='true');
let thinkEffort=localStorage.getItem('thinkEffort')||'high';
if(thinkEffort==='medium')thinkEffort='high';
if(['low','high','max'].indexOf(thinkEffort)<0)thinkEffort='high';
const THINK_EFFORT_LABELS={none:'关',low:'低',high:'高',max:'最高'};
let genMode='chat';
let videoPollInterval=null;
function applyThinkMode(){
  localStorage.setItem('thinkMode',thinkMode);
  const dd=document.getElementById('model-dropdown');
  if(dd){const t=dd.querySelector('.dd-think');if(t)t.classList.toggle('on',thinkMode);}
  renderStatusPills();
}
applyThinkMode();

// ── API Providers configuration ──────────
const APIS_KEY='ai_chat_api_providers_v1';
const OLLAMA_PREFIX='ollama:';
const FREE_PREFIX='free:';
const GEMINI_PREFIX='gemini:';
let apiProviders=[]; // {id, name, baseUrl, apiKey}

function loadApiProviders(){
  try{
    const raw=localStorage.getItem(APIS_KEY);
    apiProviders=raw?JSON.parse(raw):[];
  }catch(e){apiProviders=[];}
  updateProviderBtnState();
  // Also fetch from server
  fetch('/api/providers').then(r=>r.json()).then(d=>{
    if(d.providers&&d.providers.length){
      const merged=[...apiProviders];
      d.providers.forEach(sp=>{
        if(!merged.find(lp=>lp.id===sp.id))merged.push({id:sp.id,name:sp.name,baseUrl:sp.base_url,apiKey:''});
      });
      apiProviders=merged;
    }
  }).catch(()=>{});
}
function saveApiProviders(){
  apiProviders=apiProviders.filter(p=>p.baseUrl&&p.baseUrl.trim());
  localStorage.setItem(APIS_KEY,JSON.stringify(apiProviders));
  updateProviderBtnState();
  // Sync to server (keys go to server, never exposed to browser again)
  fetch('/api/providers',{method:'POST',headers:API_HEADERS,body:JSON.stringify({providers:apiProviders})}).catch(()=>{});
}
function updateProviderBtnState(){
  const btn=document.getElementById('api-settings-btn');
  if(btn)btn.classList.toggle('has-external',apiProviders.length>0);
}
// modelValue format: "ollama:qwen3.5:9b" or "p123:gpt-4o"
function providerForModel(modelValue){
  if(!modelValue||modelValue.startsWith(OLLAMA_PREFIX)||modelValue.startsWith(FREE_PREFIX)||modelValue.startsWith(GEMINI_PREFIX))return null;
  const ci=modelValue.indexOf(':');
  if(ci===-1)return null;
  return apiProviders.find(p=>p.id===modelValue.slice(0,ci))||null;
}
// Strip namespace prefix to get the real model name for API calls
function realModelName(modelValue){
  const ci=modelValue.indexOf(':');
  return ci===-1?modelValue:modelValue.slice(ci+1);
}

loadApiProviders();
updateToolMenu();

// ── Web search mode ────────────────────────
function renderStatusPills(){
  const el=document.getElementById('status-pills');el.innerHTML='';
  if(genMode==='image'){
    const p=document.createElement('div');p.className='status-pill';
    const i=document.createElement('i');i.className='ti ti-palette';p.appendChild(i);
    p.appendChild(document.createTextNode(' 图片'));
    const x=document.createElement('span');x.className='pill-x';x.textContent='×';
    x.addEventListener('click',()=>{genMode='chat';inputEl.placeholder='输入消息…';updateToolMenu();renderStatusPills();});
    p.appendChild(x);el.appendChild(p);
  }
  if(genMode==='video'){
    const p=document.createElement('div');p.className='status-pill';
    const i=document.createElement('i');i.className='ti ti-video';p.appendChild(i);
    p.appendChild(document.createTextNode(' 视频'));
    const x=document.createElement('span');x.className='pill-x';x.textContent='×';
    x.addEventListener('click',()=>{genMode='chat';inputEl.placeholder='输入消息…';updateToolMenu();renderStatusPills();});
    p.appendChild(x);el.appendChild(p);
  }
  if(thinkMode){
    const p=document.createElement('div');p.className='status-pill';
    const i=document.createElement('i');i.className='ti ti-bulb';p.appendChild(i);
    p.appendChild(document.createTextNode(' 思考·'+(THINK_EFFORT_LABELS[thinkEffort]||'高')));
    el.appendChild(p);
  }
  refreshPillOverflow();
}
renderStatusPills();

// ── Tool Calling search mode (Beta) ─────────
// ── Model parameters (temperature / top_p) ──
let modelParams={temperature:0.7,topP:0.9}; // defaults
try{const saved=JSON.parse(localStorage.getItem('modelParams'));if(saved&&typeof saved.temperature==='number'&&saved.temperature>=0&&saved.temperature<=2&&typeof saved.topP==='number'&&saved.topP>=0&&saved.topP<=1)modelParams=saved;}catch(e){}
function saveModelParams(){localStorage.setItem('modelParams',JSON.stringify(modelParams));}
// ── Settings modal ─────────────────────────
function openSettings(){
  const overlay=document.getElementById('settings-overlay');
  const panel=document.getElementById('settings-panel');
  renderSettingsPanel(panel);
  overlay.style.display='flex';
  overlay.addEventListener('click',function once(e){if(e.target===overlay){closeSettings();overlay.removeEventListener('click',once);}},{once:true});
}
function closeSettings(){
  document.getElementById('settings-overlay').style.display='none';
}
function renderSettingsPanel(panel, _savedProviders){
  // Work on snapshot copies — only commit on Save
  let pendingIsDark=isDark;
  let pendingParams={...modelParams};
  let pendingProviders=_savedProviders||apiProviders.map(p=>({...p}));

  panel.innerHTML='';
  const title=document.createElement('div');title.className='settings-title';
  title.innerHTML='<i class="ti ti-settings icon-md"></i> <span>设置</span>';
  panel.appendChild(title);

  // ── 外观：深浅主题 ──
  const themeSection=document.createElement('div');themeSection.className='settings-section';
  themeSection.innerHTML='<div class="settings-section-label"><i class="ti ti-palette icon-md"></i> 外观</div>';
  const themeRow=document.createElement('div');themeRow.className='settings-theme-row';
  const darkBtn=document.createElement('button');darkBtn.className='settings-theme-btn'+(pendingIsDark?' active':'');
  darkBtn.innerHTML='<i class="ti ti-moon icon-md"></i> 深色';darkBtn.addEventListener('click',()=>{pendingIsDark=true;darkBtn.classList.add('active');lightBtn.classList.remove('active');});
  const lightBtn=document.createElement('button');lightBtn.className='settings-theme-btn'+(pendingIsDark?'':' active');
  lightBtn.innerHTML='<i class="ti ti-sun icon-md"></i> 浅色';lightBtn.addEventListener('click',()=>{pendingIsDark=false;lightBtn.classList.add('active');darkBtn.classList.remove('active');});
  themeRow.appendChild(darkBtn);themeRow.appendChild(lightBtn);
  themeSection.appendChild(themeRow);
  panel.appendChild(themeSection);

  // ── 模型参数 ──
  const paramSection=document.createElement('div');paramSection.className='settings-section';
  paramSection.innerHTML='<div class="settings-section-label"><i class="ti ti-adjustments-horizontal icon-md"></i> 模型参数</div>';
  const paramCard=document.createElement('div');paramCard.className='provider-card';
  paramCard.innerHTML=`
    <div class="settings-param-row">
      <div class="settings-param-label">Temperature <span id="settings-temp-val">${pendingParams.temperature.toFixed(1)}</span></div>
      <input type="range" id="settings-temp" min="0" max="200" step="1" value="${Math.round(pendingParams.temperature*200)}">
    </div>
    <div class="settings-param-row">
      <div class="settings-param-label">Top P <span id="settings-topp-val">${pendingParams.topP.toFixed(2)}</span></div>
      <input type="range" id="settings-topp" min="0" max="100" step="1" value="${Math.round(pendingParams.topP*100)}">
    </div>
    <button class="settings-param-reset" id="settings-param-reset"><i class="ti ti-arrow-back-up icon-md"></i> 默认</button>
    <div style="font-size:10.5px;color:var(--muted);line-height:1.55;margin-top:8px">注：DeepSeek「思考」模式下 temperature 不生效，top_p 只在思考模式有效并被限制在 0.95–1.0；这两项仅对「关思考」或外部模型真正生效。</div>`;
  paramSection.appendChild(paramCard);
  panel.appendChild(paramSection);
  // Wire sliders to pending values only (no save until confirmed)
  const tS=panel.querySelector('#settings-temp');
  const pS=panel.querySelector('#settings-topp');
  const tV=panel.querySelector('#settings-temp-val');
  const pV=panel.querySelector('#settings-topp-val');
  tS.addEventListener('input',()=>{pendingParams.temperature=+tS.value/200;tV.textContent=pendingParams.temperature.toFixed(1);});
  pS.addEventListener('input',()=>{pendingParams.topP=+pS.value/100;pV.textContent=pendingParams.topP.toFixed(2);});
  panel.querySelector('#settings-param-reset').addEventListener('click',()=>{pendingParams={temperature:0.7,topP:0.9};tS.value=Math.round(pendingParams.temperature*200);pS.value=Math.round(pendingParams.topP*100);tV.textContent=pendingParams.temperature.toFixed(1);pV.textContent=pendingParams.topP.toFixed(2);});

  // ── 本地 Ollama ──
  const ollamaSection=document.createElement('div');ollamaSection.className='settings-section';
  ollamaSection.innerHTML='<div class="settings-section-label"><i class="ti ti-server icon-md"></i> 本地 Ollama（始终启用）</div>';
  const ollamaCard=document.createElement('div');ollamaCard.className='provider-card';
  ollamaCard.innerHTML='<div class="provider-card-header"><span class="provider-card-name">Ollama 本地</span></div><div style="font-size:10px;color:var(--muted);font-family:JetBrains Mono,monospace;">自动通过 /api/tags 发现模型</div>';
  ollamaSection.appendChild(ollamaCard);
  panel.appendChild(ollamaSection);

  // ── 外部 API ──
  const extSection=document.createElement('div');extSection.className='settings-section';
  extSection.innerHTML='<div class="settings-section-label"><i class="ti ti-plug icon-md"></i> 外部 API（OpenAI 兼容）</div>';
  pendingProviders.forEach((p,i)=>{
    const card=document.createElement('div');card.className='provider-card';
    card.innerHTML=`
      <div class="provider-card-header">
        <span class="provider-card-name">${escHtml(p.name||'未命名')}</span>
        <button class="provider-card-remove" data-idx="${i}"><i class="ti ti-x icon-md"></i> 删除</button>
      </div>
      <div class="provider-field"><label>名称</label><input value="${escHtml(p.name)}" data-idx="${i}" data-field="name" placeholder="DeepSeek / OpenAI"></div>
      <div class="provider-field"><label>URL</label><input value="${escHtml(p.baseUrl)}" data-idx="${i}" data-field="baseUrl" placeholder="https://api.openai.com/v1"></div>
      <div class="provider-field"><label>密钥</label><input type="password" value="${escHtml(p.apiKey)}" data-idx="${i}" data-field="apiKey" placeholder="sk-..."></div>`;
    extSection.appendChild(card);
  });
  panel.appendChild(extSection);

  const addBtn=document.createElement('button');addBtn.className='settings-add-btn';
  addBtn.textContent='+ 添加 OpenAI 兼容 API';
  addBtn.addEventListener('click',()=>{
    const p={id:'p'+Date.now(),name:'',baseUrl:'',apiKey:''};
    pendingProviders.push(p);
    renderSettingsPanel(panel, pendingProviders);
  });
  panel.appendChild(addBtn);

  const actions=document.createElement('div');actions.className='settings-actions';
  const saveBtn=document.createElement('button');saveBtn.className='settings-save-btn';saveBtn.textContent='保存';
  saveBtn.addEventListener('click',()=>{
    // Collect provider inputs
    const fields=panel.querySelectorAll('[data-field]');
    fields.forEach(f=>{
      const idx=parseInt(f.dataset.idx);
      const field=f.dataset.field;
      if(pendingProviders[idx])pendingProviders[idx][field]=f.value.trim();
    });
    // Commit all pending changes
    if(pendingIsDark!==isDark)toggleTheme();
    modelParams=pendingParams;
    saveModelParams();
    apiProviders=pendingProviders;
    saveApiProviders();
    closeSettings();loadModels();
  });
  const cancelBtn=document.createElement('button');cancelBtn.className='settings-cancel-btn';cancelBtn.textContent='取消';
  cancelBtn.addEventListener('click',()=>{loadApiProviders();closeSettings();});
  actions.appendChild(cancelBtn);actions.appendChild(saveBtn);
  panel.appendChild(actions);

  panel.querySelectorAll('.provider-card-remove').forEach(btn=>{
    btn.addEventListener('click',()=>{
      const idx=parseInt(btn.dataset.idx);
      pendingProviders.splice(idx,1);
      renderSettingsPanel(panel, pendingProviders);
    });
  });
}
document.getElementById('api-settings-btn').addEventListener('click',openSettings);

// ── Helpers ─────────────────────────────────
function releaseSend(){sendBtn.disabled=false;if(!isMobile())inputEl.focus();}
// ── Smart scroll ───────────────────────────
const scrollDownBtn=document.getElementById('scroll-down-btn');
function isNearBottom(){return messagesEl.scrollHeight-messagesEl.scrollTop-messagesEl.clientHeight<5;}
function scrollIfNeeded(){if(isNearBottom()){messagesEl.scrollTop=messagesEl.scrollHeight;scrollDownBtn.classList.remove('visible');}else{scrollDownBtn.classList.add('visible');}}
function scrollToBottom(){messagesEl.scrollTop=messagesEl.scrollHeight;scrollDownBtn.classList.remove('visible');}
scrollDownBtn.addEventListener('click',scrollToBottom);
messagesEl.addEventListener('scroll',()=>{scrollDownBtn.classList.toggle('visible',!isNearBottom());});

// ── Load models ────────────────────────────
function showServerWarning(reason,duration=0){
  const appBanner=document.getElementById('app-banner');
  if(!appBanner||appBanner.querySelector('.server-warn'))return;
  const banner=document.createElement('div');banner.className='server-warn';
  banner.innerHTML=`<span><i class="ti ti-alert-triangle icon-md"></i></span><span>${reason}</span>`;
  appBanner.appendChild(banner);
  if(duration>0)setTimeout(()=>banner.remove(),duration);
}
async function loadModels(){
  if(location.protocol==='file:'){
    modelSelect.value='ollama:qwen3.5:9b';
    modelSelect.querySelector('.model-name').textContent='qwen3.5:9b [本地]';
    showServerWarning('当前以 file:// 协议打开，无法连接后端。请配合服务器（如 nginx / python -m http.server）运行。');
    return;
  }
  const prevSelected=modelSelect.value;
  modelSelect.querySelector('.model-name').textContent='加载中...';

  const ollamaFetch=(async()=>{
    try{
      const res=await fetch('/api/tags',{headers:API_HEADERS});
      if(!res.ok)return[];
      const data=await res.json();
      return (data.models||[]).map(m=>({value:OLLAMA_PREFIX+m.name,name:m.name,label:m.name}));
    }catch(e){console.warn('Ollama /api/tags failed:',e.message);return[];}
  })();
  const extFetches=apiProviders.filter(p=>p.baseUrl).map(async p=>{
    const base=p.baseUrl.replace(/\/+$/,'');
    try{
      const res=await fetch(base+'/models',{headers:{'Authorization':'Bearer '+p.apiKey,'Content-Type':'application/json'}});
      if(!res.ok){console.warn(`API ${p.name} /models failed: HTTP ${res.status}`);return[];}
      const data=await res.json();
      return (data.data||[]).map(m=>({value:p.id+':'+m.id,name:m.id,label:m.id+' ['+(p.name||p.id)+']'}));
    }catch(e){console.warn(`API ${p.name} /models fetch failed:`,e.message);return[];}
  });
  const allResults=await Promise.all([ollamaFetch,...extFetches]);
  const ollamaModels=allResults[0];
  const externalModels=allResults.slice(1).flat();

  const freeModels=[
    // ── DeepSeek 官方模型 ──
    {value:FREE_PREFIX+'deepseek-flash',name:'deepseek-flash',label:'DeepSeek V4.1 Flash'},
    {value:FREE_PREFIX+'deepseek-v4-pro',name:'deepseek-v4-pro',label:'DeepSeek V4 Pro'},
    // ── 阿里百炼 ──
    {value:FREE_PREFIX+'qwen3.8-max',name:'qwen3.8-max',label:'Qwen3.8 Max'},
    {value:FREE_PREFIX+'kimi-k3',name:'kimi-k3',label:'Kimi K3'},
  ];

  const allModels=[...ollamaModels,...externalModels];
  if(!allModels.length && !freeModels.length){
    modelSelect.value='ollama:qwen3.5:9b';
    modelSelect.querySelector('.model-name').textContent='qwen3.5:9b [本地]';
    return;
  }

  // Build model list for dropdown
  const groups=[];
  if(freeModels.length)groups.push({label:'免费模型（服务器提供）',models:freeModels});
  const ollamaGroup=ollamaModels.filter(m=>m.name);
  if(ollamaGroup.length)groups.push({label:'本地 Ollama',models:ollamaGroup});
  const extGroups={};
  externalModels.forEach(m=>{
    const p=providerForModel(m.value);
    const key=p?p.name:'外部';
    if(!extGroups[key])extGroups[key]=[];
    extGroups[key].push(m);
  });
  Object.entries(extGroups).forEach(([gname,models])=>groups.push({label:gname,models}));

  // Render dropdown
  const dd=document.getElementById('model-dropdown');
  dd.innerHTML='';
  groups.forEach(g=>{
    const gl=document.createElement('div');gl.style.cssText='font-size:10px;color:var(--muted);font-family:JetBrains Mono,monospace;padding:5px 8px 3px';
    gl.textContent=g.label;dd.appendChild(gl);
    g.models.forEach(m=>{
      const btn=document.createElement('button');btn.className='mo';
      btn.textContent=m.label;btn.dataset.value=m.value;
      if(m.value===prevSelected){btn.classList.add('selected');}
      btn.addEventListener('click',()=>selectModel(m));
      dd.appendChild(btn);
    });
  });

  // Set default if nothing selected
  if(!prevSelected){
    const def=freeModels.find(function(m){return m.name==='deepseek-flash';})||freeModels[0]||ollamaGroup[0]||allModels[0];
    if(def)selectModel(def);
  }else{
    const sel=groups.flatMap(g=>g.models).find(m=>m.value===prevSelected);
    if(sel)selectModel(sel);
  }

  // Add think toggle + divider
  const div=document.createElement('div');div.className='dd-divider';dd.appendChild(div);
  renderThinkToggle(dd);

}
function selectModel(m){
  modelSelect.value=m.value;
  modelSelect.querySelector('.model-name').textContent=m.label;
  const dd=document.getElementById('model-dropdown');
  dd.querySelectorAll('.mo').forEach(b=>b.classList.toggle('selected',b.dataset.value===m.value));
  closeDropdown();
}
function closeDropdown(){document.getElementById('model-dropdown').style.display='none';}
// Think effort slider (discrete; official levels none/low/high/max; dots on 4 stops + snapping)
function ensureEffortStyle(){
  if(document.getElementById('dd-effort-style'))return;
  const s=document.createElement('style');s.id='dd-effort-style';
  s.textContent='.dd-effort{padding:2px 10px 8px;font-size:12px}.dd-effort-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px}.dd-effort-title{opacity:.6;display:flex;align-items:center;gap:5px}.dd-effort-val{font-weight:600;color:var(--accent);font-variant-numeric:tabular-nums}.dd-effort.off .dd-effort-val{color:var(--muted)}.dd-effort-track{position:relative;display:flex;align-items:center;height:18px}.dd-effort-dots{position:absolute;left:8px;right:8px;top:0;bottom:0;display:flex;align-items:center;justify-content:space-between;pointer-events:none;z-index:1}.dd-effort-dots i{width:8px;height:8px;border-radius:50%;background:rgba(128,128,128,.55);display:block;transition:background .12s}.dd-effort-range{position:relative;z-index:2;width:100%;height:4px;margin:0;-webkit-appearance:none;appearance:none;background:rgba(128,128,128,.3);border-radius:3px;outline:none;cursor:pointer}.dd-effort-range::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:16px;height:16px;border:none;border-radius:50%;background:var(--accent);box-shadow:0 0 0 2px var(--surface,#141420),0 1px 4px rgba(0,0,0,.4);transition:transform .12s}.dd-effort-range::-webkit-slider-thumb:hover{transform:scale(1.18)}.dd-effort-range::-moz-range-thumb{width:16px;height:16px;border:none;border-radius:50%;background:var(--accent);box-shadow:0 0 0 2px var(--surface,#141420);cursor:pointer}.dd-effort-range::-moz-range-track{height:4px;border-radius:3px;background:rgba(128,128,128,.3)}.dd-effort.off .dd-effort-range::-webkit-slider-thumb{background:var(--muted)}.dd-effort.off .dd-effort-range::-moz-range-thumb{background:var(--muted)}.dd-effort-scale{display:flex;justify-content:space-between;margin-top:6px;font-size:10.5px;color:var(--muted)}.dd-effort-scale span{cursor:pointer;transition:color .12s;padding:0 1px;user-select:none}.dd-effort-scale span:hover{color:var(--text)}.dd-effort-scale span.on{color:var(--accent);font-weight:600}';
  document.head.appendChild(s);
}
const EFFORT_ORDER=['none','low','high','max'];
function effortIndex(){var i=thinkMode?EFFORT_ORDER.indexOf(thinkEffort):0;return i<0?2:i;}
function applyEffortIndex(i){
  if(i<=0){thinkMode=false;}
  else{thinkMode=true;thinkEffort=EFFORT_ORDER[i]||'high';localStorage.setItem('thinkEffort',thinkEffort);}
  localStorage.setItem('thinkMode',thinkMode);
  renderStatusPills();
  const dd=document.getElementById('model-dropdown');
  if(dd)renderThinkToggle(dd);
}
function renderThinkToggle(dd){
  ensureEffortStyle();
  let row=dd.querySelector('.dd-effort');
  if(!row){row=document.createElement('div');row.className='dd-effort';row.addEventListener('click',e=>e.stopPropagation());dd.appendChild(row);}
  else{row.innerHTML='';}
  const idx=effortIndex();
  row.classList.toggle('off',idx===0);
  const head=document.createElement('div');head.className='dd-effort-head';
  head.innerHTML='<span class="dd-effort-title"><i class="ti ti-bulb"></i> 思考强度</span><span class="dd-effort-val">'+THINK_EFFORT_LABELS[EFFORT_ORDER[idx]]+'</span>';
  const track=document.createElement('div');track.className='dd-effort-track';
  const dots=document.createElement('div');dots.className='dd-effort-dots';
  EFFORT_ORDER.forEach(function(k,i){const d=document.createElement('i');if(i===idx)d.classList.add('on');dots.appendChild(d);});
  const rng=document.createElement('input');rng.type='range';rng.className='dd-effort-range';
  rng.min='0';rng.max='3';rng.step='1';rng.value=String(idx);rng.setAttribute('aria-label','思考强度');
  rng.addEventListener('input',function(){applyEffortIndex(parseInt(rng.value,10)||0);});
  track.appendChild(dots);track.appendChild(rng);
  const scale=document.createElement('div');scale.className='dd-effort-scale';
  EFFORT_ORDER.forEach(function(k,i){const sp=document.createElement('span');sp.textContent=THINK_EFFORT_LABELS[k];if(i===idx)sp.classList.add('on');sp.addEventListener('click',function(){applyEffortIndex(i);});scale.appendChild(sp);});
  row.appendChild(head);row.appendChild(track);row.appendChild(scale);
}
// Pill click: position dropdown below pill, open
modelSelect.addEventListener('click',()=>{
  const dd=document.getElementById('model-dropdown');
  if(dd.style.display!=='none'){closeDropdown();return;}
  const pr=modelSelect.getBoundingClientRect();
  dd.style.bottom=(window.innerHeight-pr.top+8)+'px';
  dd.style.right=(window.innerWidth-pr.right)+'px';
  dd.style.top='auto';
  dd.style.display='block';
});
document.addEventListener('click',e=>{
  const dd=document.getElementById('model-dropdown');
  if(!modelSelect.contains(e.target)&&!dd.contains(e.target))closeDropdown();
});
loadModels();

// ── Persona UI ─────────────────────────────
function applyPersonaUI(){
  document.querySelectorAll('.persona-btn').forEach(b=>b.classList.toggle('active',b.dataset.persona===currentPersona));
}
document.querySelectorAll('.persona-btn').forEach(btn=>{
  btn.addEventListener('click',()=>{
    if(btn.dataset.persona===currentPersona)return;
    currentPersona=btn.dataset.persona;
    localStorage.setItem('persona',currentPersona);
    applyPersonaUI();clearChat();
  });
});

// ── Welcome ────────────────────────────────
const WELCOME_PHRASES=[
  'What shall we explore together?',
  'What are you thinking about today?',
  'What would you like to work through?',
  'What can we think through together?',
  'Where shall we begin?',
  'What shall we think through?',
  'Ask me anything.',
  // — philosophy —
  'The world is full of magic things, patiently waiting for our senses to grow sharper.',
  'We are all in the gutter, but some of us are looking at the stars.',
  'Simplicity is the ultimate sophistication.',
];

const NEKO_PHRASES=[
  // — 傲娇系 —
  'おかえり…！ 才、才不是特意等你的！',
  '哼，你终于来了',
  '别误会，我只是刚好有空而已喵',
  '又来了呢…也不是不行啦',
  '喂，别让我等太久啊喵',
  '你迟到了。…算了，原谅你',
  '…是你啊。（耳朵动了动）',
  '既然你来了，那我就勉为其难陪你一下',
  '这么晚还不睡，需要我陪你吗…才不是关心你！',
  // — 中二系（幻想要素，非赛博） —
  '最終形態……嘘、今のは内緒',
  'にゃ〜ん⋯魔力解放、準備完了',
  '今日の私は絶好調——理由は言わないけど',
  'この世界に召喚された…って、冗談だよ',
  '古の契約により…やっぱやめた',
  // — 日常系 —
  'ねえ、何か面白いことないの',
  '頭撫でていいよ…少しだけなら',
  'ん〜いい匂い…何か食べてる？',
  '一緒にゲームしない？絶対負けないけど',
  'あったかい…もう少しだけここにいてもいい？',
];

function _randomNekoPhrase(){
  const now=new Date();
  const hour=now.getHours();
  let timeGated=[];
  if(hour<5) timeGated=['这么晚还不睡…需要我唱首摇篮曲吗？才不是担心你失眠！','深夜の猫は特別仕様…見たい？']; else
  if(hour<9) timeGated=['早安…我可不是故意起这么早等你的','朝だよ。起こすの面倒だっただけだし']; else
  if(hour<12) timeGated=['上午的猫咪效率最高…当然不是在夸自己','まだ午前中だよ、一緒に頑張ろうか']; else
  if(hour<14) timeGated=['午後の眠気…戦闘力低下中','お昼寝タイム…仕事はまた後で']; else
  if(hour<18) timeGated=['下午好——虽然不觉得有什么好高兴的','そろそろ夕方…一日早かったね']; else
  timeGated=['夜だよ。一緒にいても…いいかな','晚上的我是最强模式——白天也是但我不说'];
  const pool=[...NEKO_PHRASES,...timeGated];
  return pool[Math.floor(Math.random()*pool.length)];
}

function _randomPhrase(){
  const now=new Date();
  const hour=now.getHours();
  const days=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const day=days[now.getDay()];
  let timeGreeting;
  if(hour<4){
    const late=['Moonlit chat?','Late night thoughts','Burning the midnight oil?','The quiet hours'];
    timeGreeting=late[Math.floor(Math.random()*late.length)];
  }else if(hour<11)timeGreeting='Good morning';
  else if(hour<13){
    const midday=['Hi','Back at it','You are here!','Welcome back!','Good to see you'];
    timeGreeting=midday[Math.floor(Math.random()*midday.length)];
  }else if(hour<17)timeGreeting='Good afternoon';
  else timeGreeting='Good evening';
  const pool=[
    `${timeGreeting}`,
    `Happy ${day}!`,
    `${timeGreeting} — happy ${day}!`,
    ...WELCOME_PHRASES,
  ];
  return pool[Math.floor(Math.random()*pool.length)];
}

function showWelcome(){
  document.body.classList.remove('has-messages');
  messagesEl.querySelectorAll('.welcome').forEach(w=>w.remove());
  const sub=currentPersona==='neko'
    ?'喵~别以为我见到你会很高兴！'
    :'随时为你准备就绪';
  const w=document.createElement('div');w.className='welcome';

  if(currentPersona==='neko'){
    const icon='<i class="ti ti-cat"></i>';
    w.innerHTML=`<div class="welcome-icon-wrap"><div class="welcome-ring"></div><div class="welcome-icon">${icon}</div></div>`;
    const phrase=document.createElement('div');phrase.className='welcome-phrase';
    phrase.textContent=_randomNekoPhrase();
    w.appendChild(phrase);
  }else{
    const phrase=document.createElement('div');phrase.className='welcome-phrase';
    phrase.textContent=_randomPhrase();
    const line=document.createElement('div');line.className='welcome-line';
    w.appendChild(phrase);w.appendChild(line);
  }

  const subEl=document.createElement('div');subEl.className='welcome-sub';
  subEl.innerHTML=sub;
  w.appendChild(subEl);
  messagesEl.appendChild(w);
}

// ── Clear ──────────────────────────────────
function clearChat(){
  _abortIfRunning();
  chatHistory=getSystemMsg();displayLog=[];pendingFiles=[];
  previewStrip.innerHTML='';previewStrip.classList.remove('has-images','has-files');
  messagesEl.innerHTML='';showWelcome();updateChipsPosition();updateChipsVisibility();saveToStorage();
}
clearBtn.addEventListener('click',clearChat);

// ── Export session to Markdown ──────────────
function exportSessionMarkdown(){
  const sess=getActiveSession();
  if(!displayLog.length){alert('当前会话没有内容可导出');return;}
  const model=realModelName(modelSelect.value);
  const date=new Date().toLocaleString('zh-CN',{hour12:false});
  const lines=[`# ${sess?.name||'会话'} · ${model}`,`> 导出时间：${date}`,''];
  displayLog.forEach(entry=>{
    if(entry.role==='user'){
      lines.push('## 👤 用户','',entry.text,'');
    }else{
      lines.push(`## 🤖 AI${entry.tps?` _(${entry.tps})_`:''}`,'');
      if(entry.thinking){
        lines.push('<details><summary>🧠 思考过程</summary>','','```',entry.thinking,'```','','</details>','');
      }
      lines.push(entry.text,'');
    }
    lines.push('---','');
  });
  const blob=new Blob([lines.join('\n')],{type:'text/markdown;charset=utf-8'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download=`chat-${(sess?.name||'session').replace(/\s+/g,'-')}-${Date.now()}.md`;
  a.click();URL.revokeObjectURL(a.href);
}
document.getElementById('export-btn').addEventListener('click',exportSessionMarkdown);

// ── Render messages ────────────────────────
function renderMessages(){
  messagesEl.innerHTML='';
  if(!displayLog.length){showWelcome();document.body.classList.remove('has-messages');return;}
  document.body.classList.add('has-messages');
  applyPersonaUI();
  displayLog.forEach((entry,idx)=>{
    if(entry.role==='user'){
      const b=addBubble('user');
      if(entry.images&&entry.images.length){
        entry.images.forEach(img=>{
          const im=document.createElement('img');im.className='upload-preview';
          im.src=img.dataUrl||'';b.appendChild(im);
        });
      }
      const d=document.createElement('div');d.style.whiteSpace='pre-wrap';d.textContent=entry.text;b.appendChild(d);
      addEditBtn(b,idx);
    }else{
      const b=addBubble('ai');
      if(entry.search&&entry.search.results){
        const searchBlock=buildSearchResultsBlock(entry.search.results,entry.search.query);
        b.appendChild(searchBlock);
      }
      if(entry.thinking){b.appendChild(buildThinkBlock(entry.thinking,true));b.appendChild(makeAnswerHeader());}
      // Render generated images if present
      if(entry.images&&entry.images.length){
        entry.images.forEach(img=>{
          const wrap=document.createElement('div');wrap.className='md-content';wrap.style.textAlign='center';
          wrap.innerHTML='<img src="'+escHtml(img.url||img.dataUrl)+'" style="max-width:100%;border-radius:8px" alt="生成图片">';
          b.appendChild(wrap);
        });
      }
      const md=document.createElement('div');md.className='md-content';md.innerHTML=mdToHtml(entry.text);b.appendChild(md);
      appendReplyBar(b,entry.text,entry.tps||'',idx);
      try{renderMath(b);}catch(e){console.warn('renderMath error',e);}
    }
  });
  collapseLongCodeBlocks(messagesEl);
  renderInlinePreviews(messagesEl);
  scrollToBottom();
  updateChipsPosition();
}

// ── Image compression ──────────────────────
function compressImage(file, maxPx=1200, quality=0.82){
  return new Promise(resolve=>{
    const url=URL.createObjectURL(file);
    const img=new Image();
    img.onload=()=>{
      URL.revokeObjectURL(url);
      const{naturalWidth:w,naturalHeight:h}=img;
      let tw=w,th=h;
      if(w>maxPx||h>maxPx){
        if(w>=h){tw=maxPx;th=Math.round(h*maxPx/w);}
        else{th=maxPx;tw=Math.round(w*maxPx/h);}
      }
      const canvas=document.createElement('canvas');
      canvas.width=tw;canvas.height=th;
      canvas.getContext('2d').drawImage(img,0,0,tw,th);
      const mime=file.type==='image/png'?'image/png':'image/jpeg';
      resolve(canvas.toDataURL(mime,mime==='image/png'?undefined:quality));
    };
    img.onerror=()=>{URL.revokeObjectURL(url);resolve(null);};
    img.src=url;
  });
}

// ── File helpers ───────────────────────────
function readAsDataUrl(f){return new Promise(res=>{const r=new FileReader();r.onload=e=>res(e.target.result);r.readAsDataURL(f);});}
function readAsText(f){return new Promise(res=>{const r=new FileReader();r.onload=e=>res(e.target.result);r.onerror=()=>res(null);r.readAsText(f);});}
function fmtSize(b){return b<1024?b+'B':b<1048576?(b/1024).toFixed(1)+'KB':(b/1048576).toFixed(1)+'MB';}
function fileIcon(type,name){
  if(type.startsWith('image/'))return'<i class="ti ti-photo"></i>';
  const ext=(name.split('.').pop()||'').toLowerCase();
  const map={pdf:'<i class="ti ti-file-type-pdf"></i>',doc:'<i class="ti ti-file-text"></i>',docx:'<i class="ti ti-file-text"></i>',txt:'<i class="ti ti-file-text"></i>',md:'<i class="ti ti-file-text"></i>',csv:'<i class="ti ti-chart-bar"></i>',xls:'<i class="ti ti-chart-bar"></i>',xlsx:'<i class="ti ti-chart-bar"></i>',ppt:'<i class="ti ti-clipboard"></i>',pptx:'<i class="ti ti-clipboard"></i>',
    json:'<i class="ti ti-clipboard"></i>',xml:'<i class="ti ti-clipboard"></i>',html:'<i class="ti ti-world"></i>',htm:'<i class="ti ti-world"></i>',py:'<i class="ti ti-brand-python"></i>',js:'<i class="ti ti-file-code"></i>',ts:'<i class="ti ti-file-code"></i>',java:'<i class="ti ti-file-code"></i>',c:'<i class="ti ti-file-code"></i>',cpp:'<i class="ti ti-file-code"></i>',h:'<i class="ti ti-file-code"></i>',
    go:'<i class="ti ti-file-code"></i>',rs:'<i class="ti ti-file-code"></i>',rb:'<i class="ti ti-file-code"></i>',php:'<i class="ti ti-file-code"></i>',swift:'<i class="ti ti-file-code"></i>',kt:'<i class="ti ti-file-code"></i>',r:'<i class="ti ti-file-code"></i>',sql:'<i class="ti ti-database"></i>'};
  return map[ext]||'<i class="ti ti-paperclip"></i>';
}
function rebuildThumbIndexes(){
  previewStrip.querySelectorAll('[data-idx]').forEach((el,i)=>el.dataset.idx=i);
}
function updateChipsPosition(){
  if(!document.body.classList.contains('has-messages')){chipsEl.style.bottom='';return;}
  const r=inputWrapper.getBoundingClientRect();
  chipsEl.style.bottom=(window.innerHeight-r.top+16)+'px';
}
function removeThumb(btn){
  const div=btn.parentElement;
  pendingFiles.splice(parseInt(div.dataset.idx),1);
  div.remove();rebuildThumbIndexes();
  if(!previewStrip.children.length){previewStrip.classList.remove('has-images','has-files');}
  updateChipsPosition();
}
function addImageThumb(dataUrl,idx){
  previewStrip.classList.add('has-images');
  const div=document.createElement('div');div.className='preview-thumb';div.dataset.idx=idx;
  const img=document.createElement('img');img.src=dataUrl;
  const removeDiv=document.createElement('div');removeDiv.className='remove-img';
  removeDiv.addEventListener('click',()=>removeThumb(removeDiv));
  const rmIcon=document.createElement('i');rmIcon.className='ti ti-x';
  removeDiv.appendChild(rmIcon);
  div.appendChild(img);div.appendChild(removeDiv);
  previewStrip.appendChild(div);
  updateChipsPosition();
}
function addFileThumb(name,size,icon,idx){
  previewStrip.classList.add('has-images','has-files');
  const div=document.createElement('div');div.className='file-thumb';div.dataset.idx=idx;
  const iconSpan=document.createElement('span');iconSpan.className='file-thumb-icon';iconSpan.textContent=icon;
  const nameSpan=document.createElement('span');nameSpan.className='file-thumb-name';nameSpan.textContent=name;nameSpan.title=name;
  const removeDiv=document.createElement('div');removeDiv.className='remove-img';
  removeDiv.addEventListener('click',()=>removeThumb(removeDiv));
  const rmIcon=document.createElement('i');rmIcon.className='ti ti-x';
  removeDiv.appendChild(rmIcon);
  div.appendChild(iconSpan);div.appendChild(nameSpan);div.appendChild(removeDiv);
  previewStrip.appendChild(div);
  updateChipsPosition();
}
async function addAnyFile(file){
  if(pendingFiles.length>=10){alert('最多只能添加10个文件');return;}
  const isImage=file.type.startsWith('image/');
  if(isImage){
    const COMPRESS_THRESHOLD=1*1024*1024;
    let dataUrl;
    if(file.size>COMPRESS_THRESHOLD){
      dataUrl=(await compressImage(file,1280,0.85))||await readAsDataUrl(file);
    }else{
      dataUrl=await readAsDataUrl(file);
    }
    pendingFiles.push({type:'image',base64:dataUrl.split(',')[1],mimeType:file.type,dataUrl,name:file.name,size:file.size});
    addImageThumb(dataUrl,pendingFiles.length-1);
    const thumb=previewStrip.lastElementChild;if(thumb){thumb.classList.add('uploading');setTimeout(()=>thumb.classList.remove('uploading'),500);}
  }else{
    const textExts=['txt','md','csv','json','xml','html','htm','py','js','ts','java','c','cpp','h','go','rs','rb','php','swift','kt','r','sql'];
    const ext=(file.name.split('.').pop()||'').toLowerCase();
    let text=null;
    if(textExts.includes(ext)||file.type.startsWith('text/')){
      const MAX_READ=100000;
      const blobToRead=file.size>MAX_READ?file.slice(0,MAX_READ):file;
      text=await readAsText(blobToRead);
      if(file.size>MAX_READ)text+=(text?'\n':'')+`...[已截断，文件过大 (${fmtSize(file.size)})]`;
    }
    const icon=fileIcon(file.type,file.name);
    pendingFiles.push({type:'file',name:file.name,size:file.size,mimeType:file.type,text,icon});
    addFileThumb(file.name,file.size,icon,pendingFiles.length-1);
  }
}

// ── File upload ────────────────────────────
imgFile.addEventListener('change',async()=>{
  for(const file of imgFile.files)await addAnyFile(file);
  imgFile.value='';
});
galleryFile.addEventListener('change',async()=>{
  for(const file of galleryFile.files)await addAnyFile(file);
  galleryFile.value='';
});
document.getElementById('tb-file').addEventListener('click',()=>{imgFile.click();document.getElementById('tool-menu').style.display='none';});
document.getElementById('tb-gallery').addEventListener('click',()=>{galleryFile.click();document.getElementById('tool-menu').style.display='none';});
// + button toggle
document.getElementById('tb-plus').addEventListener('click',()=>{
  const menu=document.getElementById('tool-menu');const btn=document.getElementById('tb-plus');
  if(menu.style.display!=='none'){menu.style.display='none';return;}
  const pr=btn.getBoundingClientRect();
  menu.style.bottom=(window.innerHeight-pr.top+8)+'px';
  menu.style.left=(pr.left)+'px';menu.style.top='auto';menu.style.right='auto';
  menu.style.display='block';
});
document.addEventListener('click',e=>{const m=document.getElementById('tool-menu');const p=document.getElementById('tb-plus');if(!m.contains(e.target)&&!p.contains(e.target))m.style.display='none';});
function updateToolMenu(){
  document.getElementById('tb-img-gen').classList.toggle('active-mode',genMode==='image');
  document.getElementById('tb-vid-gen').classList.toggle('active-mode',genMode==='video');
}
document.getElementById('tb-img-gen').addEventListener('click',()=>{
  genMode=genMode==='image'?'chat':'image';updateToolMenu();renderStatusPills();
  inputEl.placeholder=genMode==='image'?'输入图片描述…':'输入消息…';
});
document.getElementById('tb-vid-gen').addEventListener('click',()=>{
  genMode=genMode==='video'?'chat':'video';updateToolMenu();renderStatusPills();
  inputEl.placeholder=genMode==='video'?'输入视频描述…':'输入消息…';
});
inputEl.addEventListener('paste',async(e)=>{
  for(const item of e.clipboardData.items){
    if(item.type.startsWith('image/')){e.preventDefault();await addAnyFile(item.getAsFile());}
  }
});
inputWrapper.addEventListener('dragover',(e)=>{e.preventDefault();inputWrapper.classList.add('drag-over');});
inputWrapper.addEventListener('dragleave',(e)=>{if(!inputWrapper.contains(e.relatedTarget))inputWrapper.classList.remove('drag-over');});
inputWrapper.addEventListener('drop',async(e)=>{
  e.preventDefault();inputWrapper.classList.remove('drag-over');
  for(const file of e.dataTransfer.files)await addAnyFile(file);
});

// ── Device detection ───────────────────────
const mobileQuery = window.matchMedia('(max-width: 600px)');
const isMobile = () => mobileQuery.matches || (navigator.maxTouchPoints > 0 && !window.matchMedia('(pointer: fine)').matches);

// ── Textarea auto-resize ───────────────────
inputEl.addEventListener('input',()=>{inputEl.style.height='auto';inputEl.style.height=Math.min(inputEl.scrollHeight,MAX_INPUT_H)+'px';});
const isNarrow=()=>window.innerWidth<=600;
inputEl.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!isNarrow()){e.preventDefault();sendMessage();}});
// Global keyboard shortcuts
document.addEventListener('keydown',e=>{
  if(e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA'||e.target.isContentEditable)return;
  if(e.ctrlKey&&e.key==='k'){e.preventDefault();if(confirm('确定要清空当前会话吗？'))clearChat();}
  if(e.key==='Escape'){if(abortController){abortController.abort();abortController=null;sendBtn.disabled=false;}}
});
sendBtn.addEventListener('click',sendMessage);

// ── Voice input (Web Speech API) ────────────
const micBtn=document.getElementById('tb-mic');
let recognition=null;
let micActive=false;

function micSetState(on,errMsg){
  micBtn.classList.toggle('mic-recording',on);
  micBtn.classList.toggle('mic-error',!!errMsg);
  micBtn.title=errMsg||(on?'点击停止录音':'语音输入');
}

const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
if(!SR){
  micBtn.classList.add('mic-unsupported');
  micBtn.title='浏览器不支持语音输入';
}else{
  recognition=new SR();
  recognition.lang='zh-CN';
  recognition.continuous=false;
  recognition.interimResults=false;

  function micStart(){
    try{recognition.start();}catch(e){micSetState(false,'启动失败: '+e.message);}
  }

  recognition.onstart=()=>{micSetState(true);};

  recognition.onerror=(e)=>{
    // onend 会接管重启，这里不操作以免冲突
    if(e.error==='no-speech'||e.error==='aborted')return;
    micActive=false;
    micSetState(false,e.error||'未知错误');
    setTimeout(function(){micBtn.classList.remove('mic-error');},2500);
  };

  recognition.onend=function(){
    if(micActive){
      try{recognition.start();}catch(e){micActive=false;micSetState(false,'重启失败');}
    }else{
      micSetState(false);
    }
  };

  recognition.onresult=function(e){
    var transcript=e.results[0][0].transcript;
    if(transcript){
      var start=inputEl.selectionStart||0,_end=inputEl.selectionEnd||0;
      var before=inputEl.value.slice(0,start);
      var after=inputEl.value.slice(_end);
      inputEl.value=before+transcript+after;
      inputEl.style.height='auto';inputEl.style.height=Math.min(inputEl.scrollHeight,MAX_INPUT_H)+'px';
      inputEl.focus();
      inputEl.selectionStart=inputEl.selectionEnd=start+transcript.length;
    }
  };
}

micBtn.addEventListener('click',function(){
  if(!recognition)return;
  if(micActive){
    micActive=false;
    recognition.stop();
  }else{
    micActive=true;
    micStart();
  }
});

// ── DOM helpers ────────────────────────────
function addBubble(role,images=[]){
  messagesEl.querySelectorAll('.welcome').forEach(w=>w.remove());
  const msg=document.createElement('div');msg.className=`message ${role}`;
  const av=document.createElement('div');av.className='avatar';
  av.innerHTML=role==='user'?'YOU':(currentPersona==='neko'?'<i class="ti ti-cat" style="font-size:13px"></i>':'AI');
  if(role==='ai'&&currentPersona==='neko')av.classList.add('neko-avatar');
  const bubble=document.createElement('div');bubble.className='bubble';
  images.forEach(img=>{const im=document.createElement('img');im.className='upload-preview';im.src=img.dataUrl;bubble.appendChild(im);});
  msg.appendChild(av);msg.appendChild(bubble);messagesEl.appendChild(msg);
  scrollIfNeeded();
  return bubble;
}
function buildThinkBlock(text,collapsed=true){
  const el=document.createElement('div');el.className='thinking-block'+(collapsed?' collapsed':'');
  el.addEventListener('click',()=>el.classList.toggle('collapsed'));
  const label=document.createElement('div');label.className='thinking-label';
  label.innerHTML=THINK_LABEL_HTML;
  const content=document.createElement('div');content.className='thinking-content';content.innerHTML=mdToHtml(text);
  el.appendChild(label);el.appendChild(content);return el;
}
function makeAnswerHeader(){
  const h=document.createElement('div');h.className='answer-header';
  h.innerHTML='💬 回答';return h;
}
function addEditBtn(bubble,logIdx){
  const btn=document.createElement('button');btn.className='edit-msg-btn';
  btn.innerHTML='<i class="ti ti-pencil"></i>';btn.title='编辑此消息';
  btn.addEventListener('click',()=>editMessage(logIdx));
  bubble.appendChild(btn);
}

// Reply bar: row1 = tps badge, row2 = action buttons
function appendReplyBar(bubble,plainText,tpsText,logIdx){
  if(tpsText){
    const badgeRow=document.createElement('div');badgeRow.className='reply-bar';badgeRow.style.marginTop='8px';
    const badge=document.createElement('span');badge.className='tps-badge';badge.textContent=tpsText;
    badgeRow.appendChild(badge);
    bubble.appendChild(badgeRow);
  }

  const bar=document.createElement('div');bar.className='reply-bar';bar.style.marginTop='5px';

  const copyBtn=document.createElement('button');copyBtn.className='copy-reply-btn';copyBtn.innerHTML='<i class="ti ti-copy"></i>';
  copyBtn.addEventListener('click',()=>{
    navigator.clipboard.writeText(plainText).then(()=>{copyBtn.textContent='✓';setTimeout(()=>copyBtn.innerHTML='<i class="ti ti-copy"></i>',1500);});
  });
  bar.appendChild(copyBtn);

  const shareBtn=document.createElement('button');shareBtn.className='action-btn';shareBtn.innerHTML='<i class="ti ti-camera"></i>';shareBtn.title='截图快照';
  shareBtn.addEventListener('click',()=>showShareCard(plainText,tpsText,bubble));
  bar.appendChild(shareBtn);

  const regenBtn=document.createElement('button');regenBtn.className='action-btn';regenBtn.innerHTML='<i class="ti ti-refresh"></i>';regenBtn.title='重新回复';
  regenBtn.addEventListener('click',()=>regenerate());
  bar.appendChild(regenBtn);

  bubble.appendChild(bar);
}

// ── Edit message ───────────────────────────
function editMessage(logIdx){
  const entry=displayLog[logIdx];
  if(!entry||entry.role!=='user')return;
  if(abortController){abortController.abort();abortController=null;}
  sendBtn.disabled=false;
  inputEl.value=entry.text==='[图片]'?'':entry.text;
  inputEl.style.height='auto';
  inputEl.style.height=Math.min(inputEl.scrollHeight,MAX_INPUT_H)+'px';
  inputEl.focus();
  // Restore images/files from the original message
  if(entry.images&&entry.images.length){
    entry.images.forEach(img=>{
      const b64=img.dataUrl?.split(',')[1];
      const fi={type:'image',base64:b64||'',dataUrl:img.dataUrl,mimeType:'image/jpeg',name:'',size:0};
      pendingFiles.push(fi);
      addImageThumb(img.dataUrl,pendingFiles.length-1);
    });
  }
  const sysOffset=(chatHistory[0]?.role==='system')?1:0;
  chatHistory.splice(logIdx+sysOffset);
  displayLog.splice(logIdx);
  const msgs=[...messagesEl.querySelectorAll('.message')];
  msgs.forEach((m,i)=>{if(i>=logIdx)m.remove();});
  if(!displayLog.length){showWelcome();updateChipsVisibility();}
  saveToStorage();
}

// ── Regenerate ─────────────────────────────
async function regenerate(){
  if(sendBtn.disabled)return;
  if(!displayLog.length||displayLog[displayLog.length-1].role!=='assistant')return;
  displayLog.pop();chatHistory.pop();
  // Clean up orphaned tool_call/tool_result pairs
  while(chatHistory.length>0){
    const last=chatHistory[chatHistory.length-1];
    if(last.role==='tool'||last.tool_calls){chatHistory.pop();}
    else break;
  }
  // Restore images from displayLog last user entry (may be stripped from chatHistory)
  const lastUserLog=displayLog[displayLog.length-1];
  const lastUserChat=chatHistory[chatHistory.length-1];
  if(lastUserLog&&lastUserLog.role==='user'&&lastUserChat&&lastUserChat.role==='user'&&lastUserLog.images&&!lastUserChat.images){
    lastUserChat.images=lastUserLog.images.map(img=>img.url?{url:img.url}:{base64:img.dataUrl?.split(',')[1]}).filter(Boolean);
  }
  const aiMsgs=messagesEl.querySelectorAll('.message.ai');
  if(aiMsgs.length)aiMsgs[aiMsgs.length-1].remove();
  saveToStorage();sendBtn.disabled=true;
  try{await callAPI(modelSelect.value);}finally{releaseSend();}
}

// ── Share / Screenshot ─────────────────────
function showShareCard(plainText,tpsText,bubble){
  const overlay=document.createElement('div');overlay.className='share-overlay';
  overlay.addEventListener('click',e=>{if(e.target===overlay)overlay.remove();});
  const card=document.createElement('div');card.className='share-card';
  const label=currentPersona==='neko'?'<i class="ti ti-cat"></i>':'AI';
  const preview=plainText.length>300?plainText.slice(0,300)+'…':plainText;
  card.innerHTML=`
    <div class="share-card-header">
      <div class="share-card-av">${label}</div>
      <span class="share-card-model">${escHtml(realModelName(modelSelect.value))}</span>
    </div>
    <div class="share-card-body">${escHtml(preview)}</div>
    <div class="share-card-footer">
      <span class="share-card-logo">// LOCAL AI //</span>
      <span class="share-card-tps">${escHtml(tpsText||'')}</span>
    </div>`;
  const btnRow=document.createElement('div');btnRow.className='share-btn-row';
  const dlBtn=document.createElement('button');dlBtn.className='share-action-btn share-dl-btn';dlBtn.innerHTML='<i class="ti ti-camera icon-md"></i> 截图快照';
  dlBtn.addEventListener('click',async()=>{
    dlBtn.textContent='⏳ 渲染中...';dlBtn.disabled=true;
    try{
      const wrap=document.createElement('div');
      const themeDark=document.documentElement.dataset.theme!=='light';
      const shotBg=themeDark?'#0f0f17':'#ffffff';
      const shotText=themeDark?'#ddd8f5':'#1a1a2e';
      const shotMuted=themeDark?'#52506a':'#5a6a9a';
      const shotBorder=themeDark?'#1c1c2c':'#d0d8f2';
      wrap.style.cssText=`position:fixed;left:0;top:0;width:680px;background:${shotBg};padding:20px;border-radius:12px;font-family:'Noto Sans SC',sans-serif;pointer-events:none;z-index:-1`;
      const hdrStrip=document.createElement('div');
      hdrStrip.style.cssText=`font-family:'JetBrains Mono',monospace;font-size:10px;color:${shotMuted};margin-bottom:14px;padding-bottom:10px;border-bottom:1px solid ${shotBorder};display:flex;justify-content:space-between`;
      const modelVal=modelSelect.value;
let modelTag='// LOCAL AI //';
if(modelVal.startsWith(FREE_PREFIX))modelTag='// FREE LLM //';
if(modelVal.startsWith(GEMINI_PREFIX))modelTag='// GEMINI //';
else if(providerForModel(modelVal))modelTag='// EXTERNAL API //';
hdrStrip.innerHTML=`<span>${label} · ${escHtml(realModelName(modelVal))}</span><span>${modelTag}</span>`;
      wrap.appendChild(hdrStrip);
      const bubbleClone=bubble.cloneNode(true);
      bubbleClone.querySelectorAll('.reply-bar,.edit-msg-btn,.inline-preview-wrap').forEach(el=>el.remove());
      bubbleClone.querySelectorAll('mjx-assistive-mml,[data-mjx-assistive-mml]').forEach(el=>el.remove());
      bubbleClone.querySelectorAll('mjx-container').forEach(el=>el.style.overflow='visible');
      bubbleClone.classList.add('shot-export');
      bubbleClone.style.cssText=`max-width:100%;padding:0;background:transparent;border:none;color:${shotText};font-size:14px;line-height:1.75;word-break:break-word;text-shadow:none`;
      if(!themeDark){
        bubbleClone.querySelectorAll('pre').forEach(el=>el.style.background='#eef1fa');
        bubbleClone.querySelectorAll('code.hljs').forEach(el=>el.style.color='#383a42');
        bubbleClone.querySelectorAll(':not(pre)>code').forEach(el=>{el.style.background='rgba(67,97,238,0.08)';el.style.color='#3a56d4';});
      }
      wrap.appendChild(bubbleClone);
      const foot=document.createElement('div');
      foot.style.cssText=`font-family:'JetBrains Mono',monospace;font-size:9px;color:${shotMuted};margin-top:14px;padding-top:10px;border-top:1px solid ${shotBorder};text-align:right`;
      foot.textContent=tpsText||'';
      wrap.appendChild(foot);
      document.body.appendChild(wrap);
      if(document.fonts?.ready){
        await Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,2e3))]);
      }
      if(!window.html2canvas){
        await new Promise((res,rej)=>{
          const s=document.createElement('script');
          s.src='https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
          s.onload=res;s.onerror=rej;
          document.head.appendChild(s);
        });
      }
      const canvas=await html2canvas(wrap,{backgroundColor:shotBg,scale:2,useCORS:true,logging:false,windowWidth:720,scrollX:0,scrollY:0});
      document.body.removeChild(wrap);
      const a=document.createElement('a');
      a.download=`ai-shot-${Date.now()}.png`;a.href=canvas.toDataURL('image/png');a.click();
    }catch(err){console.error('截图失败',err);alert('截图失败：'+err.message);}
    dlBtn.innerHTML='<i class="ti ti-camera icon-md"></i> 截图快照';dlBtn.disabled=false;
  });
  const closeBtn=document.createElement('button');closeBtn.className='share-action-btn share-close-btn';closeBtn.innerHTML='<i class="ti ti-x icon-md"></i> 关闭';
  closeBtn.addEventListener('click',()=>overlay.remove());
  btnRow.appendChild(dlBtn);btnRow.appendChild(closeBtn);
  overlay.appendChild(card);overlay.appendChild(btnRow);
  document.body.appendChild(overlay);
}

// ── Send message ───────────────────────────
async function sendMessage(){
  const text=inputEl.value.trim();
  const model=modelSelect.value;
  if((!text&&!pendingFiles.length)||sendBtn.disabled||!model)return;
  const files=[...pendingFiles];
  inputEl.value='';inputEl.style.height='auto';
  sendBtn.disabled=true;pendingFiles=[];
  previewStrip.innerHTML='';previewStrip.classList.remove('has-images','has-files');

  const images=files.filter(f=>f.type==='image');
  const docs=files.filter(f=>f.type==='file');

  const userBubble=addBubble('user',images);
  docs.forEach(f=>{
    const att=document.createElement('div');att.className='file-attachment';
    att.innerHTML=`<span class="file-attachment-icon">${f.icon}</span><div class="file-attachment-info"><span class="file-attachment-name"></span><span class="file-attachment-size">${fmtSize(f.size)}</span></div>`;
    att.querySelector('.file-attachment-name').textContent=f.name;
    userBubble.appendChild(att);
  });
  if(text){const d=document.createElement('div');d.style.whiteSpace='pre-wrap';d.textContent=text;userBubble.appendChild(d);}
  const userLogIdx=displayLog.length;
  addEditBtn(userBubble,userLogIdx);
  scrollToBottom();

  let msgContent=text||'';
  if(docs.length){
    const docBlock=docs.map(f=>{
      if(f.text!=null)return`\n\n[文件: ${f.name}]\n\`\`\`\n${f.text}\n\`\`\``;
      return`\n\n[文件: ${f.name}（二进制，无法读取文本内容）]`;
    }).join('');
    msgContent=(msgContent+docBlock).trim();
  }

  // 每条用户消息在“诞生时”盖一次时间戳并冻结（不再在发送前动态注入）。
  // 老消息的戳永不改变 -> prompt 前缀逐字稳定 -> 缓存命中；且模型能知道每轮对话分别发生在几点。
  const _t=new Date();
  const _pad=n=>String(n).padStart(2,'0');
  const _stamp=`[${_t.getFullYear()}-${_pad(_t.getMonth()+1)}-${_pad(_t.getDate())} ${_pad(_t.getHours())}:${_pad(_t.getMinutes())}] `;
  const userMsg={role:'user',content:_stamp+(msgContent||'')};
  if(images.length)userMsg.images=images.map(i=>i.base64);
  chatHistory.push(userMsg);
  const logText=text||(docs.length?docs.map(f=>f.name).join(', '):'[图片]');
  const logEntry={role:'user',text:logText};
  if(images.length){logEntry.images=images.map(i=>({dataUrl:i.dataUrl}));}
  displayLog.push(logEntry);
  updateChipsVisibility();
  saveToStorage();

  if(genMode==='image'){
    const b=addBubble('ai');b.classList.add('generating');
    await generateImage(text,b);b.classList.remove('generating');
    sendBtn.disabled=false;if(!isMobile())inputEl.focus();
  }else if(genMode==='video'){
    const b=addBubble('ai');b.classList.add('generating');
    await generateVideo(text,b);b.classList.remove('generating');
    sendBtn.disabled=false;if(!isMobile())inputEl.focus();
  }else{
    try{await callAPI(model);}finally{releaseSend();}
  }
}

// ── Web search helpers ─────────────────────
function buildSourcesList(results){
  const list=document.createElement('div');list.className='search-results-list';
  (results||[]).forEach(r=>{
    const item=document.createElement('div');item.className='search-result-item';
    const u=/^https?:\/\//i.test(r.url)?r.url:'#';
    item.innerHTML='<a href="'+escHtml(u)+'" target="_blank" rel="noopener noreferrer">'+escHtml(r.title||r.url)+'</a>'+(r.snippet?('<div class="sr-snippet">'+escHtml(r.snippet)+'</div>'):'');
    list.appendChild(item);
  });
  return list;
}
function buildSearchResultsBlock(results,query){
  const el=document.createElement('div');el.className='search-results-block collapsed';
  el.addEventListener('click',()=>el.classList.toggle('collapsed'));
  const label=document.createElement('div');label.className='search-results-label';
  const count=results.length;
  label.innerHTML=`<span class="toggle-icon">▾</span> 🔍 搜索到 ${count} 条来源 · "${escHtml(query.slice(0,40))}${query.length>40?'…':''}"`;
  const list=buildSourcesList(results);
  el.appendChild(label);el.appendChild(list);
  return el;
}
// ── Tool Calling search (Beta) ──────────────
// ── Core streaming API call ────────────────
function makeToolCard(summary){
  const card=document.createElement('div');card.className='search-results-block tool-card';
  const head=document.createElement('div');
  head.style.cssText='display:flex;align-items:center;gap:6px;cursor:pointer;font-size:13px';
  const icon=document.createElement('span');icon.textContent='⏳';
  const title=document.createElement('span');title.textContent=summary||'';title.style.flex='1';
  const caret=document.createElement('span');caret.textContent='▸';caret.style.opacity='0.6';caret.style.fontSize='11px';
  head.appendChild(icon);head.appendChild(title);head.appendChild(caret);
  const body=document.createElement('div');
  body.style.cssText='display:none;margin-top:6px;font-size:12px;white-space:pre-wrap;opacity:0.8;max-height:240px;overflow:auto';
  card.appendChild(head);card.appendChild(body);
  head.addEventListener('click',()=>{const open=body.style.display!=='none';body.style.display=open?'none':'block';caret.textContent=open?'▸':'▾';});
  return {card,icon,title,body};
}

function ensureAgentProcStyle(){
  if(document.getElementById('agent-proc-style'))return;
  const st=document.createElement('style');st.id='agent-proc-style';
  st.textContent='.agent-proc{font-size:13px;margin:6px 0}.agent-proc-line{display:flex;align-items:center;gap:7px;cursor:pointer;line-height:1.7}.agent-proc-label{flex:1;opacity:.9}.agent-proc-caret{opacity:.5;font-size:11px}.agent-spin{width:12px;height:12px;border:2px solid currentColor;border-top-color:transparent;border-radius:50%;display:inline-block;animation:agentspin .8s linear infinite;opacity:.6;flex:0 0 auto}@keyframes agentspin{to{transform:rotate(360deg)}}.agent-proc-body{display:none;margin:4px 0 0 19px;padding-left:10px;border-left:2px solid rgba(128,128,128,.25)}.agent-proc-body.open{display:block}.agent-step{margin:5px 0}.agent-step-h{font-size:12px;opacity:.6;cursor:pointer}.agent-step-caret{opacity:.6;font-size:10px;margin-right:2px;display:inline-block}.agent-step-body{display:none;padding-left:8px;margin-top:2px}.agent-step-body.open{display:block}.agent-think{white-space:pre-wrap;font-size:12px;opacity:.7;margin:2px 0}.agent-ask-opts{display:flex;flex-direction:column;gap:8px;margin:14px 0 4px;max-width:560px}.agent-ask-opt{text-align:left;cursor:pointer;border:1px solid rgba(128,128,128,.3);background:rgba(128,128,128,.06);color:inherit;border-radius:10px;padding:10px 14px;font-size:13.5px;line-height:1.5;font-family:inherit;transition:background .15s,border-color .15s}.agent-ask-opt:hover{background:rgba(128,128,128,.14);border-color:currentColor}.agent-proc-label{position:relative;overflow:hidden}.agent-proc-text{display:inline-block;animation:agentrollin .28s cubic-bezier(.2,.7,.2,1)}.agent-proc-ghost{position:absolute;left:0;top:0;right:0;pointer-events:none;animation:agentrollout .26s ease forwards}@keyframes agentrollin{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}@keyframes agentrollout{from{opacity:1;transform:translateY(0)}to{opacity:0;transform:translateY(-8px)}}@media (prefers-reduced-motion:reduce){.agent-proc-ghost{display:none}.agent-proc-text{animation:none}}';
  document.head.appendChild(st);
}
function shortSummary(s,max){s=String(s==null?'':s).replace(/\s+/g,' ').trim();max=max||30;return s.length>max?(s.slice(0,max)+'…'):s;}

async function callAPI(model){
  // Capture session state at call time — survives session switches
  const CH=chatHistory, DL=displayLog, sid=activeSessionId;
  let searchData=null; let agentId='';
  const aiBubble=addBubble('ai');aiBubble.classList.add('generating');
  const cursor=document.createElement('span');cursor.className='cursor';
  aiBubble.appendChild(cursor);

  const liveBar=document.createElement('div');liveBar.className='reply-bar';liveBar.style.marginTop='8px';
  const stopBtn=document.createElement('button');stopBtn.className='stop-btn';stopBtn.innerHTML='<i class="ti ti-player-stop"></i> 停止生成';
  stopBtn.addEventListener('click',()=>{if(agentId){try{fetch('/papi/agent/abort',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:agentId})});}catch(_){}} if(abortController)abortController.abort();});
  liveBar.appendChild(stopBtn);
  aiBubble.appendChild(liveBar);

  let thinkBuf='',mainBuf='';
  let thinkEl=null,thinkTextEl=null,thinkLabelEl=null,answerHeaderEl=null;
  let rawBuf='',inThink=false;
  let contentTokenCount=0,thinkCharCount=0;
  const startTime=Date.now();
  let stopped=false;

  abortController=new AbortController();

  function createThinkBlockLive(){
    thinkEl=document.createElement('div');thinkEl.className='thinking-block';
    thinkEl.addEventListener('click',()=>thinkEl.classList.toggle('collapsed'));
    thinkLabelEl=document.createElement('div');thinkLabelEl.className='thinking-label';
    thinkLabelEl.innerHTML=THINK_LABEL_HTML;
    thinkTextEl=document.createElement('div');thinkTextEl.className='thinking-content';
    thinkEl.appendChild(thinkLabelEl);thinkEl.appendChild(thinkTextEl);
    aiBubble.insertBefore(thinkEl,liveBar);
  }
  function finishThink(){
    if(thinkEl&&!answerHeaderEl){
      thinkLabelEl.innerHTML=THINK_LABEL_HTML;
      thinkEl.classList.add('collapsed');
      answerHeaderEl=makeAnswerHeader();
      aiBubble.insertBefore(answerHeaderEl,liveBar);
    }
  }
  let renderTimer=null;
  function renderMain(){
    if(renderTimer)return;
    renderTimer=requestAnimationFrame(()=>{
      for(const n of[...aiBubble.childNodes]){if(n.classList?.contains('md-content'))n.remove();}
      if(mainBuf){
        const d=document.createElement('div');d.className='md-content';d.innerHTML=mdToHtml(mainBuf);
        aiBubble.insertBefore(d,liveBar);
        d.querySelectorAll('.code-body').forEach(cb=>{cb.scrollTop=cb.scrollHeight;});
      }
      renderTimer=null;
    });
  }
  function processRaw(){
    while(true){
      if(!inThink){
        const si=rawBuf.indexOf('<think>');
        if(si===-1){const safe=rawBuf.length>7?rawBuf.slice(0,rawBuf.length-7):'';mainBuf+=safe;rawBuf=rawBuf.slice(safe.length);break;}
        mainBuf+=rawBuf.slice(0,si);rawBuf=rawBuf.slice(si+7);inThink=true;if(!thinkEl)createThinkBlockLive();
      }else{
        const ei=rawBuf.indexOf('</think>');
        if(ei===-1){const safe=rawBuf.length>8?rawBuf.slice(0,rawBuf.length-8):'';thinkBuf+=safe;rawBuf=rawBuf.slice(safe.length);if(thinkTextEl)thinkTextEl.textContent=thinkBuf;break;}
        thinkBuf+=rawBuf.slice(0,ei);rawBuf=rawBuf.slice(ei+8);inThink=false;finishThink();if(thinkTextEl)thinkTextEl.textContent=thinkBuf;
      }
    }
    renderMain();scrollIfNeeded();
  }
  function finalize(evalCount,evalDuration){
    if(renderTimer){cancelAnimationFrame(renderTimer);renderTimer=null;}
    if(rawBuf){if(inThink){thinkBuf+=rawBuf;if(thinkTextEl)thinkTextEl.textContent=thinkBuf;}else{mainBuf+=rawBuf;}rawBuf='';}
    for(const n of[...aiBubble.childNodes]){if(n.classList?.contains('md-content'))n.remove();}
    if(mainBuf){
      const d=document.createElement('div');d.className='md-content';d.innerHTML=mdToHtml(mainBuf);
      aiBubble.insertBefore(d,liveBar);
      d.querySelectorAll('.code-body').forEach(cb=>{cb.scrollTop=cb.scrollHeight;});
    }
    aiBubble.classList.remove('generating');
    renderInlinePreviews(aiBubble);
    finishThink();cursor.remove();liveBar.remove();
    const elapsed=evalDuration>0?(evalDuration/1e9).toFixed(1):((Date.now()-startTime)/1000).toFixed(1);
    const tps=evalDuration>0?(evalCount/(evalDuration/1e9)).toFixed(1):'?';
    const thinkTokenEst=Math.round(thinkCharCount/3.5);
    const totalTokens=evalCount+thinkTokenEst;
    let tpsText=stopped
      ?(thinkTokenEst>0?`~${totalTokens} tokens · ${tps} t/s · ${elapsed}s ⏹`:`${evalCount||contentTokenCount} tokens · ${tps} t/s · ${elapsed}s ⏹`)
      :(thinkTokenEst>0?`~${totalTokens} tokens (含思考) · ${tps} t/s · ${elapsed}s`:`${evalCount} tokens · ${tps} t/s · ${elapsed}s`);
    const aiLogIdx=DL.length;
    appendReplyBar(aiBubble,mainBuf,tpsText,aiLogIdx);
    const asstMsg={role:'assistant',content:mainBuf};
    if(thinkBuf)asstMsg.reasoning_content=thinkBuf;
    CH.push(asstMsg);
    const logEntry={role:'assistant',text:mainBuf,thinking:thinkBuf||null,tps:tpsText};
    if(searchData&&searchData.results)logEntry.search={query:searchData.query,results:searchData.results};
    DL.push(logEntry);
    // Render thinking as HTML for LaTeX support
    if(thinkEl&&thinkTextEl&&thinkBuf){
      thinkTextEl.innerHTML=mdToHtml(thinkBuf);
      if(window.MathJax&&typeof MathJax.typesetPromise==='function')MathJax.typesetPromise([thinkEl]).catch(e=>console.warn('MathJax think error',e));
    }
    // Save to the session that was active when callAPI started
    const sess=sessions.find(s=>s.id===sid);
    if(sess){sess.log=DL;sess.history=CH;sess.persona=currentPersona||sess.persona;}
    saveToStorage();try{renderMath(aiBubble);}catch(e){}collapseLongCodeBlocks(aiBubble);scrollIfNeeded();
  }

  // Determine API type
  const provider=providerForModel(model);
  const isOpenAI=!!provider;

  if(isOpenAI||model.startsWith(FREE_PREFIX)){
    // 服务端 Agent：模型自主调用工具；事件流驱动 UI（工具卡 + 流式回答）
    const isFree=model.startsWith(FREE_PREFIX);
    try{
      let payloadMessages=repairToolChain(trimHistory(CH,MAX_HISTORY));
      if(!thinkMode)payloadMessages=payloadMessages.map(m=>{if(!('reasoning_content' in m))return m;const{reasoning_content,...rest}=m;return rest;});
      const body={model:realModelName(model),messages:normalizeMessages(payloadMessages),max_steps:4,temperature:modelParams.temperature,top_p:modelParams.topP,think:thinkMode,effort:thinkEffort};
      if(isOpenAI)body.provider_id=provider.id;
      agentId='a'+Date.now().toString(36)+Math.random().toString(36).slice(2,8);
      const toolEls={}; let procEl=null,procLine=null,procLabel=null,procSpin=null,procCaret=null,procBody=null;
      const stepGroups={}; let curStep=0;
      let answerTokens=0,genMs=0,gotDone=false,finishReason=''; let pendingAskOpts=null;
      let received=0,attempt=0,fatalErr=null;const MAX_RETRY=4;
      ensureAgentProcStyle();
      const ensureProc=()=>{
        if(procEl)return;
        procEl=document.createElement('div');procEl.className='agent-proc';
        procLine=document.createElement('div');procLine.className='agent-proc-line';
        procSpin=document.createElement('span');procSpin.className='agent-spin';
        procLabel=document.createElement('span');procLabel.className='agent-proc-label';
        const _t0=document.createElement('span');_t0.className='agent-proc-text';_t0.textContent='准备中…';procLabel.appendChild(_t0);
        procCaret=document.createElement('span');procCaret.className='agent-proc-caret';procCaret.textContent='▸';
        procLine.appendChild(procSpin);procLine.appendChild(procLabel);procLine.appendChild(procCaret);
        procBody=document.createElement('div');procBody.className='agent-proc-body';
        procEl.appendChild(procLine);procEl.appendChild(procBody);
        procLine.addEventListener('click',()=>{const open=procBody.classList.contains('open');procBody.classList.toggle('open',!open);procCaret.textContent=open?'▸':'▾';});
        aiBubble.insertBefore(procEl,liveBar);
      };
      const setLine=(t,spin)=>{
        ensureProc();procSpin.style.display=(spin===false)?'none':'';
        const cur=procLabel.querySelector('.agent-proc-text:not(.agent-proc-ghost)');
        if(cur&&cur.textContent===t)return;
        if(cur){
          const g=document.createElement('span');g.className='agent-proc-text agent-proc-ghost';g.textContent=cur.textContent;
          procLabel.appendChild(g);g.addEventListener('animationend',()=>{try{g.remove();}catch(_){}});
          cur.remove();
        }
        const tx=document.createElement('span');tx.className='agent-proc-text';tx.textContent=t;procLabel.appendChild(tx);
      };
      const getStep=n=>{
        if(stepGroups[n])return stepGroups[n];
        const el=document.createElement('div');el.className='agent-step';
        const hh=document.createElement('div');hh.className='agent-step-h';
        const car=document.createElement('span');car.className='agent-step-caret';car.textContent='▾';
        hh.appendChild(car);hh.appendChild(document.createTextNode(' 步骤 '+(n+1)));
        const bd=document.createElement('div');bd.className='agent-step-body open';
        el.appendChild(hh);el.appendChild(bd);
        hh.addEventListener('click',()=>{const o=bd.classList.toggle('open');car.textContent=o?'▾':'▸';});
        procBody.appendChild(el);
        stepGroups[n]={body:bd,think:null,caret:car};
        for(const k in stepGroups){if(String(k)!==String(n)){stepGroups[k].body.classList.remove('open');if(stepGroups[k].caret)stepGroups[k].caret.textContent='▸';}}
        return stepGroups[n];
      };
      while(true){
      try{
        const res=await fetch('/papi/agent'+(received>0?('?from='+received):''),{method:'POST',headers:Object.assign({},API_HEADERS,{'X-Agent-Id':agentId}),body:JSON.stringify(body),signal:abortController.signal});
        if(!res.ok){const _he=new Error('HTTP '+res.status);if(res.status<500)_he.fatal=true;throw _he;}
        for await(const ev of streamNdjsonLines(res)){
        if(typeof ev.seq==='number')received=ev.seq+1;
        if(ev.type==='ping')continue;
        if(ev.type==='status'){
          curStep=(ev.step||0);setLine('模型正在判断…',true);
        }else if(ev.type==='thinking'){
          if(thinkMode){
            if(!thinkEl){createThinkBlockLive();thinkEl.style.background='none';thinkEl.style.border='none';thinkEl.style.borderRadius='0';thinkEl.style.padding='0';thinkEl.style.pointerEvents='none';thinkEl.style.cursor='default';const _ti=thinkLabelEl&&thinkLabelEl.querySelector('.toggle-icon');if(_ti)_ti.style.display='none';}
            if(procEl)aiBubble.insertBefore(thinkEl,procEl);
            setLine('正在思考…',true);
            const g=getStep(ev.step!=null?ev.step:curStep);
            if(!g.think){g.think=document.createElement('div');g.think.className='agent-think';g.body.appendChild(g.think);}
            g.think.textContent+=(ev.text||'');thinkCharCount+=(ev.text||'').length;scrollIfNeeded();
          }
        }else if(ev.type==='tool_call'){
          setLine('正在'+shortSummary(ev.summary,34)+' …',true);
          const g=getStep(ev.step!=null?ev.step:curStep);
          const c=makeToolCard(ev.summary||ev.name);
          toolEls[ev.id]={icon:c.icon,title:c.title,body:c.body,summary:ev.summary||ev.name};
          g.body.appendChild(c.card);scrollIfNeeded();
        }else if(ev.type==='tool_result'){
          const t=toolEls[ev.id];
          if(t){t.icon.textContent=ev.ok?'✅':'❌';t.title.textContent=(ev.ok?'✅ ':'❌ ')+(t.summary||'');}
          setLine((ev.ok?'✓ 已完成：':'✗ 失败：')+shortSummary((t&&t.summary)||ev.name,36),false);
          if(t&&ev.cards&&ev.cards.length){
            t.body.innerHTML='';
            t.body.appendChild(buildSourcesList(ev.cards));searchData={query:(t.summary||''),results:ev.cards};
          }else if(t){t.body.textContent=ev.content||'';}
          if(t&&ev.image){const im=document.createElement('img');im.src=ev.image;im.style.cssText='max-width:100%;border-radius:8px;margin-top:6px';t.body.appendChild(im);}
          if(t&&ev.video){const vd=document.createElement('video');vd.src=ev.video;vd.controls=true;vd.style.cssText='max-width:100%;border-radius:8px;margin-top:6px';t.body.appendChild(vd);}
          scrollIfNeeded();
        }else if(ev.type==='ask'){
          if(ev.options&&ev.options.length)pendingAskOpts=ev.options.slice();
        }else if(ev.type==='answer_delta'){
          setLine('✓ 处理完成，正在作答…',true);
          if(!answerHeaderEl){if(thinkEl)finishThink();else{answerHeaderEl=makeAnswerHeader();aiBubble.insertBefore(answerHeaderEl,liveBar);}if(thinkEl&&thinkLabelEl){const _ti=thinkLabelEl.querySelector('.toggle-icon');if(_ti)_ti.style.display='none';}}
          contentTokenCount++;mainBuf+=ev.text;renderMain();scrollIfNeeded();
        }else if(ev.type==='done'){
          gotDone=true;
          if(ev.usage&&ev.usage.completion_tokens)answerTokens=ev.usage.completion_tokens;
          if(ev.gen_ms)genMs=ev.gen_ms;
          if(ev.finish_reason)finishReason=ev.finish_reason;
          if(ev.new_messages&&ev.new_messages.length){for(const m of ev.new_messages)CH.push(m);saveToStorage();}
        }else if(ev.type==='error'){
          const _fe=new Error(ev.message||'agent error');_fe.fatal=true;throw _fe;
        }
      }
      if(gotDone)break;
      throw new Error('stream_closed');
      }catch(e){
        if(e&&e.name==='AbortError'){stopped=true;break;}
        if(e&&e.fatal){fatalErr=e.message;break;}
        if(gotDone)break;
        attempt++;
        if(attempt>MAX_RETRY)break;
        setLine('连接中断，正在重连（'+attempt+'/'+MAX_RETRY+'）…',true);
        await new Promise(r=>setTimeout(r,Math.min(800*attempt,4000)));
        if(stopped)break;
        continue;
      }}
      if(fatalErr){throw new Error(fatalErr);}
      if(procEl){
        procSpin.style.display='none';
        procLabel.textContent='✓ 完成 · '+Object.keys(stepGroups).length+' 步'+(genMs>0?(' · '+(genMs/1000).toFixed(1)+'s'):'');
        procBody.classList.remove('open');procCaret.textContent='▸';
      }
      if(!gotDone){
        const w=document.createElement('div');w.className='search-results-block collapsed';
        w.innerHTML='<div class="search-results-label">⚠ 连接中断：已自动重试 '+attempt+' 次仍未完成，回答可能不完整（可点该条重新生成）</div>';
        aiBubble.insertBefore(w,liveBar);
      }else if(finishReason==='length'){
        const w=document.createElement('div');w.className='search-results-block collapsed';
        w.innerHTML='<div class="search-results-label">⚠ 达到长度上限，回答可能被截断</div>';
        aiBubble.insertBefore(w,liveBar);
      }
      finalize(answerTokens||contentTokenCount, genMs>0?(genMs*1000000):0);
      if(thinkEl&&thinkLabelEl){const _ti=thinkLabelEl.querySelector('.toggle-icon');if(_ti)_ti.style.display='none';}
      if(pendingAskOpts&&pendingAskOpts.length){
        const row=document.createElement('div');row.className='agent-ask-opts';
        pendingAskOpts.forEach(o=>{const b=document.createElement('button');b.className='agent-ask-opt';b.type='button';b.textContent=o;b.addEventListener('click',()=>{try{row.remove();inputEl.value=o;inputEl.focus();sendMessage();}catch(_){}});row.appendChild(b);});
        aiBubble.appendChild(row);scrollIfNeeded();
      }
    }catch(e){
      try{cursor.remove();}catch(_){}
      try{liveBar.remove();}catch(_){}
      if(e.name==='AbortError'){stopped=true;finalize(contentTokenCount,0);}
      else{console.error('Agent call error',e);showBubbleError(aiBubble,'出错：'+escHtml(e.message));}
    }
    abortController=null;
    try{cursor.remove();}catch(_){}
    return;
  }

  // ── Gemini path (via WARP SOCKS5 proxy) ──
  if(model.startsWith(GEMINI_PREFIX)){
    try{
      const geminiModel=realModelName(model);
      let payloadMessages=normalizeMessages(repairToolChain(trimHistory(CH,MAX_HISTORY)));
      if(!thinkMode){
        payloadMessages=payloadMessages.map(m=>{if(!('reasoning_content' in m))return m;const{reasoning_content,...clean}=m;return clean;});
      }
      const res=await fetch('/papi/gemini-llm',{method:'POST',headers:API_HEADERS,
        body:JSON.stringify({model:geminiModel,messages:payloadMessages,stream:true,think:thinkMode,effort:thinkEffort,temperature:modelParams.temperature,top_p:modelParams.topP}),
        signal:abortController.signal});
      if(!res.ok){
        const errData=await res.json().catch(()=>({}));
        throw new Error(errData.detail||`HTTP ${res.status}`);
      }
      let streamDone=false;
      for await(const data of streamNdjsonLines(res)){
        const token=data?.choices?.[0]?.delta?.content||data?.content||'';
        if(token){
          contentTokenCount++;
          rawBuf+=token;processRaw();
          scrollIfNeeded();
        }
        if(data.done){finalize(contentTokenCount,0);streamDone=true;break;}
      }
      if(!streamDone)finalize(contentTokenCount,0);
    }catch(e){
      try{cursor.remove();}catch(_){}
      try{liveBar.remove();}catch(_){}
      if(e.name==='AbortError'){
        stopped=true;finalize(contentTokenCount,0);
      }else{
        console.error('Gemini call error',e);
        showBubbleError(aiBubble,'Gemini 暂时不可用：'+escHtml(e.message));
      }
    }
    abortController=null;
    try{cursor.remove();}catch(_){}
    return;
  }

  // ── Ollama path ──
  try{
    let payloadMessages=repairToolChain(trimHistory(CH,MAX_HISTORY));
    if(!thinkMode){
      payloadMessages=payloadMessages.map(m=>{if(!('reasoning_content' in m))return m;const{reasoning_content,...clean}=m;return clean;});
    }
    const res=await fetch('/api/chat',{method:'POST',headers:API_HEADERS,
      body:JSON.stringify({model:realModelName(model),messages:payloadMessages,stream:true,think:thinkMode,effort:thinkEffort,options:{temperature:modelParams.temperature,top_p:modelParams.topP}}),
      signal:abortController.signal});
    if(!res.ok)throw new Error(`HTTP ${res.status}`);
    let lastEvalCount=0,lastEvalDuration=0,streamDone=false;
    for await(const data of streamNdjsonLines(res)){
      const thinkToken=data?.message?.thinking||'';
      if(thinkMode&&thinkToken){
        if(!thinkEl)createThinkBlockLive();
        thinkBuf+=thinkToken;thinkCharCount+=thinkToken.length;
        if(thinkTextEl)thinkTextEl.textContent=thinkBuf;
        scrollIfNeeded();
      }
      const token=data?.message?.content||'';
      if(token){
        contentTokenCount++;
        if(thinkBuf&&!inThink){if(!answerHeaderEl)finishThink();mainBuf+=token;renderMain();}
        else{rawBuf+=token;processRaw();}
        scrollIfNeeded();
      }
      if(data.eval_count)lastEvalCount=data.eval_count;
      if(data.eval_duration)lastEvalDuration=data.eval_duration;
      if(data.done){finalize(lastEvalCount,lastEvalDuration);streamDone=true;break;}
    }
    if(!streamDone)finalize(lastEvalCount,lastEvalDuration);
  }catch(e){
    try{cursor.remove();}catch(_){}
    try{liveBar.remove();}catch(_){}
    if(e.name==='AbortError'){
      stopped=true;finalize(contentTokenCount,0);
    }else{
      console.error('callAPI error',e);
      showBubbleError(aiBubble,'连接失败，请检查服务是否在运行');
    }
  }
  abortController=null;
  try{cursor.remove();}catch(_){}
} // ── end callAPI ──

// ── Image / Video generation ────────────────
async function generateImage(prompt, aiBubble){
  aiBubble.innerHTML='<div class="md-content" style="text-align:center"><div class="img-gen-loading"><span class="img-gen-spinner"></span><p style="margin-top:10px">qwen-image-2.0-pro 正在生成…</p><p style="color:var(--muted);font-size:11px;margin-top:4px">'+escHtml(prompt)+'</p></div></div>';
  try{
    const r=await fetch('/api/image-gen',{method:'POST',headers:API_HEADERS,body:JSON.stringify({prompt})});
    if(!r.ok)throw new Error('HTTP '+r.status);
    const d=await r.json();
    if(d.url){
      aiBubble.innerHTML='<div class="md-content" style="text-align:center"><img src="'+escHtml(d.url)+'" style="max-width:100%;border-radius:8px;animation:imgReveal .8s ease" alt="生成图片"><p style="color:var(--muted);font-size:11px;margin-top:6px">'+escHtml(prompt)+'</p></div>';
      const dl=document.createElement('a');dl.className='code-dl-btn';dl.href=d.url;dl.download='ai-image-'+Date.now()+'.png';dl.target='_blank';dl.style.cssText='display:inline-block;margin-top:8px';
      dl.textContent='下载原图';
      aiBubble.querySelector('.md-content').appendChild(dl);
      // Save to history
      chatHistory.push({role:'assistant',content:'[图片生成] '+prompt,images:[{url:d.url}]});
      displayLog.push({role:'assistant',text:'[图片生成] '+prompt,thinking:null,tps:'图片生成',images:[{url:d.url,dataUrl:d.url}]});
      saveToStorage();
    }else{
      aiBubble.innerHTML='<div class="md-content error-block">图片生成失败：未返回图片</div>';
    }
  }catch(e){aiBubble.innerHTML='<div class="md-content error-block">图片生成失败：'+escHtml(e.message)+'</div>';}
}
async function generateVideo(prompt, aiBubble){
  aiBubble.innerHTML='<div class="md-content" style="text-align:center"><div class="img-gen-loading"><span class="img-gen-spinner"></span><p style="margin-top:10px">happyhorse-1.0-i2v 正在生成视频…</p><p style="color:var(--muted);font-size:11px;margin-top:4px">通常需要1-3分钟</p><p style="color:var(--muted);font-size:11px;margin-top:2px">'+escHtml(prompt)+'</p></div></div>';
  try{
    const r=await fetch('/api/video-gen',{method:'POST',headers:API_HEADERS,body:JSON.stringify({prompt})});
    if(!r.ok)throw new Error('HTTP '+r.status);
    const d=await r.json();
    if(!d.task_id)throw new Error('No task_id');
    let pollCount=0;
    if(videoPollInterval)clearInterval(videoPollInterval);
    videoPollInterval=setInterval(async()=>{
      pollCount++;
      const pr=await fetch('/api/video-gen/'+d.task_id);
      const pd=await pr.json();
      if(pd.url){
        clearInterval(videoPollInterval);videoPollInterval=null;
        aiBubble.innerHTML='<div class="md-content"><video controls style="max-width:100%;border-radius:8px" src="'+escHtml(pd.url)+'"></video><p style="color:var(--muted);font-size:11px;margin-top:6px">'+escHtml(prompt)+'</p></div>';
      }else if(pd.status==='RUNNING'){
        aiBubble.innerHTML='<div class="md-content"><p>🎬 生成中（'+pollCount*2+'秒）…</p><div style="width:100px;height:2px;background:var(--border);margin-top:10px;overflow:hidden"><div style="width:30%;height:100%;background:var(--accent);animation:scan 1.2s linear infinite"></div></div></div>';
      }else if(pd.status==='FAILED'||pollCount>180){
        clearInterval(videoPollInterval);videoPollInterval=null;
        aiBubble.innerHTML='<div class="md-content error-block">视频生成失败</div>';
      }
    },2000);
  }catch(e){aiBubble.innerHTML='<div class="md-content error-block">视频生成失败：'+escHtml(e.message)+'</div>';}
}

// ── Init ───────────────────────────────────
window.addEventListener('resize',updateChipsPosition);
statusPillsEl.addEventListener('scroll',function(){
  const overflowing=statusPillsEl.scrollWidth>statusPillsEl.clientWidth+4;
  statusPillsEl.classList.toggle('overflowing',overflowing);
  const atEnd=statusPillsEl.scrollWidth-statusPillsEl.scrollLeft-statusPillsEl.clientWidth<4;
  statusPillsEl.classList.toggle('scrolled-end',atEnd);
},true);
// Also check on pill updates
function refreshPillOverflow(){
  const overflowing=statusPillsEl.scrollWidth>statusPillsEl.clientWidth+4;
  statusPillsEl.classList.toggle('overflowing',overflowing);
}
loadFromStorage();
renderSessionBar();
applyPersonaUI();
renderMessages();
updateChipsVisibility();
// MathJax async load: re-typeset after it becomes available
if(window.MathJax&&typeof MathJax.typesetPromise==='function'){renderMath(messagesEl);}
else if(window.MathJax){MathJax.startup.promise.then(()=>renderMath(messagesEl));}
else{document.querySelector('script[src*="mathjax"]')?.addEventListener('load',()=>{setTimeout(()=>renderMath(messagesEl),200);});}
// Backend sync: check + pull sessions/messages (non-blocking)
const initSid=activeSessionId;checkBackend().then(ok=>{if(ok)syncToBackend(initSid);});

