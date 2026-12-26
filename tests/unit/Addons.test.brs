function torrentioManifest() as object
    return {
        id: "com.stremio.torrentio",
        name: "Torrentio",
        types: ["movie", "series"],
        idPrefixes: ["tt", "kitsu"],
        resources: ["stream"]
    }
end function

function test_valid_manifest_needs_a_usable_resource() as string
    if not addonIsValidManifest(torrentioManifest()) then return "torrentio should be valid"
    if not addonIsValidManifest({ id: "a", name: "A", resources: [{ name: "subtitles" }] }) then return "object resource should count"
    if not addonIsValidManifest({ id: "a", name: "A", resources: ["catalog"] }) then return "catalog-only add-ons are browsable (D29)"
    if not addonIsValidManifest({ id: "a", name: "A", resources: ["meta"] }) then return "meta-only add-ons describe titles"
    if addonIsValidManifest({ id: "a", name: "A", resources: ["addon_catalog"] }) then return "add-on catalogs alone are not usable"
    if addonIsValidManifest({ name: "A", resources: ["stream"] }) then return "missing id must be rejected"
    if addonIsValidManifest("not a manifest") then return "non-AA must be rejected"
    return ""
end function

function test_supports_types_and_prefixes() as string
    m = torrentioManifest()
    if not addonSupports(m, "stream", "series", "tt0944947:1:2") then return "series episode"
    if not addonSupports(m, "stream", "MOVIE", "TT123") then return "case-insensitive type and prefix"
    if addonSupports(m, "stream", "channel", "tt1") then return "type not listed"
    if addonSupports(m, "stream", "movie", "yt_id:abc") then return "prefix not listed"
    if addonSupports(m, "subtitles", "movie", "tt1") then return "resource not offered"
    return ""
end function

function test_resource_level_filters_also_apply() as string
    m = { id: "x", name: "X", types: ["movie", "series"], resources: [{ name: "stream", types: ["series"], idPrefixes: ["kitsu:"] }] }
    if not addonSupports(m, "stream", "series", "kitsu:1:1") then return "matching resource filter"
    if addonSupports(m, "stream", "movie", "kitsu:1") then return "resource types restrict"
    if addonSupports(m, "stream", "series", "tt1") then return "resource prefixes restrict"
    return ""
end function

function test_manifest_url_rules() as string
    if not addonIsManifestUrl("https://torrentio.strem.fun/manifest.json") then return "plain"
    if not addonIsManifestUrl(" HTTPS://X.TEST/a|b/MANIFEST.JSON ") then return "case and spaces"
    if addonIsManifestUrl("http://x.test/manifest.json") then return "http rejected"
    if addonIsManifestUrl("https://x.test/manifest") then return "suffix required"
    a = addonBuild("https://x.test/conf/manifest.json", {})
    err = assertEqual(a.baseUrl, "https://x.test/conf", "baseUrl")
    if err <> "" then return err
    return assertEqual(addonResourceUrl(a, "stream", "series", "tt1:1:2"), "https://x.test/conf/stream/series/tt1:1:2.json", "resource url")
end function

function test_private_url_heuristic() as string
    if not addonUrlLooksPrivate("https://torrentio.strem.fun/realdebrid=ABC/manifest.json") then return "debrid marker"
    if not addonUrlLooksPrivate("https://x.test/eyJhbGciOiJIUzI1NiJ9abcdef/manifest.json") then return "long opaque segment"
    if addonUrlLooksPrivate("https://v3-cinemeta.strem.io/manifest.json") then return "public URL flagged"
    return assertEqual(addonHost("https://a.b.test:8080/x/manifest.json"), "a.b.test:8080", "host")
end function

function test_query_match() as string
    m = { name: "OpenSubtitles", types: ["movie", "series"], description: "Subtitles from OpenSubtitles" }
    if not addonMatchesQuery(m, " SERIES ") then return "type match"
    if not addonMatchesQuery(m, "") then return "empty query matches"
    if addonMatchesQuery(m, "anime") then return "no match"
    return ""
end function

function test_seed_adds_opensubtitles_once() as string
    os = addonSubtitleSeedUrl()
    err = assertEqual(FormatJson(addonSeedUrls([], false)), FormatJson([os]), "fresh install")
    if err <> "" then return err
    err = assertEqual(FormatJson(addonSeedUrls(["https://a/manifest.json"], false)), FormatJson(["https://a/manifest.json", os]), "migrated user appends")
    if err <> "" then return err
    err = assertEqual(FormatJson(addonSeedUrls([os, "https://a/manifest.json"], false)), FormatJson([os, "https://a/manifest.json"]), "already installed")
    if err <> "" then return err
    return assertEqual(FormatJson(addonSeedUrls(["https://a/manifest.json"], true)), FormatJson(["https://a/manifest.json"]), "removed after seeding stays removed")
end function
