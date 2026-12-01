package Memoria;

/** Entrada individual do vetor físico de memória. */
public final class FrameMemoria {
    private int processoId = -1;
    private int pagina = -1;
    private boolean referencia;

    public boolean ocupado() {
        return processoId >= 0;
    }

    public int getProcessoId() { return processoId; }
    public int getPagina() { return pagina; }
    public boolean getReferencia() { return referencia; }
    public void setReferencia(boolean referencia) { this.referencia = referencia; }

    public void carregar(int processoId, int pagina) {
        this.processoId = processoId;
        this.pagina = pagina;
        this.referencia = true;
    }

    public void liberar() {
        processoId = -1;
        pagina = -1;
        referencia = false;
    }
}
