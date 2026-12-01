package Sistema;

import java.util.*;
import java.util.concurrent.ConcurrentLinkedQueue;
import Apps.*;
import Escalonador.protocolEscalonador;
import Processos.*;
import Memoria.GerenciadorSegundaChance;
import Memoria.FrameMemoria;
import Recursos.Banqueiro;

public class Kernel implements Lancador {
    private static final int PRAZO_USUARIO = 200;
    private static final int ID_USUARIO = 100;
    private static final int QUANTIDADE_FRAMES = 64;

    private final protocolEscalonador esc;
    private volatile int tickMs;
    private final Scanner entrada;

    private final List<TarefaSistema> tarefas = List.of(
            new TarefaSistema(1, "Kernel",              120, 1, 120),
            new TarefaSistema(2, "Gerenciador memória", 20, 2, 20),
            new TarefaSistema(3, "Sistema de arquivos", 25, 2, 25),
            new TarefaSistema(4, "Relógio/Interface",    5, 1,  5)
    );

    private final Map<String, Aplicativo> apps = new LinkedHashMap<>();
    private final Map<Integer, ProcessosProtocol> ativos = new LinkedHashMap<>();
    private final List<ProcessosProtocol> historico = new ArrayList<>();
    // Cada execução periódica tem uma identidade própria, mesmo reutilizando S1-S4.
    private final Map<ProcessosProtocol, Integer> execucoesSistema = new IdentityHashMap<>();
    private final Map<Integer, Integer> contadorExecucoesSistema = new HashMap<>();
    private final Map<ProcessosProtocol, String> estadoHistorico = new IdentityHashMap<>();
    private final List<ProcessosProtocol> bloqueados = new ArrayList<>();
    private final Queue<String> comandos = new ConcurrentLinkedQueue<>();
    private final GerenciadorSegundaChance memoria = new GerenciadorSegundaChance(QUANTIDADE_FRAMES);
    private final Banqueiro banqueiro = new Banqueiro();
    private final Map<Integer, Integer> bloqueadosMemoria = new LinkedHashMap<>();
    private final Map<Integer, int[]> solicitacoesNegadas = new LinkedHashMap<>();
    private final List<String> eventosSistema = new ArrayList<>();
    private final List<String> requisicoesNegadasHistorico = new ArrayList<>();

    private volatile int relogio = 0;
    private volatile boolean ligado = true;
    private int proximoId = ID_USUARIO;
    private int ultimoId = -1;
    private boolean ocioso = false;
    private boolean mostrarSistema = true;
    private int deadlinesPerdidos = 0;

    // ---------- métricas e modo cenário ----------
    private final Metricas metricas = new Metricas();
    private final List<Processo> futuros = new ArrayList<>();   // chegadas agendadas
    private boolean verbose = true;
    private boolean encerrarAoTerminar = false;
    private boolean gui = false;
    private volatile boolean pausado = false;
    private volatile int passos = 0;
    private int fatia = 0;
    private Thread daemon;

    public Kernel(protocolEscalonador esc, int tickMs, Scanner entrada) {
        this.esc = esc;
        this.tickMs = tickMs;
        this.entrada = entrada;
        for (Aplicativo a : List.of(new Jogo(this), new RedeSocial(this),
                new Calculadora(this), new Navegador(this))) {
            apps.put(a.nome(), a);
        }
    }

    /** Modo interface web: sem terminal nem tarefas de sistema; controlado pelo Servidor. */
    public Kernel(protocolEscalonador esc, int tickMs) {
        this(esc, tickMs, null);
        this.gui = true;
        this.verbose = false;
    }

    /** Modo cenário: sem teclado, sem daemon, sem pausa; termina sozinho quando
     *  não há mais processos. Use agendar(...) para definir os processos. */
    public Kernel(protocolEscalonador esc, boolean verbose) {
        this(esc, 0, null);
        this.encerrarAoTerminar = true;
        this.verbose = verbose;
    }

