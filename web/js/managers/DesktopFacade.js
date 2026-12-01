(function (namespace) {
  namespace.DesktopFacade = class DesktopFacade {
    constructor(root, apps, onDockLaunch, onRender, telemetryProvider = null) {
      this.root = root;
      this.telemetryProvider = telemetryProvider;
      this.eventBus = new namespace.EventBus();
      this.commandRegistry = new namespace.CommandRegistry();
      this.windowManager = new namespace.WindowManager(this.eventBus);
      this.helpManager = new namespace.HelpManager(onRender);
      this.dockManager = new namespace.DockManager(this.windowManager, apps, onDockLaunch);
      this.inputManager = new namespace.InputManager(
        root,
        this.windowManager,
        this.helpManager,
        this.commandRegistry,
        onDockLaunch,
        onRender
      );
      this.eventBus.on('window:changed', ({ action }) => {
        this.dockManager.updateIndicators();
        if (action !== 'focus') onRender();
      });
    }

    open(id, title, width) {
      this.windowManager.open(id, title, width);
    }

    shell(windows, helpButton = true) {
      return `<div class="desktop">
        <header class="menu-bar"><div class="menu-brand"><span class="menu-mark">◈</span><b>Simulador de SO</b><span class="menu-divider">|</span><span>Área de trabalho</span></div><div class="menu-actions"><span class="menu-status"><i></i> Sistema ativo</span>${helpButton ? '<button class="help-trigger" type="button" data-help-toggle>ⓘ Ajuda</button>' : ''}</div></header>
        <section class="desktop-space" aria-label="Área de trabalho">${windows}</section>
        ${this.dockManager.render()}
        ${this.helpManager.render()}
      </div>`;
    }
  };
})(window.DesktopUI = window.DesktopUI || {});
