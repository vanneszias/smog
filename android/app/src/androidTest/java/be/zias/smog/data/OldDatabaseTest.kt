package be.zias.smog.data

import android.database.sqlite.SQLiteDatabase
import android.test.InstrumentationTestCase
import java.io.File

/** SQLite only works on a phone or emulator. The old tools are part of Android, so no library. */
@Suppress("DEPRECATION")
class OldDatabaseTest : InstrumentationTestCase() {
  private lateinit var file: File
  private val old by lazy { OldDatabase(file) }

  @Deprecated("Android says so")
  override fun setUp() {
    file = instrumentation.targetContext.getDatabasePath("OldDatabaseTest")
    SQLiteDatabase.deleteDatabase(file)
  }

  override fun tearDown() {
    SQLiteDatabase.deleteDatabase(file)
  }

  private fun sql(vararg lines: String) {
    file.parentFile?.mkdirs()
    SQLiteDatabase.openOrCreateDatabase(file, null).use { lines.forEach(it::execSQL) }
  }

  /** The same table as AsyncStorage 2.2.0 makes. */
  private val table =
    "CREATE TABLE catalystLocalStorage (key TEXT PRIMARY KEY, value TEXT NOT NULL)"

  private fun row(key: String, value: String) =
    "INSERT INTO catalystLocalStorage VALUES ('$key', '$value')"

  fun testMissingIsNotMade() {
    assertNull(old.guestId())
    old.forgetGuest()
    assertFalse(file.exists())
  }

  fun testNoTable() {
    sql("CREATE TABLE other (key TEXT)")
    assertNull(old.guestId())
    old.forgetGuest()
  }

  fun testNoKey() {
    sql(table, row("@smog_user", "someone"))
    assertNull(old.guestId())
  }

  fun testNullAndEmpty() {
    sql("CREATE TABLE catalystLocalStorage (key TEXT PRIMARY KEY, value TEXT)")
    sql("INSERT INTO catalystLocalStorage VALUES ('@smog_guest_id', NULL)")
    assertNull(old.guestId())
    sql("UPDATE catalystLocalStorage SET value = ''")
    assertNull(old.guestId())
  }

  fun testReadingChangesNothing() {
    sql(table, row("@smog_guest_id", "guest_1"))
    val before = file.readBytes()
    assertEquals("guest_1", old.guestId())
    assertTrue(before.contentEquals(file.readBytes()))
  }

  fun testForgetsOnlyTheGuest() {
    sql(table, row("@smog_guest_id", "guest_1"), row("@smog_guest_mode", "true"))
    old.forgetGuest()
    assertNull(old.guestId())
    SQLiteDatabase.openOrCreateDatabase(file, null).use { database ->
      database.rawQuery("SELECT key FROM catalystLocalStorage", null).use {
        assertEquals(1, it.count)
        it.moveToFirst()
        assertEquals("@smog_guest_mode", it.getString(0))
      }
    }
  }

  fun testBrokenStays() {
    file.parentFile?.mkdirs()
    val bytes = ByteArray(5000) { 7 }
    file.writeBytes(bytes)
    assertNull(old.guestId())
    assertTrue(bytes.contentEquals(file.readBytes()))
  }
}
