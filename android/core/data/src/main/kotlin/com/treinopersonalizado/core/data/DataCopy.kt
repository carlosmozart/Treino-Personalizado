package com.treinopersonalizado.core.data

import android.content.Context
import android.database.sqlite.SQLiteException
import android.util.Base64
import com.treinopersonalizado.core.records.BadInput
import java.io.File
import java.io.IOException
import java.util.UUID
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

/**
 * KT12: uma cópia dos dados do IndexedDB num Room provisório, a "geração". Quem lê a origem e compara é a página
 * (storage/rehearsal.ts); aqui os lotes entram e são lidos de volta. A do ensaio é apagada no fim; a da troca
 * vira a base do app (AppBase). Interrompida, continua de onde parou se a origem não mudou.
 *
 * Tudo fica em [root]; a do ensaio, fora do backup do Android. Chamar sempre da mesma linha, que não a principal.
 */
class DataCopy(
    private val context: Context,
    private val root: File,
    private val makeId: () -> String = { UUID.randomUUID().toString() },
    private val freeBytes: (File) -> Long = { it.usableSpace }
) {
    private val marker = File(root, "geracao.json")
    private val photos = PhotoFiles(File(root, "fotos"))
    private var db: TrainingDatabase? = null
    private var peak = 0L
    /** Anotar o maior espaço usado; desligado quando a cópia já é a base. */
    internal var measuring = true

    fun call(method: String, input: JSONObject): Any {
        if (method == "begin") return begin(input.need("source"), input.long("bytes"))
        if (method == "end") return end()
        // um pedido atrasado de outra execução não mexe nesta
        if (input.need("generation") != marked()?.optString("generation")) throw BadInput("a geração não é esta")
        return when (method) {
            "staged" -> JSONArray(open().dao().stagedParts(input.need("batchId")))
            "photoBlock" -> JSONObject().also { photos.write(input.need("id"), input.need("kind"), input.long("offset"), decode(input.need("data"))) }
            "photo" -> photo(input)
            "photos" -> photosJson()
            "photoList" -> photoList()
            "photoRead" -> photoRead(input)
            "photoMeta" -> photoMeta(input)
            "photoDelete" -> JSONObject().also { input.need("id").let { id -> open().dao().deletePhoto(id); photos.delete(id) } }
            "check" -> check()
            else -> DataGateway(RoomDataRepository(open())).call(method, input).also { measure() }
        }
    }

    fun close() { db?.close(); db = null }

    // ---------- para a base do app (AppBase) ----------
    internal fun generation(): String? = marked()?.optString("generation")
    internal fun revision(): Long = open().dao().revision() ?: 0
    /** A geração que virou base; null se nunca virou. Sem banco, não cria um. */
    internal fun activation(): String? {
        if (!File(root, TrainingDatabase.FILE).isFile) throw IOException("o banco sumiu")
        return open().dao().activation()?.generation
    }
    internal fun activate(row: ActivationRow) = open().dao().put(row)
    internal fun repository() = RoomDataRepository(open())
    /** Já foi base, ou não dá para saber. */
    internal fun wasActive(): Boolean = try { activation() != null } catch (e: Exception) { true } finally { close() }

    /** A última conferência antes de valer: o banco, reaberto, e cada imagem lida do disco. */
    internal fun assertWhole() {
        val state = check()
        if (state.getString("integrity") != "ok" || !state.getBoolean("references")) throw IOException("o banco não está inteiro")
        for (p in open().dao().photos()) for ((kind, image) in listOf(PhotoFiles.FULL to p.full, PhotoFiles.THUMB to p.thumb))
            if (image != null && photos.read(p.id, kind, image.type) != image) throw IOException("falta uma imagem")
    }

    /** Imagens sem foto, de uma gravação interrompida. */
    internal fun dropLoosePhotos() = photos.keepOnly(open().dao().photos().map { it.id })

    private fun open(): TrainingDatabase = db ?: TrainingDatabase.open(context, File(root, TrainingDatabase.FILE).path).also { db = it }

    private fun marked(): JSONObject? = try { if (marker.isFile) JSONObject(marker.readText()) else null } catch (e: JSONException) { null }

    /** Continua a geração que ficou pela metade, se a origem e o formato são os mesmos; senão começa outra. */
    private fun begin(source: String, bytes: Long): JSONObject {
        val old = marked()?.takeIf { it.optString("source") == source && it.optInt("schema") == TrainingDatabase.VERSION && opens() }
        if (old == null) wipe()
        if (!root.isDirectory && !root.mkdirs()) throw IOException("a pasta da cópia não abriu")
        if (freeBytes(root) < bytes + MARGIN - size()) throw NoSpace()
        val generation = old?.getString("generation") ?: makeId()
        if (old == null) {
            val draft = File(root, "geracao.tmp")
            draft.writeText(JSONObject().put("generation", generation).put("source", source).put("schema", TrainingDatabase.VERSION).toString())
            if (!draft.renameTo(marker)) throw IOException("a geração não foi anotada")
        }
        return JSONObject().put("generation", generation).put("schema", TrainingDatabase.VERSION).put("resumed", old != null)
    }

    /** Um banco provisório que não abre não vale a pena recuperar: a origem está inteira. */
    private fun opens(): Boolean = try { open().dao().revision(); true } catch (e: SQLiteException) { false } catch (e: IllegalStateException) { false }

    private fun wipe() {
        close()
        peak = 0
        if (root.exists() && !root.deleteRecursively()) throw IOException("a cópia anterior não saiu")
    }

    private fun end(): JSONObject { wipe(); return JSONObject() }

    private fun photo(input: JSONObject): JSONObject {
        val id = input.need("id")
        val meta = Rest(input.optJSONObject("meta") ?: throw BadInput("foto sem dados"))
        fun image(kind: String): ImageFile? = input.optJSONObject(kind)?.let { ImageFile(it.long("size"), it.need("sha"), it.need("type")) }?.also { photos.finish(id, kind, it) }
        val full = image(PhotoFiles.FULL)
        val thumb = image(PhotoFiles.THUMB)
        open().dao().put(PhotoRow(id, meta.text("date"), meta.text("pose"), meta.text("createdAt"), meta.whole("w"), meta.whole("h"), full, thumb, meta.extra()))
        measure()
        return JSONObject()
    }

    private fun metaJson(p: PhotoRow): JSONObject =
        Whole(p.extra).put("date", p.date).put("pose", p.pose).put("createdAt", p.createdAt).put("w", p.w).put("h", p.h).json

    /** As fotos para a galeria, pelo que foi anotado: não lê as imagens. */
    private fun photoList(): JSONArray = JSONArray(open().dao().photos().map { p ->
        fun image(i: ImageFile?): Any = i?.let { JSONObject().put("size", it.size).put("type", it.type) } ?: JSONObject.NULL
        JSONObject().put("id", p.id).put("meta", metaJson(p)).put(PhotoFiles.FULL, image(p.full)).put(PhotoFiles.THUMB, image(p.thumb))
    })

    private fun photoRead(input: JSONObject): JSONObject =
        JSONObject().put("data", Base64.encodeToString(photos.block(input.need("id"), input.need("kind"), input.long("offset")), Base64.NO_WRAP))

    /** Muda a data ou a pose; as imagens ficam. */
    private fun photoMeta(input: JSONObject): JSONObject {
        val old = open().dao().photo(input.need("id")) ?: throw BadInput("a foto não existe")
        val meta = Rest(input.optJSONObject("meta") ?: throw BadInput("foto sem dados"))
        open().dao().put(PhotoRow(old.id, meta.text("date"), meta.text("pose"), meta.text("createdAt"), meta.whole("w"), meta.whole("h"), old.full, old.thumb, meta.extra()))
        return JSONObject()
    }

    /** O que ficou gravado, com cada imagem lida do disco e resumida de novo. */
    private fun photosJson(): JSONArray = JSONArray(open().dao().photos().map { p ->
        fun image(kind: String, saved: ImageFile?): Any =
            saved?.let { photos.read(p.id, kind, it.type) }?.let { JSONObject().put("size", it.size).put("sha", it.sha).put("type", it.type) } ?: JSONObject.NULL
        JSONObject().put("id", p.id)
            .put("meta", metaJson(p))
            .put(PhotoFiles.FULL, image(PhotoFiles.FULL, p.full)).put(PhotoFiles.THUMB, image(PhotoFiles.THUMB, p.thumb))
    })

    /** Fecha, abre de novo e pergunta ao próprio SQLite se está tudo inteiro. As somas saem das tabelas, não do JSON. */
    private fun check(): JSONObject {
        measure()
        close()
        val sql = open().openHelper.writableDatabase
        fun <T> first(query: String, read: (android.database.Cursor) -> T): T? = sql.query(query).use { if (it.moveToFirst()) read(it) else null }
        fun number(query: String) = first(query) { it.getLong(0) } ?: 0L
        return JSONObject()
            .put("integrity", first("PRAGMA integrity_check") { it.getString(0) })
            .put("references", first("PRAGMA foreign_key_check") { it.getString(0) } == null)
            .put("workouts", number("SELECT COUNT(*) FROM workout"))
            .put("exercises", number("SELECT COUNT(*) FROM workout_exercise"))
            .put("sets", number("SELECT COUNT(*) FROM workout_set"))
            .put("volumeG", number("SELECT SUM(COALESCE(s.reps, 0) * COALESCE(s.weightG, 0)) FROM workout_set s JOIN workout_exercise e ON e.id = s.workoutExerciseId WHERE e.mode = 'reps'"))
            .put("peakBytes", peak)
    }

    private fun size(): Long = root.walk().filter(File::isFile).sumOf(File::length)
    private fun measure() { if (measuring) peak = maxOf(peak, size()) }

    private fun decode(text: String): ByteArray = try { Base64.decode(text, Base64.NO_WRAP) } catch (e: IllegalArgumentException) { throw BadInput("bloco ilegível") }
    private fun JSONObject.long(key: String): Long = when (val v = opt(key)) { is Int, is Long -> (v as Number).toLong(); else -> throw BadInput("falta o número \"$key\"") }

    companion object {
        /** Folga além do tamanho pedido, para o resto do aparelho continuar funcionando. */
        const val MARGIN = 50L * 1024 * 1024
    }
}
