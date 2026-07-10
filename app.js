// ============================================================
// SSS v3.2 · ZYGX Studios — app.js
// ============================================================
"use strict";

// ── SISTEMA DE TOKENS VIP ─────────────────────────────────────
const TOKEN_COSTS = {
  flash:  { chat:5, image:20, code:15, video:80, animation:60, audio:10, search:3, outro:15 },
  padrao: { chat:20, image:60, code:40, video:150, animation:120, audio:25, search:8, outro:35 },
  super:  { chat:100, image:200, code:150, video:300, animation:250, audio:60, search:30, outro:60 },
};
const VIP_CODES = ["7419283650184726","9201847365021847","6382910472859301","1029384756201938","4857263019284756"];
const TOKENS_PER_DAY = 1000;

function getTokenData() {
  const key = `sss_tokens_${state.user?.id||"anon"}`;
  const d = JSON.parse(localStorage.getItem(key)||"null");
  const today = new Date().toDateString();
  if (!d || d.date !== today) {
    const fresh = { date:today, remaining:TOKENS_PER_DAY, used:0, weekRamMB:0, totalUsedWeek:0 };
    localStorage.setItem(key, JSON.stringify(fresh)); return fresh;
  }
  return d;
}
function saveTokenData(d) {
  localStorage.setItem(`sss_tokens_${state.user?.id||"anon"}`, JSON.stringify(d));
}
function isVIP() {
  return state.user?.vip === true;
}
function spendTokens(model, action) {
  if (isVIP()) return true;
  const td = getTokenData();
  const cost = TOKEN_COSTS[model]?.[action] ?? TOKEN_COSTS.padrao.chat;
  if (td.remaining < cost) {
    statusBar(`❌ Tokens insuficientes (precisa ${cost}, tem ${td.remaining})`, "erro");
    addErrMsg(`⚠️ Você não tem tokens suficientes para esta ação (${cost} necessários, ${td.remaining} disponíveis). Aguarde o reset diário às meia-noite.`);
    return false;
  }
  td.remaining -= cost; td.used += cost; td.totalUsedWeek += cost;
  // Limita Super quando >500 usados
  if (td.used > 500 && model === "super") {
    statusBar("⚠️ Limite atingido: modo Super bloqueado acima de 500 tokens/dia", "erro");
    addErrMsg("⚠️ Você ultrapassou 500 tokens usados hoje. O modo **Super** está temporariamente bloqueado. Use Flash ou Padrão até o reset diário.");
    td.remaining += cost; saveTokenData(td); return false;
  }
  saveTokenData(td);
  updateTokenHUD();
  return true;
}
function updateTokenHUD() {
  if (isVIP()) {
    const el = document.getElementById("tokenHUD");
    if (el) el.innerHTML = `<span class="vip-badge">👑 VIP</span><span>Ilimitado</span>`;
    return;
  }
  const td = getTokenData();
  const el = document.getElementById("tokenHUD");
  if (!el) return;
  const pct = (td.remaining / TOKENS_PER_DAY) * 100;
  const color = pct > 50 ? "#5EE6C4" : pct > 20 ? "#F5C16C" : "#F55F6C";
  el.innerHTML = `
    <div class="thud-row">
      <span>🔋 Tokens</span>
      <span style="color:${color};font-weight:600">${td.remaining}/${TOKENS_PER_DAY}</span>
    </div>
    <div class="thud-bar"><div class="thud-fill" style="width:${pct}%;background:${color}"></div></div>
    <div class="thud-row" style="font-size:10px;color:#888">
      <span>Usado hoje: ${td.used}</span>
      <span>Semana: ${td.totalUsedWeek}</span>
    </div>`;
  // Bloqueia Super se >500 usados
  if (td.used > 500) {
    document.querySelector('[data-model="super"]')?.classList.add("model-locked");
  } else {
    document.querySelector('[data-model="super"]')?.classList.remove("model-locked");
  }
}

// Custo fixo (não depende do modelo escolhido) — usado por Plugins:
// criar um plugin custa um valor fixo de tokens independente do modelo,
// e executar a lógica de backend de um plugin instalado custa um valor
// pequeno fixo, pra evitar que vire um canal de uso ilimitado.
const PLUGIN_CREATE_COST = 300;
const PLUGIN_RUN_COST = 15;
function spendTokensFixed(cost, label) {
  if (isVIP()) return true;
  const td = getTokenData();
  if (td.remaining < cost) {
    statusBar(`❌ Tokens insuficientes (precisa ${cost}, tem ${td.remaining})`, "erro");
    addErrMsg(`⚠️ Você não tem tokens suficientes para ${label} (${cost} necessários, ${td.remaining} disponíveis). Aguarde o reset diário às meia-noite.`);
    return false;
  }
  td.remaining -= cost; td.used += cost; td.totalUsedWeek += cost;
  saveTokenData(td);
  updateTokenHUD();
  return true;
}

const state = {
  baseUrl: localStorage.getItem("sss_colab_url") || "",
  conectado: false,
  user: null,
  chats: JSON.parse(localStorage.getItem("sss_chats") || "[]"),
  currentChatId: null,
  currentAction: "chat",
  currentModel: "padrao",
  pendingFile: null,
  longText: null,
  videoMode: "pronto",
  modelsStatus: { text:"idle", image:"idle", video:"idle", audio:"idle" },
  settings: JSON.parse(localStorage.getItem("sss_settings") || "null") || {
    aiName:"SSS", aiPersona:"", aiModeloPadrao:"padrao",
    accentColor:"#5EE6C4", densidade:"normal", tema:"dark",
  },
};

const NGROK = { "ngrok-skip-browser-warning": "true" };

// ── PARTICLES (aprimorado) ────────────────────────────────────
function initParticles() {
  const cv = document.getElementById("particleCanvas"); if (!cv) return;
  const ctx = cv.getContext("2d");
  let W = cv.width = window.innerWidth, H = cv.height = window.innerHeight;
  window.addEventListener("resize", () => { W=cv.width=window.innerWidth; H=cv.height=window.innerHeight; });
  const pts = Array.from({length:120}, () => ({
    x:Math.random()*W, y:Math.random()*H,
    vx:(Math.random()-.5)*.5, vy:(Math.random()-.5)*.5,
    r:Math.random()*2+.3, a:Math.random()*.6+.1,
    hue: Math.random() > .7 ? 220 : 165, // mix azul e ciano
  }));
  // Orbs flutuantes decorativos
  const orbs = Array.from({length:5}, () => ({
    x:Math.random()*W, y:Math.random()*H,
    vx:(Math.random()-.5)*.2, vy:(Math.random()-.5)*.2,
    r:Math.random()*80+40, a:Math.random()*.03+.01,
  }));
  (function frame(){
    ctx.clearRect(0,0,W,H);
    // Orbs
    for(const o of orbs){
      o.x+=o.vx; o.y+=o.vy;
      if(o.x<-100)o.x=W+100; if(o.x>W+100)o.x=-100;
      if(o.y<-100)o.y=H+100; if(o.y>H+100)o.y=-100;
      const g=ctx.createRadialGradient(o.x,o.y,0,o.x,o.y,o.r);
      g.addColorStop(0,`rgba(94,230,196,${o.a})`);
      g.addColorStop(1,"transparent");
      ctx.beginPath(); ctx.arc(o.x,o.y,o.r,0,Math.PI*2);
      ctx.fillStyle=g; ctx.fill();
    }
    // Pontos
    for(const p of pts){
      p.x+=p.vx; p.y+=p.vy;
      if(p.x<0)p.x=W; if(p.x>W)p.x=0; if(p.y<0)p.y=H; if(p.y>H)p.y=0;
      ctx.beginPath(); ctx.arc(p.x,p.y,p.r,0,Math.PI*2);
      ctx.fillStyle=`hsla(${p.hue},80%,70%,${p.a})`; ctx.fill();
    }
    // Linhas
    for(let i=0;i<pts.length;i++) for(let j=i+1;j<pts.length;j++){
      const dx=pts[i].x-pts[j].x, dy=pts[i].y-pts[j].y, d=Math.sqrt(dx*dx+dy*dy);
      if(d<110){ctx.beginPath();ctx.moveTo(pts[i].x,pts[i].y);ctx.lineTo(pts[j].x,pts[j].y);
        ctx.strokeStyle=`rgba(94,230,196,${.07*(1-d/110)})`;ctx.lineWidth=.4;ctx.stroke();}
    }
    requestAnimationFrame(frame);
  })();
}

// ── AUTH ───────────────────────────────────────────────────────
function showAuth(mode) {
  document.getElementById("authOverlay").classList.remove("hidden");
  document.getElementById("authLogin").classList.toggle("active", mode==="login");
  document.getElementById("authRegister").classList.toggle("active", mode==="register");
  document.getElementById("loginError").textContent="";
  document.getElementById("regError").textContent="";
}
function closeAuth(){ document.getElementById("authOverlay").classList.add("hidden"); }
function _loadBtn(btn,on){
  btn.querySelector(".btn-text").classList.toggle("hidden",on);
  btn.querySelector(".btn-loader").classList.toggle("hidden",!on);
  btn.disabled=on;
}
function doLogin(){
  const email=document.getElementById("loginEmail").value.trim();
  const pass=document.getElementById("loginPassword").value;
  const errEl=document.getElementById("loginError");
  const btn=document.querySelector("#authLogin .btn-submit");
  if(!email||!pass){errEl.textContent="Preencha todos os campos.";return;}
  const users=JSON.parse(localStorage.getItem("sss_users")||"[]");
  const user=users.find(u=>u.email===email&&u.pass===btoa(pass));
  if(!user){errEl.textContent="E-mail ou senha incorretos.";return;}
  _loadBtn(btn,true); setTimeout(()=>{_loadBtn(btn,false);_loginUser(user);},700);
}
function doRegister(){
  const name=document.getElementById("regName").value.trim();
  const email=document.getElementById("regEmail").value.trim();
  const pass=document.getElementById("regPassword").value;
  const errEl=document.getElementById("regError");
  const btn=document.querySelector("#authRegister .btn-submit");
  if(!name||!email||!pass){errEl.textContent="Preencha tudo.";return;}
  if(pass.length<6){errEl.textContent="Senha: mínimo 6 caracteres.";return;}
  const users=JSON.parse(localStorage.getItem("sss_users")||"[]");
  if(users.find(u=>u.email===email)){errEl.textContent="E-mail já cadastrado.";return;}
  const user={id:Date.now(),name,email,pass:btoa(pass),vip:false};
  users.push(user); localStorage.setItem("sss_users",JSON.stringify(users));
  _loadBtn(btn,true); setTimeout(()=>{_loadBtn(btn,false);_loginUser(user);},900);
}
function _loginUser(user){ state.user=user; localStorage.setItem("sss_session",JSON.stringify(user)); closeAuth(); enterApp(); }
function logout(){ if(!confirm("Sair?"))return; localStorage.removeItem("sss_session"); state.user=null; location.reload(); }
function checkSession(){ const s=localStorage.getItem("sss_session"); if(s){state.user=JSON.parse(s);enterApp();} }

// ── ENTRAR NO APP ──────────────────────────────────────────────
function enterApp(){
  document.getElementById("landing").classList.remove("active");
  document.getElementById("appPage").classList.add("active");
  const name=state.user?.name||"Usuário";
  document.getElementById("userName").textContent=name;
  document.getElementById("userAvatar").textContent=name.charAt(0).toUpperCase();
  if(isVIP()) document.getElementById("userAvatar").classList.add("vip-avatar");
  applyAppearance();
  state.currentModel=state.settings.aiModeloPadrao||"padrao";
  const labelsMap={padrao:"Padrão",flash:"Flash ⚡",super:"Super 🚀"};
  const lbl=document.getElementById("currentModelLabel"); if(lbl) lbl.textContent=labelsMap[state.currentModel]||"Padrão";
  if(state.baseUrl){document.getElementById("colabUrl").value=state.baseUrl; conectar();}
  renderRecentChats(); newChat();
  setTimeout(preloadModels,2500);
  updateTokenHUD();
  startAmbientAnimations();
}

// ── ANIMAÇÕES AMBIENTE ─────────────────────────────────────────
function startAmbientAnimations() {
  // Floating shapes no chat area
  const chat = document.querySelector(".chat-area");
  if (!chat || document.querySelector(".ambient-orb")) return;
  for(let i=0;i<4;i++){
    const orb=document.createElement("div"); orb.className="ambient-orb";
    orb.style.cssText=`left:${Math.random()*100}%;top:${Math.random()*100}%;
      width:${120+Math.random()*200}px;height:${120+Math.random()*200}px;
      animation-delay:${Math.random()*8}s;animation-duration:${12+Math.random()*10}s;`;
    chat.appendChild(orb);
  }
}

// ── ÁUDIO: gravar ou enviar arquivo pra IA transcrever e responder RÁPIDO ──
// Diferente do "gerar áudio" (TTS), isso é o caminho inverso: a pessoa manda
// a própria voz, a IA transcreve (Whisper) e responde rápido (poucos tokens,
// sem pesquisa pesada) — pensado pra ser tipo um assistente de voz ágil.
let _micRecorder=null,_micChunks=[],_micStream=null,_micStartTime=0,_micTimerInterval=null,_micCanceled=false;

