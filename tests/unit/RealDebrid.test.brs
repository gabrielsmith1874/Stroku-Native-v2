function test_rd_key_from_torrentio_resolve_url() as string
    url = "https://torrentio.strem.fun/resolve/realdebrid/ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789ABCDEFGHIJKLMNOP/ded2b2e9193d1e81f7de20ec7843f5fd7c117d6e/null/2/Solo%20Leveling.mkv"
    err = assertEqual(rdKeyFromStreamUrl(url), "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789ABCDEFGHIJKLMNOP", "key")
    if err <> "" then return err
    err = assertEqual(rdKeyFromStreamUrl("https://torrentio.strem.fun/resolve/alldebrid/KEY/hash/null/0/x.mkv"), "", "other debrid")
    if err <> "" then return err
    return assertEqual(rdKeyFromStreamUrl("https://example.com/video.mkv"), "", "direct link")
end function

function test_rd_download_matches_the_stream_file() as string
    downloads = [
        { id: "AAA", filename: "Other.mkv", streamable: 1 },
        { id: "BBB", filename: "Solo Leveling - S02E01 - You Aren't E Rank Are You 2160p -Mesc.mkv", streamable: 1 },
        { id: "CCC", filename: "Solo Leveling - S02E01 - You Aren't E Rank Are You 2160p -Mesc.mkv", streamable: 1 }
    ]
    err = assertEqual(rdDownloadId(downloads, "Solo Leveling - S02E01 - You Aren't E Rank Are You 2160p -Mesc.mkv"), "BBB", "newest match first")
    if err <> "" then return err
    err = assertEqual(rdDownloadId([{ id: "X", filename: "a.mkv", streamable: 0 }], "a.mkv"), "", "not streamable")
    if err <> "" then return err
    return assertEqual(rdDownloadId(invalid, "a.mkv"), "", "no list")
end function

function test_rd_transcode_prefers_1080p_hls() as string
    json = { apple: { original: "https://rd/o.m3u8", high: "https://rd/h.m3u8" }, dash: {} }
    err = assertEqual(rdTranscodeUrl(json), "https://rd/h.m3u8", "1080p high")
    if err <> "" then return err
    err = assertEqual(rdTranscodeUrl(json, true), "https://rd/o.m3u8", "full size")
    if err <> "" then return err
    err = assertEqual(rdTranscodeUrl({ apple: { high: "https://rd/h.m3u8" } }, true), "https://rd/h.m3u8", "full size missing")
    if err <> "" then return err
    err = assertEqual(rdTranscodeUrl({ apple: { original: "https://rd/o.m3u8" } }), "https://rd/o.m3u8", "fallback")
    if err <> "" then return err
    return assertEqual(rdTranscodeUrl({ error: "x" }), "", "error answer")
end function
