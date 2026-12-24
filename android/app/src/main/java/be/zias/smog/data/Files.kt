package be.zias.smog.data

import java.io.File
import java.nio.file.Files
import java.nio.file.StandardCopyOption.ATOMIC_MOVE

/** Writes next to it, then swaps. A crash halfway leaves the old copy alone. */
fun File.replaceWith(bytes: ByteArray) {
  val new = File(parentFile, "$name.tmp")
  new.writeBytes(bytes)
  Files.move(new.toPath(), toPath(), ATOMIC_MOVE)
}