async function toggleMicRecording(){
  if(_micRecorder && _micRecorder.state==="recording"){ stopMicRecording(); return; }
  if(!exigirConexao())return;
  if(!navigator.mediaDevices?.getUserMedia){ addErrMsg("Seu navegador não suporta gravação de áudio."); return; }
  try{ _micStream=await navigator.mediaDevices.getUserMedia({audio:true}); }
  catch(e){ addErrMsg("Não consegui acessar o microfone: "+e.message); return; }
  _micChunks=[]; _micCanceled=false;
  _micRecorder=new MediaRecorder(_micStream);
  _micRecorder.ondataavailable=e=>{ if(e.data.size>0) _micChunks.push(e.data); };
  _micRecorder.onstop=()=>{
    _micStream.getTracks().forEach(t=>t.stop());
    clearInterval(_micTimerInterval);
    document.getElementById("micRecordingBar").classList.add("hidden");
    document.getElementById("btnMic").classList.remove("mic-active");
    if(_micCanceled){ _micCanceled=false; return; }
    const blob=new Blob(_micChunks,{type:"audio/webm"});
    if(blob.size<600){ addErrMsg("Áudio muito curto ou vazio. Tente de novo."); return; }
    enviarAudioParaIA(blob,"gravacao.webm");
  };
  _micRecorder.start();
  _micStartTime=Date.now();
  document.getElementById("btnMic").classList.add("mic-active");
  document.getElementById("micRecordingBar").classList.remove("hidden");
  _micTimerInterval=setInterval(()=>{
    const s=Math.floor((Date.now()-_micStartTime)/1000);
    const el=document.getElementById("micRecordingTime");
    if(el) el.textContent=`${Math.floor(s/60)}:${String(s%60).padStart(2,"0")}`;
  },500);
}
function stopMicRecording(){ if(_micRecorder&&_micRecorder.state==="recording"){ _micCanceled=false; _micRecorder.stop(); } }
function cancelMicRecording(){ if(_micRecorder&&_micRecorder.state==="recording"){ _micCanceled=true; _micRecorder.stop(); } }

function handleAudioFileSelect(input){
  const f=input.files[0]; if(!f) return;
  if(!exigirConexao()){ input.value=""; return; }
  enviarAudioParaIA(f,f.name);
  input.value="";
}

async function enviarAudioParaIA(fileOrBlob, nomeArquivo){
  if(!exigirConexao())return;
  if(!spendTokens(state.currentModel,"audio")) return;
  const win=document.getElementById("chatWindow");
  const welcome=win.querySelector(".chat-welcome"); if(welcome)welcome.remove();
  addUserMessage(`[🎙️ Áudio enviado: ${nomeArquivo}]`);
  const loading=addLoadingMsg("🎙️ Ouvindo e transcrevendo (resposta rápida)...");
  statusBar("🎙️ Analisando áudio...","ocupado");
  try{
    const fd=new FormData();
    fd.append("audio",fileOrBlob,nomeArquivo);
    fd.append("modelo",state.currentModel);
    fd.append("ai_nome",state.settings.aiName||"");
    fd.append("ai_persona",state.settings.aiPersona||"");
    const r=await fetch(state.baseUrl+"/analisar-audio",{method:"POST",headers:NGROK,body:fd});
    const d=await r.json(); loading.remove(); if(!r.ok) throw new Error(d.erro||"erro");
    await pollJob(d.job_id,null,(jid,extras)=>{
      const transcricao=extras?.transcricao, resposta=extras?.resposta;
      if(transcricao) addAIMessage(`🎙️ *Entendi:* "${transcricao}"`);
      addAIMessage(resposta||"Não consegui gerar uma resposta.");
      _saveAI(resposta||"");
      statusBar("✅ Áudio respondido!");
    });
  }catch(e){ loading.remove(); addErrMsg(`Erro no áudio: ${e.message}`); }
}

// ── TEMA CLARO/ESCURO ──────────────────────────────────────────
// Truque prático e robusto pro app inteiro (que usa mais de 250 cores
// fixas espalhadas pelo CSS, além das variáveis) virar claro sem precisar
// reescrever cada regra: inverte cores no <html> inteiro via filter, e
// "desinverte" de volta só as mídias (imagens, vídeos, iframes, canvas)
// pra fotos/imagens geradas continuarem com as cores certas.
function toggleTheme(){
  state.settings=state.settings||{};
  const atual=state.settings.tema||"dark";
  state.settings.tema=atual==="light"?"dark":"light";
  localStorage.setItem("sss_settings",JSON.stringify(state.settings));
  applyAppearance();
}
// ── CONFIGURAÇÕES / APARÊNCIA ──────────────────────────────────
function applyAppearance(){
  const s=state.settings||{};
  document.documentElement.style.setProperty("--accent",s.accentColor||"#5EE6C4");
  document.body.classList.toggle("densidade-compacta",s.densidade==="compacta");
  const tema=s.tema||"dark";
  document.documentElement.setAttribute("data-theme",tema);
  const btn=document.getElementById("themeToggleBtn");
  if(btn) btn.classList.toggle("is-light",tema==="light");
  const lbl=document.getElementById("themeToggleLabel");
  if(lbl) lbl.textContent=tema==="light"?"Claro":"Escuro";
}
function openSettings(){
  const s=state.settings;
  document.getElementById("setName").value=state.user?.name||"";
  document.getElementById("setEmail").value=state.user?.email||"";
  document.getElementById("setAiName").value=s.aiName||"SSS";
  document.getElementById("setAiPersona").value=s.aiPersona||"";
  document.getElementById("setAiModeloPadrao").value=s.aiModeloPadrao||"padrao";
  document.getElementById("setAccentColor").value=s.accentColor||"#5EE6C4";
  document.getElementById("setVozVelocidade").value=s.vozVelocidade||1.0;
  document.getElementById("setVozVelocidadeVal").textContent=(s.vozVelocidade||1.0)+"x";
  document.getElementById("setVozTom").value=s.vozTom||0;
  document.getElementById("setVozTomVal").textContent=s.vozTom||0;
  document.getElementById("setDensidade").value=s.densidade||"normal";
  // VIP
  document.getElementById("vipStatus").innerHTML = isVIP()
    ? `<span class="vip-active">👑 VIP Ativo — Acesso ilimitado</span>`
    : `<span class="vip-inactive">🔒 Sem VIP</span>`;
  updateVipStats();
  refreshApiKeyUI();
  document.getElementById("settingsModal").classList.remove("hidden");
}
function closeSettings(){ document.getElementById("settingsModal").classList.add("hidden"); }
function switchSettingsTab(tab){
  document.querySelectorAll(".st-tab").forEach(b=>b.classList.toggle("active",b.dataset.tab===tab));
  document.querySelectorAll(".st-panel").forEach(p=>p.classList.remove("active"));
  const ids={perfil:"stPerfil",ia:"stIa",aparencia:"stAparencia",vip:"stVip",api:"stApi"};
  if(ids[tab]) document.getElementById(ids[tab]).classList.add("active");
  if(tab==="api") refreshApiKeyUI();
}
function resetAppearance(){
  document.getElementById("setAccentColor").value="#5EE6C4";
  document.getElementById("setDensidade").value="normal";
}
function saveSettings(){
  const newName=document.getElementById("setName").value.trim();
  if(newName&&state.user){
    state.user.name=newName;
    localStorage.setItem("sss_session",JSON.stringify(state.user));
    const users=JSON.parse(localStorage.getItem("sss_users")||"[]");
    const u=users.find(u=>u.id===state.user.id);
    if(u){u.name=newName;localStorage.setItem("sss_users",JSON.stringify(users));}
    document.getElementById("userName").textContent=newName;
    document.getElementById("userAvatar").textContent=newName.charAt(0).toUpperCase();
  }
  state.settings={
    aiName:document.getElementById("setAiName").value.trim()||"SSS",
    aiPersona:document.getElementById("setAiPersona").value.trim(),
    aiModeloPadrao:document.getElementById("setAiModeloPadrao").value,
    accentColor:document.getElementById("setAccentColor").value,
    densidade:document.getElementById("setDensidade").value,
    tema:state.settings?.tema||"dark",
    vozVelocidade:parseFloat(document.getElementById("setVozVelocidade").value)||1.0,
    vozTom:parseFloat(document.getElementById("setVozTom").value)||0,
  };
  localStorage.setItem("sss_settings",JSON.stringify(state.settings));
  // Aplica modelo padrão imediatamente
  state.currentModel=state.settings.aiModeloPadrao;
  const labelsMap={padrao:"Padrão",flash:"Flash ⚡",super:"Super 🚀"};
  const lbl=document.getElementById("currentModelLabel");
  if(lbl) lbl.textContent=labelsMap[state.currentModel]||"Padrão";
  document.querySelectorAll(".mp-item").forEach(b=>b.classList.toggle("active",b.dataset.tab===state.currentModel));
  document.querySelector(`[data-model="${state.currentModel}"]`)?.classList.add("active");
  applyAppearance(); closeSettings(); statusBar("✅ Configurações salvas");
}

// ── VIP ────────────────────────────────────────────────────────
function activateVIP(){
  const code=document.getElementById("vipCodeInput").value.trim();
  const msg=document.getElementById("vipMsg");
  if(!VIP_CODES.includes(code)){
    msg.textContent="❌ Código inválido."; msg.className="vip-msg vip-msg-err"; return;
  }
  if(!state.user){ msg.textContent="❌ Faça login primeiro."; return; }
  state.user.vip=true;
  localStorage.setItem("sss_session",JSON.stringify(state.user));
  const users=JSON.parse(localStorage.getItem("sss_users")||"[]");
  const u=users.find(u=>u.id===state.user.id);
  if(u){u.vip=true;localStorage.setItem("sss_users",JSON.stringify(users));}
  msg.textContent="✅ VIP ativado! Acesso ilimitado desbloqueado 👑";
  msg.className="vip-msg vip-msg-ok";
  document.getElementById("vipStatus").innerHTML=`<span class="vip-active">👑 VIP Ativo — Acesso ilimitado</span>`;
  document.getElementById("userAvatar").classList.add("vip-avatar");
  updateTokenHUD(); updateVipStats();
}
function updateVipStats(){
  const td=getTokenData();
  const ramEl=document.getElementById("vipRamUsed");
  const tokenWeekEl=document.getElementById("vipTokenWeek");
  const tokenDayEl=document.getElementById("vipTokenDay");
  if(ramEl) ramEl.textContent=`${(td.weekRamMB||0).toFixed(0)} MB`;
  if(tokenWeekEl) tokenWeekEl.textContent=td.totalUsedWeek||0;
  if(tokenDayEl) tokenDayEl.textContent=`${td.used||0}/${TOKENS_PER_DAY}`;
}

// ── API KEY PESSOAL (gera no backend, custa 500 tokens uma única vez) ──
const API_KEY_COST = 500;
function _apiKeyOwnerId(){ return state.user?.id || "anon"; }
function _apiKeyLocalRecord(){
  // Guarda localmente o registro "já gastei os 500 tokens" por usuário,
  // pra não cobrar de novo. A validade real da chave é sempre conferida
  // no backend (que é a fonte da verdade — vive no Drive).
  const key=`sss_apikey_paid_${_apiKeyOwnerId()}`;
  return JSON.parse(localStorage.getItem(key)||"null");
}
function _apiKeySetLocalRecord(d){
  localStorage.setItem(`sss_apikey_paid_${_apiKeyOwnerId()}`, JSON.stringify(d));
}

function _apiKeyMsg(txt,ok=true){
  const el=document.getElementById("apiKeyMsg"); if(!el)return;
  el.textContent=txt; el.className=`vip-msg ${ok?"vip-msg-ok":"vip-msg-err"}`;
}

async function refreshApiKeyUI(){
  const exampleEl=document.getElementById("apiHowtoExample");
  if(exampleEl) exampleEl.textContent=_apiExampleText("sss-SUACHAVEAQUI");
  if(!state.conectado||!state.baseUrl){
    document.getElementById("apiKeyEmpty")?.classList.remove("hidden");
    document.getElementById("apiKeyBox")?.classList.add("hidden");
    return;
  }
  try{
    const r=await fetch(`${state.baseUrl}/apikey/status?owner_id=${encodeURIComponent(_apiKeyOwnerId())}`,{headers:NGROK});
    const d=await r.json();
    if(d.tem_key){
      document.getElementById("apiKeyEmpty")?.classList.add("hidden");
      document.getElementById("apiKeyBox")?.classList.remove("hidden");
      document.getElementById("apiKeyValue").value=d.api_key_mascarada;
      document.getElementById("apiKeyValue").dataset.masked="1";
      document.getElementById("apiKeyCriada").textContent=d.criada_em?new Date(d.criada_em).toLocaleString("pt-BR"):"—";
      document.getElementById("apiKeyReqs").textContent=d.requests??0;
      document.getElementById("apiKeyUltima").textContent=d.ultima_chamada?new Date(d.ultima_chamada).toLocaleString("pt-BR"):"Nunca usada";
    } else {
      document.getElementById("apiKeyEmpty")?.classList.remove("hidden");
      document.getElementById("apiKeyBox")?.classList.add("hidden");
    }
  }catch(e){
    _apiKeyMsg("⚠️ Conecte-se ao Colab para gerenciar sua API key.",false);
  }
}