    // ---------- ciclo de vida ----------
    public void iniciar() {
        if (encerrarAoTerminar) {
            println("Simulação iniciada com " + esc.nome() + ".");
        } else {
            if (!gui) iniciarLeitor();
            daemon = new DaemonSistema(this, tarefas, tickMs);
            daemon.start();
            println("SO iniciado com " + esc.nome() + ". Digite 'ajuda'.");
        }
        while (ligado) {
            if (!pausado || passos > 0) {
                if (passos > 0) passos--;
                tick();
            }
            dormir();
        }
        println("SO encerrado em t=" + relogio
                + " (deadlines perdidos: " + deadlinesPerdidos + ")");
        if (verbose) resumo().imprimir();
    }

    /** Métricas da simulação (válidas ao final da execução). */
    public Metricas.Resumo resumo() {
        return metricas.resumir(esc.nome(), relogio, deadlinesPerdidos);
    }

    private synchronized void tick() {
        processarComandos();
        admitirChegadas();
        desbloquear();
        desbloquearMemoria();
        desbloquearRecursos();
        executarCpu();
        if (encerrarAoTerminar && futuros.isEmpty() && ativos.isEmpty()) ligado = false;
    }

    private void iniciarLeitor() {
        var t = new Thread(() -> {
            while (entrada.hasNextLine()) comandos.add(entrada.nextLine());
            comandos.add("sair");
        });
        t.setDaemon(true);
        t.start();
    }

    // ---------- API usada pelos apps e pelo daemon ----------
    public int agora() { return relogio; }

    public synchronized int lancar(String nome, int burst, int ioApos, int ioDuracao) {
        int id = proximoId++;
        admitir(new Processo(id, nome, relogio, burst,
                relogio + PRAZO_USUARIO, ioApos, ioDuracao));
        return id;
    }

    /** Agenda um processo para chegar no instante 'chegada' (usado nos cenários). */
    public synchronized int agendar(String nome, int chegada, int burst,
                                    int ioApos, int ioDuracao, int prazoRel) {
        int id = proximoId++;
        futuros.add(new Processo(id, nome, chegada, burst,
                chegada + prazoRel, ioApos, ioDuracao));
        return id;
    }

    public synchronized void liberarSistema(TarefaSistema t) {
        if (ativos.containsKey(t.id())) {
            deadlinesPerdidos++;
            if (mostrarSistema)
                println("tempo " + relogio + ": ATRASO, " + t.nome() + " ainda não terminou");
            return;
        }
        Processo processo = new Processo(t.id(), t.nome(), relogio, t.burst(),
                relogio + t.deadlineRel());
        int numeroExecucao = contadorExecucoesSistema.merge(t.id(), 1, Integer::sum);
        execucoesSistema.put(processo, numeroExecucao);
        admitir(processo);
    }

    // ---------- núcleo da simulação ----------
    private void admitir(ProcessosProtocol p) {
        p.setEstado(Estados.PRONTO);
        ativos.put(p.getId(), p);
        banqueiro.registrar(p);
        esc.admitir(p);
        log(p, "chegou à fila de prontos");
    }

    private void admitirChegadas() {
        var it = futuros.iterator();
        while (it.hasNext()) {
            var p = it.next();
            if (p.getChegada() <= relogio) {
                it.remove();
                admitir(p);
            }
        }
    }

    private void desbloquear() {
        var it = bloqueados.iterator();
        while (it.hasNext()) {
            var p = it.next();
            if (relogio >= p.getBloqueadoAte()) {
                it.remove();
                p.setEstado(Estados.PRONTO);
                esc.admitir(p);
                log(p, "terminou a E/S e voltou à fila de prontos");
            }
        }
    }

    private void desbloquearMemoria() {
        var it = bloqueadosMemoria.entrySet().iterator();
        while (it.hasNext()) {
            var entrada = it.next();
            if (relogio < entrada.getValue()) continue;
            var p = ativos.get(entrada.getKey());
            if (p != null) {
                p.setEstado(Estados.PRONTO);
                esc.admitir(p);
                log(p, "retornou à fila após Page Fault");
            }
            it.remove();
        }
    }

