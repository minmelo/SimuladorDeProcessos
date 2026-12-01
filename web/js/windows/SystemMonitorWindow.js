(function (namespace) {
  let activeSection = 'overview';
  namespace.setSystemMonitorSection = section => { activeSection = section; };
  namespace.getSystemMonitorSection = () => activeSection;

  const estadoNome = estado => ({
    P: 'PRONTO',
    E: 'EM_EXECUÇÃO',
    B: 'BLOQUEADO',
    C: 'CONCLUÍDO',
    X: 'ENCERRADO'
  }[estado] || 'dados indisponíveis');

  namespace.SystemMonitorWindow = class SystemMonitorWindow {
    constructor(telemetryProvider) {
      this.telemetry = telemetryProvider;
    }

    render() {
      const st = this.telemetry.snapshot();
      const memoria = st.memoria || null;
      const recursos = st.recursos || null;
      const processos = st.procs || [];
      const metricas = st.m || {};
      const frames = memoria?.quadros || [];
      const faultsPorProcesso = memoria?.faultsPorProcesso || {};
      const paginaHistorico = memoria?.historico || [];
      const tabelaPaginas = memoria?.tabelaPaginas || [];
      const bloqueados = recursos?.bloqueados || [];

      const frameCount = memoria?.frames || 0;
      const occupied = frames.filter(frame => frame.processo >= 0).length;
      const usage = frameCount ? Math.round(occupied / frameCount * 100) : 0;
      const frameGrid = frameCount
        ? Array.from({ length: frameCount }, (_, index) => {
            const frame = frames[index];
            if (!frame || frame.processo < 0) {
              return '<div class="sys-frame is-free"><b>F'+index+'</b><span>Livre</span><small>R=0</small></div>';
            }
            return `<div class="sys-frame is-used"><b>F${index}</b><span>P${frame.processo} / pág. ${frame.pagina}</span><small>R=${frame.referencia ? 1 : 0}</small></div>`;
          }).join('')
        : '<div class="data-unavailable">dados indisponíveis</div>';

      const resourceNames = recursos?.nomes || [];
      const available = recursos?.available || [];
      const totalResources = [3, 2, 3];
      const resourceRows = resourceNames.length
        ? resourceNames.map((name, index) => {
            const allocated = totalResources[index] - (available[index] ?? 0);
            return `<tr><td>${name}</td><td>${totalResources[index]}</td><td>${available[index] ?? 'dados indisponíveis'}</td><td>${allocated}</td></tr>`;
          }).join('')
        : '<tr><td colspan="4">dados indisponíveis</td></tr>';

      const processResources = recursos?.processos || [];
      const resourceProcessRows = processResources.length
        ? processResources.map(item => `<tr><td>${item.id}</td><td>${item.max.join(', ')}</td><td>${item.allocation.join(', ')}</td><td>${item.need.join(', ')}</td></tr>`).join('')
        : '<tr><td colspan="4">dados indisponíveis</td></tr>';

      const bankSequence = recursos?.sequenciaSegura?.length
        ? recursos.sequenciaSegura.join(' → ')
        : 'Nenhuma sequência encontrada';

      return `<div class="system-monitor">
        <aside class="system-monitor-nav">
          <button type="button" class="${activeSection === 'overview' ? 'is-selected' : ''}" data-system-section="overview">Visão geral</button>
          <button type="button" class="${activeSection === 'memory' ? 'is-selected' : ''}" data-system-section="memory">Memória RAM</button>
          <button type="button" class="${activeSection === 'banker' ? 'is-selected' : ''}" data-system-section="banker">Banqueiro</button>
          <button type="button" class="${activeSection === 'resources' ? 'is-selected' : ''}" data-system-section="resources">Recursos</button>
          <button type="button" class="${activeSection === 'events' ? 'is-selected' : ''}" data-system-section="events">Eventos</button>
        </aside>
        <div class="system-monitor-scroll" data-scroll-key="system-monitor">
          <section data-system-content="overview" class="${activeSection === 'overview' ? '' : 'is-hidden'}">
            <h2>Estado geral da simulação</h2>
            <div class="sys-kpis">
              ${this.kpi('Tempo', st.t ?? 'dados indisponíveis', 'unidades')}
              ${this.kpi('Simulação', st.pausado ? 'Pausada' : 'Em execução', '')}
              ${this.kpi('Política', st.alg || 'dados indisponíveis', '')}
              ${this.kpi('Quantum', st.alg?.includes('q=') ? st.alg.match(/q=(\\d+)/)?.[1] || 'dados indisponíveis' : 'dados indisponíveis', 's')}
              ${this.kpi('Turnaround médio', metricas.ta ?? 'dados indisponíveis', 's')}
              ${this.kpi('Resposta média', metricas.resp ?? 'dados indisponíveis', 's')}
              ${this.kpi('Utilização da CPU', metricas.cpu != null ? metricas.cpu+'%' : 'dados indisponíveis', '')}
              ${this.kpi('Throughput', metricas.thr ?? 'dados indisponíveis', 'proc/tick')}
              ${this.kpi('Trocas de contexto', metricas.ctx ?? 'dados indisponíveis', '')}
            </div>
            <h3>Processos</h3>
            ${this.processTable(processos)}
          </section>
          <section data-system-content="memory" class="${activeSection === 'memory' ? '' : 'is-hidden'}">
            <h2>Memória RAM e Segunda Chance</h2>
            <div class="sys-kpis">
              ${this.kpi('Frames', memoria?.frames ?? 'dados indisponíveis', '')}
              ${this.kpi('Em uso', occupied, '')}
              ${this.kpi('Percentual', usage+'%', '')}
              ${this.kpi('Page Faults', memoria?.faults ?? 'dados indisponíveis', '')}
              ${this.kpi('Substituições', memoria?.substituicoes ?? 'dados indisponíveis', '')}
            </div>
            <div class="sys-legend"><span><i class="legend-used"></i>Ocupado</span><span><i class="legend-free"></i>Livre</span><span>R=bit de referência</span></div>
            <div class="sys-frame-grid">${frameGrid}</div>
            <h3>Page Faults por processo</h3>
            ${Object.keys(faultsPorProcesso).length ? this.simpleTable(['Processo','Faults'], Object.entries(faultsPorProcesso).map(([pid, count]) => [pid,count])) : '<div class="data-unavailable">dados indisponíveis</div>'}
            <h3>Histórico de falhas e substituições</h3>
            ${paginaHistorico.length ? this.simpleTable(['Tempo','Processo','Página','Fault','Página removida','Dono removido'], paginaHistorico.map(item => [item.t,item.processo,item.pagina,item.pageFault?'Sim':'Não',item.paginaSubstituida,item.processoSubstituido])) : '<div class="data-unavailable">dados indisponíveis</div>'}
            <h3>Tabela de páginas efetiva</h3>
            ${tabelaPaginas.length ? this.simpleTable(['Processo','Página lógica','Quadro','Referência','Validade'], tabelaPaginas.map(item => [item.processo,item.pagina,item.quadro,item.referencia?'1':'0',item.valida?'1':'0'])) : '<div class="data-unavailable">dados indisponíveis</div>'}
          </section>
          <section data-system-content="banker" class="${activeSection === 'banker' ? '' : 'is-hidden'}">
            <h2>Algoritmo do Banqueiro</h2>
            ${this.simpleTable(['Vetores','Valores'], [['Available',(recursos?.available || 'dados indisponíveis').join?.(', ') || 'dados indisponíveis'],['Work',(recursos?.work || 'dados indisponíveis').join?.(', ') || 'dados indisponíveis']])}
            <h3>Máximos, alocações e necessidades</h3>
            ${processResources.length ? this.simpleTable(['Processo','Max','Allocation','Need'], processResources.map(item => [item.id,item.max.join(', '),item.allocation.join(', '),item.need.join(', ')])) : '<div class="data-unavailable">dados indisponíveis</div>'}
            <h3>Última verificação de segurança</h3>
            <div class="sys-status ${recursos?.verificacaoSegura ? 'is-safe' : 'is-unsafe'}">${recursos?.resultadoSeguranca || 'dados indisponíveis'}</div>
            <p><b>Sequência segura:</b> ${bankSequence}</p>
          </section>
          <section data-system-content="resources" class="${activeSection === 'resources' ? '' : 'is-hidden'}">
            <h2>Recursos e bloqueios</h2>
            <h3>Instâncias por recurso</h3>
            ${this.simpleTable(['Recurso','Total','Disponível','Alocado'], resourceNames.map((name,index)=>[name,totalResources[index],available[index] ?? 'dados indisponíveis',totalResources[index]-(available[index] ?? 0)]))}
            <h3>Alocação por processo</h3>
            ${processResources.length ? this.simpleTable(['Processo','Max','Allocation','Need'], processResources.map(item=>[item.id,item.max.join(', '),item.allocation.join(', '),item.need.join(', ')])) : '<div class="data-unavailable">dados indisponíveis</div>'}
            <h3>Processos bloqueados</h3>
            ${bloqueados.length ? this.simpleTable(['Processo','Nome','Motivo'], bloqueados.map(item=>[item.processo,item.nome,item.motivo])) : '<div class="data-unavailable">Nenhum processo bloqueado</div>'}
            <h3>Requisições negadas</h3>
            ${recursos?.requisicoesNegadas?.length ? this.simpleTable(['Evento'], recursos.requisicoesNegadas.map(item=>[item])) : '<div class="data-unavailable">Nenhuma requisição negada registrada</div>'}
            <p><b>Ciclo de espera:</b> ${recursos?.cicloEspera || 'dados indisponíveis'}</p>
          </section>
          <section data-system-content="events" class="${activeSection === 'events' ? '' : 'is-hidden'}">
            <h2>Eventos da simulação</h2>
            ${(st.eventos || []).length ? (st.eventos || []).slice().reverse().map(evento=>`<div class="sys-event">${evento}</div>`).join('') : '<div class="data-unavailable">dados indisponíveis</div>'}
          </section>
        </div>
      </div>`;
    }

    kpi(label, value, unit) {
      return `<div class="sys-kpi"><span>${label}</span><b>${value}</b><small>${unit}</small></div>`;
    }

    processTable(processos) {
      if (!processos.length) return '<div class="data-unavailable">dados indisponíveis</div>';
      return this.simpleTable(['PID','Nome','Estado','Chegada','CPU total','Restante','Fim'], processos.map(p=>[
        p.uid || p.n,
        p.nome,
        estadoNome(p.e),
        p.cheg,
        p.tot,
        p.rest,
        p.fim ?? 'dados indisponíveis'
      ]));
    }

    simpleTable(headers, rows) {
      return `<div class="sys-table"><table><thead><tr>${headers.map(header=>`<th>${header}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(cell=>`<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    }
  };

  namespace.renderSystemMonitor = (telemetryProvider) => new namespace.SystemMonitorWindow(telemetryProvider).render();
})(window.DesktopUI = window.DesktopUI || {});