async function gerarApiKey(){
  if(!state.conectado||!state.baseUrl){
    _apiKeyMsg("⚠️ Conecte o Colab primeiro (tela inicial).",false); return;
  }
  const jaPagou=_apiKeyLocalRecord();
  if(!jaPagou){
    const ok = isVIP() ? true : spendTokensCustom(API_KEY_COST);
    if(!ok){
      _apiKeyMsg(`❌ Tokens insuficientes (precisa ${API_KEY_COST}).`,false); return;
    }
  }
  try{
    const r=await fetch(`${state.baseUrl}/apikey/gerar`,{method:"POST",
      headers:{"Content-Type":"application/json",...NGROK},
      body:JSON.stringify({owner_id:_apiKeyOwnerId()})});
    const d=await r.json();
    if(!d.api_key) throw new Error(d.erro||"Falha ao gerar");
    _apiKeySetLocalRecord({pago:true,em:new Date().toISOString()});
    document.getElementById("apiKeyEmpty")?.classList.add("hidden");
    document.getElementById("apiKeyBox")?.classList.remove("hidden");
    document.getElementById("apiKeyValue").value=d.api_key;
    document.getElementById("apiKeyValue").dataset.masked="0";
    document.getElementById("apiKeyValue").dataset.full=d.api_key;
    document.getElementById("apiKeyToggleBtn").textContent="🙈 Ocultar";
    document.getElementById("apiKeyCriada").textContent=new Date(d.criada_em).toLocaleString("pt-BR");
    document.getElementById("apiKeyReqs").textContent="0";
    document.getElementById("apiKeyUltima").textContent="Nunca usada";
    _apiKeyMsg(d.nova?"✅ API key gerada! Guarde-a com segurança — ela não será mostrada completa novamente após você sair desta tela.":"ℹ️ Você já tinha uma chave ativa; aqui está ela.",true);
    statusBar("✅ API key pronta para uso");
  }catch(e){
    _apiKeyMsg("❌ Erro ao gerar chave: "+e.message,false);
  }
}

function spendTokensCustom(cost){
  if(isVIP()) return true;
  const td=getTokenData();
  if(td.remaining<cost) return false;
  td.remaining-=cost; td.used+=cost; td.totalUsedWeek+=cost;
  saveTokenData(td); updateTokenHUD(); return true;
}

function toggleApiKeyVisibility(){
  const el=document.getElementById("apiKeyValue");
  const btn=document.getElementById("apiKeyToggleBtn");
  if(!el.dataset.full){
    _apiKeyMsg("ℹ️ Por segurança, a chave completa só aparece no momento em que é gerada. Revogue e gere uma nova se precisar vê-la de novo.",false);
    return;
  }
  const mostrando = el.value===el.dataset.full;
  if(mostrando){
    refreshApiKeyUI(); btn.textContent="👁 Mostrar";
  }else{
    el.value=el.dataset.full; btn.textContent="🙈 Ocultar";
  }
}

function copiarApiKey(){
  const el=document.getElementById("apiKeyValue");
  const val=el.dataset.full||el.value;
  navigator.clipboard?.writeText(val).then(()=>{
    statusBar("📋 API key copiada!"); _apiKeyMsg("📋 Copiada para a área de transferência.",true);
  }).catch(()=>{ _apiKeyMsg("⚠️ Não foi possível copiar automaticamente. Selecione e copie manualmente.",false); });
}

async function revogarApiKey(){
  const el=document.getElementById("apiKeyValue");
  const val=el.dataset.full;
  if(!val){ _apiKeyMsg("⚠️ Gere a chave novamente nesta sessão para poder revogá-la, ou revogue direto pelo backend.",false); return; }
  if(!confirm("Revogar esta API key? Qualquer código que a use deixará de funcionar. Você precisará gerar outra (sem custo extra de tokens).")) return;
  try{
    const r=await fetch(`${state.baseUrl}/apikey/revogar`,{method:"POST",
      headers:{"Content-Type":"application/json",...NGROK},body:JSON.stringify({api_key:val})});
    const d=await r.json();
    if(d.revogada){
      _apiKeyMsg("🗑 Chave revogada. Gere uma nova quando quiser.",true);
      document.getElementById("apiKeyBox")?.classList.add("hidden");
      document.getElementById("apiKeyEmpty")?.classList.remove("hidden");
    } else throw new Error("backend não confirmou revogação");
  }catch(e){ _apiKeyMsg("❌ Erro ao revogar: "+e.message,false); }
}

function _apiExampleText(key){
  return `# Texto (chat)
curl -X POST ${state.baseUrl||"https://SEU-NGROK.ngrok-free.app"}/v1/chat \\
  -H "Authorization: Bearer ${key}" \\
  -H "Content-Type: application/json" \\
  -d '{"texto":"Olá!","modo":"padrao"}'

# Imagem (assíncrono — retorna job_id)
curl -X POST ${state.baseUrl||"https://SEU-NGROK.ngrok-free.app"}/v1/imagem \\
  -H "Authorization: Bearer ${key}" \\
  -H "Content-Type: application/json" \\
  -d '{"prompt":"um gato astronauta","modelo":"padrao"}'

# Consultar status do job
curl ${state.baseUrl||"https://SEU-NGROK.ngrok-free.app"}/v1/status/JOB_ID \\
  -H "Authorization: Bearer ${key}"

# Baixar resultado
curl -OJ ${state.baseUrl||"https://SEU-NGROK.ngrok-free.app"}/v1/download/JOB_ID \\
  -H "Authorization: Bearer ${key}"`;
}

// ── PRELOAD ────────────────────────────────────────────────────
async function preloadModels(){
  if(!state.conectado)return;
  const order=[{key:"text",label:"texto",ep:"/preload/text"},{key:"image",label:"imagem",ep:"/preload/image"},
               {key:"audio",label:"áudio",ep:"/preload/audio"},{key:"video",label:"vídeo",ep:"/preload/video"}];
  const el=document.getElementById("preloadStatus");
  for(const m of order){
    state.modelsStatus[m.key]="loading"; if(el) el.textContent=`⚙ ${m.label}...`;
    try{const r=await fetch(state.baseUrl+m.ep,{method:"POST",headers:{"Content-Type":"application/json",...NGROK},body:"{}"});
      if(r.ok) state.modelsStatus[m.key]="ready";}catch(_){state.modelsStatus[m.key]="idle";}
    await new Promise(r=>setTimeout(r,400));
  }
  if(el){el.textContent="✓ modelos prontos";setTimeout(()=>{el.textContent=""},3000);}
}

// ── CONEXÃO ────────────────────────────────────────────────────
function setDot(tipo,txt){
  const d=document.getElementById("statusDot"),t=document.getElementById("statusText");
  d.classList.remove("ok","bad","pending"); if(tipo) d.classList.add(tipo); t.textContent=txt;
}
function statusBar(txt,tipo="normal"){
  const b=document.getElementById("statusbar"),t=document.getElementById("statusbarText");
  if(!b||!t)return; t.textContent=txt;
  b.classList.remove("is-error","is-busy");
  if(tipo==="erro") b.classList.add("is-error");
  if(tipo==="ocupado") b.classList.add("is-busy");
}
async function conectar(){
  let url=document.getElementById("colabUrl").value.trim(); if(!url){setDot("bad","informe URL");return;}
  url=url.replace(/\/+$/,""); setDot("pending","conectando..."); statusBar("conectando...","ocupado");
  try{
    const r=await fetch(url+"/",{method:"GET",headers:NGROK}); if(!r.ok) throw new Error(`status ${r.status}`);
    const ct=r.headers.get("content-type")||"";
    if(!ct.includes("application/json")) throw new Error("resposta não é JSON (ngrok warning?)");
    const d=await r.json();
    state.baseUrl=url; state.conectado=true; localStorage.setItem("sss_colab_url",url);
    setDot("ok","conectado"); statusBar(`✅ ${d.sistema||"SSS"} online`); setTimeout(preloadModels,1000);
  }catch(e){state.conectado=false;setDot("bad","falha");statusBar(`❌ ${e.message}`,"erro");}
}
function exigirConexao(){ if(!state.conectado){statusBar("⚠️ Conecte o Colab primeiro","erro");return false;}return true; }

// ── CHATS ──────────────────────────────────────────────────────
function renderRecentChats(){
  const c=document.getElementById("recentChats"); c.innerHTML="";
  if(!state.chats.length){c.innerHTML='<div style="font-size:12px;color:#888;padding:8px 10px">Nenhuma conversa</div>';return;}
  for(const ch of [...state.chats].reverse().slice(0,20)){
    const row=document.createElement("div"); row.className="recent-chat-item-row";
    const btn=document.createElement("button");
    btn.className="recent-chat-item"+(ch.id===state.currentChatId?" active":"");
    btn.innerHTML=`<span class="rci-icon">${_actionIcon(ch.action||"chat")}</span><span class="rci-text">${escHtml(ch.title||"Nova conversa")}</span>`;
    btn.onclick=()=>loadChat(ch.id);
    const del=document.createElement("button"); del.className="rci-delete"; del.title="Excluir"; del.innerHTML="🗑";
    del.onclick=(e)=>{e.stopPropagation();deleteChat(ch.id);};
    row.appendChild(btn); row.appendChild(del); c.appendChild(row);
  }
}
function deleteChat(id){ if(!confirm("Excluir conversa?"))return; state.chats=state.chats.filter(c=>c.id!==id);saveChats();if(state.currentChatId===id){state.currentChatId=null;newChat();}else renderRecentChats(); }
function _actionIcon(a){ return {chat:"◆",image:"🎨",animation:"◐",video:"🎬",audio:"🔊",code:"💻",search:"🔍"}[a]||"◆"; }
function newChat(){ const id=Date.now().toString(); state.chats.push({id,title:"Nova conversa",action:"chat",messages:[],createdAt:Date.now()}); state.currentChatId=id;saveChats();renderRecentChats();clearChatWindow();clearAction(); }
function loadChat(id){ const ch=state.chats.find(c=>c.id===id);if(!ch)return;state.currentChatId=id;clearChatWindow();for(const m of ch.messages){if(m.role==="user")addUserMessage(m.content,null);else addAIMessage(m.content);}renderRecentChats(); }
function clearChatWindow(){
  document.getElementById("chatWindow").innerHTML=`
    <div class="chat-welcome">
      <div class="welcome-logo-wrap"><div class="welcome-logo">SSS</div><div class="welcome-ring"></div><div class="welcome-ring r2"></div></div>
      <h2>Como posso ajudar hoje? ✨</h2>
      <p>Use o <strong>+</strong> para escolher o que criar, ou simplesmente escreva.</p>
      <div class="quick-actions">
        <button class="qa-btn" onclick="setAction('image')">🎨 Gerar imagem</button>
        <button class="qa-btn" onclick="openVideoSubMenu()">🎬 Gerar vídeo</button>
        <button class="qa-btn" onclick="openAudioModal()">🔊 Gerar áudio</button>
        <button class="qa-btn" onclick="setAction('code')">💻 Gerar código</button>
        <button class="qa-btn" onclick="setAction('search')">🔍 Pesquisar</button>
      </div>
    </div>`;
}
function saveChats(){ localStorage.setItem("sss_chats",JSON.stringify(state.chats.slice(-30))); }
function getChat(){ return state.chats.find(c=>c.id===state.currentChatId); }

// ── ACTION PICKER ──────────────────────────────────────────────
function toggleActionPicker(){
  const p=document.getElementById("actionPicker"),b=document.getElementById("btnPlus");
  const open=!p.classList.contains("hidden"); p.classList.toggle("hidden",open); b.classList.toggle("active",!open);
  if(!open) document.addEventListener("click",_closePickerOutside,{once:true});
}
function _closePickerOutside(e){ const w=document.querySelector(".action-picker-wrap"); if(w&&!w.contains(e.target)){document.getElementById("actionPicker").classList.add("hidden");document.getElementById("btnPlus").classList.remove("active");} }
function setAction(action){
  state.currentAction=action;
  const labels={chat:"◆ Chat",image:"🎨 Imagem",animation:"◐ Animação",video:"🎬 Vídeo",audio:"🔊 Áudio",code:"💻 Código",search:"🔍 Pesquisar"};
  const ph={chat:"Escreva sua mensagem...",image:"Descreva a imagem...",animation:"Descreva a animação anime...",video:"Descreva o vídeo...",audio:"Texto para voz...",code:"Descreva o código...",search:"O que pesquisar?"};
  const badge=document.getElementById("actionBadge"); badge.style.display="flex";
  document.getElementById("actionBadgeText").textContent=labels[action]||action;
  document.getElementById("actionPicker").classList.add("hidden"); document.getElementById("btnPlus").classList.remove("active");
  document.getElementById("chatInput").placeholder=ph[action]||"Escreva..."; document.getElementById("chatInput").focus();
}
function clearAction(){ state.currentAction="chat"; document.getElementById("actionBadge").style.display="none"; document.getElementById("chatInput").placeholder="Escreva sua mensagem..."; }