    private void desbloquearRecursos() {
        var it = solicitacoesNegadas.entrySet().iterator();
        while (it.hasNext()) {
            var entrada = it.next();
            var p = ativos.get(entrada.getKey());
            if (p == null) {
                it.remove();
                continue;
            }
            var resultado = banqueiro.solicitar(p, entrada.getValue());
            if (!resultado.concedido()) continue;
            p.setEstado(Estados.PRONTO);
            esc.admitir(p);
            println("tempo " + relogio + ": recursos concedidos ao processo "
                    + p.getId() + " após liberar recursos");
            it.remove();
        }
    }

    private boolean solicitaRecursos(ProcessosProtocol p) {
        if (solicitacoesNegadas.containsKey(p.getId())) return false;
        int[] need = banqueiro.getNeed(p.getId());
        if (need.length == 0) return false;
        for (int quantidade : need)
            if (quantidade > 0) return true;
        return false;
    }

    private int proximoRecurso(ProcessosProtocol p) {
        int[] need = banqueiro.getNeed(p.getId());
        int inicio = Math.abs(relogio + p.getId()) % Banqueiro.NOMES_RECURSOS.length;
        for (int deslocamento = 0; deslocamento < need.length; deslocamento++) {
            int indice = (inicio + deslocamento) % need.length;
            if (need[indice] > 0) return indice;
        }
        return -1;
    }

    private void executarCpu() {
        var p = esc.escolher();
        if (p == null) {
            if (!ocioso) { println("tempo " + relogio + ": CPU ociosa"); ocioso = true; }
            ultimoId = -1;
            relogio++;
            return;
        }
        ocioso = false;
        fatia = (p.getId() == ultimoId) ? fatia + 1 : 1;

        log(p, p.getId() == ultimoId ? "continua em execução" : "entrou em execução");
        p.setEstado(Estados.EM_EXECUCAO);
        p.registrarInicio(relogio);

        int pagina = ((p.getId() % 8) * 4)
                + ((p.getTempoRestante() / 2) % 4);
        var acesso = memoria.acessar(p.getId(), pagina, relogio);
        if (acesso.pageFault()) {
            println("tempo " + relogio + ": processo " + p.getId()
                    + " solicitou página " + pagina + " (Page Fault)");
            if (acesso.paginaSubstituida() >= 0) {
                println("tempo " + relogio + ": Segunda Chance substituiu página "
                        + acesso.paginaSubstituida() + " do processo "
                        + acesso.processoSubstituido() + " pelo processo "
                        + p.getId());
            }
            p.setEstado(Estados.BLOQUEADO);
            bloqueadosMemoria.put(p.getId(), relogio + 1);
            esc.remover(p.getId());
            ultimoId = -1;
            relogio++;
            return;
        }

        if (relogio % 3 == Math.abs(p.getId() % 3)
                && solicitaRecursos(p)) {
            int indice = proximoRecurso(p);
            if (indice < 0) {
                metricas.registrarExecucao(p);
                p.executar(1);
                ultimoId = p.getId();
                relogio++;
            } else {
            int[] pedido = new int[Banqueiro.NOMES_RECURSOS.length];
            pedido[indice] = 1;
            var resultado = banqueiro.solicitar(p, pedido);
            println("tempo " + relogio + ": processo " + p.getId()
                    + " solicitou 1 " + Banqueiro.NOMES_RECURSOS[indice]);
            if (!resultado.concedido()) {
                println("tempo " + relogio + ": Algoritmo do Banqueiro detectou estado inseguro. "
                        + "Processo " + p.getId() + " bloqueado.");
                requisicoesNegadasHistorico.add("tempo " + relogio + ": processo " + p.getId()
                        + " teve 1 " + Banqueiro.NOMES_RECURSOS[indice]
                        + " negado — " + resultado.mensagem());
                while (requisicoesNegadasHistorico.size() > 50)
                    requisicoesNegadasHistorico.remove(0);
                solicitacoesNegadas.put(p.getId(), pedido);
                p.setEstado(Estados.BLOQUEADO);
                esc.remover(p.getId());
                ultimoId = -1;
                relogio++;
                return;
            }
            metricas.registrarExecucao(p);
            p.executar(1);
            ultimoId = p.getId();
            relogio++;
            }
        } else {
            metricas.registrarExecucao(p);
            p.executar(1);
            ultimoId = p.getId();
            relogio++;
        }

        if (p.terminou()) {
            p.registrarConclusao(relogio);
            ativos.remove(p.getId());
            memoria.liberarProcesso(p.getId());
            banqueiro.liberarProcesso(p.getId());
            solicitacoesNegadas.remove(p.getId());
            bloqueadosMemoria.remove(p.getId());
            historico.add(p);
            estadoHistorico.put(p, "C");
            boolean perdeu = p.getConclusao() > p.getDeadline();
            if (perdeu) deadlinesPerdidos++;
            metricas.registrarConclusao(p);   // inclui as tarefas de sistema
            log(p, "concluído (espera=" + p.getEspera() + ", retorno=" + p.getRetorno() + ")"
                    + (perdeu ? " [PERDEU DEADLINE]" : ""));
            esc.aposTick(p);
            ultimoId = -1;
        } else if (p.deveBloquear()) {
            p.bloquear(relogio);
            bloqueados.add(p);
            esc.aposTick(p);
            esc.remover(p.getId());            // sai da fila de prontos
            log(p, "foi bloqueado (E/S até t=" + p.getBloqueadoAte() + ")");
            ultimoId = -1;
        } else {
            p.setEstado(Estados.PRONTO);
            esc.aposTick(p);
        }
    }

