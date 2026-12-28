// Ativação de contas e geração administrativa de códigos.
(() => {
  const sb = window.sb;
  const byId = (id) => document.getElementById(id);

  const toggle = byId("mostrarAtivacao");
  const panel = byId("painelAtivacao");
  const voltar = byId("voltarLogin");
  const abrirAtivacao = () => {
    if (!panel) return;
    panel.classList.remove("hidden");
    byId("ativarMatricula")?.focus();
  };
  const voltarLogin = () => panel?.classList.add("hidden");
  toggle?.addEventListener("click", abrirAtivacao);
  voltar?.addEventListener("click", voltarLogin);
  panel?.addEventListener("click", (event) => {
    if (event.target === panel) voltarLogin();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && panel && !panel.classList.contains("hidden")) voltarLogin();
  });

  byId("ativacaoForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = byId("ativarContaBtn");
    const result = byId("ativacaoResultado");
    button.disabled = true;
    button.textContent = "A ativar conta...";
    result.textContent = "";
    try {
      const { data, error } = await sb.functions.invoke("ativar-conta", {
        body: {
          matricula: byId("ativarMatricula").value.trim(),
          codigo: byId("ativarCodigo").value.trim().toUpperCase(),
          password: byId("ativarPassword").value
        }
      });
      if (error) throw new Error(data?.error || error.message || "Não foi possível ativar a conta.");
      // A Edge Function responde com "success" (não "sucesso").
      if (data?.success !== true) throw new Error(data?.error || data?.message || "Não foi possível ativar a conta.");
      result.textContent = data.message || "Conta ativada. Já pode entrar com a sua matrícula e a nova palavra-passe.";
      byId("ativacaoForm").reset();
    } catch (error) {
      result.textContent = error.message || "Erro ao ativar a conta.";
    } finally {
      button.disabled = false;
      button.textContent = "Ativar a minha conta";
    }
  });

  byId("gerarAtivacoesBtn")?.addEventListener("click", async () => {
    const button = byId("gerarAtivacoesBtn");
    const output = byId("codigosAtivacaoResultado");
    button.disabled = true;
    button.textContent = "A gerar códigos...";
    output.textContent = "";
    try {
      const { data, error } = await sb.functions.invoke("gerar-ativacoes", { body: {} });
      if (error) throw new Error(data?.error || error.message || "Não foi possível gerar os códigos.");
      // A Edge Function devolve a lista no campo "ativacoes".
      if (!data || !Array.isArray(data.ativacoes)) {
        throw new Error(data?.error || "Resposta inválida ao gerar códigos de ativação.");
      }
      if (!data.ativacoes.length) {
        output.textContent = "Não existem colaboradores ativos sem conta. Todos já têm acesso associado.";
        return;
      }

      const table = document.createElement("table");
      table.className = "activation-codes-table";
      const head = document.createElement("tr");
      ["Matrícula", "Colaborador", "Perfil", "Código", "Validade"].forEach((label) => {
        const th = document.createElement("th");
        th.textContent = label;
        head.appendChild(th);
      });
      const thead = document.createElement("thead");
      thead.appendChild(head);
      table.appendChild(thead);

      const tbody = document.createElement("tbody");
      data.ativacoes.forEach((item) => {
        const tr = document.createElement("tr");
        [
          item.matricula,
          item.nome,
          item.perfil,
          item.codigo,
          item.expira_em ? new Date(item.expira_em).toLocaleString("pt-PT") : ""
        ].forEach((value) => {
          const td = document.createElement("td");
          td.textContent = String(value ?? "");
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
      output.appendChild(table);

      const note = document.createElement("p");
      note.textContent = data.aviso || "Guarde esta lista agora. Os códigos são apresentados apenas nesta operação e cada um só pode ser utilizado uma vez. Entregue cada código apenas ao respetivo colaborador, por canal privado.";
      output.appendChild(note);
    } catch (error) {
      output.textContent = error.message || "Não foi possível gerar os códigos.";
    } finally {
      button.disabled = false;
      button.textContent = "Gerar códigos de ativação";
    }
  });
})();
