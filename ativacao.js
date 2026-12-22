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
          codigo: byId("ativarCodigo").value.trim(),
          password: byId("ativarPassword").value
        }
      });
      if (error) throw error;
      if (!data?.sucesso) throw new Error(data?.erro || "Não foi possível ativar a conta.");
      result.textContent = "Conta ativada. Já pode entrar com a sua matrícula e a nova palavra-passe.";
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
      if (error) throw error;
      if (!data || !Array.isArray(data.codigos)) throw new Error(data?.erro || data?.error || "Resposta inválida.");
      if (!data.codigos.length) {
        output.textContent = "Não existem colaboradores ativos sem conta. Todos já têm acesso associado.";
        return;
      }
      const table = document.createElement("table");
      table.className = "activation-codes-table";
      const head = document.createElement("tr");
      ["Matrícula", "Colaborador", "Perfil", "Código", "Validade"].forEach((label) => {
        const th = document.createElement("th"); th.textContent = label; head.appendChild(th);
      });
      const thead = document.createElement("thead"); thead.appendChild(head); table.appendChild(thead);
      const tbody = document.createElement("tbody");
      data.codigos.forEach((item) => {
        const tr = document.createElement("tr");
        [item.matricula, item.nome, item.perfil, item.codigo, new Date(item.expira_em).toLocaleString("pt-PT")].forEach((value) => {
          const td = document.createElement("td"); td.textContent = String(value ?? ""); tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
      output.appendChild(table);
      const note = document.createElement("p");
      note.textContent = "Guarde ou imprima esta lista agora. Os códigos só são apresentados nesta operação e cada um só pode ser utilizado uma vez.";
      output.appendChild(note);
    } catch (error) {
      output.textContent = error.message || "Não foi possível gerar os códigos.";
    } finally {
      button.disabled = false;
      button.textContent = "Gerar códigos de ativação";
    }
  });
})();
