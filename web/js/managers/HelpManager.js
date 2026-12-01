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
            <h3>Arquitetura</h3>
            <ul><li><b>Observer:</b> eventos de janela atualizam a Dock sem acoplamento direto.</li><li><b>Command:</b> cliques e atalhos usam o mesmo registro de ações.</li><li><b>Facade:</b> DesktopFacade coordena janelas, Dock, ajuda e entrada.</li><li><b>State:</b> WindowState centraliza transições normal, minimizada e maximizada.</li></ul>
          </div>
        </section>
      </div>`;
    }
  };
})(window.DesktopUI = window.DesktopUI || {});
