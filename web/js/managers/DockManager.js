(function (namespace) {
  namespace.DockManager = class DockManager {
    constructor(windowManager, apps, onLaunch) {
      this.windowManager = windowManager;
      this.apps = apps;
      this.onLaunch = onLaunch;
    }

    render() {
      const entries = [
        { id: 'setup', title: 'Simulação', icon: '⚙️', color: '#5264dc' },
        ...Object.entries(this.apps).map(([name, app]) => ({
          id: `app:${name}`,
          title: name,
          icon: app.i,
          color: app.c
        })),
        { id: 'monitor', title: 'Monitor de Processos', icon: '📊', color: '#27a88a' },
        { id: 'system-monitor', title: 'Monitor do Sistema', icon: '🖥️', color: '#1c8adb' }
      ];
      return `<nav class="dock" aria-label="Dock">${entries.map(entry => {
        const state = this.windowManager.get(entry.id);
        const active = Boolean(state?.open);
        return `<button class="dock-icon${active ? ' is-active' : ''}" type="button" data-dock-id="${entry.id}" title="${entry.title}" aria-label="Abrir ${entry.title}" aria-pressed="${active}"><span class="dock-glyph" style="--app-color:${entry.color}">${entry.icon}</span><span class="dock-label">${entry.title}</span><i class="dock-indicator" aria-hidden="true"></i></button>`;
      }).join('')}</nav>`;
    }

    updateIndicators() {
      document.querySelectorAll('.dock-icon[data-dock-id]').forEach(icon => {
        const active = Boolean(this.windowManager.get(icon.dataset.dockId)?.open);
        icon.classList.toggle('is-active', active);
        icon.setAttribute('aria-pressed', String(active));
      });
    }

    launch(id) {
      this.onLaunch(id);
    }
  };
})(window.DesktopUI = window.DesktopUI || {});
