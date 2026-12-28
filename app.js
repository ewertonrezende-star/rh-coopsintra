// Funcionalidades da aplicação RH-Coopsintra.
const sb = window.sb;

const labels={home:"Início",attendance:"Ponto Digital",calendar:"Calendário de férias",absence:"Justificar falta",late:"Justificar atraso",certificate:"Enviar atestado",leave:"Registar afastamento",holiday:"Pedir férias",requests:"Os meus pedidos",rh:"Gestão de pedidos"};
const definitions={
absence:{title:"Justificação de falta",subtitle:"Indique o dia ou período da ausência e o motivo. Se tiver um comprovativo, pode anexá-lo.",fields:[["Data da falta","date","date",true],["Período","select","periodo",true,["Dia completo","Manhã","Tarde","Outro"]],["Motivo","select","motivo",true,["D - Dispensa","N - Nojo","d - Doença","B - Baixa","B.S. - Baixa Seguro","L.P. - Licença Paternidade"]],["Descrição","textarea","descricao",true],["Anexo de justificação (opcional)","file","ficheiro",false]]},
late:{title:"Justificação de atraso",subtitle:"Registe a data, hora e motivo do atraso.",fields:[["Data","date","date",true],["Hora de entrada prevista","time","hora_prevista",true],["Hora de entrada efetiva","time","hora_real",true],["Motivo","textarea","motivo",true]]},
leave:{title:"Registo de afastamento",subtitle:"Comunique o período de afastamento e, se necessário, anexe o comprovativo.",fields:[["Tipo de afastamento","select","tipo",true,["Baixa médica","Licença","Outro"]],["Data de início","date","inicio",true],["Data prevista de fim","date","fim",false],["Observações","textarea","observacoes",false],["Anexo de justificação (opcional)","file","ficheiro",false]]},
holiday:{title:"Pedido de férias",subtitle:"Indique as datas pretendidas. O pedido será analisado pelo RH.",fields:[["Data de início","date","inicio",true],["Data de fim","date","fim",true],["Observações","textarea","observacoes",false]]}
};
let currentPage="home";
let currentProfile=null;
let realtimePontoChannel=null;
let realtimePontoTimer=null;
let officeClockTimer=null;

function pararRealtimePonto(){
  if(realtimePontoTimer)clearTimeout(realtimePontoTimer);
  realtimePontoTimer=null;
  if(realtimePontoChannel){sb.removeChannel(realtimePontoChannel);realtimePontoChannel=null;}
}

function atualizarPontoRealtime(tipo){
  if(realtimePontoTimer)clearTimeout(realtimePontoTimer);
  realtimePontoTimer=setTimeout(()=>{
    if(!currentProfile)return;
    if(currentPage==="attendance")carregarAjustePonto();if(currentPage==="requests")carregarPedidos();if(currentPage==="rh"){carregarPedidosPontoRH();carregarHorarioEscritorio();}
  },350);
}

function configurarRealtimePonto(perfil){
  pararRealtimePonto();
  if(!perfil?.id)return;
  const canal=sb.channel("rh-ponto-"+perfil.id+"-"+Date.now());
  canal
    .on("postgres_changes",{event:"*",schema:"public",table:"rh_ponto_marcacoes",filter:"colaborador_id=eq."+perfil.id},()=>atualizarPontoRealtime("proprio"))
    .on("postgres_changes",{event:"*",schema:"public",table:"rh_ponto_digitais",filter:"colaborador_id=eq."+perfil.id},()=>atualizarPontoRealtime("proprio"))
    .on("postgres_changes",{event:"*",schema:"public",table:"rh_ponto_pedidos",filter:"colaborador_id=eq."+perfil.id},()=>atualizarPontoRealtime("proprio"))
    .on("postgres_changes",{event:"*",schema:"public",table:"rh_ponto_horario_escritorio"},()=>atualizarPontoRealtime("horario"));
  if(["rh","superadmin"].includes(perfil.perfil)){
    canal.on("postgres_changes",{event:"*",schema:"public",table:"rh_ponto_pedidos"},()=>atualizarPontoRealtime("rh"));
  }
  realtimePontoChannel=canal.subscribe();
}

function mostrarAplicacao(perfil){
  currentProfile = perfil;
  configurarRealtimePonto(perfil);
  const equipaRH = ["rh","superadmin"].includes(perfil.perfil);
  const areaFerias = equipaRH ? "Escritório, Lojas e Armazém" : (perfil.departamento === "Loja" ? "Lojas" : perfil.departamento === "Armazem" ? "Armazém" : "Escritório");
  document.getElementById("calendarTitle").textContent = "Calendário de férias — " + areaFerias;
  document.getElementById("login").classList.add("hidden");
  document.getElementById("app").classList.remove("hidden");
  document.getElementById("displayName").textContent = perfil.nome;
  document.getElementById("helloName").textContent = perfil.nome.split(" ")[0];
  document.getElementById("avatar").textContent = perfil.nome.trim().charAt(0).toUpperCase();
  const nomesPerfil = {superadmin:"Superadministrador",rh:"Recursos Humanos",colaborador:"Colaborador"};
  document.querySelector(".user small").textContent = nomesPerfil[perfil.perfil] || "Área pessoal";
  document.getElementById("rhNav").classList.toggle("hidden",!equipaRH);
  const escritorio=String(perfil.departamento||"").toLowerCase().includes("escrit");
  document.getElementById("officePunchPanel")?.classList.toggle("hidden",!escritorio);
  if(escritorio){carregarHorarioEscritorio();iniciarRelogioEscritorio();}
  document.querySelector(".navlabel").textContent = equipaRH ? "PORTAL COOPSINTRA" : "ÁREA DO COLABORADOR";
  carregarPedidosRecentes();
}

async function carregarPerfil(user){
  const {data: perfil, error} = await sb
    .from("rh_colaboradores")
    .select("id, matricula, nome, departamento, perfil, ativo")
    .eq("auth_user_id", user.id)
    .maybeSingle();

  if(error) throw new Error("Não foi possível consultar o perfil. Verifique as políticas de acesso.");
  if(!perfil || !perfil.ativo) throw new Error("Esta conta não está associada a um colaborador ativo.");
  mostrarAplicacao(perfil);
}

async function restaurarSessao(){
  const {data, error} = await sb.auth.getSession();
  if(error) return;
  if(data.session?.user){
    try { await carregarPerfil(data.session.user); }
    catch(e){
      await sb.auth.signOut();
      toast(e.message);
    }
  }
}

function showPage(page){if(page==="rh"&&!["rh","superadmin"].includes(currentProfile?.perfil)){toast("Não tem permissões para aceder a esta área.");return;}currentPage=page;document.querySelectorAll('[id^="page-"]').forEach(x=>x.classList.add("hidden"));document.getElementById("page-"+(page==="home"?"home":page==="requests"?"requests":page==="rh"?"rh":page==="calendar"?"calendar":page==="attendance"?"attendance":"form")).classList.remove("hidden");document.getElementById("crumb").textContent=page==="rh"?"Gestão de pedidos":labels[page]||"Novo pedido";document.querySelectorAll(".nav button").forEach(b=>b.classList.toggle("active",b.dataset.page===page));if(definitions[page])renderForm(page);if(page==="attendance")carregarAjustePonto();if(page==="requests")carregarPedidos();if(page==="home")carregarPedidosRecentes();if(page==="rh"){carregarPedidosRH();carregarPedidosPontoRH();carregarHorarioEscritorio();carregarGestaoFerias();}if(page==="calendar")renderCalendarioFerias();window.scrollTo(0,0)}
function renderForm(type){
 const d=definitions[type];
 document.getElementById("formTitle").textContent=d.title;
 document.getElementById("formSubtitle").textContent=d.subtitle;
 document.getElementById("formNotice").textContent=type==="certificate"?"Os ficheiros são guardados em armazenamento privado. Formatos aceites: PDF, JPG e PNG. Limite: 15 MB.":type==="holiday"?"O pedido reserva os dias enquanto aguarda decisão do RH. O saldo é calculado em dias úteis.":"O pedido será guardado de forma segura e ficará disponível em «Os meus pedidos» para acompanhar o estado.";
 const painel=document.getElementById("holidayBalance");
 painel.classList.toggle("hidden",type!=="holiday");
 document.getElementById("formFields").innerHTML=d.fields.map(([label,kind,name,required,opts])=>{
  let input=kind==="select"?'<select name="'+name+'" '+(required?'required':'')+'><option value="">Selecione</option>'+opts.map(o=>'<option>'+o+'</option>').join("")+'</select>':kind==="textarea"?'<textarea name="'+name+'" '+(required?'required':'')+'></textarea>':'<input type="'+kind+'" name="'+name+'" '+(required?'required':'')+'>';
  return '<div class="field '+(kind==="textarea"||kind==="file"?"full":"")+'"><label>'+label+(required?' *':'')+'</label>'+input+'</div>';
 }).join("");
 if(type==="absence"||type==="leave"){
  const ficheiro=document.querySelector('#requestForm [name="ficheiro"]');
  if(ficheiro) ficheiro.accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png";
 }
 if(type==="holiday"){
  const inicio=document.querySelector('#requestForm [name="inicio"]');
  const atualizar=()=>carregarSaldoFerias(inicio?.value?Number(inicio.value.slice(0,4)):new Date().getFullYear(),"holidayBalance");
  inicio?.addEventListener("change",atualizar);
  atualizar();
 }
}
document.querySelectorAll("[data-page]").forEach(b=>b.addEventListener("click",()=>showPage(b.dataset.page)));
document.querySelectorAll("[data-open]").forEach(b=>b.addEventListener("click",()=>showPage(b.dataset.open)));
document.querySelectorAll("[data-back]").forEach(b=>b.addEventListener("click",()=>showPage("home")));
document.getElementById("loginForm").addEventListener("submit",async e=>{
  e.preventDefault();
  const matricula = document.getElementById("username").value.trim();
  const password = document.getElementById("password").value;
  const botao = e.currentTarget.querySelector('button[type="submit"]');

  if(!/^\d{1,10}$/.test(matricula)){
    toast("Introduza o número de colaborador.");
    return;
  }

  botao.disabled = true;
  botao.textContent = "A validar acesso...";
  try{
    const emailInterno = matricula + "@rh.coopsintra.pt";
    const {data, error} = await sb.auth.signInWithPassword({
      email: emailInterno,
      password
    });
    if(error || !data.user) throw new Error("Matrícula ou palavra-passe incorreta.");
    await carregarPerfil(data.user);
    document.getElementById("password").value = "";
  }catch(err){
    await sb.auth.signOut();
    toast(err.message || "Não foi possível iniciar sessão.");
  }finally{
    botao.disabled = false;
    botao.textContent = "Entrar na minha área";
  }
});

document.getElementById("logout").addEventListener("click",async()=>{
  pararRealtimePonto();
  if(officeClockTimer){clearInterval(officeClockTimer);officeClockTimer=null;}
  currentProfile=null;
  await sb.auth.signOut();
  document.getElementById("app").classList.add("hidden");
  document.getElementById("login").classList.remove("hidden");
  document.getElementById("username").value = "";
  document.getElementById("password").value = "";
});
document.getElementById("requestForm").addEventListener("submit",enviarPedido);

