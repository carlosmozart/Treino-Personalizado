package com.treinopersonalizado.app

/** O que a atualização pelo GitHub aceita baixar: só as releases deste repositório, com o hash publicado. */
object UpdateRules {
    private const val DOWNLOAD = "https://github.com/carlosmozart/Treino-Personalizado/releases/download/"
    /** W5: o mesmo arquivo pela API do GitHub (asset por id), quando o link acima falha. */
    private const val API = "https://api.github.com/repos/carlosmozart/Treino-Personalizado/releases/assets/"

    @JvmStatic
    fun viaApi(url: String) = url.startsWith(API) && url.removePrefix(API).matches(Regex("[0-9]+"))

    @JvmStatic
    fun allowed(url: String) = viaApi(url) ||
        url.startsWith(DOWNLOAD) && url.removePrefix(DOWNLOAD).matches(Regex("[A-Za-z0-9._-]+/[A-Za-z0-9._-]+\\.apk"))

    @JvmStatic
    fun validHash(sha256: String) = sha256.matches(Regex("[0-9a-f]{64}"))
}
