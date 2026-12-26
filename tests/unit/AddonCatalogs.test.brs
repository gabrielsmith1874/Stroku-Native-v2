' Catalogs, meta, and account add-ons from installed add-ons (D29).

function liveManifest() as object
    return {
        id: "test.live",
        name: "Live Test",
        types: ["tv", "channel"],
        idPrefixes: ["lv:"],
        resources: ["catalog", "meta", "stream"],
        catalogs: [
            { type: "tv", id: "news", name: "News", extra: [{ name: "genre", options: ["World", "Sports"] }, { name: "skip" }] },
            { type: "tv", id: "by country", name: "", extra: [{ name: "genre", options: ["US", "UK"], isRequired: true }] },
            { type: "channel", id: "search", name: "Search", extra: [{ name: "search", isRequired: true }] },
            { type: "channel", id: "legacy", name: "Legacy", extraRequired: ["search"] },
            { type: "channel", id: "old", name: "Old", genres: ["Music"] }
        ]
    }
end function

function test_catalog_list_keeps_browsable_catalogs() as string
    list = addonCatalogList([addonBuild("https://live.test/cfg/manifest.json", liveManifest())])
    err = assertEqual(list.count(), 3, "required search catalogs are skipped")
    if err <> "" then return err
    c = list[0]
    err = assertEqual(c.key, "https://live.test/cfg|tv|news", "key")
    if err <> "" then return err
    err = assertEqual(FormatJson(c.genres), FormatJson(["World", "Sports"]), "genre options")
    if err <> "" then return err
    if c.genreRequired then return "optional genre read as required"
    err = assertEqual(list[1].name, "Live Test", "empty name falls back to the add-on")
    if err <> "" then return err
    if not list[1].genreRequired then return "required genre lost"
    return assertEqual(FormatJson(list[2].genres), FormatJson(["Music"]), "legacy genres field")
end function

function test_catalog_list_skips_builtin_hosts_and_catalogless_addons() as string
    cinemeta = { id: "com.linvo.cinemeta", name: "Cinemeta", resources: ["catalog", "meta"], catalogs: [{ type: "movie", id: "top" }] }
    youtube = { id: "com.linvo.stremiochannels", name: "YouTube", resources: ["catalog", "meta"], catalogs: [{ type: "channel", id: "top" }] }
    noResource = { id: "x", name: "X", resources: ["stream"], catalogs: [{ type: "movie", id: "top" }] }
    list = addonCatalogList([
        addonBuild("https://v3-cinemeta.strem.io/manifest.json", cinemeta),
        addonBuild("https://v3-channels.strem.io/manifest.json", youtube),
        addonBuild("https://x.test/manifest.json", noResource),
        addonBuild("https://live.test/manifest.json", liveManifest()),
        addonBuild("https://live.test/manifest.json", liveManifest())
    ])
    return assertEqual(list.count(), 3, "only the live add-on, once")
end function

function test_catalog_url_encodes_and_adds_genre() as string
    list = addonCatalogList([addonBuild("https://live.test/cfg/manifest.json", liveManifest())])
    err = assertEqual(addonCatalogUrl(list[0], "None"), "https://live.test/cfg/catalog/tv/news.json", "no genre")
    if err <> "" then return err
    err = assertEqual(addonCatalogUrl(list[0], "World & More"), "https://live.test/cfg/catalog/tv/news/genre=World%20%26%20More.json", "genre")
    if err <> "" then return err
    return assertEqual(addonCatalogUrl(list[1], "None"), "https://live.test/cfg/catalog/tv/by%20country/genre=US.json", "required genre defaults to the first option")
end function

function test_meta_url_prefers_builtin_then_addon() as string
    addons = [addonBuild("https://live.test/manifest.json", liveManifest())]
    err = assertEqual(catalogMetaUrlFor(addons, "tv", "lv:cnn"), "https://live.test/meta/tv/lv:cnn.json", "add-on meta")
    if err <> "" then return err
    err = assertEqual(catalogMetaUrlFor(addons, "series", "tt1"), "https://v3-cinemeta.strem.io/meta/series/tt1.json", "IMDb ids stay on Cinemeta")
    if err <> "" then return err
    err = assertEqual(catalogMetaUrlFor(addons, "tv", "other:1"), "", "nobody serves it")
    if err <> "" then return err
    return assertEqual(catalogMetaUrlFor([], "movie", "fx1"), "https://v3-cinemeta.strem.io/meta/movie/fx1.json", "movie fallback")
end function

function test_account_entries_filter_and_mark() as string
    good = { transportUrl: "http://live.test/manifest.json", manifest: liveManifest() }
    localAddon = { transportUrl: "http://127.0.0.1:11470/local-addon/manifest.json", manifest: { id: "org.stremio.local", name: "Local", resources: ["meta", "stream"] } }
    broken = { transportUrl: "https://x.test/manifest.json", manifest: { name: "No id", resources: ["stream"] } }
    odd = { transportUrl: "https://x.test/addon", manifest: liveManifest() }
    list = addonAccountEntries({ result: { addons: [good, localAddon, broken, odd, invalid] } })
    err = assertEqual(list.count(), 1, "only the usable remote add-on")
    if err <> "" then return err
    err = assertEqual(list[0].baseUrl, "http://live.test", "baseUrl")
    if err <> "" then return err
    if not list[0].account then return "account flag missing"
    return assertEqual(addonAccountEntries({ error: "bad" }).count(), 0, "error response")
end function

