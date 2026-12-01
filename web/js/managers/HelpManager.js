(function (namespace) {
  namespace.HelpManager = class HelpManager {
    constructor(onChange) {
      this.opened = false;
      this.onChange = onChange;
    }

    toggle() {
      this.opened = !this.opened;
      this.onChange();
    }

    close() {
      if (!this.opened) return;
      this.opened = false;
      this.onChange();
    }

    render() {
      if (!this.opened) return '';
      return `<div class="help-backdrop" data-help-close>
        <section class="help-panel" role="dialog" aria-modal="true" aria-labelledby="help-title">
          <header class="help-heading"><div><div class="eyebrow">GUIA RÁPIDO</div><h2 id="help-title">Ajuda do simulador</h2></div><button class="help-close" type="button" data-help-close aria-label="Fechar ajuda">×</button></header>
          <div class="help-content">
            <h3>Começar no ambiente gráfico</h3>
            <ul><li>Na tela inicial, escolha FCFS, Round Robin ou EDF. No Round Robin, ajuste o quantum; a velocidade muda somente o intervalo entre ticks. Clique em <b>Iniciar simulação</b>.</li><li>Abra um aplicativo pela Dock e clique numa ação para criar um processo. O Monitor de Processos mostra filas, estado, bloqueios, pausas, passos, reinício e relatório.</li><li>Abra o Monitor do Sistema pela Dock para consultar memória, Page Faults, tabela de páginas, recursos, Banqueiro, bloqueios, eventos e métricas. Esse painel é somente leitura.</li></ul>
            <h3>Área de trabalho</h3>
            <ul><li><b>Dock:</b> clique num ícone para abrir, restaurar ou trazer o app à frente.</li><li><b>Arrastar:</b> mantenha pressionada a barra de título e mova a janela.</li><li><b>Redimensionar:</b> arraste uma borda ou canto com o mouse ou toque.</li><li><b>Semáforos:</b> vermelho fecha a janela; amarelo minimiza (restaure pela Dock); verde maximiza/restaura.</li><li><b>Redimensionar pelo teclado:</b> Alt + ←/→ ajusta a largura; Alt + ↑/↓ ajusta a altura.</li><li><b>Navegação por teclado:</b> Tab move o foco; Enter ou Espaço ativa o controle focado. Escape fecha a ajuda ou a janela ativa.</li></ul>
            <h3>Ações dos aplicativos</h3>
            <div class="help-table"><div><b>Aplicativo</b><b>Ação</b><b>Tecla</b><b>Mouse</b></div>
              <div><span>Jogo</span><span>Atacar / Pular / Andar</span><kbd>A / P / D</kbd><span>Clique na ação</span></div>
              <div><span>Rede social</span><span>Seguir / Curtir</span><kbd>S / C</kbd><span>Clique na ação</span></div>
              <div><span>Calculadora</span><span>Calcular</span><kbd>=</kbd><span>Clique em Calcular</span></div>
              <div><span>Navegador</span><span>Pesquisar</span><kbd>Enter</kbd><span>Clique em Pesquisar</span></div>
            </div>
            <h3>Configuração e Monitor de Processos</h3>
            <ul><li><b>Configuração:</b> 1 / 2 / 3 seleciona FCFS / Round Robin / EDF; + / − ajusta o quantum.</li><li><b>Monitor:</b> Espaço pausa/retoma; . avança um passo; R reinicia a simulação.</li><li><b>Mouse:</b> os botões do Monitor controlam pausa, passo, reinício, relatório e encerramento; clique numa ação de app para criar um processo.</li></ul>
            <h3>Usar pelo terminal</h3>
            <p>Inicie <b>Main</b> com o argumento <code>terminal</code> (por exemplo, <code>java -cp bin Main terminal</code> depois de compilar). No menu: 1 = FCFS interativo, 2 = Round Robin interativo (informe o quantum), 3 = EDF interativo, 4 = comparar os algoritmos nos cenários (informe o quantum do Round Robin), 5 = escolher cenário e algoritmo e exibir a linha do tempo, 6 = abrir a interface web e 0 = sair.</p>
            <p>Durante uma simulação interativa, digite:</p>
            <pre style="white-space:pre-wrap;overflow-wrap:anywhere;padding:10px 12px;border:1px solid var(--bd);border-radius:8px;background:#fff;color:var(--ink);font:10px/1.7 ui-monospace,monospace">ajuda
ps
memoria
recursos
fechar &lt;id&gt;
logsistema on
logsistema off
sair

jogo atacar
jogo pular
jogo andar
redesocial seguir
redesocial curtir
calculadora calcular 2 + 3
navegador pesquisar</pre>
            <ul><li><b>ps:</b> lista processos e IDs; use o ID mostrado com <code>fechar &lt;id&gt;</code>. Processos do sistema não podem ser encerrados.</li><li><b>memoria:</b> mostra quadros, páginas, bits de referência e contadores de Page Fault. <b>recursos:</b> mostra Available, Max, Allocation e Need.</li><li><b>Aplicativos:</b> use <code>&lt;nome&gt; &lt;ação&gt;</code>. A calculadora aceita +, -, * e /; os demais exemplos criam processos para o escalonador.</li></ul>
            <h3>Arquitetura</h3>
            <ul><li><b>Observer:</b> eventos de janela atualizam a Dock sem acoplamento direto.</li><li><b>Command:</b> cliques e atalhos usam o mesmo registro de ações.</li><li><b>Facade:</b> DesktopFacade coordena janelas, Dock, ajuda e entrada.</li><li><b>State:</b> WindowState centraliza transições normal, minimizada e maximizada.</li></ul>
          </div>
        </section>
      </div>`;
    }
  };
})(window.DesktopUI = window.DesktopUI || {});
