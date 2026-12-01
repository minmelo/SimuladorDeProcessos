(function (namespace) {
  namespace.TelemetryProvider = class TelemetryProvider {
    constructor(getState) {
      this.getState = getState;
    }

    snapshot() {
      return this.getState() || {
        t: 0,
        pausado: false,
        procs: [],
        m: {},
        memoria: null,
        recursos: null,
        eventos: []
      };
    }
  };
})(window.DesktopUI = window.DesktopUI || {});
