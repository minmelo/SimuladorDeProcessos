(function (namespace) {
  namespace.InputManager = class InputManager {
    constructor(root, windowManager, helpManager, commandRegistry, onDockLaunch, onRender) {
      this.root = root;
      this.windowManager = windowManager;
      this.helpManager = helpManager;
      this.commands = commandRegistry;
      this.onDockLaunch = onDockLaunch;
      this.onRender = onRender;
      this.drag = null;
      root.addEventListener('click', event => this.handleClick(event));
      root.addEventListener('pointerdown', event => this.startDrag(event));
      window.addEventListener('pointermove', event => this.moveWindow(event));
      window.addEventListener('pointerup', event => this.endDrag(event));
      window.addEventListener('keydown', event => this.handleKey(event));
    }

    handleClick(event) {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      const action = target.closest('[data-window-action]');
      if (action) {
        const id = action.closest('[data-window-id]')?.dataset.windowId;
        if (!id) return;
        event.stopPropagation();
        if (action.dataset.windowAction === 'close') this.windowManager.close(id);
        if (action.dataset.windowAction === 'minimize') this.windowManager.minimize(id);
        if (action.dataset.windowAction === 'maximize') this.windowManager.toggleMaximize(id);
        return;
      }

      if (target.closest('[data-help-toggle]')) {
        this.helpManager.toggle();
        return;
      }
      if (target.closest('[data-help-close]')) {
        this.helpManager.close();
        return;
      }
      const systemSection = target.closest('[data-system-section]');
      if (systemSection) {
        window.DesktopUI.setSystemMonitorSection(systemSection.dataset.systemSection);
        const panel = systemSection.closest('.system-monitor');
        panel?.querySelectorAll('[data-system-section]').forEach(button => {
          button.classList.toggle('is-selected', button === systemSection);
        });
        panel?.querySelectorAll('[data-system-content]').forEach(section => {
          section.classList.toggle('is-hidden', section.dataset.systemContent !== systemSection.dataset.systemSection);
        });
        return;
      }
      const dockIcon = target.closest('[data-dock-id]');
      if (dockIcon) this.onDockLaunch(dockIcon.dataset.dockId);
    }

    startDrag(event) {
      const target = event.target instanceof Element ? event.target : null;
      const frame = target?.closest('[data-window-id]');
      if (!frame) return;
      const id = frame.dataset.windowId;
      this.windowManager.focus(id);
      const resizeHandle = target.closest('[data-resize-edge]');
      if (resizeHandle && this.windowManager.get(id)?.status !== 'maximized') {
        this.drag = {
          id,
          pointerId: event.pointerId,
          edge: resizeHandle.dataset.resizeEdge,
          resizing: true
        };
        this.windowManager.setDragging(true);
        event.preventDefault();
        return;
      }
      if (!target.closest('.tt') || target.closest('.traffic-lights')
          || this.windowManager.get(id)?.status === 'maximized') return;
      const state = this.windowManager.get(id);
      this.drag = { id, pointerId: event.pointerId, x: event.clientX - state.x, y: event.clientY - state.y };
      this.windowManager.setDragging(true);
      event.preventDefault();
    }

    moveWindow(event) {
      if (!this.drag || event.pointerId !== this.drag.pointerId) return;
      if (this.drag.resizing) {
        this.windowManager.resizeFromPointer(
          this.drag.id,
          this.drag.edge,
          event.clientX,
          event.clientY
        );
        return;
      }
      this.windowManager.move(this.drag.id, event.clientX - this.drag.x, event.clientY - this.drag.y);
    }

    endDrag(event) {
      if (!this.drag || event.pointerId !== this.drag.pointerId) return;
      this.drag = null;
      this.windowManager.setDragging(false);
      this.onRender();
    }

    handleKey(event) {
      if (event.isComposing || event.ctrlKey || event.metaKey) return;
      const target = event.target;
      if (target instanceof HTMLElement
          && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      if (event.repeat) return;

      if (event.altKey) {
        const deltas = {
          ArrowLeft: [-16, 0],
          ArrowRight: [16, 0],
          ArrowUp: [0, -16],
          ArrowDown: [0, 16]
        };
        const delta = deltas[event.key];
        if (delta && this.windowManager.resizeByKeyboard(delta[0], delta[1])) {
          event.preventDefault();
          this.onRender();
        }
        return;
      }

      if (event.key === 'Escape') {
        if (this.helpManager.opened) {
          this.helpManager.close();
          event.preventDefault();
        } else if (this.commands.execute('global:escape')) {
          event.preventDefault();
        } else if (this.windowManager.activeId) {
          this.windowManager.close(this.windowManager.activeId);
          event.preventDefault();
        }
        return;
      }

      const activeId = this.windowManager.activeId;
      if (!activeId) return;
      const key = event.key.length === 1 ? event.key.toUpperCase() : event.key;
      if (activeId.startsWith('app:')) {
        const app = activeId.slice(4);
        if (this.commands.execute(`${app}:${key}`)) event.preventDefault();
      } else if (activeId === 'monitor') {
        if (key === ' ' || key === 'SPACE') {
          if (this.commands.execute('monitor:pause')) event.preventDefault();
        } else if (key === '.') {
          if (this.commands.execute('monitor:step')) event.preventDefault();
        } else if (key === 'R') {
          if (this.commands.execute('monitor:restart')) event.preventDefault();
        }
      } else if (activeId === 'setup') {
        if (this.commands.execute(`setup:${key}`)) event.preventDefault();
      }
    }
  };
})(window.DesktopUI = window.DesktopUI || {});
