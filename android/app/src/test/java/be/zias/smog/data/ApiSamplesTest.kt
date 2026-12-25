package be.zias.smog.data

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** Reads the real answers the server tests wrote. Fails when they no longer fit. */
class ApiSamplesTest {
  private inline fun <reified T> sample(name: String): T =
    apiJson.decodeFromString(File("../../api/samples/$name.json").readText())

  @Test
  fun gestures() {
    val catalogue = sample<Catalogue>("gestures")
    assertEquals(sample<Gesture>("gesture"), catalogue.gestures.first())
    val slugs = catalogue.categories.map { it.slug }
    assertTrue(slugs.containsAll(catalogue.gestures.flatMap { it.categories }))
  }

  @Test
  fun gesture() {
    val gesture = sample<Gesture>("gesture")
    assertEquals("aap", gesture.slug)
    assertEquals("Aap", gesture.name)
    assertEquals(listOf("dieren"), gesture.categories)
    assertEquals(
      "http://localhost/videos/Cc9xKuj02H3aPv6o8weE3zhHTREnZxDLBXDF593gWOB4.mp4",
      gesture.videoUrl,
    )
  }

  @Test
  fun sponsor() {
    val (sponsored, free) = sample<Catalogue>("gestures").gestures
    assertEquals(
      Sponsor("Bakkerij Jan", "http://localhost/logos/not-a-real-logo"),
      sponsored.sponsor,
    )
    assertEquals(null, free.sponsor)
    assertEquals(Sponsor("Jan"), apiJson.decodeFromString<Sponsor>("""{"name":"Jan"}"""))
  }

  @Test
  fun search() {
    assertEquals("eten", sample<SearchResults>("search").gestures.first().slug)
  }

  @Test
  fun health() {
    assertTrue(sample<Health>("health").ok)
  }

  @Test
  fun notFound() {
    assertEquals("not_found", sample<ApiError>("not-found").code)
  }

  @Test
  fun account() {
    val user = User("someone@example.com", "Alex", "en")
    assertEquals(user, sample<User>("me"))
    val new = SignedIn("not-a-real-token", User("new@example.com", locale = "fr"))
    assertEquals(new, sample<SignedIn>("signed-in"))
  }

  @Test
  fun lists() {
    val lists = sample<Lists>("lists")
    assertEquals(listOf("eten", "aap"), lists.favorites)
    assertEquals(sample<MyList>("list"), lists.lists.first())
    assertEquals(null, lists.lists.last().shareUrl)
    val shared = SharedList("Eten en drinken", "Voor aan tafel", listOf("eten", "drinken"))
    assertEquals(shared, sample<SharedList>("shared-list"))
  }

  @Test
  fun guest() {
    val old = sample<OldFavorites>("guest")
    assertEquals(listOf("eten", "slapen", "aap"), old.favorites)
    val list = SharedList("Aan tafel", "Voor thuis", listOf("eten", "aap", "mama"))
    assertEquals(list, old.lists.first())
    assertEquals("", old.lists.last().notes)
  }

  @Test
  fun lessons() {
    val (first, last) = sample<Lessons>("lessons").lessons
    assertEquals("Les 1", first.name)
    assertEquals("Eten en drinken", first.notes)
    assertEquals(listOf("eten", "drinken"), first.gestures)
    assertEquals(null, last.notes)
  }

  @Test
  fun refusals() {
    assertEquals(SIGNED_OUT, sample<ApiError>("signed-out").code)
    assertEquals("wrong_code", sample<ApiError>("wrong-code").code)
  }

  @Test
  fun skipsWhatIsNotInTheCatalogue() {
    val slugs = sample<Catalogue>("gestures").pick(listOf("eten", "gone", "aap")).map { it.slug }
    assertEquals(listOf("eten", "aap"), slugs)
  }

  @Test
  fun missingAndUnknownFields() {
    val json =
      """{"slug":"aap","name":"Aap","videoUrl":"https://example.com/a.mp4","addedLater":1}"""
    assertEquals(
      Gesture(slug = "aap", name = "Aap", videoUrl = "https://example.com/a.mp4"),
      apiJson.decodeFromString<Gesture>(json),
    )
  }
}
