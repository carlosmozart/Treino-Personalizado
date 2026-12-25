package com.treinopersonalizado.app

import android.app.Application
import com.treinopersonalizado.core.data.AppBase
import java.io.File
import java.nio.file.Files
import java.nio.file.StandardCopyOption.REPLACE_EXISTING
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertTrue

/** Na linha do banco, esperando a resposta. */
internal fun <T> onBase(app: Application, work: (AppBase) -> T): T {
    val wait = CountDownLatch(1)
    var got: Result<T>? = null
    BaseLine.ask(app, work) { got = it; wait.countDown() }
    assertTrue(wait.await(20, TimeUnit.SECONDS))
    return got!!.getOrThrow()
}

internal fun dropBase(app: Application) { BaseLine.forget(); File(app.filesDir, "base").deleteRecursively() }

internal fun record(category: String, value: Any): JSONObject = JSONObject().put("c", category).put("id", "").put("v", value)

/** O banco novo já em uso, como depois da troca do KT13. O nome do pacote de teste não é ".novo": a base entra pronta. */
internal fun useRoom(app: Application, records: JSONArray) {
    val root = File(app.filesDir, "base")
    val made = AppBase(app, root, true, { "geracao-0001" }, { Long.MAX_VALUE }) { a, b -> Files.move(a.toPath(), b.toPath(), REPLACE_EXISTING); true }
    var result: Result<Unit>? = null
    Thread { result = runCatching {
        made.call("begin", JSONObject().put("source", "s").put("bytes", 1))
        made.call("send", JSONObject().put("generation", "geracao-0001").put("name", "data.apply").put("version", 1).put("attemptId", "tentativa-1").put("expectedRevision", 0).put("input", JSONObject().put("changes", records)))
        made.call("promote", JSONObject().put("generation", "geracao-0001").put("at", "2026-10-12T13:00:00.000Z"))
        made.close()
    } }.apply { start(); join() }
    result!!.getOrThrow()
}
