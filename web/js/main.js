const telemetryProvider = new DesktopUI.TelemetryProvider(() => S.st);

const desktop = new DesktopUI.DesktopFacade(
  document.getElementById('app'),
  APPS,
  launchFromDock,
  render,
  telemetryProvider
);

function openWindow(id) {
  if (id.startsWith('app:')) {
    const app = id.slice(4);
    desktop.open(id, `${app} • ${APPS[app].t}`, 920);
    return;
  }
  if (id === 'monitor') {
    S.tela = 'mon';
    desktop.open(id, 'Monitor de processos', 1160);
    return;
  }
  if (id === 'system-monitor') {
    desktop.open(id, 'Monitor do Sistema', 1040);
    return;
  }
  S.tela = 'alg';
  desktop.open('setup', 'Configurar simulação', 1020);
}

function launchFromDock(id) {
  openWindow(id);
}

function runCommand(id) {
  return desktop.commandRegistry.execute(id);
}

function executeAppAction(app, action) {
  return runCommand(`action:${app}:${action}`);
}

function captureScrollPositions(root) {
  return {
    windows: [...root.querySelectorAll('.window-frame')].map(frame => ({
      id: frame.dataset.windowId,
      top: frame.scrollTop,
      nested: [...frame.querySelectorAll('[data-scroll-key]')].map(scroller => ({
        key: scroller.dataset.scrollKey,
        top: scroller.scrollTop
      }))
    })),
    helpPanel: root.querySelector('.help-panel')?.scrollTop ?? 0
  };
}

function restoreScrollPositions(root, positions) {
  const frames = new Map(
    [...root.querySelectorAll('.window-frame')].map(frame => [frame.dataset.windowId, frame])
  );
  positions.windows.forEach(({ id, top, nested }) => {
    const frame = frames.get(id);
    if (!frame) return;
    frame.scrollTop = top;
    nested.forEach(({ key, top: nestedTop }) => {
      const scroller = [...frame.querySelectorAll('[data-scroll-key]')]
        .find(element => element.dataset.scrollKey === key);
      if (scroller) scroller.scrollTop = nestedTop;
    });
  });
  const helpPanel = root.querySelector('.help-panel');
  if (helpPanel) helpPanel.scrollTop = positions.helpPanel;
}

function render() {
  if (desktop.windowManager.isDragging) return;
  const root = document.getElementById('app');
  const scrollPositions = captureScrollPositions(root);
  const windows = desktop.windowManager.all().map(state => {
    if (!state.open) return '';
    let content = '';
    if (state.id === 'setup') content = telaAlg();
    else if (state.id === 'monitor') content = telaMon();
    else if (state.id === 'system-monitor') content = `<div class="win">${barra('Monitor do Sistema • Telemetria')}<div class="system-monitor-body">${DesktopUI.renderSystemMonitor(desktop.telemetryProvider)}</div></div>`;
    else if (state.id.startsWith('app:')) content = janela(state.id.slice(4));
    return desktop.windowManager.renderWindow(state.id, content);
  }).join('');
  root.innerHTML = desktop.shell(windows) + (S.rel ? relatorio() : '');
  restoreScrollPositions(root, scrollPositions);
}

async function iniciar() {
  await api(`iniciar?alg=${S.alg}&q=${S.q}&ms=${S.ms}`);
  S.tela = 'mon';
  S.ev = [];
  S.done = {};
  S.seen = {};
  S.fech = {};
  S.sys = {};
  S.seq = 0;
  S.raw = '';
  S.prev = null;
  S.st = null;
  const setup = desktop.windowManager.get('setup');
  if (setup) setup.open = false;
  openWindow('monitor');
}

async function trocar() {
  await api('parar');
  S.tela = 'alg';
  S.app = null;
  desktop.windowManager.all().forEach(state => {
    if (state.id !== 'setup') state.open = false;
  });
  openWindow('setup');
}

function registerCommands() {
  Object.entries(APPS).forEach(([app, definition]) => {
    definition.a.forEach(([action, , key]) => {
      const actionId = `action:${app}:${action}`;
      desktop.commandRegistry.register(actionId, () => acao(app, action));
      desktop.commandRegistry.register(`${app}:${key.toUpperCase()}`, () => runCommand(actionId));
    });
  });
  desktop.commandRegistry.register('Navegador:Enter', () => runCommand('action:Navegador:Pesquisar'));
  [['1', 'fcfs'], ['2', 'rr'], ['3', 'edf']].forEach(([key, algorithm]) => {
    const actionId = `setup:select:${algorithm}`;
    desktop.commandRegistry.register(actionId, () => { S.alg = algorithm; render(); });
    desktop.commandRegistry.register(`setup:${key}`, () => runCommand(actionId));
  });
  desktop.commandRegistry.register('setup:quantum:increase', () => { S.q++; render(); });
  desktop.commandRegistry.register('setup:quantum:decrease', () => { S.q = Math.max(1, S.q - 1); render(); });
  desktop.commandRegistry.register('setup:+', () => runCommand('setup:quantum:increase'));
  desktop.commandRegistry.register('setup:-', () => runCommand('setup:quantum:decrease'));
  desktop.commandRegistry.register('monitor:pause', () => api(`pausar?v=${S.st?.pausado ? 0 : 1}`));
  desktop.commandRegistry.register('monitor:step', () => api('passo'));
  desktop.commandRegistry.register('monitor:restart', () => iniciar());
  desktop.commandRegistry.register('monitor: ', () => runCommand('monitor:pause'));
  desktop.commandRegistry.register('monitor:.', () => runCommand('monitor:step'));
  desktop.commandRegistry.register('monitor:R', () => runCommand('monitor:restart'));
  desktop.commandRegistry.register('global:escape', () => {
    if (!S.rel) return false;
    S.rel = false;
    render();
  });
}

registerCommands();
openWindow('setup');

window.addEventListener('resize', () => {
  desktop.windowManager.all().forEach(state => {
    if (state.status !== 'maximized' && state.x !== null) {
      state.x = Math.min(state.x, Math.max(8, window.innerWidth - 180));
      state.y = Math.min(state.y, Math.max(36, window.innerHeight - 80));
    }
  });
  render();
});
