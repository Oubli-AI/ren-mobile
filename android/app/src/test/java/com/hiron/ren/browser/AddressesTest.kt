package com.hiron.ren.browser

import kotlinx.coroutines.runBlocking
import mozilla.components.lib.publicsuffixlist.PublicSuffixList
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

/** The address bar's rules, with the cases of Oubli desktop's own `navigable-url.test.ts`. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class AddressesTest {
    @Test
    fun aBareHostGetsHttps() {
        assertEquals("https://example.com", Addresses.toNavigableUrl("example.com"))
        assertEquals("https://github.com/anthropics", Addresses.toNavigableUrl("github.com/anthropics"))
        assertEquals("https://www.example.com/a?b=1#c", Addresses.toNavigableUrl("www.example.com/a?b=1#c"))
        assertEquals("https://example.com:8443/x", Addresses.toNavigableUrl("example.com:8443/x"))
        assertEquals("https://cdn.example.com/a.js", Addresses.toNavigableUrl("//cdn.example.com/a.js"))
    }

    @Test
    fun localhostAndIpLiteralsGetHttp() {
        assertEquals("http://localhost", Addresses.toNavigableUrl("localhost"))
        assertEquals("http://localhost:3000", Addresses.toNavigableUrl("localhost:3000"))
        assertEquals("http://LOCALHOST:5173/app", Addresses.toNavigableUrl("LOCALHOST:5173/app"))
        assertEquals("http://192.168.1.1:8080", Addresses.toNavigableUrl("192.168.1.1:8080"))
        assertEquals("http://127.0.0.1/health?x=1", Addresses.toNavigableUrl("127.0.0.1/health?x=1"))
        assertEquals("http://[::1]:8765", Addresses.toNavigableUrl("[::1]:8765"))
    }

    @Test
    fun aHostThatOnlyStartsLikeLocalhostOrAnIpIsANormalHost() {
        assertEquals("https://localhost.example.com", Addresses.toNavigableUrl("localhost.example.com"))
        assertEquals("https://1.2.3.4.example.com", Addresses.toNavigableUrl("1.2.3.4.example.com"))
    }

    @Test
    fun addressesThatNameASchemeAreUnchanged() {
        listOf(
            "https://example.com", "HTTP://example.com", "ren://home", "ren://search?q=a%20b&level=medium",
            "file:///Users/me/a.html", "about:blank", "mailto:me@example.com", "data:text/plain,hi",
        ).forEach { assertEquals(it, Addresses.toNavigableUrl(it)) }
        assertEquals("https://example.com", Addresses.toNavigableUrl("  https://example.com  "))
        assertEquals("", Addresses.toNavigableUrl("   "))
    }

    @Test
    fun aPhraseIsASearchAndAnAddressLoads() {
        assertEquals("ren://search?q=best%20ramen%20in%20reno&level=low", Addresses.resolve("best ramen in reno", SearchLevel.Medium))
        assertEquals("ren://search?q=weather&level=xhigh", Addresses.resolve("weather", SearchLevel.Max))
        assertEquals("https://example.com/a", Addresses.resolve("example.com/a", SearchLevel.Medium))
        assertEquals("http://localhost:3000", Addresses.resolve("localhost:3000", SearchLevel.Medium))
        assertEquals("ren://search?q=cats&level=high", Addresses.resolve("ren://search?q=cats&level=high", SearchLevel.Medium))
        assertEquals("", Addresses.resolve("  ", SearchLevel.Medium))
        assertTrue(Addresses.looksLikeUrl("example.com"))
        assertFalse(Addresses.looksLikeUrl("what is example.com"))
    }

    @Test
    fun aSearchAddressGivesItsQueryAndLevelBack() {
        val url = Addresses.searchUrl("a b & c", SearchLevel.High)
        assertEquals("a b & c", Addresses.searchQuery(url))
        assertEquals(SearchLevel.High, Addresses.searchLevel(url))
        assertNull(Addresses.searchQuery("https://example.com/?q=x"))
        assertNull(Addresses.searchLevel("ren://search?q=x&level=nope"))
    }

    @Test
    fun atRestTheBarShowsThePagesIdentity() {
        assertEquals("best ramen", Addresses.resting(Addresses.searchUrl("best ramen", SearchLevel.Medium)))
        assertEquals("example.com/a?b=1", Addresses.resting("https://www.example.com/a?b=1"))
        assertEquals("example.com", Addresses.resting("https://example.com/"))
        assertEquals("http://localhost:3000/", Addresses.resting("http://localhost:3000/"))
        assertEquals("", Addresses.resting(Addresses.HOME))
        assertTrue(Addresses.secure("https://example.com"))
        assertTrue(Addresses.secure("ren://home"))
        assertFalse(Addresses.secure("http://example.com"))
    }

    @Test
    fun dottedNumbersVersionTagsAndInvalidHostSyntaxSearchInsteadOfNavigating() {
        listOf(
            "3.14",
            "v2.5",
            "1.0.2",
            "192.168.1",
            "999.999.999.999",
            "..",
            ".example.com",
            "example.com.",
            "example..com",
            "site:example.com",
            "tim@oubliai.com",
        ).forEach { token ->
            assertFalse("Expected $token not to look like a URL", Addresses.looksLikeUrl(token))
        }
        assertTrue(Addresses.looksLikeUrl("192.168.1.1"))
        assertTrue(Addresses.looksLikeUrl("[::1]:8765"))
        assertTrue(Addresses.looksLikeUrl("[2001:db8::1]/status"))
        assertTrue(Addresses.looksLikeUrl("localhost.example.com"))
        assertTrue(Addresses.looksLikeUrl("1.2.3.4.example.com"))
        assertEquals("ren://search?q=3.14&level=low", Addresses.resolve("3.14", SearchLevel.Medium))
        assertEquals("ren://search?q=v2.5&level=low", Addresses.resolve("v2.5", SearchLevel.Medium))
        assertEquals("ren://search?q=192.168.1&level=low", Addresses.resolve("192.168.1", SearchLevel.Medium))
        assertEquals("ren://search?q=..&level=low", Addresses.resolve("..", SearchLevel.Medium))
    }

    @Test
    fun searchEnginesFormatQueriesAndPreserveDestinations() {
        assertEquals(SearchEngine.Oubli, SearchEngine.Default)
        assertEquals(SearchEngine.DuckDuckGo, SearchEngine.of("ddg"))
        assertEquals(SearchEngine.Startpage, SearchEngine.of("startpage"))
        assertNull(SearchEngine.of("unknown"))

        assertEquals("ren://search?q=a%20b&level=fast", SearchEngine.Oubli.url("a b", SearchLevel.Fast))
        assertEquals("https://search.brave.com/search?q=a%20b", SearchEngine.Brave.url("a b", SearchLevel.Fast))
        assertEquals("https://duckduckgo.com/?q=a%20b", SearchEngine.DuckDuckGo.url("a b", SearchLevel.Fast))
        assertEquals("https://www.google.com/search?q=a%20b", SearchEngine.Google.url("a b", SearchLevel.Fast))
        assertEquals("https://www.startpage.com/sp/search?query=a%20b", SearchEngine.Startpage.url("a b", SearchLevel.Fast))

        assertEquals("ren://discover#signin", Addresses.resolve("ren://discover#signin", SearchLevel.Medium, SearchEngine.Brave))
        assertEquals("https://duckduckgo.com/?q=kotlin%20flows", Addresses.resolve("kotlin flows", SearchLevel.Medium, SearchEngine.DuckDuckGo))
    }

    @Test
    fun publicSuffixListNavigatesRealDomainsAndSearchesUnknownSuffixes() {
        val psl = PublicSuffixList(RuntimeEnvironment.getApplication())
        runBlocking {
            assertEquals("https://example.com", Addresses.resolve("example.com", SearchLevel.Medium, SearchEngine.Oubli, psl))
            assertEquals("https://bbc.co.uk", Addresses.resolve("bbc.co.uk", SearchLevel.Medium, SearchEngine.Oubli, psl))
            assertEquals("https://bbc.co.uk/news", Addresses.resolve("bbc.co.uk/news", SearchLevel.Medium, SearchEngine.Oubli, psl))
            assertEquals("http://localhost:3000", Addresses.resolve("localhost:3000", SearchLevel.Medium, SearchEngine.Oubli, psl))
            assertEquals("http://192.168.1.1:8080", Addresses.resolve("192.168.1.1:8080", SearchLevel.Medium, SearchEngine.Oubli, psl))
            assertEquals("https://devbox:5173/app", Addresses.resolve("devbox:5173/app", SearchLevel.Medium, SearchEngine.Oubli, psl))
            assertEquals("ren://search?q=node.js&level=low", Addresses.resolve("node.js", SearchLevel.Medium, SearchEngine.Oubli, psl))
            assertEquals("ren://search?q=Dr.Smith&level=low", Addresses.resolve("Dr.Smith", SearchLevel.Medium, SearchEngine.Oubli, psl))
            assertEquals("https://search.brave.com/search?q=foo.notatld", Addresses.resolve("foo.notatld", SearchLevel.Medium, SearchEngine.Brave, psl))
        }
    }
}
