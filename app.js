// ============================================================
// SSS v3 · ZYGX Studios — app.js
// ============================================================
"use strict";

const state = {
  baseUrl: localStorage.getItem("sss_colab_url") || "",
  conectado: false,
  user: null,
  chats: JSON.parse(localStorage.getItem("sss_chats") || "[]"),
  currentChatId: null,
  currentAction: "chat",
  currentModel: "padrao",
  pendingFile: null,
  modelsStatus: { text:"idle", image:"idle", video:"idle", audio:"idle" },
  settings: JSON.parse(localStorage.getItem("sss_settings") || "null") || {
    aiName: "SSS", aiPersona: "", aiModeloPadrao: "padrao",
    accentColor: "#5EE6C4", densidade: "normal",
  },
};

const NGROK = { "ngrok-skip-browser-warning": "true" };

// ── PARTICLES ─────────────────────────────────────────────────
function initParticles() {
  const cv = document.getElementById("particleCanvas");
  if (!cv) return;
  const ctx = cv.getContext("2d");
  let W = cv.width = window.innerWidth, H = cv.height = window.innerHeight;
  window.addEventListener("resize", () => { W = cv.width = window.innerWidth; H = cv.height = window.innerHeight; });
  const pts = Array.from({length:90}, () => ({
    x:Math.random()*W, y:Math.random()*H,
    vx:(Math.random()-.5)*.4, vy:(Math.random()-.5)*.4,
    r:Math.random()*1.8+.3, a:Math.random()*.5+.1
  }));
  (function frame() {
    ctx.clearRect(0,0,W,H);
    for (const p of pts) {
      p.x+=p.vx; p.y+=p.vy;
      if(p.x<0)p.x=W; if(p.x>W)p.x=0;
      if(p.y<0)p.y=H; if(p.y>H)p.y=0;
      ctx.beginPath(); ctx.arc(p.x,p.y,p.r,0,Math.PI*2);
      ctx.fillStyle=`rgba(94,230,196,${p.a})`; ctx.fill();
    }
    for(let i=0;i<pts.length;i++) for(let j=i+1;j<pts.length;j++){
      const dx=pts[i].x-pts[j].x, dy=pts[i].y-pts[j].y, d=Math.sqrt(dx*dx+dy*dy);
      if(d<100){ctx.beginPath();ctx.moveTo(pts[i].x,pts[i].y);ctx.lineTo(pts[j].x,pts[j].y);
        ctx.strokeStyle=`rgba(94,230,196,${.08*(1-d/100)})`;ctx.lineWidth=.5;ctx.stroke();}
    }
    requestAnimationFrame(frame);
  })();
}

// ── AUTH ──────────────────────────────────────────────────────
function showAuth(mode) {
  document.getElementById("authOverlay").classList.remove("hidden");
  document.getElementById("authLogin").classList.toggle("active", mode==="login");
  document.getElementById("authRegister").classList.toggle("active", mode==="register");
  document.getElementById("loginError").textContent = "";
  document.getElementById("regError").textContent = "";
}
function closeAuth() { document.getElementById("authOverlay").classList.add("hidden"); }

function _loadBtn(btn, on) {
  btn.querySelector(".btn-text").classList.toggle("hidden", on);
  btn.querySelector(".btn-loader").classList.toggle("hidden", !on);
  btn.disabled = on;
}

function doLogin() {
  const email = document.getElementById("loginEmail").value.trim();
  const pass  = document.getElementById("loginPassword").value;
  const errEl = document.getElementById("loginError");
  const btn   = document.querySelector("#authLogin .btn-submit");
  if (!email||!pass) { errEl.textContent="Preencha todos os campos."; return; }
  const users = JSON.parse(localStorage.getItem("sss_users")||"[]");
  const user  = users.find(u => u.email===email && u.pass===btoa(pass));
  if (!user)  { errEl.textContent="E-mail ou senha incorretos."; return; }
  _loadBtn(btn,true);
  setTimeout(() => { _loadBtn(btn,false); _loginUser(user); }, 700);
}

function doRegister() {
  const name  = document.getElementById("regName").value.trim();
  const email = document.getElementById("regEmail").value.trim();
  const pass  = document.getElementById("regPassword").value;
  const errEl = document.getElementById("regError");
  const btn   = document.querySelector("#authRegister .btn-submit");
  if (!name||!email||!pass) { errEl.textContent="Preencha tudo."; return; }
  if (pass.length<6)        { errEl.textContent="Senha: mínimo 6 caracteres."; return; }
  const users = JSON.parse(localStorage.getItem("sss_users")||"[]");
  if (users.find(u=>u.email===email)) { errEl.textContent="E-mail já cadastrado."; return; }
  const user = { id:Date.now(), name, email, pass:btoa(pass) };
  users.push(user); localStorage.setItem("sss_users", JSON.stringify(users));
  _loadBtn(btn,true);
  setTimeout(() => { _loadBtn(btn,false); _loginUser(user); }, 900);
}

function _loginUser(user) {
  state.user = user;
  localStorage.setItem("sss_session", JSON.stringify(user));
  closeAuth(); enterApp();
}

function logout() {
  if (!confirm("Sair da sua conta?")) return;
  localStorage.removeItem("sss_session"); state.user=null;
  document.getElementById("appPage").classList.remove("active");
  document.getElementById("landing").classList.add("active");
}

function checkSession() {
  const s = localStorage.getItem("sss_session");
  if (s) { state.user = JSON.parse(s); enterApp(); }
}

