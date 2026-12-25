package com.treinopersonalizado.core.bridge

import com.treinopersonalizado.core.records.DataContract
import com.treinopersonalizado.core.records.ExerciseName
import java.io.File
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** O mesmo arquivo é lido pelo teste do TypeScript (native-core.test.ts): os dois lados falam a mesma língua. */
class BridgeContractTest {
    private val contract = JSONObject(File(System.getProperty("bridge.contract")).readText())
    private fun names(key: String) = contract.getJSONArray(key).toList().toSet()

    @Test
    fun nomesIguaisAosDoTypeScript() {
        assertEquals(contract.getInt("contract"), BridgeContract.VERSION)
        assertEquals(names("bases"), ActiveBase.entries.map { it.wire }.toSet())
        assertEquals(names("migrations"), MigrationState.entries.map { it.wire }.toSet())
        assertEquals(names("features"), Feature.entries.map { it.wire }.toSet())
        assertEquals(names("errorCodes"), ErrorCode.entries.map { it.name }.toSet())
        assertEquals(names("nativeRoutes"), NativeRoute.entries.map { it.wire }.toSet())
        assertEquals(names("returnActions"), ReturnAction.entries.map { it.wire }.toSet())
    }

    @Test
    fun dadosENomesIguaisAosDoTypeScript() {
        assertEquals(contract.getJSONArray("dataCategories").toList(), DataContract.CATEGORIES)
        assertEquals(contract.getJSONObject("dataLimits").getInt("changes"), DataContract.MAX_CHANGES)
        assertEquals(contract.getJSONObject("dataLimits").getInt("partChars"), DataContract.MAX_PART_CHARS)
        val names = contract.getJSONObject("exerciseNames")
        for (name in names.keySet()) {
            val want = names.getJSONObject(name)
            assertEquals(want.getString("key"), ExerciseName.key(name))
            assertEquals(name, want.getBoolean("assisted"), ExerciseName.assisted(ExerciseName.key(name)))
        }
    }

    @Test
    fun recursosPelaVersaoDoAndroid() {
        assertEquals(setOf(Feature.REST_TIMER, Feature.APP_UPDATE), BridgeContract.features(24))
        assertTrue(Feature.HEALTH_CONNECT in BridgeContract.features(28))
        assertTrue(Feature.DOWNLOADS !in BridgeContract.features(28))
        assertEquals(Feature.entries.toSet(), BridgeContract.features(36))
    }

    @Test
    fun ateOKt13ABaseEOIndexedDb() {
        val d = BridgeContract.describe(36)
        assertEquals(ActiveBase.INDEXED_DB, d.base)
        assertEquals(MigrationState.NONE, d.migration)
        assertEquals(0L, d.revision)
    }

    private val request = OperationRequest("workout.finish", 1, "tentativa-0001", 7)
    private val supported = mapOf("workout.finish" to 1)
    private fun code(a: Admission) = ((a as Admission.Answer).result as OperationResult.Failed).code

    @Test
    fun pedidoNovoSobreARevisaoAtualEExecutado() {
        assertEquals(Admission.Execute, admit(request, 7, supported, null))
    }

    @Test
    fun respostaPerdidaDevolveOMesmoResultadoSemExecutarDeNovo() {
        val done = OperationResult.Confirmed(request.attemptId, 8)
        // a revisão já andou por causa dela mesma: não é conflito
        assertEquals(Admission.Answer(done), admit(request, 8, supported, done))
    }

    @Test
    fun dadosAntigosVoltamComoConflitoComARevisaoAtual() {
        assertEquals(Admission.Answer(OperationResult.Failed(request.attemptId, ErrorCode.CONFLICT, 9)), admit(request, 9, supported, null))
    }

    @Test
    fun operacaoDesconhecidaOuMaisNovaEIdInvalidoSaoRecusados() {
        assertEquals(ErrorCode.UNSUPPORTED_VERSION, code(admit(request.copy(name = "outra"), 7, supported, null)))
        assertEquals(ErrorCode.UNSUPPORTED_VERSION, code(admit(request.copy(version = 2), 7, supported, null)))
        assertEquals(ErrorCode.BAD_INPUT, code(admit(request.copy(attemptId = ""), 7, supported, null)))
    }
}
