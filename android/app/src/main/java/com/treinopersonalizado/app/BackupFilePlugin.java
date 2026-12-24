package com.treinopersonalizado.app;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.StatFs;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/**
 * Salva o backup pelo seletor de arquivos do Android (Storage Access Framework).
 * O WebView não tem a folha de compartilhamento nem trata links de download, então sem isto o
 * backup "funcionava" sem gerar arquivo nenhum. O usuário escolhe a pasta (Downloads, Drive...)
 * e nenhuma permissão de armazenamento é necessária.
 */
@CapacitorPlugin(name = "BackupFile")
public class BackupFilePlugin extends Plugin {
    /**
     * O mesmo teto do leitor, em bytes UTF-8 (MAX_BACKUP_FILE_BYTES, em app/src/domain/backup.ts): 15 MiB
     * de conteúdo, que com senha viram base64 e crescem um terço, mais o cabeçalho.
     */
    private static final int MAX_BYTES = 20 * 1024 * 1024 + 4096;
    /** Onde o conteúdo espera enquanto a pessoa escolhe a pasta (no cache do app). */
    private static final String PENDING_DIR = "backup-pendente";

    /**
     * Recebe o conteúdo em partes, para arquivos grandes demais para uma chamada só (a cópia das
     * fotos). `first` começa um arquivo novo; depois da última parte, `save` com `staged` pergunta
     * onde guardar.
     */
    @PluginMethod
    public void stage(PluginCall call) {
        String fileName = call.getString("fileName", "");
        String chunk = call.getString("chunk");
        if (chunk == null || tooBig(chunk)) {
            call.reject("Parte vazia ou grande demais.", "BAD_CONTENT");
            return;
        }
        if (!isValidName(fileName)) {
            call.reject("Nome de arquivo inválido.", "BAD_NAME");
            return;
        }
        try {
            boolean first = Boolean.TRUE.equals(call.getBoolean("first", false));
            File pending = first ? newPending(fileName) : new File(pendingDir(), fileName);
            if (!first && !pending.isFile()) throw new Exception("a cópia foi interrompida");
            append(pending, chunk);
            call.resolve();
        } catch (Exception e) {
            call.reject("Não foi possível preparar o arquivo: " + e.getMessage(), "WRITE_FAILED");
        }
    }

    @PluginMethod
    public void save(PluginCall call) {
        String fileName = call.getString("fileName", "");
        String content = call.getString("content");
        boolean staged = Boolean.TRUE.equals(call.getBoolean("staged", false));
        if (!staged && (content == null || content.isEmpty() || tooBig(content))) {
            call.reject("Backup vazio ou grande demais.", "BAD_CONTENT");
            return;
        }
        if (!isValidName(fileName)) {
            call.reject("Nome de arquivo inválido.", "BAD_NAME");
            return;
        }
        // O conteúdo não pode ficar na chamada: ao abrir o seletor, o Android salva o estado da tela e o
        // Capacitor põe junto tudo o que a chamada carrega. Passando de ~1 MB (um histórico grande, as
        // fotos), o app fechava (TransactionTooLargeException). Vai para um arquivo temporário e a
        // chamada leva só o caminho.
        File pending;
        try {
            if (staged) {
                pending = new File(pendingDir(), fileName);
                if (!pending.isFile() || pending.length() == 0) throw new Exception("a cópia foi interrompida");
            } else {
                pending = newPending(fileName);
                append(pending, content);
            }
        } catch (Exception e) {
            call.reject("Não foi possível preparar o arquivo: " + e.getMessage(), "WRITE_FAILED");
            return;
        }
        call.getData().remove("content");
        call.getData().put("pending", pending.getAbsolutePath());
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(fileName.endsWith(".csv") ? "text/csv" : fileName.endsWith(".txt") ? "text/plain" : "application/json");
        intent.putExtra(Intent.EXTRA_TITLE, fileName);
        try {
            startActivityForResult(call, intent, "onSaveResult");
        } catch (Exception e) {
            // aparelho sem o seletor de arquivos do Android: avisa em vez de fechar o app
            pending.delete();
            call.reject("Este aparelho não abriu o seletor de pasta.", "NO_PICKER");
        }
    }