// ── VIDEO SUB-MENU ─────────────────────────────────────────────
function openVideoSubMenu(){ document.getElementById("actionPicker").classList.add("hidden"); document.getElementById("videoSubModal").classList.remove("hidden"); }
function closeVideoSubMenu(){ document.getElementById("videoSubModal").classList.add("hidden"); }
function selectVideoMode(mode){ state.videoMode=mode; closeVideoSubMenu(); setAction("video"); document.getElementById("actionBadgeText").textContent=mode==="pronto"?"🎞️ Vídeo pronto":"✨ Criar vídeo"; }

// ── ANIMATION INFO ─────────────────────────────────────────────
function openAnimationInfo(){ document.getElementById("actionPicker").classList.add("hidden"); document.getElementById("animationInfoModal").classList.remove("hidden"); }
function closeAnimationInfo(){ document.getElementById("animationInfoModal").classList.add("hidden"); }
function confirmAnimation(){ closeAnimationInfo(); setAction("animation"); }

// ── AUDIO MODAL ────────────────────────────────────────────────
function openAudioModal(){
  document.getElementById("actionPicker").classList.add("hidden");
  document.getElementById("audioModal").classList.remove("hidden");
  document.getElementById("audioVoiceSelect").onchange=function(){
    document.getElementById("audioVoiceUploadWrap").classList.toggle("hidden",this.value!=="upload");
    document.getElementById("audioVoiceCharWrap").classList.toggle("hidden",this.value!=="personagem");
  };
}
function closeAudioModal(){ document.getElementById("audioModal").classList.add("hidden"); }
function submitAudioModal(){
  const nome=document.getElementById("audioName").value.trim()||"audio_sss";
  const voiceType=document.getElementById("audioVoiceSelect").value;
  const voiceChar=document.getElementById("audioVoiceChar")?.value.trim()||"";
  const voiceFile=document.getElementById("audioVoiceFile")?.files[0]||null;
  const texto=document.getElementById("audioText").value.trim();
  if(!texto){alert("Escreva o texto para o áudio!");return;}
  closeAudioModal();
  const textoCorrigido=corrigirPronuncia(texto);
  state._audioConfig={nome, voiceType, voiceChar, voiceFile, textoCorrigido};
  setAction("audio");
  document.getElementById("chatInput").value=textoCorrigido;
  sendMessage();
}
function corrigirPronuncia(texto){
  const map={
    "\\blike\\b":"laike","\\blikes\\b":"laikes",
    "\\bwww\\.":"dábliu dábliu dábliu ponto",
    "\\bPC\\b":"Pê Cê","\\bTV\\b":"Tê Vê","\\bapp\\b":"áp",
    "\\bkm/h\\b":"quilômetros por hora","\\bOK\\b":"Okay",
  };
  let t=texto;
  for(const[p,r] of Object.entries(map)) t=t.replace(new RegExp(p,"gi"),r);
  return t;
}

// ── LONG TEXT PASTE ────────────────────────────────────────────
function handlePaste(e){
  const text=e.clipboardData?.getData("text")||"";
  if(text.length>400){
    e.preventDefault(); state.longText=text;
    const chip=document.getElementById("longTextChip"); chip.classList.remove("hidden");
    document.getElementById("longTextChipName").textContent=`texto_colado_${Date.now()}.txt`;
    document.getElementById("longTextChipSize").textContent=`${(text.length/1024).toFixed(1)} KB`;
    document.getElementById("chatInput").value=text.slice(0,60)+(text.length>60?"…":"");
    autoResize(document.getElementById("chatInput"));
  }
}
function expandLongText(){
  if(!state.longText)return;
  const win=document.getElementById("chatWindow"); const welcome=win.querySelector(".chat-welcome"); if(welcome)welcome.remove();
  const w=document.createElement("div"); w.className="msg msg-user";
  w.innerHTML=`<div class="msg-bubble long-text-preview">${escHtml(state.longText)}</div>`;
  win.appendChild(w); scrollChat();
}
function removeLongText(){ state.longText=null; document.getElementById("longTextChip").classList.add("hidden"); document.getElementById("chatInput").value=""; }

// ── MODEL PICKER ───────────────────────────────────────────────
function toggleModelPicker(){
  const p=document.getElementById("modelPicker"); const open=!p.classList.contains("hidden"); p.classList.toggle("hidden",open);
  if(!open) document.addEventListener("click",e=>{const w=document.querySelector(".model-selector-wrap");if(w&&!w.contains(e.target))p.classList.add("hidden");},{once:true});
}
function selectModel(m,label){
  // Bloqueia Super se tokens usados > 500 e não VIP
  if(m==="super"&&!isVIP()){const td=getTokenData();if(td.used>500){statusBar("⚠️ Super bloqueado: mais de 500 tokens usados hoje","erro");return;}}
  state.currentModel=m;
  document.getElementById("currentModelLabel").textContent=label;
  document.querySelectorAll(".mp-item").forEach(b=>b.classList.remove("active"));
  document.querySelector(`[data-model="${m}"]`)?.classList.add("active");
  document.getElementById("modelPicker").classList.add("hidden");
}

// ── FILE ───────────────────────────────────────────────────────
function triggerFileUpload(){ document.getElementById("actionPicker").classList.add("hidden"); document.getElementById("btnPlus").classList.remove("active"); document.getElementById("fileInput").click(); }
function handleFileSelect(input){ const f=input.files[0];if(!f)return; state.pendingFile=f; document.getElementById("filePreview").style.display="flex"; document.getElementById("filePreviewName").textContent=f.name.length>28?f.name.slice(0,25)+"…":f.name; if(f.type.startsWith("image/"))selectModel("vision","Visão 👁️"); }
function clearFile(){ state.pendingFile=null; document.getElementById("filePreview").style.display="none"; document.getElementById("fileInput").value=""; }
function autoResize(el){ el.style.height="auto"; el.style.height=Math.min(el.scrollHeight,120)+"px"; }
function handleKey(e){ if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();sendMessage();} }

// ── ENVIAR MENSAGEM ────────────────────────────────────────────
async function sendMessage(){
  const input=document.getElementById("chatInput");
  const texto=state.longText||input.value.trim();
  if(!texto&&!state.pendingFile)return;
  // Comando de plugin (/nome_do_plugin ...) — desvia antes de gastar tokens de chat
  if(texto.startsWith("/")){
    if(!exigirConexao())return;
    const tratado=await tentarComandoPlugin(texto);
    if(tratado){ input.value=""; input.style.height="auto"; return; }
  }
  if(!exigirConexao())return;
  // "crie um vídeo pro final dos meus vídeos do YouTube" caía direto em
  // gerar-video (que busca ou "imagina" algo aleatório). Detecta esse
  // pedido específico de encerramento/end screen e desvia pro gerador
  // procedural certo — que sempre sai com borda + próximos vídeos + inscrever-se.
  const OUTRO_REGEX=/encerramento|outro do (meu )?canal|fim d[oa]s? (meus )?v[ií]deos?|final d[oa]s? (meus )?v[ií]deos?|end ?screen|tela final|v[ií]nheta de encerramento|end card/i;
  const action=((state.currentAction==="video"||!state.currentAction||state.currentAction==="chat") && OUTRO_REGEX.test(texto)) ? "outro" : state.currentAction;
  const model=state.currentModel;
  // Verifica tokens
  const actionForToken=action==="chat"?"chat":action;
  if(!spendTokens(model, actionForToken)) return;

  const win=document.getElementById("chatWindow");
  const welcome=win.querySelector(".chat-welcome"); if(welcome)welcome.remove();
  const displayText=state.longText?`[📄 ${(state.longText.length/1024).toFixed(1)} KB colado]\n${state.longText.slice(0,100)}…`:(input.value.trim()||(state.pendingFile?`[Arquivo: ${state.pendingFile.name}]`:""));
  addUserMessage(displayText,state.pendingFile);
  input.value=""; input.style.height="auto";
  if(state.longText)removeLongText();
  const ch=getChat();
  if(ch&&ch.title==="Nova conversa"&&texto){ch.title=texto.slice(0,40)+(texto.length>40?"…":"");ch.action=action;saveChats();renderRecentChats();}
  if(ch){ch.messages.push({role:"user",content:displayText});saveChats();}
  const file=state.pendingFile; clearFile();
  document.getElementById("btnSend").disabled=true;
  try{
    if(action==="image")          await doGenerateImage(texto,model);
    else if(action==="animation") await doGenerateAnimation(texto,model);
    else if(action==="video")     await doGenerateVideo(texto,model);
    else if(action==="outro")     await doGenerateOutro(texto,model);
    else if(action==="audio")     await doGenerateAudio(texto,model);
    else if(action==="code")      await doGenerateCode(texto,model);
    else if(action==="search")    await doSearch(texto,model);
    else                          await doChat(texto,model,file);
  }finally{ document.getElementById("btnSend").disabled=false; }
}

function addUserMessage(text,file){
  const win=document.getElementById("chatWindow");
  const w=document.createElement("div"); w.className="msg msg-user msg-group";
  if(file&&file.type.startsWith("image/")){const img=document.createElement("img");img.style.cssText="max-width:180px;border-radius:10px;margin-bottom:4px;display:block;margin-left:auto";const fr=new FileReader();fr.onload=e=>{img.src=e.target.result;};fr.readAsDataURL(file);w.appendChild(img);}
  if(text){const b=document.createElement("div");b.className="msg-bubble";b.textContent=text;w.appendChild(b);}
  win.appendChild(w);scrollChat();
}

