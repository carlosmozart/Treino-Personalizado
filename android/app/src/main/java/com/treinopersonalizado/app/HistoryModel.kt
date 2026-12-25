package com.treinopersonalizado.app

import android.content.Context
import androidx.lifecycle.ViewModel
import com.treinopersonalizado.core.data.HistoryReader
import com.treinopersonalizado.core.training.History
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

internal sealed interface HistoryState {
    data object Loading : HistoryState
    /** Os dados ainda estão no banco antigo, que só a página abre. */
    data object NotMoved : HistoryState
    data object Failed : HistoryState
    data class Ready(val history: History) : HistoryState
}

/** De onde vêm os treinos. Sucesso com null: ainda não passou para o banco novo. A resposta pode chegar de outra linha. */
internal fun interface HistorySource { fun read(done: (Result<History?>) -> Unit) }

/** O banco do app, pela mesma linha da página. */
internal class BaseHistorySource(context: Context) : HistorySource {
    private val app = context.applicationContext

    override fun read(done: (Result<History?>) -> Unit) = BaseLine.ask(app, { base -> base.withData(HistoryReader::read) }) { r ->
        r.exceptionOrNull()?.let { NativeJournal.add(app, "o Histórico em Kotlin não leu os treinos: ${it.javaClass.simpleName}") }
        done(r)
    }
}

/** KT17: só mostra. Quem grava treino continua sendo a página. */
internal class HistoryModel(private val source: HistorySource) : ViewModel() {
    private val mutable = MutableStateFlow<HistoryState>(HistoryState.Loading)
    val state: StateFlow<HistoryState> = mutable.asStateFlow()

    init { read() }

    fun read() {
        mutable.value = HistoryState.Loading
        source.read { r -> mutable.value = r.fold({ if (it == null) HistoryState.NotMoved else HistoryState.Ready(it) }, { HistoryState.Failed }) }
    }
}
