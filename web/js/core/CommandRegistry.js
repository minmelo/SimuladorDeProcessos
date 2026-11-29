(function (namespace) {
  namespace.CommandRegistry = class CommandRegistry {
    constructor() {
      this.commands = new Map();
    }

    register(shortcut, execute) {
      this.commands.set(shortcut, execute);
    }

    execute(shortcut, ...args) {
      const command = this.commands.get(shortcut);
      return command ? command(...args) !== false : false;
    }
  };
})(window.DesktopUI = window.DesktopUI || {});
