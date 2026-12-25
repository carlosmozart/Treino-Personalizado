package com.treinopersonalizado.app

import android.content.Context
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.treinopersonalizado.core.bridge.NativeRoute
import com.treinopersonalizado.core.bridge.ReturnAction

/**
 * KT16: que telas em Kotlin este app abre, e qual está aberta agora. Uma tela que fecha o app antes de aparecer não
 * é oferecida de novo até instalar outra versão: a rota volta a ser a da página.
 */
internal object NativeScreens {
    private const val PREFS = "telas-nativas"
    private const val OPENING = "abrindo"
    private const val FAILED = "falhou."

    /** A tela que está por cima da página, e o que ela pede na volta. Só da linha principal. */
    var current: NativeRoute? = null
        private set
    private var asked: ReturnAction? = null

    private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    private fun installed(ctx: Context): Long = ctx.packageManager.getPackageInfo(ctx.packageName, 0).lastUpdateTime

    /** Chamar quando a página abre. Por enquanto, só no APK de teste. */
    fun routes(ctx: Context, allowed: Boolean = isTestApp(ctx)): List<NativeRoute> {
        val prefs = prefs(ctx)
        NativeRoute.of(prefs.getString(OPENING, null))?.let {
            // a página recomeçou e a tela nunca chegou a aparecer
            if (current == null) {
                prefs.edit().remove(OPENING).putLong(FAILED + it.wire, installed(ctx)).commit()
                NativeJournal.add(ctx, "a tela em Kotlin não abriu, volta a da página: ${it.wire}")
            }
        }
        return if (allowed) NativeRoute.entries.filter { prefs.getLong(FAILED + it.wire, -1) != installed(ctx) } else emptyList()
    }

    /** No disco antes de abrir: se o app fechar no meio, a próxima abertura sabe. */
    fun opening(ctx: Context, route: NativeRoute) { prefs(ctx).edit().putString(OPENING, route.wire).commit() }
    fun shown(ctx: Context) { prefs(ctx).edit().remove(OPENING).apply() }

    /** Vale também para a tela que o Android recria sozinho, sem a página. */
    fun entered(route: NativeRoute) { current = route }
    fun ask(action: ReturnAction) { asked = action }
    fun cancelled(ctx: Context) { current = null; asked = null; shown(ctx) }

    /** A página está à vista de novo: a resposta dela, uma vez só. */
    fun takeReturn(): Pair<NativeRoute, ReturnAction?>? = current?.let { route -> (route to asked).also { current = null; asked = null } }
}

@CapacitorPlugin(name = "NativeScreens")
class NativeScreensPlugin : Plugin() {
    @PluginMethod
    fun routes(call: PluginCall) = call.resolve(JSObject().put("routes", JSArray(NativeScreens.routes(context).map { it.wire })))

    @PluginMethod
    fun open(call: PluginCall) {
        val route = NativeRoute.of(call.getString("route")) ?: return call.reject("rota desconhecida")
        val input = call.getString("input").orEmpty()
        // o Android não passa mais que isto entre telas
        if (input.length > MAX_INPUT) return call.reject("entrada grande demais")
        activity.runOnUiThread {
            // dois toques seguidos: a primeira já está abrindo
            if (NativeScreens.current != null) return@runOnUiThread call.resolve()
            try {
                NativeScreens.opening(context, route)
                NativeScreens.entered(route)
                activity.startActivity(ScreenActivity.intent(activity, route, input))
                call.resolve()
            } catch (e: Exception) {
                NativeScreens.cancelled(context)
                call.reject(e.javaClass.simpleName)
            }
        }
    }

    /** Por qualquer caminho: voltar, um pedido da tela, ou o ícone do app, que fecha o que está por cima da página. */
    override fun handleOnResume() {
        super.handleOnResume()
        val (route, action) = NativeScreens.takeReturn() ?: return
        // guardado até a página ouvir: ela pode estar recomeçando
        notifyListeners("returned", JSObject().put("route", route.wire).put("action", action?.wire), true)
    }

    private companion object { const val MAX_INPUT = 150_000 }
}
