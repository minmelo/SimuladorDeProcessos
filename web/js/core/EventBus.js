(function (namespace) {
  namespace.EventBus = class EventBus {
    constructor() {
      this.listeners = new Map();
    }

    on(name, listener) {
      const listeners = this.listeners.get(name) || new Set();
      listeners.add(listener);
      this.listeners.set(name, listeners);
      return () => listeners.delete(listener);
    }

    emit(name, detail) {
      this.listeners.get(name)?.forEach(listener => listener(detail));
    }
  };
})(window.DesktopUI = window.DesktopUI || {});
