(function (namespace) {
  namespace.WindowState = class WindowState {
    constructor(id, title, width) {
      this.id = id;
      this.title = title;
      this.width = width;
      this.height = null;
      this.minWidth = id === 'monitor' ? 700 : (id === 'system-monitor' ? 520 : 420);
      this.minHeight = id === 'monitor' ? 430 : (id === 'system-monitor' ? 360 : 300);
      this.open = false;
      this.status = 'normal';
      this.x = null;
      this.y = null;
      this.z = 1;
      this.savedPosition = null;
    }

    restore() {
      this.status = 'normal';
    }
  };
})(window.DesktopUI = window.DesktopUI || {});
