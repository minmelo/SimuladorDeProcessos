from pathlib import Path

ROOT = Path(__file__).parent
MODULES = (
    "js/core/EventBus.js",
    "js/core/CommandRegistry.js",
    "js/core/TelemetryProvider.js",
    "js/windows/WindowState.js",
    "js/managers/WindowManager.js",
    "js/managers/DockManager.js",
    "js/managers/HelpManager.js",
    "js/managers/InputManager.js",
    "js/managers/DesktopFacade.js",
    "js/windows/SystemMonitorWindow.js",
    "js/simulator.js",
    "js/main.js",
)

styles = (ROOT / "css/base.css").read_text()
scripts = "\n".join(
    f'<script data-module="{module}">\n{(ROOT / module).read_text()}</script>'
    for module in MODULES
)
page = f"""<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#171a2a">
  <title>Simulador de Processos • Desktop</title>
  <style>
{styles}
  </style>
</head>
<body>
  <main id="app"></main>
  {scripts}
</body>
</html>
"""
(ROOT / "index.html").write_text(page)
