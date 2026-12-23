// Funcionalidades da aplicação RH-Coopsintra.
const sb = window.sb;

const labels={home:"Início",attendance:"Ajuste de Ponto",calendar:"Calendário de férias",absence:"Justificar falta",late:"Justificar atraso",certificate:"Enviar atestado",leave:"Registar afastamento",holiday:"Pedir férias",requests:"Os meus pedidos"};
const definitions={
absence:{title:"Justificação de falta",subtitle:"Indique o dia ou período da ausência e o motivo. Se tiver um comprovativo, pode anexá-lo.",fields:[["Data da falta","date","date",true],["Período","select","periodo",true,["Dia completo","Manhã","Tarde","Outro"]],["Motivo","select","motivo",true,["D - Dispensa","N - Nojo","d - Doença","B - Baixa","B.S. - Baixa Seguro","L.P. - Licença Paternidade"]],["Descrição","textarea","descricao",true],["Anexo de justificação (opcional)","file","ficheiro",false]]},
late:{title:"Justificação de atraso",subtitle:"Registe a data, hora e motivo do atraso.",fields:[["Data","date","date",true],["Hora de entrada prevista","time","hora_prevista",true],["Hora de entrada efetiva","time","hora_real",true],["Motivo","textarea","motivo",true]]},
leave:{title:"Registo de afastamento",subtitle:"Comunique o período de afastamento e, se necessário, anexe o comprovativo.",fields:[["Tipo de afastamento","select","tipo",true,["Baixa médica","Licença","Outro"]],["Data de início","date","inicio",true],["Data prevista de fim","date","fim",false],["Observações","textarea","observacoes",false],["Anexo de justificação (opcional)","file","ficheiro",false]]},
holiday:{title:"Pedido de férias",subtitle:"Indique as datas pretendidas. O pedido será analisado pelo RH.",fields:[["Data de início","date","inicio",true],["Data de fim","date","fim",true],["Observações","textarea","observacoes",false]]}
};
let currentPage="home";
let currentProfile=null;

function mostrarAplicacao(perfil){
  currentProfile = perfil;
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

function showPage(page){if(page==="rh"&&!["rh","superadmin"].includes(currentProfile?.perfil)){toast("Não tem permissões para aceder a esta área.");return;}currentPage=page;document.querySelectorAll('[id^="page-"]').forEach(x=>x.classList.add("hidden"));document.getElementById("page-"+(page==="home"?"home":page==="requests"?"requests":page==="rh"?"rh":page==="calendar"?"calendar":page==="attendance"?"attendance":"form")).classList.remove("hidden");document.getElementById("crumb").textContent=page==="rh"?"Gestão de pedidos RH":labels[page]||"Novo pedido";document.querySelectorAll(".nav button").forEach(b=>b.classList.toggle("active",b.dataset.page===page));if(definitions[page])renderForm(page);if(page==="attendance")carregarAjustePonto();if(page==="requests")carregarPedidos();if(page==="home")carregarPedidosRecentes();if(page==="rh"){carregarPedidosRH();carregarGestaoFerias();}if(page==="calendar")renderCalendarioFerias();window.scrollTo(0,0)}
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
  await sb.auth.signOut();
  document.getElementById("app").classList.add("hidden");
  document.getElementById("login").classList.remove("hidden");
  document.getElementById("username").value = "";
  document.getElementById("password").value = "";
});
document.getElementById("requestForm").addEventListener("submit",enviarPedido);