    private void log(ProcessosProtocol p, String msg) {
        if (p.getId() < ID_USUARIO && !mostrarSistema) return;
        String evento = "tempo " + relogio + ": processo " + p.getId()
                + " (" + p.getNome() + ") " + msg;
        eventosSistema.add(evento);
        while (eventosSistema.size() > 100) eventosSistema.remove(0);
        println(evento);
    }

    // ---------- terminal ----------
    private void processarComandos() {
        String linha;
        while ((linha = comandos.poll()) != null) {
            var a = linha.trim().split("\\s+");
            if (a[0].isEmpty()) continue;
            String cmd = a[0].toLowerCase();

            if (apps.containsKey(cmd)) {
                var app = apps.get(cmd);
                if (a.length < 2 || !app.executar(a[1], Arrays.copyOfRange(a, 2, a.length)))
                    println("Ações de " + cmd + ": " + app.acoes());
                continue;
            }
            switch (cmd) {
                case "ps"         -> listar();
                case "memoria"    -> listarMemoria();
                case "recursos"   -> listarRecursos();
                case "fechar"     -> fechar(a);
                case "logsistema" -> mostrarSistema = a.length > 1 && a[1].equalsIgnoreCase("on");
                case "ajuda"      -> ajuda();
                case "sair"       -> ligado = false;
                default           -> println("Comando desconhecido. Digite 'ajuda'.");
            }
        }
    }

    private void fechar(String[] a) {
        try {
            int id = Integer.parseInt(a[1]);
            if (id < ID_USUARIO) { println("Processo do sistema não pode ser encerrado."); return; }
            var p = ativos.remove(id);
            if (p == null) { println("Processo " + id + " não existe."); return; }
            bloqueados.remove(p);
            bloqueadosMemoria.remove(id);
            solicitacoesNegadas.remove(id);
            memoria.liberarProcesso(id);
            banqueiro.liberarProcesso(id);
            esc.remover(id);
            p.registrarConclusao(relogio);
            historico.add(p);
            estadoHistorico.put(p, "X");
            if (ultimoId == id) ultimoId = -1;
            log(p, "foi encerrado pelo usuário");
        } catch (RuntimeException e) {
            println("Uso: fechar <id>");
        }
    }

    private void listar() {
        println("t=" + relogio + " | " + esc.nome());
        println("  ID  NOME                       CHEGADA TOTAL REST  ESTADO");
        for (var p : ativos.values()) {
            println(String.format("%s %-3d %-26s %-7d %-5d %-5d %s",
                    p.getId() == ultimoId ? "*" : " ", p.getId(), p.getNome(),
                    p.getChegada(), p.getTempoTotal(), p.getTempoRestante(), p.getEstado()));
        }
    }

