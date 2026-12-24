package com.treinopersonalizado.app;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Arrays;
import java.util.Comparator;

/**
 * As cópias automáticas guardadas dentro do app (KT03): só ele as lê, e somem quando é desinstalado.
 * Sem nada do Android aqui, para dar para testar no computador.
 */
final class PrivateCopies {
    private static final String NAME = "treino-auto-[A-Za-z0-9._-]{1,100}\\.json";
    private static final String UNFINISHED = ".gravando";

    private final File dir;

    PrivateCopies(File dir) {
        this.dir = dir;
    }

    /** Grava ao lado, confere e só então toma o lugar da cópia do dia; depois apaga as mais antigas. */
    void write(String name, byte[] bytes, int keep) throws IOException {
        check(name);
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("pasta indisponível");
        File fresh = new File(dir, name + UNFINISHED);
        try {
            try (FileOutputStream out = new FileOutputStream(fresh)) {
                out.write(bytes);
                out.getFD().sync();
            }
            try (InputStream in = new FileInputStream(fresh)) {
                if (!BackupFilePlugin.sameContent(in, bytes)) throw new IOException("A cópia não ficou igual ao original.");
            }
            swap(fresh, new File(dir, name));
        } finally {
            if (fresh.exists()) fresh.delete();
        }
        File[] all = list();
        for (int i = keep; i < all.length; i++) all[i].delete();
    }

    /** No Android, renomear por cima troca de uma vez. Onde isso é recusado, a antiga sai de lado e volta se falhar. */
    private static void swap(File fresh, File target) throws IOException {
        if (fresh.renameTo(target)) return;
        File aside = new File(target.getPath() + ".anterior");
        if (target.renameTo(aside)) {
            if (fresh.renameTo(target)) {
                aside.delete();
                return;
            }
            aside.renameTo(target);
        }
        throw new IOException("A cópia não pôde ser trocada.");
    }

    /** Da mais nova para a mais antiga (os nomes têm a data). */
    File[] list() {
        File[] files = dir.listFiles((d, name) -> name.matches(NAME));
        if (files == null) return new File[0];
        Arrays.sort(files, Comparator.comparing(File::getName).reversed());
        return files;
    }

    File find(String name) throws IOException {
        check(name);
        File file = new File(dir, name);
        if (!file.isFile()) throw new IOException("a cópia não existe mais");
        return file;
    }

    private static void check(String name) throws IOException {
        if (name == null || !name.matches(NAME)) throw new IOException("nome inválido");
    }
}
