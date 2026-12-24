package com.treinopersonalizado.core.data

import android.content.Context
import android.database.sqlite.SQLiteDatabaseCorruptException
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.sqlite.db.SupportSQLiteDatabase
import androidx.sqlite.db.SupportSQLiteOpenHelper
import androidx.sqlite.db.framework.FrameworkSQLiteOpenHelperFactory

@Database(
    version = TrainingDatabase.VERSION, exportSchema = true,
    entities = [
        StateRow::class, ActivationRow::class, OperationRow::class, StagedRow::class, DraftRow::class, PreviousRow::class, RecordRow::class, MovementRow::class,
        PlanRow::class, PlanDayRow::class, PlanExerciseRow::class, PlanAlternativeRow::class, WorkoutRow::class, WorkoutExerciseRow::class, WorkoutSetRow::class,
        PhotoRow::class
    ]
)
abstract class TrainingDatabase : RoomDatabase() {
    internal abstract fun dao(): TrainingDao

    companion object {
        const val VERSION = 1
        const val FILE = "treino.db"

        /**
         * Abre o banco. Sem a migração de uma versão, falha e não apaga nada: nunca usar
         * `fallbackToDestructiveMigration` aqui. Versão nova: migração, esquema em schemas/ e teste.
         */
        fun open(context: Context, name: String = FILE): TrainingDatabase = builder(context, name).build()

        internal fun builder(context: Context, name: String): Builder<TrainingDatabase> =
            Room.databaseBuilder(context.applicationContext, TrainingDatabase::class.java, name).openHelperFactory(KeepCorruptFile())
    }
}

/** O Android apaga sozinho um banco corrompido e começa outro vazio. Aqui o arquivo fica, para a recuperação. */
internal class KeepCorruptFile : SupportSQLiteOpenHelper.Factory {
    override fun create(configuration: SupportSQLiteOpenHelper.Configuration): SupportSQLiteOpenHelper {
        val room = configuration.callback
        val callback = object : SupportSQLiteOpenHelper.Callback(room.version) {
            override fun onConfigure(db: SupportSQLiteDatabase) = room.onConfigure(db)
            override fun onCreate(db: SupportSQLiteDatabase) = room.onCreate(db)
            override fun onUpgrade(db: SupportSQLiteDatabase, oldVersion: Int, newVersion: Int) = room.onUpgrade(db, oldVersion, newVersion)
            override fun onDowngrade(db: SupportSQLiteDatabase, oldVersion: Int, newVersion: Int) = room.onDowngrade(db, oldVersion, newVersion)
            override fun onOpen(db: SupportSQLiteDatabase) = room.onOpen(db)
            override fun onCorruption(db: SupportSQLiteDatabase) = throw SQLiteDatabaseCorruptException("O banco está danificado; o arquivo foi mantido.")
        }
        return FrameworkSQLiteOpenHelperFactory().create(
            SupportSQLiteOpenHelper.Configuration.builder(configuration.context).name(configuration.name).callback(callback).build()
        )
    }
}