// ── ENTRAR NO APP ─────────────────────────────────────────────
function enterApp() {
  document.getElementById("landing").classList.remove("active");
  document.getElementById("appPage").classList.add("active");
  const name = state.user?.name || "Usuário";
  document.getElementById("userName").textContent = name;
  document.getElementById("userAvatar").textContent = name.charAt(0).toUpperCase();
  applyAppearance();
  const labelsMap={padrao:"Padrão",flash:"Flash ⚡",super:"Super 🚀"};
  state.currentModel = state.settings.aiModeloPadrao || "padrao";
  const lbl=document.getElementById("currentModelLabel"); if(lbl) lbl.textContent = labelsMap[state.currentModel]||"Padrão";
  if (state.baseUrl) { document.getElementById("colabUrl").value = state.baseUrl; conectar(); }
  renderRecentChats(); newChat();
  setTimeout(preloadModels, 2500);
}

// ── CONFIGURAÇÕES (Perfil / IA / Aparência) ───────────────────
function applyAppearance() {
  const s = state.settings;
  document.documentElement.style.setProperty("--accent", s.accentColor || "#5EE6C4");
  document.body.classList.toggle("densidade-compacta", s.densidade === "compacta");
}

function openSettings() {
  const s = state.settings;
  document.getElementById("setName").value = state.user?.name || "";
  document.getElementById("setEmail").value = state.user?.email || "";
  document.getElementById("setAiName").value = s.aiName || "SSS";
  document.getElementById("setAiPersona").value = s.aiPersona || "";
  document.getElementById("setAiModeloPadrao").value = s.aiModeloPadrao || "padrao";
  document.getElementById("setAccentColor").value = s.accentColor || "#5EE6C4";
  document.getElementById("setDensidade").value = s.densidade || "normal";
  document.getElementById("settingsModal").classList.remove("hidden");
}
function closeSettings() { document.getElementById("settingsModal").classList.add("hidden"); }
function switchSettingsTab(tab) {
  document.querySelectorAll(".st-tab").forEach(b=>b.classList.toggle("active", b.dataset.tab===tab));
  document.querySelectorAll(".st-panel").forEach(p=>p.classList.remove("active"));
  ({perfil:"stPerfil", ia:"stIa", aparencia:"stAparencia"})[tab] &&
    document.getElementById(({perfil:"stPerfil", ia:"stIa", aparencia:"stAparencia"})[tab]).classList.add("active");
}
function resetAppearance() {
  document.getElementById("setAccentColor").value = "#5EE6C4";
  document.getElementById("setDensidade").value = "normal";
}
function saveSettings() {
  const newName = document.getElementById("setName").value.trim();
  if (newName && state.user) {
    state.user.name = newName;
    localStorage.setItem("sss_session", JSON.stringify(state.user));
    const users = JSON.parse(localStorage.getItem("sss_users")||"[]");
    const u = users.find(u=>u.id===state.user.id); if(u){u.name=newName; localStorage.setItem("sss_users",JSON.stringify(users));}
    document.getElementById("userName").textContent = newName;
    document.getElementById("userAvatar").textContent = newName.charAt(0).toUpperCase();
  }
  state.settings = {
    aiName: document.getElementById("setAiName").value.trim() || "SSS",
    aiPersona: document.getElementById("setAiPersona").value.trim(),
    aiModeloPadrao: document.getElementById("setAiModeloPadrao").value,
    accentColor: document.getElementById("setAccentColor").value,
    densidade: document.getElementById("setDensidade").value,
  };
  localStorage.setItem("sss_settings", JSON.stringify(state.settings));
  applyAppearance();
  closeSettings();
  statusBar("✅ Configurações salvas");
}

// ── PRELOAD MODELS ────────────────────────────────────────────
async function preloadModels() {
  if (!state.conectado) return;
  const order = [
    {key:"text",  label:"texto",  ep:"/preload/text"},
    {key:"image", label:"imagem", ep:"/preload/image"},
    {key:"audio", label:"áudio",  ep:"/preload/audio"},
    {key:"video", label:"vídeo",  ep:"/preload/video"},
  ];
  const el = document.getElementById("preloadStatus");
  for (const m of order) {
    state.modelsStatus[m.key]="loading";
    if(el) el.textContent=`⚙ ${m.label}...`;
    try {
      const r = await fetch(state.baseUrl+m.ep, {method:"POST",headers:{"Content-Type":"application/json",...NGROK},body:"{}"});
      if(r.ok) state.modelsStatus[m.key]="ready";
    } catch(_) { state.modelsStatus[m.key]="idle"; }
    await new Promise(r=>setTimeout(r,400));
  }
  if(el) { el.textContent="✓ modelos prontos"; setTimeout(()=>{el.textContent=""},3000); }
}

// ── CONEXÃO COLAB ─────────────────────────────────────────────
function setDot(tipo, txt) {
  const d=document.getElementById("statusDot"), t=document.getElementById("statusText");
  d.classList.remove("ok","bad","pending");
  if(tipo) d.classList.add(tipo);
  t.textContent=txt;
}

function statusBar(txt, tipo="normal") {
  const b=document.getElementById("statusbar"), t=document.getElementById("statusbarText");
  if(!b||!t) return; t.textContent=txt;
  b.classList.remove("is-error","is-busy");
  if(tipo==="erro") b.classList.add("is-error");
  if(tipo==="ocupado") b.classList.add("is-busy");
}

