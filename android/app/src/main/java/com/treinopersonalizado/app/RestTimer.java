package com.treinopersonalizado.app;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import com.treinopersonalizado.core.rest.RestAction;
import com.treinopersonalizado.core.rest.RestClock;
import com.treinopersonalizado.core.rest.RestEffect;
import com.treinopersonalizado.core.rest.RestRules;
import com.treinopersonalizado.core.rest.RestStep;

/**
 * Descanso na barra de notificações (M21): um aviso fixo com a contagem regressiva (desenhada pelo
 * próprio Android, sem o app acordado) e os botões −15s, +15s e Pular, que funcionam com a tela
 * bloqueada. O fim do descanso é um alarme deste mesmo código: os botões mudam o horário sem
 * precisar da página.
 *
 * Sem serviço em primeiro plano e sem permissão nova: o aviso é comum e os botões vão para um
 * receptor interno do app (não exportado).
 *
 * O estado fica em SharedPreferences, porque os botões podem ser tocados com o app fechado. `seq`
 * sobe a cada mudança feita pelos botões; a página compara com o último que viu e se acerta.
 *
 * As contas dos botões e do fim ficam em RestRules (:core:domain); aqui fica o que é do Android. A página
 * chega por uma linha de execução do Capacitor e os botões pela principal: por isso os `synchronized`.
 */
final class RestTimer {
    static final int COUNTDOWN_ID = 4198;
    /** O mesmo id do aviso de fim que o app agendava pelo LocalNotifications. */
    static final int ALERT_ID = 4199;
    static final String COUNTDOWN_CHANNEL = "treino-descanso-contagem-v1";

    static final String ACTION_MINUS = "com.treinopersonalizado.app.rest.MINUS";
    static final String ACTION_PLUS = "com.treinopersonalizado.app.rest.PLUS";
    static final String ACTION_SKIP = "com.treinopersonalizado.app.rest.SKIP";
    static final String ACTION_FINISH = "com.treinopersonalizado.app.rest.FINISH";

    private static final String PREFS = "rest-timer";

    private RestTimer() {}

    /** Descanso como a página mandou. */
    static final class State {
        long endsAt; // 0 = sem descanso
        long total;  // segundos
        long seq;
        boolean countdown;
        boolean alert;
        String title;
        String body;
        String alertTitle;
        String alertBody;
        String alertChannel;
        boolean sound;
        boolean vibrate;
        /** O treino a que este descanso pertence; vazio num descanso guardado por uma versão antiga. */
        String session;
        /** O alarme do fim foi marcado na hora certa (com a permissão do Android 12+)? */
        boolean exact;
        /** O último fim que o alarme deu: quando era para tocar, quanto atrasou e se era exato (0 = nenhum). */
        long lastEndAt;
        long lastLateMs;
        boolean lastExact;
    }

    static synchronized State load(Context ctx) {
        SharedPreferences p = prefs(ctx);
        State s = new State();
        s.endsAt = p.getLong("endsAt", 0);
        s.total = p.getLong("total", 0);
        s.seq = p.getLong("seq", 0);
        s.countdown = p.getBoolean("countdown", true);
        s.alert = p.getBoolean("alert", true);
        s.title = p.getString("title", "Descanso");
        s.body = p.getString("body", "");
        s.alertTitle = p.getString("alertTitle", "Descanso concluído");
        s.alertBody = p.getString("alertBody", "Bora para a próxima série!");
        s.alertChannel = p.getString("alertChannel", "treino-descanso-v3");
        s.sound = p.getBoolean("sound", true);
        s.vibrate = p.getBoolean("vibrate", true);
        s.session = p.getString("session", "");
        s.exact = p.getBoolean("exact", false);
        s.lastEndAt = p.getLong("lastEndAt", 0);
        s.lastLateMs = p.getLong("lastLateMs", 0);
        s.lastExact = p.getBoolean("lastExact", false);
        return s;
    }

    private static void save(Context ctx, State s) {
        prefs(ctx).edit()
            .putLong("endsAt", s.endsAt)
            .putLong("total", s.total)
            .putLong("seq", s.seq)
            .putBoolean("countdown", s.countdown)
            .putBoolean("alert", s.alert)
            .putString("title", s.title)
            .putString("body", s.body)
            .putString("alertTitle", s.alertTitle)
            .putString("alertBody", s.alertBody)
            .putString("alertChannel", s.alertChannel)
            .putBoolean("sound", s.sound)
            .putBoolean("vibrate", s.vibrate)
            .putString("session", s.session)
            .putBoolean("exact", s.exact)
            .putLong("lastEndAt", s.lastEndAt)
            .putLong("lastLateMs", s.lastLateMs)
            .putBoolean("lastExact", s.lastExact)
            .apply();
    }