    private void listarMemoria() {
        println("Memória física: " + memoria.getTabela().quantidadeFrames()
                + " quadros | Page Faults=" + memoria.getPageFaults()
                + " | substituições=" + memoria.getSubstituicoes());
        var frames = memoria.getTabela().getFrames();
        for (int i = 0; i < frames.length; i++) {
            var frame = frames[i];
            println("  Frame " + i + ": "
                    + (frame.ocupado()
                        ? "processo " + frame.getProcessoId() + ", página " + frame.getPagina()
                          + ", R=" + (frame.getReferencia() ? 1 : 0)
                        : "livre"));
        }
    }

    private void listarRecursos() {
        println("Recursos disponíveis: " + Arrays.toString(banqueiro.getAvailable()));
        for (int id : banqueiro.getRegistrados()) {
            println("  Processo " + id
                    + " | Max=" + Arrays.toString(banqueiro.getMax(id))
                    + " | Allocation=" + Arrays.toString(banqueiro.getAllocation(id))
                    + " | Need=" + Arrays.toString(banqueiro.getNeed(id)));
        }
    }

    private void ajuda() {
        println("<app> <ação> | ps | memoria | recursos | fechar <id> | logsistema on|off | sair");
        apps.values().forEach(a -> println("  " + a.nome() + ": " + a.acoes()));
        println("  calculadora calcular 2 + 3");
    }

    // ---------- controle e estado para a interface web ----------
    public void parar() { ligado = false; if (daemon != null) daemon.interrupt(); }
    public void pausar(boolean v) { pausado = v; }
    public void passo() { passos++; }
    public void setTickMs(int ms) { tickMs = ms; }
    public synchronized void encerrarProcesso(int n) { fechar(new String[]{"fechar", "" + (n + ID_USUARIO - 1)}); }