async function conectar() {
  let url = document.getElementById("colabUrl").value.trim();
  if(!url) { setDot("bad","informe URL"); return; }
  url = url.replace(/\/+$/,"");
  setDot("pending","conectando..."); statusBar(`conectando...`,"ocupado");
  try {
    const r = await fetch(url+"/", {method:"GET",headers:NGROK});
    if(!r.ok) throw new Error(`status ${r.status}`);
    const ct = r.headers.get("content-type")||"";
    if(!ct.includes("application/json")) throw new Error("resposta não é JSON (ngrok warning?)");
    const d = await r.json();
    state.baseUrl=url; state.conectado=true;
    localStorage.setItem("sss_colab_url", url);
    setDot("ok","conectado"); statusBar(`✅ ${d.sistema||"SSS"} online`);
    setTimeout(preloadModels,1000);
  } catch(e) {
    state.conectado=false; setDot("bad","falha");
    statusBar(`❌ ${e.message}`,"erro");
  }
}

function exigirConexao() {
  if(!state.conectado) { statusBar("⚠️ Conecte o Colab primeiro","erro"); return false; }
  return true;
}

// ── CHATS ─────────────────────────────────────────────────────
function renderRecentChats() {
  const c = document.getElementById("recentChats"); c.innerHTML="";
  if(!state.chats.length) {
    c.innerHTML='<div style="font-size:12px;color:#CCC;padding:8px 10px">Nenhuma conversa</div>';
    return;
  }
  for (const ch of [...state.chats].reverse().slice(0,20)) {
    const row = document.createElement("div"); row.className="recent-chat-item-row";
    const btn = document.createElement("button");
    btn.className="recent-chat-item"+(ch.id===state.currentChatId?" active":"");
    btn.innerHTML=`<span class="rci-icon">${_actionIcon(ch.action||"chat")}</span>
                   <span class="rci-text">${escHtml(ch.title||"Nova conversa")}</span>`;
    btn.onclick=()=>loadChat(ch.id);
    const del = document.createElement("button");
    del.className="rci-delete"; del.title="Excluir conversa"; del.innerHTML="🗑";
    del.onclick=(e)=>{ e.stopPropagation(); deleteChat(ch.id); };
    row.appendChild(btn); row.appendChild(del); c.appendChild(row);
  }
}

function deleteChat(id) {
  if(!confirm("Excluir esta conversa da memória? Essa ação não pode ser desfeita.")) return;
  state.chats = state.chats.filter(c=>c.id!==id);
  saveChats();
  if(state.currentChatId===id) { state.currentChatId=null; newChat(); }
  else renderRecentChats();
}

function _actionIcon(a) {
  return {chat:"◆",image:"🎨",animation:"◐",video:"🎬",audio:"🔊",code:"💻",search:"🔍"}[a]||"◆";
}

function newChat() {
  const id = Date.now().toString();
  state.chats.push({id,title:"Nova conversa",action:"chat",messages:[],createdAt:Date.now()});
  state.currentChatId=id; saveChats(); renderRecentChats(); clearChatWindow(); clearAction();
}

function loadChat(id) {
  const ch = state.chats.find(c=>c.id===id);
  if(!ch) return; state.currentChatId=id; clearChatWindow();
  for (const m of ch.messages) {
    if(m.role==="user") addUserMessage(m.content,null);
    else addAIMessage(m.content);
  }
  renderRecentChats();
}

function clearChatWindow() {
  document.getElementById("chatWindow").innerHTML=`
    <div class="chat-welcome">
      <div class="welcome-logo">SSS</div>
      <h2>Como posso ajudar hoje? ✨</h2>
      <p>Use o <strong>+</strong> para escolher o que criar, ou simplesmente escreva.</p>
      <div class="quick-actions">
        <button class="qa-btn" onclick="setAction('image')">🎨 Gerar imagem</button>
        <button class="qa-btn" onclick="setAction('video')">🎬 Gerar vídeo</button>
        <button class="qa-btn" onclick="setAction('audio')">🔊 Gerar áudio</button>
        <button class="qa-btn" onclick="setAction('code')">💻 Gerar código</button>
        <button class="qa-btn" onclick="setAction('search')">🔍 Pesquisar</button>
      </div>
    </div>`;
}

function saveChats() { localStorage.setItem("sss_chats", JSON.stringify(state.chats.slice(-30))); }
function getChat() { return state.chats.find(c=>c.id===state.currentChatId); }

// ── ACTION PICKER ─────────────────────────────────────────────
function toggleActionPicker() {
  const p=document.getElementById("actionPicker"), b=document.getElementById("btnPlus");
  const open=!p.classList.contains("hidden");
  p.classList.toggle("hidden",open); b.classList.toggle("active",!open);
  if(!open) document.addEventListener("click",_closePickerOutside,{once:true});
}
function _closePickerOutside(e) {
  const w=document.querySelector(".action-picker-wrap");
  if(w&&!w.contains(e.target)){
    document.getElementById("actionPicker").classList.add("hidden");
    document.getElementById("btnPlus").classList.remove("active");
  }
}