document.getElementById("rhFilter").addEventListener("change",carregarPedidosRH);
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
   return '<article class="request-card"><div class="request-top"><span class="request-title">'+escaparHTML(nomeTipo(p.tipo))+'</span><span class="status-pill status-'+estado+'">'+escaparHTML(estado)+'</span></div><div class="request-person">'+escaparHTML(pessoa.nome)+' · Matrícula '+escaparHTML(pessoa.matricula)+'</div><div class="request-meta">'+escaparHTML(resumoDatas(p))+(p.hora_inicio?" · "+escaparHTML(p.hora_inicio.slice(0,5)):"")+(p.hora_fim?" – "+escaparHTML(p.hora_fim.slice(0,5)):"")+'</div>'+editorFerias+'<div><b>Motivo:</b> '+escaparHTML(p.motivo)+'</div>'+(p.observacoes?'<div class="request-meta">'+escaparHTML(p.observacoes).replace(/\n/g,"<br>")+'</div>':"")+documentosHTML+'<label for="resposta-'+p.id+'">Resposta / observações para o colaborador</label><textarea class="rh-reply" id="resposta-'+p.id+'" placeholder="Escreva uma resposta (opcional)">'+escaparHTML(p.resposta_rh||"")+'</textarea><div class="rh-actions">'+(estado==="pendente"?'<button class="primary" type="button" data-decide="aprovado" data-id="'+p.id+'">Aprovar</button><button class="secondary" type="button" data-decide="rejeitado" data-id="'+p.id+'">Rejeitar</button>':'<button class="secondary" type="button" data-save="'+p.id+'">Guardar resposta</button>')+'</div></article>';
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
   .update({data_inicio:inicio,data_fim:fim,decidido_por:currentProfile.id,decidido_em:new Date().toISOString()})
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
 const resposta=document.getElementById("resposta-"+id)?.value.trim()||null;
 const {data:{user}}=await sb.auth.getUser();
 const {error}=await sb.from("rh_pedidos").update({resposta_rh:resposta,decidido_por:currentProfile.id,decidido_em:new Date().toISOString()}).eq("id",id);
 if(error){toast("Não foi possível guardar a resposta: "+error.message);return;}
 toast("Resposta guardada.");carregarPedidosRH();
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

async function carregarAjustePonto(){
 const mes=document.getElementById("attendanceMonth");
 if(!mes)return;
 if(!mes.value)mes.value=mesAtualISO();
 const equipa=["rh","superadmin"].includes(currentProfile?.perfil);
 document.getElementById("attendanceRhPanel")?.classList.toggle("hidden",!equipa);
 await carregarFiltroColaboradoresPonto();
 await Promise.all([carregarMarcacoesPonto(),carregarPedidosPontoProprios(),equipa?carregarPedidosPontoRH():Promise.resolve(),equipa?carregarFolhaFechoPonto():Promise.resolve()]);
}