// ── TYPEWRITER ANIMADO ─────────────────────────────────────────
function addAIMessageTyped(text){
  const win=document.getElementById("chatWindow");
  const w=document.createElement("div"); w.className="msg msg-ai msg-group";
  const bubble=document.createElement("div"); bubble.className="msg-bubble";
  w.appendChild(bubble); win.appendChild(w); scrollChat();

  // Parse markdown melhorado
  function parseMarkdown(raw){
    return raw
      .replace(/^### (.+)$/gm,'<h3 class="md-h3">$1</h3>')
      .replace(/^## (.+)$/gm,'<h2 class="md-h2">$1</h2>')
      .replace(/^# (.+)$/gm,'<h1 class="md-h1">$1</h1>')
      .replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>')
      .replace(/\*(.+?)\*/g,'<em>$1</em>')
      .replace(/`(.+?)`/g,'<code class="md-code">$1</code>')
      .replace(/^- (.+)$/gm,'<li class="md-li">$1</li>')
      .replace(/^(\d+)\. (.+)$/gm,'<li class="md-li md-ol">$2</li>')
      .replace(/\n{2,}/g,'</p><p class="md-p">')
      .replace(/\n/g,'<br>');
  }

  // Anima caractere por caractere mas em chunks para não ser lento
  let i=0; const speed=8; // ms por chunk
  const chunkSize=3;
  const interval=setInterval(()=>{
    i=Math.min(i+chunkSize, text.length);
    bubble.innerHTML=parseMarkdown(text.slice(0,i))+'<span class="typing-cursor">▌</span>';
    scrollChat();
    if(i>=text.length){
      clearInterval(interval);
      bubble.innerHTML=parseMarkdown(text);
    }
  },speed);
  return w;
}
function addAIMessage(text){ return addAIMessageTyped(text); }

// ── CHAT (com análise de complexidade) ────────────────────────
async function doChat(texto, modo, file){
  const loading=addLoadingMsg(); statusBar("💭 SSS pensando... (A resposta pode demorar um pouco, pois os modelos estão sendo carregados)","ocupado");
  try{
    if(file){
      const fd=new FormData(); fd.append("imagem",file); fd.append("pergunta",texto||"Descreva esta imagem.");
      const r=await fetch(state.baseUrl+"/analisar-imagem",{method:"POST",headers:NGROK,body:fd});
      const d=await r.json(); loading.remove(); if(!r.ok) throw new Error(d.erro||"erro");
      addAIMessage(d.descricao); _saveAI(d.descricao);
    }else{
      const r=await fetch(state.baseUrl+"/chat",{method:"POST",
        headers:{"Content-Type":"application/json",...NGROK},
        body:JSON.stringify({texto,modo,pesquisar:false,
          ai_nome:state.settings.aiName,ai_persona:state.settings.aiPersona})});
      const d=await r.json(); loading.remove(); if(!r.ok) throw new Error(d.erro||d.error||"erro");
      const resp=d.resposta||d.response||"";
      if(!resp) throw new Error("Resposta vazia");
      addAIMessage(resp); _saveAI(resp);
    }
    statusBar("✅ Resposta recebida");
  }catch(e){ loading.remove(); addErrMsg(`Falha: ${e.message}`); statusBar(`❌ ${e.message}`,"erro"); }
}

// ── PESQUISA — DDG corrigido ───────────────────────────────────
async function doSearch(query, model){
  const loading=addLoadingMsg("🔍 Pesquisando..."); statusBar("🔍 Buscando...","ocupado");
  try{
    const wantsImg=/imagem|foto|picture|image|figura/i.test(query);
    if(wantsImg){
      // A IA nunca "busca" a imagem pronta na internet — ela pesquisa
      // só o CONTEXTO (texto) do assunto e gera a imagem ela mesma.
      // Isso evita o "❌ Failed to fetch" de tentar baixar imagens reais
      // da web e deixa o resultado sempre sob controle do próprio modelo.
      loading.remove();
      return doGenerateImage(query, model);
    }else{
      // Tenta /pesquisar. Se DDG falhar, usa o /chat com conhecimento interno
      let resultados=[];
      try{
        const r=await fetch(state.baseUrl+"/pesquisar",{method:"POST",headers:{"Content-Type":"application/json",...NGROK},body:JSON.stringify({query,tipo:"text",num:6})});
        const d=await r.json(); if(r.ok) resultados=d.resultados||[];
      }catch(_){}

      loading.remove();
      if(resultados.length===0){
        // Fallback: responde com conhecimento interno + aviso
        statusBar("ℹ️ DDG sem resultados — usando conhecimento interno","ocupado");
        const r2=await fetch(state.baseUrl+"/chat",{method:"POST",headers:{"Content-Type":"application/json",...NGROK},
          body:JSON.stringify({texto:`Pesquise e responda sobre: ${query}. Diga que está usando seu conhecimento interno pois a busca não retornou resultados.`,modo:"super",ai_nome:state.settings.aiName,ai_persona:state.settings.aiPersona})});
        const d2=await r2.json();
        addAIMessage(d2.resposta||"Não consegui encontrar resultados para esta pesquisa.");
        _saveAI(d2.resposta||""); statusBar("✅ Pesquisa concluída"); return;
      }
      const snippets=resultados.map(r=>`• **${r.title}**: ${r.snippet}`).join("\n");
      const r2=await fetch(state.baseUrl+"/chat",{method:"POST",headers:{"Content-Type":"application/json",...NGROK},
        body:JSON.stringify({texto:`Com base nestes resultados de pesquisa, responda sobre: ${query}\n\n${snippets}`,modo:"super",ai_nome:state.settings.aiName,ai_persona:state.settings.aiPersona})});
      const d2=await r2.json();
      addAIMessage(d2.resposta||snippets); _saveAI(d2.resposta||snippets); statusBar("✅ Pesquisa concluída");
    }
  }catch(e){ loading.remove(); addErrMsg(`Falha na pesquisa: ${e.message}`); statusBar(`❌ ${e.message}`,"erro"); }
}

// ── GERAR IMAGEM ──────────────────────────────────────────────
// Detecta pedidos de EDIÇÃO da última imagem gerada/buscada (ex: "muda a
// cor do céu", "adiciona um chapéu nela", "remove o fundo") e reaproveita
// o arquivo que já está salvo no servidor em vez de gerar uma imagem nova
// do zero — assim a IA realmente edita o que acabou de criar.
const EDIT_IMG_REGEX=/^(edit|edita|editar|modifica|modifique|altera|altere|muda|mude|ajusta|ajuste|adiciona|adicione|remove|removi|tira|tire|troca|troque|coloca|coloque|deixa|deixe|apaga|apague)\b|na imagem anterior|nessa imagem|na imagem que voc[eê] gerou|na imagem de cima|na última imagem|\bnela\b/i;

async function doGenerateImage(prompt, model){
  if(state.lastImageJobId && EDIT_IMG_REGEX.test(prompt.trim())){
    return doEditPreviousImage(prompt, model);
  }
  // Antes disso, pedidos como "pega a capa/logo do jogo X" iam pro
  // /buscar-imagem, que tenta BAIXAR uma imagem real da web — e é
  // exatamente isso que ficava dando "❌ Failed to fetch" (a busca de
  // imagem real na internet é muito mais instável que a própria geração).
  // Agora TODO pedido de imagem sempre gera com o modelo local de IA;
  // o /gerar-imagem já pesquisa o CONTEXTO (texto, via DDG) sobre jogos,
  // filmes, personagens etc. antes de montar o prompt (veja
  // _pensar_e_pesquisar_imagem no servidor) — a IA nunca baixa a imagem
  // pronta, ela sempre desenha/gera a imagem ela mesma.
  const modelLabels={flash:"Sana 0.6B ⚡",padrao:"SDXL-Turbo",super:"FLUX.1 Dev 🚀"};
  const stepsEl=addImageGenerationUI(model,modelLabels[model]||"SDXL");
  statusBar(`🎨 Gerando com ${modelLabels[model]||"SDXL"}...`,"ocupado");
  try{
    const r=await fetch(state.baseUrl+"/gerar-imagem",{method:"POST",headers:{"Content-Type":"application/json",...NGROK},body:JSON.stringify({prompt,modelo:model})});
    const d=await r.json(); if(!r.ok) throw new Error(d.erro||"erro");
    await pollJob(d.job_id,null,(jid,extras)=>{
      const b64=extras?.imagem_b64; const legenda=extras?.legenda||`"${prompt}" ✨`;
      stepsEl.remove();
      if(b64) addImageMessage(`data:image/png;base64,${b64}`,legenda,extras?.pensamento);
      else addImageMessage(`${state.baseUrl}/download/${jid}`,legenda,extras?.pensamento);
      state.lastImageJobId=jid; // permite pedir "edita essa imagem" logo em seguida
      statusBar("✅ Imagem gerada!"); _saveAI(legenda);
    },stepsEl);
  }catch(e){stepsEl.remove();addErrMsg(`Falha: ${e.message}`);statusBar(`❌ ${e.message}`,"erro");}
}

// Edita a última imagem gerada/buscada, reaproveitando o arquivo já salvo
// no servidor (não precisa reenviar a imagem, só a instrução de mudança).
async function doEditPreviousImage(instrucao, model){
  const loading=addLoadingMsg("✏️ Editando a imagem anterior..."); statusBar("✏️ Editando imagem...","ocupado");
  try{
    const r=await fetch(state.baseUrl+"/editar-imagem-anterior",{method:"POST",headers:{"Content-Type":"application/json",...NGROK},
      body:JSON.stringify({job_id_anterior:state.lastImageJobId,instrucao,modelo:model})});
    const d=await r.json(); loading.remove(); if(!r.ok) throw new Error(d.erro||"erro");
    await pollJob(d.job_id,null,(jid,extras)=>{
      const b64=extras?.imagem_b64; const legenda=extras?.legenda||`"${instrucao}" (edição) ✏️`;
      if(b64) addImageMessage(`data:image/png;base64,${b64}`,legenda,extras?.pensamento);
      else addImageMessage(`${state.baseUrl}/download/${jid}`,legenda,extras?.pensamento);
      state.lastImageJobId=jid; // a imagem editada vira a "última imagem" pra edições em cadeia
      statusBar("✅ Imagem editada!"); _saveAI(legenda);
    });
  }catch(e){loading.remove();addErrMsg(`Não consegui editar a imagem: ${e.message}`);statusBar("❌ Falha na edição","erro");}
}
function addImageGenerationUI(model,modelName){
  const win=document.getElementById("chatWindow");
  const div=document.createElement("div"); div.className="img-gen-progress";
  div.innerHTML=`
    <div class="igp-canvas"><div class="igp-shimmer"></div><div class="igp-icon">🎨</div></div>
    <div class="igp-steps">
      <div class="igp-title">Gerando imagem... ✨</div>
      <div class="igp-model-badge">${modelName||"SDXL"}</div>
      <div class="igp-step" id="igpStep">⏳ Iniciando...</div>
      <div class="igp-bar"><div class="igp-fill" id="igpFill" style="width:0%"></div></div>
    </div>`;
  win.appendChild(div);scrollChat();return div;
}

// ── GERAR CÓDIGO (projeto com múltiplos arquivos) ─────────────
// CORREÇÃO DO BUG "Código vazio": o servidor nunca devolvia o texto do
// código em /status (só um flag booleano), e /download tentava tratar
// o próprio texto como se fosse um caminho de arquivo — por isso o erro
// aparecia SEMPRE, mesmo quando a geração funcionava. Agora o backend
// devolve os arquivos prontos dentro de `extras.arquivos` (já incluído
// no callback do pollJob), então lemos daí diretamente — sem refetch,
// sem adivinhação, sem depender de um campo que nunca existiu.
async function doGenerateCode(descricao, model){
  const labels={flash:"💻 Gerando projeto (Flash: até 3 arquivos)...",padrao:"💻 Gerando projeto (até 5 arquivos)...",super:"💻 Gerando projeto (até 6 arquivos)..."};
  const loading=addLoadingMsg(labels[model]||labels.padrao); statusBar("💻 Gerando código...","ocupado");
  try{
    const r=await fetch(state.baseUrl+"/gerar-codigo",{method:"POST",headers:{"Content-Type":"application/json",...NGROK},body:JSON.stringify({descricao,modelo:model})});
    const d=await r.json(); loading.remove(); if(!r.ok) throw new Error(d.erro||"erro");
    await pollJob(d.job_id,null,(jid,extras)=>{
      const arquivos=(extras&&extras.arquivos)||[];
      if(!arquivos.length){
        // Isso só deveria acontecer numa falha total de rede/servidor — o
        // backend agora sempre garante pelo menos 1 arquivo não-vazio.
        addErrMsg("Não recebi nenhum arquivo do servidor. Verifique a conexão com o Colab e tente novamente.");
        return;
      }
      addCodeProjectCard(jid,arquivos);
      statusBar(`✅ Projeto gerado! (${arquivos.length} arquivo${arquivos.length>1?"s":""})`);
      _saveAI(`[Projeto de código: ${arquivos.length} arquivo${arquivos.length>1?"s":""}]`);
    });
  }catch(e){loading.remove();addErrMsg(`Erro: ${e.message}`);}
}
function _detectExt(c){ if(/def |import |print\(|if __name__/.test(c))return"py"; if(/function |const |let |console\.log/.test(c))return"js"; if(/<html|<!DOCTYPE/i.test(c))return"html"; if(/#include|int main/.test(c))return"cpp"; if(/SELECT|INSERT|CREATE TABLE/i.test(c))return"sql"; return"txt"; }

// Card de projeto: lista cada arquivo (ver/copiar + baixar individual)
// e um botão para baixar tudo em .zip de uma vez.
function addCodeProjectCard(jobId,arquivos){
  const win=document.getElementById("chatWindow");
  window._codeStore=window._codeStore||{};
  const zipUrl=`${state.baseUrl}/download/${jobId}`;
  const linhas=arquivos.map((a,idx)=>{
    const dlUrl=`${state.baseUrl}/download-arquivo/${jobId}/${idx}`;
    const kb=((a.conteudo||"").length/1024).toFixed(1);
    if(a.tipo==="imagem"){
      const thumbSrc=a.imagem_b64?`data:image/png;base64,${a.imagem_b64}`:"";
      return `<div class="mcc-file-row mcc-file-row-img">
        ${thumbSrc?`<img class="mcc-file-thumb" src="${thumbSrc}" alt="${escHtml(a.nome)}" onclick="window.open('${thumbSrc}','_blank')">`:`<span class="mcc-file-icon">🖼️</span>`}
        <div class="mcc-file-info"><strong>${escHtml(a.nome)}</strong><span>Sprite PNG · fundo removido</span></div>
        <a class="mcc-btn mcc-btn-dl" href="${dlUrl}" download="${escHtml(a.nome)}" title="Baixar sprite">⬇</a>
      </div>`;
    }
    const id=`code_${jobId}_${idx}`;
    window._codeStore[id]={code:a.conteudo,filename:a.nome};
    const ext=_detectExt(a.conteudo||"");
    const badge=a.sintaxe_ok===false
      ? `<span class="mcc-file-badge mcc-badge-warn" title="A verificação de sintaxe encontrou um problema mesmo após tentar corrigir — revise antes de usar">⚠️</span>`
      : `<span class="mcc-file-badge mcc-badge-ok" title="Sintaxe verificada (compile()/checagem real)">✅</span>`;
    return `<div class="mcc-file-row">
      <span class="mcc-file-icon">📄</span>
      <div class="mcc-file-info"><strong>${escHtml(a.nome)} ${badge}</strong><span>${ext.toUpperCase()} · ${kb} KB</span></div>
      <button class="mcc-btn mcc-btn-view" onclick="openCodeModal('${id}')" title="Ver / copiar">👁</button>
      <a class="mcc-btn mcc-btn-dl" href="${dlUrl}" download="${escHtml(a.nome)}" title="Baixar este arquivo">⬇</a>
    </div>`;
  }).join("");
  const c=document.createElement("div"); c.className="msg-code-card msg-code-project";
  c.innerHTML=`
    <div class="mcc-header">
      <span class="mcc-icon">🗂️</span>
      <div class="mcc-info"><strong>Projeto gerado · ${arquivos.length} arquivo${arquivos.length>1?"s":""}</strong><span>Toque em 👁 para ver e copiar cada arquivo</span></div>
    </div>
    <div class="mcc-file-list">${linhas}</div>
    <div class="mcc-actions"><a class="mcc-btn mcc-btn-dl mcc-btn-zip" href="${zipUrl}" download>⬇ Baixar tudo (.zip)</a></div>`;
  win.appendChild(c);scrollChat();
}

// ── GERAR VÍDEO ───────────────────────────────────────────────
async function doGenerateVideo(prompt, model){
  const mode=state.videoMode||"pronto";
  const loading=addLoadingMsg(mode==="pronto"?"🎞️ Buscando vídeo pronto...":"✨ Criando vídeo com IA...");
  statusBar("🎬 Processando vídeo...","ocupado");
  try{
    const r=await fetch(state.baseUrl+"/gerar-video",{method:"POST",headers:{"Content-Type":"application/json",...NGROK},body:JSON.stringify({prompt,buscar_primeiro:mode==="pronto",modelo:model})});
    const d=await r.json(); loading.remove(); if(!r.ok) throw new Error(d.erro||"erro");
    await pollJob(d.job_id,null,(jid,extras)=>{
      const fonte=extras?.fonte||"ia";
      const sub={tiktok:"TikTok 🎵",youtube:"YouTube ▶",online:"Online ✅",ia:"CogVideoX-2B 🤖"}[fonte]||fonte;
      addVideoCard(jid,"Vídeo pronto! 🎬",sub); statusBar("✅ Vídeo pronto!"); _saveAI("[Vídeo]");
    });
  }catch(e){loading.remove();addErrMsg(e.message);}
}

// ── GERAR ENCERRAMENTO (OUTRO) PARA CANAL DO YOUTUBE ───────────
// Diferente do vídeo normal: isto é 100% procedural no servidor (borda
// brilhante pulsante + 2 caixas de "próximo vídeo" + botão de inscrever-se,
// desenhado quadro a quadro) — não é um vídeo aleatório "imaginado" por
// um modelo de IA de vídeo, é o template de end screen que foi pedido.
async function doGenerateOutro(descricao, model){
  const loading=addLoadingMsg("🖼️ Montando o encerramento do canal (borda + próximos vídeos + inscrever-se)...");
  statusBar("🖼️ Gerando encerramento...","ocupado");
  try{
    const r=await fetch(state.baseUrl+"/gerar-encerramento",{method:"POST",headers:{"Content-Type":"application/json",...NGROK},body:JSON.stringify({descricao})});
    const d=await r.json(); loading.remove(); if(!r.ok) throw new Error(d.erro||"erro");
    await pollJob(d.job_id,null,(jid)=>{
      addVideoCard(jid,"Encerramento do canal pronto! 🖼️","Borda brilhante + próximos vídeos + inscrever-se");
      statusBar("✅ Encerramento pronto!"); _saveAI("[Encerramento/Outro do canal]");
    });
  }catch(e){loading.remove();addErrMsg(e.message);}
}

// ── GERAR ANIMAÇÃO ────────────────────────────────────────────
async function doGenerateAnimation(prompt, model){
  const etapas={flash:"3 etapas",padrao:"6 etapas",super:"6+ etapas"}[model]||"6 etapas";
  const loading=addLoadingMsg(`◐ Gerando animação anime (${etapas})...`); statusBar("◐ Anime...","ocupado");
  try{
    const r=await fetch(state.baseUrl+"/gerar-animacao",{method:"POST",headers:{"Content-Type":"application/json",...NGROK},body:JSON.stringify({prompt,buscar_primeiro:false,modelo:model,estilo:"anime"})});
    const d=await r.json(); loading.remove(); if(!r.ok) throw new Error(d.erro||"erro");
    await pollJob(d.job_id,null,(jid,extras)=>{ addVideoCard(jid,"Animação anime pronta! ◐","AnimateDiff Anime"); statusBar("✅ Animação pronta!"); _saveAI("[Animação]"); });
  }catch(e){loading.remove();addErrMsg(e.message);}
}

// ── GERAR ÁUDIO ───────────────────────────────────────────────
async function doGenerateAudio(texto, model){
  const cfg=state._audioConfig||{}; state._audioConfig=null;
  const textoFinal=cfg.textoCorrigido||corrigirPronuncia(texto);
  const loading=addLoadingMsg("🔊 Sintetizando voz..."); statusBar("🔊 Gerando áudio...","ocupado");
  try{
    const body={texto:textoFinal,modelo:model,voz_tipo:cfg.voiceType||"padrao",voz_personagem:cfg.voiceChar||"",nome:cfg.nome||"audio_sss"};
    if(cfg.voiceType==="upload"&&cfg.voiceFile){
      const fd=new FormData(); fd.append("voz_arquivo",cfg.voiceFile);
      for(const[k,v] of Object.entries(body)) fd.append(k,String(v));
      const r=await fetch(state.baseUrl+"/gerar-audio",{method:"POST",headers:NGROK,body:fd});
      const d=await r.json(); loading.remove(); if(!r.ok) throw new Error(d.erro||"erro");
      await pollJob(d.job_id,null,(jid)=>{ addAudioCard(cfg.nome||textoFinal.slice(0,40),`${state.baseUrl}/download/${jid}`); statusBar("✅ Áudio gerado!"); _saveAI("[Áudio]"); });
    }else{
      const r=await fetch(state.baseUrl+"/gerar-audio",{method:"POST",headers:{"Content-Type":"application/json",...NGROK},body:JSON.stringify(body)});
      const d=await r.json(); loading.remove(); if(!r.ok) throw new Error(d.erro||"erro");
      await pollJob(d.job_id,null,(jid)=>{ addAudioCard(cfg.nome||textoFinal.slice(0,40),`${state.baseUrl}/download/${jid}`); statusBar("✅ Áudio gerado!"); _saveAI("[Áudio]"); });
    }
  }catch(e){loading.remove();addErrMsg(e.message);}
}

// ── POLLING ────────────────────────────────────────────────────
async function pollJob(jobId,_,onDone,uiEl){
  return new Promise(resolve=>{
    const iv=setInterval(async()=>{
      try{
        const r=await fetch(`${state.baseUrl}/status/${jobId}`,{headers:NGROK}); const job=await r.json();
        if(uiEl){const st=uiEl.querySelector("#igpStep");const fi=uiEl.querySelector("#igpFill");if(st)st.textContent=job.etapa||"Processando...";if(fi)fi.style.width=(job.progresso||0)+"%";}
        statusBar(`${job.etapa||"processando"} — ${job.progresso||0}%`,"ocupado");
        if(job.status==="concluido"){clearInterval(iv);await onDone(jobId,job.extras||{});resolve();}
        else if(job.status==="erro"){clearInterval(iv);if(uiEl)uiEl.remove();addErrMsg(`❌ ${job.erro||"erro"}`);statusBar(`❌ ${job.erro}`,"erro");resolve();}
      }catch(e){clearInterval(iv);if(uiEl)uiEl.remove();addErrMsg(`Conexão perdida: ${e.message}`);resolve();}
    },3000);
  });
}

// ── RENDER HELPERS ─────────────────────────────────────────────
function scrollChat(){ const w=document.getElementById("chatWindow"); requestAnimationFrame(()=>{w.scrollTop=w.scrollHeight;}); }
function addLoadingMsg(text=""){
  const win=document.getElementById("chatWindow"); const w=document.createElement("div"); w.className="msg msg-ai msg-loading";
  w.innerHTML=`<div class="msg-bubble"><div class="loading-dots"><span></span><span></span><span></span></div>${text?`<span class="loading-msg-text">${text}</span>`:""}</div>`;
  win.appendChild(w);scrollChat();return w;
}
function addErrMsg(text){ const win=document.getElementById("chatWindow"); const w=document.createElement("div"); w.className="msg msg-ai msg-error"; w.innerHTML=`<div class="msg-bubble">⚠️ ${escHtml(text)}</div>`; win.appendChild(w);scrollChat(); }
function addImageMessage(src,caption,pensamento){
  const win=document.getElementById("chatWindow");
  const w=document.createElement("div"); w.className="msg-image-wrap";
  if(pensamento && pensamento.trim()){
    const think=document.createElement("details"); think.className="msg-thinking";
    think.innerHTML=`<summary>🧠 Ver raciocínio da IA antes de gerar (pesquisa incluída)</summary><div class="msg-thinking-body">${escHtml(pensamento).replace(/\n/g,"<br>")}</div>`;
    w.appendChild(think);
  }
  const img=document.createElement("img"); img.src=src; img.alt="Imagem SSS"; img.style.cursor="pointer"; img.onclick=()=>window.open(src,"_blank"); img.onerror=()=>{img.src="";img.style.display="none";};
  const cap=document.createElement("div"); cap.className="msg-image-caption"; cap.textContent=caption;
  w.appendChild(img);w.appendChild(cap);win.appendChild(w);scrollChat();
}
function addVideoCard(jobId,title,subtitle){ const win=document.getElementById("chatWindow"); const dlUrl=`${state.baseUrl}/download/${jobId}`; const c=document.createElement("div"); c.className="msg-video-card"; c.innerHTML=`<div class="mvc-header"><span class="mvc-icon">🎬</span><div class="mvc-info"><strong>${escHtml(title)}</strong><span>${escHtml(subtitle)}</span></div></div><div class="mvc-actions"><button class="mvc-btn mvc-btn-primary" onclick="openVideoModal('${dlUrl}')">▶ Assistir</button><a class="mvc-btn mvc-btn-ghost" href="${dlUrl}" download>⬇ Baixar</a></div>`; win.appendChild(c);scrollChat(); }
function addAudioCard(label,src){ const win=document.getElementById("chatWindow"); const c=document.createElement("div"); c.className="msg-audio-card"; c.innerHTML=`<div class="mac-header"><span class="mac-icon">🔊</span><div class="mac-info"><strong>Áudio gerado</strong><span>${escHtml(label)}</span></div></div><div class="mac-player"><button class="mac-play" onclick="playAudio('${src}',this)">▶</button><div class="mac-waveform"><div class="mac-wave-bars">${Array.from({length:18},(_,i)=>`<span style="height:${Math.random()*16+4}px;animation-delay:${i*.07}s"></span>`).join("")}</div></div></div>${src?`<a href="${src}" download style="font-size:12px;color:#888;display:block;margin-top:8px;text-align:right">⬇ Baixar WAV</a>`:""}`; win.appendChild(c);scrollChat(); }
function addCodeFileCard(filename,code,ext){ const win=document.getElementById("chatWindow"); const id=`code_${Date.now()}`; window._codeStore=window._codeStore||{}; window._codeStore[id]={code,filename}; const preview=code.split("\n").slice(0,5).join("\n"); const blob=URL.createObjectURL(new Blob([code],{type:"text/plain"})); const c=document.createElement("div"); c.className="msg-code-card"; c.innerHTML=`<div class="mcc-header"><span class="mcc-icon">💻</span><div class="mcc-info"><strong>${escHtml(filename)}</strong><span>${ext.toUpperCase()} · ${(code.length/1024).toFixed(1)} KB</span></div></div><div class="mcc-preview">${escHtml(preview)}</div><div class="mcc-actions"><button class="mcc-btn mcc-btn-view" onclick="openCodeModal('${id}')">👁 Ver</button><a class="mcc-btn mcc-btn-dl" href="${blob}" download="${escHtml(filename)}">⬇ Baixar</a></div>`; win.appendChild(c);scrollChat(); }
function _saveAI(content){ const ch=getChat(); if(ch){ch.messages.push({role:"ai",content});saveChats();} }

// ── MODALS ─────────────────────────────────────────────────────
function openVideoModal(src){ document.getElementById("videoModalPlayer").src=src; document.getElementById("videoDownloadBtn").href=src; document.getElementById("videoModal").classList.remove("hidden"); document.getElementById("videoModalPlayer").play().catch(()=>{}); }
function closeVideoModal(){ document.getElementById("videoModalPlayer").pause(); document.getElementById("videoModalPlayer").src=""; document.getElementById("videoModal").classList.add("hidden"); }
function openCodeModal(id){ const e=window._codeStore?.[id];if(!e)return; document.getElementById("codeModalTitle").textContent=e.filename; document.getElementById("codeModalContent").textContent=e.code; const blob=URL.createObjectURL(new Blob([e.code],{type:"text/plain"})); const dl=document.getElementById("codeDownloadBtn");dl.href=blob;dl.download=e.filename; document.getElementById("codeModal").classList.remove("hidden"); }
function closeCodeModal(){ document.getElementById("codeModal").classList.add("hidden"); }
function copyCode(){ navigator.clipboard.writeText(document.getElementById("codeModalContent").textContent).then(()=>{ const b=document.querySelector(".btn-copy");b.textContent="Copiado! ✓";setTimeout(()=>{b.textContent="Copiar"},1500); }); }
let _audioEl=null;
function playAudio(src,btn){ if(!src)return; if(_audioEl){_audioEl.pause();_audioEl=null;btn.textContent="▶";return;} _audioEl=new Audio(src);_audioEl.play();btn.textContent="⏸"; _audioEl.onended=()=>{_audioEl=null;btn.textContent="▶";}; }
async function downloadAPK(){ if(!state.conectado||!state.baseUrl){statusBar("⚠️ Conecte o Colab","erro");return;} const apkUrl=`${state.baseUrl}/download-apk`; try{const r=await fetch(apkUrl,{method:"HEAD",headers:NGROK});if(r.ok){window.open(apkUrl,"_blank");return;}throw new Error("não encontrado");}catch(e){addErrMsg("⚠️ APK não disponível. Coloque o arquivo em /content/SSS/app.apk");statusBar("⚠️ APK indisponível","erro");} }
function escHtml(s){ return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }

// ── EVENTOS ─────────────────────────────────────────────────────
document.addEventListener("click",e=>{
  if(e.target.id==="videoModal") closeVideoModal();
  if(e.target.id==="codeModal") closeCodeModal();
  if(e.target.id==="authOverlay") closeAuth();
  if(e.target.id==="settingsModal") closeSettings();
  if(e.target.id==="videoSubModal") closeVideoSubMenu();
  if(e.target.id==="animationInfoModal") closeAnimationInfo();
  if(e.target.id==="audioModal") closeAudioModal();
});
document.addEventListener("keydown",e=>{ if(e.key==="Escape"){closeVideoModal();closeCodeModal();closeAuth();closeSettings();closeVideoSubMenu();closeAnimationInfo();closeAudioModal();} });

// ════════════════════════════════════════════════════════════
//  SISTEMA DE PLUGINS DA COMUNIDADE
//
//  Cada plugin roda sua UI num <iframe sandbox="allow-scripts">
//  (sem allow-same-origin) — o código do plugin NUNCA consegue tocar
//  no DOM do app, no localStorage do app, nem em cookies. A única
//  ponte de comunicação é window.postMessage, e a única coisa que o
//  plugin pode pedir por ali é "rode a ação X do meu backend", que o
//  app repassa pro servidor (que roda isso num sandbox próprio, ver
//  sss_server.py). As chaves/URLs que o usuário configura por plugin
//  ficam só no localStorage do navegador dele — nunca viajam pra
//  outros usuários nem ficam guardadas no servidor.
// ════════════════════════════════════════════════════════════

function getInstalledPlugins(){ return JSON.parse(localStorage.getItem("sss_plugins_instalados")||"[]"); }
function setInstalledPlugins(arr){ localStorage.setItem("sss_plugins_instalados", JSON.stringify(arr)); }
function getPluginConfig(id){ return JSON.parse(localStorage.getItem(`sss_plugin_cfg_${id}`)||"{}"); }
function setPluginConfig(id,cfg){ localStorage.setItem(`sss_plugin_cfg_${id}`, JSON.stringify(cfg)); }
function getPluginAdminKey(id){ return localStorage.getItem(`sss_plugin_admin_${id}`)||""; }
function setPluginAdminKey(id,key){ if(key) localStorage.setItem(`sss_plugin_admin_${id}`, key); }

let _pluginsCache=[];

// ── LOJA ─────────────────────────────────────────────────────
async function openPluginStore(){
  if(!exigirConexao())return;
  document.getElementById("pluginStoreModal").classList.remove("hidden");
  await refreshPluginList();
}
function closePluginStore(){ document.getElementById("pluginStoreModal").classList.add("hidden"); }

async function refreshPluginList(){
  const listEl=document.getElementById("pluginList");
  listEl.innerHTML=`<div class="plugin-loading">Carregando plugins da comunidade...</div>`;
  try{
    const r=await fetch(state.baseUrl+"/plugins/listar",{headers:NGROK});
    const d=await r.json(); if(!r.ok) throw new Error(d.erro||"erro");
    _pluginsCache=d.plugins||[];
    renderPluginList();
  }catch(e){ listEl.innerHTML=`<div class="plugin-loading">Erro ao carregar: ${escHtml(e.message)}</div>`; }
}

function renderPluginList(){
  const listEl=document.getElementById("pluginList");
  if(!_pluginsCache.length){
    listEl.innerHTML=`<div class="plugin-loading">Nenhum plugin publicado ainda.<br>Seja o primeiro a criar um! 🧩</div>`;
    return;
  }
  const instalados=getInstalledPlugins();
  listEl.innerHTML=_pluginsCache.map(p=>{
    const inst=instalados.includes(p.id);
    const temConectores=p.conectores&&p.conectores.length>0;
    return `<div class="plugin-card">
      <div class="plugin-card-icon">${escHtml(p.icone||"🧩")}</div>
      <div class="plugin-card-info">
        <strong>${escHtml(p.nome)}</strong>
        <span>${escHtml(p.comando)} · por ${escHtml(p.autor||"Comunidade")}${p.backend?.ativo?" · conecta externo":""}</span>
        <p>${escHtml(p.descricao||"")}</p>
      </div>
      <div class="plugin-card-actions">
        ${inst
          ? `<button class="pc-btn pc-btn-primary" onclick="abrirPlugin('${p.id}')">Abrir</button>
             ${temConectores?`<button class="pc-btn pc-btn-ghost" onclick="openPluginConfig('${p.id}')" title="Configurar conectores">⚙️</button>`:""}`
          : `<button class="pc-btn pc-btn-primary" onclick="instalarPlugin('${p.id}')">Instalar</button>`}
      </div>
    </div>`;
  }).join("");
}

function instalarPlugin(id){
  const arr=getInstalledPlugins();
  if(!arr.includes(id)){ arr.push(id); setInstalledPlugins(arr); }
  renderPluginList();
  statusBar("✅ Plugin instalado! Use o comando dele no chat ou abra pela loja.");
}

// ── CRIAR PLUGIN (IA, custa tokens) ────────────────────────────
function openPluginCreate(){
  document.getElementById("pluginStoreModal").classList.add("hidden");
  document.getElementById("pluginCreateModal").classList.remove("hidden");
  document.getElementById("pluginCreateCostLabel").textContent=`Custa ${PLUGIN_CREATE_COST} tokens`;
}
function closePluginCreate(){
  document.getElementById("pluginCreateModal").classList.add("hidden");
  document.getElementById("pluginStoreModal").classList.remove("hidden");
}

async function doCreatePlugin(){
  const input=document.getElementById("pluginCreateInput");
  const descricao=input.value.trim();
  if(!descricao){ statusBar("⚠️ Descreva o que o plugin deve fazer","erro"); return; }
  if(!exigirConexao())return;
  if(!spendTokensFixed(PLUGIN_CREATE_COST, "criar um plugin")) return;
  document.getElementById("pluginCreateModal").classList.add("hidden");
  document.getElementById("pluginStoreModal").classList.add("hidden");
  const loading=addLoadingMsg(`🧩 Criando plugin com IA (${PLUGIN_CREATE_COST} tokens)...`);
  statusBar("🧩 Gerando plugin...","ocupado");
  try{
    const r=await fetch(state.baseUrl+"/plugins/criar",{method:"POST",headers:{"Content-Type":"application/json",...NGROK},body:JSON.stringify({descricao,modelo:state.currentModel})});
    const d=await r.json(); if(!r.ok) throw new Error(d.erro||"erro");
    await pollJob(d.job_id,null,(jid,extras)=>{
      loading.remove();
      const p=extras?.plugin;
      if(!p){ addErrMsg("Não recebi os dados do plugin criado. Tente novamente."); return; }
      if(p.chave_admin) setPluginAdminKey(p.id,p.chave_admin);
      const arr=getInstalledPlugins(); if(!arr.includes(p.id)){ arr.push(p.id); setInstalledPlugins(arr); }
      addPluginCreatedCard(p);
      statusBar("✅ Plugin criado e publicado para a comunidade!");
      _saveAI(`[Plugin criado: ${p.nome} (${p.comando})]`);
      input.value="";
    });
  }catch(e){ loading.remove(); addErrMsg(`Erro ao criar plugin: ${e.message}`); }
}

function addPluginCreatedCard(p){
  const win=document.getElementById("chatWindow");
  const c=document.createElement("div"); c.className="msg-code-card msg-plugin-card";
  c.innerHTML=`
    <div class="mcc-header">
      <span class="mcc-icon">${escHtml(p.icone||"🧩")}</span>
      <div class="mcc-info"><strong>${escHtml(p.nome)}</strong><span>${escHtml(p.comando)} · publicado na comunidade</span></div>
    </div>
    <p class="plugin-card-desc">${escHtml(p.descricao||"")}</p>
    <div class="mcc-actions">
      <button class="mcc-btn mcc-btn-view" onclick="abrirPlugin('${p.id}')">🧩 Abrir</button>
      ${p.conectores&&p.conectores.length?`<button class="mcc-btn mcc-btn-view" onclick="openPluginConfig('${p.id}')">⚙️ Conectores</button>`:""}
    </div>`;
  win.appendChild(c); scrollChat();
}

// ── ABRIR PLUGIN (UI sandboxed num iframe) ─────────────────────
async function abrirPlugin(id, paramsIniciais){
  if(!exigirConexao())return;
  let p=_pluginsCache.find(x=>x.id===id);
  try{
    const r=await fetch(`${state.baseUrl}/plugins/${id}`,{headers:NGROK});
    if(r.ok) p=await r.json();
  }catch(_){}
  if(!p){ addErrMsg("Não consegui carregar este plugin."); return; }

  document.getElementById("pluginRunTitle").textContent=`${p.icone||"🧩"} ${p.nome}`;
  const frame=document.getElementById("pluginRunFrame");
  const conectores=getPluginConfig(id);
  const bridge=`<script>
    window.sssPlugin = {
      conectores: ${JSON.stringify(conectores)},
      params: ${JSON.stringify(paramsIniciais||{})},
      chamarBackend: function(acao, params){
        return new Promise((resolve,reject)=>{
          const reqId = Math.random().toString(36).slice(2);
          function onMsg(e){
            if(!e.data || e.data.reqId!==reqId) return;
            window.removeEventListener("message", onMsg);
            if(e.data.erro) reject(new Error(e.data.erro));
            else resolve(e.data.resultado);
          }
          window.addEventListener("message", onMsg);
          parent.postMessage({tipo:"sss_plugin_chamar", reqId, acao, params}, "*");
        });
      }
    };
  <\/script>`;
  const doc=`<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    body{margin:0;padding:14px;font-family:Inter,system-ui,sans-serif;color:#E8EAED;background:transparent;box-sizing:border-box}
    *{box-sizing:border-box}
    ${p.ui?.css||""}
    </style></head><body>${p.ui?.html||"<p>Este plugin não tem interface visual.</p>"}
    ${bridge}
    <script>try{${p.ui?.js||""}}catch(e){document.body.insertAdjacentHTML('beforeend','<p style="color:#F55F6C">Erro no plugin: '+e.message+'</p>');}<\/script>
    </body></html>`;
  frame.setAttribute("sandbox","allow-scripts");
  frame.srcdoc=doc;
  frame.dataset.pluginId=id;
  document.getElementById("pluginRunModal").classList.remove("hidden");
}
function closePluginRun(){
  document.getElementById("pluginRunModal").classList.add("hidden");
  const frame=document.getElementById("pluginRunFrame");
  frame.srcdoc=""; delete frame.dataset.pluginId;
}

// Ponte de mensagens: o iframe (sem acesso a nada) pede pro app chamar
// o backend do plugin. Aqui cobramos o custo em tokens e repassamos
// pro servidor, que executa isolado (ver executar_plugin_backend no py).
window.addEventListener("message", async (e)=>{
  if(!e.data || e.data.tipo!=="sss_plugin_chamar") return;
  const frame=document.getElementById("pluginRunFrame");
  const id=frame?.dataset?.pluginId;
  const {reqId, acao, params}=e.data;
  if(!id || !frame.contentWindow) return;
  if(!spendTokensFixed(PLUGIN_RUN_COST, "executar este plugin")){
    frame.contentWindow.postMessage({reqId, erro:"Tokens insuficientes"}, "*");
    return;
  }
  try{
    const conectores=getPluginConfig(id);
    const r=await fetch(`${state.baseUrl}/plugins/${id}/executar`,{method:"POST",
      headers:{"Content-Type":"application/json",...NGROK},
      body:JSON.stringify({acao, params, conectores})});
    const d=await r.json();
    if(!r.ok || d.erro) frame.contentWindow.postMessage({reqId, erro:d.erro||"Erro desconhecido no plugin"}, "*");
    else frame.contentWindow.postMessage({reqId, resultado:d.resultado}, "*");
  }catch(err){
    frame.contentWindow.postMessage({reqId, erro:err.message}, "*");
  }
});

// ── CONFIGURAR CONECTORES (chaves/URLs — só no navegador local) ─
async function openPluginConfig(id){
  let p=_pluginsCache.find(x=>x.id===id);
  if(!p){ try{ const r=await fetch(`${state.baseUrl}/plugins/${id}`,{headers:NGROK}); if(r.ok)p=await r.json(); }catch(_){} }
  if(!p) return;
  const cfg=getPluginConfig(id);
  const body=document.getElementById("pluginConfigBody");
  body.innerHTML=(p.conectores||[]).map(c=>`
    <div class="field">
      <label>${escHtml(c.label||c.chave)}</label>
      <input type="text" data-chave="${escHtml(c.chave)}" value="${escHtml(cfg[c.chave]||"")}"
        placeholder="${c.tipo==='webhook_url'?'https://...':'Cole sua chave aqui'}">
    </div>`).join("") || "<p style='color:#71717A;font-size:13px'>Este plugin não usa conectores externos.</p>";
  document.getElementById("pluginConfigTitle").textContent=`⚙️ Conectores · ${p.nome}`;
  document.getElementById("pluginConfigModal").dataset.pluginId=id;
  document.getElementById("pluginConfigModal").classList.remove("hidden");
}
function closePluginConfig(){ document.getElementById("pluginConfigModal").classList.add("hidden"); }
function savePluginConfig(){
  const modal=document.getElementById("pluginConfigModal");
  const id=modal.dataset.pluginId;
  const cfg={};
  modal.querySelectorAll("input[data-chave]").forEach(inp=>{ cfg[inp.dataset.chave]=inp.value; });
  setPluginConfig(id,cfg);
  closePluginConfig();
  statusBar("✅ Conectores salvos (guardados só neste navegador, nunca enviados a outros usuários)");
}

// ── COMANDO DE BARRA (/nome_do_plugin argumento) NO CHAT ───────
async function tentarComandoPlugin(texto){
  const cmd=texto.trim().split(/\s+/)[0].toLowerCase();
  if(!cmd.startsWith("/")) return false;
  const instalados=getInstalledPlugins();
  if(!instalados.length) return false;
  if(!_pluginsCache.length){ try{ await refreshPluginList(); }catch(_){} }
  const p=_pluginsCache.find(x=>x.comando===cmd && instalados.includes(x.id));
  if(!p) return false;
  const resto=texto.slice(cmd.length).trim();
  abrirPlugin(p.id, {texto:resto});
  return true;
}

// ── EVENTOS ─────────────────────────────────────────────────────
document.addEventListener("click",e=>{
  if(e.target.id==="pluginStoreModal") closePluginStore();
  if(e.target.id==="pluginCreateModal") closePluginCreate();
  if(e.target.id==="pluginRunModal") closePluginRun();
  if(e.target.id==="pluginConfigModal") closePluginConfig();
});
document.addEventListener("keydown",e=>{ if(e.key==="Escape"){closePluginStore();closePluginCreate();closePluginRun();closePluginConfig();} });

// ── BOOT ───────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded",()=>{ initParticles(); applyAppearance(); checkSession(); if(state.baseUrl){const el=document.getElementById("colabUrl");if(el)el.value=state.baseUrl;} });

// nunca em texto no chat principal — e volta a escutar sozinha) porque o
// servidor não tem um endpoint de streaming full-duplex — mas usa o mesmo
// padrão de /status polling do resto do app, então roda bem mesmo em
// Colab/ngrok, sem travar.
const callState = {
  active:false, muted:false, recorder:null, stream:null,
  chunks:[], listening:false, ended:false,
  verTela:false, screenStream:null, screenVideoEl:null,
  audioEl:null
};

function openCallModal(){
  if(!state.baseUrl){ addErrMsg("Conecte o Colab/ngrok na barra lateral antes de ligar."); return; }
  document.getElementById("callOverlay").classList.remove("hidden");
  document.getElementById("callAiName").textContent = state.settings?.aiName || "SSS";
  document.getElementById("callAvatar").textContent = (state.settings?.aiName||"SSS").slice(0,3).toUpperCase();
  callState.active = true; callState.ended = false; callState.muted = false;
  _setCallStatus("Conectando...");

  // Cria e "desbloqueia" o elemento de áudio AQUI, dentro do clique do
  // usuário — isso é obrigatório: se o <audio> só for criado/tocado depois,
  // no meio de um fetch/poll assíncrono, o navegador bloqueia o autoplay
  // (política anti-autoplay) e a IA "fala" mas o som nunca sai. Reaproveitar
  // o MESMO elemento depois (só trocando o .src) continua liberado.
  if(!callState.audioEl){
    callState.audioEl = new Audio();
    callState.audioEl.play().catch(()=>{});
    callState.audioEl.pause();
  }

  _startListeningTurn();
}

function closeCallModal(){
  callState.active = false; callState.ended = true;
  if(callState.recorder && callState.recorder.state !== "inactive"){ try{ callState.recorder.stop(); }catch(_){} }
  if(callState.stream){ callState.stream.getTracks().forEach(t=>t.stop()); callState.stream=null; }
  if(callState.audioEl){ callState.audioEl.pause(); callState.audioEl.src=""; }
  _stopVerTela();
  document.getElementById("callOverlay").classList.add("hidden");
  document.getElementById("callWave").classList.add("idle");
}

function toggleCallMute(){
  callState.muted = !callState.muted;
  const btn=document.getElementById("callMuteBtn");
  btn.classList.toggle("muted", callState.muted);
  btn.textContent = callState.muted ? "🔇" : "🎤";
  if(callState.stream) callState.stream.getAudioTracks().forEach(t=>t.enabled=!callState.muted);
}

function _setCallStatus(txt){ const el=document.getElementById("callStatus"); if(el) el.textContent = txt; }

// ── MODO "VER TELA" (botão de câmera na chamada) ────────────────
// Ativado por CLIQUE no botão de câmera (não por comando de voz — o
// getDisplayMedia do navegador exige um gesto direto do usuário pra
// funcionar, então um comando falado nunca conseguiria abrir esse pedido
// de qualquer forma). Uma vez ativa, a captura de tela continua
// funcionando mesmo trocando de aba/janela/jogo — só para quando o
// usuário clica em "Parar compartilhamento" do navegador ou desliga aqui.
async function toggleVerTela(){
  const btn = document.getElementById("callCameraBtn");
  if(callState.verTela){
    _stopVerTela();
    if(btn) btn.classList.remove("active");
    _setCallStatus("🎙️ Ouvindo... (fale e aguarde)");
    return;
  }
  const ok = await _startVerTela();
  if(ok && btn) btn.classList.add("active");
}

async function _startVerTela(){
  if(callState.verTela) return true;
  try{
    callState.screenStream = await navigator.mediaDevices.getDisplayMedia({video:{frameRate:5}});
    const v = document.createElement("video");
    v.srcObject = callState.screenStream; v.muted = true; v.playsInline = true;
    await v.play();
    callState.screenVideoEl = v;
    callState.verTela = true;
    document.getElementById("screenAvatar").classList.add("active");
    _setCallStatus("🎙️👁️ Ouvindo (vendo sua tela)...");
    // Se o usuário clicar em "Parar compartilhamento" na barra do navegador,
    // desativa o modo automaticamente.
    callState.screenStream.getVideoTracks()[0].onended = ()=>{
      _stopVerTela();
      document.getElementById("callCameraBtn")?.classList.remove("active");
    };
    return true;
  }catch(e){
    _setCallStatus("❌ Permissão de tela negada");
    return false;
  }
}
function _stopVerTela(){
  callState.verTela = false;
  if(callState.screenStream){ callState.screenStream.getTracks().forEach(t=>t.stop()); callState.screenStream=null; }
  callState.screenVideoEl = null;
  document.getElementById("screenAvatar").classList.remove("active");
}
function _capturarFrameTela(){
  const v = callState.screenVideoEl; if(!v) return null;
  const c = document.createElement("canvas");
  c.width = v.videoWidth || 1280; c.height = v.videoHeight || 720;
  c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
  return new Promise(resolve=>c.toBlob(b=>resolve(b), "image/jpeg", 0.7));
}

// Animação da boca do bonequinho enquanto o áudio da IA está tocando
function _animarBoca(audioEl){
  const mouth = document.getElementById("screenMouth");
  if(!mouth) return ()=>{};
  const iv = setInterval(()=>{
    mouth.classList.toggle("talk", !audioEl.paused && Math.random()>0.35);
  }, 140);
  return ()=>{ clearInterval(iv); mouth.classList.remove("talk"); };
}

async function _startListeningTurn(){
  if(!callState.active || callState.ended) return;
  try{
    if(!callState.stream){
      callState.stream = await navigator.mediaDevices.getUserMedia({audio:true});
    }
    const mimeType = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "";
    const rec = new MediaRecorder(callState.stream, mimeType?{mimeType}:undefined);
    callState.recorder = rec; callState.chunks = [];
    rec.ondataavailable = e=>{ if(e.data.size>0) callState.chunks.push(e.data); };
    rec.onstop = ()=>_sendCallTurn();
    rec.start();
    document.getElementById("callWave").classList.remove("idle");
    _setCallStatus(callState.verTela ? "🎙️👁️ Ouvindo (vendo sua tela)..." : "🎙️ Ouvindo... (fale e aguarde)");
    // Grava por uma janela de fala; simples e estável — evita depender de
    // detecção de silêncio, que varia demais entre microfones/navegadores.
    setTimeout(()=>{ if(rec.state!=="inactive") rec.stop(); }, 4500);
  }catch(e){
    _setCallStatus("❌ Não consegui acessar o microfone");
    addErrMsg(`Chamada: ${e.message}`);
  }
}

async function _sendCallTurn(){
  if(!callState.active || callState.ended) return;
  document.getElementById("callWave").classList.add("idle");
  const blob = new Blob(callState.chunks, {type:"audio/webm"});
  if(blob.size < 800){ // silêncio/quase nada gravado — só volta a escutar
    return _startListeningTurn();
  }
  _setCallStatus(callState.verTela ? "👁️ Analisando sua tela..." : "🧠 Pensando...");
  try{
    const fd = new FormData();
    fd.append("audio", blob, "fala.webm");
    fd.append("modelo","flash");

    // No modo "ver tela" só transcreve (sem gastar uma chamada de LLM "no
    // escuro" pra gerar uma resposta que vai ser descartada) — quem
    // responde de fato é a análise da imagem da tela, abaixo.
    const rota = callState.verTela ? "/transcrever-audio" : "/analisar-audio";
    if(!callState.verTela){
      if(state.settings?.aiName) fd.append("ai_nome", state.settings.aiName);
      if(state.settings?.aiPersona) fd.append("ai_persona", state.settings.aiPersona);
    }
    const r = await fetch(state.baseUrl+rota,{method:"POST",headers:NGROK,body:fd});
    const d = await r.json(); if(!r.ok) throw new Error(d.erro||"erro");
    await pollJob(d.job_id,null, async (jid,extras)=>{
      const transcricao = (extras?.transcricao || "").trim();
      if(!callState.active || callState.ended) return;

      if(callState.verTela){
        if(transcricao) return _responderSobreTela(transcricao);
        return _startListeningTurn();
      }

      const resposta = (extras?.resposta || "").trim();
      if(resposta){ await _speakCallReply(resposta); }
      else { _startListeningTurn(); }
    });
  }catch(e){
    if(!callState.active) return;
    _setCallStatus(`❌ ${e.message} — tentando de novo...`);
    setTimeout(_startListeningTurn, 1500);
  }
}

async function _responderSobreTela(pergunta){
  _setCallStatus("👁️ Analisando sua tela...");
  try{
    const frameBlob = await _capturarFrameTela();
    if(!frameBlob) throw new Error("não consegui capturar a tela");
    const fd = new FormData();
    fd.append("imagem", frameBlob, "tela.jpg");
    fd.append("pergunta", pergunta);
    const r = await fetch(state.baseUrl+"/analisar-imagem",{method:"POST",headers:NGROK,body:fd});
    const d = await r.json(); if(!r.ok) throw new Error(d.erro||"erro");
    const resposta = (d.descricao||"").trim();
    if(resposta){ await _speakCallReply(resposta); }
    else { _startListeningTurn(); }
  }catch(e){
    if(!callState.active) return;
    _setCallStatus(`❌ ${e.message}`);
    setTimeout(_startListeningTurn, 1500);
  }
}

async function _speakCallReply(texto){
  if(!callState.active || callState.ended) return;
  _setCallStatus("🔊 Respondendo...");
  try{
    const body = {
      texto, modelo:"flash", nome:"chamada",
      voz_velocidade: state.settings?.vozVelocidade || 1.0,
      voz_tom: state.settings?.vozTom || 0,
    };
    const r = await fetch(state.baseUrl+"/gerar-audio",{method:"POST",headers:{"Content-Type":"application/json",...NGROK},
      body:JSON.stringify(body)});
    const d = await r.json(); if(!r.ok) throw new Error(d.erro||"erro");
    await pollJob(d.job_id,null,(jid)=>{
      // Reaproveita o MESMO <audio> desbloqueado no clique de abrir a
      // chamada (ver openCallModal) — é isso que garante que o som toca
      // de verdade em vez de ficar só escrevendo o texto.
      const audio = callState.audioEl || new Audio();
      audio.src = `${state.baseUrl}/download/${jid}`;
      const pararBoca = _animarBoca(audio);
      audio.onended = ()=>{ pararBoca(); if(callState.active && !callState.ended) _startListeningTurn(); };
      audio.onerror = ()=>{ pararBoca(); if(callState.active && !callState.ended) _startListeningTurn(); };
      document.getElementById("callWave").classList.remove("idle");
      audio.play().catch(()=>{ pararBoca(); if(callState.active && !callState.ended) _startListeningTurn(); });
    });
  }catch(e){
    if(!callState.active) return;
    _setCallStatus(`❌ ${e.message}`);
    setTimeout(_startListeningTurn, 1500);
  }
}