document.getElementById("rhFilter").addEventListener("change",()=>{carregarPedidosRH();carregarPedidosPontoRH();});
async function carregarPedidosRH(){
 const alvo=document.getElementById("rhRequestsList");
 if(!alvo||!currentProfile||!["rh","superadmin"].includes(currentProfile.perfil))return;
 alvo.innerHTML='<div class="empty">A carregar pedidos...</div>';
 try{
  let q=sb.from("rh_pedidos").select("id,colaborador_id,tipo,data_ocorrencia,data_inicio,data_fim,hora_inicio,hora_fim,motivo,observacoes,estado,resposta_rh,criado_em").order("criado_em",{ascending:false});
  const filtro=document.getElementById("rhFilter").value;if(filtro!=="todos")q=q.eq("estado",filtro);
  const {data:pedidos,error}=await q;if(error)throw error;
  document.getElementById("rhCount").textContent=(pedidos||[]).length+" pedido(s)";
  if(!pedidos?.length){alvo.innerHTML='<div class="empty">Não existem pedidos neste filtro.</div>';return;}
  const ids=[...new Set(pedidos.map(p=>p.colaborador_id))];
  const {data:colabs,error:errCol}=await sb.from("rh_colaboradores").select("id,nome,matricula").in("id",ids);if(errCol)throw errCol;
  const mapa=new Map((colabs||[]).map(x=>[x.id,x]));
  const pedidosDocumento=pedidos.filter(p=>["documento","falta","afastamento"].includes(p.tipo)).map(p=>p.id);
  let documentosRH=[];
  if(pedidosDocumento.length){
   const {data:docs,error:errDocs}=await sb.from("rh_documentos").select("pedido_id,nome_ficheiro,caminho_storage,tipo_documento").in("pedido_id",pedidosDocumento);
   if(errDocs)throw errDocs;
   documentosRH=docs||[];
  }
  const docsPorPedido=new Map();
  documentosRH.forEach(d=>{if(!docsPorPedido.has(d.pedido_id))docsPorPedido.set(d.pedido_id,[]);docsPorPedido.get(d.pedido_id).push(d);});
  alvo.innerHTML=pedidos.map(p=>{
   const pessoa=mapa.get(p.colaborador_id)||{nome:"Colaborador",matricula:""};
   const docsPedido=docsPorPedido.get(p.id)||[];
   const documentosHTML=docsPedido.length?'<div class="document-list"><b>Documento anexado</b>'+docsPedido.map(d=>'<button type="button" class="secondary document-open" data-open-document data-path="'+escaparHTML(d.caminho_storage)+'">Abrir '+escaparHTML(d.nome_ficheiro)+'</button>').join("")+'</div>':(p.tipo==="documento"?'<div class="request-meta">Ainda não existe ficheiro associado a este pedido.</div>':"");
   const estado=["pendente","aprovado","rejeitado"].includes(p.estado)?p.estado:"pendente";
   const editorFerias=p.tipo==="ferias"?'<div class="rh-date-tools"><details class="calendar-menu"><summary aria-label="Mais opções">⋮</summary><div class="calendar-menu-pop"><button type="button" data-open-rh-edit="'+p.id+'">Editar</button><button type="button" class="danger-menu" data-delete-request="'+p.id+'">Eliminar</button></div></details><div class="rh-date-editor hidden" id="rhEditor-'+p.id+'"><label for="inicio-'+p.id+'">Data de início</label><input type="date" id="inicio-'+p.id+'" value="'+escaparHTML(p.data_inicio||"")+'"><label for="fim-'+p.id+'">Data de fim</label><input type="date" id="fim-'+p.id+'" value="'+escaparHTML(p.data_fim||"")+'"><div class="calendar-edit-actions"><button class="secondary" type="button" data-cancel-rh-edit="'+p.id+'">Cancelar</button><button class="primary" type="button" data-save-dates="'+p.id+'">Gravar</button></div></div></div>':"";
   return '<article class="request-card"><div class="request-top"><span class="request-title">'+escaparHTML(nomeTipo(p.tipo))+'</span><span class="status-pill status-'+estado+'">'+escaparHTML(estado)+'</span></div><div class="request-person">'+escaparHTML(pessoa.nome)+' · Matrícula '+escaparHTML(pessoa.matricula)+'</div><div class="request-meta">'+escaparHTML(resumoDatas(p))+(p.hora_inicio?" · "+escaparHTML(p.hora_inicio.slice(0,5)):"")+(p.hora_fim?" – "+escaparHTML(p.hora_fim.slice(0,5)):"")+'</div>'+editorFerias+'<div><b>Motivo:</b> '+escaparHTML(p.motivo)+'</div>'+(p.observacoes?'<div class="request-meta">'+escaparHTML(p.observacoes).replace(/\n/g,"<br>")+'</div>':"")+documentosHTML+'<label for="resposta-'+p.id+'">Resposta / observações para o colaborador</label><textarea class="rh-reply" id="resposta-'+p.id+'" placeholder="Escreva uma resposta (opcional)">'+escaparHTML(p.resposta_rh||"")+'</textarea><div class="rh-actions">'+(estado==="pendente"?'<button class="primary" type="button" data-decide="aprovado" data-id="'+p.id+'">Aprovar</button><button class="secondary" type="button" data-decide="rejeitado" data-id="'+p.id+'">Rejeitar</button>':'<span class="request-meta">Decisão registada</span>')+'</div></article>';
  }).join("");
  ligarBotoesDocumentos(alvo);
  alvo.querySelectorAll("[data-decide]").forEach(btn=>btn.addEventListener("click",()=>decidirPedido(btn.dataset.id,btn.dataset.decide)));
  alvo.querySelectorAll("[data-save]").forEach(btn=>btn.addEventListener("click",()=>guardarResposta(btn.dataset.save)));
  alvo.querySelectorAll("[data-delete-request]").forEach(btn=>btn.addEventListener("click",()=>eliminarPedidoFerias(btn.dataset.deleteRequest)));
  alvo.querySelectorAll("[data-open-rh-edit]").forEach(btn=>btn.addEventListener("click",()=>{
   const id=btn.dataset.openRhEdit;
   document.getElementById("rhEditor-"+id)?.classList.remove("hidden");
   btn.closest("details")?.removeAttribute("open");
  }));
  alvo.querySelectorAll("[data-cancel-rh-edit]").forEach(btn=>btn.addEventListener("click",()=>{
   const id=btn.dataset.cancelRhEdit;
   document.getElementById("rhEditor-"+id)?.classList.add("hidden");
   carregarPedidosRH();
  }));
  alvo.querySelectorAll("[data-save-dates]").forEach(btn=>btn.addEventListener("click",()=>guardarDatasFerias(btn.dataset.saveDates)));
 }catch(e){alvo.innerHTML='<div class="empty">'+escaparHTML(e.message||"Erro ao carregar pedidos.")+'</div>';}
}
async function decidirPedido(id,estado){
 const botao=document.querySelector('[data-decide][data-id="'+id+'"][data-decide="'+estado+'"]');
 const resposta=document.getElementById("resposta-"+id)?.value.trim()||null;
 if(!["aprovado","rejeitado"].includes(estado)){toast("Decisão inválida.");return;}
 if(estado==="rejeitado"&&!resposta){toast("Escreva uma justificação antes de rejeitar o pedido.");document.getElementById("resposta-"+id)?.focus();return;}
 if(botao){botao.disabled=true;botao.textContent="A guardar...";}
 try{
  const {data:{user},error:userError}=await sb.auth.getUser();
  if(userError||!user)throw new Error("A sessão expirou. Saia e entre novamente.");
  const {data,error}=await sb.from("rh_pedidos")
   .update({estado:estado,resposta_rh:resposta,decidido_por:currentProfile.id,decidido_em:new Date().toISOString()})
   .eq("id",id).eq("estado","pendente")
   .select("id,estado").maybeSingle();
  if(error)throw error;
  if(!data)throw new Error("O pedido não foi atualizado. Pode já ter sido decidido ou a sua conta não ter permissão para alterar pedidos. Verifique as políticas de acesso (RLS) da tabela rh_pedidos.");
  toast(estado==="aprovado"?"Pedido aprovado com sucesso.":"Pedido rejeitado com sucesso.");
  await carregarPedidosRH();
 }catch(err){
  toast("Falha ao guardar decisão: "+(err.message||"erro desconhecido"));
  if(botao){botao.disabled=false;botao.textContent=estado==="aprovado"?"Aprovar":"Rejeitar";}
 }
}
async function eliminarPedidoFerias(id){
 if(!["rh","superadmin"].includes(currentProfile?.perfil)){toast("Não tem permissões para eliminar pedidos.");return;}
 if(!confirm("Tem a certeza de que pretende eliminar este pedido de férias? Esta ação não pode ser anulada."))return;
 try{
  const {data,error}=await sb.from("rh_pedidos").delete().eq("id",id).eq("tipo","ferias").select("id").maybeSingle();
  if(error)throw error;
  if(!data)throw new Error("O pedido não foi eliminado. Confirme as permissões de acesso no Supabase.");
  toast("Pedido de férias eliminado.");
  await carregarPedidosRH();
  if(typeof renderCalendarioFerias==="function")await renderCalendarioFerias();
 }catch(err){toast("Falha ao eliminar o pedido: "+(err.message||"erro desconhecido"));}
}

async function guardarDatasFerias(id,origem="rh"){
 const inicio=document.getElementById((origem==="cal"?"calInicio-":"inicio-")+id)?.value;
 const fim=document.getElementById((origem==="cal"?"calFim-":"fim-")+id)?.value;
 const botao=origem==="cal"?document.querySelector('[data-cal-save="'+id+'"]'):document.querySelector('[data-save-dates="'+id+'"]');
 if(!inicio||!fim){toast("Preencha a data de início e a data de fim.");return;}
 if(fim<inicio){toast("A data de fim não pode ser anterior à data de início.");return;}
 if(botao){botao.disabled=true;botao.textContent="A guardar...";}
 try{
  const {data,error}=await sb.from("rh_pedidos")
   .update({data_inicio:inicio,data_fim:fim})
   .eq("id",id).eq("tipo","ferias")
   .select("id,data_inicio,data_fim").maybeSingle();
  if(error)throw error;
  if(!data)throw new Error("Não foi possível alterar as datas. Verifique as permissões do painel RH.");
  toast("Datas do pedido de férias atualizadas. O calendário será atualizado.");
  await carregarPedidosRH();
  if(typeof renderCalendarioFerias==="function")await renderCalendarioFerias();
 }catch(err){
  toast("Falha ao alterar as datas: "+(err.message||"erro desconhecido"));
  if(botao){botao.disabled=false;botao.textContent="Guardar novas datas";}
 }
}
async function guardarResposta(id){
 if(!["rh","superadmin"].includes(currentProfile?.perfil)){toast("Não tem permissões para responder a pedidos.");return;}
 const resposta=document.getElementById("resposta-"+id)?.value.trim()||null;
 try{
  const {data:{user},error:userError}=await sb.auth.getUser();
  if(userError||!user)throw new Error("A sessão expirou. Saia e entre novamente.");
  const {data,error}=await sb.from("rh_pedidos")
   .update({resposta_rh:resposta})
   .eq("id",id)
   .select("id,resposta_rh").maybeSingle();
  if(error)throw error;
  if(!data)throw new Error("Não foi possível guardar a resposta. Confirme se o pedido ainda existe e se tem permissões.");
  toast("Resposta guardada. O pedido mantém o estado atual.");
  await carregarPedidosRH();
 }catch(err){toast("Não foi possível guardar a resposta: "+(err.message||"erro desconhecido"));}
}