function setAction(action) {
  state.currentAction=action;
  const labels={chat:"◆ Chat",image:"🎨 Imagem",animation:"◐ Animação",video:"🎬 Vídeo",
                 audio:"🔊 Áudio",code:"💻 Código",search:"🔍 Pesquisar"};
  const ph={chat:"Escreva sua mensagem...",image:"Descreva a imagem...",animation:"Descreva a animação...",
            video:"Descreva o vídeo...",audio:"Texto para voz...",code:"Descreva o código...",
            search:"O que pesquisar no Google?"};
  const badge=document.getElementById("actionBadge");
  badge.style.display="flex";
  document.getElementById("actionBadgeText").textContent=labels[action]||action;
  document.getElementById("actionPicker").classList.add("hidden");
  document.getElementById("btnPlus").classList.remove("active");
  document.getElementById("chatInput").placeholder=ph[action]||"Escreva...";
  document.getElementById("chatInput").focus();
}
function clearAction() {
  state.currentAction="chat";
  document.getElementById("actionBadge").style.display="none";
  document.getElementById("chatInput").placeholder="Escreva sua mensagem...";
}

// ── MODEL PICKER ──────────────────────────────────────────────
function toggleModelPicker() {
  const p=document.getElementById("modelPicker");
  const open=!p.classList.contains("hidden"); p.classList.toggle("hidden",open);
  if(!open) document.addEventListener("click",e=>{
    const w=document.querySelector(".model-selector-wrap");
    if(w&&!w.contains(e.target)) p.classList.add("hidden");
  },{once:true});
}
function selectModel(m,label) {
  state.currentModel=m;
  document.getElementById("currentModelLabel").textContent=label;
  document.querySelectorAll(".mp-item").forEach(b=>b.classList.remove("active"));
  document.querySelector(`[data-model="${m}"]`)?.classList.add("active");
  document.getElementById("modelPicker").classList.add("hidden");
}

// ── FILE UPLOAD ───────────────────────────────────────────────
function triggerFileUpload() {
  document.getElementById("actionPicker").classList.add("hidden");
  document.getElementById("btnPlus").classList.remove("active");
  document.getElementById("fileInput").click();
}
function handleFileSelect(input) {
  const f=input.files[0]; if(!f) return;
  state.pendingFile=f;
  document.getElementById("filePreview").style.display="flex";
  document.getElementById("filePreviewName").textContent=f.name.length>28?f.name.slice(0,25)+"…":f.name;
  if(f.type.startsWith("image/")) selectModel("vision","Visão 👁️");
}
function clearFile() {
  state.pendingFile=null;
  document.getElementById("filePreview").style.display="none";
  document.getElementById("fileInput").value="";
}

// ── TEXTAREA ──────────────────────────────────────────────────
function autoResize(el) {
  el.style.height="auto"; el.style.height=Math.min(el.scrollHeight,120)+"px";
}
function handleKey(e) {
  if(e.key==="Enter"&&!e.shiftKey) { e.preventDefault(); sendMessage(); }
}

// ── ENVIAR MENSAGEM ───────────────────────────────────────────
async function sendMessage() {
  const input=document.getElementById("chatInput");
  const texto=input.value.trim();
  if(!texto&&!state.pendingFile) return;
  if(!exigirConexao()) return;

  const win=document.getElementById("chatWindow");
  const welcome=win.querySelector(".chat-welcome");
  if(welcome) welcome.remove();

  const userText = texto||(state.pendingFile?`[Arquivo: ${state.pendingFile.name}]`:"");
  addUserMessage(userText, state.pendingFile);
  input.value=""; input.style.height="auto";

  const ch=getChat();
  if(ch&&ch.title==="Nova conversa"&&texto){
    ch.title=texto.slice(0,40)+(texto.length>40?"…":"");
    ch.action=state.currentAction; saveChats(); renderRecentChats();
  }
  if(ch) { ch.messages.push({role:"user",content:userText}); saveChats(); }

  const file=state.pendingFile; clearFile();
  document.getElementById("btnSend").disabled=true;

  try {
    const action=state.currentAction;
    if(action==="image")     await doGenerateImage(texto);
    else if(action==="animation") await doGenerateAnimation(texto);
    else if(action==="video")    await doGenerateVideo(texto);
    else if(action==="audio")    await doGenerateAudio(texto);
    else if(action==="code")     await doGenerateCode(texto);
    else if(action==="search")   await doSearch(texto);
    else                         await doChat(texto, state.currentModel, file);
  } finally {
    document.getElementById("btnSend").disabled=false;
  }
}

// ── ADD USER MSG ──────────────────────────────────────────────
function addUserMessage(text, file) {
  const win=document.getElementById("chatWindow");
  const w=document.createElement("div"); w.className="msg msg-user msg-group";
  if(file&&file.type.startsWith("image/")){
    const img=document.createElement("img");
    img.style.cssText="max-width:180px;border-radius:10px;margin-bottom:4px;display:block;margin-left:auto";
    const fr=new FileReader(); fr.onload=e=>{img.src=e.target.result;}; fr.readAsDataURL(file);
    w.appendChild(img);
  }
  if(text){const b=document.createElement("div");b.className="msg-bubble";b.textContent=text;w.appendChild(b);}
  document.getElementById("chatWindow").appendChild(w); scrollChat();
}