function test_merge_keeps_local_first_and_drops_duplicate_ids() as string
    local = [addonBuild("https://a.test/manifest.json", { id: "a", name: "A", resources: ["stream"] })]
    account = addonAccountEntries({ result: { addons: [
        { transportUrl: "https://a2.test/manifest.json", manifest: { id: "a", name: "A2", resources: ["stream"] } },
        { transportUrl: "https://b.test/manifest.json", manifest: { id: "b", name: "B", resources: ["stream"] } },
        { transportUrl: "https://b2.test/manifest.json", manifest: { id: "b", name: "B2", resources: ["stream"] } }
    ] } })
    merged = addonMerge(local, account)
    names = []
    for each a in merged
        names.push(a.manifest.name)
    end for
    return assertEqual(names.join(","), "A,B", "local wins, first account copy kept")
end function

function test_builtin_rows_and_types_drop_youtube() as string
    for each row in catalogBoardRows()
        if Instr(1, row.url, "v3-channels") > 0 then return "YouTube row still listed"
    end for
    for each t in catalogTypes()
        if t = "channel" then return "channel is a built-in type"
    end for
    for each r in catalogSearchRequests("x")
        if r.kind = "channel" then return "YouTube search still listed"
    end for
    return ""
end function

function test_discover_adds_addon_types_and_catalogs() as string
    catalogs = addonCatalogList([addonBuild("https://live.test/manifest.json", liveManifest())])
    d = catalogDiscover(catalogs, { type: "tv", catalog: "", genre: "None" })
    err = assertEqual(d.types.join(","), "movie,series,anime,tv,channel", "types")
    if err <> "" then return err
    err = assertEqual(d.catalogs.count(), 2, "tv catalogs only")
    if err <> "" then return err
    err = assertEqual(d.filters.catalog, "https://live.test|tv|news", "first catalog picked")
    if err <> "" then return err
    err = assertEqual(d.genres.join(","), "None,World,Sports", "optional genre offers None")
    if err <> "" then return err
    err = assertEqual(d.url, "https://live.test/catalog/tv/news.json", "url")
    if err <> "" then return err
    d = catalogDiscover(catalogs, { type: "tv", catalog: "https://live.test|tv|by country", genre: "None" })
    err = assertEqual(d.filters.genre, "US", "required genre picks its first option")
    if err <> "" then return err
    return assertEqual(d.title, "TV - Live Test - US", "title")
end function

function test_discover_builtin_types_keep_fixed_catalogs() as string
    d = catalogDiscover([], { type: "series", catalog: "Featured", genre: "Drama" })
    err = assertEqual(d.url, "https://cinemeta-catalogs.strem.io/top/catalog/series/imdbRating/genre=Drama.json", "url")
    if err <> "" then return err
    d = catalogDiscover([], { type: "anime", catalog: "Gone|x|y", genre: "Drama" })
    err = assertEqual(d.filters.catalog, "Popular", "unknown catalog falls back")
    if err <> "" then return err
    err = assertEqual(d.genres.count(), 0, "anime has no genre chip")
    if err <> "" then return err
    return assertEqual(catalogDiscover([], { type: "tv", catalog: "", genre: "" }).filters.type, "movie", "removed add-on type falls back")
end function

' ---------------------------------------------------------------- built-in rows follow the account (D44)

function accountJson(entries as object) as object
    addons = []
    for each e in entries
        catalogs = []
        for each c in e.catalogs
            parts = c.Split("/")
            catalogs.push({ type: parts[0], id: parts[1], name: "X" })
        end for
        addons.push({ transportUrl: e.url, manifest: { id: e.url, name: "X", resources: ["catalog"], catalogs: catalogs } })
    end for
    return { result: { addons: addons } }
end function

function cinemetaEntry() as object
    return { url: "https://v3-cinemeta.strem.io/manifest.json", catalogs: ["movie/top", "series/top", "movie/imdbRating", "series/imdbRating"] }
end function

function test_hidden_rows_without_kitsu() as string
    addons = addonAccountEntries(accountJson([cinemetaEntry()]))
    return assertEqual(FormatJson(catalogHiddenRows(addons)), FormatJson(["board.row.animeTrending", "board.row.animePopular", "board.row.publicDomain"]), "anime and public domain are not installed")
end function

function test_hidden_rows_follow_single_catalogs() as string
    kitsu = { url: "https://anime-kitsu.strem.fun/cfg/manifest.json", catalogs: ["anime/kitsu-anime-popular"] }
    cinemeta = { url: "https://v3-cinemeta.strem.io/manifest.json", catalogs: ["movie/top"] }
    addons = addonAccountEntries(accountJson([cinemeta, kitsu]))
    err = assertEqual(FormatJson(catalogHiddenRows(addons)), FormatJson(["board.row.popularSeries", "board.row.animeTrending", "board.row.featuredMovie", "board.row.featuredSeries", "board.row.publicDomain"]), "catalogs missing from a manifest")
    if err <> "" then return err
    rows = catalogVisibleRows(catalogHiddenRows(addons))
    err = assertEqual(rows.count(), 2, "visible rows")
    if err <> "" then return err
    err = assertEqual(rows[1].titleKey, "board.row.animePopular", "display order kept")
    if err <> "" then return err
    return assertEqual(catalogVisibleRows([]).count(), 7, "signed out shows every row")
end function

function test_collection_needs_addons() as string
    if addonIsCollection({ error: { code: 1, message: "Session does not exist" } }) then return "an expired sign-in read as a collection"
    if addonIsCollection({ result: { addons: [] } }) then return "an empty answer read as a collection"
    if addonIsCollection(invalid) then return "invalid read as a collection"
    if not addonIsCollection(accountJson([cinemetaEntry()])) then return "a real collection was refused"
    return ""
end function
