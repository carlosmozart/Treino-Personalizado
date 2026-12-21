package com.treinopersonalizado.app;

import android.app.backup.BackupAgent;
import android.app.backup.BackupDataInput;
import android.app.backup.BackupDataOutput;
import android.app.backup.FullBackupDataOutput;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.ParcelFileDescriptor;
import java.io.IOException;

/**
 * O backup do próprio Android, que guarda os dados do app na conta Google. Só acontece se a pessoa
 * aceitou no app; sem resposta, nada sai. A passagem direta de um celular para outro, que a pessoa
 * mesma começa e não passa pela nuvem, continua levando os dados (Android 9+, onde dá para distinguir).
 */
public class SystemBackupAgent extends BackupAgent {
    private static final String PREFS = "backup-do-android";
    private static final String ALLOWED = "permitido";

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** A resposta da pessoa; null se ela ainda não respondeu. */
    static Boolean choice(Context context) {
        SharedPreferences p = prefs(context);
        return p.contains(ALLOWED) ? p.getBoolean(ALLOWED, false) : null;
    }

    /** Grava na hora: o Android pode chamar o backup logo depois, com o app fechado. */
    static boolean setChoice(Context context, boolean allowed) {
        return prefs(context).edit().putBoolean(ALLOWED, allowed).commit();
    }

    @Override
    public void onFullBackup(FullBackupDataOutput data) throws IOException {
        boolean direct = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
            && (data.getTransportFlags() & FLAG_DEVICE_TO_DEVICE_TRANSFER) != 0;
        if (direct || Boolean.TRUE.equals(choice(this))) super.onFullBackup(data);
    }

    // O backup antigo, por chave e valor, não é usado (fullBackupOnly no manifesto).
    @Override
    public void onBackup(ParcelFileDescriptor oldState, BackupDataOutput data, ParcelFileDescriptor newState) {}

    @Override
    public void onRestore(BackupDataInput data, int appVersionCode, ParcelFileDescriptor newState) {}
}