// ── CHAT ─────────────────────────────────────────────────────
async function doChat(texto, modo, file) {
  const loading=addLoadingMsg();
  statusBar("💭 SSS pensando...","ocupado");
  try {
    if(file){
      const fd=new FormData(); fd.append("imagem",file);
      fd.append("pergunta",texto||"Descreva esta imagem.");
      const r=await fetch(state.baseUrl+"/analisar-imagem",{method:"POST",headers:NGROK,body:fd});
      const d=await r.json(); loading.remove();
      if(!r.ok) throw new Error(d.erro||"erro");
      addAIMessage(d.descricao); _saveAI(d.descricao);
    } else {
      const r=await fetch(state.baseUrl+"/chat",{method:"POST",
        headers:{"Content-Type":"application/json",...NGROK},
        body:JSON.stringify({texto,modo,pesquisar:false,
          ai_nome:state.settings.aiName, ai_persona:state.settings.aiPersona})});
      const d=await r.json(); loading.remove();
      if(!r.ok) throw new Error(d.erro||"erro");
      addAIMessage(d.resposta); _saveAI(d.resposta);
    }
    statusBar("✅ Resposta recebida");
  } catch(e) {
    loading.remove(); addErrMsg(`Falha: ${e.message}`); statusBar(`❌ ${e.message}`,"erro");
  }
}

// ── PESQUISAR GOOGLE ──────────────────────────────────────────
async function doSearch(query) {
  const loading=addLoadingMsg("🔍 Pesquisando no Google...");
  statusBar("🔍 Buscando...","ocupado");
  try {
    // Detecta se quer imagem ou texto
    const wantsImg = /imagem|foto|picture|image|foto|figura/i.test(query);
    const hasEdit  = /tire|remov|coloque|adicione|edit|modif/i.test(query);

    if(wantsImg) {
      // Busca imagem — com edição opcional
      const editMatch = query.match(/(e |e\s+)(tire|remov|coloque|adicione|edit|modif[a-z]+)\s+(.+)/i);
      const cleanQuery = query.replace(/\s*e\s+(tire|remov|coloque|adicione|edit|modif[a-z]+)\s+.+/i,"").trim();
      const edicao = editMatch ? editMatch[0].replace(/^e\s+/i,"") : "";

      loading.querySelector(".loading-msg-text") && (loading.querySelector(".loading-msg-text").textContent="🔍 Buscando imagem no Google...");

      const r=await fetch(state.baseUrl+"/buscar-imagem",{method:"POST",
        headers:{"Content-Type":"application/json",...NGROK},
        body:JSON.stringify({query:cleanQuery, edicao})});
      const d=await r.json(); loading.remove();
      if(!r.ok) throw new Error(d.erro||"erro");

      await pollJob(d.job_id, null, (jid, extras) => {
        const b64=extras?.imagem_b64;
        if(b64) {
          const src=`data:image/png;base64,${b64}`;
          addImageMessage(src, `🔍 Imagem encontrada no Google para: "${query}"`);
        } else {
          addAIMessage(`✅ Imagem processada! Use o link de download.`);
        }
        statusBar("✅ Imagem do Google carregada");
        _saveAI("[Imagem do Google]");
      });
    } else {
      // Pesquisa texto
      const r=await fetch(state.baseUrl+"/pesquisar",{method:"POST",
        headers:{"Content-Type":"application/json",...NGROK},
        body:JSON.stringify({query,tipo:"text",num:5})});
      const d=await r.json(); loading.remove();
      if(!r.ok) throw new Error(d.erro||"erro");

      // Manda resultados pro chat da SSS
      const snippets=(d.resultados||[]).map(r=>`• **${r.title}**: ${r.snippet}`).join("\n");
      const ctx=`Pesquisa Google para "${query}":\n${snippets}`;

      const r2=await fetch(state.baseUrl+"/chat",{method:"POST",
        headers:{"Content-Type":"application/json",...NGROK},
        body:JSON.stringify({texto:`Com base nestes resultados do Google, responda sobre: ${query}\n\n${snippets}`,modo:"super"})});
      const d2=await r2.json();
      if(r2.ok) { addAIMessage(d2.resposta); _saveAI(d2.resposta); }
      else addAIMessage(`🔍 Resultados:\n${snippets}`);
      statusBar("✅ Pesquisa concluída");
    }
  } catch(e) {
    loading.remove(); addErrMsg(`Falha na pesquisa: ${e.message}`); statusBar(`❌ ${e.message}`,"erro");
  }
}

// ── GERAR IMAGEM (com animação de etapas) ────────────────────
async function doGenerateImage(prompt) {
  // Detecta se é busca Google ou geração
  const wantsGoogle = /pegu[ae]|busqu[ae]|encontr[ae]|baixa|capa|logo|foto real|foto do|imagem do/i.test(prompt);

  if(wantsGoogle) {
    const loading=addLoadingMsg("🔍 Buscando no Google...");
    statusBar("🔍 Buscando imagem no Google...","ocupado");
    try {
      const r=await fetch(state.baseUrl+"/buscar-imagem",{method:"POST",
        headers:{"Content-Type":"application/json",...NGROK},
        body:JSON.stringify({query:prompt})});
      const d=await r.json(); loading.remove();
      if(!r.ok) throw new Error(d.erro||"erro");
      await pollJob(d.job_id, null, (jid, extras) => {
        const b64=extras?.imagem_b64;
        const legenda=extras?.legenda||`Imagem do Google: "${prompt}"`;
        if(b64){ addImageMessage(`data:image/png;base64,${b64}`, legenda); }
        else addAIMessage("Imagem processada com sucesso!");
        statusBar("✅ Imagem obtida");
      });
    } catch(e){loading.remove();addErrMsg(e.message);}
    return;
  }

  // Geração com animação de etapas
  const stepsEl = addImageGenerationUI();
  statusBar("🎨 Gerando imagem com SDXL...","ocupado");

  try {
    const r=await fetch(state.baseUrl+"/gerar-imagem",{method:"POST",
      headers:{"Content-Type":"application/json",...NGROK},
      body:JSON.stringify({prompt})});
    const d=await r.json();
    if(!r.ok) throw new Error(d.erro||"erro");

    await pollJob(d.job_id, null, (jid, extras) => {
      const b64=extras?.imagem_b64;
      const legenda=extras?.legenda||`Imagem criada: "${prompt}" ✨`;
      stepsEl.remove();
      if(b64){ addImageMessage(`data:image/png;base64,${b64}`, legenda); }
      else {
        const dlUrl=`${state.baseUrl}/download/${jid}`;
        addImageMessage(dlUrl, legenda);
      }
      statusBar("✅ Imagem gerada com sucesso!");
      _saveAI(legenda);
    }, stepsEl);
  } catch(e){
    stepsEl.remove(); addErrMsg(`Falha ao gerar imagem: ${e.message}`);
    statusBar(`❌ ${e.message}`,"erro");
  }
}

