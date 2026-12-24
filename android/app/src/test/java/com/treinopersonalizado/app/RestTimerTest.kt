package com.treinopersonalizado.app

import android.app.AlarmManager
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowAlarmManager

/** O descanso no Android simulado: alarme, avisos e o que fica guardado com o app fechado (KT10). */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], application = android.app.Application::class)
class RestTimerTest {
    private val ctx: Context = RuntimeEnvironment.getApplication()
    private val alarms = shadowOf(ctx.getSystemService(AlarmManager::class.java))
    private val notices = shadowOf(ctx.getSystemService(NotificationManager::class.java))
    private val now get() = System.currentTimeMillis()

    @Before
    fun permitir() {
        ShadowAlarmManager.setCanScheduleExactAlarms(true)
        ctx.getSharedPreferences("rest-timer", 0).edit().clear().commit()
    }

    private fun rest(leftMs: Long, seq: Long = 0): RestTimer.State = RestTimer.load(ctx).apply {
        endsAt = now + leftMs; total = leftMs / 1000; this.seq = seq; session = "treino-1"
    }

    private fun tap(action: String) = RestTimerReceiver().onReceive(ctx, Intent(ctx, RestTimerReceiver::class.java).setAction(action))
    private fun countdown() = notices.getNotification(RestTimer.COUNTDOWN_ID)
    private fun alert() = notices.getNotification(RestTimer.ALERT_ID)

    private fun journal() = NativeJournal.lines(ctx).map { it.substringAfter('\t') }
    private fun marks() = NativeJournal.toJson(ctx).getJSONObject("marks").keys().asSequence().toSet()

    @Test
    fun oDiarioGuardaOTesteSemAPessoaAnotar() {
        shadowOf(ctx.getSystemService(android.app.KeyguardManager::class.java)).setKeyguardLocked(true)
        shadowOf(ctx.getSystemService(android.media.AudioManager::class.java)).setIsMusicActive(true)
        RestTimer.show(ctx, rest(400))
        tap(RestTimer.ACTION_PLUS)
        tap(RestTimer.ACTION_SKIP)
        tap(RestTimer.ACTION_SKIP)
        RestTimer.show(ctx, rest(200))
        Thread.sleep(250)
        tap(RestTimer.ACTION_FINISH)
        val log = journal().takeLast(6)
        assertTrue(log[1], log[1].startsWith("toque em +15s no aviso: faltam 15 s, toque nº 1 (tela bloqueada, com música)"))
        assertTrue(log[2], log[2].contains("descanso encerrado, toque nº 2"))
        assertTrue(log[3], log[3].startsWith("toque em Pular ignorado"))
        assertTrue(log[5], log[5].contains("alarme exato: atrasou") && log[5].contains("canal treino-descanso-v3"))
        assertTrue("${marks()}", marks().containsAll(listOf("rest.plus.locked", "rest.skip.locked", "rest.end.locked", "rest.end.music")))
        assertFalse("rest.end.inexact" in marks())
    }

    @Test
    fun oDiarioGuardaAPilhaDoErroENaoCresceSemFim() {
        repeat(320) { NativeJournal.add(ctx, "linha $it\ncom quebra") }
        assertEquals(300, NativeJournal.lines(ctx).size)
        val before = Thread.getDefaultUncaughtExceptionHandler()
        try {
            var passed = false
            Thread.setDefaultUncaughtExceptionHandler { _, _ -> passed = true }
            NativeJournal.catchCrashes(ctx)
            Thread.getDefaultUncaughtExceptionHandler()!!.uncaughtException(Thread.currentThread(), IllegalStateException("estourou"))
            assertTrue(passed)
        } finally {
            Thread.setDefaultUncaughtExceptionHandler(before)
        }
        assertTrue(journal().last(), journal().last().contains("IllegalStateException: estourou | "))
    }

