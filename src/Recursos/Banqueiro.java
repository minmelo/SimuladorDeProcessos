package Recursos;

import java.util.*;
import Processos.ProcessosProtocol;

/** Algoritmo do Banqueiro com vetores Available/Work e matrizes Max/Allocation/Need. */
public final class Banqueiro {
    public static final int[] RECURSOS_POR_TIPO =
            new int[]{3, 2, 3};
    public static final String[] NOMES_RECURSOS =
            new String[]{"impressoras", "discos", "portas"};
    private static final int CAPACIDADE_PROCESSOS = 512;

    private final int[] Available = RECURSOS_POR_TIPO.clone();
    private final int[][] Max = new int[CAPACIDADE_PROCESSOS][RECURSOS_POR_TIPO.length];
    private final int[][] Allocation = new int[CAPACIDADE_PROCESSOS][RECURSOS_POR_TIPO.length];
    private final int[][] Need = new int[CAPACIDADE_PROCESSOS][RECURSOS_POR_TIPO.length];
    private final Set<Integer> registrados = new HashSet<>();
    private int[] ultimoWork = new int[RECURSOS_POR_TIPO.length];
    private boolean ultimaVerificacaoSegura = true;
    private String ultimoResultado = "Nenhuma verificação ainda";
    private final List<Integer> ultimaSequencia = new ArrayList<>();

    public void registrar(ProcessosProtocol processo) {
        int id = processo.getId();
        if (id < 0 || id >= CAPACIDADE_PROCESSOS || registrados.contains(id)) return;
        registrados.add(id);
        int tipo = Math.abs(id % 3);
        Max[id][tipo] = 1 + Math.abs(id % 2);
        Max[id][(tipo + 1) % 3] = 1;
        for (int r = 0; r < RECURSOS_POR_TIPO.length; r++)
            Need[id][r] = Max[id][r];
    }

    public void liberarProcesso(int processoId) {
        if (!registrados.remove(processoId)) return;
        for (int r = 0; r < RECURSOS_POR_TIPO.length; r++) {
            Available[r] += Allocation[processoId][r];
            Allocation[processoId][r] = 0;
            Need[processoId][r] = 0;
            Max[processoId][r] = 0;
        }
    }

    public Resultado solicitar(ProcessosProtocol processo, int[] pedido) {
        int id = processo.getId();
        if (!registrados.contains(id))
            registrar(processo);
        if (pedido.length != RECURSOS_POR_TIPO.length)
            return new Resultado(false, "pedido com quantidade inválida", pedido);
        for (int r = 0; r < pedido.length; r++) {
            if (pedido[r] < 0) return new Resultado(false, "pedido negativo", pedido);
            if (pedido[r] > Need[id][r])
                { registrarResultado(false, "pedido excede a necessidade máxima", new ArrayList<>()); return new Resultado(false, "pedido excede a necessidade máxima", pedido); }
            if (pedido[r] > Available[r])
                { registrarResultado(false, "recursos insuficientes no momento", new ArrayList<>()); return new Resultado(false, "recursos insuficientes no momento", pedido); }
        }

        int[][] allocTemporaria = copiar(Allocation);
        int[][] needTemporaria = copiar(Need);
        int[] availableTemporaria = Available.clone();

        for (int r = 0; r < pedido.length; r++) {
            availableTemporaria[r] -= pedido[r];
            allocTemporaria[id][r] += pedido[r];
            needTemporaria[id][r] -= pedido[r];
        }

        if (!sequenciaSegura(allocTemporaria, needTemporaria, availableTemporaria)) {
            registrarResultado(false, "estado inseguro detectado pelo Banqueiro", new ArrayList<>());
            return new Resultado(false, "estado inseguro detectado pelo Banqueiro", pedido);
        }

        System.arraycopy(availableTemporaria, 0, Available, 0, Available.length);
        for (int r = 0; r < pedido.length; r++) {
            Allocation[id][r] += pedido[r];
            Need[id][r] -= pedido[r];
        }
        registrarResultado(true, "estado seguro após a concessão", ultimaSequencia);
        return new Resultado(true, "recursos concedidos", pedido);
    }

    public boolean sequenciaSegura(int[][] alloc, int[][] need, int[] available) {
        int[] Work = available.clone();
        ultimoWork = Work.clone();
        ultimaSequencia.clear();
        boolean[] concluido = new boolean[CAPACIDADE_PROCESSOS];
        int processosConcluidos = 0;

        while (processosConcluidos < registrados.size()) {
            boolean encontrou = false;
            for (int id : registrados) {
                if (concluido[id]) continue;
                boolean podeFinalizar = true;
                for (int r = 0; r < RECURSOS_POR_TIPO.length; r++) {
                    if (need[id][r] > Work[r]) {
                        podeFinalizar = false;
                        break;
                    }
                }
                if (!podeFinalizar) continue;
                for (int r = 0; r < RECURSOS_POR_TIPO.length; r++)
                    Work[r] += alloc[id][r];
                ultimaSequencia.add(id);
                concluido[id] = true;
                processosConcluidos++;
                encontrou = true;
            }
            if (!encontrou) return false;
        }
        ultimoWork = Work.clone();
        return true;
    }

    private void registrarResultado(boolean seguro, String mensagem, List<Integer> sequencia) {
        ultimaVerificacaoSegura = seguro;
        ultimoResultado = mensagem;
        List<Integer> copiaSequencia = new ArrayList<>(sequencia);
        ultimaSequencia.clear();
        ultimaSequencia.addAll(copiaSequencia);
    }

    private static int[][] copiar(int[][] origem) {
        int[][] copia = new int[CAPACIDADE_PROCESSOS][RECURSOS_POR_TIPO.length];
        for (int id = 0; id < origem.length; id++)
            System.arraycopy(origem[id], 0, copia[id], 0, RECURSOS_POR_TIPO.length);
        return copia;
    }

    public record Resultado(boolean concedido, String mensagem, int[] pedido) {}

    public int[] getAvailable() { return Available.clone(); }
    public int[] getMax(int processoId) { return idValido(processoId) ? Max[processoId].clone() : new int[0]; }
    public int[] getAllocation(int processoId) { return idValido(processoId) ? Allocation[processoId].clone() : new int[0]; }
    public int[] getNeed(int processoId) { return idValido(processoId) ? Need[processoId].clone() : new int[0]; }
    public int[] getWork() { return ultimoWork.clone(); }
    public boolean isUltimaVerificacaoSegura() { return ultimaVerificacaoSegura; }
    public String getUltimoResultado() { return ultimoResultado; }
    public List<Integer> getUltimaSequencia() { return List.copyOf(ultimaSequencia); }

    private static boolean idValido(int processoId) {
        return processoId >= 0 && processoId < CAPACIDADE_PROCESSOS;
    }

    public Set<Integer> getRegistrados() { return Collections.unmodifiableSet(registrados); }
}
