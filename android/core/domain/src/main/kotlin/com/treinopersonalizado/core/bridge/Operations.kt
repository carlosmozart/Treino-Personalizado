package com.treinopersonalizado.core.bridge

/** Por que uma operação não foi feita. Os nomes viajam pela ponte: não mudar os que já existem. */
enum class ErrorCode {
    UNSUPPORTED_VERSION, BAD_INPUT, PERMISSION_DENIED, UNAVAILABLE, CONFLICT, NO_SPACE, CANCELLED, INTERNAL,
    /** O rascunho gravado é de outro treino. */
    DRAFT_CONFLICT
}

/**
 * Um pedido de gravação. `attemptId` é o mesmo em todas as tentativas do mesmo pedido;
 * `expectedRevision` é a revisão que a tela via ao pedir.
 */
data class OperationRequest(
    val name: String,
    val version: Int,
    val attemptId: String,
    val expectedRevision: Long
)

sealed interface OperationResult {
    val attemptId: String

    data class Confirmed(override val attemptId: String, val revision: Long) : OperationResult
    /** `revision` é a atual, para a tela saber de onde recomeçar depois de um conflito. */
    data class Failed(override val attemptId: String, val code: ErrorCode, val revision: Long) : OperationResult
}

/** Aviso de que os dados mudaram: a tela busca de novo só o que mostra desses `ids`. */
data class DataChange(val route: String, val ids: List<String>, val revision: Long)

sealed interface Admission {
    data object Execute : Admission
    /** Nada a fazer agora: devolver isto. */
    data class Answer(val result: OperationResult) : Admission
}

private val ATTEMPT_ID = Regex("[A-Za-z0-9-]{8,64}")

/**
 * Decide o que fazer com um pedido, antes de tocar na base. O pedido repetido (a resposta anterior se
 * perdeu) recebe o resultado que já teve; o que foi feito sobre dados antigos volta como conflito.
 * `supported` traz as operações que existem e a versão mais nova de cada uma.
 */
fun admit(request: OperationRequest, currentRevision: Long, supported: Map<String, Int>, previous: OperationResult.Confirmed?): Admission {
    fun fail(code: ErrorCode) = Admission.Answer(OperationResult.Failed(request.attemptId, code, currentRevision))
    if (!ATTEMPT_ID.matches(request.attemptId)) return fail(ErrorCode.BAD_INPUT)
    if (previous != null) return Admission.Answer(previous)
    val newest = supported[request.name]
    if (newest == null || request.version !in 1..newest) return fail(ErrorCode.UNSUPPORTED_VERSION)
    if (request.expectedRevision != currentRevision) return fail(ErrorCode.CONFLICT)
    return Admission.Execute
}
