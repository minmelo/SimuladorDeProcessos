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
          state.width = state.savedPosition.width;
          state.height = state.savedPosition.height;
          state.savedPosition = null;
        }
      } else {
        state.savedPosition = {
          x: state.x,
          y: state.y,
          width: state.width,
          height: state.height
        };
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
      const width = state.width || state.minWidth;
      state.x = Math.max(8, Math.min(x, window.innerWidth - Math.min(width, 180)));
      state.y = Math.max(34, Math.min(y, window.innerHeight - 80));
      const frame = document.querySelector(`[data-window-id="${id}"]`);
      if (frame) {
        frame.style.left = `${state.x}px`;
        frame.style.top = `${state.y}px`;
      }
    }

    resize(id, width, height) {
      const state = this.windows.get(id);
      if (!state || state.status === 'maximized') return;
      const maxWidth = Math.max(state.minWidth, window.innerWidth - state.x - 8);
      const maxHeight = Math.max(state.minHeight, window.innerHeight - state.y - 78);
      state.width = Math.max(state.minWidth, Math.min(width, maxWidth));
      state.height = height == null
        ? state.height
        : Math.max(state.minHeight, Math.min(height, maxHeight));
      const frame = document.querySelector(`[data-window-id="${id}"]`);
      if (frame) {
        frame.style.width = `${state.width}px`;
        if (state.height != null) frame.style.height = `${state.height}px`;
      }
    }

    resizeFromPointer(id, edge, clientX, clientY) {
      const state = this.windows.get(id);
      if (!state || state.status === 'maximized') return;
      let width = state.width;
      let height = state.height || state.minHeight;
      if (edge.includes('e')) width = clientX - state.x;
      if (edge.includes('s')) height = clientY - state.y;
      if (edge.includes('w')) {
        const right = state.x + state.width;
        width = right - clientX;
        if (width >= state.minWidth) state.x = Math.max(8, clientX);
      }
      if (edge.includes('n')) {
        const bottom = state.y + (state.height || state.minHeight);
        height = bottom - clientY;
        if (height >= state.minHeight) state.y = Math.max(34, clientY);
      }
      this.resize(id, width, height);
      this.move(id, state.x, state.y);
    }

    resizeByKeyboard(deltaWidth, deltaHeight) {
      const state = this.windows.get(this.activeId);
      if (!state?.open || state.status === 'maximized') return false;
      this.resize(state.id, state.width + deltaWidth, (state.height || state.minHeight) + deltaHeight);
      return true;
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
      const size = state.height ? `;height:${state.height}px` : '';
      return `<section class="window-frame${status}" data-window-id="${id}" style="--window-width:${state.width}px;left:${state.x}px;top:${state.y}px;z-index:${state.z}${size}">
        ${content}
        ${status ? '' : '<span class="resize-handle nw" data-resize-edge="nw"></span><span class="resize-handle n" data-resize-edge="n"></span><span class="resize-handle ne" data-resize-edge="ne"></span><span class="resize-handle e" data-resize-edge="e"></span><span class="resize-handle se" data-resize-edge="se"></span><span class="resize-handle s" data-resize-edge="s"></span><span class="resize-handle sw" data-resize-edge="sw"></span><span class="resize-handle w" data-resize-edge="w"></span>'}
      </section>`;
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
