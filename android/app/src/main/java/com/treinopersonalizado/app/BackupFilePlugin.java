package com.treinopersonalizado.app;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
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
    private static final int MAX_CHARS = 16 * 1024 * 1024;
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
        if (chunk == null || chunk.length() > MAX_CHARS) {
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
        if (!staged && (content == null || content.isEmpty() || content.length() > MAX_CHARS)) {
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
        intent.setType(fileName.endsWith(".csv") ? "text/csv" : "application/json");
        intent.putExtra(Intent.EXTRA_TITLE, fileName);
        try {
            startActivityForResult(call, intent, "onSaveResult");
        } catch (Exception e) {
            // aparelho sem o seletor de arquivos do Android: avisa em vez de fechar o app
            pending.delete();
            call.reject("Este aparelho não abriu o seletor de pasta.", "NO_PICKER");
        }
    }

    /** O backup e as fotos em JSON, ou o histórico em planilha (T9: CSV). */
    private static boolean isValidName(String fileName) {
        return fileName.matches("[A-Za-z0-9._-]{1,120}\\.(json|csv)");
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
            call.reject("Salvamento cancelado.", "CANCELLED");
            return;
        }
        new Thread(() -> {
            // "wt": se o usuário escolher um arquivo existente, substitui em vez de anexar
            try (InputStream in = new FileInputStream(pending);
                 OutputStream out = getContext().getContentResolver().openOutputStream(uri, "wt")) {
                if (out == null) throw new Exception("Destino indisponível.");
                byte[] buf = new byte[64 * 1024];
                for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
                out.flush();
                JSObject ret = new JSObject();
                ret.put("uri", uri.toString());
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Não foi possível gravar o arquivo: " + e.getMessage(), "WRITE_FAILED");
            } finally {
                if (pending != null) pending.delete();
            }
        }).start();
    }

    private static final String AUTO_DIR = Environment.DIRECTORY_DOWNLOADS + "/TreinoPersonalizado/";

    /**
     * Backup automático (O11): grava em Downloads/TreinoPersonalizado sem perguntar, substituindo o
     * arquivo de mesmo nome, e mantém só os `keep` mais recentes criados por este app. Fica fora da
     * pasta do app, então sobrevive a desinstalar. Android 10+ (MediaStore, sem permissão).
     */
    @PluginMethod
    public void autoSave(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            call.reject("Backup automático exige Android 10 ou mais novo.", "UNSUPPORTED");
            return;
        }
        String fileName = call.getString("fileName", "");
        String content = call.getString("content");
        int keep = Math.max(1, Math.min(30, call.getInt("keep", 7)));
        if (content == null || content.isEmpty() || content.length() > MAX_CHARS) {
            call.reject("Backup vazio ou grande demais.", "BAD_CONTENT");
            return;
        }
        if (!fileName.matches("[A-Za-z0-9._-]{1,120}\\.json")) {
            call.reject("Nome de arquivo inválido.", "BAD_NAME");
            return;
        }
        new Thread(() -> {
            try {
                ContentResolver resolver = getContext().getContentResolver();
                Uri collection = MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
                Uri uri = findOwn(resolver, collection, fileName);
                if (uri == null) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.MediaColumns.DISPLAY_NAME, fileName);
                    values.put(MediaStore.MediaColumns.MIME_TYPE, "application/json");
                    values.put(MediaStore.MediaColumns.RELATIVE_PATH, AUTO_DIR);
                    uri = resolver.insert(collection, values);
                }
                if (uri == null) throw new Exception("Destino indisponível.");
                try (OutputStream out = resolver.openOutputStream(uri, "wt")) {
                    if (out == null) throw new Exception("Destino indisponível.");
                    out.write(content.getBytes(StandardCharsets.UTF_8));
                }
                prune(resolver, collection, keep);
                JSObject ret = new JSObject();
                ret.put("uri", uri.toString());
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Não foi possível gravar o backup automático: " + e.getMessage(), "WRITE_FAILED");
            }
        }).start();
    }

    private Uri findOwn(ContentResolver resolver, Uri collection, String fileName) {
        String where = MediaStore.MediaColumns.RELATIVE_PATH + "=? AND " + MediaStore.MediaColumns.DISPLAY_NAME + "=?";
        try (Cursor c = resolver.query(collection, new String[] { MediaStore.MediaColumns._ID }, where, new String[] { AUTO_DIR, fileName }, null)) {
            if (c != null && c.moveToFirst()) return Uri.withAppendedPath(collection, String.valueOf(c.getLong(0)));
        }
        return null;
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