function escaparHTML(valor){
  return String(valor ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function dataPT(valor){
  if(!valor) return "—";
  const d = new Date(valor+"T00:00:00");
  return Number.isNaN(d.getTime()) ? valor : new Intl.DateTimeFormat("pt-PT").format(d);
}
function nomeTipo(tipo){
  return ({falta:"Justificação de falta",atraso:"Justificação de atraso",afastamento:"Afastamento",ferias:"Pedido de férias",documento:"Envio de atestado ou documento"})[tipo] || tipo;
}
function resumoDatas(p){
  if(p.tipo==="falta" || p.tipo==="atraso") return dataPT(p.data_ocorrencia);
  if(p.data_inicio && p.data_fim) return dataPT(p.data_inicio)+" a "+dataPT(p.data_fim);
  return dataPT(p.data_inicio || p.data_fim);
}
function camposEdicaoPedido(p){
  const obs=String(p.observacoes||"");
  const periodo=obs.match(/^Período:\s*(.*?)\s*(?:\r?\n|$)/i)?.[1]||"Dia completo";
  const descricao=obs.replace(/^Período:.*?(?:\r?\n|$)/i,"");
  const input=(label,name,type,value,required=true)=>'<div class="field"><label>'+label+'</label><input type="'+type+'" name="'+name+'" value="'+escaparHTML(value||"")+'" '+(required?"required":"")+'></div>';
  const select=(label,name,options,value)=>'<div class="field"><label>'+label+'</label><select name="'+name+'" required>'+options.map(o=>'<option value="'+escaparHTML(o)+'" '+(o===value?"selected":"")+'>'+escaparHTML(o)+'</option>').join("")+'</select></div>';
  const area=(label,name,value)=>'<div class="field full"><label>'+label+'</label><textarea name="'+name+'">'+escaparHTML(value||"")+'</textarea></div>';
  if(p.tipo==="falta") return input("Data da falta","data_ocorrencia","date",p.data_ocorrencia)+select("Período","periodo",["Dia completo","Manhã","Tarde","Outro"],periodo)+select("Motivo","motivo",["D - Dispensa","N - Nojo","d - Doença","B - Baixa","B.S. - Baixa Seguro","L.P. - Licença Paternidade"],p.motivo)+area("Descrição","descricao",descricao);
  if(p.tipo==="atraso") return input("Data","data_ocorrencia","date",p.data_ocorrencia)+input("Hora prevista","hora_inicio","time",p.hora_inicio)+input("Hora efetiva","hora_fim","time",p.hora_fim)+area("Motivo","motivo",p.motivo);
  if(p.tipo==="afastamento") return select("Tipo de afastamento","motivo",["Baixa médica","Licença","Outro"],p.motivo)+input("Data de início","data_inicio","date",p.data_inicio)+input("Data prevista de fim","data_fim","date",p.data_fim,false)+area("Observações","observacoes",obs);
  if(p.tipo==="ferias") return input("Data de início","data_inicio","date",p.data_inicio)+input("Data de fim","data_fim","date",p.data_fim)+area("Observações","observacoes",obs);
  return "";
}
function cartaoPedido(p,permitirAcoes=true){
  const estado = ["pendente","aprovado","rejeitado"].includes(p.estado) ? p.estado : "pendente";
  const acoes=permitirAcoes&&estado==="pendente"&&["falta","atraso","afastamento","ferias"].includes(p.tipo)
    ? '<div class="request-owner-actions"><button type="button" class="secondary" data-open-own-edit="'+p.id+'">Editar pedido</button><button type="button" class="request-cancel-button" data-cancel-own-request="'+p.id+'">Cancelar pedido</button></div><form class="request-edit-panel hidden" data-own-edit-form="'+p.id+'"><div class="request-edit-grid">'+camposEdicaoPedido(p)+'</div><div class="request-edit-actions"><button type="submit" class="primary">Guardar alterações</button><button type="button" class="secondary" data-close-own-edit="'+p.id+'">Cancelar edição</button></div></form>'
    : "";
  return '<article class="request-card"><div class="request-top"><span class="request-title">'+escaparHTML(nomeTipo(p.tipo))+'</span><span class="status-pill status-'+estado+'">'+escaparHTML(estado)+'</span></div><div class="request-meta">'+escaparHTML(resumoDatas(p))+(p.hora_inicio ? " · Hora prevista/início: "+escaparHTML(p.hora_inicio.slice(0,5)) : "")+(p.hora_fim ? " · Hora efetiva/fim: "+escaparHTML(p.hora_fim.slice(0,5)) : "")+'</div><div><b>Motivo:</b> '+escaparHTML(p.motivo)+'</div>'+(p.observacoes?'<div class="request-meta">'+escaparHTML(p.observacoes).replace(/\n/g,"<br>")+'</div>':"")+(p.resposta_rh?'<div class="request-answer"><b>Resposta dos RH:</b> '+escaparHTML(p.resposta_rh)+'</div>':"")+(p.documentos?.length?'<div class="document-list"><b>Documento enviado</b>'+p.documentos.map(d=>'<button type="button" class="secondary document-open" data-open-document data-path="'+escaparHTML(d.caminho_storage)+'">Abrir '+escaparHTML(d.nome_ficheiro)+'</button>').join("")+'</div>':"")+acoes+'</article>';
}
async function guardarEdicaoPedido(id,form){
  const dados=new FormData(form);
  const valor=n=>String(dados.get(n)||"").trim();
  const pedido=(await obterPedidos()).find(p=>String(p.id)===String(id));
  if(!pedido||pedido.estado!=="pendente"){toast("Só é possível editar pedidos pendentes.");return;}
  const alteracoes={};
  if(pedido.tipo==="falta"){
    alteracoes.data_ocorrencia=valor("data_ocorrencia");
    alteracoes.motivo=valor("motivo");
    alteracoes.observacoes="Período: "+valor("periodo")+"\n"+valor("descricao");
  }else if(pedido.tipo==="atraso"){
    alteracoes.data_ocorrencia=valor("data_ocorrencia");
    alteracoes.hora_inicio=valor("hora_inicio")||null;
    alteracoes.hora_fim=valor("hora_fim")||null;
    alteracoes.motivo=valor("motivo");
  }else if(pedido.tipo==="afastamento"){
    alteracoes.data_inicio=valor("data_inicio");
    alteracoes.data_fim=valor("data_fim")||null;
    alteracoes.motivo=valor("motivo");
    alteracoes.observacoes=valor("observacoes")||null;
  }else if(pedido.tipo==="ferias"){
    alteracoes.data_inicio=valor("data_inicio");
    alteracoes.data_fim=valor("data_fim");
    alteracoes.observacoes=valor("observacoes")||null;
  }else return;
  if(alteracoes.data_inicio&&alteracoes.data_fim&&alteracoes.data_fim<alteracoes.data_inicio){toast("A data de fim não pode ser anterior à data de início.");return;}
  const botao=form.querySelector('button[type="submit"]');
  botao.disabled=true;botao.textContent="A guardar...";
  try{
    const {data,error}=await sb.from("rh_pedidos").update(alteracoes)
      .eq("id",id).eq("colaborador_id",currentProfile.id).eq("estado","pendente")
      .select("id").maybeSingle();
    if(error)throw error;
    if(!data)throw new Error("O pedido não foi alterado. Confirme se continua pendente e se pertence à sua conta.");
    toast("Pedido atualizado com sucesso.");
    await carregarPedidos();
    await carregarPedidosRecentes();
  }catch(err){
    toast("Não foi possível guardar as alterações: "+(err.message||"erro desconhecido"));
    botao.disabled=false;botao.textContent="Guardar alterações";
  }
}
async function cancelarPedidoProprio(id){
  if(!confirm("Tem a certeza de que pretende cancelar este pedido pendente? Esta ação não pode ser anulada."))return;
  try{
    const {data:docs,error:docsError}=await sb.from("rh_documentos").select("id,caminho_storage").eq("pedido_id",id);
    if(docsError)throw docsError;
    const caminhos=(docs||[]).map(d=>d.caminho_storage).filter(Boolean);
    if(caminhos.length){
      const {error:storageError}=await sb.storage.from("rh-documentos").remove(caminhos);
      if(storageError)throw new Error("Não foi possível remover o anexo: "+storageError.message);
    }
    if(docs?.length){
      const {error:metaError}=await sb.from("rh_documentos").delete().eq("pedido_id",id);
      if(metaError)throw new Error("Não foi possível limpar o registo do anexo: "+metaError.message);
    }
    const {data,error}=await sb.from("rh_pedidos").delete()
      .eq("id",id).eq("colaborador_id",currentProfile.id).eq("estado","pendente")
      .select("id").maybeSingle();
    if(error)throw error;
    if(!data)throw new Error("O pedido não foi cancelado. Confirme se continua pendente.");
    toast("Pedido cancelado com sucesso.");
    await carregarPedidos();
    await carregarPedidosRecentes();
  }catch(err){toast("Não foi possível cancelar o pedido: "+(err.message||"erro desconhecido"));}
}
async function obterPedidos(){
  if(!currentProfile) return [];
  const {data,error} = await sb.from("rh_pedidos")
    .select("id,tipo,data_ocorrencia,data_inicio,data_fim,hora_inicio,hora_fim,motivo,observacoes,estado,resposta_rh,criado_em")
    .eq("colaborador_id",currentProfile.id)
    .order("criado_em",{ascending:false});
  if(error) throw new Error("Não foi possível carregar os pedidos. "+error.message);
  const pedidos=data||[];
  const idsDocumentos=pedidos.filter(p=>["documento","falta","afastamento"].includes(p.tipo)).map(p=>p.id);
  if(idsDocumentos.length){
    const {data:docs,error:errDocs}=await sb.from("rh_documentos").select("pedido_id,nome_ficheiro,caminho_storage,tipo_documento").in("pedido_id",idsDocumentos);
    if(errDocs)throw new Error("Não foi possível consultar os documentos. "+errDocs.message);
    const porPedido=new Map();
    (docs||[]).forEach(d=>{if(!porPedido.has(d.pedido_id))porPedido.set(d.pedido_id,[]);porPedido.get(d.pedido_id).push(d);});
    pedidos.forEach(p=>{p.documentos=porPedido.get(p.id)||[];});
  }
  return pedidos;
}
async function carregarPedidos(){
  const alvo=document.getElementById("requestsList");
  if(!alvo) return;
  alvo.innerHTML='<div class="empty">A carregar pedidos...</div>';
  try{
    const pedidos=await obterPedidos();
    alvo.innerHTML=pedidos.length?pedidos.map(p=>cartaoPedido(p,true)).join(""):'<div class="empty">Ainda não submeteu pedidos.</div>';
    alvo.insertAdjacentHTML("beforeend",'<div class="section own-point-requests"><div class="sectionhead"><div><h3>Pedidos de acerto de ponto</h3><small>Pedidos de alteração de marcações enviados ao RH.</small></div></div><div id="ownPointRequests" class="request-list"><div class="empty">A carregar pedidos de ponto...</div></div></div>');
    await carregarPedidosPontoProprios();
    ligarBotoesDocumentos(alvo);
    alvo.querySelectorAll("[data-open-own-edit]").forEach(btn=>btn.addEventListener("click",()=>{
      const form=alvo.querySelector('[data-own-edit-form="'+btn.dataset.openOwnEdit+'"]');
      form?.classList.remove("hidden");
      btn.disabled=true;
    }));
    alvo.querySelectorAll("[data-close-own-edit]").forEach(btn=>btn.addEventListener("click",()=>carregarPedidos()));
    alvo.querySelectorAll("[data-own-edit-form]").forEach(form=>form.addEventListener("submit",e=>{
      e.preventDefault();guardarEdicaoPedido(form.dataset.ownEditForm,form);
    }));
    alvo.querySelectorAll("[data-cancel-own-request]").forEach(btn=>btn.addEventListener("click",()=>cancelarPedidoProprio(btn.dataset.cancelOwnRequest)));
  }catch(e){alvo.innerHTML='<div class="empty">'+escaparHTML(e.message)+'</div>';}
}
async function carregarPedidosRecentes(){
  const alvo=document.getElementById("recentRequests");
  if(!alvo || !currentProfile) return;
  try{
    const pedidos=(await obterPedidos()).slice(0,3);
    alvo.innerHTML=pedidos.length?pedidos.map(p=>cartaoPedido(p,false)).join(""):'<div class="empty">Ainda não existem pedidos para apresentar.</div>';
    ligarBotoesDocumentos(alvo);
  }catch(e){alvo.innerHTML='<div class="empty">'+escaparHTML(e.message)+'</div>';}
}
async function validarAssinaturaDocumento(file){
  const bytes=new Uint8Array(await file.slice(0,8).arrayBuffer());
  if(file.type==="application/pdf")return String.fromCharCode(...bytes.slice(0,5))==="%PDF-";
  if(file.type==="image/jpeg")return bytes[0]===0xFF&&bytes[1]===0xD8&&bytes[2]===0xFF;
  if(file.type==="image/png")return bytes.length>=8&&bytes[0]===0x89&&bytes[1]===0x50&&bytes[2]===0x4E&&bytes[3]===0x47&&bytes[4]===0x0D&&bytes[5]===0x0A&&bytes[6]===0x1A&&bytes[7]===0x0A;
  return false;
}
function nomeSeguroFicheiro(nome){
  const limpo=String(nome||"documento").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-zA-Z0-9._-]+/g,"_").replace(/_+/g,"_").replace(/^[_\.]+|[_\.]+$/g,"").slice(0,120);
  return limpo||"documento";
}
async function abrirDocumentoPrivado(caminho){
  const janela=window.open("about:blank","_blank");
  try{
    const {data,error}=await sb.storage.from("rh-documentos").createSignedUrl(caminho,120);
    if(error)throw error;
    if(!data?.signedUrl)throw new Error("Não foi possível criar o acesso temporário.");
    if(janela)janela.location.href=data.signedUrl;
    else window.location.href=data.signedUrl;
  }catch(err){
    if(janela)janela.close();
    toast("Não foi possível abrir o documento: "+(err.message||"erro desconhecido"));
  }
}
function ligarBotoesDocumentos(alvo){
  alvo.querySelectorAll("[data-open-document]").forEach(btn=>btn.addEventListener("click",()=>{
    if(btn.dataset.path)abrirDocumentoPrivado(btn.dataset.path);
  }));
}
async function enviarPedido(e){
  e.preventDefault();
  if(!currentProfile){toast("A sessão expirou. Entre novamente.");return;}
  const form=e.currentTarget;
  const dados=new FormData(form);
  const valor=n=>String(dados.get(n)||"").trim();
  const tipo=currentPage;
  const payload={colaborador_id:currentProfile.id,tipo,motivo:"",estado:"pendente"};
  let ficheiro=null;
  let tipoDocumento=null;
  if(tipo==="absence"){
    payload.tipo="falta";
    payload.data_ocorrencia=valor("date");
    payload.motivo=valor("motivo");
    payload.observacoes="Período: "+valor("periodo")+"\n"+valor("descricao");
    ficheiro=dados.get("ficheiro");
    tipoDocumento="comprovativo";
  }else if(tipo==="late"){
    payload.tipo="atraso";
    payload.data_ocorrencia=valor("date");
    payload.hora_inicio=valor("hora_prevista")||null;
    payload.hora_fim=valor("hora_real")||null;
    payload.motivo=valor("motivo");
  }else if(tipo==="leave"){
    payload.tipo="afastamento";
    payload.data_inicio=valor("inicio");
    payload.data_fim=valor("fim")||null;
    payload.motivo=valor("tipo");
    payload.observacoes=valor("observacoes")||null;
    ficheiro=dados.get("ficheiro");
    tipoDocumento="comprovativo";
  }else if(tipo==="holiday"){
    payload.tipo="ferias";
    payload.data_inicio=valor("inicio");
    payload.data_fim=valor("fim");
    payload.motivo="Pedido de férias";
    payload.observacoes=valor("observacoes")||null;
  }else{
    toast("Este tipo de pedido ainda não está disponível.");
    return;
  }
  if(ficheiro&&ficheiro.size){
    if(ficheiro.size>15*1024*1024){toast("O ficheiro excede o limite de 15 MB.");return;}
    if(!["application/pdf","image/jpeg","image/png"].includes(ficheiro.type)||!(await validarAssinaturaDocumento(ficheiro))){toast("Ficheiro inválido. Envie um PDF, JPG ou PNG válido.");return;}
  }else if(tipo==="absence"){
    ficheiro=null;
  }
  if((tipo==="holiday"||tipo==="leave")&&payload.data_inicio&&payload.data_fim&&payload.data_fim<payload.data_inicio){
    toast("A data de fim não pode ser anterior à data de início.");
    return;
  }
  const botao=form.querySelector('button[type="submit"]');
  botao.disabled=true;botao.textContent=ficheiro?"A enviar documento...":"A enviar...";
  try{
    if(ficheiro){
      const {data:{user},error:userError}=await sb.auth.getUser();
      if(userError||!user)throw new Error("A sessão expirou. Entre novamente.");
      const {data:pedido,error:pedidoError}=await sb.from("rh_pedidos").insert(payload).select("id").single();
      if(pedidoError)throw pedidoError;
      const nomeFicheiro=nomeSeguroFicheiro(ficheiro.name);
      const caminho=user.id+"/"+pedido.id+"/"+nomeFicheiro;
      const {error:uploadError}=await sb.storage.from("rh-documentos").upload(caminho,ficheiro,{cacheControl:"3600",contentType:ficheiro.type,upsert:false});
      if(uploadError)throw new Error("O pedido foi criado, mas o ficheiro não foi enviado. Contacte os Recursos Humanos e indique que o envio ficou incompleto. "+uploadError.message);
      const {error:metaError}=await sb.from("rh_documentos").insert({
        pedido_id:pedido.id,
        colaborador_id:currentProfile.id,
        tipo_documento:tipoDocumento,
        nome_ficheiro:nomeFicheiro,
        caminho_storage:caminho
      });
      if(metaError)throw new Error("O ficheiro foi carregado, mas não foi possível registar os seus dados. Contacte os Recursos Humanos. "+metaError.message);
      toast(tipo==="absence"?"Justificação de falta enviada com anexo. Estado: Pendente.":"Afastamento enviado com anexo. Estado: Pendente.");
    }else{
      const {error}=await sb.from("rh_pedidos").insert(payload);
      if(error)throw error;
      toast("Pedido enviado e guardado com sucesso. Estado: Pendente.");
    }
    form.reset();
    if(tipo==="holiday") await carregarSaldoFerias(Number(payload.data_inicio.slice(0,4)),"holidayBalance");
    await carregarPedidosRecentes();
    showPage("requests");
  }catch(err){
    toast("Não foi possível concluir o envio: "+(err.message||"erro desconhecido"));
  }finally{
    botao.disabled=false;botao.textContent="Enviar pedido";
  }
}


