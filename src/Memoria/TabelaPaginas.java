package Memoria;

/** Vetor obrigatório para representar a memória física e suas páginas. */
public final class TabelaPaginas {
    private final FrameMemoria[] frames;

    public TabelaPaginas(int quantidadeFrames) {
        if (quantidadeFrames <= 0)
            throw new IllegalArgumentException("A quantidade de quadros deve ser positiva.");
        frames = new FrameMemoria[quantidadeFrames];
        for (int i = 0; i < frames.length; i++)
            frames[i] = new FrameMemoria();
    }

    public int quantidadeFrames() { return frames.length; }
    public FrameMemoria[] getFrames() { return frames; }

    public int procurar(int processoId, int pagina) {
        for (int i = 0; i < frames.length; i++) {
            var frame = frames[i];
            if (frame.ocupado()
                    && frame.getProcessoId() == processoId
                    && frame.getPagina() == pagina)
                return i;
        }
        return -1;
    }

    public int primeiroFrameLivre() {
        for (int i = 0; i < frames.length; i++)
            if (!frames[i].ocupado()) return i;
        return -1;
    }
}