    /** A página começou ou mudou o descanso. Devolve se o alarme do fim ficou exato. */
    static synchronized boolean show(Context ctx, State s) {
        // o `seq` é dos botões: um toque dado enquanto a página mandava este descanso não pode sumir
        s.seq = load(ctx).seq;
        s.exact = schedule(ctx, s);
        save(ctx, s);
        post(ctx, s);
        NativeJournal.add(ctx, "descanso marcado: faltam " + left(s) + " s, alarme " + (s.exact ? "exato" : "comum") + (s.alert ? "" : ", sem som nem vibração") + (s.countdown ? "" : ", sem contagem no aviso"));
        return s.exact && s.alert;
    }

    /** A página parou o descanso (fim na tela, pausa, treino encerrado). */
    static synchronized void hide(Context ctx) {
        State s = load(ctx);
        if (s.endsAt > System.currentTimeMillis()) NativeJournal.add(ctx, "descanso cancelado pela tela com " + left(s) + " s faltando");
        s.endsAt = 0;
        save(ctx, s);
        cancelAlarm(ctx);
        NotificationManagerCompat.from(ctx).cancel(COUNTDOWN_ID);
    }

    /** Botões do aviso e o alarme do fim. Devolve true se o estado mudou por um botão. */
    static synchronized boolean handle(Context ctx, String action) {
        RestAction what = ACTION_MINUS.equals(action) ? RestAction.MINUS : ACTION_PLUS.equals(action) ? RestAction.PLUS
            : ACTION_SKIP.equals(action) ? RestAction.SKIP : ACTION_FINISH.equals(action) ? RestAction.FINISH : null;
        if (what == null) return false;
        State s = load(ctx);
        long due = s.endsAt;
        RestStep step = RestRules.apply(new RestClock(s.endsAt, s.total, s.seq), what, System.currentTimeMillis());
        s.endsAt = step.getClock().getEndsAt();
        s.total = step.getClock().getTotal();
        s.seq = step.getClock().getSeq();
        if (step.getLateMs() != null) {
            s.lastEndAt = due;
            s.lastLateMs = step.getLateMs();
            s.lastExact = s.exact;
        }
        journal(ctx, what, step, s);
        switch (step.getEffect()) {
            case NONE:
                return false;
            case RESCHEDULE:
                s.exact = schedule(ctx, s);
                save(ctx, s);
                post(ctx, s);
                break;
            default:
                save(ctx, s);
                cancelAlarm(ctx);
                NotificationManagerCompat.from(ctx).cancel(COUNTDOWN_ID);
                if (step.getEffect() == RestEffect.STOP_AND_ALERT && s.alert) postAlert(ctx, s);
        }
        // no fim pelo alarme, a página vê sozinha que o tempo acabou
        return step.getByButton();
    }

    private static long left(State s) {
        return Math.max(0, Math.round((s.endsAt - System.currentTimeMillis()) / 1000.0));
    }

    /** Uma linha por toque ou alarme, com o estado do aparelho, e as marcas do roteiro de teste. */
    private static void journal(Context ctx, RestAction what, RestStep step, State s) {
        boolean locked = NativeJournal.locked(ctx);
        String conditions = NativeJournal.conditions(ctx);
        if (what != RestAction.FINISH) {
            String button = what == RestAction.MINUS ? "−15s" : what == RestAction.PLUS ? "+15s" : "Pular";
            String key = "rest." + what.name().toLowerCase(java.util.Locale.ROOT) + (locked ? ".locked" : "");
            if (step.getEffect() == RestEffect.NONE) NativeJournal.add(ctx, "toque em " + button + " ignorado: o descanso já tinha acabado (" + conditions + ")");
            else NativeJournal.add(ctx, "toque em " + button + " no aviso: " + (s.endsAt > 0 ? "faltam " + left(s) + " s" : "descanso encerrado") + ", toque nº " + s.seq + " (" + conditions + ")", key);
            return;
        }
        if (step.getEffect() == RestEffect.NONE) {
            NativeJournal.add(ctx, "alarme antigo ignorado: ainda faltam " + left(s) + " s", "rest.stale");
            return;
        }
        if (step.getLateMs() == null) {
            NativeJournal.add(ctx, "alarme do descanso sem descanso em andamento: não tocou");
            return;
        }
        boolean music = NativeJournal.music(ctx);
        java.util.List<String> marks = new java.util.ArrayList<>();
        marks.add("rest.end");
        if (locked) marks.add("rest.end.locked");
        if (music) marks.add("rest.end.music");
        if (!s.exact) marks.add("rest.end.inexact");
        android.media.AudioManager audio = ctx.getSystemService(android.media.AudioManager.class);
        NativeJournal.add(ctx, "fim do descanso pelo alarme " + (s.exact ? "exato" : "comum") + ": atrasou " + step.getLateMs() + " ms, "
            + (!s.alert ? "sem aviso (desligado nos ajustes)" : NotificationManagerCompat.from(ctx).areNotificationsEnabled() ? "aviso mostrado" : "SEM AVISO: notificações bloqueadas")
            + ", canal " + s.alertChannel + ", volume do alarme " + (audio == null ? "?" : audio.getStreamVolume(android.media.AudioManager.STREAM_ALARM)) + " (" + conditions + ")", marks.toArray(new String[0]));
    }