async function carregarSaldoFerias(ano,alvoId){
 const alvo=document.getElementById(alvoId);
 if(!alvo||!currentProfile)return;
 alvo.textContent="A consultar saldo de férias de "+ano+"...";
 try{
  const {data,error}=await sb.rpc("rh_saldo_ferias",{p_ano:ano});
  if(error)throw error;
  const s=data?.[0];
  if(!s)throw new Error("Não foi possível obter o saldo.");
  alvo.innerHTML='<div class="holiday-balance-heading"><span class="balance-icon">✦</span><div><strong>O meu saldo de férias</strong><small>Direito anual · '+ano+'</small></div></div><div class="holiday-balance-body"><div class="balance-remaining"><strong>'+s.dias_disponiveis+'</strong><span>dias restantes</span></div><div class="balance-stats"><div><small>Dias atribuídos</small><strong>'+s.dias_atribuidos+'</strong></div><div><small>Já gozados</small><strong>'+s.dias_gozados+'</strong></div><div><small>Por aprovar</small><strong>'+s.dias_pendentes+'</strong></div></div></div><p class="balance-footnote">Os pedidos pendentes ficam reservados até decisão dos Recursos Humanos.</p>';
 }catch(err){alvo.textContent="Não foi possível consultar o saldo: "+(err.message||"erro desconhecido");}
}

