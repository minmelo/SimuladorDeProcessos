package Memoria;

import java.util.*;

public final class GerenciadorSegundaChance {
    private final TabelaPaginas tabela;
    private int ponteiro;
    private long pageFaults;
    private long substituicoes;
    private Resultado ultimoResultado;
    private final Map<Integer, Long> faultsPorProcesso = new HashMap<>();
    private final List<Resultado> historico = new ArrayList<>();

    public GerenciadorSegundaChance(int quantidadeFrames) {
        tabela = new TabelaPaginas(quantidadeFrames);
    }

    public record Resultado(boolean pageFault, int processoId, int pagina,
                            int frame, int paginaSubstituida,
                            int processoSubstituido, int tempo) {}

    public Resultado acessar(int processoId, int pagina) {
        return acessar(processoId, pagina, -1);
    }

    public Resultado acessar(int processoId, int pagina, int tempo) {
        int indice = tabela.procurar(processoId, pagina);
        if (indice >= 0) {
            tabela.getFrames()[indice].setReferencia(true);
            ultimoResultado = new Resultado(false, processoId, pagina, indice, -1, -1, tempo);
            return ultimoResultado;
        }

        pageFaults++;
        faultsPorProcesso.merge(processoId, 1L, Long::sum);
        int livre = tabela.primeiroFrameLivre();
        if (livre >= 0) {
            tabela.getFrames()[livre].carregar(processoId, pagina);
            ponteiro = (livre + 1) % tabela.quantidadeFrames();
            ultimoResultado = new Resultado(true, processoId, pagina, livre, -1, -1, tempo);
            registrarHistorico();
            return ultimoResultado;
        }

        while (true) {
            var frame = tabela.getFrames()[ponteiro];
            if (frame.getReferencia()) {
                frame.setReferencia(false);
                ponteiro = (ponteiro + 1) % tabela.quantidadeFrames();
                continue;
            }
            int processoSubstituido = frame.getProcessoId();
            int paginaSubstituida = frame.getPagina();
            frame.carregar(processoId, pagina);
            substituicoes++;
            int escolhido = ponteiro;
            ponteiro = (ponteiro + 1) % tabela.quantidadeFrames();
            ultimoResultado = new Resultado(true, processoId, pagina, escolhido,
                    paginaSubstituida, processoSubstituido, tempo);
            registrarHistorico();
            return ultimoResultado;
        }
    }

    private void registrarHistorico() {
        historico.add(ultimoResultado);
        while (historico.size() > 50) historico.remove(0);
    }

    public void liberarProcesso(int processoId) {
        for (var frame : tabela.getFrames()) {
            if (frame.ocupado() && frame.getProcessoId() == processoId)
                frame.liberar();
        }
    }

    public TabelaPaginas getTabela() { return tabela; }
    public long getPageFaults() { return pageFaults; }
    public long getSubstituicoes() { return substituicoes; }
    public Resultado getUltimoResultado() { return ultimoResultado; }
    public Map<Integer, Long> getFaultsPorProcesso() { return Map.copyOf(faultsPorProcesso); }
    public List<Resultado> getHistorico() { return List.copyOf(historico); }
}