    // ---------- aviso com a contagem ----------

    private static void post(Context ctx, State s) {
        NotificationManagerCompat nm = NotificationManagerCompat.from(ctx);
        long left = s.endsAt - System.currentTimeMillis();
        if (!s.countdown || left <= 0 || !nm.areNotificationsEnabled()) {
            nm.cancel(COUNTDOWN_ID);
            return;
        }
        ensureCountdownChannel(ctx);
        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, COUNTDOWN_CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_treino)
            .setContentTitle(s.title)
            .setContentIntent(openApp(ctx))
            .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setShowWhen(true)
            .setWhen(s.endsAt)
            .setUsesChronometer(true)
            .setChronometerCountDown(true)
            // some sozinho no fim, mesmo se o alarme atrasar
            .setTimeoutAfter(left)
            .addAction(0, "−15s", action(ctx, ACTION_MINUS, 1))
            .addAction(0, "+15s", action(ctx, ACTION_PLUS, 2))
            .addAction(0, "Pular", action(ctx, ACTION_SKIP, 3));
        if (s.body != null && !s.body.isEmpty()) b.setContentText(s.body);
        try {
            nm.notify(COUNTDOWN_ID, b.build());
        } catch (SecurityException e) {
            // sem permissão de notificação: fica só o descanso na tela
        }
    }

    private static void ensureCountdownChannel(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = ctx.getSystemService(NotificationManager.class);
        if (manager.getNotificationChannel(COUNTDOWN_CHANNEL) != null) return;
        // sem som e sem vibração: quem avisa é o fim do descanso, no canal de alarme
        NotificationChannel channel = new NotificationChannel(
            COUNTDOWN_CHANNEL, "Contagem do descanso", NotificationManager.IMPORTANCE_DEFAULT);
        channel.setDescription("Tempo que falta do descanso, com −15s, +15s e Pular");
        channel.setSound(null, null);
        channel.enableVibration(false);
        channel.setShowBadge(false);
        channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        manager.createNotificationChannel(channel);
    }

    private static void postAlert(Context ctx, State s) {
        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, s.alertChannel)
            .setSmallIcon(R.drawable.ic_stat_treino)
            .setContentTitle(s.alertTitle)
            .setContentText(s.alertBody)
            .setContentIntent(openApp(ctx))
            .setAutoCancel(true)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setPriority(NotificationCompat.PRIORITY_HIGH);
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            int defaults = (s.sound ? Notification.DEFAULT_SOUND : 0) | (s.vibrate ? Notification.DEFAULT_VIBRATE : 0);
            b.setDefaults(defaults);
        }
        try {
            NotificationManagerCompat.from(ctx).notify(ALERT_ID, b.build());
        } catch (SecurityException e) {
            // sem permissão de notificação
        }
    }

    // ---------- alarme do fim ----------

    private static boolean schedule(Context ctx, State s) {
        cancelAlarm(ctx);
        if (s.endsAt <= System.currentTimeMillis()) return false;
        // sem aviso de fim nem contagem, nada a agendar; só com a contagem, o alarme só tira o aviso
        if (!s.alert && !s.countdown) return false;
        AlarmManager am = ctx.getSystemService(AlarmManager.class);
        PendingIntent pi = action(ctx, ACTION_FINISH, 4);
        boolean exact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms();
        try {
            if (exact) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, s.endsAt, pi);
            else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, s.endsAt, pi);
        } catch (SecurityException e) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, s.endsAt, pi);
            exact = false;
        }
        return exact;
    }

    private static void cancelAlarm(Context ctx) {
        ctx.getSystemService(AlarmManager.class).cancel(action(ctx, ACTION_FINISH, 4));
    }

    // ---------- intents ----------

    private static PendingIntent action(Context ctx, String action, int code) {
        Intent intent = new Intent(ctx, RestTimerReceiver.class).setAction(action);
        return PendingIntent.getBroadcast(ctx, code, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static PendingIntent openApp(Context ctx) {
        Intent intent = new Intent(ctx, MainActivity.class)
            .setAction(Intent.ACTION_MAIN)
            .addCategory(Intent.CATEGORY_LAUNCHER)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(ctx, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }
}
