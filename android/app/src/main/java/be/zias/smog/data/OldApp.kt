package be.zias.smog.data

import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteDatabase.NO_LOCALIZED_COLLATORS
import android.database.sqlite.SQLiteDatabase.OPEN_READWRITE
import android.database.sqlite.SQLiteException
import android.util.Log
import java.io.File

/** What the app before this one, 2.1.0, left on the phone. */
interface OldApp {
  /** Opens the favorites and lists of someone without an account. It is a secret: never log it. */
  fun guestId(): String?

  fun forgetGuest()
}

/** The old app kept it with AsyncStorage 2.2.0, in the database RKStorage. */
class OldDatabase(private val file: File) : OldApp {
  override fun guestId(): String? = open { database ->
    database.rawQuery("SELECT value FROM $TABLE WHERE key = ?", arrayOf(KEY)).use {
      if (it.moveToFirst()) it.getString(0)?.ifBlank { null } else null
    }
  }

  override fun forgetGuest() {
    open { it.delete(TABLE, "key = ?", arrayOf(KEY)) }
  }

  /**
   * Null when there is no database, or when we cannot read it. Never makes one. Not read only: when
   * the old app was stopped while it was writing, SQLite must first undo that.
   */
  private fun <T> open(action: (SQLiteDatabase) -> T): T? {
    if (!file.exists()) return null
    return try {
      // The second flag keeps Android from adding a table of its own.
      val flags = OPEN_READWRITE or NO_LOCALIZED_COLLATORS
      // Without a handler of our own, Android deletes a broken database.
      SQLiteDatabase.openDatabase(file.path, null, flags) {}.use(action)
    } catch (e: SQLiteException) {
      Log.w("OldDatabase", "Failed: ${e.javaClass.simpleName}")
      null
    }
  }

  private companion object {
    const val TABLE = "catalystLocalStorage"
    const val KEY = "@smog_guest_id"
  }
}