    public synchronized String estadoJson() {
        var sb = new StringBuilder("{\"on\":true,\"t\":").append(relogio)
                .append(",\"pausado\":").append(pausado)
                .append(",\"alg\":\"").append(escaparJson(esc.nome())).append("\",\"fatia\":").append(fatia)
                .append(",\"procs\":[");

        boolean primeiro = true;

        // Processos que ainda estão ativos.
        for (var p : ativos.values()) {
            if (!primeiro) sb.append(',');
            primeiro = false;

            String estado = bloqueados.contains(p)
                    || bloqueadosMemoria.containsKey(p.getId())
                    || solicitacoesNegadas.containsKey(p.getId()) ? "B"
                    : (p.getId() == ultimoId ? "E" : "P");
            boolean sistema = p.getId() < ID_USUARIO;
            int numero = numeroProcesso(p);

            sb.append("{\"n\":").append(numero)
                    .append(",\"s\":").append(sistema)
                    .append(",\"uid\":\"").append(uidProcesso(p)).append("\"")
                    .append(",\"nome\":\"").append(escaparJson(p.getNome())).append("\"")
                    .append(",\"tot\":").append(p.getTempoTotal())
                    .append(",\"rest\":").append(p.getTempoRestante())
                    .append(",\"cheg\":").append(p.getChegada())
                    .append(",\"fim\":null")
                    .append(",\"e\":\"").append(estado).append("\"}");
        }

        // Cada objeto representa uma execução concluída/encerrada.
        for (var p : historico) {
            if (!primeiro) sb.append(',');
            primeiro = false;

            boolean sistema = p.getId() < ID_USUARIO;
            int numero = numeroProcesso(p);

            sb.append("{\"n\":").append(numero)
                    .append(",\"s\":").append(sistema)
                    .append(",\"uid\":\"").append(uidProcesso(p)).append("\"")
                    .append(",\"nome\":\"").append(escaparJson(p.getNome())).append("\"")
                    .append(",\"tot\":").append(p.getTempoTotal())
                    .append(",\"rest\":0")
                    .append(",\"cheg\":").append(p.getChegada())
                    .append(",\"fim\":").append(p.getConclusao())
                    .append(",\"e\":\"").append(estadoHistorico.getOrDefault(p, "C")).append("\"}");
        }

        var m = resumo();
        return sb.append("],\"memoria\":{\"frames\":").append(memoria.getTabela().quantidadeFrames())
                .append(",\"faults\":").append(memoria.getPageFaults())
                .append(",\"substituicoes\":").append(memoria.getSubstituicoes())
                .append(",\"quadros\":").append(framesJson())
                .append(",\"faultsPorProcesso\":").append(faultsPorProcessoJson())
                .append(",\"historico\":").append(historicoMemoriaJson())
                .append(",\"tabelaPaginas\":").append(tabelaPaginasJson()).append("}")
                .append(",\"recursos\":{\"nomes\":[\"impressoras\",\"discos\",\"portas\"]")
                .append(",\"available\":").append(vetorJson(banqueiro.getAvailable()))
                .append(",\"work\":").append(vetorJson(banqueiro.getWork()))
                .append(",\"verificacaoSegura\":").append(banqueiro.isUltimaVerificacaoSegura())
                .append(",\"resultadoSeguranca\":\"").append(escaparJson(banqueiro.getUltimoResultado())).append("\"")
                .append(",\"sequenciaSegura\":").append(listaInteirosJson(banqueiro.getUltimaSequencia()))
                .append(",\"processos\":").append(recursosJson())
                .append(",\"bloqueados\":").append(bloqueiosJson())
                .append(",\"requisicoesNegadas\":").append(listaStringsJson(requisicoesNegadasHistorico))
                .append(",\"cicloEspera\":\"dados indisponíveis\"}")
                .append(",\"eventos\":").append(listaStringsJson(eventosSistema))
                .append(",\"m\":{\"conc\":").append(m.concluidos())
                .append(",\"ta\":").append(String.format(Locale.ROOT, "%.2f", m.turnaroundMedio()))
                .append(",\"resp\":").append(String.format(Locale.ROOT, "%.2f", m.respostaMedio()))
                .append(",\"cpu\":").append(String.format(Locale.ROOT, "%.1f", m.utilizacaoCpu() * 100))
                .append(",\"thr\":").append(String.format(Locale.ROOT, "%.3f", m.throughput()))
                .append(",\"ctx\":").append(m.trocasContexto()).append("}}").toString();
    }

    private String framesJson() {
        var sb = new StringBuilder("[");
        var frames = memoria.getTabela().getFrames();
        for (int i = 0; i < frames.length; i++) {
            if (i > 0) sb.append(',');
            var frame = frames[i];
            sb.append("{\"processo\":").append(frame.getProcessoId())
                    .append(",\"pagina\":").append(frame.getPagina())
                    .append(",\"referencia\":").append(frame.getReferencia()).append('}');
        }
        return sb.append(']').toString();
    }

    private String faultsPorProcessoJson() {
        var sb = new StringBuilder("{");
        boolean primeiro = true;
        for (var entrada : memoria.getFaultsPorProcesso().entrySet()) {
            if (!primeiro) sb.append(',');
            primeiro = false;
            sb.append('"').append(entrada.getKey()).append("\":").append(entrada.getValue());
        }
        return sb.append('}').toString();
    }

    private String historicoMemoriaJson() {
        var sb = new StringBuilder("[");
        boolean primeiro = true;
        for (var resultado : memoria.getHistorico()) {
            if (!primeiro) sb.append(',');
            primeiro = false;
            sb.append("{\"t\":").append(resultado.tempo())
                    .append(",\"processo\":").append(resultado.processoId())
                    .append(",\"pagina\":").append(resultado.pagina())
                    .append(",\"pageFault\":").append(resultado.pageFault())
                    .append(",\"paginaSubstituida\":").append(resultado.paginaSubstituida())
                    .append(",\"processoSubstituido\":").append(resultado.processoSubstituido())
                    .append('}');
        }
        return sb.append(']').toString();
    }

