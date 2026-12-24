package com.treinopersonalizado.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import org.junit.Test;

/** KT03: o tamanho em bytes e a conferência da cópia automática. */
public class BackupFilePluginTest {
    private static final int LIMIT = 20 * 1024 * 1024 + 4096;

    private static String repeat(char c, int times) {
        char[] all = new char[times];
        Arrays.fill(all, c);
        return new String(all);
    }

    @Test
    public void limite_contaBytesENaoLetras() {
        assertFalse(BackupFilePlugin.tooBig(repeat('a', LIMIT)));
        assertTrue(BackupFilePlugin.tooBig(repeat('a', LIMIT + 1)));
        assertFalse(BackupFilePlugin.tooBig(repeat('ã', LIMIT / 2)));
        assertTrue(BackupFilePlugin.tooBig(repeat('ã', LIMIT / 2 + 1)));
    }

    @Test
    public void conferencia_recusaArquivoCortadoMaiorOuTrocado() throws Exception {
        byte[] good = repeat('ã', 50_000).getBytes(StandardCharsets.UTF_8);
        assertTrue(BackupFilePlugin.sameContent(new ByteArrayInputStream(good), good));
        assertFalse(BackupFilePlugin.sameContent(new ByteArrayInputStream(Arrays.copyOf(good, good.length - 1)), good));
        assertFalse(BackupFilePlugin.sameContent(new ByteArrayInputStream(Arrays.copyOf(good, good.length + 1)), good));
        byte[] changed = good.clone();
        changed[good.length - 1] ^= 1;
        assertFalse(BackupFilePlugin.sameContent(new ByteArrayInputStream(changed), good));
    }

    @Test
    public void nomeDeEspera_ficaNaMesmaFamilia() {
        assertEquals("treino-auto-2026-12-22-nova.json", BackupFilePlugin.asideName("treino-auto-2026-12-22.json"));
    }
}