// UI de geração de imagem animada
function addImageGenerationUI() {
  const win=document.getElementById("chatWindow");
  const div=document.createElement("div"); div.className="img-gen-progress";
  div.innerHTML=`
    <div class="igp-canvas">
      <div class="igp-shimmer"></div>
      <div class="igp-icon">🎨</div>
    </div>
    <div class="igp-steps">
      <div class="igp-title">Gerando imagem... ✨</div>
      <div class="igp-step" id="igpStep">⏳ Iniciando...</div>
      <div class="igp-bar"><div class="igp-fill" id="igpFill" style="width:0%"></div></div>
    </div>`;
  win.appendChild(div); scrollChat();
  return div;
}

// ── GERAR CÓDIGO (3 passagens) ────────────────────────────────
async function doGenerateCode(descricao) {
  const loading=addLoadingMsg("💻 Gerando código (passo 1/3)...");
  statusBar("💻 Gerando código...","ocupado");
  try {
    const r=await fetch(state.baseUrl+"/gerar-codigo",{method:"POST",
      headers:{"Content-Type":"application/json",...NGROK},
      body:JSON.stringify({descricao})});
    const d=await r.json(); loading.remove();
    if(!r.ok) throw new Error(d.erro||"erro");

    await pollJob(d.job_id, null, (jid) => {
      // O resultado estará no job — busca via status
      fetch(`${state.baseUrl}/status/${jid}`,{headers:NGROK})
        .then(r=>r.json()).then(job=>{
          const code=job.resultado||"";
          const ext=_detectExt(code);
          const fname=`codigo_sss_${Date.now()}.${ext}`;
          addCodeFileCard(fname, code, ext);
          statusBar("✅ Código gerado e revisado!");
          _saveAI(`[Código gerado: ${fname}]`);
        });
    });
  } catch(e){loading.remove();addErrMsg(`Erro: ${e.message}`);}
}

