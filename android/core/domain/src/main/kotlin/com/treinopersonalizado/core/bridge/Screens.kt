package com.treinopersonalizado.core.bridge

/** KT16: as rotas com tela em Kotlin. Os nomes viajam pela ponte (native-screens.ts). */
enum class NativeRoute(val wire: String) {
    ABOUT("sobre"), HISTORY("historico"), STATS("estatisticas");

    companion object { fun of(wire: String?): NativeRoute? = entries.firstOrNull { it.wire == wire } }
}

/** O que uma tela em Kotlin pede para a página fazer na volta: o que ainda só existe lá. */
enum class ReturnAction(val wire: String) { REPORT("relatorio") }
