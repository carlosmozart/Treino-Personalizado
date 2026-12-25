package com.treinopersonalizado.app

import android.content.Context
import androidx.lifecycle.ViewModel
import com.treinopersonalizado.core.data.HistoryReader
import com.treinopersonalizado.core.data.StatsReader
import com.treinopersonalizado.core.records.DataRepository
import com.treinopersonalizado.core.training.History
import com.treinopersonalizado.core.training.Moment
import com.treinopersonalizado.core.training.Stats
import java.util.TimeZone
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import org.json.JSONObject

internal sealed interface ReadState<out T> {
    data object Loading : ReadState<Nothing>
    /** Os dados ainda estão no banco antigo, que só a página abre. */
    data object NotMoved : ReadState<Nothing>
    data object Failed : ReadState<Nothing>
    data class Ready<T>(val value: T) : ReadState<T>
}

/** De onde vem o que a tela mostra. Sucesso com null: ainda não passou para o banco novo. A resposta pode chegar de outra linha. */
internal fun interface ReadSource<T> { fun read(done: (Result<T?>) -> Unit) }

/** O banco do app, pela mesma linha da página. `screen` só entra no diário. */
internal class BaseSource<T : Any>(context: Context, private val screen: String, private val work: (DataRepository) -> T) : ReadSource<T> {
    private val app = context.applicationContext

    override fun read(done: (Result<T?>) -> Unit) = BaseLine.ask(app, { base -> base.withData(work) }) { r ->
        r.exceptionOrNull()?.let { NativeJournal.add(app, "$screen em Kotlin não leu os treinos: ${it.javaClass.simpleName}") }
        done(r)
    }
}

/** KT17: telas que só mostram. Quem grava treino continua sendo a página. */
internal abstract class ReadModel<T>(private val source: ReadSource<T>, private val clock: () -> Long = System::currentTimeMillis) : ViewModel() {
    private val mutable = MutableStateFlow<ReadState<T>>(ReadState.Loading)
    val state: StateFlow<ReadState<T>> = mutable.asStateFlow()
    @Volatile private var readAt = 0L

    init { read() }

    fun read() {
        mutable.value = ReadState.Loading
        load()
    }

    /** De volta à frente depois de um tempo: as contas dependem da hora. Troca sem piscar. */
    fun resumed() { if (state.value is ReadState.Ready && clock() - readAt >= STALE_MS) load() }

    private fun load() {
        readAt = clock()
        source.read { r -> mutable.value = r.fold({ if (it == null) ReadState.NotMoved else ReadState.Ready(it) }, { ReadState.Failed }) }
    }

    private companion object { const val STALE_MS = 60_000L }
}

internal class HistoryModel(source: ReadSource<History>) : ReadModel<History>(source) {
    constructor(context: Context) : this(BaseSource(context, "o Histórico", HistoryReader::read))
}

internal class StatsModel(source: ReadSource<Stats>, clock: () -> Long = System::currentTimeMillis) : ReadModel<Stats>(source, clock) {
    constructor(context: Context, groups: JSONObject) : this(BaseSource(context, "as Estatísticas", { StatsReader.read(it, groups, Moment(System.currentTimeMillis(), TimeZone.getDefault())) }))
}