function _detectExt(c){
  if(/def |import |print\(/.test(c)) return "py";
  if(/function |const |console\.log/.test(c)) return "js";
  if(/<html|<!DOCTYPE/i.test(c)) return "html";
  if(/#include|int main/.test(c)) return "cpp";
  return "txt";
}

// ── GERAR VÍDEO ───────────────────────────────────────────────
async function doGenerateVideo(prompt) {
  const loading=addLoadingMsg("🎬 Verificando YouTube...");
  statusBar("🎬 Processando vídeo...","ocupado");
  try {
    const r=await fetch(state.baseUrl+"/gerar-video",{method:"POST",
      headers:{"Content-Type":"application/json",...NGROK},
      body:JSON.stringify({prompt, buscar_primeiro:true})});
    const d=await r.json(); loading.remove();
    if(!r.ok) throw new Error(d.erro||"erro");

    await pollJob(d.job_id, null, (jid, extras) => {
      const fonte=extras?.fonte||"ia";
      const subtitle=fonte==="youtube"?"Encontrado no YouTube ✅":"CogVideoX-2B 🤖";
      addVideoCard(jid, "Vídeo pronto! 🎬", subtitle);
      statusBar("✅ Vídeo pronto!"); _saveAI("[Vídeo gerado]");
    });
  } catch(e){loading.remove();addErrMsg(e.message);}
}

// ── GERAR ANIMAÇÃO ────────────────────────────────────────────
async function doGenerateAnimation(prompt) {
  const loading=addLoadingMsg("◐ Buscando animação...");
  statusBar("◐ Gerando animação...","ocupado");
  try {
    const r=await fetch(state.baseUrl+"/gerar-animacao",{method:"POST",
      headers:{"Content-Type":"application/json",...NGROK},
      body:JSON.stringify({prompt, buscar_primeiro:true})});
    const d=await r.json(); loading.remove();
    if(!r.ok) throw new Error(d.erro||"erro");

    await pollJob(d.job_id, null, (jid, extras) => {
      const fonte=extras?.fonte||"ia";
      addVideoCard(jid, "Animação pronta! 🎞️", fonte==="google"?"Google GIF":"AnimateDiff");
      statusBar("✅ Animação pronta!"); _saveAI("[Animação gerada]");
    });
  } catch(e){loading.remove();addErrMsg(e.message);}
}

// ── GERAR ÁUDIO ───────────────────────────────────────────────
async function doGenerateAudio(texto) {
  const loading=addLoadingMsg("🔊 Sintetizando voz...");
  statusBar("🔊 Gerando áudio...","ocupado");
  try {
    const r=await fetch(state.baseUrl+"/gerar-audio",{method:"POST",
      headers:{"Content-Type":"application/json",...NGROK},
      body:JSON.stringify({texto})});
    const d=await r.json(); loading.remove();
    if(!r.ok) throw new Error(d.erro||"erro");

    await pollJob(d.job_id, null, (jid) => {
      const dlUrl=`${state.baseUrl}/download/${jid}`;
      addAudioCard(texto.slice(0,40)+(texto.length>40?"…":""), dlUrl);
      statusBar("✅ Áudio gerado!"); _saveAI("[Áudio gerado]");
    });
  } catch(e){loading.remove();addErrMsg(e.message);}
}

// ── POLLING ───────────────────────────────────────────────────
async function pollJob(jobId, _legacy, onDone, uiEl) {
  return new Promise(resolve=>{
    const iv=setInterval(async()=>{
      try {
        const r=await fetch(`${state.baseUrl}/status/${jobId}`,{headers:NGROK});
        const job=await r.json();

        // Atualiza UI de geração de imagem
        if(uiEl){
          const st=uiEl.querySelector("#igpStep");
          const fi=uiEl.querySelector("#igpFill");
          if(st) st.textContent=job.etapa||"Processando...";
          if(fi) fi.style.width=(job.progresso||0)+"%";
        }
        statusBar(`${job.etapa||"processando"} — ${job.progresso||0}%`,"ocupado");

        if(job.status==="concluido"){
          clearInterval(iv); await onDone(jobId, job.extras||{}); resolve();
        } else if(job.status==="erro"){
          clearInterval(iv);
          if(uiEl) uiEl.remove();
          addErrMsg(`❌ ${job.erro||"erro desconhecido"}`);
          statusBar(`❌ ${job.erro}`,"erro"); resolve();
        }
      } catch(e){
        clearInterval(iv); if(uiEl) uiEl.remove();
        addErrMsg(`Conexão perdida: ${e.message}`); resolve();
      }
    },3000);
  });
}

// ── RENDER HELPERS ────────────────────────────────────────────
function scrollChat(){ const w=document.getElementById("chatWindow"); requestAnimationFrame(()=>{w.scrollTop=w.scrollHeight;}); }

function addLoadingMsg(text="") {
  const win=document.getElementById("chatWindow");
  const w=document.createElement("div"); w.className="msg msg-ai msg-loading";
  w.innerHTML=`<div class="msg-bubble"><div class="loading-dots"><span></span><span></span><span></span></div>${text?`<span class="loading-msg-text">${text}</span>`:""}</div>`;
  win.appendChild(w); scrollChat(); return w;
}

function addAIMessage(text) {
  const win=document.getElementById("chatWindow");
  const w=document.createElement("div"); w.className="msg msg-ai msg-group";
  // Suporte básico a markdown bold
  const formatted = text.replace(/\*\*(.+?)\*\*/g,"<strong>$1</strong>").replace(/\n/g,"<br>");
  w.innerHTML=`<div class="msg-bubble">${formatted}</div>`;
  win.appendChild(w); scrollChat(); return w;
}

function addErrMsg(text) {
  const win=document.getElementById("chatWindow");
  const w=document.createElement("div"); w.className="msg msg-ai msg-error";
  w.innerHTML=`<div class="msg-bubble">⚠️ ${escHtml(text)}</div>`;
  win.appendChild(w); scrollChat();
}

function addImageMessage(src, caption) {
  const win=document.getElementById("chatWindow");
  const w=document.createElement("div"); w.className="msg-image-wrap";
  const img=document.createElement("img"); img.src=src; img.alt="Imagem SSS";
  img.style.cursor="pointer"; img.onclick=()=>window.open(src,"_blank");
  img.onerror=()=>{img.src="";img.style.display="none";};
  const cap=document.createElement("div"); cap.className="msg-image-caption"; cap.textContent=caption;
  w.appendChild(img); w.appendChild(cap); win.appendChild(w); scrollChat();
}

function addVideoCard(jobId, title, subtitle) {
  const win=document.getElementById("chatWindow");
  const dlUrl=`${state.baseUrl}/download/${jobId}`;
  const c=document.createElement("div"); c.className="msg-video-card";
  c.innerHTML=`<div class="mvc-header"><span class="mvc-icon">🎬</span>
    <div class="mvc-info"><strong>${escHtml(title)}</strong><span>${escHtml(subtitle)}</span></div></div>
    <div class="mvc-actions">
      <button class="mvc-btn mvc-btn-primary" onclick="openVideoModal('${dlUrl}')">▶ Assistir</button>
      <a class="mvc-btn mvc-btn-ghost" href="${dlUrl}" download>⬇ Baixar</a>
    </div>`;
  win.appendChild(c); scrollChat();
}

function addAudioCard(label, src) {
  const win=document.getElementById("chatWindow");
  const wid=`wave_${Date.now()}`;
  const c=document.createElement("div"); c.className="msg-audio-card";
  c.innerHTML=`<div class="mac-header"><span class="mac-icon">🔊</span>
    <div class="mac-info"><strong>Áudio gerado</strong><span>${escHtml(label)}</span></div></div>
    <div class="mac-player">
      <button class="mac-play" onclick="playAudio('${src}',this)">▶</button>
      <div class="mac-waveform"><div class="mac-wave-bars" id="${wid}">
        ${Array.from({length:18},(_,i)=>`<span style="height:${Math.random()*16+4}px;animation-delay:${i*.07}s"></span>`).join("")}
      </div></div>
    </div>
    ${src?`<a href="${src}" download style="font-size:12px;color:#888;display:block;margin-top:8px;text-align:right">⬇ Baixar WAV</a>`:""}`;
  win.appendChild(c); scrollChat();
}

function addCodeFileCard(filename, code, ext) {
  const win=document.getElementById("chatWindow");
  const id=`code_${Date.now()}`;
  window._codeStore=window._codeStore||{};
  window._codeStore[id]={code,filename};
  const preview=code.split("\n").slice(0,3).join("\n");
  const blob=URL.createObjectURL(new Blob([code],{type:"text/plain"}));
  const c=document.createElement("div"); c.className="msg-code-card";
  c.innerHTML=`<div class="mcc-header"><span class="mcc-icon">💻</span>
    <div class="mcc-info"><strong>${escHtml(filename)}</strong><span>${ext.toUpperCase()} · ${(code.length/1024).toFixed(1)} KB</span></div></div>
    <div class="mcc-preview">${escHtml(preview)}</div>
    <div class="mcc-actions">
      <button class="mcc-btn mcc-btn-view" onclick="openCodeModal('${id}')">👁 Ver</button>
      <a class="mcc-btn mcc-btn-dl" href="${blob}" download="${escHtml(filename)}">⬇ Baixar</a>
    </div>`;
  win.appendChild(c); scrollChat();
}

function _saveAI(content){ const ch=getChat(); if(ch){ch.messages.push({role:"ai",content});saveChats();} }

// ── VIDEO MODAL ───────────────────────────────────────────────
function openVideoModal(src){
  document.getElementById("videoModalPlayer").src=src;
  document.getElementById("videoDownloadBtn").href=src;
  document.getElementById("videoModal").classList.remove("hidden");
  document.getElementById("videoModalPlayer").play().catch(()=>{});
}
function closeVideoModal(){
  document.getElementById("videoModalPlayer").pause();
  document.getElementById("videoModalPlayer").src="";
  document.getElementById("videoModal").classList.add("hidden");
}

// ── CODE MODAL ────────────────────────────────────────────────
function openCodeModal(id){
  const e=window._codeStore?.[id]; if(!e) return;
  document.getElementById("codeModalTitle").textContent=e.filename;
  document.getElementById("codeModalContent").textContent=e.code;
  const blob=URL.createObjectURL(new Blob([e.code],{type:"text/plain"}));
  const dl=document.getElementById("codeDownloadBtn"); dl.href=blob; dl.download=e.filename;
  document.getElementById("codeModal").classList.remove("hidden");
}
function closeCodeModal(){ document.getElementById("codeModal").classList.add("hidden"); }
function copyCode(){
  navigator.clipboard.writeText(document.getElementById("codeModalContent").textContent).then(()=>{
    const b=document.querySelector(".btn-copy"); b.textContent="Copiado! ✓";
    setTimeout(()=>{b.textContent="Copiar"},1500);
  });
}

// ── AUDIO ─────────────────────────────────────────────────────
let _audioEl=null;
function playAudio(src,btn){
  if(!src) return;
  if(_audioEl){_audioEl.pause();_audioEl=null;btn.textContent="▶";return;}
  _audioEl=new Audio(src); _audioEl.play(); btn.textContent="⏸";
  _audioEl.onended=()=>{_audioEl=null;btn.textContent="▶";};
}

// ── APK DOWNLOAD ──────────────────────────────────────────────
// Verifica se o servidor expõe /download-apk antes de tentar abrir,
// evitando abas em branco/erros quando o APK ainda não existe.
async function downloadAPK() {
  if (!state.conectado || !state.baseUrl) {
    statusBar("⚠️ Conecte o Colab para baixar o APK", "erro");
    addErrMsg("⚠️ Conecte o Colab na barra lateral antes de baixar o app Android.");
    return;
  }
  const apkUrl = `${state.baseUrl}/download-apk`;
  try {
    const r = await fetch(apkUrl, { method:"HEAD", headers:NGROK });
    if (r.ok) { window.open(apkUrl, "_blank"); return; }
    throw new Error("não encontrado");
  } catch (e) {
    addErrMsg("⚠️ O app Android (.apk) ainda não foi publicado no servidor Colab. Quando o arquivo for adicionado em /content/SSS/app.apk, este botão funcionará automaticamente.");
    statusBar("⚠️ APK indisponível no momento", "erro");
  }
}

// ── UTILS ─────────────────────────────────────────────────────
function escHtml(s){
  return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
}

// ── EVENTOS GLOBAIS ───────────────────────────────────────────
document.addEventListener("click", e=>{
  if(e.target.id==="videoModal") closeVideoModal();
  if(e.target.id==="codeModal")  closeCodeModal();
  if(e.target.id==="authOverlay") closeAuth();
  if(e.target.id==="settingsModal") closeSettings();
});
document.addEventListener("keydown", e=>{
  if(e.key==="Escape"){closeVideoModal();closeCodeModal();closeAuth();closeSettings();}
});

// ── BOOT ──────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", ()=>{
  initParticles(); applyAppearance(); checkSession();
  if(state.baseUrl){ const el=document.getElementById("colabUrl"); if(el) el.value=state.baseUrl; }
});