    @Test
    fun oEstadoDoAparelhoSaiInteiroESemOCanalDeDose() {
        val manager = ctx.getSystemService(NotificationManager::class.java)
        for (id in listOf("treino-avisos-v2", "protocolo-doses-v1")) manager.createNotificationChannel(android.app.NotificationChannel(id, id, 3))
        val facts = DeviceFacts.toJson(ctx)
        assertEquals(emptyList<String>(), facts.keys().asSequence().filter { it.startsWith("falhou") }.map { "$it ${facts.get(it)}" }.toList())
        for (key in listOf("package", "sdk", "model", "bootAt", "fontScale", "screenReader", "notifications", "exactAlarm", "alarmVolume", "channels", "exits")) assertTrue(key, facts.has(key))
        assertFalse(facts.toString().contains("doses"))
    }

    @Test
    fun comecaComUmAlarmeEOAvisoDaContagem() {
        val s = rest(90_000)
        assertTrue(RestTimer.show(ctx, s))
        assertEquals(s.endsAt, alarms.scheduledAlarms.single().triggerAtMs)
        assertEquals(listOf("−15s", "+15s", "Pular"), countdown().actions.map { it.title.toString() })
        assertEquals(RestTimer.COUNTDOWN_CHANNEL, countdown().channelId)
        assertEquals("treino-1", RestTimer.load(ctx).session)
    }

    @Test
    fun osBotoesTrocamOAlarmeEmVezDeSomar() {
        val s = rest(90_000)
        RestTimer.show(ctx, s)
        tap(RestTimer.ACTION_PLUS)
        assertEquals(s.endsAt + 15_000, alarms.scheduledAlarms.single().triggerAtMs)
        tap(RestTimer.ACTION_MINUS)
        assertEquals(s.endsAt, alarms.scheduledAlarms.single().triggerAtMs)
        assertEquals(2L, RestTimer.load(ctx).seq)
    }

    @Test
    fun pularTiraTudoSemTocar() {
        RestTimer.show(ctx, rest(90_000))
        tap(RestTimer.ACTION_SKIP)
        tap(RestTimer.ACTION_SKIP)
        assertEquals(0, alarms.scheduledAlarms.size)
        assertNull(countdown())
        assertNull(alert())
        assertEquals(1L, RestTimer.load(ctx).seq)
    }

    @Test
    fun oFimTocaUmaVezEGuardaOAtraso() {
        RestTimer.show(ctx, rest(300))
        Thread.sleep(350)
        tap(RestTimer.ACTION_FINISH)
        assertEquals("Descanso concluído", shadowOf(alert()).contentTitle.toString())
        assertNull(countdown())
        val end = RestTimer.load(ctx)
        assertEquals(0L, end.endsAt)
        assertTrue("${end.lastLateMs}", end.lastLateMs in 0..5_000)
        assertTrue(end.lastExact)
        ctx.getSystemService(NotificationManager::class.java).cancelAll()
        tap(RestTimer.ACTION_FINISH)
        assertNull(alert())
    }

    @Test
    fun aPaginaEncerraEOAlarmeAtrasadoNaoToca() {
        RestTimer.show(ctx, rest(90_000))
        RestTimer.hide(ctx)
        tap(RestTimer.ACTION_FINISH)
        assertEquals(0, alarms.scheduledAlarms.size)
        assertNull(alert())
    }

    @Test
    fun semAlarmeExatoAindaAgendaEDizQueNaoEExato() {
        ShadowAlarmManager.setCanScheduleExactAlarms(false)
        assertFalse(RestTimer.show(ctx, rest(90_000)))
        assertEquals(1, alarms.scheduledAlarms.size)
        assertFalse(RestTimer.load(ctx).exact)
    }

    @Test
    fun descansoNovoNaoApagaOToqueDadoNoAviso() {
        val old = rest(90_000)
        RestTimer.show(ctx, old)
        tap(RestTimer.ACTION_PLUS)
        RestTimer.show(ctx, rest(60_000, seq = 0))
        assertEquals(1L, RestTimer.load(ctx).seq)
        assertNotNull(countdown())
    }
}
