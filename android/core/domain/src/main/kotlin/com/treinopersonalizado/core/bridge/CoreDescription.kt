package com.treinopersonalizado.core.bridge

/** Onde ficam os dados que valem. Só uma base recebe gravação de cada vez. */
enum class ActiveBase(val wire: String) { INDEXED_DB("indexeddb"), ROOM("room") }

/** Em que ponto está a passagem dos dados para o Room (KT12 e KT13). */
enum class MigrationState(val wire: String) { NONE("none"), RUNNING("running"), DONE("done"), FAILED("failed") }

/** O que este aparelho tem, para a tela não oferecer o que não vai funcionar. */
enum class Feature(val wire: String) {
    REST_TIMER("rest-timer"),
    /** Copiar para Downloads sem perguntar: Android 10 em diante. */
    DOWNLOADS("downloads"),
    /** Health Connect: Android 9 em diante, instalado ou não. */
    HEALTH_CONNECT("health-connect"),
    APP_UPDATE("app-update")
}

/**
 * A primeira resposta do lado nativo, antes de a tela gravar qualquer coisa. `minContract` e
 * `contract` são a versão mais antiga e a atual do contrato que ele entende.
 */
data class CoreDescription(
    val minContract: Int,
    val contract: Int,
    val base: ActiveBase,
    val migration: MigrationState,
    /** Sobe a cada gravação confirmada no Room; 0 enquanto a base é o IndexedDB. */
    val revision: Long,
    val features: Set<Feature>
)

object BridgeContract {
    const val MIN_VERSION = 1
    const val VERSION = 1

    /** Os recursos pela versão do Android. */
    fun features(sdk: Int): Set<Feature> = buildSet {
        add(Feature.REST_TIMER)
        add(Feature.APP_UPDATE)
        if (sdk >= 28) add(Feature.HEALTH_CONNECT)
        if (sdk >= 29) add(Feature.DOWNLOADS)
    }

    fun describe(sdk: Int, base: ActiveBase = ActiveBase.INDEXED_DB, migration: MigrationState = MigrationState.NONE, revision: Long = 0) =
        CoreDescription(MIN_VERSION, VERSION, base, migration, revision, features(sdk))
}