async function carregarMarcacoesPonto(){
 const alvo=document.getElementById("attendanceList");
 const resumo=document.getElementById("attendanceSummary");
 if(!alvo||!currentProfile)return;
 const mes=document.getElementById("attendanceMonth").value||mesAtualISO();
 const inicio=mes+"-01";
 const [ano,numero]=mes.split("-").map(Number);
 const fim=dataLocalISO(new Date(ano,numero,0));
 const equipa=["rh","superadmin"].includes(currentProfile.perfil);
 const colaboradorSelecionado=equipa?document.getElementById("attendanceEmployee")?.value||"":"";
 alvo.innerHTML='<div class="empty">A carregar marcações...</div>';
 if(resumo)resumo.innerHTML="";
 try{
  const obterPagina=async(de,ate)=>{
   let q=sb.from("rh_ponto_marcacoes")
    .select("id,colaborador_id,emp_code,punch_time,punch_state,punch_state_display,verify_type,verify_type_display,terminal,terminal_alias")
    .gte("punch_time",inicio+"T00:00:00")
    .lte("punch_time",fim+"T23:59:59")
    .order("punch_time",{ascending:true})
    .order("id",{ascending:true})
    .range(de,ate);
   if(!equipa)q=q.eq("colaborador_id",currentProfile.id);
   else if(colaboradorSelecionado)q=q.eq("colaborador_id",colaboradorSelecionado);
   return q;
  };
  const registos=[];
  for(let offset=0;offset<10000;offset+=1000){
   const {data,error}=await obterPagina(offset,offset+999);
   if(error)throw error;
   registos.push(...(data||[]));
   if(!data||data.length<1000)break;
  }
  if(!registos.length){
   if(resumo)resumo.innerHTML='<div class="attendance-stat"><strong>0</strong><span>Marcações no período</span></div>';
   alvo.innerHTML='<div class="empty">Não existem marcações importadas para este mês ou para o colaborador selecionado.</div>';
   return;
  }
  const atual=mes===mesAtualISO();
  const ids=[...new Set(registos.map(r=>r.colaborador_id).filter(Boolean))];
  let pessoas=colaboradoresPontoCache;
  if(equipa&&ids.some(id=>!pessoas.some(c=>c.id===id))){
   const {data:p,error:pe}=await sb.from("rh_colaboradores").select("id,nome,matricula,departamento").in("id",ids);
   if(pe)throw pe;
   pessoas=[...pessoas,...(p||[])];
  }
  const mapaPessoas=new Map(pessoas.map(c=>[c.id,c]));
  const dias=new Set(registos.map(r=>String(r.punch_time).slice(0,10)));
  const desconhecidos=registos.filter(r=>String(r.punch_state??"")==="255").length;
  if(resumo)resumo.innerHTML=
   '<div class="attendance-stat"><strong>'+registos.length+'</strong><span>Marcações</span></div>'+
   '<div class="attendance-stat"><strong>'+dias.size+'</strong><span>Dias com registos</span></div>'+
   '<div class="attendance-stat"><strong>'+desconhecidos+'</strong><span>Estados desconhecidos</span></div>';
  const porDia=new Map();
  registos.forEach(r=>{const dia=String(r.punch_time).slice(0,10);if(!porDia.has(dia))porDia.set(dia,[]);porDia.get(dia).push(r)});
  alvo.innerHTML=[...porDia.entries()].map(([dia,lista])=>
   '<article class="attendance-day"><div class="attendance-day-head"><strong>'+dataPonto(dia)+'</strong><span>'+lista.length+' marcação(ões)</span></div><div class="attendance-punches">'+
   lista.map(r=>{
    const pessoa=mapaPessoas.get(r.colaborador_id);
    const identificacao=equipa&&pessoa?'<small>'+escaparHTML(pessoa.nome)+' · Matrícula '+escaparHTML(pessoa.matricula)+'</small>':"";
    const terminal=r.terminal_alias||r.terminal||"";
    const estado=descricaoEstadoPonto(r);
    return '<div class="attendance-punch"><div><strong>'+horaPonto(r.punch_time)+'</strong>'+identificacao+'<small>'+escaparHTML(estado)+(terminal?' · '+escaparHTML(terminal):"")+'</small></div>'+
     (atual&&!equipa?'<button type="button" class="secondary" data-attendance-request="'+escaparHTML(r.id)+'" data-date="'+dia+'" data-time="'+horaPonto(r.punch_time)+'">Solicitar ajuste</button>':'<span class="attendance-readonly">'+(equipa?'Registo original':'Consulta')+'</span>')+'</div>';
   }).join("")+'</div></article>'
  ).join("");
  alvo.querySelectorAll("[data-attendance-request]").forEach(b=>b.addEventListener("click",()=>abrirPedidoAjustePonto(b.dataset.attendanceRequest,b.dataset.date,b.dataset.time)));
 }catch(err){
  alvo.innerHTML='<div class="empty">Não foi possível carregar as marcações: '+escaparHTML(err.message||"erro")+'</div>';
  if(resumo)resumo.innerHTML="";
 }
}
async function abrirPedidoAjustePonto(marcacaoId,data,hora){
 const modal=document.createElement("div");
 modal.className="attendance-modal-backdrop";
 modal.innerHTML='<form class="attendance-modal"><h3>Solicitar ajuste de ponto</h3><p>'+dataPonto(data)+' · Marcação original: '+escaparHTML(hora)+'</p><input type="hidden" name="marcacao_id" value="'+escaparHTML(marcacaoId)+'"><input type="hidden" name="data_marcacao" value="'+escaparHTML(data)+'"><input type="hidden" name="hora_original" value="'+escaparHTML(hora)+'"><div class="field"><label>Tipo de ajuste</label><select name="tipo_ajuste" required><option value="entrada">Entrada</option><option value="saida">Saída</option><option value="pausa">Pausa</option><option value="marcacao_em_falta">Marcação em falta</option><option value="outro">Outro</option></select></div><div class="field"><label>Hora correta pretendida (se aplicável)</label><input type="time" name="hora_solicitada"></div><div class="field"><label>Justificação</label><textarea name="motivo" rows="3" maxlength="1000" required></textarea></div><div class="attendance-modal-actions"><button type="button" class="secondary" data-modal-close>Cancelar</button><button type="submit" class="primary">Enviar pedido</button></div></form>';
 document.body.appendChild(modal);
 modal.querySelector("[data-modal-close]").addEventListener("click",()=>modal.remove());
 modal.addEventListener("click",e=>{if(e.target===modal)modal.remove()});
 modal.querySelector("form").addEventListener("submit",async e=>{
  e.preventDefault();
  const f=e.currentTarget,d=new FormData(f),btn=f.querySelector('[type="submit"]');
  const tipo=d.get("tipo_ajuste"),horaSolicitada=d.get("hora_solicitada")||null;
  if(tipo!=="marcacao_em_falta"&&tipo!=="outro"&&!horaSolicitada){toast("Indique a hora correta pretendida.");return;}
  btn.disabled=true;
  try{
   const {error}=await sb.from("rh_ponto_pedidos").insert({colaborador_id:currentProfile.id,marcacao_id:d.get("marcacao_id"),data_marcacao:d.get("data_marcacao"),tipo_ajuste:tipo,hora_original:d.get("hora_original")==="—"?null:d.get("hora_original"),hora_solicitada:horaSolicitada,motivo:String(d.get("motivo")).trim()});
   if(error)throw error;
   modal.remove();toast("Pedido de ajuste enviado aos Recursos Humanos.");await carregarPedidosPontoProprios();
  }catch(err){toast("Não foi possível enviar: "+(err.message||"erro"));btn.disabled=false;}
 });
}
async function carregarPedidosPontoProprios(){
 const alvo=document.getElementById("attendanceOwnRequests");
 if(!alvo||!currentProfile)return;
 try{
  const {data,error}=await sb.from("rh_ponto_pedidos").select("id,data_marcacao,tipo_ajuste,hora_original,hora_solicitada,motivo,estado,resposta_rh,criado_em").eq("colaborador_id",currentProfile.id).order("criado_em",{ascending:false}).limit(100);
  if(error)throw error;
  alvo.innerHTML=!data?.length?'<div class="empty">Ainda não existem pedidos de ajuste.</div>':data.map(p=>'<article class="attendance-request"><div><strong>'+dataPonto(p.data_marcacao)+' · '+escaparHTML(p.tipo_ajuste)+'</strong><p>'+escaparHTML(p.motivo)+'</p><small>Original: '+escaparHTML(p.hora_original||"—")+' · Solicitada: '+escaparHTML(p.hora_solicitada||"—")+'</small>'+(p.resposta_rh?'<p>Resposta RH: '+escaparHTML(p.resposta_rh)+'</p>':"")+'</div><span class="status-pill status-'+p.estado+'">'+estadoPonto(p.estado)+'</span></article>').join("");
 }catch(err){alvo.innerHTML='<div class="empty">Erro ao consultar pedidos: '+escaparHTML(err.message||"erro")+'</div>';}
}
async function carregarPedidosPontoRH(){
 const alvo=document.getElementById("attendanceRhRequests");
 if(!alvo||!["rh","superadmin"].includes(currentProfile?.perfil))return;
 try{
  const {data,error}=await sb.from("rh_ponto_pedidos").select("id,colaborador_id,data_marcacao,tipo_ajuste,hora_original,hora_solicitada,motivo,estado,criado_em").order("criado_em",{ascending:false}).limit(200);
  if(error)throw error;
  if(!data?.length){alvo.innerHTML='<div class="empty">Não existem pedidos de ajuste.</div>';return;}
  const ids=[...new Set(data.map(p=>p.colaborador_id))];
  const {data:pessoas,error:errP}=await sb.from("rh_colaboradores").select("id,nome,matricula").in("id",ids);
  if(errP)throw errP;
  const mapa=new Map((pessoas||[]).map(c=>[c.id,c]));
  alvo.innerHTML=data.map(p=>{
   const pessoa=mapa.get(p.colaborador_id)||{};
   const acoes=p.estado==="pendente"?'<div class="attendance-rh-actions"><textarea rows="2" maxlength="1000" placeholder="Resposta (opcional)" data-rh-response="'+p.id+'"></textarea><button type="button" class="primary" data-rh-decision="aprovado" data-id="'+p.id+'">Aprovar</button><button type="button" class="secondary" data-rh-decision="rejeitado" data-id="'+p.id+'">Rejeitar</button></div>':"";
   return '<article class="attendance-request"><div><strong>'+escaparHTML(pessoa.nome||"Colaborador")+' · Matrícula '+escaparHTML(pessoa.matricula||"")+'</strong><p>'+dataPonto(p.data_marcacao)+' · '+escaparHTML(p.tipo_ajuste)+'</p><small>Original: '+escaparHTML(p.hora_original||"—")+' · Solicitada: '+escaparHTML(p.hora_solicitada||"—")+'</small><p>'+escaparHTML(p.motivo)+'</p>'+acoes+'</div><span class="status-pill status-'+p.estado+'">'+estadoPonto(p.estado)+'</span></article>';
  }).join("");
  alvo.querySelectorAll("[data-rh-decision]").forEach(b=>b.addEventListener("click",()=>decidirAjustePonto(b.dataset.id,b.dataset.rhDecision)));
 }catch(err){alvo.innerHTML='<div class="empty">Erro ao consultar pedidos RH: '+escaparHTML(err.message||"erro")+'</div>';}
}
async function decidirAjustePonto(id,estado){
 if(!["rh","superadmin"].includes(currentProfile?.perfil))return;
 const resposta=document.querySelector('[data-rh-response="'+id+'"]')?.value.trim()||null;
 try{
  const {error}=await sb.from("rh_ponto_pedidos").update({estado,decidido_por:(await sb.auth.getUser()).data.user.id,decidido_em:new Date().toISOString(),resposta_rh:resposta}).eq("id",id).eq("estado","pendente");
  if(error)throw error;
  toast(estado==="aprovado"?"Pedido aprovado.":"Pedido rejeitado.");
  await Promise.all([carregarPedidosPontoRH(),carregarPedidosPontoProprios()]);
 }catch(err){toast("Não foi possível guardar a decisão: "+(err.message||"erro"));}
}
document.getElementById("attendanceMonth")?.addEventListener("change",carregarMarcacoesPonto);
document.getElementById("attendanceEmployee")?.addEventListener("change",carregarMarcacoesPonto);
document.getElementById("attendanceRefresh")?.addEventListener("click",carregarAjustePonto);
document.getElementById("attendanceRhRefresh")?.addEventListener("click",carregarPedidosPontoRH);