    /** Conta os bytes sem montar uma segunda cópia do texto. */
    static boolean tooBig(String text) {
        long bytes = 0;
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            if (c < 0x80) bytes += 1;
            else if (c < 0x800) bytes += 2;
            else if (Character.isHighSurrogate(c)) { bytes += 4; i++; }
            else bytes += 3;
        }
        return bytes > MAX_BYTES;
    }

    /** O backup e as fotos em JSON, o histórico em planilha (T9: CSV) ou o relatório do app (TXT). */
    private static boolean isValidName(String fileName) {
        return fileName.matches("[A-Za-z0-9._-]{1,120}\\.(json|csv|txt)");
    }

    private File pendingDir() throws Exception {
        File dir = new File(getContext().getCacheDir(), PENDING_DIR);
        if (!dir.isDirectory() && !dir.mkdirs()) throw new Exception("pasta indisponível");
        return dir;
    }

    /** O lugar de um arquivo novo; o que sobrou de um salvamento anterior é apagado. */
    private File newPending(String fileName) throws Exception {
        File dir = pendingDir();
        File[] old = dir.listFiles();
        if (old != null) for (File f : old) f.delete();
        return new File(dir, fileName);
    }

    private static void append(File file, String text) throws Exception {
        try (OutputStream out = new FileOutputStream(file, true)) {
            out.write(text.getBytes(StandardCharsets.UTF_8));
        }
    }

    @ActivityCallback
    private void onSaveResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri uri = result.getData() != null ? result.getData().getData() : null;
        String path = call.getString("pending", "");
        File pending = path.isEmpty() ? null : new File(path);
        if (result.getResultCode() != Activity.RESULT_OK || uri == null) {
            if (pending != null) pending.delete();
            NativeJournal.add(getContext(), "seletor de arquivo cancelado", "file.cancel");
            call.reject("Salvamento cancelado.", "CANCELLED");
            return;
        }
        new Thread(() -> {
            try {
                long size = pending.length();
                Long old = DocumentWriter.replace(pending, target(uri), new File(pendingDir(), "anterior.tmp"));
                boolean dontKeep = DeviceFacts.dontKeep(getContext());
                java.util.List<String> marks = new java.util.ArrayList<>();
                marks.add("file.saved");
                if (old != null && old > 0) marks.add("file.over");
                if (dontKeep) marks.add("file.dontkeep");
                NativeJournal.add(getContext(), "arquivo gravado: " + pending.getName() + ", " + size + " bytes, destino " + uri.getAuthority()
                    + (old == null ? ", sem poder ler o que havia lá" : old > 0 ? ", por cima de um de " + old + " bytes" : ", arquivo novo")
                    + (dontKeep ? ", com \"Não manter atividades\"" : ""), marks.toArray(new String[0]));
                JSObject ret = new JSObject();
                ret.put("uri", uri.toString());
                call.resolve(ret);
            } catch (Exception e) {
                NativeJournal.add(getContext(), "FALHA ao gravar o arquivo em " + uri.getAuthority() + ": " + e, "file.failed");
                call.reject("Não foi possível gravar o arquivo: " + e.getMessage(), "WRITE_FAILED");
            } finally {
                if (pending != null) pending.delete();
            }
        }).start();
    }

    private DocumentTarget target(Uri uri) {
        ContentResolver resolver = getContext().getContentResolver();
        return new DocumentTarget() {
            @Override
            public InputStream read() {
                try {
                    return resolver.openInputStream(uri);
                } catch (Exception e) {
                    return null;
                }
            }

            @Override
            public OutputStream write() {
                try {
                    // "wt": num arquivo que já existe, substitui em vez de anexar
                    return resolver.openOutputStream(uri, "wt");
                } catch (Exception e) {
                    return null;
                }
            }

            @Override
            public void delete() {
                try {
                    DocumentsContract.deleteDocument(resolver, uri);
                } catch (Exception e) {
                    // o lugar escolhido não deixa apagar
                }
            }
        };
    }

    private static final String AUTO_DIR = Environment.DIRECTORY_DOWNLOADS + "/TreinoPersonalizado/";

    /** Gravar em Downloads sem perguntar precisa do MediaStore, que veio no Android 10. */
    private static boolean canUseDownloads() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q;
    }

    @PluginMethod
    public void autoInfo(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("downloads", canUseDownloads());
        call.resolve(ret);
    }

    /** Fora da cópia do Android na conta Google: ela já leva os dados, e as cópias gastariam o espaço dela. */
    private PrivateCopies privateCopies() {
        return new PrivateCopies(new File(getContext().getNoBackupFilesDir(), "copias-automaticas"));
    }

    @PluginMethod
    public void listCopies(PluginCall call) {
        JSArray copies = new JSArray();
        for (File file : privateCopies().list()) {
            JSObject copy = new JSObject();
            copy.put("name", file.getName());
            copies.put(copy);
        }
        JSObject ret = new JSObject();
        ret.put("copies", copies);
        call.resolve(ret);
    }

    @PluginMethod
    public void readCopy(PluginCall call) {
        new Thread(() -> {
            try (InputStream in = new FileInputStream(privateCopies().find(call.getString("name")))) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[64 * 1024];
                for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
                JSObject ret = new JSObject();
                ret.put("content", out.toString("UTF-8"));
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Não foi possível abrir a cópia: " + e.getMessage(), "READ_FAILED");
            }
        }).start();
    }

    /**
     * Backup automático (O11). A cópia sem senha fica dentro do app, onde ninguém mais a lê. Com senha
     * (`place` = downloads), vai para Downloads/TreinoPersonalizado sem perguntar. O arquivo novo é
     * gravado e conferido à parte, e só então toma o lugar do de mesmo nome (KT03). Depois mantém só os `keep` mais recentes criados por este app. Fica fora da
     * pasta do app, então sobrevive a desinstalar. Android 10+ (MediaStore, sem permissão).
     */
    @PluginMethod
    public void autoSave(PluginCall call) {
        boolean downloads = "downloads".equals(call.getString("place")) && canUseDownloads();
        String fileName = call.getString("fileName", "");
        String content = call.getString("content");
        int keep = Math.max(1, Math.min(30, call.getInt("keep", 7)));
        if (content == null || content.isEmpty() || tooBig(content)) {
            call.reject("Backup vazio ou grande demais.", "BAD_CONTENT");
            return;
        }
        if (!fileName.matches("[A-Za-z0-9._-]{1,120}\\.json")) {
            call.reject("Nome de arquivo inválido.", "BAD_NAME");
            return;
        }
        new Thread(() -> {
            try {
                byte[] bytes = content.getBytes(StandardCharsets.UTF_8);
                File disk = downloads ? Environment.getExternalStorageDirectory() : getContext().getFilesDir();
                long free = new StatFs(disk.getPath()).getAvailableBytes();
                if (free < bytes.length * 2L) {
                    call.reject("O aparelho está sem espaço para a cópia.", "NO_SPACE");
                    return;
                }
                if (!downloads) {
                    privateCopies().write(fileName, bytes, keep);
                    call.resolve();
                    return;
                }
                ContentResolver resolver = getContext().getContentResolver();
                Uri collection = MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
                Uri uri = writeAside(resolver, collection, fileName, bytes);
                replaceOld(resolver, collection, fileName, uri);
                prune(resolver, collection, keep);
                JSObject ret = new JSObject();
                ret.put("uri", uri.toString());
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Não foi possível gravar o backup automático: " + e.getMessage(), "WRITE_FAILED");
            }
        }).start();
    }

    /** O nome de espera da cópia nova: começa igual ao do dia, para a limpeza reconhecê-la. */
    static String asideName(String fileName) {
        return fileName.substring(0, fileName.length() - ".json".length()) + "-nova.json";
    }

    /** Grava a cópia nova ao lado da antiga e confere o que ficou no aparelho. Em erro, só ela é apagada. */
    private Uri writeAside(ContentResolver resolver, Uri collection, String fileName, byte[] bytes) throws Exception {
        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, asideName(fileName));
        values.put(MediaStore.MediaColumns.MIME_TYPE, "application/json");
        values.put(MediaStore.MediaColumns.RELATIVE_PATH, AUTO_DIR);
        values.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri uri = resolver.insert(collection, values);
        if (uri == null) throw new Exception("Destino indisponível.");
        try {
            try (OutputStream out = resolver.openOutputStream(uri, "wt")) {
                if (out == null) throw new Exception("Destino indisponível.");
                out.write(bytes);
            }
            try (InputStream in = resolver.openInputStream(uri)) {
                if (in == null || !sameContent(in, bytes)) throw new Exception("A cópia não ficou igual ao original.");
            }
            ContentValues ready = new ContentValues();
            ready.put(MediaStore.MediaColumns.IS_PENDING, 0);
            resolver.update(uri, ready, null, null);
            return uri;
        } catch (Exception e) {
            resolver.delete(uri, null, null);
            throw e;
        }
    }

    static boolean sameContent(InputStream in, byte[] expected) throws java.io.IOException {
        byte[] buf = new byte[64 * 1024];
        int at = 0;
        for (int n; (n = in.read(buf)) > 0; at += n) {
            if (at + n > expected.length) return false;
            for (int i = 0; i < n; i++) if (buf[i] != expected[at + i]) return false;
        }
        return at == expected.length;
    }

    /**
     * Com a nova já conferida, apaga as do mesmo dia e lhe dá o nome definitivo. Se o app fechar no
     * meio, a nova continua na pasta com o nome de espera.
     */
    private void replaceOld(ContentResolver resolver, Uri collection, String fileName, Uri fresh) {
        String aside = asideName(fileName);
        String where = MediaStore.MediaColumns.RELATIVE_PATH + "=? AND (" + MediaStore.MediaColumns.DISPLAY_NAME + "=? OR "
            + MediaStore.MediaColumns.DISPLAY_NAME + " LIKE ?)";
        String[] args = { AUTO_DIR, fileName, aside.substring(0, aside.length() - ".json".length()) + "%" };
        long id = ContentUris.parseId(fresh);
        List<Uri> old = new ArrayList<>();
        try (Cursor c = resolver.query(collection, new String[] { MediaStore.MediaColumns._ID }, where, args, null)) {
            while (c != null && c.moveToNext()) if (c.getLong(0) != id) old.add(ContentUris.withAppendedId(collection, c.getLong(0)));
        }
        for (Uri uri : old) resolver.delete(uri, null, null);
        try {
            ContentValues name = new ContentValues();
            name.put(MediaStore.MediaColumns.DISPLAY_NAME, fileName);
            resolver.update(fresh, name, null, null);
        } catch (Exception e) {
            // a cópia está boa, só ficou com o nome de espera; a próxima do dia a substitui
        }
    }

    /** Apaga os backups automáticos mais antigos deste app além de `keep` (nomes datados ordenam). */
    private void prune(ContentResolver resolver, Uri collection, int keep) {
        String where = MediaStore.MediaColumns.RELATIVE_PATH + "=? AND " + MediaStore.MediaColumns.DISPLAY_NAME + " LIKE 'treino-auto-%'";
        List<Uri> old = new ArrayList<>();
        try (Cursor c = resolver.query(collection, new String[] { MediaStore.MediaColumns._ID }, where, new String[] { AUTO_DIR },
                MediaStore.MediaColumns.DISPLAY_NAME + " DESC")) {
            if (c == null) return;
            int i = 0;
            while (c.moveToNext()) {
                if (i++ >= keep) old.add(Uri.withAppendedPath(collection, String.valueOf(c.getLong(0))));
            }
        }
        for (Uri uri : old) resolver.delete(uri, null, null);
    }
}