    private String tabelaPaginasJson() {
        var sb = new StringBuilder("[");
        boolean primeiro = true;
        for (var frame : memoria.getTabela().getFrames()) {
            if (!frame.ocupado()) continue;
            if (!primeiro) sb.append(',');
            primeiro = false;
            sb.append("{\"processo\":").append(frame.getProcessoId())
                    .append(",\"pagina\":").append(frame.getPagina())
                    .append(",\"quadro\":").append(indiceFrame(frame))
                    .append(",\"referencia\":").append(frame.getReferencia())
                    .append(",\"valida\":true}");
        }
        return sb.append(']').toString();
    }

    private int indiceFrame(Memoria.FrameMemoria procurado) {
        var frames = memoria.getTabela().getFrames();
        for (int i = 0; i < frames.length; i++)
            if (frames[i] == procurado) return i;
        return -1;
    }

    private static String listaInteirosJson(List<Integer> valores) {
        var sb = new StringBuilder("[");
        for (int i = 0; i < valores.size(); i++) {
            if (i > 0) sb.append(',');
            sb.append(valores.get(i));
        }
        return sb.append(']').toString();
    }

    private static String listaStringsJson(List<String> valores) {
        var sb = new StringBuilder("[");
        for (int i = 0; i < valores.size(); i++) {
            if (i > 0) sb.append(',');
            sb.append('"').append(escaparJson(valores.get(i))).append('"');
        }
        return sb.append(']').toString();
    }

    private String bloqueiosJson() {
        var sb = new StringBuilder("[");
        boolean primeiro = true;
        for (var p : ativos.values()) {
            String motivo = null;
            if (bloqueadosMemoria.containsKey(p.getId()))
                motivo = "Page Fault";
            else if (solicitacoesNegadas.containsKey(p.getId()))
                motivo = "Recurso negado pelo Banqueiro";
            else if (bloqueados.contains(p))
                motivo = "E/S";
            if (motivo == null) continue;
            if (!primeiro) sb.append(',');
            primeiro = false;
            sb.append("{\"processo\":").append(p.getId())
                    .append(",\"uid\":\"").append(uidProcesso(p)).append("\"")
                    .append(",\"nome\":\"").append(escaparJson(p.getNome())).append("\"")
                    .append(",\"motivo\":\"").append(escaparJson(motivo)).append("\"}");
        }
        return sb.append(']').toString();
    }

    private int numeroProcesso(ProcessosProtocol p) {
        return p.getId() < ID_USUARIO ? p.getId() : p.getId() - ID_USUARIO + 1;
    }

    private String uidProcesso(ProcessosProtocol p) {
        if (p.getId() < ID_USUARIO)
            return "S" + p.getId() + "#" + execucoesSistema.getOrDefault(p, 1);
        return "P" + String.format(Locale.ROOT, "%02d", numeroProcesso(p));
    }

    private static String vetorJson(int[] vetor) {
        var sb = new StringBuilder("[");
        for (int i = 0; i < vetor.length; i++) {
            if (i > 0) sb.append(',');
            sb.append(vetor[i]);
        }
        return sb.append(']').toString();
    }

    private String recursosJson() {
        var sb = new StringBuilder("[");
        boolean primeiro = true;
        for (int id : banqueiro.getRegistrados()) {
            if (!primeiro) sb.append(',');
            primeiro = false;
            sb.append("{\"id\":").append(id)
                    .append(",\"max\":").append(vetorJson(banqueiro.getMax(id)))
                    .append(",\"allocation\":").append(vetorJson(banqueiro.getAllocation(id)))
                    .append(",\"need\":").append(vetorJson(banqueiro.getNeed(id)))
                    .append('}');
        }
        return sb.append(']').toString();
    }

    private static String escaparJson(String valor) {
        return valor.replace("\\", "\\\\")
                .replace("\"", "\\\"")
                .replace("\r", "\\r")
                .replace("\n", "\\n");
    }

    private void println(String s) {
        if (!eventosSistema.contains(s)) {
            eventosSistema.add(s);
            while (eventosSistema.size() > 100) eventosSistema.remove(0);
        }
        if (verbose) System.out.println(s);
    }

    private void dormir() {
        if (tickMs <= 0) return;
        try { Thread.sleep(tickMs); }
        catch (InterruptedException e) { ligado = false; }
    }
}
