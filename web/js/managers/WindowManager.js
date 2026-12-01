(function (namespace) {
  namespace.WindowManager = class WindowManager {
    constructor(eventBus) {
      this.eventBus = eventBus;
      this.windows = new Map();
      this.activeId = null;
      this.nextZ = 20;
      this.isDragging = false;
    }

    open(id, title, width = 900) {
      let state = this.windows.get(id);
      if (!state) {
        state = new namespace.WindowState(id, title, width);
        this.windows.set(id, state);
      }
      state.open = true;
      if (state.status === 'minimized') state.restore();
      if (state.x === null || state.y === null) this.center(state);
      this.focus(id);
      this.changed(id, 'open');
    }

    close(id) {
      const state = this.windows.get(id);
      if (!state?.open) return;
      state.open = false;
      state.status = 'normal';
      if (this.activeId === id) this.activeId = this.topWindow()?.id || null;
      this.changed(id, 'close');
    }

    minimize(id) {
      const state = this.windows.get(id);
      if (!state?.open) return;
      state.status = 'minimized';
      if (this.activeId === id) this.activeId = this.topWindow()?.id || null;
      this.changed(id, 'minimize');
    }

    toggleMaximize(id) {
      const state = this.windows.get(id);
      if (!state?.open) return;
      if (state.status === 'maximized') {
        state.status = 'normal';
        if (state.savedPosition) {
          state.x = state.savedPosition.x;
          state.y = state.savedPosition.y;
          state.savedPosition = null;
        }
      } else {
        state.savedPosition = { x: state.x, y: state.y };
        state.status = 'maximized';
      }
      this.focus(id);
      this.changed(id, 'maximize');
    }

    focus(id) {
      const state = this.windows.get(id);
      if (!state?.open || state.status === 'minimized') return;
      this.activeId = id;
      state.z = ++this.nextZ;
      document.querySelectorAll('.window-frame').forEach(frame => {
        const frameState = this.windows.get(frame.dataset.windowId);
        if (frameState) frame.style.zIndex = frameState.z;
      });
      this.eventBus.emit('window:changed', { id, action: 'focus' });
    }

    move(id, x, y) {
      const state = this.windows.get(id);
      if (!state || state.status === 'maximized') return;
      state.x = Math.max(8, Math.min(x, window.innerWidth - 180));
      state.y = Math.max(36, Math.min(y, window.innerHeight - 80));
      const frame = document.querySelector(`[data-window-id="${id}"]`);
      if (frame) {
        frame.style.left = `${state.x}px`;
        frame.style.top = `${state.y}px`;
      }
    }

    setDragging(value) {
      this.isDragging = value;
    }

    get(id) {
      return this.windows.get(id);
    }

    all() {
      return [...this.windows.values()];
    }

    renderWindow(id, content) {
      const state = this.windows.get(id);
      if (!state?.open || state.status === 'minimized') return '';
      const status = state.status === 'maximized' ? ' is-maximized' : '';
      return `<section class="window-frame${status}" data-window-id="${id}" style="--window-width:${state.width}px;left:${state.x}px;top:${state.y}px;z-index:${state.z}">${content}</section>`;
    }

    center(state) {
      state.x = Math.max(12, Math.round((window.innerWidth - state.width) / 2));
      state.y = Math.max(44, Math.round((window.innerHeight - Math.min(window.innerHeight - 150, 700)) / 2));
    }

    topWindow() {
      return this.all()
        .filter(state => state.open && state.status !== 'minimized')
        .sort((a, b) => b.z - a.z)[0];
    }

    changed(id, action) {
      this.eventBus.emit('window:changed', { id, action });
    }
  };
})(window.DesktopUI = window.DesktopUI || {});