/* Conferência, edição e fecho mensal — exclusivo RH */
let folhaPontoAtual = [];
let estadoFechoPonto = "aberto";
function minutosPonto(v){if(!v)return null;const p=v.split(":").map(Number);return p.length>=2&&p.every(Number.isFinite)?p[0]*60+p[1]:null;}
function totalDiaPonto(r){if(r.situacao!=="presente")return "—";const a=minutosPonto(r.entrada),b=minutosPonto(r.saida_almoco),c=minutosPonto(r.entrada_almoco),d=minutosPonto(r.saida);if([a,b,c,d].some(x=>x===null)||!(a<=b&&b<=c&&c<=d))return "—";const total=(b-a)+(d-c);return String(Math.floor(total/60)).padStart(2,"0")+":"+String(total%60).padStart(2,"0");}
function escapeCsvPonto(v){
 let s=String(v??"");
 if(/^[=+@\-\t\r]/.test(s))s="'"+s;
 return '"'+s.replace(/"/g,'""')+'"';
}
function formatarDataISO(d){
 const x=new Date(d+"T00:00:00");
 return Number.isNaN(x.getTime())?d:new Intl.DateTimeFormat("pt-PT").format(x);
}
async function carregarFolhaFechoPonto(){
 if(!["rh","superadmin"].includes(currentProfile?.perfil))return;
 const mesEl=document.getElementById("attendanceCloseMonth");
 if(!mesEl)return;
 if(!mesEl.value)mesEl.value=document.getElementById("attendanceMonth")?.value||mesAtualISO();
 const mes=mesEl.value, inicio=mes+"-01";
 const printMes=document.getElementById("attendancePrintMonth");
 if(printMes)printMes.textContent="COOPSINTRA · Folha mensal de assiduidade · "+mes.split("-").reverse().join("/");
 const [ano,num]=mes.split("-").map(Number), fim=dataLocalISO(new Date(ano,num,0));
 const wrap=document.getElementById("attendanceCloseTableWrap");
 wrap.innerHTML='<div class="empty">A carregar folha mensal...</div>';
 try{
  const {data:colabs,error:ec}=await sb.from("rh_colaboradores").select("id,nome,matricula,departamento").eq("ativo",true).order("nome");
  if(ec)throw ec;
  const add=document.getElementById("attendanceAddEmployee");
  if(add){const keep=add.value;add.innerHTML=(colabs||[]).map(c=>'<option value="'+escaparHTML(c.id)+'">'+escaparHTML(c.nome)+' · '+escaparHTML(c.matricula)+'</option>').join("");if(keep)add.value=keep;}
  const lerPaginas=async tabela=>{
   const out=[];for(let off=0;off<10000;off+=1000){
    const {data,error}=await sb.from(tabela).select("*").gte("data",inicio).lte("data",fim).order("data").range(off,off+999);
    if(error)throw error;out.push(...(data||[]));if(!data||data.length<1000)break;
   }return out;
  };
  const [punches,edicoes,fechoRes]=await Promise.all([
   (async()=>{const out=[];for(let off=0;off<10000;off+=1000){const {data,error}=await sb.from("rh_ponto_marcacoes").select("id,colaborador_id,punch_time,punch_state,punch_state_display,terminal_alias,terminal").gte("punch_time",inicio+"T00:00:00").lte("punch_time",fim+"T23:59:59").order("punch_time").range(off,off+999);if(error)throw error;out.push(...(data||[]));if(!data||data.length<1000)break;}return out;})(),
   lerPaginas("rh_ponto_dias"),
   sb.from("rh_ponto_fechamentos").select("*").eq("mes",inicio).maybeSingle()
  ]);
  if(fechoRes.error)throw fechoRes.error;
  const grupos=new Map();
  punches.forEach(p=>{const key=p.colaborador_id+"|"+String(p.punch_time).slice(0,10);if(!grupos.has(key))grupos.set(key,[]);grupos.get(key).push(p);});
  const mapaEdicoes=new Map(edicoes.map(e=>[e.colaborador_id+"|"+e.data,e]));
  edicoes.forEach(e=>{const key=e.colaborador_id+"|"+e.data;if(!grupos.has(key))grupos.set(key,[]);});
  const mapaColabs=new Map((colabs||[]).map(c=>[c.id,c]));
  folhaPontoAtual=[...grupos.entries()].map(([key,lista])=>{
   const [cid,data]=key.split("|"), pessoa=mapaColabs.get(cid);if(!pessoa)return null;
   lista.sort((a,b)=>String(a.punch_time).localeCompare(String(b.punch_time)));
   const distintas=[];
   lista.forEach(p=>{const ultima=distintas[distintas.length-1];if(!ultima||Date.parse(p.punch_time)-Date.parse(ultima.punch_time)>60000)distintas.push(p);});
   const orig=[distintas[0],distintas[1],distintas[2],distintas[3]].map(x=>x?String(x.punch_time).slice(11,16):"");
   const ed=mapaEdicoes.get(key);
   return {colaborador_id:cid,nome:pessoa.nome,matricula:pessoa.matricula,departamento:pessoa.departamento,data,originais:lista.map(x=>String(x.punch_time).slice(11,19)),entrada:ed?.entrada?.slice(0,5)??orig[0],saida_almoco:ed?.saida_almoco?.slice(0,5)??orig[1],entrada_almoco:ed?.entrada_almoco?.slice(0,5)??orig[2],saida:ed?.saida?.slice(0,5)??orig[3],situacao:ed?.situacao||"presente",observacoes:ed?.observacoes||"",temEdicao:!!ed};
  }).filter(Boolean).sort((a,b)=>a.nome.localeCompare(b.nome,"pt")||a.data.localeCompare(b.data));
  const fecho=fechoRes.data;
  estadoFechoPonto=fecho?.estado||"aberto";
  const fechado=estadoFechoPonto==="fechado";
  const status=document.getElementById("attendanceCloseStatus");
  if(status){status.textContent=fechado?"Mês fechado":"Mês aberto";status.className="status-pill status-"+(fechado?"aprovado":"pendente");}
  document.getElementById("attendanceCloseButton")?.classList.toggle("hidden",fechado);
  document.getElementById("attendanceReopenButton")?.classList.toggle("hidden",!fechado);
  const sum=document.getElementById("attendanceCloseSummary");
  const pessoas=new Set(folhaPontoAtual.map(x=>x.colaborador_id));
  if(sum)sum.innerHTML='<div class="attendance-stat"><strong>'+folhaPontoAtual.length+'</strong><span>Dias com registo</span></div><div class="attendance-stat"><strong>'+pessoas.size+'</strong><span>Colaboradores na folha</span></div><div class="attendance-stat"><strong>'+edicoes.length+'</strong><span>Dias conferidos / editados</span></div>';
  if(!folhaPontoAtual.length){wrap.innerHTML='<div class="empty">Não existem marcações ou dias justificados neste mês. Pode adicionar um dia manualmente.</div>';return;}
  wrap.innerHTML='<div class="attendance-table-scroll"><table class="attendance-close-table"><thead><tr><th>Colaborador</th><th>Data</th><th>Entrada</th><th>Saída almoço</th><th>Regresso</th><th>Saída</th><th>Total diário</th><th>Situação</th><th>Observações</th><th>Registos ZKBio</th><th></th></tr></thead><tbody>'+
   folhaPontoAtual.map((r,i)=>'<tr data-folha-row="'+i+'"><td><strong>'+escaparHTML(r.nome)+'</strong><small>'+escaparHTML(r.matricula)+' · '+escaparHTML(r.departamento)+'</small></td><td>'+formatarDataISO(r.data)+'</td>'+
   ["entrada","saida_almoco","entrada_almoco","saida"].map(k=>'<td><input type="time" data-field="'+k+'" value="'+escaparHTML(r[k])+'" '+(fechado?"disabled":"")+'></td>').join("")+
   '<td><strong>'+totalDiaPonto(r)+'</strong></td>'+
   '<td><select data-field="situacao" '+(fechado?"disabled":"")+'>'+[["presente","Presente"],["falta","Falta"],["ferias","Férias"],["baixa","Baixa"],["dispensa","Dispensa"],["folga","Folga"],["outro","Outro"]].map(([v,l])=>'<option value="'+v+'" '+(r.situacao===v?"selected":"")+'>'+l+'</option>').join("")+'</select></td>'+
   '<td><input type="text" data-field="observacoes" maxlength="500" value="'+escaparHTML(r.observacoes)+'" '+(fechado?"disabled":"")+'></td>'+
   '<td><small title="'+escaparHTML(r.originais.join(", "))+'">'+escaparHTML(r.originais.join(" · ")||"Sem marcações")+'</small></td>'+
   '<td>'+(fechado?'<span class="attendance-readonly">Fechado</span>':'<button type="button" class="primary" data-save-folha="'+i+'">Guardar</button>')+'</td></tr>').join("")+
   '</tbody></table></div>';
  wrap.querySelectorAll("[data-folha-row]").forEach(tr=>{
   const atualizarTotal=()=>{
    const valor=k=>tr.querySelector('[data-field="'+k+'"]')?.value||"";
    const resumo={situacao:valor("situacao"),entrada:valor("entrada"),saida_almoco:valor("saida_almoco"),entrada_almoco:valor("entrada_almoco"),saida:valor("saida")};
    const celula=tr.querySelector("td:nth-child(7) strong");
    if(celula)celula.textContent=totalDiaPonto(resumo);
   };
   tr.querySelectorAll('input[type="time"],select[data-field="situacao"]').forEach(el=>el.addEventListener("change",atualizarTotal));
  });
  wrap.querySelectorAll("[data-save-folha]").forEach(b=>b.addEventListener("click",()=>guardarDiaFolha(Number(b.dataset.saveFolha),b)));
 }catch(err){wrap.innerHTML='<div class="empty">Erro ao carregar folha: '+escaparHTML(err.message||"erro")+'</div>';toast("Falha na folha de ponto: "+(err.message||"erro"));}
}
async function guardarDiaFolha(i,btn){
 if(estadoFechoPonto==="fechado"){toast("O mês está fechado. Reabra-o antes de editar.");return;}
 const r=folhaPontoAtual[i],tr=btn.closest("tr");if(!r||!tr)return;
 const valor=k=>tr.querySelector('[data-field="'+k+'"]')?.value||null;
 const horarios=[valor("entrada"),valor("saida_almoco"),valor("entrada_almoco"),valor("saida")];
 if(horarios.every(Boolean)){
  const mins=horarios.map(minutosPonto);
  if(mins.some(x=>x===null)||!(mins[0]<=mins[1]&&mins[1]<=mins[2]&&mins[2]<=mins[3])){
   toast("Os horários devem respeitar a ordem: entrada, saída para almoço, regresso e saída final.");return;
  }
 }
 const payload={colaborador_id:r.colaborador_id,data:r.data,entrada:horarios[0],saida_almoco:horarios[1],entrada_almoco:horarios[2],saida:horarios[3],situacao:valor("situacao")||"presente",observacoes:valor("observacoes"),atualizado_por:(await sb.auth.getUser()).data.user?.id||null};
 btn.disabled=true;btn.textContent="A guardar...";
 try{const {error}=await sb.from("rh_ponto_dias").upsert(payload,{onConflict:"colaborador_id,data"});if(error)throw error;toast("Dia guardado e alteração registada no histórico.");await carregarFolhaFechoPonto();}
 catch(err){toast("Não foi possível guardar: "+(err.message||"erro"));btn.disabled=false;btn.textContent="Guardar";}
}
async async function adicionarDiaFolha(){
 if(estadoFechoPonto==="fechado"){toast("O mês está fechado. Reabra-o antes de adicionar dias.");return;}
 const cid=document.getElementById("attendanceAddEmployee")?.value,data=document.getElementById("attendanceAddDate")?.value,situacao=document.getElementById("attendanceAddStatus")?.value||"falta",obs=document.getElementById("attendanceAddNote")?.value.trim()||null;
 if(!cid||!data){toast("Selecione o colaborador e a data.");return;}
 if(folhaPontoAtual.some(r=>r.colaborador_id===cid&&r.data===data)){toast("Este colaborador já tem uma linha nesta data. Edite a linha existente para não substituir horários.");return;}
 if(data.slice(0,7)!==document.getElementById("attendanceCloseMonth").value){toast("A data deve pertencer ao mês selecionado.");return;}
 try{const {data:auth}=await sb.auth.getUser();const {error}=await sb.from("rh_ponto_dias").upsert({colaborador_id:cid,data,situacao,observacoes:obs,atualizado_por:auth.user?.id||null},{onConflict:"colaborador_id,data"});if(error)throw error;document.getElementById("attendanceAddNote").value="";toast("Dia adicionado à folha.");await carregarFolhaFechoPonto();}
 catch(err){toast("Não foi possível adicionar o dia: "+(err.message||"erro"));}
}
async function fecharMesPonto(){
 const incompletos=folhaPontoAtual.filter(r=>r.situacao==="presente"&&totalDiaPonto(r)==="—").length;
 if(incompletos){toast("Não é possível fechar: existem "+incompletos+" dia(s) com horários incompletos ou fora de ordem. Corrija-os ou altere a situação antes do fecho.");return;}
 if(!confirm("Fechar o mês "+document.getElementById("attendanceCloseMonth").value+"? As edições ficarão bloqueadas até uma reabertura pelo RH."))return;
 const mes=document.getElementById("attendanceCloseMonth").value+"-01";
 try{const {data:auth}=await sb.auth.getUser();const {error}=await sb.from("rh_ponto_fechamentos").upsert({mes,estado:"fechado",fechado_por:auth.user?.id||null,fechado_em:new Date().toISOString(),reaberto_por:null,reaberto_em:null,motivo_reabertura:null},{onConflict:"mes"});if(error)throw error;toast("Mês fechado. As alterações estão bloqueadas.");await carregarFolhaFechoPonto();}
 catch(err){toast("Não foi possível fechar o mês: "+(err.message||"erro"));}
}
async function reabrirMesPonto(){
 const motivo=prompt("Indique o motivo da reabertura do mês:");
 if(!motivo?.trim())return;
 const mes=document.getElementById("attendanceCloseMonth").value+"-01";
 try{const {data:auth}=await sb.auth.getUser();const {error}=await sb.from("rh_ponto_fechamentos").update({estado:"aberto",reaberto_por:auth.user?.id||null,reaberto_em:new Date().toISOString(),motivo_reabertura:motivo.trim()}).eq("mes",mes);if(error)throw error;toast("Mês reaberto. As alterações voltaram a estar disponíveis.");await carregarFolhaFechoPonto();}
 catch(err){toast("Não foi possível reabrir: "+(err.message||"erro"));}
}
function exportarFolhaPontoCsv(){
 if(!folhaPontoAtual.length){toast("Não há dados para exportar.");return;}
 const cab=["Colaborador","Matrícula","Departamento","Data","Entrada","Saída almoço","Regresso almoço","Saída","Total diário","Situação","Observações","Marcações originais ZKBio"];
 const linhas=folhaPontoAtual.map(r=>[r.nome,r.matricula,r.departamento,formatarDataISO(r.data),r.entrada,r.saida_almoco,r.entrada_almoco,r.saida,totalDiaPonto(r),r.situacao,r.observacoes,r.originais.join(" | ")]);
 const csv="\uFEFF"+[cab,...linhas].map(l=>l.map(escapeCsvPonto).join(";")).join("\r\n");
 const blob=new Blob([csv],{type:"text/csv;charset=utf-8;"}),url=URL.createObjectURL(blob),a=document.createElement("a");
 a.href=url;a.download="Folha_Ponto_"+document.getElementById("attendanceCloseMonth").value+".csv";document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
}
document.getElementById("attendanceCloseRefresh")?.addEventListener("click",carregarFolhaFechoPonto);
document.getElementById("attendanceCloseMonth")?.addEventListener("change",carregarFolhaFechoPonto);
document.getElementById("attendanceAddDayButton")?.addEventListener("click",adicionarDiaFolha);
document.getElementById("attendanceCloseButton")?.addEventListener("click",fecharMesPonto);
document.getElementById("attendanceReopenButton")?.addEventListener("click",reabrirMesPonto);
document.getElementById("attendanceExportCsv")?.addEventListener("click",exportarFolhaPontoCsv);
document.getElementById("attendancePrint")?.addEventListener("click",()=>window.print());

function toast(msg){const t=document.createElement("div");t.className="toast";t.textContent=msg;document.body.appendChild(t);setTimeout(()=>t.remove(),4500)}
document.getElementById("today").textContent=new Intl.DateTimeFormat("pt-PT",{dateStyle:"long"}).format(new Date());
restaurarSessao();