function intervaloColide(a,b,c,d){return a<=d&&c<=b;}
let selectedCalendarMonth=null;
async function renderCalendarioFerias(){
 const ano=Number(document.getElementById("calendarYear")?.value||2027);
 const calendario=document.getElementById("annualCalendar");
 const lista=document.getElementById("calendarPeriodList");
 const contador=document.getElementById("calendarPeriodCount");
 const areaFerias=["rh","superadmin"].includes(currentProfile?.perfil)?"Escritório, Lojas e Armazém":(currentProfile?.departamento==="Loja"?"Lojas":currentProfile?.departamento==="Armazem"?"Armazém":"Escritório");
 document.getElementById("calendarTitle").textContent="Calendário de férias — "+areaFerias;
 document.getElementById("calendarSubtitle").textContent=areaFerias==="Escritório, Lojas e Armazém"?"Consulta e gestão dos dois calendários.":"A consultar os pedidos de férias da área "+areaFerias+".";
 document.getElementById("calendarAreaNotice").textContent=areaFerias==="Escritório, Lojas e Armazém"?"Como RH/Superadmin, pode consultar os períodos do Escritório, de todas as Lojas e do Armazém.":"Este calendário apresenta apenas os pedidos pendentes e aprovados da área "+areaFerias+".";
 calendario.innerHTML='<div class="empty">A carregar pedidos de férias...</div>';
 lista.innerHTML='<div class="empty">A carregar períodos...</div>';
 try{
  const {data,error}=await sb.rpc("rh_calendario_ferias",{p_ano:ano});
  if(error)throw error;
  const eventos=(data||[]).map((e,i)=>({
   id:e.pedido_id||String(i),nome:e.colaborador||"Colaborador",
   inicio:String(e.data_inicio).slice(0,10),fim:String(e.data_fim).slice(0,10),estado:e.estado
  })).filter(e=>e.inicio&&e.fim);
  const meses=["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
  const dias=["Seg","Ter","Qua","Qui","Sex","Sáb","Dom"];
  const montarDias=(mi,detalhado)=>{
   const primeiro=new Date(ano,mi,1),deslocamento=detalhado?primeiro.getDay():(primeiro.getDay()+6)%7,total=new Date(ano,mi+1,0).getDate();
   let html="";
   for(let vazio=0;vazio<deslocamento;vazio++)html+=detalhado?'<div class="calendar-date-cell blank"></div>':'<span class="calendar-day blank"></span>';
   for(let dia=1;dia<=total;dia++){
    const iso=ano+"-"+String(mi+1).padStart(2,"0")+"-"+String(dia).padStart(2,"0");
    const ativos=eventos.filter(e=>e.inicio<=iso&&e.fim>=iso);
    const conflito=ativos.length>1;
    const classe=conflito?"conflict":ativos.some(e=>e.estado==="pendente")?"pending":ativos.length?"approved":"";
    if(detalhado){
     const nomes=ativos.slice(0,3).map(e=>'<span class="date-event '+(conflito?"conflict":e.estado==="pendente"?"pending":"")+'" title="'+escaparHTML(e.nome+" · "+(e.estado==="aprovado"?"Aprovado":"Pendente"))+'">'+escaparHTML(e.nome)+'</span>').join("")+(ativos.length>3?'<span class="date-event date-event-more">+'+(ativos.length-3)+' mais</span>':"");
     html+='<div class="calendar-date-cell"><div class="date-number">'+dia+'</div>'+nomes+'</div>';
    }else html+='<span class="calendar-day '+classe+'" title="'+escaparHTML(ativos.map(e=>e.nome).join(" / "))+'">'+dia+'</span>';
   }
   return html;
  };
  if(selectedCalendarMonth===null){
   calendario.classList.add("annual-calendar");
   calendario.classList.remove("month-mode");
   calendario.innerHTML=meses.map((nomeMes,mi)=>'<button type="button" class="month-card" data-calendar-month="'+mi+'"><h3>'+nomeMes+'</h3><div class="month-grid">'+dias.map(d=>'<b>'+d+'</b>').join("")+montarDias(mi,false)+'</div></button>').join("");
   calendario.querySelectorAll("[data-calendar-month]").forEach(btn=>btn.addEventListener("click",()=>{
    selectedCalendarMonth=Number(btn.dataset.calendarMonth);
    renderCalendarioFerias();
   }));
  }else{
   // Vista mensal: remover grelha anual (3/4 colunas) que esmagava as células em pilares
   calendario.classList.remove("annual-calendar");
   calendario.classList.add("month-mode");
   const mi=selectedCalendarMonth;
   const diasMes=["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"];
   calendario.innerHTML='<div class="calendar-month-toolbar"><button type="button" id="calendarBackYear">← Ver os 12 meses</button><div class="calendar-month-heading"><span>PLANEAMENTO MENSAL</span><strong>'+meses[mi]+' '+ano+'</strong></div><div class="calendar-month-arrows"><button type="button" id="calendarPrevMonth" aria-label="Mês anterior" '+(mi===0?'disabled':'')+'>‹</button><button type="button" id="calendarNextMonth" aria-label="Mês seguinte" '+(mi===11?'disabled':'')+'>›</button></div></div><div class="calendar-month-scroll"><div class="calendar-month-view">'+diasMes.map(d=>'<div class="weekday">'+d+'</div>').join("")+montarDias(mi,true)+'</div></div>';
   document.getElementById("calendarBackYear").addEventListener("click",()=>{selectedCalendarMonth=null;renderCalendarioFerias()});
   document.getElementById("calendarPrevMonth").addEventListener("click",()=>{if(selectedCalendarMonth>0){selectedCalendarMonth--;renderCalendarioFerias()}});
   document.getElementById("calendarNextMonth").addEventListener("click",()=>{if(selectedCalendarMonth<11){selectedCalendarMonth++;renderCalendarioFerias()}});
  }
  const formatar=v=>new Intl.DateTimeFormat("pt-PT",{day:"2-digit",month:"short"}).format(new Date(v+"T00:00:00"));
  const eventosVisiveis=selectedCalendarMonth===null?eventos:eventos.filter(e=>e.inicio<=ano+"-"+String(selectedCalendarMonth+1).padStart(2,"0")+"-"+String(new Date(ano,selectedCalendarMonth+1,0).getDate()).padStart(2,"0")&&e.fim>=ano+"-"+String(selectedCalendarMonth+1).padStart(2,"0")+"-01");
  const ordenados=[...eventosVisiveis].sort((a,b)=>a.inicio.localeCompare(b.inicio));
  contador.textContent=ordenados.length+" período(s)"+(selectedCalendarMonth===null?" no ano":" em "+meses[selectedCalendarMonth]);
  if(!ordenados.length){
   lista.innerHTML='<div class="empty">Ainda não existem pedidos de férias pendentes ou aprovados para '+(selectedCalendarMonth===null?ano:meses[selectedCalendarMonth]+" de "+ano)+'.</div>';
   return;
  }
  lista.innerHTML=ordenados.map(e=>{
   const conflito=eventos.some(o=>o.id!==e.id&&intervaloColide(e.inicio,e.fim,o.inicio,o.fim));
   const estado=conflito?"conflito":e.estado;
   const textoEstado=conflito?"Sobreposição":e.estado==="aprovado"?"Aprovado":"Pendente";
   const editorEquipa=["rh","superadmin"].includes(currentProfile?.perfil)?'<div class="calendar-tools"><details class="calendar-menu"><summary aria-label="Mais opções">⋮</summary><div class="calendar-menu-pop"><button type="button" data-open-cal-edit="'+e.id+'">Editar</button><button type="button" class="danger-menu" data-delete-request="'+e.id+'">Eliminar</button></div></details><div class="calendar-edit hidden" id="calEditor-'+e.id+'"><label for="calInicio-'+e.id+'">Data de início</label><input type="date" id="calInicio-'+e.id+'" value="'+escaparHTML(e.inicio)+'"><label for="calFim-'+e.id+'">Data de fim</label><input type="date" id="calFim-'+e.id+'" value="'+escaparHTML(e.fim)+'"><div class="calendar-edit-actions"><button class="secondary" type="button" data-cancel-cal-edit="'+e.id+'">Cancelar</button><button class="primary" type="button" data-cal-save="'+e.id+'">Gravar</button></div></div></div>':"";
   return '<article class="calendar-period"><div class="period-date"><strong>'+formatar(e.inicio)+' — '+formatar(e.fim)+'</strong><small>'+escaparHTML(e.nome)+'</small></div><span class="status-pill status-'+(estado==="conflito"?"rejeitado":estado)+'">'+textoEstado+'</span>'+editorEquipa+'</article>';
  }).join("");
  lista.querySelectorAll("[data-delete-request]").forEach(btn=>btn.addEventListener("click",()=>eliminarPedidoFerias(btn.dataset.deleteRequest)));
  lista.querySelectorAll("[data-open-cal-edit]").forEach(btn=>btn.addEventListener("click",()=>{
   const id=btn.dataset.openCalEdit;
   document.getElementById("calEditor-"+id)?.classList.remove("hidden");
   btn.closest("details")?.removeAttribute("open");
  }));
  lista.querySelectorAll("[data-cancel-cal-edit]").forEach(btn=>btn.addEventListener("click",()=>{
   const id=btn.dataset.cancelCalEdit;
   document.getElementById("calEditor-"+id)?.classList.add("hidden");
   renderCalendarioFerias();
  }));
  lista.querySelectorAll("[data-cal-save]").forEach(btn=>btn.addEventListener("click",()=>guardarDatasFerias(btn.dataset.calSave,"cal")));
 }catch(err){
  console.error("Calendário de férias:",err);
  calendario.innerHTML='<div class="empty">Não foi possível carregar o calendário. Confirme se o script de ligação do calendário foi executado no Supabase.</div>';
  lista.innerHTML='<div class="empty">'+escaparHTML(err.message||"Erro ao consultar os pedidos.")+'</div>';
  contador.textContent="Indisponível";
 }
}
document.getElementById("calendarYear")?.addEventListener("change",()=>{selectedCalendarMonth=null;renderCalendarioFerias()});


async function carregarGestaoFerias(){
 const painel=document.getElementById("rhHolidayAdmin");
 if(!painel||!["rh","superadmin"].includes(currentProfile?.perfil))return;
 const seletor=document.getElementById("rhHolidayEmployee");
 const ano=document.getElementById("rhHolidayYear");
 if(!ano.options.length){
  const atual=new Date().getFullYear();
  ano.innerHTML=[atual-1,atual,atual+1,atual+2].map(a=>'<option value="'+a+'" '+(a===atual?'selected':'')+'>'+a+'</option>').join("");
 }
 seletor.innerHTML='<option value="">A carregar colaboradores...</option>';
 try{
  const {data,error}=await sb.from("rh_colaboradores").select("id,nome,matricula,departamento").eq("ativo",true).order("nome",{ascending:true});
  if(error)throw error;
  seletor.innerHTML='<option value="">Selecione um colaborador</option>'+(data||[]).map(c=>'<option value="'+c.id+'">'+escaparHTML(c.nome)+' · '+escaparHTML(c.matricula||"")+' · '+escaparHTML(c.departamento||"")+'</option>').join("");
  await carregarHistoricoAcrescimosFerias();
 }catch(err){
  seletor.innerHTML='<option value="">Não foi possível carregar colaboradores</option>';
  document.getElementById("rhHolidayHistory").innerHTML='<div class="empty">'+escaparHTML(err.message||"Erro ao carregar.")+'</div>';
 }
}
async function carregarHistoricoAcrescimosFerias(){
 const alvo=document.getElementById("rhHolidayHistory");
 if(!alvo||!["rh","superadmin"].includes(currentProfile?.perfil))return;
 alvo.innerHTML='<div class="empty">A carregar histórico...</div>';
 try{
  const {data:registos,error}=await sb.from("rh_ferias_acrescimos").select("id,colaborador_id,ano,dias_adicionados,motivo,autorizado_por,criado_em").order("criado_em",{ascending:false}).limit(100);
  if(error)throw error;
  if(!registos?.length){alvo.innerHTML='<div class="empty">Ainda não existem acréscimos de dias registados.</div>';return;}
  const ids=[...new Set(registos.flatMap(x=>[x.colaborador_id,x.autorizado_por]))];
  const {data:pessoas,error:errPessoas}=await sb.from("rh_colaboradores").select("id,nome").in("id",ids);
  if(errPessoas)throw errPessoas;
  const mapa=new Map((pessoas||[]).map(p=>[p.id,p.nome]));
  alvo.innerHTML=registos.map(x=>{
   const data=new Date(x.criado_em);
   const quando=Number.isNaN(data.getTime())?"":new Intl.DateTimeFormat("pt-PT",{dateStyle:"short",timeStyle:"short"}).format(data);
   return '<article class="rh-holiday-history-item"><div class="rh-holiday-history-main"><strong>'+escaparHTML(mapa.get(x.colaborador_id)||"Colaborador")+'</strong><small>Ano '+x.ano+' · '+escaparHTML(quando)+'</small><p>'+escaparHTML(x.motivo)+'</p><small>Autorizado por: '+escaparHTML(mapa.get(x.autorizado_por)||"Equipa RH")+'</small></div><span class="rh-holiday-days">+'+x.dias_adicionados+' dias</span></article>';
  }).join("");
 }catch(err){alvo.innerHTML='<div class="empty">Não foi possível consultar o histórico: '+escaparHTML(err.message||"erro")+'</div>';}
}
document.getElementById("rhHolidayAddForm")?.addEventListener("submit",async e=>{
 e.preventDefault();
 if(!["rh","superadmin"].includes(currentProfile?.perfil)){toast("Sem autorização para alterar saldos.");return;}
 const colaborador=document.getElementById("rhHolidayEmployee").value;
 const ano=Number(document.getElementById("rhHolidayYear").value);
 const dias=Number(document.getElementById("rhHolidayDays").value);
 const motivo=document.getElementById("rhHolidayReason").value.trim();
 const botao=document.getElementById("rhHolidayAddButton");
 if(!colaborador||!Number.isInteger(ano)||!Number.isInteger(dias)||dias<1||dias>365||!motivo){toast("Preencha todos os campos corretamente.");return;}
 botao.disabled=true;botao.textContent="A registar...";
 try{
  const {data,error}=await sb.rpc("rh_adicionar_dias_ferias",{p_colaborador_id:colaborador,p_ano:ano,p_dias:dias,p_motivo:motivo});
  if(error)throw error;
  const resultado=data?.[0];
  if(!resultado)throw new Error("A operação não devolveu a confirmação do saldo.");
  document.getElementById("rhHolidayResult").innerHTML='<div class="rh-holiday-success">Acréscimo registado. Novo saldo atribuído: <strong>'+resultado.saldo_atualizado+' dias</strong>.</div>';
  document.getElementById("rhHolidayDays").value="";
  document.getElementById("rhHolidayReason").value="";
  await carregarHistoricoAcrescimosFerias();
 }catch(err){
  document.getElementById("rhHolidayResult").innerHTML='<div class="rh-holiday-error">Não foi possível acrescentar os dias: '+escaparHTML(err.message||"erro desconhecido")+'</div>';
 }finally{botao.disabled=false;botao.textContent="Adicionar dias ao saldo";}
});
document.getElementById("rhHolidayRefresh")?.addEventListener("click",carregarHistoricoAcrescimosFerias);


/* =====================================================
   AJUSTE DE PONTO — consulta ZKBio e pedidos RH
   ===================================================== */
function dataLocalISO(d=new Date()){
 const y=d.getFullYear(),m=String(d.getMonth()+1).padStart(2,"0"),day=String(d.getDate()).padStart(2,"0");
 return y+"-"+m+"-"+day;
}
function mesAtualISO(){return dataLocalISO().slice(0,7);}
function horaPonto(v){
 if(!v)return "—";
 const d=new Date(v);
 return Number.isNaN(d.getTime())?"—":new Intl.DateTimeFormat("pt-PT",{hour:"2-digit",minute:"2-digit"}).format(d);
}
function dataPonto(v){
 if(!v)return "—";
 const d=new Date(v+"T00:00:00");
 return Number.isNaN(d.getTime())?v:new Intl.DateTimeFormat("pt-PT",{dateStyle:"full"}).format(d);
}
function estadoPonto(e){
 return e==="aprovado"?"Aprovado":e==="rejeitado"?"Rejeitado":"Pendente";
}
let colaboradoresPontoCache=[];

async function carregarFiltroColaboradoresPonto(){
 const equipa=["rh","superadmin"].includes(currentProfile?.perfil);
 const campo=document.getElementById("attendanceEmployeeWrap");
 const select=document.getElementById("attendanceEmployee");
 if(!campo||!select)return;
 campo.classList.toggle("hidden",!equipa);
 if(!equipa)return;
 const selecionado=select.value;
 try{
  const {data,error}=await sb.from("rh_colaboradores")
   .select("id,nome,matricula,departamento")
   .eq("ativo",true).order("nome",{ascending:true});
  if(error)throw error;
  colaboradoresPontoCache=data||[];
  select.innerHTML='<option value="">Todos os colaboradores</option>'+colaboradoresPontoCache.map(c=>'<option value="'+escaparHTML(c.id)+'">'+escaparHTML(c.nome)+' · '+escaparHTML(c.matricula)+'</option>').join("");
  if(selecionado&&colaboradoresPontoCache.some(c=>c.id===selecionado))select.value=selecionado;
 }catch(err){
  select.innerHTML='<option value="">Não foi possível carregar colaboradores</option>';
  toast("Não foi possível carregar a lista de colaboradores: "+(err.message||"erro"));
 }
}

function descricaoEstadoPonto(registo){
 const estado=String(registo.punch_state??"");
 if(estado==="255")return "Estado desconhecido (255)";
 if(registo.punch_state_display&&registo.punch_state_display!=="Desconhecido")return registo.punch_state_display;
 if(estado==="0")return "Check In";
 if(estado==="1")return "Check Out";
 return registo.punch_state_display|| (estado? "Estado "+estado : "Marcação");
}

function nomeBatidaPonto(slot){
 return ({entrada:"Entrada",saida_almoco:"Saída para almoço",entrada_almoco:"Regresso do almoço",saida:"Saída"})[slot]||slot;
}
function mesAnteriorPonto(mes,delta){
 const p=mes.split("-").map(Number),d=new Date(p[0],p[1]-1+delta,1);
 return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");
}

function feriadosCoopsintra(ano){
 const feriados=new Map([
  [ano+"-01-01","Ano Novo"],
  [ano+"-04-25","Dia da Liberdade"],
  [ano+"-05-01","Dia do Trabalhador"],
  [ano+"-06-10","Dia de Portugal"],
  [ano+"-06-29","São Pedro · Feriado municipal de Sintra"],
  [ano+"-08-15","Assunção de Nossa Senhora"],
  [ano+"-10-05","Implantação da República"],
  [ano+"-11-01","Dia de Todos os Santos"],
  [ano+"-12-01","Restauração da Independência"],
  [ano+"-12-08","Imaculada Conceição"],
  [ano+"-12-25","Natal"]
 ]);
 // Cálculo gregoriano da Páscoa: Sexta-feira Santa e Corpo de Deus.
 const a=ano%19,b=Math.floor(ano/100),c=ano%100,d=Math.floor(b/4),e=b%4;
 const f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3);
 const h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4;
 const l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451);
 const mes=Math.floor((h+l-7*m+114)/31),dia=((h+l-7*m+114)%31)+1;
 const pascoa=new Date(ano,mes-1,dia);
 const iso=data=>data.getFullYear()+"-"+String(data.getMonth()+1).padStart(2,"0")+"-"+String(data.getDate()).padStart(2,"0");
 const sexta=new Date(pascoa);sexta.setDate(sexta.getDate()-2);
 const corpo=new Date(pascoa);corpo.setDate(corpo.getDate()+60);
 feriados.set(iso(sexta),"Sexta-feira Santa");
 feriados.set(iso(corpo),"Corpo de Deus");
 return feriados;
}
function diaDescansoCoopsintra(data,departamento){
 const partes=String(data||'').split('-').map(Number);
 if(partes.length!==3||partes.some(n=>!Number.isFinite(n)))return false;
 const semana=new Date(partes[0],partes[1]-1,partes[2]).getDay();
 const setor=String(departamento||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 const loja=setor.includes('loja');
 // Todas as unidades descansam ao domingo; apenas as lojas trabalham ao sábado.
 return semana===0||(semana===6&&!loja);
}

function renderNavegacaoMesPonto(){
 const select=document.getElementById("attendanceMonthSelect"),input=document.getElementById("attendanceMonth");
 if(!select||!input)return;
 const atual=mesAtualISO(),selecionado=input.value||atual;
 const meses=Array.from({length:13},(_,i)=>mesAnteriorPonto(atual,-i));
 select.innerHTML=meses.map(m=>{
  const [a,n]=m.split("-").map(Number);
  const nome=new Intl.DateTimeFormat("pt-PT",{month:"long",year:"numeric"}).format(new Date(a,n-1,1));
  return '<option value="'+m+'">'+escaparHTML(nome)+(m===atual?" · Mês vigente":"")+'</option>';
 }).join("");
 select.value=selecionado;
 select.onchange=()=>{
  input.value=select.value;
  carregarMarcacoesPonto();
 };
}
async function carregarAjustePonto(){
 if(String(currentProfile?.departamento||"").toLowerCase().includes("escrit")){await carregarHorarioEscritorio();await atualizarBotoesBatidaDigital();}
 const mes=document.getElementById("attendanceMonth");
 if(!mes)return;
 if(!mes.value)mes.value=mesAtualISO();
 renderNavegacaoMesPonto();
 await carregarMarcacoesPonto();
}
async function carregarMarcacoesPonto(){
 const alvo=document.getElementById("attendanceList"),resumo=document.getElementById("attendanceSummary");
 if(!alvo||!currentProfile)return;
 const mes=document.getElementById("attendanceMonth").value||mesAtualISO();
 const inicio=mes+"-01",[ano,numero]=mes.split("-").map(Number);
 const fim=dataLocalISO(new Date(ano,numero,0)),atual=mes===mesAtualISO();
 alvo.innerHTML='<div class="empty">A carregar a sua folha de ponto...</div>';
 if(resumo)resumo.innerHTML="";
 try{
  const registos=[];
  for(let off=0;off<10000;off+=1000){
   const {data,error}=await sb.from("rh_ponto_marcacoes")
    .select("id,colaborador_id,punch_time,punch_state,punch_state_display,terminal,terminal_alias")
    .eq("colaborador_id",currentProfile.id)
    .gte("punch_time",inicio+"T00:00:00").lte("punch_time",fim+"T23:59:59")
    .order("punch_time",{ascending:true}).order("id",{ascending:true}).range(off,off+999);
   if(error)throw error;
   registos.push(...(data||[]));if(!data||data.length<1000)break;
  }
  const {data:digitais,error:erroDigitais}=await sb.from("rh_ponto_digitais").select("id,colaborador_id,data_ponto,batida,marcado_em,origem").eq("colaborador_id",currentProfile.id).gte("data_ponto",inicio).lte("data_ponto",fim).order("marcado_em",{ascending:true});
  if(erroDigitais)throw erroDigitais;
  (digitais||[]).forEach(d=>registos.push({id:d.id,punch_time:d.marcado_em,origem:"digital",terminal_alias:"Marcação digital",batida:d.batida}));
  const {data:pedidos,error:erroPedidos}=await sb.from("rh_ponto_pedidos")
   .select("id,data_marcacao,marcacao_id,tipo_ajuste,batida,hora_original,hora_solicitada,hora_pretendida,motivo,estado,criado_em")
   .eq("colaborador_id",currentProfile.id).gte("data_marcacao",inicio).lte("data_marcacao",fim)
   .order("criado_em",{ascending:true});
  if(erroPedidos)throw erroPedidos;
  const ajustes=pedidos||[],porDia=new Map();
  registos.forEach(r=>{const dia=String(r.punch_time).slice(0,10);if(!porDia.has(dia))porDia.set(dia,[]);porDia.get(dia).push(r);});
  const aprovados=new Map(),pendentes=new Map();
  ajustes.forEach(p=>{
   const k=p.data_marcacao+"|"+(p.batida||p.tipo_ajuste);
   if(p.estado==="aprovado")aprovados.set(k,p);
   if(p.estado==="pendente")pendentes.set(k,p);
  });
  const totalDias=new Date(ano,numero,0).getDate(),linhas=[],feriados=feriadosCoopsintra(ano);
  let completos=0,semBatidas=0;
  for(let diaNum=1;diaNum<=totalDias;diaNum++){
   const dia=mes+"-"+String(diaNum).padStart(2,"0"),feriado=feriados.get(dia)||null,descanso=diaDescansoCoopsintra(dia,currentProfile.departamento),lista=(porDia.get(dia)||[]).slice().sort((a,b)=>String(a.punch_time).localeCompare(String(b.punch_time)));
   const distintas=[];
   lista.forEach(p=>{const ultima=distintas[distintas.length-1];if(!ultima||Date.parse(p.punch_time)-Date.parse(ultima.punch_time)>60000)distintas.push(p);});
   // Feriados e dias de descanso do setor não contam como dias sem marcações.
   if(!feriado&&!descanso&&!lista.length&&!ajustes.some(p=>p.data_marcacao===dia&&p.estado==="aprovado"))semBatidas++;
   // Um acerto aprovado passa a ser uma marca efetiva na sua hora real.
   // Se corrigiu uma marca existente, substitui a original; se foi esquecimento,
   // acrescenta a nova marca e ordena todas cronologicamente.
   const efetivas=distintas.map(p=>({hora:horaPonto(p.punch_time),original:p,aprovado:null}));
   ajustes.filter(p=>p.data_marcacao===dia&&p.estado==="aprovado").forEach(p=>{
    if(p.marcacao_id){
     const idx=efetivas.findIndex(m=>String(m.original?.id)===String(p.marcacao_id));
     if(idx>=0)efetivas.splice(idx,1);
    }
    const horaAjustada=(p.hora_pretendida||p.hora_solicitada||"").slice(0,5);
    if(horaAjustada)efetivas.push({hora:horaAjustada,original:null,aprovado:p});
   });
   efetivas.sort((a,b)=>a.hora.localeCompare(b.hora));
   const setorAtual=String(currentProfile.departamento||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
   const sabadoLoja=new Date(ano,numero-1,diaNum).getDay()===6&&setorAtual.includes("loja");
   // Ao sábado, as lojas têm apenas entrada e saída, sem batidas de almoço.
   const slots=sabadoLoja?["entrada","saida"]:["entrada","saida_almoco","entrada_almoco","saida"];
   const marcacoes=slots.map((slot,i)=>efetivas[sabadoLoja&&slot==="saida"?efetivas.length-1:i]||null);
   const valores=marcacoes.map(m=>m?.hora||"");
   if(valores.length&&valores.every(Boolean))completos++;
   const diaSemana=new Intl.DateTimeFormat("pt-PT",{weekday:"short"}).format(new Date(ano,numero-1,diaNum));
   linhas.push({dia,slots,marcacoes,valores,diaSemana,feriado,descanso,temMarcacoes:lista.length>0,diaComAcerto:ajustes.some(p=>p.data_marcacao===dia&&p.estado==="aprovado"),aprovados,pendentes});
  }
  if(resumo)resumo.innerHTML=
   '<div class="attendance-stat"><strong>'+completos+'</strong><span>Dias completos</span></div>'+
   '<div class="attendance-stat"><strong>'+semBatidas+'</strong><span>Dias sem marcações</span></div>'+
   '<div class="attendance-stat"><strong>'+ajustes.filter(p=>p.estado==="pendente").length+'</strong><span>Acertos pendentes</span></div>';
  alvo.innerHTML='<div class="attendance-table-wrap"><table class="attendance-digital-table"><thead><tr><th>Dia</th><th>Entrada</th><th>Saída almoço</th><th>Regresso</th><th>Saída</th></tr></thead><tbody>'+
   linhas.map(r=>'<tr class="'+(r.dia===dataLocalISO(new Date())?"today":"")+(r.feriado?" holiday":r.descanso?" rest-day":"")+'"><td><strong>'+Number(r.dia.slice(8,10))+'</strong><small>'+escaparHTML(r.diaSemana)+'</small>'+(r.feriado?'<small class="attendance-day-note">'+escaparHTML(r.feriado)+'</small>':r.descanso?'<small class="attendance-day-note">Descanso</small>':"")+'</td>'+ 
    r.slots.map((slot,i)=>{
     const k=r.dia+"|"+slot,pending=r.pendentes.get(k),marcacao=r.marcacoes[i],approved=marcacao?.aprovado,valor=r.valores[i];
     const estado=pending?'<small class="attendance-cell-status pending">A aguardar RH</small>':approved?'<small class="attendance-cell-status approved">Acerto aprovado</small>':valor?'<small class="attendance-cell-status">'+(marcacao?.original?.origem==="digital"?"Digital":"ZKBio")+'</small>':(r.feriado&&!r.temMarcacoes&&!r.diaComAcerto)?'<small class="attendance-cell-status holiday">Feriado</small>':(r.descanso&&!r.temMarcacoes&&!r.diaComAcerto)?'<small class="attendance-cell-status holiday">Descanso</small>':'<small class="attendance-cell-status missing">Por preencher</small>';
     const diaSemTrabalho=(r.feriado||r.descanso)&&!r.temMarcacoes&&!r.diaComAcerto;
     const botao=atual&&!diaSemTrabalho?'<button type="button" class="attendance-cell-edit" data-attendance-request="1" data-date="'+r.dia+'" data-slot="'+slot+'" data-time="'+escaparHTML(valor)+'" data-mark-id="'+escaparHTML(marcacao?.original?.id||"")+'" '+(pending?"disabled":"")+'>'+(pending?"Pendente":"Pedir acerto")+'</button>':'';
     const celula='<td><strong class="'+(!valor?"missing-time":"")+'">'+escaparHTML(valor||"—")+'</strong>'+estado+botao+'</td>';
     return r.slots.length===2&&slot==="saida"?'<td colspan="2"><small class="attendance-day-note">Sem pausa de almoço</small></td>'+celula:celula;
    }).join("")+'</tr>').join("")+
   '</tbody></table></div><p class="attendance-footnote">'+(atual?"Pode pedir a correção das batidas previstas para cada dia. Ao sábado, as lojas têm apenas entrada e saída. O RH analisa o pedido; a marcação original do ZKBio permanece guardada.":"Mês de consulta. Os pedidos de correção só podem ser enviados no mês vigente.")+'</p>';
  alvo.querySelectorAll("[data-attendance-request]").forEach(b=>b.addEventListener("click",()=>abrirPedidoAjustePonto(b.dataset.markId,b.dataset.date,b.dataset.time,b.dataset.slot)));
 }catch(err){
  alvo.innerHTML='<div class="empty">Não foi possível carregar a sua folha: '+escaparHTML(err.message||"erro")+'</div>';
  if(resumo)resumo.innerHTML="";
 }
}
async function abrirPedidoAjustePonto(marcacaoId,data,hora,slot){
 const modal=document.createElement("div");
 modal.className="attendance-modal-backdrop";
 modal.setAttribute("role","presentation");
 modal.innerHTML='<form class="attendance-modal" role="dialog" aria-modal="true" aria-labelledby="attendanceModalTitle"><div class="attendance-modal-header"><div><span class="attendance-modal-kicker">PONTO DIGITAL</span><h3 id="attendanceModalTitle">Pedir acerto</h3></div><button type="button" class="attendance-modal-close" aria-label="Fechar janela" title="Fechar" data-modal-close>×</button></div><p class="attendance-modal-context">'+dataPonto(data)+' · '+escaparHTML(nomeBatidaPonto(slot))+'</p><div class="field"><label>Hora correta</label><input type="time" name="hora_solicitada" required value="'+escaparHTML(hora||"")+'"></div><div class="field"><label>Justificação <span class="required-mark">*</span></label><textarea name="motivo" rows="3" maxlength="1000" required placeholder="Explique brevemente o motivo do acerto"></textarea></div><div class="attendance-modal-feedback" aria-live="polite"></div><div class="attendance-modal-actions"><button type="button" class="secondary" data-modal-close>Cancelar</button><button type="submit" class="primary">Enviar pedido</button></div></form>';
 document.body.appendChild(modal);
 const form=modal.querySelector("form");
 const close=()=>{document.removeEventListener("keydown",fecharEsc);modal.remove();};
 const fecharEsc=e=>{if(e.key==="Escape")close();};
 modal.querySelectorAll("[data-modal-close]").forEach(b=>b.addEventListener("click",close));
 modal.addEventListener("click",e=>{if(e.target===modal)close();});
 document.addEventListener("keydown",fecharEsc);
 form.querySelector('[name="hora_solicitada"]').focus();
 form.addEventListener("submit",async e=>{
  e.preventDefault();
  const d=new FormData(form),btn=form.querySelector('[type="submit"]');
  const horaSolicitada=String(d.get("hora_solicitada")||"").trim();
  const motivo=String(d.get("motivo")||"").trim();
  const feedback=form.querySelector(".attendance-modal-feedback");
  if(!horaSolicitada||!motivo){feedback.textContent="Preencha a hora correta e a justificação.";return;}
  if(!currentProfile?.id){feedback.textContent="A sessão expirou. Entre novamente na sua conta.";return;}
  btn.disabled=true;btn.textContent="A enviar...";
  feedback.textContent="";
  try{
   const tipoAjuste=(slot==="saida_almoco"||slot==="entrada_almoco")?"pausa":slot;
   const {error}=await sb.from("rh_ponto_pedidos").insert({
    colaborador_id:currentProfile.id,
    marcacao_id:marcacaoId||null,
    data_ponto:data,
    data_marcacao:data,
    tipo_ajuste:tipoAjuste,
    batida:slot,
    hora_original:hora||null,
    hora_pretendida:horaSolicitada,
    hora_solicitada:horaSolicitada,
    motivo
   });
   if(error)throw error;
   close();
   toast("Pedido enviado aos Recursos Humanos. Consulte o estado em «Os meus pedidos».");
   if(currentPage==="requests")await carregarPedidos();
   await carregarMarcacoesPonto();
  }catch(err){
   const detalhe=[err.message,err.details,err.hint].filter(Boolean).join(" — ");
   feedback.textContent="Não foi possível enviar o pedido: "+(detalhe||"erro desconhecido");
   btn.disabled=false;btn.textContent="Enviar pedido";
  }
 });
}

async function carregarHorarioEscritorio(){
 const resumo=document.getElementById("officeScheduleSummary"),form=document.getElementById("rhOfficeScheduleForm");
 if(!resumo&&!form)return;
 try{
  const {data,error}=await sb.from("rh_ponto_horario_escritorio").select("entrada,saida_almoco,entrada_almoco,saida").eq("id",true).maybeSingle();
  if(error)throw error;
  const horarioBase=data||{entrada:"09:00",saida_almoco:"13:00",entrada_almoco:"14:00",saida:"18:00"};
  const matricula=String(currentProfile?.matricula||"").replace(/^0+/,"");
  const horarioEspecial=["10","55","96"].includes(matricula)
   ?{entrada:"09:00",saida_almoco:"12:30",entrada_almoco:"14:00",saida:"18:00"}
   :horarioBase;
  if(resumo)resumo.innerHTML='<div><span>Entrada</span><strong>'+escaparHTML(String(horarioEspecial.entrada).slice(0,5))+'</strong></div><div><span>Saída almoço</span><strong>'+escaparHTML(String(horarioEspecial.saida_almoco).slice(0,5))+'</strong></div><div><span>Regresso</span><strong>'+escaparHTML(String(horarioEspecial.entrada_almoco).slice(0,5))+'</strong></div><div><span>Saída</span><strong>'+escaparHTML(String(horarioEspecial.saida).slice(0,5))+'</strong></div>';
  if(form){
   document.getElementById("rhOfficeEntrada").value=String(horarioBase.entrada).slice(0,5);
   document.getElementById("rhOfficeSaidaAlmoco").value=String(horarioBase.saida_almoco).slice(0,5);
   document.getElementById("rhOfficeEntradaAlmoco").value=String(horarioBase.entrada_almoco).slice(0,5);
   document.getElementById("rhOfficeSaida").value=String(horarioBase.saida).slice(0,5);
  }
 }catch(err){if(resumo)resumo.innerHTML='<p>Não foi possível carregar o horário. Confirme se a atualização SQL do Ponto Digital foi aplicada.</p>';const f=document.getElementById("rhOfficeScheduleFeedback");if(f)f.textContent=err.message||"Erro ao consultar horário.";}
}
async function guardarHorarioEscritorio(e){
 e.preventDefault();if(!["rh","superadmin"].includes(currentProfile?.perfil))return;
 const btn=document.getElementById("rhOfficeScheduleSave"),feedback=document.getElementById("rhOfficeScheduleFeedback");
 const entrada=document.getElementById("rhOfficeEntrada").value,saidaAlmoco=document.getElementById("rhOfficeSaidaAlmoco").value,entradaAlmoco=document.getElementById("rhOfficeEntradaAlmoco").value,saida=document.getElementById("rhOfficeSaida").value;
 if(!entrada||!saidaAlmoco||!entradaAlmoco||!saida){feedback.textContent="Preencha os quatro horários.";return;}
 btn.disabled=true;feedback.textContent="A guardar...";
 try{const {data:{user},error:userError}=await sb.auth.getUser();if(userError||!user)throw new Error("Sessão expirada.");const {error}=await sb.from("rh_ponto_horario_escritorio").upsert({id:true,entrada,saida_almoco:saidaAlmoco,entrada_almoco:entradaAlmoco,saida,atualizado_por:user.id,atualizado_em:new Date().toISOString()},{onConflict:"id"});if(error)throw error;feedback.textContent="Horário guardado com sucesso.";await carregarHorarioEscritorio();}
 catch(err){feedback.textContent="Não foi possível guardar: "+(err.message||"erro");}finally{btn.disabled=false;}
}
function iniciarRelogioEscritorio(){
  const alvo=document.getElementById("officeClockTime");if(!alvo)return;
  const atualizar=()=>{alvo.textContent=new Intl.DateTimeFormat("pt-PT",{hour:"2-digit",minute:"2-digit",second:"2-digit"}).format(new Date());};
  atualizar();if(officeClockTimer)clearInterval(officeClockTimer);officeClockTimer=setInterval(atualizar,1000);
}
async function atualizarBotoesBatidaDigital(){
  const area=document.getElementById("officePunchButtons");if(!area||!currentProfile?.id)return;const hoje=dataLocalISO(new Date());
  try{
   const [{data:digital,error:ed},{data:zk,error:ez}]=await Promise.all([sb.from("rh_ponto_digitais").select("batida,marcado_em").eq("colaborador_id",currentProfile.id).eq("data_ponto",hoje),sb.from("rh_ponto_marcacoes").select("id,punch_time").eq("colaborador_id",currentProfile.id).gte("punch_time",hoje+"T00:00:00").lte("punch_time",hoje+"T23:59:59").order("punch_time",{ascending:true})]);
   if(ed)throw ed;if(ez)throw ez;const registos=new Map((digital||[]).map(x=>[x.batida,x])),fisicas=[];
   (zk||[]).forEach(x=>{const t=Date.parse(x.punch_time);if(!fisicas.length||t-Date.parse(fisicas[fisicas.length-1].punch_time)>60000)fisicas.push(x);});
   const slots=["entrada","saida_almoco","entrada_almoco","saida"],total=fisicas.length+(digital||[]).length;
   area.querySelectorAll("[data-office-punch]").forEach(b=>{
    const slot=b.dataset.officePunch,idx=slots.indexOf(slot),registo=registos.get(slot),ocupada=!!registo||idx!==total;
    const hora=b.querySelector(".office-punch-time");if(hora)hora.textContent=registo?horaPonto(registo.marcado_em):"A aguardar";
    b.disabled=ocupada;b.classList.toggle("is-done",!!registo);
    b.setAttribute("aria-label",(b.querySelector(".office-punch-label")?.textContent||"Batida")+(registo?" registada às "+horaPonto(registo.marcado_em):""));
   });
  }catch(err){area.querySelectorAll("button").forEach(b=>b.disabled=true);toast("Não foi possível consultar as marcações digitais: "+(err.message||"erro"));}
}
async function registarBatidaDigital(slot,btn){
  if(!String(currentProfile?.departamento||"").toLowerCase().includes("escrit")){toast("A marcação digital está disponível apenas para o Escritório.");return;}
  if(!["entrada","saida_almoco","entrada_almoco","saida"].includes(slot))return;btn.disabled=true;
  try{const {error}=await sb.from("rh_ponto_digitais").insert({colaborador_id:currentProfile.id,data_ponto:dataLocalISO(new Date()),batida:slot,origem:"digital"});if(error)throw error;toast("Marcação digital registada às "+new Intl.DateTimeFormat("pt-PT",{hour:"2-digit",minute:"2-digit",second:"2-digit"}).format(new Date())+".");await Promise.all([carregarMarcacoesPonto(),atualizarBotoesBatidaDigital()]);}
  catch(err){toast("Não foi possível registar a marcação: "+(err.message||"erro"));btn.disabled=false;}
}

async function carregarPedidosPontoProprios(){
 const alvo=document.getElementById("ownPointRequests");
 if(!alvo||!currentProfile)return;
 try{
  const {data,error}=await sb.from("rh_ponto_pedidos").select("id,data_marcacao,tipo_ajuste,batida,hora_original,hora_solicitada,hora_pretendida,motivo,estado,resposta_rh,criado_em").eq("colaborador_id",currentProfile.id).order("criado_em",{ascending:false}).limit(100);
  if(error)throw error;
  alvo.innerHTML=!data?.length?'<div class="empty">Ainda não existem pedidos de acerto.</div>':data.map(p=>'<article class="attendance-request"><div><strong>'+dataPonto(p.data_marcacao)+' · '+escaparHTML(nomeBatidaPonto(p.batida||p.tipo_ajuste))+'</strong><p>'+escaparHTML(p.motivo)+'</p><small>Original: '+escaparHTML(p.hora_original||"—")+' · Solicitada: '+escaparHTML(p.hora_pretendida||p.hora_solicitada||"—")+'</small>'+(p.resposta_rh?'<p>Resposta RH: '+escaparHTML(p.resposta_rh)+'</p>':"")+'</div><span class="status-pill status-'+p.estado+'">'+estadoPonto(p.estado)+'</span></article>').join("");
 }catch(err){alvo.innerHTML='<div class="empty">Erro ao consultar pedidos: '+escaparHTML(err.message||"erro")+'</div>';}
}
async function carregarPedidosPontoRH(){
 const alvo=document.getElementById("rhPontoRequests");
 if(!alvo||!["rh","superadmin"].includes(currentProfile?.perfil))return;
 try{
  let consulta=sb.from("rh_ponto_pedidos").select("id,colaborador_id,data_marcacao,tipo_ajuste,batida,hora_original,hora_solicitada,hora_pretendida,motivo,estado,resposta_rh,criado_em").order("criado_em",{ascending:false}).limit(200);
  const filtro=document.getElementById("rhFilter")?.value||"pendente";if(filtro!=="todos")consulta=consulta.eq("estado",filtro);
  const {data,error}=await consulta;
  if(error)throw error;
  if(!data?.length){alvo.innerHTML='<div class="empty">Não existem pedidos de acerto.</div>';return;}
  const ids=[...new Set(data.map(p=>p.colaborador_id))];
  const {data:pessoas,error:errP}=await sb.from("rh_colaboradores").select("id,nome,matricula").in("id",ids);
  if(errP)throw errP;
  const mapa=new Map((pessoas||[]).map(c=>[c.id,c]));
  alvo.innerHTML=data.map(p=>{
   const pessoa=mapa.get(p.colaborador_id)||{};
   const acoes=p.estado==="pendente"?'<div class="attendance-rh-actions"><textarea rows="2" maxlength="1000" placeholder="Resposta (opcional)" data-rh-response="'+p.id+'"></textarea><button type="button" class="primary" data-rh-decision="aprovado" data-id="'+p.id+'">Aprovar acerto</button><button type="button" class="secondary" data-rh-decision="rejeitado" data-id="'+p.id+'">Rejeitar</button></div>':"";
   return '<article class="attendance-request"><div><strong>'+escaparHTML(pessoa.nome||"Colaborador")+' · Matrícula '+escaparHTML(pessoa.matricula||"")+'</strong><p>'+dataPonto(p.data_marcacao)+' · '+escaparHTML(nomeBatidaPonto(p.batida||p.tipo_ajuste))+'</p><small>Hora registada: '+escaparHTML(p.hora_original||"—")+' · Hora pedida: <b>'+escaparHTML(p.hora_pretendida||p.hora_solicitada||"—")+'</b></small><p>Justificação: '+escaparHTML(p.motivo)+'</p>'+(p.resposta_rh?'<p>Resposta RH: '+escaparHTML(p.resposta_rh)+'</p>':"")+acoes+'</div><span class="status-pill status-'+p.estado+'">'+estadoPonto(p.estado)+'</span></article>';
  }).join("");
  alvo.querySelectorAll("[data-rh-decision]").forEach(b=>b.addEventListener("click",()=>decidirAjustePonto(b.dataset.id,b.dataset.rhDecision)));
 }catch(err){alvo.innerHTML='<div class="empty">Erro ao consultar pedidos RH: '+escaparHTML(err.message||"erro")+'</div>';}
}
async function decidirAjustePonto(id,estado){
 if(!["rh","superadmin"].includes(currentProfile?.perfil))return;
 const resposta=document.querySelector('[data-rh-response="'+id+'"]')?.value.trim()||null;
 if(estado==="rejeitado"&&!resposta){toast("Indique o motivo da rejeição.");return;}
 try{
  const {data:{user},error:userError}=await sb.auth.getUser();if(userError||!user)throw new Error("Sessão expirada.");
  const {data,error}=await sb.from("rh_ponto_pedidos").update({estado,decidido_por:user.id,decidido_em:new Date().toISOString(),resposta_rh:resposta}).eq("id",id).eq("estado","pendente").select("id").maybeSingle();
  if(error)throw error;if(!data)throw new Error("O pedido já foi analisado ou não pode ser alterado.");
  toast(estado==="aprovado"?"Acerto aprovado. A alteração será mostrada na folha do colaborador.":"Pedido rejeitado.");
  await carregarPedidosPontoRH();
  if(currentPage==="requests")await carregarPedidos();
 }catch(err){toast("Não foi possível guardar a decisão: "+(err.message||"erro"));}
}
document.getElementById("attendanceMonth")?.addEventListener("change",()=>{renderNavegacaoMesPonto();carregarMarcacoesPonto();});
document.getElementById("attendanceRefresh")?.addEventListener("click",carregarAjustePonto);
document.getElementById("rhPontoRefresh")?.addEventListener("click",carregarPedidosPontoRH);
document.getElementById("officePunchButtons")?.addEventListener("click",e=>{const btn=e.target.closest("[data-office-punch]");if(btn)registarBatidaDigital(btn.dataset.officePunch,btn);});
document.getElementById("rhOfficeScheduleForm")?.addEventListener("submit",guardarHorarioEscritorio);

function toast(msg){const t=document.createElement("div");t.className="toast";t.textContent=msg;document.body.appendChild(t);setTimeout(()=>t.remove(),4500)}
document.getElementById("today").textContent=new Intl.DateTimeFormat("pt-PT",{dateStyle:"long"}).format(new Date());
restaurarSessao();
