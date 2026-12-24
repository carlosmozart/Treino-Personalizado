package com.treinopersonalizado.app;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertThrows;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

/** KT03: as cópias automáticas guardadas dentro do app. */
public class PrivateCopiesTest {
    @Rule
    public final TemporaryFolder folder = new TemporaryFolder();

    @Test
    public void guardaAsMaisNovas_eSubstituiADoDia() throws Exception {
        File dir = new File(folder.getRoot(), "copias");
        PrivateCopies copies = new PrivateCopies(dir);
        assertEquals(0, copies.list().length);
        for (int day = 10; day <= 18; day++) copies.write("treino-auto-2026-12-" + day + ".json", new byte[] { (byte) day }, 7);
        assertEquals(7, copies.list().length);
        assertEquals("treino-auto-2026-12-18.json", copies.list()[0].getName());
        assertEquals("treino-auto-2026-12-12.json", copies.list()[6].getName());
        copies.write("treino-auto-2026-12-18.json", new byte[] { 1, 2 }, 7);
        assertArrayEquals(new byte[] { 1, 2 }, Files.readAllBytes(copies.find("treino-auto-2026-12-18.json").toPath()));
        assertEquals(7, dir.list().length);
    }

    @Test
    public void falhaAoTrocar_naoPerdeAAnterior() throws Exception {
        PrivateCopies copies = new PrivateCopies(folder.getRoot());
        String name = "treino-auto-2026-12-18.json";
        copies.write(name, new byte[] { 7 }, 7);
        // uma pasta no lugar do arquivo de espera impede a gravação
        assertEquals(true, new File(folder.getRoot(), name + ".gravando").mkdir());
        assertThrows(IOException.class, () -> copies.write(name, new byte[] { 8 }, 7));
        assertArrayEquals(new byte[] { 7 }, Files.readAllBytes(copies.find(name).toPath()));
    }

    @Test
    public void naoSaiDaPasta() {
        PrivateCopies copies = new PrivateCopies(folder.getRoot());
        for (String name : new String[] { "../treino-auto-1.json", "treino-auto-/../../x.json", "outro.json", null }) {
            assertThrows(IOException.class, () -> copies.find(name));
        }
    }
}
